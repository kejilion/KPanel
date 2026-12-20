package dockerx

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"net"
	"net/http"
	"net/url"
	"os"
	pathpkg "path"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/kejilion/kejilion-panel/internal/contract"
	"github.com/kejilion/kejilion-panel/internal/redact"
)

const (
	maxJSONBytes = 16 << 20
	maxLogBytes  = 1 << 20
	maxLogTail   = 1000
)

// Go expands counted repetitions when compiling regexps. For anchored ASCII
// patterns each accepted character is one byte, so cap the length up front.
type boundedASCII struct {
	maxBytes int
	pattern  *regexp.Regexp
}

func (p boundedASCII) MatchString(s string) bool {
	return len(s) <= p.maxBytes && p.pattern.MatchString(s)
}

var containerIDPattern = boundedASCII{64, regexp.MustCompile(`^[a-fA-F0-9]{12,}$`)}

type Client struct {
	httpClient            *http.Client
	baseURL               string
	webRoot               string
	appRoot               string
	stateRoot             string
	daemonConfigPath      string
	restartDocker         func(context.Context) error
	hostCommand           func(context.Context, string, ...string) ([]byte, error)
	composeCommand        func(context.Context, ...string) ([]byte, error)
	iptablesRulesPath     string
	ip6tablesRulesPath    string
	now                   func() time.Time
	lifecycle             sync.Mutex
	jobStart              sync.Mutex
	jobs                  *dockerJobRegistry
	pidFile               string
	allowSocketActivation bool
	imageUpdateCountry    func(context.Context) (string, error)
	containersMu          sync.Mutex
	containersCall        *containersCall
	terminalRecoveryMu    sync.Mutex
	terminalRecoveryDone  bool
}

type ImageSummary struct {
	ID              string   `json:"id"`
	RepoTags        []string `json:"repoTags"`
	RepoDigests     []string `json:"repoDigests"`
	CreatedAt       int64    `json:"createdAt"`
	SizeBytes       int64    `json:"sizeBytes"`
	Containers      int64    `json:"containers"`
	ResourceVersion string   `json:"resourceVersion"`
}

type NetworkSummary struct {
	ID              string    `json:"id"`
	Name            string    `json:"name"`
	Driver          string    `json:"driver"`
	Scope           string    `json:"scope"`
	Internal        bool      `json:"internal"`
	Attachable      bool      `json:"attachable"`
	ContainerCount  int       `json:"containerCount"`
	CreatedAt       time.Time `json:"createdAt,omitempty"`
	ResourceVersion string    `json:"resourceVersion"`
}

type VolumeSummary struct {
	Name            string `json:"name"`
	Driver          string `json:"driver"`
	Scope           string `json:"scope"`
	Mountpoint      string `json:"mountpoint,omitempty"`
	CreatedAt       string `json:"createdAt,omitempty"`
	ResourceVersion string `json:"resourceVersion"`
}

type Logs struct {
	ContainerID string    `json:"containerId"`
	Lines       []string  `json:"lines"`
	Tail        int       `json:"tail"`
	Truncated   bool      `json:"truncated"`
	CollectedAt time.Time `json:"collectedAt"`
}

type ActionResult struct {
	ContainerID     string `json:"containerId"`
	Action          string `json:"action"`
	Status          string `json:"status"`
	ResourceVersion string `json:"resourceVersion"`
}

func New(socketPath, webRoot, stateRoot string) *Client {
	dialer := &net.Dialer{Timeout: 3 * time.Second, KeepAlive: 30 * time.Second}
	client := &Client{
		baseURL:            "http://docker",
		webRoot:            cleanLinuxPath(webRoot, "/home/web"),
		appRoot:            "/home/docker",
		stateRoot:          cleanLinuxPath(stateRoot, "/var/lib/kejilion-panel"),
		daemonConfigPath:   "/etc/docker/daemon.json",
		restartDocker:      restartDockerDaemon,
		hostCommand:        runFixedDockerHostCommand,
		composeCommand:     runFixedDockerComposeCommand,
		iptablesRulesPath:  "/etc/iptables/rules.v4",
		ip6tablesRulesPath: "/etc/iptables/rules.v6",
		now:                time.Now,
		pidFile:            "/run/docker.pid",
	}
	transport := &http.Transport{
		DisableCompression: true,
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			if !client.allowSocketActivation && !daemonProcessRunning(client.pidFile) {
				return nil, ErrDockerNotRunning
			}
			return dialer.DialContext(ctx, "unix", socketPath)
		},
		MaxIdleConns:        32,
		MaxIdleConnsPerHost: 16,
		IdleConnTimeout:     30 * time.Second,
		TLSHandshakeTimeout: 3 * time.Second,
	}
	client.httpClient = &http.Client{Transport: transport, Timeout: 15 * time.Second}
	return client
}

// ConfigureDaemonAccess keeps observation side-effect free by default. When
// socket activation is disabled, a live dockerd process matching pidFile must
// be present before a Unix Socket connection is attempted.
func (c *Client) ConfigureDaemonAccess(pidFile string, allowSocketActivation bool) {
	c.pidFile = cleanLinuxPath(pidFile, "/run/docker.pid")
	c.allowSocketActivation = allowSocketActivation
}

// ConfigureImageUpdateFallback enables the fixed Docker Hub acceleration
// fallback used by update checks. The resolver is deliberately configured by
// the Agent so update checks can reuse its cached public-network identity
// instead of creating a second country lookup or background poller.
func (c *Client) ConfigureImageUpdateFallback(
	country func(context.Context) (string, error),
) {
	c.imageUpdateCountry = country
}

func (c *Client) Ping(ctx context.Context) error {
	var value string
	if err := c.getText(ctx, "/_ping", 64, &value); err != nil {
		return err
	}
	if strings.TrimSpace(value) != "OK" {
		return fmt.Errorf("unexpected Docker ping response")
	}
	return nil
}

func (c *Client) Summary(ctx context.Context) (contract.DockerSummary, error) {
	var raw struct {
		ServerVersion     string `json:"ServerVersion"`
		Containers        int    `json:"Containers"`
		ContainersRunning int    `json:"ContainersRunning"`
		ContainersPaused  int    `json:"ContainersPaused"`
		ContainersStopped int    `json:"ContainersStopped"`
		Images            int    `json:"Images"`
	}
	if err := c.getJSON(ctx, "/info", &raw); err != nil {
		return contract.DockerSummary{Available: false, CollectedAt: c.now().UTC()}, err
	}
	return contract.DockerSummary{
		Available:     true,
		ServerVersion: raw.ServerVersion,
		Containers:    raw.Containers,
		Running:       raw.ContainersRunning,
		Paused:        raw.ContainersPaused,
		Stopped:       raw.ContainersStopped,
		Images:        raw.Images,
		CollectedAt:   c.now().UTC(),
	}, nil
}

// ContainersForImageUpdate only locates an application's container. Its list
// versions and capabilities must never authorize mutations; the shared checker
// inspects the selected container again to establish its actual image identity.
func (c *Client) ContainersForImageUpdate(ctx context.Context) ([]contract.ContainerSummary, error) {
	return c.ContainerListSummaries(ctx)
}

// ContainerListSummaries answers label, compose-membership, and runtime-port
// questions from one list request with no per-container inspect. Its versions
// and empty AllowedActions never authorize a mutation; action paths inspect
// the chosen container again.
func (c *Client) ContainerListSummaries(ctx context.Context) ([]contract.ContainerSummary, error) {
	var raw []containerListItem
	if err := c.getJSON(ctx, "/containers/json?all=1&size=0", &raw); err != nil {
		return nil, err
	}
	result := make([]contract.ContainerSummary, 0, len(raw))
	for _, item := range raw {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		result = append(result, c.summaryFromList(item))
	}
	return result, nil
}

// Containers returns inspect-backed summaries whose versions and actions the
// action paths trust. Concurrent callers share one list+inspect pass instead
// of multiplying the per-container fan-out.
func (c *Client) Containers(ctx context.Context) ([]contract.ContainerSummary, error) {
	c.containersMu.Lock()
	call := c.containersCall
	if call == nil {
		call = &containersCall{done: make(chan struct{})}
		c.containersCall = call
		// The shared pass must not die with whichever caller started it; it
		// is still bounded by the HTTP client's own timeouts.
		sharedContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), containersSharedTimeout)
		go func() {
			defer cancel()
			call.result, call.err = c.inspectContainers(sharedContext)
			c.containersMu.Lock()
			c.containersCall = nil
			c.containersMu.Unlock()
			close(call.done)
		}()
	}
	c.containersMu.Unlock()
	select {
	case <-call.done:
		if call.err != nil {
			return nil, call.err
		}
		return slices.Clone(call.result), nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

type containersCall struct {
	done   chan struct{}
	result []contract.ContainerSummary
	err    error
}

const containersSharedTimeout = 60 * time.Second

func (c *Client) inspectContainers(ctx context.Context) ([]contract.ContainerSummary, error) {
	var raw []containerListItem
	if err := c.getJSON(ctx, "/containers/json?all=1&size=0", &raw); err != nil {
		return nil, err
	}
	result := make([]contract.ContainerSummary, len(raw))
	workers := min(4, len(raw))
	if workers == 0 {
		return result, nil
	}
	indexes := make(chan int)
	var group sync.WaitGroup
	group.Add(workers)
	for range workers {
		go func() {
			defer group.Done()
			for index := range indexes {
				item := raw[index]
				var summary contract.ContainerSummary
				inspect, err := c.inspect(ctx, item.ID)
				if err == nil {
					summary = c.summaryFromInspect(inspect)
				} else {
					summary = c.summaryFromList(item)
					summary.AllowedActions = []string{}
					summary.OwnershipEvidence = append(summary.OwnershipEvidence, "容器详情读取失败，暂时无法确定可用动作")
				}
				result[index] = summary
			}
		}()
	}
	for index := range raw {
		select {
		case indexes <- index:
		case <-ctx.Done():
			close(indexes)
			group.Wait()
			return nil, ctx.Err()
		}
	}
	close(indexes)
	group.Wait()
	sort.Slice(result, func(i, j int) bool { return result[i].Name < result[j].Name })
	return result, nil
}

func (c *Client) Images(ctx context.Context) ([]ImageSummary, error) {
	var raw []struct {
		ID          string   `json:"Id"`
		RepoTags    []string `json:"RepoTags"`
		RepoDigests []string `json:"RepoDigests"`
		Created     int64    `json:"Created"`
		Size        int64    `json:"Size"`
		Containers  int64    `json:"Containers"`
	}
	if err := c.getJSON(ctx, "/images/json?all=0", &raw); err != nil {
		return nil, err
	}
	result := make([]ImageSummary, 0, len(raw))
	for _, item := range raw {
		version := resourceHash(item)
		result = append(result, ImageSummary{
			ID: item.ID, RepoTags: nonNil(item.RepoTags), RepoDigests: nonNil(item.RepoDigests),
			CreatedAt: item.Created, SizeBytes: item.Size, Containers: item.Containers,
			ResourceVersion: version,
		})
	}
	return result, nil
}

func (c *Client) Networks(ctx context.Context) ([]NetworkSummary, error) {
	var raw []struct {
		Name       string                 `json:"Name"`
		ID         string                 `json:"Id"`
		Created    time.Time              `json:"Created"`
		Scope      string                 `json:"Scope"`
		Driver     string                 `json:"Driver"`
		Internal   bool                   `json:"Internal"`
		Attachable bool                   `json:"Attachable"`
		Containers map[string]interface{} `json:"Containers"`
	}
	if err := c.getJSON(ctx, "/networks", &raw); err != nil {
		return nil, err
	}
	result := make([]NetworkSummary, 0, len(raw))
	for _, item := range raw {
		result = append(result, NetworkSummary{
			ID: item.ID, Name: item.Name, Driver: item.Driver, Scope: item.Scope,
			Internal: item.Internal, Attachable: item.Attachable, CreatedAt: item.Created,
			ContainerCount: len(item.Containers), ResourceVersion: resourceHash(item),
		})
	}
	sort.Slice(result, func(i, j int) bool { return result[i].Name < result[j].Name })
	return result, nil
}

func (c *Client) Volumes(ctx context.Context) ([]VolumeSummary, error) {
	var raw struct {
		Volumes []struct {
			Name       string `json:"Name"`
			Driver     string `json:"Driver"`
			Mountpoint string `json:"Mountpoint"`
			CreatedAt  string `json:"CreatedAt"`
			Scope      string `json:"Scope"`
		} `json:"Volumes"`
	}
	if err := c.getJSON(ctx, "/volumes", &raw); err != nil {
		return nil, err
	}
	result := make([]VolumeSummary, 0, len(raw.Volumes))
	for _, item := range raw.Volumes {
		result = append(result, VolumeSummary{
			Name: item.Name, Driver: item.Driver, Mountpoint: item.Mountpoint,
			CreatedAt: item.CreatedAt, Scope: item.Scope, ResourceVersion: resourceHash(item),
		})
	}
	sort.Slice(result, func(i, j int) bool { return result[i].Name < result[j].Name })
	return result, nil
}

func (c *Client) ContainerLogs(ctx context.Context, id string, tail int) (Logs, error) {
	if !containerIDPattern.MatchString(id) {
		return Logs{}, errors.New("invalid container id")
	}
	if _, err := c.inspect(ctx, id); err != nil {
		return Logs{}, err
	}
	if tail <= 0 {
		tail = 200
	}
	if tail > maxLogTail {
		tail = maxLogTail
	}
	query := url.Values{
		"stdout":     {"1"},
		"stderr":     {"1"},
		"timestamps": {"1"},
		"tail":       {strconv.Itoa(tail)},
	}
	data, truncated, err := c.getBytes(ctx, "/containers/"+id+"/logs?"+query.Encode(), maxLogBytes)
	if err != nil {
		return Logs{}, err
	}
	plain := demuxDockerStream(data)
	return Logs{
		ContainerID: id,
		Lines:       redactLines(plain, tail),
		Tail:        tail,
		Truncated:   truncated,
		CollectedAt: c.now().UTC(),
	}, nil
}

func (c *Client) Lifecycle(ctx context.Context, id, action, expectedVersion string) (ActionResult, error) {
	if !containerIDPattern.MatchString(id) {
		return ActionResult{}, errors.New("invalid container id")
	}
	if action != "start" && action != "stop" && action != "restart" &&
		action != "pause" && action != "unpause" && action != "remove" {
		return ActionResult{}, errors.New("unsupported lifecycle action")
	}
	if expectedVersion == "" {
		return ActionResult{}, ErrVersionRequired
	}
	c.lifecycle.Lock()
	defer c.lifecycle.Unlock()
	inspect, err := c.inspect(ctx, id)
	if err != nil {
		return ActionResult{}, err
	}
	summary := c.summaryFromInspect(inspect)
	if !contains(summary.AllowedActions, action) {
		return ActionResult{}, ErrActionUnsupported
	}
	if summary.ResourceVersion != expectedVersion {
		return ActionResult{}, ErrResourceConflict
	}
	endpoint := "/containers/" + id + "/" + action
	method := http.MethodPost
	if action == "remove" {
		endpoint = "/containers/" + id + "?v=0&force=1"
		method = http.MethodDelete
	}
	if action == "stop" || action == "restart" {
		endpoint += "?t=10"
	}
	var mutationErr error
	if method == http.MethodDelete {
		mutationErr = c.dockerMutation(ctx, method, endpoint, nil)
	} else {
		mutationErr = c.post(ctx, endpoint)
	}
	if mutationErr != nil {
		return ActionResult{}, mutationErr
	}
	newVersion := summary.ResourceVersion
	if action == "remove" {
		newVersion = ""
	} else if updated, inspectErr := c.inspect(ctx, id); inspectErr == nil {
		newVersion = c.summaryFromInspect(updated).ResourceVersion
	}
	return ActionResult{
		ContainerID: id, Action: action, Status: "completed", ResourceVersion: newVersion,
	}, nil
}

var (
	ErrVersionRequired   = errors.New("resourceVersion is required")
	ErrRuntimeContract   = errors.New("container does not match the required runtime contract")
	ErrActionUnsupported = errors.New("container configuration or state does not support this action")
	ErrResourceConflict  = errors.New("container resourceVersion changed")
	ErrDockerNotRunning  = errors.New("Docker daemon is not already running; socket activation is disabled")
)

type containerListItem struct {
	ID      string   `json:"Id"`
	Names   []string `json:"Names"`
	Image   string   `json:"Image"`
	ImageID string   `json:"ImageID"`
	Command string   `json:"Command"`
	Created int64    `json:"Created"`
	State   string   `json:"State"`
	Status  string   `json:"Status"`
	Ports   []struct {
		IP          string `json:"IP"`
		PrivatePort uint16 `json:"PrivatePort"`
		PublicPort  uint16 `json:"PublicPort"`
		Type        string `json:"Type"`
	} `json:"Ports"`
	Labels          map[string]string `json:"Labels"`
	Mounts          []dockerMount     `json:"Mounts"`
	NetworkSettings struct {
		Networks map[string]interface{} `json:"Networks"`
	} `json:"NetworkSettings"`
}

type containerInspect struct {
	ID           string   `json:"Id"`
	Image        string   `json:"Image"`
	Name         string   `json:"Name"`
	Created      string   `json:"Created"`
	Path         string   `json:"Path"`
	Args         []string `json:"Args"`
	RestartCount int      `json:"RestartCount"`
	Config       struct {
		Image        string                 `json:"Image"`
		Labels       map[string]string      `json:"Labels"`
		ExposedPorts map[string]interface{} `json:"ExposedPorts"`
		Env          []string               `json:"Env"`
		Tty          bool                   `json:"Tty"`
	} `json:"Config"`
	State struct {
		Status     string `json:"Status"`
		Running    bool   `json:"Running"`
		Paused     bool   `json:"Paused"`
		Restarting bool   `json:"Restarting"`
		ExitCode   int    `json:"ExitCode"`
		StartedAt  string `json:"StartedAt"`
		FinishedAt string `json:"FinishedAt"`
		Health     *struct {
			Status string `json:"Status"`
		} `json:"Health"`
	} `json:"State"`
	HostConfig struct {
		PortBindings map[string][]struct {
			HostIP   string `json:"HostIp"`
			HostPort string `json:"HostPort"`
		} `json:"PortBindings"`
		Binds   []string `json:"Binds"`
		CapAdd  []string `json:"CapAdd"`
		Devices []struct {
			PathOnHost string `json:"PathOnHost"`
		} `json:"Devices"`
		Privileged    bool     `json:"Privileged"`
		NetworkMode   string   `json:"NetworkMode"`
		PidMode       string   `json:"PidMode"`
		IpcMode       string   `json:"IpcMode"`
		UTSMode       string   `json:"UTSMode"`
		UsernsMode    string   `json:"UsernsMode"`
		SecurityOpt   []string `json:"SecurityOpt"`
		RestartPolicy struct {
			Name              string `json:"Name"`
			MaximumRetryCount int    `json:"MaximumRetryCount"`
		} `json:"RestartPolicy"`
	} `json:"HostConfig"`
	Mounts          []dockerMount `json:"Mounts"`
	NetworkSettings struct {
		Networks map[string]dockerNetworkEndpoint `json:"Networks"`
		Ports    map[string][]struct {
			HostIP   string `json:"HostIp"`
			HostPort string `json:"HostPort"`
		} `json:"Ports"`
	} `json:"NetworkSettings"`
}

type dockerNetworkEndpoint struct {
	IPAddress         string `json:"IPAddress"`
	GlobalIPv6Address string `json:"GlobalIPv6Address"`
}

type dockerMount struct {
	Type        string `json:"Type"`
	Name        string `json:"Name"`
	Source      string `json:"Source"`
	Destination string `json:"Destination"`
	RW          bool   `json:"RW"`
}

func mountsForResourceVersion(mounts []dockerMount) []dockerMount {
	// Docker may reorder mounts between observations of the same container.
	ordered := slices.Clone(mounts)
	slices.SortFunc(ordered, func(a, b dockerMount) int {
		switch {
		case a.Destination != b.Destination:
			return strings.Compare(a.Destination, b.Destination)
		case a.Type != b.Type:
			return strings.Compare(a.Type, b.Type)
		case a.Name != b.Name:
			return strings.Compare(a.Name, b.Name)
		case a.Source != b.Source:
			return strings.Compare(a.Source, b.Source)
		case a.RW == b.RW:
			return 0
		case a.RW:
			return 1
		default:
			return -1
		}
	})
	return ordered
}

func (c *Client) summaryFromList(raw containerListItem) contract.ContainerSummary {
	name := strings.TrimPrefix(first(raw.Names), "/")
	ownership, evidence := c.ownership(raw.Labels, name)
	var createdAt *time.Time
	if raw.Created > 0 {
		created := time.Unix(raw.Created, 0).UTC()
		createdAt = &created
	}
	ports := make([]contract.PortBinding, 0, len(raw.Ports))
	for _, port := range raw.Ports {
		ports = append(ports, contract.PortBinding{
			PrivatePort: port.PrivatePort, PublicPort: port.PublicPort, IP: port.IP, Type: port.Type,
		})
	}
	var mounts []contract.Mount
	for _, mount := range raw.Mounts {
		mounts = append(mounts, contract.Mount{
			Type: mount.Type, Name: mount.Name, Source: mount.Source,
			Destination: mount.Destination, ReadOnly: !mount.RW,
		})
	}
	networks := sortedKeys(raw.NetworkSettings.Networks)
	version := resourceHash(struct {
		ID, ImageID, State, Status string
		Labels                     map[string]string
		Mounts                     []dockerMount
	}{raw.ID, raw.ImageID, raw.State, raw.Status, raw.Labels, mountsForResourceVersion(raw.Mounts)})
	return contract.ContainerSummary{
		ID: raw.ID, Name: name, Image: raw.Image, State: raw.State, Status: raw.Status,
		CreatedAt: createdAt,
		Ports:     ports, Mounts: mounts, Networks: networks,
		ComposeProject: raw.Labels["com.docker.compose.project"],
		ComposeService: raw.Labels["com.docker.compose.service"],
		Ownership:      ownership, OwnershipEvidence: evidence, ResourceVersion: version,
		AllowedActions: []string{}, Labels: raw.Labels,
	}
}

func (c *Client) summaryFromInspect(raw containerInspect) contract.ContainerSummary {
	name := strings.TrimPrefix(raw.Name, "/")
	ownership, evidence := c.ownership(raw.Config.Labels, name)
	var mounts []contract.Mount
	for _, mount := range raw.Mounts {
		mounts = append(mounts, contract.Mount{
			Type: mount.Type, Name: mount.Name, Source: mount.Source,
			Destination: mount.Destination, ReadOnly: !mount.RW,
		})
	}
	var ports []contract.PortBinding
	portBindings := raw.NetworkSettings.Ports
	if !raw.State.Running && len(raw.HostConfig.PortBindings) > 0 {
		// Docker releases runtime bindings on stop; configured bindings remain
		// authoritative for the next start and for application compatibility.
		portBindings = maps.Clone(raw.HostConfig.PortBindings)
		for key, bindings := range raw.NetworkSettings.Ports {
			if len(bindings) > 0 || len(portBindings[key]) == 0 {
				portBindings[key] = bindings
			}
		}
	}
	for key, bindings := range portBindings {
		port, protocol, ok := strings.Cut(key, "/")
		if !ok {
			continue
		}
		private, _ := strconv.ParseUint(port, 10, 16)
		if len(bindings) == 0 {
			ports = append(ports, contract.PortBinding{PrivatePort: uint16(private), Type: protocol})
		}
		for _, binding := range bindings {
			public, _ := strconv.ParseUint(binding.HostPort, 10, 16)
			ports = append(ports, contract.PortBinding{
				PrivatePort: uint16(private), PublicPort: uint16(public), IP: binding.HostIP, Type: protocol,
			})
		}
	}
	health := ""
	if raw.State.Health != nil {
		health = raw.State.Health.Status
	}
	version := resourceHash(struct {
		ID, Name, Created, Image, State, StartedAt, FinishedAt string
		RestartCount                                           int
		Restarting                                             bool
		Labels                                                 map[string]string
		HostConfig                                             interface{}
		Mounts                                                 []dockerMount
	}{
		raw.ID, raw.Name, raw.Created, raw.Config.Image, raw.State.Status,
		raw.State.StartedAt, raw.State.FinishedAt, raw.RestartCount, raw.State.Restarting,
		raw.Config.Labels, raw.HostConfig, mountsForResourceVersion(raw.Mounts),
	})
	allowed := []string{"logs"}
	switch raw.State.Status {
	case "running":
		allowed = append(allowed, "restart", "pause", "stop", "remove", "stats", "exec", "access")
	case "paused":
		allowed = append(allowed, "unpause", "restart", "stop", "remove", "stats", "access")
	case "restarting":
		allowed = append(allowed, "restart", "stop", "remove", "stats", "access")
	case "created", "exited", "dead":
		allowed = append(allowed, "start", "remove")
	}
	return contract.ContainerSummary{
		ID: raw.ID, Name: name, Image: raw.Config.Image,
		State: raw.State.Status, Status: raw.State.Status, Health: health,
		NetworkMode: strings.TrimSpace(raw.HostConfig.NetworkMode),
		CreatedAt:   parseDockerTimestamp(raw.Created),
		Ports:       ports, Mounts: mounts, Networks: sortedKeys(raw.NetworkSettings.Networks),
		ComposeProject: raw.Config.Labels["com.docker.compose.project"],
		ComposeService: raw.Config.Labels["com.docker.compose.service"],
		Ownership:      ownership, OwnershipEvidence: evidence, ResourceVersion: version,
		AllowedActions: allowed, Labels: raw.Config.Labels,
	}
}

func parseDockerTimestamp(value string) *time.Time {
	if value == "" {
		return nil
	}
	parsed, err := time.Parse(time.RFC3339Nano, value)
	if err != nil || parsed.IsZero() {
		return nil
	}
	parsed = parsed.UTC()
	return &parsed
}

func (c *Client) ownership(labels map[string]string, containerName string) (string, []string) {
	if labels["io.kejilion.panel.managed"] == "true" {
		return "kejilion", []string{"io.kejilion.panel.managed=true"}
	}
	workdir := labels["com.docker.compose.project.working_dir"]
	if workdir != "" {
		if c.provenWithin(workdir, c.webRoot, true) {
			return "kejilion", []string{"Compose 工作目录为 " + c.webRoot}
		}
		if c.provenWithin(workdir, c.appRoot, false) {
			return "kejilion", []string{"Compose 工作目录位于 " + c.appRoot}
		}
	}
	if c.scriptContainerPortMarker(containerName) {
		return "kejilion", []string{"存在 kejilion.sh 容器端口标记"}
	}
	if workdir == "" {
		return "external", nil
	}
	return "external", []string{"Compose 工作目录不在 Kejilion 管理范围"}
}

func (c *Client) scriptContainerPortMarker(containerName string) bool {
	if !dockerNamePattern.MatchString(containerName) {
		return false
	}
	path := filepath.Join(c.appRoot, containerName+"_port.conf")
	if !c.provenWithin(filepath.ToSlash(path), c.appRoot, false) {
		return false
	}
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Mode()&os.ModeSymlink != 0 ||
		info.Size() < 1 || info.Size() > 16 {
		return false
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return false
	}
	port, err := strconv.ParseUint(strings.TrimSpace(string(data)), 10, 16)
	return err == nil && port <= 65535
}

func (c *Client) provenWithin(candidate, root string, exact bool) bool {
	candidate = pathpkg.Clean(candidate)
	root = pathpkg.Clean(root)
	if !pathpkg.IsAbs(candidate) || !pathpkg.IsAbs(root) {
		return false
	}
	if exact && candidate != root {
		return false
	}
	if !exact && candidate != root && !strings.HasPrefix(candidate, root+"/") {
		return false
	}
	resolvedCandidate, errCandidate := filepath.EvalSymlinks(filepath.FromSlash(candidate))
	resolvedRoot, errRoot := filepath.EvalSymlinks(filepath.FromSlash(root))
	if errCandidate != nil || errRoot != nil {
		return false
	}
	relative, err := filepath.Rel(resolvedRoot, resolvedCandidate)
	return err == nil && (relative == "." || (!strings.HasPrefix(relative, ".."+string(filepath.Separator)) && relative != ".."))
}

func (c *Client) inspect(ctx context.Context, id string) (containerInspect, error) {
	var raw containerInspect
	err := c.getJSON(ctx, "/containers/"+id+"/json", &raw)
	return raw, err
}

func (c *Client) getJSON(ctx context.Context, path string, target interface{}) error {
	data, _, err := c.getBytes(ctx, path, maxJSONBytes)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(data, target); err != nil {
		return fmt.Errorf("decode Docker response: %w", err)
	}
	return nil
}

func (c *Client) getText(ctx context.Context, path string, limit int64, target *string) error {
	data, _, err := c.getBytes(ctx, path, limit)
	if err == nil {
		*target = string(data)
	}
	return err
}

func (c *Client) getBytes(ctx context.Context, path string, limit int64) ([]byte, bool, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+path, nil)
	if err != nil {
		return nil, false, err
	}
	response, err := c.httpClient.Do(request)
	if err != nil {
		return nil, false, fmt.Errorf("Docker API unavailable: %w", err)
	}
	defer response.Body.Close()
	data, readErr := io.ReadAll(io.LimitReader(response.Body, limit+1))
	if readErr != nil {
		return nil, false, fmt.Errorf("read Docker response: %w", readErr)
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return nil, false, dockerError(response.StatusCode, data)
	}
	truncated := int64(len(data)) > limit
	if truncated {
		data = data[:limit]
	}
	return data, truncated, nil
}

func (c *Client) post(ctx context.Context, path string) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+path, http.NoBody)
	if err != nil {
		return err
	}
	response, err := c.httpClient.Do(request)
	if err != nil {
		return fmt.Errorf("Docker API unavailable: %w", err)
	}
	defer response.Body.Close()
	data, _ := io.ReadAll(io.LimitReader(response.Body, 64<<10))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return dockerError(response.StatusCode, data)
	}
	return nil
}

func dockerError(status int, data []byte) error {
	var value struct {
		Message string `json:"message"`
	}
	_ = json.Unmarshal(data, &value)
	if value.Message == "" {
		value.Message = http.StatusText(status)
	}
	return &APIError{Status: status, Message: redactText(value.Message)}
}

type APIError struct {
	Status  int
	Message string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("Docker API %d: %s", e.Status, e.Message)
}

func isDockerStatus(err error, status int) bool {
	var apiError *APIError
	return errors.As(err, &apiError) && apiError.Status == status
}

func resourceHash(value interface{}) string {
	data, _ := json.Marshal(value)
	sum := sha256.Sum256(data)
	return "sha256:" + hex.EncodeToString(sum[:])
}

func demuxDockerStream(data []byte) []byte {
	var output bytes.Buffer
	for len(data) >= 8 && (data[0] == 0 || data[0] == 1 || data[0] == 2) {
		length := int(binary.BigEndian.Uint32(data[4:8]))
		if length < 0 || length > len(data)-8 {
			return data
		}
		output.Write(data[8 : 8+length])
		data = data[8+length:]
	}
	if output.Len() == 0 {
		return data
	}
	if len(data) > 0 {
		output.Write(data)
	}
	return output.Bytes()
}

func redactLines(data []byte, limit int) []string {
	return redact.Lines(data, limit, 16<<10)
}

func redactText(value string) string {
	return redact.Text(value)
}

func cleanLinuxPath(value, fallback string) string {
	if value == "" {
		value = fallback
	}
	return pathpkg.Clean(value)
}

func sortedKeys[V any](values map[string]V) []string {
	result := make([]string, 0, len(values))
	for key := range values {
		result = append(result, key)
	}
	sort.Strings(result)
	return result
}

func first(values []string) string {
	if len(values) == 0 {
		return ""
	}
	return values[0]
}

func nonNil(values []string) []string {
	if values == nil {
		return []string{}
	}
	return values
}

func contains(values []string, expected string) bool {
	for _, value := range values {
		if value == expected {
			return true
		}
	}
	return false
}

func removeString(values []string, target string) []string {
	result := values[:0]
	for _, value := range values {
		if value != target {
			result = append(result, value)
		}
	}
	return result
}
