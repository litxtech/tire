// Language-aware variation layer for the non-Turkish city, district and
// neighbourhood pages.
//
// The long-form templates in cities.mjs / districts.mjs carry the SEO fields and
// one factual sentence per topic. On top of that base we deterministically pick
// supporting sentences from the language pack (privacy, safety, translation and
// call copy) and swap two of the three FAQs for app-level FAQs. Every choice is
// seeded by the page path, so no two pages assemble the same paragraph set while
// all languages keep their existing translations.

import { getLanguage } from './languages/index.mjs';

export function hash(text) {
  let value = 2166136261;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    value ^= str.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function pick(list, seed) {
  return list[seed % list.length];
}

function splitSentences(text) {
  return String(text)
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[。！？])|(?<=[.!?…؟।])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function sentenceFrom(text, seed) {
  const parts = splitSentences(text);
  if (!parts.length) return '';
  return pick(parts, seed);
}

function fingerprints(text) {
  const clean = String(text)
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const set = new Set();
  for (let i = 0; i + 2 < clean.length; i += 1) set.add(clean.slice(i, i + 3));
  return set;
}

function tooSimilar(a, b) {
  if (!a || !b) return false;
  const left = fingerprints(a);
  const right = fingerprints(b);
  if (!left.size || !right.size) return false;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared += 1;
  return shared / (left.size + right.size - shared) > 0.42;
}

// Repeats the same fact when the base sentence already covers it, so walk the
// pool until a sentence adds new wording instead of echoing the first one.
function chooseExtras(pool, kept, seed, count, exclude = []) {
  const chosen = [];
  for (let attempt = 0; attempt < 14 && chosen.length < count; attempt += 1) {
    const candidate = sentenceFrom(pool[(seed + attempt) % pool.length], seed + attempt);
    if (!candidate || tooSimilar(candidate, kept)) continue;
    if (chosen.some((line) => tooSimilar(candidate, line))) continue;
    if (exclude.some((line) => tooSimilar(candidate, line))) continue;
    chosen.push(candidate);
  }
  return chosen;
}

function poolFor(pack) {
  const sections = pack?.featuresPage?.sections || [];
  const safety = pack?.safety?.items || [];
  const features = pack?.features || [];
  return {
    proximity: [sections[0]?.p, safety[1]?.body, features[0]?.body].filter(Boolean),
    chat: [
      sections[1]?.p,
      safety[0]?.body,
      safety[2]?.body,
      safety[3]?.body,
      features[1]?.body,
      features[5]?.body,
    ].filter(Boolean),
    call: [sections[2]?.p, features[2]?.body, features[3]?.body].filter(Boolean),
    headings: [sections[0]?.h, sections[1]?.h, sections[2]?.h].filter(Boolean),
    faqs: (pack?.faqs || []).filter((_, index) => index !== 2 && index !== 3),
  };
}

const SECTION_ORDER = [
  [0, 1, 2],
  [1, 0, 2],
  [2, 0, 1],
  [0, 2, 1],
  [1, 2, 0],
  [2, 1, 0],
];

const FAQ_ORDER = [
  [0, 1, 2],
  [1, 0, 2],
  [2, 0, 1],
  [0, 2, 1],
];

const TOPICS = ['proximity', 'chat', 'call'];

function composeSections(copy, pack, seed, at) {
  const pools = poolFor(pack);
  const sections = copy.sections.map((section, index) => {
    const topic = TOPICS[index] || 'chat';
    const baseSentences = splitSentences(section.p);
    const kept =
      baseSentences.length > 1 ? baseSentences[index % baseSentences.length] : section.p;
    const pool = pools[topic] || [];
    let extras = pool.length ? chooseExtras(pool, kept, at(`extra-${index}`) + index * 5, 1) : [];
    let body = [kept, ...extras].join(' ');
    if (body.length < 110 && pool.length) {
      extras = extras.concat(
        chooseExtras(pool, kept, at(`extra-${index}`) + index * 5 + 7, 1, extras),
      );
      body = [kept, ...extras].join(' ');
    }
    const packHeading = pools.headings[index];
    const heading = packHeading && at(`heading-${index}`) % 3 === 0 ? packHeading : section.h;
    return { h: heading, p: body };
  });
  return pick(SECTION_ORDER, at('section-order')).map((index) => sections[index]);
}

// Keeps the opening, locality-bearing sentence and varies the closing part, so
// the intro neither repeats country-wide boilerplate nor loses the place name.
function composeIntro(copy, pack, seed, at, index) {
  const sentences = splitSentences(copy.intro);
  if (sentences.length < 2) return copy.intro;
  const kept = sentences[0];
  const pool = poolFor(pack).chat;
  let extras = chooseExtras(pool, kept, at('intro-extra') + index * 3, 1);
  let intro = [kept, ...extras].join(' ');
  if (intro.length < 140) {
    extras = extras.concat(chooseExtras(pool, kept, at('intro-extra') + index * 3 + 5, 1, extras));
    intro = [kept, ...extras].join(' ');
  }
  return intro;
}

function composeFaqs(copy, pack, seed, at, index) {
  const pools = poolFor(pack);
  const localIndex = index % copy.faqs.length;
  const faqs = [copy.faqs[localIndex]];
  const pool = pools.faqs;
  if (pool.length) {
    const first = (index + (at('pack-faq') % 3)) % pool.length;
    let second = (first + 1 + (index % Math.max(1, pool.length - 1))) % pool.length;
    if (second === first) second = (second + 1) % pool.length;
    faqs.push(pool[first], pool[second]);
  } else {
    faqs.push(...copy.faqs.filter((_, i) => i !== localIndex));
  }
  while (faqs.length < 3) faqs.push(copy.faqs[faqs.length % copy.faqs.length]);
  return pick(FAQ_ORDER, at('faq-order')).map((i) => faqs[i]);
}

// `copy` must already have its placeholders filled. The returned object keeps
// title, description and H1 untouched so canonical SEO fields stay stable.
export function diversifyLocalizedCopy(copy, { language, kind, seed, index = 0 }) {
  const pack = getLanguage(language);
  if (!pack || !copy?.sections?.length) return copy;
  const at = (slot) => hash(`${language}|${kind}|${seed}|${index}|${slot}`);
  return {
    ...copy,
    intro: composeIntro(copy, pack, seed, at, index),
    sections: composeSections(copy, pack, seed, at),
    faqs: composeFaqs(copy, pack, seed, at, index),
  };
}
