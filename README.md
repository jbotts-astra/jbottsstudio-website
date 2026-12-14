# JBottsStudio website

An Astro + TypeScript starter for the official JBottsStudio website. The placeholder page is intentionally plain; the site design will be added separately.

## Develop locally

Use Node.js 24 (or `nvm install && nvm use`).

```sh
git clone https://github.com/jbotts-astra/jbottsstudio-website.git
cd jbottsstudio-website
npm ci
npm run dev
```

Open http://localhost:4321/jbottsstudio-website/. Change the homepage in `src/pages/index.astro`, the document shell in `src/layouts/BaseLayout.astro`, and shared CSS in `src/styles/global.css`.

Run `npm run check` for Astro/TypeScript checks, `npm run build` to generate `dist/`, and `npm run preview` to preview that build.

## Deploy

In repository **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**. Pushing to `main` checks, builds, and deploys the static output using `.github/workflows/pages.yml`. You can also run that workflow manually from the **Actions** tab on `main`.

Default preview: https://jbotts-astra.github.io/jbottsstudio-website/

Use `import.meta.env.BASE_URL` for new internal links or paths to files in `public/` so they work under the repository path. Once a custom domain is owned and ready, add it under **Settings → Pages**, configure the DNS records shown by GitHub, set `site` in `astro.config.mjs` to the new HTTPS origin and remove the repository `base`, then redeploy and enable **Enforce HTTPS** when available. No custom domain is configured now.

[Astro deployment guide](https://docs.astro.build/en/guides/deploy/github/) · [GitHub Pages custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)
