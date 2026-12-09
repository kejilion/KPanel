package main

import (
	"fmt"
	"os"

	"golang.org/x/sys/unix"
)

// Check command directories without invoking commands from those directories.
func validateSharedScriptCommandPaths() error {
	for _, path := range []string{"/", "/usr", "/usr/bin", "/usr/local", "/usr/local/bin", "/bin"} {
		var stat unix.Stat_t
		if err := unix.Lstat(path, &stat); err != nil {
			return fmt.Errorf("%s: unable to read ownership and permissions: %w", path, err)
		}
		if stat.Uid != 0 {
			return fmt.Errorf("%s: owned by UID %d, expected root (UID 0)", path, stat.Uid)
		}
		if path == "/bin" && stat.Mode&unix.S_IFMT == unix.S_IFLNK {
			target, err := os.Readlink(path)
			if err == nil {
				switch target {
				case "usr/bin", "/usr/bin", "./usr/bin":
					continue
				}
			}
			return fmt.Errorf("%s: expected a symlink to /usr/bin", path)
		}
		if stat.Mode&unix.S_IFMT != unix.S_IFDIR {
			return fmt.Errorf("%s: expected a real directory", path)
		}
		if stat.Mode&0022 != 0 {
			return fmt.Errorf("%s: mode %o allows group or other users to write", path, stat.Mode&07777)
		}
	}
	return nil
}
