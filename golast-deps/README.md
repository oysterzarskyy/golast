# golast-deps

`golast-deps/` is the shared dependency and contract layer for the native
Golast engine, Goa scripting, and GopLauncher. It holds first-party adapters,
format contracts, shared C headers, and the launcher bundle codec so each
application does not define the same boundary independently.

## Layout

- `contracts/`: GLX v1 and snapshot framing constants shared by Go packages.
- `rbxadapter/`: one place for binary/XML Roblox model and place encode/decode.
- `include/golast/`: C/C++ ABI and format version macros.
- `goplauncher/`: bounded `.gle` reader and writer shared by the desktop app
  and project packer.
- `schemas/`: machine-readable GLX and Goa event shape documentation.
- `golast/` and `goa/`: integration notes for the native engine and shared VM
  bindings.
- `forks/` and `patches/`: reserved for reviewed upstream forks and narrowly
  scoped patches; keep upstream attribution and license files with any source.

The Roblox adapter currently wraps the pinned `github.com/robloxapi/rbxfile`
module declared here. It is an integration seam, not a claim that upstream
source has been forked or vendored. Likewise, the official Luau, Raylib,
Dear ImGui, and rlImGui sources are still fetched by CMake; this directory does
not pretend those snapshots are already present.

Go consumers use a local `replace` from `src/go.mod`. CMake exports the shared
headers through the `goa` target. GopLauncher uses the same Node codec in
development and copies it into packaged applications as a resource.
