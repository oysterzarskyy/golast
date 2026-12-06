# Goa integration

Goa's C API includes `golast/deps_version.h` and reports its API version with
`goa_api_version()`. CMake exports this include directory from the `goa`
target, and the cgo wrapper includes it directly. The Go and Rust bindings
therefore detect the same native API contract rather than copying version
constants into each binding.
