# Golast engine integration

The Go engine consumes `golast/deps/contracts` for GLX v1 container framing
and snapshot serialization limits. Roblox binary/XML import and export go
through `golast/deps/rbxadapter`, which centralizes format selection and makes
future parser patches local to this dependency layer.

The app-facing packages remain in `src/pkg/`; shared contracts live here so
the CLI, tests, and future engine frontends agree on the same versions.
