# JBottsStudio website

The official JBottsStudio site, built with Astro and TypeScript. The home page features Tap Them Rocks! Mine & Smelt! during Android closed testing.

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

## Content

- Shared routes and links live in `src/site.ts`. Game-specific pages live under `src/pages/games/tap-them-rocks/`.
- Add a Markdown file in `src/content/updates/` following the existing frontmatter. Set a unique slug and increasing order. The newest three appear on the homepage. Use development or closed-beta as appropriate and keep unverified dates null. Add a release filter before the first public release.
- The wordmark, studio logo, ore art, and Saira Condensed font come from the studio's Android Build 33. Mine, Crusher and Hub images show the same build running locally. The font license is in public. The pickaxe scene is website art.
- Before launch, confirm the public contact address and link to the published app privacy policy. Replace coming-soon copy only after the Google Play listing is public.
