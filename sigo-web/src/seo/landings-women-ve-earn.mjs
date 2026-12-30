// Handcrafted Spanish earning guides for women in Venezuela.
// These pages answer real search intents ("ganar dinero desde casa",
// "trabajar desde casa", "videollamadas pagadas", "retirar ganancias") with
// the published call-earning terms: 60% creator share, 40% commission,
// 20-70 coins per minute, $20 minimum withdrawal, 72-hour hold, weekly
// payout batch on Monday, KYC and payouts by bank transfer or crypto (USDT or USDC).
// Nothing here promises income or instant payouts.

const UPDATED = '2026-12-20';

const link = (href, label) => ({ href, label });

const VE_CITY_EARN_LINKS = [
  ['caracas', 'Caracas'],
  ['maracaibo', 'Maracaibo'],
  ['valencia', 'Valencia'],
  ['barquisimeto', 'Barquisimeto'],
  ['maracay', 'Maracay'],
  ['ciudad-guayana', 'Ciudad Guayana'],
  ['san-cristobal', 'San Cristóbal'],
  ['maturin', 'Maturín'],
  ['puerto-la-cruz', 'Puerto La Cruz'],
  ['barinas', 'Barinas'],
].map(([slug, name]) => link(`/es/venezuela-${slug}-mujeres-ganancias/`, `Ganar en ${name}`));

export const VE_EARN_CALCULATOR = {
  usdPerCoin: 0.008,
  creatorShare: 0.6,
  minCoins: 20,
  maxCoins: 70,
  title: 'Calculadora: ¿cuánto podrías ganar desde casa?',
  intro:
    'Mueve los controles para simular tus llamadas pagadas. La cifra es un ejemplo con las condiciones publicadas; no es una promesa ni un ingreso asegurado.',
  minutesLabel: 'Minutos de llamada al día',
  minutesDefault: 60,
  daysLabel: 'Días por semana',
  daysDefault: 4,
  priceLabel: 'Tu precio por minuto (coins)',
  priceDefault: 40,
  grossLabel: 'Valor de las llamadas al mes',
  creatorLabel: 'Tu 60 % estimado al mes',
  note:
    'Cálculo orientativo: 1 coin = 0,008 USD, comisión de Sigo 40 %, retención de 72 horas y pago semanal del lunes tras KYC. Los ingresos dependen de llamadas reales que aceptes y no están garantizados.',
};

const VE_SHARE_TEXT = (place = 'Venezuela') =>
  `Mira cómo ganar dinero desde casa en ${place} con Sigo: llamadas pagadas que tú aceptas, 60 % para ti y pagos por transferencia bancaria o cripto (USDT o USDC).`;

const sharedLinks = (self, extra = []) =>
  [
    link('/es/ganar-dinero-desde-casa-venezuela-mujeres/', 'Ganar dinero desde casa en Venezuela'),
    link('/es/trabajar-desde-casa-venezuela-mujeres/', 'Trabajar desde casa paso a paso'),
    link('/es/videollamadas-pagadas-venezuela-mujeres/', 'Videollamadas pagadas'),
    link('/es/retiro-ganancias-venezuela-mujeres/', 'Retirar por transferencia o cripto (USDT o USDC)'),
    link('/es/venezuela-mujeres/', 'Mujeres en Venezuela: chat seguro'),
    ...extra,
    ...VE_CITY_EARN_LINKS,
    link('/es/ganar-coins-en-sigo-mujeres/', 'Reglas de ganancias en Sigo'),
    link('/es/centro-de-seguridad/', 'Centro de seguridad'),
    link('/legal/child-safety', 'Seguridad y menores'),
    link('/legal/privacy', 'Privacidad'),
    link('/app/', 'Abrir Sigo en la web'),
  ].filter((item) => item.href !== self);

export const WOMEN_VE_EARN_LANDINGS = [
  // ---------------------------------------------------------------- Main hub
  {
    key: 'women-editorial-venezuela-ganar',
    language: 'es',
    topic: 'women-editorial-venezuela-ganar',
    slug: 'ganar-dinero-desde-casa-venezuela-mujeres',
    updated: UPDATED,
    meta: {
      title: 'Ganar dinero desde casa en Venezuela para mujeres | Sigo',
      description:
        'Mujeres en Venezuela: gana dinero desde casa con llamadas pagadas que tú aceptas. 60% para ti, pagos por transferencia bancaria o cripto (USDT o USDC), KYC y retiro desde 20 USD. 18+.',
    },
    h1: 'Gana dinero desde casa en Venezuela: tú decides cuándo y con quién.',
    intro:
      'Si estás en Venezuela y buscas una forma de ganar dinero desde tu teléfono, Sigo te da las reglas claras: descargas la app gratis, eliges cuándo conectarte y solo ganas cuando aceptas una llamada pagada. El feed es opcional y no hay cuota de entrada. Tu parte es el 60 % y los pagos se realizan por transferencia bancaria o cripto (USDT o USDC) tras verificar tu identidad. Los ingresos dependen de llamadas reales y no están garantizados.',
    quickFacts: [
      '60 % para ti',
      'Pago por transferencia bancaria o cripto (USDT o USDC)',
      'Retiro desde 20 USD con KYC',
      'Feed opcional',
      'Solo adultos 18+',
    ],
    share: {
      label: 'Compartir esta oportunidad por WhatsApp',
      text: VE_SHARE_TEXT(),
    },
    calculator: VE_EARN_CALCULATOR,
    stepsKicker: 'Empieza hoy',
    stepsTitle: 'Cómo empezar a ganar en Sigo paso a paso',
    steps: [
      {
        h: 'Descarga Sigo gratis',
        p: 'Instala la app desde App Store o Google Play, o abre la versión web con la misma cuenta. Crear el perfil y explorar no cuesta nada; las monedas para regalos y extras son opcionales.',
      },
      {
        h: 'Prepara tu perfil y activa llamadas pagadas',
        p: 'Añade una foto y una descripción con las que te sientas cómoda. Cuando quieras recibir llamadas de pago, activa esa opción y fija tu precio por minuto dentro del rango de 20 a 70 coins.',
      },
      {
        h: 'Acepta solo las llamadas que quieras',
        p: 'Tú decides cuándo estás disponible y qué llamadas aceptas. Puedes mantener la cámara apagada, escribir primero o terminar una llamada cuando lo necesites; las llamadas siempre requieren el acuerdo de ambos adultos.',
      },
      {
        h: 'Verifica tu identidad y cobra',
        p: 'Al llegar a 20 USD puedes solicitar el retiro. Completa la verificación KYC y elige transferencia bancaria o cripto (USDT o USDC). Las ganancias se retienen 72 horas y se pagan en el lote semanal del lunes.',
      },
    ],
    sections: [
      {
        h: 'Gana con llamadas que tú aceptas, no por horas conectada',
        p: 'En Sigo no te pagan por registrarte, por invitar amigos ni por permanecer conectada. Ganas cuando otra persona gasta coins en una llamada pagada que tú aceptas. Los regalos, los mensajes y el tiempo que pasas explorando perfiles no generan ingresos. Por eso tú controlas tu disponibilidad y tu precio: la app es una herramienta para conversar y cobrar por tu tiempo, no una promesa de sueldo.',
      },
      {
        h: 'Tu precio, tu horario y tu parte: 60 %',
        p: 'Tú fijas el precio por minuto entre 20 y 70 coins. De cada llamada pagada, Sigo retiene un 40 % de comisión y el 60 % restante se registra en dólares estadounidenses en una cartera de ganancias separada de tus coins. Las ganancias quedan retenidas 72 horas antes de poder solicitarse y se procesan en un lote semanal del lunes. Muchas cuentas ganan poco o nada: depende de la demanda real de llamadas, de tu disponibilidad y de tu precio.',
      },
      {
        h: 'Cobra por transferencia bancaria o cripto (USDT o USDC)',
        p: 'El retiro mínimo es de 20 USD. Antes de solicitar el pago debes completar la verificación de identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC) como método de cobro; la disponibilidad puede variar según el país. Las solicitudes se revisan y solo se marcan como pagadas cuando la transferencia o el pago en cripto se realiza de verdad. Nunca pagues a nadie para desbloquear un retiro ni compartas contraseñas o códigos de verificación.',
      },
      {
        h: 'Privacidad y seguridad para mujeres en Venezuela',
        p: 'Sigo el feed es opcional y no hay contador de seguidores. Tu ubicación es opcional y las distancias son aproximadas: nunca se muestra tu dirección ni tus coordenadas exactas. Las llamadas empiezan desde un chat existente y solo cuando ambas personas están de acuerdo; la cámara es opcional. Si alguien te presiona, insiste o pide dinero o fotos íntimas, bloquea y reporta. Sigo es solo para mayores de 18 años y no es un servicio de emergencia.',
      },
      {
        h: 'Desde Caracas hasta Maracaibo, Barquisimeto o Maturín',
        p: 'Puedes ganar desde casa en cualquier ciudad de Venezuela con conexión a internet y un teléfono. No necesitas mostrar tu sector ni tu rutina: conversa desde un lugar cómodo y cuida tus datos personales. Cada ciudad tiene su propia guía con ideas para empezar y enlaces a las condiciones de pago. Las obligaciones fiscales sobre tus ingresos son tu responsabilidad.',
      },
    ],
    faqs: [
      {
        q: '¿Cómo gano dinero desde casa en Venezuela con Sigo?',
        a: 'Descargas la app gratis, activas las llamadas pagadas, fijas tu precio por minuto entre 20 y 70 coins y ganas el 60 % cuando otra persona gasta coins en una llamada que aceptas. No hay cuota de entrada y los ingresos no están garantizados.',
      },
      {
        q: '¿Cómo me pagan las ganancias en Venezuela?',
        a: 'El retiro mínimo es de 20 USD y requiere verificación KYC. Los pagos se realizan por transferencia bancaria o cripto (USDT o USDC) según el método disponible en tu país. Las ganancias se retienen 72 horas y se procesan en el lote semanal del lunes; la solicitud se marca pagada solo cuando el pago se efectúa.',
      },
      {
        q: '¿Tengo que mostrar mi cara o aceptar todas las llamadas?',
        a: 'No. Las llamadas son opcionales y empiezan solo desde un chat existente con el acuerdo de ambos adultos. Puedes mantener la cámara apagada, rechazar una llamada o terminarla cuando quieras.',
      },
      {
        q: '¿Necesito pagar algo para empezar a ganar?',
        a: 'No. Descargar Sigo y crear tu cuenta es gratis; no existe una cuota para participar en las llamadas pagadas. Los coins para regalos y extras son opcionales y no son dinero en efectivo.',
      },
      {
        q: '¿Sigo garantiza que voy a ganar una cantidad fija?',
        a: 'No. No hay ingresos garantizados ni mínimos prometidos. Lo que ganas depende de la demanda real de llamadas, de tu disponibilidad y de tu precio por minuto; muchas cuentas ganan poco o nada.',
      },
    ],
    linksTitle: 'Guías para mujeres en Venezuela',
    links: sharedLinks('/es/ganar-dinero-desde-casa-venezuela-mujeres/'),
  },

  // ---------------------------------------------------------------- Work from home guide
  {
    key: 'women-editorial-venezuela-trabajar',
    language: 'es',
    topic: 'women-editorial-venezuela-trabajar',
    slug: 'trabajar-desde-casa-venezuela-mujeres',
    updated: UPDATED,
    meta: {
      title: 'Trabajar desde casa en Venezuela siendo mujer | Sigo',
      description:
        'Trabajar desde casa en Venezuela: guía para mujeres que quieren empezar en Sigo sin experiencia, fijar su precio por minuto y cobrar por transferencia o cripto. 18+.',
    },
    h1: 'Trabajar desde casa en Venezuela: empieza sin experiencia y a tu ritmo.',
    intro:
      'Buscar trabajo desde casa en Venezuela suele significar horarios largos y pagos inciertos. Sigo propone algo distinto: una app para adultos donde tú decides si aceptas llamadas pagadas, cuánto cobras por minuto y cuándo te conectas. No es un empleo con sueldo fijo ni un ingreso garantizado; es una forma flexible de ganar dinero desde el teléfono, con reglas publicadas y pagos por transferencia bancaria o cripto (USDT o USDC).',
    quickFacts: [
      'Sin experiencia previa',
      'Tú eliges horario y precio',
      '60 % de cada llamada para ti',
      'Pago por transferencia bancaria o cripto (USDT o USDC)',
      'Solo 18+',
    ],
    share: {
      label: 'Compartir esta guía por WhatsApp',
      text: VE_SHARE_TEXT(),
    },
    calculator: VE_EARN_CALCULATOR,
    stepsKicker: 'Paso a paso',
    stepsTitle: 'Tu primera semana en Sigo',
    steps: [
      {
        h: 'Completa un perfil sencillo y auténtico',
        p: 'Elige una foto y una biografía con las que te sientas cómoda. No necesitas experiencia ni equipo especial: solo un teléfono con internet y ganas de conversar.',
      },
      {
        h: 'Observa cómo funciona el chat privado',
        p: 'Explora perfiles, responde cuando quieras y prueba la traducción de mensajes escritos. Feed opcional, nadie está mirando tu perfil para competir por seguidores.',
      },
      {
        h: 'Activa llamadas pagadas y elige tu precio',
        p: 'Fija un precio por minuto entre 20 y 70 coins. Empieza con un valor cómodo, acepta solo las llamadas que te apetezcan y ajusta según tu tiempo disponible.',
      },
      {
        h: 'Cobra tus primeras ganancias',
        p: 'Cuando acumules 20 USD, completa el KYC y solicita el retiro por transferencia bancaria o cripto (USDT o USDC). Recuerda la retención de 72 horas y el pago semanal del lunes.',
      },
    ],
    sections: [
      {
        h: 'Qué necesitas para empezar, sin experiencia',
        p: 'No hay pruebas de nivel, currículum ni entrevistas. Necesitas ser mayor de 18 años, un teléfono con conexión a internet y una cuenta verificada. Descargar Sigo es gratis y no hay cuota de inscripción. Lo que sí conviene cuidar es tu perfil: una foto clara, una descripción honesta y límites claros sobre lo que te gusta conversar.',
      },
      {
        h: 'Cuánto tiempo dedicar y cómo fijar tu precio',
        p: 'Tú decides si te conectas una hora o varias veces por semana. El precio por minuto se mueve entre 20 y 70 coins y puedes cambiarlo cuando quieras. No existe un pago por estar conectada: ganas únicamente cuando otra persona paga coins por una llamada contigo. Por eso conviene probar distintos horarios y precios, sin prometerte resultados que dependen de la demanda real.',
      },
      {
        h: 'Cómo cobrar por transferencia bancaria o cripto (USDT o USDC)',
        p: 'Sigo registra el 60 % de cada llamada pagada en una cartera de ganancias en dólares. El retiro mínimo es de 20 USD, tras completar la verificación de identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC), según disponibilidad en tu país. Las ganancias se retienen 72 horas y se procesan en el lote semanal del lunes; la solicitud se marca como pagada solo cuando el pago se realiza de verdad.',
      },
      {
        h: 'Cuidados y estafas que debes evitar',
        p: 'Nunca pagues una inscripción, una verificación ni una comisión para desbloquear un retiro: Sigo no lo pide. No compartas contraseñas, códigos de verificación, datos bancarios ni tu dirección exacta en el chat. Si alguien ofrece dinero fácil a cambio de datos o fotos íntimas, desconfía, bloquea y reporta. Las llamadas son opcionales y siempre necesitan el consentimiento de ambas personas adultas.',
      },
    ],
    faqs: [
      {
        q: '¿Puedo trabajar desde casa en Venezuela sin experiencia?',
        a: 'Sí. No hace falta experiencia previa ni currículum: necesitas ser mayor de 18 años, crear tu perfil y decidir cuándo aceptar llamadas pagadas. Aprender a usar la app lleva pocos minutos.',
      },
      {
        q: '¿Cuánto puedo llegar a ganar?',
        a: 'No hay una cifra fija ni garantizada. Ganas el 60 % de las llamadas pagadas que aceptes, con un precio de 20 a 70 coins por minuto. Tus ingresos dependen de la demanda real, tu disponibilidad y tu precio; muchas cuentas ganan poco o nada.',
      },
      {
        q: '¿Cómo recibo el pago de mis ganancias?',
        a: 'Desde 20 USD y con el KYC completado puedes solicitar el retiro. Los pagos se realizan por transferencia bancaria o cripto (USDT o USDC), según disponibilidad, tras 72 horas de retención y en el lote semanal del lunes.',
      },
      {
        q: '¿Tengo que pagar algo a Sigo para empezar?',
        a: 'No. La descarga, el registro y el chat privado son gratis. No hay cuota de inscripción y ninguna persona legítima de Sigo te pedirá dinero para activar tus ganancias.',
      },
      {
        q: '¿Es seguro para mujeres en Venezuela?',
        a: 'Sigo es solo para adultos 18+, con feed opcional y con distancia aproximada. Puedes bloquear o reportar en cualquier momento, mantener la cámara apagada y aceptar solo las llamadas que quieras. Sigo no es un servicio de emergencia.',
      },
    ],
    linksTitle: 'Sigue leyendo',
    links: sharedLinks('/es/trabajar-desde-casa-venezuela-mujeres/'),
  },

  // ---------------------------------------------------------------- Paid video calls
  {
    key: 'women-editorial-venezuela-videollamadas',
    language: 'es',
    topic: 'women-editorial-venezuela-videollamadas',
    slug: 'videollamadas-pagadas-venezuela-mujeres',
    updated: UPDATED,
    meta: {
      title: 'Videollamadas pagadas en Venezuela para mujeres | Sigo',
      description:
        'Videollamadas pagadas en Venezuela: mujeres ganan 60% por llamadas que aceptan, con precio de 20 a 70 coins por minuto, cámara opcional y pago por transferencia o cripto. 18+.',
    },
    h1: 'Videollamadas pagadas en Venezuela: gana por las llamadas que aceptas.',
    intro:
      'Las videollamadas pagadas de Sigo convierten tu tiempo en ingresos cuando otra persona adulta paga coins por hablar contigo. Tú decides si aceptas la llamada, fijas tu precio por minuto, puedes mantener la cámara apagada y cobras el 60 %. Los pagos se realizan por transferencia bancaria o cripto (USDT o USDC), siempre con reglas claras y sin promesas de ingresos.',
    quickFacts: [
      'Tú aceptas cada llamada',
      'Precio de 20 a 70 coins por minuto',
      '60 % para ti, 40 % de comisión',
      'Cámara opcional',
      'Pago por transferencia o cripto (USDT o USDC)',
    ],
    share: {
      label: 'Compartir por WhatsApp',
      text: 'En Sigo puedes ganar con videollamadas pagadas que tú aceptas: 60 % para ti y pagos por transferencia bancaria o cripto (USDT o USDC).',
    },
    sections: [
      {
        h: 'Cómo funcionan las llamadas pagadas',
        p: 'Una llamada pagada empieza solo desde un chat existente, cuando ambas personas adultas están de acuerdo. Antes de conectar se muestra el precio por minuto en coins y el usuario paga con su saldo de coins. Si no quieres aceptar, rechazas y sigues escribiendo. Puedes terminar la llamada en cualquier momento y bloquear o reportar si algo te incomoda.',
      },
      {
        h: 'Tu precio y tu parte: 60 % en dólares',
        p: 'Tú configuras tu tarifa por minuto dentro del rango de 20 a 70 coins. De lo que gasta la otra persona, Sigo retiene un 40 % y el 60 % restante se registra a tu favor en dólares estadounidenses en una cartera de ganancias separada. Los regalos, los mensajes y el tiempo conectada no generan ingresos; solo las llamadas pagadas que aceptas. No hay ingresos garantizados.',
      },
      {
        h: 'Cámara opcional y consentimiento siempre',
        p: 'No tienes que encender la cámara si no quieres: puedes usar una llamada de voz o mantener la cámara apagada. La otra persona debe respetar tus límites. Si alguien insiste en pedir fotos íntimas, datos personales o dinero, bloquea y reporta; no necesitas justificarte. Sigo es exclusivamente para mayores de 18 años.',
      },
      {
        h: 'Cobrar por transferencia bancaria o cripto (USDT o USDC)',
        p: 'El mínimo de retiro es de 20 USD. Necesitas completar la verificación de identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC) como método de cobro, según disponibilidad en tu país. Las ganancias se retienen 72 horas antes de solicitarse y se procesan en un lote semanal del lunes; la solicitud se marca pagada solo cuando el pago se realiza de verdad.',
      },
    ],
    faqs: [
      {
        q: '¿Qué es una videollamada pagada en Sigo?',
        a: 'Es una llamada de video o voz dentro de la app en la que la otra persona adulta paga coins por minuto según el precio que tú fijaste. Solo empieza si la aceptas y siempre requiere el consentimiento de ambas personas.',
      },
      {
        q: '¿Cuánto recibo por minuto?',
        a: 'Tú eliges tu precio entre 20 y 70 coins por minuto. Sigo retiene el 40 % de comisión y el 60 % restante se registra en tu cartera de ganancias en dólares. La cantidad final depende de las llamadas reales que aceptes.',
      },
      {
        q: '¿Estoy obligada a mostrar mi cara?',
        a: 'No. Puedes mantener la cámara apagada, usar solo voz o rechazar la llamada. Nadie puede obligarte a mostrar tu imagen ni a compartir datos que no quieras.',
      },
      {
        q: '¿Cómo recibo mis ganancias?',
        a: 'Con 20 USD acumulados y el KYC completado puedes solicitar el retiro por transferencia bancaria o cripto (USDT o USDC). Hay una retención de 72 horas y los pagos se procesan el lunes de cada semana.',
      },
      {
        q: '¿Las videollamadas pagadas garantizan ingresos?',
        a: 'No. No hay ingresos garantizados ni un mínimo prometido. Lo que ganas depende de la demanda real de llamadas, tu disponibilidad y tu precio por minuto.',
      },
    ],
    linksTitle: 'Más guías para ganar desde casa',
    links: sharedLinks('/es/videollamadas-pagadas-venezuela-mujeres/'),
  },

  // ---------------------------------------------------------------- Withdrawals guide
  {
    key: 'women-editorial-venezuela-retiro',
    language: 'es',
    topic: 'women-editorial-venezuela-retiro',
    slug: 'retiro-ganancias-venezuela-mujeres',
    updated: UPDATED,
    meta: {
      title: 'Retirar ganancias en Venezuela: transferencia o cripto | Sigo',
      description:
        'Retira tus ganancias de Sigo desde Venezuela: mínimo 20 USD, KYC, retención de 72 h y pagos el lunes por transferencia bancaria o cripto (USDT o USDC). Condiciones reales, 18+.',
    },
    h1: 'Cobra tus ganancias en Venezuela por transferencia bancaria o cripto (USDT o USDC).',
    intro:
      'Ya convertiste tus llamadas pagadas en ganancias y quieres saber cómo cobrarlas. En Sigo el proceso es transparente: mínimo de 20 USD, verificación de identidad (KYC), una retención de 72 horas y un pago semanal del lunes. El pago se realiza por transferencia bancaria o cripto (USDT o USDC), según el método disponible para tu país.',
    quickFacts: [
      'Retiro mínimo de 20 USD',
      'Transferencia bancaria o cripto (USDT o USDC)',
      'KYC obligatorio',
      'Retención de 72 horas',
      'Pago semanal del lunes',
    ],
    share: {
      label: 'Compartir esta guía por WhatsApp',
      text: 'Así puedes cobrar tus ganancias de Sigo desde Venezuela: transferencia bancaria o cripto (USDT o USDC), retiro desde 20 USD y KYC.',
    },
    sections: [
      {
        h: 'Requisitos para solicitar el retiro',
        p: 'Primero necesitas acumular al menos 20 USD en tu cartera de ganancias. Después debes completar la verificación de identidad (KYC) y elegir tu método de cobro: transferencia bancaria o cripto (USDT o USDC). La disponibilidad de métodos puede variar según el país. Si todavía no puedes solicitar el retiro, tus ganancias siguen registradas en tu cartera y no desaparecen.',
      },
      {
        h: 'Retención de 72 horas y pago semanal el lunes',
        p: 'Cada ganancia queda retenida 72 horas antes de poder solicitarse, como margen de seguridad frente a fraudes y contracargos. Las solicitudes se procesan en un lote semanal del lunes. El equipo revisa cada solicitud y solo la marca como pagada cuando la transferencia bancaria o el pago en cripto (USDT o USDC) se realiza de verdad. Los tiempos de acreditación posteriores dependen de tu banco o de la red que uses. Recuerda que los ingresos no están garantizados: dependen de las llamadas reales que aceptes.',
      },
      {
        h: 'Transferencia bancaria o cripto (USDT o USDC)',
        p: 'Para cobrar por transferencia bancaria necesitas tus datos bancarios correctos y actualizados. Para cobrar en cripto, el pago se realiza en USDC; revisa con cuidado la dirección o los datos que ingreses antes de confirmar. Sigo nunca te pedirá contraseñas, códigos de verificación ni un pago previo para liberar tus ganancias. Si alguien lo hace en nombre de Sigo, bloquéalo y repórtalo.',
      },
      {
        h: 'Impuestos y seguridad de tu cuenta',
        p: 'Las obligaciones fiscales sobre tus ingresos son responsabilidad tuya según las normas de tu país. Mantén segura tu cuenta, no compartas tu contraseña ni tu código KYC y desconfía de cualquiera que ofrezca "desbloquear" retiros a cambio de dinero. Sigo es una app para adultos 18+; el soporte oficial solo se comunica desde los canales publicados en sigochat.com.',
      },
    ],
    faqs: [
      {
        q: '¿Cuál es el retiro mínimo en Sigo?',
        a: 'El retiro mínimo es de 20 USD en ganancias acumuladas. Además debes completar la verificación de identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC) como método de cobro.',
      },
      {
        q: '¿Cuándo se paga mi solicitud de retiro?',
        a: 'Las ganancias se retienen 72 horas antes de poder solicitarse. Las solicitudes se procesan en un lote semanal del lunes y se marcan como pagadas solo cuando el pago se realiza de verdad.',
      },
      {
        q: '¿Puedo cobrar por cripto o por banco?',
        a: 'Sí. Los pagos se realizan por transferencia bancaria o cripto (USDT o USDC), según el método disponible para tu país. Verifica tus datos antes de solicitar el retiro y no compartas contraseñas ni códigos de verificación.',
      },
      {
        q: '¿Por qué todavía no puedo retirar mis ganancias?',
        a: 'Puede faltar llegar a 20 USD, completar el KYC, esperar las 72 horas de retención o que tu método de pago esté habilitado. Hasta entonces tus ganancias siguen registradas en tu cartera.',
      },
      {
        q: '¿Sigo me pide pagar para retirar?',
        a: 'No. Sigo nunca te pedirá un pago, una contraseña ni un código para liberar tus ganancias. Cualquier persona que lo solicite está intentando estafarte: bloquéala y repórtala.',
      },
    ],
    linksTitle: 'Más guías para mujeres en Venezuela',
    links: sharedLinks('/es/retiro-ganancias-venezuela-mujeres/'),
  },
];
