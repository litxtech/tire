// Thematic landing pages (competitor comparison, trust, pricing, translation,
// new-app and first-message topics) across all 17 site languages.

import { THEMATIC_A } from './landings-thematic-a.mjs';
import { THEMATIC_A2 } from './landings-thematic-a2.mjs';
import { THEMATIC_A3 } from './landings-thematic-a3.mjs';
import { THEMATIC_B } from './landings-thematic-b.mjs';
import { THEMATIC_C } from './landings-thematic-c.mjs';

const COPY = { ...THEMATIC_A, ...THEMATIC_A2, ...THEMATIC_A3, ...THEMATIC_B, ...THEMATIC_C };

export const THEMATIC_TOPICS = [
  'vsBigo',
  'whySigo',
  'sigoTrust',
  'sigoFree',
  'autoTranslate',
  'speakTranslate',
  'newAppWaiting',
  'firstMessageIdeas',
];

export const THEMATIC_LANDINGS = Object.entries(COPY).flatMap(([language, topics]) =>
  THEMATIC_TOPICS.map((topic) => {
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
      sections: cfg.sections.map(({ h, p }) => ({ h, p })),
      faqs: cfg.faqs.map(({ q, a }) => ({ q, a })),
    };
  }),
);
