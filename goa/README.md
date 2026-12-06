# Goa

Goa is Golast's sandboxed scripting facade. It currently exposes two explicit
dialects through the same C API:

- `lua55`: upstream Lua 5.5.1, vendored at `vendors/lua_5.5.1/`.
- `luau`: the pinned official Luau compiler and VM already used by the native
  CMake project.

Select one dialect when creating a VM. A script uses that dialect's complete
upstream syntax; Lua 5.5 and Luau syntax are not mixed within one script.
Both backends remove filesystem, operating-system, module-loading, and debug
globals and enforce source, memory, and instruction limits.

The shared C API is declared in `src/goa_api.h`. C++ links the `goa` CMake
target, while Go imports `golast/engine/pkg/goa`. The Rust bridge under
`rust/goa-bridge/` builds and links the same CMake target.
