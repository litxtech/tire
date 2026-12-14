import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');

const OUT = 'C:/tire/marketing/assets';

async function roundedPhone(file, height) {
  const buf = await sharp(file)
    .extract({ left: 60, top: 408, width: 770, height: 1290 })
    .resize({ height })
    .png()
    .toBuffer();
  const { width, height: h } = await sharp(buf).metadata();
  const mask = Buffer.from(
    `<svg width="${width}" height="${h}"><rect width="${width}" height="${h}" rx="42" ry="42" fill="#ffffff"/></svg>`
  );
  return { buf: await sharp(buf).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer(), width, height: h };
}

const defs = `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#120120"/>
    <stop offset="0.55" stop-color="#2b0622"/>
    <stop offset="1" stop-color="#4d0b36"/>
  </linearGradient>
  <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff2d95" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#ff2d95" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="glow2" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ff6ab8" stop-opacity="0.22"/>
    <stop offset="1" stop-color="#ff6ab8" stop-opacity="0"/>
  </radialGradient>
</defs>`;

const font = 'Segoe UI, Arial, sans-serif';

const copy = {
  tr: {
    l1: 'Yeni insanlarla',
    l2a: 'canlı ',
    l2b: 'sohbet',
    sub: 'Keşfet · Mesajlaş · Görüntülü konuş',
    cta: 'Google Play\u2019den \u0130ndir',
    disc: 'Sigo 18 ya\u015f ve \u00fczeri yeti\u015fkinlere y\u00f6neliktir.',
    chips: ['G\u00f6r\u00fcnt\u00fcl\u00fc sohbet', '\u00d6zel mesaj', 'Sanal hediye'],
  },
  es: {
    l1: 'Conoce gente nueva',
    l2a: 'habla ',
    l2b: 'en vivo',
    sub: 'Descubre · Mensajes · Videollamada',
    cta: 'Descárgala en Google Play',
    disc: 'Sigo es solo para mayores de 18 años.',
    chips: ['Videollamada', 'Mensaje privado', 'Regalos virtuales'],
  },
  en: {
    l1: 'Meet new people',
    l2a: 'chat ',
    l2b: 'live',
    sub: 'Discover \u00b7 Message \u00b7 Video call',
    cta: 'Download on Google Play',
    disc: 'Sigo is for adults 18+.',
    chips: ['Video call', 'Private chat', 'Virtual gifts'],
  },
};

function square(c) {
  const t = copy[c];
  return Buffer.from(`<svg width="1080" height="1080" xmlns="http://www.w3.org/2000/svg">
${defs}
<rect width="1080" height="1080" fill="url(#bg)"/>
<circle cx="540" cy="700" r="420" fill="url(#glow)"/>
<circle cx="980" cy="120" r="240" fill="url(#glow2)"/>
<text x="420" y="136" font-family="${font}" font-size="76" font-weight="800" fill="#ffffff" text-anchor="middle">Sigo</text>
<rect x="512" y="80" width="80" height="44" rx="22" fill="#ff3d9a"/>
<text x="552" y="110" font-family="${font}" font-size="23" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
<text x="540" y="268" font-family="${font}" font-size="58" font-weight="800" fill="#ffffff" text-anchor="middle">${t.l1}</text>
<text x="540" y="340" font-family="${font}" font-size="58" font-weight="800" fill="#ffffff" text-anchor="middle">${t.l2a}<tspan fill="#ffd400">${t.l2b}</tspan></text>
<text x="540" y="394" font-family="${font}" font-size="24" fill="#ecd9f4" text-anchor="middle">${t.sub}</text>
<rect x="330" y="980" width="420" height="62" rx="31" fill="#ff3d9a"/>
<text x="540" y="1020" font-family="${font}" font-size="25" font-weight="700" fill="#ffffff" text-anchor="middle">${t.cta}</text>
<text x="540" y="1063" font-family="${font}" font-size="14" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">${t.disc}</text>
</svg>`);
}

function portrait(c) {
  const t = copy[c];
  return Buffer.from(`<svg width="1080" height="1350" xmlns="http://www.w3.org/2000/svg">
${defs}
<rect width="1080" height="1350" fill="url(#bg)"/>
<circle cx="540" cy="760" r="450" fill="url(#glow)"/>
<circle cx="1000" cy="140" r="260" fill="url(#glow2)"/>
<text x="88" y="168" font-family="${font}" font-size="80" font-weight="800" fill="#ffffff">Sigo</text>
<rect x="290" y="112" width="84" height="46" rx="23" fill="#ff3d9a"/>
<text x="332" y="145" font-family="${font}" font-size="24" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
<text x="88" y="330" font-family="${font}" font-size="66" font-weight="800" fill="#ffffff">${t.l1}</text>
<text x="88" y="410" font-family="${font}" font-size="66" font-weight="800" fill="#ffffff">${t.l2a}<tspan fill="#ffd400">${t.l2b}</tspan></text>
<text x="90" y="468" font-family="${font}" font-size="27" fill="#ecd9f4">${t.sub}</text>
<rect x="300" y="1218" width="480" height="66" rx="33" fill="#ff3d9a"/>
<text x="540" y="1260" font-family="${font}" font-size="26" font-weight="700" fill="#ffffff" text-anchor="middle">${t.cta}</text>
<text x="540" y="1322" font-family="${font}" font-size="15" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">${t.disc}</text>
</svg>`);
}

function story(c) {
  const t = copy[c];
  return Buffer.from(`<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
${defs}
<rect width="1080" height="1920" fill="url(#bg)"/>
<circle cx="540" cy="1000" r="520" fill="url(#glow)"/>
<circle cx="980" cy="180" r="300" fill="url(#glow2)"/>
<text x="90" y="210" font-family="${font}" font-size="92" font-weight="800" fill="#ffffff">Sigo</text>
<rect x="312" y="140" width="92" height="52" rx="26" fill="#ff3d9a"/>
<text x="358" y="176" font-family="${font}" font-size="27" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
<text x="90" y="400" font-family="${font}" font-size="70" font-weight="800" fill="#ffffff">${t.l1}</text>
<text x="90" y="488" font-family="${font}" font-size="70" font-weight="800" fill="#ffffff">${t.l2a}<tspan fill="#ffd400">${t.l2b}</tspan></text>
<text x="92" y="558" font-family="${font}" font-size="30" fill="#ecd9f4">${t.sub}</text>
<rect x="220" y="1652" width="640" height="80" rx="40" fill="#ff3d9a"/>
<text x="540" y="1703" font-family="${font}" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">${t.cta}</text>
<text x="540" y="1800" font-family="${font}" font-size="21" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">${t.disc}</text>
</svg>`);
}

const phoneSquare = await roundedPhone('C:/tire/marketing/assets/shot2.png', 540);
const phonePortrait = await roundedPhone('C:/tire/marketing/assets/shot1.png', 650);
const phoneStory = await roundedPhone('C:/tire/marketing/assets/shot1.png', 900);

for (const c of ['tr', 'en', 'es']) {
  // 1:1
  await sharp(square(c))
    .composite([{ input: phoneSquare.buf, left: Math.round(540 - phoneSquare.width / 2), top: 418 }])
    .png()
    .toFile(`${OUT}/sigo-meta-1080x1080-${c}.png`);

  // 4:5
  await sharp(portrait(c))
    .composite([{ input: phonePortrait.buf, left: Math.round(540 - phonePortrait.width / 2), top: 496 }])
    .png()
    .toFile(`${OUT}/sigo-meta-1080x1350-${c}.png`);

  // 9:16
  await sharp(story(c))
    .composite([{ input: phoneStory.buf, left: Math.round(540 - phoneStory.width / 2), top: 622 }])
    .png()
    .toFile(`${OUT}/sigo-meta-1080x1920-${c}.png`);
}

console.log('meta creatives done');
