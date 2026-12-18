// Cancellation & Refund Policy content shared by the SEO page renderer,
// sitemap generation and tests. One object per language, keyed by language
// code in LANGUAGE_ORDER order.
import { EN } from './refund-policy/en.mjs';
import { TR } from './refund-policy/tr.mjs';
import { ES } from './refund-policy/es.mjs';
import { AR } from './refund-policy/ar.mjs';
import { FIL } from './refund-policy/fil.mjs';
import { PT } from './refund-policy/pt.mjs';
import { FR } from './refund-policy/fr.mjs';
import { DE } from './refund-policy/de.mjs';
import { RU } from './refund-policy/ru.mjs';
import { HI } from './refund-policy/hi.mjs';
import { ID } from './refund-policy/id.mjs';
import { TH } from './refund-policy/th.mjs';
import { JA } from './refund-policy/ja.mjs';
import { KO } from './refund-policy/ko.mjs';
import { ZH } from './refund-policy/zh.mjs';
import { MS } from './refund-policy/ms.mjs';
import { FA } from './refund-policy/fa.mjs';

export const REFUND_POLICY_UPDATED = '2026-12-18';

export const REFUND_POLICY_COPY = {
  en: EN,
  tr: TR,
  es: ES,
  ar: AR,
  fil: FIL,
  pt: PT,
  fr: FR,
  de: DE,
  ru: RU,
  hi: HI,
  id: ID,
  th: TH,
  ja: JA,
  ko: KO,
  zh: ZH,
  ms: MS,
  fa: FA,
};

export function refundPolicyCopy(code) {
  return REFUND_POLICY_COPY[code] || REFUND_POLICY_COPY.en;
}

export function refundPolicyPathFor(code) {
  const key = REFUND_POLICY_COPY[code] ? code : 'en';
  return `/${key}/${REFUND_POLICY_COPY[key].slug}/`;
}
