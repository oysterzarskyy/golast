package goa

/*
#cgo CFLAGS: -I${SRCDIR}/../.. -I${SRCDIR}/../../../golast-deps/include
#cgo windows LDFLAGS: -L${SRCDIR}/../../build/lib/Release -lgoa -lLuau.Compiler -lLuau.VM -lLuau.Ast -lLuau.Bytecode -lLuau.Common -lstdc++
#cgo linux LDFLAGS: -L${SRCDIR}/../../build/lib/Release -lgoa -lLuau.Compiler -lLuau.VM -lLuau.Ast -lLuau.Bytecode -lLuau.Common -lstdc++ -pthread -lm -ldl
#cgo darwin LDFLAGS: -L${SRCDIR}/../../build/lib/Release -lgoa -lLuau.Compiler -lLuau.VM -lLuau.Ast -lLuau.Bytecode -lLuau.Common -lc++ -pthread -lm
#include "goa_api.h"
#include <stdlib.h>
*/
import "C"

import (
	"errors"
	"fmt"
	"sync"
	"unsafe"
)

type Dialect uint8

const (
	Lua55 Dialect = C.GOA_DIALECT_LUA55
	Luau  Dialect = C.GOA_DIALECT_LUAU
	APIVersion   = uint32(C.GOLAST_GOA_API_VERSION)
)

type VM struct {
	mu           sync.Mutex
	handle       *C.GoaVM
	eventHandler func(Event)
}

type Event struct {
	Name    string
	Payload string
}

func New(dialect Dialect) (*VM, error) {
	if dialect != Lua55 && dialect != Luau {
		return nil, errors.New("unsupported Goa dialect")
	}
	if uint32(C.goa_api_version()) != APIVersion {
		return nil, errors.New("Goa native API version does not match the shared dependency contract")
	}

	handle := C.goa_vm_create(C.GoaDialect(dialect))
	if handle == nil {
		return nil, errors.New("could not create Goa VM")
	}
	return &VM{handle: handle}, nil
}

func (vm *VM) Execute(source string) error {
	if vm == nil {
		return errors.New("Goa VM is nil")
	}

	vm.mu.Lock()
	if vm.handle == nil {
		vm.mu.Unlock()
		return errors.New("Goa VM is closed")
	}

	cSource := C.CString(source)
	defer C.free(unsafe.Pointer(cSource))
	var errorMessage [512]C.char
	result := C.goa_vm_run(
		vm.handle,
		cSource,
		C.size_t(len(source)),
		&errorMessage[0],
		C.size_t(len(errorMessage)),
	)
	events, eventErr := vm.drainEventsLocked()
	handler := vm.eventHandler
	vm.mu.Unlock()

	if result == 0 {
		return fmt.Errorf("%s", C.GoString(&errorMessage[0]))
	}
	if eventErr != nil {
		return eventErr
	}
	if handler != nil {
		for _, event := range events {
			handler(event)
		}
	}
	return nil
}

func (vm *VM) SetEventHandler(handler func(Event)) {
	if vm == nil {
		return
	}
	vm.mu.Lock()
	defer vm.mu.Unlock()
	vm.eventHandler = handler
}

func (vm *VM) drainEventsLocked() ([]Event, error) {
	var events []Event
	for {
		var eventName [129]C.char
		var payload [8193]C.char
		result := C.goa_vm_pop_event(
			vm.handle,
			&eventName[0],
			C.size_t(len(eventName)),
			&payload[0],
			C.size_t(len(payload)),
		)
		if result == 0 {
			return events, nil
		}
		if result < 0 {
			return nil, errors.New("Goa event exceeded the bridge size limit")
		}
		events = append(events, Event{
			Name:    C.GoString(&eventName[0]),
			Payload: C.GoString(&payload[0]),
		})
	}
}

func (vm *VM) Close() {
	if vm == nil {
		return
	}
	vm.mu.Lock()
	defer vm.mu.Unlock()
	if vm.handle != nil {
		C.goa_vm_destroy(vm.handle)
		vm.handle = nil
	}
}
