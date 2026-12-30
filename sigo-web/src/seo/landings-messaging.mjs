import { PRIVACY_AR } from './privacy-copy-ar.mjs';
// Messaging app, social media alternatives and privacy/security pages (English only).
// Sigo is positioned as private chat with optional video calls, not as a
// messaging super-app or social network. These pages compare Sigo to major
// messaging and social platforms, plus cover privacy and security topics.

const MESSAGING_ALTS = [
  {
    key: 'WhatsApp',
    slug: 'whatsapp-alternative',
    topic: 'whatsappAlt',
    what: 'WhatsApp is a messaging app focused on text, voice and video calls with contacts, group chats and public status updates.',
    differ: 'Sigo is not a contact-based messaging app. You discover new people by approximate distance, send private messages and move to video calls only from an existing chat when both adults agree. There is no public status, stories or group chat focus.',
  },
  {
    key: 'Telegram',
    slug: 'telegram-alternative',
    topic: 'telegramAlt',
    what: 'Telegram is a messaging app with large group chats, public channels, bots and public status updates.',
    differ: 'Sigo does not have large group chats, public channels or bots. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both adults agree. There is no channel focus.',
  },
  {
    key: 'Signal',
    slug: 'signal-alternative',
    topic: 'signalAlt',
    what: 'Signal is a privacy-focused messaging app with end-to-end encryption for text, voice and video calls with contacts.',
    differ: 'Sigo is not a contact-based messaging app. You discover new people by approximate distance, send private messages and optionally move to video calls from an existing chat. Sigo is for adults aged 18 and over, with a focus on private conversation rather than encrypted contact messaging.',
  },
  {
    key: 'Messenger',
    slug: 'messenger-alternative',
    topic: 'messengerAlt',
    what: 'Facebook Messenger is a messaging app tied to Facebook accounts, with group chats, public stories and video calls with contacts.',
    differ: 'Sigo is not tied to a Facebook account and does not have group chats or public stories. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both adults agree.',
  },
  {
    key: 'Line',
    slug: 'line-alternative',
    topic: 'lineAlt',
    what: 'Line is a messaging super-app with chat, payments, mini-programs, public timelines and stickers, popular in Asia.',
    differ: 'Sigo is not a super-app and has no payments and no mini-programs. You discover profiles by approximate distance, send private messages and optionally move to video calls from an existing chat. There is no payment focus.',
  },
  {
    key: 'WeChat',
    slug: 'wechat-alternative',
    topic: 'wechatAlt',
    what: 'WeChat is a messaging super-app with chat, payments, mini-programs, public moments and services, popular in China.',
    differ: 'Sigo is not a super-app and has no payments and no mini-programs. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both adults agree. There is no payment focus.',
  },
];

const SOCIAL_ALTS = [
  {
    key: 'Instagram',
    slug: 'instagram-alternative',
    topic: 'instagramAlt',
    what: 'Instagram is a social network focused on public photo and video posts, stories, reels and following public accounts.',
    differ: 'Sigo is conversation-first, with an optional feed and stories and no endless reel scroll. You discover profiles by approximate distance, send private messages and move to video calls only from an existing chat when both adults agree. There is no public posting or following.',
  },
  {
    key: 'Snapchat',
    slug: 'snapchat-alternative',
    topic: 'snapchatAlt',
    what: 'Snapchat is a social app focused on disappearing messages, public stories, snaps and a public spotlight feed.',
    differ: 'Sigo does not have disappearing messages, public stories or a spotlight feed. You discover profiles by approximate distance, send private messages and start video calls only from an existing chat when both adults agree. Messages do not disappear.',
  },
  {
    key: 'TikTok',
    slug: 'tiktok-alternative',
    topic: 'tiktokAlt',
    what: 'TikTok is a short-video social platform with a public for-you feed, live streams and public comments.',
    differ: 'Sigo is chat-first, with an optional feed and live rooms you join on purpose. You discover profiles by approximate distance, send private messages and move to video calls only from an existing chat when both adults agree. There is no public content or algorithm-driven feed.',
  },
];

const PRIVACY_PAGES = [
  {
    slug: 'sigo-privacy-controls',
    topic: 'privacyControls',
    h1: 'Sigo privacy controls: who sees you and what data you share.',
    intro: 'Sigo gives you control over who can see your profile and what data you share. You can adjust discoverability, block specific people and delete your account at any time, with no public posts that expose your activity to strangers.',
    sections: [
      {
        h: 'Control who can discover your profile',
        p: 'Sigo shows your profile to other adults by approximate distance, not by exact location. You can adjust your discoverability settings or hide your profile from specific people. There are no public posts that expose your activity to strangers.',
      },
      {
        h: 'Block and report at any time',
        p: 'You can block any user at any time, which stops them from seeing your profile, messaging you or calling you. You can also report users who break the rules. Sigo is for adults aged 18 and over, and accounts that break this rule are removed.',
      },
      {
        h: 'Delete your account',
        p: 'You can delete your Sigo account at any time from the app settings. Account deletion removes your profile and data, subject to legal retention requirements. You can also contact support for help with account deletion.',
      },
      {
        h: 'A feed you choose to use',
        p: 'Sigo is conversation-first: posting to the feed and adding stories is optional, and you decide who sees what. Your conversations are private and stay between the people in the chat. There is no public activity log that exposes what you do in the app.',
      },
    ],
    faqs: [
      {
        q: 'Can I hide my profile from specific people?',
        a: 'Yes. You can block specific users, which stops them from seeing your profile, messaging you or calling you. You can also adjust your discoverability settings.',
      },
      {
        q: 'Does Sigo have a public feed?',
        a: 'Yes, but posting is optional and Sigo is built around private chat. Stories exist too. Your conversations are private and stay between the people in the chat.',
      },
      {
        q: 'How do I delete my Sigo account?',
        a: 'You can delete your account at any time from the app settings. Account deletion removes your profile and data, subject to legal retention requirements.',
      },
      {
        q: 'Is my location shared on Sigo?',
        a: 'Sigo shows your profile by approximate distance, not exact location. You control your discoverability settings and can hide from specific people.',
      },
    ],
  },
  {
    slug: 'sigo-refund-policy',
    topic: 'refundPolicy',
    updated: '2026-12-18',
    h1: 'Sigo refund policy: how refunds work for coins and VIP.',
    intro: 'In-app Sigo payments are handled through your App Store or Google Play account, so store refunds follow the store\'s refund policy and applicable law. Coins bought on sigochat.com can be paid by card, bank transfer or other methods shown at checkout through a bank or licensed payment institution, and those refunds go back through the same bank or payment institution. Unspent coin purchases can also be cancelled within 24 hours under Sigo\'s Cancellation & Refund Policy. This page explains both processes and what to expect.',
    sections: [
      {
        h: 'The 24-hour rule for unspent coins',
        p: 'If you bought coins and not a single coin from that purchase has been used, you can cancel the purchase and request a refund within 24 hours of the purchase date, counted from when the App Store or Google Play — or, for a web payment, the bank or payment institution — confirms the payment to your account. Once any coin from a purchase is spent — on a virtual gift to another user, a voice or video call, a frame, a private photo unlock or any other feature — that purchase is final and cannot be refunded, because the recipient or creator has already received real value. The full terms are in the Cancellation & Refund Policy.',
      },
      {
        h: 'How coin refunds work',
        p: 'Coin purchases made inside the Sigo app are processed by the App Store or Google Play. Refunds for those purchases follow the store\'s refund policy and applicable law, so request them through Apple or Google with your receipt; approved refunds go back to your original payment method through the same store. Coins can also be bought on sigochat.com by card, bank transfer, e-wallet or local payment methods shown at checkout, collected by a bank or licensed payment institution acting for Sigo. If those coins are unspent and the refund is approved, Sigo initiates it within 2 business days through the same bank or payment institution to the original card, bank account or e-wallet — usually 5–10 business days for cards and up to 14 business days for bank transfers. In both cases the refunded coins are removed from your wallet together with any bonus coins credited for that purchase.',
      },
      {
        h: 'How VIP refunds work',
        p: 'VIP subscription payments are handled through your App Store or Google Play account. Refunds follow the store\'s refund policy and applicable law, so request them through Apple or Google with your receipt. Cancellation stops future renewals but does not automatically create a refund.',
      },
      {
        h: 'What happens after a refund and with chargebacks',
        p: 'If a coin purchase is refunded, the coins are removed from your wallet. If a VIP subscription is refunded, your VIP benefits may be revoked. Unused promotional bonus coins may also be reversed on refund or abuse. Coins that are not refunded stay in your wallet while your account is active. If you file a chargeback with your bank or card issuer while coins are in dispute, they may be held temporarily, and value already delivered to other users through gifts or calls may be recovered where the law allows. Contact support@litxtech.com first — most payment problems are resolved faster.',
      },
      {
        h: 'Contacting support',
        p: 'If you have questions about refunds or billing, contact Sigo support at support@litxtech.com from the email linked to your account, or from the app. Support replies within 2 business days and can help explain the process and handle refund requests for web purchases, but cannot issue store refunds or override store refund decisions.',
      },
    ],
    linksTitle: 'Refund and coin pages',
    links: [
      { href: '/en/cancellation-refund-policy/', label: 'Cancellation & Refund Policy' },
      { href: '/en/sigo-coins/', label: 'Sigo coins' },
      { href: '/en/sigo-vip-cancel-refund/', label: 'Cancel or refund VIP' },
      { href: '/contact', label: 'Contact support' },
    ],
    faqs: [
      {
        q: 'Can Sigo issue refunds directly?',
        a: 'It depends on where you paid. Purchases made inside the Sigo app are handled through your App Store or Google Play account, so store refunds must be requested through Apple or Google and Sigo cannot issue them directly. Coins bought on sigochat.com are paid through a bank or licensed payment institution, and Sigo can approve an unspent-coin refund and send it back through that same bank or payment institution.',
      },
      {
        q: 'Can I get a refund for coins I have already spent?',
        a: 'No. Once any coin from a purchase is used — for a gift, a call or another feature — the purchase is final and cannot be refunded. Unspent coins from that purchase can be refunded within 24 hours of the purchase date.',
      },
      {
        q: 'What happens to my coins after a refund?',
        a: 'If a coin purchase is refunded, the coins are removed from your wallet. Unused promotional bonus coins may also be reversed on refund or abuse.',
      },
      {
        q: 'Does cancelling VIP give me a refund?',
        a: 'Cancellation stops future renewals and takes effect at the end of the current period. It does not automatically create a refund. Refunds follow the store\'s refund policy and applicable law.',
      },
      {
        q: 'How do I request a refund?',
        a: 'For unspent coins, email support@litxtech.com from the address linked to your account with your store receipt or order number — or, for a web purchase, your order number and the payment confirmation from your bank or payment institution — and do not use the coins while the request is open. Approved refunds go back through your App Store or Google Play account under the store\'s refund policy, or through the same bank or payment institution for web payments.',
      },
    ],
  },
  {
    slug: 'sigo-age-verification',
    topic: 'ageVerification',
    h1: 'Sigo age verification: 18+ only and how we enforce it.',
    intro: 'Sigo is for adults aged 18 and over. Age confirmation is required at sign-up, and accounts that break this rule are removed. This page explains how age verification works and what happens if we find an underage account.',
    sections: [
      {
        h: 'Age confirmation at sign-up',
        p: 'When you sign up for Sigo, you must confirm that you are 18 years of age or older. This is a legal requirement, and Sigo does not allow underage users on the platform.',
      },
      {
        h: 'How we enforce the 18+ rule',
        p: 'Sigo reviews reports of underage users and removes accounts that break the age rule. If we find evidence that a user is under 18, the account is deleted and the user is banned from creating new accounts.',
      },
      {
        h: 'What to do if you see an underage user',
        p: 'If you believe a Sigo user is under 18, you can report their profile from the app. Reports are reviewed by the Sigo safety team, and underage accounts are removed. You can also contact support directly for urgent cases.',
      },
      {
        h: 'Why Sigo is 18+ only',
        p: 'Sigo is a social chat app for adults, with private messaging and optional video calls. The 18+ rule protects minors and ensures that all users are legally able to consent to the app\'s features and interactions.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo for people under 18?',
        a: 'No. Sigo is for adults aged 18 and over. Age confirmation is required at sign-up, and accounts that break this rule are removed.',
      },
      {
        q: 'How do I report an underage user?',
        a: 'You can report a user\'s profile from the app, and the Sigo safety team will review the report. You can also contact support directly for urgent cases.',
      },
      {
        q: 'What happens if Sigo finds an underage account?',
        a: 'The account is deleted and the user is banned from creating new accounts. Sigo takes the 18+ rule seriously to protect minors.',
      },
      {
        q: 'Why is Sigo 18+ only?',
        a: 'Sigo is a social chat app for adults, with private messaging and optional video calls. The 18+ rule protects minors and ensures all users can legally consent to the app\'s features.',
      },
    ],
  },
];

function buildMessagingAlt(alt) {
  return {
    key: `en-${alt.topic}`,
    language: 'en',
    topic: alt.topic,
    slug: alt.slug,
    updated: '2026-12-17',
    meta: {
      title: `${alt.key} Alternative — Private Chat on Sigo (18+)`,
      description: `Looking for a ${alt.key} alternative? Sigo is a private chat app with optional video calls, and one-to-one chat comes before group rooms. 18+ only.`,
    },
    h1: `${alt.key} alternative: private chat and optional video calls on Sigo.`,
    intro: `${alt.what} ${alt.differ} Sigo is a communication-first social chat app for adults aged 18 and over, not a messaging super-app.`,
    sections: [
      {
        h: `What ${alt.key} does`,
        p: alt.what,
      },
      {
        h: 'How Sigo is different',
        p: `${alt.differ} Sigo is for adults aged 18 and over, and there is no random camera roulette.`,
      },
      {
        h: 'Private messaging with an optional feed',
        p: 'On Sigo, you discover profiles by approximate distance and interests, send a private message and move to a video call only from an existing chat when both adults agree. Stories and group rooms are optional, and the focus stays on one-to-one chat.',
      },
      {
        h: 'Video calls that stay optional',
        p: 'Video and voice calls on Sigo start only from an existing private chat, and both adults must agree to connect. If a call uses coins, the per-minute rate is shown before you connect, and only connected time is charged. You can keep the camera off, stay in text or end the call at any time.',
      },
      {
        h: 'Sigo is not affiliated with ' + alt.key,
        p: `Sigo is an independent app and is not affiliated with, endorsed by or connected to ${alt.key} in any way. ${alt.key} is a trademark of its respective owner. This page compares features based on publicly available information.`,
      },
    ],
    faqs: [
      {
        q: `Is Sigo a ${alt.key} alternative?`,
        a: `Sigo is a communication-first social chat app, not a messaging app like ${alt.key}. You can use Sigo for private messaging and optional video calls, but it does not have group chats, public channels or a contact-based messaging focus.`,
      },
      {
        q: `Is Sigo affiliated with ${alt.key}?`,
        a: `No. Sigo is an independent app and is not affiliated with, endorsed by or connected to ${alt.key} in any way.`,
      },
      {
        q: 'Does Sigo have group chats?',
        a: 'No. Sigo does not have group chats, public channels or a contact-based messaging focus. You discover profiles by approximate distance and send private messages.',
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

function buildSocialAlt(alt) {
  return {
    key: `en-${alt.topic}`,
    language: 'en',
    topic: alt.topic,
    slug: alt.slug,
    updated: '2026-12-17',
    meta: {
      title: `${alt.key} Alternative — Private Chat on Sigo (18+)`,
      description: `Looking for a ${alt.key} alternative? Sigo is a private chat app with optional video calls, no automatic stories. 18+ only.`,
    },
    h1: `${alt.key} alternative: private chat and optional video calls on Sigo.`,
    intro: `${alt.what} ${alt.differ} Sigo is a communication-first social chat app for adults aged 18 and over, not a social network.`,
    sections: [
      {
        h: `What ${alt.key} does`,
        p: alt.what,
      },
      {
        h: 'How Sigo is different',
        p: `${alt.differ} Sigo is for adults aged 18 and over, and there is no random camera roulette.`,
      },
      {
        h: 'Private messaging with an optional feed',
        p: 'On Sigo, you discover profiles by approximate distance and interests, send a private message and move to a video call only from an existing chat when both adults agree. Stories exist but are optional, and there is no endless reel scroll.',
      },
      {
        h: 'Video calls that stay optional',
        p: 'Video and voice calls on Sigo start only from an existing private chat, and both adults must agree to connect. If a call uses coins, the per-minute rate is shown before you connect, and only connected time is charged. You can keep the camera off, stay in text or end the call at any time.',
      },
      {
        h: 'Sigo is not affiliated with ' + alt.key,
        p: `Sigo is an independent app and is not affiliated with, endorsed by or connected to ${alt.key} in any way. ${alt.key} is a trademark of its respective owner. This page compares features based on publicly available information.`,
      },
    ],
    faqs: [
      {
        q: `Is Sigo a ${alt.key} alternative?`,
        a: `Sigo is a communication-first social chat app, not a social network like ${alt.key}. You can use Sigo for private messaging and optional video calls, but the feed and stories there stay optional rather than the main event.`,
      },
      {
        q: `Is Sigo affiliated with ${alt.key}?`,
        a: `No. Sigo is an independent app and is not affiliated with, endorsed by or connected to ${alt.key} in any way.`,
      },
      {
        q: 'Does Sigo have a public feed?',
        a: 'Yes, but posting is optional and Sigo is built around private chat. Stories exist too. You discover profiles by approximate distance and send private messages.',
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

/**
 * Arapça sürüm aynı konunun ikinci dilidir: kopya privacy-copy-ar.mjs içinde,
 * bağlantılar da Arapça hedeflere gider (İngilizce sayfa kümesine dokunulmaz).
 */
const PRIVACY_AR_LINKS = {
  privacyControls: [
    { href: '/ar/hal-sigo-amin/', label: 'هل Sigo آمن؟' },
    { href: '/ar/markaz-al-aman/', label: 'مركز السلامة' },
    { href: '/ar/sigo-tawakkud-min-al-uumr/', label: 'التحقق من العمر' },
    { href: '/legal/privacy', label: 'سياسة الخصوصية' },
  ],
  ageVerification: [
    { href: '/ar/markaz-al-aman/', label: 'مركز السلامة' },
    { href: '/ar/sigo-settingat-al-khususia/', label: 'إعدادات الخصوصية' },
    { href: '/ar/limadha-sigo/', label: 'لماذا Sigo؟' },
    { href: '/legal/child-safety', label: 'سلامة الأطفال' },
  ],
};

function buildPrivacyPage(page, language = 'en') {
  const copy = language === 'en' ? page : { ...page, ...PRIVACY_AR[page.topic] };
  const arabic = language === 'ar';
  return {
    key: `${language}-${page.topic}`,
    language,
    topic: page.topic,
    slug: copy.slug,
    updated: arabic ? '2026-12-26' : '2026-12-17',
    meta: {
      title: copy.title || copy.h1.replace(/\.$/, '') + ' — Sigo (18+)',
      description: copy.desc || copy.intro.slice(0, 180),
    },
    h1: copy.h1,
    intro: copy.intro,
    sections: copy.sections,
    faqs: copy.faqs,
    linksTitle: arabic ? 'أدلة Sigo أخرى' : 'More Sigo guides',
    links: arabic ? PRIVACY_AR_LINKS[page.topic] : [
      { href: '/en/why-sigo/', label: 'Why Sigo' },
      { href: '/en/is-sigo-safe/', label: 'Is Sigo safe?' },
      { href: '/en/safety-center/', label: 'Safety centre' },
      { href: '/legal/privacy', label: 'Privacy policy' },
    ],
  };
}

export const MESSAGING_ALT_LANDINGS = MESSAGING_ALTS.map(buildMessagingAlt);
export const SOCIAL_ALT_LANDINGS = SOCIAL_ALTS.map(buildSocialAlt);
export const PRIVACY_LANDINGS = [
  ...PRIVACY_PAGES.map((page) => buildPrivacyPage(page)),
  ...PRIVACY_PAGES.filter((page) => PRIVACY_AR[page.topic]).map((page) => buildPrivacyPage(page, 'ar')),
];

export const MESSAGING_ALT_TOPICS = MESSAGING_ALT_LANDINGS.map((page) => page.topic);
export const SOCIAL_ALT_TOPICS = SOCIAL_ALT_LANDINGS.map((page) => page.topic);
export const PRIVACY_TOPICS = [...new Set(PRIVACY_LANDINGS.map((page) => page.topic))];
