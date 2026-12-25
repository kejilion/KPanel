package contract

import (
	"math"
	"strings"
	"unicode"
)

const (
	MaxReportedDisks           = 32
	MaxDiskSummaryPayloadBytes = 32 << 10
	DiskDeviceMaxRunes         = 256
	DiskMountPointMaxRunes     = 256
	DiskFileSystemMaxRunes     = 64
	maxSafeJSONIntegerDisk     = uint64(1<<53 - 1)
)

// SelectPrimaryDisk chooses the single summary disk used by legacy telemetry,
// historical capacity sampling, and cluster alerts. Root ("/") always wins on
// POSIX systems; otherwise the largest volume is chosen for compatibility.
func SelectPrimaryDisk(disks []DiskSummary) DiskCapacitySummary {
	if len(disks) == 0 {
		return DiskCapacitySummary{}
	}
	selected := disks[0]
	for _, candidate := range disks {
		if candidate.MountPoint == "/" ||
			(selected.MountPoint != "/" && candidate.TotalBytes > selected.TotalBytes) {
			selected = candidate
		}
	}
	return DiskCapacitySummary{
		TotalBytes:   selected.TotalBytes,
		UsedBytes:    selected.UsedBytes,
		UsagePercent: selected.UsagePercent,
	}
}

// ValidDiskSummaries validates an untrusted bounded disk list crossing a
// federation or light-node boundary.
func ValidDiskSummaries(disks []DiskSummary) bool {
	if len(disks) > MaxReportedDisks {
		return false
	}
	seen := make(map[string]bool, len(disks))
	for _, disk := range disks {
		if disk.MountPoint == "" ||
			!validDiskText(disk.MountPoint, DiskMountPointMaxRunes) ||
			(disk.Device != "" && !validDiskText(disk.Device, DiskDeviceMaxRunes)) ||
			(disk.FileSystem != "" && !validDiskText(disk.FileSystem, DiskFileSystemMaxRunes)) ||
			disk.TotalBytes > maxSafeJSONIntegerDisk ||
			disk.UsedBytes > disk.TotalBytes ||
			math.IsNaN(disk.UsagePercent) || math.IsInf(disk.UsagePercent, 0) ||
			disk.UsagePercent < 0 || disk.UsagePercent > 100 ||
			seen[disk.MountPoint] {
			return false
		}
		seen[disk.MountPoint] = true
	}
	return true
}

// BoundDiskSummaries filters and caps locally collected disks for bounded
// telemetry reporting.
func BoundDiskSummaries(disks []DiskSummary) []DiskSummary {
	if len(disks) == 0 {
		return nil
	}
	result := make([]DiskSummary, 0, min(len(disks), MaxReportedDisks))
	seen := make(map[string]bool, min(len(disks), MaxReportedDisks))
	for _, disk := range disks {
		if len(result) >= MaxReportedDisks {
			break
		}
		if disk.MountPoint == "" ||
			!validDiskText(disk.MountPoint, DiskMountPointMaxRunes) ||
			(disk.Device != "" && !validDiskText(disk.Device, DiskDeviceMaxRunes)) ||
			(disk.FileSystem != "" && !validDiskText(disk.FileSystem, DiskFileSystemMaxRunes)) ||
			disk.TotalBytes == 0 || disk.TotalBytes > maxSafeJSONIntegerDisk ||
			disk.UsedBytes > disk.TotalBytes ||
			math.IsNaN(disk.UsagePercent) || math.IsInf(disk.UsagePercent, 0) ||
			disk.UsagePercent < 0 || disk.UsagePercent > 100 ||
			seen[disk.MountPoint] {
			continue
		}
		seen[disk.MountPoint] = true
		result = append(result, disk)
	}
	if len(result) == 0 {
		return nil
	}
	return result
}

// CloneDiskSummaries returns a deep copy of a validated disk list, or nil when
// empty or malformed.
func CloneDiskSummaries(disks []DiskSummary) []DiskSummary {
	if len(disks) == 0 || !ValidDiskSummaries(disks) {
		return nil
	}
	return append([]DiskSummary(nil), disks...)
}

func validDiskText(value string, maxRunes int) bool {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" || trimmed != value {
		return false
	}
	count := 0
	for _, r := range value {
		if unicode.IsControl(r) {
			return false
		}
		count++
		if count > maxRunes {
			return false
		}
	}
	return true
}
