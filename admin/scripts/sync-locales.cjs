/* eslint-disable */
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
const outFile = path.join(__dirname, '..', 'src', 'generated', 'locales.json');

const { en } = require(path.join(i18nRoot, 'en.ts'));
const { tr } = require(path.join(i18nRoot, 'tr.ts'));

const LANGUAGES = [
  { code: 'en', nativeName: 'English', englishName: 'English', locale: 'en-US', rtl: false, label: 'English', tone: 'Use natural, concise UI English.' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', locale: 'tr-TR', rtl: false, label: 'Turkish (tr-TR)', tone: 'Use natural, concise UI Turkish.' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', locale: 'es-ES', rtl: false, label: 'Spanish (es-ES)', tone: 'Use informal "tú" for a friendly app.' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', locale: 'ar', rtl: true, label: 'Arabic (Modern Standard Arabic)', tone: 'Use natural, concise mobile UI Arabic.' },
  { code: 'pt', nativeName: 'Português (Brasil)', englishName: 'Brazilian Portuguese', locale: 'pt-BR', rtl: false, label: 'Brazilian Portuguese (pt-BR)', tone: 'Use informal "você".' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', locale: 'fr-FR', rtl: false, label: 'French (fr-FR)', tone: 'Use neutral, natural UI French.' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', locale: 'de-DE', rtl: false, label: 'German (de-DE)', tone: 'Use informal "du".' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', locale: 'ru-RU', rtl: false, label: 'Russian (ru-RU)', tone: 'Use natural, neutral UI Russian.' },
  { code: 'fil', nativeName: 'Filipino', englishName: 'Filipino', locale: 'fil-PH', rtl: false, label: 'Filipino (fil-PH)', tone: 'Use natural conversational Filipino; common English tech terms may stay.' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', locale: 'id-ID', rtl: false, label: 'Indonesian (id-ID)', tone: 'Use natural "kamu" for a friendly tone.' },
  { code: 'zh', nativeName: '简体中文', englishName: 'Simplified Chinese', locale: 'zh-Hans-CN', rtl: false, label: 'Simplified Chinese (zh-Hans-CN)', tone: 'Use concise mainland Chinese UI wording.' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', locale: 'ja-JP', rtl: false, label: 'Japanese (ja-JP)', tone: 'Use polite, concise UI Japanese.' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', locale: 'ko-KR', rtl: false, label: 'Korean (ko-KR)', tone: 'Use polite, concise UI Korean.' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', locale: 'hi-IN', rtl: false, label: 'Hindi (hi-IN)', tone: 'Use natural Hindi; common English tech terms may stay in Latin script.' },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai', locale: 'th-TH', rtl: false, label: 'Thai (th-TH)', tone: 'Use polite, concise UI Thai.' },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay', locale: 'ms-MY', rtl: false, label: 'Malay (ms-MY)', tone: 'Use natural "anda" UI Malay.' },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', locale: 'fa-IR', rtl: true, label: 'Persian (fa-IR)', tone: 'Use natural, polite UI Persian.' },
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
      // Bozuk satır atlanır; doğrulama betiği bunu ayrıca raporlar.
    }
  }
  return entries;
}

const locales = {};
for (const language of LANGUAGES) {
  if (language.code === 'en') continue;
  if (language.code === 'tr') {
    locales.tr = { ...tr };
    continue;
  }
  try {
    locales[language.code] = parseLocaleFile(language.code);
  } catch {
    locales[language.code] = {};
  }
}

const payload = {
  generated_at: new Date().toISOString(),
  english: en,
  languages: LANGUAGES,
  locales,
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(payload, null, 2) + '\n');

const counts = Object.entries(locales).map(([code, entries]) => `${code}:${Object.keys(entries).length}`).join(' ');
console.log(`locales synced ${Object.keys(en).length} keys -> ${outFile}`);
console.log(counts);
