import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');

const SRC = 'C:/tire/marketing/assets';
const OUT = 'C:/tire/sigo-web/public/assets';

async function roundedPhone(file, out, height) {
  const buf = await sharp(file)
    .extract({ left: 60, top: 408, width: 770, height: 1290 })
    .resize({ height })
    .webp({ quality: 86 })
    .toBuffer();
  const { width, height: h } = await sharp(buf).metadata();
  const mask = Buffer.from(
    `<svg width="${width}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${width}" height="${h}" rx="${Math.round(width * 0.085)}" ry="${Math.round(width * 0.085)}" fill="#ffffff"/></svg>`
  );
  await sharp(buf)
    .composite([{ input: mask, blend: 'dest-in' }])
    .webp({ quality: 86 })
    .toFile(out);
  return { width, height: h };
}

const discover = await roundedPhone(`${SRC}/shot1.png`, `${OUT}/phone-discover.webp`, 1200);
const chat = await roundedPhone(`${SRC}/shot2.png`, `${OUT}/phone-chat.webp`, 1200);

const ogSvg = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b0614"/>
      <stop offset="0.55" stop-color="#1b0520"/>
      <stop offset="1" stop-color="#3d092d"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ff2d95" stop-opacity="0.5"/>
      <stop offset="1" stop-color="#ff2d95" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffd400" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#ffd400" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="930" cy="330" r="360" fill="url(#glow)"/>
  <circle cx="1120" cy="80" r="220" fill="url(#glow2)"/>
  <text x="72" y="112" font-family="Segoe UI, Arial, sans-serif" font-size="46" font-weight="800" fill="#ffffff">Sigo</text>
  <rect x="176" y="72" width="76" height="40" rx="20" fill="#ff3d9a"/>
  <text x="214" y="100" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="700" fill="#ffffff" text-anchor="middle">18+</text>
  <text x="72" y="238" font-family="Segoe UI, Arial, sans-serif" font-size="62" font-weight="800" fill="#ffffff">Meet people nearby,</text>
  <text x="72" y="306" font-family="Segoe UI, Arial, sans-serif" font-size="62" font-weight="800" fill="#ffd400">on your terms.</text>
  <text x="72" y="372" font-family="Segoe UI, Arial, sans-serif" font-size="25" fill="#e7d8ef">18+ social discovery · messaging · video calls</text>
  <text x="72" y="414" font-family="Segoe UI, Arial, sans-serif" font-size="21" fill="#b9a8c7">Privacy-first nearby discovery and real conversations.</text>
  <rect x="72" y="474" width="300" height="58" rx="29" fill="#ff3d9a"/>
  <text x="222" y="510" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" fill="#ffffff" text-anchor="middle">sigochat.com</text>
  <text x="72" y="588" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="#ffffff" fill-opacity="0.5">Sigo is for adults 18 and over. LitxTech LLC.</text>
</svg>`);

const ogPhone = await sharp(`${OUT}/phone-discover.webp`).resize({ height: 560 }).png().toBuffer();
await sharp(ogSvg)
  .composite([{ input: ogPhone, left: 840, top: 55 }])
  .jpeg({ quality: 90 })
  .toFile(`${OUT}/og-sigo.jpg`);

const iconSvg = Buffer.from(`<svg width="180" height="180" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff3d9a"/>
      <stop offset="1" stop-color="#a21fd6"/>
    </linearGradient>
  </defs>
  <rect width="180" height="180" rx="42" fill="url(#g)"/>
  <text x="90" y="126" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="106" font-weight="800" fill="#ffffff">S</text>
</svg>`);

await sharp(iconSvg).png().toFile(`${OUT}/apple-touch-icon.png`);

console.log('assets done', discover, chat);
