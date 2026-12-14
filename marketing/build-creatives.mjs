import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');

const OUT = 'C:/tire/marketing/assets';

async function roundedPhone(file, extract, height) {
  const buf = await sharp(file).extract(extract).resize({ height }).png().toBuffer();
  const { width, height: h } = await sharp(buf).metadata();
  const mask = Buffer.from(
    `<svg width="${width}" height="${h}"><rect width="${width}" height="${h}" rx="42" ry="42" fill="#ffffff"/></svg>`
  );
  return { buf: await sharp(buf).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer(), width, height: h };
}

const phone1 = await roundedPhone('C:/tire/marketing/assets/shot1.png', { left: 60, top: 408, width: 770, height: 1290 }, 580);
const phone2 = await roundedPhone('C:/tire/marketing/assets/shot2.png', { left: 60, top: 408, width: 770, height: 1290 }, 600);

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

const landscape = Buffer.from(`<svg width="1200" height="628" xmlns="http://www.w3.org/2000/svg">
${defs}
<rect width="1200" height="628" fill="url(#bg)"/>
<circle cx="1020" cy="280" r="360" fill="url(#glow)"/>
<circle cx="140" cy="640" r="300" fill="url(#glow2)"/>
<text x="64" y="126" font-family="${font}" font-size="78" font-weight="800" fill="#ffffff">Sigo</text>
<rect x="238" y="66" width="82" height="46" rx="23" fill="#ff3d9a"/>
<text x="279" y="98" font-family="${font}" font-size="24" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
<text x="64" y="262" font-family="${font}" font-size="58" font-weight="800" fill="#ffffff">Yeni insanlarla</text>
<text x="64" y="330" font-family="${font}" font-size="58" font-weight="800" fill="#ffffff">canlı <tspan fill="#ffd400">görüntülü</tspan></text>
<text x="64" y="398" font-family="${font}" font-size="58" font-weight="800" fill="#ffffff">sohbet edin</text>
<text x="66" y="460" font-family="${font}" font-size="25" fill="#ecd9f4">Keşfet · Mesajlaş · Sesli ve görüntülü konuş</text>
<g font-family="${font}" font-size="17" font-weight="600" fill="#ffffff">
  <rect x="64" y="492" width="128" height="40" rx="20" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="128" y="518" text-anchor="middle">Canlı sohbet</text>
  <rect x="204" y="492" width="120" height="40" rx="20" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="264" y="518" text-anchor="middle">Özel mesaj</text>
  <rect x="336" y="492" width="134" height="40" rx="20" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="403" y="518" text-anchor="middle">Sanal hediye</text>
</g>
<text x="64" y="590" font-family="${font}" font-size="14" fill="#ffffff" fill-opacity="0.55">Sigo 18 yaş ve üzeri yetişkinlere yöneliktir.</text>
</svg>`);

await sharp(landscape)
  .composite([{ input: phone1.buf, left: 758, top: 24 }])
  .png()
  .toFile(`${OUT}/sigo-app-campaign-1200x628-tr.png`);

const square = Buffer.from(`<svg width="1200" height="1200" xmlns="http://www.w3.org/2000/svg">
${defs}
<rect width="1200" height="1200" fill="url(#bg)"/>
<circle cx="600" cy="760" r="430" fill="url(#glow)"/>
<circle cx="1080" cy="140" r="260" fill="url(#glow2)"/>
<text x="470" y="148" font-family="${font}" font-size="82" font-weight="800" fill="#ffffff" text-anchor="middle">Sigo</text>
<rect x="566" y="88" width="86" height="48" rx="24" fill="#ff3d9a"/>
<text x="609" y="121" font-family="${font}" font-size="25" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
<text x="600" y="288" font-family="${font}" font-size="64" font-weight="800" fill="#ffffff" text-anchor="middle">Yeni insanlarla</text>
<text x="600" y="364" font-family="${font}" font-size="64" font-weight="800" fill="#ffffff" text-anchor="middle">canlı <tspan fill="#ffd400">sohbet</tspan></text>
<text x="600" y="424" font-family="${font}" font-size="26" fill="#ecd9f4" text-anchor="middle">Keşfet · Mesajlaş · Görüntülü konuş</text>
<g font-family="${font}" font-size="20" font-weight="600" fill="#ffffff">
  <rect x="308" y="1084" width="180" height="46" rx="23" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="398" y="1114" text-anchor="middle">Görüntülü sohbet</text>
  <rect x="500" y="1084" width="152" height="46" rx="23" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="576" y="1114" text-anchor="middle">Özel mesaj</text>
  <rect x="664" y="1084" width="162" height="46" rx="23" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22"/>
  <text x="745" y="1114" text-anchor="middle">Sanal hediye</text>
</g>
<text x="600" y="1170" font-family="${font}" font-size="15" fill="#ffffff" fill-opacity="0.55" text-anchor="middle">Sigo 18 yaş ve üzeri yetişkinlere yöneliktir.</text>
</svg>`);

const w2 = phone2.width;
await sharp(square)
  .composite([{ input: phone2.buf, left: Math.round(600 - w2 / 2), top: 452 }])
  .png()
  .toFile(`${OUT}/sigo-app-campaign-1200x1200-tr.png`);

console.log('done', phone1.width, phone2.width);
