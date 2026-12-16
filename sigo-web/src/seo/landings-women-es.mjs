// Women-first safety pages for Spain-speaking markets (Venezuela, Colombia).
// These are written per city rather than machine-translated: every city has its
// own neighbourhood references, privacy notes and first-message advice. The
// pages never promise earnings, matches or outcomes; they explain controls that
// the app actually provides.

const UPDATED = '2026-12-16';

const LEGAL_LINKS = [
  { href: '/legal/child-safety', label: 'Seguridad y menores' },
  { href: '/legal/delete-account', label: 'Eliminar mi cuenta' },
  { href: '/legal/privacy', label: 'Política de privacidad' },
  { href: '/app/', label: 'Abrir Sigo en la web' },
];

const GUIDE_LINKS = [
  { href: '/es/amistad-en-linea-segura-para-mujeres/', label: 'Amistad en línea segura' },
  { href: '/es/chat-y-videollamada-sin-acoso/', label: 'Chat y videollamada sin acoso' },
];

const HUB_LINKS = [
  { href: '/es/venezuela-mujeres/', label: 'Mujeres en Venezuela' },
  { href: '/es/colombia-mujeres/', label: 'Mujeres en Colombia' },
];

const CITY_LINKS = {
  ve: [
    { href: '/es/caracas-mujeres/', label: 'Caracas' },
    { href: '/es/maracaibo-mujeres/', label: 'Maracaibo' },
    { href: '/es/valencia-venezuela-mujeres/', label: 'Valencia' },
  ],
  co: [
    { href: '/es/bogota-mujeres/', label: 'Bogotá' },
    { href: '/es/medellin-mujeres/', label: 'Medellín' },
    { href: '/es/cali-mujeres/', label: 'Cali' },
    { href: '/es/barranquilla-mujeres/', label: 'Barranquilla' },
  ],
};

function linksFor(selfPath, extra = []) {
  return [...extra, ...GUIDE_LINKS, ...HUB_LINKS, ...LEGAL_LINKS].filter(
    (item) => item.href !== selfPath,
  );
}

const COMMON_FAQS = [
  [
    '¿Sigo es solo para adultos?',
    'Sí. Sigo es exclusivamente para personas mayores de 18 años. La edad se confirma al crear la cuenta y las cuentas que no cumplen este requisito se eliminan.',
  ],
  [
    '¿Hay un feed público o seguidores?',
    'No. Sigo no tiene un muro público ni un contador de seguidores. Las conversaciones son privadas y no se publican para que otros las vean.',
  ],
  [
    '¿Puedo bloquear o reportar a alguien?',
    'Sí. Puedes bloquear a una persona desde su perfil o desde el chat; el bloqueo corta el contacto. También puedes enviar un reporte al equipo de moderación si hubo acoso, amenazas o contenido inapropiado.',
  ],
  [
    '¿Estoy obligada a hacer una videollamada?',
    'No. La llamada se inicia desde el chat y solo cuando ambas personas quieren. Puedes seguir escribiendo, ignorar la llamada o terminar la conversación sin dar explicaciones.',
  ],
];

function cityPage({ topic, slug, city, areas, title, description, h1, intro, scene, privacy, first, faq, extraLinks = [] }) {
  return {
    language: 'es',
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: [
      { h: `Cómo se vive el chat en ${city}`, p: scene },
      { h: `Privacidad y control en ${city}`, p: privacy },
      { h: `Una primera conversación en ${city}`, p: first },
    ],
    faqs: [...COMMON_FAQS, faq].map(([q, a]) => ({ q, a })),
    links: linksFor(`/es/${slug}/`, [...CITY_LINKS.ve, ...CITY_LINKS.co, ...extraLinks]),
    linksTitle: 'Más ciudades y guías de seguridad',
    updated: UPDATED,
  };
}

export const WOMEN_ES_LANDINGS = [
  // ------------------------------------------------------------------ Hub VE
  {
    language: 'es',
    topic: 'women-ve',
    slug: 'venezuela-mujeres',
    meta: {
      title: 'Chat seguro para mujeres en Venezuela — Sigo',
      description:
        'Sigo para mujeres en Venezuela: conversaciones privadas con adultos, sin feed público ni seguidores. Caracas, Maracaibo y Valencia con controles de seguridad.',
    },
    h1: 'Un chat privado para mujeres en Venezuela.',
    intro:
      'Conocer gente en línea no tiene que significar exponerte. Sigo es una app para adultos 18+ que mantiene las conversaciones en privado, no llena tu perfil de números de popularidad y te da herramientas para bloquear, reportar y salir cuando quieras. Esta página reúne cómo funciona en Venezuela y qué puedes controlar antes de escribir el primer mensaje.',
    sections: [
      {
        h: 'Sin vitrina pública ni carrera de seguidores',
        p: 'Sigo no tiene un muro público donde tus mensajes queden a la vista ni un contador de seguidores que alimentar. Ves perfiles cercanos con información suficiente para decidir si quieres saludar, y la conversación se queda entre las dos personas. Si un perfil no te interesa, pasas al siguiente sin dejar un rastro público.',
      },
      {
        h: 'Tu ubicación no es un dato que regalas',
        p: 'La ubicación es opcional. Cuando la activas, el descubrimiento cercano usa una distancia aproximada y nunca muestra tu dirección ni tus coordenadas exactas. Puedes desactivarla cuando quieras, cambiar tu visibilidad y evitar compartir tu sector, tu edificio o tu rutina en los primeros mensajes.',
      },
      {
        h: 'Caracas, Maracaibo y Valencia: cada ciudad tiene su ritmo',
        p: 'En Caracas la charla salta de la música a los planes del fin de semana; en Maracaibo el saludo es cálido y directo; en Valencia predominan los cafés y las reuniones tranquilas. Las páginas de cada ciudad explican cómo empezar sin presión y qué precauciones locales tiene sentido tomar.',
      },
      {
        h: 'La llamada y la cita son decisiones, no exigencias',
        p: 'Las videollamadas se inician desde el chat y solo cuando ambas personas quieren. Tampoco tienes que aceptar una cita ni explicar por qué no quieres. Si alguien insiste, te hace sentir incómoda o intenta presionarte, puedes bloquear y reportar desde la misma conversación.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        '¿Sigo es gratis para usar en Venezuela?',
        'Descargar Sigo y usar el chat es gratis. Los coins son opcionales y se compran dentro de la app para regalos virtuales y extras; existe una suscripción VIP opcional. Las compras se procesan a través de App Store o Google Play.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/es/venezuela-mujeres/', CITY_LINKS.ve),
    linksTitle: 'Ciudades de Venezuela y guías de seguridad',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------ Hub CO
  {
    language: 'es',
    topic: 'women-co',
    slug: 'colombia-mujeres',
    meta: {
      title: 'Chat seguro para mujeres en Colombia — Sigo',
      description:
        'Conversaciones privadas para mujeres en Colombia: sin feed público ni seguidores, con distancia aproximada, bloqueo inmediato y videollamadas por consentimiento.',
    },
    h1: 'Conversar en Colombia sin exponerte.',
    intro:
      'Bogotá, Medellín, Cali y Barranquilla tienen ritmos distintos, pero la pregunta suele ser la misma: cómo conocer gente sin poner tu privacidad en una vitrina. Sigo es para adultos 18+ y está diseñado para conversaciones privadas, con controles claros de ubicación, bloqueo y reporte.',
    sections: [
      {
        h: 'Un espacio privado, no un escaparate',
        p: 'No hay feed público ni contador de seguidores. Tu perfil sirve para que otras personas sepan con quién hablan, no para competir por atención. Los mensajes, las fotos y las llamadas se quedan en la conversación y no se publican en un muro.',
      },
      {
        h: 'Controlas qué se sabe de ti',
        p: 'La ubicación es opcional y la distancia que se muestra es aproximada. No se comparte tu dirección ni tu posición exacta. Puedes limitar quién te escribe, ocultar tu visibilidad en el descubrimiento y bloquear a cualquier persona en cualquier momento.',
      },
      {
        h: 'Cuatro ciudades, cuatro formas de empezar',
        p: 'En Bogotá la charla aparece entre café y lluvia; en Medellín, entre parques y planes al aire libre; en Cali se anima con música y comida; en Barranquilla el tono es cálido y directo. Cada página de ciudad incluye ideas concretas para un primer mensaje y precauciones locales.',
      },
      {
        h: 'Si decides quedar, hazlo con un plan claro',
        p: 'Sigo no organiza citas ni garantiza que una persona sea quien dice ser. Si decides ver a alguien, elige un lugar público, llega con tu propio transporte y cuéntale el plan a una persona de confianza. Para una emergencia, usa los servicios de emergencia locales; Sigo no es un servicio de emergencias.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        '¿Necesito compartir mi ubicación para conocer gente?',
        'No. La ubicación es opcional. Sin ella puedes usar el chat, los mensajes privados y otras funciones; el descubrimiento cercano mejora con la ubicación, pero no es obligatorio compartirla.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/es/colombia-mujeres/', CITY_LINKS.co),
    linksTitle: 'Ciudades de Colombia y guías de seguridad',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------ Guides
  {
    language: 'es',
    topic: 'women-guide-friendship',
    slug: 'amistad-en-linea-segura-para-mujeres',
    meta: {
      title: 'Amistad en línea segura para mujeres — Guía de Sigo',
      description:
        'Cómo hacer amistades en línea sin exponer tu ubicación y con límites claros: primera conversación, privacidad, bloqueo, reporte y planes seguros. 18+.',
    },
    h1: 'Amistad en línea segura: lo que sí puedes controlar.',
    intro:
      'Hacer amigos en línea no debería significar perder el control de tu información. Esta guía reúne lo esencial: elegir un espacio privado, proteger tu ubicación, reconocer la presión y salir sin culpa. Sigo es para adultos 18+ y no promete amistades ni resultados: te da un entorno para conversar con tus propias reglas.',
    sections: [
      {
        h: 'Elige un espacio sin vitrina pública',
        p: 'Prefiere apps donde la conversación sea privada y el perfil no funcione como un escaparate. En Sigo no hay un muro público ni un concurso de seguidores. Tu perfil aparece en el descubrimiento según tu configuración, y lo que hablas se queda en el chat en lugar de quedar expuesto a una audiencia.',
      },
      {
        h: 'Tu ubicación es un dato, no un requisito',
        p: 'La ubicación es opcional y la distancia se muestra de forma aproximada. No compartas tu dirección, tu edificio, tu horario ni el nombre de tu trabajo en los primeros mensajes. Si envías una ubicación dentro de un chat, esa ubicación concreta se comparte con la conversación: hazlo solo cuando quieras.',
      },
      {
        h: 'Una primera conversación sana no te apura',
        p: 'Una persona que respeta tus límites no insiste para que envíes fotos, pases a una videollamada o te veas hoy mismo. Puedes responder a tu ritmo, ignorar una llamada y decir que todavía no es el momento. No necesitas justificar cada decisión.',
      },
      {
        h: 'Señales para cerrar la conversación',
        p: 'Desconfía de quien pide dinero, datos bancarios, documentos o fotos íntimas; de quien te hace sentir culpable por no responder; y de quien amenaza o intenta aislarte. Bloquea, reporta y cuéntaselo a una persona de confianza. Si hay peligro inmediato, contacta a los servicios de emergencia de tu país.',
      },
      {
        h: 'Si decides ver a alguien',
        p: 'Elige un lugar público, llega por tu cuenta, avisa a alguien de confianza y mantén la posibilidad de irte. Sigo no verifica la identidad de todas las personas ni garantiza sus intenciones. La app es para conversar, no un servicio de emergencia ni una agencia de verificación.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        '¿Sigo revela mi ubicación exacta?',
        'No. El descubrimiento cercano usa una distancia aproximada y no muestra tu dirección ni tus coordenadas exactas. Solo compartes una ubicación concreta si decides enviarla dentro de un chat.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/es/amistad-en-linea-segura-para-mujeres/', [
      { href: '/es/chat-y-videollamada-sin-acoso/', label: 'Chat y videollamada sin acoso' },
    ]),
    linksTitle: 'Sigue leyendo',
    updated: UPDATED,
  },

  {
    language: 'es',
    topic: 'women-guide-safety',
    slug: 'chat-y-videollamada-sin-acoso',
    meta: {
      title: 'Chat y videollamada sin acoso — Guía de Sigo',
      description:
        'Límites y consentimiento en el chat y la videollamada: cuándo llamar, cómo bloquear, cómo reportar y qué hacer si alguien insiste o te hace sentir incómoda.',
    },
    h1: 'Chat y videollamada sin acoso: límites desde el primer mensaje.',
    intro:
      'El acoso no empieza con una amenaza: muchas veces empieza con insistencia, comentarios que ignoran un "no" o presión para pasar a la cámara. Esta guía explica cómo usar el chat y la videollamada de Sigo con límites claros, y qué herramientas tienes cuando alguien no los respeta.',
    sections: [
      {
        h: 'La llamada empieza cuando ambas quieren',
        p: 'En Sigo la videollamada o la llamada de voz se inicia desde una conversación, no desde un perfil público. No estás obligada a aceptar. Puedes seguir escribiendo, decir que prefieres esperar o ignorar la llamada. Una llamada rechazada no es una falta de educación: es un límite.',
      },
      {
        h: 'El consentimiento también aplica a imágenes y audio',
        p: 'No grabes ni compartas la imagen, la voz o la información de otra persona sin su permiso. Tampoco permitas que te graben si no quieres. Si alguien amenaza con compartir imágenes íntimas, no cedas a la presión: bloquea, reporta y busca apoyo de una persona de confianza o de las autoridades locales.',
      },
      {
        h: 'La insistencia no es interés',
        p: 'Pedir tu dirección, tu número, fotos o una cita después de un "no" es una señal de que la otra persona no está respetando tus límites. No tienes que negociar. Puedes silenciar la conversación, bloquear el perfil o reportarlo. El bloqueo corta el contacto sin avisar a la otra persona.',
      },
      {
        h: 'Cómo bloquear y reportar',
        p: 'Abre el perfil o la conversación y elige la opción de bloquear o reportar. El reporte llega al equipo de moderación para su revisión. Describe lo que pasó y adjunta lo que la app permita; no compartas datos sensibles que no sean necesarios. El reporte no es una denuncia policial, pero puede ayudar a retirar contenido o cuentas que incumplen las normas.',
      },
      {
        h: 'Si te sientes en peligro',
        p: 'Sigo no es un servicio de emergencia y no puede enviar ayuda. Si estás en peligro inmediato, contacta a los servicios de emergencia de tu país o a una persona de confianza. Guarda pruebas de amenazas y evita reunirte a solas con alguien que te haya amenazado.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        '¿Qué pasa después de un reporte?',
        'El equipo de moderación revisa el reporte y puede retirar contenido o restringir la cuenta si se incumplen las normas. Un reporte no garantiza un resultado concreto ni sustituye a una denuncia ante las autoridades.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/es/chat-y-videollamada-sin-acoso/', [
      { href: '/es/amistad-en-linea-segura-para-mujeres/', label: 'Amistad en línea segura' },
    ]),
    linksTitle: 'Sigue leyendo',
    updated: UPDATED,
  },

  // ------------------------------------------------------------------ Venezuela
  cityPage({
    topic: 'women-ve-caracas',
    slug: 'caracas-mujeres',
    city: 'Caracas',
    areas: 'Chacao, Altamira y Las Mercedes',
    title: 'Chat seguro para mujeres en Caracas — Sigo',
    description:
      'Conoce adultos en Caracas con chat privado, distancia aproximada y bloqueo inmediato. Sin feed público ni carrera de seguidores. Solo 18+.',
    h1: 'Conversar en Caracas sin exponerte.',
    intro:
      'Caracas es una ciudad de conversaciones largas y planes que cambian de barrio en barrio. Sigo te deja conocer adultos de tu zona con mensajes privados, traducción dentro del chat y la opción de bloquear o salir cuando quieras. No hay un muro público donde alguien pueda exhibirte.',
    scene:
      'De Chacao a Altamira o Las Mercedes, la charla suele empezar por música, café o planes del fin de semana. En Sigo no necesitas publicar nada para que te escriban: eliges un perfil, lees lo que tiene en común contigo y decides si quieres saludar. Si un barrio o un plan no te interesa, no hay obligación de responder.',
    privacy:
      'Tu sector no tiene por qué ser público. El descubrimiento cercano usa una distancia aproximada y nunca muestra tu dirección ni tus coordenadas exactas. Puedes desactivar la ubicación, dejar de compartirla o limitar quién te escribe sin dar explicaciones. Si alguien insiste, el bloqueo corta el contacto al instante.',
    first:
      'Un primer mensaje funciona mejor cuando habla de algo concreto: un café en Altamira, una canción, una caminata de domingo. Evita enviar tu ubicación exacta o datos personales en los primeros mensajes. Y si la conversación no fluye, cerrarla también es una opción válida.',
    faq: [
      '¿Cómo conozco gente en Caracas sin dar mi dirección?',
      'Sigo muestra solo una distancia aproximada. Tu dirección y tus coordenadas exactas no se comparten con otros usuarios; la ubicación es opcional y puedes desactivarla cuando quieras.',
    ],
  }),

  cityPage({
    topic: 'women-ve-maracaibo',
    slug: 'maracaibo-mujeres',
    city: 'Maracaibo',
    areas: 'Bella Vista, El Milagro y los alrededores del Sambil',
    title: 'Chat seguro para mujeres en Maracaibo — Sigo',
    description:
      'Chatea en privado con adultos de Maracaibo, sin feed público ni seguidores. Bloquea, reporta y decide cuándo pasar a una llamada. Solo 18+.',
    h1: 'Conversar en Maracaibo a tu ritmo.',
    intro:
      'En Maracaibo el saludo suele ser cálido y directo, pero eso no significa que tengas que compartir más de lo que quieres. Sigo mantiene la conversación en privado, con controles para bloquear, reportar y decidir cuándo una llamada tiene sentido.',
    scene:
      'Entre Bella Vista, El Milagro y los alrededores del Sambil, la conversación aparece con un café o un comentario sobre el calor. Sigo no tiene un muro público donde tus mensajes queden a la vista: lo que hablas se queda en la conversación. Puedes mirar un perfil con calma antes de escribir y elegir el ritmo.',
    privacy:
      'La distancia que ves es aproximada, no una dirección. Puedes usar Sigo sin activar la ubicación y cambiar de opinión después. Si alguien te presiona para verte o para compartir dónde estás, bloquear y reportar están a un par de toques, sin que la otra persona reciba un aviso de tu decisión.',
    first:
      'Prueba con algo cotidiano: una comida, un lugar fresco para conversar o una canción que estés escuchando. No hace falta demostrar nada ni responder a todas las preguntas. Si la charla se vuelve incómoda, puedes silenciar, bloquear o salir sin justificarte.',
    faq: [
      '¿Puedo usar Sigo solo para conversar y no para citas?',
      'Sí. Sigo es una app de descubrimiento y comunicación para adultos; tú decides el tipo de conversación y el ritmo. No estás obligada a aceptar una cita o una llamada.',
    ],
  }),

  cityPage({
    topic: 'women-ve-valencia',
    slug: 'valencia-venezuela-mujeres',
    city: 'Valencia',
    areas: 'Naguanagua, San Diego y Prebo',
    title: 'Chat seguro para mujeres en Valencia — Sigo',
    description:
      'Conversaciones privadas con adultos de Valencia, Venezuela. Sin feed público, con bloqueo, reporte y videollamada solo si ambas personas quieren.',
    h1: 'Conversar en Valencia sin presión.',
    intro:
      'Valencia de Venezuela tiene un ritmo de cafés y reuniones tranquilas, y Sigo está pensado para eso: una conversación privada, sin vitrina pública ni contador de seguidores. Tú eliges a quién respondes y cuándo una llamada te apetece.',
    scene:
      'En Naguanagua, San Diego o Prebo, la charla suele empezar por un café o un plan de fin de semana. Sigo te muestra perfiles cercanos con información suficiente para escribir algo real, no para competir por atención. Si alguien no encaja, puedes pasar al siguiente sin dejar un rastro público.',
    privacy:
      'La app no revela tu dirección ni tus coordenadas. La ubicación es opcional y el descubrimiento cercano redondea la distancia. Puedes configurar tu visibilidad y bloquear a cualquier persona; el bloqueo detiene los mensajes y el reporte llega al equipo de moderación.',
    first:
      'Un mensaje sencillo sobre un café, una película o un plan cerca de ti suele abrir mejor la conversación que una pregunta genérica. Comparte solo lo que te apetezca y no sientas la obligación de responder al instante. La conversación también puede terminar cuando tú quieras.',
    faq: [
      '¿La videollamada es obligatoria?',
      'No. La llamada se inicia desde el chat y solo si ambas personas están de acuerdo. Si prefieres seguir escribiendo, eso también es una conversación completa.',
    ],
  }),

  // ------------------------------------------------------------------ Colombia
  cityPage({
    topic: 'women-co-bogota',
    slug: 'bogota-mujeres',
    city: 'Bogotá',
    areas: 'Chapinero, Usaquén y La Candelaria',
    title: 'Chat seguro para mujeres en Bogotá — Sigo',
    description:
      'Conoce adultos en Bogotá con chat privado, sin feed público ni seguidores. Distancia aproximada, bloqueo inmediato y llamadas solo con consentimiento.',
    h1: 'Conversar en Bogotá con calma y control.',
    intro:
      'Bogotá es una ciudad de café, museos y planes que se cruzan entre localidades. Sigo te permite conocer adultos de tu zona sin exponer tu vida en un muro público. Los mensajes son privados y puedes decidir quién sigue en la conversación.',
    scene:
      'De Chapinero a Usaquén o La Candelaria, la conversación aparece entre un café y la lluvia. Sigo no tiene una vitrina pública ni un ranking de popularidad: entras, miras perfiles cercanos y escribes cuando quieres. Si un plan no te convence, no hace falta explicar nada.',
    privacy:
      'La ubicación es opcional y la distancia se muestra de forma aproximada. Tu dirección, tu transporte o tu horario no son datos que la app publique. Si alguien pregunta demasiado pronto por tu rutina, puedes no responder, bloquear o reportar. La decisión es tuya.',
    first:
      'Un buen primer mensaje en Bogotá puede hablar de un café en Chapinero, una exposición o un plan de fin de semana. No compartas tu dirección ni tu hora exacta de salida en los primeros mensajes. Si decides ver a alguien, elige un lugar público y cuéntaselo a una persona de confianza.',
    faq: [
      '¿Qué hago si alguien insiste en verme?',
      'No tienes que aceptar. Puedes dejar de responder, bloquear o reportar el perfil. Si decides quedar, hazlo en un lugar público y comparte el plan con alguien de confianza.',
    ],
  }),

  cityPage({
    topic: 'women-co-medellin',
    slug: 'medellin-mujeres',
    city: 'Medellín',
    areas: 'El Poblado, Laureles y Envigado',
    title: 'Chat seguro para mujeres en Medellín — Sigo',
    description:
      'Chat privado con adultos de Medellín, sin feed público. Tú marcas el ritmo, bloqueas cuando quieras y decides si una llamada o un plan tiene sentido.',
    h1: 'Conversar en Medellín a tu manera.',
    intro:
      'Medellín invita a conversar entre parques, cafés y planes al aire libre. Sigo mantiene esa conversación en privado: sin muro público, sin seguidores y sin presión para pasar a una llamada o a una cita.',
    scene:
      'En El Poblado, Laureles o Envigado, la charla suele nacer de un plan sencillo: un café, una caminata o un parque. Sigo te da contexto del perfil —intereses, distancia aproximada— para que escribas algo con sentido. No hay una audiencia mirando lo que haces.',
    privacy:
      'La app no muestra tu dirección ni tu posición exacta. El descubrimiento cercano usa distancia redondeada y puedes desactivar la ubicación. Además, puedes limitar quién te escribe y bloquear a alguien sin que la otra persona reciba una notificación.',
    first:
      'Empieza por algo que puedas compartir sin exponerte: una película, un café, un plan de domingo. Pregunta sin interrogar y no sientas prisa por responder. Si la conversación se vuelve incómoda, tienes herramientas para cortarla.',
    faq: [
      '¿Sigo tiene un feed público?',
      'No. Sigo no tiene un muro público donde tus mensajes queden expuestos; las conversaciones son privadas. Puedes conocer perfiles cercanos sin publicar nada.',
    ],
  }),

  cityPage({
    topic: 'women-co-cali',
    slug: 'cali-mujeres',
    city: 'Cali',
    areas: 'Granada, San Antonio y El Peñón',
    title: 'Chat seguro para mujeres en Cali — Sigo',
    description:
      'Conversaciones privadas con adultos de Cali, sin feed público. Bloqueo, reporte, traducción y llamadas solo cuando ambas personas quieren.',
    h1: 'Conversar en Cali sin exposición.',
    intro:
      'Cali tiene salsa, comida callejera y conversaciones que se animan rápido. Sigo te permite conocer adultos de tu zona en un espacio privado, con la opción de bajar el ritmo, bloquear o retirarte cuando quieras.',
    scene:
      'En Granada, San Antonio o El Peñón, la charla puede empezar por música, un café o un plato típico. Sigo no convierte tu perfil en un escaparate público: los mensajes se quedan en la conversación y no hay un contador de seguidores que alimentar.',
    privacy:
      'Tu ubicación exacta no se comparte. El descubrimiento cercano usa una distancia aproximada y puedes desactivar la ubicación. Si alguien te hace sentir incómoda, el bloqueo corta la conversación y el reporte llega al equipo de moderación.',
    first:
      'Un mensaje sobre salsa, comida o un plan de fin de semana puede funcionar mejor que un simple "hola". No compartas tu dirección ni tu rutina en los primeros mensajes. Si decides quedar, elige un lugar público y avisa a alguien de confianza.',
    faq: [
      '¿Puedo bloquear a alguien sin que se entere?',
      'Sí. El bloqueo impide que esa persona te siga escribiendo y no se le notifica tu decisión. También puedes reportar el perfil si hubo acoso o contenido inapropiado.',
    ],
  }),

  cityPage({
    topic: 'women-co-barranquilla',
    slug: 'barranquilla-mujeres',
    city: 'Barranquilla',
    areas: 'El Prado, Alto Prado y Buenavista',
    title: 'Chat seguro para mujeres en Barranquilla — Sigo',
    description:
      'Conoce adultos en Barranquilla con chat privado y distancia aproximada. Sin feed público, con bloqueo inmediato y llamadas por consentimiento. 18+.',
    h1: 'Conversar en Barranquilla sin perder el control.',
    intro:
      'En Barranquilla la conversación suele ser cálida y directa, pero la calidez no es una obligación. Sigo te deja elegir con quién hablar, cuánto compartir y cuándo una llamada o un plan tiene sentido.',
    scene:
      'Entre El Prado, Alto Prado y Buenavista, la charla aparece con un café, comida o planes de fin de semana. Sigo mantiene los mensajes en privado y no te obliga a publicar nada para que te escriban. Tú decides si respondes y a qué ritmo.',
    privacy:
      'La distancia que muestra la app es aproximada, no una dirección. Puedes usar Sigo sin ubicación, cambiar la configuración cuando quieras y bloquear a alguien en cualquier momento. El reporte se envía a moderación sin exponer tu identidad a la otra persona.',
    first:
      'Prueba con un tema local: comida, música o un plan cerca del río. Evita compartir tu dirección o tus horarios en los primeros mensajes. Si la conversación no te hace sentir cómoda, puedes cerrarla sin dar explicaciones.',
    faq: [
      '¿Necesito compartir mi ubicación para usar Sigo?',
      'No. La ubicación es opcional. Sin ella puedes usar el chat y otras funciones; el descubrimiento cercano mejora con la ubicación, pero no es obligatorio.',
    ],
  }),
];
