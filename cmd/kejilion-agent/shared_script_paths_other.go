//go:build !linux

package main

import "errors"

func validateSharedScriptCommandPaths() error {
	return errors.New("shared host script migration requires Linux")
}
