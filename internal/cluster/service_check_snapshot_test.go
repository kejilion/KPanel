package cluster

import (
	"encoding/json"
	"github.com/kejilion/kejilion-panel/internal/contract"
	"strings"
	"testing"
	"time"
)

func TestServiceCheckSummaryNegotiatedButNotPersisted(t *testing.T) {
	now := time.Now().UTC()
	telemetry := contract.HostTelemetry{CollectedAt: now, ServiceChecks: &contract.ServiceCheckSummary{Epoch: strings.Repeat("a", 32), IntervalSeconds: 300, Available: true, Items: []contract.ServiceCheckStatus{}}}
	data, err := json.Marshal(HostSnapshot{Telemetry: telemetry})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(data), "serviceChecks") {
		t.Fatal("rollback-incompatible snapshot persisted")
	}
	if cloneTelemetry(telemetry).ServiceChecks == nil {
		t.Fatal("runtime copy lost service summary")
	}
	if telemetryForFederation(telemetry, "").ServiceChecks != nil {
		t.Fatal("summary leaked to old center")
	}
	if telemetryForFederation(telemetry, ServiceChecksCapability).ServiceChecks == nil {
		t.Fatal("capable center lost summary")
	}
	telemetry.ServiceChecks.Items = append(telemetry.ServiceChecks.Items, contract.ServiceCheckStatus{ID: "bad"})
	if cloneTelemetry(telemetry).ServiceChecks != nil {
		t.Fatal("malformed optional summary retained")
	}
}

func TestMultiDiskNegotiatedProjectedAndNotPersisted(t *testing.T) {
	now := time.Now().UTC()
	disks := []contract.DiskSummary{
		{Device: "/dev/nvme0n1p2", MountPoint: "/", FileSystem: "ext4", TotalBytes: 100 << 30, UsedBytes: 25 << 30, UsagePercent: 25},
		{Device: "/dev/mapper/trim-0", MountPoint: "/vol1", FileSystem: "btrfs", TotalBytes: 8 << 40, UsedBytes: 4 << 40, UsagePercent: 50},
	}
	telemetry := contract.HostTelemetry{
		CollectedAt: now,
		Disk:        contract.SelectPrimaryDisk(disks),
		Disks:       disks,
	}
	snapshot := HostSnapshot{Telemetry: telemetry, ReceivedAt: now}
	persisted, err := json.Marshal(snapshot)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(persisted), `"disks"`) {
		t.Fatalf("rollback-incompatible disks persisted in snapshot: %s", persisted)
	}
	if got := cloneTelemetry(telemetry).Disks; len(got) != 2 || got[1].MountPoint != "/vol1" {
		t.Fatalf("runtime copy lost disks: %#v", got)
	}
	if telemetryForFederation(telemetry, "").Disks != nil {
		t.Fatal("disks leaked to old controller without capability")
	}
	if got := telemetryForFederation(telemetry, MultiDiskCapability).Disks; len(got) != 2 {
		t.Fatalf("capable controller lost disks: %#v", got)
	}
	if err := validateTelemetry(telemetry, now); err != nil {
		t.Fatalf("valid multi-disk telemetry rejected: %v", err)
	}
	host := localPublicHost(strings.Repeat("a", 32), "nas", "", "1.32.0", runtimeState{snapshot: &snapshot}, now)
	hostPayload, err := json.Marshal(host)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(hostPayload), `"/vol1"`) {
		t.Fatalf("Host DTO did not project disks: %s", hostPayload)
	}
	telemetry.Disks = append(telemetry.Disks, contract.DiskSummary{MountPoint: "/vol1", TotalBytes: 100, UsedBytes: 10, UsagePercent: 10})
	if err := validateTelemetry(telemetry, now); err == nil {
		t.Fatal("duplicate mountPoint disks unexpectedly accepted")
	}
	if cloneTelemetry(telemetry).Disks != nil {
		t.Fatal("malformed optional disks retained")
	}
}
