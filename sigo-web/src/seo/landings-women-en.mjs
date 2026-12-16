// Women-first safety pages for the Philippines (English). Each city page is
// written separately with local references instead of being generated from a
// shared paragraph. No earnings promises, no match guarantees, no unsafe
// advice: only the privacy and safety controls the app actually has.

const UPDATED = '2026-12-16';

const LEGAL_LINKS = [
  { href: '/legal/child-safety', label: 'Safety and minors' },
  { href: '/legal/delete-account', label: 'Delete my account' },
  { href: '/legal/privacy', label: 'Privacy policy' },
  { href: '/app/', label: 'Open Sigo on the web' },
];

const GUIDE_LINKS = [
  { href: '/en/safe-online-chat-for-women-philippines/', label: 'Safe online chat guide' },
  { href: '/en/make-friends-without-a-public-feed/', label: 'Friends without a public feed' },
];

const HUB_LINK = { href: '/en/philippines-safe-chat-for-women/', label: 'Women in the Philippines' };

const CITY_LINKS = [
  { href: '/en/manila-safe-chat-for-women/', label: 'Manila' },
  { href: '/en/quezon-city-safe-chat-for-women/', label: 'Quezon City' },
  { href: '/en/cebu-safe-chat-for-women/', label: 'Cebu' },
  { href: '/en/davao-safe-chat-for-women/', label: 'Davao' },
  { href: '/en/iloilo-safe-chat-for-women/', label: 'Iloilo' },
];

function linksFor(selfPath) {
  return [HUB_LINK, ...GUIDE_LINKS, ...CITY_LINKS, ...LEGAL_LINKS].filter(
    (item) => item.href !== selfPath,
  );
}

const COMMON_FAQS = [
  [
    'Is Sigo only for adults?',
    'Yes. Sigo is exclusively for people aged 18 and over. Age is confirmed when the account is created, and accounts that do not meet this requirement are removed.',
  ],
  [
    'Is there a public feed or follower count?',
    'No. Sigo does not have a public timeline or a follower count. Conversations are private and are not published for other people to browse.',
  ],
  [
    'Can I block or report someone?',
    'Yes. You can block a person from their profile or from the chat, and blocking stops contact. You can also send a report to the moderation team if there is harassment, threats or inappropriate content.',
  ],
  [
    'Do I have to take a video call?',
    'No. A call starts from the chat and only when both people want it. You can keep texting, ignore the call or end the conversation without explaining why.',
  ],
];

function cityPage({ topic, slug, city, areas, title, description, h1, intro, scene, privacy, first, faq }) {
  return {
    language: 'en',
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: [
      { h: `Chatting in ${city} without the pressure`, p: scene },
      { h: `Privacy and control in ${city}`, p: privacy },
      { h: `A first message that feels natural in ${city}`, p: first },
    ],
    faqs: [...COMMON_FAQS, faq].map(([q, a]) => ({ q, a })),
    links: linksFor(`/en/${slug}/`),
    linksTitle: 'More cities and safety guides',
    updated: UPDATED,
  };
}

export const WOMEN_EN_LANDINGS = [
  {
    language: 'en',
    topic: 'women-ph',
    slug: 'philippines-safe-chat-for-women',
    meta: {
      title: 'Safe online chat for women in the Philippines — Sigo',
      description:
        'Sigo for women in the Philippines: private chats with adults, no public feed or follower count, approximate distance, blocking and reporting. 18+ only.',
    },
    h1: 'A private chat space for women in the Philippines.',
    intro:
      'Meeting people online should not require putting your life on display. Sigo is an 18+ app built around private conversations: no public feed, no follower race, approximate distance instead of your address, and blocking or reporting whenever a conversation stops feeling right. This page explains how it works in the Philippines and what you control before you send the first message.',
    sections: [
      {
        h: 'No public feed, no popularity contest',
        p: 'There is no public timeline where your messages are shown to an audience and no follower count to grow. You browse nearby profiles, read enough context to decide whether to say hello, and keep the conversation private. If a profile is not for you, you move on without leaving a public trace.',
      },
      {
        h: 'Your location stays approximate',
        p: 'Location is optional. When you enable it, nearby discovery uses an approximate distance and never shows your address or exact coordinates. You can turn it off whenever you like, change your visibility and avoid sharing your barangay, building or daily routine in early messages.',
      },
      {
        h: 'Manila, Quezon City, Cebu, Davao and Iloilo',
        p: 'Each city has a different pace: Manila moves fast, Quezon City has cafes and parks, Cebu mixes coastal evenings with work hours, Davao feels unhurried and Iloilo is laid-back. The city pages explain how to start a conversation without pressure and which local precautions are worth taking.',
      },
      {
        h: 'Calls and meetups are choices, not demands',
        p: 'Video and voice calls start from the chat and only when both people agree. You never have to accept a call or a meetup, and you do not owe anyone an explanation. If someone keeps pushing, makes you uncomfortable or tries to pressure you, you can block and report from the same conversation.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        'Is Sigo free to use in the Philippines?',
        'Downloading Sigo and using the chat is free. Coins are optional and bought inside the app for virtual gifts and extras; an optional VIP subscription is also available. Purchases are handled by the App Store or Google Play.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/en/philippines-safe-chat-for-women/'),
    linksTitle: 'Cities and safety guides',
    updated: UPDATED,
  },

  {
    language: 'en',
    topic: 'women-guide-chat',
    slug: 'safe-online-chat-for-women-philippines',
    meta: {
      title: 'Safe online chat for women in the Philippines — Sigo guide',
      description:
        'A practical guide to chatting safely: private conversations, location privacy, first-message boundaries, blocking, reporting and meeting safely. 18+.',
    },
    h1: 'Safe online chat: what you can actually control.',
    intro:
      'Safety online is not a single setting. It is a mix of choosing a private space, protecting your location, noticing pressure early and knowing how to leave. This guide covers those basics for women chatting in the Philippines. Sigo is for adults 18+ and does not promise friendships or outcomes; it gives you a place to talk with your own boundaries.',
    sections: [
      {
        h: 'Choose a space without a public stage',
        p: 'Prefer apps where conversations are private and a profile is not a public performance. Sigo has no public timeline and no follower count. Your profile appears in discovery according to your settings, and what you say stays in the chat instead of being shown to an audience.',
      },
      {
        h: 'Treat your location as private data',
        p: 'Location is optional and distance is approximate. Do not share your address, building, work schedule or the name of your workplace in early messages. If you send a location inside a chat, that specific location is shared with the conversation, so send one only when you mean to.',
      },
      {
        h: 'A healthy first conversation does not rush you',
        p: 'Someone who respects your boundaries will not insist on photos, a video call or a meetup today. You can reply at your own pace, ignore a call and say it is not the right time. You do not have to justify every decision.',
      },
      {
        h: 'Notice the pressure signs',
        p: 'Be careful with anyone who asks for money, bank details, documents or intimate photos; who makes you feel guilty for not replying; or who threatens you or tries to isolate you. Block, report and tell someone you trust. If there is immediate danger, contact local emergency services.',
      },
      {
        h: 'If you decide to meet someone',
        p: 'Choose a public place, arrive on your own, tell a trusted person where you are going and keep a way to leave. Sigo does not verify everyone\u2019s identity or intentions. The app is for conversation, not an emergency service or a background-check agency.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        'Does Sigo show my exact location?',
        'No. Nearby discovery uses an approximate distance and does not show your address or exact coordinates. You share a specific location only if you choose to send it inside a chat.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/en/safe-online-chat-for-women-philippines/'),
    linksTitle: 'Keep reading',
    updated: UPDATED,
  },

  {
    language: 'en',
    topic: 'women-guide-feed',
    slug: 'make-friends-without-a-public-feed',
    meta: {
      title: 'Make friends without a public feed — Sigo',
      description:
        'How to make friends online without performing for a timeline: private conversations, no follower race, clear boundaries and tools to leave a chat.',
    },
    h1: 'Make friends without performing for a feed.',
    intro:
      'Some apps turn friendship into content: you post, you count likes, you keep an audience entertained. Sigo takes a different approach. There is no public feed and no follower count. You meet adults nearby through private conversations and decide how much to share, at your own pace.',
    sections: [
      {
        h: 'Friendship without an audience',
        p: 'Without a public timeline, there is nothing to perform for. Your profile exists so another person can decide whether to say hello, not so strangers can score you. Conversations stay between the people in them, and you are not competing for visibility against a feed.',
      },
      {
        h: 'Start from something real',
        p: 'Read a profile before messaging. Interests, a short bio and approximate distance give you something specific to respond to. A message about a shared hobby, a local cafe or a honest question works better than a copied opener, and it also helps you notice who is actually listening.',
      },
      {
        h: 'Keep the controls in your hands',
        p: 'Limit who can message you, block or report in a few taps and keep your exact location private. You can end a conversation without an explanation. A friend who respects you will accept a boundary the first time; someone who argues with it is showing you something useful.',
      },
      {
        h: 'Take the friendship offline carefully',
        p: 'If a conversation becomes a real friendship, meet in a public place, tell someone you trust and arrange your own transport. Sigo does not verify identity or intentions and is not an emergency service. Use the app to start a connection, then use your own judgement and local support networks.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        'Can I make friends on Sigo without posting anything?',
        'Yes. Sigo has no public feed, so you do not need to post to be discoverable. Your profile and private messages are enough to start a conversation.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/en/make-friends-without-a-public-feed/'),
    linksTitle: 'Keep reading',
    updated: UPDATED,
  },

  cityPage({
    topic: 'women-ph-manila',
    slug: 'manila-safe-chat-for-women',
    city: 'Manila',
    areas: 'Ermita, Malate and Intramuros',
    title: 'Safe chat for women in Manila — Sigo',
    description:
      'Chat privately with adults in Manila: no public feed, approximate distance and instant blocking. You decide when a call or meetup makes sense. 18+.',
    h1: 'Chatting in Manila without the noise.',
    intro:
      'Manila is fast, crowded and full of plans that change by the hour. Sigo keeps the conversation private: no public feed to keep up with, no follower count and no pressure to turn a chat into a call. You can meet adults nearby and leave a conversation whenever you want.',
    scene:
      'From Ermita to Malate or Intramuros, a chat often starts with food, traffic or a weekend plan. Sigo does not put your messages on a public wall. You can read a profile first, see an approximate distance and decide whether a hello is worth sending. If the conversation does not fit, you move on quietly.',
    privacy:
      'Your exact location is not shared. Nearby discovery uses a rounded distance, and location is optional. If someone asks for your address, your barangay or your commute too early, you can decline, stop replying, block or report. The other person is not told that you blocked them.',
    first:
      'Try something concrete: a food spot you like, a museum or a plan after work. Avoid sharing your exact address or daily route in the first messages. If you meet, choose a public place such as a mall or a busy cafe, and tell a friend where you are going.',
    faq: [
      'How do I chat in Manila without sharing my address?',
      'Keep location off or use only the approximate nearby discovery. Do not send your address, building or daily route in chat. A location message is shared with the conversation only if you choose to send it.',
    ],
  }),

  cityPage({
    topic: 'women-ph-quezon-city',
    slug: 'quezon-city-safe-chat-for-women',
    city: 'Quezon City',
    areas: 'Katipunan, Tomas Morato and Eastwood',
    title: 'Safe chat for women in Quezon City — Sigo',
    description:
      'Private conversations with adults in Quezon City. No public timeline or follower race, approximate distance and blocking when a chat stops feeling right.',
    h1: 'Conversations in Quezon City, on your terms.',
    intro:
      'Quezon City has cafes, parks and long commutes, and Sigo fits the quiet moments in between. Conversations are private, profiles do not compete for followers and you can decide whether a chat stays text or becomes a call.',
    scene:
      'Around Katipunan, Tomas Morato or Eastwood, a first message often starts with coffee, study plans or a place to eat. Sigo gives you enough context to write something real without publishing your life. There is no public feed to maintain, so the conversation can move at the speed you choose.',
    privacy:
      'The app shows an approximate distance, not your address. You can keep location off and still use the chat. If a person pushes for your exact whereabouts or your schedule, you can stop responding, block or report from the profile or the conversation.',
    first:
      'A question about a cafe, a park or a weekend plan works well. Do not share your unit number, dorm, office or class schedule early on. If you decide to meet, pick a busy public place and arrive on your own.',
    faq: [
      'Can I use Sigo without appearing in discovery?',
      'You can control whether you appear in discovery in your profile settings. If you turn visibility off, you can still use conversations you already have, but new people will not find you nearby.',
    ],
  }),

  cityPage({
    topic: 'women-ph-cebu',
    slug: 'cebu-safe-chat-for-women',
    city: 'Cebu',
    areas: 'Lahug, IT Park and Ayala',
    title: 'Safe chat for women in Cebu — Sigo',
    description:
      'Meet adults in Cebu through private chat, with approximate distance, no public follower race and tools to block, report or leave. 18+ only.',
    h1: 'Chatting in Cebu at a comfortable pace.',
    intro:
      'Cebu mixes work, coastal evenings and a relaxed social pace. Sigo keeps your conversations private and gives you control over who can reach you, how much location is shared and when a call is welcome.',
    scene:
      'In Lahug, IT Park or around Ayala, a chat can start with food, a weekend trip or the end of a workday. Sigo has no public timeline where you have to post to be noticed. You browse nearby profiles, send a private message and decide whether to continue.',
    privacy:
      'Your address and exact coordinates are not shown. Nearby discovery rounds the distance, and location is optional. If someone asks where you live or where you work too soon, you can decline and block without an explanation.',
    first:
      'Ask about a local dish, a dive spot or a quiet cafe. Avoid sending your home address or daily route early. If you meet, choose a public place and tell a trusted person the plan.',
    faq: [
      'Do I need to turn on location to chat in Cebu?',
      'No. Location is optional. You can use private messages without it; nearby discovery simply becomes less precise if you keep it off.',
    ],
  }),

  cityPage({
    topic: 'women-ph-davao',
    slug: 'davao-safe-chat-for-women',
    city: 'Davao',
    areas: 'Poblacion, Lanang and Matina',
    title: 'Safe chat for women in Davao — Sigo',
    description:
      'Private chats with adults in Davao, no public feed and no follower count. Keep your location approximate and block or report whenever you need to.',
    h1: 'Conversations in Davao, without the rush.',
    intro:
      'Davao feels unhurried, and Sigo is built for conversations that do not need an audience. There is no public feed to perform on, no follower count to chase and no obligation to move from chat to call.',
    scene:
      'From Poblacion to Lanang or Matina, a first message often begins with food, a park or a weekend plan. Sigo shows nearby profiles without turning them into a popularity contest. You can take your time reading a profile before deciding to say hello.',
    privacy:
      'Nearby discovery uses an approximate distance and never reveals your exact coordinates. Location is optional, and you can limit who messages you. If a conversation becomes uncomfortable, blocking stops contact and reporting sends the details to moderation.',
    first:
      'Try a simple local topic: a meal, a nature spot or a plan for the weekend. Do not share your address, gate code or work schedule in early messages. If you meet someone, choose a public place and keep your own transport.',
    faq: [
      'What happens when I report someone in Davao?',
      'The moderation team reviews the report and may remove content or restrict the account if the rules were broken. A report is not a police complaint and does not guarantee a specific outcome.',
    ],
  }),

  cityPage({
    topic: 'women-ph-iloilo',
    slug: 'iloilo-safe-chat-for-women',
    city: 'Iloilo',
    areas: 'Jaro, Mandurriao and City Proper',
    title: 'Safe chat for women in Iloilo — Sigo',
    description:
      'Chat privately with adults in Iloilo. No public feed or follower race, approximate distance and clear blocking and reporting controls. 18+.',
    h1: 'A calmer way to chat in Iloilo.',
    intro:
      'Iloilo has a laid-back food scene and a social rhythm that does not need to be rushed. Sigo keeps conversations private, shows an approximate distance instead of your address and lets you leave a chat without making it a public event.',
    scene:
      'In Jaro, Mandurriao or the City Proper, a chat often starts with food, family or a plan for the weekend. Sigo does not require you to post anything to be noticed. You can read a profile, start a private message and decide how much of yourself to share.',
    privacy:
      'Your exact location is not displayed. The app rounds distance and lets you turn location off. You can also limit who can message you and block a profile instantly. The other person is not notified when you block them.',
    first:
      'Ask about a local dish, a cafe or a quiet place to walk. Keep your home address and daily routine out of early messages. If you decide to meet, choose a public place and tell someone you trust.',
    faq: [
      'Is Sigo free in Iloilo?',
      'Downloading Sigo and using the chat is free. Coins are optional for virtual gifts and extras, and an optional VIP subscription is available. Purchases go through the App Store or Google Play.',
    ],
  }),
];
