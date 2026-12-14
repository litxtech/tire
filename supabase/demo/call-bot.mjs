#!/usr/bin/env node
// Sigo çağrı botu: tek telefonla görüntülü görüşme testi için.
//
// Ne yapar:
//  - Bot hesabıyla Supabase'e giriş yapar ve varlığını (presence) canlı tutar;
//    böylece telefonda keşfet listesinde "çevrimiçi" görünür.
//  - Bot hesabına gelen aramayı OTOMATİK CEVAPLAR (respond_call).
//  - LiveKit odasına katılır, test deseni videosu (renk şeritleri + sayaç) ve
//    düşük sesli bir ton yayınlar. Telefonda bu görüntü/ses gerçek WebRTC
//    akışıyla gelir; karşı taraf gerçekten odada olduğu için görüşme akışının
//    tamamı test edilmiş olur.
//  - Görüşme bitince odayı terk eder ve yeni aramayı beklemeye devam eder.
//
// Kullanım:
//   node supabase/demo/call-bot.mjs            # headless çalıştır (Ctrl+C durdurur)
//   node supabase/demo/call-bot.mjs --headed   # Edge penceresi görünür (desen izlenir)
//
// Gereksinimler:
//   - supabase/demo/seed-call-bot.mjs daha önce çalıştırılmış olmalı
//     (bot hesabı + .env.call-bot oluşturur).
//   - Makinede Microsoft Edge kurulu olmalı (Windows 10/11 varsayılanı).

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBotPage } from './bot-page.mjs';

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const env = parseEnv(await readFile(path.join(DEMO_DIR, '.env.call-bot'), 'utf8'));
for (const key of ['SUPABASE_URL', 'PUBLISHABLE', 'MEDIA_API_URL', 'BOT_EMAIL', 'BOT_PASSWORD']) {
  if (!env[key]) {
    console.error(`.env.call-bot içinde ${key} eksik — önce seed-call-bot.mjs çalıştırın`);
    process.exit(1);
  }
}

const HEADED = process.argv.includes('--headed');

// Bot sayfası: kimlik bilgileri data: URL içine gömülür; komut satırında görünmez.
const dataUrl =
  'data:text/html;base64,' + Buffer.from(buildBotPage(env)).toString('base64');

const { chromium } = await import('playwright-core');

let browser;
try {
  browser = await chromium.launch({
    channel: 'msedge',
    headless: !HEADED,
    args: [
      '--autoplay-policy=no-user-gesture-required',
      '--disable-gpu',
      '--mute-audio',
    ],
  });
} catch (err) {
  console.error('Edge başlatılamadı:', err.message);
  console.error('İpucu: makinede Microsoft Edge kurulu olmalı.');
  process.exit(1);
}

const page = await browser.newPage();
page.on('console', (msg) => {
  const text = msg.text();
  if (text.startsWith('PAGE-')) console.error('[bot]', text);
  else console.log('[bot]', text);
});
page.on('pageerror', (err) => console.error('[bot] sayfa hatası:', err.message));
page.on('close', () => {
  console.log('[bot] tarayıcı sayfası kapandı, çıkılıyor');
  process.exit(0);
});

await page.goto(dataUrl).catch((err) => {
  console.error('Sayfa yüklenemedi:', err.message);
  process.exit(1);
});

console.log('[bot] çalışıyor. Durdurmak için Ctrl+C.');
console.log('[bot] Telefonda ' + env.BOT_EMAIL + ' kullanıcısını arayın; bot otomatik cevaplar.');

process.on('SIGINT', async () => {
  console.log('\n[bot] kapatılıyor...');
  await browser.close().catch(() => undefined);
  process.exit(0);
});
