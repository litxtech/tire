import { EN } from './en.mjs';
import { CORE_LANGUAGES } from './core.mjs';
import { MORE_LANGUAGES } from './more.mjs';
import { ASIA_LANGUAGES } from './asia.mjs';

// Display order used by language selectors, footer and sitemaps.
export const LANGUAGE_ORDER = ['en', 'tr', 'es', 'ar', 'fil', 'pt', 'fr', 'de', 'ru', 'hi', 'id', 'th', 'ja', 'ko', 'zh', 'ms', 'fa'];

const ALL = [EN, ...CORE_LANGUAGES, ...MORE_LANGUAGES, ...ASIA_LANGUAGES];
const byCode = new Map(ALL.map((lang) => [lang.code, lang]));

export const LANGUAGES = LANGUAGE_ORDER.map((code) => byCode.get(code)).filter(Boolean);

export const DEFAULT_LANGUAGE = EN;

export function getLanguage(code) {
  return byCode.get(String(code || '').toLowerCase()) || null;
}

export function isValidLanguage(code) {
  return byCode.has(String(code || '').toLowerCase());
}

if (LANGUAGES.length !== ALL.length) {
  throw new Error(`Language registry mismatch: ${LANGUAGES.length} ordered vs ${ALL.length} defined`);
}
