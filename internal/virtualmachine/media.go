package virtualmachine

import (
	"context"
	"encoding/xml"
	"errors"
	"os"
	"path/filepath"
	"strings"

	"github.com/kejilion/kejilion-panel/internal/contract"
)

const bootMenuOptions = "menu=on,bootmenu.timeout=10000"
const clipboardChannel = `<channel type="qemu-vdagent"><source><clipboard copypaste="yes"/></source><target type="virtio" name="com.redhat.spice.0"/></channel>`

func (s *Service) isoPath(ctx context.Context, pool, dir, image string) (string, error) {
	if !contract.ValidVMISO(image) || strings.ContainsAny(dir, ",\r\n\x00") {
		return "", ErrInvalid
	}
	if _, err := s.virsh(ctx, "pool-refresh", pool); err != nil {
		return "", err
	}
	raw, err := s.virsh(ctx, "vol-path", "--pool", pool, image)
	if err != nil {
		return "", err
	}
	path := filepath.Join(dir, image)
	if strings.TrimSpace(string(raw)) != path {
		return "", ErrConflict
	}
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() {
		return "", errors.New("installation ISO must be a regular file in the selected pool")
	}
	return path, nil
}

func (s *Service) inactiveDomain(ctx context.Context, id string) (domainXML, error) {
	var d domainXML
	raw, err := s.virsh(ctx, "dumpxml", id, "--inactive")
	if err != nil {
		return d, err
	}
	if err = xml.Unmarshal(raw, &d); err != nil || d.UUID != id {
		return d, ErrConflict
	}
	return d, nil
}

func (s *Service) changeMedia(ctx context.Context, r contract.VMRequest, m contract.VirtualMachine, live domainXML, stage func(string) error) error {
	active := m.State == "running" || m.State == "paused"
	if !active && m.State != "shut off" {
		return ErrConflict
	}
	config, err := s.inactiveDomain(ctx, r.ID)
	if err != nil {
		return err
	}
	target := r.Target
	if target == "" {
		for _, disk := range config.Devices.Disks {
			liveHasMedia := active && hasOpticalTarget(live, disk.Target.Dev) && !hasOpticalMedia(live, disk.Target.Dev, "")
			if disk.opticalMedia() && (r.Action == "mount" || disk.Source.File != "" || liveHasMedia) {
				if target != "" {
					return errors.New("select a single virtual optical drive")
				}
				target = disk.Target.Dev
			}
		}
	}
	var path string
	if r.Action == "mount" {
		pool, err := s.poolPath(ctx, r.Pool)
		if err != nil {
			return err
		}
		path, err = s.isoPath(ctx, r.Pool, pool, r.Image)
		if err != nil {
			return err
		}
	}
	if target == "" {
		if r.Action == "eject" {
			return nil
		}
		if active {
			return errors.New("shut down the virtual machine to add an optical drive")
		}
		if _, err = s.runner.Run(ctx, nil, "virt-xml", "--connect", "qemu:///system", r.ID, "--add-device", "--disk", "path="+path+",device=cdrom"); err != nil {
			return err
		}
	} else {
		if !hasOpticalTarget(config, target) || (active && !hasOpticalTarget(live, target)) {
			return ErrConflict
		}
		updateConfig := !hasOpticalMedia(config, target, path)
		updateLive := active && !hasOpticalMedia(live, target, path)
		if !updateConfig && !updateLive {
			return nil
		}
		args := []string{"change-media", r.ID, "--path", target, "--update"}
		if path != "" {
			args = append(args, "--source", path)
		}
		if updateConfig {
			args = append(args, "--config")
		}
		if updateLive {
			args = append(args, "--live")
		}
		if _, err = s.virsh(ctx, args...); err != nil {
			return err
		}
	}
	if err = stage("verifying"); err != nil {
		return err
	}
	config, err = s.inactiveDomain(ctx, r.ID)
	if err != nil {
		return err
	}
	if !hasOpticalMedia(config, target, path) {
		return ErrConflict
	}
	if active {
		_, live, err = s.inspect(ctx, r.ID)
		if err != nil {
			return err
		}
		if !hasOpticalMedia(live, target, path) {
			return ErrConflict
		}
	}
	return nil
}

func hasOpticalTarget(d domainXML, target string) bool {
	for _, disk := range d.Devices.Disks {
		if disk.opticalMedia() && disk.Target.Dev == target {
			return true
		}
	}
	return false
}

func hasOpticalMedia(d domainXML, target, path string) bool {
	for _, disk := range d.Devices.Disks {
		if disk.opticalMedia() && (target == "" || disk.Target.Dev == target) && disk.Source.File == path {
			return true
		}
	}
	return false
}

func (s *Service) configureGuest(ctx context.Context, r contract.VMRequest, m contract.VirtualMachine, d domainXML, stage func(string) error) error {
	if m.State != "shut off" {
		return ErrConflict
	}
	if r.Action == "enableClipboard" {
		if m.Clipboard {
			return nil
		}
		if !m.Console {
			return ErrUnsupported
		}
		for _, channel := range d.Devices.Channels {
			if channel.Target.Name == "com.redhat.spice.0" {
				return errors.New("the guest already has a clipboard agent channel")
			}
		}
		if _, err := s.virshXML(ctx, clipboardChannel, "attach-device", r.ID, "/dev/stdin", "--config"); err != nil {
			return err
		}
	} else {
		options := bootMenuOptions
		if r.FirstBoot == "hd" {
			options = "hd,cdrom," + options
		} else if r.FirstBoot == "cdrom" {
			options = "cdrom,hd," + options
		}
		if r.FirstBoot != "" {
			for _, boot := range d.OS.Boot {
				if boot.Device == "fd" || boot.Device == "network" {
					options += "," + boot.Device
				}
			}
		}
		if _, err := s.runner.Run(ctx, nil, "virt-xml", "--connect", "qemu:///system", r.ID, "--edit", "--boot", options); err != nil {
			return err
		}
	}
	if err := stage("verifying"); err != nil {
		return err
	}
	got, config, err := s.inspect(ctx, r.ID)
	if err != nil {
		return err
	}
	if r.Action == "enableClipboard" {
		if !got.Clipboard {
			return ErrConflict
		}
	} else if config.OS.BootMenu.Enable != "yes" || (r.FirstBoot != "" && (len(config.OS.Boot) == 0 || config.OS.Boot[0].Device != r.FirstBoot)) {
		return ErrConflict
	}
	return nil
}
