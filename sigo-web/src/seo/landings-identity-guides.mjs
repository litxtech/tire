// Two editorial landing-page clusters for gay and lesbian adults looking for
// friends around the world. Written per language (17 locales) as substantive
// guides that link to the matching identity hub, the sibling guide, app
// features/download and the legal safety pages. The copy stays honest about
// the product: no orientation filter, an optional feed, written-message
// translation only, consent-only calls and approximate distance.
import { IDENTITY_COPY } from './identity-copy.mjs';
import { getLanguage } from './languages/index.mjs';
import { IDENTITY_GUIDE_PACKS_A } from './identity-guides-data-a.mjs';
import { IDENTITY_GUIDE_PACKS_B } from './identity-guides-data-b.mjs';

export const IDENTITY_GUIDE_TOPICS = ['gayFriendsWorld', 'lesbianFriendsWorld'];
const UPDATED = '2026-12-18';
const PACKS = { ...IDENTITY_GUIDE_PACKS_A, ...IDENTITY_GUIDE_PACKS_B };

function hubPath(lang, key) {
  return `/${lang}/${IDENTITY_COPY[lang].identities[key].slug}/`;
}

function buildLinks(langCode, pack, kind) {
  const lang = getLanguage(langCode);
  const otherKind = kind === 'gay' ? 'lesbian' : 'gay';
  const otherGuideHref = `/${langCode}/${pack[otherKind].slug}/`;
  return [
    { href: hubPath(langCode, 'gay'), label: pack.links.gayHub },
    { href: hubPath(langCode, 'lesbian'), label: pack.links.lesbianHub },
    {
      href: otherGuideHref,
      label: otherKind === 'gay' ? pack.links.gayGuide : pack.links.lesbianGuide,
    },
    { href: `/${langCode}/${lang.slugs.features}/`, label: pack.links.features },
    { href: `/${langCode}/${lang.slugs.download}/`, label: pack.links.download },
    { href: '/legal/privacy', label: pack.links.privacy },
    { href: '/legal/child-safety', label: pack.links.safety },
  ];
}

export const IDENTITY_GUIDE_PATHS = {};
export const IDENTITY_GUIDE_LANDINGS = [];

for (const [language, pack] of Object.entries(PACKS)) {
  for (const kind of ['gay', 'lesbian']) {
    const item = pack[kind];
    const topic = kind === 'gay' ? 'gayFriendsWorld' : 'lesbianFriendsWorld';
    IDENTITY_GUIDE_PATHS[`${language}|${kind}`] = `/${language}/${item.slug}/`;
    IDENTITY_GUIDE_LANDINGS.push({
      key: `${language}-${topic}`,
      language,
      topic,
      slug: item.slug,
      meta: { title: item.title, description: item.description },
      h1: item.h1,
      intro: item.intro,
      quickFacts: item.facts,
      sections: item.sections.map(([h, p]) => ({ h, p })),
      faqs: item.faqs.map(([q, a]) => ({ q, a })),
      links: buildLinks(language, pack, kind),
      linksTitle: pack.links.title,
      updated: UPDATED,
    });
  }
}

export function identityGuidePath(langCode, identityKey) {
  if (identityKey !== 'gay' && identityKey !== 'lesbian') return null;
  return IDENTITY_GUIDE_PATHS[`${langCode}|${identityKey}`] || null;
}

export function identityGuideMeta(langCode, identityKey) {
  if (identityKey !== 'gay' && identityKey !== 'lesbian') return null;
  const pack = PACKS[langCode];
  if (!pack) return null;
  const item = pack[identityKey];
  return {
    href: `/${langCode}/${item.slug}/`,
    label: identityKey === 'gay' ? pack.links.gayGuide : pack.links.lesbianGuide,
    h1: item.h1,
    description: item.description,
  };
}
