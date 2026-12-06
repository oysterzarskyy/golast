# Contributing 101

Thanks for helping build Golast. The project includes a React/Vite web client, a Fastify API, a Go runtime, a C++ engine, and a Rust FFI scaffold. Keep changes focused and preserve the existing Go/C++ runtime boundary; the API does not execute uploaded scripts.

## Before you start

1. Fork the repository and create a branch from `main`.
2. Check existing issues and pull requests before starting a large change.
3. For a new feature, describe the user-facing behavior and any API or data changes in the issue or pull request.
4. Never commit credentials, `.env` files, personal data, build output, or user uploads.

## Local checks

Install dependencies only for the component you are changing:

```sh
npm ci --prefix api
npm ci --prefix web
npm ci --prefix goplauncher
```

Run the relevant checks:

```sh
npm run build --prefix api
npm test --prefix api
npm run lint --prefix web
npm test --prefix web
npm run build --prefix web
npm run check --prefix goplauncher
```

The native engine needs CMake, a C/C++17 compiler, Go with cgo enabled, and the platform's C++ runtime. From the repository root:

```sh
cmake -S src -B src/build -DCMAKE_BUILD_TYPE=Release
cmake --build src/build --config Release
ctest --test-dir src/build -C Release --output-on-failure
cd src
go test ./...
```

The Go bridge links the CMake-built Goa and Luau static libraries. Build the CMake targets before running Go tests.

## Pull requests

- Keep each pull request focused; explain what changed and why.
- Add or update tests for behavior changes and run the checks above for affected components.
- Include screenshots for visible UI changes and document new configuration variables.
- Describe migration and compatibility impact for API or scene-format changes.
- Keep scripts and models inert during review; do not add server-side execution paths for uploaded content.
- Call out checks that could not be run and include the exact blocker.

Dependabot opens weekly dependency-update pull requests for the API, web app, desktop launcher, Go and Rust modules, Docker images, and GitHub Actions. Review the dependency's changelog and run the affected checks before merging; major updates remain separate for focused review.

Cloudflare Pages credentials are maintainer-managed GitHub Actions secrets. Do not request or add deployment credentials in a pull request.
