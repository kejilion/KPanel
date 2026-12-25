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

const (
	maxSecondaryDiskAlertStatesPerHost = 8
	reservedCoreAlertStates            = 256
	maxDiskEventsPerHostTick           = 2
	maxDiskEventsPerHostWindow         = 4
	diskAlertDisplayMaxRunes           = 96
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
		// Non-root multi-disk hosts (such as Windows multi-drive nodes) track
		// every volume under an explicit per-mount key; remove any legacy
		// ":disk" slot (even if previously active) so it cannot leak forever.
		changed = s.deleteAlertStateIfPresent(host.ID+":disk") || changed
	}

	tickDispatches := 0
	rateLimitedSend := func(target cluster.Host, rule, kind, message string) (bool, bool) {
		if tickDispatches >= maxDiskEventsPerHostTick || !s.consumeHostDiskEventQuota(target.ID, now) {
			return false, false
		}
		success, attempted := send(target, rule, kind, message)
		if attempted {
			tickDispatches++
		}
		return success, attempted
	}

	for _, disk := range disks {
		stateKey := diskAlertStateKey(host.ID, disk.MountPoint)
		diskLabel := diskAlertDisplayLabel(disk.MountPoint, locale)
		metricLabel := localizedDiskMetricLabel(diskLabel, locale)
		isSecondary := stateKey != host.ID+":disk"
		changed = s.handleThresholdEntry(
			host, "disk", stateKey, metricLabel,
			disk.UsagePercent, threshold, "%", isSecondary,
			now, locale, rateLimitedSend,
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
	cleaned := safeMessageText(mountPoint)
	// Neutralize mention, markdown link, and scheme sequences from untrusted
	// mount paths or volume labels before interpolating into channel text.
	cleaned = strings.ReplaceAll(cleaned, "://", " ")
	cleaned = strings.Map(func(r rune) rune {
		switch r {
		case '@', '<', '>', '[', ']':
			return ' '
		default:
			return r
		}
	}, cleaned)
	cleaned = strings.Join(strings.Fields(cleaned), " ")
	runes := []rune(cleaned)
	if len(runes) > diskAlertDisplayMaxRunes {
		return string(runes[:diskAlertDisplayMaxRunes-3]) + "..."
	}
	return cleaned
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

func (s *Service) reserveSecondaryDiskAlertState(hostID, key string) (alertState, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if state, ok := s.alerts[key]; ok {
		return state, true
	}
	if len(s.alerts) >= MaxAlertStates-reservedCoreAlertStates {
		return alertState{}, false
	}
	prefix := hostID + ":disk:"
	secondaryCount := 0
	for existingKey := range s.alerts {
		if strings.HasPrefix(existingKey, prefix) {
			secondaryCount++
		}
	}
	if secondaryCount >= maxSecondaryDiskAlertStatesPerHost {
		return alertState{}, false
	}
	s.alerts[key] = alertState{}
	return alertState{}, true
}

func (s *Service) consumeHostDiskEventQuota(hostID string, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.diskAlertBuckets == nil {
		s.diskAlertBuckets = make(map[string][]time.Time)
	}
	cutoff := now.Add(-alertRetryInterval)
	existing := s.diskAlertBuckets[hostID]
	kept := existing[:0]
	for _, ts := range existing {
		if !ts.Before(cutoff) && !ts.After(now) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= maxDiskEventsPerHostWindow {
		s.diskAlertBuckets[hostID] = kept
		return false
	}
	kept = append(kept, now)
	s.diskAlertBuckets[hostID] = kept
	return true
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

func (s *Service) deleteAlertStateIfPresent(key string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.alerts[key]; !exists {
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

func extractDiskMetricLabelFromMessage(message string) string {
	for _, line := range strings.Split(message, "\n") {
		for _, prefix := range []string{"已恢复：", "已恢復：", "Recovered: "} {
			if rest, ok := strings.CutPrefix(line, prefix); ok {
				for _, sep := range []string{" 当前 ", " 目前 ", ", current "} {
					if label, _, found := strings.Cut(rest, sep); found {
						return strings.TrimSpace(label)
					}
				}
			}
		}
	}
	return ""
}
