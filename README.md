# Golast

**First project version: Golast 1.0 — Codename Tiramisù.**

**An experimental community-built game platform project.**

![Go Badge](https://img.shields.io/badge/Go-00ADD8?logo=go&logoColor=fff&style=plastic)
![C++ Badge](https://img.shields.io/badge/C++-00599C?logo=cplusplus&logoColor=fff&style=plastic)
![React Badge](https://img.shields.io/badge/React-149ECA?logo=react&logoColor=fff&style=plastic)
![Electron Badge](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=fff&style=plastic)
![Vite Badge](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=fff&style=plastic)
![License Badge](https://img.shields.io/badge/License-GPLv3-blue.svg?style=plastic)

## Repository Insides

```text
golast/
├── ⚙️ .vscode/
├── 📁 api/      # Backend services and database endpoints
├── 📁 envs/     # Environment configuration files
├── 📁 goplauncher/ # Cross-platform desktop launcher source and .gle packer
├── 📁 src/      # Native Go runtime and C++ world engine
├── 📁 training/ # Experimental training scripts and sandboxes
├── 📁 web/      # Frontend client application (Vite + JS)
├── 📁 static/   # Project introduction and Golast Dicts wiki
├── 📄 gopl_golast.gle # Compact, reversible Golast launch-project bundle
├── 🙈 .gitignore
├── 📦 package-lock.json
└── 📝 README.md
```

## Native Golast Engine

The native engine code lives in `src/`: Go loads scene JSON and calls the C++ world core through cgo. The `goa` static CMake target is the shared C API for two explicit script dialects: vendored Lua 5.5.1 and the pinned official Luau compiler/VM. Both dialects run with restricted libraries and source, memory, and instruction limits; choose `lua55` or `luau` per script rather than mixing their grammars. `GolastLuau.dll` preserves its existing API as a wrapper over the Goa Luau backend. C++, Go, and the Rust scaffold all link to the same `goa` target.

CMake also builds `GolastEngine.dll` for world data and spatial queries and `GolastSecurity.dll` for explicit Authenticode verification of the two named Golast DLLs. The integrity API only checks paths supplied by the app; it does not enumerate other processes' modules, collect hardware IDs, or send ban telemetry.

The public native API is declared in [`src/include/golast.h`](src/include/golast.h) for C and [`src/include/golast.hpp`](src/include/golast.hpp) for C++. It exposes the part-size and color catalogs implemented by [`studioDetails.hpp`](src/include/studioDetails.hpp), plus catalog lookup functions and an API version. `asm/api.asm` supplies that version function for MinGW x86/x64 builds; other toolchains use the C++ fallback.

Build from `src/` with Go, cgo enabled, and a C++17 compiler available:

```sh
go build -o golast-engine.exe .
```

By default, the Go runtime reads a JSON array in the Studio scene format from stdin. Use `--scene <path>` to read a file instead. It writes a JSON summary with the part count and world bounds. Build the Windows DLLs from `src/` with CMake and a C++17 toolchain:

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
cmake --install build --config Release --prefix build/install
```

Run a script from `src/` with the Go engine after building the CMake targets:

```sh
cd src
go run . --script path/to/script.goa --dialect luau
go run . --script path/to/script.lua --dialect lua55
```

The source files `lua.c` and `luac.c` are intentionally excluded from the static library. The official Luau source is fetched at a pinned upstream revision. `GolastSecurity.dll` requires signed Authenticode binaries and the expected signer's SHA-256 certificate fingerprint for a positive verification result; unsigned development builds are expected to fail that check. Run the C++ core tests from the repository root with a C++17 compiler:

```sh
g++ -std=c++17 -Wall -Wextra -pedantic -DGOLAST_ENGINE_BUILD -Isrc -Isrc\include src\main.cpp src\engine_api.cpp src\golast_api.cpp src\engine_tests\engine_test.cpp -o src\engine_tests\engine-tests.exe
.\src\engine_tests\engine-tests.exe
```

VS Code's C++ configuration points at the Luau headers in CMake's `src/build/_deps/luau-src` checkout. Run the CMake configure command once to fetch those headers and clear IntelliSense include errors.

The `goa` archive contains the common API and Lua 5.5 backend; its CMake target also links the pinned Luau compiler, VM, AST, bytecode, and common static archives. Go and Rust link those same CMake-built archives. The VS Code **Build Goa, C++ and Go** task builds Goa first, then the native libraries, C++ tests, Go tests, and Go engine. The Rust FFI scaffold is in `rust/goa-bridge/`; Cargo invokes the same CMake project.

## Golast Web App and Studio

The React/Three.js web client is the browser play experience and Studio preview. Official Golast Studio renders through WebGL with generated surface textures, surface detail, and soft shadows. Its Monaco-based Goa editor keeps local drafts on the device; drafts are not executed or included when publishing a world. Shader FFlags are an allowlisted set of boolean build-time options: `VITE_FFLAG_STUDIO_SHADER_BUMP_MAPS` toggles the existing procedural bump maps, and `VITE_FFLAG_STUDIO_SHADER_DIAGNOSTICS` controls Three.js shader compile diagnostics. They never accept or evaluate shader source. New installs start without seeded demo games: choose **Studio** to pick an editable blank-world, parkour, island, or space template and publish your own experience. Existing saved experiences are preserved.

The separate Fastify API in `api/` handles web accounts and experience listings; it is not the native engine. For local development, run `npm ci` and `npm run dev` from `api/` after creating `api/.env` with a `JWT_SECRET` of at least 32 characters. In a second terminal, run the web client from `web/` with `npm ci` and `npm run dev`.

### Docker

The root `Dockerfile` builds the Vite client and production API into one image; the API serves the built client and stores LowDB data in a persistent volume. Copy `.env.example` to `.env`, replace `JWT_SECRET` with a random value of at least 32 characters, then run:

```sh
docker compose up --build
```

Open `http://localhost:4000`. Compose persists account and experience data in the `golast-data` volume. Set `WEB_ORIGIN` when deploying behind a public domain.

## GopLauncher

Golast Desktop is a Windows app containing the React client and its local API; build its NSIS installer and portable executable with `npm run dist:golast:win` from `goplauncher/`. GopLauncher is a separate desktop app for opening `.gle` project bundles; build it with `npm run dist:win`. macOS builds provide DMG and PKG installers plus a ZIP archive; Linux builds provide AppImage, DEB, and RPM packages. These desktop builds are unsigned; macOS distribution still needs Developer ID signing and notarization credentials. See [`goplauncher/README.md`](goplauncher/README.md) for details. Tagged `v*` releases build both apps with GitHub Actions. The `.gle` format is compressed and encoded, not encrypted; only open bundles you trust.

The static project introduction and [Golast Dicts wiki](static/) are published separately from the web app. See [static/README.md](static/README.md) for details.

## Thank Yous

![Node.js](https://www.vectorlogo.zone/logos/nodejs/nodejs-ar21~bgwhite.svg) ![Vite.js](https://www.vectorlogo.zone/logos/vitejsdev/vitejsdev-ar21~bgwhite.svg) ![VS Code](https://www.vectorlogo.zone/logos/visualstudio_code/visualstudio_code-ar21~bgwhite.svg)

**(vscode for the coding — but the crashes give it a 4.5/10)**

## Tree List

```ascii

├── 📁 .github/
│   └── 📁 workflows/
│       ├── ⚙️ issue-triage.yml
│       ├── ⚙️ launcher.yml
│       └── ⚙️ pages.yml
├── 📁 api/
│   ├── 📁 src/
│   │   ├── 📄 databaseService.js
│   │   ├── 📄 db.js
│   │   ├── 📄 mailer.js
│   │   └── 📄 server.js
│   ├── 📁 test/
│   │   └── 📄 moderation.test.js
│   ├── ⚙️ .gitignore
│   ├── 📝 README.md
│   ├── ⚙️ package-lock.json
│   └── ⚙️ package.json
├── 📁 asm/
│   └── 📄 api.asm
├── 📁 goa/
│   ├── 📝 README.md
│   ├── 📄 example.goa
│   └── ⚡ main.cpp
├── 📁 goplauncher/
│   ├── 📁 projects/
│   │   └── ⚙️ golast.project.json
│   ├── 📁 scripts/
│   │   └── 📄 pack-project.mjs
│   ├── 📁 src/
│   │   ├── 📄 golast-main.cjs
│   │   ├── 🌐 index.html
│   │   ├── 🎨 launcher.css
│   │   ├── 📄 main.cjs
│   │   ├── 📄 preload.cjs
│   │   ├── 📄 renderer.cjs
│   │   └── 📄 todo.list.js
│   ├── ⚙️ .gitignore
│   ├── 📝 README.md
│   ├── ⚙️ golast-builder.json
│   ├── ⚙️ package-lock.json
│   └── ⚙️ package.json
├── 📁 rust/
│   └── 📁 goa-bridge/
│       ├── 📁 src/
│       │   └── 🦀 lib.rs
│       ├── ⚙️ Cargo.toml
│       └── 🦀 build.rs
├── 📁 src/
│   ├── 📁 engine_tests/
│   │   └── ⚡ engine_test.cpp
│   ├── 📁 include/
│   │   ├── ⚡ golast.h
│   │   ├── ⚡ golast.hpp
│   │   └── ⚡ studioDetails.hpp
│   ├── 📁 pkg/
│   │   └── 📁 goa/
│   │       ├── 🐹 goa.go
│   │       └── 🐹 goa_test.go
│   ├── 📄 CMakeLists.txt
│   ├── ⚡ engine.hpp
│   ├── ⚡ engine_api.cpp
│   ├── ⚡ engine_api.h
│   ├── 📄 go.mod
│   ├── ⚡ goa_api.cpp
│   ├── ⚡ goa_api.h
│   ├── ⚡ goa_backend.hpp
│   ├── ⚡ goa_lua55_backend.cpp
│   ├── ⚡ goa_luau_backend.cpp
│   ├── ⚡ goa_smoke.cpp
│   ├── ⚡ golast_api.cpp
│   ├── ⚡ luau_api.cpp
│   ├── ⚡ luau_api.h
│   ├── ⚡ main.cpp
│   ├── 🐹 main.go
│   ├── ⚡ security_api.cpp
│   └── ⚡ security_api.h
├── 📁 static/
│   ├── 📁 code/
│   │   └── 📁 architecture/
│   │       └── 🌐 index.html
│   ├── 📁 contribution/
│   │   └── 📁 wiki/
│   │       └── 🌐 index.html
│   ├── 📁 contributors/
│   │   └── 📁 credits/
│   │       └── 🌐 index.html
│   ├── 📁 studio/
│   │   └── 📁 wiki/
│   │       └── 🌐 index.html
│   ├── 📁 releases/
│   │   └── 📁 golast-1-0/
│   │       └── 🌐 index.html
│   ├── 📁 wiki/
│   │   └── 🌐 index.html
│   ├── 📝 README.md
│   ├── 🌐 index.html
│   └── 🎨 style.css
├── 📁 training/
│   ├── 📁 references/
│   │   ├── 📝 STUDIO.md
│   │   ├── 🖼️ image-1.png
│   │   ├── 🖼️ image-2.png
│   │   └── 🖼️ image.png
│   ├── 🎨 home.css
│   ├── 🌐 home.html
│   ├── 🌐 index.html
│   └── 🎨 style.css
├── 📁 vendors/
│   └── 📁 lua_5.5.1/
│       ├── 📁 doc/
│       │   ├── 🖼️ OSIApproved.png
│       │   ├── 🌐 contents.html
│       │   ├── 🎨 index.css
│       │   ├── 🖼️ logo.png
│       │   ├── 📄 lua.1
│       │   ├── 🎨 lua.css
│       │   ├── 📄 luac.1
│       │   ├── 🎨 manual.css
│       │   ├── 🌐 manual.html
│       │   └── 🌐 readme.html
│       ├── 📁 src/
│       │   ├── 📄 Makefile
│       │   ├── 📄 lapi.c
│       │   ├── ⚡ lapi.h
│       │   ├── 📄 lauxlib.c
│       │   ├── ⚡ lauxlib.h
│       │   ├── 📄 lbaselib.c
│       │   ├── 📄 lcode.c
│       │   ├── ⚡ lcode.h
│       │   ├── 📄 lcorolib.c
│       │   ├── 📄 lctype.c
│       │   ├── ⚡ lctype.h
│       │   ├── 📄 ldblib.c
│       │   ├── 📄 ldebug.c
│       │   ├── ⚡ ldebug.h
│       │   ├── 📄 ldo.c
│       │   ├── ⚡ ldo.h
│       │   ├── 📄 ldump.c
│       │   ├── 📄 lfunc.c
│       │   ├── ⚡ lfunc.h
│       │   ├── 📄 lgc.c
│       │   ├── ⚡ lgc.h
│       │   ├── 📄 linit.c
│       │   ├── 📄 liolib.c
│       │   ├── ⚡ ljumptab.h
│       │   ├── 📄 llex.c
│       │   ├── ⚡ llex.h
│       │   ├── ⚡ llimits.h
│       │   ├── 📄 lmathlib.c
│       │   ├── 📄 lmem.c
│       │   ├── ⚡ lmem.h
│       │   ├── 📄 loadlib.c
│       │   ├── 📄 lobject.c
│       │   ├── ⚡ lobject.h
│       │   ├── 📄 lopcodes.c
│       │   ├── ⚡ lopcodes.h
│       │   ├── ⚡ lopnames.h
│       │   ├── 📄 loslib.c
│       │   ├── 📄 lparser.c
│       │   ├── ⚡ lparser.h
│       │   ├── ⚡ lprefix.h
│       │   ├── 📄 lstate.c
│       │   ├── ⚡ lstate.h
│       │   ├── 📄 lstring.c
│       │   ├── ⚡ lstring.h
│       │   ├── 📄 lstrlib.c
│       │   ├── 📄 ltable.c
│       │   ├── ⚡ ltable.h
│       │   ├── 📄 ltablib.c
│       │   ├── 📄 ltm.c
│       │   ├── ⚡ ltm.h
│       │   ├── 📄 lua.c
│       │   ├── ⚡ lua.h
│       │   ├── ⚡ lua.hpp
│       │   ├── 📄 luac.c
│       │   ├── ⚡ luaconf.h
│       │   ├── ⚡ lualib.h
│       │   ├── 📄 lundump.c
│       │   ├── ⚡ lundump.h
│       │   ├── 📄 lutf8lib.c
│       │   ├── 📄 lvm.c
│       │   ├── ⚡ lvm.h
│       │   ├── 📄 lzio.c
│       │   └── ⚡ lzio.h
│       ├── 📄 Makefile
│       └── 📄 README
├── 📁 web/
│   ├── 📁 public/
│   │   ├── 🖼️ favicon.svg
│   │   └── 🖼️ icons.svg
│   ├── 📁 src/
│   │   ├── 📁 assets/
│   │   │   ├── 🖼️ hero.png
│   │   │   ├── 🖼️ react.svg
│   │   │   └── 🖼️ vite.svg
│   │   ├── 📁 components/
│   │   │   ├── 📄 GameCard.jsx
│   │   │   ├── 📄 Navbar.jsx
│   │   │   ├── 📄 SceneViewport.jsx
│   │   │   └── 📄 Sidebar.jsx
│   │   ├── 📁 context/
│   │   │   ├── 📄 AuthContext.jsx
│   │   │   ├── 📄 authContext.js
│   │   │   └── 📄 useAuth.js
│   │   ├── 📁 data/
│   │   │   └── 📄 experienceTemplates.js
│   │   ├── 📁 lib/
│   │   │   ├── 📄 api.js
│   │   │   ├── 📄 sceneTextures.js
│   │   │   ├── 📄 shaderFlags.js
│   │   │   └── 📄 shaderFlags.test.js
│   │   ├── 📁 pages/
│   │   │   ├── 📄 AccountModerated.jsx
│   │   │   ├── 📄 Auth.jsx
│   │   │   ├── 📄 Create.jsx
│   │   │   ├── 📄 ExperiencePlayer.jsx
│   │   │   ├── 📄 GameDetails.jsx
│   │   │   ├── 📄 Home.jsx
│   │   │   └── 📄 Studio.jsx
│   │   ├── 🎨 App.css
│   │   ├── 📄 App.jsx
│   │   ├── 🎨 index.css
│   │   └── 📄 main.jsx
│   ├── ⚙️ .gitignore
│   ├── 📝 README.md
│   ├── 📄 eslint.config.js
│   ├── 🌐 index.html
│   ├── ⚙️ package-lock.json
│   ├── ⚙️ package.json
│   └── 📄 vite.config.js
├── ⚙️ .dockerignore
├── ⚙️ .gitignore
├── 🐳 Dockerfile
├── 📄 LICENSE
├── 📝 README.md
├── ⚙️ compose.yaml
├── ⚙️ package-lock.json
└── ⚡ train.cpp
```

## License

This project is licensed under the [GNU General Public License v3.0](LICENSE)
