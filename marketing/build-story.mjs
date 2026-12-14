import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');

async function roundedPhone(file, extract, height) {
  const buf = await sharp(file).extract(extract).resize({ height }).png().toBuffer();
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

const story = Buffer.from(`<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
${defs}
<rect width="1080" height="1920" fill="url(#bg)"/>
<circle cx="540" cy="1000" r="520" fill="url(#glow)"/>
<circle cx="980" cy="180" r="300" fill="url(#glow2)"/>
<text x="90" y="210" font-family="${font}" font-size="92" font-weight="800" fill="#ffffff">Sigo</text>
<rect x="312" y="140" width="92" height="52" rx="26" fill="#ff3d9a"/>
<text x="358" y="176" font-family="${font}" font-size="27" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
<text x="90" y="400" font-family="${font}" font-size="76" font-weight="800" fill="#ffffff">Yeni insanlarla</text>
<text x="90" y="492" font-family="${font}" font-size="76" font-weight="800" fill="#ffffff">canlı <tspan fill="#ffd400">sohbet</tspan></text>
<text x="92" y="566" font-family="${font}" font-size="30" fill="#ecd9f4">Keşfet · Mesajlaş · Görüntülü konuş</text>
<rect x="230" y="1660" width="620" height="80" rx="40" fill="#ff3d9a"/>
<text x="540" y="1711" font-family="${font}" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">Çok yakında Google Play'de</text>
<text x="540" y="1800" font-family="${font}" font-size="21" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">Sigo 18 yaş ve üzeri yetişkinlere yöneliktir.</text>
</svg>`);

const phone = await roundedPhone('C:/tire/marketing/assets/shot1.png', { left: 60, top: 408, width: 770, height: 1290 }, 940);
await sharp(story)
  .composite([{ input: phone.buf, left: Math.round(540 - phone.width / 2), top: 630 }])
  .png()
  .toFile('C:/tire/marketing/assets/sigo-story-1080x1920-tr.png');
console.log('story done', phone.width);
