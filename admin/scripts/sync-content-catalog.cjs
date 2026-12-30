/* eslint-disable */
/**
 * Canlı İçerik Merkezi kataloğu: uygulama sözlüğündeki Cüzdan / Davet / Ajans
 * anahtarlarını tüm dillerdeki varsayılan metinleriyle yönetici paneline taşır.
 *
 * Sunucu (admin_content_text_save) yalnızca önek kuralını doğrular; hangi
 * anahtarın hangi modülde görüneceğini ve varsayılan metnini bu katalog bilir.
 * Uygulamaya yeni metin eklendiğinde `node admin/scripts/sync-content-catalog.cjs`
 * çalıştırılır (mobil build gerekmez; yalnızca bu katalog tazelenir).
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

require.extensions['.ts'] = function register(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(output, filename);
};

const appRoot = path.join(__dirname, '..', '..', 'app');
const i18nRoot = path.join(appRoot, 'src', 'i18n');
const localesRoot = path.join(i18nRoot, 'locales');
const outFile = path.join(__dirname, '..', 'src', 'generated', 'contentCatalog.json');

const { en } = require(path.join(i18nRoot, 'en.ts'));
const { tr } = require(path.join(i18nRoot, 'tr.ts'));

const LANGUAGES = [
  ['en', 'English'],
  ['tr', 'Türkçe'],
  ['es', 'Español'],
  ['fil', 'Filipino'],
  ['ko', '한국어'],
  ['zh', '简体中文'],
  ['ar', 'العربية'],
  ['pt', 'Português (Brasil)'],
  ['hi', 'हिन्दी'],
  ['ja', '日本語'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['ru', 'Русский'],
  ['id', 'Bahasa Indonesia'],
  ['th', 'ไทย'],
  ['ms', 'Bahasa Melayu'],
  ['fa', 'فارسی'],
];

function parseLocaleFile(code) {
  const file = path.join(localesRoot, `${code}.ts`);
  const text = fs.readFileSync(file, 'utf8');
  const entries = {};
  const lineRe = /^\s*'((?:[^'\\]|\\.)*)':\s*("(?:[^"\\]|\\.)*"),?$/gm;
  let match;
  while ((match = lineRe.exec(text))) {
    const key = match[1].replace(/\\'/g, "'");
    try {
      entries[key] = JSON.parse(match[2]);
    } catch {
      // Bozuk satır atlanır.
    }
  }
  return entries;
}

function moduleFor(key) {
  if (key.startsWith('wallet.') || key.startsWith('earnings.')) return 'wallet';
  if (key.startsWith('referral.') || key.startsWith('shareApp.')) return 'invite';
  if (key.startsWith('agency.') || key.startsWith('agencyJoin.') || key.startsWith('agencyPage.')) {
    return 'agency';
  }
  return null;
}

const localeMaps = { en, tr };
for (const [code] of LANGUAGES) {
  if (localeMaps[code]) continue;
  try {
    localeMaps[code] = parseLocaleFile(code);
  } catch {
    localeMaps[code] = {};
  }
}

const entries = [];
for (const key of Object.keys(tr)) {
  const module = moduleFor(key);
  if (!module) continue;
  const defaults = {};
  for (const [code] of LANGUAGES) {
    const value = localeMaps[code] && localeMaps[code][key];
    if (typeof value === 'string' && value.trim().length > 0) defaults[code] = value;
  }
  entries.push({ key, module, defaults });
}

const moduleOrder = { wallet: 0, invite: 1, agency: 2 };
entries.sort((a, b) => moduleOrder[a.module] - moduleOrder[b.module] || a.key.localeCompare(b.key));

const payload = {
  generated_at: new Date().toISOString(),
  languages: LANGUAGES.map(([code, nativeName]) => ({ code, nativeName })),
  modules: {
    wallet: 'Cüzdan',
    invite: 'Davet',
    agency: 'Ajans',
  },
  entries,
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(payload) + '\n');

const counts = entries.reduce((acc, entry) => {
  acc[entry.module] = (acc[entry.module] || 0) + 1;
  return acc;
}, {});
console.log(
  `content catalog synced ${entries.length} keys (${JSON.stringify(counts)}) -> ${outFile} (${Math.round(fs.statSync(outFile).size / 1024)} KB)`
);
