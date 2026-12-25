package notification

import (
	"context"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/kejilion/kejilion-panel/internal/cluster"
	"github.com/kejilion/kejilion-panel/internal/contract"
)

func newDiskAlertTestService(t *testing.T, source *notificationHostSource, clock *notificationTestClock, locale string) (*Service, *notificationTestRobot, string) {
	t.Helper()
	robots := &notificationTestRobot{}
	dataDir := t.TempDir()
	service, err := NewService(Config{
		DataDir: dataDir, Hosts: source, Telegram: &notificationTestTelegram{}, Robots: robots, Now: clock.Now,
		EvaluationInterval: time.Minute, SustainSamples: 1, RepeatInterval: time.Hour,
	})
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}
	t.Cleanup(func() { service.Close() })

	rules := DefaultRules()
	rules.CPUEnabled = false
	rules.MemoryEnabled = false
	rules.DiskEnabled = true
	rules.DiskThresholdPercent = 90
	rules.SSHLoginEnabled = false
	rules.HostOfflineEnabled = false
	_, err = service.Configure(context.Background(), UpdateInput{
		Enabled: true, Locale: locale, Rules: rules,
		Provider: ProviderFeishu, ChannelCredential: "https://open.feishu.cn/open-apis/bot/v2/hook/12345678-abcd",
		ExpectedResourceVersion: service.Snapshot().ResourceVersion,
	})
	if err != nil {
		t.Fatalf("Configure() error = %v", err)
	}
	return service, robots, dataDir
}

func TestSingleDiskHostKeepsLegacyAlertFormatWithoutMountSuffix(t *testing.T) {
	clock := &notificationTestClock{now: time.Date(2026, 12, 25, 14, 0, 0, 0, time.UTC)}
	source := newNotificationTestHost(clock.Now())
	source.host.Disks = []contract.DiskSummary{
		{Device: "/dev/vda1", MountPoint: "/", FileSystem: "ext4", TotalBytes: 80 << 30, UsedBytes: 76 << 30, UsagePercent: 95},
	}
	source.host.LastSnapshot.Telemetry.Disk = contract.DiskCapacitySummary{TotalBytes: 80 << 30, UsedBytes: 76 << 30, UsagePercent: 95}
	service, robots, _ := newDiskAlertTestService(t, source, clock, "zh-CN")

	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate() error = %v", err)
	}
	_, _, messages := robots.calls()
	if len(messages) != 2 {
		t.Fatalf("messages = %#v, want validation test + single disk alert", messages)
	}
	alert := messages[1]
	if !strings.Contains(alert, "磁盘使用率达到 95.0%") || strings.Contains(alert, "（") {
		t.Fatalf("single-disk alert changed legacy format:\n%s", alert)
	}

	// Recover and confirm recovery message also keeps legacy format.
	clock.Advance(2 * time.Minute)
	source.host.Disks[0].UsagePercent = 70
	source.host.LastSnapshot.Telemetry.Disk.UsagePercent = 70
	source.host.LastSnapshot.Telemetry.CollectedAt = clock.Now()
	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate(recovery) error = %v", err)
	}
	_, _, messages = robots.calls()
	if len(messages) != 3 {
		t.Fatalf("messages after recovery = %#v", messages)
	}
	if !strings.Contains(messages[2], "已恢复：磁盘使用率 当前 70.0%") || strings.Contains(messages[2], "（") {
		t.Fatalf("single-disk recovery changed legacy format:\n%s", messages[2])
	}
}

func TestMultiDiskNASHostAlertsAndRecoversIndependentlyWithMountIdentifier(t *testing.T) {
	clock := &notificationTestClock{now: time.Date(2026, 12, 25, 14, 0, 0, 0, time.UTC)}
	source := newNotificationTestHost(clock.Now())
	source.host.Name = "飞牛 NAS"
	source.host.Disks = []contract.DiskSummary{
		{Device: "/dev/nvme0n1p2", MountPoint: "/", FileSystem: "ext4", TotalBytes: 100 << 30, UsedBytes: 30 << 30, UsagePercent: 30},
		{Device: "/dev/mapper/trim-0", MountPoint: "/vol1", FileSystem: "btrfs", TotalBytes: 8 << 40, UsedBytes: 7500 << 30, UsagePercent: 94.5},
		{Device: "tank", MountPoint: "/mnt/tank", FileSystem: "zfs", TotalBytes: 16 << 40, UsedBytes: 8 << 40, UsagePercent: 50},
	}
	source.host.LastSnapshot.Telemetry.Disk = contract.SelectPrimaryDisk(source.host.Disks)
	service, robots, dataDir := newDiskAlertTestService(t, source, clock, "zh-CN")

	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate() error = %v", err)
	}
	_, _, messages := robots.calls()
	if len(messages) != 2 {
		t.Fatalf("messages = %#v, want validation test + /vol1 alert", messages)
	}
	if !strings.Contains(messages[1], "磁盘使用率（/vol1）达到 94.5%") {
		t.Fatalf("expected /vol1 alert message, got:\n%s", messages[1])
	}
	// Healthy secondary disk /mnt/tank should not consume alert state slots.
	states := service.alertStateSnapshot()
	if _, exists := states["host-1:disk:/mnt/tank"]; exists {
		t.Fatalf("healthy secondary disk allocated state slot: %#v", states)
	}
	if !states["host-1:disk:/vol1"].Active {
		t.Fatalf("/vol1 state not active: %#v", states)
	}

	// Now root disk "/" also fills up while /vol1 stays full.
	clock.Advance(2 * time.Minute)
	source.host.Disks[0].UsagePercent = 92.0
	source.host.LastSnapshot.Telemetry.Disk.UsagePercent = 92.0
	source.host.LastSnapshot.Telemetry.CollectedAt = clock.Now()
	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate(root full) error = %v", err)
	}
	_, _, messages = robots.calls()
	if len(messages) != 3 {
		t.Fatalf("messages after root alert = %#v", messages)
	}
	if !strings.Contains(messages[2], "磁盘使用率（系统盘 /）达到 92.0%") {
		t.Fatalf("expected multi-disk root alert message, got:\n%s", messages[2])
	}

	// Recover /vol1 while "/" stays full: only /vol1 recovers.
	clock.Advance(2 * time.Minute)
	source.host.Disks[1].UsagePercent = 76.0
	source.host.LastSnapshot.Telemetry.CollectedAt = clock.Now()
	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate(vol1 recovery) error = %v", err)
	}
	_, _, messages = robots.calls()
	if len(messages) != 4 {
		t.Fatalf("messages after /vol1 recovery = %#v", messages)
	}
	if !strings.Contains(messages[3], "已恢复：磁盘使用率（/vol1） 当前 76.0%") {
		t.Fatalf("expected /vol1 recovery message, got:\n%s", messages[3])
	}

	// Verify persisted history remains rollback-valid (rule == "disk", valid keys).
	history, err := service.history.snapshot()
	if err != nil {
		t.Fatalf("history.snapshot() error = %v", err)
	}
	if err := validateHistory(history); err != nil {
		t.Fatalf("persisted history invalid: %v", err)
	}
	for _, event := range history.Events {
		if event.Rule != "disk" {
			t.Fatalf("unexpected history rule %q", event.Rule)
		}
	}
	reopened := openHistory(filepath.Join(dataDir, "notifications"), service.store.stateSnapshot())
	if reopened.err != nil {
		t.Fatalf("reopening persisted notification history failed: %v", reopened.err)
	}

	// Unmounting /vol1 prunes its stale state entry.
	clock.Advance(2 * time.Minute)
	source.host.Disks = []contract.DiskSummary{source.host.Disks[0]}
	source.host.LastSnapshot.Telemetry.CollectedAt = clock.Now()
	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate(unmount) error = %v", err)
	}
	if _, exists := service.alertStateSnapshot()["host-1:disk:/vol1"]; exists {
		t.Fatal("unmounted volume alert state was not pruned")
	}
}

func TestMultiDiskWindowsDrivesAndLongMountKeyBounds(t *testing.T) {
	clock := &notificationTestClock{now: time.Date(2026, 12, 25, 14, 0, 0, 0, time.UTC)}
	source := newNotificationTestHost(clock.Now())
	source.host.Name = "Win-Node"
	source.host.Disks = []contract.DiskSummary{
		{Device: `C:\`, MountPoint: "/C", FileSystem: "NTFS", TotalBytes: 256 << 30, UsedBytes: 100 << 30, UsagePercent: 39},
		{Device: `D:\`, MountPoint: "/D", FileSystem: "NTFS", TotalBytes: 2 << 40, UsedBytes: 1900 << 30, UsagePercent: 93.2},
	}
	source.host.LastSnapshot.Telemetry.Disk = contract.SelectPrimaryDisk(source.host.Disks)
	service, robots, _ := newDiskAlertTestService(t, source, clock, "en-US")

	if err := service.evaluate(context.Background()); err != nil {
		t.Fatalf("evaluate() error = %v", err)
	}
	_, _, messages := robots.calls()
	if len(messages) != 2 {
		t.Fatalf("messages = %#v, want test + D: alert", messages)
	}
	if !strings.Contains(messages[1], "Disk usage (D:) reached 93.2%") {
		t.Fatalf("expected Windows drive label D:, got:\n%s", messages[1])
	}

	// Traditional Chinese label check + long mount path key length bound.
	if got := localizedDiskMetricLabel(diskAlertDisplayLabel("/", "zh-TW"), "zh-TW"); got != "磁碟使用率（系統盤 /）" {
		t.Fatalf("zh-TW root label = %q", got)
	}
	longMount := "/" + strings.Repeat("storage-pool-", 25)
	key := diskAlertStateKey(strings.Repeat("a", 32), longMount)
	if len(key) > 256 || !validAlertKey(key) {
		t.Fatalf("long mount alert key invalid: len=%d key=%q", len(key), key)
	}
	if host := (cluster.Host{ID: "h"}); len(hostNotificationDisks(host)) != 0 {
		t.Fatal("empty host unexpectedly returned disks")
	}
}
