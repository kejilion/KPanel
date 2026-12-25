package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/kejilion/kejilion-panel/internal/cluster"
	"github.com/kejilion/kejilion-panel/internal/cluster/sshlogin"
	"github.com/kejilion/kejilion-panel/internal/contract"
	"github.com/kejilion/kejilion-panel/internal/systeminfo"
	"github.com/kejilion/kejilion-panel/internal/version"
)

const (
	lightTokenPrefix      = "kpl1."
	lightBatchTokenPrefix = "kpb1."
	lightEnrollPath       = "/api/v3/federation/light/enroll"
	lightBatchEnrollPath  = cluster.LightBatchEnrollPath
	lightReportPath       = "/api/v3/federation/light/report"
	lightProtocol         = "light-v1"
	maxResponseBytes      = int64(64 << 10)
	maxTokenAge           = time.Hour
	maxBatchTokenAge      = 7 * 24 * time.Hour
)

type nodeConfig struct {
	Capabilities        []string `json:"capabilities,omitempty"`
	EnrollmentTokenHash string   `json:"enrollmentTokenHash,omitempty"`
	WindowsNode         bool     `json:"windowsNode,omitempty"`
	SchemaVersion       int      `json:"schemaVersion"`
	Origin              string   `json:"origin"`
	TLSPublicKeyPin     string   `json:"tlsPublicKeyPin,omitempty"`
	NodeID              string   `json:"nodeId"`
	TargetNodeID        string   `json:"targetNodeId,omitempty"`
	ReportingKey        string   `json:"reportingKey"`
	ReportInterval      int      `json:"reportIntervalSeconds"`
	SSHLogin            bool     `json:"sshLogin,omitempty"`
	Health              bool     `json:"-"`
	ServiceChecks       bool     `json:"-"`
	MultiDisk           bool     `json:"-"`
	ChecksSync          bool     `json:"-"`
}

type tokenWire struct {
	Version         int    `json:"v"`
	Origin          string `json:"origin"`
	ID              string `json:"id"`
	Secret          string `json:"secret"`
	ExpiresAt       int64  `json:"expiresAt"`
	TLSPublicKeyPin string `json:"pin,omitempty"`
}

type enrollRequest struct {
	Platform          string `json:"platform,omitempty"`
	Token             string `json:"token"`
	Name              string `json:"name,omitempty"`
	NodeVersion       string `json:"nodeVersion"`
	TerminalPublicKey string `json:"terminalPublicKey,omitempty"`
	AttemptID         string `json:"attemptId,omitempty"`
}

type enrollmentTarget struct {
	Origin          string
	Path            string
	Batch           bool
	TLSPublicKeyPin string
}

type enrollResponse struct {
	NodeID                string `json:"nodeId"`
	ReportingKey          string `json:"reportingKey"`
	ReportInterval        int    `json:"reportIntervalSeconds"`
	TerminalPeerPublicKey string `json:"terminalPeerPublicKey,omitempty"`
	TargetNodeID          string `json:"targetNodeId,omitempty"`
}

type reportRequest struct {
	Platform     string                    `json:"platform,omitempty"`
	Telemetry    contract.HostTelemetry    `json:"telemetry"`
	Health       *contract.LightNodeHealth `json:"health,omitempty"`
	Capabilities []string                  `json:"capabilities,omitempty"`
}

type reportResponse struct {
	AcceptedAt time.Time `json:"acceptedAt"`
	NextReport int       `json:"nextReportSeconds"`
}

var nodeHTTPClient = newHTTPClient()

func main() {
	if err := run(os.Args[1:]); err != nil {
		slog.Error("kejilion-node stopped", "error", err)
		os.Exit(1)
	}
}

func run(arguments []string) error {
	if err := validateNodeRuntime(runtime.GOOS); err != nil {
		return err
	}
	if handled, err := runPlatformCommand(arguments); handled {
		return err
	}
	if len(arguments) == 1 && arguments[0] == "health" {
		return json.NewEncoder(os.Stdout).Encode(collectLightHealth(context.Background()))
	}
	if len(arguments) == 1 && arguments[0] == "version" {
		if err := maybeMigrateLegacySSHLoginInstall(); err != nil {
			slog.Warn("legacy lightweight node runtime migration was incomplete", "error", err)
		}
		fmt.Printf("%s %s\n", version.Version, lightProtocol)
		return nil
	}
	if len(arguments) == 0 {
		return errors.New("expected enroll, run, terminal-broker, ssh-login-broker, file-broker, interfaces, or version")
	}
	switch arguments[0] {
	case "enroll":
		return runEnroll(arguments[1:])
	case "run":
		return runNode(arguments[1:])
	case "terminal-broker":
		return runTerminalBroker(arguments[1:])
	case "ssh-login-broker":
		return runSSHLoginBroker(arguments[1:])
	case "file-broker":
		return runFileBroker(arguments[1:])
	case "interfaces":
		return runTrafficInterfaces(arguments[1:])
	default:
		return errors.New("unsupported kejilion-node command")
	}
}

func validateNodeRuntime(goos string) error {
	if goos != "linux" && goos != "windows" {
		return errors.New("lightweight nodes require Linux or Windows")
	}
	return nil
}

func runEnroll(arguments []string) error {
	if err := requireEnrollmentIdentity(); err != nil {
		return err
	}
	flags := flag.NewFlagSet("kejilion-node enroll", flag.ContinueOnError)
	token := flags.String("token", "", "local enrollment transport reference (legacy literal accepted)")
	name := flags.String("name", "", "optional display name")
	capabilities := flags.String("capabilities", "", "Windows node capabilities")
	configPath := flags.String("config", defaultConfigPath, "configuration path")
	terminalConfigPath := flags.String("terminal-config", defaultTerminalConfigPath, "root-only terminal configuration path")
	attemptPath := flags.String("attempt-file", "", "root-only resumable batch enrollment state")
	if err := flags.Parse(arguments); err != nil {
		return err
	}
	if flags.NArg() != 0 {
		return errors.New("unexpected enrollment argument")
	}
	selectedCapabilities, err := enrollmentCapabilities(*capabilities)
	if err != nil {
		return err
	}
	resolvedToken, err := readEnrollmentTokenArgument(*token)
	if err != nil {
		return err
	}
	*token = resolvedToken
	target, err := enrollmentTargetFromToken(*token)
	if err != nil {
		return err
	}
	httpClient, err := nodeHTTPClientForOrigin(target.Origin, target.TLSPublicKeyPin)
	if err != nil {
		return err
	}
	terminalKey, err := cluster.GenerateFederationV2Keypair()
	if err != nil {
		return fmt.Errorf("generate terminal identity: %w", err)
	}
	batchAttemptFile := strings.TrimSpace(*attemptPath)
	batchAttempt := batchEnrollmentAttempt{}
	if target.Batch {
		if batchAttemptFile == "" {
			batchAttemptFile = filepath.Join(filepath.Dir(*configPath), "batch-enrollment-attempt.json")
		}
		attempt, privateKey, publicKey, err := prepareBatchEnrollmentAttempt(
			batchAttemptFile,
			strings.TrimSpace(*token),
			strings.TrimSpace(*name),
			terminalKey.Private,
			terminalKey.Public,
		)
		if err != nil {
			return err
		}
		terminalKey.Private = privateKey
		terminalKey.Public = publicKey
		defer clear(privateKey)
		batchAttempt = attempt
	}
	request := enrollRequest{
		Token: strings.TrimSpace(*token), Name: strings.TrimSpace(*name), NodeVersion: version.Version,
		TerminalPublicKey: base64.RawURLEncoding.EncodeToString(terminalKey.Public),
	}
	if runtime.GOOS == "windows" {
		request.Platform = "windows"
	}
	if target.Batch {
		request.AttemptID = batchAttempt.AttemptID
	}
	var response enrollResponse
	status, responseHeaders, err := postJSONWithHTTPClient(context.Background(), httpClient, target.Origin+target.Path, request, nil, &response)
	if err != nil && runtime.GOOS != "windows" && !target.Batch && status == http.StatusBadRequest {
		// A pre-v2 center rejects the optional key field because its decoder is
		// strict. Retry the same one-time token without terminal capability so
		// the node remains telemetry-compatible and never guesses a protocol.
		request.TerminalPublicKey = ""
		response = enrollResponse{}
		status, responseHeaders, err = postJSONWithHTTPClient(context.Background(), httpClient, target.Origin+target.Path, request, nil, &response)
	}
	if err != nil {
		return fmt.Errorf("enroll lightweight node: %w", err)
	}
	if !validHexID(response.NodeID) || response.ReportInterval < 20 || response.ReportInterval > 600 {
		return errors.New("enrollment response is invalid")
	}
	key, err := base64.RawURLEncoding.DecodeString(response.ReportingKey)
	if err != nil || len(key) != 32 {
		return errors.New("enrollment credential is invalid")
	}
	var peerPublicKey []byte
	terminalEnabled := false
	if request.TerminalPublicKey != "" {
		if response.TerminalPeerPublicKey == "" && response.TargetNodeID == "" {
			// A compatible old center may ignore the optional capability field
			// instead of rejecting it. Keep telemetry working, but do not leave a
			// local root broker with an unpaired identity.
			request.TerminalPublicKey = ""
		} else {
			peerPublicKey, err = decodeTerminalKey(response.TerminalPeerPublicKey)
			if err != nil || !validHexID(response.TargetNodeID) {
				return errors.New("enrollment terminal capability is invalid")
			}
			terminalEnabled = true
		}
	}
	if err := requireEnrollmentCenter(responseHeaders); err != nil {
		return err
	}
	config := nodeConfig{
		Capabilities: selectedCapabilities, WindowsNode: runtime.GOOS == "windows",
		SchemaVersion: 1, Origin: target.Origin, TLSPublicKeyPin: target.TLSPublicKeyPin, NodeID: response.NodeID,
		ReportingKey: response.ReportingKey, ReportInterval: response.ReportInterval,
		SSHLogin:      hasResponseCapability(responseHeaders, cluster.SSHLoginCapability),
		Health:        hasResponseCapability(responseHeaders, cluster.LightHealthCapability),
		ServiceChecks: hasResponseCapability(responseHeaders, cluster.ServiceChecksCapability),
		MultiDisk:     hasResponseCapability(responseHeaders, cluster.MultiDiskCapability),
		ChecksSync:    hasResponseCapability(responseHeaders, cluster.MonitoringChecksSyncCapability),
	}
	if runtime.GOOS == "windows" {
		digest := sha256.Sum256([]byte(strings.TrimSpace(*token)))
		config.EnrollmentTokenHash = hex.EncodeToString(digest[:])
	}
	if terminalEnabled {
		config.TargetNodeID = response.TargetNodeID
	}
	if err := writeConfigAtomic(*configPath, config); err != nil {
		return err
	}
	if terminalEnabled {
		terminalConfig := terminalConfig{
			SchemaVersion: 1,
			PrivateKey:    base64.RawURLEncoding.EncodeToString(terminalKey.Private),
			PublicKey:     base64.RawURLEncoding.EncodeToString(terminalKey.Public),
			PeerPublicKey: base64.RawURLEncoding.EncodeToString(peerPublicKey),
		}
		if err := writeTerminalConfigAtomic(*terminalConfigPath, terminalConfig); err != nil {
			return err
		}
	} else if err := removeTerminalConfig(*terminalConfigPath); err != nil {
		return err
	}
	if target.Batch {
		if err := removeBatchEnrollmentAttempt(batchAttemptFile); err != nil {
			return fmt.Errorf("remove completed batch enrollment state: %w", err)
		}
	}
	fmt.Printf("KPanel lightweight node enrolled: %s\n", response.NodeID)
	return nil
}

func runNode(arguments []string) error {
	flags := flag.NewFlagSet("kejilion-node run", flag.ContinueOnError)
	configPath := flags.String("config", defaultConfigPath, "configuration path")
	if err := flags.Parse(arguments); err != nil {
		return err
	}
	if flags.NArg() != 0 {
		return errors.New("unexpected run argument")
	}
	config, secret, err := readConfig(*configPath)
	if err != nil {
		return err
	}
	ctx, stop := nodeSignalContext()
	defer stop()
	collector := systeminfo.NewCollector()
	collector.PublicNetworkCacheTTL = 30 * time.Minute
	// The telemetry service has no writable state, so the continuity offset
	// lives in memory only.
	if runtime.GOOS == "linux" {
		collector.TrafficSelectionPath = defaultTrafficSelectionPath
	}
	sshReader := sshlogin.NewReader(sshlogin.Config{EventPath: sshlogin.EventPath})
	interval := time.Duration(config.ReportInterval) * time.Second
	backoff := time.Second
	var lastReportLatencyMilliseconds int64
	var hasReportLatency bool
	for {
		var previousReportLatency *int64
		if hasReportLatency {
			previousReportLatency = &lastReportLatencyMilliseconds
		}
		updatedConfig, measuredLatency, err := collectAndReport(ctx, collector, config, secret, sshReader, previousReportLatency)
		if err == nil {
			config = updatedConfig
			lastReportLatencyMilliseconds = measuredLatency
			hasReportLatency = true
			backoff = time.Second
			if !waitContext(ctx, interval) {
				return nil
			}
			continue
		}
		slog.Warn("lightweight report failed", "error", err)
		if !waitContext(ctx, backoff) {
			return nil
		}
		if backoff < interval {
			backoff *= 2
			if backoff > interval {
				backoff = interval
			}
		}
	}
}

func collectAndReport(
	parent context.Context,
	collector *systeminfo.Collector,
	config nodeConfig,
	secret []byte,
	sshReader *sshlogin.Reader,
	previousReportLatency *int64,
) (nodeConfig, int64, error) {
	ctx, cancel := context.WithTimeout(parent, 15*time.Second)
	defer cancel()
	summary, collectErr := collector.CollectTelemetry(ctx)
	if collectErr != nil && (runtime.GOOS == "windows" || summary.Hostname == "") {
		return config, 0, fmt.Errorf("collect host telemetry: %w", collectErr)
	}
	disk := contract.SelectPrimaryDisk(summary.Disks)
	var disks []contract.DiskSummary
	if config.MultiDisk {
		disks = contract.BoundDiskSummaries(summary.Disks)
	}
	var sshLogin *contract.SSHLoginEvent
	if config.SSHLogin {
		var sshErr error
		if sshReader != nil {
			sshLogin, sshErr = latestPlatformLogin(ctx, sshReader)
		} else {
			sshErr = errors.New("SSH login reader is unavailable")
		}
		if sshErr != nil {
			slog.Warn("lightweight SSH login event unavailable", "error", sshErr)
		}
	}
	payload := reportRequest{Telemetry: contract.HostTelemetry{
		AgentVersion: version.Version, AgentProtocolVersion: lightProtocol,
		Hostname: summary.Hostname, OS: summary.OS, OSID: summary.OSID, OSLike: summary.OSLike,
		Kernel: summary.Kernel, Architecture: summary.Architecture, UptimeSeconds: summary.UptimeSeconds,
		UnavailableMetrics: append([]string(nil), summary.UnavailableMetrics...),
		Load:               summary.Load, CPU: summary.CPU, Memory: summary.Memory, Disk: disk, Disks: disks,
		Network: summary.Network, PublicNetwork: summary.PublicNetwork, SSHLogin: sshLogin, CollectedAt: summary.CollectedAt,
	}}
	applyPlatformReport(&payload, config)
	if config.Health {
		payload.Health = collectLightHealth(ctx)
	}
	if config.ServiceChecks {
		payload.Telemetry.ServiceChecks = readNodeCheckStatus()
	}
	payload.Capabilities = nodeReportCapabilities(config)
	return sendLightReport(ctx, config, secret, payload, previousReportLatency)
}

func sendLightReport(ctx context.Context, config nodeConfig, secret []byte, payload reportRequest, previousReportLatency *int64) (nodeConfig, int64, error) {
	httpClient, err := nodeHTTPClientForOrigin(config.Origin, config.TLSPublicKeyPin)
	if err != nil {
		return config, 0, err
	}
	if !config.ServiceChecks {
		payload.Telemetry.ServiceChecks = nil
	}
	if !config.MultiDisk {
		payload.Telemetry.Disks = nil
	}
	if !config.Health {
		payload.Health = nil
	}
	if !config.ChecksSync {
		payload.Capabilities = nil
	}
	body, err := marshalBoundedLightReport(payload, cluster.MaxSummaryBytes)
	if err != nil {
		return config, 0, err
	}
	headers, err := signedLightNodeHeaders(config, lightReportPath, body, secret, previousReportLatency)
	if err != nil {
		return config, 0, err
	}
	var response reportResponse
	requestStartedAt := time.Now()
	status, responseHeaders, err := postRawJSONWithHTTPClient(ctx, httpClient, config.Origin+lightReportPath, body, headers, &response)
	if err != nil && (config.SSHLogin || config.Health || config.ServiceChecks || config.MultiDisk || config.ChecksSync) && shouldRetryLightReportWithoutSSHLogin(status) {
		payload.Telemetry.SSHLogin = nil
		payload.Telemetry.ServiceChecks = nil
		payload.Telemetry.Disks = nil
		payload.Health = nil
		payload.Capabilities = nil
		body, err = json.Marshal(payload)
		if err == nil {
			headers, err = signedLightNodeHeaders(config, lightReportPath, body, secret, previousReportLatency)
		}
		if err == nil {
			response = reportResponse{}
			_, responseHeaders, err = postRawJSONWithHTTPClient(ctx, httpClient, config.Origin+lightReportPath, body, headers, &response)
		}
	}
	if err != nil {
		return config, 0, err
	}
	return enableSSHLoginCapability(config, responseHeaders), elapsedMilliseconds(time.Since(requestStartedAt)), nil
}

func marshalBoundedLightReport(payload reportRequest, maxBytes int) ([]byte, error) {
	body, err := json.Marshal(payload)
	if err != nil || maxBytes <= 0 || len(body) <= maxBytes {
		return body, err
	}
	if len(payload.Telemetry.Disks) > 0 {
		payload.Telemetry.Disks = nil
		body, err = json.Marshal(payload)
		if err != nil || len(body) <= maxBytes {
			return body, err
		}
	}
	if payload.Telemetry.ServiceChecks != nil {
		payload.Telemetry.ServiceChecks = nil
		body, err = json.Marshal(payload)
		if err != nil || len(body) <= maxBytes {
			return body, err
		}
	}
	if payload.Health != nil {
		payload.Health = nil
		body, err = json.Marshal(payload)
	}
	return body, err
}

func enableSSHLoginCapability(config nodeConfig, headers http.Header) nodeConfig {
	config.SSHLogin = hasResponseCapability(headers, cluster.SSHLoginCapability)
	config.Health = hasResponseCapability(headers, cluster.LightHealthCapability)
	config.ServiceChecks = hasResponseCapability(headers, cluster.ServiceChecksCapability)
	config.MultiDisk = hasResponseCapability(headers, cluster.MultiDiskCapability)
	config.ChecksSync = hasResponseCapability(headers, cluster.MonitoringChecksSyncCapability)
	return config
}

// nodeReportCapabilities lists the optional features this node tells the
// center about. Checks sync rides the root broker's history relay, which a
// Windows node runs only when file management was enabled at installation.
func nodeReportCapabilities(config nodeConfig) []string {
	if !config.ChecksSync || (runtime.GOOS == "windows" && !slices.Contains(config.Capabilities, "files")) {
		return nil
	}
	return []string{cluster.MonitoringChecksSyncCapability}
}

func shouldRetryLightReportWithoutSSHLogin(status int) bool {
	return status == http.StatusBadRequest ||
		status == http.StatusUnprocessableEntity ||
		status == http.StatusRequestEntityTooLarge
}

func signedLightNodeHeaders(
	config nodeConfig,
	path string,
	body []byte,
	secret []byte,
	previousReportLatency *int64,
) (map[string]string, error) {
	timestamp := strconv.FormatInt(time.Now().UTC().Unix(), 10)
	requestID, err := randomHex(16)
	if err != nil {
		return nil, err
	}
	headers := map[string]string{
		"X-KPanel-Light-Node-ID": config.NodeID,
		"X-KPanel-Timestamp":     timestamp,
		"X-KPanel-Request-ID":    requestID,
		"X-KPanel-Signature":     cluster.LightRequestSignature(secret, http.MethodPost, path, config.NodeID, timestamp, requestID, body),
	}
	if previousReportLatency != nil && *previousReportLatency > 0 {
		headers[cluster.LightReportLatencyHeader] = strconv.FormatInt(*previousReportLatency, 10)
	}
	return headers, nil
}

func elapsedMilliseconds(duration time.Duration) int64 {
	if duration <= 0 {
		return 0
	}
	milliseconds := duration.Milliseconds()
	if milliseconds == 0 {
		return 1
	}
	return milliseconds
}

func originFromToken(token string) (string, error) {
	target, err := enrollmentTargetFromToken(token)
	return target.Origin, err
}

func enrollmentTargetFromToken(token string) (enrollmentTarget, error) {
	token = strings.TrimSpace(token)
	prefix := ""
	maximumAge := time.Duration(0)
	target := enrollmentTarget{}
	switch {
	case strings.HasPrefix(token, lightTokenPrefix):
		prefix, maximumAge = lightTokenPrefix, maxTokenAge
		target.Path = lightEnrollPath
	case strings.HasPrefix(token, lightBatchTokenPrefix):
		prefix, maximumAge = lightBatchTokenPrefix, maxBatchTokenAge
		target.Path = lightBatchEnrollPath
		target.Batch = true
	default:
		return enrollmentTarget{}, errors.New("enrollment token is invalid")
	}
	if len(token) > 2048 {
		return enrollmentTarget{}, errors.New("enrollment token is invalid")
	}
	content, err := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(token, prefix))
	if err != nil || len(content) > 1536 {
		return enrollmentTarget{}, errors.New("enrollment token is invalid")
	}
	var wire tokenWire
	decoder := json.NewDecoder(bytes.NewReader(content))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&wire); err != nil {
		return enrollmentTarget{}, errors.New("enrollment token is invalid")
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		return enrollmentTarget{}, errors.New("enrollment token is invalid")
	}
	now := time.Now().UTC()
	expiresAt := time.Unix(wire.ExpiresAt, 0).UTC()
	if wire.Version != 1 || !validHexID(wire.ID) || !expiresAt.After(now) || expiresAt.After(now.Add(maximumAge)) {
		return enrollmentTarget{}, errors.New("enrollment token is invalid or expired")
	}
	secret, err := base64.RawURLEncoding.DecodeString(wire.Secret)
	if err != nil || len(secret) != 32 {
		return enrollmentTarget{}, errors.New("enrollment token is invalid")
	}
	if wire.TLSPublicKeyPin != "" {
		if _, err := decodeTLSPublicKeyPin(wire.TLSPublicKeyPin); err != nil {
			return enrollmentTarget{}, errors.New("enrollment token is invalid")
		}
	}
	target.Origin, err = validateHTTPSOrigin(wire.Origin)
	target.TLSPublicKeyPin = wire.TLSPublicKeyPin
	return target, err
}

func readConfig(path string) (nodeConfig, []byte, error) {
	if !filepath.IsAbs(path) {
		return nodeConfig{}, nil, errors.New("configuration path must be absolute")
	}
	before, err := os.Lstat(path)
	if err != nil || !before.Mode().IsRegular() {
		return nodeConfig{}, nil, errors.New("configuration file is unavailable")
	}
	file, err := os.Open(path)
	if err != nil {
		return nodeConfig{}, nil, err
	}
	defer file.Close()
	if err := validatePlatformConfig(file, false); err != nil {
		return nodeConfig{}, nil, err
	}
	after, err := file.Stat()
	if err != nil || !os.SameFile(before, after) || after.Size() > 8192 {
		return nodeConfig{}, nil, errors.New("configuration file is invalid")
	}
	content, err := io.ReadAll(io.LimitReader(file, 8193))
	if err != nil || len(content) > 8192 {
		return nodeConfig{}, nil, errors.New("configuration file is invalid")
	}
	var config nodeConfig
	decoder := json.NewDecoder(bytes.NewReader(content))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&config); err != nil {
		return nodeConfig{}, nil, errors.New("configuration file is invalid")
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		return nodeConfig{}, nil, errors.New("configuration file is invalid")
	}
	origin, err := validateHTTPSOrigin(config.Origin)
	key, keyErr := base64.RawURLEncoding.DecodeString(config.ReportingKey)
	if err != nil || keyErr != nil || origin != config.Origin || config.SchemaVersion != 1 ||
		!validHexID(config.NodeID) || (config.TargetNodeID != "" && !validHexID(config.TargetNodeID)) ||
		len(key) != 32 || config.ReportInterval < 20 || config.ReportInterval > 600 ||
		(config.TLSPublicKeyPin != "" && !validLightNodeTLSPublicKeyPin(config.TLSPublicKeyPin)) {
		return nodeConfig{}, nil, errors.New("configuration file is invalid")
	}
	return config, key, nil
}

func writeConfigAtomic(path string, config nodeConfig) error {
	if handled, err := writePlatformConfig(path, config, false); handled {
		return err
	}
	if !filepath.IsAbs(path) {
		return errors.New("configuration path must be absolute")
	}
	previous, err := os.Lstat(path)
	if err == nil && !previous.Mode().IsRegular() {
		return errors.New("configuration target is not a regular file")
	} else if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if runtime.GOOS != "windows" && previous != nil && previous.Mode().Perm()&0o137 != 0 {
		return errors.New("configuration target permissions are unsafe")
	}
	directory := filepath.Dir(path)
	if err := os.MkdirAll(directory, 0o750); err != nil {
		return err
	}
	content, err := json.Marshal(config)
	if err != nil {
		return err
	}
	temporary, err := os.OpenFile(filepath.Join(directory, ".node.json.tmp-"+strconv.FormatInt(time.Now().UnixNano(), 10)), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	temporaryName := temporary.Name()
	defer os.Remove(temporaryName)
	if err := preserveNodeConfigAccess(temporary, previous); err != nil {
		_ = temporary.Close()
		return err
	}
	if _, err := temporary.Write(append(content, '\n')); err != nil {
		temporary.Close()
		return err
	}
	if err := temporary.Sync(); err != nil {
		temporary.Close()
		return err
	}
	if err := temporary.Close(); err != nil {
		return err
	}
	if err := os.Rename(temporaryName, path); err != nil {
		return err
	}
	if runtime.GOOS != "windows" {
		directoryHandle, err := os.Open(directory)
		if err != nil {
			return err
		}
		defer directoryHandle.Close()
		if err := directoryHandle.Sync(); err != nil {
			return err
		}
	}
	return nil
}

func postJSON(ctx context.Context, endpoint string, input any, headers map[string]string, output any) error {
	_, err := postJSONWithStatus(ctx, endpoint, input, headers, output)
	return err
}

func postJSONWithStatus(ctx context.Context, endpoint string, input any, headers map[string]string, output any) (int, error) {
	body, err := json.Marshal(input)
	if err != nil {
		return 0, err
	}
	status, _, err := postRawJSONWithStatusAndHeaders(ctx, endpoint, body, headers, output)
	return status, err
}

func postRawJSON(ctx context.Context, endpoint string, body []byte, headers map[string]string, output any) error {
	_, err := postRawJSONWithStatus(ctx, endpoint, body, headers, output)
	return err
}

func postRawJSONWithStatus(ctx context.Context, endpoint string, body []byte, headers map[string]string, output any) (int, error) {
	status, _, err := postRawJSONWithStatusAndHeaders(ctx, endpoint, body, headers, output)
	return status, err
}

func postJSONWithStatusAndHeaders(ctx context.Context, endpoint string, input any, headers map[string]string, output any) (int, http.Header, error) {
	return postJSONWithHTTPClient(ctx, nodeHTTPClient, endpoint, input, headers, output)
}

func postJSONWithHTTPClient(ctx context.Context, client *http.Client, endpoint string, input any, headers map[string]string, output any) (int, http.Header, error) {
	body, err := json.Marshal(input)
	if err != nil {
		return 0, nil, err
	}
	return postRawJSONWithHTTPClient(ctx, client, endpoint, body, headers, output)
}

func postRawJSONWithStatusAndHeaders(ctx context.Context, endpoint string, body []byte, headers map[string]string, output any) (int, http.Header, error) {
	return postRawJSONWithHTTPClient(ctx, nodeHTTPClient, endpoint, body, headers, output)
}

func postRawJSONWithHTTPClient(ctx context.Context, client *http.Client, endpoint string, body []byte, headers map[string]string, output any) (int, http.Header, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return 0, nil, err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("User-Agent", "KPanel-Light-Node/"+version.Version)
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	if client == nil {
		client = nodeHTTPClient
	}
	response, err := client.Do(request)
	if err != nil {
		return 0, nil, err
	}
	defer response.Body.Close()
	responseHeaders := response.Header.Clone()
	content, err := io.ReadAll(io.LimitReader(response.Body, maxResponseBytes+1))
	if err != nil || int64(len(content)) > maxResponseBytes {
		return response.StatusCode, responseHeaders, errors.New("server response is invalid")
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return response.StatusCode, responseHeaders, fmt.Errorf("server returned HTTP %d", response.StatusCode)
	}
	decoder := json.NewDecoder(bytes.NewReader(content))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(output); err != nil {
		return response.StatusCode, responseHeaders, errors.New("server response is invalid")
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		return response.StatusCode, responseHeaders, errors.New("server response is invalid")
	}
	return response.StatusCode, responseHeaders, nil
}

func hasResponseCapability(headers http.Header, capability string) bool {
	if capability == "" {
		return false
	}
	value := headers.Get(cluster.LightResponseCapabilitiesHeader)
	if len(value) > 256 {
		return false
	}
	for _, item := range strings.Split(value, ",") {
		if strings.TrimSpace(item) == capability {
			return true
		}
	}
	return false
}

func validateHTTPSOrigin(value string) (string, error) {
	value = strings.TrimRight(strings.TrimSpace(value), "/")
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.Hostname() == "" ||
		parsed.User != nil || parsed.Opaque != "" || parsed.Path != "" || parsed.RawPath != "" ||
		parsed.RawQuery != "" || parsed.Fragment != "" || parsed.ForceQuery || strings.ContainsAny(parsed.Host, "\r\n\t ") {
		return "", errors.New("KPanel origin must be an HTTPS origin")
	}
	return value, nil
}

func validHexID(value string) bool {
	if len(value) != 32 {
		return false
	}
	decoded, err := hex.DecodeString(value)
	return err == nil && len(decoded) == 16
}

func randomHex(size int) (string, error) {
	value := make([]byte, size)
	if _, err := rand.Read(value); err != nil {
		return "", err
	}
	return hex.EncodeToString(value), nil
}

func waitContext(ctx context.Context, duration time.Duration) bool {
	timer := time.NewTimer(duration)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}
