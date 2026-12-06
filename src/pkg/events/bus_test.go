package events

import (
	"testing"

	"golast/engine/pkg/goa"
)

func TestAttachPublishesGoaWorkspaceSignals(t *testing.T) {
	vm, err := goa.New(goa.Lua55)
	if err != nil {
		t.Fatal(err)
	}
	defer vm.Close()

	bus := New()
	var received string
	if err := bus.Subscribe("Part.Touched", func(payload string) {
		received = payload
	}); err != nil {
		t.Fatal(err)
	}
	bus.Attach(vm)

	if err := vm.Execute(`workspace:FireSignal("Part.Touched", "part-42")`); err != nil {
		t.Fatal(err)
	}
	if received != "part-42" {
		t.Fatalf("got event payload %q, want %q", received, "part-42")
	}
}
