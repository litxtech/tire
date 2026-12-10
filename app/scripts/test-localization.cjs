/* eslint-disable */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const Module = require('module');

const root = path.join(__dirname, '..');
let deviceLocales = [{ languageCode: 'de', languageTag: 'de-DE', regionCode: 'DE' }];
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === 'expo-localization') {
    return { getLocales: () => deviceLocales };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolve(request, ...args) {
  const mapped = request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : request;
  return originalResolve.call(this, mapped, ...args);
};
require.extensions['.ts'] = function register(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(output, filename);
};

const { en } = require('../src/i18n/en.ts');
const { makeLocale } = require('../src/i18n/locales/makeLocale.ts');
const { LANGUAGES, detectDeviceLanguage, detectDeviceRegion, findLanguageByDeviceCode } = require('../src/i18n/languages.ts');
const formatting = require('../src/i18n/formatting.ts');
const { DICTIONARIES } = require('../src/i18n/locales/index.ts');
const { COUNTRIES } = require('../src/features/countries/data.ts');
const { countryName, searchCountries } = require('../src/features/countries/helpers.ts');
const { toLocalMinor, formatMoney } = require('../src/features/earnings/format.ts');
const { formatCallRange } = require('../src/features/calls/utils.ts');

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name} — ${error.message}`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message || 'assertion failed');
}

const enKeys = Object.keys(en);
const sample = '2026-12-10T18:30:00.000Z';

// Dil algılama
deviceLocales = [{ languageCode: 'de', languageTag: 'de-CH', regionCode: 'CH' }];
test('device language de detected', () => assert(detectDeviceLanguage() === 'de'));
test('device region CH detected', () => assert(detectDeviceRegion() === 'CH'));
deviceLocales = [{ languageCode: 'tl', languageTag: 'fil-PH', regionCode: 'PH' }];
test('Filipino device code mapped', () => assert(detectDeviceLanguage() === 'fil'));
deviceLocales = [{ languageCode: 'in', languageTag: 'id-ID', regionCode: 'ID' }];
test('Indonesian legacy code mapped', () => assert(detectDeviceLanguage() === 'id'));
deviceLocales = [{ languageCode: 'xx', languageTag: 'xx-XX', regionCode: 'XX' }];
test('unsupported device language falls back to English', () => assert(detectDeviceLanguage() === 'en'));
test('manual language codes resolve', () => {
  assert(findLanguageByDeviceCode('pt') === 'pt');
  assert(findLanguageByDeviceCode('fa') === 'fa');
  assert(findLanguageByDeviceCode(null) === null);
});

// 17 dil, RTL, yedekleme
test('17 languages registered', () => assert(LANGUAGES.length === 17));
test('RTL languages are Arabic and Persian', () => {
  const rtl = LANGUAGES.filter((item) => item.rtl).map((item) => item.code).sort().join(',');
  assert(rtl === 'ar,fa', `got ${rtl}`);
});
test('empty locale falls back to English', () => {
  const fallback = makeLocale({});
  assert(fallback['common.save'] === en['common.save']);
});
for (const language of LANGUAGES) {
  test(`${language.code} dictionary complete`, () => {
    for (const key of enKeys) assert(typeof DICTIONARIES[language.code][key] === 'string' && DICTIONARIES[language.code][key].length > 0, key);
  });
  test(`${language.code} date/number format`, () => {
    formatting.setFormatSettings({ timeZone: 'Europe/Istanbul', dateFormat: 'dmy', timeFormat: '24h', currencyDisplay: 'auto' });
    const date = formatting.formatDateValue(sample, language.locale);
    const time = formatting.formatTimeValue(sample, language.locale);
    const number = formatting.formatNumberValue(1234567.89, language.locale);
    const currency = formatting.formatCurrencyMinor(123456, 'USD', language.locale);
    assert(date && time && number && currency, 'empty output');
  });
}

// Tarih/saat davranışı
formatting.setFormatSettings({ timeZone: 'Europe/Istanbul', dateFormat: 'dmy', timeFormat: '24h', currencyDisplay: 'auto' });
test('DMY 24h Istanbul', () => {
  assert(formatting.formatDateValue(sample, 'de-DE').includes('10.12.2026'));
  assert(formatting.formatTimeValue(sample, 'en-GB').startsWith('21:30'));
});
formatting.setFormatSettings({ timeZone: 'America/New_York', dateFormat: 'mdy', timeFormat: '12h', currencyDisplay: 'auto' });
test('MDY 12h New York', () => {
  const date = formatting.formatDateValue(sample, 'en-US');
  const time = formatting.formatTimeValue(sample, 'en-US');
  assert(date.startsWith('12/10/2026'), date);
  assert(/[AP]M/i.test(time), time);
});
formatting.setFormatSettings({ timeZone: null, dateFormat: 'ymd', timeFormat: '24h', currencyDisplay: 'auto' });
test('YMD preference', () => {
  assert(/^\d{4}[-/.]\d{2}[-/.]\d{2}$/.test(formatting.formatDateValue(sample, 'tr-TR')));
});
formatting.setFormatSettings({ timeZone: null, dateFormat: 'auto', timeFormat: 'auto', currencyDisplay: 'auto' });

test('same-day call range stays on one line', () => {
  const label = formatCallRange('2026-12-10T18:30:00.000Z', '2026-12-10T18:45:00.000Z', 'de-DE');
  assert(label.includes('–'), label);
});
test('cross-day call range includes both dates', () => {
  const label = formatCallRange('2026-12-10T22:30:00.000Z', '2026-12-11T01:15:00.000Z', 'ja-JP');
  assert(label.includes('–') || label.includes(' - '), label);
});

// Para birimi
test('USD keeps 2 decimals', () => assert(formatting.currencyFractionDigits('USD') === 2));
test('JPY has 0 decimals', () => assert(formatting.currencyFractionDigits('JPY') === 0));
test('KWD has 3 decimals', () => assert(formatting.currencyFractionDigits('KWD') === 3));
test('USD minor formatting', () => assert(/1,234\.56/.test(formatting.formatCurrencyMinor(123456, 'USD', 'en-US'))));
test('TRY local price formatting', () => assert(formatMoney(438248, 'TRY', 'tr-TR').includes('₺')));
test('USD to TRY conversion', () => assert(toLocalMinor(12345, 35_500_000, 'TRY') === 438248));
test('USD to JPY conversion has no fraction', () => assert(toLocalMinor(12345, 35_500_000, 'JPY') === 4382));
test('USD to KWD conversion uses 3 decimals', () => assert(toLocalMinor(12345, 35_500_000, 'KWD') === 4382475));

// Ülke verisi ve arama
test('249 countries present', () => assert(COUNTRIES.length === 249));
test('country names localized per language', () => {
  const jp = COUNTRIES.find((country) => country.code === 'JP');
  for (const language of LANGUAGES) {
    const name = countryName(jp, language.code);
    assert(name && name !== 'JP', `${language.code}: ${name}`);
  }
});
test('search by localized name', () => {
  assert(searchCountries('日本', 'ja').some((country) => country.code === 'JP'));
  assert(searchCountries('Türkiye', 'tr').some((country) => country.code === 'TR'));
});
test('search by dial code', () => assert(searchCountries('+81', 'en').some((country) => country.code === 'JP')));

// Çoğul ve parametre kullanımı
test('plural categories resolve for supported languages', () => {
  for (const language of LANGUAGES) {
    const rules = new Intl.PluralRules(language.locale);
    for (const count of [0, 1, 2, 5, 11]) {
      const category = rules.select(count);
      const key = `earnings.notifications.unread.${category}`;
      assert(typeof DICTIONARIES[language.code][key] === 'string' || typeof DICTIONARIES[language.code]['earnings.notifications.unread.other'] === 'string');
    }
  }
});

console.log(`\n${passed} tests passed, ${failures.length} failed`);
for (const failure of failures) console.log('FAIL:', failure);
process.exit(failures.length ? 1 : 0);
