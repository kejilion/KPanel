package hostscript

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestReadCachedReusesSliceAndInvalidatesOnChange(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "k.sh")
	first := bytes.Repeat([]byte("a"), 2048)
	if err := os.WriteFile(path, first, 0o600); err != nil {
		t.Fatal(err)
	}
	info1, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	got1, err := ReadCached(path, info1, 4<<20)
	if err != nil || !bytes.Equal(got1, first) {
		t.Fatalf("first read err=%v len=%d", err, len(got1))
	}
	got2, err := ReadCached(path, info1, 4<<20)
	if err != nil || len(got2) != len(got1) || &got1[0] != &got2[0] {
		t.Fatal("second read did not hit cache")
	}

	second := bytes.Repeat([]byte("b"), 2048)
	if err := os.WriteFile(path, second, 0o600); err != nil {
		t.Fatal(err)
	}
	future := info1.ModTime().Add(2 * time.Second)
	if err := os.Chtimes(path, future, future); err != nil {
		t.Fatal(err)
	}
	info2, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	got3, err := ReadCached(path, info2, 4<<20)
	if err != nil || !bytes.Equal(got3, second) {
		t.Fatalf("updated read err=%v len=%d", err, len(got3))
	}

	if _, err := ReadCached(path, info2, 1024); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("oversized limit error = %v, want ErrTooLarge", err)
	}
}
