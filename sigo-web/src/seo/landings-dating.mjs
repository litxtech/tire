// Dating app alternatives and relationship-focused pages (English only).
// Sigo is positioned as communication-first with video calling optional,
// not as a dating app. These pages compare Sigo to major dating platforms
// and cover relationship scenarios where Sigo's private chat approach
// might fit better than swipe-based matching.

const COMPETITORS = [
  {
    key: 'Tinder',
    slug: 'tinder-alternative',
    topic: 'tinderAlt',
    what: 'Tinder is a swipe-based dating app focused on quick matching and romantic connections, with public profiles and a matching algorithm.',
    differ: 'Sigo is not built around swipe matching: discovery is profile-first and the feed is optional. You discover profiles by approximate distance, send a private message and move to a video call only when both people agree. There is no matching algorithm deciding who you see.',
  },
  {
    key: 'Bumble',
    slug: 'bumble-alternative',
    topic: 'bumbleAlt',
    what: 'Bumble is a dating and networking app where women message first, with swipe-based matching and public profiles.',
    differ: 'Sigo does not require anyone to message first and does not use swipe matching. You browse profiles by approximate distance, send a private message and start a video call only from an existing chat when both adults agree. There is no matching algorithm.',
  },
  {
    key: 'Hinge',
    slug: 'hinge-alternative',
    topic: 'hingeAlt',
    what: 'Hinge is a dating app designed to be deleted, with prompts and swipe-based matching focused on serious relationships.',
    differ: 'Sigo is not designed for dating or relationships. It is a communication-first social chat app where you discover profiles by approximate distance, send private messages and optionally move to video calls from an existing chat. There is no swipe matching or relationship focus.',
  },
  {
    key: 'OKCupid',
    slug: 'okcupid-alternative',
    topic: 'okcupidAlt',
    what: 'OKCupid is a dating app with detailed questionnaires and swipe-based matching, focusing on compatibility scores.',
    differ: 'Sigo does not use questionnaires, compatibility scores or swipe matching. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both people agree. There is no matching algorithm.',
  },
  {
    key: 'Match',
    slug: 'match-alternative',
    topic: 'matchAlt',
    what: 'Match is a traditional dating site with detailed profiles, search filters and paid subscriptions for romantic matching.',
    differ: 'Sigo is not a dating site and does not focus on romantic matching. You discover profiles by approximate distance, send private messages and optionally move to video calls from an existing chat. There is no paid subscription required for basic use.',
  },
  {
    key: 'Plenty of Fish',
    slug: 'plenty-of-fish-alternative',
    topic: 'pofAlt',
    what: 'Plenty of Fish (POF) is a dating site with free messaging, detailed profiles and paid features for romantic connections.',
    differ: 'Sigo is not a dating site. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both adults agree. There is no focus on romantic matching or paid messaging features.',
  },
  {
    key: 'Lovoo',
    slug: 'lovoo-alternative',
    topic: 'lovooAlt',
    what: 'Lovoo is a dating and live-streaming app with swipe matching, live streams and a focus on casual dating.',
    differ: 'Sigo is not a swipe app, and live rooms are optional rather than the main event. You discover profiles by approximate distance, send private messages and move to video calls only from an existing chat when both people agree. There is no casual dating focus.',
  },
  {
    key: 'Badoo',
    slug: 'badoo-alternative',
    topic: 'badooAlt',
    what: 'Badoo is a dating and social discovery app with swipe matching, public profiles and a focus on meeting new people.',
    differ: 'Sigo is communication-first, not dating-first. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both adults agree. There is no swipe matching, and the feed is optional.',
  },
];

const RELATIONSHIP_PAGES = [
  {
    slug: 'sigo-for-long-distance-relationships',
    topic: 'longDistanceRelationship',
    h1: 'Sigo for long-distance relationships: private chat and optional video calls.',
    intro: 'Long-distance relationships need reliable private messaging and video calls that work across time zones. Sigo is a communication-first app where you can keep a private conversation going and move to video calls only when both people agree, with an optional feed and no swipe matching getting in the way.',
    sections: [
      {
        h: 'Private chat that stays between you two',
        p: 'Sigo conversations are private and stay between the people in the chat. There are no automatic stories, and no one else can see your messages. Written chat translation is available for messages, so language barriers are easier to work around, though the original text stays visible and spoken audio on voice notes and calls is not auto-translated.',
      },
      {
        h: 'Video calls from an existing chat',
        p: 'Video and voice calls on Sigo start only from an existing private chat, and both adults must agree to connect. If a call uses coins, the per-minute rate is shown before you connect, and only connected time is charged. You can keep the camera off, stay in text or end the call at any time.',
      },
      {
        h: 'No matching algorithm deciding who you see',
        p: 'Sigo does not use swipe matching or a matching algorithm. You discover profiles by approximate distance and interests, not by random roulette or a feed. That means you control who you message and when, without an algorithm deciding your matches.',
      },
      {
        h: 'What Sigo is not',
        p: 'Sigo is not a dating app and does not guarantee matches, relationships or replies. It is a communication-first social chat app for adults aged 18 and over. If you are looking for a dedicated dating platform with swipe matching and relationship focus, Sigo may not be the right fit.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo good for long-distance relationships?',
        a: 'Sigo can work for long-distance communication with private messaging and optional video calls from an existing chat. However, Sigo is not a dating app and does not guarantee matches or relationships.',
      },
      {
        q: 'Are video calls free on Sigo?',
        a: 'Downloading Sigo, browsing profiles and sending private messages are free. If a video call uses coins, the per-minute rate is shown before you connect, and only connected time is charged. Calls are optional and start only when both adults agree.',
      },
      {
        q: 'Does Sigo translate video calls?',
        a: 'No. In-chat translation works on written messages and keeps the original visible. Spoken audio on voice notes and calls is not auto-translated, and photos are not translated.',
      },
      {
        q: 'Can I use Sigo without paying?',
        a: 'Yes. Downloading Sigo, browsing profiles and sending private messages are free. Optional coins are used for virtual gifts and extras, and an optional VIP subscription unlocks extra features where available.',
      },
    ],
  },
  {
    slug: 'sigo-for-couples',
    topic: 'couplesChat',
    h1: 'Sigo for couples: private chat and video calls with an optional feed.',
    intro: 'Couples who want a private space to chat and video call with an optional feed and no swipe matching can use Sigo. Conversations stay between the people in the chat, and video calls start only from an existing private chat when both adults agree.',
    sections: [
      {
        h: 'Private conversations, feed optional',
        p: 'Sigo is conversation-first: posting to the feed and adding stories is optional, and you decide who sees what. Your conversations are private and stay between the people in the chat. Written chat translation is available for messages, though the original text stays visible and spoken audio on voice notes and calls is not auto-translated.',
      },
      {
        h: 'Video calls from an existing chat',
        p: 'Video and voice calls on Sigo start only from an existing private chat, and both adults must agree to connect. If a call uses coins, the per-minute rate is shown before you connect, and only connected time is charged. You can keep the camera off, stay in text or end the call at any time.',
      },
      {
        h: 'No swipe matching or public profiles',
        p: 'Sigo is not a dating app and does not use swipe matching. You discover profiles by approximate distance and interests, but there is no public profile browsing or matching algorithm. That means your conversations stay private and focused on the people you choose to message.',
      },
      {
        h: 'What Sigo is not',
        p: 'Sigo is not a couples app, a dating app or a relationship platform. It is a communication-first social chat app for adults aged 18 and over. If you are looking for a dedicated couples app with relationship tools, Sigo may not be the right fit.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo a couples app?',
        a: 'No. Sigo is a communication-first social chat app for adults, not a couples or dating app. You can use it for private messaging and optional video calls, but it does not have relationship tools or features designed for couples.',
      },
      {
        q: 'Are Sigo conversations private?',
        a: 'Yes. Sigo conversations are private and stay between the people in the chat. Nothing appears in a feed unless you publish it: chats stay between the people in the conversation.',
      },
      {
        q: 'How do video calls work on Sigo?',
        a: 'Video and voice calls start only from an existing private chat, and both adults must agree to connect. If a call uses coins, the per-minute rate is shown before you connect, and only connected time is charged.',
      },
      {
        q: 'Can I use Sigo for free?',
        a: 'Yes. Downloading Sigo, browsing profiles and sending private messages are free. Optional coins are used for virtual gifts and extras, and an optional VIP subscription unlocks extra features where available.',
      },
    ],
  },
];

function buildCompetitorPage(comp) {
  return {
    key: `en-${comp.topic}`,
    language: 'en',
    topic: comp.topic,
    slug: comp.slug,
    updated: '2026-12-17',
    meta: {
      title: `${comp.key} Alternative — Private Chat on Sigo (18+)`,
      description: `Looking for a ${comp.key} alternative? Sigo is a communication-first app with private messaging, optional video calls and no swipe matching. 18+ only.`,
    },
    h1: `${comp.key} alternative: private chat and optional video calls on Sigo.`,
    intro: `${comp.what} ${comp.differ} Sigo is a communication-first social chat app for adults aged 18 and over, not a dating platform.`,
    sections: [
      {
        h: `What ${comp.key} does`,
        p: comp.what,
      },
      {
        h: 'How Sigo is different',
        p: `${comp.differ} Sigo is for adults aged 18 and over, and there is no random camera roulette.`,
      },
      {
        h: 'Private messaging without a matching algorithm',
        p: 'On Sigo, you discover profiles by approximate distance and interests, send a private message and move to a video call only from an existing chat when both adults agree. There is no swipe matching and no matching algorithm deciding who you see.',
      },
      {
        h: 'Video calls that stay optional',
        p: 'Video and voice calls on Sigo start only from an existing private chat, and both adults must agree to connect. If a call uses coins, the per-minute rate is shown before you connect, and only connected time is charged. You can keep the camera off, stay in text or end the call at any time.',
      },
      {
        h: 'Sigo is not affiliated with ' + comp.key,
        p: `Sigo is an independent app and is not affiliated with, endorsed by or connected to ${comp.key} in any way. ${comp.key} is a trademark of its respective owner. This page compares features based on publicly available information.`,
      },
    ],
    faqs: [
      {
        q: `Is Sigo a ${comp.key} alternative?`,
        a: `Sigo is a communication-first social chat app, not a dating app like ${comp.key}. You can use Sigo for private messaging and optional video calls, but it does not have swipe matching or a dating focus.`,
      },
      {
        q: `Is Sigo affiliated with ${comp.key}?`,
        a: `No. Sigo is an independent app and is not affiliated with, endorsed by or connected to ${comp.key} in any way.`,
      },
      {
        q: 'Does Sigo have swipe matching?',
        a: 'No. Sigo does not use swipe matching or a matching algorithm. You discover profiles by approximate distance and interests, send private messages and start video calls only from an existing chat when both adults agree.',
      },
      {
        q: 'Is Sigo free?',
        a: 'Yes. Downloading Sigo, browsing profiles and sending private messages are free. Optional coins are used for virtual gifts and extras, and an optional VIP subscription unlocks extra features where available.',
      },
    ],
    linksTitle: 'More Sigo guides',
    links: [
      { href: '/en/why-sigo/', label: 'Why Sigo' },
      { href: '/en/is-sigo-safe/', label: 'Is Sigo safe?' },
      { href: '/en/is-sigo-free/', label: 'Is Sigo free?' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  };
}

function buildRelationshipPage(page) {
  return {
    key: `en-${page.topic}`,
    language: 'en',
    topic: page.topic,
    slug: page.slug,
    updated: '2026-12-17',
    meta: {
      title: page.topic === 'longDistanceRelationship'
        ? 'Sigo for Long-Distance Chat — Private Messaging (18+)'
        : 'Sigo for Couples — Private Chat and Calls (18+)',
      description: page.intro.slice(0, 180),
    },
    h1: page.h1,
    intro: page.intro,
    sections: page.sections,
    faqs: page.faqs,
    linksTitle: 'More Sigo guides',
    links: [
      { href: '/en/why-sigo/', label: 'Why Sigo' },
      { href: '/en/is-sigo-safe/', label: 'Is Sigo safe?' },
      { href: '/en/is-sigo-free/', label: 'Is Sigo free?' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  };
}

export const DATING_ALT_LANDINGS = COMPETITORS.map(buildCompetitorPage);
export const RELATIONSHIP_LANDINGS = RELATIONSHIP_PAGES.map(buildRelationshipPage);

export const DATING_ALT_TOPICS = DATING_ALT_LANDINGS.map((page) => page.topic);
export const RELATIONSHIP_TOPICS = RELATIONSHIP_LANDINGS.map((page) => page.topic);
