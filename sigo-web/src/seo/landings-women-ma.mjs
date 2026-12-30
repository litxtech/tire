// Women-first safety pages for Morocco in French and Arabic. Morocco was not
// covered by the country/city pages yet. The copy stays culturally measured:
// respect, discretion and consent come first; there is no dating promise, no
// public-feed performance and no advice that ignores local social context.

const UPDATED = '2026-12-16';

const LEGAL_FR = [
  { href: '/legal/child-safety', label: 'Sécurité et mineurs' },
  { href: '/legal/delete-account', label: 'Supprimer mon compte' },
  { href: '/legal/privacy', label: 'Politique de confidentialité' },
  { href: '/app/', label: 'Ouvrir Sigo sur le web' },
];

const GUIDE_FR = { href: '/fr/discussion-privee-respectueuse/', label: 'Discussion privée respectueuse' };
const HUB_FR = { href: '/fr/maroc-rencontres-securisees/', label: 'Femmes au Maroc' };

const CITIES_FR = [
  { href: '/fr/casablanca-rencontres-securisees/', label: 'Casablanca' },
  { href: '/fr/rabat-rencontres-securisees/', label: 'Rabat' },
  { href: '/fr/marrakech-rencontres-securisees/', label: 'Marrakech' },
  { href: '/fr/tanger-rencontres-securisees/', label: 'Tanger' },
];

function linksFr(selfPath) {
  return [HUB_FR, GUIDE_FR, ...CITIES_FR, ...LEGAL_FR].filter((item) => item.href !== selfPath);
}

const COMMON_FR = [
  [
    'Sigo est-il réservé aux adultes ?',
    'Oui. Sigo est exclusivement réservé aux personnes de 18 ans et plus. L’âge est confirmé à la création du compte et les comptes qui ne respectent pas cette condition sont supprimés.',
  ],
  [
    'Y a-t-il un fil public ou des abonnés ?',
    'Non. Sigo traite le fil comme optionnel et n’a pas de compteur d’abonnés. Les conversations restent privées et ne sont pas publiées pour être vues par une audience.',
  ],
  [
    'Puis-je bloquer ou signaler quelqu’un ?',
    'Oui. Vous pouvez bloquer une personne depuis son profil ou la conversation ; le blocage coupe le contact. Vous pouvez aussi signaler un profil au service de modération en cas de harcèlement, de menaces ou de contenu inapproprié.',
  ],
  [
    'La visioconférence est-elle obligatoire ?',
    'Non. L’appel démarre depuis la conversation et seulement si les deux personnes le souhaitent. Vous pouvez continuer à écrire, ignorer l’appel ou mettre fin à la conversation sans vous justifier.',
  ],
];

function cityFr({ topic, slug, city, areas, title, description, h1, intro, scene, privacy, first, faq }) {
  return {
    language: 'fr',
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: [
      { h: `Discuter à ${city} sans pression`, p: scene },
      { h: `Intimité et contrôle à ${city}`, p: privacy },
      { h: `Un premier message naturel à ${city}`, p: first },
    ],
    faqs: [...COMMON_FR, faq].map(([q, a]) => ({ q, a })),
    links: linksFr(`/fr/${slug}/`),
    linksTitle: 'Autres villes et guides de sécurité',
    updated: UPDATED,
  };
}

// ---------------------------------------------------------------------------
// Arabic (Morocco)
// ---------------------------------------------------------------------------

const LEGAL_AR = [
  { href: '/legal/child-safety', label: 'السلامة والقُصّر' },
  { href: '/legal/delete-account', label: 'حذف حسابي' },
  { href: '/legal/privacy', label: 'سياسة الخصوصية' },
  { href: '/app/', label: 'فتح Sigo على الويب' },
];

const GUIDE_AR = { href: '/ar/hiwar-khass-muhtaram/', label: 'محادثة خاصة محترمة' };
const HUB_AR = { href: '/ar/taaruf-amin-maroc/', label: 'نساء في المغرب' };

const CITIES_AR = [
  { href: '/ar/casablanca-taaruf-amin/', label: 'الدار البيضاء' },
  { href: '/ar/rabat-taaruf-amin/', label: 'الرباط' },
  { href: '/ar/marrakech-taaruf-amin/', label: 'مراكش' },
  { href: '/ar/tanger-taaruf-amin/', label: 'طنجة' },
];

function linksAr(selfPath) {
  return [HUB_AR, GUIDE_AR, ...CITIES_AR, ...LEGAL_AR].filter((item) => item.href !== selfPath);
}

const COMMON_AR = [
  [
    'هل Sigo للبالغين فقط؟',
    'نعم. Sigo مخصص حصراً لمن هم في سن 18 عاماً أو أكثر. يتم تأكيد العمر عند إنشاء الحساب، وتُحذف الحسابات التي لا تستوفي هذا الشرط.',
  ],
  [
    'هل يوجد جدول عام أو عدد متابعين؟',
    'لا. لا يوجد في Sigo جدول عام ولا عدّاد متابعين. تبقى المحادثات خاصة ولا تُنشر لتراها جمهور.',
  ],
  [
    'هل يمكنني حظر شخص أو الإبلاغ عنه؟',
    'نعم. يمكنك حظر الشخص من ملفه أو من المحادثة، والحظر يقطع التواصل. ويمكنك إرسال بلاغ إلى فريق الإشراف عند وجود مضايقة أو تهديد أو محتوى غير لائق.',
  ],
  [
    'هل مكالمة الفيديو إلزامية؟',
    'لا. تبدأ المكالمة من المحادثة وفقط عندما يرغب الطرفان. يمكنك متابعة الكتابة أو تجاهل المكالمة أو إنهاء المحادثة دون تبرير.',
  ],
];

function cityAr({ topic, slug, city, title, description, h1, intro, scene, privacy, first, faq }) {
  return {
    language: 'ar',
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: [
      { h: `الدردشة في ${city} دون ضغط`, p: scene },
      { h: `الخصوصية والتحكم في ${city}`, p: privacy },
      { h: `رسالة أولى طبيعية في ${city}`, p: first },
    ],
    faqs: [...COMMON_AR, faq].map(([q, a]) => ({ q, a })),
    links: linksAr(`/ar/${slug}/`),
    linksTitle: 'مدن أخرى وأدلة للسلامة',
    updated: UPDATED,
  };
}

export const WOMEN_MA_LANDINGS = [
  // ------------------------------------------------------------------ FR hub
  {
    language: 'fr',
    topic: 'women-ma',
    slug: 'maroc-rencontres-securisees',
    meta: {
      title: 'Rencontres en ligne sécurisées au Maroc — Sigo',
      description:
        'Sigo pour les femmes au Maroc : discussions privées, avec un fil optionnel ni course aux abonnés. Discrétion, distance approximative, blocage et signalement. 18+.',
    },
    h1: 'Discuter au Maroc avec respect et discrétion.',
    intro:
      'Sigo n’est ni un site de mariage ni une vitrine publique. C’est un espace pour adultes de 18 ans et plus où la conversation reste privée, où l’on ne compte pas les abonnés et où chacun garde la main sur ce qu’il partage. Cette page explique comment l’utiliser au Maroc avec pudeur, limites claires et outils de sécurité.',
    sections: [
      {
        h: 'Un espace privé, pas une vitrine',
        p: 'Sigo a un fil optionnel où vos messages seraient exposés, ni de compteur d’abonnés à entretenir. Votre profil sert à montrer avec qui l’on parle, pas à se produire devant une audience. Vous pouvez régler votre visibilité dans la découverte et garder la conversation entre les deux personnes concernées.',
      },
      {
        h: 'La discrétion se joue dans les détails',
        p: 'La localisation est facultative et la distance affichée reste approximative : ni votre adresse ni vos coordonnées exactes ne sont montrées. Vous n’avez pas à donner votre nom complet, votre quartier, votre lieu de travail ou vos horaires dans les premiers messages. Chacun avance à son rythme, sans pression.',
      },
      {
        h: 'Le respect est la règle de base',
        p: 'Une conversation respectueuse accepte un « non » du premier coup. Personne ne doit insister pour obtenir des photos, une rencontre ou un appel. Si quelqu’un dépasse vos limites, vous pouvez arrêter de répondre, bloquer le profil ou le signaler à la modération. Le blocage coupe le contact sans prévenir l’autre personne.',
      },
      {
        h: 'Casablanca, Rabat, Marrakech, Tanger',
        p: 'Chaque ville a son rythme : Casablanca est intense, Rabat plus posée, Marrakech mélange habitants et visiteurs, Tanger regarde la mer. Les pages de ville donnent des repères concrets pour un premier message et des précautions adaptées au contexte local, sans promesse de rencontre.',
      },
      {
        h: 'L’appel et la rencontre restent des choix',
        p: 'Les appels vidéo ou vocaux démarrent depuis la conversation et seulement si les deux personnes sont d’accord. Une rencontre n’est jamais une obligation. Si vous décidez de voir quelqu’un, choisissez un lieu public, prévenez une personne de confiance et gardez votre propre moyen de transport. Sigo n’est pas un service d’urgence.',
      },
    ],
    faqs: [
      ...COMMON_FR,
      [
        'Sigo est-il gratuit au Maroc ?',
        'Le téléchargement et l’usage du chat sont gratuits. Les pièces sont facultatives et s’achètent dans l’application pour les cadeaux virtuels et certains extras ; un abonnement VIP facultatif existe. Les achats passent par l’App Store ou Google Play.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFr('/fr/maroc-rencontres-securisees/'),
    linksTitle: 'Villes et guides de sécurité',
    updated: UPDATED,
  },

  {
    language: 'fr',
    topic: 'women-ma-guide',
    slug: 'discussion-privee-respectueuse',
    meta: {
      title: 'Discussion privée respectueuse — Guide Sigo',
      description:
        'Les règles simples d’une discussion privée respectueuse : protéger ses informations, reconnaître la pression, bloquer, signaler et se rencontrer en sécurité.',
    },
    h1: 'Discussion privée respectueuse : les règles simples.',
    intro:
      'Le respect ne se décrète pas, il se pratique dans les détails : demander avant d’envoyer une photo, accepter un refus, ne pas insister pour un appel ou une rencontre. Ce guide rassemble les bases pour discuter en ligne avec calme et garder le contrôle de vos informations. Sigo est réservé aux adultes de 18 ans et plus.',
    sections: [
      {
        h: 'Choisir un espace sans scène publique',
        p: 'Privilégiez les applications où la conversation est privée et où le profil n’est pas une performance. Sigo traite le fil comme optionnel et n’a pas de course aux abonnés. Votre profil apparaît dans la découverte selon vos réglages, et ce que vous dites reste dans la conversation au lieu d’être exposé à une audience.',
      },
      {
        h: 'Protéger ses informations personnelles',
        p: 'La localisation est facultative et la distance est approximative. Évitez de donner votre adresse, votre quartier, votre lieu de travail ou vos horaires dans les premiers échanges. Si vous envoyez une position dans une conversation, cette position précise est partagée avec l’interlocuteur : ne le faites que si vous le décidez.',
      },
      {
        h: 'Reconnaître la pression',
        p: 'Une personne qui respecte vos limites n’insiste pas pour obtenir des photos, un appel ou une rencontre immédiate. Elle ne vous fait pas culpabiliser quand vous ne répondez pas. Si l’on vous presse, si l’on vous menace ou si l’on cherche à vous isoler, arrêtez la conversation : vous n’avez pas à vous justifier.',
      },
      {
        h: 'Bloquer et signaler',
        p: 'Le blocage se fait depuis le profil ou la conversation et coupe le contact sans notifier l’autre personne. Le signalement est transmis à la modération, qui peut retirer du contenu ou restreindre un compte si les règles sont enfreintes. Un signalement ne remplace pas une plainte auprès des autorités.',
      },
      {
        h: 'Si vous décidez de rencontrer quelqu’un',
        p: 'Choisissez un lieu public, arrivez par vos propres moyens, prévenez une personne de confiance et gardez la possibilité de partir. Sigo ne vérifie pas l’identité ni les intentions de chaque personne. L’application sert à converser, pas à garantir une rencontre ni à envoyer des secours.',
      },
    ],
    faqs: [
      ...COMMON_FR,
      [
        'Sigo montre-t-il ma position exacte ?',
        'Non. La découverte à proximité utilise une distance approximative et n’affiche ni votre adresse ni vos coordonnées exactes. Vous ne partagez une position précise que si vous choisissez de l’envoyer dans une conversation.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFr('/fr/discussion-privee-respectueuse/'),
    linksTitle: 'À lire aussi',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------ FR cities
  cityFr({
    topic: 'women-ma-casablanca',
    slug: 'casablanca-rencontres-securisees',
    city: 'Casablanca',
    title: 'Rencontres en ligne sécurisées à Casablanca — Sigo',
    description:
      'Discuter à Casablanca en privé, avec un fil optionnel ni abonnés. Distance approximative, blocage immédiat et appels seulement si les deux personnes veulent.',
    h1: 'Discuter à Casablanca sans s’exposer.',
    intro:
      'Casablanca va vite, entre travail, cafés et trajets. Sigo garde la conversation privée : un fil optionnel à alimenter, pas de compteur d’abonnés et aucune obligation de transformer un échange en appel. Vous choisissez à qui vous répondez et à quel rythme.',
    scene:
      'Du Maârif à Gauthier ou Aïn Diab, la discussion commence souvent par un café, un quartier ou un projet de week-end. Sigo ne publie pas vos messages sur un mur public. Vous pouvez lire un profil, voir une distance approximative et décider si un bonjour vaut la peine. Si l’échange ne vous convient pas, vous passez à autre chose sans laisser de trace publique.',
    privacy:
      'Votre position exacte n’est pas partagée. La découverte utilise une distance arrondie et la localisation reste facultative. Si l’on vous demande trop tôt votre adresse, votre quartier ou vos horaires, vous pouvez refuser, arrêter de répondre, bloquer ou signaler. L’autre personne n’est pas prévenue lorsque vous la bloquez.',
    first:
      'Un message concret fonctionne mieux qu’une question vague : un café que vous aimez, un livre, un quartier à découvrir. Évitez de donner votre adresse ou votre trajet quotidien dans les premiers échanges. Si vous décidez de vous voir, choisissez un lieu public et prévenez une personne de confiance.',
    faq: [
      'Comment discuter à Casablanca sans donner mon adresse ?',
      'Gardez la localisation désactivée ou utilisez seulement la découverte approximative. Ne donnez pas votre adresse, votre immeuble ou votre trajet dans le chat. Une position n’est partagée avec la conversation que si vous choisissez de l’envoyer.',
    ],
  }),

  cityFr({
    topic: 'women-ma-rabat',
    slug: 'rabat-rencontres-securisees',
    city: 'Rabat',
    title: 'Rencontres en ligne sécurisées à Rabat — Sigo',
    description:
      'Conversations privées à Rabat, avec un fil optionnel ni course aux abonnés. Distance approximative, discrétion et outils pour bloquer ou signaler.',
    h1: 'Conversations à Rabat, avec calme et discrétion.',
    intro:
      'Rabat a un rythme plus posé, entre administration, université et promenades. Sigo propose des échanges privés, sans vitrine publique ni pression pour passer à l’appel. Vous décidez de ce que vous partagez et du moment où une conversation s’arrête.',
    scene:
      'À Agdal, Hay Riad ou près de Hassan, la discussion peut commencer par un café, une exposition ou un projet simple. Sigo donne assez de contexte pour écrire un message sincère sans exposer votre vie. Il n’y a un fil optionnel à entretenir, donc la conversation avance à votre rythme.',
    privacy:
      'L’application montre une distance approximative, pas votre adresse. Vous pouvez laisser la localisation désactivée et continuer à discuter. Si une personne insiste pour connaître votre quartier ou vos horaires, vous pouvez cesser de répondre, bloquer ou signaler depuis le profil ou la conversation.',
    first:
      'Une question sur un café, un parc ou un plan de week-end ouvre souvent la porte. Ne partagez pas votre adresse, votre immeuble ou vos horaires de travail dès les premiers messages. Si vous vous rencontrez, choisissez un lieu public et arrivez par vos propres moyens.',
    faq: [
      'Puis-je utiliser Sigo sans apparaître dans la découverte ?',
      'Vous pouvez régler votre visibilité dans les paramètres du profil. Si vous la désactivez, vous pouvez continuer les conversations existantes, mais de nouvelles personnes ne vous trouveront plus à proximité.',
    ],
  }),

  cityFr({
    topic: 'women-ma-marrakech',
    slug: 'marrakech-rencontres-securisees',
    city: 'Marrakech',
    title: 'Rencontres en ligne sécurisées à Marrakech — Sigo',
    description:
      'Discuter à Marrakech en privé, avec un fil optionnel. Discrétion, distance approximative et blocage immédiat, dans le respect du contexte local.',
    h1: 'Discuter à Marrakech avec respect et discrétion.',
    intro:
      'Marrakech mélange habitants, visiteurs et rythmes très différents. Sigo garde les échanges privés et vous laisse décider de ce que vous racontez, avec un fil optionnel ni obligation de rencontrer qui que ce soit. La prudence locale reste la priorité.',
    scene:
      'À Guéliz, à l’Hivernage ou autour de la médina, la conversation peut partir d’un café, d’un jardin ou d’un projet de week-end. Sigo ne transforme pas votre profil en vitrine publique. Vous pouvez prendre le temps de lire un profil avant de répondre et choisir un rythme qui vous convient.',
    privacy:
      'Votre adresse et vos coordonnées exactes ne sont pas affichées. La découverte utilise une distance approximative et la localisation est facultative. Ne partagez pas le nom de votre riad, de votre hôtel ou de votre quartier dans les premiers messages. Si l’on insiste, vous pouvez bloquer ou signaler sans vous justifier.',
    first:
      'Essayez un sujet local simple : un café, un jardin, une exposition. Évitez de donner votre lieu d’hébergement ou vos horaires précis. Si vous décidez de vous voir, choisissez un lieu public et fréquenté, et prévenez une personne de confiance.',
    faq: [
      'Est-ce prudent de discuter avec des visiteurs à Marrakech ?',
      'La prudence est la même qu’avec toute personne que vous ne connaissez pas : ne partagez pas votre adresse ou votre hébergement, choisissez un lieu public si vous vous rencontrez et gardez vos propres moyens de transport. Sigo ne vérifie pas les intentions des utilisateurs.',
    ],
  }),

  cityFr({
    topic: 'women-ma-tanger',
    slug: 'tanger-rencontres-securisees',
    city: 'Tanger',
    title: 'Rencontres en ligne sécurisées à Tanger — Sigo',
    description:
      'Chat privé à Tanger, avec un fil optionnel ni abonnés. Distance approximative, discrétion, blocage et signalement pour garder la main sur la conversation.',
    h1: 'Conversations à Tanger, sans perdre la main.',
    intro:
      'Tanger regarde la mer et vit entre le centre, les quartiers et les départs. Sigo vous permet de discuter en privé avec des adultes proches, sans vitrine publique ni pression pour passer à une rencontre. Vous gardez le contrôle de vos informations.',
    scene:
      'Du centre-ville à Malabata ou Marshan, la discussion peut commencer par un café, une promenade ou un projet de week-end. Sigo a un fil optionnel où vos messages seraient exposés. Vous pouvez lire un profil avec attention avant de répondre et arrêter l’échange quand vous le souhaitez.',
    privacy:
      'La distance affichée est approximative, jamais votre adresse. La localisation est facultative et vous pouvez la désactiver. Si quelqu’un demande trop tôt où vous habitez ou à quelle heure vous rentrez, vous pouvez refuser, bloquer ou signaler. Le blocage coupe le contact sans prévenir l’autre personne.',
    first:
      'Un message sur un café, une vue ou un plan simple fonctionne mieux qu’une question générique. Ne partagez pas votre adresse ou vos horaires dans les premiers échanges. Si vous vous rencontrez, choisissez un lieu public et prévenez une personne de confiance.',
    faq: [
      'Sigo est-il gratuit à Tanger ?',
      'Le téléchargement et l’usage du chat sont gratuits. Les pièces sont facultatives pour les cadeaux virtuels et certains extras, et un abonnement VIP facultatif existe. Les achats sont traités par l’App Store ou Google Play.',
    ],
  }),

  // ------------------------------------------------------------------ AR hub
  {
    language: 'ar',
    topic: 'women-ma',
    slug: 'taaruf-amin-maroc',
    meta: {
      title: 'تعارف محترم وآمن في المغرب — Sigo',
      description:
        'Sigo للنساء في المغرب: محادثات خاصة دون جدول عام أو سباق متابعين. خصوصية، مسافة تقريبية، وحظر وإبلاغ. للبالغين 18+.',
    },
    h1: 'محادثة خاصة في المغرب، باحترام وخصوصية.',
    intro:
      'Sigo ليس موقع زواج ولا واجهة عرض عامة. إنه مساحة للبالغين من عمر 18 عاماً فأكثر، تبقى فيها المحادثة خاصة، ولا تُعدّ فيها أعداد المتابعين، ويحتفظ كل طرف بما يختار مشاركته. توضح هذه الصفحة كيف تستخدمينه في المغرب بحدود واضحة وأدوات أمان فعلية.',
    sections: [
      {
        h: 'مساحة خاصة لا واجهة عرض',
        p: 'لا يوجد في Sigo جدول عام تُعرض فيه رسائلك، ولا عدّاد متابعين تحتاجين إلى تغذيته. ملفك الشخصي يساعد الطرف الآخر على معرفة مع من يتحدث، لا على الأداء أمام جمهور. يمكنك ضبط ظهورك في الاكتشاف وإبقاء المحادثة بين الشخصين المعنيين.',
      },
      {
        h: 'الخصوصية في التفاصيل',
        p: 'الموقع اختياري والمسافة المعروضة تقريبية: لا يُعرض عنوانك ولا إحداثياتك الدقيقة. لست مضطرة إلى ذكر اسمك الكامل أو حيّك أو مكان عملك أو مواعيدك في الرسائل الأولى. لكل شخص وتيرته، دون ضغط.',
      },
      {
        h: 'الاحترام أساس التعارف',
        p: 'المحادثة المحترمة تقبل كلمة «لا» من المرة الأولى. لا يصرّ أحد على صور أو لقاء أو مكالمة. إذا تجاوز أحد حدودك، يمكنك التوقف عن الرد أو حظر الملف أو الإبلاغ عنه لفريق الإشراف. الحظر يقطع التواصل دون إشعار الطرف الآخر.',
      },
      {
        h: 'الدار البيضاء، الرباط، مراكش، طنجة',
        p: 'لكل مدينة وتيرتها: الدار البيضاء سريعة، الرباط أكثر هدوءاً، مراكش تختلط فيها حياة السكان والزوار، وطنجة تتطلع إلى البحر. تقدّم صفحات المدن أفكاراً واقعية لرسالة أولى واحتياطات تناسب السياق المحلي، دون وعد بلقاء.',
      },
      {
        h: 'المكالمة واللقاء اختيار لا إلزام',
        p: 'تبدأ مكالمات الفيديو أو الصوت من المحادثة وفقط عندما يوافق الطرفان. اللقاء ليس واجباً. إذا قررت رؤية شخص، فاختاري مكاناً عاماً، وأخبري شخصاً تثقين به، واحتفظي بوسيلة تنقل خاصة بك. Sigo ليس خدمة طوارئ.',
      },
    ],
    faqs: [
      ...COMMON_AR,
      [
        'هل Sigo مجاني في المغرب؟',
        'تحميل التطبيق واستخدام المحادثة مجانيان. العملات (coins) اختيارية وتُشترى داخل التطبيق للهدايا الافتراضية وبعض الإضافات، وهناك اشتراك VIP اختياري. تتم المشتريات عبر App Store أو Google Play.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksAr('/ar/taaruf-amin-maroc/'),
    linksTitle: 'مدن وأدلة للسلامة',
    updated: UPDATED,
  },

  {
    language: 'ar',
    topic: 'women-ma-guide',
    slug: 'hiwar-khass-muhtaram',
    meta: {
      title: 'محادثة خاصة محترمة — دليل Sigo',
      description:
        'قواعد بسيطة لمحادثة خاصة محترمة: حماية المعلومات، ملاحظة الضغط، الحظر والإبلاغ، واللقاء في مكان عام عند الحاجة.',
    },
    h1: 'محادثة خاصة محترمة: قواعد بسيطة.',
    intro:
      'الاحترام يظهر في التفاصيل: السؤال قبل إرسال صورة، قبول الرفض، وعدم الإصرار على مكالمة أو لقاء. يجمع هذا الدليل الأساسيات للحديث عبر الإنترنت بهدوء مع الحفاظ على التحكم في معلوماتك. Sigo مخصص للبالغين من عمر 18 عاماً فأكثر.',
    sections: [
      {
        h: 'اختاري مساحة بلا مسرح عام',
        p: 'فضّلي التطبيقات التي تبقى فيها المحادثة خاصة ولا يكون الملف الشخصي عرضاً. لا يوجد في Sigo جدول عام ولا سباق متابعين. يظهر ملفك في الاكتشاف حسب إعداداتك، ويبقى ما تقولينه داخل المحادثة بدلاً من عرضه على جمهور.',
      },
      {
        h: 'احمي معلوماتك الشخصية',
        p: 'الموقع اختياري والمسافة تقريبية. تجنبي إعطاء عنوانك أو حيّك أو مكان عملك أو مواعيدك في الرسائل الأولى. إذا أرسلت موقعاً داخل محادثة، فذلك الموقع المحدد يُشارك مع الطرف الآخر: أرسليه فقط عندما تريدين ذلك.',
      },
      {
        h: 'تعرّفي على علامات الضغط',
        p: 'الشخص الذي يحترم حدودك لا يصرّ على صور أو مكالمة أو لقاء فوري، ولا يجعلك تشعرين بالذنب لأنك لم تردي. إذا شعرت بالضغط أو التهديد أو محاولة العزل، أوقفي المحادثة: لست مضطرة إلى تبرير قرارك.',
      },
      {
        h: 'الحظر والإبلاغ',
        p: 'يمكنك الحظر من الملف أو المحادثة، ويقطع الحظر التواصل دون إشعار الطرف الآخر. يُرسل البلاغ إلى فريق الإشراف الذي قد يزيل محتوى أو يقيّد حساباً عند مخالفة القواعد. البلاغ لا يغني عن شكوى لدى السلطات المختصة.',
      },
      {
        h: 'إذا قررت لقاء شخص',
        p: 'اختاري مكاناً عاماً، واذهبي بوسيلة تنقل خاصة بك، وأخبري شخصاً تثقين به، واحتفظي بإمكانية المغادرة. لا يتحقق Sigo من هوية كل شخص أو نواياه. التطبيق للمحادثة، وليس لضمان لقاء أو لإرسال المساعدة.',
      },
    ],
    faqs: [
      ...COMMON_AR,
      [
        'هل يعرض Sigo موقعي الدقيق؟',
        'لا. يستخدم الاكتشاف القريب مسافة تقريبية ولا يعرض عنوانك أو إحداثياتك الدقيقة. لا تشاركين موقعاً محدداً إلا إذا اخترت إرساله داخل محادثة.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksAr('/ar/hiwar-khass-muhtaram/'),
    linksTitle: 'اقرئي أيضاً',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------ AR cities
  cityAr({
    topic: 'women-ma-casablanca',
    slug: 'casablanca-taaruf-amin',
    city: 'الدار البيضاء',
    title: 'تعارف آمن في الدار البيضاء — Sigo',
    description:
      'محادثة خاصة في الدار البيضاء دون جدول عام أو متابعين. مسافة تقريبية، حظر فوري، ومكالمات فقط عندما يرغب الطرفان.',
    h1: 'تحدّثي في الدار البيضاء دون تعريض نفسك.',
    intro:
      'الدار البيضاء مدينة سريعة، بين العمل والمقاهي والتنقل. يحافظ Sigo على خصوصية المحادثة: لا جدول عام تحتاجين إلى تغذيته، ولا عدّاد متابعين، ولا إلزام بتحويل الحديث إلى مكالمة. أنت تختارين لمن تردين وبأي وتيرة.',
    scene:
      'من المعاريف إلى غوتييه أو عين الذياب، تبدأ المحادثة غالباً من قهوة أو حيّ أو خطة نهاية الأسبوع. لا ينشر Sigo رسائلك على جدار عام. يمكنك قراءة الملف ورؤية مسافة تقريبية ثم تقرير إن كان التحية تستحق. وإذا لم يناسبك الحديث، تنتقلين بهدوء دون أثر عام.',
    privacy:
      'لا يُشارك موقعك الدقيق. يستخدم الاكتشاف مسافة مقربة ويبقى الموقع اختيارياً. إذا سُئلت مبكراً عن عنوانك أو حيّك أو مواعيدك، يمكنك الرفض أو التوقف عن الرد أو الحظر أو الإبلاغ. لا يُبلّغ الطرف الآخر عندما تحظرينه.',
    first:
      'رسالة ملموسة أفضل من سؤال عام: مقهى تحبينه، كتاب، أو حيّ تودين اكتشافه. تجنبي ذكر عنوانك أو طريقك اليومي في الرسائل الأولى. إذا قررت اللقاء، فاختاري مكاناً عاماً وأخبري شخصاً تثقين به.',
    faq: [
      'كيف أتحدث في الدار البيضاء دون إعطاء عنواني؟',
      'اتركي الموقع مغلقاً أو استخدمي الاكتشاف التقريبي فقط. لا ترسلي عنوانك أو مبنىك أو طريقك في المحادثة. لا يُشارك موقع محدد إلا إذا اخترت إرساله.',
    ],
  }),

  cityAr({
    topic: 'women-ma-rabat',
    slug: 'rabat-taaruf-amin',
    city: 'الرباط',
    title: 'تعارف آمن في الرباط — Sigo',
    description:
      'محادثات خاصة في الرباط دون جدول عام أو سباق متابعين. مسافة تقريبية، خصوصية، وأدوات للحظر والإبلاغ.',
    h1: 'محادثات في الرباط بهدوء وخصوصية.',
    intro:
      'للرباط إيقاع أكثر هدوءاً بين العمل والجامعة والتنزه. يقدم Sigo أحاديث خاصة، دون واجهة عامة أو ضغط للانتقال إلى مكالمة. أنت تقررين ما تشاركينه ومتى تنتهي المحادثة.',
    scene:
      'في أكدال أو حي الرياض أو قرب حسان، قد تبدأ المحادثة من قهوة أو معرض أو خطة بسيطة. يمنحك Sigo سياقاً كافياً لكتابة رسالة صادقة دون عرض حياتك. لا يوجد جدول عام تحتاجين إلى متابعته، فتتقدم المحادثة بوتيرتك.',
    privacy:
      'يعرض التطبيق مسافة تقريبية لا عنوانك. يمكنك إبقاء الموقع مغلقاً ومتابعة الحديث. إذا أصرّ أحد على معرفة حيّك أو مواعيدك، يمكنك التوقف عن الرد أو الحظر أو الإبلاغ من الملف أو المحادثة.',
    first:
      'سؤال عن مقهى أو حديقة أو خطة نهاية الأسبوع يفتح الباب غالباً. لا تشاركي عنوانك أو مبنىك أو مواعيد عملك في الرسائل الأولى. إذا التقيتما، فاختاري مكاناً عاماً واذهبي بوسيلتك الخاصة.',
    faq: [
      'هل يمكنني استخدام Sigo دون الظهور في الاكتشاف؟',
      'يمكنك ضبط ظهورك من إعدادات الملف. إذا أوقفتِ الظهور، يمكنك متابعة المحادثات الحالية، لكن الأشخاص الجدد لن يجدوك قريباً.',
    ],
  }),

  cityAr({
    topic: 'women-ma-marrakech',
    slug: 'marrakech-taaruf-amin',
    city: 'مراكش',
    title: 'تعارف آمن في مراكش — Sigo',
    description:
      'محادثة خاصة في مراكش دون جدول عام. خصوصية، مسافة تقريبية وحظر فوري، مع مراعاة السياق المحلي.',
    h1: 'تحدّثي في مراكش باحترام وخصوصية.',
    intro:
      'تختلط في مراكش حياة السكان والزوار وإيقاعات مختلفة. يحافظ Sigo على خصوصية الحديث ويترك لك قرار ما تحكينه، دون جدول عام أو إلزام بلقاء أي شخص. تبقى الحصافة المحلية أولوية.',
    scene:
      'في جيليز أو الهيفرناج أو حول المدينة القديمة، قد تبدأ المحادثة من مقهى أو حديقة أو خطة نهاية الأسبوع. لا يحوّل Sigo ملفك إلى واجهة عامة. يمكنك أخذ وقتك في قراءة الملف قبل الرد واختيار وتيرة تناسبك.',
    privacy:
      'لا يُعرض عنوانك أو إحداثياتك الدقيقة. يستخدم الاكتشاف مسافة تقريبية والموقع اختياري. لا تشاركي اسم رياضك أو فندقك أو حيّك في الرسائل الأولى. إذا أصرّ أحد، يمكنك الحظر أو الإبلاغ دون تبرير.',
    first:
      'جرّبي موضوعاً محلياً بسيطاً: مقهى، حديقة، معرض. تجنبي ذكر مكان إقامتك أو مواعيدك الدقيقة. إذا قررت اللقاء، فاختاري مكاناً عاماً ومزدحماً وأخبري شخصاً تثقين به.',
    faq: [
      'هل من الحصيف الحديث مع الزوار في مراكش؟',
      'الحصافة نفسها مع أي شخص لا تعرفينه: لا تشاركي عنوانك أو مكان إقامتك، واختاري مكاناً عاماً عند اللقاء، واحتفظي بوسيلة تنقل خاصة. لا يتحقق Sigo من نوايا المستخدمين.',
    ],
  }),

  cityAr({
    topic: 'women-ma-tanger',
    slug: 'tanger-taaruf-amin',
    city: 'طنجة',
    title: 'تعارف آمن في طنجة — Sigo',
    description:
      'محادثة خاصة في طنجة دون جدول عام أو متابعين. مسافة تقريبية، خصوصية، وحظر وإبلاغ للحفاظ على التحكم في الحديث.',
    h1: 'محادثات في طنجة دون فقدان التحكم.',
    intro:
      'تطل طنجة على البحر وتعيش بين المركز والأحياء والرحيل. يتيح لك Sigo الحديث بشكل خاص مع بالغين قريبين، دون واجهة عامة أو ضغط للقاء. تحتفظين بالتحكم في معلوماتك.',
    scene:
      'من وسط المدينة إلى مالاباطا أو مرشان، قد تبدأ المحادثة من قهوة أو نزهة أو خطة نهاية الأسبوع. لا يوجد في Sigo جدول عام تُعرض فيه رسائلك. يمكنك قراءة الملف بعناية قبل الرد وإيقاف الحديث متى شئت.',
    privacy:
      'المسافة المعروضة تقريبية وليست عنوانك. الموقع اختياري ويمكنك إغلاقه. إذا سأل أحد مبكراً عن مكان سكنك أو وقت عودتك، يمكنك الرفض أو الحظر أو الإبلاغ. الحظر يقطع التواصل دون إشعار الطرف الآخر.',
    first:
      'رسالة عن مقهى أو منظر أو خطة بسيطة أفضل من سؤال عام. لا تشاركي عنوانك أو مواعيدك في الرسائل الأولى. إذا التقيتما، فاختاري مكاناً عاماً وأخبري شخصاً تثقين به.',
    faq: [
      'هل Sigo مجاني في طنجة؟',
      'تحميل التطبيق واستخدام المحادثة مجانيان. العملات اختيارية للهدايا الافتراضية وبعض الإضافات، وهناك اشتراك VIP اختياري. تتم المشتريات عبر App Store أو Google Play.',
    ],
  }),
];
