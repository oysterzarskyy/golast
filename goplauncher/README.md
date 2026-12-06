# GopLauncher

GopLauncher is a standalone Electron desktop app, separate from the Golast web/API runtime. It can be packaged for Windows, macOS, and Linux. It opens `.gle` files, decodes their compact project manifests, asks for confirmation, and starts the configured local project tasks.

## `.gle` format

A `.gle` file is UTF-8 text with the `GOPL1.` prefix followed by Base64URL-encoded raw DEFLATE JSON. This is reversible compression/encoding, **not encryption or a security boundary**. Do not put secrets in project manifests. The launcher shows the commands and asks for confirmation before starting them; only open bundles you trust.

Bundles are limited to 128 KiB of encoded input and 1 MiB after decompression. The packer enforces the same encoded-size limit as the launcher.

The manifest has `version`, `name`, optional `root` and `projectUrl`, and a `tasks` array. Each task has a display `label`, `command`, string-array `args`, and optional working directory `cwd`. Project roots and task working directories are resolved relative to the `.gle` file and constrained to the project root. The shared reader/writer is in `golast-deps/goplauncher/project-bundle.cjs`; the desktop build copies it into application resources so development and packaged launchers use the same validation.

## Develop and package

Install dependencies with `npm ci`, start the project-bundle launcher with `npm run dev`, and generate `gopl_golast.gle` using `npm run pack:golast`.

On Windows, `npm run dist:win` builds a configurable NSIS installer and portable `.exe` in `dist/`. `npm run dist:golast:win` builds the React client, installs the API runtime dependencies, builds the native CMake DLLs, and packages Golast with its local API, web client, and native modules in `dist-golast/`; it also produces an NSIS installer and a portable `.exe`. On macOS, `npm run dist:golast:mac` builds DMG and PKG installers plus a ZIP archive. On Linux, `npm run dist:golast:linux` builds an AppImage, Debian `.deb`, and RPM `.rpm` package. The CI-only `dist:golast:*:ci` scripts expect the web build and API dependencies to be restored from the workflow's shared artifact. These packages are unsigned; macOS distribution still needs Developer ID signing and notarization credentials, and Windows installers will not have a verified publisher until code signing is configured. The native engine build requires CMake and a C++17 toolchain; its official Luau dependency is fetched at a pinned revision.

Tagged `v*` releases validate the web client and API, build GopLauncher for Windows and Golast Desktop for Windows, macOS, and Linux, then attach the platform installers through `.github/workflows/launcher.yml`. The project bundle opens the development API and Vite frontend; Golast Desktop serves the packaged app locally and stores its database in the current user's application-data directory.

The `training/` folder at the repository root is an unshipped visual reference sandbox. Its third-party game names and artwork are intentionally not bundled by this app or the React release UI.
