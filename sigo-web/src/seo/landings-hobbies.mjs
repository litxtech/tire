// Hobby and life-situation landing pages (English first wave).
// These target interest-led searches that existing generic friend/chat pages
// do not cover. Every page has its own starters, etiquette notes and FAQs.

function page(cfg) {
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
    linksTitle: cfg.linksTitle || 'Related Sigo guides',
    links: cfg.links,
    faqs: cfg.faqs.map(([q, a]) => ({ q, a })),
  };
}

const COMMON_LINKS = [
  { href: '/en/make-friends-online/', label: 'Make friends online' },
  { href: '/en/first-message-ideas/', label: 'First message ideas' },
  { href: '/en/safety-center/', label: 'Safety centre' },
];

export const HOBBY_LANDINGS = [
  page({
    topic: 'hobbyFootball',
    slug: 'football-fans-chat',
    title: 'Online Chat for Football Fans — Matchday Company',
    desc: 'Talk football with adults on Sigo: share matchday nerves, tactics and rival banter in private chat, with written translation and optional calls. 18+.',
    h1: 'Talk football with fans who are watching the same match.',
    intro: 'Football is better when you can share the build-up, the bad decisions and the last-minute goal with someone. Sigo helps you find an adult fan for a private conversation — not a public comment section or a live stream.',
    sections: [
      ['Find someone to share kick-off with', 'Sigo does not have public fan forums or live rooms. You browse adult profiles by approximate distance and interests, open someone who looks interesting and send a private message about the game or your team. Availability depends on who is online around you, so you can also look beyond your city.'],
      ['Conversation starters that work', 'Try: “Who are you supporting this season?”, “What is the worst decision your team made in the transfer window?” or “What match made you fall in love with football?” A specific question about a recent game usually gets a better reply than “hi”.'],
      ['Opinions without the pile-on', 'A private chat is not a stadium terrace. Disagree about penalties and line-ups, but keep it friendly, avoid personal insults and respect that the other person can pause or stop replying. Block and report work in profiles and chats if a conversation turns abusive.'],
      ['Matchdays across languages', 'If your football chat crosses languages, written messages can be translated inside the chat while the original stays visible. Spoken audio on voice notes and calls is not auto-translated, so type key points in writing. Calls are optional, start only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting.'],
    ],
    faqs: [
      ['Is there a public football fan room on Sigo?', 'No. Sigo has optional fan rooms and live rooms. Conversations are private and start one to one.'],
      ['Can I chat during a live match?', 'Yes, when the other person is online and wants to chat. Messaging is in real time, but nobody is obliged to reply during the game.'],
      ['Is football chat on Sigo free?', 'Downloading Sigo, browsing profiles and sending private messages are free. Coins for virtual gifts and extras are optional, and any per-minute call rate is shown before connecting.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over. Age confirmation is required at sign-up.'],
    ],
    links: [
      { href: '/en/online-chat/', label: 'Online chat' },
      { href: '/en/make-friends-online/', label: 'Make friends online' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  }),
  page({
    topic: 'hobbyMovies',
    slug: 'movie-tv-chat',
    title: 'Movie & TV Chat — Talk About What You Just Watched',
    desc: 'Find an adult to talk movies and series with on Sigo: spoiler-friendly private chat, episode theories and optional calls. Written translation included, 18+.',
    h1: 'Talk movies and series with someone who actually watched them.',
    intro: 'Finished a finale and have nobody to discuss it with? Sigo gives you a private place to trade theories, recommend the next binge and argue about endings with another adult — without spoiling strangers in a group chat.',
    sections: [
      ['No spoilers in the first message', 'Ask before you reveal a twist. A good opener is: “Have you seen the new episode yet, or should I keep this spoiler-free?” That small question signals respect and makes it easier for the other person to say where they are in the story.'],
      ['What to talk about beyond “recommend me something”', 'Mention the last thing you watched and what you liked about it: the pacing, the soundtrack, a performance, a plot hole you cannot ignore. Ask what they would recommend to someone who loved it — or hated it for a good reason.'],
      ['Sigo is not a streaming service', 'Sigo does not host films, series or watch-party streams, and there is no feed you have to post reviews to. You use the profile, private chat and optional voice or video call to talk about what you watched elsewhere.'],
      ['Late-night theories across languages', 'If your pen pal watches the same show in another language, written chat translation can help with message threads while keeping the original visible. Spoken audio is not auto-translated. Calls stay optional and start only from an existing chat when both adults agree; any per-minute coin rate is shown before you connect.'],
    ],
    faqs: [
      ['Can I watch movies together inside Sigo?', 'No. Sigo is a chat and calling app, not a streaming or shared-viewing platform. You can discuss films and series in private text, voice or video.'],
      ['Is there a public review feed?', 'No. Sigo has no public follower count; reviews and theories stay in private conversations.'],
      ['Does movie chat use coins?', 'Messaging is free. Coins are optional for virtual gifts and extras, and any per-minute call rate is shown before connecting.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: COMMON_LINKS,
  }),
  page({
    topic: 'hobbyGaming',
    slug: 'gaming-friends-chat',
    title: 'Find Gaming Friends Online — Private Chat for Adults',
    desc: 'Meet adult gamers on Sigo for private chat about games, co-op nights and tournaments. Text-first, camera optional, written translation and no public lobby. 18+.',
    h1: 'Find gaming friends for actual conversation, not just a lobby invite.',
    intro: 'Some of the best gaming friendships start with a bad match, a weird build or a shared obsession with one obscure game. Sigo is a private, text-first place to find another adult gamer to talk with before you ever decide to call.',
    sections: [
      ['Start with the game, not the gamertag', 'Profiles give you a short bio and interests to react to. Ask what they are playing this week, whether they prefer solo stories or chaotic co-op, or which game they keep reinstalling. Share your gamertag only when you feel comfortable — not in the first message.'],
      ['No public lobby, but plenty to talk about', 'Sigo has no public game rooms, public stream or group fan feed. Conversations stay one to one in private chat, which means you can talk strategy, lore or why a sequel disappointed you without random spectators.'],
      ['Keep it friendly and age-appropriate', 'Sigo is an 18+ community. Keep chat respectful, avoid sending money or account details to someone you just met, and use block or report if anyone pressures you for anything you do not want to share.'],
      ['Calls and voice notes are optional', 'Not everyone wants to hop on a call after two messages. Keep texting as long as you like; video is never required. A call starts only from an existing chat when both people agree, and spoken audio is not auto-translated. Written messages can be translated while the original stays visible.'],
    ],
    faqs: [
      ['Does Sigo have public gaming rooms?', 'No. Sigo has no public lobbies or game rooms: it is built on profiles and one-to-one chat, and the feed and live rooms are optional. You browse profiles and chat privately.'],
      ['Can I keep my camera off?', 'Yes. Text chat and voice work without the camera, and you can decline any call without explaining.'],
      ['Should I share my gamertag immediately?', 'No. Start with a normal conversation and share gaming IDs or other accounts only when you trust the person.'],
      ['Who can join Sigo?', 'Adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/chat-without-camera/', label: 'Chat without camera' },
      { href: '/en/make-friends-online/', label: 'Make friends online' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  }),
  page({
    topic: 'hobbyBooks',
    slug: 'book-lovers-chat',
    title: 'Book Lovers Chat Online — Talk Books With Adults',
    desc: 'Talk books with adult readers on Sigo: share current reads, ask for recommendations and debate endings in private chat. Written translation included. 18+.',
    h1: 'Talk books with someone who wants to hear about your current read.',
    intro: 'Not every reader has a book club nearby — and sometimes you just want to gush about a novel with one person instead of a group. Sigo gives adult readers a private, low-pressure place to swap recommendations and reading moods.',
    sections: [
      ['Ask what they are reading now', 'A simple “What are you reading at the moment — and is it good?” opens more doors than asking for a list of favourites. Mention the format you enjoy too: paperback, e-book, audiobook or a half-finished stack by the bed.'],
      ['Spoilers need a warning', 'Before discussing plot twists, ask where the other reader is. “Spoiler-free: I am about halfway and I have a theory” is a fun opener that gives the other person room to join in or ask you not to say more.'],
      ['No public book club required', 'Sigo is built around one-to-one chat, and group rooms are optional. Your conversation stays private between the two of you, so you can recommend niche genres, discuss fan fiction or admit you abandoned a famous classic without being judged by a crowd.'],
      ['Reading across languages', 'If your chat partner reads in another language, you can translate written messages inside the chat while the original text stays visible. Spoken audio on calls is not auto-translated. Any voice or video call is optional, starts only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting.'],
    ],
    faqs: [
      ['Is there a Sigo book club room?', 'Sigo is built for one person at a time: you talk in private chat, and rooms or the feed are there if you want them.'],
      ['Can I use Sigo to practise a language while talking about books?', 'Yes. Written messages can be translated in chat while the original stays visible, which helps with reading and vocabulary discussions.'],
      ['Is text chat free?', 'Downloading Sigo, browsing and sending private messages are free. Coins are optional for virtual gifts and extras.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/language-exchange-chat/', label: 'Language exchange chat' },
      { href: '/en/make-friends-online/', label: 'Make friends online' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  }),
  page({
    topic: 'hobbyMusic',
    slug: 'music-lovers-chat',
    title: 'Music Lovers Chat Online — Share Songs and Discover Artists',
    desc: 'Meet adult music fans on Sigo: swap song recommendations, talk concerts and playlists in private chat. Text-first with written translation. 18+.',
    h1: 'Find someone who gets your playlist, not just your aux cord.',
    intro: 'Music is one of the easiest things to talk about and one of the most personal. On Sigo you can meet another adult listener for a private chat about new releases, old favourites and the songs that always get replayed.',
    sections: [
      ['Lead with a song', 'Instead of a generic “hey”, try: “What song have you had on repeat this week?” or “What album do you wish you could hear for the first time again?” Specific questions spark real replies and make it easy to find common ground.'],
      ['Share names, not files', 'Send song titles, artist names or a short description of the sound rather than uploading copyrighted music files or asking for pirated downloads. Keep it respectful and simple: a YouTube link, a recommendation or a story about a concert works well.'],
      ['Different tastes are the point', 'You do not need matching playlists. Ask about a genre you never listen to, admit what you do not understand, and let the other person explain why it matters to them. Sigo is a private conversation first; performing for an audience is optional.'],
      ['Voice notes, calls and translation', 'Sigo supports private chat, voice notes and optional voice or video calls, but calls start only from an existing chat when both people agree and any per-minute coin rate is shown before connecting. Written messages can be translated while the original stays visible; spoken audio is not auto-translated. Remember that sharing music you do not own is not allowed.'],
    ],
    faqs: [
      ['Can I send song files in Sigo chat?', 'Share song names, artist names or links instead of copyrighted audio files. Do not ask other people to send pirated music.'],
      ['Is voice chat required?', 'No. Text chat and voice notes are optional, and video or voice calls only happen when both adults agree from an existing chat.'],
      ['Does Sigo translate call audio?', 'No. In-chat translation applies to written messages and keeps the original visible; spoken audio is not auto-translated.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: COMMON_LINKS,
  }),
  page({
    topic: 'hobbyCooking',
    slug: 'cooking-chat',
    title: 'Cooking Chat Online — Swap Recipes With Home Cooks',
    desc: 'Talk cooking with adults on Sigo: swap weeknight recipes, kitchen fails and family dishes in private chat. Written translation and optional calls, 18+.',
    h1: 'Swap recipes and kitchen disasters with another home cook.',
    intro: 'Whether you cook every night or only when inspiration strikes, talking food is a relaxed way to meet someone. Sigo connects you with another adult for a private chat about recipes, ingredients and the meals you remember.',
    sections: [
      ['Start with tonight’s dinner', 'Easy openers work best: “What are you cooking this week?”, “What is your go-to meal when you are tired?” or “What dish did your family make that you can never quite recreate?” Food questions are concrete and invite stories.'],
      ['Recipe notes and allergies', 'When you swap recipes, mention key ingredients, rough quantities and anything you changed. If you have allergies or dietary needs, say so clearly in writing rather than assuming the other person knows. This is a friendly chat, not professional dietary advice.'],
      ['A kitchen chat is not a photos-only competition', 'Sigo runs no public like contest on plating. Your conversation stays private, so it is fine to admit a sauce split, a cake collapsed or you ordered takeaway after all. Keeping it imperfect makes the chat more fun.'],
      ['Talk across languages', 'Written messages can be translated inside the chat while the original text stays visible — useful when a recipe or ingredient has no obvious translation. Spoken audio is not auto-translated; type the important details. Calls are optional, start only from an existing chat when both people agree, and any per-minute coin rate is shown before connecting.'],
    ],
    faqs: [
      ['Can I share photos of my cooking?', 'Yes, photos stay inside your private chat. Remember not to post other people’s images or personal information.'],
      ['Is Sigo a cooking class or diet advice service?', 'No. Sigo is an 18+ social chat app for informal conversation. For allergies or medical diets, rely on a qualified professional.'],
      ['Is cooking chat free?', 'Browsing and private messages are free; coins for virtual gifts and extras are optional.'],
      ['Who can use Sigo?', 'Adults aged 18 and over.'],
    ],
    links: COMMON_LINKS,
  }),
  page({
    topic: 'hobbyTravel',
    slug: 'travel-friends-chat',
    title: 'Travel Chat Online — Meet Adults Who Love Exploring',
    desc: 'Talk travel with adults on Sigo: share routes, ask for local tips and swap travel stories in private chat. Written translation included, optional calls. 18+.',
    h1: 'Trade travel stories and local tips without a public review wall.',
    intro: 'Half the fun of a trip is telling someone about it afterwards — or finding someone who knows a place before you go. Sigo helps adults connect privately to talk cities, routes, street food and the mistakes worth avoiding.',
    sections: [
      ['Ask for the place they would return to', '“Which city surprised you most?” or “What is one local food you would travel back for?” gets a more interesting answer than “where are you from?”. Tell them where you are nearby or where you once went, and see where the conversation travels.'],
      ['Local tips from real people', 'People enjoy sharing the small things: which neighbourhood to walk in the evening, how to get from the station, when a market is open. Treat every tip as a personal opinion rather than official travel or safety advice, and check current official information for borders, visas and health rules.'],
      ['Stay in control of your location', 'Sigo shows only an approximate distance, never your address or next accommodation. Do not share booking details, room numbers or precise itineraries with someone you just met. Block and report are available if any conversation feels pushy or asks for money.'],
      ['Travel chat in other languages', 'Written translation inside the chat can help when you do not share a language; the original message stays visible so you can compare. Spoken audio on calls and voice notes is not auto-translated. Calls are optional, start only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting.'],
    ],
    faqs: [
      ['Does Sigo show my exact location?', 'No. Nearby discovery uses approximate distance only, and your address is never shared with other users.'],
      ['Can I ask someone to book a hotel for me?', 'Do not send money or share booking details with strangers. Book travel through official providers and keep personal documents private.'],
      ['Is there a public travel feed?', 'No. Sigo has no public review page; conversations stay private.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/chat-with-people-nearby/', label: 'Chat with people nearby' },
      { href: '/en/safety-center/', label: 'Safety centre' },
      { href: '/en/make-friends-online/', label: 'Make friends online' },
    ],
  }),
  page({
    topic: 'hobbyFitness',
    slug: 'fitness-friends-chat',
    title: 'Fitness Buddies Chat — Share Workout Wins and Motivation',
    desc: 'Find an adult fitness buddy on Sigo: swap workout routines, share goals and stay motivated in private chat. Supportive, text-first and 18+ only.',
    h1: 'Share the small workout wins with someone who gets it.',
    intro: 'Staying motivated is easier when you can tell someone about the extra lap, the first pull-up or the week you skipped everything. Sigo offers a private, text-first way to meet another adult who enjoys moving their body in their own way.',
    sections: [
      ['Find a buddy, not a coach', 'Sigo is for conversation, not personal training or medical advice. Chat about what gets you moving: walks, weights, swimming, dance, cycling or simply stretching while a series plays. Ask what they enjoy and what they find hard — both answers make good conversation.'],
      ['Keep it supportive', 'Fitness levels differ, and a private chat works best when nobody is trying to outdo the other. Share progress without turning it into a competition, respect rest days and skip weight or body comments unless those themes are clearly welcome.'],
      ['Do not share your home address on a map', 'If you talk about running routes or gyms, keep specifics general. Sigo uses approximate distance and never shows your exact location. Be careful about sharing a gym name, a regular time or a screenshot that reveals your workplace or neighbourhood.'],
      ['Calls and translation, clearly explained', 'Voice notes work for a quick “I did it!” update, and optional voice or video calls start only from an existing chat when both people agree. Spoken audio is not auto-translated; written messages can be translated while the original stays visible. Any per-minute coin rate is shown before you connect, and coins for virtual gifts are optional.'],
    ],
    faqs: [
      ['Is Sigo a fitness coaching app?', 'No. Sigo is an 18+ social chat app. People may share workout tips as friends, but it is not medical or professional coaching advice.'],
      ['Can I keep the chat text-only?', 'Yes. Text chat always works without calling, and the camera is never required.'],
      ['Does Sigo show my exact location?', 'No. Profiles show only an approximate distance, never your address.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: COMMON_LINKS,
  }),
  page({
    topic: 'lifeExpat',
    slug: 'expat-friends-chat',
    title: 'Expat Chat Online — Make Adult Friends in a New City',
    desc: 'Moved to a new city or country? Meet other adults on Sigo for private chat about expat life, languages and finding your feet. 18+, feed optional.',
    h1: 'New country, new city — find an adult to talk it through.',
    intro: 'Moving somewhere new can feel exciting and lonely in the same week. Sigo gives you a quiet, private place to meet other adults nearby or from around the world, ask everyday questions and start a conversation without the noise of a public timeline.',
    sections: [
      ['Talk about the small stuff first', 'You do not need to arrive with a full social plan. Simple openers work: “How long have you been here?”, “What do you miss most from where you grew up?” or “What should someone new try first in this city?” People often enjoy being asked about what they have learned.'],
      ['Practice the local language without pressure', 'If you are still learning the language, type what you can in written messages and use in-chat translation while keeping the original visible. Ask the other person to correct one phrase gently instead of turning the conversation into a formal lesson, and be honest when you switch back to a language you know better.'],
      ['No public expat feed or community room', 'Sigo has an optional feed, group rooms you join by choice and no follower counts. You browse profiles by approximate distance and shared interests, then talk privately. That makes it easier to ask a slightly awkward question about paperwork, housing or making friends without a crowd watching.'],
      ['Your location stays approximate', 'Profiles never show your exact address or position. Do not share your workplace, new flat or immigration documents with someone you just met. Age confirmation is required, Sigo is for adults 18+, and you can block or report from profiles and chats.'],
      ['Calls are a later step, not a rule', 'Texting can be enough for as long as you like. Voice or video calls start only from an existing chat when both people agree, camera-free voice is possible, and any per-minute coin rate is shown before connecting. Spoken audio is not auto-translated.'],
    ],
    faqs: [
      ['Is Sigo only for people who just moved?', 'No. It is for adults nearby and around the world, whether they are locals, long-term residents or new arrivals.'],
      ['Will people see my exact location?', 'No. Sigo shows only an approximate distance and never shares your exact address.'],
      ['Can I use Sigo to practise a new language?', 'Yes. Written messages can be translated in chat while the original stays visible; spoken call audio is not auto-translated.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/chat-with-people-nearby/', label: 'Chat with people nearby' },
      { href: '/en/language-exchange-chat/', label: 'Language exchange chat' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  }),
  page({
    topic: 'lifeNightShift',
    slug: 'night-shift-chat',
    title: 'Night Shift Chat — Talk to People Awake at Your Hours',
    desc: 'Working nights or up at odd hours? Meet adults on Sigo who are awake too: private text chat, written translation and optional calls. 18+.',
    h1: 'Talk to someone who is awake at your 3 a.m.',
    intro: 'Night shifts can be quiet in a way daytime schedules are not. Sigo lets adults on odd hours find someone nearby or in another time zone for private chat during breaks — with no pressure to turn on a camera.',
    sections: [
      ['Breaks are better with company', 'Open with your situation: “On a night shift and taking a break — are you working or just awake?”, “What do you do during your quietest hour?” or “What is the best night-shift snack?” People who are also awake often reply quickly and understand the strange rhythm of the day.'],
      ['Time zones are part of the conversation', 'You may be talking to another night-shift worker across the city or to someone in a different country whose afternoon is your midnight. Ask what time it is where they are and what their day looks like — it is an easy, natural topic instead of small talk.'],
      ['No room you have to join, no camera requirement', 'Sigo is built for private conversation; live rooms exist but no one has to host or perform. Your conversation stays private between two adults, and texting works without a camera or microphone. If someone is not replying, they may simply be working; do not send repeated messages.'],
      ['Written translation when you are tired', 'Typing in your own language and using in-chat translation for written messages can help when you are too tired for perfect grammar; the original text stays visible. Spoken audio is not auto-translated. Calls are optional, start only from an existing chat when both people agree, and any per-minute coin rate is shown before connecting.'],
    ],
    faqs: [
      ['Is there a public night chat room?', 'You browse profiles and message privately first; open live rooms are listed in the app when a host starts one.'],
      ['Can I chat without a camera on a night shift?', 'Yes. Text chat works with no camera or microphone, and you can decline any call.'],
      ['Does Sigo translate voice calls?', 'No. In-chat translation works on written messages while the original stays visible; spoken audio is not auto-translated.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/night-chat/', label: 'Night chat' },
      { href: '/en/chat-without-camera/', label: 'Chat without camera' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  }),
  page({
    topic: 'lifePenPal',
    slug: 'pen-pal-online-adults',
    title: 'Pen Pal for Adults — Slow Private Chat Online',
    desc: 'Want a pen pal for adults? Use Sigo for private text-first chats, share everyday life and keep written translation visible. 18+ only, no public wall.',
    h1: 'A pen pal for adults who likes long, unhurried chats.',
    intro: 'A good pen pal relationship is less about constant messages and more about having someone to tell the small stories to. Sigo is designed for private, text-first conversation — a modern pen-pal feeling without a public profile wall or follower count.',
    sections: [
      ['Start with one good question', 'Pen pals do not need dramatic introductions. Try: “What is something small that made your week better?”, “What is a hobby you picked up recently?” or “What is a place you would like to see one day?” Answer their question properly too — one thoughtful paragraph beats five one-word replies.'],
      ['Let the conversation stay slow', 'You do not have to answer instantly or chat every day. A pen-pal style works best when both people reply when they have time, and nobody keeps score. If you want to pause or stop writing, that is allowed; no explanation is required.'],
      ['Private by default, honest by design', 'Sigo has an optional feed, no follower count and live rooms you join by choice. Your messages stay in your private conversation. Be careful with sensitive personal details until you trust someone, never send money to an online pen pal, and use block or report if anything feels wrong.'],
      ['Languages, voices and boundaries', 'If your pen pal writes in another language, in-chat translation can help with written messages while the original stays visible; spoken audio on voice notes and calls is not auto-translated. Voice or video calls are optional, start only from an existing chat when both adults agree, and any per-minute coin rate is shown before connecting.'],
    ],
    faqs: [
      ['Is Sigo a traditional mail-by-post pen pal service?', 'No. Messages are delivered through the Sigo chat app, not by postal mail or timed letters. The pace is up to you and your chat partner.'],
      ['Can I use Sigo translation with a pen pal?', 'Yes. Written messages can be translated in chat while the original stays visible. Spoken audio is not auto-translated.'],
      ['Is private chat free on Sigo?', 'Downloading Sigo, browsing profiles and sending private messages are free. Coins for virtual gifts and extras are optional.'],
      ['Who can use Sigo?', 'Sigo is for adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/language-exchange-chat/', label: 'Language exchange chat' },
      { href: '/en/private-messaging/', label: 'Private messaging' },
      { href: '/en/safety-center/', label: 'Safety centre' },
    ],
  }),
  page({
    topic: 'lifeIntrovert',
    slug: 'introvert-friends-online',
    title: 'Online Chat for Introverts — Low-Pressure Ways to Meet People',
    desc: 'A text-first way to meet adults on Sigo: chat privately at your own pace, keep the camera off and skip the pressure of feeds and group chat. 18+.',
    h1: 'Meet people by text first, at a pace that does not drain you.',
    intro: 'Meeting new people can feel exhausting when every app expects you to perform on camera or keep up with a public feed. Sigo is built around private written conversation, so you can read a profile, think before replying and move to a call only if you actually want to.',
    sections: [
      ['Read first, reply later', 'Your profile and other people’s profiles show a short bio and interests, not a popularity score. Browse without pressure, open a profile that seems interesting and send a message when you have something to say. There is no streak to maintain and no feed demanding a post.'],
      ['Low-pressure openers', 'Try one specific question: “What is a hobby you could talk about for an hour?” or “What are you watching or reading this week?” Short, kind and curious beats clever. If you need a moment to think, that is fine — conversations on Sigo do not have to be instant.'],
      ['Camera off is completely normal', 'Texting works without a camera or microphone. Voice notes and voice calls are optional, video is never required, and you can decline a call or leave a chat without explaining. Calls start only from an existing chat when both people agree.'],
      ['Quiet boundaries still count', 'Sigo is an 18+ community. You can control who can message you, block or report from profiles and chats, and keep your exact location private — discovery uses approximate distance only. In-chat translation is available for written messages while the original stays visible; spoken audio is not auto-translated.'],
    ],
    faqs: [
      ['Is Sigo only for introverts?', 'No. Sigo is for any adult 18+ who prefers private, text-first conversations. The app does not label people as introverts or extroverts.'],
      ['Do I have to video call?', 'No. Video is optional and never required. Text chat, voice notes and voice-only calls are available, and you can decline any call.'],
      ['Can I pause a conversation?', 'Yes. You can stop replying or leave a chat at any time, and you can block or report if someone makes you uncomfortable.'],
      ['Is Sigo for adults only?', 'Yes. Sigo is for adults aged 18 and over.'],
    ],
    links: [
      { href: '/en/chat-without-camera/', label: 'Chat without camera' },
      { href: '/en/private-messaging/', label: 'Private messaging' },
      { href: '/en/first-message-ideas/', label: 'First message ideas' },
    ],
  }),
];

for (const [index, item] of HOBBY_LANDINGS.entries()) {
  const siblings = [1, 2, 3].map((offset) => HOBBY_LANDINGS[(index + offset) % HOBBY_LANDINGS.length]);
  item.links = [
    ...(item.links || []),
    ...siblings.map((sibling) => ({
      href: `/en/${sibling.slug}/`,
      label: sibling.h1,
    })),
  ];
}

export const HOBBY_TOPICS = HOBBY_LANDINGS.map((item) => item.topic);
