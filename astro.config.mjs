import { defineConfig } from 'astro/config';
import { writeFile } from 'node:fs/promises';

const cloudflare = process.env.CF_PAGES === '1';
const legacyTrain = 'https://jbotts-astra.github.io/jbottsstudio-website/train-test/';

export default defineConfig({
  site: cloudflare ? 'https://jbottsstudio.com' : 'https://jbotts-astra.github.io',
  base: cloudflare ? '/' : '/jbottsstudio-website',
  output: 'static',
  integrations: cloudflare ? [{
    name: 'preserve-first-drive-saves',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        // The original origin owns local progress and the ranked guest token.
        // Never serve a second playable copy on the new domain.
        await writeFile(new URL('train-test/index.html', dir),
          '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
          '<meta name="viewport" content="width=device-width, initial-scale=1">' +
          '<meta http-equiv="refresh" content="0;url=' + legacyTrain + '">' +
          '<title>First Drive · JBottsStudio</title></head>' +
          '<body><p>Opening First Drive on its original save-compatible address.</p>' +
          '<a href="' + legacyTrain + '">Continue to First Drive</a></body></html>\n');
        await writeFile(new URL('_redirects', dir),
          '/train-test ' + legacyTrain + ' 302\n' +
          '/train-test/ ' + legacyTrain + ' 302\n' +
          '/train-test/index.html ' + legacyTrain + ' 302\n' +
          '/party / 302\n' +
          '/party/ / 302\n' +
          '/party/index.html / 302\n');
      },
    },
  }] : [],
});
