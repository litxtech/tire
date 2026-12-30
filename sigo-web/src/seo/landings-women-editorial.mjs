// Handcrafted women-focused editorial pages for Africa and priority markets.
// Each page has its own angle and copy instead of being a template swap of a
// city page. Copy states the real translation limits (written messages only,
// original stays visible, spoken audio is not auto-translated), optional
// coins/VIP and published earning terms (60% creator share, $20 minimum,
// 72-hour hold, weekly Monday batch with KYC, no income guarantee).

import { getLanguage } from './languages/index.mjs';

const blog = (lang, slug) => `/${lang}/${getLanguage(lang).slugs.blog}/${slug}/`;
const link = (href, label) => ({ href, label });
const UPDATED = '2026-12-17';

export const WOMEN_EDITORIAL_LANDINGS = [
  // ============================================================ Africa hubs
  {
    key: 'women-editorial-africa-en',
    language: 'en',
    topic: 'women-africa-editorial',
    slug: 'africa-women-private-chat',
    updated: UPDATED,
    meta: {
      title: 'African women, borderless chat: private, translated, on your terms',
      description:
        'For African women who want private adult chat across borders: translated written messages, consent-only calls, an optional feed and honest earning rules.',
    },
    h1: 'African women, borderless chats: talk privately, in your language.',
    intro:
      'From Lagos and Nairobi to Accra, Johannesburg, Abidjan and Dakar, Sigo connects adults in private conversation, with an optional feed. Written messages can be translated in chat, calls happen only when both people agree, and you decide who stays in your inbox.',
    quickFacts: ['18+ adults only', 'Feed is optional', 'Translated written chat', 'Calls only by mutual consent'],
    sections: [
      {
        h: 'One app, many languages across the continent',
        p: 'Africa is not one language or one city. Sigo lets you write in yours and read the other person\'s written message through in-chat translation, with the original kept visible. Swahili, French, English, Portuguese, Arabic and local expressions can still surprise a translator, so keep sentences short and ask when a phrase matters.',
      },
      {
        h: 'Built for women who want privacy first',
        p: 'There is no audience to perform for. You browse profiles, open a private chat, share only what you choose, and see an approximate location rather than a pinpoint. If anyone pressures you for money, photos or personal details, block and report them — no explanation owed.',
      },
      {
        h: 'Calls and voice notes are optional, never automatic translation',
        p: 'Voice notes and video or voice calls help you hear tone, but Sigo does not turn spoken audio into translated speech automatically. Calls can start only from an existing chat when both adults agree, and the per-minute coin rate is shown before connecting.',
      },
      {
        h: 'Free basics, optional extras and clear earning rules',
        p: 'Downloading, browsing and private written chat are free. Coins are optional in-app credits for gifts and extras, and VIP is an optional subscription; neither is a bank balance. For creators who choose paid calls, the published terms are 60% creator share, a $20 minimum withdrawal after a 72-hour hold, weekly payout batches on Monday with KYC, and no income guarantee.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo free for women in Africa?',
        a: 'Yes. Downloading the app, browsing profiles, private written chat and in-chat translation for written messages are free. Coins for gifts and extras and the VIP subscription are optional.',
      },
      {
        q: 'Does Sigo translate live voice calls?',
        a: 'No. In-chat translation covers written messages; spoken audio on voice notes or calls is not automatically translated. You can hear tone by voice and type key points in your language to translate in the chat.',
      },
      {
        q: 'How do paid calls and withdrawals work?',
        a: 'Paid calls are optional and need both adults\' consent. Creators keep 60%; the minimum withdrawal is $20 after a 72-hour hold, payouts are processed weekly on Monday with KYC, and income is not guaranteed.',
      },
      {
        q: 'Which African countries have local pages?',
        a: 'Country and city pages exist for Nigeria, Kenya, Ghana, South Africa, Ethiopia, Tanzania, Uganda, Zimbabwe, Angola, Mozambique, Cape Verde, Guinea-Bissau, Côte d\'Ivoire, Senegal, Cameroon, DR Congo, Madagascar, Mali, Algeria, Tunisia, Egypt, Morocco, Libya, Sudan and Somalia.',
      },
    ],
    linksTitle: 'Explore African women\'s pages and guides',
    links: [
      link('/en/nigeria/', 'Nigeria'),
      link('/en/kenya/', 'Kenya'),
      link('/en/ghana/', 'Ghana'),
      link('/en/south-africa/', 'South Africa'),
      link('/en/ethiopia/', 'Ethiopia'),
      link('/en/tanzania/', 'Tanzania'),
      link('/en/uganda/', 'Uganda'),
      link('/en/zimbabwe/', 'Zimbabwe'),
      link('/en/lagos-women-private-chat/', 'Lagos women'),
      link('/en/nairobi-women-private-chat/', 'Nairobi women'),
      link('/en/accra-women-chat-translate/', 'Accra women'),
      link('/en/johannesburg-women-chat-safety/', 'Johannesburg women'),
      link('/fr/afrique-femmes-chat-prive/', 'Afrique en français'),
      link(blog('en', 'why-women-choose-sigo-private-chat'), 'Why women choose Sigo'),
      link(blog('en', 'translated-chat-keep-your-tone'), 'Translated chat guide'),
      link(blog('en', 'cross-language-calls-speak-by-voice-translate-in-text'), 'Cross-language calls'),
      link('/en/earn-coins-on-sigo-women/', 'Paid calls and earning rules'),
      link('/en/safety-center/', 'Safety center'),
    ],
  },
  {
    key: 'women-editorial-africa-fr',
    language: 'fr',
    topic: 'women-africa-editorial',
    slug: 'afrique-femmes-chat-prive',
    updated: UPDATED,
    meta: {
      title: 'Femmes d\'Afrique : chat privé, traduit, avec un fil optionnel | Sigo',
      description:
        'Pour les femmes d\'Afrique qui veulent un chat privé entre adultes : messages écrits traduits, appels avec consentement, avec un fil optionnel et règles de gain claires.',
    },
    h1: 'Femmes d\'Afrique : converser en privé, dans votre langue.',
    intro:
      'De Dakar à Abidjan, Douala, Kinshasa et Antananarivo, Sigo réunit des adultes en conversation privée, loin d\'un fil public. Les messages écrits peuvent être traduits dans le chat, les appels n\'ont lieu que si les deux personnes sont d\'accord, et vous choisissez qui reste dans votre boîte.',
    quickFacts: ['Réservé aux 18+', 'Aucun fil public', 'Traduction écrite', 'Appels sur accord mutuel'],
    sections: [
      {
        h: 'Plusieurs langues, un seul espace privé',
        p: 'L\'Afrique francophone parle français, wolof, bambara, lingala, malgache et bien d\'autres langues. Écrivez dans la vôtre et laissez la traduction du chat vous aider à lire les messages écrits, l\'original restant visible. Les expressions locales et l\'argot passent parfois mal : phrases courtes et questions simples valent mieux que les suppositions.',
      },
      {
        h: 'La confidentialité avant tout',
        p: 'Le fil est optionnel, pas de spectacle. Vous parcourez les profils, ouvrez un chat privé et ne partagez que ce que vous voulez. La localisation reste approximative. Face à une demande d\'argent, de photos intimes ou d\'informations personnelles, bloquez et signalez sans vous justifier.',
      },
      {
        h: 'Voix et appels : utiles pour le ton, pas traduits automatiquement',
        p: 'Les notes vocales et les appels aident à entendre le ton, mais Sigo ne convertit pas automatiquement la parole en voix traduite. Un appel ne commence que depuis un chat existant, avec l\'accord des deux adultes, et le tarif par minute en coins s\'affiche avant la connexion.',
      },
      {
        h: 'Gratuit pour l\'essentiel, options claires et règles de gain publiques',
        p: 'Télécharger l\'application, parcourir les profils et discuter par écrit est gratuit. Les coins sont des crédits optionnels dans l\'application pour cadeaux et extras, et le VIP un abonnement optionnel. Pour les créatrices qui choisissent les appels payants : 60 % pour elles, retrait minimum de 20 USD après 72 h de rétention, paiements hebdomadaires le lundi avec KYC, sans garantie de revenus.',
      },
    ],
    faqs: [
      {
        q: 'Sigo est-il gratuit pour les femmes en Afrique francophone ?',
        a: 'Oui. Téléchargement, navigation, chat écrit privé et traduction des messages écrits sont gratuits. Les coins et le VIP restent optionnels.',
      },
      {
        q: 'La traduction fonctionne-t-elle pendant les appels ?',
        a: 'Non. La traduction du chat porte sur les messages écrits ; le son des notes vocales et appels n\'est pas traduit automatiquement. Vous pouvez écouter le ton par la voix puis écrire les points clés dans votre langue pour les traduire dans le chat.',
      },
      {
        q: 'Comment sont réglés les appels payants ?',
        a: 'Les appels payants sont optionnels et supposent l\'accord des deux adultes. La créatrice garde 60 %, le retrait minimum est de 20 USD après 72 h, les paiements sont traités chaque lundi avec KYC, sans garantie de revenu.',
      },
      {
        q: 'Quels pays africains sont couverts ?',
        a: 'Des pages pays et villes existent pour le Sénégal, la Côte d\'Ivoire, le Cameroun, la RDC, Madagascar, le Mali, le Maroc, l\'Algérie, la Tunisie, l\'Égypte, la Libye, le Soudan, la Somalie ainsi que le Nigeria, le Kenya, le Ghana, l\'Afrique du Sud, l\'Éthiopie, la Tanzanie, l\'Ouganda, le Zimbabwe, l\'Angola, le Mozambique, le Cabo Verde et la Guinée-Bissau.',
      },
    ],
    linksTitle: 'Pages et guides pour les femmes d\'Afrique',
    links: [
      link('/fr/senegal/', 'Sénégal'),
      link('/fr/cote-divoire/', 'Côte d\'Ivoire'),
      link('/fr/cameroun/', 'Cameroun'),
      link('/fr/rdc/', 'RDC'),
      link('/fr/madagascar/', 'Madagascar'),
      link('/fr/mali/', 'Mali'),
      link('/fr/abidjan-femmes-chat-prive/', 'Abidjan'),
      link('/fr/dakar-femmes-chat-prive/', 'Dakar'),
      link(blog('fr', 'pourquoi-les-femmes-choisissent-sigo'), 'Pourquoi choisir Sigo'),
      link(blog('fr', 'chat-traduit-sans-perdre-le-ton'), 'Chat traduit'),
      link(blog('fr', 'appels-entre-langues-voix-et-texte-traduit'), 'Appels entre langues'),
      link('/fr/gagner-des-coins-sur-sigo-femmes/', 'Appels payants et gains'),
      link('/fr/centre-de-securite/', 'Centre de sécurité'),
    ],
  },
  {
    key: 'women-editorial-africa-pt',
    language: 'pt',
    topic: 'women-africa-editorial',
    slug: 'africa-mulheres-chat-privado',
    updated: UPDATED,
    meta: {
      title: 'Mulheres de África: chat privado, traduzido, com feed opcional | Sigo',
      description:
        'Para mulheres africanas que querem chat adulto privado: mensagens escritas traduzidas, chamadas com consentimento, com feed opcional e regras de ganho claras.',
    },
    h1: 'Mulheres de África: conversar em privado, na vossa língua.',
    intro:
      'De Luanda a Maputo, Bissau e Praia, o Sigo junta adultos em conversa privada, longe de uma vitrine pública. As mensagens escritas podem ser traduzidas no chat, as chamadas só acontecem quando ambas as pessoas concordam, e você escolhe quem fica na sua caixa de mensagens.',
    quickFacts: ['Só adultos 18+', 'Feed opcional', 'Tradução de texto', 'Chamadas com acordo mútuo'],
    sections: [
      {
        h: 'Muitas línguas, um espaço privado',
        p: 'Angola, Moçambique, Cabo Verde e Guiné-Bissau têm português, crioulo, línguas bantu e sotaques diferentes. Escreva na sua e use a tradução do chat para ler mensagens escritas, mantendo o original visível. Gírias e expressões locais podem perder sentido; frases curtas e perguntas claras ajudam.',
      },
      {
        h: 'Privacidade primeiro, sem exposição pública',
        p: 'O feed é opcional para alimentar. Explore perfis, abra um chat privado e partilhe só o que quiser; a localização é aproximada. Se alguém insistir em dinheiro, fotos íntimas ou dados pessoais, bloqueie e denuncie sem ter de explicar nada.',
      },
      {
        h: 'Voz e chamadas: tom real, sem tradução automática de fala',
        p: 'Notas de voz e chamadas ajudam a ouvir o tom, mas o Sigo não transforma automaticamente fala em voz traduzida. Uma chamada só começa a partir de um chat existente, com acordo das duas pessoas adultas, e o preço por minuto em moedas aparece antes de conectar.',
      },
      {
        h: 'Básico grátis, extras opcionais e regras de ganho publicadas',
        p: 'Baixar o app, explorar perfis e conversar por escrito é grátis. As moedas são créditos opcionais no app para presentes e extras, e o VIP é uma subscrição opcional. Para criadoras que escolhem chamadas pagas: 60% para a criadora, saque mínimo de US$ 20 após retenção de 72 horas, pagamentos semanais às segundas-feiras com KYC, sem garantia de renda.',
      },
    ],
    faqs: [
      {
        q: 'O Sigo é gratuito para mulheres em África?',
        a: 'Sim. Baixar o app, explorar perfis, o chat escrito privado e a tradução de mensagens escritas são gratuitos. Moedas e VIP são opcionais.',
      },
      {
        q: 'A tradução funciona durante chamadas?',
        a: 'Não. A tradução do chat cobre mensagens escritas; o áudio de notas de voz e chamadas não é traduzido automaticamente. Pode ouvir o tom pela voz e escrever os pontos principais na sua língua para traduzir no chat.',
      },
      {
        q: 'Como funcionam chamadas pagas e saques?',
        a: 'Chamadas pagas são opcionais e exigem acordo das duas pessoas adultas. A criadora fica com 60%, o saque mínimo é US$ 20 após 72 horas de retenção, os pagamentos saem semanalmente às segundas-feiras com KYC e não há garantia de renda.',
      },
      {
        q: 'Quais países africanos têm páginas locais?',
        a: 'Existem páginas de país e cidade para Angola, Moçambique, Cabo Verde, Guiné-Bissau, Marrocos, Argélia, Tunísia, Egito, Líbia, Sudão, Somália, Senegal, Costa do Marfim, Camarões, RDC, Madagáscar, Mali, Nigéria, Quénia, Gana, África do Sul, Etiópia, Tanzânia, Uganda e Zimbabué.',
      },
    ],
    linksTitle: 'Páginas e guias para mulheres de África',
    links: [
      link('/pt/angola/', 'Angola'),
      link('/pt/mocambique/', 'Moçambique'),
      link('/pt/cabo-verde/', 'Cabo Verde'),
      link('/pt/guine-bissau/', 'Guiné-Bissau'),
      link('/pt/luanda-mulheres-chat-privado/', 'Luanda'),
      link(blog('pt', 'por-que-mulheres-escolhem-sigo-chat-privado'), 'Por que escolher o Sigo'),
      link(blog('pt', 'chat-traduzido-sem-perder-o-tom'), 'Chat traduzido'),
      link(blog('pt', 'ligacoes-entre-idiomas-voz-e-texto-traduzido'), 'Chamadas entre idiomas'),
      link('/pt/ganhar-dinheiro/', 'Ganhos e chamadas pagas'),
      link('/pt/central-de-seguranca/', 'Central de segurança'),
    ],
  },
  {
    key: 'women-editorial-africa-ar',
    language: 'ar',
    topic: 'women-africa-editorial',
    slug: 'africa-nisa-chat-khass',
    updated: UPDATED,
    meta: {
      title: 'نساء أفريقيا: محادثة خاصة وترجمة مع خلاصة اختيارية | Sigo',
      description:
        'لنساء أفريقيا الباحثات عن محادثة خاصة للبالغين: ترجمة للرسائل المكتوبة، مكالمات برضا الطرفين، بخلاصة اختيارية وقواعد ربح واضحة.',
    },
    h1: 'نساء أفريقيا: تحدثن في الخصوص، وبلغاتكن.',
    intro:
      'من المغرب والجزائر وتونس ومصر إلى السودان والصومال، تجمع Sigo البالغين في محادثة خاصة بعيداً عن الخلاصة العامة. يمكن ترجمة الرسائل المكتوبة داخل المحادثة، والمكالمات لا تبدأ إلا بموافقة الطرفين، وأنتِ تختارين من يبقى في صندوق رسائلكِ.',
    quickFacts: ['للبالغين 18+ فقط', 'بالخلاصة اختيارية', 'ترجمة الرسائل المكتوبة', 'المكالمات برضا الطرفين'],
    sections: [
      {
        h: 'لغات متعددة ومساحة خاصة واحدة',
        p: 'تتنوع لغات أفريقيا بين العربية والأمازيغية والفرنسية والإنجليزية ولغات محلية كثيرة. اكتبي بلغتكِ ودعي ترجمة المحادثة تساعدكِ على قراءة الرسائل المكتوبة مع بقاء الأصل ظاهراً. قد تفقد العامية واللهجة بعض المعنى، لذا الجمل القصيرة والأسئلة الواضحة أفضل من التخمين.',
      },
      {
        h: 'الخصوصية أولاً بلا استعراض عام',
        p: 'الخلاصة اختيارية؛ تعرضين ما تريدينه فقط. تتصفحين الملفات وتفتحين محادثة خاصة وتشاركين ما تختارينه فقط، والموقع يظهر تقريبياً. إذا ألحّ أحد على المال أو الصور الخاصة أو المعلومات الشخصية فاحظريه وأبلغي عنه دون تبرير.',
      },
      {
        h: 'الصوت والمكالمات: نبرة حقيقية بلا ترجمة صوتية تلقائية',
        p: 'تساعد الرسائل الصوتية والمكالمات على سماع النبرة، لكن Sigo لا يحول الصوت المنطوق تلقائياً إلى كلام مترجم. تبدأ المكالمة فقط من محادثة قائمة وبموافقة شخصين بالغين، ويُعرض سعر الدقيقة بالعملات قبل الاتصال.',
      },
      {
        h: 'الأساس مجاني والخيارات واضحة وقواعد الربح معلنة',
        p: 'تحميل التطبيق وتصفح الملفات والمحادثة المكتوبة مجاناً. العملات رصيد اختياري داخل التطبيق للهدايا والإضافات، وVIP اشتراك اختياري. للمنشئات اللواتي يخترن المكالمات المدفوعة: 60% للمنشئة، وحد أدنى للسحب 20 دولاراً بعد احتجاز 72 ساعة، ودفعات أسبوعياًة يوم الاثنين مع KYC، وبلا ضمان للدخل.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo مجاني للنساء في أفريقيا؟',
        a: 'نعم. تحميل التطبيق وتصفح الملفات والمحادثة الكتابية الخاصة وترجمة الرسائل المكتوبة مجانية. العملات وVIP اختيارية.',
      },
      {
        q: 'هل تعمل الترجمة أثناء المكالمات؟',
        a: 'لا. ترجمة المحادثة تشمل الرسائل المكتوبة فقط؛ صوت الرسائل الصوتية والمكالمات لا يُترجم تلقائياً. يمكنك سماع النبرة صوتياً ثم كتابة النقاط المهمة بلغتكِ لترجمتها في المحادثة.',
      },
      {
        q: 'كيف تعمل المكالمات المدفوعة والسحب؟',
        a: 'المكالمات المدفوعة اختيارية وتتطلب موافقة الطرفين البالغين. تحتفظ المنشئة بـ60%، والحد الأدنى للسحب 20 دولاراً بعد 72 ساعة، وتُعالج الدفعات أسبوعياً يوم الاثنين مع KYC، ولا يوجد ضمان للدخل.',
      },
      {
        q: 'ما الدول الأفريقية التي لها صفحات محلية؟',
        a: 'توجد صفحات دول ومدن للمغرب والجزائر وتونس ومصر وليبيا والسودان والصومال والسنغال وساحل العاج والكاميرون والكونغو الديمقراطية ومدغشقر ومالي ونيجيريا وكينيا وغانا وجنوب أفريقيا وإثيوبيا وتنزانيا وأوغندا وزيمبابوي وأنغولا وموزمبيق والرأس الأخضر وغينيا بيساو.',
      },
    ],
    linksTitle: 'صفحات وأدلة لنساء أفريقيا',
    links: [
      link('/ar/morocco/', 'المغرب'),
      link('/ar/algeria/', 'الجزائر'),
      link('/ar/tunisia/', 'تونس'),
      link('/ar/egypt/', 'مصر'),
      link('/ar/libya/', 'ليبيا'),
      link('/ar/sudan/', 'السودان'),
      link('/ar/somalia/', 'الصومال'),
      link('/ar/morocco-nisa-tarjama-mahadatha/', 'نساء المغرب'),
      link('/ar/syria-nisa-mahadatha-amina/', 'نساء سوريا'),
      link(blog('ar', 'limadha-nisa-sigo-chat-khass'), 'لماذا تختار النساء Sigo'),
      link(blog('ar', 'chat-mutarjam-hifz-nabritik'), 'دردشة مترجمة'),
      link(blog('ar', 'mukalamat-bi-sawt-wa-nass-mutarjam'), 'مكالمات بين اللغات'),
      link('/ar/kasb-coins-sigo-nisa/', 'المكالمات المدفوعة والأرباح'),
      link('/ar/markaz-al-aman/', 'مركز الأمان'),
    ],
  },

  // ============================================================ Africa spotlights
  {
    key: 'women-editorial-lagos',
    language: 'en',
    topic: 'women-editorial-lagos',
    slug: 'lagos-women-private-chat',
    updated: UPDATED,
    meta: {
      title: 'Lagos women: private chat, translated messages, your own pace | Sigo',
      description:
        'Lagos women, chat privately on Sigo: translated written messages, an optional feed, consent-first calls and optional paid calls with clear rules.',
    },
    h1: 'Lagos is loud. Your inbox doesn\'t have to be.',
    intro:
      'Between work, traffic and family group chats, Lagos women rarely get a quiet space online. Sigo keeps adult conversations private, lets written messages cross languages, and leaves the volume under your control.',
    quickFacts: ['Feed is optional', 'Approximate location', 'Written chat translation', 'Calls are optional'],
    sections: [
      {
        h: 'A private room in a crowded city',
        p: 'Sigo has no audience to perform for. You see profiles, choose who you message and keep your distance settings private; location shows only approximately. Block and report are always available, so you never have to argue your way out of an uncomfortable chat.',
      },
      {
        h: 'Pidgin, Yoruba, Igbo, Hausa, English — translate the text',
        p: 'Write the way you normally type and use in-chat translation to read the other person\'s written message in your language; the original stays visible. Slang and local humour may not carry perfectly, so confirm what matters. Voice notes can carry tone, but spoken audio is not auto-translated.',
      },
      {
        h: 'No public performance, no pressure to call',
        p: 'You are not obliged to answer or jump onto a call. Calls only start from an existing chat when both adults agree, and the per-minute coin cost is shown before you connect. Keep calls short, camera off if you prefer, and leave whenever you want.',
      },
      {
        h: 'Optional earning, honest numbers',
        p: 'If you choose to take paid calls, Sigo\'s published rules are a 60% creator share, a $20 minimum withdrawal after a 72-hour hold, weekly payout batches on Monday and KYC verification. Coins are in-app credits, not cash, and no one should promise you guaranteed income.',
      },
    ],
    faqs: [
      {
        q: 'Do I need to show my exact location in Lagos?',
        a: 'No. Location is shown approximately, and you should avoid sharing your exact address, workplace or daily route with someone you have just met online.',
      },
      {
        q: 'Can I chat with someone who writes another language?',
        a: 'Yes. In-chat translation helps with written messages and keeps the original visible, free of charge. Translation does not cover photos, and spoken audio is not translated automatically.',
      },
      {
        q: 'Is a video call expected?',
        a: 'Never. Calls are optional, start only from an existing chat with both adults agreeing, and show the per-minute coin rate before connecting.',
      },
      {
        q: 'How would I get paid if I take paid calls?',
        a: 'Creators keep 60%, request withdrawal from $20 after a 72-hour hold, complete KYC and receive weekly batch payouts on Monday; income depends on actual calls and is not guaranteed.',
      },
    ],
    linksTitle: 'More for women in Nigeria and across Africa',
    links: [
      link('/en/nigeria/', 'Nigeria'),
      link('/en/nigeria/lagos/', 'Lagos city page'),
      link('/en/africa-women-private-chat/', 'African women hub'),
      link('/en/nairobi-women-private-chat/', 'Nairobi women'),
      link('/en/accra-women-chat-translate/', 'Accra women'),
      link(blog('en', 'why-women-choose-sigo-private-chat'), 'Why women choose Sigo'),
      link(blog('en', 'translated-chat-keep-your-tone'), 'Translated chat guide'),
      link('/en/earn-coins-on-sigo-women/', 'Paid calls and earning rules'),
      link('/en/safety-center/', 'Safety center'),
    ],
  },
  {
    key: 'women-editorial-nairobi',
    language: 'en',
    topic: 'women-editorial-nairobi',
    slug: 'nairobi-women-private-chat',
    updated: UPDATED,
    meta: {
      title: 'Nairobi women: chat across languages with an optional feed | Sigo',
      description:
        'Nairobi women can chat privately on Sigo: translated written messages, an optional feed, calls only with mutual consent, optional coins and honest earning terms.',
    },
    h1: 'Nairobi women: talk across languages, keep your private space.',
    intro:
      'Nairobi runs on English, Swahili, Sheng and home languages from across the region. Sigo gives women a private space to chat as an adult, read written messages through translation and decide when — or whether — to call.',
    quickFacts: ['18+ private chats', 'Feed is optional', 'Approximate location', 'Consent-first calls'],
    sections: [
      {
        h: 'Swahili, Sheng, English and your inbox',
        p: 'Use in-chat translation on written messages and keep the original visible so both sides can check meaning. Sheng and regional slang can twist a translation, so keep sentences short and ask when a joke or plan matters. Photos stay untranslated, and spoken audio on calls or voice notes is not converted to translated speech.',
      },
      {
        h: 'Designed around privacy, not popularity',
        p: 'You never have to build an audience or impress anyone. Profiles, chats and who can contact you stay in your hands; location is only approximate. If someone pushes for money, personal photos or your exact address, use block and report early.',
      },
      {
        h: 'Calls happen when both adults agree',
        p: 'Voice and video calls can start only from a chat you already have and only if both adults agree. The per-minute coin rate is shown before connecting, so there are no surprise charges. Camera off, short calls and leaving early are all normal choices.',
      },
      {
        h: 'If you choose paid calls, know the rules',
        p: 'Downloading, browsing and written chat are free. Paid calls are optional; creators keep 60%, withdrawals start at $20 after a 72-hour hold, payouts run weekly on Monday with KYC, and income is never guaranteed. Coins are optional in-app credits for gifts and extras, not cash.',
      },
    ],
    faqs: [
      {
        q: 'Is the translation free and does it work on calls?',
        a: 'Translation for written messages in the chat is free and keeps the original visible. Spoken audio on calls and voice notes is not translated automatically; you can hear tone by voice and type key points to translate in the chat.',
      },
      {
        q: 'Can someone find my exact neighbourhood?',
        a: 'Location is approximate. Still avoid sending your home address, workplace or daily routine early in a conversation.',
      },
      {
        q: 'Are calls recorded or required?',
        a: 'No. Calls are optional, start only from an existing chat with mutual consent, and you can end a call or chat whenever you like.',
      },
      {
        q: 'What are the withdrawal terms for paid calls?',
        a: 'The published terms are a 60% creator share, $20 minimum withdrawal after a 72-hour hold, weekly payout batches on Monday, KYC verification and no guarantee of earnings.',
      },
    ],
    linksTitle: 'More for women in Kenya and across Africa',
    links: [
      link('/en/kenya/', 'Kenya'),
      link('/en/kenya/nairobi/', 'Nairobi city page'),
      link('/en/africa-women-private-chat/', 'African women hub'),
      link('/en/lagos-women-private-chat/', 'Lagos women'),
      link('/en/accra-women-chat-translate/', 'Accra women'),
      link(blog('en', 'why-women-choose-sigo-private-chat'), 'Why women choose Sigo'),
      link(blog('en', 'cross-language-calls-speak-by-voice-translate-in-text'), 'Cross-language calls'),
      link('/en/earn-coins-on-sigo-women/', 'Paid calls and earning rules'),
      link('/en/safety-center/', 'Safety center'),
    ],
  },
  {
    key: 'women-editorial-accra',
    language: 'en',
    topic: 'women-editorial-accra',
    slug: 'accra-women-chat-translate',
    updated: UPDATED,
    meta: {
      title: 'Accra women: private chat, translated texts and your boundaries | Sigo',
      description:
        'For women in Accra: private adult chat with an optional feed, written-message translation, consent-based calls and clear optional paid-call terms.',
    },
    h1: 'Accra women: your conversation, your boundaries.',
    intro:
      'Accra moves between English, Twi, Ga, Ewe and more. Sigo gives women a private chat space for adult conversation, with translation for written messages and no feed you have to keep up with.',
    quickFacts: ['Feed is optional', 'Written translation', 'Block and report anytime', 'Optional coins and VIP'],
    sections: [
      {
        h: 'Talk in the language you think in',
        p: 'Write in your usual language and use in-chat translation to read written replies in yours; the original stays visible. Local expressions, pidgin and Twi proverbs may not translate neatly, so check anything important. Photos and spoken call audio are not auto-translated.',
      },
      {
        h: 'Privacy is the default setting you control',
        p: 'You browse profiles and start private chats without posting to a crowd. Location is approximate, and block or report works any time someone crosses a line. You do not owe anyone your number, exact area or money to keep a conversation going.',
      },
      {
        h: 'Voice and calls stay optional',
        p: 'Voice notes help you hear tone, while calls begin only from an existing chat when both adults agree. Sigo shows the per-minute coin price before you connect. If a call feels wrong, hang up, block or report — your comfort matters more than politeness.',
      },
      {
        h: 'Free basics and transparent earning terms',
        p: 'Downloading, browsing and private written chat are free; coins for gifts and extras and the VIP subscription are optional. If you opt into paid calls as a creator, the rules are 60% creator share, $20 minimum withdrawal after 72 hours, weekly payouts on Monday with KYC, and no guaranteed income.',
      },
    ],
    faqs: [
      {
        q: 'Does Sigo translate spoken Twi or English on calls?',
        a: 'No. In-chat translation applies to written messages, while spoken audio on calls or voice notes is not automatically translated. Type the key points in your language to translate them in chat.',
      },
      {
        q: 'Can I keep my profile out of public view?',
        a: 'Conversations on Sigo are private, and the feed is optional. Location is shown approximately, and you can block or report anyone at any time.',
      },
      {
        q: 'Are calls free?',
        a: 'Calls are optional and use coins at a per-minute rate shown before you connect. Coins are optional in-app credits, not a bank balance.',
      },
      {
        q: 'How do creator payouts work?',
        a: 'Creators keep 60% of eligible paid-call earnings, can withdraw from $20 after a 72-hour hold, complete KYC and are paid in weekly batches on Monday. Income is never guaranteed.',
      },
    ],
    linksTitle: 'More for women in Ghana and across Africa',
    links: [
      link('/en/ghana/', 'Ghana'),
      link('/en/ghana/accra/', 'Accra city page'),
      link('/en/africa-women-private-chat/', 'African women hub'),
      link('/en/lagos-women-private-chat/', 'Lagos women'),
      link('/en/nairobi-women-private-chat/', 'Nairobi women'),
      link(blog('en', 'why-women-choose-sigo-private-chat'), 'Why women choose Sigo'),
      link(blog('en', 'translated-chat-keep-your-tone'), 'Translated chat guide'),
      link('/en/earn-coins-on-sigo-women/', 'Paid calls and earning rules'),
      link('/en/safety-center/', 'Safety center'),
    ],
  },
  {
    key: 'women-editorial-johannesburg',
    language: 'en',
    topic: 'women-editorial-johannesburg',
    slug: 'johannesburg-women-chat-safety',
    updated: UPDATED,
    meta: {
      title: 'Johannesburg women: safe private chat without public exposure | Sigo',
      description:
        'Private adult chat for women in Johannesburg: an optional feed, approximate location, translated written messages, consent-first calls and clear safety tools.',
    },
    h1: 'Johannesburg women: private conversations, practical safety.',
    intro:
      'In a city of many languages and long commutes, Sigo offers women a private adult chat space with an optional feed, translated written messages and straightforward safety tools.',
    quickFacts: ['Private by default', 'Approximate location', 'Written translation', 'Block and report built in'],
    sections: [
      {
        h: 'Personal safety before popularity',
        p: 'Posting is optional, so you never have to perform for a timeline. Browse profiles, open a private chat and share only what you choose; location appears approximately. Block and report are available immediately, and you can leave any conversation without explaining yourself.',
      },
      {
        h: 'Multilingual written chat, with the original visible',
        p: 'Use free in-chat translation for written messages and check the original whenever a sentence matters. IsiZulu, Sesotho, Afrikaans, English and slang can shift meaning in translation, so confirm names, dates and plans in writing. Spoken audio is not translated automatically.',
      },
      {
        h: 'Calls with clear consent and visible cost',
        p: 'Voice notes and calls can help you hear someone\'s tone. Calls only start from an existing chat when both adults agree, and the per-minute coin rate is displayed before you connect. Start short, keep the camera off if you prefer, and end the call whenever you want.',
      },
      {
        h: 'Optional extras, honest earning figures',
        p: 'The core experience is free: download, browse, private written chat and written translation. Coins for gifts and extras and VIP are optional. For creators taking paid calls: 60% share, $20 minimum withdrawal after a 72-hour hold, weekly payouts on Monday with KYC, and no income guarantee.',
      },
    ],
    faqs: [
      {
        q: 'What safety tools does Sigo offer?',
        a: 'Block and report are available in chats, location is approximate, and posting stays optional. Never send money, passwords or your exact address to someone you met online.',
      },
      {
        q: 'Can I translate messages in isiZulu or Afrikaans?',
        a: 'In-chat translation helps with written messages across languages and keeps the original visible, though slang and dialect can lose nuance. Translation does not apply to photos or spoken call audio.',
      },
      {
        q: 'Do calls need my consent?',
        a: 'Yes. Calls start only from an existing chat when both adults agree, and you can decline or hang up without losing the chat.',
      },
      {
        q: 'What do creators earn on paid calls?',
        a: 'Creators keep 60%; withdrawals start at $20 after a 72-hour hold, payouts are weekly on Monday with KYC, and earnings depend on actual paid calls with no guarantee.',
      },
    ],
    linksTitle: 'More for women in South Africa and across Africa',
    links: [
      link('/en/south-africa/', 'South Africa'),
      link('/en/south-africa/johannesburg/', 'Johannesburg city page'),
      link('/en/africa-women-private-chat/', 'African women hub'),
      link('/en/nairobi-women-private-chat/', 'Nairobi women'),
      link('/en/accra-women-chat-translate/', 'Accra women'),
      link(blog('en', 'why-women-choose-sigo-private-chat'), 'Why women choose Sigo'),
      link(blog('en', 'translated-chat-keep-your-tone'), 'Translated chat guide'),
      link('/en/earn-coins-on-sigo-women/', 'Paid calls and earning rules'),
      link('/en/safety-center/', 'Safety center'),
    ],
  },
  {
    key: 'women-editorial-abidjan',
    language: 'fr',
    topic: 'women-editorial-abidjan',
    slug: 'abidjan-femmes-chat-prive',
    updated: UPDATED,
    meta: {
      title: 'Abidjan : femmes, chat privé et messages traduits sans pression | Sigo',
      description:
        'À Abidjan, les femmes trouvent sur Sigo un chat privé entre adultes : messages écrits traduits, appels avec accord, un fil optionnel et règles de gain claires.',
    },
    h1: 'Abidjan : converser en privé, sans se justifier.',
    intro:
      'Entre français, nouchi et langues locales, Sigo offre aux femmes d\'Abidjan un espace de chat privé entre adultes, avec un fil optionnel à entretenir et avec une traduction pour les messages écrits.',
    quickFacts: ['18+ uniquement', 'Aucun fil public', 'Traduction écrite', 'Appels optionnels'],
    sections: [
      {
        h: 'Le nouchi, le français et les messages traduits',
        p: 'Écrivez comme vous parlez et utilisez la traduction du chat pour lire les messages écrits dans votre langue ; l\'original reste visible. Le nouchi et les expressions locales passent parfois mal la traduction : confirmez ce qui compte. Les photos et le son des appels ne sont pas traduits automatiquement.',
      },
      {
        h: 'La discrétion d\'abord',
        p: 'Le fil est optionnel, pas de spectacle. Vous parcourez les profils, ouvrez un chat privé et décidez de ce que vous partagez. La localisation est approximative et les boutons bloquer et signaler restent à portée de main.',
      },
      {
        h: 'Appels seulement quand les deux veulent',
        p: 'Les notes vocales aident à entendre le ton ; les appels ne démarrent que depuis un chat existant, avec l\'accord des deux adultes, et le tarif par minute en coins s\'affiche avant la connexion. Une caméra coupée ou un appel écourté sont des choix normaux.',
      },
      {
        h: 'Gratuit pour l\'essentiel, règles de gain affichées',
        p: 'Télécharger, parcourir et discuter par écrit est gratuit. Les coins et le VIP sont optionnels. Pour les créatrices qui acceptent des appels payants : 60 % pour elles, retrait minimum de 20 USD après 72 h de rétention, paiements hebdomadaires le lundi avec KYC, sans garantie de revenus.',
      },
    ],
    faqs: [
      {
        q: 'La traduction fonctionne-t-elle avec le nouchi ?',
        a: 'La traduction du chat porte sur les messages écrits et garde l\'original visible. Le nouchi et les expressions locales peuvent perdre du sens : reformulez simplement ou posez une question.',
      },
      {
        q: 'Suis-je obligée d\'accepter un appel ?',
        a: 'Non. Les appels sont optionnels et ne commencent que depuis un chat existant avec l\'accord des deux adultes. Vous pouvez refuser ou raccrocher à tout moment.',
      },
      {
        q: 'Mes coordonnées sont-elles visibles ?',
        a: 'La localisation est approximative. Ne partagez jamais votre adresse exacte, votre lieu de travail ou vos informations bancaires avec une nouvelle connaissance.',
      },
      {
        q: 'Comment se passent les paiements des appels ?',
        a: 'Les créatrices gardent 60 %, demandent un retrait à partir de 20 USD après 72 h, valident leur KYC et sont payées par lot mensuel le 5 ; aucun revenu n\'est garanti.',
      },
    ],
    linksTitle: 'Pour aller plus loin à Abidjan et en Afrique',
    links: [
      link('/fr/cote-divoire/', 'Côte d\'Ivoire'),
      link('/fr/cote-divoire/abidjan/', 'Page ville Abidjan'),
      link('/fr/afrique-femmes-chat-prive/', 'Femmes d\'Afrique'),
      link('/fr/dakar-femmes-chat-prive/', 'Dakar'),
      link(blog('fr', 'pourquoi-les-femmes-choisissent-sigo'), 'Pourquoi choisir Sigo'),
      link(blog('fr', 'chat-traduit-sans-perdre-le-ton'), 'Chat traduit'),
      link('/fr/gagner-des-coins-sur-sigo-femmes/', 'Appels payants et gains'),
      link('/fr/centre-de-securite/', 'Centre de sécurité'),
    ],
  },
  {
    key: 'women-editorial-dakar',
    language: 'fr',
    topic: 'women-editorial-dakar',
    slug: 'dakar-femmes-chat-prive',
    updated: UPDATED,
    meta: {
      title: 'Dakar : femmes, chat privé, traduction et limites claires | Sigo',
      description:
        'Pour les femmes à Dakar : chat privé adulte avec un fil optionnel, traduction des messages écrits, appels avec consentement et règles de gain transparentes.',
    },
    h1: 'Dakar : parler librement, garder ses limites.',
    intro:
      'Wolof, français, anglais et d\'autres langues se croisent à Dakar. Sigo donne aux femmes un espace privé pour discuter entre adultes, lire les messages écrits grâce à la traduction et appeler seulement si elles en ont envie.',
    quickFacts: ['Chat privé 18+', 'Fil optionnel', 'Traduction des messages écrits', 'Appels sur accord'],
    sections: [
      {
        h: 'Wolof, français et traduction écrite',
        p: 'La traduction dans le chat s\'applique aux messages écrits et l\'original reste visible. Les expressions wolof et l\'argot peuvent se perdre : préférez des phrases courtes et vérifiez les détails importants. Les photos ne sont pas traduites et le son des appels ne l\'est pas automatiquement.',
      },
      {
        h: 'Un espace privé, loin des regards',
        p: 'Le fil est optionnel : rien ne vous oblige à publier ou à vous comparer. Vous choisissez les profils, ouvrez un chat privé et ne donnez que les informations que vous voulez. La localisation est approximative ; bloquez et signalez sans hésiter si quelqu\'un insiste pour de l\'argent ou des photos.',
      },
      {
        h: 'Voix et appels : sans pression et sans traduction vocale automatique',
        p: 'Une note vocale ou un appel permet d\'entendre le ton. L\'appel ne démarre que depuis un chat existant, avec l\'accord de deux adultes, et le tarif par minute en coins est affiché avant la connexion. Vous pouvez refuser, raccourcir ou quitter l\'appel.',
      },
      {
        h: 'Ce qui est gratuit et ce qui reste optionnel',
        p: 'Téléchargement, navigation, chat écrit privé et traduction des messages écrits sont gratuits. Les coins pour cadeaux et extras et le VIP sont optionnels. Pour les appels payants choisis par la créatrice : 60 % pour elle, retrait minimum de 20 USD après 72 h, paiements hebdomadaires le lundi avec KYC, sans garantie de revenu.',
      },
    ],
    faqs: [
      {
        q: 'Puis-je discuter en wolof ou en français ?',
        a: 'Oui, la traduction du chat aide pour les messages écrits dans de nombreuses langues et garde l\'original visible. Les expressions locales peuvent perdre des nuances : confirmez par écrit si c\'est important.',
      },
      {
        q: 'Les appels sont-ils obligatoires ?',
        a: 'Non. Les appels sont optionnels, commencent seulement depuis un chat existant avec l\'accord des deux adultes et affichent le tarif par minute avant la connexion.',
      },
      {
        q: 'Comment protéger mes informations ?',
        a: 'La localisation reste approximative. N\'envoyez pas d\'argent, de mots de passe, d\'adresse exacte ni de photos intimes à une nouvelle connaissance, et utilisez bloquer ou signaler au moindre doute.',
      },
      {
        q: 'Quel est le minimum de retrait ?',
        a: 'Le retrait minimum est de 20 USD après une rétention de 72 h ; les paiements sont traités chaque lundi avec KYC, sans garantie de revenus.',
      },
    ],
    linksTitle: 'Pour aller plus loin à Dakar et en Afrique',
    links: [
      link('/fr/senegal/', 'Sénégal'),
      link('/fr/senegal/dakar/', 'Page ville Dakar'),
      link('/fr/afrique-femmes-chat-prive/', 'Femmes d\'Afrique'),
      link('/fr/abidjan-femmes-chat-prive/', 'Abidjan'),
      link(blog('fr', 'pourquoi-les-femmes-choisissent-sigo'), 'Pourquoi choisir Sigo'),
      link(blog('fr', 'appels-entre-langues-voix-et-texte-traduit'), 'Appels entre langues'),
      link('/fr/gagner-des-coins-sur-sigo-femmes/', 'Appels payants et gains'),
      link('/fr/centre-de-securite/', 'Centre de sécurité'),
    ],
  },
  {
    key: 'women-editorial-luanda',
    language: 'pt',
    topic: 'women-editorial-luanda',
    slug: 'luanda-mulheres-chat-privado',
    updated: UPDATED,
    meta: {
      title: 'Luanda: mulheres, chat privado e conversas traduzidas | Sigo',
      description:
        'Para mulheres em Luanda: chat adulto privado com feed opcional, tradução de mensagens escritas, chamadas com consentimento e regras de ganho claras.',
    },
    h1: 'Luanda: conversar em privado, com as suas regras.',
    intro:
      'Em Luanda, o português mistura-se com kimbundu, umbundu e gírias do dia a dia. O Sigo dá às mulheres um espaço de conversa privada entre adultos, com tradução para mensagens escritas e com feed opcional.',
    quickFacts: ['Apenas 18+', 'Feed opcional', 'Tradução de texto', 'Chamadas opcionais'],
    sections: [
      {
        h: 'Português, kimbundu e tradução de texto',
        p: 'Escreva na sua língua e use a tradução do chat para ler mensagens escritas noutra língua, mantendo o original visível. Gírias e expressões locais podem perder sentido; frases curtas e perguntas claras evitam mal-entendidos. Fotos e áudio de chamadas não são traduzidos automaticamente.',
      },
      {
        h: 'Privacidade sem vitrine pública',
        p: 'O feed é opcional para alimentar. Você explora perfis, abre um chat privado e partilha só o que quiser; a localização é aproximada. Bloquear e denunciar estão disponíveis a qualquer momento, sem precisar de justificar.',
      },
      {
        h: 'Chamadas só com acordo das duas pessoas',
        p: 'Notas de voz ajudam a ouvir o tom. As chamadas só começam a partir de um chat existente, quando ambas as pessoas adultas concordam, e o custo por minuto em moedas aparece antes de conectar. Câmara desligada e chamadas curtas são opções normais.',
      },
      {
        h: 'Básico grátis e números honestos sobre ganhos',
        p: 'Baixar, explorar e conversar por escrito é grátis. As moedas e o VIP são opcionais. Para criadoras que aceitam chamadas pagas: 60% para a criadora, saque mínimo de US$ 20 após retenção de 72 horas, pagamentos semanais às segundas-feiras com KYC, sem garantia de renda.',
      },
    ],
    faqs: [
      {
        q: 'A tradução também funciona em chamadas de voz?',
        a: 'Não. A tradução no chat cobre mensagens escritas; o áudio falado em notas de voz ou chamadas não é traduzido automaticamente. Pode ouvir o tom pela voz e escrever os pontos-chave para traduzir no chat.',
      },
      {
        q: 'Sou obrigada a atender chamadas?',
        a: 'Não. As chamadas são opcionais e só começam a partir de um chat existente com acordo das duas pessoas adultas. Pode recusar ou desligar quando quiser.',
      },
      {
        q: 'Como protejo a minha localização?',
        a: 'A localização é mostrada de forma aproximada. Evite partilhar endereço exato, local de trabalho ou dados bancários com alguém que acabou de conhecer.',
      },
      {
        q: 'Como funcionam os levantamentos?',
        a: 'A criadora fica com 60%, o saque mínimo é US$ 20 após 72 horas de retenção, os pagamentos são semanais às segundas-feiras com KYC e não há garantia de renda.',
      },
    ],
    linksTitle: 'Mais em Luanda e para mulheres africanas',
    links: [
      link('/pt/angola/', 'Angola'),
      link('/pt/angola/luanda/', 'Página da cidade de Luanda'),
      link('/pt/africa-mulheres-chat-privado/', 'Mulheres de África'),
      link(blog('pt', 'por-que-mulheres-escolhem-sigo-chat-privado'), 'Por que escolher o Sigo'),
      link(blog('pt', 'chat-traduzido-sem-perder-o-tom'), 'Chat traduzido'),
      link('/pt/ganhar-dinheiro/', 'Ganhos e chamadas pagas'),
      link('/pt/central-de-seguranca/', 'Central de segurança'),
    ],
  },

  // ============================================================ Priority markets
  {
    key: 'women-editorial-colombia',
    language: 'es',
    topic: 'women-editorial-colombia',
    slug: 'colombia-mujeres-chat-traducido',
    updated: UPDATED,
    meta: {
      title: 'Colombia: mujeres que deciden cómo y cuándo conversar | Sigo',
      description:
        'Mujeres en Colombia: chat privado entre adultos, con feed opcional, con traducción de mensajes escritos, llamadas con consentimiento y reglas claras de ingresos.',
    },
    h1: 'Colombia: conversar sin vitrina, con tus reglas.',
    intro:
      'Sigo no es una pasarela pública. Es un espacio de chat privado entre adultos para mujeres que quieren decidir con quién hablan, en qué idioma leen los mensajes escritos y cuándo aceptan una llamada.',
    quickFacts: ['Solo adultos 18+', 'Feed opcional', 'Traducción escrita', 'Llamadas opcionales'],
    sections: [
      {
        h: 'Feed opcional, sin presión por gustar',
        p: 'No publicas para una audiencia ni compites por reacciones. Exploras perfiles, abres chats privados y decides quién sigue en tu bandeja. La ubicación es aproximada y puedes bloquear o reportar en cualquier momento, sin dar explicaciones.',
      },
      {
        h: 'Escribir en español y leer en otro idioma',
        p: 'La traducción dentro del chat te ayuda gratis con los mensajes escritos y mantiene visible el original para revisar el sentido. El slang colombiano, los chistes y los regionalismos pueden perder matiz: si algo suena raro, pregunta. Las fotos no se traducen y el audio de las llamadas no se traduce automáticamente.',
      },
      {
        h: 'Llamadas opcionales y con consentimiento',
        p: 'Una nota de voz o una llamada sirven para escuchar el tono. Las llamadas solo empiezan desde un chat existente, cuando ambas personas adultas aceptan, y la tarifa por minuto en monedas se muestra antes de conectar. Puedes rechazar, acortar o terminar la llamada.',
      },
      {
        h: 'Lo básico gratis y reglas de ingreso sin promesas',
        p: 'Descargar, explorar y chatear por escrito es gratis; las monedas para regalos y extras y el VIP son opcionales. Si como creadora eliges llamadas pagadas: recibes 60 %, el retiro mínimo es de 20 USD tras 72 horas de retención, los pagos se procesan el lunes de cada semana con KYC y los ingresos nunca están garantizados.',
      },
    ],
    faqs: [
      {
        q: '¿Sigo es gratis para mujeres en Colombia?',
        a: 'Sí. Descargar, explorar perfiles, el chat escrito privado y la traducción de mensajes escritos son gratis. Las monedas y el VIP son opcionales.',
      },
      {
        q: '¿La traducción sirve durante una llamada?',
        a: 'No de forma automática. La traducción cubre mensajes escritos; el audio de notas de voz o llamadas no se traduce solo. Puedes escuchar el tono por voz y escribir los puntos clave en tu idioma para traducirlos en el chat.',
      },
      {
        q: '¿Cómo funcionan los pagos por llamadas?',
        a: 'Las llamadas pagadas son opcionales y requieren consentimiento de ambos adultos. La creadora recibe 60 %, el retiro mínimo es 20 USD tras 72 h de retención, los pagos son semanales el lunes con KYC y no hay garantía de ingresos.',
      },
      {
        q: '¿Puedo conversar con personas de otros países?',
        a: 'Sí, el chat privado y la traducción escrita facilitan hablar con adultos de otros idiomas, siempre con las mismas precauciones de seguridad.',
      },
    ],
    linksTitle: 'Más guías para mujeres en Colombia',
    links: [
      link('/es/colombia/', 'Colombia'),
      link('/es/colombia/bogota/', 'Bogotá'),
      link('/es/colombia/medellin/', 'Medellín'),
      link('/es/venezuela-mujeres-chat-seguro/', 'Mujeres en Venezuela'),
      link(blog('es', 'por-que-mujeres-eligen-sigo-chat-privado'), 'Por qué elegir Sigo'),
      link(blog('es', 'chat-traducido-sin-perder-tu-tono'), 'Chat traducido'),
      link(blog('es', 'llamadas-entre-idiomas-voz-y-texto-traducido'), 'Llamadas entre idiomas'),
      link('/es/ganar-coins-en-sigo-mujeres/', 'Llamadas pagadas y reglas'),
      link('/es/centro-de-seguridad/', 'Centro de seguridad'),
    ],
  },
  {
    key: 'women-editorial-venezuela',
    language: 'es',
    topic: 'women-editorial-venezuela',
    slug: 'venezuela-mujeres-chat-seguro',
    updated: '2026-12-20',
    meta: {
      title: 'Venezuela: conversar y ganar desde casa, con tus reglas | Sigo',
      description:
        'Venezuela: gana dinero desde casa con llamadas pagadas que tú aceptas. 60% para ti, pagos por transferencia o cripto (USDT o USDC), chat privado con feed opcional. 18+.',
    },
    h1: 'Venezuela: conversa desde casa y gana a tu ritmo.',
    intro:
      'Desde Caracas, Maracaibo, Valencia o cualquier ciudad de Venezuela, Sigo ofrece un chat privado entre adultos para conversar con calma, entender mensajes escritos en otros idiomas y decidir si quieres una llamada pagada o prefieres seguir escribiendo. Si aceptas llamadas, ganas el 60 % y los pagos se realizan por transferencia bancaria o cripto (USDT o USDC), tras KYC y retiro desde 20 USD.',
    quickFacts: ['Chat privado 18+', '60 % de llamadas para ti', 'Transferencia o cripto (USDT o USDC)', 'Feed opcional'],
    sections: [
      {
        h: 'Tu espacio, tu privacidad',
        p: 'El feed es opcional donde mostrar tu vida. Exploras perfiles, abres un chat privado y decides qué compartes; la ubicación es aproximada. Si alguien presiona por dinero, fotos o datos personales, bloquéalo y repórtalo sin justificar nada.',
      },
      {
        h: 'Mensajes escritos traducidos, con el original visible',
        p: 'La traducción en el chat ayuda con los mensajes escritos de forma gratuita y mantiene visible el original. Los modismos venezolanos y los chistes pueden perder sentido: confirma lo importante. Las fotos no se traducen y el audio de llamadas o notas de voz no se traduce automáticamente.',
      },
      {
        h: 'Llamadas solo si las quieres',
        p: 'Las notas de voz sirven para escuchar el tono. Las llamadas empiezan solo desde un chat existente, cuando ambos adultos aceptan, y el precio por minuto en monedas se muestra antes de conectar. Puedes mantener la cámara apagada, hacer llamadas cortas o terminar cuando quieras.',
      },
      {
        h: 'Opciones claras y ganancias sin garantías',
        p: 'Descargar, explorar y chatear por escrito es gratis; las monedas son créditos opcionales dentro de la app para regalos y extras, y VIP es una suscripción opcional. Si eliges llamadas pagadas como creadora: 60 % para ti, retiro mínimo de 20 USD tras 72 horas de retención, pagos semanales el lunes con KYC y cobro por transferencia bancaria o cripto (USDT o USDC), según disponibilidad. Sin ingresos garantizados.',
      },
    ],
    faqs: [
      {
        q: '¿Puedo conversar con personas de otros idiomas?',
        a: 'Sí. La traducción del chat te ayuda con los mensajes escritos y mantiene el original visible; el audio hablado de llamadas o notas de voz no se traduce automáticamente.',
      },
      {
        q: '¿Necesito encender la cámara en una llamada?',
        a: 'No. Las llamadas son opcionales, empiezan solo desde un chat existente con acuerdo de ambos adultos y puedes dejar la cámara apagada o terminar cuando quieras.',
      },
      {
        q: '¿Cómo me cuido de estafas?',
        a: 'Nunca envíes dinero, contraseñas, datos bancarios ni tu dirección exacta. Si alguien presiona o pide fotos íntimas, usa bloquear y reportar.',
      },
      {
        q: '¿Cuánto cuesta usar Sigo?',
        a: 'Descargar, explorar perfiles, el chat escrito privado y su traducción son gratis. Las monedas para regalos y extras y el VIP son opcionales.',
      },
    ],
    linksTitle: 'Más guías para mujeres en Venezuela',
    links: [
      link('/es/ganar-dinero-desde-casa-venezuela-mujeres/', 'Ganar dinero desde casa en Venezuela'),
      link('/es/trabajar-desde-casa-venezuela-mujeres/', 'Trabajar desde casa paso a paso'),
      link('/es/retiro-ganancias-venezuela-mujeres/', 'Retirar por transferencia o cripto (USDT o USDC)'),
      link('/es/venezuela-mujeres/', 'Mujeres en Venezuela: chat seguro'),
      link('/es/venezuela/', 'Venezuela'),
      link('/es/venezuela/caracas/', 'Caracas'),
      link('/es/colombia-mujeres-chat-traducido/', 'Mujeres en Colombia'),
      link(blog('es', 'por-que-mujeres-eligen-sigo-chat-privado'), 'Por qué elegir Sigo'),
      link(blog('es', 'chat-traducido-sin-perder-tu-tono'), 'Chat traducido'),
      link('/es/ganar-coins-en-sigo-mujeres/', 'Llamadas pagadas y reglas'),
      link('/es/centro-de-seguridad/', 'Centro de seguridad'),
    ],
  },
  {
    key: 'women-editorial-syria',
    language: 'ar',
    topic: 'women-editorial-syria',
    slug: 'syria-nisa-mahadatha-amina',
    updated: UPDATED,
    meta: {
      title: 'سوريا: نساء يبدأن الحديث بأمان وترجمة النصوص | Sigo',
      description:
        'لنساء سوريا: محادثة خاصة بين البالغين مع خلاصة اختيارية، ترجمة للرسائل المكتوبة، مكالمات اختيارية برضا الطرفين وقواعد ربح واضحة بلا وعود.',
    },
    h1: 'سوريا: حديث خاص، خطوات هادئة، وحدود واضحة.',
    intro:
      'في سوريا، تفتح Sigo مساحة محادثة خاصة بين البالغين للنساء اللواتي يردن الحديث بهدوء، وفهم الرسائل المكتوبة بلغة أخرى عبر الترجمة، وتحديد متى تقبلن المكالمة أو يبقين على الكتابة.',
    quickFacts: ['للبالغين 18+', 'بالخلاصة اختيارية', 'ترجمة الرسائل المكتوبة', 'المكالمات اختيارية'],
    sections: [
      {
        h: 'مساحة خاصة بعيدة عن الخلاصة العامة',
        p: 'الخلاصة اختيارية، ولستِ مضطرة لعرض حياتكِ. تتصفحين الملفات، تفتحين محادثة خاصة، وتشاركين ما تختارينه فقط؛ الموقع يظهر تقريبياً. إذا ألحّ أحد على المال أو الصور أو المعلومات الشخصية فاحظريه وأبلغي عنه دون تبرير.',
      },
      {
        h: 'الرسائل المكتوبة مترجمة مع بقاء الأصل ظاهراً',
        p: 'تساعدكِ ترجمة المحادثة على قراءة الرسائل المكتوبة مجاناً مع إبقاء النص الأصلي ظاهراً. قد تفقد اللهجات والعامية بعض المعنى، لذا أكدي التفاصيل المهمة كتابياً. الصور لا تُترجم، وصوت المكالمات أو الرسائل الصوتية لا يُترجم تلقائياً.',
      },
      {
        h: 'المكالمات اختيارية وبموافقة الطرفين',
        p: 'تساعد الرسالة الصوتية على سماع النبرة. تبدأ المكالمات فقط من محادثة قائمة وعندما يوافق البالغان، ويظهر سعر الدقيقة بالعملات قبل الاتصال. يمكنكِ إغلاق الكاميرا أو إنهاء المكالمة أو الاكتفاء بالكتابة.',
      },
      {
        h: 'الخيارات واضحة والأرباح بلا وعود',
        p: 'تحميل التطبيق وتصفح الملفات والمحادثة المكتوبة مجاناً؛ العملات رصيد اختياري داخل التطبيق للهدايا والإضافات وVIP اشتراك اختياري. إذا اخترتِ المكالمات المدفوعة كمنشئة: 60% لكِ، وحد أدنى للسحب 20 دولاراً بعد احتجاز 72 ساعة، ودفعات أسبوعياًة يوم الاثنين مع KYC، وبلا ضمان للدخل.',
      },
    ],
    faqs: [
      {
        q: 'هل الترجمة تشمل الصوت أثناء المكالمة؟',
        a: 'لا. ترجمة المحادثة للرسائل المكتوبة فقط، والصوت المنطوق في المكالمات أو الرسائل الصوتية لا يُترجم تلقائياً. يمكنكِ سماع النبرة صوتياً ثم كتابة النقاط المهمة بلغتكِ لترجمتها.',
      },
      {
        q: 'هل يجب أن أرد على كل رسالة؟',
        a: 'لا. أنتِ تختارين من تبقين على تواصل معه، ويمكنكِ الحظر أو الإبلاغ في أي وقت دون تبرير.',
      },
      {
        q: 'كيف أحمي معلوماتي؟',
        a: 'الموقع تقريبي. لا ترسلي المال أو كلمات المرور أو بيانات البنك أو عنوانكِ الدقيق لشخص تعرفتِ عليه حديثاً.',
      },
      {
        q: 'ما شروط المكالمات المدفوعة؟',
        a: 'المكالمات المدفوعة اختيارية وبموافقة البالغين. تحتفظ المنشئة بـ60%، والحد الأدنى للسحب 20 دولاراً بعد 72 ساعة، والدفع أسبوعياً يوم الاثنين مع KYC، ولا يوجد ضمان للدخل.',
      },
    ],
    linksTitle: 'صفحات وأدلة لنساء سوريا',
    links: [
      link('/ar/syria/', 'سوريا'),
      link('/ar/syria/damascus/', 'صفحة مدينة دمشق'),
      link('/ar/africa-nisa-chat-khass/', 'نساء أفريقيا'),
      link('/ar/morocco-nisa-tarjama-mahadatha/', 'نساء المغرب'),
      link(blog('ar', 'limadha-nisa-sigo-chat-khass'), 'لماذا تختار النساء Sigo'),
      link(blog('ar', 'chat-mutarjam-hifz-nabritik'), 'دردشة مترجمة'),
      link(blog('ar', 'mukalamat-bi-sawt-wa-nass-mutarjam'), 'مكالمات بين اللغات'),
      link('/ar/kasb-coins-sigo-nisa/', 'المكالمات المدفوعة والأرباح'),
      link('/ar/markaz-al-aman/', 'مركز الأمان'),
    ],
  },
  {
    key: 'women-editorial-morocco',
    language: 'ar',
    topic: 'women-editorial-morocco',
    slug: 'morocco-nisa-tarjama-mahadatha',
    updated: UPDATED,
    meta: {
      title: 'المغرب: نساء، محادثة خاصة وترجمة دون التزام | Sigo',
      description:
        'لنساء المغرب: محادثة خاصة بين البالغين مع خلاصة اختيارية، ترجمة للرسائل المكتوبة، مكالمات اختيارية برضا الطرفين وقواعد ربح واضحة بلا ضمان.',
    },
    h1: 'المغرب: حديث خاص بالدارجة والفرنسية والعربية.',
    intro:
      'من الدار البيضاء والرباط ومراكش وطنجة، تقدم Sigo للنساء مساحة محادثة خاصة بين البالغين، مع ترجمة للرسائل المكتوبة، والخلاصة اختيارية بلا التزام بإظهار الحياة الشخصية.',
    quickFacts: ['للبالغين 18+', 'بالخلاصة اختيارية', 'ترجمة النص المكتوب', 'مكالمات برضا الطرفين'],
    sections: [
      {
        h: 'الدارجة والفرنسية والعربية في مساحة خاصة',
        p: 'اكتبي بما تعتادين عليه واستخدمي ترجمة المحادثة لقراءة الرسائل المكتوبة، مع بقاء الأصل ظاهراً. قد لا تنتقل الدارجة والأمثال تماماً في الترجمة، لذا وضّحي ما يهم بجمل قصيرة. الصور وصوت المكالمات لا يُترجمان تلقائياً.',
      },
      {
        h: 'الخصوصية وحدودكِ أولاً',
        p: 'الخلاصة اختيارية؛ تعرضين ما تريدينه فقط. تتصفحين الملفات وتفتحين محادثة خاصة وتشاركين ما تريدين فقط؛ الموقع يظهر تقريبياً. إذا ضغط عليكِ أحد للمال أو الصور أو العنوان الدقيق فاحظريه وأبلغي عنه.',
      },
      {
        h: 'المكالمات اختيارية وبسعر واضح',
        p: 'المكالمات الصوتية والمرئية لا تبدأ إلا من محادثة قائمة وبموافقة البالغين، ويُعرض سعر الدقيقة بالعملات قبل الاتصال. يمكنكِ رفض المكالمة أو إغلاق الكاميرا أو إنهاء الحديث في أي وقت.',
      },
      {
        h: 'مجاني في الأساس وخيارات واضحة',
        p: 'تحميل التطبيق وتصفح الملفات والمحادثة المكتوبة مجاناً؛ العملات للهدايا والإضافات وVIP اختيارية. للمنشئات اللواتي يخترن المكالمات المدفوعة: 60% لهنّ، وحد أدنى للسحب 20 دولاراً بعد 72 ساعة، ودفع أسبوعياً يوم الاثنين مع KYC، وبلا ضمان للدخل.',
      },
    ],
    faqs: [
      {
        q: 'هل يمكنني الكتابة بالدارجة؟',
        a: 'نعم، والترجمة تساعد في الرسائل المكتوبة مع إبقاء الأصل ظاهراً. قد تفقد الدارجة بعض الظلال في الترجمة، لذا أكدي التفاصيل المهمة بجمل واضحة.',
      },
      {
        q: 'هل المكالمة إلزامية؟',
        a: 'لا. المكالمات اختيارية وتبدأ فقط من محادثة قائمة بموافقة الطرفين البالغين.',
      },
      {
        q: 'كيف أحمي خصوصيتي؟',
        a: 'الخلاصة اختيارية في التطبيق والموقع تقريبي. لا تشاركي عنوانكِ الدقيق أو بياناتك البنكية أو صوراً خاصة مع شخص تعرفتِ عليه للتو.',
      },
      {
        q: 'ما قواعد الأرباح؟',
        a: 'تحتفظ المنشئة بـ60%، والحد الأدنى للسحب 20 دولاراً بعد احتجاز 72 ساعة، والدفعات أسبوعياًة يوم الاثنين مع KYC، ولا يوجد ضمان للدخل.',
      },
    ],
    linksTitle: 'صفحات وأدلة لنساء المغرب',
    links: [
      link('/ar/morocco/', 'المغرب'),
      link('/ar/morocco/casablanca/', 'الدار البيضاء'),
      link('/ar/morocco/rabat/', 'الرباط'),
      link('/ar/africa-nisa-chat-khass/', 'نساء أفريقيا'),
      link('/ar/syria-nisa-mahadatha-amina/', 'نساء سوريا'),
      link(blog('ar', 'limadha-nisa-sigo-chat-khass'), 'لماذا تختار النساء Sigo'),
      link(blog('ar', 'chat-mutarjam-hifz-nabritik'), 'دردشة مترجمة'),
      link('/ar/kasb-coins-sigo-nisa/', 'المكالمات المدفوعة والأرباح'),
      link('/ar/markaz-al-aman/', 'مركز الأمان'),
    ],
  },
  {
    key: 'women-editorial-philippines-en',
    language: 'en',
    topic: 'women-philippines-editorial',
    slug: 'philippines-women-chat-abroad',
    updated: UPDATED,
    meta: {
      title: 'Filipino women: private chat, translated texts, your own pace | Sigo',
      description:
        'For Filipinas at home and abroad: private adult chat with an optional feed, translated written messages, consent-first calls and honest paid-call terms.',
    },
    h1: 'Filipinas: talk across time zones without losing yourself.',
    intro:
      'Whether you are in Manila, Cebu, Davao or working overseas, Sigo gives Filipinas a private adult chat space for written messages that translate, with calls only when both people agree.',
    quickFacts: ['Adults 18+ only', 'Feed is optional', 'Written translation', 'Calls with mutual consent'],
    sections: [
      {
        h: 'From Manila to the world, in your own words',
        p: 'Write in English, Filipino or the language you are comfortable in and use free in-chat translation for written messages; the original stays visible. Slang and local humour may not carry perfectly, so confirm important details. Photos are not translated and spoken call audio is not auto-translated.',
      },
      {
        h: 'Private by design, feed optional',
        p: 'There is no feed you have to keep up with. You choose whose profile to open, who stays in your inbox and what to share; location is shown only approximately. Block and report are available any time someone pressures you for money or personal details.',
      },
      {
        h: 'Calls on your terms',
        p: 'Voice notes and calls help you hear tone, but calls begin only from an existing chat when both adults agree, and the per-minute coin rate is shown before connecting. You can keep the camera off, stay brief and end the call or chat whenever you want.',
      },
      {
        h: 'Free basics and clear creator terms',
        p: 'Downloading, browsing, private written chat and written translation are free. Coins for gifts and extras and VIP are optional. For creators taking optional paid calls: 60% creator share, $20 minimum withdrawal after a 72-hour hold, weekly payouts on Monday with KYC, and no guarantee of income.',
      },
    ],
    faqs: [
      {
        q: 'Can I chat with someone in another country and language?',
        a: 'Yes. Private chat works across countries, and in-chat translation helps with written messages while keeping the original visible. Spoken audio on calls or voice notes is not automatically translated.',
      },
      {
        q: 'Is Sigo safe for OFWs and women abroad?',
        a: 'Conversations on Sigo stay private, it shows only approximate location and provides block and report. Never send money, passwords or your exact address to someone you just met.',
      },
      {
        q: 'Are calls required?',
        a: 'No. Calls are optional, start only from an existing chat with mutual consent, and show the per-minute coin cost before connecting.',
      },
      {
        q: 'What are the earning rules for paid calls?',
        a: 'Creators keep 60%, can withdraw from $20 after a 72-hour hold, complete KYC and are paid weekly on Monday. Earnings depend on actual calls and are not guaranteed.',
      },
    ],
    linksTitle: 'More for Filipinas in the Philippines and abroad',
    links: [
      link('/en/philippines/', 'Philippines'),
      link('/en/philippines/manila/', 'Manila city page'),
      link('/fil/pilipinas-kababaihan-chat-tradusyon/', 'Gabay sa Filipino'),
      link(blog('en', 'why-women-choose-sigo-private-chat'), 'Why women choose Sigo'),
      link(blog('en', 'translated-chat-keep-your-tone'), 'Translated chat guide'),
      link(blog('en', 'cross-language-calls-speak-by-voice-translate-in-text'), 'Cross-language calls'),
      link('/en/earn-coins-on-sigo-women/', 'Paid calls and earning rules'),
      link('/en/safety-center/', 'Safety center'),
    ],
  },
  {
    key: 'women-editorial-philippines-fil',
    language: 'fil',
    topic: 'women-philippines-editorial',
    slug: 'pilipinas-kababaihan-chat-tradusyon',
    updated: UPDATED,
    meta: {
      title: 'Pilipinas: kababaihan, pribadong chat at salin ng teksto | Sigo',
      description:
        'Para sa kababaihang Pilipina: pribadong adult chat na opsyonal ang feed, may salin sa nakasulat na mensahe, tawag na may pahintulot at tapat na patakaran sa kita.',
    },
    h1: 'Pilipinas: mag-usap nang pribado, sa sariling wika at bilis.',
    intro:
      'Mula Maynila hanggang Cebu, Davao at mga kababaihang nasa ibang bansa, nagbibigay ang Sigo ng pribadong espasyo para sa usapan ng mga adult, may salin sa nakasulat na mensahe at tawag lamang kapag parehong pumayag.',
    quickFacts: ['Adults 18+ lang', 'Opsyonal ang feed', 'May salin sa teksto', 'Opsyonal ang tawag'],
    sections: [
      {
        h: 'Isulat sa sariling wika, unawain ang iba',
        p: 'Maaari kang magsulat sa Filipino, Ingles o sariling wika at gamitin ang libreng salin sa chat para sa nakasulat na mensahe; nananatiling nakikita ang orihinal. Maaaring mawala ang hinagap ng balbal at lokal na biro, kaya pagtibayin ang mahalaga. Hindi isinasalin ang larawan at hindi awtomatikong isinasalin ang boses sa tawag.',
      },
      {
        h: 'Pribado ang disenyo, opsyonal ang feed',
        p: 'Opsyonal ang feed na dapat sundan. Ikaw ang pumipili ng profile na buksan, kung sino ang mananatili sa inbox at kung ano ang ibabahagi; tinatayang lokasyon lang ang nakikita. Gamitin ang block at report kapag may pumipilit ng pera o personal na detalye.',
      },
      {
        h: 'Tawag sa iyong mga tuntunin',
        p: 'Tumutulong ang voice note at tawag para marinig ang tono, ngunit nagsisimula lamang ang tawag mula sa umiiral na chat kapag parehong pumayag ang dalawang adult, at ipinapakita ang per-minute coin rate bago kumonekta. Puwedeng nakapatay ang camera, maikli lang, at tapusin anumang oras.',
      },
      {
        h: 'Libre ang basic at malinaw ang patakaran sa kita',
        p: 'Libre ang pag-download, pag-browse, pribadong nakasulat na chat at salin sa nakasulat na mensahe. Opsyonal ang coins para sa regalo at extra at ang VIP. Para sa creator na pumipili ng opsyonal na bayad na tawag: 60% ang taning, $20 minimum withdrawal pagkatapos ng 72-oras na hold, minggu-mingging payout tuwing Lunes may KYC, at walang garantiya ng kita.',
      },
    ],
    faqs: [
      {
        q: 'Maaari ba akong makipag-usap sa ibang bansa o wika?',
        a: 'Oo. Gumagana ang pribadong chat sa ibang bansa, at tumutulong ang salin sa nakasulat na mensahe habang nakikita ang orihinal. Hindi awtomatikong isinasalin ang boses sa tawag o voice note.',
      },
      {
        q: 'Ligtas ba ang Sigo para sa mga OFW at kababaihang nasa abroad?',
        a: 'Opsyonal ang feed ang Sigo, tinatayang lokasyon lang ang ipinapakita at may block at report. Huwag magpadala ng pera, password o eksaktong address sa bagong kakilala.',
      },
      {
        q: 'Kailangan ba talagang tumawag?',
        a: 'Hindi. Opsyonal ang tawag, nagsisimula lamang mula sa umiiral na chat na may mutual na pahintulot at ipinapakita ang per-minute coin cost bago kumonekta.',
      },
      {
        q: 'Ano ang patakaran sa kita sa bayad na tawag?',
        a: '60% sa creator, $20 minimum withdrawal pagkatapos ng 72-oras na hold, may KYC at minggu-mingging payout tuwing Lunes. Depende sa totoong tawag ang kita at walang garantiya.',
      },
    ],
    linksTitle: 'Higit pang gabay para sa kababaihang Pilipina',
    links: [
      link('/fil/pilipinas/', 'Pilipinas'),
      link('/fil/pilipinas/manila/', 'Lungsod ng Maynila'),
      link('/en/philippines-women-chat-abroad/', 'Guide sa Ingles'),
      link(blog('fil', 'bakit-pipiliin-sigo-ng-kababaihan'), 'Bakit piliin ang Sigo'),
      link(blog('fil', 'tradusyong-chat-na-hindi-nawawala-ang-tono'), 'Tradusyong chat'),
      link(blog('fil', 'boses-sa-tawag-text-sa-tradusyon'), 'Boses sa tawag, text sa salin'),
      link('/fil/kumita-ng-coins-sa-sigo-kababaihan/', 'Bayad na tawag at kita'),
      link('/fil/sentro-ng-kaligtasan/', 'Sentro ng kaligtasan'),
    ],
  },
];
