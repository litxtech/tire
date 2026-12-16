// Shared factory for the ten-topic world guide expansion across the ten
// world-language editions. Every article follows the same 18+, consent,
// privacy, optional-coins and optional-VIP rules as the rest of the blog.
export function worldGuide(language, topic, slug, title, description, h1, intro, sections, tips) {
  return {
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    date: '2026-12-15',
    updated: '2026-12-15',
    title,
    description,
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    tips,
  };
}
