# Golast web client

The browser app is built with React, Vite, Tailwind CSS, and Three.js. It contains game discovery, accounts, a block-and-sphere Studio editor, and a simple in-browser scene viewer.

## Development

```sh
npm ci
npm run dev
```

By default, the client connects to the API at `http://localhost:4000/api`. Set `VITE_API_URL` to override it.

## Checks and production build

```sh
npm run lint
npm run build
npm run preview
```

The Studio publishes bounded scene data through the existing Node.js API. It does not execute user-provided scripts or provide a full game engine.
