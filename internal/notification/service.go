package notification

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/kejilion/kejilion-panel/internal/cluster"
	"github.com/kejilion/kejilion-panel/internal/contract"
)

const (
	defaultEvaluationInterval            = 30 * time.Second
	alertRetryInterval                   = 5 * time.Minute
	alertRepeatInterval                  = 6 * time.Hour
	maxMessagesPerEvaluation             = 8
	channelSendTimeout                   = 6 * time.Second
	cumulativeTrafficReceivedRuleKey     = "traffic-total-received"
	cumulativeTrafficSentRuleKey         = "traffic-total-sent"
	cumulativeTrafficReceivedAlertSuffix = ":" + cumulativeTrafficReceivedRuleKey
	cumulativeTrafficSentAlertSuffix     = ":" + cumulativeTrafficSentRuleKey
	legacyCumulativeTrafficAlertSuffix   = ":traffic-total"
	bytesPerGigabyte                     = uint64(1024 * 1024 * 1024)
)

type HostSource interface {
	Hosts(context.Context) cluster.HostList
}

// TimezoneSource returns the timezone used by the notification center host.
// The source may fall back to the process timezone when the host configuration
// cannot be read; notification timestamps are still persisted as UTC.
type TimezoneSource func(context.Context) *time.Location

type Config struct {
	DataDir            string
	Hosts              HostSource
	HostExpiries       func() map[string]HostExpiry
	HostTrafficLimits  func() map[string]HostTrafficLimits
	Telegram           TelegramAPI
	Robots             RobotAPI
	Shoutrrr           ShoutrrrAPI
	Timezone           TimezoneSource
	Now                func() time.Time
	EvaluationInterval time.Duration
	SustainSamples     int
	RepeatInterval     time.Duration
}

type trafficSample struct {
	received uint64
	sent     uint64
	at       time.Time
}

type Service struct {
	binding           telegramBindingState
	store             *Store
	history           *historyStore
	hosts             HostSource
	hostExpiries      func() map[string]HostExpiry
	hostTrafficLimits func() map[string]HostTrafficLimits
	telegram          TelegramAPI
	robots            RobotAPI
	shoutrrr          ShoutrrrAPI
	timezone          TimezoneSource
	now               func() time.Time
	evaluation        time.Duration
	sustain           int
	repeat            time.Duration

	opMu             sync.Mutex
	mu               sync.Mutex
	alerts           map[string]alertState
	traffic          map[string]trafficSample
	diskAlertBuckets map[string][]time.Time

	panelLogins  chan PanelLogin
	backupSource func() BackupStatus

	started bool
	cancel  context.CancelFunc
	wg      sync.WaitGroup
}

func NewService(config Config) (*Service, error) {
	if strings.TrimSpace(config.DataDir) == "" || !filepath.IsAbs(config.DataDir) {
		return nil, errors.New("notification data directory must be absolute")
	}
	if config.Hosts == nil {
		return nil, errors.New("notification host source is required")
	}
	if config.Telegram == nil {
		config.Telegram = NewTelegramClient()
	}
	if config.Robots == nil {
		config.Robots = NewRobotClient()
	}
	if config.Shoutrrr == nil {
		config.Shoutrrr = ShoutrrrClient{}
	}
	if config.Now == nil {
		config.Now = time.Now
	}
	if config.EvaluationInterval == 0 {
		config.EvaluationInterval = defaultEvaluationInterval
	}
	if config.EvaluationInterval < 100*time.Millisecond || config.EvaluationInterval > 10*time.Minute {
		return nil, errors.New("notification evaluation interval is invalid")
	}
	if config.SustainSamples == 0 {
		config.SustainSamples = DefaultSustainSamples
	}
	if config.SustainSamples < 1 || config.SustainSamples > 5 {
		return nil, errors.New("notification sustain sample count is invalid")
	}
	if config.RepeatInterval == 0 {
		config.RepeatInterval = alertRepeatInterval
	}
	if config.RepeatInterval < time.Minute || config.RepeatInterval > 7*24*time.Hour {
		return nil, errors.New("notification repeat interval is invalid")
	}
	store, err := Open(config.DataDir)
	if err != nil {
		return nil, err
	}
	state := store.stateSnapshot()
	if state.Settings.Rules.HostExpiryEnabled == nil {
		enabled := false
		if config.HostExpiries != nil {
			for _, details := range config.HostExpiries() {
				if details.Enabled && validExpiryDate(details.ExpiresOn) {
					enabled = true
					break
				}
			}
		}
		state.Settings.Rules.HostExpiryEnabled = &enabled
		state.ResourceVersion = configResourceVersion(state.Settings, state.Telegram)
		if state.MultiChannel {
			state.ResourceVersion = channelsVersion(state)
		}
		if err := store.commitState(state); err != nil {
			return nil, err
		}
	}
	history := openHistory(store.directory, state)
	historyState, _ := history.snapshot()
	service := &Service{
		shoutrrr: config.Shoutrrr,
		store:    store, history: history, hosts: config.Hosts, hostExpiries: config.HostExpiries, hostTrafficLimits: config.HostTrafficLimits, telegram: config.Telegram, robots: config.Robots, timezone: config.Timezone, now: config.Now,
		evaluation: config.EvaluationInterval, sustain: config.SustainSamples,
		repeat: config.RepeatInterval, alerts: make(map[string]alertState),
		traffic:          make(map[string]trafficSample),
		diskAlertBuckets: make(map[string][]time.Time),
		panelLogins:      make(chan PanelLogin, panelLoginQueueSize),
	}
	for key, value := range historyState.Alerts {
		service.alerts[key] = value
	}
	if state.ResourceVersion == "" {
		state.ResourceVersion = configResourceVersion(state.Settings, state.Telegram)
		if state.MultiChannel {
			state.ResourceVersion = channelsVersion(state)
		}
		if err := store.commitState(state); err != nil {
			return nil, err
		}
	}
	return service, nil
}

func (s *Service) Start(parent context.Context) {
	if parent == nil {
		parent = context.Background()
	}
	s.opMu.Lock()
	defer s.opMu.Unlock()
	if s.started {
		return
	}
	ctx, cancel := context.WithCancel(parent)
	s.cancel = cancel
	s.started = true
	s.wg.Add(1)
	go s.run(ctx)
}

func (s *Service) run(ctx context.Context) {
	defer s.wg.Done()
	_ = s.evaluate(ctx)
	ticker := time.NewTicker(s.evaluation)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			_ = s.evaluate(ctx)
		case login := <-s.panelLogins:
			_ = s.recordPanelLogins(ctx, s.drainPanelLogins(login))
		}
	}
}

func (s *Service) Close() error {
	s.opMu.Lock()
	if s.cancel != nil {
		s.cancel()
		s.cancel = nil
	}
	s.started = false
	s.opMu.Unlock()
	s.wg.Wait()
	return nil
}

func (s *Service) Snapshot() Snapshot {
	return s.snapshot(context.Background())
}

func (s *Service) snapshot(ctx context.Context) Snapshot {
	state := s.store.stateSnapshot()
	now := s.now()
	meta := state.Telegram
	credential, configured, credentialErr := s.store.credential()
	provider := ProviderTelegram
	if credentialErr == nil && configured {
		provider, _ = DetectProvider(credential)
	}
	if credentialErr != nil {
		configured = true
		meta.Status = TelegramError
		meta.LastErrorCode = "credential_file_unavailable"
	}
	if !configured {
		meta = telegramState{Status: TelegramNotConfigured}
	} else if credentialErr == nil && meta.TokenFingerprint != tokenFingerprint(credential) {
		meta.Status = TelegramError
		meta.LastErrorCode = "credential_changed"
		meta.HasChat = false
	} else if !meta.HasChat {
		if provider == ProviderTelegram {
			meta.Status = TelegramWaitingChat
		} else {
			meta.Status = TelegramError
			meta.LastErrorCode = "channel_not_ready"
		}
	}
	result := snapshotFromState(state, meta, configured && credentialErr == nil, provider, notificationTimezone(s.displayTime(ctx, now)))
	// Local certificate/container alerts are withdrawn. Keep the response shape
	// for compatible clients without discovering host resources.
	result.Resources = unknownResources()
	_, historyErr := s.history.snapshot()
	result.LocalRecording = historyErr == nil
	result.MultiChannel = state.MultiChannel
	result.Channels = s.channelSnapshots(state)
	if state.MultiChannel {
		result.Provider = ProviderTelegram
		result.Channel = ChannelSnapshot{Provider: ProviderTelegram, Status: TelegramNotConfigured}
		result.Telegram = TelegramSnapshot{Status: TelegramNotConfigured}
		for i, ch := range result.Channels {
			if i == 0 {
				result.Provider = ch.Provider
				result.Channel = ch
			}
			if ch.Provider == ProviderTelegram {
				result.Telegram = TelegramSnapshot{Configured: ch.Configured, Ready: ch.Ready, Status: ch.Status, BotUsername: ch.BotUsername, LastCheckedAt: ch.LastCheckedAt, LastSuccessAt: ch.LastSuccessAt, LastErrorCode: ch.LastErrorCode}
			}
		}
	}
	result.TelegramBinding = s.bindingSnapshot(ctx)
	return result
}

func (s *Service) Configure(ctx context.Context, input UpdateInput) (Snapshot, error) {
	s.opMu.Lock()
	defer s.opMu.Unlock()
	if ctx == nil {
		ctx = context.Background()
	}
	state := s.store.stateSnapshot()
	if input.ExpectedResourceVersion == "" || input.ExpectedResourceVersion != state.ResourceVersion {
		return Snapshot{}, ErrConflict
	}
	rules := normalizeRules(input.Rules)
	// An older client omitting the new rule must not reset an explicit choice.
	if rules.HostExpiryEnabled == nil {
		rules.HostExpiryEnabled = state.Settings.Rules.HostExpiryEnabled
	}
	// Freeze withdrawn resource rules, including explicit writes by old clients.
	// Preserve the stored value verbatim so ordinary saves need no migration and
	// rollback can resume with the original configuration.
	rules.ResourceAlerts = cloneResourceRules(state.Settings.Rules.ResourceAlerts)
	locale := normalizeNotificationLocale(input.Locale)
	if !validNotificationLocale(locale) {
		return Snapshot{}, &ValidationError{Field: "locale", Message: "通知语言不受支持"}
	}
	if err := rules.Validate(); err != nil {
		return Snapshot{}, err
	}
	if state.MultiChannel {
		return s.configureMultiSettings(ctx, state, input, rules, locale)
	}
	oldCredential, oldPresent, err := s.store.credential()
	storedCredentialInvalid := errors.Is(err, ErrInvalidCredential)
	if err != nil && !storedCredentialInvalid {
		return Snapshot{}, &Error{Code: "credential_file_unavailable", Retryable: true, Cause: err}
	}
	if storedCredentialInvalid {
		// Keep the existing repair path: a valid replacement can overwrite a
		// manually damaged or legacy credential file.
		oldCredential, oldPresent = "", false
	}
	provider, newCredential, err := resolveChannelInput(input, oldCredential, oldPresent)
	if err != nil {
		return Snapshot{}, err
	}
	if storedCredentialInvalid && newCredential == "" {
		return Snapshot{}, &Error{Code: "invalid_credential", Cause: ErrInvalidCredential}
	}
	if err := s.ensureEnabledCanRun(input.Enabled, state.Settings.Enabled, provider, newCredential, oldCredential, oldPresent, state.Telegram); err != nil {
		return Snapshot{}, err
	}
	next := state
	next.Settings = Settings{Enabled: input.Enabled, Locale: locale, Rules: rules}
	next.AlertStates = s.alertStateSnapshot()
	// The aggregate state is not meaningful for the directional rules, even
	// when the migrated settings happen to retain the same threshold value.
	removeAlertStates(next.AlertStates, legacyCumulativeTrafficAlertSuffix)
	next.UpdatedAt = s.now().UTC()
	credentialChanged := false
	delivered := false
	if newCredential != "" {
		if provider == ProviderTelegram {
			ctx = s.bindingContext(ctx, newCredential, true)
		}
		var connectErr error
		next.Telegram, delivered, connectErr = s.connectChannel(ctx, provider, newCredential, locale)
		if connectErr != nil {
			return Snapshot{}, connectErr
		}
		credentialChanged = !oldPresent || oldCredential != newCredential
	} else if !oldPresent {
		next.Telegram = telegramState{Status: TelegramNotConfigured}
	}
	next.ResourceVersion = configResourceVersion(next.Settings, next.Telegram)
	if credentialChanged {
		if err := s.store.replaceCredential(newCredential); err != nil {
			return Snapshot{}, channelStoreError("credential_store_unavailable", delivered, err)
		}
	}
	if err := s.store.commitState(next); err != nil {
		if credentialChanged {
			if restoreErr := s.store.restoreCredential(oldCredential, oldPresent); restoreErr != nil {
				return Snapshot{}, channelStoreError("credential_rollback_failed", delivered, restoreErr)
			}
		}
		return Snapshot{}, channelStoreError("state_store_unavailable", delivered, err)
	}
	return s.snapshot(ctx), nil
}

func resolveChannelInput(input UpdateInput, oldCredential string, oldPresent bool) (Provider, string, error) {
	credential := strings.TrimSpace(input.ChannelCredential)
	legacyToken := strings.TrimSpace(input.TelegramBotToken)
	if credential != "" && legacyToken != "" {
		return "", "", &Error{Code: "ambiguous_credential", Cause: ErrInvalidCredential}
	}
	provider := Provider(strings.TrimSpace(string(input.Provider)))
	if provider != "" && !validProvider(provider) {
		return "", "", &Error{Code: "unsupported_provider", Cause: ErrUnsupportedProvider}
	}
	if legacyToken != "" {
		credential = legacyToken
		if provider != "" && provider != ProviderTelegram {
			return "", "", &Error{Code: "provider_mismatch", Cause: ErrProviderMismatch}
		}
		provider = ProviderTelegram
	}
	if credential != "" {
		detected, ok := DetectProvider(credential)
		if !ok {
			if provider == ProviderTelegram {
				return "", "", &Error{Code: "invalid_token", Cause: ErrTelegramInvalidToken}
			}
			return "", "", &Error{Code: "invalid_credential", Cause: ErrInvalidCredential}
		}
		if provider == "" {
			provider = detected
		}
		if provider != detected {
			return "", "", &Error{Code: "provider_mismatch", Cause: ErrProviderMismatch}
		}
		return provider, credential, nil
	}
	oldProvider := ProviderTelegram
	if oldPresent {
		oldProvider, _ = DetectProvider(oldCredential)
	}
	if provider == "" {
		provider = oldProvider
	}
	if oldPresent && provider != oldProvider {
		return "", "", credentialRequiredError(provider)
	}
	return provider, "", nil
}

func (s *Service) connectChannel(ctx context.Context, provider Provider, credential, locale string) (telegramState, bool, error) {
	now := s.now().UTC()
	if provider == ProviderTelegram {
		ctx = s.bindingContext(ctx, credential, false)
		bot, chatID, err := s.telegram.ValidateAndDiscover(ctx, credential)
		if errors.Is(err, ErrChatNotFound) {
			return telegramState{TokenFingerprint: tokenFingerprint(credential), BotUsername: bot.Username, Status: TelegramWaitingChat}, false, nil
		}
		if err != nil {
			return telegramState{}, false, err
		}
		if !s.consumeBinding(ctx) {
			s.bindingContext(ctx, credential, true)
			return telegramState{TokenFingerprint: tokenFingerprint(credential), BotUsername: bot.Username, Status: TelegramWaitingChat}, false, nil
		}
		return readyTelegramState(credential, bot, chatID, now), false, nil
	}
	displayNow := s.displayTime(ctx, s.now())
	if err := s.sendChannel(ctx, provider, credential, telegramState{}, testMessage(displayNow, locale, provider)); err != nil {
		return telegramState{}, false, err
	}
	return readyRobotState(credential, now), true, nil
}

func channelStoreError(code string, delivered bool, cause error) error {
	if delivered {
		code += "_after_delivery"
	}
	return &Error{Code: code, Retryable: true, Cause: cause}
}

func (s *Service) Discover(ctx context.Context, expectedResourceVersion string) (Snapshot, error) {
	s.opMu.Lock()
	defer s.opMu.Unlock()
	if ctx == nil {
		ctx = context.Background()
	}
	state := s.store.stateSnapshot()
	if state.MultiChannel {
		return Snapshot{}, ErrProviderMismatch
	}
	if expectedResourceVersion == "" || expectedResourceVersion != state.ResourceVersion {
		return Snapshot{}, ErrConflict
	}
	credential, configured, err := s.store.credential()
	if err != nil {
		if errors.Is(err, ErrInvalidCredential) {
			return Snapshot{}, &Error{Code: "invalid_token", Cause: err}
		}
		return Snapshot{}, &Error{Code: "credential_file_unavailable", Retryable: true, Cause: err}
	}
	if !configured {
		return Snapshot{}, ErrNotConfigured
	}
	provider, _ := DetectProvider(credential)
	if provider != ProviderTelegram {
		return Snapshot{}, &Error{Code: "discover_unsupported", Cause: ErrDiscoverUnsupported}
	}
	ctx = s.bindingContext(ctx, credential, false)
	bot, chatID, discoverErr := s.telegram.ValidateAndDiscover(ctx, credential)
	now := s.now().UTC()
	if discoverErr != nil {
		if errors.Is(discoverErr, ErrChatNotFound) {
			return s.snapshot(ctx), nil
		}
		return Snapshot{}, discoverErr
	}
	if !s.consumeBinding(ctx) {
		ctx = s.bindingContext(ctx, credential, true)
		return s.snapshot(ctx), nil
	}
	state.Telegram = readyTelegramState(credential, bot, chatID, now)
	state.ResourceVersion = configResourceVersion(state.Settings, state.Telegram)
	state.UpdatedAt = now
	if err := s.store.commitState(state); err != nil {
		return Snapshot{}, &Error{Code: "state_store_unavailable", Retryable: true, Cause: err}
	}
	return s.snapshot(ctx), nil
}

func (s *Service) Test(ctx context.Context) (Snapshot, error) {
	s.opMu.Lock()
	defer s.opMu.Unlock()
	if ctx == nil {
		ctx = context.Background()
	}
	state := s.store.stateSnapshot()
	if state.MultiChannel {
		return Snapshot{}, ErrProviderMismatch
	}
	credential, configured, err := s.store.credential()
	if err != nil {
		if errors.Is(err, ErrInvalidCredential) {
			return Snapshot{}, &Error{Code: "invalid_credential", Cause: err}
		}
		return Snapshot{}, &Error{Code: "credential_file_unavailable", Retryable: true, Cause: err}
	}
	if !configured {
		// With no stored credential there is no provider to infer. Preserve the
		// original Telegram error contract for older API clients.
		return Snapshot{}, ErrNotConfigured
	}
	provider, _ := DetectProvider(credential)
	if !state.Telegram.HasChat || state.Telegram.TokenFingerprint != tokenFingerprint(credential) {
		return Snapshot{}, channelNotReadyError(provider)
	}
	displayNow := s.displayTime(ctx, s.now())
	err = s.sendChannel(ctx, provider, credential, state.Telegram, testMessage(displayNow, state.Settings.Locale, provider))
	now := displayNow.UTC()
	if err != nil {
		state.Telegram.Status = TelegramError
		state.Telegram.LastErrorCode = channelCode(provider, err)
		state.Telegram.LastCheckedAt = timePtr(now)
		state.UpdatedAt = now
		_ = s.store.commitState(state)
		return Snapshot{}, err
	}
	state.Telegram.Status = TelegramReady
	state.Telegram.LastCheckedAt = timePtr(now)
	state.Telegram.LastSuccessAt = timePtr(now)
	state.Telegram.LastErrorCode = ""
	state.UpdatedAt = now
	if err := s.store.commitState(state); err != nil {
		return Snapshot{}, channelStoreError("state_store_unavailable", true, err)
	}
	return s.snapshot(ctx), nil
}

func (s *Service) ensureEnabledCanRun(enabled, alreadyEnabled bool, provider Provider, newCredential, oldCredential string, oldPresent bool, meta telegramState) error {
	if !enabled {
		return nil
	}
	if newCredential != "" {
		return nil
	}
	if !oldPresent || oldCredential == "" {
		return credentialRequiredError(provider)
	}
	oldProvider, _ := DetectProvider(oldCredential)
	if provider != oldProvider {
		return credentialRequiredError(provider)
	}
	// A failed delivery must not prevent editing rules (especially disabling
	// reminders) on an already enabled, unchanged and previously verified channel.
	if (meta.Status != TelegramReady && !(alreadyEnabled && meta.Status == TelegramError)) || !meta.HasChat || meta.TokenFingerprint != tokenFingerprint(oldCredential) {
		return channelNotReadyError(provider)
	}
	return nil
}

func credentialRequiredError(provider Provider) error {
	if provider == ProviderTelegram {
		return ErrTokenRequired
	}
	return ErrCredentialRequired
}

func channelNotReadyError(provider Provider) error {
	if provider == ProviderTelegram {
		return ErrNotReady
	}
	return ErrChannelNotReady
}

func (s *Service) sendChannel(ctx context.Context, provider Provider, credential string, meta telegramState, message string) error {
	if provider == ProviderTelegram {
		return s.telegram.SendMessage(ctx, credential, meta.ChatID, message)
	}
	if newShoutrrrService(provider) != nil {
		return s.shoutrrr.SendMessage(ctx, provider, credential, message)
	}
	return s.robots.SendMessage(ctx, provider, credential, message)
}

func (s *Service) evaluate(parent context.Context) error {
	s.opMu.Lock()
	defer s.opMu.Unlock()
	if parent == nil {
		parent = context.Background()
	}
	state := s.store.stateSnapshot()
	history, historyErr := s.history.snapshot()
	if historyErr != nil && s.history.loadFailed {
		// Preserve a damaged file; never replace it with an empty successful history.
		return historyError(historyErr)
	}
	before := cloneHistory(history)
	limits := s.trafficLimitsSnapshot()
	reconcileTrafficThresholds(&history, state.Settings.Rules, limits)
	s.replaceAlertStates(history.Alerts)
	defer func() { current, _ := s.history.snapshot(); s.replaceAlertStates(current.Alerts) }()
	history.Rules = state.Settings.Rules
	credential, configured, credentialErr := s.store.credential()
	canDeliver := state.Settings.Enabled && credentialErr == nil && configured && state.Telegram.HasChat && state.Telegram.TokenFingerprint == tokenFingerprint(credential)
	if state.MultiChannel {
		canDeliver = multiCanDeliver(state)
	}
	provider, _ := DetectProvider(credential)
	fetchCtx, cancel := context.WithTimeout(parent, 8*time.Second)
	defer cancel()
	hosts := s.hosts.Hosts(fetchCtx)
	now := s.displayTime(parent, s.now())
	locale := normalizeNotificationLocale(state.Settings.Locale)
	expiries := s.expirySnapshot()
	stateChanged := s.pruneHostState(hosts.Items)
	trySend := func(host cluster.Host, rule, kind, message string) (bool, bool) {
		history.Sequence++
		event := storedEvent{Event: Event{ID: fmt.Sprint(history.Sequence), CreatedAt: now.UTC(), HostID: host.ID,
			HostName: safeMessageText(host.Name), IsLocal: host.IsLocal || host.ID == cluster.LocalHostID,
			Rule: rule, Kind: kind, Message: message, Delivery: "local_only"}}
		if rule == serverExpiryRuleKey {
			event.ExpiryDate = expiries[host.ID].ExpiresOn
		}
		if rule == cumulativeTrafficReceivedRuleKey || rule == cumulativeTrafficSentRuleKey {
			event.TrafficCycle = trafficCycleKey(host)
			event.TrafficThresholdGiB = trafficThreshold(effectiveTrafficRules(state.Settings.Rules, limits[host.ID]), rule)
		}
		if event.HostName == "" {
			event.HostName = host.ID
		}
		if kind == "recovery" {
			diskLabel := ""
			if rule == "disk" {
				diskLabel = extractDiskMetricLabelFromMessage(message)
			}
			fallbackID := ""
			for i := len(history.Events) - 1; i >= 0; i-- {
				previous := history.Events[i]
				if previous.HostID == host.ID && previous.Rule == rule && previous.Kind == "alert" {
					if diskLabel == "" || strings.Contains(previous.Message, diskLabel) {
						event.RelatedEventID = previous.ID
						break
					}
					if fallbackID == "" {
						fallbackID = previous.ID
					}
				}
			}
			if event.RelatedEventID == "" {
				event.RelatedEventID = fallbackID
			}
		}
		if canDeliver {
			event.Delivery = "pending"
			event.Provider = provider
			event.ChannelFingerprint = legacyDestination(provider, credential, state.Telegram)
		}
		prepareChannelDeliveries(&event, state)
		history.Events = append(history.Events, event)
		return true, true
	}
	for _, host := range hosts.Items {
		if host.ID == cluster.LocalHostID && state.Settings.Rules.BackupEnabled {
			stateChanged = s.handleBackup(host, now, locale, trySend) || stateChanged
		}
		if ruleEnabled(state.Settings.Rules, serverExpiryRuleKey) {
			stateChanged = s.handleHostExpiry(host, expiries[host.ID], now, locale, trySend) || stateChanged
		}
		if host.LastSnapshot == nil {
			if state.Settings.Rules.HostOfflineEnabled {
				stateChanged = s.handleAvailability(host, now, locale, trySend) || stateChanged
			}
			continue
		}
		rate, rateAvailable := s.trafficRate(host, now)
		if state.Settings.Rules.HostOfflineEnabled {
			stateChanged = s.handleAvailability(host, now, locale, trySend) || stateChanged
		}
		if state.Settings.Rules.SSHLoginEnabled && host.LastSnapshot.Telemetry.SSHLogin != nil {
			stateChanged = s.handleSSHLogin(host, *host.LastSnapshot.Telemetry.SSHLogin, now, locale, trySend) || stateChanged
		}
		if host.State != cluster.HostOnline && host.State != cluster.HostDegraded {
			continue
		}
		rules := effectiveTrafficRules(state.Settings.Rules, limits[host.ID])
		if rules.CPUEnabled && cpuMetricAvailable(host.LastSnapshot.Telemetry) {
			stateChanged = s.handleThreshold(host, "cpu", host.LastSnapshot.Telemetry.CPU.UsagePercent, float64(rules.CPUThresholdPercent), "%", now, locale, trySend) || stateChanged
		}
		if rules.MemoryEnabled && memoryMetricAvailable(host.LastSnapshot.Telemetry) {
			stateChanged = s.handleThreshold(host, "memory", host.LastSnapshot.Telemetry.Memory.UsagePercent, float64(rules.MemoryThresholdPercent), "%", now, locale, trySend) || stateChanged
		}
		if rules.DiskEnabled {
			stateChanged = s.handleDiskAlerts(host, float64(rules.DiskThresholdPercent), now, locale, trySend) || stateChanged
		}
		if rules.TrafficEnabled && rateAvailable {
			stateChanged = s.handleThreshold(host, "traffic", rate, float64(rules.TrafficThresholdMiBPerSecond), "MiB/s", now, locale, trySend) || stateChanged
		}
		received, sent := host.LastSnapshot.Telemetry.Network.ReceivedBytes, host.LastSnapshot.Telemetry.Network.SentBytes
		if host.TrafficPeriod != nil {
			if !host.TrafficPeriod.Available {
				continue
			}
			received, sent = host.TrafficPeriod.ReceivedBytes, host.TrafficPeriod.SentBytes
		}
		if rules.TrafficTotalReceivedEnabled {
			stateChanged = s.handleCumulativeThreshold(host, cumulativeTrafficReceivedRuleKey, received, rules.TrafficTotalReceivedThresholdGiB, now, locale, trySend) || stateChanged
		}
		if rules.TrafficTotalSentEnabled {
			stateChanged = s.handleCumulativeThreshold(host, cumulativeTrafficSentRuleKey, sent, rules.TrafficTotalSentThresholdGiB, now, locale, trySend) || stateChanged
		}
	}
	// Resource alert states remain dormant: no collection, evaluation, retries
	// or recovery delivery, even when persisted rules are enabled.
	history.Alerts = s.alertStateSnapshot()
	pruneHistory(&history, now)
	if historyErr != nil || stateChanged || !reflect.DeepEqual(before, history) {
		if err := s.history.commit(history); err != nil {
			return historyError(err)
		}
	}
	return s.deliverHistory(parent, state, hosts.Items, credential, canDeliver, now)
}

func (s *Service) handleThreshold(
	host cluster.Host,
	ruleKey string,
	value, threshold float64,
	unit string,
	now time.Time,
	locale string,
	send func(cluster.Host, string, string, string) (bool, bool),
) bool {
	return s.handleThresholdEntry(
		host, ruleKey, host.ID+":"+ruleKey, localizedMetricLabel(ruleKey, locale),
		value, threshold, unit, false, now, locale, send,
	)
}

func (s *Service) handleThresholdEntry(
	host cluster.Host,
	ruleKey, stateKey, metricLabel string,
	value, threshold float64,
	unit string,
	ephemeralWhenHealthy bool,
	now time.Time,
	locale string,
	send func(cluster.Host, string, string, string) (bool, bool),
) bool {
	if !finiteMetric(value) || (unit == "%" && (value < 0 || value > 100)) {
		return false
	}
	if value < threshold {
		return s.handleThresholdRecoveryEntry(host, ruleKey, stateKey, metricLabel, value, unit, ephemeralWhenHealthy, locale, now, send)
	}
	var state alertState
	var tracked bool
	if ruleKey == "disk" && ephemeralWhenHealthy {
		state, tracked = s.reserveSecondaryDiskAlertState(host.ID, stateKey)
	} else {
		state, tracked = s.reserveAlertState(stateKey)
	}
	if !tracked {
		return false
	}
	state.Consecutive = minInt(state.Consecutive+1, s.sustain)
	if !state.Active && state.Consecutive >= s.sustain && canAlertAttempt(state, now) {
		state.LastAttemptAt = now
		s.setAlertState(stateKey, state)
		success, attempted := send(host, ruleKey, "alert", resourceAlertMessageWithLabel(host, metricLabel, value, threshold, unit, now, locale, false))
		if !attempted {
			state.LastAttemptAt = time.Time{}
			s.setAlertState(stateKey, state)
			return false
		}
		if success {
			state.Active = true
			state.LastNotifiedAt = now
			state.LastValue = value
			s.setAlertState(stateKey, state)
			return true
		}
		s.setAlertState(stateKey, state)
		return false
	}
	if state.Active && now.Sub(state.LastNotifiedAt) >= s.repeat && canAlertAttempt(state, now) {
		state.LastAttemptAt = now
		s.setAlertState(stateKey, state)
		success, attempted := send(host, ruleKey, "alert", resourceAlertMessageWithLabel(host, metricLabel, value, threshold, unit, now, locale, false))
		if !attempted {
			state.LastAttemptAt = time.Time{}
			s.setAlertState(stateKey, state)
			return false
		}
		if success {
			state.LastNotifiedAt = now
			state.LastValue = value
			s.setAlertState(stateKey, state)
			return true
		}
	}
	s.setAlertState(stateKey, state)
	return false
}

func (s *Service) handleThresholdRecoveryEntry(
	host cluster.Host,
	ruleKey, stateKey, metricLabel string,
	value float64,
	unit string,
	ephemeralWhenHealthy bool,
	locale string,
	now time.Time,
	send func(cluster.Host, string, string, string) (bool, bool),
) bool {
	state, exists := s.lookupAlertState(stateKey)
	if !exists && ephemeralWhenHealthy {
		return false
	}
	state.Consecutive = 0
	if !state.Active || !canRecoveryAttempt(state, now) {
		if ephemeralWhenHealthy && !state.Active {
			s.deleteAlertState(stateKey)
			return false
		}
		s.setAlertState(stateKey, state)
		return false
	}
	state.LastAttemptAt = now
	s.setAlertState(stateKey, state)
	success, attempted := send(host, ruleKey, "recovery", resourceAlertMessageWithLabel(host, metricLabel, value, 0, unit, now, locale, true))
	if !attempted {
		state.LastAttemptAt = time.Time{}
		s.setAlertState(stateKey, state)
		return false
	}
	if success {
		state.Active = false
		state.LastNotifiedAt = now
		state.LastValue = value
		s.setAlertState(stateKey, state)
		return true
	}
	s.setAlertState(stateKey, state)
	return false
}

func (s *Service) handleCumulativeThreshold(host cluster.Host, ruleKey string, value uint64, thresholdGiB int, now time.Time, locale string, send func(cluster.Host, string, string, string) (bool, bool)) bool {
	if thresholdGiB <= 0 || thresholdGiB > MaxTrafficTotalThresholdGiB {
		return false
	}
	thresholdBytes := uint64(thresholdGiB) * bytesPerGigabyte
	key := host.ID + ":" + ruleKey
	state, tracked := s.reserveAlertState(key)
	if !tracked {
		return false
	}
	cycle := trafficCycleKey(host)
	if state.TrafficCycle != cycle || (state.TrafficThresholdGiB != 0 && state.TrafficThresholdGiB != thresholdGiB) || (state.LastNetworkBytes > 0 && value < state.LastNetworkBytes) {
		// Network counters are monotonic until an interface, host or agent
		// restarts. A rollback starts a new accumulation cycle and must not
		// generate a misleading recovery message.
		state = alertState{}
	}
	state.TrafficCycle = cycle
	state.TrafficThresholdGiB = thresholdGiB
	state.LastNetworkBytes = value
	state.Consecutive = 0
	if value < thresholdBytes {
		state.Active = false
		state.LastAttemptAt = time.Time{}
		s.setAlertState(key, state)
		return false
	}
	if state.Active || !canAlertAttempt(state, now) {
		s.setAlertState(key, state)
		return false
	}
	state.LastAttemptAt = now
	s.setAlertState(key, state)
	success, attempted := send(host, ruleKey, "alert", cumulativeTrafficAlertMessage(host, ruleKey, value, thresholdBytes, now, locale))
	if !attempted {
		state.LastAttemptAt = time.Time{}
		s.setAlertState(key, state)
		return false
	}
	if success {
		state.Active = true
		state.LastNotifiedAt = now
		s.setAlertState(key, state)
		return true
	}
	s.setAlertState(key, state)
	return false
}

func (s *Service) handleAvailability(host cluster.Host, now time.Time, locale string, send func(cluster.Host, string, string, string) (bool, bool)) bool {
	key := host.ID + ":availability"
	state, tracked := s.reserveAlertState(key)
	if !tracked {
		return false
	}
	unavailable := host.State == cluster.HostStale || host.State == cluster.HostOffline ||
		host.State == cluster.HostAuthFailed || host.State == cluster.HostTLSFailed || host.State == cluster.HostIncompatible
	if host.State != cluster.HostOnline {
		state.RecoverySamples = 0
		state.RecoverySampleAt = time.Time{}
	}
	if !unavailable && host.State != cluster.HostOnline && host.State != cluster.HostDegraded {
		state.Consecutive = 0
		s.setAlertState(key, state)
		return false
	}
	if !unavailable {
		state.Consecutive = 0
		if state.Active && host.State == cluster.HostOnline && host.LastSuccessAt != nil &&
			!host.LastSuccessAt.After(now) && now.Sub(*host.LastSuccessAt) <= 90*time.Second &&
			host.LastSuccessAt.After(state.RecoverySampleAt) {
			state.RecoverySamples = minInt(state.RecoverySamples+1, s.sustain)
			state.RecoverySampleAt = *host.LastSuccessAt
		}
		if !state.Active || host.State != cluster.HostOnline || state.RecoverySamples < s.sustain || !canRecoveryAttempt(state, now) {
			s.setAlertState(key, state)
			return false
		}
		state.LastAttemptAt = now
		s.setAlertState(key, state)
		success, attempted := send(host, "availability", "recovery", availabilityAlertMessage(host, now, locale, true))
		if !attempted {
			state.LastAttemptAt = time.Time{}
			s.setAlertState(key, state)
			return false
		}
		if success {
			state.Active = false
			state.RecoverySamples = 0
			state.RecoverySampleAt = time.Time{}
			state.LastNotifiedAt = now
			s.setAlertState(key, state)
			return true
		}
		s.setAlertState(key, state)
		return false
	}
	state.Consecutive = minInt(state.Consecutive+1, s.sustain)
	if state.Active || state.Consecutive < s.sustain || !canAlertAttempt(state, now) {
		s.setAlertState(key, state)
		return false
	}
	state.LastAttemptAt = now
	s.setAlertState(key, state)
	success, attempted := send(host, "availability", "alert", availabilityAlertMessage(host, now, locale, false))
	if !attempted {
		state.LastAttemptAt = time.Time{}
		s.setAlertState(key, state)
		return false
	}
	if success {
		state.Active = true
		state.LastNotifiedAt = now
		s.setAlertState(key, state)
		return true
	}
	return false
}

func (s *Service) handleSSHLogin(host cluster.Host, event contract.SSHLoginEvent, now time.Time, locale string, send func(cluster.Host, string, string, string) (bool, bool)) bool {
	if !contract.ValidSSHLoginEvent(event) {
		return false
	}
	key := host.ID + ":ssh"
	state, tracked := s.reserveAlertState(key)
	if !tracked {
		return false
	}
	if state.LastEventID == event.ID {
		return false
	}
	if state.LastEventID == "" && state.PendingEventID == "" {
		// The first observation establishes a baseline. Otherwise enabling the
		// feature or restarting a fresh controller would report an old login as
		// a new event.
		state.LastEventID = event.ID
		state.LastNotifiedAt = time.Time{}
		s.setAlertState(key, state)
		return true
	}
	if state.PendingEventID == event.ID && !canAlertAttempt(state, now) {
		return false
	}
	state.PendingEventID = event.ID
	state.LastAttemptAt = now
	s.setAlertState(key, state)
	success, attempted := send(host, "ssh", "info", sshLoginMessage(host, event, now, locale))
	if !attempted {
		state.LastAttemptAt = time.Time{}
		state.PendingEventID = ""
		s.setAlertState(key, state)
		return false
	}
	if success {
		state.LastEventID = event.ID
		state.PendingEventID = ""
		state.LastNotifiedAt = now
		s.setAlertState(key, state)
		return true
	}
	return false
}

func (s *Service) getAlertState(key string) alertState {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.alerts[key]
}

func (s *Service) setAlertState(key string, value alertState) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.alerts[key]; !exists && len(s.alerts) >= MaxAlertStates {
		return
	}
	s.alerts[key] = value
}

func (s *Service) replaceAlertStates(states map[string]alertState) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.alerts = make(map[string]alertState, len(states))
	for key, value := range states {
		s.alerts[key] = value
	}
}

func removeAlertStates(states map[string]alertState, suffix string) {
	for key := range states {
		if strings.HasSuffix(key, suffix) {
			delete(states, key)
		}
	}
}

func (s *Service) pruneHostState(hosts []cluster.Host) bool {
	if len(hosts) == 0 {
		return false
	}
	known := make(map[string]struct{}, len(hosts))
	for _, host := range hosts {
		if host.ID != "" {
			known[host.ID] = struct{}{}
		}
	}
	changed := false
	s.mu.Lock()
	for key := range s.alerts {
		if strings.HasPrefix(key, resourceStatePrefix) {
			continue
		}
		hostID, _, found := strings.Cut(key, ":")
		if !found {
			delete(s.alerts, key)
			changed = true
			continue
		}
		if _, ok := known[hostID]; !ok {
			delete(s.alerts, key)
			changed = true
		}
	}
	for hostID := range s.traffic {
		if _, ok := known[hostID]; !ok {
			delete(s.traffic, hostID)
		}
	}
	for hostID := range s.diskAlertBuckets {
		if _, ok := known[hostID]; !ok {
			delete(s.diskAlertBuckets, hostID)
		}
	}
	s.mu.Unlock()
	return changed
}

func (s *Service) alertStateSnapshot() map[string]alertState {
	s.mu.Lock()
	defer s.mu.Unlock()
	result := make(map[string]alertState, len(s.alerts))
	for key, value := range s.alerts {
		result[key] = value
	}
	return result
}

func (s *Service) trafficRate(host cluster.Host, now time.Time) (float64, bool) {
	if host.LastSnapshot == nil {
		return 0, false
	}
	telemetry := host.LastSnapshot.Telemetry
	if telemetry.Network.ReceivedBytes > uint64(math.MaxInt64) || telemetry.Network.SentBytes > uint64(math.MaxInt64) {
		return 0, false
	}
	sampleAt := host.LastSnapshot.ReceivedAt
	if sampleAt.IsZero() || sampleAt.After(now) {
		sampleAt = now
	}
	current := trafficSample{received: telemetry.Network.ReceivedBytes, sent: telemetry.Network.SentBytes, at: sampleAt}
	s.mu.Lock()
	previous, exists := s.traffic[host.ID]
	s.traffic[host.ID] = current
	s.mu.Unlock()
	if !exists {
		rate := host.LastSnapshot.ReceiveBytesPerSecond + host.LastSnapshot.TransmitBytesPerSecond
		if finiteMetric(rate) && rate > 0 {
			return rate / (1024 * 1024), true
		}
		return 0, false
	}
	if !current.at.After(previous.at) || current.received < previous.received || current.sent < previous.sent {
		return 0, false
	}
	elapsed := current.at.Sub(previous.at).Seconds()
	if elapsed <= 0 {
		return 0, false
	}
	rate := (float64(current.received-previous.received) + float64(current.sent-previous.sent)) / elapsed / (1024 * 1024)
	return rate, finiteMetric(rate)
}

func (s *Service) displayTime(ctx context.Context, value time.Time) time.Time {
	location := value.Location()
	if s.timezone != nil {
		if configured := s.timezone(ctx); configured != nil {
			location = configured
		}
	}
	return value.In(location)
}

func canAlertAttempt(state alertState, now time.Time) bool {
	return state.LastAttemptAt.IsZero() || now.Sub(state.LastAttemptAt) >= alertRetryInterval
}

func canRecoveryAttempt(state alertState, now time.Time) bool {
	if state.LastAttemptAt.IsZero() || !state.LastAttemptAt.After(state.LastNotifiedAt) {
		return true
	}
	return now.Sub(state.LastAttemptAt) >= alertRetryInterval
}

func finiteMetric(value float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0) && value >= 0
}

func cpuMetricAvailable(telemetry contract.HostTelemetry) bool {
	return telemetry.CPU.Cores > 0 && telemetry.CPU.Cores <= 4096 && finiteMetric(telemetry.CPU.UsagePercent) && telemetry.CPU.UsagePercent <= 100
}

func memoryMetricAvailable(telemetry contract.HostTelemetry) bool {
	return telemetry.Memory.TotalBytes > 0 && telemetry.Memory.UsedBytes <= telemetry.Memory.TotalBytes &&
		telemetry.Memory.AvailableBytes <= telemetry.Memory.TotalBytes && finiteMetric(telemetry.Memory.UsagePercent) && telemetry.Memory.UsagePercent <= 100
}

func diskMetricAvailable(telemetry contract.HostTelemetry) bool {
	return telemetry.Disk.TotalBytes > 0 && telemetry.Disk.UsedBytes <= telemetry.Disk.TotalBytes &&
		finiteMetric(telemetry.Disk.UsagePercent) && telemetry.Disk.UsagePercent <= 100
}

func minInt(value, maximum int) int {
	if value > maximum {
		return maximum
	}
	return value
}

func snapshotFromState(state persistedState, channelState telegramState, configured bool, provider Provider, timezone string) Snapshot {
	ready := configured && channelState.HasChat && channelState.TokenFingerprint != "" && channelState.Status == TelegramReady
	channel := ChannelSnapshot{
		Provider: provider, Configured: configured, Ready: ready, Status: channelState.Status,
		BotUsername: channelState.BotUsername, LastCheckedAt: cloneTime(channelState.LastCheckedAt),
		LastSuccessAt: cloneTime(channelState.LastSuccessAt), LastErrorCode: channelState.LastErrorCode,
	}
	telegram := TelegramSnapshot{Status: TelegramNotConfigured}
	if provider == ProviderTelegram {
		telegram = TelegramSnapshot{
			Configured: configured, Ready: ready, Status: channelState.Status,
			BotUsername: channelState.BotUsername, LastCheckedAt: cloneTime(channelState.LastCheckedAt),
			LastSuccessAt: cloneTime(channelState.LastSuccessAt), LastErrorCode: channelState.LastErrorCode,
		}
	}
	return Snapshot{
		Enabled: state.Settings.Enabled, Locale: normalizeNotificationLocale(state.Settings.Locale), Timezone: timezone,
		Rules:    normalizeRules(state.Settings.Rules),
		Provider: provider, Channel: channel, Telegram: telegram,
		ResourceVersion: state.ResourceVersion, UpdatedAt: state.UpdatedAt,
	}
}

func readyTelegramState(token string, bot BotInfo, chatID int64, now time.Time) telegramState {
	return telegramState{
		Binding:          newDestinationBinding(),
		TokenFingerprint: tokenFingerprint(token), BotID: bot.ID, BotUsername: bot.Username,
		ChatID: chatID, HasChat: true, Status: TelegramReady,
		LastCheckedAt: timePtr(now), LastSuccessAt: timePtr(now),
	}
}

func readyRobotState(credential string, now time.Time) telegramState {
	return telegramState{
		Binding:          newDestinationBinding(),
		TokenFingerprint: tokenFingerprint(credential), HasChat: true, Status: TelegramReady,
		LastCheckedAt: timePtr(now), LastSuccessAt: timePtr(now),
	}
}

func configResourceVersion(settings Settings, telegram telegramState) string {
	material := struct {
		Settings         Settings `json:"settings"`
		TokenFingerprint string   `json:"tokenFingerprint,omitempty"`
		BotID            int64    `json:"botId,omitempty"`
		BotUsername      string   `json:"botUsername,omitempty"`
		ChatID           int64    `json:"chatId,omitempty"`
		HasChat          bool     `json:"hasChat,omitempty"`
		Binding          string   `json:"binding,omitempty"`
	}{
		Settings: settings, TokenFingerprint: telegram.TokenFingerprint,
		BotID: telegram.BotID, BotUsername: telegram.BotUsername,
		ChatID: telegram.ChatID, HasChat: telegram.HasChat,
		Binding: telegram.Binding,
	}
	content, _ := json.Marshal(material)
	hash := sha256.Sum256(content)
	return "sha256:" + hex.EncodeToString(hash[:])
}

func cloneTime(value *time.Time) *time.Time {
	if value == nil {
		return nil
	}
	copy := value.UTC()
	return &copy
}

func timePtr(value time.Time) *time.Time {
	value = value.UTC()
	return &value
}

func channelCode(provider Provider, err error) string {
	var typed *Error
	if errors.As(err, &typed) && typed.Code != "" {
		return typed.Code
	}
	switch {
	case errors.Is(err, ErrChatNotFound):
		return "chat_not_found"
	case errors.Is(err, ErrTelegramInvalidToken):
		return "invalid_token"
	case errors.Is(err, ErrTelegramWebhookActive):
		return "webhook_active"
	case errors.Is(err, ErrTelegramUnavailable):
		return "unavailable"
	case errors.Is(err, ErrInvalidCredential):
		return "invalid_credential"
	case errors.Is(err, ErrChannelUnavailable):
		return "unavailable"
	default:
		return string(provider) + "_notification_failed"
	}
}

func resourceAlertMessage(host cluster.Host, ruleKey string, value, threshold float64, unit string, now time.Time, locale string, recovery bool) string {
	return resourceAlertMessageWithLabel(host, localizedMetricLabel(ruleKey, locale), value, threshold, unit, now, locale, recovery)
}

func resourceAlertMessageWithLabel(host cluster.Host, metric string, value, threshold float64, unit string, now time.Time, locale string, recovery bool) string {
	hostName := safeMessageText(host.Name)
	current := formatMetric(value, unit)
	when := formatNotificationTime(now)
	switch locale {
	case "en-US":
		if recovery {
			return fmt.Sprintf("✅ [KPanel Cluster Notice]\n\nHost: %s\nRecovered: %s, current %s\n\nTime: %s", hostName, metric, current, when)
		}
		return fmt.Sprintf("⚠️ [KPanel Cluster Alert]\n\nHost: %s\n%s reached %s\nThreshold: %s\n\nTime: %s", hostName, metric, current, formatMetric(threshold, unit), when)
	case "zh-TW":
		if recovery {
			return fmt.Sprintf("✅ [KPanel 叢集通知]\n\n主機：%s\n已恢復：%s 目前 %s\n\n時間：%s", hostName, metric, current, when)
		}
		return fmt.Sprintf("⚠️ [KPanel 叢集警報]\n\n主機：%s\n%s達到 %s\n閾值：%s\n\n時間：%s", hostName, metric, current, formatMetric(threshold, unit), when)
	default:
		if recovery {
			return fmt.Sprintf("✅ [KPanel 集群通知]\n\n主机：%s\n已恢复：%s 当前 %s\n\n时间：%s", hostName, metric, current, when)
		}
		return fmt.Sprintf("⚠️ [KPanel 集群告警]\n\n主机：%s\n%s达到 %s\n阈值：%s\n\n时间：%s", hostName, metric, current, formatMetric(threshold, unit), when)
	}
}

func cumulativeTrafficAlertMessage(host cluster.Host, ruleKey string, valueBytes, thresholdBytes uint64, now time.Time, locale string) string {
	hostName := safeMessageText(host.Name)
	metric := localizedMetricLabel(ruleKey, locale)
	current := formatNetworkBytes(valueBytes)
	threshold := formatNetworkBytes(thresholdBytes)
	when := formatNotificationTime(now)
	switch locale {
	case "en-US":
		return fmt.Sprintf("⚠️ [KPanel Cluster Alert]\n\nHost: %s\n%s reached %s\nThreshold: %s\n\nTime: %s", hostName, metric, current, threshold, when)
	case "zh-TW":
		return fmt.Sprintf("⚠️ [KPanel 叢集警報]\n\n主機：%s\n%s達到 %s\n閾值：%s\n\n時間：%s", hostName, metric, current, threshold, when)
	default:
		return fmt.Sprintf("⚠️ [KPanel 集群告警]\n\n主机：%s\n%s达到 %s\n阈值：%s\n\n时间：%s", hostName, metric, current, threshold, when)
	}
}

func availabilityAlertMessage(host cluster.Host, now time.Time, locale string, recovery bool) string {
	hostName := safeMessageText(host.Name)
	state := localizedHostStateLabel(host.State, locale)
	when := formatNotificationTime(now)
	switch locale {
	case "en-US":
		if recovery {
			return fmt.Sprintf("✅ [KPanel Cluster Notice]\n\nHost: %s\nConnection recovered, current state: %s\n\nTime: %s", hostName, state, when)
		}
		return fmt.Sprintf("⚠️ [KPanel Cluster Alert]\n\nHost: %s\nHost is temporarily unreachable, current state: %s\n\nTime: %s", hostName, state, when)
	case "zh-TW":
		if recovery {
			return fmt.Sprintf("✅ [KPanel 叢集通知]\n\n主機：%s\n連線已恢復，目前狀態：%s\n\n時間：%s", hostName, state, when)
		}
		return fmt.Sprintf("⚠️ [KPanel 叢集警報]\n\n主機：%s\n主機暫時失聯，目前狀態：%s\n\n時間：%s", hostName, state, when)
	default:
		if recovery {
			return fmt.Sprintf("✅ [KPanel 集群通知]\n\n主机：%s\n连接已恢复，当前状态：%s\n\n时间：%s", hostName, state, when)
		}
		return fmt.Sprintf("⚠️ [KPanel 集群告警]\n\n主机：%s\n主机暂时失联，当前状态：%s\n\n时间：%s", hostName, state, when)
	}
}

func sshLoginMessage(host cluster.Host, event contract.SSHLoginEvent, now time.Time, locale string) string {
	hostName := safeMessageText(host.Name)
	eventTime := formatNotificationTime(event.OccurredAt.In(now.Location()))
	sentAt := formatNotificationTime(now)
	username := safeMessageText(event.Username)
	remoteAddress := safeMessageText(event.RemoteAddress)
	method := safeMessageText(event.Method)
	switch locale {
	case "en-US":
		return fmt.Sprintf("🔐 [KPanel Cluster Notice]\n\nHost: %s\nSSH login: %s\nUser: %s\nSource: %s\nMethod: %s\n\nSent: %s", hostName, eventTime, username, remoteAddress, method, sentAt)
	case "zh-TW":
		return fmt.Sprintf("🔐 [KPanel 叢集通知]\n\n主機：%s\nSSH 登入：%s\n使用者：%s\n來源：%s\n方式：%s\n\n傳送時間：%s", hostName, eventTime, username, remoteAddress, method, sentAt)
	default:
		return fmt.Sprintf("🔐 [KPanel 集群通知]\n\n主机：%s\nSSH 登录：%s\n用户：%s\n来源：%s\n方式：%s\n\n发送时间：%s", hostName, eventTime, username, remoteAddress, method, sentAt)
	}
}

func testMessage(now time.Time, locale string, provider Provider) string {
	when := formatNotificationTime(now)
	channel := providerName(provider, locale)
	switch locale {
	case "en-US":
		return fmt.Sprintf("🧪 [KPanel Cluster Notice]\n\n%s channel test succeeded.\n\nTime: %s", channel, when)
	case "zh-TW":
		return fmt.Sprintf("🧪 [KPanel 叢集通知]\n\n%s 頻道測試成功。\n\n時間：%s", channel, when)
	default:
		return fmt.Sprintf("🧪 [KPanel 集群通知]\n\n%s 通道测试成功。\n\n时间：%s", channel, when)
	}
}

func formatMetric(value float64, unit string) string {
	if unit == "%" {
		return fmt.Sprintf("%.1f%%", value)
	}
	return fmt.Sprintf("%.1f %s", value, unit)
}

// formatNetworkBytes mirrors the desktop widget's binary formatter: 1024
// bytes per step and one decimal place for non-byte units.
func formatNetworkBytes(value uint64) string {
	if value == 0 {
		return "0 B"
	}
	units := []string{"B", "KB", "MB", "GB", "TB", "PB"}
	scaled := float64(value)
	index := 0
	for scaled >= 1024 && index < len(units)-1 {
		scaled /= 1024
		index++
	}
	if index == 0 {
		return fmt.Sprintf("%.0f B", scaled)
	}
	return fmt.Sprintf("%.1f %s", scaled, units[index])
}

func hostStateLabel(value cluster.HostState) string {
	switch value {
	case cluster.HostStale:
		return "数据过期"
	case cluster.HostOffline:
		return "离线"
	case cluster.HostAuthFailed:
		return "授权失败"
	case cluster.HostTLSFailed:
		return "TLS 错误"
	case cluster.HostIncompatible:
		return "协议不兼容"
	case cluster.HostDegraded:
		return "降级"
	case cluster.HostOnline:
		return "在线"
	default:
		return string(value)
	}
}

func localizedMetricLabel(ruleKey, locale string) string {
	labels := map[string]string{
		"cpu": "CPU 使用率", "memory": "内存使用率", "disk": "磁盘使用率",
		"traffic": "网络吞吐", cumulativeTrafficReceivedRuleKey: "累计接收", cumulativeTrafficSentRuleKey: "累计传送",
	}
	if locale == "en-US" {
		return map[string]string{
			"cpu": "CPU usage", "memory": "Memory usage", "disk": "Disk usage",
			"traffic": "Network throughput", cumulativeTrafficReceivedRuleKey: "Cumulative received", cumulativeTrafficSentRuleKey: "Cumulative sent",
		}[ruleKey]
	}
	if locale == "zh-TW" {
		return map[string]string{
			"cpu": "CPU 使用率", "memory": "記憶體使用率", "disk": "磁碟使用率",
			"traffic": "網路吞吐量", cumulativeTrafficReceivedRuleKey: "累計接收", cumulativeTrafficSentRuleKey: "累計傳送",
		}[ruleKey]
	}
	return labels[ruleKey]
}

func localizedHostStateLabel(value cluster.HostState, locale string) string {
	if locale == "en-US" {
		if label := map[cluster.HostState]string{
			cluster.HostStale: "stale data", cluster.HostOffline: "offline",
			cluster.HostAuthFailed: "authorization failed", cluster.HostTLSFailed: "TLS error",
			cluster.HostIncompatible: "protocol incompatible", cluster.HostDegraded: "degraded",
			cluster.HostOnline: "online",
		}[value]; label != "" {
			return label
		}
	}
	if locale == "zh-TW" {
		if label := map[cluster.HostState]string{
			cluster.HostStale: "資料過期", cluster.HostOffline: "離線",
			cluster.HostAuthFailed: "授權失敗", cluster.HostTLSFailed: "TLS 錯誤",
			cluster.HostIncompatible: "協定不相容", cluster.HostDegraded: "降級",
			cluster.HostOnline: "線上",
		}[value]; label != "" {
			return label
		}
	}
	return hostStateLabel(value)
}

func formatNotificationTime(value time.Time) string {
	return value.Format("2006-01-02 15:04:05") + " (" + notificationTimezone(value) + ")"
}

func notificationTimezone(value time.Time) string {
	_, offset := value.Zone()
	sign := "+"
	if offset < 0 {
		sign = "-"
		offset = -offset
	}
	return fmt.Sprintf("UTC%s%02d:%02d", sign, offset/3600, (offset%3600)/60)
}

func safeMessageText(value string) string {
	value = strings.TrimSpace(value)
	value = strings.Map(func(character rune) rune {
		if character < ' ' || character == '\u007f' || unicode.Is(unicode.Cf, character) ||
			character == '\u2028' || character == '\u2029' {
			return -1
		}
		return character
	}, value)
	characters := []rune(value)
	if len(characters) > 240 {
		return string(characters[:240])
	}
	return value
}
