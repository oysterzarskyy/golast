# Golast static site

The static site introduces **Golast 1.0 — Codename Tiramisù** at `index.html` and has a separate handbook index at `wiki/index.html`. Release notes live at `releases/golast-1-0/`; the implementation map lives at `code/architecture/`. Topic articles are plain HTML pages in descriptive folders.

Open `index.html` to preview it locally. The Cloudflare Pages deployment is configured by `.github/workflows/cloudflare-pages.yml`; it uploads this `docs/` directory directly, with no build step.

Before the first deployment, create a Cloudflare Pages project named `golast` and set `main` as its production branch. Add these repository Actions secrets:

- `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID.
- `CLOUDFLARE_API_TOKEN`: an API token with permission to deploy Cloudflare Pages projects.

Push a change to `docs/` on `main`, or run the workflow manually, to deploy the site. Cloudflare Pages will provide the `golast.pages.dev` address unless that project name is already taken.

The main website URL is not available yet. Add its link to the footer in `index.html` during repository setup. Confirm contributor credits with the maintainers before changing them.

The downloadable ZIP contains this folder's files. Extract it and open `index.html`, or upload the contents to any static web host. The site uses relative links and does not require a build step.
