package notification

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"time"

	"github.com/kejilion/kejilion-panel/internal/cluster"
	"github.com/kejilion/kejilion-panel/internal/contract"
)

func (s *Service) handleDiskAlerts(
	host cluster.Host,
	threshold float64,
	now time.Time,
	locale string,
	send func(cluster.Host, string, string, string) (bool, bool),
) bool {
	if host.LastSnapshot == nil {
		return false
	}
	disks := hostNotificationDisks(host)
	if len(disks) <= 1 {
		changed := s.pruneDiskAlertStates(host.ID, nil)
		if diskMetricAvailable(host.LastSnapshot.Telemetry) {
			changed = s.handleThreshold(
				host, "disk",
				host.LastSnapshot.Telemetry.Disk.UsagePercent,
				threshold, "%", now, locale, send,
			) || changed
		}
		return changed
	}

	activeKeys := make(map[string]struct{}, len(disks))
	hasRootMount := false
	for _, disk := range disks {
		if disk.MountPoint == "/" {
			hasRootMount = true
		}
		activeKeys[diskAlertStateKey(host.ID, disk.MountPoint)] = struct{}{}
	}

	changed := s.pruneDiskAlertStates(host.ID, activeKeys)
	if !hasRootMount {
		// Windows multi-disk nodes track each fixed drive under an explicit
		// per-drive key; drop an idle legacy ":disk" entry if one existed.
		changed = s.pruneIdleAlertState(host.ID+":disk") || changed
	}

	for _, disk := range disks {
		stateKey := diskAlertStateKey(host.ID, disk.MountPoint)
		diskLabel := diskAlertDisplayLabel(disk.MountPoint, locale)
		metricLabel := localizedDiskMetricLabel(diskLabel, locale)
		isSecondary := stateKey != host.ID+":disk"
		changed = s.handleThresholdEntry(
			host, "disk", stateKey, metricLabel,
			disk.UsagePercent, threshold, "%", isSecondary,
			now, locale, send,
		) || changed
	}
	return changed
}

func hostNotificationDisks(host cluster.Host) []contract.DiskSummary {
	raw := host.Disks
	if len(raw) == 0 && host.LastSnapshot != nil {
		raw = host.LastSnapshot.Telemetry.Disks
	}
	if len(raw) == 0 {
		return nil
	}
	result := make([]contract.DiskSummary, 0, minInt(len(raw), contract.MaxReportedDisks))
	seen := make(map[string]bool, len(raw))
	for _, disk := range raw {
		if len(result) >= contract.MaxReportedDisks {
			break
		}
		if disk.MountPoint == "" || seen[disk.MountPoint] || !diskSummaryAvailable(disk) {
			continue
		}
		seen[disk.MountPoint] = true
		result = append(result, disk)
	}
	return result
}

func diskSummaryAvailable(disk contract.DiskSummary) bool {
	return disk.TotalBytes > 0 && disk.UsedBytes <= disk.TotalBytes &&
		finiteMetric(disk.UsagePercent) && disk.UsagePercent <= 100
}

func diskAlertStateKey(hostID, mountPoint string) string {
	if mountPoint == "/" {
		return hostID + ":disk"
	}
	candidate := hostID + ":disk:" + mountPoint
	if len(candidate) <= 256 && validAlertKey(candidate) {
		return candidate
	}
	sum := sha256.Sum256([]byte(mountPoint))
	return hostID + ":disk:#" + hex.EncodeToString(sum[:16])
}

func diskAlertDisplayLabel(mountPoint, locale string) string {
	if mountPoint == "/" {
		switch locale {
		case "en-US":
			return "System disk /"
		case "zh-TW":
			return "系統盤 /"
		default:
			return "系统盘 /"
		}
	}
	if len(mountPoint) == 2 && mountPoint[0] == '/' {
		letter := mountPoint[1]
		if (letter >= 'A' && letter <= 'Z') || (letter >= 'a' && letter <= 'z') {
			return strings.ToUpper(string(letter)) + ":"
		}
	}
	return safeMessageText(mountPoint)
}

func localizedDiskMetricLabel(diskLabel, locale string) string {
	base := localizedMetricLabel("disk", locale)
	if diskLabel == "" {
		return base
	}
	if locale == "en-US" {
		return fmt.Sprintf("%s (%s)", base, diskLabel)
	}
	return fmt.Sprintf("%s（%s）", base, diskLabel)
}

func (s *Service) pruneDiskAlertStates(hostID string, keep map[string]struct{}) bool {
	prefix := hostID + ":disk:"
	changed := false
	s.mu.Lock()
	for key := range s.alerts {
		if !strings.HasPrefix(key, prefix) {
			continue
		}
		if _, ok := keep[key]; !ok {
			delete(s.alerts, key)
			changed = true
		}
	}
	s.mu.Unlock()
	return changed
}

func (s *Service) pruneIdleAlertState(key string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	state, exists := s.alerts[key]
	if !exists || state.Active {
		return false
	}
	delete(s.alerts, key)
	return true
}

func (s *Service) lookupAlertState(key string) (alertState, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	state, exists := s.alerts[key]
	return state, exists
}

func (s *Service) deleteAlertState(key string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.alerts, key)
}
