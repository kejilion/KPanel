package sites

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

type fakeAccessRuleEditor struct {
	calls int
	input any
}

func (*fakeAccessRuleEditor) Available(string) error { return nil }
func (f *fakeAccessRuleEditor) Edit(_ context.Context, _, _ string, input any) error {
	f.calls++
	f.input = input
	return nil
}

func TestAccessPasswordRuleAddSelectsAllSiteServers(t *testing.T) {
	root := t.TempDir()
	copyFixtureTree(t, filepath.Join("testdata", "web"), root)
	config := `server { listen 80; server_name static.example.com; root /var/www/html/static.example.com; }
	server { listen 443 ssl; server_name static.example.com; root /var/www/html/static.example.com; }`
	if err := os.WriteFile(filepath.Join(root, "conf.d", "static.example.com.conf"), []byte(config), 0600); err != nil {
		t.Fatal(err)
	}
	d := NewDiscoverer(root)
	all, err := d.Discover()
	if err != nil {
		t.Fatal(err)
	}
	site := findSite(all, "static.example.com")
	m := NewManager(root, d, nil)
	fake := &fakeAccessRuleEditor{}
	m.accessAccountEditor = fake
	input := AccessPasswordRuleInput{Action: "add", ResourceVersion: site.ResourceVersion, Scope: "server", Username: "alice", Password: "secret"}
	if _, err := m.EditAccessPasswordRule(context.Background(), site.ID, input); err != nil {
		t.Fatal(err)
	}
	request, ok := fake.input.(accessRuleAddRequest)
	if !ok || len(request.ServerIndices) != 2 || request.ServerIndices[0] != 0 || request.ServerIndices[1] != 1 {
		t.Fatalf("wrong target: %#v", fake.input)
	}
	input.ResourceVersion = "sha256:" + string(bytesOf('a', 64))
	if _, err := m.EditAccessPasswordRule(context.Background(), site.ID, input); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale config accepted: %v", err)
	}
	if fake.calls != 1 {
		t.Fatalf("unexpected calls: %d", fake.calls)
	}
}

func TestAccessPasswordRuleDeleteSelectsExactDiscoveredContext(t *testing.T) {
	root := t.TempDir()
	copyFixtureTree(t, filepath.Join("testdata", "web"), root)
	config := `server { server_name static.example.com; root /var/www/html/static.example.com; location /admin { auth_basic "Private"; auth_basic_user_file /etc/nginx/conf.d/.users; } }`
	if err := os.WriteFile(filepath.Join(root, "conf.d", "static.example.com.conf"), []byte(config), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "conf.d", ".users"), []byte("alice:hash\n"), 0600); err != nil {
		t.Fatal(err)
	}
	d := NewDiscoverer(root)
	all, err := d.Discover()
	if err != nil {
		t.Fatal(err)
	}
	id := findSite(all, "static.example.com").ID
	m := NewManager(root, d, nil)
	fake := &fakeAccessRuleEditor{}
	m.accessAccountEditor = fake
	rules, err := m.AccessPasswordRules(id)
	if err != nil || len(rules) != 1 {
		t.Fatalf("rules: %#v, %v", rules, err)
	}
	input := AccessPasswordRuleInput{Action: "delete", RuleID: rules[0].ID, ResourceVersion: rules[0].ResourceVersion}
	if _, err := m.EditAccessPasswordRule(context.Background(), id, input); err != nil {
		t.Fatal(err)
	}
	request, ok := fake.input.(accessRuleDeleteRequest)
	if !ok || request.Path != "/admin" || request.Scope != "location" {
		t.Fatalf("wrong target: %#v", fake.input)
	}
}

func TestAccessPasswordRuleCannotProtectExistingRedirect(t *testing.T) {
	root := t.TempDir()
	copyFixtureTree(t, filepath.Join("testdata", "web"), root)
	config := `server { server_name static.example.com; location / { return 301 https://target.example.com$request_uri; } }`
	if err := os.WriteFile(filepath.Join(root, "conf.d", "static.example.com.conf"), []byte(config), 0600); err != nil {
		t.Fatal(err)
	}
	d := NewDiscoverer(root)
	all, err := d.Discover()
	if err != nil {
		t.Fatal(err)
	}
	site := findSite(all, "static.example.com")
	m := NewManager(root, d, nil)
	fake := &fakeAccessRuleEditor{}
	m.accessAccountEditor = fake
	_, err = m.EditAccessPasswordRule(context.Background(), site.ID, AccessPasswordRuleInput{
		Action: "add", ResourceVersion: site.ResourceVersion, Scope: "server", Username: "alice", Password: "secret",
	})
	if !errors.Is(err, ErrUnprocessable) || fake.calls != 0 {
		t.Fatalf("redirect accepted: err=%v calls=%d kind=%s", err, fake.calls, site.Kind)
	}
}

func TestAccessPasswordLocationPathRejectsNginxSyntaxDelimiters(t *testing.T) {
	version := "sha256:" + string(bytesOf('a', 64))
	for _, badPath := range []string{
		"/admin; return 200 ok;",
		"/admin { return 200; }",
		"/admin #comment",
		"/admin path",
		"/admin\tpath",
		`/admin"quoted`,
		`/admin'quoted`,
		`/admin\backslash`,
		"relative",
	} {
		if err := validateAccessPasswordCreate(&AccessPasswordCreateInput{
			Scope: "location", Path: badPath, Username: "alice", Password: "secret",
		}); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("create accepted unsafe location path %q: %v", badPath, err)
		}
		if err := validateAccessRuleInput(AccessPasswordRuleInput{
			Action: "add", ResourceVersion: version, Scope: "location", Path: badPath, Username: "alice", Password: "secret",
		}); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("rule accepted unsafe location path %q: %v", badPath, err)
		}
	}
	if err := validateAccessRuleInput(AccessPasswordRuleInput{
		Action: "add", ResourceVersion: version, Scope: "location", Modifier: "~*", Path: `\.php$`, Username: "alice", Password: "secret",
	}); err != nil {
		t.Fatalf("regex location path with escape rejected: %v", err)
	}
	if err := validateAccessRuleInput(AccessPasswordRuleInput{
		Action: "add", ResourceVersion: version, Scope: "location", Modifier: "~*", Path: `\.php$ { return 200; }`, Username: "alice", Password: "secret",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("regex location path with block delimiter accepted: %v", err)
	}
}
