// Package hostscript caches verified host script reads keyed by filesystem
// identity so repeated capability checks do not re-read multi-megabyte scripts.
package hostscript

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"sync"
)

// ErrTooLarge reports that the script exceeded the caller's byte limit.
var ErrTooLarge = errors.New("host script exceeds maximum allowed size")

type cacheKey struct {
	path    string
	size    int64
	modTime int64
	mode    os.FileMode
	dev     uint64
	ino     uint64
}

var (
	mu     sync.RWMutex
	cached struct {
		valid bool
		key   cacheKey
		data  []byte
	}
)

// FileIdentity returns the Unix device and inode numbers for info, or (0, 0)
// on platforms without stat_t metadata.
func FileIdentity(info os.FileInfo) (uint64, uint64) {
	return fileIdentity(info)
}

// ReadCached returns the contents of a regular file at path up to maxBytes,
// reusing an in-memory copy while its path, size, mtime, mode, and Unix
// device/inode match info. Callers must treat the returned slice as read-only.
func ReadCached(path string, info os.FileInfo, maxBytes int64) ([]byte, error) {
	if info == nil || maxBytes <= 0 {
		return nil, errors.New("invalid host script read parameters")
	}
	if info.Size() > maxBytes {
		return nil, ErrTooLarge
	}
	clean := filepath.Clean(path)
	dev, ino := fileIdentity(info)
	key := cacheKey{
		path:    clean,
		size:    info.Size(),
		modTime: info.ModTime().UnixNano(),
		mode:    info.Mode(),
		dev:     dev,
		ino:     ino,
	}

	mu.RLock()
	if cached.valid && cached.key == key && int64(len(cached.data)) <= maxBytes {
		data := cached.data
		mu.RUnlock()
		return data, nil
	}
	mu.RUnlock()

	file, err := os.Open(clean)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	opened, err := file.Stat()
	if err != nil {
		return nil, err
	}
	if !opened.Mode().IsRegular() || !os.SameFile(info, opened) {
		return nil, errors.New("host script changed while reading")
	}
	content, err := io.ReadAll(io.LimitReader(file, maxBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(content)) > maxBytes {
		return nil, ErrTooLarge
	}
	openedDev, openedIno := fileIdentity(opened)
	openedKey := cacheKey{
		path:    clean,
		size:    opened.Size(),
		modTime: opened.ModTime().UnixNano(),
		mode:    opened.Mode(),
		dev:     openedDev,
		ino:     openedIno,
	}

	mu.Lock()
	cached.valid = true
	cached.key = openedKey
	cached.data = content
	mu.Unlock()
	return content, nil
}
