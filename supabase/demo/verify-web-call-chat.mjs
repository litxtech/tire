#!/usr/bin/env node
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const DIR = path.dirname(fileURLToPath(import.meta.url));

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const caller = parseEnv(await readFile(path.join(DIR, '.env.call-verify'), 'utf8'));
if (!caller.CALLER_EMAIL || !caller.CALLER_PASSWORD) throw new Error('caller env missing');
const shots = path.resolve(DIR, '..', 'shots');
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: [
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--disable-gpu',
  ],
});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});
await context.grantPermissions(['camera', 'microphone'], {
  origin: 'http://127.0.0.1:5173',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push('pageerror: ' + error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push('console: ' + message.text());
});

try {
  await page.goto('http://127.0.0.1:5173/app/login', { waitUntil: 'domcontentloaded' });
  await page.fill('#login-email', caller.CALLER_EMAIL);
  await page.fill('#login-password', caller.CALLER_PASSWORD);
  await page.getByRole('button', { name: /Sign in/ }).click();
  await page.waitForURL('**/app/discover', { timeout: 25_000 });

  await page.getByRole('textbox', { name: 'Search people' }).fill('video_bot_demo');
  const card = page.locator('.person-card', { hasText: 'Test Bot' }).first();
  await card.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await card.getByRole('button', { name: 'Call' }).click();

  await page.locator('.call-overlay').waitFor({ timeout: 20_000 });
  console.log('outgoing overlay visible');
  await page.locator('.call-stage--live').waitFor({ timeout: 35_000 });
  console.log('live stage visible');
  await page.waitForFunction(() => {
    const video = document.querySelector('.call-video--remote');
    return video && video.videoWidth > 0;
  }, { timeout: 20_000 });
  await page.waitForTimeout(1200);

  const media = await page.evaluate(() => {
    const remote = document.querySelector('.call-video--remote');
    const local = document.querySelector('.call-self video');
    return {
      remote: remote ? { w: remote.videoWidth, h: remote.videoHeight, hidden: remote.classList.contains('is-hidden') } : null,
      local: local ? { w: local.videoWidth, h: local.videoHeight } : null,
      peerName: document.querySelector('.call-peer__copy strong')?.textContent,
      status: document.querySelector('.call-peer__status')?.textContent,
    };
  });
  console.log('media', JSON.stringify(media));
  await page.screenshot({ path: path.join(shots, 'web-call-live-mobile.png') });

  await page.locator('.call-message').click();
  await page.locator('.call-chat').waitFor({ timeout: 10_000 });
  await page.locator('.call-chat__composer input').fill('Hello from the web');
  await page.locator('.call-chat__composer input').press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.call-msg').length >= 2, {
    timeout: 25_000,
  });
  await page.waitForTimeout(1800);
  const chat = await page.evaluate(() => ({
    messages: Array.from(document.querySelectorAll('.call-msg')).map((node) => node.textContent),
    translated: Array.from(document.querySelectorAll('.call-msg__translation')).map((node) => node.textContent),
  }));
  console.log('chat', JSON.stringify(chat));
  await page.screenshot({ path: path.join(shots, 'web-call-chat-mobile.png') });

  await page.setViewportSize({ width: 1280, height: 820 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(shots, 'web-call-chat-desktop.png') });

  await page.getByRole('button', { name: 'Close call chat' }).first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shots, 'web-call-live-desktop.png') });

  const overlap = await page.evaluate(() => {
    const top = document.querySelector('.call-top')?.getBoundingClientRect();
    const self = document.querySelector('.call-self')?.getBoundingClientRect();
    const bottom = document.querySelector('.call-message')?.getBoundingClientRect();
    return {
      top: top && { w: Math.round(top.width), h: Math.round(top.height) },
      self: self && { x: Math.round(self.x), y: Math.round(self.y), w: Math.round(self.width), h: Math.round(self.height) },
      bottom: bottom && { x: Math.round(bottom.x), y: Math.round(bottom.y), w: Math.round(bottom.width), h: Math.round(bottom.height) },
      viewport: { w: innerWidth, h: innerHeight },
    };
  });
  console.log('layout', JSON.stringify(overlap));

  await page.getByRole('button', { name: 'End call' }).click();
  await page.locator('.call-overlay').waitFor({ state: 'detached', timeout: 15_000 });
  console.log('call ended cleanly');
} finally {
  if (errors.length) console.log('ERRORS\n' + errors.slice(0, 8).join('\n'));
  await browser.close();
}
