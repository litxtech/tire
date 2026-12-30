// Missing competitor-alternative landing pages for apps that had no page yet.
// Nominative, factual comparisons. Every page clearly states that Sigo is not
// affiliated with, endorsed by or sponsored by the other app, and no logos or
// copied interface text are used.

function alt(cfg) {
  return {
    key: `en-${cfg.topic}`,
    language: 'en',
    topic: cfg.topic,
    slug: cfg.slug,
    updated: '2026-12-17',
    meta: { title: cfg.title, description: cfg.desc },
    h1: cfg.h1,
    intro: cfg.intro,
    sections: cfg.sections.map(([h, p]) => ({ h, p })),
    faqs: cfg.faqs.map(([q, a]) => ({ q, a })),
    linksTitle: 'Learn more about Sigo',
    links: [
      { href: '/en/why-sigo/', label: 'Why Sigo' },
      { href: '/en/is-sigo-safe/', label: 'Is Sigo safe?' },
      { href: '/en/is-sigo-free/', label: 'Is Sigo free?' },
      { href: '/en/first-message-ideas/', label: 'First message ideas' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  };
}

export const MISSING_ALTERNATIVE_LANDINGS = [
  alt({
    topic: 'tandemAlt',
    slug: 'tandem-alternative',
    title: 'Tandem Alternative — Language Practice in Private Chat',
    desc: 'Looking for a Tandem alternative? Sigo is a separate 18+ app for private text chat with people from many countries, with written translation and an optional feed.',
    h1: 'A Tandem alternative built around private conversation.',
    intro: 'Tandem is known as a language-exchange app for finding speaking partners. Sigo comes at cross-language conversation from a different angle: an 18+ social chat app where you meet people through profiles and talk privately, with translation for written messages.',
    sections: [
      ['What Tandem is known for', 'Tandem is a language-exchange app from another developer that connects learners with native speakers for written, voice and video practice. It also offers community features and optional paid tools, with its own rules, pricing and matching system.'],
      ['How Sigo is different', 'Sigo is not a structured language course or a partner-matching service. It is a profile-based 18+ chat app: you browse adults by approximate distance and interests, send a private message and let the conversation develop. You can use it for informal language practice, but a native-speaker partner or teacher is never guaranteed.'],
      ['Translation, calls and safety', 'Sigo can translate written messages inside the chat while the original text stays visible; spoken audio on voice notes and calls is not auto-translated. Calls are optional, start only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting. Posting is optional, and block or report is available in profiles and chats.'],
      ['Independent and not affiliated with Tandem', 'Sigo is an independent app published by LITXTECH LTD. Tandem is a separate product from another developer and is not affiliated with, does not endorse and does not sponsor Sigo. All brand names belong to their respective owners, and this page is a neutral comparison of two different formats.'],
    ],
    faqs: [
      ['Is Sigo the same as Tandem?', 'No. Sigo is an independent 18+ social chat app, not a language-exchange platform, and it is not affiliated with, endorsed by or sponsored by Tandem.'],
      ['Can I practise a language on Sigo?', 'Yes, informally. Written messages can be translated while the original stays visible, but Sigo does not match you with a guaranteed tutor or native speaker.'],
      ['Is Sigo free?', 'Downloading Sigo, browsing profiles and sending private messages are free. Optional coins are used for virtual gifts and extras, and any per-minute call rate is shown before connecting.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'helloTalkAlt',
    slug: 'hellotalk-alternative',
    title: 'HelloTalk Alternative — Private Chat With an Optional Feed',
    desc: 'Searching for a HelloTalk alternative? Sigo is a separate 18+ app for private text conversations, written translation and optional calls, with no public follower count.',
    h1: 'A HelloTalk alternative for private one-to-one conversation.',
    intro: 'HelloTalk mixes language learning with a busy social environment: posts, moments, corrections and community features. Sigo keeps things smaller and quieter — an 18+ app for private chats between two adults, with written translation when you need it.',
    sections: [
      ['What HelloTalk is known for', 'HelloTalk is a language-learning social app from another developer with text and voice chat, correction tools, community feeds and optional paid features. Its format is built around learners helping each other, and it follows its own community rules and age policy.'],
      ['How Sigo is different', 'Sigo is not a language-learning platform and has no feed you have to post to. It is a private 18+ chat app: you browse nearby adult profiles by approximate distance and shared interests, message someone privately and keep the conversation between the two of you.'],
      ['Written translation, optional calls, honest limits', 'In-chat translation works on written messages and keeps the original visible so you can compare meaning. Spoken audio on voice notes and calls is not auto-translated, and photos are not translated. Calls are optional and start only from an existing chat when both adults agree; any per-minute coin rate is shown before connecting.'],
      ['Independent and not affiliated with HelloTalk', 'Sigo is an independent app published by LITXTECH LTD. HelloTalk is a separate product from another developer and is not affiliated with Sigo; it does not endorse or sponsor Sigo. Names and trademarks belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as HelloTalk?', 'No. Sigo is an independent 18+ social chat app and is not affiliated with, endorsed by or sponsored by HelloTalk.'],
      ['Does Sigo have language-correction community posts?', 'No. Sigo has no public community correction timeline. It focuses on private messaging, with in-chat translation for written text.'],
      ['Does Sigo translate spoken audio?', 'No. Translation applies to written messages and keeps the original visible; spoken audio on calls and voice notes is not auto-translated.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'yuboAlt',
    slug: 'yubo-alternative',
    title: 'Yubo Alternative — Private 18+ Chat, Live Rooms Optional',
    desc: 'Looking for a Yubo alternative? Sigo is a separate 18+ app focused on private one-to-one messaging and optional calls, with optional live-streaming rooms.',
    h1: 'A Yubo alternative without the live-room crowd.',
    intro: 'Yubo is built around live social rooms and meeting new people in groups. If you would rather skip the audience and have a private conversation, Sigo offers a calmer 18+ format: profiles, direct messages and calls only when both people agree.',
    sections: [
      ['What Yubo is known for', 'Yubo is a live-social discovery app from another developer, built around video rooms, live streaming and meeting new people. It has its own age rules, safety tools and community guidelines, which may differ from Sigo’s.'],
      ['How Sigo is different', 'Sigo is chat-first: live rooms and the feed are optional, and there is no follower competition. You browse adult profiles by approximate distance and interests, open a profile that seems interesting and send a private message. Conversation stays between two people, and either side can stop, ignore, block or report at any time.'],
      ['Calls, coins and privacy on Sigo', 'Voice and video calls are optional and start only from an existing chat when both adults agree; any per-minute coin rate is shown before connecting. Coins for virtual gifts and extras are optional. Discovery shows approximate distance only, never your exact address, and written messages can be translated while the original stays visible (spoken audio is not auto-translated).'],
      ['Independent and not affiliated with Yubo', 'Sigo is an independent app published by LITXTECH LTD. Yubo is a separate app from another developer and is not affiliated with, does not endorse and does not sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as Yubo?', 'No. Sigo is an independent 18+ chat and calling app, not a live-room platform, and is not affiliated with, endorsed by or sponsored by Yubo.'],
      ['Does Sigo have public live rooms?', 'Yes. Hosts can go live and viewers can join, while your private chats and one-to-one calls stay between the two of you.'],
      ['Can I use Sigo without video?', 'Yes. Text chat and voice work without the camera, and video calls are optional.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'meetMeAlt',
    slug: 'meetme-alternative',
    title: 'MeetMe Alternative — Private 18+ Chat and Optional Calls',
    desc: 'Searching for a MeetMe alternative? Sigo is a separate 18+ app for nearby adult profiles, private messaging, written translation, consent-only calls and an optional feed.',
    h1: 'A MeetMe alternative with private chat at the centre.',
    intro: 'MeetMe is a social discovery app for meeting people nearby, with chat and live features. Sigo shares the nearby idea but strips it back: an optional feed, no forced live stage, just adult profiles, private conversations and optional calls.',
    sections: [
      ['What MeetMe is known for', 'MeetMe is a social discovery app from another developer that focuses on meeting nearby people through profiles, chat and live-stream features. It is operated under its own ownership, rules and age policy, which you should check in its official store listing.'],
      ['How Sigo is different', 'Sigo is built for one-to-one chat first, and the feed and live rooms are optional. Discovery is profile-first and based on approximate distance and shared interests; you send a private message and keep the conversation one to one. You can ignore, block or report anyone, and nobody is pushed into a call.'],
      ['Translation, coins and clear limits', 'Sigo translates written messages inside the chat while keeping the original visible; spoken audio on calls and voice notes is not auto-translated. Coins are optional and used for virtual gifts and extras, VIP features are optional too, and any per-minute call rate is shown before you connect. Your exact location is never displayed.'],
      ['Independent and not affiliated with MeetMe', 'Sigo is an independent app published by LITXTECH LTD. MeetMe is a separate product from another company and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as MeetMe?', 'No. Sigo is an independent 18+ chat app and is not affiliated with, endorsed by or sponsored by MeetMe.'],
      ['Does Sigo have public live streams?', 'No. Sigo focuses on private messages and optional one-to-one calls, with optional live-streaming rooms.'],
      ['Is private messaging free?', 'Downloading Sigo, browsing and sending private messages are free. Coins are optional for gifts and extras.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'skoutAlt',
    slug: 'skout-alternative',
    title: 'Skout Alternative — Nearby Adult Chat With an Optional Feed',
    desc: 'Looking for a Skout alternative? Sigo is a separate 18+ app for private chat with nearby adults, written translation and optional calls. An optional feed and no follower count.',
    h1: 'A Skout alternative for meeting nearby adults privately.',
    intro: 'Skout is a social networking app for meeting people nearby. If you want the same nearby discovery with a quieter, private-chat-first design, Sigo offers an 18+ space with profiles, direct messages and consent-based calls.',
    sections: [
      ['What Skout is known for', 'Skout is a social discovery and dating app from another developer that helps people find others nearby through profiles, chat and discovery features. It has its own ownership, paid options and community rules separate from Sigo.'],
      ['How Sigo is different', 'Sigo is built around private conversation rather than public popularity. There is an optional feed, follower count or live room. You see adult profiles ranked by approximate distance and interests, message someone directly, and decide together whether to stay in text or try an optional voice or video call.'],
      ['Safety and privacy controls', 'Discovery uses approximate distance only and never shows your exact address. Block and report work from profiles, chats and call screens. Written messages can be translated in chat while the original stays visible; spoken audio is not auto-translated. Calls start only from an existing chat when both adults agree.'],
      ['Independent and not affiliated with Skout', 'Sigo is an independent app published by LITXTECH LTD. Skout is a separate product from another developer and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as Skout?', 'No. Sigo is an independent 18+ chat app and is not affiliated with, endorsed by or sponsored by Skout.'],
      ['Will nearby people see my exact location?', 'No. Sigo shows only an approximate distance, never your exact position or address.'],
      ['Can I stay on text only?', 'Yes. Text chat works without calls or camera, and any call can be declined.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'slowlyAlt',
    slug: 'slowly-alternative',
    title: 'Slowly Alternative — Private Pen-Pal Chat on Your Schedule',
    desc: 'Looking for a Slowly alternative? Sigo is a separate 18+ app for private pen-pal-style chat with written translation and optional calls. An optional feed and no timed letters.',
    h1: 'A Slowly alternative for pen-pal conversations in real time.',
    intro: 'Slowly is famous for making messages travel like letters, arriving after a delay based on distance. Sigo keeps the thoughtful pen-pal spirit but uses ordinary private chat: messages arrive when you send them, and you reply whenever it suits you.',
    sections: [
      ['What Slowly is known for', 'Slowly is a pen-pal app from another developer where messages are delivered like virtual letters and take time to arrive depending on the distance between users. It also uses collectible stamps and a slower, letter-writing rhythm, with its own rules and pricing.'],
      ['How Sigo is different', 'Sigo is a private 18+ chat app, not a delayed-letter service. You browse adult profiles by approximate distance and interests, send a message and chat as fast or as slowly as both people choose. There is no public wall, no follower count and no stamp collection — just direct conversation.'],
      ['Kindness, privacy and boundaries', 'Private chat works best when both people respect time and boundaries. You never have to reply instantly; if a conversation fades, you can simply stop or say goodbye. Block and report are available, your exact address is never shown, and calls are optional — starting only from an existing chat when both adults agree, with any per-minute coin rate shown before connecting.'],
      ['Translation and honest limits', 'Written messages can be translated inside the chat while the original text stays visible, which helps pen pals who write in different languages. Spoken audio on voice notes and calls is not auto-translated, and photos are not translated. Sigo is for adults aged 18 and over.'],
      ['Independent and not affiliated with Slowly', 'Sigo is an independent app published by LITXTECH LTD. Slowly is a separate product from another developer and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as Slowly?', 'No. Sigo is an independent 18+ chat app, not a delayed-letter pen-pal service, and is not affiliated with, endorsed by or sponsored by Slowly.'],
      ['Do messages on Sigo arrive after a delay?', 'No. Sigo messages are delivered through normal chat; how quickly you reply is up to you and your chat partner.'],
      ['Can I use written translation with a pen pal?', 'Yes. Written messages can be translated in chat while the original stays visible; spoken audio is not auto-translated.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'whisperAlt',
    slug: 'whisper-alternative',
    title: 'Whisper Alternative — Private 18+ Chat Instead of Anonymous Posts',
    desc: 'Looking for a Whisper alternative? Sigo is a separate 18+ app for private one-to-one chat with profiles and consent-only calls, not a public anonymous posting feed.',
    h1: 'A Whisper alternative for private conversation, not anonymous posts.',
    intro: 'Whisper is built around anonymous posts and reactions from a crowd. Sigo goes the other way: you talk privately with one adult at a time, see a profile before you message and decide whether to keep texting or move to an optional call.',
    sections: [
      ['What Whisper is known for', 'Whisper is an anonymous sharing app from another developer where people post short confessions, thoughts and messages and react to others anonymously. It has its own moderation rules and community guidelines separate from Sigo.'],
      ['How Sigo is different', 'Sigo is not an anonymous posting feed. It is profile-based private chat for adults 18+: you browse nearby profiles by approximate distance and interests, write privately to one person and keep the conversation between you. There is no confessions or viral-post feed.'],
      ['Privacy without a public audience', 'On Sigo your exact location is never shown — discovery uses approximate distance only. Conversations stay private, and block or report is available in profiles and chats. Written messages can be translated while the original stays visible; spoken audio on calls and voice notes is not auto-translated.'],
      ['Independent and not affiliated with Whisper', 'Sigo is an independent app published by LITXTECH LTD. Whisper is a separate product from another developer and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as Whisper?', 'No. Sigo is an independent 18+ private chat app, not an anonymous posting platform, and is not affiliated with, endorsed by or sponsored by Whisper.'],
      ['Are Sigo messages anonymous?', 'Sigo is profile-based rather than an anonymous confession feed. You choose what to share in your profile, but you should not expect anonymity from other users.'],
      ['Can I keep my exact location private?', 'Yes. Sigo shows only approximate distance, never your address or exact position.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'antiLandAlt',
    slug: 'antiland-alternative',
    title: 'AntiLand Alternative — Private 1v1 Chat for Adults 18+',
    desc: 'Searching for an AntiLand alternative? Sigo is a separate 18+ app for private text chat, written translation and optional calls, with private chat ahead of rooms and the feed.',
    h1: 'An AntiLand alternative for one-to-one chat without the room noise.',
    intro: 'AntiLand is known for anonymous identities and themed chat rooms. Sigo offers a different format for adults: profile-based private messaging, optional rooms and calls only when both people feel ready.',
    sections: [
      ['What AntiLand is known for', 'AntiLand is an anonymous social and chat app from another developer built around themed rooms and anonymous identities. It has its own age rules, moderation approach and paid features, which may differ from Sigo.'],
      ['How Sigo is different', 'Sigo is chat-first, with optional group rooms and an optional feed. You browse adult profiles by approximate distance and interests, open a profile and send a private message. Talks stay one to one, and you can ignore, block or report anyone without a room watching.'],
      ['Written translation and optional calls', 'Written messages can be translated inside the chat while the original remains visible; spoken audio on voice notes and calls is not auto-translated. Calls are optional, start only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting. Coins for virtual gifts and extras are optional.'],
      ['Independent and not affiliated with AntiLand', 'Sigo is an independent app published by LITXTECH LTD. AntiLand is a separate product from another developer and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as AntiLand?', 'No. Sigo is an independent 18+ private chat app and is not affiliated with, endorsed by or sponsored by AntiLand.'],
      ['Does Sigo have themed chat rooms?', 'No. Sigo has no public or themed group rooms; conversations are private one-to-one messages.'],
      ['Is Sigo free?', 'Browsing and private messaging are free; coins are optional for virtual gifts and extras.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'chatibAlt',
    slug: 'chatib-alternative',
    title: 'Chatib Alternative — Private Chat Instead of Public Chat Rooms',
    desc: 'Looking for a Chatib alternative? Sigo is a separate 18+ app for private one-to-one chat with nearby adults, written translation and optional calls, with private chat first.',
    h1: 'A Chatib alternative built on private one-to-one chat.',
    intro: 'Chatib is a web chat-room service where people join public rooms and talk with whoever is there. Sigo is the opposite pace: adults 18+ meet through profiles, message privately and never have to perform for a room full of strangers.',
    sections: [
      ['What Chatib is known for', 'Chatib is a web-based chat room service from another operator where users enter public chat rooms, pick a nickname and join group conversation. Its rules, moderation and features are controlled by its own operator and are separate from Sigo.'],
      ['How Sigo is different', 'Sigo is a profile-based app built around private chat, with optional group rooms. You browse nearby adult profiles by approximate distance and interests, read a short bio and start a private conversation. You can browse nearby profiles first; rooms and lives are optional.'],
      ['Privacy, consent and translation', 'Conversations stay private between two adults. Discovery uses approximate distance only, never your exact address. Written messages can be translated inside the chat while the original stays visible; spoken audio on voice notes and calls is not auto-translated. Calls are optional and start only from an existing chat when both people agree.'],
      ['Independent and not affiliated with Chatib', 'Sigo is an independent app published by LITXTECH LTD. Chatib is a separate service from another operator and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as Chatib?', 'No. Sigo is an independent 18+ chat app, not a public chat-room service, and is not affiliated with, endorsed by or sponsored by Chatib.'],
      ['Can I join a public room on Sigo?', 'Yes when a room is open, but the default is a private chat between two adults.'],
      ['What happens if someone makes me uncomfortable?', 'You can block or report them from the profile or chat, stop replying, or decline any call.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
  alt({
    topic: 'imeetzuAlt',
    slug: 'imeetzu-alternative',
    title: 'iMeetzu Alternative — Profile-First Chat Instead of Random Roulette',
    desc: 'Searching for an iMeetzu alternative? Sigo is a separate 18+ app with nearby adult profiles, private chat and optional calls — not random stranger roulette.',
    h1: 'An iMeetzu alternative without random pairing or a next button.',
    intro: 'iMeetzu is known for random chat with strangers, including text and video roulette. Sigo takes a slower route for adults: see a profile first, read a little about the person and send a private message before deciding whether to keep talking.',
    sections: [
      ['What iMeetzu is known for', 'iMeetzu is a random chat service from another operator that connects users with strangers for text or video chat, often with a skip-to-next option. Its features, safety tools and age rules belong to its own operator and differ from Sigo.'],
      ['How Sigo is different', 'Sigo is not a random roulette. You browse adult profiles by approximate distance and shared interests, open a profile that looks interesting and send a normal message. There is no next button and no random camera pairing; a call happens only inside a chat when both people agree.'],
      ['Safety before speed', 'Sigo is for adults 18 and over. Discovery shows approximate distance only, never your exact address, and the feed, live rooms and group broadcasts are optional. Block and report are available from profiles, chats and calls, and either side can decline a call or leave a conversation at any time.'],
      ['Translation and calls, honestly', 'Written messages can be translated in chat while the original stays visible; spoken audio on voice notes and calls is not auto-translated, and photos are not translated. Calls are optional, start only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting.'],
      ['Independent and not affiliated with iMeetzu', 'Sigo is an independent app published by LITXTECH LTD. iMeetzu is a separate service from another operator and is not affiliated with Sigo, nor does it endorse or sponsor Sigo. All brand names and logos belong to their respective owners.'],
    ],
    faqs: [
      ['Is Sigo the same as iMeetzu?', 'No. Sigo is an independent 18+ profile-based chat app, not a random roulette service, and is not affiliated with, endorsed by or sponsored by iMeetzu.'],
      ['Is there a random video chat button on Sigo?', 'No. Sigo has no random pairing or next button; you choose a profile, message privately and agree before any call.'],
      ['Can I keep the camera off?', 'Yes. Text chat and voice work without the camera, and video is optional.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
  }),
];

for (const [index, item] of MISSING_ALTERNATIVE_LANDINGS.entries()) {
  const siblings = [1, 2, 3].map((offset) => MISSING_ALTERNATIVE_LANDINGS[(index + offset) % MISSING_ALTERNATIVE_LANDINGS.length]);
  item.links = [
    ...(item.links || []),
    ...siblings.map((sibling) => ({
      href: `/en/${sibling.slug}/`,
      label: sibling.h1,
    })),
  ];
}

export const MISSING_ALTERNATIVE_TOPICS = MISSING_ALTERNATIVE_LANDINGS.map((item) => item.topic);
