package store

import (
	"errors"
	"math"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"
)

func sampleDesktop() *DesktopPreferences {
	return &DesktopPreferences{Mode: "desktop", SideSplitRatio: .6, FocusedID: 3,
		Windows:     []DesktopWindow{{ID: 3, Path: "/files?path=%2Fhome", Geometry: DesktopGeometry{Left: 10, Top: 20, Width: 900, Height: 600}, Z: 101}},
		WindowSizes: []DesktopWindowSize{{Path: "/files", Width: 900, Height: 600}},
	}
}

func TestMediaLocationPreferencesPersistIndependently(t *testing.T) {
	path := filepath.Join(t.TempDir(), "panel.json")
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	_, version := s.Preferences()
	gallery := &MediaLocation{Path: "/srv/photos"}
	if err = s.PatchPreferences(version, Preferences{GalleryLocation: gallery}); err != nil {
		t.Fatal(err)
	}
	gallery.Path = "/changed"
	_, version = s.Preferences()
	if err = s.PatchPreferences(version, Preferences{MusicLocation: &MediaLocation{Path: "/", HostID: "edge-1"}}); err != nil {
		t.Fatal(err)
	}
	if err = s.PatchPreferences(version, Preferences{CinemaLocation: &MediaLocation{Path: "/films"}}); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale write: %v", err)
	}
	got, version := s.Preferences()
	if got.GalleryLocation.Path != "/srv/photos" || got.MusicLocation.Path != "/" {
		t.Fatalf("lost sections: %+v", got)
	}
	got.GalleryLocation.Path = "/alias"
	if err = s.PatchPreferences(version, Preferences{CinemaLocation: &MediaLocation{Path: "/films"}}); err != nil {
		t.Fatal(err)
	}
	if err = s.CreateInitialAdmin(User{ID: "admin", Username: "admin", PasswordHash: strings.Repeat("h", 32), Role: "admin", CreatedAt: time.Now(), UpdatedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	backup, err := s.ExportIdentity()
	if err != nil || ValidateIdentityBackup(backup) != nil {
		t.Fatalf("backup: %v", err)
	}
	if err = s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	got, _ = s.Preferences()
	if got.GalleryLocation.Path != "/srv/photos" || got.MusicLocation.HostID != "edge-1" || got.CinemaLocation.Path != "/films" {
		t.Fatalf("restart lost locations: %+v", got)
	}
	destination, err := Open(filepath.Join(t.TempDir(), "restore.json"))
	if err != nil {
		t.Fatal(err)
	}
	defer destination.Close()
	if err = destination.RestoreIdentity(backup); err != nil {
		t.Fatal(err)
	}
	restored, _ := destination.Preferences()
	if !reflect.DeepEqual(restored, got) {
		t.Fatal("backup lost media locations")
	}
}

func TestMediaLocationPreferencesRejectInvalid(t *testing.T) {
	for _, path := range []string{"", "relative", "/a/../b", "/a//b", "/a/", "/a\\b", "/bad\nname", "/bad\x7fname", "/a ", "/" + strings.Repeat("x", 1025)} {
		if ValidatePreferences(Preferences{MusicLocation: &MediaLocation{Path: path}}) == nil {
			t.Errorf("accepted %q", path)
		}
	}
	for _, p := range []Preferences{
		{GalleryLocation: &MediaLocation{Path: "/"}},
		{GalleryLocation: &MediaLocation{Path: "/photos", HostID: "remote"}},
		{CinemaLocation: &MediaLocation{Path: "/films", HostID: "bad/host"}},
	} {
		if ValidatePreferences(p) == nil {
			t.Errorf("accepted %+v", p)
		}
	}
}

func TestMediaLocationMatchesBrowserUnicodeBounds(t *testing.T) {
	for _, path := range []string{"/music\u0085", "/" + strings.Repeat("😀", 511)} {
		if err := ValidatePreferences(Preferences{MusicLocation: &MediaLocation{Path: path}}); err != nil {
			t.Errorf("rejected browser-valid %q: %v", path, err)
		}
	}
	for _, path := range []string{"/music\ufeff", "/" + strings.Repeat("😀", 512)} {
		if ValidatePreferences(Preferences{MusicLocation: &MediaLocation{Path: path}}) == nil {
			t.Errorf("accepted browser-invalid %q", path)
		}
	}
}

func TestBrowserPreferencesValidatePersistAndKeepOtherSections(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "panel.json"))
	if err != nil {
		t.Fatal(err)
	}
	_, version := s.Preferences()
	if err = s.PatchPreferences(version, Preferences{Locale: "zh-CN", Desktop: sampleDesktop()}); err != nil {
		t.Fatal(err)
	}
	_, version = s.Preferences()
	if err = s.PatchPreferences(version, Preferences{Browser: &BrowserPreferences{StartURL: "https://example.com/start"}}); err != nil {
		t.Fatal(err)
	}
	v, version := s.Preferences()
	if v.Locale != "zh-CN" || v.Desktop == nil || v.Browser.StartURL != "https://example.com/start" {
		t.Fatal(v)
	}
	v.Browser.StartURL = "https://changed.test"
	v, _ = s.Preferences()
	if v.Browser.StartURL != "https://example.com/start" {
		t.Fatal("preference aliases store")
	}
	for _, url := range []string{"javascript:alert(1)", "file:///etc/passwd", "https://user:secret@example.com", "//example.com", "https://example.com/\n", "https://"} {
		if ValidatePreferences(Preferences{Browser: &BrowserPreferences{StartURL: url}}) == nil {
			t.Fatal("invalid URL accepted", url)
		}
	}
	if err = s.PatchPreferences(version, Preferences{Browser: &BrowserPreferences{}}); err != nil {
		t.Fatal(err)
	}
	v, _ = s.Preferences()
	if v.Browser.StartURL != "" || v.Desktop == nil {
		t.Fatal("could not restore built-in page")
	}
}

func TestPreferencesPersistenceConflictRollbackAndBackup(t *testing.T) {
	path := filepath.Join(t.TempDir(), "panel.json")
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	_, initial := s.Preferences()
	value := Preferences{Locale: "zh-TW", Desktop: sampleDesktop()}
	if err := s.PatchPreferences(initial, value); err != nil {
		t.Fatal(err)
	}
	if err := s.PatchPreferences(initial, Preferences{Locale: "en-US"}); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale write: %v", err)
	}
	value.Desktop.Windows[0].Path = "/settings"
	got, version := s.Preferences()
	if got.Desktop.Windows[0].Path != "/files?path=%2Fhome" {
		t.Fatal("input aliases store")
	}
	if err := s.PatchPreferences(version, Preferences{Locale: "en-US"}); err != nil {
		t.Fatal(err)
	}
	got, version = s.Preferences()
	if got.Locale != "en-US" || got.Desktop.FocusedID != 3 {
		t.Fatal("locale patch erased desktop")
	}
	got.Desktop.Windows[0].Path = "/settings"
	got, _ = s.Preferences()
	if got.Desktop.Windows[0].Path == "/settings" {
		t.Fatal("snapshot aliases store")
	}
	// Force atomic replacement to fail and verify the in-memory snapshot rolls back.
	originalPath := s.path
	s.path = filepath.Join(t.TempDir(), "missing", "panel.json")
	if err := s.PatchPreferences(version, Preferences{Locale: "zh-CN"}); err == nil {
		t.Fatal("expected persistence failure")
	}
	s.path = originalPath
	after, afterVersion := s.Preferences()
	if !reflect.DeepEqual(after, got) || afterVersion != version {
		t.Fatal("failed save changed state")
	}
	if err := s.CreateInitialAdmin(User{ID: "admin", Username: "admin", PasswordHash: strings.Repeat("h", 32), Role: "admin", CreatedAt: time.Now(), UpdatedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	backup, err := s.ExportIdentity()
	if err != nil || ValidateIdentityBackup(backup) != nil {
		t.Fatalf("backup: %v", err)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	restored, restoredVersion := s.Preferences()
	if !reflect.DeepEqual(restored, got) || restoredVersion != version {
		t.Fatal("restart lost preferences")
	}
	destination, err := Open(filepath.Join(t.TempDir(), "restore.json"))
	if err != nil {
		t.Fatal(err)
	}
	defer destination.Close()
	if err := destination.RestoreIdentity(backup); err != nil {
		t.Fatal(err)
	}
	restored, _ = destination.Preferences()
	if !reflect.DeepEqual(restored, got) {
		t.Fatal("backup lost preferences")
	}
}

func TestPreferencesRejectInvalidAndUnboundedState(t *testing.T) {
	cases := map[string]func(*Preferences){
		"locale":     func(p *Preferences) { p.Locale = "xx" },
		"windows":    func(p *Preferences) { p.Desktop.Windows = make([]DesktopWindow, 9) },
		"sizes":      func(p *Preferences) { p.Desktop.WindowSizes = make([]DesktopWindowSize, 33) },
		"external":   func(p *Preferences) { p.Desktop.Windows[0].Path = "https://example.com" },
		"auth route": func(p *Preferences) { p.Desktop.Windows[0].Path = "/login?password=abc" },
		"duplicate":  func(p *Preferences) { p.Desktop.Windows = append(p.Desktop.Windows, p.Desktop.Windows[0]) },
		"focus":      func(p *Preferences) { p.Desktop.FocusedID = 999 },
		"geometry":   func(p *Preferences) { p.Desktop.Windows[0].Geometry.Width = math.Inf(1) },
		"ratio":      func(p *Preferences) { p.Desktop.SideSplitRatio = math.NaN() },
		"size query": func(p *Preferences) { p.Desktop.WindowSizes[0].Path = "/files?path=/" },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			p := Preferences{Locale: "en-US", Desktop: sampleDesktop()}
			mutate(&p)
			if ValidatePreferences(p) == nil {
				t.Fatal("accepted invalid preferences")
			}
		})
	}
}

// Desktop routes accepted by the shipped catalogue must round-trip as UI state.
func TestPreferencesAcceptCatalogueWindowRoutes(t *testing.T) {
	for _, path := range []string{"/virtual-machines", "/virtual-machines?tab=instances", "/sites/monitor", "/browser", "/browser?tab=history", "/music", "/music?path=%2Fhome%2Fmusic", "/cinema", "/cinema?hostId=edge&path=%2Fhome%2Fvideos"} {
		p := Preferences{Desktop: sampleDesktop()}
		p.Desktop.Windows[0].Path = path
		p.Desktop.WindowSizes[0].Path = strings.SplitN(path, "?", 2)[0]
		if err := ValidatePreferences(p); err != nil {
			t.Errorf("catalogue route %q: %v", path, err)
		}
	}
	for _, path := range []string{"/virtual-machines/../settings", "/virtual-machines-extra", "/sites/monitor/other", "//virtual-machines", "/browser/child", "/browser-extra", "/browser/../settings", "//browser", "/music/../settings", "/cinema-extra", "//music"} {
		p := Preferences{Desktop: sampleDesktop()}
		p.Desktop.Windows[0].Path = path
		if ValidatePreferences(p) == nil {
			t.Errorf("accepted non-catalogue route %q", path)
		}
	}
}

func TestMusicCheckpointPersistsAndRejectsInvalidInput(t *testing.T) {
	path := filepath.Join(t.TempDir(), "panel.json")
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	_, version := s.Preferences()
	checkpoint := &MusicPlaybackPreference{Path: "/music/风歌.mp3", HostID: "edge-1", Position: 23.5, Playing: true, Repeat: "all", Shuffle: true, Queue: []MusicQueueItem{{Path: "/music/offline.mp3", HostID: "offline"}, {Path: "/music/风歌.mp3", HostID: "edge-1"}}}
	if err = s.PatchPreferences(version, Preferences{MusicPlayback: checkpoint}); err != nil {
		t.Fatal(err)
	}
	checkpoint.Path = "/changed"
	checkpoint.Queue[0].Path = "/mutated"
	value, version := s.Preferences()
	if value.MusicPlayback.Path != "/music/风歌.mp3" {
		t.Fatal("checkpoint aliases input")
	}
	value.MusicPlayback.Path = "/other"
	value.MusicPlayback.Queue[0].Path = "/snapshot-mutated"
	value, _ = s.Preferences()
	if value.MusicPlayback.Path != "/music/风歌.mp3" {
		t.Fatal("checkpoint aliases snapshot")
	}
	if value.MusicPlayback.Queue[0].Path != "/music/offline.mp3" {
		t.Fatal("queue aliases caller or snapshot")
	}
	if err = s.PatchPreferences("stale", Preferences{MusicPlayback: &MusicPlaybackPreference{Repeat: "off"}}); !errors.Is(err, ErrConflict) {
		t.Fatalf("expected conflict: %v", err)
	}
	if err = s.CreateInitialAdmin(User{ID: "admin", Username: "admin", PasswordHash: strings.Repeat("h", 32), Role: "admin", CreatedAt: time.Now(), UpdatedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	backup, err := s.ExportIdentity()
	if err != nil || ValidateIdentityBackup(backup) != nil {
		t.Fatalf("backup: %v", err)
	}
	if err = s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	value, _ = s.Preferences()
	if value.MusicPlayback.Position != 23.5 || value.MusicPlayback.HostID != "edge-1" {
		t.Fatalf("restart lost checkpoint: %+v", value.MusicPlayback)
	}
	if len(value.MusicPlayback.Queue) != 2 || value.MusicPlayback.Queue[0].HostID != "offline" {
		t.Fatal("restart lost queue order or host")
	}
	destination, err := Open(filepath.Join(t.TempDir(), "restore.json"))
	if err != nil {
		t.Fatal(err)
	}
	defer destination.Close()
	if err = destination.RestoreIdentity(backup); err != nil {
		t.Fatal(err)
	}
	restored, _ := destination.Preferences()
	if !reflect.DeepEqual(restored.MusicPlayback, value.MusicPlayback) {
		t.Fatal("backup lost checkpoint")
	}
	for _, invalid := range []*MusicPlaybackPreference{
		{Path: "/../etc", Repeat: "off"}, {Path: "/music//a.mp3", Repeat: "off"},
		{Path: "/music/a.mp3", HostID: "bad/id", Repeat: "off"}, {Path: "/a", Position: math.Inf(1), Repeat: "off"},
		{Path: "/a", Position: -1, Repeat: "off"}, {Path: "/a", Repeat: "invalid"}, {Playing: true, Repeat: "off"},
	} {
		if ValidatePreferences(Preferences{MusicPlayback: invalid}) == nil {
			t.Errorf("accepted invalid checkpoint: %+v", invalid)
		}
	}
	if err = s.PatchPreferences(version, Preferences{MusicPlayback: &MusicPlaybackPreference{Repeat: "off"}}); err != nil {
		t.Fatal(err)
	}
}

func TestMediaLocationAndPlaybackRemainIndependent(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "panel.json"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	_, version := s.Preferences()
	if err := s.PatchPreferences(version, Preferences{MusicLocation: &MediaLocation{Path: "/music", HostID: "edge"}}); err != nil {
		t.Fatal(err)
	}
	_, version = s.Preferences()
	if err := s.PatchPreferences(version, Preferences{MusicPlayback: &MusicPlaybackPreference{Path: "/music/a.mp3", HostID: "edge", Position: 42, Repeat: "off"}}); err != nil {
		t.Fatal(err)
	}
	got, version := s.Preferences()
	if got.MusicLocation == nil || got.MusicLocation.Path != "/music" || got.MusicPlayback == nil || got.MusicPlayback.Position != 42 {
		t.Fatalf("lost media preference: %+v", got)
	}
	if err := s.PatchPreferences(version, Preferences{CinemaLocation: &MediaLocation{Path: "/films"}}); err != nil {
		t.Fatal(err)
	}
	got, _ = s.Preferences()
	if got.MusicLocation.Path != "/music" || got.MusicPlayback.Position != 42 || got.CinemaLocation.Path != "/films" {
		t.Fatalf("lost media preference after update: %+v", got)
	}
}

func TestMusicQueueBoundsAndExplicitEmpty(t *testing.T) {
	base := MusicPlaybackPreference{Repeat: "off"}
	for _, queue := range [][]MusicQueueItem{
		{{Path: "/../a", HostID: ""}}, {{Path: "/music/a.mp3", HostID: "bad/host"}},
		{{Path: "/music/a.mp3"}, {Path: "/music/a.mp3"}}, make([]MusicQueueItem, 2001),
	} {
		base.Queue = queue
		if ValidatePreferences(Preferences{MusicPlayback: &base}) == nil {
			t.Fatal("invalid queue accepted")
		}
	}
	base.Queue = nil
	for i := 0; i < 70; i++ {
		base.Queue = append(base.Queue, MusicQueueItem{Path: "/" + strings.Repeat("a", 3990) + time.Duration(i).String()})
	}
	if ValidatePreferences(Preferences{MusicPlayback: &base}) == nil {
		t.Fatal("oversize queue accepted")
	}
	base.Queue = []MusicQueueItem{{Path: "/music/a.mp3", HostID: "a"}, {Path: "/music/a.mp3", HostID: "b"}}
	if err := ValidatePreferences(Preferences{MusicPlayback: &base}); err != nil {
		t.Fatal("different hosts must remain distinct", err)
	}
	base.Queue = []MusicQueueItem{}
	cloned := clonePreferences(Preferences{MusicPlayback: &base})
	if cloned.MusicPlayback.Queue == nil {
		t.Fatal("empty queue became legacy omitted queue")
	}
}

func TestPinnedDesktopWindowsPersistCloneAndValidate(t *testing.T) {
	path := filepath.Join(t.TempDir(), "panel.json")
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	_, version := s.Preferences()
	desktop := sampleDesktop()
	desktop.Windows = []DesktopWindow{
		{
			ID:             3,
			Path:           "/files?path=%2Fhome",
			Geometry:       DesktopGeometry{Left: 10, Top: 20, Width: 900, Height: 600},
			Z:              101,
			Pinned:         true,
			PinnedGeometry: &DesktopGeometry{Left: 220, Top: 640, Width: 820, Height: 520},
		},
		{
			ID:             4,
			Path:           "/monitoring",
			Geometry:       DesktopGeometry{Left: 40, Top: 50, Width: 860, Height: 540},
			Z:              102,
			Pinned:         true,
			PinnedGeometry: &DesktopGeometry{Left: 220, Top: 1180, Width: 820, Height: 520},
		},
	}
	if err := s.PatchPreferences(version, Preferences{Desktop: desktop}); err != nil {
		t.Fatal(err)
	}
	desktop.Windows[0].PinnedGeometry.Top = 9999
	got, _ := s.Preferences()
	if got.Desktop.Windows[0].PinnedGeometry == nil || got.Desktop.Windows[0].PinnedGeometry.Top != 640 {
		t.Fatalf("input pinned geometry aliased store: %+v", got.Desktop.Windows[0])
	}
	got.Desktop.Windows[0].PinnedGeometry.Left = 1234
	reRead, _ := s.Preferences()
	if reRead.Desktop.Windows[0].PinnedGeometry.Left != 220 {
		t.Fatalf("snapshot pinned geometry aliased store: %+v", reRead.Desktop.Windows[0])
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	restored, _ := s.Preferences()
	if !reflect.DeepEqual(restored, reRead) {
		t.Fatalf("restart lost pinned windows: got %+v want %+v", restored, reRead)
	}

	invalidCases := map[string]func(*DesktopWindow){
		"missing geometry": func(w *DesktopWindow) { w.Pinned = true; w.PinnedGeometry = nil },
		"pinned and maximized": func(w *DesktopWindow) {
			w.Pinned = true
			w.Maximized = true
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: 10, Width: 500, Height: 400}
		},
		"pinned and snapped": func(w *DesktopWindow) {
			w.Pinned = true
			w.Snap = "left"
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: 10, Width: 500, Height: 400}
		},
		"negative top": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: -1, Width: 500, Height: 400}
		},
		"out of range top": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: 70000, Width: 500, Height: 400}
		},
		"negative left": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: -1, Top: 10, Width: 500, Height: 400}
		},
		"out of range left": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: 16385, Top: 10, Width: 500, Height: 400}
		},
		"nan left": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: math.NaN(), Top: 10, Width: 500, Height: 400}
		},
		"inf top": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: math.Inf(1), Width: 500, Height: 400}
		},
		"zero width": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: 10, Width: 0, Height: 400}
		},
		"oversize height": func(w *DesktopWindow) {
			w.Pinned = true
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: 10, Width: 500, Height: 16385}
		},
		"geometry when unpin": func(w *DesktopWindow) {
			w.Pinned = false
			w.PinnedGeometry = &DesktopGeometry{Left: 10, Top: 10, Width: 500, Height: 400}
		},
	}
	for name, mutate := range invalidCases {
		t.Run(name, func(t *testing.T) {
			p := Preferences{Desktop: sampleDesktop()}
			mutate(&p.Desktop.Windows[0])
			if ValidatePreferences(p) == nil {
				t.Fatalf("accepted invalid pinned window case %s", name)
			}
		})
	}
	boundary := Preferences{Desktop: sampleDesktop()}
	boundary.Desktop.Windows[0].Pinned = true
	boundary.Desktop.Windows[0].Minimized = true
	boundary.Desktop.Windows[0].PinnedGeometry = &DesktopGeometry{Left: 16384, Top: 65536, Width: 16384, Height: 16384}
	if err := ValidatePreferences(boundary); err != nil {
		t.Fatalf("rejected valid boundary pinned window: %v", err)
	}
}
