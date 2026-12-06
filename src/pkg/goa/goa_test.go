package goa

import "testing"

func TestSandboxedVMExecutesPrint(t *testing.T) {
	tests := []struct {
		name    string
		dialect Dialect
	}{
		{name: "Lua 5.5", dialect: Lua55},
		{name: "Luau", dialect: Luau},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			vm, err := New(test.dialect)
			if err != nil {
				t.Fatal(err)
			}
			defer vm.Close()

			source := "assert(os == nil and io == nil and debug == nil and package == nil)\nprint(\"Goa VM initialized successfully\")"
			if err := vm.Execute(source); err != nil {
				t.Fatal(err)
			}
			if err := vm.Execute("while true do end"); err == nil {
				t.Fatal("Goa VM accepted a script that exceeds its instruction budget")
			}
		})
	}
}
