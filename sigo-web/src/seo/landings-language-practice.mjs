// Language-practice landing pages (English first wave).
// Each page targets one learning language and is written from hand-authored
// per-language data (phrases, culture notes, reasons to practise) so the pages
// are not thin copies of one template.

const TARGETS = [
  {
    key: 'English',
    slug: 'practice-english-speaking',
    topic: 'practiceEnglish',
    native: 'English',
    phrases: [
      ['Hi, how are you?', 'a casual hello that invites a short reply'],
      ['What do you like to do in your free time?', 'an easy open question about hobbies'],
      ['Nice to meet you.', 'a friendly way to close the introduction'],
    ],
    why: 'English is the default bridge language for many people online, so regular low-pressure chats help you think faster without a lesson plan.',
    culture: 'English chat is often casual: “Hi” works, contractions are common and a well-placed emoji can soften the tone. Spelling and slang vary across the US, UK, Australia and beyond, so ask if a word looks unfamiliar instead of assuming it is a mistake.',
  },
  {
    key: 'Spanish',
    slug: 'practice-spanish-speaking',
    topic: 'practiceSpanish',
    native: 'Español',
    phrases: [
      ['Hola, ¿cómo estás?', 'a warm, everyday greeting'],
      ['¿Qué te gusta hacer en tu tiempo libre?', 'ask what someone enjoys doing'],
      ['Mucho gusto.', 'nice to meet you'],
    ],
    why: 'Spanish rewards rhythm and repetition; a few relaxed messages each day build confidence faster than memorising lists alone.',
    culture: 'Spanish is spoken across many countries, each with its own rhythm and vocabulary. “Tú” is friendly and “usted” is more respectful; when in doubt, start with a simple greeting and let the other person suggest which form feels natural.',
  },
  {
    key: 'Turkish',
    slug: 'practice-turkish-speaking',
    topic: 'practiceTurkish',
    native: 'Türkçe',
    phrases: [
      ['Merhaba, nasılsın?', 'hello, how are you?'],
      ['Boş zamanlarında ne yapmayı seversin?', 'what do you like doing in your free time?'],
      ['Tanıştığımıza memnun oldum.', 'pleased to meet you'],
    ],
    why: 'Turkish is very alive in chat — suffixes and daily expressions stick when you see them in real messages rather than drills.',
    culture: '“Merhaba” is a safe, friendly hello in most settings. “Sen” is informal and “siz” is more polite with strangers or older speakers; a short “Nasılsın?” often invites a warm reply, and people usually appreciate an honest attempt at Turkish.',
  },
  {
    key: 'Arabic',
    slug: 'practice-arabic-speaking',
    topic: 'practiceArabic',
    native: 'العربية',
    phrases: [
      ['مرحبًا، كيف حالك؟', 'hello, how are you?'],
      ['ما الذي تحب فعله في وقت فراغك؟', 'what do you like doing in your free time?'],
      ['تشرفت بمعرفتك.', 'pleased to meet you'],
    ],
    why: 'Written Arabic opens doors across many countries; seeing how people actually phrase greetings and follow-up questions helps more than textbook dialogues alone.',
    culture: 'Arabic has many regional dialects and a shared modern standard used in writing. Text runs right to left, and greetings can be longer and warmer than in English; asking which dialect or country someone is from is a natural conversation starter.',
  },
  {
    key: 'French',
    slug: 'practice-french-speaking',
    topic: 'practiceFrench',
    native: 'Français',
    phrases: [
      ['Bonjour, comment ça va ?', 'hello, how are you?'],
      ['Qu’est-ce que tu aimes faire pendant ton temps libre ?', 'what do you like doing in your free time?'],
      ['Enchanté(e).', 'nice to meet you'],
    ],
    why: 'French sounds and spelling connect through patterns you start noticing once you read short real messages and answer them yourself.',
    culture: '“Bonjour” before a question is basic politeness, and “vous” is safer with people you have just met while “tu” is for friends. Accent marks matter in writing, but people are usually relaxed if you explain you are learning.',
  },
  {
    key: 'German',
    slug: 'practice-german-speaking',
    topic: 'practiceGerman',
    native: 'Deutsch',
    phrases: [
      ['Hallo, wie geht’s?', 'hello, how are you?'],
      ['Was machst du gern in deiner Freizeit?', 'what do you like doing in your free time?'],
      ['Freut mich, dich kennenzulernen.', 'nice to meet you'],
    ],
    why: 'German sentence structure becomes much easier when you use it for small, concrete questions about daily life rather than isolated grammar rules.',
    culture: '“Hallo” is a friendly everyday greeting, while “Guten Tag” sounds a little more formal. “Du” is informal and “Sie” is polite; direct questions are normal in German chat and do not usually mean someone is being blunt.',
  },
  {
    key: 'Portuguese',
    slug: 'practice-portuguese-speaking',
    topic: 'practicePortuguese',
    native: 'Português',
    phrases: [
      ['Olá, como você está?', 'hello, how are you?'],
      ['O que você gosta de fazer no tempo livre?', 'what do you like doing in your free time?'],
      ['Prazer em conhecer você.', 'nice to meet you'],
    ],
    why: 'Portuguese is friendly and melodic; short conversations about music, food and daily routines make new words easy to remember.',
    culture: 'Portuguese sounds different in Brazil and Portugal, and spelling and word choice vary too. “Você” is common in Brazil while “tu” is used in Portugal and some other places; starting with “Olá” and asking about the other person’s region is a friendly move.',
  },
  {
    key: 'Russian',
    slug: 'practice-russian-speaking',
    topic: 'practiceRussian',
    native: 'Русский',
    phrases: [
      ['Привет, как дела?', 'hi, how are you?'],
      ['Что тебе нравится делать в свободное время?', 'what do you like doing in your free time?'],
      ['Приятно познакомиться.', 'nice to meet you'],
    ],
    why: 'Reading short Cyrillic messages in context is the quickest way to get comfortable with the alphabet, and regular chat rewards small daily practice.',
    culture: 'Cyrillic can look intimidating at first, but short messages are fine and many people understand transliteration while you learn the keyboard. “Привет” is informal and “Здравствуйте” is polite; small grammar mistakes rarely stop a friendly conversation.',
  },
  {
    key: 'Hindi',
    slug: 'practice-hindi-speaking',
    topic: 'practiceHindi',
    native: 'हिन्दी',
    phrases: [
      ['नमस्ते, आप कैसे हैं?', 'hello, how are you?'],
      ['खाली समय में आप क्या करना पसंद करते हैं?', 'what do you like doing in your free time?'],
      ['आपसे मिलकर अच्छा लगा।', 'nice to meet you'],
    ],
    why: 'Hindi becomes natural through everyday phrases and a light mix with English; chatting about films, cricket, food or travel keeps practice enjoyable.',
    culture: '“नमस्ते” is a respectful hello across most settings. “आप” is polite and “तुम” is more familiar, and “Hinglish” mixing Hindi with English is extremely common in everyday chat; using Devanagari or Latin letters is usually fine if it feels easier.',
  },
  {
    key: 'Indonesian',
    slug: 'practice-indonesian-speaking',
    topic: 'practiceIndonesian',
    native: 'Bahasa Indonesia',
    phrases: [
      ['Halo, apa kabar?', 'hello, how are you?'],
      ['Apa yang suka kamu lakukan di waktu luang?', 'what do you like doing in your free time?'],
      ['Senang bertemu denganmu.', 'nice to meet you'],
    ],
    why: 'Indonesian is welcoming to learners, and chatting about everyday topics quickly gives you patterns you will hear again and again.',
    culture: 'Indonesian is relaxed and phonetic, and internet slang is common. “Kamu” is informal while “Anda” is more formal; because Indonesia has hundreds of regional languages and cultures, asking about someone’s island or hometown gives you plenty to talk about.',
  },
  {
    key: 'Thai',
    slug: 'practice-thai-speaking',
    topic: 'practiceThai',
    native: 'ภาษาไทย',
    phrases: [
      ['สวัสดี สบายดีไหม', 'hello, how are you?'],
      ['เวลาว่างชอบทำอะไร', 'what do you like doing in your free time?'],
      ['ยินดีที่ได้รู้จัก', 'nice to meet you'],
    ],
    why: 'Thai tones and polite particles are easier to notice when you read and answer short messages at your own pace, then ask for clarification in writing.',
    culture: 'Thai text does not use spaces between every word, and polite particles like “ครับ” (khrap) and “ค่ะ/คะ” (kha) add warmth at the end of sentences. “สวัสดี” is a safe hello; learning one polite particle shows real effort.',
  },
  {
    key: 'Japanese',
    slug: 'practice-japanese-speaking',
    topic: 'practiceJapanese',
    native: '日本語',
    phrases: [
      ['こんにちは、元気ですか？', 'hello, how are you?'],
      ['休みの日は何をするのが好きですか？', 'what do you like doing on your days off?'],
      ['はじめまして、よろしくお願いします。', 'nice to meet you, please treat me well'],
    ],
    why: 'Japanese politeness feels manageable once you practise short, useful sentences with real people instead of trying to master every form at once.',
    culture: 'Politeness levels matter in Japanese: “です/ます” forms are a safe start with new people, while casual speech comes later. “はじめまして” is used at a first meeting, and “こんにちは” works as a general hello; short, clear sentences are perfectly fine.',
  },
  {
    key: 'Korean',
    slug: 'practice-korean-speaking',
    topic: 'practiceKorean',
    native: '한국어',
    phrases: [
      ['안녕하세요, 잘 지내세요?', 'hello, how are you?'],
      ['여가 시간에 무엇을 하는 걸 좋아하세요?', 'what do you like doing in your free time?'],
      ['만나서 반갑습니다.', 'nice to meet you'],
    ],
    why: 'Korean honorifics make more sense when you see how people actually greet each other; starting with polite phrases builds a solid base.',
    culture: '“안녕하세요” is a polite hello, and honorifics depend on age and relationship. Starting politely avoids awkwardness, and asking how to address someone is seen as considerate; you do not need perfect grammar to be friendly.',
  },
  {
    key: 'Chinese',
    slug: 'practice-chinese-speaking',
    topic: 'practiceChinese',
    native: '中文',
    phrases: [
      ['你好，你好吗？', 'hello, how are you?'],
      ['你空闲的时候喜欢做什么？', 'what do you like doing in your free time?'],
      ['很高兴认识你。', 'nice to meet you'],
    ],
    why: 'Chinese characters stick better through meaningful short conversations, especially when you compare them with messages you can reread in chat.',
    culture: 'Mandarin Chinese has simplified and traditional characters, and people from different regions may use different words for the same thing. “你好” is a safe hello and “您好” is more formal; asking whether someone prefers simplified or traditional text is a thoughtful question.',
  },
  {
    key: 'Filipino',
    slug: 'practice-tagalog-speaking',
    topic: 'practiceFilipino',
    native: 'Tagalog',
    phrases: [
      ['Kumusta, kumusta ka?', 'hello, how are you?'],
      ['Ano ang gusto mong gawin sa bakanteng oras?', 'what do you like doing in your free time?'],
      ['Ikinagagalak kitang makilala.', 'nice to meet you'],
    ],
    why: 'Filipino chat is often warm and playful; mixing Tagalog with English lets you start immediately and pick up natural expressions as you go.',
    culture: 'Tagalog is mixed with English in everyday “Taglish” chat, so switching between the two is normal. “Kumusta?” works as a friendly hello, and regional languages are also widely spoken; being polite and cheerful matters more than perfect grammar.',
  },
  {
    key: 'Malay',
    slug: 'practice-malay-speaking',
    topic: 'practiceMalay',
    native: 'Bahasa Melayu',
    phrases: [
      ['Helo, apa khabar?', 'hello, how are you?'],
      ['Apa yang anda suka buat pada waktu lapang?', 'what do you like doing in your free time?'],
      ['Selamat berkenalan.', 'nice to meet you'],
    ],
    why: 'Malay is approachable for beginners, and chatting about food, travel and daily routines gives you reusable phrases fast.',
    culture: '“Helo” or “Apa khabar?” is a friendly opener, and “anda” is more formal than “awak” or “kamu”. Malay is close to Indonesian in many everyday words, but local slang and cultural norms differ, so ask rather than assume.',
  },
  {
    key: 'Persian',
    slug: 'practice-persian-speaking',
    topic: 'practicePersian',
    native: 'فارسی',
    phrases: [
      ['سلام، حال شما چطور است؟', 'hello, how are you?'],
      ['در اوقات فراغت چه کاری را دوست دارید انجام دهید؟', 'what do you like doing in your free time?'],
      ['از آشنایی با شما خوشحالم.', 'nice to meet you'],
    ],
    why: 'Persian has a rich, courteous conversational style; short friendly messages teach you the rhythm of polite replies and everyday expressions.',
    culture: 'Persian (Farsi) is written right to left, and spelling can vary in informal chat. “سلام” is a warm hello, “شما” is polite while “تو” is informal, and gentle courtesy (“taarof”) is part of everyday conversation; friendly effort is appreciated.',
  },
];

function buildPage(item, index) {
  const name = item.key;
  const nativeSuffix = item.native && item.native !== name ? ` (${item.native})` : '';
  const phraseLine = item.phrases
    .map(([phrase, meaning]) => `“${phrase}” — ${meaning}`)
    .join('; ');
  const siblings = [
    TARGETS[(index + 1) % TARGETS.length],
    TARGETS[(index + 2) % TARGETS.length],
    TARGETS[(index + 3) % TARGETS.length],
  ];
  return {
    key: `en-${item.topic}`,
    language: 'en',
    topic: item.topic,
    slug: item.slug,
    updated: '2026-12-17',
    meta: {
      title: `${name} Speaking Practice Online — Private Chat on Sigo`,
      description: `Practise ${name} in private chats on Sigo, an 18+ app. Use simple real phrases, keep written translation visible and keep calls optional when both agree.`,
    },
    h1: `Practise ${name} in real conversations${nativeSuffix}, on your terms.`,
    intro: `${item.why} Sigo is an 18+ social chat app rather than a classroom or a tutor marketplace: you browse profiles, send a private message and practise ${name} at a pace that feels comfortable for you.`,
    sections: [
      {
        h: `Why ${name} practice works better in a real chat`,
        p: `${item.why} One short exchange can teach you more about natural rhythm than a long list of isolated words, because you can see how a reply actually lands and adjust next time.`,
      },
      {
        h: `Simple ${name} phrases to open with`,
        p: `Start small and friendly: ${phraseLine}. Copy the phrase, add a short question in your own words and give the other person time to answer. Nobody expects perfect grammar from a learner — curiosity and politeness go much further.`,
      },
      {
        h: `A little ${name} etiquette goes a long way`,
        p: item.culture,
      },
      {
        h: 'Keep the original visible while you learn',
        p: `Sigo offers in-chat translation for written messages while the original text stays visible, so you can compare meanings and ask a follow-up question. Spoken audio on voice notes and calls is not auto-translated, and photos are not translated for you, so type key ${name} phrases in written chat when you want to check them.`,
      },
      {
        h: 'Practise safely and at your own pace',
        p: 'Sigo is for adults aged 18 and over. Profiles are discovered by approximate distance and interests, not by random roulette, and there is no public feed. Calls are optional: a voice or video call starts only from an existing chat when both people agree, and any per-minute coin rate is shown before connecting. You can keep the camera off, stay in text, or block and report at any time.',
      },
    ],
    linksTitle: 'More language practice and chat guides',
    links: [
      { href: '/en/language-exchange-chat/', label: 'Language exchange chat' },
      { href: '/en/automatic-translation-chat/', label: 'How written chat translation works' },
      { href: '/en/safety-center/', label: 'Safety centre' },
      ...siblings.map((sibling) => ({
        href: `/en/${sibling.slug}/`,
        label: `Practise ${sibling.key}`,
      })),
    ],
    faqs: [
      {
        q: `Is Sigo a ${name} course or tutoring app?`,
        a: `No. Sigo is an 18+ social chat app, not a classroom or tutor marketplace. You can use it to chat with people from other countries and practise ${name} informally, but a native-speaker partner is never guaranteed.`,
      },
      {
        q: `Does Sigo translate spoken ${name} on calls?`,
        a: 'No. In-chat translation works on written messages and keeps the original visible. Spoken audio on voice notes and calls is not auto-translated, and photos are not translated.',
      },
      {
        q: `Is ${name} practice on Sigo free?`,
        a: 'Downloading Sigo, browsing profiles and sending private messages are free. Optional coins are used for virtual gifts and extras, and any per-minute call rate is shown before connecting.',
      },
      {
        q: 'Who can use Sigo?',
        a: 'Sigo is for adults aged 18 and over. Age confirmation is required at sign-up, and accounts that break this rule are removed.',
      },
    ],
  };
}

export const LANGUAGE_PRACTICE_TOPICS = TARGETS.map((item) => item.topic);
export const LANGUAGE_PRACTICE_LANDINGS = TARGETS.map((item, index) => buildPage(item, index));
