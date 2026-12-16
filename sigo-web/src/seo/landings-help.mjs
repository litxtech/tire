// Help, how-to, safety and wiki landing pages across all 17 site languages.
// Competitor-inspired guide pages (how-to steps, safety checklist, plain-language
// wiki) built from hand-written copy in help-copy-<lang>.mjs.

import { HELP_EN } from './help-copy-en.mjs';
import { HELP_TR } from './help-copy-tr.mjs';
import { HELP_ES } from './help-copy-es.mjs';
import { HELP_AR } from './help-copy-ar.mjs';
import { HELP_FIL } from './help-copy-fil.mjs';
import { HELP_PT } from './help-copy-pt.mjs';
import { HELP_FR } from './help-copy-fr.mjs';
import { HELP_DE } from './help-copy-de.mjs';
import { HELP_RU } from './help-copy-ru.mjs';
import { HELP_HI } from './help-copy-hi.mjs';
import { HELP_ID } from './help-copy-id.mjs';
import { HELP_TH } from './help-copy-th.mjs';
import { HELP_JA } from './help-copy-ja.mjs';
import { HELP_KO } from './help-copy-ko.mjs';
import { HELP_ZH } from './help-copy-zh.mjs';
import { HELP_MS } from './help-copy-ms.mjs';
import { HELP_FA } from './help-copy-fa.mjs';

const COPY = {
  en: HELP_EN,
  tr: HELP_TR,
  es: HELP_ES,
  ar: HELP_AR,
  fil: HELP_FIL,
  pt: HELP_PT,
  fr: HELP_FR,
  de: HELP_DE,
  ru: HELP_RU,
  hi: HELP_HI,
  id: HELP_ID,
  th: HELP_TH,
  ja: HELP_JA,
  ko: HELP_KO,
  zh: HELP_ZH,
  ms: HELP_MS,
  fa: HELP_FA,
};

export const HELP_TOPICS = [
  'howToUseSigo',
  'howToCallSigo',
  'howToTranslateSigo',
  'howToBuyCoins',
  'safetyCenter',
  'sigoWiki',
];

export const HELP_LANDINGS = Object.entries(COPY).flatMap(([language, topics]) =>
  HELP_TOPICS.map((topic) => {
    const cfg = topics[topic];
    return {
      key: `${language}-${topic}`,
      language,
      topic,
      slug: cfg.slug,
      updated: '2026-12-16',
      meta: { title: cfg.title, description: cfg.desc },
      h1: cfg.h1,
      intro: cfg.intro,
      quickFacts: cfg.quickFacts,
      stepsKicker: cfg.stepsKicker || null,
      stepsTitle: cfg.stepsTitle || null,
      steps: cfg.steps || null,
      factsTitle: cfg.factsTitle || null,
      facts: cfg.facts || null,
      checklistTitle: cfg.checklistTitle || null,
      checklist: cfg.checklist || null,
      sections: cfg.sections.map(({ h, p }) => ({ h, p })),
      faqs: cfg.faqs.map(({ q, a }) => ({ q, a })),
    };
  }),
);
