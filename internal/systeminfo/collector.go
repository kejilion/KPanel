package systeminfo

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/kejilion/kejilion-panel/internal/contract"
)

// Collector reads Linux kernel pseudo-files directly and can optionally perform
// one fixed, cached public-network identity lookup. It never invokes a shell.
type Collector struct {
	ProcRoot                   string
	SysRoot                    string
	EtcRoot                    string
	SwapPath                   string
	LegacySwapPath             string
	Now                        func() time.Time
	CPUSampleInterval          time.Duration
	ProcessSampleInterval      time.Duration
	PublicNetworkLookupEnabled bool
	PublicNetworkLookup        func(context.Context) (contract.PublicNetworkSummary, error)
	PublicNetworkCacheTTL      time.Duration
	// TrafficSelectionPath holds this host's traffic interface selection.
	// Empty disables the selection API; traffic uses the automatic choice.
	TrafficSelectionPath string
	// TrafficStatePath persists the traffic continuity offset across restarts.
	// Empty keeps it in memory only.
	TrafficStatePath string

	defaultsOnce         sync.Once
	telemetryMu          sync.Mutex
	telemetryPending     *telemetryCollection
	publicNetworkMu      sync.Mutex
	publicNetworkCache   contract.PublicNetworkSummary
	publicNetworkExpires time.Time
	publicNetworkLoading bool
	publicNetworkDone    chan struct{}

	networkMu           sync.Mutex
	selection           contract.TrafficInterfaceSelection
	selectionContent    []byte
	selectionErr        error
	selectionStamp      networkSelectionStamp
	selectionLoaded     bool
	continuity          networkContinuity
	continuityLoaded    bool
	continuityPersisted time.Time
}

func NewCollector() *Collector {
	return &Collector{
		ProcRoot: "/proc", SysRoot: "/sys", EtcRoot: "/etc",
		SwapPath: "/swapfile", LegacySwapPath: "/var/lib/kejilion-panel/system/swapfile",
		Now:                        time.Now,
		CPUSampleInterval:          150 * time.Millisecond,
		ProcessSampleInterval:      300 * time.Millisecond,
		PublicNetworkLookupEnabled: true,
		PublicNetworkLookup:        lookupPublicNetwork,
		PublicNetworkCacheTTL:      30 * time.Minute,
	}
}

func (c *Collector) prepareDefaults() {
	c.defaultsOnce.Do(func() {
		if c.ProcRoot == "" {
			c.ProcRoot = "/proc"
		}
		if c.EtcRoot == "" {
			c.EtcRoot = "/etc"
		}
		if c.SysRoot == "" {
			c.SysRoot = "/sys"
		}
		if c.SwapPath == "" {
			c.SwapPath = "/swapfile"
		}
		if c.LegacySwapPath == "" {
			c.LegacySwapPath = "/var/lib/kejilion-panel/system/swapfile"
		}
		if c.Now == nil {
			c.Now = time.Now
		}
		if c.ProcessSampleInterval <= 0 {
			c.ProcessSampleInterval = 300 * time.Millisecond
		}
		if c.PublicNetworkCacheTTL <= 0 {
			c.PublicNetworkCacheTTL = 30 * time.Minute
		}
	})
}

func (c *Collector) collectRuntime(ctx context.Context) (contract.SystemSummary, error) {
	c.prepareDefaults()
	if result, err, handled := c.collectPlatformRuntime(ctx); handled {
		return result, err
	}
	result := contract.SystemSummary{
		Architecture: runtime.GOARCH,
		CollectedAt:  c.Now().UTC(),
	}
	result.Hostname, _ = os.Hostname()
	result.OS, result.OSID, result.OSLike = c.readOSRelease()
	result.Kernel = strings.TrimSpace(c.readOptional("sys/kernel/osrelease"))

	var errs []error
	if err := c.readLoad(&result.Load); err != nil {
		errs = append(errs, err)
	}
	if err := c.readCPU(ctx, &result.CPU); err != nil {
		errs = append(errs, err)
	}
	if err := c.readMemory(&result.Memory); err != nil {
		errs = append(errs, err)
	}
	if err := c.readUptime(&result.UptimeSeconds); err != nil {
		errs = append(errs, err)
	}
	if err := c.readNetwork(&result.Network); err != nil {
		errs = append(errs, err)
	}
	result.DiskIO = c.readDiskIO()
	result.Disks = c.readDisks()
	return result, errors.Join(errs...)
}

// CollectRuntime reads only bounded local runtime metrics. It deliberately
// skips public-network lookup and management configuration probes so a
// background history sampler never creates network traffic or invokes host
// management tools.
func (c *Collector) CollectRuntime(ctx context.Context) (contract.SystemSummary, error) {
	return c.collectRuntime(ctx)
}

// CollectManagement reads existing local configuration without sampling CPU or
// running the optional SSH defense / BBRv3 status protocols.
func (c *Collector) CollectManagement() contract.SystemManagementSummary {
	c.prepareDefaults()
	var result contract.SystemManagementSummary
	if runtime.GOOS == "windows" && c.ProcRoot == "/proc" {
		return result
	}
	c.readManagement(&result)
	return result
}

func (c *Collector) Collect(ctx context.Context) (contract.SystemSummary, error) {
	result, err := c.collectRuntime(ctx)
	var errs []error
	if err != nil {
		errs = append(errs, err)
	}
	if c.PublicNetworkLookupEnabled {
		result.PublicNetwork = c.readPublicNetwork(ctx)
	}
	if runtime.GOOS != "windows" || c.ProcRoot != "/proc" {
		c.readManagement(&result.Management)
	}
	return result, errors.Join(errs...)
}

func (c *Collector) readOSRelease() (string, string, []string) {
	data, err := os.ReadFile(filepath.Join(c.EtcRoot, "os-release"))
	if err != nil {
		return runtime.GOOS, runtime.GOOS, nil
	}
	values := make(map[string]string)
	s := bufio.NewScanner(strings.NewReader(string(data)))
	for s.Scan() {
		k, v, ok := strings.Cut(s.Text(), "=")
		if !ok {
			continue
		}
		values[k] = strings.Trim(strings.TrimSpace(v), `"'`)
	}
	name := values["PRETTY_NAME"]
	if name == "" {
		name = strings.TrimSpace(values["NAME"] + " " + values["VERSION"])
	}
	id := strings.ToLower(strings.TrimSpace(values["ID"]))
	like := strings.Fields(strings.ToLower(values["ID_LIKE"]))
	return name, id, like
}

func (c *Collector) readLoad(out *contract.LoadSummary) error {
	fields := strings.Fields(c.readOptional("loadavg"))
	if len(fields) < 3 {
		return errors.New("read loadavg: invalid or unavailable")
	}
	var err error
	if out.One, err = strconv.ParseFloat(fields[0], 64); err != nil {
		return fmt.Errorf("read loadavg: %w", err)
	}
	out.Five, _ = strconv.ParseFloat(fields[1], 64)
	out.Fifteen, _ = strconv.ParseFloat(fields[2], 64)
	return nil
}

type cpuTimes struct {
	total uint64
	idle  uint64
}

func (c *Collector) readCPU(ctx context.Context, out *contract.CPUSummary) error {
	before, err := c.readCPUTimes()
	if err != nil {
		return err
	}
	if c.CPUSampleInterval > 0 {
		timer := time.NewTimer(c.CPUSampleInterval)
		defer timer.Stop()
		select {
		case <-ctx.Done():
			return fmt.Errorf("sample cpu: %w", ctx.Err())
		case <-timer.C:
		}
	}
	after, err := c.readCPUTimes()
	if err != nil {
		return err
	}
	out.UsagePercent = cpuUsagePercent(before, after)

	cpuInfo := c.readOptional("cpuinfo")
	for _, line := range strings.Split(cpuInfo, "\n") {
		key, value, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		switch strings.TrimSpace(key) {
		case "processor":
			out.Cores++
		case "model name", "Hardware":
			if out.Model == "" {
				out.Model = strings.TrimSpace(value)
			}
		case "cpu MHz":
			if out.FrequencyMHz == 0 {
				out.FrequencyMHz, _ = strconv.ParseFloat(strings.TrimSpace(value), 64)
			}
		}
	}
	if out.Cores == 0 {
		out.Cores = runtime.NumCPU()
	}
	if out.FrequencyMHz == 0 {
		frequency := strings.TrimSpace(readFileLimited(filepath.Join(
			c.SysRoot,
			"devices",
			"system",
			"cpu",
			"cpu0",
			"cpufreq",
			"scaling_cur_freq",
		)))
		kHz, _ := strconv.ParseFloat(frequency, 64)
		if kHz > 0 {
			out.FrequencyMHz = kHz / 1000
		}
	}
	return nil
}

func (c *Collector) readCPUTimes() (cpuTimes, error) {
	first, _, _ := strings.Cut(c.readOptional("stat"), "\n")
	fields := strings.Fields(first)
	if len(fields) < 5 || fields[0] != "cpu" {
		return cpuTimes{}, errors.New("read cpu: invalid or unavailable /proc/stat")
	}
	var values []uint64
	for _, field := range fields[1:] {
		n, err := strconv.ParseUint(field, 10, 64)
		if err != nil {
			return cpuTimes{}, fmt.Errorf("read cpu: %w", err)
		}
		values = append(values, n)
	}
	var total uint64
	// Linux user/nice already include guest/guest_nice. Summing those final
	// fields again would double count virtual CPU time.
	for i, n := range values {
		if i >= 8 {
			break
		}
		total += n
	}
	idle := values[3]
	if len(values) > 4 {
		idle += values[4]
	}
	return cpuTimes{total: total, idle: idle}, nil
}

func cpuUsagePercent(before, after cpuTimes) float64 {
	if after.total <= before.total || after.idle < before.idle {
		return 0
	}
	totalDelta := after.total - before.total
	idleDelta := after.idle - before.idle
	if idleDelta >= totalDelta {
		return 0
	}
	return roundPercent(float64(totalDelta-idleDelta) * 100 / float64(totalDelta))
}

func (c *Collector) readMemory(out *contract.MemorySummary) error {
	data := c.readOptional("meminfo")
	if data == "" {
		return errors.New("read memory: unavailable /proc/meminfo")
	}
	values := make(map[string]uint64)
	for _, line := range strings.Split(data, "\n") {
		key, rest, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		fields := strings.Fields(rest)
		if len(fields) == 0 {
			continue
		}
		n, _ := strconv.ParseUint(fields[0], 10, 64)
		values[key] = n * 1024
	}
	out.TotalBytes = values["MemTotal"]
	out.AvailableBytes = values["MemAvailable"]
	if out.AvailableBytes == 0 {
		out.AvailableBytes = values["MemFree"] + values["Buffers"] + values["Cached"]
	}
	if out.TotalBytes >= out.AvailableBytes {
		out.UsedBytes = out.TotalBytes - out.AvailableBytes
	}
	if out.TotalBytes > 0 {
		out.UsagePercent = roundPercent(float64(out.UsedBytes) * 100 / float64(out.TotalBytes))
	}
	out.SwapTotalBytes = values["SwapTotal"]
	if out.SwapTotalBytes >= values["SwapFree"] {
		out.SwapUsedBytes = out.SwapTotalBytes - values["SwapFree"]
	}
	if out.TotalBytes == 0 {
		return errors.New("read memory: MemTotal missing")
	}
	return nil
}

func (c *Collector) readUptime(out *uint64) error {
	fields := strings.Fields(c.readOptional("uptime"))
	if len(fields) == 0 {
		return errors.New("read uptime: invalid or unavailable")
	}
	value, err := strconv.ParseFloat(fields[0], 64)
	if err != nil {
		return fmt.Errorf("read uptime: %w", err)
	}
	if value > 0 {
		*out = uint64(value)
	}
	return nil
}

func (c *Collector) readNetwork(out *contract.NetworkSummary) error {
	data := c.readOptional("net/dev")
	if data == "" {
		return errors.New("read network: unavailable /proc/net/dev")
	}
	defaultRoutes := c.defaultRouteInterfaces()
	c.networkMu.Lock()
	selection, _, _ := c.networkSelectionLocked()
	_, received, sent, scope := classifyNetworkInterfaces(parseNetworkCounters(data), defaultRoutes, selection)
	out.ReceivedBytes, out.SentBytes = c.continueCountersLocked(received, sent, scope)
	c.networkMu.Unlock()
	out.TCPConnections = c.connectionCount("net/tcp") + c.connectionCount("net/tcp6")
	out.UDPConnections = c.connectionCount("net/udp") + c.connectionCount("net/udp6")
	return nil
}

func (c *Collector) defaultRouteInterfaces() map[string]bool {
	result := make(map[string]bool)
	for _, line := range strings.Split(c.readOptional("net/route"), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 4 || fields[1] != "00000000" {
			continue
		}
		flags, err := strconv.ParseUint(fields[3], 16, 64)
		if err == nil && flags&1 != 0 {
			result[fields[0]] = true
		}
	}
	const ipv6Default = "00000000000000000000000000000000"
	for _, line := range strings.Split(c.readOptional("net/ipv6_route"), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 10 || fields[0] != ipv6Default || fields[1] != "00" {
			continue
		}
		flags, err := strconv.ParseUint(fields[8], 16, 64)
		if err == nil && flags&1 != 0 {
			result[fields[9]] = true
		}
	}
	return result
}

func virtualNetworkInterface(name string) bool {
	for _, prefix := range []string{
		"docker", "veth", "br-", "virbr", "cni", "flannel", "kube",
		"tun", "tap", "wg", "tailscale", "zt", "vmnet", "vboxnet",
	} {
		if strings.HasPrefix(name, prefix) {
			return true
		}
	}
	return false
}

func (c *Collector) readDiskIO() contract.DiskIOSummary {
	data := c.readOptional("diskstats")
	var result contract.DiskIOSummary
	for _, line := range strings.Split(data, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 14 || !physicalDiskDevice(fields[2]) {
			continue
		}
		readSectors, readErr := strconv.ParseUint(fields[5], 10, 64)
		writeSectors, writeErr := strconv.ParseUint(fields[9], 10, 64)
		if readErr != nil || writeErr != nil {
			continue
		}
		result.Available = true
		result.ReadBytes += sectorsToBytes(readSectors)
		result.WriteBytes += sectorsToBytes(writeSectors)
	}
	return result
}

// physicalDiskDevice keeps aggregate I/O counters free of partition and
// device-mapper double counting. These names cover the physical and
// hypervisor-backed disks used by the supported Linux distributions.
func physicalDiskDevice(name string) bool {
	for _, prefix := range []string{"sd", "vd", "xvd", "hd", "dasd"} {
		if strings.HasPrefix(name, prefix) {
			return onlyASCIILetters(name[len(prefix):])
		}
	}
	if strings.HasPrefix(name, "nvme") {
		rest := name[len("nvme"):]
		controllerEnd := strings.IndexByte(rest, 'n')
		return controllerEnd > 0 && onlyASCIIDigits(rest[:controllerEnd]) &&
			onlyASCIIDigits(rest[controllerEnd+1:])
	}
	if strings.HasPrefix(name, "mmcblk") {
		return onlyASCIIDigits(name[len("mmcblk"):])
	}
	return false
}

func onlyASCIILetters(value string) bool {
	if value == "" {
		return false
	}
	for _, char := range value {
		if char < 'a' || char > 'z' {
			return false
		}
	}
	return true
}

func onlyASCIIDigits(value string) bool {
	if value == "" {
		return false
	}
	for _, char := range value {
		if char < '0' || char > '9' {
			return false
		}
	}
	return true
}

func sectorsToBytes(sectors uint64) uint64 {
	const sectorSize = uint64(512)
	if sectors > ^uint64(0)/sectorSize {
		return ^uint64(0)
	}
	return sectors * sectorSize
}

func (c *Collector) connectionCount(name string) int {
	file, err := os.Open(filepath.Join(c.ProcRoot, filepath.FromSlash(name)))
	if err != nil {
		return 0
	}
	defer file.Close()
	var (
		buf          [32 << 10]byte
		lines        int
		lineHasNonWS bool
		anyNonWS     bool
	)
	for {
		n, readErr := file.Read(buf[:])
		if n > 0 {
			chunk := buf[:n]
			for len(chunk) > 0 {
				nl := bytes.IndexByte(chunk, '\n')
				var segment []byte
				if nl < 0 {
					segment = chunk
					chunk = nil
				} else {
					segment = chunk[:nl]
					chunk = chunk[nl+1:]
				}
				if !lineHasNonWS && len(bytes.TrimSpace(segment)) > 0 {
					lineHasNonWS = true
					anyNonWS = true
				}
				if nl >= 0 {
					if lineHasNonWS {
						lines++
					}
					lineHasNonWS = false
				}
			}
		}
		if readErr != nil {
			break
		}
	}
	if lineHasNonWS {
		lines++
	}
	if !anyNonWS || lines <= 1 {
		return 0
	}
	return lines - 1
}

func (c *Collector) readDisks() []contract.DiskSummary {
	return diskSummaries(c.readOptional("self/mounts"), diskUsage)
}

// CollectDisks reads only mounted local volumes without sampling CPU or
// touching network/userspace filesystems.
func (c *Collector) CollectDisks() []contract.DiskSummary {
	c.prepareDefaults()
	if disks, handled := c.collectPlatformDisks(); handled {
		return disks
	}
	return c.readDisks()
}

type diskMountCandidate struct {
	device      string
	mountPoint  string
	fileSystem  string
	overlayRoot bool
	sourceKey   string
}

func diskSummaries(data string, usage func(string) (uint64, uint64, float64, bool)) []contract.DiskSummary {
	// A writable overlay root reports the upper filesystem's capacity via
	// statfs("/"). Do not also count the mount backing its upper directory.
	upper := ""
	for _, line := range strings.Split(data, "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 4 && fields[1] == "/" && fields[2] == "overlay" && strings.Contains(","+fields[3]+",", ",rw,") {
			for _, option := range strings.Split(fields[3], ",") {
				if value, ok := strings.CutPrefix(option, "upperdir="); ok {
					value = unescapeMount(value)
					if path.IsAbs(value) && path.Clean(value) == value && value != "/" {
						upper = value
					}
				}
			}
		}
	}
	backing := ""
	if upper != "" {
		for _, line := range strings.Split(data, "\n") {
			fields := strings.Fields(line)
			if len(fields) < 3 {
				continue
			}
			mount := unescapeMount(fields[1])
			if mount != "/" && path.IsAbs(mount) && len(mount) > len(backing) &&
				(upper == mount || strings.HasPrefix(upper, mount+"/")) {
				backing = mount
			}
		}
	}

	seenMounts := make(map[string]bool)
	bySource := make(map[string]diskMountCandidate)
	for _, line := range strings.Split(data, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 3 {
			continue
		}
		device := unescapeMount(fields[0])
		mountPoint := unescapeMount(fields[1])
		fs := fields[2]
		overlayRoot := mountPoint == "/" && fs == "overlay" && upper != ""
		if seenMounts[mountPoint] || mountPoint == backing {
			continue
		}
		if !overlayRoot && (!meaningfulMount(mountPoint, fs) || excludedMountDevice(device, mountPoint)) {
			continue
		}
		seenMounts[mountPoint] = true
		candidate := diskMountCandidate{
			device:      device,
			mountPoint:  mountPoint,
			fileSystem:  fs,
			overlayRoot: overlayRoot,
			sourceKey:   diskSourceKey(device, fs, mountPoint, overlayRoot),
		}
		if existing, ok := bySource[candidate.sourceKey]; !ok || preferMountCandidate(candidate, existing) {
			bySource[candidate.sourceKey] = candidate
		}
	}

	candidates := make([]diskMountCandidate, 0, len(bySource))
	for _, candidate := range bySource {
		candidates = append(candidates, candidate)
	}
	sort.Slice(candidates, func(i, j int) bool {
		return compareDiskMountOrder(candidates[i].mountPoint, candidates[j].mountPoint) < 0
	})

	result := make([]contract.DiskSummary, 0, min(len(candidates), contract.MaxReportedDisks))
	for _, candidate := range candidates {
		if len(result) >= contract.MaxReportedDisks {
			break
		}
		total, used, usagePercent, ok := usage(candidate.mountPoint)
		if !ok || total == 0 {
			continue
		}
		result = append(result, contract.DiskSummary{
			Device:       candidate.device,
			MountPoint:   candidate.mountPoint,
			FileSystem:   candidate.fileSystem,
			TotalBytes:   total,
			UsedBytes:    used,
			UsagePercent: usagePercent,
		})
	}
	bounded := contract.BoundDiskSummaries(result)
	if len(bounded) == 0 {
		return []contract.DiskSummary{}
	}
	return bounded
}

func diskCapacity(blocks, free, available, blockSize uint64) (
	total, used uint64,
	usagePercent float64,
	ok bool,
) {
	if blockSize == 0 || free > blocks || available > blocks || blocks > ^uint64(0)/blockSize {
		return 0, 0, 0, false
	}
	usedBlocks := blocks - free
	if usedBlocks > ^uint64(0)/blockSize || available > ^uint64(0)-usedBlocks {
		return 0, 0, 0, false
	}
	total = blocks * blockSize
	used = usedBlocks * blockSize
	// Match df: Bfree determines actual used blocks, while Bavail determines
	// the non-root capacity used for the displayed percentage.
	usableBlocks := usedBlocks + available
	if usableBlocks > 0 {
		usagePercent = roundPercent(float64(usedBlocks) * 100 / float64(usableBlocks))
	}
	return total, used, usagePercent, true
}

func (c *Collector) readOptional(name string) string {
	data, _ := os.ReadFile(filepath.Join(c.ProcRoot, filepath.FromSlash(name)))
	return string(data)
}

func roundPercent(value float64) float64 {
	return float64(int(value*100+0.5)) / 100
}

func unescapeMount(value string) string {
	replacer := strings.NewReplacer(`\040`, " ", `\011`, "\t", `\134`, `\`)
	return replacer.Replace(value)
}

func meaningfulMount(mountPoint, fs string) bool {
	// Statfs has no cancellation API. A stalled userspace or network filesystem
	// can therefore block collection indefinitely, so only probe real local
	// kernel filesystems from the periodic host summary path.
	if !localDiskFilesystem(fs) {
		return false
	}
	if mountPoint == "" || !path.IsAbs(mountPoint) || path.Clean(mountPoint) != mountPoint {
		return false
	}
	for _, r := range mountPoint {
		if unicode.IsControl(r) {
			return false
		}
	}
	if mountPoint == "/" {
		return true
	}
	return !excludedSystemMount(mountPoint)
}

func localDiskFilesystem(fs string) bool {
	if strings.HasPrefix(fs, "fuse") {
		return false
	}
	switch fs {
	case "ext2", "ext3", "ext4", "xfs", "btrfs", "zfs",
		"vfat", "msdos", "exfat", "ntfs", "ntfs3",
		"f2fs", "jfs", "reiserfs", "bcachefs", "ufs", "nilfs2":
		return true
	default:
		return false
	}
}

func excludedMountDevice(device, mountPoint string) bool {
	for _, r := range device {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || r == '\u2028' || r == '\u2029' {
			return true
		}
	}
	if mountPoint == "/" {
		return false
	}
	return strings.HasPrefix(device, "/dev/loop") || strings.HasPrefix(device, "/dev/sr")
}

func excludedSystemMount(mountPoint string) bool {
	if mountPoint == "/run" || (strings.HasPrefix(mountPoint, "/run/") &&
		mountPoint != "/run/media" && !strings.HasPrefix(mountPoint, "/run/media/")) {
		return true
	}
	for _, prefix := range []string{
		"/proc", "/sys", "/dev", "/tmp", "/boot", "/efi", "/recovery", "/cdrom",
		"/snap", "/var/snap",
		"/var/lib/docker", "/var/lib/containerd", "/var/lib/kubelet",
		"/var/lib/lxc", "/var/lib/lxd", "/var/lib/incus", "/var/lib/podman",
		"/var/lib/flatpak", "/var/cache", "/var/log", "/var/tmp",
		"/etc", "/usr", "/lib", "/lib64", "/bin", "/sbin",
		"/rom", "/overlay", "/opt/containerd",
	} {
		if mountPoint == prefix || strings.HasPrefix(mountPoint, prefix+"/") {
			return true
		}
	}
	// Skip internal NAS/Btrfs/ZFS dot or @-prefixed mount targets such as
	// /mnt/.ix-apps, /volume1/@docker, /vol1/@appcenter, or .snapshots.
	for _, segment := range strings.Split(strings.TrimPrefix(mountPoint, "/"), "/") {
		if segment == "" {
			continue
		}
		if strings.HasPrefix(segment, ".") || strings.HasPrefix(segment, "@") {
			return true
		}
	}
	return false
}

func diskSourceKey(device, fs, mountPoint string, overlayRoot bool) string {
	if overlayRoot {
		return "overlay:/"
	}
	if fs == "zfs" && device != "" {
		pool, _, _ := strings.Cut(device, "/")
		return "zfs:" + pool
	}
	if device != "" {
		return fs + ":" + device
	}
	return "mount:" + mountPoint
}

func preferMountCandidate(a, b diskMountCandidate) bool {
	if (a.mountPoint == "/") != (b.mountPoint == "/") {
		return a.mountPoint == "/"
	}
	if a.fileSystem == "zfs" && b.fileSystem == "zfs" {
		aRoot := !strings.Contains(a.device, "/")
		bRoot := !strings.Contains(b.device, "/")
		if aRoot != bRoot {
			return aRoot
		}
	}
	aTier, bTier := mountPriorityTier(a.mountPoint), mountPriorityTier(b.mountPoint)
	if aTier != bTier {
		return aTier < bTier
	}
	aDepth := strings.Count(a.mountPoint, "/")
	bDepth := strings.Count(b.mountPoint, "/")
	if aDepth != bDepth {
		return aDepth < bDepth
	}
	if len(a.mountPoint) != len(b.mountPoint) {
		return len(a.mountPoint) < len(b.mountPoint)
	}
	return compareNaturalPath(a.mountPoint, b.mountPoint) < 0
}

func mountPriorityTier(mountPoint string) int {
	if mountPoint == "/" {
		return 0
	}
	if isNASOrStorageMount(mountPoint) {
		return 1
	}
	if mountPoint == "/home" {
		return 2
	}
	return 3
}

func isNASOrStorageMount(mountPoint string) bool {
	switch {
	case strings.HasPrefix(mountPoint, "/vol"),
		strings.HasPrefix(mountPoint, "/volume"),
		strings.HasPrefix(mountPoint, "/share/"),
		strings.HasPrefix(mountPoint, "/mnt/"),
		mountPoint == "/data",
		strings.HasPrefix(mountPoint, "/data/"),
		strings.HasPrefix(mountPoint, "/data") && len(mountPoint) > len("/data") && mountPoint[len("/data")] >= '0' && mountPoint[len("/data")] <= '9',
		strings.HasPrefix(mountPoint, "/srv/"),
		strings.HasPrefix(mountPoint, "/media/"),
		strings.HasPrefix(mountPoint, "/run/media/"),
		strings.HasPrefix(mountPoint, "/storage"):
		return true
	default:
		return false
	}
}

func compareDiskMountOrder(a, b string) int {
	aTier, bTier := mountPriorityTier(a), mountPriorityTier(b)
	if aTier != bTier {
		if aTier < bTier {
			return -1
		}
		return 1
	}
	return compareNaturalPath(a, b)
}

func compareNaturalPath(a, b string) int {
	i, j := 0, 0
	for i < len(a) && j < len(b) {
		aDigit := a[i] >= '0' && a[i] <= '9'
		bDigit := b[j] >= '0' && b[j] <= '9'
		if aDigit && bDigit {
			iStart, jStart := i, j
			for i < len(a) && a[i] >= '0' && a[i] <= '9' {
				i++
			}
			for j < len(b) && b[j] >= '0' && b[j] <= '9' {
				j++
			}
			aNum := strings.TrimLeft(a[iStart:i], "0")
			bNum := strings.TrimLeft(b[jStart:j], "0")
			if len(aNum) != len(bNum) {
				if len(aNum) < len(bNum) {
					return -1
				}
				return 1
			}
			if aNum != bNum {
				if aNum < bNum {
					return -1
				}
				return 1
			}
			if (i - iStart) != (j - jStart) {
				if (i - iStart) < (j - jStart) {
					return -1
				}
				return 1
			}
			continue
		}
		if a[i] != b[j] {
			if a[i] < b[j] {
				return -1
			}
			return 1
		}
		i++
		j++
	}
	if len(a) < len(b) {
		return -1
	}
	if len(a) > len(b) {
		return 1
	}
	return 0
}
