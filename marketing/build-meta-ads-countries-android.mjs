import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');

const ROOT = 'C:/tire/marketing/assets/countries/android';

// iPhone çerçevesi görselden kırpılıp yuvarlatılmış köşeyle maskelenir.
async function phone(file, height, rotate = 0) {
  const buf = await sharp(file)
    .extract({ left: 60, top: 408, width: 770, height: 1290 })
    .resize({ height })
    .png()
    .toBuffer();
  const { width, height: h } = await sharp(buf).metadata();
  const mask = Buffer.from(
    `<svg width="${width}" height="${h}"><rect width="${width}" height="${h}" rx="${Math.round(h * 0.055)}" ry="${Math.round(h * 0.055)}" fill="#ffffff"/></svg>`
  );
  let masked = await sharp(buf).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  if (rotate) {
    masked = await sharp(masked).rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  }
  const m = await sharp(masked).metadata();
  return { buf: masked, width: m.width, height: m.height };
}

const brand = `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0.85" y2="1">
    <stop offset="0" stop-color="#180122"/>
    <stop offset="0.5" stop-color="#33052b"/>
    <stop offset="1" stop-color="#5d0a3c"/>
  </linearGradient>
  <radialGradient id="pink" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff2d95" stop-opacity="0.5"/>
    <stop offset="0.6" stop-color="#ff2d95" stop-opacity="0.16"/>
    <stop offset="1" stop-color="#ff2d95" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="gold" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ffbc3f" stop-opacity="0.34"/>
    <stop offset="1" stop-color="#ffbc3f" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="violet" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#7a2dff" stop-opacity="0.35"/>
    <stop offset="1" stop-color="#7a2dff" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="cta" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ff4fa6"/>
    <stop offset="0.55" stop-color="#ff2d8d"/>
    <stop offset="1" stop-color="#c11fd4"/>
  </linearGradient>
  <linearGradient id="mark" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ff3d9a"/>
    <stop offset="0.55" stop-color="#c11fd4"/>
    <stop offset="1" stop-color="#6d1fd6"/>
  </linearGradient>
  <linearGradient id="swoosh" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0.55"/>
  </linearGradient>
  <linearGradient id="gpBlue" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#00d2ff"/>
    <stop offset="1" stop-color="#00a0ff"/>
  </linearGradient>
  <linearGradient id="gpGreen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#00f076"/>
    <stop offset="1" stop-color="#00b95c"/>
  </linearGradient>
  <linearGradient id="gpYellow" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffd500"/>
    <stop offset="1" stop-color="#ffb300"/>
  </linearGradient>
  <linearGradient id="gpRed" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ff3a44"/>
    <stop offset="1" stop-color="#d61f2c"/>
  </linearGradient>
</defs>`;

function mark(x, y, size) {
  const s = size / 64;
  return `<g transform="translate(${x} ${y}) scale(${s})">
  <rect width="64" height="64" rx="16" fill="url(#mark)"/>
  <path d="M26 19.5 45 32 26 44.5Z" fill="#ffffff" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
  <path d="M14 47c10.5 5.5 26.5 5 36-2" fill="none" stroke="url(#swoosh)" stroke-width="3.6" stroke-linecap="round"/>
</g>`;
}

function sparkle(x, y, r, opacity = 0.85, color = '#ffe8a3') {
  return `<path d="M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z" fill="${color}" fill-opacity="${opacity}"/>`;
}

function bokeh(items) {
  return items
    .map(([x, y, r, c, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" fill-opacity="${o}"/>`)
    .join('');
}

const copy = {
  // Philippines — English
  ph: {
    rtl: false,
    l1: 'Meet new people',
    l2a: 'chat ',
    l2b: 'live',
    sub: 'Discover · Message · Video call',
    cta: 'Get it on Google Play',
    ctaSize: 0.35,
    disc: 'Sigo is for adults 18+.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Colombia — Spanish
  co: {
    rtl: false,
    l1: 'Conoce gente nueva',
    l2a: 'habla ',
    l2b: 'en vivo',
    sub: 'Descubre · Mensajes · Videollamada',
    cta: 'Descárgala en Google Play',
    ctaSize: 0.31,
    disc: 'Sigo es solo para mayores de 18 años.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Venezuela — Spanish (Colombia copy, no dating wording)
  ve: {
    rtl: false,
    l1: 'Conoce gente nueva',
    l2a: 'habla ',
    l2b: 'en vivo',
    sub: 'Descubre · Mensajes · Videollamada',
    cta: 'Descárgala en Google Play',
    ctaSize: 0.31,
    disc: 'Sigo es solo para mayores de 18 años.',
    font: 'Segoe UI, Arial, sans-serif',
  },
};

// Google Play üçgen logosu (48 birimlik koordinat sistemi).
function googlePlayIcon(cx, cy, size) {
  const s = size / 48;
  return `<g transform="translate(${cx - (30.5 * s) / 2} ${cy - (24 * s) / 2}) scale(${s})">
  <polygon points="8,4.5 23,24 8,43.5" fill="url(#gpBlue)"/>
  <polygon points="8,4.5 29.5,17.4 23,24" fill="url(#gpGreen)"/>
  <polygon points="29.5,17.4 40.5,24 29.5,30.6 23,24" fill="url(#gpYellow)"/>
  <polygon points="8,43.5 23,24 29.5,30.6" fill="url(#gpRed)"/>
  <polygon points="8,4.5 23,24 8,43.5" fill="none" stroke="#00c6ff" stroke-opacity="0.35" stroke-width="0.8" stroke-linejoin="round"/>
</g>`;
}

function cta(c, x, y, w, h) {
  const t = copy[c];
  const fs = Math.round(h * (t.ctaSize || 0.34));
  return `
  <rect x="${x}" y="${y + 6}" width="${w}" height="${h}" rx="${h / 2}" fill="#3a0024" fill-opacity="0.55"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#cta)"/>
  <rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" rx="${h / 2 - 1.5}" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.5"/>
  ${googlePlayIcon(x + h * 0.62, y + h / 2, h * 0.5)}
  <text x="${x + w / 2 + h * 0.36}" y="${y + h / 2 + fs * 0.35}" font-family="${t.font}" font-size="${fs}" font-weight="700" fill="#ffffff" text-anchor="middle">${t.cta}</text>`;
}

function header(c, x, y, logoSize, wordSize) {
  return `${mark(x, y - logoSize * 0.78, logoSize)}
  <text x="${x + logoSize + wordSize * 0.28}" y="${y}" font-family="Segoe UI, Arial, sans-serif" font-size="${wordSize}" font-weight="800" fill="#ffffff" letter-spacing="-1">Sigo</text>
  <rect x="${x + logoSize + wordSize * 0.28 + wordSize * 2.3}" y="${y - wordSize * 0.78}" width="${wordSize * 0.92}" height="${wordSize * 0.46}" rx="${wordSize * 0.23}" fill="#ff3d9a"/>
  <text x="${x + logoSize + wordSize * 0.28 + wordSize * 2.76}" y="${y - wordSize * 0.44}" font-family="Segoe UI, Arial, sans-serif" font-size="${wordSize * 0.26}" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>`;
}

function headline(c, width, y, fs, lineGap) {
  const t = copy[c];
  const x = 92;
  return `<text x="${x}" y="${y}" font-family="${t.font}" font-size="${fs}" font-weight="800" fill="#ffffff">${t.l1}</text>
  <text x="${x}" y="${y + lineGap}" font-family="${t.font}" font-size="${fs}" font-weight="800" fill="#ffffff">${t.l2a}<tspan fill="#ffd400">${t.l2b}</tspan></text>`;
}

function sub(c, width, y, fs) {
  const t = copy[c];
  return `<text x="92" y="${y}" font-family="${t.font}" font-size="${fs}" fill="#f0d9f2">${t.sub}</text>`;
}

function disc(c, y, fs, width) {
  const t = copy[c];
  return `<text x="${width / 2}" y="${y}" font-family="${t.font}" font-size="${fs}" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">${t.disc}</text>`;
}

// Google Play rozeti (siyah zemin + renkli play üçgeni + iki satır metin)
function badge(c, x, y, w, h) {
  const t = copy[c];
  const lines =
    c === 'ph'
      ? { top: 'GET IT ON', main: 'Google Play' }
      : { top: 'DISPONIBLE EN', main: 'Google Play' };
  const pad = h * 0.16;
  const iconSize = h * 0.52;
  const tx = x + pad + iconSize + h * 0.2;
  return `
  <rect x="${x}" y="${y + 6}" width="${w}" height="${h}" rx="${h * 0.16}" fill="#1b0014" fill-opacity="0.5"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h * 0.16}" fill="#000000"/>
  <rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" rx="${h * 0.16 - 1.5}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.5"/>
  ${googlePlayIcon(x + pad + iconSize / 2, y + h / 2, iconSize)}
  <text x="${tx}" y="${y + h * 0.42}" font-family="${t.font}" font-size="${Math.round(h * 0.17)}" font-weight="600" fill="#ffffff" letter-spacing="0.6">${lines.top}</text>
  <text x="${tx}" y="${y + h * 0.78}" font-family="${t.font}" font-size="${Math.round(h * 0.36)}" font-weight="700" fill="#ffffff">${lines.main}</text>`;
}

// Eski CTA hapı (kullanılmıyor, rozet tercih edilir)
void cta;

function square(c) {
  const t = copy[c];
  const W = 1080;
  return Buffer.from(`<svg width="${W}" height="1080" xmlns="http://www.w3.org/2000/svg">
${brand}
<rect width="${W}" height="1080" fill="url(#bg)"/>
<circle cx="540" cy="720" r="470" fill="url(#pink)"/>
<circle cx="1010" cy="120" r="300" fill="url(#gold)"/>
<circle cx="60" cy="520" r="300" fill="url(#violet)"/>
${bokeh([[930, 300, 8, '#ffd36b', 0.5], [140, 640, 7, '#ff8ac4', 0.4], [980, 560, 5, '#ffd36b', 0.35], [70, 300, 4, '#ffffff', 0.25]])}
${sparkle(905, 210, 26)}
${sparkle(150, 210, 18, 0.7)}
${sparkle(990, 470, 14, 0.6, '#ff9ed0')}
${header(c, 92, 158, 76, 78)}
${headline(c, W, 306, 58, 74)}
${sub(c, W, 452, 25)}
${badge(c, 320, 950, 440, 76)}
${disc(c, 1064, 14, W)}
</svg>`);
}

function portrait(c) {
  const t = copy[c];
  const W = 1080;
  return Buffer.from(`<svg width="${W}" height="1350" xmlns="http://www.w3.org/2000/svg">
${brand}
<rect width="${W}" height="1350" fill="url(#bg)"/>
<circle cx="540" cy="880" r="520" fill="url(#pink)"/>
<circle cx="1030" cy="150" r="330" fill="url(#gold)"/>
<circle cx="30" cy="700" r="330" fill="url(#violet)"/>
${bokeh([[950, 360, 9, '#ffd36b', 0.5], [130, 760, 8, '#ff8ac4', 0.4], [1010, 690, 6, '#ffd36b', 0.35], [80, 380, 5, '#ffffff', 0.22], [880, 1010, 4, '#ffd36b', 0.3]])}
${sparkle(930, 232, 30)}
${sparkle(120, 250, 18, 0.7)}
${sparkle(1000, 540, 15, 0.6, '#ff9ed0')}
${sparkle(150, 1160, 12, 0.5, '#ffd36b')}
${header(c, 92, 168, 82, 84)}
${headline(c, W, 344, 64, 82)}
${sub(c, W, 488, 27)}
${badge(c, 295, 1190, 490, 84)}
${disc(c, 1320, 15, W)}
</svg>`);
}

function story(c) {
  const t = copy[c];
  const W = 1080;
  return Buffer.from(`<svg width="${W}" height="1920" xmlns="http://www.w3.org/2000/svg">
${brand}
<rect width="${W}" height="1920" fill="url(#bg)"/>
<circle cx="540" cy="1180" r="600" fill="url(#pink)"/>
<circle cx="1000" cy="200" r="380" fill="url(#gold)"/>
<circle cx="40" cy="980" r="380" fill="url(#violet)"/>
${bokeh([[980, 480, 10, '#ffd36b', 0.5], [120, 1050, 9, '#ff8ac4', 0.4], [1030, 860, 7, '#ffd36b', 0.35], [70, 520, 6, '#ffffff', 0.22], [930, 1500, 5, '#ffd36b', 0.3]])}
${sparkle(940, 320, 34)}
${sparkle(110, 330, 20, 0.7)}
${sparkle(1000, 700, 17, 0.6, '#ff9ed0')}
${sparkle(120, 1700, 14, 0.5, '#ffd36b')}
${header(c, 92, 200, 94, 94)}
${headline(c, W, 410, 70, 90)}
${sub(c, W, 576, 30)}
${badge(c, 230, 1628, 620, 94)}
${disc(c, 1802, 19, W)}
</svg>`);
}

const mainSq = await phone('C:/tire/marketing/assets/shot1.png', 440);
const sideSq = await phone('C:/tire/marketing/assets/shot2.png', 340, 7);
const mainPort = await phone('C:/tire/marketing/assets/shot1.png', 640);
const sidePort = await phone('C:/tire/marketing/assets/shot2.png', 470, 7);
const mainStory = await phone('C:/tire/marketing/assets/shot1.png', 860);
const sideStory = await phone('C:/tire/marketing/assets/shot2.png', 580, 7);

for (const c of Object.keys(copy)) {
  const out = `${ROOT}/${c}`;
  await mkdir(out, { recursive: true });

  await sharp(square(c))
    .composite([
      { input: sideSq.buf, left: 1080 - sideSq.width + 30, top: 560 },
      { input: mainSq.buf, left: Math.round(540 - mainSq.width / 2) - 60, top: 500 },
    ])
    .png()
    .toFile(`${out}/sigo-${c}-android-1080x1080.png`);

  await sharp(portrait(c))
    .composite([
      { input: sidePort.buf, left: 1080 - sidePort.width + 34, top: 640 },
      { input: mainPort.buf, left: Math.round(540 - mainPort.width / 2) - 54, top: 526 },
    ])
    .png()
    .toFile(`${out}/sigo-${c}-android-1080x1350.png`);

  await sharp(story(c))
    .composite([
      { input: sideStory.buf, left: 1080 - sideStory.width + 44, top: 780 },
      { input: mainStory.buf, left: Math.round(540 - mainStory.width / 2) - 60, top: 636 },
    ])
    .png()
    .toFile(`${out}/sigo-${c}-android-1080x1920.png`);
}

console.log('android country creatives done');
