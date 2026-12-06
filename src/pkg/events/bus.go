package events

import (
	"errors"

	eventbus "github.com/Asaskevich/EventBus"
	"golast/engine/pkg/goa"
)

type Bus struct {
	subscribe func(string, interface{}) error
	publish   func(string, ...interface{})
}

func New() *Bus {
	bus := eventbus.New()
	return &Bus{
		subscribe: bus.Subscribe,
		publish:   bus.Publish,
	}
}

func (bus *Bus) Subscribe(signal string, handler interface{}) error {
	if bus == nil || bus.subscribe == nil {
		return errors.New("event bus is unavailable")
	}
	return bus.subscribe(signal, handler)
}

func (bus *Bus) Publish(signal string, payload string) {
	if bus == nil || bus.publish == nil {
		return
	}
	bus.publish(signal, payload)
}

func (bus *Bus) Attach(vm *goa.VM) {
	if bus == nil || vm == nil {
		return
	}
	vm.SetEventHandler(func(event goa.Event) {
		bus.Publish(event.Name, event.Payload)
	})
}
