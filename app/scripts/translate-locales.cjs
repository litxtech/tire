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

const { en } = require('../src/i18n/en.ts');

const targets = [
  ['es', 'Spanish (es-ES)', 'Use informal "tú" for a friendly dating app.'],
  ['ar', 'Arabic (Modern Standard Arabic)', 'Use natural, concise mobile UI Arabic.'],
  ['pt', 'Brazilian Portuguese (pt-BR)', 'Use informal "você".'],
  ['fr', 'French (fr-FR)', 'Use neutral, natural UI French.'],
  ['de', 'German (de-DE)', 'Use informal "du".'],
  ['ru', 'Russian (ru-RU)', 'Use natural, neutral UI Russian.'],
  ['fil', 'Filipino (fil-PH)', 'Use natural conversational Filipino; common English tech terms may stay.'],
  ['id', 'Indonesian (id-ID)', 'Use natural "kamu" for a friendly tone.'],
  ['zh', 'Simplified Chinese (zh-Hans-CN)', 'Use concise mainland Chinese UI wording.'],
  ['ja', 'Japanese (ja-JP)', 'Use polite, concise UI Japanese.'],
  ['ko', 'Korean (ko-KR)', 'Use polite, concise UI Korean.'],
  ['hi', 'Hindi (hi-IN)', 'Use natural Hindi; common English tech terms may stay in Latin script.'],
  ['th', 'Thai (th-TH)', 'Use polite, concise UI Thai.'],
  ['ms', 'Malay (ms-MY)', 'Use natural "anda" UI Malay.'],
  ['fa', 'Persian (fa-IR)', 'Use natural, polite UI Persian.'],
];

function buildChunks(items) {
  const result = [];
  let current = [];
  let chars = 0;
  for (const [key, value] of items) {
    if (current.length >= 18 || chars + value.length > 2200) {
      result.push(current);
      current = [];
      chars = 0;
    }
    current.push([key, value]);
    chars += value.length;
  }
  if (current.length) result.push(current);
  return result;
}

const logPath = path.join(__dirname, 'i18n-progress.log');
function log(message) {
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${message}\n`);
  console.log(message);
}

// Sağlayıcı adı koda gömülmez; OpenAI uyumlu her uç nokta aynı şekilde çalışır.
const deepseekKey = process.env.DEEPSEEK_API_KEY;
const cloudApiKey = process.env.TRANSLATE_API_KEY || deepseekKey || process.env.AI_API_KEY;
const cloudBaseUrl = (
  process.env.TRANSLATE_BASE_URL ||
  (deepseekKey ? 'https://api.deepseek.com/v1' : 'https://api.openai.com/v1')
).replace(/\/+$/, '');
const cloudModel =
  process.env.TRANSLATE_MODEL || (deepseekKey ? 'deepseek-chat' : 'gpt-4o-mini');
const onlyCodes = (process.env.TRANSLATE_ONLY || '')
  .split(',')
  .map((code) => code.trim())
  .filter(Boolean);
const selectedTargets = onlyCodes.length
  ? targets.filter(([code]) => onlyCodes.includes(code))
  : targets;

async function ask(target, label, tone, items, attempt = 0) {
  const messages = [
    {
      role: 'system',
      content:
        `You are a professional software localization translator. Translate the JSON values into ${label}. ${tone} ` +
        'Keep the same JSON keys exactly. Keep strings concise and natural for mobile UI, not word-for-word. ' +
        'Preserve all placeholders such as {name}, {count}, {amount} exactly. ' +
        'Never translate these product terms: Sigo, LiveKit, Supabase, Cloudflare, USD, IBAN, KYC, RTL, coin/coins (keep the product word "coin"). ' +
        'Do not translate or change keys. Return only one JSON object with every key from the input.',
    },
    { role: 'user', content: JSON.stringify(Object.fromEntries(items)) },
  ];

  const body = JSON.stringify(
    cloudApiKey
      ? {
          model: cloudModel,
          temperature: 0.1,
          max_tokens: 8000,
          response_format: { type: 'json_object' },
          messages,
        }
      : {
          model: 'qwen3.5:4b',
          stream: false,
          think: false,
          format: 'json',
          options: {
            temperature: 0.1,
            num_predict: 8000,
            num_thread: Math.max(2, Number(process.env.OLLAMA_THREADS) || 4),
          },
          messages,
        }
  );

  const res = await fetch(
    cloudApiKey ? `${cloudBaseUrl}/chat/completions` : `${process.env.OLLAMA_URL || 'http://localhost:11434'}/api/chat`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cloudApiKey ? { authorization: `Bearer ${cloudApiKey}` } : {}),
      },
      body,
      signal: AbortSignal.timeout(240000),
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const content = cloudApiKey ? (data.choices?.[0]?.message?.content ?? '') : (data.message?.content ?? '');
  const parsed = JSON.parse(content);
  const result = {};
  for (const [key, value] of items) {
    const translated = parsed[key];
    if (typeof translated !== 'string' || !translated.trim()) continue;
    const expected = [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    const actual = [...translated.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    if (expected !== actual) continue;
    result[key] = translated.trim();
  }
  if (Object.keys(result).length < items.length && attempt < 2) {
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    const missing = items.filter(([key]) => !(key in result));
    const retry = await ask(target, label, tone, missing, attempt + 1);
    Object.assign(result, retry);
  }
  return result;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Windows'ta düzenleyici/antivirüs dosyayı okurken yazma anlık olarak
// EBUSY/EPERM/UNKNOWN ile başarısız olabilir; çevirilerin kaybolmaması için
// birkaç kez tekrar denenir.
async function writeLocale(code, translations) {
  const lines = Object.entries(translations).map(
    ([key, value]) => `  '${key.replace(/'/g, "\\'")}': ${JSON.stringify(value)},`
  );
  const file = `import { makeLocale } from './makeLocale';\n\nexport const ${code} = makeLocale({\n${lines.join(
    '\n'
  )}\n});\n`;
  const target = path.join(__dirname, '../src/i18n/locales', `${code}.ts`);
  for (let attempt = 0; ; attempt += 1) {
    try {
      fs.writeFileSync(target, file);
      return;
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(400 * (attempt + 1));
    }
  }
}

let next = 0;
async function worker(workerId) {
  while (next < selectedTargets.length) {
    const [code, label, tone] = selectedTargets[next++];
    const file = path.join(__dirname, '../src/i18n/locales', `${code}.ts`);
    let translations = {};
    try {
      const existing = require(file)[code];
      const generated = fs.readFileSync(file, 'utf8').includes('Çeviriler eklendikçe');
      if (!generated) {
        for (const [key, value] of Object.entries(existing)) {
          if (en[key] !== undefined && value !== en[key]) translations[key] = value;
        }
      }
    } catch {
      translations = {};
    }

    log(`[w${workerId}] ${code} start (${Object.keys(translations).length} existing)`);
    const pendingItems = Object.entries(en).filter(([key]) => translations[key] === undefined);
    const chunks = buildChunks(pendingItems);
    for (let i = 0; i < chunks.length; i += 1) {
      const pending = chunks[i].filter(([key]) => translations[key] === undefined);
      if (!pending.length) continue;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const result = await ask(code, label, tone, pending);
          Object.assign(translations, result);
          await writeLocale(code, translations);
          break;
        } catch (error) {
          if (attempt === 1) log(`[w${workerId}] ${code} chunk ${i} failed: ${error.message}`);
        }
      }
      log(`[w${workerId}] ${code} ${Math.round(((i + 1) / chunks.length) * 100)}% (${Object.keys(translations).length})`);
    }
    try {
      await writeLocale(code, translations);
    } catch (writeError) {
      log(`[w${workerId}] ${code} final write failed: ${writeError.message}`);
    }
    const missing = Object.keys(en).length - Object.keys(translations).length;
    log(`[w${workerId}] ${code} DONE ${Object.keys(translations).length} translated, ${missing} fallback`);
  }
}

fs.writeFileSync(logPath, `translation run ${new Date().toISOString()} keys=${Object.keys(en).length}\n`);
log(
  cloudApiKey
    ? `backend: cloud ${cloudBaseUrl} (${cloudModel})`
    : 'backend: local ollama qwen3.5:4b'
);
const workerCount = Math.max(1, Number(process.env.WORKERS) || 3);
Promise.all(Array.from({ length: workerCount }, (_, index) => worker(index + 1))).then(() =>
  log('ALL DONE')
);
