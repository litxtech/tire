// Submit every indexable Sigo URL to the IndexNow protocol.
// IndexNow reaches Bing, Yandex, Seznam, Naver and other participating engines.
// Google does not use IndexNow; Google discovers pages through the sitemap and
// Search Console instead.
//
// Usage:
//   node tools/indexnow.mjs                 submit to the shared endpoint
//   node tools/indexnow.mjs --dry-run       print the payload only
//   node tools/indexnow.mjs --endpoint=...  use a specific endpoint
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allPages } from '../src/seo/routes.mjs';
import { SITE } from '../src/seo/config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', 'public');

const dryRun = process.argv.includes('--dry-run');
const endpointFlag = process.argv.find((arg) => arg.startsWith('--endpoint='));
const endpoints = endpointFlag
  ? [endpointFlag.slice('--endpoint='.length)]
  : ['https://api.indexnow.org/indexnow', 'https://www.bing.com/indexnow', 'https://yandex.com/indexnow'];

// The key file lives at the site root and is named after the key itself.
const keyFile = fs
  .readdirSync(publicDir)
  .find((name) => /^[a-f0-9]{32}\.txt$/.test(name) && fs.readFileSync(path.join(publicDir, name), 'utf8').trim() === name.replace(/\.txt$/, ''));
if (!keyFile) {
  console.error('No IndexNow key file found in public/. Generate one first.');
  process.exit(1);
}
const key = keyFile.replace(/\.txt$/, '');

const staticPaths = [
  '/legal',
  '/legal/privacy',
  '/legal/terms',
  '/legal/child-safety',
  '/legal/delete-account',
  '/legal/cashback',
  '/refunds',
  '/contact',
];

const urlList = [
  ...allPages().map((page) => page.canonical),
  ...staticPaths.map((pathname) => `${SITE.origin}${pathname}`),
];

const uniqueUrls = [...new Set(urlList)];
const CHUNK = 10000;
const chunks = [];
for (let i = 0; i < uniqueUrls.length; i += CHUNK) chunks.push(uniqueUrls.slice(i, i + CHUNK));

const basePayload = {
  host: new URL(SITE.origin).host,
  key,
  keyLocation: `${SITE.origin}/${keyFile}`,
};

console.log(`IndexNow: ${uniqueUrls.length} URLs in ${chunks.length} chunk(s), key ${key.slice(0, 6)}…`);

if (dryRun) {
  console.log(JSON.stringify({ ...basePayload, urlList: uniqueUrls.slice(0, 5) }, null, 2));
  process.exit(0);
}

let failed = false;
for (const endpoint of endpoints) {
  for (let index = 0; index < chunks.length; index += 1) {
    const payload = { ...basePayload, urlList: chunks[index] };
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
      });
      console.log(`${endpoint} [${index + 1}/${chunks.length}] -> ${response.status} ${response.statusText}`);
      if (response.status >= 400) {
        failed = true;
        console.log((await response.text()).slice(0, 400));
      }
    } catch (error) {
      failed = true;
      console.error(`${endpoint} [${index + 1}/${chunks.length}] -> ${error.message}`);
    }
  }
}

process.exit(failed ? 1 : 0);
