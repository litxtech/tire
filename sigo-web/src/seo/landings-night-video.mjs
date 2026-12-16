// Night video call, camera-optional chat, nearby chat and quick video chat
// landing pages in all 17 languages.

import { NIGHT_VIDEO_A } from './landings-night-video-a.mjs';
import { NIGHT_VIDEO_B } from './landings-night-video-b.mjs';

const COPY = { ...NIGHT_VIDEO_A, ...NIGHT_VIDEO_B };

export const NIGHT_VIDEO_TOPICS = [
  'nightVideoCall',
  'cameraOffChat',
  'nearbyChat',
  'quickVideoChat',
];

const FILL = (text, label, angle) =>
  text.replaceAll('{label}', label).replaceAll('{angle}', angle);

export const NIGHT_VIDEO_LANDINGS = Object.entries(COPY).flatMap(([language, cfg]) =>
  NIGHT_VIDEO_TOPICS.map((topic) => {
    const { slug, label, angle } = cfg.topics[topic];
    return {
      key: `${language}-${topic}`,
      language,
      topic,
      slug,
      updated: '2026-12-16',
      meta: {
        title: FILL(cfg.title, label, angle),
        description: FILL(cfg.desc, label, angle),
      },
      h1: FILL(cfg.h1, label, angle),
      intro: FILL(cfg.intro, label, angle),
      sections: cfg.sections.map(([h, p]) => ({
        h: FILL(h, label, angle),
        p: FILL(p, label, angle),
      })),
      faqs: cfg.faqs.map(([q, a]) => ({
        q: FILL(q, label, angle),
        a: FILL(a, label, angle),
      })),
    };
  }),
);

export function nightVideoPath(language, topic) {
  const cfg = COPY[language] || COPY.en;
  const entry = cfg.topics[topic] || COPY.en.topics[topic];
  return `/${language}/${entry.slug}/`;
}
