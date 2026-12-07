//go:build unix

package hostscript

import (
	"os"
	"syscall"
)

func fileIdentity(info os.FileInfo) (uint64, uint64) {
	if stat, ok := info.Sys().(*syscall.Stat_t); ok && stat != nil {
		return uint64(stat.Dev), uint64(stat.Ino)
	}
	return 0, 0
}
