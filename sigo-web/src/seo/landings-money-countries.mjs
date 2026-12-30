// Country money pages: how adults in Sigo's biggest markets actually earn and
// get paid. Nigeria is the largest inbound market today, followed by the
// Philippines, Kenya, Ghana, South Africa and the Spanish/Arabic-speaking
// countries, and the queries behind that traffic are transactional
// ("earn from home in Nigeria", "how to withdraw money", "paid video calls").
//
// Every number comes from live production on 2026-12-30:
//   finance_settings: usd_per_coin_micros 8000 (1 coin = $0.008),
//   commission_rate_bps 4000 (the creator keeps 60% of what is spent on them),
//   min_withdrawal_minor 2000 ($20), earnings_hold_hours 72,
//   payout_cadence weekly with payout_weekday 1 (Monday),
//   payout_provider "Manual bank transfer", crypto_payouts_enabled with
//   USDT and USDC over Tron, Ethereum and Polygon.
//
// Copy rules: no local rail is claimed (no M-Pesa, GCash, OPay or PayPal
// integration), no income is guaranteed, 18+ throughout, no explicit wording,
// and the feed and live rooms are described as optional, never denied.

const VALUES = {
  coin: '$0.008',
  share: '60%',
  min: '$20',
  hold: '72',
};

// Per-market facts. `name` is the bare country word for titles, `in` carries the
// local preposition so sentences stay grammatical in every language.
const MARKETS = {
  en: [
    {
      key: 'nigeria', name: 'Nigeria', in: 'in Nigeria',
      cities: 'Lagos, Abuja and Port Harcourt',
      note: 'Most people there are on a phone first and buy data in small bundles, so an app that measures earnings in dollars and runs on modest hardware fits how people already work.',
    },
    {
      key: 'kenya', name: 'Kenya', in: 'in Kenya',
      cities: 'Nairobi, Mombasa and Kisumu',
      note: 'Kenyan earners usually move money through a mobile wallet they already have, which is why a dollar payout you transfer yourself is easier to plan around than a local payroll.',
    },
    {
      key: 'ghana', name: 'Ghana', in: 'in Ghana',
      cities: 'Accra, Kumasi and Takoradi',
      note: 'In Ghana the realistic side income is something you run in the evening from a phone, not a shift you travel to.',
    },
    {
      key: 'south-africa', name: 'South Africa', in: 'in South Africa',
      cities: 'Johannesburg, Cape Town and Durban',
      note: 'South Africans already use international apps for income, so the open questions are payout proof and account safety rather than whether online work is real.',
    },
    {
      key: 'philippines', name: 'the Philippines', in: 'in the Philippines',
      cities: 'Manila, Cebu and Davao',
      note: 'The Philippines runs on freelance and virtual-assistant work, and English-medium chat is a normal paid skill there.',
    },
    {
      key: 'uganda', name: 'Uganda', in: 'in Uganda',
      cities: 'Kampala, Entebbe and Gulu',
      note: 'In Uganda most online income starts with one phone and a data bundle, so a low entry cost matters more than a long feature list.',
    },
  ],
  es: [
    {
      key: 'colombia', name: 'Colombia', in: 'en Colombia',
      cities: 'Bogotá, Medellín y Cali',
      note: 'En Colombia el ingreso extra se construye de noche, desde el celular, sin desplazarse ni comprar equipos.',
    },
    {
      key: 'peru', name: 'Perú', in: 'en el Perú',
      cities: 'Lima, Arequipa y Cusco',
      note: 'En el Perú el trabajo por encargo es común, y una app que liquida en dólares se combina con eso sin cambiar de banco.',
    },
    {
      key: 'ecuador', name: 'Ecuador', in: 'en Ecuador',
      cities: 'Guayaquil, Quito y Cuenca',
      note: 'Ecuador usa el dólar, así que los importes de la app y los de tu cuenta coinciden: no hay conversión intermedia que calcular.',
    },
    {
      key: 'repubblica-dominicana', name: 'República Dominicana', in: 'en República Dominicana',
      cities: 'Santo Domingo y Santiago',
      note: 'Desde República Dominicana muchos pagos freelance llegan por vía internacional, por eso importa más la trazabilidad del retiro que el anuncio.',
    },
  ],
  ar: [
    {
      key: 'egypt', name: 'مصر', in: 'في مصر',
      cities: 'القاهرة والجيزة والإسكندرية',
      note: 'في مصر يبدأ دخل الإنترنت عادة من هاتف واحد، لذلك توضح الشروط أرقامها قبل أي وعد.',
    },
    {
      key: 'morocco', name: 'المغرب', in: 'في المغرب',
      cities: 'الدار البيضاء والرباط ومراكش',
      note: 'كثيرون في المغرب يعملون مع منصات أجنبية تُحصّل بالدولار، فتصبح مرحلة التحويل إلى الحساب المحلي هي السؤال العملي.',
    },
    {
      key: 'algeria', name: 'الجزائر', in: 'في الجزائر',
      cities: 'الجزائر ووهران وقسنطينة',
      note: 'في الجزائر وسيلة استلام المال هي العقبة الحقيقية، لذلك تُعرض طرق الدفع المتاحة قبل الحديث عن الأرباح.',
    },
  ],
  pt: [
    {
      key: 'brasil', name: 'Brasil', in: 'no Brasil',
      cities: 'São Paulo, Rio de Janeiro e Salvador',
      note: 'No Brasil boa parte da renda extra nasce no celular, à noite, entre um turno e outro — por isso os números precisam ser claros.',
    },
  ],
  fil: [
    {
      key: 'pilipinas', cluster: 'philippines', name: 'Pilipinas', in: 'sa Pilipinas',
      cities: 'Maynila, Cebu at Davao',
      note: 'Sanay ang marami sa Pilipinas sa virtual work, kaya ang tanong ay hindi kung totoo ang online na kita kundi paano ito tinatanggap.',
    },
  ],
};

const TEMPLATES = {
  en: {
    day: 'Monday',
    earnHome: {
      slug: '{country-key}-earn-from-home',
      title: 'Earn From Home {in}: 18+ Chat & Calls | Sigo',
      desc: 'How adults earn from home {in} on Sigo: a 60% share of what is spent on you, a $20 withdrawal minimum and weekly payouts. 18+, no income guarantee.',
      h1: 'Earn from home {in} — what Sigo actually pays, and what it does not',
      intro: 'Sigo is a private-chat app for adults 18 and over, and some of those adults also earn: when someone sends you a gift or calls you, {share} of the coin value is credited to your earnings balance. {note} This page states the real numbers — the share, the {min} minimum, the {hold}-hour hold and the {day} payout batch — instead of a promised salary.',
      sections: [
        ['What you are paid for', 'Nothing pays you for signing up. Earnings come from activity other adults choose to spend on: in-app gifts, paid calls and, if you opt in, live rooms you host. Each coin spent on you has a value, and your share is credited when the transaction settles. Coins are optional virtual credit bought with real money, not a wage.'],
        ['The numbers {in}', 'The live finance settings put one coin at {coin} and the creator share at {share}, so most of every dollar someone spends on you is credited to your balance. Earnings stay held for {hold} hours before release, the withdrawal minimum is {min}, and payout batches run weekly on {day}. Your in-app wallet shows the same figures against your own activity.'],
        ['Who does well, and who does not', 'People who treat it like work do better: a complete profile, a photo you are comfortable with, replies that keep a conversation going, and a schedule others can rely on. People chasing a headline number usually quit in a week. There is no fixed salary, no guaranteed hourly rate and no minimum you are owed — treat it as variable income on top of what you already do.'],
        ['Getting started {cities}', 'Download the app, register with a real adult age, finish your profile and verify your identity where the app asks for it. Open the earnings screen to see your share and balance, then set up a payout profile before you need the money. Posting to the feed and hosting live rooms stay optional — plenty of users only ever message one to one.'],
      ],
      faqs: [
        ['Do I need documents to earn?', 'Yes. Payouts require a verified account and a payout profile with details that match your verified identity. Verification protects you as much as the platform: it is how a disputed payment gets resolved.'],
        ['Is there a monthly quota or a shift?', 'No. There is no quota, no shift and no supervisor. You decide when you are available, and earnings follow what people actually spend while you are active.'],
        ['How much can I make in a month?', 'Nobody can honestly promise a figure, and anyone publishing a fixed monthly number for this app is guessing. What is fixed: the {share} share, the {coin} coin value and the {min} withdrawal minimum. Start from those and measure your own activity.'],
        ['Can under-18s use it to earn?', 'No. Sigo is an 18+ app and earnings require an adult, verified account. Under-age use breaks the terms and the account is removed.'],
      ],
    },
    paidCalls: {
      slug: '{country-key}-paid-video-calls',
      title: 'Paid Video Calls {in}, 18+ | Sigo',
      desc: 'How paid video and voice calls work on Sigo {in}: you choose availability, the caller pays in coins, and 60% of that spend credits your earnings. Adults 18+.',
      h1: 'Paid video calls {in}: how the split and the camera actually work',
      intro: 'On Sigo a call never starts by surprise. Someone reads your profile, messages you, and only then can a voice or video call be requested — both sides have to accept. When the caller pays in coins, {share} of that spend is credited to your earnings balance. {note}',
      sections: [
        ['Consent before the camera', 'A call is requested, not thrown at you. You can decline, and a call you never accepted costs you nothing and earns nothing. While a call runs you can switch the camera off and stay voice-only, mute, or end it at any time.'],
        ['What the caller pays, what you keep', 'Calls are metered in coins. One coin is valued at {coin}, and your share of what is spent on you is {share}. The rate that applies to your account is shown in the call screen and in your earnings history — not in this article.'],
        ['Why nearby beats volume', 'Sigo lists profiles by approximate distance and never your exact address, so the people who find you first usually share some context with you. A few conversations that turn into repeat calls outperform a hundred one-line openers, in any city including {cities}.'],
        ['Money, taxes and clean boundaries', 'Earnings are variable, release after a {hold}-hour hold, and withdraw once you reach {min}. Keep your own records; declaring income {in} is your responsibility. Explicit content is not permitted, and moderation covers calls as well as posts.'],
      ],
      faqs: [
        ['Do I have to show my face?', 'No. Using the app with the camera off is normal. Voice calls and text chats earn the same way; turning the camera on is your decision every single time.'],
        ['Can anyone call me out of the blue?', 'No. Calls start from an existing chat and need both sides to accept. Block and report stay available at every step, and a blocked person cannot message or call you again.'],
        ['When does call income reach my balance?', 'Spend is credited as it settles, stays in hold for {hold} hours, then becomes withdrawable balance once you pass the {min} minimum.'],
        ['Is paid calling available everywhere {in}?', 'The earning feature set is the same for verified adult accounts; what can differ is which payout rail you can complete with your bank or wallet. Your payout screen lists the options open to you.'],
      ],
    },
    withdrawMoney: {
      slug: 'how-to-withdraw-money-in-{country-key}',
      title: 'How To Withdraw Money {in} | Sigo',
      desc: 'Withdraw Sigo earnings {in}: $20 minimum, 72-hour hold, weekly batch on Monday, paid by bank transfer or USDT/USDC. Steps, timing and rejection causes.',
      h1: 'How to withdraw your Sigo earnings {in}',
      intro: 'Money in the app moves through four states: earned, held for {hold} hours, released, then withdrawn once your balance reaches {min}. This page walks through the withdrawal itself {in} — what to set up, which rails are offered, and the reasons a request gets rejected.',
      sections: [
        ['Before your first withdrawal', 'Finish identity verification, then open the payout profile and add details that match your verified name exactly. Mismatched names and half-filled forms cause most rejected requests. Bank transfer is supported, and where crypto payouts are enabled on your account you can choose USDT or USDC over Tron, Ethereum or Polygon instead.'],
        ['The request, step by step', 'Open Wallet, then Earnings, then Withdraw. Pick the rail you configured, enter an amount at or above {min}, confirm the saved account or wallet address, and submit. The request moves from queued to processing in the weekly batch, then to paid, carrying the reference you can trace.'],
        ['When the money is scheduled', 'Released earnings enter the payout batch that runs weekly on {day}. A balance that clears the minimum on Tuesday waits for the next {day} batch — it is not lost, it is scheduled. Nothing below {min} can be sent.'],
        ['Why withdrawals get bounced', 'The usual causes are a name that does not match the verified identity, the wrong crypto network (USDT sent on the wrong chain arrives nowhere), a typo in bank details, or an account under review. Fix the detail, resubmit, and keep the reference of anything you dispute — the audit trail in the app is the evidence.'],
      ],
      faqs: [
        ['What is the withdrawal minimum?', 'It is {min} of released earnings. Below that, the Withdraw button stays unavailable until the balance grows.'],
        ['How long after approval does it land?', 'Requests are batched weekly on {day}. The bank leg then depends on your bank, and a crypto leg depends on network congestion. Either way, keep the reference from the app.'],
        ['Is there a fee?', 'Bank and network fees sit outside Sigo, so what lands can be less than what was sent. Your payout screen shows what is known at request time; the rest comes from your bank or wallet provider.'],
        ['Can I withdraw to a mobile wallet?', 'Only through the rails the app offers you: bank transfer and, where enabled, USDT or USDC. If you spend through a mobile money account, the normal pattern is to receive the payout first and move it yourself — Sigo does not send straight to local wallets.'],
      ],
    },
  },

  es: {
    day: 'lunes',
    earnHome: {
      slug: 'ganar-dinero-desde-casa-{country-key}',
      title: 'Ganar Dinero Desde Casa {in} | Sigo',
      desc: 'Cómo se gana desde casa {in} con Sigo: el 60% de lo que gastan en ti, retiro mínimo de $20 y pagos semanales. Solo mayores de 18, sin sueldo garantizado.',
      h1: 'Ganar dinero desde casa {in}: qué paga Sigo y qué no',
      intro: 'Sigo es una app de mensajería privada para mayores de 18, y parte de esos usuarios además gana: cuando alguien te envía un regalo o te llama, el {share} del valor en monedas se anota en tu saldo de ganancias. {note} Aquí están los números reales —el porcentaje, el mínimo de {min}, la retención de {hold} horas y el lote del {day}— en lugar de un sueldo prometido.',
      sections: [
        ['¿Por qué te pagan?', 'Registrarse no da dinero. Las ganancias vienen de lo que otros adultos deciden gastar en ti: regalos dentro de la app, llamadas pagadas y, si quieres, salas en vivo que tú conduces. Cada moneda gastada en ti tiene un valor y tu parte se anota al liquidarse. Las monedas son crédito virtual opcional, comprado con dinero real; no son un salario.'],
        ['Las cifras {in}', 'El ajuste financiero vigente: una moneda vale {coin} y tu parte es el {share}. Las ganancias quedan retenidas {hold} horas antes de liberarse, el retiro mínimo es {min} y los lotes de pago salen cada {day}. Esas mismas cifras aparecen en tu monedero de la app con tu actividad.'],
        ['¿A quién le funciona?', 'A quien lo trata como trabajo: perfil completo, una foto con la que estés cómodo, respuestas que sostienen la conversación y un horario en el que te puedan encontrar. Quien persigue la cifra de un titular suele dejar la app a la semana. No hay sueldo fijo, ni tarifa por hora garantizada, ni un mínimo que se te deba.'],
        ['Primeros pasos: {cities}', 'Descarga la app, regístrate con una edad adulta real, completa tu perfil y verifica tu identidad cuando la app lo pida. Abre la pantalla de ganancias para ver tu porcentaje y tu saldo, y configura tu perfil de pago antes de necesitar el dinero. Publicar en el muro o abrir directos es opcional: muchos usuarios solo escriben uno a uno.'],
      ],
      faqs: [
        ['¿Necesito documentos para ganar?', 'Sí. Los retiros requieren una cuenta verificada y un perfil de pago con datos que coincidan con tu identidad. La verificación protege a ambas partes y es lo que permite resolver un pago en disputa.'],
        ['¿Hay cupo o turno mensual?', 'No. No hay cupo, ni turno, ni supervisor. Tú decides tu disponibilidad y las ganancias dependen de lo que la gente gaste mientras estás activo.'],
        ['¿Cuánto se puede ganar al mes?', 'Nadie puede prometer una cifra con honestidad, y quien publique un monto mensual fijo sobre esta app está adivinando. Lo fijo es el {share}, el valor de la moneda ({coin}) y el mínimo de retiro ({min}). Parte de ahí y mide tu propia actividad.'],
        ['¿Está permitido para menores de 18?', 'No. Sigo es una app para mayores de 18 y ganar requiere una cuenta adulta verificada. El uso de menores viola las condiciones y la cuenta se elimina.'],
      ],
    },
    paidCalls: {
      slug: 'videollamadas-pagadas-{country-key}',
      title: 'Videollamadas Pagadas {in}, 18+ | Sigo',
      desc: 'Así funcionan las videollamadas pagadas {in} dentro de Sigo: tú eliges tu disponibilidad, quien llama paga con monedas y el 60% va a tus ganancias. Mayores de 18.',
      h1: 'Videollamadas pagadas {in}: el reparto y la cámara, sin misterio',
      intro: 'En Sigo ninguna llamada aparece de la nada. Alguien lee tu perfil, te escribe y solo después puede pedir una llamada de voz o vídeo; ambos tienen que aceptar. Cuando quien llama paga con monedas, el {share} de ese gasto se anota en tu saldo. {note}',
      sections: [
        ['Consentimiento antes de la cámara', 'La llamada se solicita, no se impone. Puedes rechazarla, y una llamada que nunca aceptaste no te cuesta ni te genera nada. Durante la llamada puedes apagar la cámara y seguir solo con voz, silenciar el micrófono o colgar cuando quieras.'],
        ['¿Cuánto paga quien llama y cuánto te queda?', 'La llamada se mide en monedas. Una moneda vale {coin} y tu parte del gasto es el {share}. La tarifa vigente de tu cuenta aparece en la pantalla de la llamada y en tu historial de ganancias, no en esta página.'],
        ['Cerca rinde más que volumen', 'Sigo muestra perfiles por distancia aproximada —nunca tu dirección exacta—, así que te encuentran primero personas con algo en común contigo. Unas conversaciones que se repiten rinden más que cien mensajes de una línea, en cualquier ciudad, incluidos {cities}.'],
        ['Dinero, impuestos y límites claros', 'Las ganancias son variables, se liberan tras {hold} horas de retención y se retiran al llegar a {min}. Guarda tus registros: declarar el ingreso {in} te corresponde a ti. El contenido explícito no está permitido y la moderación cubre llamadas y publicaciones.'],
      ],
      faqs: [
        ['¿Tengo que mostrar la cara?', 'No. Usar la app con la cámara apagada es normal. Las llamadas de voz y los chats ganan igual; encender la cámara es decisión tuya cada vez.'],
        ['¿Me puede llamar un desconocido?', 'No. Toda llamada nace de un chat existente y necesita que ambos acepten. Bloquear y reportar están disponibles en todo momento.'],
        ['¿Cuándo llega el dinero de una llamada?', 'El gasto se anota al liquidarse, queda en retención {hold} horas y pasa a saldo retirable cuando juntas el mínimo de {min}.'],
        ['¿Funciona en todo el país?', 'Las funciones de ganancias son iguales para cuentas adultas verificadas; lo que puede cambiar es qué vía de pago puedes completar con tu banco o tu billetera. Tu pantalla de retiro muestra las opciones abiertas.'],
      ],
    },
    withdrawMoney: {
      slug: 'retirar-dinero-{country-key}',
      title: 'Cómo Retirar Dinero Desde Sigo {in} | Sigo',
      desc: 'Retira tus ganancias de Sigo {in}: mínimo $20, retención de 72 horas, lote semanal los lunes, por transferencia bancaria o USDT/USDC. Pasos y fallos comunes.',
      h1: 'Cómo retirar tu dinero de Sigo {in}',
      intro: 'El dinero dentro de la app pasa por cuatro estados: ganado, retenido {hold} horas, liberado y retirado cuando el saldo llega a {min}. Esta página explica el retiro {in}: qué configurar, qué vías se ofrecen y por qué se rechazan algunas solicitudes.',
      sections: [
        ['Antes del primer retiro', 'Completa la verificación de identidad y abre tu perfil de pago con datos que coincidan exactamente con tu nombre verificado. Los nombres distintos y los formularios a medias causan la mayoría de rechazos. Se admite transferencia bancaria y, si los pagos cripto están habilitados en tu cuenta, USDT o USDC sobre Tron, Ethereum o Polygon.'],
        ['La solicitud, paso a paso', 'Entra en Monedero, luego Ganancias y después Retirar. Elige la vía configurada, escribe un importe igual o mayor a {min}, confirma la cuenta o billetera guardada y envía. La solicitud pasa de en cola a procesando en el lote semanal y por último a pagada, con la referencia para rastrearla.'],
        ['Cuándo se programa el pago', 'Las ganancias liberadas entran en el lote que sale cada {day}. Un saldo que alcanza el mínimo un martes espera al {day} siguiente: no se pierde, está programado. Por debajo de {min} el botón de retiro no se habilita.'],
        ['Por qué rebota un retiro', 'Las causas habituales son un nombre que no coincide con la identidad verificada, una red equivocada en cripto (USDT por la cadena incorrecta no llega a ningún sitio), un error en los datos bancarios o una cuenta en revisión. Corrige el dato, reenvía y conserva la referencia de cualquier discrepancia: el registro de la app es la prueba.'],
      ],
      faqs: [
        ['¿Cuál es el mínimo de retiro?', 'Son {min} de ganancias liberadas. Con menos, la opción de retirar permanece bloqueada hasta que el saldo crezca.'],
        ['¿Cuánto tarda después de aprobado?', 'Las solicitudes se agrupan cada {day}. La parte bancaria depende luego de tu banco y la cripto de la congestión de la red. En ambos casos conserva la referencia de la app.'],
        ['¿Hay comisiones?', 'Los gastos del banco o de la red son externos a Sigo, así que lo que recibe tu cuenta puede ser menos de lo enviado. Tu pantalla de retiro muestra lo conocido al enviar; el resto lo pone tu banco o billetera.'],
        ['¿Puedo retirar a una billetera móvil?', 'Solo por las vías que la app ofrece: transferencia bancaria y, si está habilitado, USDT o USDC. Si usas una billetera móvil para el día a día, lo normal es recibir el pago y moverlo tú; Sigo no envía directo a billeteras locales.'],
      ],
    },
  },

  ar: {
    day: 'الاثنين',
    earnHome: {
      slug: 'al-ribh-min-al-bit-{country-key}',
      title: 'الربح من المنزل {in} عبر Sigo',
      desc: 'كيف يكسب البالغون من المنزل {in} على سيغو: 60٪ مما يُصرف عليك، حد أدنى للسحب 20 دولاراً، ودفعات أسبوعية. لمن هم 18+، دون ضمان دخل.',
      h1: 'الربح من المنزل {in}: ما الذي يدفعه سيغو فعلاً',
      intro: 'سيغو تطبيق مراسلة خاصة للبالغين 18+، وبعض المستخدمين يكسبون أيضاً: عندما يرسل لك شخص هدية أو يتصل بك، تُسجَّل {share} من قيمة العملات في رصيد أرباحك. {note} هذه الصفحة تعرض الأرقام الحقيقية: النسبة، الحد الأدنى {min}، فترة الحجز {hold} ساعة، ودفعة {day} الأسبوعية.',
      sections: [
        ['على ماذا تحصل مقابله؟', 'التسجيل وحده لا يدرّ مالاً. الأرباح تأتي مما يقرر البالغون صرفه عليك: هدايا داخل التطبيق، مكالمات مدفوعة، وغرف بث مباشر تديرها أنت إن اخترت. كل عملة تُصرف عليك لها قيمة، ونصيبك يُسجَّل عند التصفية. العملات رصيد افتراضي اختياري يُشترى بمال حقيقي، وليست أجراً.'],
        ['الأرقام في {country}', 'الإعدادات المالية الحالية: قيمة العملة الواحدة {coin}، ونصيبك {share}. تبقى الأرباح محجوزة {hold} ساعة قبل التحرير، وحدّ السحب الأدنى {min}، ودفعة الدفع تخرج كل {day}. الأرقام نفسها تراها في محفظتك داخل التطبيق مع نشاطك.'],
        ['من ينجح فعلاً؟', 'من يتعامل معها كعمل: ملف كامل، صورة مرتاح لها، ردود تُبقي الحوار مستمراً، ووقت ثابت يعرفه الآخرون. أما من يبحث عن رقم موعود فيغادر غالباً بعد أسبوع. لا راتب ثابت، ولا سعر بالساعة مضمون، ولا حدّ أدنى مستحق لك.'],
        ['البداية: {cities}', 'حمّل التطبيق، سجّل عمراً بالغاً حقيقياً، أكمل ملفك، وأتمّ التحقق من الهوية عندما يُطلب منك. افتح شاشة الأرباح لترى نسبتك ورصيدك، وجهّز ملف الدفع قبل الحاجة إلى المال. النشر وإدارة الغرف اختياري: كثير من المستخدمين يبقون ضمن المحادثة الفردية.'],
      ],
      faqs: [
        ['هل أحتاج أوراقاً للربح؟', 'نعم. السحب يتطلب حساباً موثّقاً وملف دفع ببيانات تطابق هويتك تماماً. التحقق يحميك كما يحمي المنصة، وهو ما يسمح بحلّ أي خلاف على دفعة.'],
        ['هل يوجد دوام أو حدّ شهري؟', 'لا. لا حدّ أدنى للنشاط ولا وردية ولا مشرف. أنت من يحدد أوقات توفره، والأرباح تتبع ما يُصرف فعلياً أثناء نشاطك.'],
        ['كم يمكن أن أكسب شهرياً؟', 'لا يستطيع أحد وعدك برقم، ومن ينشر رقماً شهرياً ثابتاً عن هذا التطبيق فإنما يخمّن. الثابت هو نسبة {share} وقيمة العملة {coin} وحدّ السحب {min}. ابدأ من هنا وقِس نشاطك أنت.'],
        ['هل ينطبق على من هم دون 18؟', 'لا. سيغو للبالغين 18+، والأرباح تتطلب حساباً بالغاً موثّقاً. استخدام القاصرين يخالف الشروط ويُحذف الحساب.'],
      ],
    },
    paidCalls: {
      slug: 'mokalamat-vidyu-madfufa-{country-key}',
      title: 'مكالمات فيديو مدفوعة {in} | Sigo',
      desc: 'كيف تعمل مكالمات الفيديو المدفوعة {in} على سيغو: أنت تحدد وقتك، والمتصل يدفع بالعملات، و60٪ من الصرف يسجَّل في أرباحك. للبالغين 18+.',
      h1: 'مكالمات فيديو مدفوعة {in}: التقسيم والكاميرا بلا غموض',
      intro: 'في سيغو لا تبدأ المكالمة فجأة. يقرأ الشخص ملفك ثم يكتب لك، وبعدها فقط يطلب مكالمة صوتية أو بالفيديو، ولا تُفتح الكاميرا إلا بموافقة الطرفين. عندما يدفع المتصل بالعملات، يُسجَّل {share} من هذا الصرف في رصيد أرباحك. {note}',
      sections: [
        ['الموافقة قبل الكاميرا', 'المكالمة تُطلب ولا تُفرض. يمكنك رفضها، والمكالمة التي لم تقبلها لا تكلّفك شيئاً ولا تربحك. أثناء المكالمة تُغلق الكاميرا وتكتفي بالصوت، أو تكتم صوتك، أو تنهي المكالمة متى شئت.'],
        ['كم يدفع المتصل وكم يبقى لك؟', 'تُحسب المكالمة بالعملات. قيمة العملة الواحدة {coin} ونصيبك {share} من الصرف. السعر الجاري لحسابك يظهر في شاشة المكالمة وفي سجلّ الأرباح، لا في هذه الصفحة.'],
        ['القرب أجدى من الكثرة', 'يعرض سيغو الملفات بحسب مسافة تقريبية ولا يظهر عنوانك الدقيق أبداً، لذلك يصل إليك أولاً من يشاركك شيئاً من السياق. بضع محادثات متكررة أجدى من مئة رسالة قصيرة، في أي مدينة ومنها {cities}.'],
        ['المال والضرائب والحدود', 'الأرباح متغيرة وتُحرَّر بعد حجز {hold} ساعة، ثم تُسحب عند بلوغ {min}. احتفظ بسجلاتك؛ إعلان الدخل {in} مسؤوليتك. المحتوى الصريح ممنوع، والمراقبة تشمل المكالمات والمنشورات.'],
      ],
      faqs: [
        ['هل يجب إظهار وجهي؟', 'لا. استخدام التطبيق بكاميرا مغلقة أمر طبيعي. المكالمات الصوتية والمحادثات تدرّ بنفس الطريقة، وفتح الكاميرا قرارك في كل مرة.'],
        ['هل يمكن أن يتصل بي غريب فجأة؟', 'لا. كل مكالمة تبدأ من محادثة قائمة وتحتاج موافقة الطرفين. زرّا الحظر والإبلاغ متاحان في كل خطوة.'],
        ['متى تصل أرباح المكالمة؟', 'يُسجَّل الصرف عند التصفية، يبقى محجوزاً {hold} ساعة، ثم يصبح قابلاً للسحب عند بلوغ الحدّ الأدنى {min}.'],
        ['هل الميزة متاحة في كل {country}؟', 'وظائف الأرباح واحدة للحسابات البالغة الموثّقة؛ وقد يختلف ما يمكنك إتمامه من وسائل دفع مع بنكك أو محفظتك. شاشة السحب تعرض الخيارات المتاحة لك.'],
      ],
    },
    withdrawMoney: {
      slug: 'kayfiyyat-sahib-al-mal-{country-key}',
      title: 'كيفية سحب الأرباح {in} من سيغو',
      desc: 'اسحب أرباحك من سيغو {in}: حدّ أدنى 20 دولاراً، حجز 72 ساعة، دفعة أسبوعية الاثنين، عبر تحويل بنكي أو USDT/USDC. الخطوات وأسباب الرفض.',
      h1: 'كيفية سحب أرباحك من سيغو {in}',
      intro: 'يمرّ المال داخل التطبيق بأربع حالات: مكتسَب، ثم محجوز {hold} ساعة، ثم محرَّر، ثم مسحوب عند بلوغ {min}. هذه الصفحة تشرح السحب {in}: ما الذي تجهّزه، وما الوسائل المعروضة، ولماذا تُرفض بعض الطلبات.',
      sections: [
        ['قبل أوّل سحب', 'أكمل التحقق من الهوية ثم افتح ملف الدفع وأدخل بيانات تطابق اسمك الموثّق حرفياً. اختلاف الأسماء والنواقص في البيانات سبب أغلب عمليات الرفض. التحويل البنكي مدعوم، وإذا كانت مدفوعات العملات الرقمية مفعّلة لحسابك يمكنك اختيار USDT أو USDC عبر Tron أو Ethereum أو Polygon.'],
        ['الخطوة خطوة', 'من المحفظة اختر الأرباح ثم سحب. حدّد الوسيلة التي جهّزتها، واكتب مبلغاً لا يقلّ عن {min}، وأكّد الحساب أو المحفظة المحفوظة، ثم أرسل. ينتقل الطلب من الطابور إلى قيد المعالجة في الدفعة الأسبوعية ثم إلى مدفوع مع مرجع يمكن تتبّعه.'],
        ['موعد الدفع', 'تدخل الأرباح المحرَّرة في الدفعة التي تخرج كل {day}. رصيد بلغ الحدّ يوم الثلاثاء ينتظر {day} التالي: لا يضيع، بل مجدول. لا يمكن سحب أي مبلغ أقلّ من {min}.'],
        ['لماذا يُرفض الطلب؟', 'أغلب الأسباب: اسم لا يطابق الهوية الموثّقة، أو شبكة عملات خاطئة (USDT على سلسلة غير صحيحة لا يصل إلى أي مكان)، أو خطأ في البيانات البنكية، أو حساب قيد المراجعة. صحّح البيانات وأعد الإرسال، واحتفظ بالمرجع عند أي اعتراض: سجلّ التطبيق هو الدليل.'],
      ],
      faqs: [
        ['ما الحدّ الأدنى للسحب؟', '{min} من الأرباح المحرَّرة. أقلّ من ذلك يبقى زرّ السحب غير متاح حتى يكبر الرصيد.'],
        ['كم يستغرق الدفع بعد الموافقة؟', 'تُجمع الطلبات كل {day}. مُدَّة التحويل البنكي تعتمد على بنكك، ومُدَّة الشبكة تعتمد على الازدحام. احتفظ بالمرجع في الحالتين.'],
        ['هل هناك رسوم؟', 'رسوم البنك والشبكة خارجية عن سيغو، لذا قد يصلك أقلّ من المبلغ المرسل. تعرض شاشة السحب ما هو معروف عند الإرسال، والباقي يحدّده مزوّد الدفع.'],
        ['هل يمكن السحب إلى محفظة هاتف؟', 'فقط عبر الوسائل المعروضة: تحويل بنكي و، عند التفعيل، USDT أو USDC. إن كنت تستخدم محفظة هاتف لمصاريفك، فالمتّبع هو استلام الدفعة ثم تحويلها بنفسك؛ لا يرسل سيغو مباشرة إلى المحافظ المحلية.'],
      ],
    },
  },

  pt: {
    day: 'segunda-feira',
    earnHome: {
      slug: 'ganhar-dinheiro-de-casa-{country-key}',
      title: 'Ganhar Dinheiro De Casa {in} | Sigo',
      desc: 'Como adultos ganham de casa no Brasil pelo Sigo: 60% do que gastam em você, saque mínimo de $20 e pagamentos semanais. Só 18+, sem renda garantida.',
      h1: 'Ganhar dinheiro de casa {in}: o que o Sigo paga, e o que não',
      intro: 'O Sigo é um app de mensagem privada para adultos 18+, e parte desses adultos também ganha: quando alguém te manda um presente ou te liga, {share} do valor em moedas vai para o seu saldo de ganhos. {note} Esta página traz os números reais — a fatia, o mínimo de {min}, a retenção de {hold} horas e o lote semanal de {day} — em vez de salário prometido.',
      sections: [
        ['Pelo que você recebe', 'Cadastro não paga nada. O ganho vem do que outros adultos escolhem gastar com você: presentes no app, ligações pagas e, se você quiser, lives que você conduz. Cada moeda gasta em você tem valor, e a sua parte entra quando a transação liquida. Moedas são crédito virtual opcional comprado com dinheiro real — não são salário.'],
        ['Os números {in}', 'A configuração financeira ativa: uma moeda vale {coin} e a sua parte é {share}. Os ganhos ficam retidos {hold} horas antes de liberar, o saque mínimo é {min} e o lote sai toda {day}. Os mesmos valores aparecem na carteira do app, com a sua atividade.'],
        ['Quem consegue resultado', 'Quem trata como trabalho: perfil completo, uma foto com que você se sinta bem, respostas que seguram conversa e um horário em que te encontrem. Quem corre atrás de número de manchete costuma desistir na primeira semana. Não há salário fixo, nem valor por hora garantido, nem mínimo devido.'],
        ['Começando: {cities}', 'Baixe o app, registre uma idade adulta real, complete o perfil e faça a verificação de identidade quando o app pedir. Abra a tela de ganhos para ver sua fatia e seu saldo, e monte o perfil de pagamento antes de precisar do dinheiro. Postar e abrir live é opcional: muita gente só usa o papo um a um.'],
      ],
      faqs: [
        ['Preciso de documentos para ganhar?', 'Sim. O saque exige conta verificada e perfil de pagamento com dados iguais aos da sua identidade. A verificação protege os dois lados e é o que resolve um pagamento em disputa.'],
        ['Existe meta ou turno?', 'Não. Não há meta, escala nem supervisor. Você define sua disponibilidade, e o ganho acompanha o que as pessoas gastam enquanto você está ativo.'],
        ['Quanto dá para fazer por mês?', 'Ninguém promete um número com honestidade, e quem publica valor mensal fixo sobre este app está chutando. O fixo é a fatia de {share}, o valor da moeda ({coin}) e o mínimo de saque ({min}). Comece daí e meça a sua atividade.'],
        ['Menor de 18 pode?', 'Não. O Sigo é um app 18+ e ganhar exige conta adulta verificada. Uso por menor de idade viola os termos e a conta é removida.'],
      ],
    },
    paidCalls: {
      slug: 'videochamadas-pagas-{country-key}',
      title: 'Videochamadas Pagas {in}, 18+ | Sigo',
      desc: 'Como funcionam as videochamadas pagas no Brasil pelo Sigo: você escolhe quando atende, quem liga paga em moedas e 60% vira saldo seu. Só maiores de 18.',
      h1: 'Videochamadas pagas {in}: a divisão e a câmera sem mistério',
      intro: 'No Sigo nenhuma ligação aparece do nada. A pessoa lê seu perfil, te manda mensagem e só então pode pedir uma chamada de voz ou vídeo — e os dois têm que aceitar. Quando quem liga paga em moedas, {share} desse valor entra no seu saldo de ganhos. {note}',
      sections: [
        ['Consentimento antes da câmera', 'A chamada é pedida, não imposta. Você pode recusar, e uma chamada que você nunca aceitou não te custa nem te rende nada. Durante a ligação você desliga a câmera e segue só no áudio, muta ou encerra quando quiser.'],
        ['Quanto paga quem liga, quanto fica com você', 'A chamada é medida em moedas. Uma moeda vale {coin} e a sua parte do gasto é {share}. O valor vigente da sua conta aparece na tela da chamada e no histórico de ganhos, não nesta página.'],
        ['Perto rende mais que volume', 'O Sigo mostra perfis por distância aproximada — nunca o seu endereço exato — então te encontram primeiro pessoas com algo em comum. Algumas conversas que se repetem rendem mais que cem mensagens de uma linha, em qualquer cidade, incluindo {cities}.'],
        ['Dinheiro, imposto e limites', 'Os ganhos são variáveis, liberam depois de {hold} horas de retenção e só sacam ao atingir {min}. Guarde seus registros: declarar a renda {in} é responsabilidade sua. Conteúdo explícito não é permitido e a moderação vale para chamadas e posts.'],
      ],
      faqs: [
        ['Preciso mostrar o rosto?', 'Não. Usar o app com a câmera desligada é normal. Chamadas de voz e conversas de texto rendem do mesmo jeito; ligar a câmera é decisão sua toda vez.'],
        ['Qualquer um me liga?', 'Não. Toda chamada nasce de uma conversa existente e precisa dos dois aceitando. Bloquear e denunciar estão disponíveis em qualquer etapa.'],
        ['Quando o valor cai no saldo?', 'O gasto entra ao liquidar, fica em retenção {hold} horas e passa a saldo sacável ao chegar no mínimo de {min}.'],
        ['Funciona em todo o país?', 'Os recursos de ganho são os mesmos para contas adultas verificadas; o que muda é qual via de pagamento você consegue completar com seu banco ou carteira. Sua tela de saque mostra as opções abertas.'],
      ],
    },
    withdrawMoney: {
      slug: 'como-sacar-dinheiro-{country-key}',
      title: 'Como Sacar Dinheiro do Sigo {in} | Sigo',
      desc: 'Saques do Sigo no Brasil: mínimo de $20, retenção de 72 horas, lote semanal na segunda, por transferência bancária ou USDT/USDC. Passos e motivos de recusa.',
      h1: 'Como sacar seu dinheiro do Sigo {in}',
      intro: 'O dinheiro no app passa por quatro estados: ganho, retido {hold} horas, liberado e sacado quando o saldo chega a {min}. Esta página trata do saque {in}: o que configurar, quais vias existem e por que alguns pedidos voltam.',
      sections: [
        ['Antes do primeiro saque', 'Conclua a verificação de identidade e abra o perfil de pagamento com dados idênticos ao seu nome verificado. Nome diferente e formulário incompleto causam a maioria das recusas. Há transferência bancária e, se pagamento em cripto estiver ativo na sua conta, USDT ou USDC em Tron, Ethereum ou Polygon.'],
        ['O pedido, passo a passo', 'Vá em Carteira, depois Ganhos e Saque. Escolha a via configurada, digite um valor igual ou maior que {min}, confirme a conta ou carteira salva e envie. O pedido passa de fila para processando no lote semanal e depois para pago, com o comprovante para rastrear.'],
        ['Quando o pagamento sai', 'Ganhos liberados entram no lote que sai toda {day}. Um saldo que bate o mínimo na terça espera a {day} seguinte: não se perde, fica agendado. Abaixo de {min} o botão de saque não libera.'],
        ['Por que um saque volta', 'As causas comuns são nome que não bate com a identidade verificada, rede errada no cripto (USDT na cadeia incorreta não chega a lugar nenhum), dado bancário com erro de digitação ou conta em revisão. Corrija, reenvie e guarde o comprovante de qualquer divergência: o histórico do app é a prova.'],
      ],
      faqs: [
        ['Qual o valor mínimo de saque?', 'São {min} de ganhos liberados. Abaixo disso, a opção de sacar fica bloqueada até o saldo crescer.'],
        ['Quanto tempo após aprovado?', 'Os pedidos são agrupados toda {day}. O trecho bancário depende do seu banco e o cripto depende da rede. Nos dois casos, guarde o comprovante.'],
        ['Tem taxa?', 'As tarifas do banco e da rede são externas ao Sigo, então pode cair menos do que foi enviado. A tela de saque mostra o que se sabe no envio; o resto é com seu banco ou carteira.'],
        ['Posso sacar em carteira de celular?', 'Só pelas vias que o app oferece: transferência bancária e, quando ativo, USDT ou USDC. Se você usa carteira móvel no dia a dia, o caminho é receber o pagamento e mover você mesmo — o Sigo não envia direto para carteiras locais.'],
      ],
    },
  },

  fil: {
    day: 'Lunes',
    earnHome: {
      slug: 'kumita-sa-{country-key}-mula-sa-bahay',
      title: 'Kumita Sa {country} Mula Sa Bahay | Sigo',
      desc: 'Paano kumita mula sa bahay sa Pilipinas sa Sigo: 60% ng ginastos sa iyo, $20 minimum withdrawal, at weekly payout. 18+ lang, walang garantidong kita.',
      h1: 'Kumita mula sa bahay sa {country} — ang totoong bayad sa Sigo',
      intro: 'Ang Sigo ay private chat app para sa mga adultong 18 pataas, at may parte ng gumagamit na tumatanggap din: kapag may nagpadala sa iyo ng gift o tumawag, ang {share} ng halaga ng coins ay napupunta sa earnings balance mo. {note} Nasa ibaba ang mga totoong numero — ang share, ang {min} minimum, ang {hold}-oras na hold, at ang {day} payout batch.',
      sections: [
        ['Para binabayaran ka', 'Walang bayad sa pag-sign up. Ang kita ay galing sa ginagastos ng ibang adultong tao sa iyo: gifts sa app, bayad na tawagan, at kung gusto mo, live rooms na ikaw ang host. May halaga ang bawat coin na gastado sa iyo, at ang share mo ay nakarekord kapag nag-settle. Ang coins ay opsyonal na virtual credit na binibili ng tunay na pera — hindi ito sahod.'],
        ['Ang mga numero sa {country}', 'Ayon sa live finance settings: isang coin ay {coin} at ang share mo ay {share}. Ang earnings ay naka-hold ng {hold} oras bago mailabas, ang minimum withdrawal ay {min}, at ang payout batch ay tuwing {day}. Makikita mo ang parehong numero sa wallet mo sa app kasama ang aktibidad mo.'],
        ['Sinong nagtatagumpay', 'Yung tinatrato ito bilang trabaho: kumpletong profile, litratong komportable ka, mga sagot na pinapatuloy ang usapan, at iskedyul na kaya kitain ng iba. Yung naghahanap ng pangakong numero, madalas tumitigil sa isang linggo. Walang fixed na sahod, walang garantidong rate sa oras, walang minimum na dapat sa iyo.'],
        ['Simula: {cities}', 'I-download ang app, mag-register ng tunay na adultong edad, tapusin ang profile, at i-verify ang pagkakakilanlan kapag hiningi ng app. Buksan ang earnings screen para makita ang share at balance mo, at isaayos ang payout profile bago mo kailanganin ang pera. Opsyonal ang pag-post at ang pag-live: marami ang puro one-to-one chat lang.'],
      ],
      faqs: [
        ['Kailangan ko bang magpa-verify?', 'Oo. Kailangan ng verified na account at payout profile na tumutugma sa pangalan mo para makapag-withdraw. Proteksyon ang verification sa dalawang panig at ito ang batayan kapag may disputed payment.'],
        ['May quota o shift ba?', 'Wala. Walang quota, walang shift, walang supervisor. Ikaw ang may hawak ng oras mo, at ang kita ay sumusunod sa ginagastos habang aktibo ka.'],
        ['Ilang kaya ko sa isang buwan?', 'Walang makangangako ng numero, at ang nagpo-post ng fixed na buwanang kita para sa app na ito ay hula lang. Ang fixed ay ang {share} share, ang halaga ng coin ({coin}), at ang minimum withdrawal ({min}). Mula roon, sukatin ang sarili mong aktibidad.'],
        ['Pwede ba sa wala pang 18?', 'Hindi. Ang Sigo ay 18+ na app at ang kita ay nangangailangan ng adultong verified account. Labag sa terms ang paggamit ng menor de edad at tinatanggal ang account.'],
      ],
    },
    paidCalls: {
      slug: 'bayad-na-video-call-{country-key}',
      title: 'Bayad Na Video Call Sa {country}, 18+ | Sigo',
      desc: 'Ganito ang bayad na video call sa Pilipinas sa Sigo: ikaw ang pumipili ng oras, ang tumatawag ang nagbabayad ng coins, at 60% ang napupunta sa kita mo. 18+ lang.',
      h1: 'Bayad na video call sa {country}: ang share at ang kamera',
      intro: 'Sa Sigo, walang tumatawag nang bigla. Binabasa ang profile mo, nagme-message muna, at doon pa lamang hinihiling ang voice o video call — kailangan ng pagsang-ayon ng dalawa. Kapag nagbayad ang tumatawag ng coins, ang {share} ng gastusan ay napupunta sa earnings balance mo. {note}',
      sections: [
        ['Pahintulot bago ang kamera', 'Hinihiling ang tawagan, hindi pinipilit. Pwede mong tanggihan, at ang tumangging tawagan ay walang bayad at walang kita. Habang nasa tawagan, pwede mong isara ang kamera at manatiling audio lang, i-mute, o itapon ang tawagan anumang oras.'],
        ['Magbabayad ang tumatawag, magkano sa iyo', 'Ang tawagan ay sinusukat sa coins. Ang isang coin ay {coin} at ang share mo ay {share} ng gastusin. Ang umiiral na rate para sa account mo ay nasa call screen at sa earnings history mo, hindi sa pahinang ito.'],
        ['Mas mahalaga ang malapit kaysa dami', 'Ipinapakita ng Sigo ang profiles base sa tinatayang distansya — hindi ang eksaktong address mo — kaya ang una kang nakikita ay mga taong may kapagkwalang usapan. Mas sulit ang ilang ulit-ulit na usapan kaysa daan one-line na meseje, kahit saang lungsod, kabilang {cities}.'],
        ['Salapi, buwis, at malinaw na hangganan', 'Ang kita ay variable, nailalabas pagkatapos ng {hold}-oras na hold, at maaaring i-withdraw sa {min} minimum. Panatilihin ang records mo; ang pag-deklara ng kita sa {country} ay responsibilidad mo. Walang explicit na content na pinapayagan, at may moderation sa tawagan at post.'],
      ],
      faqs: [
        ['Kailangan ko bang ipakita ang mukha?', 'Hindi. Normal ang paggamit ng app nang naka-off ang camera. Ang voice call at chat ay pareho ring kumikita; ikaw ang nagdesisyon tuwing mag-o-on ng camera.'],
        ['Kahit sino ang pwedeng tumawag?', 'Hindi. Ang bawat tawagan ay galing sa umiiral na chat at kailangan ng pagsang-ayon ng dalawa. May block at report sa bawat hakbang.'],
        ['Kailan dumarating ang kita sa tawagan?', 'Nakarekord ang gastusin kapag nag-settle, nasa hold ng {hold} oras, at nagiging withdrawable kapag naabot ang {min} minimum.'],
        ['Available ba sa buong {country}?', 'Pareho ang mga earnings feature sa mga adultong verified account; ang maaaring mag-iba ay kung anong payout rail ang kaya mong kumpletuhin sa bangko o wallet mo. Makikita sa payout screen ang mga opsyon.'],
      ],
    },
    withdrawMoney: {
      slug: 'paano-mag-withdraw-{country-key}',
      title: 'Paano Mag-withdraw Sa {country} | Sigo',
      desc: 'Pag-withdraw ng Sigo earnings sa Pilipinas: $20 minimum, 72-oras na hold, Monday batch, bank transfer o USDT/USDC. Mga hakbang at karaniwang dahilan ng tanggi.',
      h1: 'Paano i-withdraw ang earnings mo sa Sigo sa {country}',
      intro: 'Ang salapi sa app ay dumaan sa apat na estado: kinita, naka-hold ng {hold} oras, nailabas, at na-withdraw kapag umabot sa {min}. Itinatalaga rito ang withdrawal sa {country}: ang mga iaayos, ang available na daan, at bakit tinatanggihan ang ilang request.',
      sections: [
        ['Bago ang unang withdrawal', 'Tapusin ang identity verification at buksan ang payout profile gamit ang detalyeng eksaktong katugma ng verified na pangalan mo. Ang pagkakaiba ng pangalan at hindi kumpletong form ang dahilan ng karamihan sa mga tanggi. May bank transfer, at kung naka-enable ang crypto sa account mo, may USDT o USDC sa Tron, Ethereum, o Polygon.'],
        ['Hakbang-hakbang', 'Pumunta sa Wallet, pagkatapos Earnings, tapos Withdraw. Piliin ang inihanda mong rail, maglagay ng halagang hindi bababa sa {min}, kumpirmahin ang account o wallet na naka-save, at ipadala. Ang request ay pupunta sa queued, pagkatapos processing sa weekly batch, at sa wakas paid na may reference.'],
        ['Kailan ang schedule ng bayad', 'Ang nailabas na earnings ay pumupunta sa batch tuwing {day}. Ang balance na umabot sa minimum ng Martes ay hihintayin ang susunod na {day}: hindi nawawala, nakaiskedyul lang. Wala ibaba sa {min}.'],
        ['Bakit tinatanggihan ang withdrawal', 'Ang madalas na dahilan: pangalang hindi katugma sa verified identity, maling network sa crypto (ang USDT sa maling chain ay hindi dumarating sa kahit saan), mali sa bank detalye, o account na nasa review. Itama, muling magpadala, at ingatan ang reference kahit may itatanggi — ang talaan sa app ang ebidensya.'],
      ],
      faqs: [
        ['Ano ang minimum withdrawal?', '{min} ng nailabas na earnings. Sa ibaba niyan, hindi bukas ang Withdraw hanggang hindi lumalaki ang balance.'],
        ['Ilang araw pagkatapos aprubahan?', 'Pinagsama-sama ang mga request tuwing {day}. Ang bank leg sa {country} ay depende sa bangko mo; ang crypto ay depende sa network. Ingatan ang reference sa app.'],
        ['May bayad ba?', 'Ang bank at network fees ay hindi bahagi ng Sigo, kaya mas mababa ang matatanggap mo kaysa ipinadala. Ipinapakita ng payout screen ang alam sa oras ng pagpadala; ang iba ay sa bangko o wallet provider mo.'],
        ['Pwede bang sa e-wallet mag-withdraw?', 'Sa mga rail na iniaalok ng app lamang: bank transfer at, kung naka-enable, USDT o USDC. Kung e-wallet ang ginagamit mo sa araw-araw, ang normal ay tumanggap muna ng payout at ikaw ang maglipat — hindi directang nagpapadala ang Sigo sa local wallets.'],
      ],
    },
  },
};

// Literal placeholder substitution. Replacement values are plain strings that
// can contain "$" (every currency figure here does), so split/join is used —
// String.replace and replaceAll would interpret "$&" and "$'" specially and
// splice text from the surrounding string into the page.
const FILL_KEYS = ['country-key', 'country', 'in', 'cities', 'note', 'coin', 'share', 'min', 'hold', 'day'];

function fill(text, vars) {
  let out = String(text);
  for (const key of FILL_KEYS) {
    out = out.split('{' + key + '}').join(String(vars[key] ?? ''));
  }
  return out;
}

// Every market gets its own topic key so the hreflang cluster is one page per
// language pair, exactly like the women-world country pages. The Philippines is the
// one market written in two languages (EN and FIL), so that cluster pairs them.
export const MONEY_KINDS = ['earnHome', 'paidCalls', 'withdrawMoney'];

export const MONEY_COUNTRY_KEYS = Object.values(MARKETS).flatMap((list) => list.map((c) => c.key));


export const MONEY_LANDINGS = Object.entries(MARKETS).flatMap(([language, markets]) => {
  const { day, ...pageTemplates } = TEMPLATES[language];
  return markets.flatMap((market) =>
    Object.entries(pageTemplates).map(([topic, tpl]) => {
      const cluster = market.cluster || market.key;
      const vars = { ...VALUES, ...market, country: market.name, 'country-key': market.key, day };
      return {
        key: `${language}-${topic}-${market.key}`,
        language,
        kind: topic,
        topic: `${topic}-${cluster}`,
        slug: fill(tpl.slug, vars),
        updated: '2026-12-30',
        cluster,
        meta: {
          title: fill(tpl.title, vars),
          description: fill(tpl.desc, vars),
        },
        h1: fill(tpl.h1, vars),
        intro: fill(tpl.intro, vars),
        sections: tpl.sections.map(([h, p]) => ({ h: fill(h, vars), p: fill(p, vars) })),
        faqs: tpl.faqs.map(([q, a]) => ({ q: fill(q, vars), a: fill(a, vars) })),
      };
    }),
  );
});

// Topic keys are per market, so the list is derived from the built pages.
export const MONEY_TOPICS = [...new Set(MONEY_LANDINGS.map((page) => page.topic))];
