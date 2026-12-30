// Country-specific editorial landing pages for gay and lesbian adults in the
// countries where those communities are most visible and welcoming online.
// Each page is hand-written in the country's language with its own angle,
// sections, quick facts, FAQs and (on some pages) a checklist or step list, so
// no two pages read like a template. Pages link to the matching identity hub,
// the gay/lesbian country identity pages, the worldwide guides, features,
// download and the legal safety pages. Copy stays honest about the product:
// 18+ private chat, no orientation filter, an optional feed, written-message
// translation only, consent-only calls and approximate distance.
import { IDENTITY_COPY } from './identity-copy.mjs';
import { getLanguage } from './languages/index.mjs';
import { COUNTRIES } from './countries.mjs';
import { identityGuideMeta, identityGuidePath } from './landings-identity-guides.mjs';
import { IDENTITY_COUNTRY_GUIDES_B } from './identity-country-guides-data-b.mjs';

const UPDATED = '2026-12-18';

const PAGES = [
  ...IDENTITY_COUNTRY_GUIDES_B,
  {
    language: 'es',
    topic: 'gayLesbianSpain',
    countryKey: 'es-espana',
    slug: 'chat-gay-lesbico-espana',
    meta: {
      title: 'Chat gay y lésbico en España: tertulia y amistad real',
      description:
        'Conecta con adultos gay y lesbianas en España en Sigo: chats privados 18+, traducción de mensajes escritos, sin filtro de orientación y con bloqueo fácil. Descarga gratis.',
    },
    h1: 'Sobremesa, calle y conversación: amistad gay y lésbica en España.',
    intro:
      'En España la amistad suele empezar alrededor de una mesa, con una caña o un café y una sobremesa que se alarga. Sigo lleva esa calma al móvil: un espacio privado para adultos gay y lesbianas que quieren charlar sin prisa, conocer a alguien de otra ciudad o simplemente sentirse escuchados.',
    facts: [
      'Chats privados solo para adultos de 18+',
      'Traducción de mensajes escritos dentro del chat',
      'Sin muro público ni contador de seguidores',
      'Distancia aproximada y bloqueo cuando quieras',
    ],
    sections: [
      [
        'De la terraza a la primera charla',
        'Una conversación buena no empieza con una frase perfecta, sino con curiosidad real. En tu perfil puedes contar quién eres con tus propias palabras, sin etiquetas obligatorias. Si te apetece hablar de música, de tu barrio o de una serie, dilo: quien te lea tendrá una puerta fácil para responder.',
      ],
      [
        'Madrid, Barcelona, Valencia… y el resto del mapa',
        'Cada ciudad tiene su ritmo: Madrid se mueve tarde, Barcelona comparte playa y barrio, Valencia vive en la calle y en las Fallas, y en ciudades más pequeñas la discreción también cuenta. Sigo no muestra tu dirección exacta; solo una distancia aproximada si activas la ubicación, así que tú decides cuánto quieres acercarte.',
      ],
      [
        'Hablar con gente de otros países',
        'Desde España puedes conversar con adultos de Latinoamérica o de cualquier parte del mundo. Los mensajes escritos se pueden traducir dentro del chat mientras el original sigue visible. El audio de las llamadas y las notas de voz no se traduce automáticamente, así que para entenderse con otro idioma conviene escribir.',
      ],
      [
        'Cuidar la conversación',
        'El matrimonio entre personas del mismo sexo es legal en España desde 2005, pero el respeto en cada chat se construye día a día. En Sigo el feed es opcional público donde otros lean tus mensajes: la conversación es entre tú y la otra persona. Si algo no encaja, bloquea y sigue; las videollamadas solo empiezan cuando ambas partes aceptan.',
      ],
    ],
    stepsTitle: 'Tu primera conversación, en tres pasos',
    steps: [
      [
        'Empieza por un detalle',
        'Menciona algo concreto del perfil de la otra persona en lugar de un simple “hola”.',
      ],
      [
        'Pregunta y escucha',
        'Haz una pregunta abierta y deja espacio para que la respuesta llegue sin presión.',
      ],
      [
        'Marca tu ritmo',
        'Di lo que te apetece compartir y lo que prefieres dejar para más adelante.',
      ],
    ],
    faqs: [
      ['¿Sigo sirve para conocer gente gay y lesbiana en España?', 'Sí. Es una app de chat privado para adultos 18+ de todas las identidades. Esta página está pensada para personas gay y lesbianas que buscan conversación; tú eliges con quién hablas.'],
      ['¿Sigo me empareja según mi orientación?', 'No. Sigo no tiene filtro de orientación y el feed es opcional. Puedes indicar tu género (mujer, hombre, otro o sin especificar) y describirte en tu perfil con tus palabras, pero la conversación la eliges tú.'],
      ['¿Puedo hablar con personas de Latinoamérica?', 'Sí. Puedes escribir a adultos de otros países y usar la traducción de mensajes escritos dentro del chat. La distancia, si está activada, es solo aproximada.'],
      ['¿Se muestra mi ubicación exacta?', 'No. La ubicación es opcional y la búsqueda cercana usa una distancia aproximada. Puedes desactivarla cuando quieras.'],
    ],
    linksTitle: 'Sigue explorando',
    countryLabel: 'España en Sigo',
  },
  {
    language: 'es',
    topic: 'gayLesbianMexico',
    countryKey: 'es-mexico',
    slug: 'amistad-gay-lesbica-mexico',
    meta: {
      title: 'Amistad gay y lésbica en México: charla, ciudad y confianza',
      description:
        'Chat gay y lésbico en México en Sigo: conversaciones privadas 18+, mensajes traducidos, sin filtro de orientación y con herramientas de bloqueo. Descarga gratis.',
    },
    h1: 'Confianza, buena charla y amistad gay y lésbica en México.',
    intro:
      'Entre el trabajo, la familia y las distancias largas, encontrar un espacio tranquilo para conversar vale mucho. Sigo es una app de chat privado para adultos gay y lesbianas en México que quieren conocer gente sin vitrinas ni prisas: entras, escribes y ves si la conversación fluye.',
    facts: [
      'Conversaciones privadas entre adultos 18+',
      'Traducción de mensajes escritos en el chat',
      'El feed es opcional y sin seguidores a la vista',
      'Bloqueo y reporte disponibles en todo momento',
    ],
    sections: [
      [
        'El “ambiente” también es conversación',
        'En México, el ambiente se vive en ciudades enormes y también en ciudades medianas donde todos se conocen. Aquí no tienes que presentarte con una etiqueta: escribe en tu perfil lo que quieras contar y deja que la otra persona descubra cómo te expresas. Un chiste, una recomendación de música o una pregunta sencilla pueden abrir una buena amistad.',
      ],
      [
        'Privacidad cuando la familia está cerca',
        'Sabemos que muchas personas prefieren mantener su vida privada lejos de miradas familiares o del trabajo. Por eso Sigo no tiene un muro público ni una lista de seguidores: lo que escribes se queda en el chat privado. Puedes usar un nombre o apodo y compartir solo lo que te sienta cómodo, cuando te sienta cómodo.',
      ],
      [
        'De CDMX a Guadalajara, Monterrey y más allá',
        'El país es enorme y las distancias entre estados se sienten. Sigo te deja conversar con adultos de otras ciudades sin exponer tu ubicación exacta: si activas la ubicación, solo se muestra una distancia aproximada. Puedes empezar con alguien de tu ciudad o de otra parte de México y descubrir acentos, comidas y planes distintos.',
      ],
      [
        'Hablar sin prisa y con respeto',
        'No todas las conversaciones tienen que ser intensas desde el primer mensaje. Pregunta si la otra persona prefiere escribir en español o en otro idioma, respeta sus tiempos y no insistas si no responde. Las llamadas de voz o video solo se inician cuando ambas partes aceptan; si algo te incomoda, bloquea y reporta.',
      ],
    ],
    checklistTitle: 'Antes de enviar un “hola”',
    checklist: [
      'Lee el perfil con calma y busca algo que de verdad te llame la atención.',
      'Pregunta si prefiere español, inglés u otro idioma antes de asumir.',
      'No pidas datos personales, dirección ni redes sociales al primer mensaje.',
      'Si la conversación no fluye, despídete con amabilidad y sigue.',
      'Recuerda que detrás de la pantalla hay una persona con sus propios límites.',
    ],
    faqs: [
      ['¿Es gratis usar Sigo en México?', 'Descargar la app y enviar mensajes es gratis. Las monedas para regalos virtuales y extras son opcionales y se compran a través de la App Store o Google Play; también existe una suscripción VIP donde está disponible.'],
      ['¿Sigo filtra por orientación?', 'No. No hay filtro de orientación y el feed es opcional. El campo de género es opcional (mujer, hombre, otro o sin especificar) y puedes describirte en tu perfil con tus propias palabras.'],
      ['¿Mi ubicación exacta aparece en el perfil?', 'No. La ubicación es opcional y la búsqueda cercana muestra solo una distancia aproximada. Puedes desactivarla en cualquier momento.'],
      ['¿Qué pasa si alguien me incomoda?', 'Puedes bloquear a esa persona y reportarla a nuestro equipo de moderación. La conversación termina cuando tú lo decides y no tienes que dar explicaciones.'],
    ],
    linksTitle: 'También te puede interesar',
    countryLabel: 'México en Sigo',
  },
  {
    language: 'pt',
    topic: 'gayLesbianBrazil',
    countryKey: 'pt-brasil',
    slug: 'chat-gay-lesbico-brasil',
    meta: {
      title: 'Chat gay e lésbico no Brasil: amizade, rolê e conversa',
      description:
        'Conversa gay e lésbica no Brasil com o Sigo: chat privado 18+, tradução das mensagens escritas, sem filtro de orientação e com bloqueio fácil. Baixe grátis.',
    },
    h1: 'Do primeiro “oi” ao rolê: amizade gay e lésbica no Brasil.',
    intro:
      'Conversa boa no Brasil tem jeito próprio: começa leve, mistura assunto sério e brincadeira e às vezes vira amizade para a vida inteira. O Sigo é um app de chat privado para adultos gay e lésbicos que querem conhecer gente de todo o país sem expor a própria vida em um feed público.',
    facts: [
      'Chats privados para maiores de 18 anos',
      'Tradução de mensagens escritas dentro do chat',
      'Feed opcional e sem contagem de seguidores',
      'Localização aproximada e bloqueio disponíveis',
    ],
    sections: [
      [
        'Café, praça e conversa sem pressa',
        'Tem gente que está sempre rodeada de amigos e tem gente que prefere discrição. No Sigo as duas coisas cabem: você escreve no perfil só o que quiser contar e escolhe com quem continua a conversa. Um “oi, tudo bem?” funciona melhor quando vem acompanhado de algo verdadeiro sobre o perfil da outra pessoa.',
      ],
      [
        'De São Paulo ao Rio, do Nordeste ao Sul',
        'O Brasil é continental e as distâncias entre estados são reais. Se você ativar a localização, o app mostra apenas uma distância aproximada, nunca seu endereço. Dá para conversar com adultos da mesma cidade para combinar um rolê ou com gente de outro estado para trocar histórias, músicas e receitas.',
      ],
      [
        'Privacidade para conversar do seu jeito',
        'Não existe um mural público onde outras pessoas leiam suas mensagens ou contem seus seguidores. A conversa fica entre você e a outra pessoa. Se um assunto não faz sentido para você, encerre sem explicar e bloqueie se precisar; a outra pessoa não recebe um aviso público de que foi bloqueada.',
      ],
      [
        'Câmera e voz só quando fizer sentido',
        'As chamadas de vídeo ou voz só começam quando as duas pessoas concordam. Se você fala outro idioma ou quer conversar com alguém de fora do Brasil, use as mensagens escritas: elas podem ser traduzidas no chat enquanto o texto original continua visível. Áudio de chamadas e mensagens de voz não são traduzidos automaticamente.',
      ],
    ],
    checklistTitle: 'Um combinado antes do primeiro “oi”',
    checklist: [
      'Leia o perfil inteiro antes de responder; contexto evita mal-entendidos.',
      'Pergunte se a pessoa prefere conversar em português ou em outro idioma.',
      'Não peça endereço, telefone ou redes sociais logo de cara.',
      'Combine o ritmo: ninguém é obrigado a responder na hora.',
      'Use bloquear e reportar sempre que a conversa deixar de ser respeitosa.',
    ],
    faqs: [
      ['O Sigo serve para conhecer gente gay e lésbica no Brasil?', 'Sim. É um app de chat privado para adultos 18+ de todas as identidades. Esta página é para pessoas gay e lésbicas que buscam amizade e conversa; você escolhe com quem fala.'],
      ['O Sigo tem filtro de orientação?', 'Não. Não existe filtro de orientação nem feed público. O campo de gênero é opcional (mulher, homem, outro ou sem especificação) e você pode se descrever com as próprias palavras no perfil.'],
      ['As mensagens podem ser traduzidas?', 'Sim, as mensagens escritas podem ser traduzidas dentro do chat, mantendo o original visível. O áudio de chamadas e mensagens de voz não é traduzido automaticamente.'],
      ['Minha localização exata aparece?', 'Não. A localização é opcional e a descoberta por perto usa apenas uma distância aproximada. Você pode desativá-la quando quiser.'],
    ],
    linksTitle: 'Explore mais',
    countryLabel: 'Brasil no Sigo',
  },
  {
    language: 'pt',
    topic: 'gayLesbianPortugal',
    countryKey: 'pt-portugal',
    slug: 'chat-gay-lesbico-portugal',
    meta: {
      title: 'Chat gay e lésbico em Portugal: Lisboa, Porto e conversa',
      description:
        'Amizade gay e lésbica em Portugal no Sigo: chats privados para adultos 18+, tradução de mensagens escritas e com feed opcional. Baixe o app gratuitamente.',
    },
    h1: 'Conversa à mesa do café: amizade gay e lésbica em Portugal.',
    intro:
      'Em Portugal, muita amizade nasce à volta de uma bica, de um pastel de nata e de uma conversa que se estende pela manhã. O Sigo junta esse hábito ao digital: um chat privado para adultos gay e lésbicos que querem trocar ideias com gente de Lisboa, do Porto, do Algarve ou de qualquer parte do mundo.',
    facts: [
      'Conversas privadas entre adultos 18+',
      'Mensagens escritas com tradução no chat',
      'O feed é opcional e não há número de seguidores',
      'Distância aproximada, nunca o teu endereço',
    ],
    sections: [
      [
        'Uma bica e uma boa conversa',
        'Há quem goste de falar de futebol, quem prefira cinema português ou quem queira só desabafar sobre o dia. No teu perfil podes contar aquilo que te define sem obrigação de rótulos. A primeira mensagem pode ser simples: uma pergunta sobre uma música, um filme ou uma cidade que a outra pessoa mencionou.',
      ],
      [
        'Lisboa, Porto e o país inteiro',
        'Portugal é pequeno no mapa, mas cada região tem o seu ritmo: Lisboa mais cosmopolita, o Porto mais direto, o Algarve mais sazonal e o interior mais tranquilo. No Sigo, se ativares a localização, vês apenas uma distância aproximada. Podes conversar com alguém perto para tomar um café ou com alguém longe para trocar histórias.',
      ],
      [
        'Entre Portugal e o Brasil',
        'A língua é a mesma, mas as expressões mudam e isso até dá conversa. Se te apetecer falar com alguém de outro idioma, as mensagens escritas podem ser traduzidas dentro do chat enquanto o original fica visível. O áudio de chamadas e as notas de voz não são traduzidos automaticamente.',
      ],
      [
        'Respeito e privacidade em primeiro lugar',
        'O casamento entre pessoas do mesmo sexo é legal em Portugal desde 2010, mas cada conversa merece cuidado. Não existe feed público onde outras pessoas leiam as tuas mensagens; a conversa é privada. As chamadas só começam quando ambas as pessoas aceitam e podes bloquear ou reportar sempre que algo não te deixar confortável.',
      ],
    ],
    stepsTitle: 'Da apresentação ao segundo café',
    steps: [
      [
        'Começa pelo que está no perfil',
        'Responde a um detalhe concreto e mostra que leste com atenção.',
      ],
      [
        'Faz uma pergunta aberta',
        'Deixa espaço para a outra pessoa escolher o quanto quer contar.',
      ],
      [
        'Propõe um ritmo',
        'Se a conversa correr bem, diz quando costumas estar online para não deixar a conversa morrer.',
      ],
    ],
    faqs: [
      ['O Sigo é para adultos gay e lésbicos em Portugal?', 'Sim. É um app de chat privado para adultos 18+ de todas as identidades. Esta página fala para pessoas gay e lésbicas que procuram conversa e amizade; a escolha de com quem falar é sempre tua.'],
      ['Existe filtro de orientação no Sigo?', 'Não. Não há filtro de orientação nem feed público. O género é opcional (mulher, homem, outro ou não especificado) e podes descrever-te no perfil com as tuas palavras.'],
      ['Posso conversar com pessoas do Brasil ou de outros países?', 'Sim. Podes falar com adultos de outros países e usar a tradução de mensagens escritas no chat. A localização, quando ativa, mostra apenas uma distância aproximada.'],
      ['As chamadas de vídeo são obrigatórias?', 'Não. As chamadas de voz ou vídeo só começam quando ambas as pessoas concordam. Podes recusar sempre que quiseres.'],
    ],
    linksTitle: 'Descobre mais',
    countryLabel: 'Portugal no Sigo',
  },
  {
    language: 'fr',
    topic: 'gayLesbianFrance',
    countryKey: 'fr-france',
    slug: 'rencontres-gay-lesbiennes-france',
    meta: {
      title: 'Rencontres gay et lesbiennes en France : discuter sans pression',
      description:
        'Échangez avec des adultes gay et lesbiennes en France sur Sigo : chats privés 18+, traduction des messages écrits, un fil optionnel et blocage facile. Téléchargement gratuit.',
    },
    h1: 'Discuter vraiment : amitiés gay et lesbiennes en France.',
    intro:
      'En France, on refait le monde autour d’un café ou d’une terrasse, souvent sans se presser. Sigo apporte cette même atmosphère sur le téléphone : un chat privé pour les adultes gay et lesbiennes qui ont envie de rencontrer quelqu’un de Paris, de Toulouse, de Montpellier ou d’ailleurs, sans se sentir sur une scène.',
    facts: [
      'Chats privés réservés aux adultes de 18 ans et plus',
      'Traduction des messages écrits dans le chat',
      'Aucun fil public, aucun compteur d’abonnés',
      'Distance approximative et blocage à tout moment',
    ],
    sections: [
      [
        'La terrasse, le café, la conversation',
        'Une bonne discussion commence souvent par une remarque simple : un film, une ville, une chanson. Sur ton profil, tu peux te présenter avec tes mots, sans avoir à cocher une case obligatoire. L’autre personne lit qui tu es à ton rythme et décide de répondre, tout simplement.',
      ],
      [
        'Paris, Toulouse, Montpellier, Nantes…',
        'Chaque ville a sa façon de vivre : Paris court, Montpellier profite du soleil, Toulouse aime les longues soirées, Nantes regarde vers l’Atlantique. Sigo ne montre jamais ton adresse exacte ; si tu actives la localisation, seule une distance approximative s’affiche. Tu peux parler à quelqu’un de ta ville ou de l’autre bout de la France.',
      ],
      [
        'Entre francophones et autres langues',
        'Tu peux converser avec des adultes d’autres pays, francophones ou non. Les messages écrits peuvent être traduits dans le chat pendant que l’original reste visible. En revanche, le son des appels et des messages vocaux n’est pas traduit automatiquement : pour les échanges multilingues, mieux vaut écrire.',
      ],
      [
        'Dire non, bloquer, recommencer',
        'Le mariage pour tous est légal en France depuis 2013, mais le respect se joue à chaque message. Sigo a un fil optionnel où d’autres liraient tes échanges : la conversation reste entre toi et ton interlocuteur. Les appels vidéo ou vocaux ne démarrent que si les deux personnes sont d’accord, et tu peux bloquer ou signaler une personne sans avoir à te justifier.',
      ],
    ],
    checklistTitle: 'Avant d’écrire « salut »',
    checklist: [
      'Lis le profil en entier et relève un détail qui t’intéresse vraiment.',
      'Demande simplement si la personne préfère le français ou une autre langue.',
      'Ne réclame ni adresse, ni numéro, ni réseaux sociaux dès le premier message.',
      'Respecte les délais de réponse : personne n’est obligé d’être disponible tout de suite.',
      'Si la discussion te met mal à l’aise, bloque et signale sans hésiter.',
    ],
    faqs: [
      ['Sigo permet-il de rencontrer des adultes gay et lesbiennes en France ?', 'Oui. C’est une application de chat privé pour adultes 18+ de toutes les identités. Cette page s’adresse aux personnes gay et lesbiennes qui cherchent à discuter ; tu choisis avec qui tu parles.'],
      ['Y a-t-il un filtre par orientation ?', 'Non. Sigo n’a ni filtre d’orientation ni fil public. Le champ de genre est facultatif (femme, homme, autre ou non précisé) et tu peux te décrire librement dans ton profil.'],
      ['Puis-je échanger avec des personnes d’autres pays ?', 'Oui. Tu peux parler à des adultes d’autres pays et traduire les messages écrits dans le chat. La localisation, si elle est activée, n’affiche qu’une distance approximative.'],
      ['Mon adresse exacte est-elle visible ?', 'Non. La localisation est optionnelle et la découverte à proximité n’utilise qu’une distance approximative. Tu peux la désactiver à tout moment.'],
    ],
    linksTitle: 'Aller plus loin',
    countryLabel: 'La France sur Sigo',
  },
  {
    language: 'de',
    topic: 'gayLesbianGermany',
    countryKey: 'de-deutschland',
    slug: 'gay-lesben-chat-deutschland',
    meta: {
      title: 'Gay- und Lesben-Chat in Deutschland: von Berlin bis Köln',
      description:
        'Gay- und Lesben-Chat in Deutschland auf Sigo: private 18+-Chats, Übersetzung geschriebener Nachrichten, Feed ist optional und leichtes Blockieren. Kostenlos.',
    },
    h1: 'Vom Kiez bis zur Kleinstadt: gay-lesbische Gespräche in Deutschland.',
    intro:
      'Ob beim CSD in Köln, im Café in Leipzig oder an einem ruhigen Abend in einer Kleinstadt: Gute Gespräche brauchen keinen großen Auftritt. Sigo ist ein privater Chat für Erwachsene ab 18, die als gay oder lesbische Erwachsene neue Menschen kennenlernen wollen, ohne sich auf einer öffentlichen Bühne zu präsentieren.',
    facts: [
      'Private Chats nur für Erwachsene ab 18',
      'Übersetzung geschriebener Nachrichten im Chat',
      'Feed ist optional, keine Follower-Zahlen',
      'Ungefähre Entfernung und jederzeit blockieren',
    ],
    sections: [
      [
        'CSD, Café und Alltag',
        'In Deutschland ist die queere Szene sichtbar, aber nicht jede Person will überall auffallen. Auf deinem Profil beschreibst du selbst, was du teilen möchtest und was nicht. Ob du über deinen Lieblingsverein, eine Serie oder den letzten Urlaub schreibst: Ein konkretes Detail macht die erste Nachricht leichter als ein pauschales „Hi“.',
      ],
      [
        'Berlin, Köln, Hamburg, Leipzig und das Umland',
        'Jede Stadt hat ihren eigenen Ton: Berlin ist schnell und offen, Köln feiert groß, Hamburg ist hanseatisch trocken, Leipzig entspannt. Sigo zeigt niemals deine genaue Adresse; wenn du den Standort aktivierst, siehst du nur eine ungefähre Entfernung. So kannst du jemanden aus deiner Nähe oder aus einer anderen Region kennenlernen.',
      ],
      [
        'Deutsch, Englisch oder eine andere Sprache',
        'Du kannst mit Erwachsenen in anderen Ländern schreiben, auch wenn ihr nicht dieselbe Sprache sprecht. Geschriebene Nachrichten lassen sich im Chat übersetzen, das Original bleibt sichtbar. Tonaufnahmen in Anrufen und Sprachnachrichten werden nicht automatisch übersetzt – für mehrsprachige Gespräche ist Schreiben am zuverlässigsten.',
      ],
      [
        'Grenzen respektieren, Nähe selbst bestimmen',
        'Die Ehe für alle ist in Deutschland seit 2017 möglich, doch Respekt entsteht in jedem einzelnen Chat. Es gibt einen optionalen Feed, in dem andere deine Nachrichten lesen könnten. Anrufe starten nur, wenn beide zustimmen; wenn sich ein Gespräch unangenehm anfühlt, blockiere die Person und melde sie.',
      ],
    ],
    stepsTitle: 'Drei Schritte zum ersten Gespräch',
    steps: [
      [
        'Mit einem Detail beginnen',
        'Greife etwas aus dem Profil auf, statt nur „Hallo“ zu schreiben.',
      ],
      [
        'Offen fragen',
        'Stelle eine Frage, die der anderen Person Raum gibt, selbst zu entscheiden, was sie erzählt.',
      ],
      [
        'Das Tempo klären',
        'Sag, wann du meist online bist, damit ein gutes Gespräch nicht im Nichts versickert.',
      ],
    ],
    faqs: [
      ['Ist Sigo für gay und lesbische Erwachsene in Deutschland gedacht?', 'Ja. Sigo ist ein privater Chat für Erwachsene ab 18 aller Identitäten. Diese Seite richtet sich an gay und lesbische Erwachsene, die Gespräche und Freundschaft suchen; mit wem du schreibst, entscheidest du selbst.'],
      ['Gibt es einen Orientierungsfilter?', 'Nein. Sigo hat keinen Orientierungsfilter und einen optionalen Feed. Das Geschlecht ist optional (Frau, Mann, anderes oder nicht angegeben) und im Profil kannst du dich mit eigenen Worten beschreiben.'],
      ['Kann ich auch mit Menschen in anderen Ländern schreiben?', 'Ja. Du kannst mit Erwachsenen aus anderen Ländern chatten und geschriebene Nachrichten im Chat übersetzen lassen. Der Standort, falls aktiviert, zeigt nur eine ungefähre Entfernung.'],
      ['Sind Videoanrufe Pflicht?', 'Nein. Sprach- oder Videoanrufe starten nur, wenn beide Personen zustimmen. Du kannst jederzeit ablehnen.'],
    ],
    linksTitle: 'Mehr entdecken',
    countryLabel: 'Deutschland auf Sigo',
  },
  {
    language: 'en',
    topic: 'gayLesbianUsa',
    countryKey: 'en-united-states',
    slug: 'gay-lesbian-chat-usa',
    meta: {
      title: 'Gay & lesbian chat across the USA — coast to coast | Sigo',
      description:
        'Meet gay and lesbian adults across the USA on Sigo: private 18+ chats, in-chat translation for written messages, block tools and consent-only calls.',
    },
    h1: 'From big-city scenes to small towns: gay and lesbian chat across the USA.',
    intro:
      'The United States is huge, and so is the distance between one person’s everyday life and the next. Sigo gives gay and lesbian adults a private place to talk across that distance — a quiet one-to-one chat where you can be open about who you are, take your time and see where a conversation goes.',
    facts: [
      'Private 18+ chats, posting optional',
      'Written-message translation inside the chat',
      'Approximate distance only, never your address',
      'Block and report whenever you want',
    ],
    sections: [
      [
        'Two coasts, many time zones',
        'A conversation in New York can overlap with someone’s evening in California, and a message sent before bed might be answered at breakfast. Sigo does not rush you into a live call or a public thread: you write when you want, read when you can and keep the pace that suits both of you. If you turn on location, you only see an approximate distance.',
      ],
      [
        'New York, Los Angeles, Atlanta, Austin and beyond',
        'Big cities have loud, busy scenes; smaller towns can feel quieter and more careful. Both are welcome here. You can describe yourself in your own words, mention what you are looking for in a friend and decide how much to share. Nobody sees a follower count or a public timeline of your chats.',
      ],
      [
        'Private by default',
        'Your messages stay between you and the person you are writing to. If someone pressures you for photos, personal details or a call, you can say no, end the chat, block them and report them. Video and voice calls only start when both people agree, and you can keep the camera off.',
      ],
      [
        'Different languages, one conversation',
        'You can talk with adults in other countries or with someone who speaks a different first language. Written messages can be translated in-chat while the original stays visible. Spoken audio in calls and voice notes is not auto-translated, so written messages are the best fit for language practice.',
      ],
      [
        'A calmer way to make a friend',
        'Try opening with something specific from the other person’s profile — a hobby, a city, a show — rather than a copy-pasted line. Ask open questions, respect slow replies and remember that a good friendship does not need to be rushed. Harassment and pressure have no place on Sigo.',
      ],
    ],
    checklistTitle: 'Before you send your first hello',
    checklist: [
      'Read the whole profile and pick one real detail to respond to.',
      'Ask whether they prefer English or another language.',
      'Do not request an address, phone number or social handles in the first message.',
      'Keep location off if you do not want approximate distance shown.',
      'Use block and report if anything feels off; you do not owe an explanation.',
    ],
    faqs: [
      ['Is Sigo for gay and lesbian adults in the USA?', 'Yes. Sigo is a private chat app for adults 18+ of all identities. This page is for gay and lesbian adults looking for conversation and friendship; you choose who you message.'],
      ['Does Sigo match people by orientation?', 'No. Sigo has no orientation filter, and the feed is optional. There is an optional gender field (woman, man, other or not specified) and profile text where you describe yourself in your own words, but you choose who to talk to.'],
      ['Can I chat with people outside the USA?', 'Yes. You can write to adults in other countries and use in-chat translation for written messages while the original stays visible. Spoken audio in calls and voice notes is not auto-translated.'],
      ['Is my exact location shown?', 'No. Location is optional and nearby discovery uses an approximate distance only. You can turn location off at any time.'],
    ],
    linksTitle: 'Keep exploring',
    countryLabel: 'United States on Sigo',
  },
  {
    language: 'en',
    topic: 'gayLesbianUk',
    countryKey: 'en-united-kingdom',
    slug: 'gay-lesbian-chat-uk',
    meta: {
      title: 'Gay & lesbian chat in the UK — London to Glasgow | Sigo',
      description:
        'Chat with gay and lesbian adults across the UK on Sigo: private 18+ conversations, written-message translation, easy block tools. Free download.',
    },
    h1: 'From Brighton to Glasgow: gay and lesbian chat across the UK.',
    intro:
      'A proper conversation over a cup of tea, a walk by the seafront or a late train home — that is how a lot of UK friendships begin. Sigo brings that easy pace to your phone: a private 18+ chat for gay and lesbian adults who want to meet someone new without performing for a crowd.',
    facts: [
      'Private 18+ chats, no feed you have to post to',
      'Written messages translated in-chat',
      'Approximate distance only, location optional',
      'Consent-only calls and one-tap block',
    ],
    sections: [
      [
        'Pubs, cafés and a proper conversation',
        'British small talk can be brilliantly dry, but it still works best when it is genuine. Mention the record shop, the football team or the seaside town in someone’s profile and see where it goes. You can say as much or as little about your identity as you like; your profile is yours to shape.',
      ],
      [
        'London, Manchester, Brighton, Glasgow, Cardiff',
        'The UK packs very different scenes into a small island. London moves fast, Brighton feels open by the sea, Manchester and Glasgow have their own humour and rhythm, and smaller towns can be quieter. Sigo never shares your exact address; if location is on, it shows only an approximate distance.',
      ],
      [
        'Different accents, different languages',
        'You can chat with adults from elsewhere in Europe and beyond. Written messages can be translated while the original stays visible, which makes slower, clearer conversations easier. Voice notes and spoken audio in calls are not auto-translated, so keep it written if you are practising a language.',
      ],
      [
        'Privacy and respect online',
        'Same-sex marriage has been legal in England, Wales and Scotland since 2014 and in Northern Ireland since 2020, but online respect is still something each of us practises. On Sigo your private chats are never published to a feed. Calls start only with both people’s consent, and you can block or report at any time.',
      ],
    ],
    stepsTitle: 'Three steps to a better first message',
    steps: [
      [
        'Notice something specific',
        'A place, a hobby or an opinion in their profile gives you an easy, honest opener.',
      ],
      [
        'Ask, then listen',
        'One open question is better than five at once; give them room to answer in their own time.',
      ],
      [
        'Set the pace',
        'Say when you are usually around so the chat does not stall after a good start.',
      ],
    ],
    faqs: [
      ['Is Sigo for gay and lesbian adults in the UK?', 'Yes. Sigo is a private 18+ chat app for adults of all identities. This page is for gay and lesbian adults looking for friends and conversation; you decide who you talk to.'],
      ['Is there an orientation filter?', 'No. Sigo has no orientation filter, and the feed is optional. Gender is optional (woman, man, other or not specified) and you can describe yourself in your own words in your profile.'],
      ['Can I message people in other countries?', 'Yes. You can chat with adults abroad and translate written messages in-chat while keeping the original visible. Calls and voice notes are not auto-translated.'],
      ['Who can see my location?', 'Nobody sees an exact address. Location is optional and nearby discovery uses an approximate distance only; you can switch it off whenever you like.'],
    ],
    linksTitle: 'More to explore',
    countryLabel: 'United Kingdom on Sigo',
  },
  {
    language: 'en',
    topic: 'gayLesbianCanada',
    countryKey: 'en-canada',
    slug: 'gay-lesbian-chat-canada',
    meta: {
      title: 'Gay & lesbian chat in Canada — Toronto to Vancouver | Sigo',
      description:
        'Meet gay and lesbian adults across Canada on Sigo: private 18+ chats, in-chat translation for written messages, an optional feed and consent-only calls. Free to download.',
    },
    h1: 'Long distances, warm conversations: gay and lesbian chat in Canada.',
    intro:
      'Canada can feel like a very long country on a winter evening, especially when the people you would like to talk to live a few time zones away. Sigo is a private chat for gay and lesbian adults who want to make a real connection from Toronto to Vancouver, in English, French or another language entirely.',
    facts: [
      'Private chats for adults 18+',
      'An optional feed and no follower counts',
      'Written-message translation in-chat',
      'Approximate distance and consent-only calls',
    ],
    sections: [
      [
        'Toronto, Montréal, Vancouver and everywhere between',
        'Some people love a busy city scene, others prefer a smaller community where everyone knows everyone. Sigo works for both. You can write your profile in English, French or any language you like, and you choose how openly you describe yourself. Location stays optional and only ever shows an approximate distance.',
      ],
      [
        'Winter evenings and long distances',
        'When it is dark by four in the afternoon, a good chat can be the best part of the day. There is no feed you have to keep up with and no streak to maintain — just a private conversation that can move at your own speed. A message sent before work might be waiting when you get home, and that is fine.',
      ],
      [
        'Two official languages, many more',
        'You can practise French with someone in Montréal, write in English with someone in Halifax or talk to adults in other countries altogether. Written messages can be translated inside the chat while the original remains visible. Voice notes and call audio are not auto-translated, so written messages work best for language practice.',
      ],
      [
        'Kind, private, at your pace',
        'Same-sex marriage has been legal across Canada since 2005, but every conversation still deserves care. Sigo never publishes your private messages to a feed. Video or voice calls only begin when both people agree, and if someone makes you uncomfortable you can block and report them without explaining yourself.',
      ],
    ],
    checklistTitle: 'A gentle checklist for your first message',
    checklist: [
      'Read their profile and mention something that genuinely caught your eye.',
      'Ask which language they prefer before switching.',
      'Do not ask for a home address or personal details too soon.',
      'Keep the conversation private; there is no need to share screenshots.',
      'If the energy feels wrong, step away and use block or report.',
    ],
    faqs: [
      ['Is Sigo for gay and lesbian adults in Canada?', 'Yes. It is a private chat app for adults 18+ of all identities. This page is for gay and lesbian adults looking for conversation and friendship; you choose who to message.'],
      ['Does Sigo have an orientation filter?', 'No. Sigo has no orientation filter, and the feed is optional. Gender is optional (woman, man, other or not specified) and your profile text lets you describe yourself in your own words.'],
      ['Can I chat with people outside Canada?', 'Yes. You can talk to adults in other countries and translate written messages in-chat while the original stays visible. Spoken audio in calls and voice notes is not auto-translated.'],
      ['Is my exact location visible?', 'No. Location is optional and nearby discovery uses an approximate distance only. You can turn it off whenever you want.'],
    ],
    linksTitle: 'You might also like',
    countryLabel: 'Canada on Sigo',
  },
  {
    language: 'en',
    topic: 'gayLesbianAustralia',
    countryKey: 'en-australia',
    slug: 'gay-lesbian-chat-australia',
    meta: {
      title: 'Gay & lesbian chat in Australia — Sydney to Perth | Sigo',
      description:
        'Meet gay and lesbian adults across Australia on Sigo: private 18+ chats, translation for written messages, block tools and consent-only calls.',
    },
    h1: 'From Sydney to Perth: easy, honest gay and lesbian chat in Australia.',
    intro:
      'Australia is a big country with a relaxed streak, and sometimes the hardest part of making a friend is finding the right moment to say hello. Sigo is a private 18+ chat for gay and lesbian adults who want a calm space to meet someone from the next suburb or across the Nullarbor — with an optional feed.',
    facts: [
      'Private 18+ chats, an optional profile feed',
      'Written-message translation in-chat',
      'Approximate distance, never an exact address',
      'Consent-only calls, block at any time',
    ],
    sections: [
      [
        'Beaches, city lanes and late-night talks',
        'Maybe you want someone to trade playlist recommendations with, maybe you want to talk about a move to a new city. A good opener on Sigo is simple: mention something you actually liked in the other person’s profile and ask a question. You can be as open or as private about your identity as feels right for you.',
      ],
      [
        'Sydney, Melbourne, Brisbane, Perth',
        'The east coast and the west coast live hours apart, and even neighbouring cities have their own vibe. Sigo shows only an approximate distance if you enable location, so you can chat with someone nearby or on the other side of the continent. No pressure to meet — let the conversation decide.',
      ],
      [
        'Talking across the Pacific and beyond',
        'Because Australia’s time zones overlap with Asia as well as the Americas at different hours, Sigo is a good place to make friends across borders. Written messages can be translated in-chat while the original stays visible. Calls and voice notes are not auto-translated.',
      ],
      [
        'Clear boundaries, friendly vibes',
        'Same-sex marriage has been legal in Australia since 2017, but respect online is something we build message by message. Sigo never publishes your chats for others to browse, video and voice calls need both people’s consent, and you can block or report anyone who crosses a line. Take your time and enjoy the chat.',
      ],
    ],
    stepsTitle: 'Three easy ways to start',
    steps: [
      [
        'Pick one real detail',
        'A city, a hobby or a show in their profile makes a better opener than “hey”.',
      ],
      [
        'Keep it light',
        'A friendly question about their week or their favourite spot beats a heavy pitch.',
      ],
      [
        'Say what you are looking for',
        'Friendship, language practice or company for a chat — being clear saves everyone time.',
      ],
    ],
    faqs: [
      ['Is Sigo for gay and lesbian adults in Australia?', 'Yes. It is a private chat app for adults 18+ of all identities. This page is for gay and lesbian adults looking for friends and conversation; you choose who to talk to.'],
      ['Does Sigo match by orientation?', 'No. There is no orientation filter, and the feed is optional. Gender is optional (woman, man, other or not specified) and you describe yourself in your own words in your profile.'],
      ['Can I chat with people in other countries?', 'Yes. Written messages can be translated in-chat while the original stays visible. Spoken audio in calls and voice notes is not auto-translated.'],
      ['Is my location shared?', 'Never as an exact address. Location is optional and nearby discovery uses only an approximate distance; you can switch it off at any time.'],
    ],
    linksTitle: 'Explore more',
    countryLabel: 'Australia on Sigo',
  },
  {
    language: 'th',
    topic: 'gayLesbianThailand',
    countryKey: 'th-thailand',
    slug: 'chat-gay-lesbian-thailand',
    meta: {
      title: 'แชทเกย์และเลสเบี้ยนในไทย: คุยสบาย ๆ กับเพื่อนใหม่',
      description:
        'คุยกับเกย์และเลสเบี้ยนในไทยบน Sigo แชทส่วนตัวสำหรับผู้ใหญ่ 18+ แปลข้อความที่พิมพ์ได้ ฟีดสาธารณะเลือกได้ และบล็อกได้ง่าย ดาวน์โหลดฟรี',
    },
    h1: 'กรุงเทพฯ เชียงใหม่ ภูเก็ต และทุกที่ในไทย: คุยเกย์และเลสเบี้ยนแบบสบายใจ',
    intro:
      'มิตรภาพที่ดีในไทยมักเริ่มจากคำถามง่าย ๆ “กินข้าวหรือยัง” แล้วค่อย ๆ คุยกันไปเรื่อย ๆ Sigo คือพื้นที่แชทส่วนตัวสำหรับผู้ใหญ่ 18+ ที่เป็นเกย์และเลสเบี้ยน อยากทำความรู้จักคนใหม่ ๆ แบบไม่ต้องรีบ ไม่ต้องแสดงตัวต่อหน้าฝูงชน และเลือกเองว่าจะเล่าอะไรเกี่ยวกับตัวเอง',
    facts: [
      'แชทส่วนตัวสำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป',
      'แปลข้อความที่พิมพ์ได้ภายในแชท',
      'ฟีดสาธารณะเลือกได้และไม่แสดงจำนวนผู้ติดตาม',
      'แสดงเพียงระยะทางโดยประมาณ ไม่บอกที่อยู่',
    ],
    sections: [
      [
        'คุยกันก่อน ไม่ต้องรีบเจอ',
        'ในไทยเรามักจะเกรงใจกัน แต่การคุยออนไลน์ที่ดีเริ่มจากความสบายใจทั้งสองฝ่าย คุณเขียนแนะนำตัวในโปรไฟล์ด้วยคำพูดของตัวเองได้ จะเล่าว่าชอบดูซีรีส์ ร้องเพลง หรือเที่ยวไหนก็ได้ แล้วรอให้อีกฝ่ายตอบตามจังหวะของเขา ไม่มีการกดดันให้ตอบทันที',
      ],
      [
        'กรุงเทพฯ เชียงใหม่ ภูเก็ต และต่างจังหวัด',
        'แต่ละเมืองมีจังหวะต่างกัน กรุงเทพฯ คึกคัก เชียงใหม่สบาย ๆ ภูเก็ตติดทะเล และต่างจังหวัดก็มีกลุ่มเพื่อนของตัวเอง Sigo ไม่แสดงตำแหน่งที่อยู่จริงของคุณ หากเปิดใช้ตำแหน่งจะเห็นเพียงระยะทางโดยประมาณเท่านั้น คุณจึงคุยกับคนใกล้ตัวหรือคนละภาคได้อย่างสบายใจ',
      ],
      [
        'ภาษาไทย ภาษาอังกฤษ หรือภาษาอื่น',
        'ถ้าอีกฝ่ายพูดภาษาอื่นก็ยังคุยกันได้ ข้อความที่พิมพ์สามารถแปลภายในแชทโดยที่ข้อความต้นฉบับยังแสดงอยู่ ส่วนเสียงในการโทรและข้อความเสียงจะไม่ถูกแปลอัตโนมัติ ดังนั้นถ้าอยากฝึกภาษาก็ควรคุยผ่านข้อความเขียน',
      ],
      [
        'ความเป็นส่วนตัวและขอบเขตของตัวเอง',
        'กฎหมายสมรสเท่าเทียมมีผลบังคับใช้ในไทยตั้งแต่เดือนมกราคม 2025 แต่ทุกบทสนทนายังต้องอาศัยความเคารพ ใน Sigo การโพสต์เป็นตัวเลือกให้คนอื่นดูข้อความของคุณ และการโทรด้วยเสียงหรือวิดีโอจะเริ่มเมื่อทั้งสองฝ่ายตกลงกันเท่านั้น ถ้าไม่สบายใจก็บล็อกและรายงานได้ทันที',
      ],
    ],
    checklistTitle: 'เช็กสักนิดก่อนทัก “สวัสดี”',
    checklist: [
      'อ่านโปรไฟล์ให้ครบแล้วเลือกคุยเรื่องที่สนใจจริง ๆ',
      'ถามก่อนว่าอีกฝ่ายสะดวกคุยภาษาไทยหรือภาษาอื่น',
      'อย่าขอที่อยู่ เบอร์โทร หรือโซเชียลตั้งแต่ข้อความแรก',
      'ไม่ต้องกดดันให้ตอบเร็ว ต่างคนต่างมีเวลาของตัวเอง',
      'ถ้าคุยแล้วอึดอัด ให้หยุดพักและใช้ปุ่มบล็อกหรือรายงาน',
    ],
    faqs: [
      ['Sigo เหมาะกับเกย์และเลสเบี้ยนในไทยไหม?', 'ใช่ Sigo เป็นแอปแชทส่วนตัวสำหรับผู้ใหญ่ 18+ ทุกอัตลักษณ์ หน้านี้เขียนสำหรับคนที่เป็นเกย์และเลสเบี้ยนที่อยากหาเพื่อนคุย คุณเลือกเองว่าจะคุยกับใคร'],
      ['มีตัวกรองรสนิยมทางเพศไหม?', 'ไม่มี Sigo ไม่มีตัวกรองรสนิยมและฟีดสาธารณะเลือกได้ ช่องเพศเป็นตัวเลือก (ผู้หญิง ผู้ชาย อื่น ๆ หรือไม่ระบุ) และคุณเขียนแนะนำตัวในโปรไฟล์ได้ด้วยคำพูดของตัวเอง'],
      ['คุยกับคนต่างประเทศได้ไหม?', 'ได้ คุณคุยกับผู้ใหญ่ในประเทศอื่นได้ และแปลข้อความที่พิมพ์ภายในแชทโดยข้อความต้นฉบับยังอยู่ ส่วนเสียงในการโทรหรือข้อความเสียงไม่ได้แปลอัตโนมัติ'],
      ['มีใครเห็นตำแหน่งที่อยู่จริงไหม?', 'ไม่มี ตำแหน่งเป็นตัวเลือกและใช้เพียงระยะทางโดยประมาณเท่านั้น คุณปิดได้ทุกเมื่อ'],
    ],
    linksTitle: 'สำรวจเพิ่มเติม',
    countryLabel: 'ประเทศไทยบน Sigo',
  },
  {
    language: 'fil',
    topic: 'gayLesbianPhilippines',
    countryKey: 'fil-pilipinas',
    slug: 'kaibigang-gay-lesbian-pilipinas',
    meta: {
      title: 'Chat ng gay at lesbian sa Pilipinas: kwentuhan at pagkakaibigan',
      description:
        'Makipag-chat sa mga gay at lesbian adults sa Pilipinas sa Sigo: pribadong 18+ chat, may translation sa written messages, opsyonal ang feed at madaling i-block. Libre.',
    },
    h1: 'Kwentuhan, tawanan at tunay na pagkakaibigan: gay at lesbian chat sa Pilipinas.',
    intro:
      'Sa Pilipinas, maraming pagkakaibigan ang nagsisimula sa simpleng “Kumain ka na ba?” at nagiging mahabang kwentuhan. Ang Sigo ay pribadong chat para sa mga adultong 18 pataas na gay at lesbian na gustong makakilala ng bagong kaibigan mula Maynila, Cebu, Davao o saan man sa bansa — hindi kailangang magpanggap at hindi kailangang magmadali.',
    facts: [
      'Pribadong chat para sa mga adultong 18+',
      'May translation sa mga written message sa chat',
      'Opsyonal ang feed at walang follower count',
      'Tinatayang distansya lang, hindi exact address',
    ],
    sections: [
      [
        'Kwentuhan muna bago ang lahat',
        'Hindi kailangang maging perpektong chat ang unang mensahe. Puwede kang magsimula sa isang detalyeng nakita mo sa profile ng iba — pelikula, pagkain, lugar o paboritong banda. Sa profile mo, puwede mong ilarawan ang sarili mo sa sariling salita; wala kang obligasyong maglabas ng lahat agad.',
      ],
      [
        'Maynila, Cebu, Davao at iba pang isla',
        'Malawak ang Pilipinas at maraming tao ang nasa ibang isla o rehiyon. Kapag binuksan mo ang lokasyon, tinatayang distansya lang ang makikita — hindi ang tumpak na address mo. Puwede kang makipag-usap sa malapit sa iyo o sa ibang lalawigan at malaman kung ano ang buhay doon.',
      ],
      [
        'Taglish, English o ibang wika',
        'Kayang-kaya ang halo-halong wika. Puwede ring makipag-chat sa mga adult sa ibang bansa gamit ang translation ng written messages sa loob ng chat habang nakikita pa rin ang orihinal na teksto. Ang audio sa calls at voice notes ay hindi automatic na isinasalin, kaya written message ang pinakamadali para sa language practice.',
      ],
      [
        'Discretion at kaligtasan',
        'Marami ang gustong manatiling private lalo na kapag malapit ang pamilya o komunidad. Sa Sigo ay hindi nababasa ng iba ang usapan ninyo; opsyonal ang feed at pribado ang chat. Nagsisimula lang ang voice o video call kapag parehong pumayag, at puwede kang mag-block o mag-report anumang oras. Igalang ang bilis ng bawat isa — huwag pilitin kung ayaw.',
      ],
    ],
    stepsTitle: 'Tatlong hakbang sa unang kwentuhan',
    steps: [
      [
        'Magsimula sa isang detalye',
        'Pumili ng totoong bagay mula sa profile nila para may saysay ang unang mensahe.',
      ],
      [
        'Magtanong at makinig',
        'Isang bukas na tanong ang mas maganda kaysa limang tanong na sabay-sabay.',
      ],
      [
        'Sabihin ang parehong tempo',
        'Sabihin kung kailan ka karaniwang online para hindi mawala ang usapan.',
      ],
    ],
    faqs: [
      ['Para ba sa gay at lesbian adults sa Pilipinas ang Sigo?', 'Oo. Pribadong chat app ito para sa mga adultong 18+ ng lahat ng identidad. Ang pahinang ito ay para sa mga gay at lesbian na naghahanap ng kaibigan at kwentuhan; ikaw ang pipili kung sino ang kakausapin.'],
      ['May filter ba ng sexual orientation?', 'Walang orientation filter ang Sigo, at opsyonal ang feed. Opsyonal ang gender field (babae, lalaki, iba pa o hindi tinukoy) at puwede mong ilarawan ang sarili sa profile mo.'],
      ['Puwede ba akong makipag-chat sa ibang bansa?', 'Oo. Puwede kang makipag-usap sa mga adult sa ibang bansa at gamitin ang translation ng written messages sa chat. Hindi automatic na isinasalin ang audio ng calls at voice notes.'],
      ['Nakikita ba ang exact location ko?', 'Hindi. Opsyonal ang lokasyon at tinatayang distansya lang ang ipinapakita sa nearby discovery. Puwede mo itong patayin anumang oras.'],
    ],
    linksTitle: 'Tuklasin pa',
    countryLabel: 'Pilipinas sa Sigo',
  },
];

export const IDENTITY_COUNTRY_TOPICS = PAGES.map((item) => item.topic);

export const IDENTITY_COUNTRY_LANDINGS = [];

const META = new Map();

for (const item of PAGES) {
  const country = COUNTRIES.find((c) => c.key === item.countryKey);
  if (!country) throw new Error(`Unknown country for identity country guide: ${item.countryKey}`);
  const lang = getLanguage(item.language);
  const copy = IDENTITY_COPY[item.language];
  const gayCountryPath = `/${item.language}/${copy.identities.gay.slug}/${country.slug}/`;
  const lesbianCountryPath = `/${item.language}/${copy.identities.lesbian.slug}/${country.slug}/`;
  const gayHubPath = `/${item.language}/${copy.identities.gay.slug}/`;
  const lesbianHubPath = `/${item.language}/${copy.identities.lesbian.slug}/`;
  const gayGuidePath = identityGuidePath(item.language, 'gay');
  const lesbianGuidePath = identityGuidePath(item.language, 'lesbian');
  const gayGuideMeta = identityGuideMeta(item.language, 'gay');
  const lesbianGuideMeta = identityGuideMeta(item.language, 'lesbian');
  const links = [
    { href: gayCountryPath, label: `${copy.identities.gay.phrase} · ${country.name}` },
    { href: lesbianCountryPath, label: `${copy.identities.lesbian.phrase} · ${country.name}` },
    { href: `/${item.language}/${country.slug}/`, label: item.countryLabel || country.name },
    { href: gayHubPath, label: copy.identities.gay.phrase },
    { href: lesbianHubPath, label: copy.identities.lesbian.phrase },
    ...(gayGuidePath && gayGuideMeta ? [{ href: gayGuidePath, label: gayGuideMeta.label }] : []),
    ...(lesbianGuidePath && lesbianGuideMeta ? [{ href: lesbianGuidePath, label: lesbianGuideMeta.label }] : []),
    { href: `/${item.language}/${lang.slugs.features}/`, label: lang.labels.features },
    { href: `/${item.language}/${lang.slugs.download}/`, label: lang.labels.downloadNow },
    { href: '/legal/privacy', label: lang.labels.privacy },
    { href: '/legal/child-safety', label: lang.labels.childSafety },
  ];
  const landing = {
    key: `${item.language}-${item.topic}`,
    language: item.language,
    topic: item.topic,
    slug: item.slug,
    meta: item.meta,
    h1: item.h1,
    intro: item.intro,
    quickFacts: item.facts,
    sections: item.sections.map(([h, p]) => ({ h, p })),
    faqs: item.faqs.map(([q, a]) => ({ q, a })),
    links,
    linksTitle: item.linksTitle,
    updated: UPDATED,
  };
  if (item.steps) {
    landing.stepsTitle = item.stepsTitle;
    landing.steps = item.steps.map(([h, p]) => ({ h, p }));
  }
  if (item.checklist) {
    landing.checklistTitle = item.checklistTitle;
    landing.checklist = item.checklist;
  }
  IDENTITY_COUNTRY_LANDINGS.push(landing);
  META.set(`${item.language}|${item.countryKey}`, {
    href: `/${item.language}/${item.slug}/`,
    label: item.countryLabel || country.name,
    h1: item.h1,
    description: item.meta.description,
  });
}

export function identityCountryGuideMeta(langCode, countryKey) {
  return META.get(`${langCode}|${countryKey}`) || null;
}

export function identityCountryGuidesForLanguage(langCode) {
  return PAGES.filter((item) => item.language === langCode)
    .map((item) => META.get(`${langCode}|${item.countryKey}`))
    .filter(Boolean);
}
