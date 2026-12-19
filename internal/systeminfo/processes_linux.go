//go:build linux

package systeminfo

import (
	"cmp"
	"context"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/kejilion/kejilion-panel/internal/contract"
)

type processSample struct {
	pid, parentPID int
	name, state    string
	ticks          uint64
	startTicks     uint64
	threads, nice  int
}

func (c *Collector) collectProcesses(ctx context.Context, query ProcessQuery) (ProcessSnapshot, error) {
	started := time.Now()
	beforeTotal, err := c.readCPUTimes()
	if err != nil {
		return ProcessSnapshot{}, err
	}
	before, truncated, err := readProcessSamples(c.ProcRoot)
	if err != nil {
		return ProcessSnapshot{}, err
	}
	timer := time.NewTimer(c.ProcessSampleInterval)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ProcessSnapshot{}, ctx.Err()
	case <-timer.C:
	}
	afterTotal, err := c.readCPUTimes()
	if err != nil {
		return ProcessSnapshot{}, err
	}
	after, afterTruncated, err := readProcessSamples(c.ProcRoot)
	if err != nil {
		return ProcessSnapshot{}, err
	}
	totalDelta := afterTotal.total - beforeTotal.total
	users := c.readProcessUsers()
	items := make([]ProcessMetric, 0, len(after))
	for pid, current := range after {
		previous, ok := before[pid]
		if !ok || previous.startTicks != current.startTicks || current.ticks < previous.ticks {
			continue
		}
		metric := ProcessMetric{
			PID: current.pid, ParentPID: current.parentPID, Name: current.name,
			State: current.state, StartTimeTicks: current.startTicks,
			Threads: current.threads, Nice: current.nice,
		}
		if totalDelta > 0 {
			metric.CPUPercent = float64(current.ticks-previous.ticks) / float64(totalDelta) * float64(runtime.NumCPU()) * 100
		}
		metric.MemoryBytes, metric.UserID = readProcessStatus(c.ProcRoot, pid)
		metric.User = users[metric.UserID]
		items = append(items, metric)
	}
	summary := processSummary(items, beforeTotal, afterTotal)
	var memory contract.MemorySummary
	if err := c.readMemory(&memory); err == nil {
		summary.MemoryUsedBytes = memory.UsedBytes
		summary.MemoryTotalBytes = memory.TotalBytes
	}
	var topCPU, topMemory, queryItems []ProcessMetric
	total := 0
	if query.Limit > 0 {
		queryItems, total = filterAndSortProcesses(items, query)
		truncated = truncated || total > len(queryItems)
	} else {
		topCPU, _ = filterAndSortProcesses(items, ProcessQuery{Sort: "cpu"})
		topMemory, _ = filterAndSortProcesses(items, ProcessQuery{Sort: "memory"})
		truncated = truncated || len(items) > maxProcessItems
	}
	return ProcessSnapshot{
		TopCPU: topCPU, TopMemory: topMemory, Items: queryItems, Total: total, Summary: summary,
		Scanned: len(after), Truncated: truncated || afterTruncated,
		SampleDuration: time.Since(started), CollectedAt: c.Now().UTC(),
	}, nil
}

func (c *Collector) readProcessUsers() map[int]string {
	users := make(map[int]string)
	for _, line := range strings.Split(readFileLimited(filepath.Join(c.EtcRoot, "passwd")), "\n") {
		fields := strings.Split(line, ":")
		if len(fields) < 3 || len(fields[0]) > 64 {
			continue
		}
		uid, err := strconv.Atoi(fields[2])
		if err == nil && uid >= 0 {
			users[uid] = fields[0]
		}
	}
	return users
}

func processSummary(items []ProcessMetric, before, after cpuTimes) ProcessSummary {
	summary := ProcessSummary{Total: len(items), CPUPercent: cpuUsagePercent(before, after)}
	for _, item := range items {
		switch item.State {
		case "R":
			summary.Running++
		case "T", "t":
			summary.Stopped++
		case "Z":
			summary.Zombie++
		default:
			summary.Sleeping++
		}
	}
	return summary
}

func filterAndSortProcesses(items []ProcessMetric, query ProcessQuery) ([]ProcessMetric, int) {
	// Only the legacy top lists use a zero limit and a secondary resource key.
	top := query.Limit == 0
	if top {
		if len(items) == 0 {
			return nil, 0
		}
		query.Limit = maxProcessItems
	}
	type row struct {
		*ProcessMetric
		text string
	}
	compare := func(a, b row) int {
		var order int
		switch query.Sort {
		case "memory":
			order = cmp.Compare(a.MemoryBytes, b.MemoryBytes)
			if top && order == 0 {
				order = cmp.Compare(a.CPUPercent, b.CPUPercent)
			}
		case "pid":
			order = cmp.Compare(a.PID, b.PID)
		case "name", "user":
			order = strings.Compare(a.text, b.text)
		case "state":
			order = strings.Compare(a.State, b.State)
		case "threads":
			order = cmp.Compare(a.Threads, b.Threads)
		default:
			order = cmp.Compare(a.CPUPercent, b.CPUPercent)
			if top && order == 0 {
				order = cmp.Compare(a.MemoryBytes, b.MemoryBytes)
			}
		}
		if order == 0 {
			return cmp.Compare(a.PID, b.PID)
		}
		if query.Order == "asc" {
			return order
		}
		return -order
	}

	search := strings.ToLower(query.Search)
	var rows [MaxProcessResults]row
	best := rows[:0]
	total := 0
	for i := range items {
		item := row{ProcessMetric: &items[i]}
		if search != "" && !strings.Contains(strings.ToLower(item.Name), search) &&
			!strings.Contains(strings.ToLower(item.User), search) &&
			!strings.Contains(strconv.Itoa(item.PID), search) {
			continue
		}
		total++
		switch query.Sort {
		case "name":
			item.text = strings.ToLower(item.Name)
		case "user":
			item.text = strings.ToLower(item.User)
		}
		// Keep only the requested prefix, but count every matching process.
		at := len(best)
		if at > 0 && compare(item, best[at-1]) < 0 {
			if at == query.Limit {
				best = best[:at-1]
			}
			at, _ = slices.BinarySearchFunc(best, item, compare)
		} else if at == query.Limit {
			continue
		}
		best = slices.Insert(best, at, item)
	}
	result := make([]ProcessMetric, len(best))
	for i, entry := range best {
		result[i] = *entry.ProcessMetric
	}
	return result, total
}

func readProcessSamples(root string) (map[int]processSample, bool, error) {
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil, false, err
	}
	pids := make([]int, 0, len(entries))
	for _, entry := range entries {
		pid, parseErr := strconv.Atoi(entry.Name())
		if parseErr == nil && pid > 0 && entry.IsDir() {
			pids = append(pids, pid)
		}
	}
	slices.Sort(pids)
	truncated := len(pids) > maxProcessScan
	if truncated {
		pids = pids[:maxProcessScan]
	}
	result := make(map[int]processSample, len(pids))
	for _, pid := range pids {
		data, readErr := os.ReadFile(filepath.Join(root, strconv.Itoa(pid), "stat"))
		if readErr != nil {
			continue
		}
		value, parseErr := parseProcessStat(strings.TrimSpace(string(data)))
		if parseErr == nil {
			result[pid] = value
		}
	}
	return result, truncated, nil
}

func parseProcessStat(value string) (processSample, error) {
	open := strings.IndexByte(value, '(')
	close := strings.LastIndex(value, ") ")
	if open <= 0 || close <= open {
		return processSample{}, errors.New("invalid process stat")
	}
	pid, err := strconv.Atoi(strings.TrimSpace(value[:open]))
	if err != nil {
		return processSample{}, err
	}
	fields := strings.Fields(value[close+2:])
	if len(fields) < 20 {
		return processSample{}, errors.New("incomplete process stat")
	}
	parentPID, err := strconv.Atoi(fields[1])
	if err != nil {
		return processSample{}, err
	}
	userTicks, err := strconv.ParseUint(fields[11], 10, 64)
	if err != nil {
		return processSample{}, err
	}
	systemTicks, err := strconv.ParseUint(fields[12], 10, 64)
	if err != nil {
		return processSample{}, err
	}
	startTicks, err := strconv.ParseUint(fields[19], 10, 64)
	if err != nil {
		return processSample{}, err
	}
	niceValue, err := strconv.Atoi(fields[16])
	if err != nil {
		return processSample{}, err
	}
	threads, err := strconv.Atoi(fields[17])
	if err != nil || threads < 0 {
		return processSample{}, errors.New("invalid process thread count")
	}
	return processSample{
		pid: pid, parentPID: parentPID, name: value[open+1 : close], state: fields[0],
		ticks: userTicks + systemTicks, startTicks: startTicks, nice: niceValue, threads: threads,
	}, nil
}

func readProcessStatus(root string, pid int) (uint64, int) {
	data, err := os.ReadFile(filepath.Join(root, strconv.Itoa(pid), "status"))
	if err != nil {
		return 0, 0
	}
	var memory uint64
	userID := 0
	for line := range strings.SplitSeq(string(data), "\n") {
		switch {
		case strings.HasPrefix(line, "VmRSS:"):
			fields := strings.Fields(line)
			if len(fields) >= 2 {
				value, _ := strconv.ParseUint(fields[1], 10, 64)
				memory = value * 1024
			}
		case strings.HasPrefix(line, "Uid:"):
			fields := strings.Fields(line)
			if len(fields) >= 2 {
				userID, _ = strconv.Atoi(fields[1])
			}
		}
	}
	return memory, userID
}
