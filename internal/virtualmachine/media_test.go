package virtualmachine

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/kejilion/kejilion-panel/internal/contract"
)

func TestEjectUpdatesBothDefinitionsWithoutTouchingSystemDisk(t *testing.T) {
	for _, test := range []struct {
		name, state string
		configEmpty bool
	}{
		{name: "running", state: "running"},
		{name: "paused", state: "paused"},
		{name: "shut off", state: "shut off"},
		{name: "old two-phase install", state: "running", configEmpty: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			const image = `<source file="/images/alpine.iso"/>`
			define := func(media string) []byte {
				return []byte(`<domain><name>installer</name><uuid>` + testID + `</uuid><devices>
				  <disk type="file" device="disk"><source file="/images/system.qcow2"/><target dev="vda"/></disk>
				  <disk type="file" device="cdrom">` + media + `<target dev="sda"/></disk>
				  <disk type="file" device="cdrom"><source file="/images/kpanel-` + testID + `-seed.iso"/><target dev="sdb"/></disk>
				</devices></domain>`)
			}
			live, config := image, image
			state := test.state
			if test.configEmpty {
				config = ""
			}
			r := &fakeRunner{respond: func(a []string) ([]byte, error) {
				switch a[3] {
				case "dumpxml":
					if len(a) == 6 || state == "shut off" {
						return define(config), nil
					}
					return define(live), nil
				case "dominfo":
					return []byte("State: " + state + "\n"), nil
				case "change-media":
					want := []string{"change-media", testID, "--path", "sda", "--update"}
					if !test.configEmpty {
						want = append(want, "--config")
					}
					if state != "shut off" {
						want = append(want, "--live")
						live = ""
					}
					if !reflect.DeepEqual(a[3:], want) {
						t.Fatalf("unexpected media command: %v", a)
					}
					config = ""
				}
				return nil, nil
			}}
			s := New(Config{Runner: r})
			ctx := context.Background()
			m, _, err := s.inspect(ctx, testID)
			if err != nil || m.Disks[0].Media || !m.Disks[1].Media || m.Disks[2].Media {
				t.Fatalf("incorrect optical media projection: %+v %v", m.Disks, err)
			}
			job := jobRecord{Request: contract.VMRequest{Action: "eject", ID: testID, Target: "sdb", ExpectedResourceVersion: m.ResourceVersion}}
			stage := func(string) error { return nil }
			if err = s.action(ctx, &job, stage); !errors.Is(err, ErrConflict) {
				t.Fatalf("ejected cloud-init media: %v", err)
			}
			job.Request.Target = "sda"
			if err = s.action(ctx, &job, stage); err != nil {
				t.Fatal(err)
			}
			persistent, err := s.inactiveDomain(ctx, testID)
			if err != nil || persistent.Devices.Disks[0].Source.File != "/images/system.qcow2" || strings.Contains(config, "alpine.iso") {
				t.Fatalf("wrong persistent media or disk: %+v %v", persistent.Devices.Disks, err)
			}
		})
	}
}
