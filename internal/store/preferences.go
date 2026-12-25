package store

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

// Preferences is bounded Panel-owned UI state, shared by the single administrator.
// Nil sections have not been configured and may be migrated once by a client.
type Preferences struct {
	CinemaPlayback  *CinemaPlaybackPreference `json:"cinemaPlayback,omitempty"`
	Browser         *BrowserPreferences       `json:"browser,omitempty"`
	Locale          string                    `json:"locale,omitempty"`
	Desktop         *DesktopPreferences       `json:"desktop,omitempty"`
	GalleryLocation *MediaLocation            `json:"galleryLocation,omitempty"`
	MusicLocation   *MediaLocation            `json:"musicLocation,omitempty"`
	CinemaLocation  *MediaLocation            `json:"cinemaLocation,omitempty"`
	MusicPlayback   *MusicPlaybackPreference  `json:"musicPlayback,omitempty"`
}

type MediaLocation struct {
	Path   string `json:"path"`
	HostID string `json:"hostId"`
}

var mediaHostPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{0,128}$`)

// Match JavaScript String.trim so a path accepted by the client is never
// rejected during a combined preferences update. Go's TrimSpace differs.
func mediaTrimSpace(r rune) bool {
	return r == 0x20 || (r >= 0x09 && r <= 0x0d) || r == 0x00a0 || r == 0x1680 || (r >= 0x2000 && r <= 0x200a) || r == 0x2028 || r == 0x2029 || r == 0x202f || r == 0x205f || r == 0x3000 || r == 0xfeff
}

func validMediaLocation(value *MediaLocation, allowRoot bool) bool {
	if value == nil {
		return true
	}
	p := value.Path
	if !utf8.ValidString(p) || len(p) > 4096 || len(utf16.Encode([]rune(p))) > 1024 || strings.TrimFunc(p, mediaTrimSpace) != p || !strings.HasPrefix(p, "/") || strings.Contains(p, "\\") || strings.IndexFunc(p, func(r rune) bool { return r < 32 || r == 127 }) >= 0 || !mediaHostPattern.MatchString(value.HostID) {
		return false
	}
	if p == "/" {
		return allowRoot
	}
	for _, part := range strings.Split(p[1:], "/") {
		if part == "" || part == "." || part == ".." {
			return false
		}
	}
	return true
}

// MusicPlaybackPreference is a bounded resume checkpoint, not an audio stream.
type MusicPlaybackPreference struct {
	Path     string           `json:"path"`
	HostID   string           `json:"hostId"`
	Position float64          `json:"position"`
	Playing  bool             `json:"playing"`
	Repeat   string           `json:"repeat"`
	Shuffle  bool             `json:"shuffle"`
	Queue    []MusicQueueItem `json:"queue"`
}

type MusicQueueItem struct {
	Path   string `json:"path"`
	HostID string `json:"hostId"`
}

var musicHostPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{0,128}$`)

func validMusicPlayback(m *MusicPlaybackPreference) bool {
	if m == nil {
		return true
	}
	if len(m.Queue) > 2000 {
		return false
	}
	seen, bytes := make(map[MusicQueueItem]bool, len(m.Queue)), 0
	for _, item := range m.Queue {
		if item.Path == "" || !validMusicReference(item.Path, item.HostID) || seen[item] {
			return false
		}
		seen[item] = true
		bytes += len(item.Path) + len(item.HostID)
		if bytes > 256*1024 {
			return false
		}
	}
	if !musicHostPattern.MatchString(m.HostID) || math.IsNaN(m.Position) || math.IsInf(m.Position, 0) || m.Position < 0 || m.Position > 31536000 || (m.Repeat != "off" && m.Repeat != "all" && m.Repeat != "one") {
		return false
	}
	if m.Path == "" {
		return m.HostID == "" && m.Position == 0 && !m.Playing
	}
	return validMusicReference(m.Path, m.HostID)
}

func validMusicReference(path, host string) bool {
	if !musicHostPattern.MatchString(host) || !utf8.ValidString(path) || len(path) > 4096 || !strings.HasPrefix(path, "/") || strings.Contains(path, "\\") || strings.IndexFunc(path, func(r rune) bool { return r < 32 || r == 127 }) >= 0 {
		return false
	}
	for _, part := range strings.Split(path[1:], "/") {
		if part == "" || part == "." || part == ".." {
			return false
		}
	}
	return true
}

type BrowserPreferences struct {
	StartURL string `json:"startURL"`
}

type DesktopPreferences struct {
	Mode           string              `json:"mode"`
	Windows        []DesktopWindow     `json:"windows"`
	WindowSizes    []DesktopWindowSize `json:"windowSizes"`
	SideSplitRatio float64             `json:"sideSplitRatio"`
	FocusedID      int64               `json:"focusedId"`
}

type DesktopGeometry struct {
	Left   float64 `json:"left"`
	Top    float64 `json:"top"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

type DesktopWindow struct {
	ID             int64            `json:"id"`
	Path           string           `json:"path"`
	Geometry       DesktopGeometry  `json:"geometry"`
	Minimized      bool             `json:"minimized"`
	Maximized      bool             `json:"maximized"`
	Snap           string           `json:"snap"`
	Z              int              `json:"z"`
	Pinned         bool             `json:"pinned,omitempty"`
	PinnedGeometry *DesktopGeometry `json:"pinnedGeometry,omitempty"`
}

type DesktopWindowSize struct {
	Path   string  `json:"path"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

var desktopRoutePattern = regexp.MustCompile(`^/(overview|monitoring|processes|browser|ai|ai/s/[A-Za-z0-9_-]{1,128}|sites|sites/environment|sites/monitor|apps|docker|files|gallery|music|cinema|terminal|diagnostics|cluster|system|activity|settings|settings/guides|guides|offers|virtual-machines|jobs|audit|app-script/[A-Za-z0-9_-]{1,128}|command-shortcut/[a-f0-9]{32})$`)

func validDesktopPath(path string) bool {
	return len(path) <= 768 && utf8.ValidString(path) && !strings.Contains(path, "\\") && strings.IndexFunc(path, func(r rune) bool { return r < 32 || r == 127 }) < 0 && desktopRoutePattern.MatchString(strings.SplitN(strings.SplitN(path, "?", 2)[0], "#", 2)[0])
}

func validDimension(value float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0) && value > 0 && value <= 16384
}

func ValidatePreferences(value Preferences) error {
	if !validMusicPlayback(value.MusicPlayback) || !validCinemaPlayback(value.CinemaPlayback) {
		return ErrInvalidRecord
	}
	if !validMediaLocation(value.GalleryLocation, false) || (value.GalleryLocation != nil && value.GalleryLocation.HostID != "") || !validMediaLocation(value.MusicLocation, true) || !validMediaLocation(value.CinemaLocation, true) {
		return ErrInvalidRecord
	}
	if b := value.Browser; b != nil && b.StartURL != "" {
		u, err := url.Parse(b.StartURL)
		if len(b.StartURL) > 4096 || !utf8.ValidString(b.StartURL) || strings.IndexFunc(b.StartURL, func(r rune) bool { return r <= 32 || r == 127 }) >= 0 || err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" || u.User != nil {
			return ErrInvalidRecord
		}
	}
	if value.Locale != "" && value.Locale != "zh-CN" && value.Locale != "zh-TW" && value.Locale != "en-US" {
		return ErrInvalidRecord
	}
	d := value.Desktop
	if d == nil {
		return nil
	}
	if (d.Mode != "classic" && d.Mode != "desktop") || len(d.Windows) > 8 || len(d.WindowSizes) > 32 || math.IsNaN(d.SideSplitRatio) || d.SideSplitRatio <= 0 || d.SideSplitRatio >= 1 {
		return ErrInvalidRecord
	}
	ids := map[int64]bool{}
	for _, w := range d.Windows {
		g := w.Geometry
		if w.ID <= 0 || w.ID > 9007199254740991 || ids[w.ID] || !validDesktopPath(w.Path) || !validDimension(g.Width) || !validDimension(g.Height) || math.IsNaN(g.Left) || math.IsNaN(g.Top) || math.Abs(g.Left) > 16384 || math.Abs(g.Top) > 16384 || (w.Snap != "" && w.Snap != "left" && w.Snap != "right") || w.Z < 0 || w.Z > 1000 {
			return ErrInvalidRecord
		}
		if w.Pinned {
			if w.PinnedGeometry == nil || w.Maximized || w.Snap != "" {
				return ErrInvalidRecord
			}
			pg := w.PinnedGeometry
			if !validDimension(pg.Width) || !validDimension(pg.Height) || math.IsNaN(pg.Left) || math.IsInf(pg.Left, 0) || math.IsNaN(pg.Top) || math.IsInf(pg.Top, 0) || pg.Left < 0 || pg.Left > 16384 || pg.Top < 0 || pg.Top > 65536 {
				return ErrInvalidRecord
			}
		} else if w.PinnedGeometry != nil {
			return ErrInvalidRecord
		}
		ids[w.ID] = true
	}
	if d.FocusedID != 0 && !ids[d.FocusedID] {
		return ErrInvalidRecord
	}
	paths := map[string]bool{}
	for _, size := range d.WindowSizes {
		// Size preferences are canonical catalogue paths, never route queries.
		if (!validDesktopPath(size.Path) && size.Path != "/app-script" && size.Path != "/command-shortcut") || strings.ContainsAny(size.Path, "?#") || paths[size.Path] || !validDimension(size.Width) || !validDimension(size.Height) {
			return ErrInvalidRecord
		}
		paths[size.Path] = true
	}
	return nil
}

func clonePreferences(value Preferences) Preferences {
	if value.CinemaPlayback != nil {
		value.CinemaPlayback = &CinemaPlaybackPreference{Entries: append([]CinemaCheckpoint{}, value.CinemaPlayback.Entries...)}
	}
	if value.MusicPlayback != nil {
		v := *value.MusicPlayback
		if v.Queue != nil {
			v.Queue = append([]MusicQueueItem{}, v.Queue...)
		}
		value.MusicPlayback = &v
	}
	if value.GalleryLocation != nil {
		v := *value.GalleryLocation
		value.GalleryLocation = &v
	}
	if value.MusicLocation != nil {
		v := *value.MusicLocation
		value.MusicLocation = &v
	}
	if value.CinemaLocation != nil {
		v := *value.CinemaLocation
		value.CinemaLocation = &v
	}
	if value.Browser != nil {
		b := *value.Browser
		value.Browser = &b
	}
	if value.Desktop != nil {
		d := *value.Desktop
		d.Windows = append([]DesktopWindow{}, d.Windows...)
		for i := range d.Windows {
			if d.Windows[i].PinnedGeometry != nil {
				pg := *d.Windows[i].PinnedGeometry
				d.Windows[i].PinnedGeometry = &pg
			}
		}
		d.WindowSizes = append([]DesktopWindowSize{}, d.WindowSizes...)
		value.Desktop = &d
	}
	return value
}

func preferencesVersion(value Preferences) string {
	body, _ := json.Marshal(value)
	return fmt.Sprintf("sha256:%x", sha256.Sum256(body))
}

func (s *Store) Preferences() (Preferences, string) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return clonePreferences(s.data.Preferences), preferencesVersion(s.data.Preferences)
}

// PatchPreferences preserves omitted sections atomically under the version lock.
func (s *Store) PatchPreferences(expected string, patch Preferences) error {
	owned := clonePreferences(patch)
	if err := ValidatePreferences(owned); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if expected != preferencesVersion(s.data.Preferences) {
		return ErrConflict
	}
	previous := cloneDiskState(s.data)
	if owned.Browser != nil {
		s.data.Preferences.Browser = owned.Browser
	}
	if owned.Locale != "" {
		s.data.Preferences.Locale = owned.Locale
	}
	if owned.Desktop != nil {
		s.data.Preferences.Desktop = owned.Desktop
	}
	if owned.GalleryLocation != nil {
		s.data.Preferences.GalleryLocation = owned.GalleryLocation
	}
	if owned.MusicLocation != nil {
		s.data.Preferences.MusicLocation = owned.MusicLocation
	}
	if owned.CinemaLocation != nil {
		s.data.Preferences.CinemaLocation = owned.CinemaLocation
	}
	if owned.CinemaPlayback != nil {
		s.data.Preferences.CinemaPlayback = mergeCinemaPlayback(s.data.Preferences.CinemaPlayback, owned.CinemaPlayback)
	}
	if owned.MusicPlayback != nil {
		s.data.Preferences.MusicPlayback = owned.MusicPlayback
	}
	if err := s.persistLocked(); err != nil {
		s.data = previous
		return err
	}
	return nil
}
