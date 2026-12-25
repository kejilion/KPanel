package contract

import (
	"encoding/json"
	"math"
	"path"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	MaxReportedDisks              = 32
	MaxDiskSummaryBytes           = 24 << 10
	MaxDiskSummaryPayloadBytes    = 32 << 10
	DiskDeviceMaxRunes            = 256
	DiskSummaryDeviceMaxBytes     = 512
	DiskMountPointMaxRunes        = 256
	DiskSummaryMountPointMaxBytes = 512
	DiskFileSystemMaxRunes        = 64
	DiskSummaryFileSystemMaxBytes = 128
	maxSafeJSONIntegerDisk        = uint64(1<<53 - 1)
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
		if !validDiskSummary(disk) || seen[disk.MountPoint] {
			return false
		}
		seen[disk.MountPoint] = true
	}
	if len(disks) == 0 {
		return true
	}
	encoded, err := json.Marshal(disks)
	return err == nil && len(encoded) <= MaxDiskSummaryBytes
}

// BoundDiskSummaries filters and caps locally collected disks for bounded
// telemetry reporting, keeping the marshaled JSON within MaxDiskSummaryBytes.
func BoundDiskSummaries(disks []DiskSummary) []DiskSummary {
	if len(disks) == 0 {
		return nil
	}
	result := make([]DiskSummary, 0, min(len(disks), MaxReportedDisks))
	seen := make(map[string]bool, min(len(disks), MaxReportedDisks))
	encodedBytes := 2 // JSON array brackets "[]"
	for _, disk := range disks {
		if len(result) >= MaxReportedDisks {
			break
		}
		if !validDiskSummary(disk) || seen[disk.MountPoint] {
			continue
		}
		entry, err := json.Marshal(disk)
		if err != nil {
			continue
		}
		delta := len(entry)
		if len(result) > 0 {
			delta++ // JSON comma separator
		}
		if encodedBytes+delta > MaxDiskSummaryBytes {
			continue
		}
		encodedBytes += delta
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

func validDiskSummary(disk DiskSummary) bool {
	return validDiskMountPoint(disk.MountPoint) &&
		(disk.Device == "" || validDiskText(disk.Device, DiskDeviceMaxRunes, DiskSummaryDeviceMaxBytes)) &&
		(disk.FileSystem == "" || validDiskText(disk.FileSystem, DiskFileSystemMaxRunes, DiskSummaryFileSystemMaxBytes)) &&
		disk.TotalBytes > 0 && disk.TotalBytes <= maxSafeJSONIntegerDisk &&
		disk.UsedBytes <= disk.TotalBytes &&
		!math.IsNaN(disk.UsagePercent) && !math.IsInf(disk.UsagePercent, 0) &&
		disk.UsagePercent >= 0 && disk.UsagePercent <= 100
}

func validDiskMountPoint(value string) bool {
	if !validDiskText(value, DiskMountPointMaxRunes, DiskSummaryMountPointMaxBytes) {
		return false
	}
	return path.IsAbs(value) && path.Clean(value) == value
}

func validDiskText(value string, maxRunes, maxBytes int) bool {
	if len(value) == 0 || len(value) > maxBytes || !utf8.ValidString(value) {
		return false
	}
	trimmed := strings.TrimSpace(value)
	if trimmed == "" || trimmed != value {
		return false
	}
	count := 0
	for _, r := range value {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || r == '\u2028' || r == '\u2029' {
			return false
		}
		count++
		if count > maxRunes {
			return false
		}
	}
	return true
}
