// Women-focused "earn" pages. These describe the real call-earning terms and
// are kept out of LANDINGS / sitemap until payouts are actually configured
// (finance_settings.payout_provider and earnings_hold_hours set). Flip the
// WOMEN_EARN_LIVE flag in landings.mjs when that happens, not before.

const UPDATED = '2026-12-20';

const TERMS = {
  commissionPct: 40,
  creatorPct: 60,
  minWithdrawalUsd: 20,
  holdHours: 72,
  payoutDay: 5, // legacy monthly batch day; payouts are weekly on Monday now
  minPriceCoins: 20,
  maxPriceCoins: 70,
};

// ---------------------------------------------------------------------------
// Per-language link blocks
// ---------------------------------------------------------------------------

const linksEs = (self) =>
  [
    { href: '/es/ganar-dinero-desde-casa-venezuela-mujeres/', label: 'Ganar dinero desde casa en Venezuela' },
    { href: '/es/trabajar-desde-casa-venezuela-mujeres/', label: 'Trabajar desde casa paso a paso' },
    { href: '/es/videollamadas-pagadas-venezuela-mujeres/', label: 'Videollamadas pagadas' },
    { href: '/es/retiro-ganancias-venezuela-mujeres/', label: 'Cobrar por transferencia o cripto (USDT o USDC)' },
    { href: '/es/venezuela-mujeres/', label: 'Mujeres en Venezuela' },
    { href: '/es/venezuela-mujeres-ganancias/', label: 'Ganancias para mujeres en Venezuela' },
    { href: '/es/colombia-mujeres/', label: 'Mujeres en Colombia' },
    { href: '/es/amistad-en-linea-segura-para-mujeres/', label: 'Amistad en línea segura' },
    { href: '/es/chat-y-videollamada-sin-acoso/', label: 'Chat sin acoso' },
    { href: '/legal/child-safety', label: 'Seguridad y menores' },
    { href: '/legal/delete-account', label: 'Eliminar mi cuenta' },
    { href: '/legal/privacy', label: 'Privacidad' },
    { href: '/app/', label: 'Abrir Sigo en la web' },
  ].filter((l) => l.href !== self);

const linksEn = (self) =>
  [
    { href: '/en/philippines-safe-chat-for-women/', label: 'Women in the Philippines' },
    { href: '/en/safe-online-chat-for-women-philippines/', label: 'Safe online chat' },
    { href: '/en/make-friends-without-a-public-feed/', label: 'Friends with an optional feed' },
    { href: '/legal/child-safety', label: 'Safety and minors' },
    { href: '/legal/delete-account', label: 'Delete my account' },
    { href: '/legal/privacy', label: 'Privacy policy' },
    { href: '/app/', label: 'Open Sigo on the web' },
  ].filter((l) => l.href !== self);

const linksFil = (self) =>
  [
    { href: '/fil/filipinas-ligtas-na-chat-para-sa-kababaihan/', label: 'Kababaihan sa Pilipinas' },
    { href: '/fil/ligtas-na-online-chat-para-sa-kababaihan/', label: 'Ligtas na online chat' },
    { href: '/legal/child-safety', label: 'Kaligtasan at menor de edad' },
    { href: '/legal/delete-account', label: 'I-delete ang account' },
    { href: '/legal/privacy', label: 'Privacy' },
    { href: '/app/', label: 'Buksan ang Sigo sa web' },
  ].filter((l) => l.href !== self);

const linksFr = (self) =>
  [
    { href: '/fr/maroc-rencontres-securisees/', label: 'Femmes au Maroc' },
    { href: '/fr/discussion-privee-respectueuse/', label: 'Discussion respectueuse' },
    { href: '/legal/child-safety', label: 'Sécurité et mineurs' },
    { href: '/legal/delete-account', label: 'Supprimer mon compte' },
    { href: '/legal/privacy', label: 'Confidentialité' },
    { href: '/app/', label: 'Ouvrir Sigo sur le web' },
  ].filter((l) => l.href !== self);

const linksAr = (self) =>
  [
    { href: '/ar/taaruf-amin-maroc/', label: 'نساء في المغرب' },
    { href: '/ar/hiwar-khass-muhtaram/', label: 'محادثة محترمة' },
    { href: '/legal/child-safety', label: 'السلامة والقُصّر' },
    { href: '/legal/delete-account', label: 'حذف حسابي' },
    { href: '/legal/privacy', label: 'الخصوصية' },
    { href: '/app/', label: 'فتح Sigo على الويب' },
  ].filter((l) => l.href !== self);

export const WOMEN_EARN_LANDINGS = [
  // ------------------------------------------------------------------- Spanish
  {
    key: 'women-earn-es',
    language: 'es',
    topic: 'women-earn',
    slug: 'ganar-coins-en-sigo-mujeres',
    meta: {
      title: 'Ganar dinero con Sigo en llamadas — condiciones reales',
      description:
        'Gana en Sigo con llamadas pagadas: 60% para ti, pagos por transferencia o cripto, retiro desde 20 USD con KYC, retención de 72 h y pago semanal el lunes. Sin ingresos garantizados.',
    },
    h1: 'Gana dinero desde casa con Sigo: las condiciones reales.',
    intro:
      'En Sigo puedes cobrar por las llamadas que decidas aceptar. No hay cuota de inscripción ni un botón que genere ingresos: ganas cuando otra persona gasta coins en una llamada contigo y tú completas la verificación necesaria. Esta página explica cuánto se queda la plataforma, cómo cobras por transferencia bancaria o cripto (USDT o USDC) y qué no te promete la app.',
    quickFacts: [
      '60 % para ti',
      'Pago por transferencia bancaria o cripto (USDT o USDC)',
      'Retiro desde 20 USD con KYC',
      'Retención de 72 horas',
      'Sin ingresos garantizados',
    ],
    share: {
      label: 'Compartir por WhatsApp',
      text: 'En Sigo ganas el 60 % de las llamadas pagadas que aceptas, con pagos por transferencia bancaria o cripto (USDT o USDC). Mira las condiciones reales.',
    },
    sections: [
      {
        h: 'De dónde salen exactamente las ganancias',
        p: 'Sigo registra una ganancia cuando un usuario gasta coins en una llamada de pago contigo. El valor de la llamada se calcula por minuto según el precio que tú configuras. Los regalos, los mensajes y el tiempo que pasas navegando no generan ganancias. La app no te paga por registrarte, por invitaciones ni por permanecer conectada.',
      },
      {
        h: 'Comisión del 40% y precio por minuto',
        p: `Del valor de cada llamada, Sigo retiene un ${TERMS.commissionPct}% de comisión y el ${TERMS.creatorPct}% restante se registra a tu favor. Tú eliges tu precio por minuto dentro del rango de ${TERMS.minPriceCoins} a ${TERMS.maxPriceCoins} coins que permite la app. El importe neto se guarda en dólares en una cartera de ganancias separada de tus coins; no se convierte automáticamente en coins ni en saldo de compras.`,
      },
      {
        h: 'Cuándo puedes retirar',
        p: `El retiro mínimo es de ${TERMS.minWithdrawalUsd} USD. Antes de solicitar un pago debes completar la verificación de identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC) como método de cobro; la disponibilidad puede variar según el país. Tus ganancias se retienen ${TERMS.holdHours} horas antes de poder solicitarse y los pagos se procesan en un lote mensual el día ${TERMS.payoutDay}. Las solicitudes se revisan y solo se marcan como pagadas cuando el pago se realiza de verdad. Si tu método aún no está habilitado, tus ganancias quedan registradas pero no se pueden cobrar todavía.`,
      },
      {
        h: 'Lo que esta página no promete',
        p: 'No hay garantía de ingresos. Lo que ganas depende de cuántas personas quieran llamarte, de tu disponibilidad y de tu precio; muchas cuentas ganan poco o nada. Los coins son créditos dentro de la app, no dinero electrónico: no se pueden transferir a otra persona ni canjear fuera de Sigo. Los ingresos pueden tener obligaciones fiscales en tu país, y cumplirlas es tu responsabilidad.',
      },
      {
        h: 'Empezar sin exponerte',
        p: 'Completa tu perfil con lo que te sienta cómoda mostrando, elige un precio que puedas sostener y acepta solo las llamadas que quieras. Puedes bloquear o reportar a cualquier usuario y terminar una llamada cuando lo necesites. Sigo es para mayores de 18 años; las cuentas de menores no pueden participar en el programa de ganancias.',
      },
    ],
    faqs: [
      {
        q: '¿Tengo que pagar algo para empezar a ganar en Sigo?',
        a: 'No. Descargar Sigo y crear la cuenta es gratis, y no existe una cuota para participar. Ganas únicamente cuando otra persona gasta coins en una llamada contigo.',
      },
      {
        q: '¿Los coins que gano son dinero?',
        a: 'No. Los coins son créditos dentro de la app. Las ganancias se registran aparte, en dólares, y solo se pueden cobrar mediante una solicitud de retiro aprobada y pagada por transferencia bancaria o cripto (USDT o USDC).',
      },
      {
        q: '¿Por qué todavía no puedo retirar?',
        a: 'El retiro requiere identidad verificada, un método de cobro habilitado (transferencia bancaria o cripto USDT/USDC), 20 USD acumulados y cumplir la retención de 72 horas. Las ganancias se procesan en el lote semanal del lunes y solo se marcan como pagadas cuando el pago se realiza de verdad; después, los tiempos de acreditación dependen de tu banco o de la red de cripto.',
      },
      {
        q: '¿Sigo garantiza que voy a ganar?',
        a: 'No. No hay ingresos garantizados ni mínimos prometidos. La cantidad depende de la demanda real de llamadas, de tu disponibilidad y de tu precio por minuto.',
      },
    ],
    links: linksEs('/es/ganar-coins-en-sigo-mujeres/'),
    linksTitle: 'Seguridad y contexto',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------- English
  {
    key: 'women-earn-en',
    language: 'en',
    topic: 'women-earn',
    slug: 'earn-coins-on-sigo-women',
    meta: {
      title: 'How women earn coins on Sigo calls — real terms',
      description:
        'Earn from paid calls on Sigo: you keep 60%, Sigo takes 40%, $20 minimum withdrawal, a 72-hour hold, weekly payout on Monday and KYC. No income guarantee; coins are not cash.',
    },
    h1: 'Earning coins on Sigo: the real terms.',
    intro:
      'Sigo lets you charge for the calls you choose to accept. There is no sign-up fee and no button that creates income: you earn when someone spends coins on a paid call with you and you complete the required verification. This page states the commission, the withdrawal rules and what the app does not promise.',
    sections: [
      {
        h: 'Where earnings actually come from',
        p: 'Sigo records earnings when a user spends coins on a paid call with you. The call value is calculated per minute at the price you set. Gifts, messages and time spent browsing do not create earnings. The app does not pay you for signing up, for invites or for staying online.',
      },
      {
        h: 'A 40% commission and your per-minute price',
        p: `For each call, Sigo keeps a ${TERMS.commissionPct}% commission and the remaining ${TERMS.creatorPct}% is recorded in your favour. You choose your per-minute price within the app range of ${TERMS.minPriceCoins} to ${TERMS.maxPriceCoins} coins. Your net amount is tracked in US dollars in a separate earnings wallet, not as coins and not as store credit.`,
      },
      {
        h: 'When you can withdraw',
        p: `The minimum withdrawal is $${TERMS.minWithdrawalUsd}. Before requesting a payout you must complete identity verification (KYC) and choose bank transfer or crypto (USDT or USDC) as your payout method; availability may vary by country. Earnings are held for ${TERMS.holdHours} hours, processed in a monthly batch on Monday and marked paid only when the payout is actually made; bank transfer or crypto network times after that depend on your bank or network. If your method is not enabled yet, your earnings stay recorded but cannot be cashed out.`,
      },
      {
        h: 'What this page does not promise',
        p: 'There is no income guarantee. What you earn depends on how many people want to call you, your availability and your price; many accounts earn little or nothing. Coins are in-app credits, not electronic money: they cannot be transferred to another person or redeemed outside Sigo. Earnings may create tax obligations in your country, and meeting them is your responsibility.',
      },
      {
        h: 'Start without exposing yourself',
        p: 'Fill in your profile with what you are comfortable showing, choose a price you can sustain and accept only the calls you want. You can block or report any user and end a call whenever you need to. Sigo is for adults 18 and over; accounts held by minors cannot take part in the earnings programme.',
      },
    ],
    faqs: [
      {
        q: 'Do I have to pay to start earning on Sigo?',
        a: 'No. Downloading Sigo and creating an account is free, and there is no participation fee. You earn only when another person spends coins on a call with you.',
      },
      {
        q: 'Are the coins I earn cash?',
        a: 'No. Coins are in-app credits. Earnings are tracked separately in US dollars and can only be cashed out through an approved withdrawal request that is actually transferred.',
      },
      {
        q: 'Why can I not withdraw yet?',
        a: 'Withdrawal requires a verified identity, an enabled payout method (bank transfer or crypto USDT/USDC), $20 in earned balance and the 72-hour hold. Earnings are processed in the weekly batch on Monday and marked paid only when the payout is actually made.',
      },
      {
        q: 'Does Sigo guarantee I will earn?',
        a: 'No. There is no guaranteed income and no promised minimum. The amount depends on real call demand, your availability and your per-minute price.',
      },
    ],
    links: linksEn('/en/earn-coins-on-sigo-women/'),
    linksTitle: 'Safety and context',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------- Filipino
  {
    key: 'women-earn-fil',
    language: 'fil',
    topic: 'women-earn',
    slug: 'kumita-ng-coins-sa-sigo-kababaihan',
    meta: {
      title: 'Paano kumita ng coins sa Sigo — totoong kondisyon',
      description:
        'Kumita sa bayad na tawag sa Sigo: 60% sa iyo, 40% komisyon, $20 minimum withdrawal, 72-oras na hold, payout tuwing Lunes at KYC. Walang garantiya ng kita; hindi pera ang coins.',
    },
    h1: 'Kumita ng coins sa Sigo: ang totoong kondisyon.',
    intro:
      'Puwede kang maningil sa mga tawag na pinili mong tanggapin sa Sigo. Walang bayad sa pagpaparehistro at walang pindutan na kusang gumagawa ng kita: kumikita ka kapag may gumastos ng coins sa bayad na tawag sa iyo at natapos mo ang kinakailangang verification. Ipinaliwanag ng pahinang ito ang komisyon, ang patakaran sa withdrawal at ang hindi ipinapangako ng app.',
    sections: [
      {
        h: 'Saan talaga nagmumula ang kita',
        p: 'Nagre-record ang Sigo ng kita kapag may user na gumastos ng coins sa bayad na tawag sa iyo. Kinukuwenta ang halaga ng tawag kada minuto ayon sa presyong ikaw ang nagtatakda. Hindi kumikita sa regalo, mensahe o oras na ginugugol sa pagbabrowse. Hindi ka binabayaran ng app sa pag-sign up, sa pag-imbita o sa pananatiling online.',
      },
      {
        h: '40% komisyon at presyo kada minuto',
        p: `Sa bawat tawag, kumukuha ang Sigo ng ${TERMS.commissionPct}% komisyon at ang natitirang ${TERMS.creatorPct}% ang naitala para sa iyo. Ikaw ang pumipili ng presyo kada minuto sa loob ng ${TERMS.minPriceCoins} hanggang ${TERMS.maxPriceCoins} coins na pinapayagan ng app. Ang netong halaga ay naka-track sa US dollars sa hiwalay na earnings wallet, hindi bilang coins at hindi bilang store credit.`,
      },
      {
        h: 'Kailan ka makakapag-withdraw',
        p: `Ang minimum withdrawal ay $${TERMS.minWithdrawalUsd}. Bago mag-request ng payout, kailangan mong tapusin ang identity verification (KYC) at magdagdag ng payout method na sinusuportahan sa iyong bansa. Sinusuri ang mga request at minamarkahan lang na bayad kapag nagawa na talaga ang transfer. Depende sa bansa ang mga method at provider; kung hindi pa bukas sa iyo, mananatiling nakatala ang kita pero hindi pa ito maipapalit sa pera. Hinahawakan ang kita nang 72 oras, pinoproseso sa minggu-mingging batch tuwing Lunes at minamarkahan lang na bayad kapag naisagawa na talaga ang transfer; pagkatapos, depende sa bangko ang tagal.`,
      },
      {
        h: 'Ano ang hindi ipinapangako ng pahinang ito',
        p: 'Walang garantiya ng kita. Depende ang kikitain mo sa dami ng gustong tumawag sa iyo, sa availability mo at sa presyo mo; maraming account ang kumikita ng kaunti o wala. Ang coins ay credits sa loob ng app, hindi electronic money: hindi ito maipapasa sa ibang tao o maipapalit sa labas ng Sigo. Maaaring may tax obligations ka sa iyong bansa, at responsibilidad mo ang pagsunod dito.',
      },
      {
        h: 'Magsimula nang hindi nagbubukas ng masyado',
        p: 'Punan ang profile ng komportable kang ipakita, pumili ng presyong kaya mong panatilihin at tanggapin lang ang mga tawag na gusto mo. Puwede kang mag-block o mag-report ng user at tapusin ang tawag kahit kailan. Para sa 18 pataas ang Sigo; hindi puwedeng sumali sa earnings programme ang account ng menor de edad.',
      },
    ],
    faqs: [
      {
        q: 'Kailangan bang magbayad para makapagsimulang kumita sa Sigo?',
        a: 'Hindi. Libre ang pag-download at paggawa ng account, at walang bayad sa pagsali. Kumikita ka lang kapag may gumastos ng coins sa bayad na tawag sa iyo.',
      },
      {
        q: 'Pera ba ang coins na kinikita ko?',
        a: 'Hindi. Credits sa loob ng app ang coins. Hiwalay na naka-track sa US dollars ang kita at maipapalit lang ito sa pera sa pamamagitan ng aprubadong withdrawal request na totoong na-transfer.',
      },
      {
        q: 'Bakit hindi pa ako makapag-withdraw?',
        a: 'Kailangan ng verified identity, sinusuportahang payout method at payout na bukas sa iyong bansa. Hanggang hindi kumpleto ang mga ito, nakatala ang kita pero hindi pa ito maipapasa.',
      },
      {
        q: 'Ginagarantiya ba ng Sigo na kikita ako?',
        a: 'Hindi. Walang garantiyang kita at walang ipinapangakong minimum. Depende ang halaga sa totoong demand ng tawag, sa availability mo at sa presyo kada minuto.',
      },
    ],
    links: linksFil('/fil/kumita-ng-coins-sa-sigo-kababaihan/'),
    linksTitle: 'Kaligtasan at konteksto',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------- French
  {
    key: 'women-earn-fr',
    language: 'fr',
    topic: 'women-earn',
    slug: 'gagner-des-coins-sur-sigo-femmes',
    meta: {
      title: 'Comment gagner des coins sur Sigo — conditions réelles',
      description:
        'Gagnez sur les appels payants Sigo : 60 % pour vous, 40 % de commission, retrait 20 USD, rétention 72 h, paiement le lundi et KYC. Aucun revenu garanti.',
    },
    h1: 'Gagner des coins sur Sigo : les conditions réelles.',
    intro:
      'Sigo vous permet de facturer les appels que vous choisissez d’accepter. Il n’y a ni frais d’inscription ni bouton qui crée un revenu : vous gagnez lorsqu’une personne dépense des coins pour un appel payant avec vous et que vous avez terminé la vérification requise. Cette page indique la commission, les règles de retrait et ce que l’application ne promet pas.',
    sections: [
      {
        h: 'D’où viennent réellement les gains',
        p: 'Sigo enregistre un gain lorsqu’un utilisateur dépense des coins pour un appel payant avec vous. La valeur de l’appel est calculée à la minute selon le prix que vous fixez. Les cadeaux, les messages et le temps passé à naviguer ne créent aucun gain. L’application ne paie pas l’inscription, les invitations ou le fait de rester connectée.',
      },
      {
        h: 'Une commission de 40 % et votre prix à la minute',
        p: `Pour chaque appel, Sigo retient une commission de ${TERMS.commissionPct} % et les ${TERMS.creatorPct} % restants sont enregistrés en votre faveur. Vous choisissez votre prix à la minute dans la fourchette de ${TERMS.minPriceCoins} à ${TERMS.maxPriceCoins} coins autorisée par l’application. Le montant net est suivi en dollars US dans un portefeuille de gains séparé, pas en coins et pas en crédit boutique.`,
      },
      {
        h: 'Quand vous pouvez retirer',
        p: `Le retrait minimum est de ${TERMS.minWithdrawalUsd} USD. Avant de demander un paiement, vous devez terminer la vérification d’identité (KYC) et ajouter un moyen de paiement pris en charge dans votre pays. Les demandes sont examinées et ne sont marquées payées que lorsque le transfert est réellement effectué. Les moyens et les prestataires dépendent du pays ; si le vôtre n’est pas encore activé, vos gains restent enregistrés mais ne peuvent pas être encaissés. Les gains sont retenus 72 heures, traités en un lot hebdomadaire du lundi et marqués payés uniquement lorsque le transfert est réellement effectué ; ensuite, les délais dépendent de votre banque.`,
      },
      {
        h: 'Ce que cette page ne promet pas',
        p: 'Aucun revenu n’est garanti. Ce que vous gagnez dépend du nombre de personnes qui veulent vous appeler, de votre disponibilité et de votre prix ; beaucoup de comptes gagnent peu ou rien. Les coins sont des crédits internes, pas de la monnaie électronique : ils ne peuvent être transférés à une autre personne ni convertis en dehors de Sigo. Les gains peuvent créer des obligations fiscales dans votre pays, et les respecter relève de votre responsabilité.',
      },
      {
        h: 'Commencer sans trop s’exposer',
        p: 'Remplissez votre profil avec ce que vous êtes à l’aise de montrer, choisissez un prix que vous pouvez tenir et acceptez seulement les appels que vous voulez. Vous pouvez bloquer ou signaler un utilisateur et mettre fin à un appel quand vous en avez besoin. Sigo est réservé aux 18 ans et plus ; les comptes de mineurs ne peuvent pas participer au programme de gains.',
      },
    ],
    faqs: [
      {
        q: 'Faut-il payer pour commencer à gagner sur Sigo ?',
        a: 'Non. Le téléchargement et la création du compte sont gratuits, et il n’y a pas de frais de participation. Vous gagnez uniquement lorsqu’une autre personne dépense des coins pour un appel avec vous.',
      },
      {
        q: 'Les coins que je gagne sont-ils de l’argent ?',
        a: 'Non. Les coins sont des crédits internes à l’application. Les gains sont suivis séparément en dollars US et ne peuvent être encaissés que par une demande de retrait approuvée et réellement transférée.',
      },
      {
        q: 'Pourquoi ne puis-je pas encore retirer ?',
        a: 'Le retrait exige une identité vérifiée, un moyen de paiement pris en charge et l’activation des paiements pour votre pays. Tant que ces conditions ne sont pas remplies, vos gains restent enregistrés mais ne peuvent pas être transférés.',
      },
      {
        q: 'Sigo garantit-il que je vais gagner ?',
        a: 'Non. Aucun revenu n’est garanti et aucun minimum n’est promis. Le montant dépend de la demande réelle d’appels, de votre disponibilité et de votre prix à la minute.',
      },
    ],
    links: linksFr('/fr/gagner-des-coins-sur-sigo-femmes/'),
    linksTitle: 'Sécurité et contexte',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------- Arabic
  {
    key: 'women-earn-ar',
    language: 'ar',
    topic: 'women-earn',
    slug: 'kasb-coins-sigo-nisa',
    meta: {
      title: 'كيف تكسبين العملات في Sigo — الشروط الحقيقية',
      description:
        'اكسبي من المكالمات المدفوعة في Sigo: 60% لك، عمولة 40%، حد سحب 20 دولاراً، احتجاز 72 ساعة، دفع أسبوعي في اليوم الخامس وتحقق KYC. لا ضمان للدخل والعملات ليست نقداً.',
    },
    h1: 'كسب العملات في Sigo: الشروط الحقيقية.',
    intro:
      'يتيح لك Sigo تقاضي مقابل على المكالمات التي تختارين قبولها. لا توجد رسوم تسجيل ولا زر يُنشئ دخلاً: تكسبين عندما ينفق شخص عملات على مكالمة مدفوعة معك وتُكملين التحقق المطلوب. توضح هذه الصفحة العمولة وقواعد السحب وما لا يَعِد به التطبيق.',
    sections: [
      {
        h: 'من أين يأتي الكسب فعلاً',
        p: 'يسجّل Sigo الكسب عندما ينفق مستخدم عملات على مكالمة مدفوعة معك. تُحسب قيمة المكالمة بالدقيقة وفق السعر الذي تحدّدينه. الهدايا والرسائل والوقت الذي تقضينه في التصفح لا تُنشئ كسباً. لا يدفع التطبيق مقابل التسجيل أو الدعوات أو البقاء متصلة.',
      },
      {
        h: 'عمولة 40% وسعرك بالدقيقة',
        p: `من كل مكالمة تحتفظ Sigo بعمولة ${TERMS.commissionPct}% ويُسجَّل لك الـ${TERMS.creatorPct}% المتبقي. تختارين سعرك بالدقيقة ضمن نطاق ${TERMS.minPriceCoins} إلى ${TERMS.maxPriceCoins} عملة الذي يسمح به التطبيق. يُتابَع صافي المبلغ بالدولار الأمريكي في محفظة أرباح منفصلة، لا كعملات ولا كرصيد شراء.`,
      },
      {
        h: 'متى يمكنك السحب',
        p: `الحد الأدنى للسحب ${TERMS.minWithdrawalUsd} دولاراً. قبل طلب الدفع يجب إكمال التحقق من الهوية (KYC) وإضافة وسيلة دفع مدعومة في بلدك. تُراجع الطلبات ولا تُعتبر مدفوعة إلا عند تنفيذ التحويل فعلاً. تعتمد الوسائل ومزودو الدفع على البلد؛ وإذا لم يكن بلدك مفعّلاً بعد، يبقى كسبك مسجلاً لكن لا يمكن صرفه. تُحتجز الأرباح 72 ساعة وتُعالج في دفعة أسبوعياًة يوم الاثنين ولا تُعتبر مدفوعة إلا عند تنفيذ التحويل فعلاً؛ وبعدها تعتمد المدة على بنكك.`,
      },
      {
        h: 'ما لا تَعِد به هذه الصفحة',
        p: 'لا يوجد ضمان للدخل. ما تكسبينه يعتمد على عدد من يريدون الاتصال بك وعلى توفّرك وسعرك؛ وكثير من الحسابات تكسب القليل أو لا شيء. العملات أرصدة داخل التطبيق وليست نقوداً إلكترونية: لا يمكن تحويلها إلى شخص آخر ولا صرفها خارج Sigo. قد يرتب الكسب التزامات ضريبية في بلدك، والالتزام بها مسؤوليتك.',
      },
      {
        h: 'ابدئي دون تعريض نفسك',
        p: 'املئي ملفك بما ترتاحين لعرضه، واختاري سعراً تستطيعين الالتزام به، واقبلي فقط المكالمات التي تريدينها. يمكنك حظر أي مستخدم أو الإبلاغ عنه وإنهاء المكالمة عند الحاجة. Sigo للبالغين من 18 عاماً فأكثر؛ ولا يمكن لحسابات القُصّر المشاركة في برنامج الكسب.',
      },
    ],
    faqs: [
      {
        q: 'هل يجب أن أدفع لأبدأ الكسب في Sigo؟',
        a: 'لا. تحميل Sigo وإنشاء الحساب مجانيان، ولا توجد رسوم مشاركة. تكسبين فقط عندما ينفق شخص آخر عملات على مكالمة معك.',
      },
      {
        q: 'هل العملات التي أكسبها نقود؟',
        a: 'لا. العملات أرصدة داخل التطبيق. يُتابَع الكسب منفصلاً بالدولار الأمريكي، ولا يمكن صرفه إلا عبر طلب سحب مُعتمد ويُنفَّذ فعلاً.',
      },
      {
        q: 'لماذا لا أستطيع السحب بعد؟',
        a: 'يتطلب السحب هوية موثّقة ووسيلة دفع مدعومة وتفعيل المدفوعات لبلدك. وحتى تتحقق هذه الشروط يبقى كسبك مسجلاً لكن لا يمكن تحويله.',
      },
      {
        q: 'هل تضمن Sigo أنني سأكسب؟',
        a: 'لا. لا يوجد دخل مضمون ولا حد أدنى موعود. يعتمد المبلغ على الطلب الحقيقي على المكالمات وعلى توفّرك وسعرك بالدقيقة.',
      },
    ],
    links: linksAr('/ar/kasb-coins-sigo-nisa/'),
    linksTitle: 'السلامة والسياق',
    updated: UPDATED,
  },
];
