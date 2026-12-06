package goa

/*
#cgo CFLAGS: -I${SRCDIR}/../..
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
)

type VM struct {
	mu     sync.Mutex
	handle *C.GoaVM
}

func New(dialect Dialect) (*VM, error) {
	if dialect != Lua55 && dialect != Luau {
		return nil, errors.New("unsupported Goa dialect")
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
	defer vm.mu.Unlock()
	if vm.handle == nil {
		return errors.New("Goa VM is closed")
	}

	cSource := C.CString(source)
	defer C.free(unsafe.Pointer(cSource))
	var errorMessage [512]C.char
	if C.goa_vm_run(
		vm.handle,
		cSource,
		C.size_t(len(source)),
		&errorMessage[0],
		C.size_t(len(errorMessage)),
	) == 0 {
		return fmt.Errorf("%s", C.GoString(&errorMessage[0]))
	}
	return nil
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
