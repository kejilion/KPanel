package main

import (
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/kejilion/kejilion-panel/internal/cluster"
	"github.com/kejilion/kejilion-panel/internal/contract"
)

func TestMultiDiskCapabilityNegotiatedFromCenterResponseHeaders(t *testing.T) {
	headers := http.Header{}
	if enableSSHLoginCapability(nodeConfig{}, headers).MultiDisk {
		t.Fatal("MultiDisk enabled without center advertisement")
	}
	headers.Set(cluster.LightResponseCapabilitiesHeader, strings.Join(cluster.LightCenterCapabilities(), ","))
	updated := enableSSHLoginCapability(nodeConfig{}, headers)
	if !updated.MultiDisk {
		t.Fatal("MultiDisk not enabled when center advertises multi-disk-v1")
	}
	legacy := enableSSHLoginCapability(updated, http.Header{})
	if legacy.MultiDisk {
		t.Fatal("MultiDisk remained enabled against legacy center")
	}
}

func TestLightReportRetries413AndTrimsOversizedOptionalTelemetry(t *testing.T) {
	if !shouldRetryLightReportWithoutSSHLogin(http.StatusRequestEntityTooLarge) {
		t.Fatal("HTTP 413 should trigger optional-telemetry downgrade retry")
	}
	disks := make([]contract.DiskSummary, 0, 20)
	for i := range 20 {
		disks = append(disks, contract.DiskSummary{
			Device:       "/dev/disk/by-id/" + strings.Repeat("a", 120),
			MountPoint:   fmt.Sprintf("/mnt/%s-%d", strings.Repeat("v", 120), i),
			FileSystem:   "ext4",
			TotalBytes:   1 << 40,
			UsedBytes:    1 << 39,
			UsagePercent: 50,
		})
	}
	payload := reportRequest{Telemetry: contract.HostTelemetry{
		Hostname: "nas-node",
		Disks:    disks,
	}}
	trimmed, err := marshalBoundedLightReport(payload, 1024)
	if err != nil {
		t.Fatalf("marshalBoundedLightReport() error = %v", err)
	}
	if len(trimmed) > 1024 {
		t.Fatalf("trimmed payload len = %d, want <= 1024", len(trimmed))
	}
	if strings.Contains(string(trimmed), `"disks"`) {
		t.Fatalf("oversized disks were not stripped: %s", trimmed)
	}
}
