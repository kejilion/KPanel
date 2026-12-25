package cluster

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/kejilion/kejilion-panel/internal/contract"
)

const (
	lightTokenPrefix                        = "kpl1."
	lightEnrollPath                         = "/api/v3/federation/light/enroll"
	lightReportPath                         = "/api/v3/federation/light/report"
	lightReportInterval                     = 30
	maxLightTokenAge                        = time.Hour
	maxLightReportLatencyMilliseconds int64 = 15_000
)

const LightFileCapabilityPath = "/api/v3/federation/light/file-capability"

type lightTokenWire struct {
	Version         int    `json:"v"`
	Origin          string `json:"origin"`
	ID              string `json:"id"`
	Secret          string `json:"secret"`
	ExpiresAt       int64  `json:"expiresAt"`
	TLSPublicKeyPin string `json:"pin,omitempty"`
}

type LightReportAuth struct {
	Source                    string
	NodeID                    string
	Timestamp                 string
	RequestID                 string
	Signature                 string
	ReportLatencyMilliseconds string
}

// LightRequestSignature authenticates low-privilege node reporting and the
// one-time file-capability upgrade. Terminal and file control are authenticated
// by their v2 Noise identities and never reuse this reporting HMAC.
func LightRequestSignature(secret []byte, method, path, nodeID, timestamp, requestID string, body []byte) string {
	bodyHash := sha256.Sum256(body)
	material := strings.Join([]string{
		method, path, nodeID, timestamp, requestID, hex.EncodeToString(bodyHash[:]),
	}, "\n")
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte(material))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (s *Service) CreateLightEnrollment() (LightEnrollment, error) {
	return s.CreateLightEnrollmentForOriginAndName(s.publicURL, "")
}

func (s *Service) CreateLightEnrollmentForOrigin(origin string) (LightEnrollment, error) {
	return s.CreateLightEnrollmentForOriginAndName(origin, "")
}

func (s *Service) CreateLightEnrollmentForOriginAndName(origin, requestedName string) (LightEnrollment, error) {
	return s.CreateLightEnrollmentForOriginAndNameWithTLSPin(origin, requestedName, "")
}

func (s *Service) CreateLightEnrollmentForOriginAndNameWithTLSPin(origin, requestedName, tlsPublicKeyPin string) (LightEnrollment, error) {
	s.mutationMu.Lock()
	defer s.mutationMu.Unlock()
	origin, err := validateLightOrigin(origin)
	if err != nil {
		return LightEnrollment{}, ErrLightHTTPSOrigin
	}
	if tlsPublicKeyPin != "" && !validLightTLSPublicKeyPin(tlsPublicKeyPin) {
		return LightEnrollment{}, ErrPairingCode
	}
	name, err := validateOptionalName(requestedName)
	if err != nil {
		return LightEnrollment{}, err
	}
	now := s.now().UTC()
	id, err := randomHex(16)
	if err != nil {
		return LightEnrollment{}, err
	}
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return LightEnrollment{}, err
	}
	expiresAt := now.Add(5 * time.Minute)
	hash := sha256.Sum256(secret)
	if err := s.light.AddEnrollment(lightEnrollmentRecord{
		ID: id, SecretHash: hex.EncodeToString(hash[:]), ExpiresAt: expiresAt,
	}, now); err != nil {
		return LightEnrollment{}, err
	}
	wire, err := json.Marshal(lightTokenWire{
		Version: 1, Origin: origin, ID: id,
		Secret: base64.RawURLEncoding.EncodeToString(secret), ExpiresAt: expiresAt.Unix(),
		TLSPublicKeyPin: tlsPublicKeyPin,
	})
	if err != nil {
		return LightEnrollment{}, err
	}
	token := lightTokenPrefix + base64.RawURLEncoding.EncodeToString(wire)
	command, err := s.lightEnrollmentCommand(token, name)
	if err != nil {
		return LightEnrollment{}, err
	}
	windowsCommand, _ := s.windowsEnrollmentCommand(token, name)
	return LightEnrollment{ID: id, Command: command, WindowsCommand: windowsCommand, ExpiresAt: expiresAt}, nil
}

func shellSingleQuote(value string) string {
	return "'" + strings.ReplaceAll(value, "'", "'\\''") + "'"
}

func (s *Service) EnrollLightNode(source string, input LightEnrollRequest) (LightEnrollResponse, error) {
	return s.EnrollLightNodeAtOrigin(source, s.publicURL, input)
}

func (s *Service) EnrollLightNodeAtOrigin(
	source string,
	origin string,
	input LightEnrollRequest,
) (LightEnrollResponse, error) {
	s.mutationMu.Lock()
	defer s.mutationMu.Unlock()
	now := s.now().UTC()
	if !s.lightEnrolls.Allow(cleanRateSubject(source), now) {
		return LightEnrollResponse{}, ErrRateLimited
	}
	if err := validateLightPlatformChoice(input.Platform); err != nil {
		return LightEnrollResponse{}, err
	}
	platform := input.Platform
	if platform == "" {
		platform = "linux"
	}
	wire, secret, err := parseLightToken(input.Token, now)
	validatedOrigin, originErr := validateLightOrigin(origin)
	if err != nil || originErr != nil || wire.Origin != validatedOrigin {
		return LightEnrollResponse{}, ErrPairingCode
	}
	name, err := validateOptionalName(input.Name)
	if err != nil {
		return LightEnrollResponse{}, err
	}
	terminalPublicKey, err := decodeTerminalRelayPublicKey(input.TerminalPublicKey)
	if err != nil {
		return LightEnrollResponse{}, ErrPairingCode
	}
	if len(s.store.Hosts())+len(s.storeV2.Hosts())+supportedLightHostCount(s.light.Hosts()) >= MaxHosts {
		return LightEnrollResponse{}, ErrHostLimit
	}
	nodeID := wire.ID
	reportingKey := make([]byte, 32)
	if _, err := rand.Read(reportingKey); err != nil {
		return LightEnrollResponse{}, err
	}
	if name == "" {
		name = "轻量节点 " + nodeID[:8]
	}
	hash := sha256.Sum256(secret)
	if err := s.light.EnrollHost(wire.ID, hex.EncodeToString(hash[:]), lightHostRecord{
		Platform: platform, WindowsCommand: platform == "windows",
		ID: nodeID, Name: name, NodeVersion: cleanDisplayText(input.NodeVersion, 64),
		CreatedAt: now, UpdatedAt: now,
	}, reportingKey, terminalPublicKey, now); err != nil {
		return LightEnrollResponse{}, err
	}
	response := LightEnrollResponse{
		NodeID: nodeID, ReportingKey: base64.RawURLEncoding.EncodeToString(reportingKey),
		ReportInterval: lightReportInterval,
	}
	if len(terminalPublicKey) > 0 {
		response.TerminalPeerPublicKey = base64.RawURLEncoding.EncodeToString(s.nodeIdentityV2.PublicKey)
		response.TargetNodeID = s.store.NodeID()
	}
	return response, nil
}

func (s *Service) AcceptLightReport(auth LightReportAuth, rawBody []byte, input LightReportRequest) (LightReportResponse, error) {
	now := s.now().UTC()
	source := cleanRateSubject(auth.Source)
	if !validID(auth.NodeID) {
		if !s.lightSources.Allow(source, now) {
			return LightReportResponse{}, ErrRateLimited
		}
		return LightReportResponse{}, ErrAuthentication
	}
	if !s.light.HasHost(auth.NodeID) {
		// Keep unknown and retired node IDs from consuming the source budget of
		// active Linux nodes that happen to share the same public IP.
		if !s.lightUnknownSources.Allow(source, now) {
			return LightReportResponse{}, ErrRateLimited
		}
		return LightReportResponse{}, ErrAuthentication
	}
	if !s.lightSources.Allow(source, now) {
		return LightReportResponse{}, ErrRateLimited
	}
	record, _, err := s.authenticateLightRequest(auth, lightReportPath, rawBody, MaxSummaryBytes, now)
	if err != nil {
		return LightReportResponse{}, err
	}
	if !s.lightReports.Allow(auth.NodeID, now) {
		return LightReportResponse{}, ErrRateLimited
	}
	if err := s.replays.Accept(lightNodePrincipal(auth.NodeID), auth.RequestID, now); err != nil {
		return LightReportResponse{}, err
	}
	if err := validateTelemetry(input.Telemetry, now); err != nil {
		return LightReportResponse{}, err
	}
	if len(input.Telemetry.UnavailableMetrics) > 4 {
		return LightReportResponse{}, ErrProtocolMismatch
	}
	for _, metric := range input.Telemetry.UnavailableMetrics {
		switch metric {
		case "load", "swap", "diskIO", "networkConnections":
		default:
			return LightReportResponse{}, ErrProtocolMismatch
		}
	}
	if err := validateLightPlatform(input); err != nil {
		return LightReportResponse{}, err
	}
	if !validLightReportFeatures(input.Capabilities) {
		return LightReportResponse{}, ErrProtocolMismatch
	}
	if err := validateLightPlatformChoice(record.Platform); err != nil {
		return LightReportResponse{}, err
	}
	// Platform is fixed by enrollment, never by the low-privilege reporter.
	if (record.Platform == "windows") != (input.Platform == "windows") {
		return LightReportResponse{}, ErrLightPlatformUnsupported
	}
	latencyMilliseconds := parseLightReportLatency(auth.ReportLatencyMilliseconds)
	if latencyMilliseconds == 0 && record.LastSnapshot != nil {
		// The latency header is optional so an upgraded node can report to an
		// older center. Preserve the last known value when the header is absent
		// or invalid instead of turning a measured value back into zero.
		latencyMilliseconds = max(0, record.LastSnapshot.LatencyMilliseconds)
	}
	snapshot := HostSnapshot{
		Telemetry:           cloneTelemetry(input.Telemetry),
		ReceivedAt:          now,
		LatencyMilliseconds: latencyMilliseconds,
	}
	// Invalid/missing optional health is unknown; it must neither reject core
	// telemetry nor renew the freshness of a previously healthy observation.
	if input.Health != nil && contract.ValidLightNodeHealth(*input.Health, now) && input.Health.RuntimeVersion == input.Telemetry.AgentVersion {
		health := *input.Health
		snapshot.LightHealth = &health
	}
	if _, err := s.light.UpdateReport(auth.NodeID, snapshot, input.Telemetry.AgentVersion, now); err != nil {
		return LightReportResponse{}, err
	}
	s.lightChecks.record(auth.NodeID, hasLightReportFeature(input.Capabilities, MonitoringChecksSyncCapability), now)
	return LightReportResponse{AcceptedAt: now, NextReport: lightReportInterval}, nil
}

// UpgradeLightFileCapability binds a newly generated node-side Noise
// identity to an existing light-node record. The reporting credential proves
// ownership, so the operation does not require a new enrollment token.
func (s *Service) UpgradeLightFileCapability(
	auth LightReportAuth,
	rawBody []byte,
	input LightFileCapabilityRequest,
) (LightFileCapabilityResponse, error) {
	now := s.now().UTC()
	if !s.lightSources.Allow(cleanRateSubject(auth.Source), now) {
		return LightFileCapabilityResponse{}, ErrRateLimited
	}
	record, _, err := s.authenticateLightRequest(auth, LightFileCapabilityPath, rawBody, MaxPairBytes, now)
	if err != nil {
		return LightFileCapabilityResponse{}, err
	}
	if !s.lightReports.Allow(auth.NodeID, now) {
		return LightFileCapabilityResponse{}, ErrRateLimited
	}
	if err := s.replays.Accept(lightNodePrincipal(auth.NodeID), auth.RequestID, now); err != nil {
		return LightFileCapabilityResponse{}, err
	}
	terminalPublicKey, err := decodeTerminalRelayPublicKey(input.TerminalPublicKey)
	if err != nil || len(terminalPublicKey) != 32 {
		return LightFileCapabilityResponse{}, ErrAuthentication
	}
	if err := s.light.SetTerminalPublicKey(record.ID, terminalPublicKey); err != nil {
		return LightFileCapabilityResponse{}, err
	}
	return LightFileCapabilityResponse{
		TerminalPeerPublicKey: base64.RawURLEncoding.EncodeToString(s.nodeIdentityV2.PublicKey),
		TargetNodeID:          s.store.NodeID(),
	}, nil
}

func (s *Service) authenticateLightRequest(
	auth LightReportAuth,
	path string,
	rawBody []byte,
	maxBody int64,
	now time.Time,
) (lightHostRecord, []byte, error) {
	if !validID(auth.NodeID) || !validNonce(auth.RequestID) || len(rawBody) == 0 || int64(len(rawBody)) > maxBody {
		return lightHostRecord{}, nil, ErrAuthentication
	}
	record, err := s.light.Host(auth.NodeID)
	if err != nil || !lightNodePlatformSupported(record) {
		return lightHostRecord{}, nil, ErrAuthentication
	}
	timestamp, err := strconv.ParseInt(auth.Timestamp, 10, 64)
	if err != nil || !lightRequestTimestampWithinWindow(now, timestamp) {
		return lightHostRecord{}, nil, ErrAuthentication
	}
	secret, err := s.light.ReadSecret(record)
	if err != nil {
		return lightHostRecord{}, nil, ErrAuthentication
	}
	expected := LightRequestSignature(secret, "POST", path, auth.NodeID, auth.Timestamp, auth.RequestID, rawBody)
	provided, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(auth.Signature))
	expectedBytes, expectedErr := base64.RawURLEncoding.DecodeString(expected)
	if err != nil || expectedErr != nil || len(provided) != len(expectedBytes) || subtle.ConstantTimeCompare(provided, expectedBytes) != 1 {
		return lightHostRecord{}, nil, ErrAuthentication
	}
	return record, secret, nil
}

func (s *Service) deleteLightHostLocked(id string, input DeleteHostInput) (DeleteHostResult, error) {
	record, err := s.light.Host(id)
	if err != nil {
		return DeleteHostResult{}, err
	}
	if record.ResourceVersion != input.ExpectedResourceVersion {
		return DeleteHostResult{}, ErrConflict
	}
	if err := s.lightBatches.RevokeNode(id); err != nil {
		return DeleteHostResult{}, err
	}
	_, credentialRemoved, err := s.light.DeleteHost(id, input.ExpectedResourceVersion)
	if err != nil {
		return DeleteHostResult{}, err
	}
	if s.lightTerminal != nil {
		s.lightTerminal.deleteNode(id)
	}
	s.fileStreamHub.forgetNode(id)
	s.streams.forgetHost(id)
	if s.lightFile != nil {
		s.lightFile.deleteNode(id)
		s.lightHistory.deleteNode(id)
	}
	s.lightChecks.forget(id)
	return DeleteHostResult{Deleted: true, CredentialRemoved: credentialRemoved}, nil
}

func (s *Service) publicLightHost(record lightHostRecord, now time.Time) Host {
	if !lightNodePlatformSupported(record) {
		return publicLightHostWithCapabilities(record, now, false, false)
	}
	terminalAvailable := false
	if s.lightTerminal != nil && s.lightTerminal.available(record.ID) {
		key, err := s.light.ReadTerminalPublicKey(record)
		terminalAvailable = err == nil && len(key) == 32
	}
	fileAvailable := false
	if s.lightFile != nil && (s.fileStreamHub.available(record.ID) || (!s.fileStreamHub.prefersStream(record.ID) && s.lightFile.available(record.ID))) {
		key, err := s.light.ReadTerminalPublicKey(record)
		fileAvailable = err == nil && len(key) == 32
	}
	host := publicLightHostWithCapabilities(record, now, terminalAvailable, fileAvailable)
	return host
}

func publicLightHost(record lightHostRecord, now time.Time, terminalAvailable bool) Host {
	return publicLightHostWithCapabilities(record, now, terminalAvailable, false)
}

func publicLightHostWithCapabilities(record lightHostRecord, now time.Time, terminalAvailable, fileAvailable bool) Host {
	var health *contract.LightNodeHealth
	if record.LastSnapshot != nil && record.LastSnapshot.LightHealth != nil {
		value := *record.LastSnapshot.LightHealth
		health = &value
	}
	state := HostUnknown
	scope := SummaryScope
	if fileAvailable {
		scope = SummaryTerminalFilesScope
	} else if terminalAvailable {
		scope = SummaryTerminalScope
	}
	if record.LastSnapshot != nil && record.LastSuccessAt != nil {
		since := now.Sub(record.LastSuccessAt.UTC())
		switch {
		case since <= 90*time.Second:
			state = HostOnline
		case since <= 5*time.Minute:
			state = HostStale
		default:
			state = HostOffline
		}
	}
	host := Host{
		LightHealth: health,
		Disks:       snapshotDisks(record.LastSnapshot),
		ID:          record.ID, Name: record.Name, Kind: HostKindLightNode,
		TransportSecurity: TransportSecurityTLS, RemoteNodeID: record.ID,
		FederationProtocol: LightNodeProtocol, PanelVersion: record.NodeVersion,
		Scope: scope, TerminalAvailable: terminalAvailable, FileManagementAvailable: fileAvailable,
		State: state, LastSnapshot: cloneSnapshot(record.LastSnapshot),
		LastAttemptAt: cloneTime(record.LastAttemptAt), LastSuccessAt: cloneTime(record.LastSuccessAt),
		ConsecutiveFailures: record.ConsecutiveFailures, LastErrorCode: record.LastErrorCode,
		LastError: record.LastError, ResourceVersion: record.ResourceVersion,
		CreatedAt: record.CreatedAt, UpdatedAt: record.UpdatedAt,
	}
	applyLightPlatform(&host, record)
	return host
}

func parseLightToken(token string, now time.Time) (lightTokenWire, []byte, error) {
	return parseLightTokenForPrefix(token, lightTokenPrefix, maxLightTokenAge, now)
}

func validLightTLSPublicKeyPin(value string) bool {
	decoded, err := base64.RawURLEncoding.DecodeString(value)
	return err == nil && len(decoded) == sha256.Size && base64.RawURLEncoding.EncodeToString(decoded) == value
}

func validateLightOrigin(value string) (string, error) {
	value = strings.TrimRight(strings.TrimSpace(value), "/")
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.Hostname() == "" ||
		parsed.User != nil || parsed.Opaque != "" || parsed.Path != "" || parsed.RawPath != "" ||
		parsed.RawQuery != "" || parsed.Fragment != "" || parsed.ForceQuery ||
		strings.ContainsAny(parsed.Host, "\r\n\t ") {
		return "", ErrInvalidOrigin
	}
	return value, nil
}

func lightRequestTimestampWithinWindow(now time.Time, timestamp int64) bool {
	const skewSeconds = int64((2 * time.Minute) / time.Second)
	nowUnix := now.Unix()
	if timestamp < nowUnix-skewSeconds || timestamp > nowUnix+skewSeconds {
		return false
	}
	// A wire timestamp has whole-second precision. At the lower boundary,
	// fractional server time would make the request older than the allowed skew.
	return timestamp != nowUnix-skewSeconds || now.Nanosecond() == 0
}

func parseLightReportLatency(value string) int64 {
	latencyMilliseconds, err := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
	if err != nil || latencyMilliseconds <= 0 || latencyMilliseconds > maxLightReportLatencyMilliseconds {
		return 0
	}
	return latencyMilliseconds
}
