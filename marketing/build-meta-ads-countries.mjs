import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');

const ROOT = 'C:/tire/marketing/assets/countries';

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
    cta: 'Download on the App Store',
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
    cta: 'Descárgala en el App Store',
    disc: 'Sigo es solo para mayores de 18 años.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Egypt — Arabic
  eg: {
    rtl: true,
    l1: 'قابل أشخاصاً جدداً',
    l2a: 'دردشة ',
    l2b: 'مباشرة',
    sub: 'اكتشف · راسل · مكالمة فيديو',
    cta: 'حمّله من App Store',
    disc: 'Sigo مخصص للبالغين 18 عاماً فأكثر.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Morocco — French
  ma: {
    rtl: false,
    l1: 'Rencontrez du monde',
    l2a: 'discutez ',
    l2b: 'en direct',
    sub: 'Découvrez · Écrivez · Appel vidéo',
    cta: "Télécharger sur l'App Store",
    disc: 'Sigo est réservé aux adultes de 18 ans et plus.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Morocco — Arabic variant
  'ma-ar': {
    rtl: true,
    l1: 'قابل أشخاصاً جدداً',
    l2a: 'دردشة ',
    l2b: 'مباشرة',
    sub: 'اكتشف · راسل · مكالمة فيديو',
    cta: 'حمّله من App Store',
    disc: 'Sigo مخصص للبالغين 18 عاماً فأكثر.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Saudi Arabia — Arabic
  sa: {
    rtl: true,
    l1: 'تعرّف على أشخاص جدد',
    l2a: 'دردشة ',
    l2b: 'مباشرة',
    sub: 'اكتشف · راسل · مكالمة فيديو',
    cta: 'حمّله من App Store',
    disc: 'Sigo مخصص للبالغين 18 عاماً فأكثر.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Kuwait — Arabic
  kw: {
    rtl: true,
    l1: 'كوّن صداقات جديدة',
    l2a: 'دردشة ',
    l2b: 'مباشرة',
    sub: 'اكتشف · راسل · مكالمة فيديو',
    cta: 'حمّله من App Store',
    disc: 'Sigo مخصص للبالغين 18 عاماً فأكثر.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // Qatar — Arabic
  qa: {
    rtl: true,
    l1: 'ابدأ محادثة جديدة',
    l2a: 'دردشة ',
    l2b: 'مباشرة',
    sub: 'اكتشف · راسل · مكالمة فيديو',
    cta: 'حمّله من App Store',
    disc: 'Sigo مخصص للبالغين 18 عاماً فأكثر.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // UAE — Arabic
  ae: {
    rtl: true,
    l1: 'قابل أشخاصاً جدداً',
    l2a: 'دردشة ',
    l2b: 'مباشرة',
    sub: 'اكتشف · راسل · مكالمة فيديو',
    cta: 'حمّله من App Store',
    disc: 'Sigo مخصص للبالغين 18 عاماً فأكثر.',
    font: 'Segoe UI, Arial, sans-serif',
  },
  // UAE — English variant
  'ae-en': {
    rtl: false,
    l1: 'Meet new people',
    l2a: 'chat ',
    l2b: 'live',
    sub: 'Discover · Message · Video call',
    cta: 'Download on the App Store',
    disc: 'Sigo is for adults 18+.',
    font: 'Segoe UI, Arial, sans-serif',
  },
};

const APPLE = 'M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z';

function appleIcon(cx, cy, size) {
  const s = size / 512;
  return `<g transform="translate(${cx - (384 * s) / 2} ${cy - (512 * s) / 2}) scale(${s})"><path d="${APPLE}" fill="#ffffff"/></g>`;
}

function cta(c, x, y, w, h) {
  const t = copy[c];
  const fs = Math.round(h * (t.rtl ? 0.34 : 0.39));
  return `
  <rect x="${x}" y="${y + 6}" width="${w}" height="${h}" rx="${h / 2}" fill="#3a0024" fill-opacity="0.55"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#cta)"/>
  <rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" rx="${h / 2 - 1.5}" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1.5"/>
  ${appleIcon(x + h * 0.62, y + h / 2, h * 0.46)}
  <text x="${x + w / 2 + h * 0.42}" y="${y + h / 2 + fs * 0.35}" font-family="${t.font}" font-size="${fs}" font-weight="700" fill="#ffffff" text-anchor="middle">${t.cta}</text>`;
}

function header(c, x, y, logoSize, wordSize) {
  return `${mark(x, y - logoSize * 0.78, logoSize)}
  <text x="${x + logoSize + wordSize * 0.28}" y="${y}" font-family="Segoe UI, Arial, sans-serif" font-size="${wordSize}" font-weight="800" fill="#ffffff" letter-spacing="-1">Sigo</text>
  <rect x="${x + logoSize + wordSize * 0.28 + wordSize * 2.3}" y="${y - wordSize * 0.78}" width="${wordSize * 0.92}" height="${wordSize * 0.46}" rx="${wordSize * 0.23}" fill="#ff3d9a"/>
  <text x="${x + logoSize + wordSize * 0.28 + wordSize * 2.76}" y="${y - wordSize * 0.44}" font-family="Segoe UI, Arial, sans-serif" font-size="${wordSize * 0.26}" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>`;
}

// rtl ise başlık ve alt satır sağdan hizalanır.
function headline(c, width, y, fs, lineGap) {
  const t = copy[c];
  const x = t.rtl ? width - 92 : 92;
  const anchor = t.rtl ? ' text-anchor="end"' : '';
  return `<text x="${x}" y="${y}" font-family="${t.font}" font-size="${fs}" font-weight="800" fill="#ffffff"${anchor}>${t.l1}</text>
  <text x="${x}" y="${y + lineGap}" font-family="${t.font}" font-size="${fs}" font-weight="800" fill="#ffffff"${anchor}>${t.l2a}<tspan fill="#ffd400">${t.l2b}</tspan></text>`;
}

function sub(c, width, y, fs) {
  const t = copy[c];
  const x = t.rtl ? width - 92 : 92;
  const anchor = t.rtl ? ' text-anchor="end"' : '';
  return `<text x="${x}" y="${y}" font-family="${t.font}" font-size="${fs}" fill="#f0d9f2"${anchor}>${t.sub}</text>`;
}

function disc(c, y, fs, width) {
  const t = copy[c];
  return `<text x="${width / 2}" y="${y}" font-family="${t.font}" font-size="${fs}" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">${t.disc}</text>`;
}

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
${headline(c, W, 306, t.rtl ? 56 : 58, 74)}
${sub(c, W, 452, 25)}
${cta(c, 310, 962, 460, 64)}
${disc(c, 1062, 14, W)}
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
${headline(c, W, 344, t.rtl ? 58 : 64, 82)}
${sub(c, W, 488, 27)}
${cta(c, 290, 1206, 500, 70)}
${disc(c, 1318, 15, W)}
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
${headline(c, W, 410, t.rtl ? 62 : 70, 90)}
${sub(c, W, 576, 30)}
${cta(c, 220, 1644, 640, 82)}
${disc(c, 1798, 19, W)}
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
    .toFile(`${out}/sigo-${c}-1080x1080.png`);

  await sharp(portrait(c))
    .composite([
      { input: sidePort.buf, left: 1080 - sidePort.width + 34, top: 640 },
      { input: mainPort.buf, left: Math.round(540 - mainPort.width / 2) - 54, top: 526 },
    ])
    .png()
    .toFile(`${out}/sigo-${c}-1080x1350.png`);

  await sharp(story(c))
    .composite([
      { input: sideStory.buf, left: 1080 - sideStory.width + 44, top: 780 },
      { input: mainStory.buf, left: Math.round(540 - mainStory.width / 2) - 60, top: 636 },
    ])
    .png()
    .toFile(`${out}/sigo-${c}-1080x1920.png`);
}

console.log('country creatives done');
