/* eslint-disable */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const Module = require('module');

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'expo-localization') {
    return { getLocales: () => [{ languageCode: 'en', languageTag: 'en-US', regionCode: 'TR' }] };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const root = path.join(__dirname, '..');
require.extensions['.ts'] = function register(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(output, filename);
};

const { en } = require('../src/i18n/en.ts');
const { tr } = require('../src/i18n/tr.ts');
const { LANGUAGES } = require('../src/i18n/languages.ts');
const formatting = require('../src/i18n/formatting.ts');
const { COUNTRIES } = require('../src/features/countries/data.ts');

const failures = [];
let passed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const enKeys = Object.keys(en).sort();
const trKeys = Object.keys(tr).sort();
check('en/tr key parity', enKeys.length === trKeys.length && enKeys.every((k, i) => k === trKeys[i]));

const expectedLanguages = [
  'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
  'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa',
];
check('17 languages registered', LANGUAGES.length === 17);
check(
  'language codes match',
  expectedLanguages.every((code) => LANGUAGES.some((item) => item.code === code))
);
check('English default locale', LANGUAGES[0].code === 'en');
check('Arabic and Persian RTL', LANGUAGES.filter((item) => item.rtl).map((item) => item.code).sort().join(',') === 'ar,fa');

function placeholders(value) {
  return [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
}

const report = [];
for (const language of LANGUAGES) {
  const file = path.join(root, 'src/i18n/locales', `${language.code}.ts`);
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    text = '';
  }
  const entries = new Map();
  const lineRe = /^\s*'((?:[^'\\]|\\.)*)':\s*("(?:[^"\\]|\\.)*"),?$/gm;
  let match;
  while ((match = lineRe.exec(text))) {
    const key = match[1].replace(/\\'/g, "'");
    try {
      entries.set(key, JSON.parse(match[2]));
    } catch {
      entries.set(key, '');
    }
  }
  // en.ts/tr.ts are complete dictionaries; locale files hold explicit overrides.
  const translatedKeys = language.code === 'en' || language.code === 'tr'
    ? new Set(Object.keys(language.code === 'en' ? en : tr))
    : new Set(entries.keys());
  const missing = enKeys.filter((key) => !translatedKeys.has(key));
  const extra = [...translatedKeys].filter((key) => en[key] === undefined);
  let placeholderMismatch = 0;
  let sameAsEnglish = 0;
  for (const [key, value] of entries) {
    if (en[key] !== undefined && placeholders(value) !== placeholders(en[key])) placeholderMismatch += 1;
    if (en[key] !== undefined && value === en[key] && value.length > 12) sameAsEnglish += 1;
  }
  const scripts = {
    ar: /[؀-ۿ]/,
    fa: /[؀-ۿ]/,
    hi: /[ऀ-ॿ]/,
    th: /[฀-๿]/,
    ko: /[가-힯]/,
    zh: /[一-鿿]/,
    ja: /[぀-ヿ一-鿿]/,
    ru: /[Ѐ-ӿ]/,
  };
  const scriptRe = scripts[language.code];
  let scriptMismatch = 0;
  if (scriptRe) {
    for (const [key, value] of entries) {
      if (en[key] === value || !/[\p{L}]/u.test(value)) continue;
      if (!scriptRe.test(value)) scriptMismatch += 1;
    }
  }
  report.push({
    code: language.code,
    nativeName: language.nativeName,
    locale: language.locale,
    translated: translatedKeys.size,
    total: enKeys.length,
    coverage: Math.round((translatedKeys.size / enKeys.length) * 1000) / 10,
    missing: missing.length,
    extra,
    placeholderMismatch,
    sameAsEnglish,
    scriptMismatch,
  });
  if (language.code !== 'en' && language.code !== 'tr') {
    check(`${language.code} has explicit translations`, entries.size > 0);
    check(`${language.code} full coverage`, missing.length === 0, `${missing.length} missing keys`);
    check(`${language.code} no empty translations`, [...entries.values()].every((value) => value.trim().length > 0));
    check(`${language.code} placeholder parity`, placeholderMismatch === 0, `${placeholderMismatch} mismatches`);
    check(`${language.code} no unknown keys`, extra.length === 0, extra.slice(0, 5).join(', '));
  }
}

// Kaynak kodda kullanılan çeviri anahtarları sözlükte bulunmalı
const referencedKeys = new Set();
function collectKeys(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full.includes(`${path.sep}i18n`)) continue;
      collectKeys(full);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      const source = fs.readFileSync(full, 'utf8');
      for (const match of source.matchAll(/t\(\s*'([^']+)'/g)) referencedKeys.add(match[1]);
      for (const match of source.matchAll(/translateFor\([^,]+,\s*'([^']+)'/g)) referencedKeys.add(match[1]);
    }
  }
}
for (const dir of ['src/app', 'src/components', 'src/features', 'src/contexts']) {
  collectKeys(path.join(root, dir));
}
const missingReferenced = [...referencedKeys].filter((key) => en[key] === undefined);
check('referenced translation keys exist', missingReferenced.length === 0, missingReferenced.slice(0, 5).join(', '));

// Dinamik anahtar eşlemeleri (bildirim türleri, paket adları) da sözlükte olmalı
const namespaces = 'app|tabs|discover|calls|messages|wallet|earnings|common|auth|errors|validation|profile|account|verification|settings|safety|public|country|legal|localization|admin';
const keyLike = new RegExp(`^(${namespaces})\.[a-zA-Z0-9_.]+$`);
const dynamicKeys = new Set();
function collectDynamic(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full.includes(`${path.sep}i18n`)) continue;
      collectDynamic(full);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      const source = fs.readFileSync(full, 'utf8');
      for (const match of source.matchAll(/'([a-z]+(?:\.[a-zA-Z0-9_]+)+)'/g)) {
        if (keyLike.test(match[1])) dynamicKeys.add(match[1]);
      }
    }
  }
}
for (const dir of ['src/app', 'src/components', 'src/features', 'src/contexts']) {
  collectDynamic(path.join(root, dir));
}
const missingDynamic = [...dynamicKeys].filter((key) => en[key] === undefined);
check('dynamic translation keys exist', missingDynamic.length === 0, missingDynamic.slice(0, 8).join(', '));
check('plural keys paired', enKeys.every((key) => {
  if (key.endsWith('.one') && en[key.slice(0, -4)] !== undefined) return en[`${key.slice(0, -4)}.other`] !== undefined;
  if (key.endsWith('.other') && en[key.slice(0, -6)] !== undefined) return en[`${key.slice(0, -6)}.one`] !== undefined;
  return true;
}));

// Ülke verisi bütünlüğü
const codes = new Set(COUNTRIES.map((country) => country.code));
check('249 countries', COUNTRIES.length === 249);
check('unique country codes', codes.size === COUNTRIES.length);
check(
  'alpha-2/alpha-3 valid',
  COUNTRIES.every((country) => /^[A-Z]{2}$/.test(country.code) && /^[A-Z]{3}$/.test(country.alpha3))
);
check(
  'dial codes valid or empty',
  COUNTRIES.every((country) => country.dialCode === '' || /^\+\d{1,9}$/.test(country.dialCode))
);
check(
  'ISO 4217 currency valid or empty',
  COUNTRIES.every((country) => country.currency === '' || /^[A-Z]{3}$/.test(country.currency))
);
check(
  'suggested language supported',
  COUNTRIES.every((country) => expectedLanguages.includes(country.language))
);
check('country active flag present', COUNTRIES.every((country) => typeof country.active === 'boolean'));
check('Turkey metadata', (() => {
  const tr = COUNTRIES.find((country) => country.code === 'TR');
  return tr?.alpha3 === 'TUR' && tr?.dialCode === '+90' && tr?.currency === 'TRY' && tr?.language === 'tr';
})());
check('Japan metadata', (() => {
  const jp = COUNTRIES.find((country) => country.code === 'JP');
  return jp?.alpha3 === 'JPN' && jp?.dialCode === '+81' && jp?.currency === 'JPY' && jp?.language === 'ja';
})());

// Biçimlendirme
formatting.setFormatSettings({ timeZone: 'Europe/Istanbul', dateFormat: 'dmy', timeFormat: '24h', currencyDisplay: 'auto' });
const sample = '2026-12-10T18:30:00.000Z';
check('DMY date format', formatting.formatDateValue(sample, 'de-DE').includes('10.12.2026'));
check('24h time format', !/[AP]M/i.test(formatting.formatTimeValue(sample, 'en-US')));
formatting.setFormatSettings({ timeZone: 'Europe/Istanbul', dateFormat: 'mdy', timeFormat: '12h', currencyDisplay: 'usd' });
check('MDY date format', formatting.formatDateValue(sample, 'en-US').startsWith('12/10/2026'));
check('12h time format', /[AP]M/i.test(formatting.formatTimeValue(sample, 'en-US')));
formatting.setFormatSettings({ timeZone: 'Europe/Istanbul', dateFormat: 'mdy', timeFormat: '24h', currencyDisplay: 'usd' });
check('timezone applied', formatting.formatTimeValue('2026-12-10T18:30:00.000Z', 'en-GB').startsWith('21:30'));
formatting.setFormatSettings({ timeZone: null, dateFormat: 'auto', timeFormat: 'auto', currencyDisplay: 'auto' });

check('USD 2 decimals', formatting.currencyFractionDigits('USD') === 2);
check('JPY 0 decimals', formatting.currencyFractionDigits('JPY') === 0);
check('KWD 3 decimals', formatting.currencyFractionDigits('KWD') === 3);
check(
  'USD minor formatting',
  /1,234\.56/.test(formatting.formatCurrencyMinor(123456, 'USD', 'en-US'))
);
check(
  'JPY minor formatting',
  !/\./.test(formatting.formatCurrencyMinor(123456, 'JPY', 'en-US'))
);

for (const language of LANGUAGES) {
  try {
    new Intl.NumberFormat(language.locale).format(1234567.89);
    new Intl.DateTimeFormat(language.locale).format(new Date(sample));
    formatting.formatCurrencyMinor(123456, 'USD', language.locale);
  } catch (error) {
    failures.push(`${language.code} Intl formatting failed — ${error.message}`);
  }
}
passed += 1;

// Coin paketleri: altı sabit paket ve değişmemiş tutarlar
const migration = fs.readFileSync(
  path.join(root, '../supabase/migrations/20261211150000_finance_schema.sql'),
  'utf8'
);
const packageRows = [
  ['mini', 200, 200, 0, 200],
  ['starter', 499, 500, 0, 500],
  ['standard', 999, 1200, 100, 1300],
  ['popular', 1999, 2500, 300, 2800],
  ['premium', 3999, 5500, 800, 6300],
  ['vip', 7999, 12000, 2000, 14000],
];
for (const [code, price, base, bonus, total] of packageRows) {
  const re = new RegExp(
    `\\('${code}',\\s*'[^']*',\\s*${price},\\s*${base},\\s*${bonus},\\s*true,\\s*\\d+,\\s*(?:true|false)\\)`
  );
  check(`package ${code} unchanged`, re.test(migration));
  check(`package ${code} total coins`, base + bonus === total);
}

// Arayüzde doğrudan Türkçe metin taraması (yorumlar hariç, kaba tarama)
const turkishChars = /[çğıöşüÇĞİÖŞÜ]/;
const scanDirs = ['src/app', 'src/components', 'src/features'];
const hardcoded = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full.includes(`${path.sep}i18n`)) continue;
      walk(full);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      if (entry.name === 'data.ts' && full.includes(`${path.sep}countries${path.sep}`)) continue;
      const source = fs.readFileSync(full, 'utf8');
      const withoutComments = source
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      const stringRe = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
      let m2;
      while ((m2 = stringRe.exec(withoutComments))) {
        const value = m2[2];
        if (turkishChars.test(value) && !value.includes('/') && !value.includes('@')) {
          hardcoded.push(`${path.relative(root, full)}: ${value.slice(0, 70)}`);
        }
      }
    }
  }
}
for (const dir of scanDirs) walk(path.join(root, dir));
check('no hardcoded Turkish UI strings', hardcoded.length === 0, `${hardcoded.length} found`);

fs.writeFileSync(
  path.join(__dirname, 'i18n-report.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), languages: report, hardcoded, passed, failures }, null, 2)
);

console.log('\nLanguage coverage');
console.table(report.map(({ code, translated, total, coverage, placeholderMismatch, sameAsEnglish, scriptMismatch }) => ({
  code, translated, total, coverage: `${coverage}%`, placeholderMismatch, sameAsEnglish, scriptMismatch,
})));
if (hardcoded.length) {
  console.log('\nHardcoded Turkish strings:');
  for (const item of hardcoded.slice(0, 40)) console.log(' -', item);
}
console.log(`\n${passed} checks passed, ${failures.length} failed`);
for (const failure of failures) console.log('FAIL:', failure);
process.exit(failures.length ? 1 : 0);
