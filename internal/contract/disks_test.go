package contract

import (
	"fmt"
	"math"
	"testing"
)

func TestSelectPrimaryDiskPrefersRootThenLargest(t *testing.T) {
	if got := SelectPrimaryDisk(nil); got != (DiskCapacitySummary{}) {
		t.Fatalf("empty = %#v", got)
	}
	linux := SelectPrimaryDisk([]DiskSummary{
		{MountPoint: "/vol1", TotalBytes: 8 << 40, UsedBytes: 2 << 40, UsagePercent: 25},
		{MountPoint: "/", TotalBytes: 100 << 30, UsedBytes: 20 << 30, UsagePercent: 20},
	})
	if linux.TotalBytes != 100<<30 || linux.UsagePercent != 20 {
		t.Fatalf("linux primary = %#v, want /", linux)
	}
	win := SelectPrimaryDisk([]DiskSummary{
		{MountPoint: "/C", TotalBytes: 200 << 30, UsedBytes: 100 << 30, UsagePercent: 50},
		{MountPoint: "/D", TotalBytes: 2 << 40, UsedBytes: 1 << 40, UsagePercent: 50},
	})
	if win.TotalBytes != 2<<40 {
		t.Fatalf("windows primary = %#v, want largest", win)
	}
}

func TestValidAndBoundDiskSummariesEnforceBounds(t *testing.T) {
	valid := []DiskSummary{
		{Device: "/dev/nvme0n1p2", MountPoint: "/", FileSystem: "ext4", TotalBytes: 100, UsedBytes: 40, UsagePercent: 40},
		{Device: "/dev/mapper/trim-0", MountPoint: "/vol1", FileSystem: "btrfs", TotalBytes: 1000, UsedBytes: 500, UsagePercent: 50},
	}
	if !ValidDiskSummaries(valid) {
		t.Fatal("expected valid disks")
	}
	for name, bad := range map[string][]DiskSummary{
		"empty mount":     {{MountPoint: "", TotalBytes: 100}},
		"control char":    {{MountPoint: "/vol1\n", TotalBytes: 100}},
		"duplicate mount": {{MountPoint: "/", TotalBytes: 100}, {MountPoint: "/", TotalBytes: 200}},
		"used > total":    {{MountPoint: "/", TotalBytes: 100, UsedBytes: 101}},
		"percent > 100":   {{MountPoint: "/", TotalBytes: 100, UsagePercent: 101}},
		"nan percent":     {{MountPoint: "/", TotalBytes: 100, UsagePercent: math.NaN()}},
		"over max count":  makeTooManyDisks(MaxReportedDisks + 1),
	} {
		if ValidDiskSummaries(bad) {
			t.Fatalf("%s unexpectedly passed validation", name)
		}
	}
	bounded := BoundDiskSummaries(makeTooManyDisks(MaxReportedDisks + 5))
	if len(bounded) != MaxReportedDisks {
		t.Fatalf("bounded len = %d, want %d", len(bounded), MaxReportedDisks)
	}
}

func makeTooManyDisks(count int) []DiskSummary {
	items := make([]DiskSummary, count)
	for i := range items {
		items[i] = DiskSummary{
			Device:       fmt.Sprintf("/dev/sd%d", i),
			MountPoint:   fmt.Sprintf("/vol%d", i+1),
			FileSystem:   "ext4",
			TotalBytes:   1024,
			UsedBytes:    512,
			UsagePercent: 50,
		}
	}
	return items
}
