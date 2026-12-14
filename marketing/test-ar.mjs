import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require('C:/tire/cloudflare/node_modules/sharp');
const svg = `<svg width="700" height="220" xmlns="http://www.w3.org/2000/svg"><rect width="700" height="220" fill="#22002b"/><text x="350" y="90" font-family="Segoe UI" font-size="44" fill="#fff" text-anchor="middle">قابل أشخاصاً جدداً</text><text x="350" y="160" font-family="Segoe UI" font-size="44" fill="#ffd400" text-anchor="middle">دردشة مباشرة</text></svg>`;
await sharp(Buffer.from(svg)).png().toFile('C:/tire/marketing/test-ar.png');
console.log('done');
