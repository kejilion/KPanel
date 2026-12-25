package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"strings"
	"sync/atomic"
	"time"
	"unicode/utf8"
)

const (
	defaultSharedScriptBusyInterval     = time.Second
	defaultSharedScriptRetryInterval    = 2 * time.Second
	defaultSharedScriptMaxRetryInterval = 30 * time.Second
)

var errSharedScriptMigrationBusy = errors.New("KPanel lifecycle is still running")

// Older installed updaters finish using their own lifecycle before installing
// the target lifecycle. Let that transaction release its lock before migrating;
// neither failed upgrades nor an Agent health probe may change the SSH script.
type sharedScriptMigration struct {
	ready            atomic.Bool
	execute          func(context.Context) error
	interval         time.Duration
	retryInterval    time.Duration
	maxRetryInterval time.Duration
}

func newSharedScriptMigration(enabled bool) *sharedScriptMigration {
	m := &sharedScriptMigration{
		execute:          migrateSharedScript,
		interval:         defaultSharedScriptBusyInterval,
		retryInterval:    defaultSharedScriptRetryInterval,
		maxRetryInterval: defaultSharedScriptMaxRetryInterval,
	}
	_, managedErr := os.Lstat("/home/docker/kpanel/.managed-by-kejilion-app")
	_, privateErr := os.Lstat("/home/docker/kpanel/bin/kejilion.sh")
	m.ready.Store(!enabled || errors.Is(managedErr, os.ErrNotExist) || errors.Is(privateErr, os.ErrNotExist))
	return m
}

func (m *sharedScriptMigration) Ready() bool { return m.ready.Load() }

func (m *sharedScriptMigration) Run(ctx context.Context) {
	busyDelay := m.interval
	if busyDelay <= 0 {
		busyDelay = defaultSharedScriptBusyInterval
	}
	failureDelay := m.retryInterval
	if failureDelay <= 0 {
		failureDelay = busyDelay
	}
	maxFailureDelay := m.maxRetryInterval
	if maxFailureDelay < failureDelay {
		maxFailureDelay = failureDelay
	}
	currentFailureDelay := failureDelay
	lastError := ""
	hadFailure := false

	for !m.Ready() {
		if ctx.Err() != nil {
			return
		}
		err := m.execute(ctx)
		if err == nil {
			m.ready.Store(true)
			if hadFailure {
				slog.Info("shared host script migration completed; host mutations unblocked")
			}
			return
		}
		var wait time.Duration
		if errors.Is(err, errSharedScriptMigrationBusy) {
			wait = busyDelay
			currentFailureDelay = failureDelay
		} else {
			hadFailure = true
			if ctx.Err() == nil {
				message := err.Error()
				if message != lastError {
					slog.Error("shared host script migration failed; host mutations remain blocked until resolved", "error", err)
					lastError = message
				}
			}
			wait = currentFailureDelay
			currentFailureDelay = min(currentFailureDelay*2, maxFailureDelay)
		}
		timer := time.NewTimer(wait)
		select {
		case <-ctx.Done():
			if !timer.Stop() {
				select {
				case <-timer.C:
				default:
				}
			}
			return
		case <-timer.C:
		}
	}
}

func migrateSharedScript(ctx context.Context) error {
	if err := validateSharedScriptCommandPaths(); err != nil {
		return fmt.Errorf("migrate packaged shared script: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	command := exec.CommandContext(ctx, "/bin/bash", "-c", sharedScriptMigrationCommand)
	command.Env = []string{"PATH=/usr/local/bin:/usr/bin:/bin", "LANG=C.UTF-8"}
	if _, err := command.Output(); err != nil {
		return formatSharedScriptMigrationError(err)
	}
	return nil
}

func formatSharedScriptMigrationError(err error) error {
	var exit *exec.ExitError
	if errors.As(err, &exit) {
		if exit.ExitCode() == 75 {
			return errSharedScriptMigrationBusy
		}
		stderr := string(exit.Stderr)
		for line := range strings.Lines(stderr) {
			if detail, ok := strings.CutPrefix(strings.TrimSpace(line), "KPanel shared script path check: "); ok && strings.TrimSpace(detail) != "" {
				return fmt.Errorf("migrate packaged shared script: %s: %w", strings.TrimSpace(detail), err)
			}
		}
		if detail := lastNonEmptyMigrationLine(stderr, 240); detail != "" {
			return fmt.Errorf("migrate packaged shared script: %s: %w", detail, err)
		}
	}
	return fmt.Errorf("migrate packaged shared script: %w", err)
}

func lastNonEmptyMigrationLine(output string, maxBytes int) string {
	last := ""
	for line := range strings.Lines(output) {
		trimmed := strings.TrimSpace(line)
		if trimmed != "" {
			last = trimmed
		}
	}
	if len(last) <= maxBytes {
		return last
	}
	cut := maxBytes
	for cut > 0 && !utf8.RuneStart(last[cut]) {
		cut--
	}
	return last[:cut]
}

// Only the root-owned lifecycle extracted from the pinned image is sourced.
// No request, environment variable or remote source can select these paths.
const sharedScriptMigrationCommand = `set -eu
app=/home/docker/kpanel
private="$app/bin/kejilion.sh"
life="$app/bin/kpanel.conf"
fail_check() {
  printf 'KPanel shared script path check: %s: %s\n' "$1" "$2" >&2
  exit 77
}
check_trusted_file() {
  local path="$1" uid mode
  [ -e "$path" ] || [ -L "$path" ] || fail_check "$path" "file does not exist"
  [ ! -L "$path" ] || fail_check "$path" "symbolic links are not allowed"
  [ -f "$path" ] || fail_check "$path" "expected a regular file"
  uid="$(stat -c '%u' "$path" 2>/dev/null)" || fail_check "$path" "unable to read ownership and permissions"
  [ "$uid" = 0 ] || fail_check "$path" "owned by UID $uid, expected root (UID 0)"
  mode="$(stat -c '%a' "$path" 2>/dev/null)" || fail_check "$path" "unable to read ownership and permissions"
  (( (8#$mode & 8#022) == 0 )) || fail_check "$path" "mode $mode allows group or other users to write"
}
check_trusted_dir() {
  local path="$1" allow_sticky="${2:-0}" uid mode
  [ -e "$path" ] || [ -L "$path" ] || fail_check "$path" "directory does not exist"
  [ ! -L "$path" ] || fail_check "$path" "symbolic links are not allowed"
  [ -d "$path" ] || fail_check "$path" "expected a directory"
  uid="$(stat -c '%u' "$path" 2>/dev/null)" || fail_check "$path" "unable to read ownership and permissions"
  [ "$uid" = 0 ] || fail_check "$path" "owned by UID $uid, expected root (UID 0)"
  mode="$(stat -c '%a' "$path" 2>/dev/null)" || fail_check "$path" "unable to read ownership and permissions"
  if (( (8#$mode & 8#022) != 0 )); then
    if [ "$allow_sticky" = 1 ] && (( (8#$mode & 8#1000) != 0 )); then
      return 0
    fi
    if [ "$allow_sticky" = 1 ]; then
      fail_check "$path" "mode $mode allows group or other users to write without sticky bit"
    fi
    fail_check "$path" "mode $mode allows group or other users to write"
  fi
}
uid="$(id -u)"
[ "$uid" = 0 ] || fail_check "process" "running as UID $uid, expected root (UID 0)"
[ -e "$app/.managed-by-kejilion-app" ] || [ -L "$app/.managed-by-kejilion-app" ] || exit 0
[ -e "$private" ] || [ -L "$private" ] || exit 0
check_trusted_dir /home
docker_uid="$(stat -c '%u' /home/docker 2>/dev/null)" || fail_check /home/docker "unable to read ownership and permissions"
[ "$docker_uid" = 0 ] || fail_check /home/docker "owned by UID $docker_uid, expected root (UID 0)"
if [ ! -L /home/docker ]; then
  docker_mode="$(stat -c '%a' /home/docker 2>/dev/null)" || fail_check /home/docker "unable to read ownership and permissions"
  (( (8#$docker_mode & 8#022) == 0 )) || fail_check /home/docker "mode $docker_mode allows group or other users to write"
fi
[ ! -L "$app" ] || fail_check "$app" "symbolic links are not allowed"
resolved="$(readlink -f "$app" 2>/dev/null)" || fail_check "$app" "unable to resolve canonical path"
[ -d "$resolved" ] || fail_check "$resolved" "expected a directory"
parent="$resolved/bin"
while :; do
  check_trusted_dir "$parent"
  [ "$parent" != / ] || break
  parent="$(dirname "$parent")"
done
[ -e "$app/.managed-by-kejilion-app" ] || [ -L "$app/.managed-by-kejilion-app" ] || exit 0
[ -e "$private" ] || [ -L "$private" ] || exit 0
check_trusted_file "$app/.managed-by-kejilion-app"
check_trusted_file "$life"
check_trusted_file "$private"
lock=/run/lock/kejilion-kpanel-lifecycle.lock
check_trusted_dir /run
check_trusted_dir /run/lock 1
[ ! -L "$lock" ] || fail_check "$lock" "symbolic links are not allowed"
if [ -e "$lock" ]; then check_trusted_file "$lock"; fi
umask 077
exec 9>>"$lock"
[ ! -L "$lock" ] || fail_check "$lock" "symbolic links are not allowed"
[ -f /proc/$$/fd/9 ] || fail_check "$lock" "opened lock descriptor is not a regular file"
lock_uid="$(stat -Lc '%u' /proc/$$/fd/9 2>/dev/null)" || fail_check "$lock" "unable to read opened lock ownership and permissions"
[ "$lock_uid" = 0 ] || fail_check "$lock" "owned by UID $lock_uid, expected root (UID 0)"
lock_mode="$(stat -Lc '%a' /proc/$$/fd/9 2>/dev/null)" || fail_check "$lock" "unable to read opened lock ownership and permissions"
(( (8#$lock_mode & 8#022) == 0 )) || fail_check "$lock" "mode $lock_mode allows group or other users to write"
flock -n 9 || exit 75
[ ! -e "$app/update-state/transaction" ] || exit 75
[ -e "$app/.managed-by-kejilion-app" ] || [ -L "$app/.managed-by-kejilion-app" ] || exit 0
[ -e "$private" ] || [ -L "$private" ] || exit 0
check_trusted_file "$life"
check_trusted_file "$private"
grep -Fx '# KPanel shared script migration: v1' "$life" >/dev/null || fail_check "$life" "missing required migration marker '# KPanel shared script migration: v1'"
docker_app_plus() { :; }
entry() {
  . "$life"
  local KJ_KPANEL_LIFECYCLE_LOCK_HELD=1
  kpanel_migrate_legacy_shared_script
}
entry
`
