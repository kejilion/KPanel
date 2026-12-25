package main

import (
	"net/http"
	"strings"
	"testing"

	"github.com/kejilion/kejilion-panel/internal/cluster"
)

func TestMultiDiskCapabilityNegotiatedFromCenterResponseHeaders(t *testing.T) {
	headers := http.Header{}
	if enableSSHLoginCapability(nodeConfig{}, headers).MultiDisk {
		t.Fatal("MultiDisk enabled without center advertisement")
	}
	headers.Set(cluster.LightResponseCapabilitiesHeader, strings.Join(cluster.LightCenterCapabilities(), ","))
	updated := enableSSHLoginCapability(nodeConfig{}, headers)
	if !updated.MultiDisk {
		t.Fatal("MultiDisk not enabled when center advertises multi-disk-v1")
	}
	legacy := enableSSHLoginCapability(updated, http.Header{})
	if legacy.MultiDisk {
		t.Fatal("MultiDisk remained enabled against legacy center")
	}
}
