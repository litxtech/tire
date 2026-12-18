// SIGO VIP landing pages in all 17 languages plus three English deep-dive
// pages (VIP vs coins, cancellation/refunds, "is it worth it").
// Every localized fact comes from the app's own i18n dictionaries so the
// public pages mirror the exact terms shown in the mobile app:
// monthly/yearly plans, store pricing, 24-hour renewal rule, store-managed
// cancellation, store refund policy, digital benefits with no cash value,
// creator earnings are separate, and the six VIP benefits.

import { VIP_COPY } from './vip-copy.mjs';
import { LANGUAGES, getLanguage } from './languages/index.mjs';
import { COIN_LANDINGS } from './landings-coins.mjs';
import { HELP_LANDINGS } from './landings-help.mjs';

const FAQ_QUESTIONS = {
  en: [
    'What does SIGO VIP include?',
    'How much does SIGO VIP cost?',
    'How do I cancel SIGO VIP?',
    'Can I get a refund for SIGO VIP?',
    'Is SIGO VIP the same as creator earnings?',
  ],
  tr: [
    'SIGO VIP neleri kapsar?',
    'SIGO VIP ne kadar?',
    'SIGO VIP aboneliğini nasıl iptal ederim?',
    'SIGO VIP için iade alabilir miyim?',
    'SIGO VIP kreatör kazancıyla aynı şey mi?',
  ],
  es: [
    '¿Qué incluye SIGO VIP?',
    '¿Cuánto cuesta SIGO VIP?',
    '¿Cómo cancelo SIGO VIP?',
    '¿Puedo pedir un reembolso de SIGO VIP?',
    '¿SIGO VIP es lo mismo que las ganancias de creadores?',
  ],
  ar: [
    'ماذا يشمل SIGO VIP؟',
    'كم تكلفة SIGO VIP؟',
    'كيف ألغي اشتراك SIGO VIP؟',
    'هل يمكنني استرداد مبلغ SIGO VIP؟',
    'هل SIGO VIP هو نفسه أرباح المبدعين؟',
  ],
  fil: [
    'Ano ang kasama sa SIGO VIP?',
    'Magkano ang SIGO VIP?',
    'Paano i-cancel ang SIGO VIP?',
    'Maaari ba akong mag-refund ng SIGO VIP?',
    'Pareho ba ang SIGO VIP sa kita ng creator?',
  ],
  pt: [
    'O que inclui o SIGO VIP?',
    'Quanto custa o SIGO VIP?',
    'Como cancelo o SIGO VIP?',
    'Posso pedir reembolso do SIGO VIP?',
    'O SIGO VIP é o mesmo que ganhos de criadores?',
  ],
  fr: [
    'Que comprend SIGO VIP ?',
    'Combien coûte SIGO VIP ?',
    'Comment annuler SIGO VIP ?',
    'Puis-je obtenir un remboursement de SIGO VIP ?',
    'SIGO VIP est-il identique aux gains des créateurs ?',
  ],
  de: [
    'Was umfasst SIGO VIP?',
    'Was kostet SIGO VIP?',
    'Wie kündige ich SIGO VIP?',
    'Kann ich SIGO VIP erstatten lassen?',
    'Ist SIGO VIP dasselbe wie Creator-Einnahmen?',
  ],
  ru: [
    'Что входит в SIGO VIP?',
    'Сколько стоит SIGO VIP?',
    'Как отменить SIGO VIP?',
    'Можно ли вернуть деньги за SIGO VIP?',
    'SIGO VIP — это то же самое, что доход авторов?',
  ],
  hi: [
    'SIGO VIP में क्या शामिल है?',
    'SIGO VIP की कीमत कितनी है?',
    'SIGO VIP को कैसे रद्द करें?',
    'क्या SIGO VIP का रिफ़ंड मिल सकता है?',
    'क्या SIGO VIP क्रिएटर कमाई के समान है?',
  ],
  id: [
    'Apa saja yang termasuk dalam SIGO VIP?',
    'Berapa harga SIGO VIP?',
    'Bagaimana cara membatalkan SIGO VIP?',
    'Bisakah saya meminta pengembalian dana SIGO VIP?',
    'Apakah SIGO VIP sama dengan penghasilan kreator?',
  ],
  th: [
    'SIGO VIP มีอะไรบ้าง',
    'SIGO VIP ราคาเท่าไหร่',
    'ยกเลิก SIGO VIP อย่างไร',
    'ขอคืนเงิน SIGO VIP ได้ไหม',
    'SIGO VIP เหมือนรายได้ครีเอเตอร์หรือไม่',
  ],
  ja: [
    'SIGO VIPには何が含まれますか？',
    'SIGO VIPの料金はいくらですか？',
    'SIGO VIPはどうやって解約しますか？',
    'SIGO VIPの返金はできますか？',
    'SIGO VIPはクリエイター収益と同じですか？',
  ],
  ko: [
    'SIGO VIP에는 무엇이 포함되나요?',
    'SIGO VIP 요금은 얼마인가요?',
    'SIGO VIP는 어떻게 해지하나요?',
    'SIGO VIP 환불이 가능한가요?',
    'SIGO VIP는 크리에이터 수익과 같은가요?',
  ],
  zh: [
    'SIGO VIP 包含哪些权益？',
    'SIGO VIP 多少钱？',
    '如何取消 SIGO VIP？',
    'SIGO VIP 可以退款吗？',
    'SIGO VIP 和创作者收益一样吗？',
  ],
  ms: [
    'Apakah yang termasuk dalam SIGO VIP?',
    'Berapakah harga SIGO VIP?',
    'Bagaimana cara membatalkan SIGO VIP?',
    'Bolehkah saya meminta bayaran balik SIGO VIP?',
    'Adakah SIGO VIP sama dengan pendapatan pencipta?',
  ],
  fa: [
    'SIGO VIP شامل چه مواردی است؟',
    'هزینه SIGO VIP چقدر است؟',
    'چگونه اشتراک SIGO VIP را لغو کنم؟',
    'آیا می‌توانم وجه SIGO VIP را بازگردانم؟',
    'آیا SIGO VIP همان درآمد سازندگان است؟',
  ],
};

function endSentence(value) {
  return /[.!?。！？؟]$/.test(value.trim()) ? value.trim() : `${value.trim()}.`;
}

function benefitList(o) {
  const names = ['badge', 'frames', 'filters', 'visibility', 'themes', 'support'];
  return names
    .map((name) => `${o[`vip.benefit.${name}`]} (${o[`vip.benefit.${name}Desc`]})`)
    .join('; ');
}

function localizedDescription(code, o) {
  const base = `${o['vip.heroSubtitle']} ${o['vip.storePriceNote']}`.trim();
  if (code === 'ja' || code === 'ko') {
    return `${base} ${o['vip.policy.subtitle']}`.trim();
  }
  if (code === 'zh') {
    return `${base} ${o['vip.policy.refundBody']}`.trim();
  }
  return base;
}

function relatedLinks(code) {
  const lang = getLanguage(code);
  const links = [];
  const coin = COIN_LANDINGS.find((page) => page.language === code && page.topic === 'coins');
  if (coin) links.push({ href: `/${code}/${coin.slug}/`, label: lang.labels.coins });
  const buy = HELP_LANDINGS.find((page) => page.language === code && page.topic === 'howToBuyCoins');
  if (buy) links.push({ href: `/${code}/${buy.slug}/`, label: buy.h1.replace(/[.。]$/, '') });
  const safety = HELP_LANDINGS.find((page) => page.language === code && page.topic === 'safetyCenter');
  if (safety) links.push({ href: `/${code}/${safety.slug}/`, label: lang.labels.safety });
  if (code === 'en') {
    links.push({ href: '/en/sigo-vip-vs-coins/', label: 'VIP vs coins' });
    links.push({ href: '/en/sigo-vip-cancel-refund/', label: 'Cancel or refund VIP' });
    links.push({ href: '/en/is-sigo-vip-worth-it/', label: 'Is VIP worth it?' });
  }
  return links;
}

const LOCALIZED_VIP = LANGUAGES.map((lang) => {
  const code = lang.code;
  const o = VIP_COPY[code];
  if (!o) throw new Error(`Missing VIP copy for ${code}`);
  const q = FAQ_QUESTIONS[code];
  if (!q || q.length !== 5) throw new Error(`Missing VIP FAQ questions for ${code}`);
  const title = `${o['vip.title']} — ${o['vip.heroSubtitle']}`;
  const description = localizedDescription(code, o);
  const benefits = benefitList(o);
  const sections = [
    {
      h: o['vip.benefitsTitle'],
      p: benefits,
    },
    {
      h: o['vip.policy.renewTitle'],
      p: o['vip.autoRenewNote'],
    },
    {
      h: o['vip.policy.manageTitle'],
      p: `${o['vip.autoRenewNote']} ${o['vip.policy.manageBody']} ${o['vip.restore']}: ${o['vip.restoreEmpty']}`,
    },
    {
      h: o['vip.policy.refundTitle'],
      p: o['vip.policy.refundBody'],
    },
    {
      h: o['vip.policy.digitalTitle'],
      p: o['vip.policy.digitalBody'],
    },
    {
      h: o['vip.choosePlan'],
      p: `${o['vip.storePriceNote']} ${o['vip.monthly']} / ${o['vip.yearly']}. ${o['vip.subscribe']}.`,
    },
  ];
  const faqs = [
    { q: q[0], a: `${o['vip.heroSubtitle']} ${o['vip.benefitsTitle']}: ${benefits}` },
    { q: q[1], a: `${o['vip.storePriceNote']} ${o['vip.choosePlan']}: ${o['vip.monthly']} / ${o['vip.yearly']}.` },
    { q: q[2], a: `${o['vip.policy.renewBody']} ${o['vip.policy.manageBody']}` },
    { q: q[3], a: o['vip.policy.refundBody'] },
    { q: q[4], a: o['vip.policy.digitalBody'] },
  ];
  return {
    key: `${code}-vip`,
    language: code,
    topic: 'vip',
    slug: 'sigo-vip',
    updated: '2026-12-17',
    meta: {
      title,
      description,
    },
    h1: `${o['vip.title']}: ${o['vip.heroSubtitle']}`,
    intro: `${endSentence(o['vip.heroSubtitle'])} ${endSentence(o['vip.policy.subtitle'])} ${o['vip.storePriceNote']}`,
    quickFacts: [
      o['vip.benefit.badge'],
      o['vip.benefit.frames'],
      o['vip.benefit.filters'],
      o['vip.benefit.visibility'],
      o['vip.benefit.themes'],
      o['vip.benefit.support'],
    ],
    sections,
    faqs,
    linksTitle: lang.labels.related,
    links: relatedLinks(code),
  };
});

const VIP_VS_COINS = {
  key: 'en-vipVsCoins',
  language: 'en',
  topic: 'vipVsCoins',
  slug: 'sigo-vip-vs-coins',
  updated: '2026-12-17',
  meta: {
    title: 'Sigo VIP vs Coins — Subscription and Virtual Credit Explained',
    description:
      'Sigo VIP vs coins: VIP is an optional recurring subscription for extra features, while coins are optional one-time virtual credit for gifts and extras. Both are billed by the store.',
  },
  h1: 'Sigo VIP vs coins: which one do you need?',
  intro:
    'Sigo has two optional paid features and they do different jobs. VIP is a recurring subscription for profile extras, filters and priority support; coins are a prepaid virtual balance for virtual gifts, select extras and calls that show a per-minute coin rate. Neither is required for free browsing, private messages or written chat translation.',
  sections: [
    {
      h: 'What VIP is for',
      p: 'SIGO VIP is an optional subscription sold as Monthly or Yearly through the App Store or Google Play. It unlocks a verified gold VIP badge on your profile, in Discover and in calls, exclusive avatar frames, advanced Discover filters for language, age range and video-ready profiles, profile themes with your own cover photo, controlled visibility where you are suggested more often in Discover, and priority support. Visibility is never a guaranteed ranking. The exact benefits, local price and final amount are shown in the app and on the store purchase sheet before you pay.',
    },
    {
      h: 'What coins are for',
      p: 'Coins are optional prepaid virtual credit used for virtual gifts, avatar frames, private photo unlocks and calls that show a per-minute coin rate before connecting. They are bought in packages inside the Sigo app through the App Store or Google Play, with the coin amount, any bonus, local currency and tax confirmed at checkout. Coins have no cash value, earn no interest and cannot be transferred or cashed out through Sigo; unused promotional bonus coins may be reversed on refund or abuse.',
    },
    {
      h: 'How billing and renewal differ',
      p: 'VIP renews automatically unless cancelled at least 24 hours before the end of the period. The store charges your account 24 hours before the period ends, and cancellation in your App Store or Google Play subscription settings takes effect at the end of the current period. Coin packs are one-off purchases, though call usage is charged per connected minute only when a rate applies and is shown before you connect. All payments are handled through your store account, so refunds follow App Store or Google Play policy and applicable law.',
    },
    {
      h: 'Can you use Sigo without either?',
      p: 'Yes. Downloading Sigo, browsing nearby adult profiles, sending private messages and using in-chat translation for written messages are free. Neither VIP nor coins buy consent, override a block or unlock someone else’s boundaries. Sigo is for adults aged 18 and over, and accounts that break this rule are removed.',
    },
    {
      h: 'Which one should you pick?',
      p: 'Choose VIP if you want ongoing profile presentation, advanced filters and priority support and are comfortable with auto-renewal through your store account. Buy coins only when you specifically want a virtual gift or an extra with a clearly shown coin price. You can combine both, skip both, or cancel VIP at any time in your App Store or Google Play subscriptions; VIP is a digital benefits package with no cash value and is not creator earnings.',
    },
  ],
  faqs: [
    {
      q: 'Is VIP required to send messages on Sigo?',
      a: 'No. Downloading Sigo, browsing profiles, sending private messages and using in-chat translation for written messages are free. VIP is optional.',
    },
    {
      q: 'Do coins renew automatically like VIP?',
      a: 'No. Coin packs are one-off purchases bought inside the app through your store account. Only VIP renews automatically unless cancelled at least 24 hours before the end of the period, and call time is billed per connected minute only when a rate is shown before connecting.',
    },
    {
      q: 'Are VIP and coins the same as creator earnings?',
      a: 'No. VIP is a digital benefits package with no cash value, and coins are prepaid virtual credit for in-app extras. Creator earnings are a separate balance withdrawn to a bank account after identity verification.',
    },
    {
      q: 'Where do I cancel VIP?',
      a: 'Manage or cancel SIGO VIP from the subscriptions section of your App Store or Google Play account. Cancellation takes effect at the end of the current period, and you can restore purchases in the VIP screen after reinstalling or switching devices.',
    },
  ],
  linksTitle: 'Sigo VIP and coin guides',
  links: [
    { href: '/en/sigo-vip/', label: 'SIGO VIP' },
    { href: '/en/sigo-coins/', label: 'Sigo coins' },
    { href: '/en/how-to-buy-sigo-coins/', label: 'How to buy Sigo coins' },
    { href: '/en/sigo-vip-cancel-refund/', label: 'Cancel or refund VIP' },
    { href: '/en/is-sigo-vip-worth-it/', label: 'Is VIP worth it?' },
    { href: '/en/safety-center/', label: 'Safety centre' },
  ],
};

const VIP_CANCEL_REFUND = {
  key: 'en-vipCancelRefund',
  language: 'en',
  topic: 'vipCancelRefund',
  slug: 'sigo-vip-cancel-refund',
  updated: '2026-12-17',
  meta: {
    title: 'Cancel or Refund Sigo VIP — How Billing Works',
    description:
      'Cancel or request a refund for SIGO VIP: manage it in App Store or Google Play, cancel 24 hours before renewal, restore purchases and check store refund rules.',
  },
  h1: 'Cancel, restore or request a refund for SIGO VIP.',
  intro:
    'SIGO VIP is billed by your app store, not by this website. That means renewal, cancellation, purchase restoration and refunds all run through your App Store or Google Play account, under the store’s rules and applicable law. Here is the exact process in plain language.',
  sections: [
    {
      h: 'How to cancel SIGO VIP',
      p: 'Open the subscriptions section of your App Store or Google Play account, select Sigo and turn off auto-renew or cancel. VIP renews automatically unless cancelled at least 24 hours before the end of the period, and the payment is charged to your account 24 hours before the period ends. Cancellation takes effect at the end of the current period, so your VIP benefits remain active until then.',
    },
    {
      h: 'When renewal charges happen',
      p: 'SIGO VIP is offered as a Monthly or Yearly plan. Prices are shown by region in the store, and the final amount is confirmed on the purchase sheet before you pay. If you cancel later than the 24-hour renewal window, a renewal charge may already be processing, so check your subscription status and receipt in your store account.',
    },
    {
      h: 'Restoring purchases after reinstalling',
      p: 'If you reinstall Sigo or switch devices, sign in with the same store account and use Restore purchases on the VIP screen. Sigo checks the store for an active subscription linked to that account and reports how many subscriptions were restored, or tells you that no active subscription was found. Restoring never creates a new charge.',
    },
    {
      h: 'Refunds and billing questions',
      p: 'All VIP payments are handled through your App Store or Google Play account. Refunds are subject to the store’s refund policy and applicable law, so request them through Apple or Google with your receipt. Sigo cannot issue store refunds directly. The same store billing rules apply to coin purchases made inside the app.',
    },
    {
      h: 'What cancellation does and does not change',
      p: 'VIP is a digital benefits package with no cash value and is not creator earnings; creator earnings are a separate balance withdrawn to a bank account after identity verification. Cancelling VIP does not remove coins already in your wallet, does not change any block or report, and does not pay out VIP as cash. Free browsing, private messages and written chat translation remain available without VIP.',
    },
  ],
  faqs: [
    {
      q: 'Can I cancel VIP on the sigochat.com website?',
      a: 'No. The website does not sell or manage subscriptions. Manage or cancel SIGO VIP from the subscriptions section of your App Store or Google Play account.',
    },
    {
      q: 'Do I get a refund if I cancel partway through a period?',
      a: 'Cancellation stops future renewals and takes effect at the end of the current period; it does not automatically create a refund. Refunds follow the App Store or Google Play refund policy and applicable law, so request them through your store account.',
    },
    {
      q: 'Why was I charged 24 hours before my VIP ended?',
      a: 'VIP renews automatically unless cancelled at least 24 hours before the end of the period, and the store charges your account 24 hours before the period ends. Cancel earlier than that if you do not want the next period.',
    },
    {
      q: 'How do I restore VIP on a new phone?',
      a: 'Sign in with the same App Store or Google Play account, open the VIP screen and choose Restore purchases. Restoring checks for an active subscription and does not create a new charge.',
    },
  ],
  linksTitle: 'Sigo VIP guides',
  links: [
    { href: '/en/sigo-vip/', label: 'SIGO VIP' },
    { href: '/en/sigo-vip-vs-coins/', label: 'VIP vs coins' },
    { href: '/en/is-sigo-vip-worth-it/', label: 'Is VIP worth it?' },
    { href: '/en/how-to-buy-sigo-coins/', label: 'How to buy Sigo coins' },
    { href: '/en/safety-center/', label: 'Safety centre' },
  ],
};

const VIP_WORTH_IT = {
  key: 'en-vipWorthIt',
  language: 'en',
  topic: 'vipWorthIt',
  slug: 'is-sigo-vip-worth-it',
  updated: '2026-12-17',
  meta: {
    title: 'Is Sigo VIP Worth It? — Honest Benefits and Limits',
    description:
      'Is SIGO VIP worth it? See the real VIP benefits, limits and store pricing, why visibility is never a guaranteed ranking, and how to cancel or stay on free Sigo.',
  },
  h1: 'Is SIGO VIP worth it? Benefits, limits and an honest checklist.',
  intro:
    'SIGO VIP is an optional subscription for people who want extra profile presentation, filters and priority support. It is not required to use Sigo, it does not guarantee matches or ranking, and it is not a way to earn money. Here is a plain checklist so you can decide without hype.',
  sections: [
    {
      h: 'What VIP actually adds',
      p: 'VIP unlocks a verified gold badge on your profile, in Discover and in calls; exclusive gold, neon, diamond and premium avatar frames; advanced Discover filters for language, age range and video-ready profiles; controlled visibility so you are suggested more often in Discover; profile themes in gold, midnight, neon and rose with your own cover photo; and priority support where your tickets are answered ahead of the queue.',
    },
    {
      h: 'What VIP does not do',
      p: 'VIP never guarantees a ranking, a match, a reply or a call. Discover suggestions are not a placement promise. VIP does not buy consent, bypass a block or unlock someone else’s boundaries, and it does not replace coins for virtual gifts, private photo unlocks or calls that show a per-minute coin rate. VIP is a digital benefits package with no cash value and is not creator earnings.',
    },
    {
      h: 'What it costs and how billing works',
      p: 'VIP is offered as a Monthly or Yearly plan. Prices are shown by region in the App Store or Google Play, and the final amount is confirmed on the store purchase sheet before you pay. The subscription renews automatically unless cancelled at least 24 hours before the end of the period, and the store charges your account 24 hours before the period ends. Manage or cancel anytime in your store subscription settings; cancellation takes effect at the end of the current period.',
    },
    {
      h: 'Who may find it useful',
      p: 'Members who chat regularly, care about how their profile looks and want language, age range or video-ready filters may get real value from VIP. Priority support can also matter if you contact support often. VIP is for adults aged 18 and over, and it does not change the core safety rules: consent, blocking and reporting apply to everyone equally.',
    },
    {
      h: 'What stays free without VIP',
      p: 'Downloading Sigo, browsing nearby adult profiles, sending private messages and using in-chat translation for written messages are free. Photos are not translated, and spoken audio on voice notes and calls is not auto-translated. Calls are optional and start only from an existing chat when both adults agree. If you mainly browse and message, free Sigo already covers that and you can skip VIP entirely.',
    },
  ],
  faqs: [
    {
      q: 'Is VIP necessary to use Sigo?',
      a: 'No. Sigo is free to download, and browsing profiles, private messages and written chat translation work without VIP or coins. VIP is an optional subscription for extra benefits.',
    },
    {
      q: 'Does VIP guarantee more matches or a higher ranking?',
      a: 'No. VIP can make you be suggested more often in Discover, but it is never a guaranteed ranking, match, reply or call, and it does not override consent or blocks.',
    },
    {
      q: 'What happens when I cancel VIP?',
      a: 'Cancellation takes effect at the end of the current period, and your benefits stay active until then. Manage or cancel from the subscriptions section of your App Store or Google Play account; refunds follow store policy and applicable law.',
    },
    {
      q: 'Can I buy VIP on the sigochat.com website?',
      a: 'No. The website explains VIP but does not sell it. Choose Monthly or Yearly inside the Sigo app through the App Store or Google Play, where the local price and final amount are shown before you pay.',
    },
  ],
  linksTitle: 'Sigo VIP guides',
  links: [
    { href: '/en/sigo-vip/', label: 'SIGO VIP' },
    { href: '/en/sigo-vip-vs-coins/', label: 'VIP vs coins' },
    { href: '/en/sigo-vip-cancel-refund/', label: 'Cancel or refund VIP' },
    { href: '/en/is-sigo-free/', label: 'Is Sigo free?' },
    { href: '/en/safety-center/', label: 'Safety centre' },
  ],
};

export const VIP_LANDINGS = [...LOCALIZED_VIP, VIP_VS_COINS, VIP_CANCEL_REFUND, VIP_WORTH_IT];

export const VIP_TOPICS = ['vip', 'vipVsCoins', 'vipCancelRefund', 'vipWorthIt'];
