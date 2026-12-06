# Dependency snapshots

Put reproducible upstream source snapshots here when they are actually
downloaded and reviewed. Preserve each upstream license and record its version
or commit in `golast-deps/UPSTREAMS.json`.

The native CMake build can prefer source trees in this directory when present;
otherwise it uses the pinned FetchContent revisions in `src/CMakeLists.txt`.
The Lua 5.5.1 source currently used by Goa remains in the existing root
`vendors/lua_5.5.1/` directory.
