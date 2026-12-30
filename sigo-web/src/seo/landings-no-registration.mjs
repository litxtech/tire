// "Video chat without registering" and "video chat without downloading" pages.
//
// Google Autocomplete shows this demand in almost every market we track
// (2026-12-30 scan, hl=<lang>&gl=<country>): "video chat without registration",
// "kayıtsız görüntülü sohbet", "chat de video sin registro", "bate papo por
// video sem cadastro", "chat video sans inscription", "دردشة فيديو بدون تسجيل",
// "видеочат без регистрации", "chat ohne anmeldung", "چت تصویری بدون ثبت نام",
// "แชทฟรี ไม่ต้องสมัคร", "登録なしチャット", "video call tanpa aplikasi".
//
// The pages answer that intent honestly instead of pretending Sigo is a no-login
// roulette: a free 18+ account is required, nothing is charged to get one, and
// the browser app at sigochat.com/app needs no install. Copy never promises
// income (task/earn surfaces are off) and never denies optional surfaces
// (feed, stories, group rooms, live rooms, auto-match).

const TOPICS = {
  noRegisterVideoChat: 'noRegisterVideoChat',
  noDownloadVideoChat: 'noDownloadVideoChat',
};

export const NO_REG_TOPICS = Object.values(TOPICS);

const COPY = {
  en: {
    noRegisterVideoChat: {
      slug: 'video-chat-without-registering',
      label: 'video chat without registering',
      title: 'Video Chat Without Registering: What Actually Works | Sigo',
      desc: 'Searching for video chat without registering? See how no-account chat sites really work, what they expose you to, and the free 18+ way to talk to adults.',
      h1: 'Video chat without registering: what actually works.',
      intro: 'Almost everyone searching this wants the same thing: a camera, another person, and no form to fill. This page explains what a no-registration video chat really gives you, what it costs you in privacy, and how adults who want a wanted conversation get it instead.',
      angle: 'If you still want zero forms',
      angleP: 'A truly no-login video chat exists, but it is an unmoderated public stream of strangers with no age check and no way to report a ban. Adults who leave it usually describe the same reason: nobody on the other side had to answer for anything. A free account takes about a minute and is the cheapest layer of protection there is.',
      faqQA: [
        'So is there any video chat with no sign-up at all?',
        'Yes, on unmoderated roulette sites, and that is exactly the problem: nobody verifies an age, no reputation is kept and a ban has no consequence. Sigo keeps sign-up short instead — one free 18+ account, no card — so the person you talk to agreed to be accountable too.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-without-downloading',
      label: 'video chat without downloading',
      title: 'Video Chat Without Downloading an App: The Honest Answer',
      desc: 'Want video chat without downloading an app? Sigo runs in your browser at sigochat.com/app with the same free 18+ account, no card, no install and no forced camera.',
      h1: 'Video chat without downloading an app: what is real.',
      intro: 'Browser-based video chat is real, and Sigo has one: the web app opens at sigochat.com/app on a phone or a laptop and uses the same account as the mobile app. What is not real is a browser video chat with strangers and zero sign-in — that only exists on unmoderated roulette sites.',
      angle: 'What the browser version keeps',
      angleP: 'Nothing is cut down for the browser. Private chat, photos, voice notes, in-chat message translation and one-to-one calls work on sigochat.com/app with the same balance, and the feed, group rooms, live rooms and auto-match stay optional there too. If storage, a workplace device or a slow connection is your reason for avoiding an install, the web app answers it without an account shortcut.',
      faqQA: [
        'Can I use sigochat.com/app on a work or school device?',
        'You can open it in any modern browser, and no install or admin rights are needed. Keep in mind Sigo is an adults-18+ app, so if your workplace or school network has content rules, use a personal device.',
      ],
    },
    quickFacts: ['Account takes about a minute', 'Free to join, no card', 'Adults 18+ only'],
    sections: [
      {
        h: 'What a no-registration video chat actually is',
        p: 'Sites that skip the account still need to know who you are, so they use a temporary browser session and ask your device for camera access straight away. Nothing is verified: there is no age confirmation, no profile, no history and no reliable way for a moderator or a court to connect an account to the person who misbehaved.',
      },
      {
        h: 'The costs you do not see on the landing page',
        p: 'Free instant access has to pay for itself, so no-login chat pages usually run aggressive ads, redirect tabs, fake-profile prompts and download nudges, and the other side is often a recording bot. Because nobody proved an age, you cannot assume the stranger on camera is an adult, and that is a risk to you as well as to them.',
      },
      {
        h: 'What Sigo asks for instead, and why it is short',
        p: 'Sigo asks for an email or phone, a birthday and a photo you choose, then keeps the rest private. Signing up is free, no card is taken, browsing profiles and sending private messages are free, and coins stay optional for gifts and select extras. Calls are one-to-one and start from an existing chat; if a call has a per-minute coin rate, the app shows it before you connect.',
      },
    ],
    faqs: [
      {
        q: 'Can I use Sigo without registering?',
        a: 'No. Sigo is for adults 18 and over, so every conversation starts from a real account with an age confirmation. Registration is free, takes about a minute and needs no payment method.',
      },
      {
        q: 'Why do other sites offer video chat without registering?',
        a: 'Skipping sign-up is the fastest way to show you an ad. The trade is anonymity for both sides: no age check, no profile, no reputation and no moderation trail when someone behaves badly.',
      },
      {
        q: 'Do I need a credit card to try Sigo?',
        a: 'No. Downloading, signing up, browsing profiles and messaging are free. Optional coin packages and an optional VIP subscription are bought inside the app through the App Store or Google Play, and prices show before you pay.',
      },
    ],
  },

  tr: {
    noRegisterVideoChat: {
      slug: 'kayitsiz-goruntulu-sohbet',
      label: 'kayıtsız görüntülü sohbet',
      title: 'Kayıtsız Görüntülü Sohbet: Gerçekte Ne İşe Yarar? | Sigo',
      desc: 'Kayıtsız görüntülü sohbet mi arıyorsun? Üyelik istemeyen sitelerin perde arkası, gizlilik bedeli ve yetişkinlerle ücretsiz 18+ sohbetin gerçek yolu burada.',
      h1: 'Kayıtsız görüntülü sohbet: gerçekte ne işe yarar.',
      intro: 'Bu aramayı yapan herkes aynı şeyi istiyor: kamera, karşında biri ve dolduracak form olmaması. Bu sayfa, hesap istemeyen bir görüntülü sohbetin sana gerçekte ne verdiğini, karşılığında gizliliğinden ne aldığını ve karşısındaki kişinin de istediği bir sohbetin nasıl kurulduğunu anlatıyor.',
      angle: 'Yine de hiç form istemiyorsan',
      angleP: 'Gerçekten kayıtsız bir görüntülü sohbet var, ama o da moderasyonu olmayan, yaş doğrulaması bulunmayan ve yasaklamanın bir sonucu olmayan yabancı yayınları. Bu tür siteleri bırakan yetişkinler genelde aynı şeyi söyler: karşındaki hiçbir şeyden sorumlu tutulamıyor. Ücretsiz bir hesap bir dakika sürer ve sahip olabileceğin en ucuz koruma katmanıdır.',
      faqQA: [
        'Peki hiç üye olmadan görüntülü sohbet eden site yok mu?',
        'Var; moderasyonu olmayan rulet siteleri. Sorun da tam olarak bu: kimse yaşını doğrulamıyor, itibar tutulmuyor ve atılmanın bir sonucu yok. Sigo üyelik adımını kısa tutmayı seçti: kart istemeyen ücretsiz bir 18+ hesap; böylece karşındaki de sorumlu olmayı kabul etmiş oluyor.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'uygulama-inden-goruntulu-sohbet',
      label: 'uygulama inden görüntülü sohbet',
      title: 'Uygulama İnden Görüntülü Sohbet: Tarayıcıdan Nasıl Çalışır?',
      desc: 'Uygulama inden görüntülü sohbet mümkün: Sigo, sigochat.com/app adresinde tarayıcıda aynı ücretsiz 18+ hesapla çalışır; kart, indirme ve zorunlu kamera yok.',
      h1: 'Uygulama inden görüntülü sohbet: gerçekte ne var?',
      intro: 'Tarayıcıdan görüntülü sohbet gerçek; Sigo’nun da var: sigochat.com/app adresi telefondan da bilgisayardan da açılır ve mobil uygulamayla aynı hesabı kullanır. Gerçek olmayan şey, sıfır üyelikle yabancılarla görüntülü sohbet — o yalnızca moderasyonsuz rulet sitelerinde var.',
      angle: 'Tarayıcı sürümünde ne kısılıyor?',
      angleP: 'Tarayıcı için hiçbir şey budanmadı. Özel sohbet, fotoğraf, sesli mesaj, sohbete gömülü mesaj çevirisi ve bire bir aramalar sigochat.com/app içinde aynı bakiyle çalışır; akış, grup odaları, canlı odalar ve otomatik eşleşme orada da isteğe bağlı. Sebebin depolama alanı, iş cihazı ya da yavaş bağlantıysa tarayıcı sürümü bunu hesap kısayoluna başvurmadan çözer.',
      faqQA: [
        'sigochat.com/app iş ya da okul cihazında çalışır mı?',
        'Her modern tarayıcıda açılır; indirme veya yönetici izni gerektirmez. Sigo 18+ bir uygulama olduğu için, iş ya da okul ağının içerik kuralları varsa kişisel cihazını kullanman daha doğru olur.',
      ],
    },
    quickFacts: ['Hesap yaklaşık bir dakika', 'Ücretsiz üyelik, kart istenmez', 'Yalnızca 18+ yetişkinler'],
    sections: [
      {
        h: 'Kayıtsız görüntülü sohbet gerçekte nedir?',
        p: 'Hesap sormayan siteler de senin kim olduğunu bilmek zorunda, bu yüzden geçici bir tarayıcı oturumu açıp cihazdan hemen kamera izni isterler. Ortada doğrulanan hiçbir şey yok: yaş onayı yok, profil yok, geçmiş yok; kötü davranan kişiyi bir moderatöre ya da mahkemeye bağlayacak güvenilir bir iz de yok.',
      },
      {
        h: 'Ana sayfada yazmayan bedeller',
        p: 'Anında ve ücretsiz erişimin birinin ödemesi gerekiyor; bu yüzden kayıtsız sohbet sayfaları genelde agresif reklam, sekme yönlendirme, sahte profil uyarıları ve indirme baskısı çalıştırır. Karşı taraftaki çoğu zaman kayıtlı bir bottur. Kimse yaşını kanıtlamadığı için kameradaki kişinin yetişkin olduğunu varsayamazsın; bu risk hem senin hem karşı taraf için geçerli.',
      },
      {
        h: 'Sigo bunun yerine ne soruyor, neden kısa?',
        p: 'Sigo bir e-posta ya da telefon, doğum tarihin ve senin seçtiğin bir fotoğraf ister; gerisi özel kalır. Üyelik ücretsizdir, kart alınmaz, profilleri gezmek ve özel mesaj göndermek ücretsizdir; coinler yalnızca hediyeler ve bazı ek özellikler için isteğe bağlıdır. Aramalar bire birdir ve var olan bir sohbekten başlar; aramanın dakikalık coin ücreti varsa uygulama bunu bağlanmadan önce gösterir.',
      },
    ],
    faqs: [
      {
        q: 'Sigo’yu kayıtsız kullanabilir miyim?',
        a: 'Hayır. Sigo 18 yaş ve üzeri yetişkinler içindir, bu yüzden her konuşma yaş onayı olan gerçek bir hesapla başlar. Üyelik ücretsizdir, yaklaşık bir dakika sürer ve ödeme yöntemi istemez.',
      },
      {
        q: 'Diğer siteler neden kayıtsız görüntülü sohbet sunuyor?',
        a: 'Üyelik çıkarmamak, sana bir reklam göstermenin en hızlı yoludur. Takas iki taraf için de anonimlik olur: yaş kontrolü yok, profil yok, itibar yok ve kötü davranan biri olduğunda moderasyon izi yok.',
      },
      {
        q: 'Sigo’yu denemek için kredi kartı gerekir mi?',
        a: 'Gerekmez. İndirmek, üye olmak, profillere bakmak ve mesajlaşmak ücretsiz. İsteğe bağlı coin paketleri ve isteğe bağlı VIP abonelik uygulamanın içinden App Store veya Google Play üzerinden alınır; fiyatlar ödemeden önce görünür.',
      },
    ],
  },

  es: {
    noRegisterVideoChat: {
      slug: 'chat-de-video-sin-registro',
      label: 'chat de video sin registro',
      title: 'Chat de video sin registro: qué funciona de verdad | Sigo',
      desc: '¿Buscas chat de video sin registro? Te explicamos cómo funcionan esas webs sin cuenta, qué pagan con tu privacidad y la vía gratis 18+ para hablar con adultos.',
      h1: 'Chat de video sin registro: qué funciona de verdad.',
      intro: 'Quien busca esto quiere lo mismo: cámara, alguien al otro lado y ningún formulario. Esta página explica qué te da realmente un vide-chat sin cuenta, qué te quita de privacidad y cómo se monta una conversación que las dos personas hayan elegido.',
      angle: 'Si aun así no quieres formularios',
      angleP: 'El vide-chat sin registro existe, pero es un flujo público de desconocidos sin moderación, sin control de edad y sin consecuencias si te banean. Los adultos que lo dejan suelen dar la misma razón: nadie al otro lado responde de nada. Una cuenta gratuita tarda un minuto y es la capa de protección más barata que existe.',
      faqQA: [
        '¿Entonces existe algún vide-chat sin registro?',
        'Sí, en webs ruleta sin moderación, y ahí está el problema: nadie confirma su edad, no hay reputación y un baneo no tiene consecuencia. Sigo prefiere un registro corto: una cuenta 18+ gratis y sin tarjeta, para que quien está al otro lado también responda de sus actos.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'chat-de-video-sin-descargar',
      label: 'chat de video sin descargar',
      title: 'Chat de video sin descargar una app: la respuesta honesta',
      desc: '¿Chat de video sin descargar una app? Sigo funciona en el navegador en sigochat.com/app con la misma cuenta gratis 18+, sin tarjeta, sin instalar y sin cámara forzada.',
      h1: 'Chat de video sin descargar: qué es real.',
      intro: 'El vide-chat desde el navegador existe y Sigo lo tiene: sigochat.com/app abre desde el móvil o el ordenador con la misma cuenta de la app. Lo que no existe es un vide-chat con desconocidos y cero registro: eso solo pasa en webs ruleta sin moderación.',
      angle: 'Qué se mantiene en la versión web',
      angleP: 'En el navegador no se recorta nada. Chat privado, fotos, notas de voz, traducción de mensajes dentro del chat y llamadas uno a uno funcionan en sigochat.com/app con el mismo saldo, y el feed, las salas en grupo, las salas en vivo y la coincidencia automática siguen siendo opcionales. Si evitas instalar por espacio, por un dispositivo de trabajo o por conexión lenta, la web lo resuelve sin atajos de cuenta.',
      faqQA: [
        '¿Puedo usar sigochat.com/app en un dispositivo del trabajo o del colegio?',
        'Se abre en cualquier navegador moderno sin instalar nada ni necesitar permisos de administrador. Recuerda que Sigo es para mayores de 18, así que si tu red tiene normas de contenido, usa un dispositivo personal.',
      ],
    },
    quickFacts: ['La cuenta lleva un minuto', 'Gratis, sin tarjeta', 'Solo adultos 18+'],
    sections: [
      {
        h: 'Qué es realmente un chat de video sin registro',
        p: 'Las webs que no piden cuenta también necesitan saber quién eres, así que abren una sesión temporal del navegador y piden acceso a la cámara de inmediato. Nada está verificado: no hay confirmación de edad, ni perfil, ni historial, ni una forma fiable de que una moderadora o un juez relacione una cuenta con quien se porta mal.',
      },
      {
        h: 'Los costes que no ponen en portada',
        p: 'El acceso instantáneo y gratuito alguien lo paga, así que estas webs suelen llevar anuncios agresivos, pestañas que redirigen, avisos de perfiles falsos y presión para instalar. Al otro lado suele haber un bot grabado. Como nadie prueba su edad, no puedes dar por hecho que quien está en cámara es adulto: el riesgo es para los dos.',
      },
      {
        h: 'Qué pide Sigo a cambio y por qué es breve',
        p: 'Sigo pide un correo o teléfono, tu cumpleaños y una foto que tú eliges; el resto queda privado. Registrarse es gratis, no se toma tarjeta, ver perfiles y enviar mensajes privados no cuesta nada y las monedas son opcionales para regalos y algún extra. Las llamadas son uno a uno y nacen de un chat existente; si tienen tarifa en monedas por minuto, la app la muestra antes de conectar.',
      },
    ],
    faqs: [
      {
        q: '¿Puedo usar Sigo sin registrarme?',
        a: 'No. Sigo es para adultos de 18 años o más, así que cada conversación empieza con una cuenta real y confirmación de edad. El registro es gratis, dura un minuto y no pide método de pago.',
      },
      {
        q: '¿Por qué otras webs ofrecen vide-chat sin registro?',
        a: 'Quitar el registro es la forma más rápida de enseñarte un anuncio. El intercambio es anonimato para ambos: sin control de edad, sin perfil, sin reputación y sin rastro de moderación cuando alguien cruza la línea.',
      },
      {
        q: '¿Necesito tarjeta para probar Sigo?',
        a: 'No. Descargar, registrarse, ver perfiles y escribir es gratis. Los paquetes de monedas y la suscripción VIP son opcionales y se compran dentro de la app vía App Store o Google Play, con el precio visible antes de pagar.',
      },
    ],
  },

  pt: {
    noRegisterVideoChat: {
      slug: 'chat-de-video-sem-cadastro',
      label: 'bate-papo por vídeo sem cadastro',
      title: 'Bate-papo por Vídeo Sem Cadastro: o Que Funciona de Fato | Sigo',
      desc: 'Procurando chat de vídeo sem cadastro? Veja como esses sites funcionam, o que cobram da sua privacidade e o caminho grátis 18+ para falar com adultos.',
      h1: 'Bate-papo por vídeo sem cadastro: o que funciona de fato.',
      intro: 'Quem busca isso quer a mesma coisa: câmera, alguém do outro lado e nenhum formulário. Esta página explica o que um vídeo-chat sem conta entrega de verdade, o que tira da sua privacidade e como se monta uma conversa que as duas pessoas escolheram.',
      angle: 'Se você ainda não quer formulários',
      angleP: 'O vídeo-chat sem cadastro existe, mas é um fluxo público de desconhecidos sem moderação, sem checagem de idade e sem consequência se você for banido. Adultos que o deixam dão o mesmo motivo: ninguém do outro lado responde por nada. Uma conta gratuita leva um minuto e é a camada de proteção mais barata que existe.',
      faqQA: [
        'Então não existe vídeo-chat sem cadastro nenhum?',
        'Existe, em sites roleta sem moderação, e aí está o problema: ninguém confirma idade, não há reputação e um banimento não tem consequência. A Sigo prefere um cadastro curto — uma conta 18+ gratuita, sem cartão — para que quem está do outro lado também preste contas.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'chat-de-video-sem-baixar',
      label: 'chat de vídeo sem baixar app',
      title: 'Chat de Vídeo Sem Baixar App: a Resposta Honesta | Sigo',
      desc: 'Quer chat de vídeo sem baixar app? A Sigo roda no navegador em sigochat.com/app com a mesma conta grátis 18+, sem cartão, sem instalar e sem câmera obrigatória.',
      h1: 'Chat de vídeo sem baixar app: o que é real.',
      intro: 'Vídeo-chat no navegador existe e a Sigo tem um: sigochat.com/app abre no celular ou no computador com a mesma conta do app. O que não existe é vídeo-chat com desconhecidos e zero cadastro — isso só acontece em sites roleta sem moderação.',
      angle: 'O que a versão web mantém',
      angleP: 'Nada é cortado no navegador. Chat privado, fotos, mensagens de voz, tradução de mensagens dentro da conversa e chamadas um a um funcionam em sigochat.com/app com o mesmo saldo, e o feed, as salas em grupo, as salas ao vivo e a combinação automática continuam opcionais. Se o motivo é espaço, aparelho de trabalho ou conexão lenta, a web resolve sem atalho de conta.',
      faqQA: [
        'Posso usar sigochat.com/app no aparelho do trabalho ou da escola?',
        'Ele abre em qualquer navegador moderno, sem instalar nada e sem permissão de administrador. Lembre que a Sigo é para maiores de 18 anos: se a rede da sua empresa ou escola tem regras de conteúdo, use um aparelho pessoal.',
      ],
    },
    quickFacts: ['A conta leva um minuto', 'Entrar é grátis, sem cartão', 'Só adultos 18+'],
    sections: [
      {
        h: 'O que é, na prática, um vídeo-chat sem cadastro',
        p: 'Sites que pulam a conta ainda precisam saber quem você é, então criam uma sessão temporária do navegador e pedem a câmera logo de cara. Nada é verificado: não há confirmação de idade, perfil, histórico ou uma forma confiável de a moderação — ou a Justiça — ligar uma conta a quem agiu mal.',
      },
      {
        h: 'Os custos que não aparecem na capa',
        p: 'Acesso grátis e imediato alguém precisa pagar, então essas páginas costumam rodar anúncios agressivos, abas que redirecionam, avisos de perfis falsos e pressão para instalar. Do outro lado há, muitas vezes, um bot gravado. Como ninguém prova a idade, você não pode assumir que a pessoa na câmera é adulta — o risco é para os dois.',
      },
      {
        h: 'O que a Sigo pede em troca, e por que é pouco',
        p: 'A Sigo pede um e-mail ou telefone, sua data de nascimento e uma foto que você escolhe; o resto fica privado. Cadastrar é grátis, não se pega cartão, ver perfis e mandar mensagens privadas não custam nada e as moedas são opcionais para presentes e alguns extras. As chamadas são um a um e partem de uma conversa já existente; se têm preço por minuto em moedas, o app mostra antes de conectar.',
      },
    ],
    faqs: [
      {
        q: 'Posso usar a Sigo sem me cadastrar?',
        a: 'Não. A Sigo é para adultos de 18 anos ou mais, então cada conversa começa a partir de uma conta real com confirmação de idade. O cadastro é grátis, leva um minuto e não pede forma de pagamento.',
      },
      {
        q: 'Por que outros sites oferecem vídeo-chat sem cadastro?',
        a: 'Pular o cadastro é o jeito mais rápido de te mostrar um anúncio. A troca é anonimato para os dois lados: sem checagem de idade, sem perfil, sem reputação e sem rastro de moderação quando alguém erra.',
      },
      {
        q: 'Preciso de cartão para experimentar a Sigo?',
        a: 'Não. Baixar, criar conta, ver perfis e conversar é grátis. Pacotes de moedas e a assinatura VIP são opcionais e comprados dentro do app pela App Store ou Google Play, com o preço exibido antes de pagar.',
      },
    ],
  },

  fr: {
    noRegisterVideoChat: {
      slug: 'chat-video-sans-inscription',
      label: 'chat vidéo sans inscription',
      title: 'Chat Vidéo Sans Inscription : ce Qui Marche Vraiment | Sigo',
      desc: "Vous cherchez un chat vidéo sans inscription ? Comment ces sites fonctionnent, ce qu'ils prennent en confidentialité, et la voie gratuite 18+ pour parler à des adultes.",
      h1: 'Chat vidéo sans inscription : ce qui marche vraiment.',
      intro: "Celui qui cherche cela veut la même chose : une caméra, quelqu'un en face et aucun formulaire. Cette page explique ce qu'un chat vidéo sans compte donne réellement, ce qu'il prend en confidentialité et comment se construit une conversation que les deux adultes ont choisie.",
      angle: 'Si vous ne voulez vraiment aucun formulaire',
      angleP: "Le chat vidéo sans inscription existe, mais c'est un flux public d'inconnus sans modération, sans vérification d'âge et sans conséquence si vous êtes banni. Les adultes qui le quittent donnent la même raison : personne en face n'a de comptes à rendre. Un compte gratuit prend une minute et reste la protection la moins chère qui existe.",
      faqQA: [
        'Y a-t-il donc un chat vidéo sans aucune inscription ?',
        "Oui, sur des sites roulette non modérés, et c'est le problème : aucun âge vérifié, aucune réputation, aucune conséquence quand quelqu'un disparaît. Sigo préfère une inscription courte — un compte 18+ gratuit, sans carte — pour que la personne en face ait aussi accepté de répondre de ses actes.",
      ],
    },
    noDownloadVideoChat: {
      slug: 'chat-video-sans-telecharger',
      label: 'chat vidéo sans télécharger',
      title: "Chat Vidéo Sans Télécharger d'Application : la Réponse Honnête",
      desc: "Un chat vidéo sans télécharger d'application ? Sigo fonctionne dans le navigateur sur sigochat.com/app avec le même compte gratuit 18+, sans carte et sans caméra obligatoire.",
      h1: "Chat vidéo sans télécharger d'application : ce qui est réel.",
      intro: "Le chat vidéo depuis le navigateur existe et Sigo l'a : sigochat.com/app s'ouvre sur téléphone ou ordinateur avec le même compte que l'application. Ce qui n'existe pas, c'est un chat vidéo avec des inconnus et zéro inscription — cela ne se passe que sur des sites roulette sans modération.",
      angle: 'Ce que la version web conserve',
      angleP: "Rien n'est réduit pour le navigateur. Chat privé, photos, messages vocaux, traduction des messages dans la conversation et appels un à un fonctionnent sur sigochat.com/app avec le même solde, et le fil, les salles de groupe, les salles en direct et la mise en relation automatique restent optionnels. Si vous évitez l'installation par manque de place, sur un appareil de travail ou avec une connexion lente, le web répond sans raccourci de compte.",
      faqQA: [
        "Puis-je utiliser sigochat.com/app sur un appareil du travail ou de l'école ?",
        'Il s\'ouvre dans n\'importe quel navigateur moderne, sans installation ni droits administrateur. Rappelez-vous que Sigo est réservé aux 18 et plus : si votre réseau a des règles de contenu, utilisez un appareil personnel.',
      ],
    },
    quickFacts: ['Inscription : environ une minute', 'Gratuit, sans carte', 'Adultes 18+ uniquement'],
    sections: [
      {
        h: "Ce qu'est vraiment un chat vidéo sans inscription",
        p: "Un site qui saute le compte doit quand même savoir qui vous êtes : il ouvre une session navigateur temporaire et réclame l'accès à la caméra immédiatement. Rien n'est vérifié : pas de confirmation d'âge, pas de profil, pas d'historique, et aucun moyen fiable pour un modérateur ou un juge de relier un compte à la personne qui a mal agi.",
      },
      {
        h: "Les coûts absents de la page d'accueil",
        p: "Un accès gratuit et immédiat doit être payé par quelqu'un, alors ces pages empilent publicités agressives, onglets qui redirigent, faux profils et invitations à installer. En face, il y a souvent un bot enregistré. Personne ne prouvant son âge, vous ne pouvez pas supposer que la personne à l'écran est adulte — le risque est des deux côtés.",
      },
      {
        h: "Ce que Sigo demande à la place, et pourquoi c'est court",
        p: "Sigo demande un e-mail ou un numéro, une date de naissance et une photo que vous choisissez ; le reste reste privé. S'inscrire est gratuit, aucune carte n'est demandée, consulter les profils et envoyer des messages privés ne coûtent rien, et les pièces restent optionnelles pour les cadeaux et certains extras. Les appels sont un à un et partent d'une conversation existante ; si un appel a un tarif en pièces par minute, l'application l'affiche avant de connecter.",
      },
    ],
    faqs: [
      {
        q: 'Puis-je utiliser Sigo sans m\'inscrire ?',
        a: "Non. Sigo est réservé aux adultes de 18 ans et plus, donc chaque conversation démarre d'un compte réel avec confirmation d'âge. L'inscription est gratuite, prend une minute et ne demande aucun moyen de paiement.",
      },
      {
        q: "Pourquoi d'autres sites proposent-ils un chat vidéo sans inscription ?",
        a: "Supprimer l'inscription est le moyen le plus rapide de vous montrer une publicité. L'échange : l'anonymat des deux côtés, sans contrôle d'âge, sans profil, sans réputation et sans trace de modération quand quelqu'un dépasse les limites.",
      },
      {
        q: 'Faut-il une carte bancaire pour essayer Sigo ?',
        a: "Non. Télécharger, créer un compte, regarder les profils et écrire est gratuit. Les packs de pièces et l'abonnement VIP sont optionnels et s'achètent dans l'application via l'App Store ou Google Play, avec le prix affiché avant le paiement.",
      },
    ],
  },

  de: {
    noRegisterVideoChat: {
      slug: 'video-chat-ohne-anmeldung',
      label: 'Video-Chat ohne Anmeldung',
      title: 'Video-Chat Ohne Anmeldung: Was Wirklich Funktioniert | Sigo',
      desc: 'Video-Chat ohne Anmeldung gesucht? So funktionieren diese Seiten wirklich, was sie dich an Privatsphäre kosten – und der kostenlose 18+-Weg zu Erwachsenen.',
      h1: 'Video-Chat ohne Anmeldung: was wirklich funktioniert.',
      intro: 'Wer das sucht, will dasselbe: Kamera, jemanden am anderen Ende und kein Formular. Diese Seite erklärt, was ein Video-Chat ohne Konto wirklich bringt, was er dich an Privatsphäre kostet und wie ein Gespräch entsteht, das beide Erwachsene wollen.',
      angle: 'Wenn du weiter keine Formulare willst',
      angleP: 'Echten Video-Chat ohne Anmeldung gibt es, aber nur als unmoderierter öffentlicher Strom von Fremden ohne Altersprüfung und ohne Folge, wenn du gesperrt wirst. Erwachsene, die ihn verlassen, nennen denselben Grund: Niemand dort draußen musste für etwas geradestehen. Ein kostenloses Konto dauert eine Minute und ist die günstigste Schutzschicht, die es gibt.',
      faqQA: [
        'Gibt es also gar keinen Video-Chat ohne Anmeldung?',
        'Doch – auf unmoderierten Roulette-Seiten, und genau das ist das Problem: kein Altersnachweis, kein Ruf, keine Folge beim Sperren. Sigo hält die Anmeldung kurz: ein kostenloses 18+-Konto ohne Karte, damit auch die Person dir gegenüber sich verantwortlich zeigt.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-ohne-download',
      label: 'Video-Chat ohne Download',
      title: 'Video-Chat Ohne Download einer App: die ehrliche Antwort',
      desc: 'Video-Chat ohne Download? Sigo läuft im Browser unter sigochat.com/app mit demselben kostenlosen 18+-Konto – ohne Karte, ohne Installation, ohne erzwungene Kamera.',
      h1: 'Video-Chat ohne Download einer App: was real ist.',
      intro: 'Video-Chat im Browser existiert, und Sigo hat ihn: sigochat.com/app öffnet auf Handy oder Laptop mit demselben Konto wie die App. Was es nicht gibt, ist Video-Chat mit Fremden ganz ohne Anmeldung – das geschieht nur auf unmoderierten Roulette-Seiten.',
      angle: 'Was die Browser-Version behält',
      angleP: 'Für den Browser wird nichts gestrichen. Privatchat, Fotos, Sprachnachrichten, Nachrichtenübersetzung im Chat und eins-zu-eins-Anrufe laufen auf sigochat.com/app mit demselben Guthaben; Feed, Gruppenräume, Live-Räume und Auto-Match bleiben auch dort optional. Wenn Speicher, ein Arbeitsgerät oder eine langsame Verbindung der Grund sind, löst die Web-App das ohne Kontotrick.',
      faqQA: [
        'Kann ich sigochat.com/app auf einem Arbeits- oder Schulgerät nutzen?',
        'Du öffnest sie in jedem modernen Browser, ohne Installation und ohne Administratorrechte. Bedenke: Sigo ist eine App für Erwachsene ab 18. Wenn dein Netz Inhaltsregeln hat, nutze ein privates Gerät.',
      ],
    },
    quickFacts: ['Konto in etwa einer Minute', 'Kostenlos, ohne Karte', 'Nur Erwachsene 18+'],
    sections: [
      {
        h: 'Was ein Video-Chat ohne Anmeldung technisch ist',
        p: 'Seiten ohne Konto müssen trotzdem wissen, wer du bist. Sie nutzen eine temporäre Browsersitzung und fragen sofort nach Kamerazugriff. Verifiziert wird nichts: kein Altersnachweis, kein Profil, keine Historie – und kein verlässlicher Weg, ein Konto mit jemandem zu verbinden, der sich falsch verhält.',
      },
      {
        h: 'Die Kosten, die auf der Startseite fehlen',
        p: 'Der kostenlose Sofortzugang muss sich finanzieren, deshalb laufen auf solchen Seiten aggressive Werbung, Weiterleitungs-Tabs, Fake-Profil-Hinweise und Download-Druck. Gegenüber sitzt oft ein Aufnahme-Bot. Weil niemand sein Alter belegt, kannst du nicht voraussetzen, dass die Person in der Kamera erwachsen ist – das Risiko gilt für beide.',
      },
      {
        h: 'Was Sigo stattdessen fragt – und warum es kurz ist',
        p: 'Sigo will eine E-Mail oder Nummer, dein Geburtsdatum und ein Foto, das du wählst; alles andere bleibt privat. Die Anmeldung ist kostenlos, es wird keine Karte hinterlegt, Profile ansehen und private Nachrichten schreiben sind gratis, Münzen bleiben optional für Geschenke und einige Extras. Anrufe sind eins zu eins und starten aus einem bestehenden Chat; eine Münzen-pro-Minute-Rate zeigt die App vor dem Verbinden an.',
      },
    ],
    faqs: [
      {
        q: 'Kann ich Sigo ohne Anmeldung nutzen?',
        a: 'Nein. Sigo ist für Erwachsene ab 18, deshalb beginnt jede Unterhaltung mit einem echten Konto inklusive Altersbestätigung. Die Anmeldung ist kostenlos, dauert etwa eine Minute und verlangt keine Zahlart.',
      },
      {
        q: 'Warum bieten andere Seiten Video-Chat ohne Anmeldung an?',
        a: 'Ohne Anmeldung ist der schnellste Weg, dir Werbung zu zeigen. Der Tausch ist Anonymität für beide: keine Altersprüfung, kein Profil, kein Ruf und keine Moderationsspur, wenn jemand Grenzen verletzt.',
      },
      {
        q: 'Brauche ich eine Kreditkarte, um Sigo zu testen?',
        a: 'Nein. Herunterladen, Anmelden, Profile ansehen und Schreiben ist kostenlos. Optionale Münzpakete und ein optionales VIP-Abo kaufst du in der App über App Store oder Google Play; die Preise stehen vor dem Bezahlen da.',
      },
    ],
  },

  ru: {
    noRegisterVideoChat: {
      slug: 'videochat-bez-registracii',
      label: 'видеочат без регистрации',
      title: 'Видеочат Без Регистрации: что Работает на Самоделе | Sigo',
      desc: 'Ищете видеочат без регистрации? Как на самом деле работают сайты без аккаунта, чем вы за это платите и как бесплатно общаться со взрослыми 18+.',
      h1: 'Видеочат без регистрации: как это работает на самом деле.',
      intro: 'Тот, кто так ищет, хочет одного: камеру, человека напротив и никаких анкет. Здесь объяснено, что реально даёт видеочат без аккаунта, чем вы за это платите приватностью и как устроено общение, которого хотят оба взрослых.',
      angle: 'Если анкет по-прежнему не хочется',
      angleP: 'Видеочат без регистрации существует, но это немодерируемый поток незнакомцев без подтверждения возраста и без последствий за бан. Взрослые, которые уходят из него, называют одну причину: с той стороны никто ни за что не отвечает. Бесплатный аккаунт создаётся за минуту — это самая дешёвая защита из существующих.',
      faqQA: [
        'Значит, видеочат совсем без регистрации всё-таки есть?',
        'Да, на немодерируемых рулетках, и в этом вся проблема: возраст не подтверждён, репутация не копится, бан ничего не значит. Sigo выбрала короткую регистрацию: бесплатный аккаунт 18+ без карты — чтобы и человек напротив согласился отвечать за себя.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'videochat-bez-skachivaniya',
      label: 'видеочат без скачивания',
      title: 'Видеочат Без Скачивания Приложения: честный ответ',
      desc: 'Хотите видеочат без скачивания приложения? Sigo работает в браузере на sigochat.com/app с тем же бесплатным аккаунтом 18+, без карты и без обязательной камеры.',
      h1: 'Видеочат без скачивания приложения: что реально.',
      intro: 'Видеочат в браузере существует, и у Sigo он есть: sigochat.com/app открывается с телефона и компьютера под тем же аккаунтом. Чего не существует — так это видеочата с незнакомцами при нулевой регистрации: такое бывает только на немодерируемых рулетках.',
      angle: 'Что сохраняется в веб-версии',
      angleP: 'Для браузера ничего не урезано. Личная переписка, фото, голосовые, перевод сообщений внутри чата и звонки один-на-один работают на sigochat.com/app с тем же балансом; лента, групповые комнаты, прямые эфиры и автоподбор остаются там же добровольными. Если причина — память, рабочее устройство или медленный интернет, веб-версия решает это без обхода регистрации.',
      faqQA: [
        'Можно ли открыть sigochat.com/app на рабочем или учебном устройстве?',
        'Страница открывается в любом современном браузере, ничего устанавливать и права администратора не нужны. Помните, что Sigo — приложение для взрослых 18+: если сеть фильтрует контент, используйте личное устройство.',
      ],
    },
    quickFacts: ['Аккаунт — около минуты', 'Бесплатно, без карты', 'Только взрослые 18+'],
    sections: [
      {
        h: 'Что такое видеочат без регистрации технически',
        p: 'Сайту без аккаунта всё равно нужно понимать, кто вы, поэтому он заводит временную браузерную сессию и сразу просит доступ к камере. Ничего не проверяется: ни возраста, ни профиля, ни истории; и нет надёжного способа связать аккаунт с тем, кто повёл себя плохо, — ни модератору, ни суду.',
      },
      {
        h: 'Цена, о которой на главной не пишут',
        p: 'Мгновенный бесплатный доступ кто-то должен оплачивать, поэтому на таких страницах агрессивная реклама, перенаправляющие вкладки, ложные профили и давление «скачать приложение». А по ту сторону часто записанный бот. Поскольку возраст никто не подтверждает, нельзя считать человека в камере взрослым — это риск для обеих сторон.',
      },
      {
        h: 'Что спрашивает Sigo и почему это коротко',
        p: 'Sigo просит почту или телефон, дату рождения и выбранное вами фото; остальное остаётся приватным. Регистрация бесплатна, карту не берут, просмотр профилей и личная переписка не стоят ничего, монеты — добровольно, для подарков и части дополнений. Звонки один-на-один начинаются из уже существующего чата; если минута стоит монет, приложение показывает цену до соединения.',
      },
    ],
    faqs: [
      {
        q: 'Можно ли пользоваться Sigo без регистрации?',
        a: 'Нет. Sigo — для взрослых 18 и старше, поэтому каждый разговор начинается с реального аккаунта и подтверждения возраста. Регистрация бесплатна, занимает около минуты и не требует способа оплаты.',
      },
      {
        q: 'Зачем другие сайты предлагают видеочат без регистрации?',
        a: 'Отказ от регистрации — самый быстрый способ показать вам рекламу. Плата — анонимность обеих сторон: без проверки возраста, без профиля, без репутации и без следа модерации, когда кто-то переходит границу.',
      },
      {
        q: 'Нужна ли карта, чтобы попробовать Sigo?',
        a: 'Нет. Скачать, зарегистрироваться, смотреть профили и писать сообщения бесплатно. Пакеты монет и подписка VIP добровольны и покупаются внутри приложения через App Store или Google Play, цена видна до оплаты.',
      },
    ],
  },

  ar: {
    noRegisterVideoChat: {
      slug: 'dardisha-video-bidon-tasjil',
      label: 'دردشة فيديو بدون تسجيل',
      title: 'دردشة فيديو بدون تسجيل: ما الذي ينجح فعلاً | Sigo',
      desc: 'تبحث عن دردشة فيديو بدون تسجيل؟ كيف تعمل هذه المواقع بلا حساب، وما الذي تخسره من خصوصيتك، والطريق المجانية 18+ للحديث مع بالغين.',
      h1: 'دردشة فيديو بدون تسجيل: ما الذي ينجح فعلاً.',
      intro: 'من يبحث عن هذا يريد الشيء نفسه: كاميرا وشخصا في الجهة الأخرى وبلا استمارة. تشرح هذه الصفحة ما تعطيه دردشة الفيديو بلا حساب بالفعل، وما تكلّفك من خصوصيتك، وكيف يُبنى حديث يريده الطرفان.',
      angle: 'إن كنت ما زلت ترفض الاستمارات',
      angleP: 'دردشة الفيديو بلا تسجيل موجودة، لكنها بث عام غير مراقب من الغرباء بلا تحقق من العمر وبلا أثر للحظر. البالغون الذين يتركونها يذكرون السبب نفسه: لا أحد في الجهة الأخرى مطالب بالمساءلة. الحساب المجاني يستغرق دقيقة، وهو أرخص طبقة حماية متاحة.',
      faqQA: [
        'إذن هل توجد دردشة فيديو بلا تسجيل نهائيا؟',
        'نعم، في مواقع العشوائية غير المراقبة، وهذه هي المشكلة بعينها: لا تحقق من العمر، لا سمعة، ولا نتيجة للحظر. تختار Sigo تسجيلا قصيرا: حساب مجاني 18+ بلا بطاقة، حتى يقبل من تحدثه هو أيضا بالمساءلة.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'dardisha-video-bidon-tahmil',
      label: 'دردشة فيديو بدون تحميل',
      title: 'دردشة فيديو بدون تحميل تطبيق: الإجابة الصريحة',
      desc: 'تريد دردشة فيديو بدون تحميل تطبيق؟ تعمل Sigo في المتصفح على sigochat.com/app بالحساب المجاني نفسه 18+، بلا بطاقة وبلا تثبيت وبلا كاميرا إجبارية.',
      h1: 'دردشة فيديو بدون تحميل تطبيق: ما هو حقيقي.',
      intro: 'دردشة الفيديو من المتصفح موجودة، وSigo تقدمها: يفتح sigochat.com/app على الهاتف أو الحاسوب بالحساب نفسه. ما غير موجود هو دردشة فيديو مع غرباء بلا تسجيل إطلاقا؛ هذا لا يحدث إلا في مواقع العشوائية غير المراقبة.',
      angle: 'ما الذي يبقى في نسخة المتصفح',
      angleP: 'لا يُنقَص شيء لأجل المتصفح. المحادثة الخاصة والصور والرسائل الصوتية وترجمة الرسائل داخل المحادثة والمكالمات الفردية تعمل على sigochat.com/app بالرصيد نفسه، ويبقى الموجز وغرف المجموعة وغرف البث والمطابقة التلقائية اختيارية. إن كان السبب مساحة التخزين أو جهاز العمل أو اتصالا بطيئا، فإن نسخة الويب تحل ذلك بلا اختصار في الحساب.',
      faqQA: [
        'هل أستطيع استخدام sigochat.com/app على جهاز العمل أو المدرسة؟',
        'يفتح في أي متصفح حديث من دون تثبيت أو صلاحيات مسؤول. تذكّر أن Sigo للبالغين 18+، فإذا كانت الشبكة لديك قواعد محتوى فاستخدم جهازا شخصيا.',
      ],
    },
    quickFacts: ['الحساب يستغرق دقيقة', 'انضمام مجاني بلا بطاقة', 'للبالغين 18+ فقط'],
    sections: [
      {
        h: 'ما هي دردشة الفيديو بلا تسجيل في الواقع',
        p: 'المواقع التي لا تطلب حسابا تحتاج هي الأخرى أن تعرف من أنت، لذلك تفتح جلسة متصفح مؤقتة وتطلب الكاميرا فورا. لا شيء موثّق: لا تأكيد سن ولا ملف شخصي ولا سجل، ولا طريقة موثوقة تربط حسابا بمن أساء التصرف أمام مراقب أو أمام محكمة.',
      },
      {
        h: 'تكلفة لا تراها في الصفحة الأولى',
        p: 'الوصول الفوري المجاني يجب أن يدفعه أحد، لذا تعتمد هذه المواقع إعلانات عدوانية وتحويل تبويبات وحسابات وهمية وإلحاحا على التحميل، وغالبا ما يكون الطرف الآخر تسجيلا آليا. وبما أن أحدا لم يثبت عمره، لا يمكنك افتراض أن من أمامك بالغ، وهذا خطر عليك وعليه.',
      },
      {
        h: 'ما تطلبه Sigo بالمقابل ولماذا هو قليل',
        p: 'تطلب Sigo بريدا أو رقم هاتف وتاريخ ميلاد وصورة تختارها، ويبقى الباقي خاصا. التسجيل مجاني ولا تؤخذ بطاقة، وتصفح الحسابات وكتابة الرسائل الخاصة بلا مقابل، والعملات اختيارية للهدايا وبعض الإضافات. المكالمات فردية وتبدأ من محادثة قائمة؛ وإن كان للدقيقة سعر عملات تعرضه التطبيق قبل الاتصال.',
      },
    ],
    faqs: [
      {
        q: 'هل يمكنني استخدام Sigo من دون تسجيل؟',
        a: 'لا. Sigo للبالغين ثمانية عشر عاما فأكثر، لذا يبدأ كل حديث من حساب حقيقي مع تأكيد العمر. التسجيل مجاني ويستغرق دقيقة ولا يطلب وسيلة دفع.',
      },
      {
        q: 'لماذا تقدم مواقع أخرى دردشة فيديو بلا تسجيل؟',
        a: 'حذف التسجيل هو أسرع طريقة لعرض إعلان عليك. الثمن هو مجهولية الطرفين: لا تحقق من العمر، لا ملف، لا سمعة، ولا أثر مراقبة حين يتجاوز أحدهم الحد.',
      },
      {
        q: 'هل أحتاج بطاقة لتجربة Sigo؟',
        a: 'لا. التحميل والتسجيل وتصفح الحسابات والرسائل مجانية. رزم العملات والاشتراك الاختياري VIP يشترى داخل التطبيق عبر App Store أو Google Play، ويظهر السعر قبل الدفع.',
      },
    ],
  },

  id: {
    noRegisterVideoChat: {
      slug: 'video-chat-tanpa-daftar',
      label: 'video chat tanpa daftar',
      title: 'Video Chat Tanpa Daftar: Apa yang Benar-Benar Berlaku | Sigo',
      desc: 'Mencari video chat tanpa daftar? Bagaimana situs tanpa akun sebenarnya bekerja, apa yang dikorbankan dari privasimu, dan jalan gratis 18+ untuk mengobrol.',
      h1: 'Video chat tanpa daftar: apa yang benar-benar berlaku.',
      intro: 'Yang mencari ini biasanya ingin hal yang sama: kamera, orang di seberang, dan tanpa formulir. Halaman ini menjelaskan apa yang benar-benar diberikan video chat tanpa akun, apa yang hilang dari privasimu, dan bagaimana percakapan yang diinginkan kedua orang dibuat.',
      angle: 'Kalau kamu tetap tidak mau formulir',
      angleP: 'Video chat tanpa daftar memang ada, tapi itu siaran publik tanpa moderasi: tanpa cek usia dan tanpa konsekuensi kalau kamu dilarang. Dewasa yang meninggalkannya menyebut alasan yang sama: tidak ada satu pun di seberang yang harus bertanggung jawab. Akun gratis butuh satu menit dan itu lapisan perlindungan termurah yang ada.',
      faqQA: [
        'Jadi ada video chat tanpa daftar sama sekali?',
        'Ada, di situs rulet tanpa moderasi, dan justru itu masalahnya: usia tidak diverifikasi, reputasi tidak disimpan, dan banned tidak berakibat. Sigo memilih daftar singkat: akun 18+ gratis tanpa kartu, supaya orang di seberangmu juga bersedia dimintai tanggung jawab.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-tanpa-unduh',
      label: 'video chat tanpa unduh',
      title: 'Video Chat Tanpa Unduh Aplikasi: Jawaban Jujur | Sigo',
      desc: 'Ingin video chat tanpa unduh aplikasi? Sigo berjalan di browser lewat sigochat.com/app dengan akun 18+ gratis yang sama, tanpa kartu, tanpa install, kamera tidak dipaksa.',
      h1: 'Video chat tanpa unduh aplikasi: yang benar ada.',
      intro: 'Video chat lewat browser itu nyata, dan Sigo punya: sigochat.com/app terbuka dari HP atau laptop dengan akun yang sama seperti aplikasi. Yang tidak nyata adalah video chat dengan orang asing tanpa daftar sama sekali — itu cuma ada di situs rulet tanpa moderasi.',
      angle: 'Apa yang tetap ada di versi web',
      angleP: 'Tidak ada yang dipangkas untuk browser. Chat pribadi, foto, pesan suara, terjemahan pesan di dalam chat, dan panggilan satu-satu berjalan di sigochat.com/app dengan saldo yang sama; feed, ruang grup, ruang live, dan auto-match tetap opsional. Kalau alasanmu penyimpanan, perangkat kerja, atau koneksi lambat, versi web menyelesaikannya tanpa jalan pintas akun.',
      faqQA: [
        'Bisakah sigochat.com/app dipakai di perangkat kantor atau sekolah?',
        'Halaman terbuka di browser modern mana pun tanpa install dan tanpa izin administrator. Ingat bahwa Sigo aplikasi dewasa 18+, jadi kalau jaringanmu punya aturan konten, pakai perangkat pribadi.',
      ],
    },
    quickFacts: ['Akun sekitar satu menit', 'Gratis, tanpa kartu', 'Hanya dewasa 18+'],
    sections: [
      {
        h: 'Sebenarnya video chat tanpa daftar itu apa',
        p: 'Situs yang tidak minta akun tetap harus tahu siapa kamu, jadi mereka memakai sesi browser sementara dan langsung meminta akses kamera. Tidak ada yang terverifikasi: tanpa konfirmasi usia, tanpa profil, tanpa riwayat, dan tanpa cara andal bagi moderator atau hukum untuk menautkan akun dengan orang yang melanggar.',
      },
      {
        h: 'Biaya yang tidak ditulis di beranda',
        p: 'Akses instan yang gratis harus dibayar seseorang, karena itu halaman seperti ini memasang iklan agresif, tab yang mengalihkan, profil palsu, dan dorongan mengunduh. Di seberang sering ada bot rekaman. Karena tidak ada yang membuktikan usia, kamu tidak bisa menganggap orang di kamera itu dewasa — risikonya untuk kalian berdua.',
      },
      {
        h: 'Yang ditanya Sigo, dan kenapa singkat',
        p: 'Sigo meminta email atau nomor, tanggal lahir, dan satu foto yang kamu pilih; sisanya tetap privat. Daftar itu gratis, kartu tidak diambil, melihat profil dan mengirim pesan privat tidak berbayar, dan koin tetap opsional untuk hadiah serta sebagian ekstra. Panggilan bersifat satu-satu dan mulai dari chat yang sudah ada; kalau ada tarif koin per menit, aplikasi menampilkannya sebelum tersambung.',
      },
    ],
    faqs: [
      {
        q: 'Bisakah saya memakai Sigo tanpa daftar?',
        a: 'Tidak. Sigo untuk usia 18 ke atas, jadi setiap percakapan dimulai dari akun nyata dengan konfirmasi usia. Pendaftaran gratis, sekitar satu menit, dan tidak meminta metode pembayaran.',
      },
      {
        q: 'Kenapa situs lain menawarkan video chat tanpa daftar?',
        a: 'Menghilangkan pendaftaran adalah cara tercepat menampilkan iklan kepadamu. Yang ditukar adalah anonimitas kedua sisi: tanpa cek usia, tanpa profil, tanpa reputasi, dan tanpa jejak moderasi saat seseorang melewati batas.',
      },
      {
        q: 'Perlu kartu kredit untuk mencoba Sigo?',
        a: 'Tidak. Unduh, daftar, melihat profil, dan mengobrol gratis. Paket koin dan langganan VIP bersifat opsional dan dibeli di dalam aplikasi lewat App Store atau Google Play, dengan harga tampil sebelum bayar.',
      },
    ],
  },

  fil: {
    noRegisterVideoChat: {
      slug: 'video-chat-na-walang-register',
      label: 'video chat na walang register',
      title: 'Video Chat Na Walang Register: Ano ang Talagang Gumagana | Sigo',
      desc: 'Naghahanap ng video chat without registering? Alamin kung paano gumagana ang site na walang account, ang gastos sa privacy, at ang libreng 18+ na paraan.',
      h1: 'Video chat na walang register: ano ang talagang gumagana.',
      intro: 'Ang naghahanap nito ay gusto ng parehong bagay: kamera, may kausap, at walang form. Ipinapaliwanag ng pahinang ito kung ano ang tunay na ibinibigay ng video chat na walang account, kung ano ang kinukuha sa privacy mo, at paano gumagana ang usapan na parehong gusto ng dalawa.',
      angle: 'Kung ayaw mo pa rin ng form',
      angleP: 'May video chat na walang register, pero ito ay stream ng estranghero na walang moderation, walang age check, at walang kahihinatnan ang ban. Ang mga adultong umalis dito ay madalas magbigay ng iisang dahilan: walang sinusumbongan sa kabilang panig. Ang libreng account ay isang minuto lang at ito ang pinakamura ng proteksyon.',
      faqQA: [
        'May video chat nga ba na walang register?',
        'Oo, sa mga roulette site na walang moderation, at doon nasa problema: walang niverify na edad, walang reputasyon, walang saysay ang ban. Pinili ng Sigo na maikli ang sign-up — libreng 18+ account na walang card — para handa ring managot ang kausap mo.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-na-walang-download',
      label: 'video chat na walang download',
      title: 'Video Chat Na Walang I-download na App: Ang Tugot na Sagot',
      desc: 'Gusto ng video chat without downloading? Ang Sigo ay tumatakbo sa browser sa sigochat.com/app, parehong libreng 18+ account, walang card, walang install, hindi sapilitan ang camera.',
      h1: 'Video chat na walang i-download na app: ang tunay na posible.',
      intro: 'Totoo ang video chat sa browser, at mayroon ang Sigo: bumubukas ang sigochat.com/app sa phone o laptop gamit ang parehong account. Ang hindi totoo ay ang video chat sa estranghero nang walang anumang sign-up — iyon ay nangyayari lang sa roulette site na walang moderation.',
      angle: 'Ang nananatili sa web version',
      angleP: 'Walang binabawasan para sa browser. Ang private chat, litrato, voice note, pagsasalin ng mensahe sa loob ng chat, at one-to-one na tawag ay gumagana sa sigochat.com/app na may parehong balance; optional pa rin ang feed, group room, live room at auto-match. Kung dahilan mo ay storage, device sa trabaho, o mabagal na koneksyon, sinasagot ito ng web app nang walang account shortcut.',
      faqQA: [
        'Pwede bang gamitin ang sigochat.com/app sa device sa trabaho o eskwelahan?',
        'Mabubuksan ito sa kahit anong modernong browser nang walang install o admin rights. Tandaan na 18+ ang Sigo, kaya kung may content rules ang network mo, gamitin ang personal device.',
      ],
    },
    quickFacts: ['Account: isang minuto lang', 'Libre, walang card', '18+ adultong lamang'],
    sections: [
      {
        h: 'Ano talaga ang video chat na walang register',
        p: 'Ang site na walang account ay kailangang malaman pa rin kung sino ka, kaya pansamantalang browser session ang gamit nito at agad mong ibinibigay ang kamera. Walang naaaverify: walang age confirmation, walang profile, walang history, at walang maaasahang paraan na iugnay ang account sa masamang asal.',
      },
      {
        h: 'Ang gastos na hindi nakasulat sa unang pahina',
        p: 'May kailangang bayaran sa agad at libreng access, kaya karaniwang maingay ang ads, may tabs na nirere-route, pekeng profile, at pinipilit mag-download. Madalas bot na may recording ang kabilang panig. Dahil walang nagpapatunay ng edad, hindi mo dapat isipin na adulto ang nasa camera — panganib ito sa inyong dalawa.',
      },
      {
        h: 'Ang hinihingi ng Sigo, at kung bakit maiikli',
        p: 'Humihingi ang Sigo ng email o numero, birthday, at litratong ikaw ang pipiliin; ang iba ay nananatiling private. Libre ang sign-up, walang kinukuhang card, libre ang pag-browse ng profile at private message, at optional lang ang coins sa regalo at ilang extras. Ang tawag ay one-to-one at nagsisimula sa usapan; kung may bayad sa bawat minuto sa coins, ipinapakita ito ng app bago mag-connect.',
      },
    ],
    faqs: [
      {
        q: 'Pwede bang gamitin ang Sigo nang hindi nagre-register?',
        a: 'Hindi. Para sa 18+ ang Sigo, kaya bawat usapan ay nagsisimula sa tunay na account na may age confirmation. Libre ang sign-up, isang minuto lang, at walang kailangang payment method.',
      },
      {
        q: 'Bakit may nag-aalok ng video chat without registering?',
        a: 'Ang pagtanggal ng sign-up ay pinakamabilis na paraan para magpakita ng ad sa iyo. Ang palitan: anonymity ng dalawang panig — walang age check, walang profile, walang reputasyon, walang moderation record kapag may lumabis.',
      },
      {
        q: 'Kailangan ko bang mag-credit card para subukan ang Sigo?',
        a: 'Hindi. Libre ang pag-download, pag-sign up, pag-browse ng profile, at pag-chat. Ang coin packages at VIP subscription ay optional at binibili sa loob ng app sa App Store o Google Play, may presyo bago magbayad.',
      },
    ],
  },

  ms: {
    noRegisterVideoChat: {
      slug: 'video-chat-tanpa-daftar',
      label: 'video chat tanpa daftar',
      title: 'Video Chat Tanpa Daftar: Apa yang Sebenarnya Berjalan | Sigo',
      desc: 'Cari video chat tanpa daftar? Bagaimana laman tanpa akaun berfungsi, apa yang ditanggung oleh privasi anda, dan jalan percuma 18+ untuk berbual dengan dewasa.',
      h1: 'Video chat tanpa daftar: apa yang sebenarnya berjalan.',
      intro: 'Orang yang mencari ini mahukan perkara yang sama: kamera, seseorang di satu lagi pihak, dan tanpa borang. Halaman ini menjelaskan apa yang benar-benar diberikan oleh video chat tanpa akaun, apa yang hilang daripada privasi anda, dan bagaimana perbualan yang kedua-dua dewasa mahukan dibina.',
      angle: 'Jika anda tetap tidak mahu borang',
      angleP: 'Video chat tanpa daftar memang ada, tetapi ia adalah aliran orang asing tanpa moderation, tanpa pengesahan umur dan tanpa kesan jika anda diharamkan. Dewasa yang meninggalkannya menyebut sebab yang sama: tiada siapa di satu lagi pihak yang perlu bertanggung jawab. Akaun percuma mengambil satu minit dan itu lapisan perlindungan paling murah.',
      faqQA: [
        'Jadi ada video chat tanpa langsung mendaftar?',
        'Ada, di laman rolet tanpa moderation, dan di situ masalahnya: umur tidak disahkan, reputasi tidak disimpan dan sekatan tiada ertinya. Sigo memilih pendaftaran yang ringkas: akaun 18+ percuma tanpa kad, supaya orang di hadapan anda juga bersetuju untuk bertanggung jawab.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-tanpa-install',
      label: 'video chat tanpa install',
      title: 'Video Chat Tanpa Muat Turun App: Jawaban Jujur | Sigo',
      desc: 'Mahu video chat tanpa muat turun aplikasi? Sigo berjalan dalam pelayar di sigochat.com/app dengan akaun 18+ percuma yang sama — tanpa kad, tanpa pasang, kamera tidak dipaksa.',
      h1: 'Video chat tanpa muat turun aplikasi: apa yang nyata.',
      intro: 'Video chat dalam pelayar itu nyata, dan Sigo mempunyainya: sigochat.com/app dibuka daripada telefon atau komputer dengan akaun yang sama seperti aplikasi. Yang tidak nyata ialah video chat dengan orang asing tanpa sebarang pendaftaran — itu hanya berlaku di laman rolet tanpa moderation.',
      angle: 'Apa yang kekal dalam versi web',
      angleP: 'Tiada apa dipangkas untuk pelayar. Sembang privasi, foto, nota suara, terjemahan mesej dalam sembang dan panggilan satu-satu berjalan di sigochat.com/app dengan baki yang sama; feed, bilik kumpulan, bilik langsung dan padanan automatik kekal pilihan. Jika sebab anda storan, peranti kerja atau sambungan lambat, versi web menyelesaikannya tanpa jalan pintas akaun.',
      faqQA: [
        'Bolehkah sigochat.com/app digunakan pada peranti pejabat atau sekolah?',
        'Ia dibuka dalam mana-mana pelayar moden tanpa pemasangan dan tanpa hak pentadbir. Ingat bahawa Sigo aplikasi dewasa 18+, jadi jika rangkaian anda ada peraturan kandungan, gunakan peranti peribadi.',
      ],
    },
    quickFacts: ['Akaun lebih kurang satu minit', 'Percuma, tanpa kad', 'Hanya dewasa 18+'],
    sections: [
      {
        h: 'Apa sebenarnya video chat tanpa daftar itu',
        p: 'Laman yang tidak meminta akaun tetap perlu tahu siapa anda, jadi ia menggunakan sesi pelayar sementara dan terus meminta akses kamera. Tiada apa disahkan: tiada pengesahan umur, tiada profil, tiada sejarah, dan tiada cara yang boleh dipercayai untuk menghubungkan akaun dengan orang yang melakukan kesalahan.',
      },
      {
        h: 'Kos yang tidak ditulis di halaman utama',
        p: 'Akses serta-merta yang percuma mesti ada yang bayar, sebab itu laman seperti ini memuatkan iklan yang agresif, tab yang dilencongkan, profil palsu dan dorongan memuat turun. Di satu lagi pihak selalunya bot rakaman. Oleh sebab tiada siapa membuktikan umur, anda tidak boleh menganggap orang dalam kamera itu dewasa — risikonya untuk kedua-dua pihak.',
      },
      {
        h: 'Apa yang Sigo tanya, dan kenapa ia ringkas',
        p: 'Sigo meminta e-mel atau nombor, tarikh lahir dan satu foto yang anda pilih; selebihnya kekal privasi. Mendaftar itu percuma, kad tidak diambil, melihat profil dan menghantar mesej privasi tidak membayar, dan syiling tetap pilihan untuk hadiah serta sebahagian ekstra. Panggilan adalah satu-satu dan bermula daripada sembang yang sedia ada; jika ada kadar syiling seminit, aplikasi menunjukkannya sebelum bersambung.',
      },
    ],
    faqs: [
      {
        q: 'Bolehkah saya menggunakan Sigo tanpa mendaftar?',
        a: 'Tidak. Sigo untuk umur 18 ke atas, jadi setiap perbualan bermula daripada akaun sebenar dengan pengesahan umur. Pendaftaran percuma, lebih kurang satu minit, dan tidak meminta kaedah pembayaran.',
      },
      {
        q: 'Kenapa laman lain tawarkan video chat tanpa daftar?',
        a: 'Membuang pendaftaran ialah cara paling cepat untuk menunjuk iklan kepada anda. Yang ditukar ialah keanoniman kedua-dua pihak: tanpa pemeriksaan umur, tanpa profil, tanpa reputasi dan tanpa rekod moderation apabila seseorang melampaui batas.',
      },
      {
        q: 'Perlu kad kredit untuk mencuba Sigo?',
        a: 'Tidak. Memuat turun, mendaftar, melihat profil dan bersembang adalah percuma. Pakej syiling dan langganan VIP adalah pilihan dan dibeli dalam aplikasi melalui App Store atau Google Play, dengan harga dipaparkan sebelum membayar.',
      },
    ],
  },

  fa: {
    noRegisterVideoChat: {
      slug: 'chat-video-bedon-sabt-name',
      label: 'چت ویدیویی بدون ثبت‌نام',
      title: 'چت ویدیویی بدون ثبت‌نام: چه چیزی واقعاً کار می‌کند | Sigo',
      desc: 'دنبال چت ویدیویی بدون ثبت‌نام هستید؟ ببینید سایت‌های بدون حساب چگونه کار می‌کنند، چه بهایی برای حریم خصوصی دارند و راه رایگان ۱۸+ برای گفت‌وگو با بزرگسالان.',
      h1: 'چت ویدیویی بدون ثبت‌نام: چه چیزی واقعاً کار می‌کند.',
      intro: 'هرکه این را جست‌وجو می‌کند یک چیز می‌خواهد: دوربین، فردی در آن‌سوی خط و هیچ فرمی. این صفحه توضیح می‌دهد چت ویدیویی بدون حساب در عمل چه می‌دهد، چه از حریم شما می‌گیرد و گفت‌وگویی که هر دو نفر بخواهند چگونه ساخته می‌شود.',
      angle: 'اگر باز هم فرم نمی‌خواهید',
      angleP: 'چت ویدیویی بدون ثبت‌نام وجود دارد، اما همان پخش بی‌مدیریت از غریبه‌هاست: بدون بررسی سن و بدون پیامد برای بن. بزرگسالانی که آن را ترک می‌کنند معمولاً یک دلیل می‌آورند: هیچ‌کس در آن‌سو پاسخگو نیست. حساب رایگان یک دقیقه وقت می‌گیرد و ارزان‌ترین لایهٔ حفاظت است.',
      faqQA: [
        'پس اصلاً چت ویدیویی بدون ثبت‌نام هست؟',
        'هست، در سایت‌های رولت بدون مدیریت، و مشکل همین‌جاست: سن بررسی نمی‌شود، اعتباری ثبت نمی‌شود و بن هیچ پیامدی ندارد. سیگو ثبت‌نام را کوتاه نگه داشته: یک حساب رایگان ۱۸+ بدون کارت، تا فرد آن‌سو هم پذیرفته باشد پاسخگو باشد.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'chat-video-bedon-nasb',
      label: 'چت ویدیویی بدون نصب',
      title: 'چت ویدیویی بدون نصب اپلیکیشن: پاسخ صادقانه',
      desc: 'چت ویدیویی بدون نصب برنامه می‌خواهید؟ سیگو در مرورگر روی sigochat.com/app با همان حساب رایگان ۱۸+ کار می‌کند؛ بدون کارت، بدون نصب و دوربین اجباری نیست.',
      h1: 'چت ویدیویی بدون نصب اپلیکیشن: کدام واقعی است.',
      intro: 'چت ویدیویی در مرورگر واقعی است و سیگو هم آن را دارد: sigochat.com/app روی گوشی یا لپ‌تاپ با همان حساب باز می‌شود. چیزی که واقعی نیست، چت ویدیویی با غریبه‌ها بدون هیچ ثبت‌نامی است؛ این فقط در سایت‌های رولت بی‌مدیریت رخ می‌دهد.',
      angle: 'آنچه در نسخهٔ وب کم نمی‌شود',
      angleP: 'برای مرورگر چیزی حذف نشده است. گفت‌وگوی خصوصی، عکس، پیام صوتی، ترجمهٔ پیام درون چت و تماس‌های یک‌به‌یک در sigochat.com/app با همان موجودی کار می‌کنند و فید، اتاق گروهی، اتاق زنده و تطبیق خودکار همان‌جا هم اختیاری‌اند. اگر دلیل شما فضای ذخیره‌سازی، دستگاه کاری یا اینترنت کند است، نسخهٔ وب این را بدون میان‌بر حساب‌کاربری حل می‌کند.',
      faqQA: [
        'می‌توانم sigochat.com/app را روی دستگاه محل کار یا مدرسه باز کنم؟',
        'در هر مرورگر مدرنی باز می‌شود و نه نصب لازم دارد و نه دسترسی مدیر. به یاد داشته باشید سیگو برای بزرگسالان ۱۸+ است، پس اگر شبکهٔ شما قانون محتوایی دارد، از دستگاه شخصی استفاده کنید.',
      ],
    },
    quickFacts: ['حساب در حدود یک دقیقه', 'عضویت رایگان، بدون کارت', 'فقط بزرگسالان ۱۸+'],
    sections: [
      {
        h: 'چت ویدیویی بدون ثبت‌نام از نظر فنی چیست',
        p: 'سایتی که حساب نمی‌خواهد باز هم باید بداند شما کیستید، پس یک نشست موقت مرورگر می‌سازد و بی‌درنگ دسترسی دوربین می‌خواهد. هیچ‌چیز راستی‌آزمایی نمی‌شود: نه تأیید سن، نه پروفایل، نه سابقه؛ و راه مطمئنی هم نیست که یک ناظر یا دادگاه حساب را به فرد خطاکار وصل کند.',
      },
      {
        h: 'بهای که در صفحهٔ نخست نوشته نشده',
        p: 'دسترسی فوری و رایگان باید کسی را راضی به پرداخت کند، پس این صفحه‌ها معمولاً تبلیغات پرخاشگر، تب‌های هدایت‌شونده، پروفایل جعلی و اصرار بر نصب دارند و آن‌سو بیشتر یک بات ضبط‌شده است. چون کسی سنش را اثبات نکرده، نمی‌توانید فرض کنید فرد جلوی دوربین بزرگ‌سال است؛ این خطر برای هر دو طرف است.',
      },
      {
        h: 'سیگو در عوض چه می‌پرسد و چرا کوتاه است',
        p: 'سیگو یک ایمیل یا شماره، تاریخ تولد و عکسی که خودتان برمی‌گزیند می‌خواهد و بقیه چیز خصوصی می‌ماند. ثبت‌نام رایگان است، کارتی گرفته نمی‌شود، دیدن پروفایل‌ها و فرستادن پیام خصوصی رایگان است و سکه‌ها فقط برای هدیه و چند افزودنی اختیاری‌اند. تماس‌ها یک‌به‌یک و از یک گفت‌وگوی موجود آغاز می‌شوند؛ اگر تماس هزینهٔ سکه برای هر دقیقه دارد، برنامه پیش از اتصال آن را نشان می‌دهد.',
      },
    ],
    faqs: [
      {
        q: 'آیا می‌توانم بدون ثبت‌نام از سیگو استفاده کنم؟',
        a: 'خیر. سیگو برای بزرگسالان ۱۸ سال به بالاست، پس هر گفت‌وگو با یک حساب واقعی و تأیید سن آغاز می‌شود. ثبت‌نام رایگان است، حدود یک دقیقه طول می‌کشد و روش پرداخت نمی‌خواهد.',
      },
      {
        q: 'چرا سایت‌های دیگر چت ویدیویی بدون ثبت‌نام پیشنهاد می‌دهند؟',
        a: 'حذف ثبت‌نام سریع‌ترین راه برای نمایش یک تبلیغ به شماست. بهایش ناشناس ماندن هر دو طرف است: بدون بررسی سن، بدون پروفایل، بدون اعتبار و بدون ردپای مدیریت وقتی کسی خط را رد می‌کند.',
      },
      {
        q: 'برای امتحان کردن سیگو به کارت نیاز دارم؟',
        a: 'خیر. نصب، ثبت‌نام، دیدن پروفایل‌ها و پیام دادن رایگان است. بسته‌های سکه و اشتراک VIP اختیاری‌اند و درون برنامه از طریق App Store یا Google Play خریداری می‌شوند؛ قیمت پیش از پرداخت دیده می‌شود.',
      },
    ],
  },

  hi: {
    noRegisterVideoChat: {
      slug: 'video-chat-bina-registration',
      label: 'बिना रजिस्ट्रेशन वीडियो चैट',
      title: 'बिना रजिस्ट्रेशन वीडियो चैट: असल में क्या चलता है | Sigo',
      desc: 'बिना रजिस्ट्रेशन वीडियो चैट ढूँढ रहे हैं? देखिए अकाउंट-फ्री साइट कैसे काम करती हैं, इसकी privacy कीमत, और 18+ वयस्कों से बात करने का फ्री तरीका.',
      h1: 'बिना रजिस्ट्रेशन वीडियो चैट: असल में क्या काम करता है।',
      intro: 'जो लोग यह खोजते हैं वे वही चाहते हैं: कैमरा, सामने कोई इंसान और कोई फॉर्म नहीं। यह पेज समझाता है कि बिना अकाउंट की वीडियो चैट असल में क्या देती है, इसकी privacy कीमत क्या है, और ऐसी बातचीत कैसे बनती है जि दोनों वयस्क चाहते हों।',
      angle: 'अगर आप फिर भी कोई फॉर्म नहीं चाहते',
      angleP: 'बिना रजिस्ट्रेशन वाली वीडियो चैट मौजूद है, पर वह बिना मॉडरेशन वाले अजनबियों का सार्वजनिक बहाव है: न उम्र की जाँच, न बैन का कोई असर। इसे छोड़ने वाले वयस्क वही कारण बताते हैं कि सामने वाला किसी चीज़ के लिए जवाबदेह नहीं। फ्री अकाउंट एक मिनट में बन जाता है और यह सबसे सस्ता सुरक्षा-परत है।',
      faqQA: [
        'तो क्या बिल्कुल बिना रजिस्ट्रेशन की वीडियो चैट है?',
        'हाँ, मॉडरेशन-रहित रूलेट साइट्स पर, और यही समस्या है: न उम्र सत्यापन, न प्रतिष्ठा, न बैन का कोई नतीजा। Sigo ने साइन-अप छोटा रखा है — एक फ्री 18+ अकाउंट, कार्ड के बिना — ताकि सामने वाला भी जवाबदेही स्वीकार करे।',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-bina-download',
      label: 'बिना डाउनलोड वीडियो चैट',
      title: 'बिना ऐप डाउनलोड वीडियो चैट: ईमानदार जवाब | Sigo',
      desc: 'बिना डाउनलोड वीडियो चैट चाहिए? Sigo ब्राउज़र में sigochat.com/app पर चलती है, वही फ्री 18+ अकाउंट — न कार्ड, न इंस्टॉल, न ज़बरदस्ती कैमरा।',
      h1: 'बिना ऐप डाउनलोड वीडियो चैट: क्या असली है।',
      intro: 'ब्राउज़र में वीडियो चैट असली है, और Sigo के पास भी है: sigochat.com/app फोन या लैपटॉप पर उसी अकाउंट से खुलता है। जो असली नहीं है वह अजनबियों से बिना साइन-अप वीडियो चैट है — वह सिर्फ मॉडरेशन-रहित रूलेट साइट्स पर होता है।',
      angle: 'वेब संस्करण में क्या बरकरार रहता है',
      angleP: 'ब्राउज़र के लिए कुछ भी काटा नहीं गया। प्राइवेट चैट, फोटो, वॉइस नोट, चैट के अंदर मैसेज अनुवाद और वन-टू-वन कॉल sigochat.com/app पर उसी बैलेंस से चलते हैं; फीड, ग्रुप रूम, लाइव रूम और ऑटो-मैच वहीं भी वैकल्पिक रहते हैं। अगर कारण स्टोरेज, काम का डिवाइस या धीमा नेट है, तो वेब संस्करण बिना अकाउंट शॉर्टकट इसे हल करता है।',
      faqQA: [
        'क्या मैं sigochat.com/app काम या स्कूल के डिवाइस पर चला सकता हूँ?',
        'यह किसी भी आधुनिक ब्राउज़र में खुल जाता है, न इंस्टॉल चाहिए न एडमिन अधिकार। याद रखें Sigo 18+ वयस्कों के लिए है, इसलिए नेटवर्क पर content नियम हों तो निजी डिवाइस इस्तेमाल करें।',
      ],
    },
    quickFacts: ['अकाउंट लगभग एक मिनट', 'फ्री साइन-अप, कार्ड नहीं', 'सिर्फ 18+ वयस्क'],
    sections: [
      {
        h: 'बिना रजिस्ट्रेशन की वीडियो चैट तकनीकी रूप से क्या है',
        p: 'जिस साइट को अकाउंट नहीं चाहिए उसे फिर भी जानना होगा कि आप कौन हैं, इसलिए वह अस्थायी ब्राउज़र सेशन बनाती है और तुरंत कैमरा एक्सेस माँगती है। कुछ भी वेरिफाई नहीं होता: न उम्र, न प्रोफ़ाइल, न हिस्ट्री; और कोई भी अनुचित व्यवहार करने वाले को अकाउंट से जोड़ने का भरोसेमंद रास्ता नहीं।',
      },
      {
        h: 'लागत जो होमपेज पर लिखी नहीं मिलती',
        p: 'मुफ़्त और तुरंत एक्सेस किसी को तो चुकाना होगा, इसलिए ऐसी पेज आक्रामक विज्ञापन, रीडायरेक्ट होने वाले टैब, नकली प्रोफ़ाइल और डाउनलोड का दबाव रखती हैं। सामने अक्सर रिकॉर्डिंग बॉट होता है। चूँकि किसी ने उम्र साबित नहीं की, आप मान नहीं सकते कि कैमरे पर व्यक्ति वयस्क है — जोखिम दोनों के लिए है।',
      },
      {
        h: 'Sigo बदले में क्या पूछता है, और क्यों छोटा है',
        p: 'Sigo एक ई-मेल या नंबर, जन्म तिथि और वह फोटो माँगता है जि आप चुनते हैं; बाकी सब निजी रहता है। साइन-अप फ्री है, कार्ड नहीं लिया जाता, प्रोफ़ाइल देखना और प्राइवेट मैसेज भेजना मुफ़्त है, और कॉइन सिर्फ़ उपहार व कुछ एक्स्ट्रा के लिए वैकल्पिक हैं। कॉल वन-टू-वन होते हैं और मौजूदा चैट से शुरू, और अगर मिनट का कॉइन रेट है तो ऐप कनेक्ट होने से पहले दिखाता है।',
      },
    ],
    faqs: [
      {
        q: 'क्या मैं Sigo बिना रजिस्टर किए इस्तेमाल कर सकता हूँ?',
        a: 'नहीं। Sigo 18 और उससे ऊपर वयस्कों के लिए है, इसलिए हर बातचीत सच अकाउंट और उम्र सत्यापन से शुरू होती है। रजिस्ट्रेशन फ्री है, एक मिनट लगता है और कोई भुगतान माध्यम नहीं माँगता।',
      },
      {
        q: 'दूसरी साइटें बिना रजिस्ट्रेशन वीडियो चैट क्यों देती हैं?',
        a: 'साइन-अप हटाना आपको विज्ञापन दिखाने का सबसे तेज़ तरीका है। सौदा दोनों तरफ की गुमनामी है: न उम्र जाँच, न प्रोफ़ाइल, न प्रतिष्ठा, और सीमा पार होने पर मॉडरेशन का कोई रिकॉर्ड नहीं।',
      },
      {
        q: 'Sigo आज़माने के लिए क्रेडिट कार्ड ज़रूरी है?',
        a: 'नहीं। डाउनलोड, साइन-अप, प्रोफ़ाइल देखना और चैट करना मुफ़्त है। कॉइन पैक और VIP सब्सक्रिप्शन वैकल्पिक हैं और ऐप के अंदर App Store या Google Play से खरीदे जाते हैं; कीमत भुगतान से पहले दिखती है।',
      },
    ],
  },

  th: {
    noRegisterVideoChat: {
      slug: 'video-chat-mai-ton-long-thabien',
      label: 'วิดีโอแชทไม่ต้องลงทะเบียน',
      title: 'วิดีโอแชทไม่ต้องลงทะเบียน: อะไรที่ทำได้จริง | Sigo',
      desc: 'กำลังหาวิดีโอแชทไม่ต้องลงทะเบียน? ดูว่าเว็บที่ไม่ต้องมีบัญชีทำงานอย่างไร ต้องแลกความเป็นส่วนตัวแค่ไหน และทางฟรี 18+ สำหรับผู้ใหญ่',
      h1: 'วิดีโอแชทไม่ต้องลงทะเบียน: สิ่งที่ทำได้จริง',
      intro: 'คนที่ค้นคำนี้ต้องการสิ่งเดียวกัน คือกล้อง อีกคนอยู่ปลายทาง และไม่มีฟอร์มให้กรอกหน้านี้เล่าว่าวิดีโอแชทไร้บัญชีให้อะไรจริง ๆ และแลกกับความเป็นส่วนตัวอย่างไร',
      angle: 'ถ้ายังอยากไร้ฟอร์ม',
      angleP: 'วิดีโอแชทไม่ต้องลงทะเบียนมีอยู่จริง แต่เป็นสตรีมสาธารณะของคนแปลกหน้าที่ไม่มีการดูแล ไม่ตรวจอายุ และไม่มีผลอะไรเมื่อถูกแบน ผู้ใหญ่ที่ออกไปมักบอกเหตุผลเดียวกันว่าไม่มีใครอีกฝั่งต้องรับผิดชอบต่ออะไร บัญชีฟรีใช้เวลาหนึ่งนาทีและเป็นชั้นป้องกันที่ถูกที่สุด',
      faqQA: [
        'แล้วมีวิดีโอแชทที่ไม่ต้องสมัครเลยไหม',
        'มีในเว็บรูเล็ตที่ไม่มีการดูแล และนั่นคือปัญหา: ไม่ยืนยันอายุ ไม่เก็บชื่อเสียง การแบนไม่มีผล Sigo เลือกให้สมัครสั้น ๆ คือบัญชีฟรี 18+ โดยไม่ขอการ์ด เพื่อให้คนที่คุยด้วยยอมรับผิดชอบต่อตัวเองด้วย',
      ],
    },
    noDownloadVideoChat: {
      slug: 'video-chat-mai-ton-load',
      label: 'แชทวิดีโอไม่ต้องโหลดแอป',
      title: 'แชทวิดีโอไม่ต้องโหลดแอป: คำตอบตรงไปตรงมา',
      desc: 'อยากแชทวิดีโอโดยไม่ต้องดาวน์โหลดแอป Sigo ใช้งานในเบราว์เซอร์ที่ sigochat.com/app ด้วยบัญชีฟรี 18+ เดิม ไม่ต้องใช้การ์ด ไม่ต้องติดตั้ง และไม่ได้บังคับกล้อง',
      h1: 'แชทวิดีโอไม่ต้องโหลดแอป: สิ่งที่มีอยู่จริง',
      intro: 'การคุยวิดีโอในเบราว์เซอร์มีอยู่จริง และ Sigo ก็มี sigochat.com/app เปิดได้จากมือถือหรือโน้ตบุ๊กด้วยบัญชีเดียวกับแอป สิ่งที่ไม่มีคือวิดีโอแชทกับคนแปลกหน้าแบบไม่ต้องสมัครเลย ซึ่งมีแต่ในเว็บรูเล็ตที่ไม่มีการดูแล',
      angle: 'สิ่งที่เวอร์ชันเว็บยังได้ครบ',
      angleP: 'ไม่มีการตัดอะไรสำหรับเบราว์เซอร์ แชทส่วนตัว รูปภาพ ข้อความเสียง การแปลข้อความในแชท และการโทรแบบหนึ่งต่อหนึ่งทำงานบน sigochat.com/app ด้วยยอดคงเหลือเดียวกัน ฟีด ห้องกลุ่ม ห้องสด และการจับคู่อัตโนมัติยังเป็นทางเลือกตามเดิม',
      faqQA: [
        'ใช้ sigochat.com/app บนเครื่องของงานหรือโรงเรียนได้ไหม',
        'เปิดได้ในเบราว์เซอร์ทันสมัยทั่วไปโดยไม่ต้องติดตั้งและไม่ต้องมีสิทธิ์ผู้ดูแล จำไว้ว่า Sigo สำหรับผู้ใหญ่ 18+ หากเครือข่ายมีกฎเนื้อหาให้ใช้เครื่องส่วนตัว',
      ],
    },
    quickFacts: ['สมัครราวหนึ่งนาที', 'ฟรี ไม่ต้องใช้การ์ด', 'สำหรับผู้ใหญ่ 18+ เท่านั้น'],
    sections: [
      {
        h: 'วิดีโอแชทไม่ต้องลงทะเบียนคืออะไรในทางเทคนิค',
        p: 'เว็บที่ไม่ขอบัญชีก็ยังต้องรู้ว่าใครเป็นใคร จึงใช้เซสชันเบราว์เซอร์ชั่วคราวและขอใช้กล้องทันที ไม่มีการยืนยันใด ๆ ทั้งอายุ โปรไฟล์ หรือประวัติ และไม่มีทางที่ผู้ดูแลหรือศาลจะเชื่อมบัญชีกับคนที่ทำพฤติกรรมไม่เหมาะสม',
      },
      {
        h: 'ราคาที่ไม่ได้เขียนไว้หน้าแรก',
        p: 'การเข้าใช้ทันทีแบบฟรีต้องมีคนจ่าย เว็บแบบนี้จึงเต็มไปด้วยโฆษณารบกวน แท็บที่เปลี่ยนเส้นทาง โปรไฟล์ปลอม และแรงกดดันให้ติดตั้งแอป และอีกฝั่งมักเป็นบอทบันทึกภาพ เมื่อไม่มีใครยืนยันอายุ คุณจึงสมมติไม่ได้ว่าคนในกล้องเป็นผู้ใหญ่ ซึ่งเสี่ยงต่อทั้งสองฝ่าย',
      },
      {
        h: 'Sigo ขออะไรแทน และทำไมจึงสั้น',
        p: 'Sigo ขออีเมลหรือเบอร์โทรศัพท์ วันเกิด และรูปที่คุณเลือกเอง ที่เหลือเป็นส่วนตัว การสมัครฟรี ไม่เรียกรับบัตร การดูโปรไฟล์และส่งแชทส่วนตัวไม่มีค่าใช้จ่าย ส่วนคอยน์เป็นทางเลือกสำหรับของขวัญและฟีเจอร์บางอย่าง การโทรเป็นแบบหนึ่งต่อหนึ่งเริ่มจากแชทเดิม และถ้ามีอัตราคอยน์ต่อนาที แอปจะแสดงก่อนเชื่อมต่อ',
      },
    ],
    faqs: [
      {
        q: 'ใช้ Sigo โดยไม่ต้องลงทะเบียนได้ไหม',
        a: 'ไม่ได้ Sigo สำหรับอายุ 18 ปีขึ้นไป ทุกบทสนทนาจึงเริ่มจากบัญชีจริงที่ยืนยันอายุ การสมัครฟรี ใช้เวลาประมาณหนึ่งนาที และไม่ขอวิธีชำระเงิน',
      },
      {
        q: 'ทำไมเว็บอื่นเสนอวิดีโอแชทไม่ต้องลงทะเบียน',
        a: 'การตัดขั้นตอนสมัครเป็นวิธีเร็วที่สุดในการแสดงโฆษณา แลกกับความเป็นนิรนามของทั้งสองฝั่ง ไม่ตรวจอายุ ไม่มีโปรไฟล์ ไม่มีชื่อเสียง และไม่มีบันทึกการดูแลเมื่อมีคนล้ำเส้น',
      },
      {
        q: 'ต้องใส่บัตรเครดิตเพื่อลอง Sigo ไหม',
        a: 'ไม่ต้อง การดาวน์โหลด สมัครสมาชิก ดูโปรไฟล์ และส่งข้อความฟรี แพ็กคอยน์และ VIP เป็นทางเลือก ซื้อในแอปผ่าน App Store หรือ Google Play และแสดงราคาก่อนชำระ',
      },
    ],
  },

  ja: {
    noRegisterVideoChat: {
      slug: 'touroku-nashi-video-chat',
      label: '登録なしビデオチャット',
      title: '登録なしビデオチャット: 実際にできること | Sigo',
      desc: '登録なしビデオチャットを探す前に。アカウントなしのサイトが内部でどう動き、プライバシーにどんな代償があり、大人18+が無料で始められるのかを、やさしく説明します。',
      h1: '登録なしビデオチャット: 実際にできること。',
      intro: 'この言葉を検索する人が望むものは同じです。カメラ、相手の人間、そしてフォームを書かないこと。このページでは、アカウントなしのビデオチャットが現実に何をくれるのか、その代わりに何を奪うのかを説明します。',
      angle: 'それでもフォームが嫌な方へ',
      angleP: '登録なしのビデオチャットは存在します。ただし未監視の他人の公開流れで、年齢確認もなければ、BANされても何も残りません。やめる大人は同じ理由を挙げます。向こう側は誰にも責任を負っていない。無料アカウントは1分で、もっとも安い防御です。',
      faqQA: [
        'では登録ゼロのビデオチャットは本当にある?',
        '未監視のルーレットサイトにあります。そこに問題があります。年齢確認も評判記録もBANの結果もない。Sigo は登録を短くする道を選びました。カード不要の無料 18+ アカウントで、相手も自分について説明する責任を引き受けます。',
      ],
    },
    noDownloadVideoChat: {
      slug: 'app-nashi-video-tsuuwa',
      label: 'アプリなしビデオ通話',
      title: 'アプリなしビデオ通話: 正直な答え | Sigo',
      desc: 'アプリなしビデオ通話なら、Sigo はブラウザで sigochat.com/app から同じ無料 18+ アカウントで使えます。カードもインストールも不要で、カメラは強制しません。',
      h1: 'アプリなしビデオ通話: 何が本当か。',
      intro: 'ブラウザでのビデオ通話は実在し、Sigo にもあります。sigochat.com/app はスマホでもパソコンでも同じアカウントで開けます。存在しないのは、登録ゼロで他人とビデオ通話する仕組みで、これは未監視のルーレットサイトだけです。',
      angle: 'ウェブ版で削られるもの',
      angleP: 'ブラウザ向けに機能は削っていません。プライベートチャット、写真、ボイスメッセージ、チャット内翻訳、1対1の通話は sigochat.com/app でも同じ残高で動き、フィードもグループルームもライブ配信も自動マッチも任意のままです。容量、会社の端末、回線が理由なら、ウェブ版はアカウントの抜け道なしで応えます。',
      faqQA: [
        '会社の端末や学校の端末で sigochat.com/app は使えますか?',
        'モダンなブラウザならインストールも管理者権限も不要で開けます。Sigo は 18+ のサービスなので、ネットワークにコンテンツ規則があれば個人端末を使ってください。',
      ],
    },
    quickFacts: ['アカウント作成は約1分', '無料でカード不要', '大人18+限定'],
    sections: [
      {
        h: '登録なしビデオチャットの正体',
        p: 'アカウントを聞かないサイトも、相手が誰かは把握する必要があります。そのためブラウザの一時セッションを使い、すぐカメラ許可を求めます。確認されるものは何もありません。年齢も、プロフィールも、履歴もなくなり、モデレーターが違反者を特定する手掛かりも残りません。',
      },
      {
        h: 'トップページに書かれない代償',
        p: '即時で無料の接続には誰かが払う必要があります。こうしたページは攻撃的な広告、外部へ飛ぶタブ、偽プロフィール、アプリ導入の圧力を強め、相手側は録画ボットのことが多い。誰も年齢を証明していないため、画面の相手が大人だと前提できません。リスクは双方にあります。',
      },
      {
        h: 'Sigo が代わりに聞くこと、そして短さ',
        p: 'Sigo が尋ねるのはメールまたは電話番号、誕生日、あなたが選ぶ写真だけです。ほかは非公開のまま。登録は無料でカードは預からず、プロフィール閲覧とプライベートメッセージは無料、コインはギフトと一部の追加機能のための任意です。通話は1対1で既存のチャットから始まり、分数コイン課金があれば接続前に表示します。',
      },
    ],
    faqs: [
      {
        q: '登録なしで Sigo は使えますか?',
        a: '使えません。Sigo は 18 歳以上のサービスで、すべての会話は年齢確認済みの実アカウントから始まります。登録は無料で、約1分、支払い方法は求めません。',
      },
      {
        q: 'なぜ他サイトは登録なしビデオチャットを掲げるのですか?',
        a: '登録を外すのが広告を見せる最短ルートだからです。引き換えは双方の匿名性で、年齢確認も評判もモデレーション記録もなくなります。',
      },
      {
        q: '試すのにクレジットカードが必要ですか?',
        a: '不要です。ダウンロード、登録、プロフィール閲覧、メッセージは無料。コインパックと VIP は任意で、アプリ内で App Store または Google Play から買い、支払前に価格が表示されます。',
      },
    ],
  },

  ko: {
    noRegisterVideoChat: {
      slug: 'hoejoep-eopsi-vidio-chat',
      label: '회원가입 없이 영상채팅',
      title: '회원가입 없이 영상채팅: 실제로 되는 것 | Sigo',
      desc: '회원가입 없이 영상채팅을 찾나요? 계정 없는 사이트가 돌아가는 방식, 개인정보 비용, 그리고 성인이 무료로 시작하는 방법을 솔직하게 정리했습니다.',
      h1: '회원가입 없이 영상채팅: 실제로 되는 것.',
      intro: '이걸 검색하는 사람은 같은 것을 원합니다. 카메라, 상대, 그리고 작성할 양식 없음. 이 페이지는 계정 없는 영상채팅이 실제로 무엇을 주는지, 대신 무엇을 빼앗는지, 둘 다 동의하는 대화는 어떻게 시작하는지를 설명합니다.',
      angle: '그래도 양식이 싫다면',
      angleP: '회원가입 없는 영상채팅은 있습니다. 다만 관리되지 않는 낯선 사람의 공개 스트림이고, 나이 확인도, 차단된 뒤의 결과도 없습니다. 떠나는 성인들은 같은 이유를 말합니다. 상대편은 아무에게도 책임을 지지 않는다는 것. 무료 계정은 1분이고 가장 값싼 보호막입니다.',
      faqQA: [
        '그렇다면 가입이 전혀 없는 영상채팅이 있나요?',
        '관리 없는 룰렛 사이트에 있습니다. 그리고 그게 문제입니다. 나이 확인도, 평판도, 차단 효과도 없습니다. Sigo 는 가입을 짧게 가는 쪽을 골랐습니다. 카드 없는 무료 18+ 계정으로 상대도 설명할 책임을 받아들입니다.',
      ],
    },
    noDownloadVideoChat: {
      slug: 'seolchi-eopsi-vidio-tonghwa',
      label: '설치 없이 영상통화',
      title: '설치 없이 영상통화: 솔직한 답변 | Sigo',
      desc: '앱 설치 없이 영상통화를 원한다면 Sigo 를 브라우저에서 sigochat.com/app 으로 같은 무료 18+ 계정으로 쓰면 됩니다. 카드도 설치도 필요 없고 카메라를 강요하지 않습니다.',
      h1: '앱 설치 없이 영상통화: 진짜 있는 것.',
      intro: '브라우저 영상통화는 실재하고 Sigo 에게도 있습니다. sigochat.com/app 은 스마트폰에서도 노트북에서도 같은 계정으로 열립니다. 존재하지 않는 것은 가입 0명으로 낯선 사람과 하는 영상통화이며, 이는 관리 없는 룰렛 사이트뿐입니다.',
      angle: '웹 버전에서 줄어드는 것',
      angleP: '브라우저라고 기능을 줄이지 않았습니다. 개인 채팅, 사진, 음성 메모, 채팅 안 메시지 번역과 1:1 통화가 sigochat.com/app 에서 같은 잔액으로 동작하고, 피드와 그룹룸과 라이브와 자동 매칭도 그대로 선택 사항입니다. 저장 공간, 회사 기기, 느린 회선이 이유라면 웹 버전이 계정 지름길 없이 해결합니다.',
      faqQA: [
        'sigochat.com/app 을 회사나 학교 기기에서 써도 되나요?',
        '모든 현대 브라우저에서 설치나 관리자 권한 없이 열립니다. Sigo 는 18+ 서비스가므로 네트워크에 콘텐츠 규정이 있다면 개인 기기를 사용하세요.',
      ],
    },
    quickFacts: ['계정 만들기 약 1분', '무료 가입, 카드 없음', '18+ 성인만'],
    sections: [
      {
        h: '기술적으로 회원가입 없는 영상채팅이란',
        p: '계정을 묻지 않는 사이트도 당신이 누구인지 알아야 하므로 임시 브라우저 세션을 쓰고 즉시 카메라 권한을 요구합니다. 확인되는 것이 없습니다. 나이도, 프로필도, 이력도 남지 않고, 운영자나 법이 위반자를 계정으로 연결할 수단도 없습니다.',
      },
      {
        h: '첫 화면에 없는 비용',
        p: '즉시 무료 접근은 누군가 지불해야 하므로 이런 페이지는 공격적인 광고, 다른 창으로 빠지는 링크, 가짜 프로필, 설치 압박으로 운영되고 상대는 녹화 봇인 경우가 많습니다. 아무도 나이를 증명하지 않으므로 화면 속 상대가 성인이라고 가정할 수 없습니다. 위험은 양쪽 모두에 있습니다.',
      },
      {
        h: 'Sigo 가 대신 묻는 것, 그리고 짧은 이유',
        p: 'Sigo 는 이메일이나 전화번호, 생년월일, 직접 고른 사진만 묻고 나머지는 비공개로 둡니다. 가입은 무료이고 카드를 받지 않으며, 프로필 보기와 개인 메시지는 돈이 들지 않고 코인은 선물과 일부 부가 기능을 위한 선택입니다. 통화는 1:1 이고 기존 채팅에서 시작하며, 분당 코인 요금이 있으면 연결 전에 표시합니다.',
      },
    ],
    faqs: [
      {
        q: '가입 없이 Sigo 를 쓸 수 있나요?',
        a: '안 됩니다. Sigo 는 18세 이상 서비스이므로 모든 대화가 나이 확인을 거친 실제 계정에서 시작합니다. 가입은 무료이고 약 1분이며 결제 수단을 요구하지 않습니다.',
      },
      {
        q: '다른 사이트는 왜 가입 없는 영상채팅을 내걸까요?',
        a: '가입을 없애는 것이 광고를 보여주는 가장 빠른 길이기 때문입니다. 대가는 양쪽의 익명성으로, 나이 확인도 프로필도 평판도 관리 기록도 남지 않습니다.',
      },
      {
        q: '시험 삼아 쓰려면 신용카드가 필요한가요?',
        a: '필요 없습니다. 다운로드, 가입, 프로필 보기, 채팅은 무료입니다. 코인 팩과 VIP 구독은 선택이고 앱 안에서 App Store 또는 Google Play 로 구매하며 가격은 지불 전에 보입니다.',
      },
    ],
  },

  zh: {
    noRegisterVideoChat: {
      slug: 'wu-xu-zhu-ce-shipin-liao-tian',
      label: '无需注册视频聊天',
      title: '无需注册视频聊天: 实际能用什么 | Sigo',
      desc: '在找无需注册的视频聊天? 这一页说清没有账号的网站在背后如何运作、要付出多少隐私代价, 以及成年人用免费 18+ 账号开始聊的最短路径, 还包括浏览器里不用下载的部分。',
      h1: '无需注册视频聊天: 实际能用什么。',
      intro: '搜这个词的人想要的是同一件事: 摄像头、对面的人、不要填表。这一页说明没有账号的视频聊天到底给了什么、要从你的隐私里拿走什么, 以及怎样开始一段双方都愿意的对话。',
      angle: '如果你仍然不想填任何表',
      angleP: '没有注册的视频聊天确实存在, 但那是无人审核的陌生人公开流: 不验年龄, 封号也没有后果。离开它的成年人给出的理由都一样: 对面没有人需要为任何事负责。免费账号只要一分钟, 也是最便宜的一层保护。',
      faqQA: [
        '那到底有没有完全不注册的视频聊天?',
        '有, 在无人审核的轮盘网站上, 而问题正在这里: 年龄不核实, 信誉不记录, 封禁没有意义。Sigo 选择把注册做短 —— 一个免费的 18+ 账号, 不收银行卡, 让对面的人也接受被问责。',
      ],
    },
    noDownloadVideoChat: {
      slug: 'wu-xu-xia-zai-shipin-tonghua',
      label: '免下载视频通话',
      title: '免下载视频通话: 诚实的回答 | Sigo',
      desc: '想要免下载的视频通话? Sigo 在浏览器 sigochat.com/app 运行, 使用同一个免费 18+ 账号 —— 不要银行卡, 不用安装, 也不强制开摄像头。',
      h1: '免下载视频通话: 哪一部分是真的。',
      intro: '浏览器里的视频通话是真的, Sigo 也有: sigochat.com/app 在手机或电脑上用同一账号打开。不真实的是零注册和陌生人视频通话 —— 那只存在于无人审核的轮盘网站。',
      angle: '网页版少了什么',
      angleP: '浏览器版没有砍功能。私聊、照片、语音消息、聊天内翻译和一对一通话在 sigochat.com/app 用同一个余额运行; 动态、群聊房、直播房和自动匹配在网页端仍然是可选。如果原因是存储空间、公司设备或网络慢, 网页版不用账号捷径就能解决。',
      faqQA: [
        '能在公司或学校的设备上用 sigochat.com/app 吗?',
        '任何现代浏览器都能打开, 不需要安装也不需要管理员权限。请记住 Sigo 只面向 18+ 成年人; 如果网络有内容规定, 请用个人设备。',
      ],
    },
    quickFacts: ['注册约一分钟', '免费加入, 不要银行卡', '仅限 18+ 成年人'],
    sections: [
      {
        h: '无需注册的视频聊天在技术上是什么',
        p: '不问账号的网站仍然需要知道你是谁, 所以它用临时浏览器会话, 并马上索取摄像头权限。没有任何东西被验证: 没有年龄确认, 没有资料, 没有记录, 审核者或法庭也没有可靠办法把账号和行为人连在一起。',
      },
      {
        h: '首页不会写的代价',
        p: '即时免费总要有人付钱, 所以这类页面往往挂着激进广告、跳走的新标签、假资料提示和安装催促, 对面常见的是录制机器人。既然没有人证明年龄, 你就不能假设镜头里的人是成年人 —— 风险对双方都存在。',
      },
      {
        h: 'Sigo 只要什么, 为什么这么短',
        p: 'Sigo 只要邮箱或手机号、出生日期和一张你选的照片, 其余都保持私密。注册免费, 不采集银行卡, 查看资料和发私聊不收费, 硬币只用于礼物和部分附加功能且完全可选。通话是一对一且从已有聊天发起; 若按分钟计硬币, 应用在接通前就显示价格。',
      },
    ],
    faqs: [
      {
        q: '我能不注册就用 Sigo 吗?',
        a: '不能。Sigo 面向 18 岁及以上的成年人, 所以每段对话都从完成年龄确认的真实账号开始。注册免费, 大约一分钟, 不需要支付方式。',
      },
      {
        q: '为什么别家提供无需注册的视频聊天?',
        a: '去掉注册是给你看广告最快的方式。代价是双方的匿名: 不核年龄, 没有资料, 没有信誉, 有人越界时也没有审核记录。',
      },
      {
        q: '试用 Sigo 需要信用卡吗?',
        a: '不需要。下载、注册、看资料、发消息都免费。硬币包和 VIP 订阅是可选的, 在应用内通过 App Store 或 Google Play 购买, 付款前会显示价格。',
      },
    ],
  },
};

// Each page = its own title/description/H1/intro, three shared sections written
// for that language, plus one topic-specific section and FAQ so the two search
// intents ("no account", "no install") are answered differently instead of
// being near-duplicate variants of one page.
export const NO_REG_LANDINGS = Object.entries(COPY).flatMap(([language, cfg]) =>
  NO_REG_TOPICS.map((topic) => {
    const entry = cfg[topic];
    return {
      key: `${language}-${topic}`,
      language,
      topic,
      slug: entry.slug,
      updated: '2026-12-30',
      meta: { title: entry.title, description: entry.desc },
      h1: entry.h1,
      intro: entry.intro,
      quickFacts: cfg.quickFacts,
      sections: [
        ...cfg.sections.map(({ h, p }) => ({ h, p })),
        { h: entry.angle, p: entry.angleP },
      ],
      faqs: [
        ...cfg.faqs.map(({ q, a }) => ({ q, a })),
        { q: entry.faqQA[0], a: entry.faqQA[1] },
      ],
    };
  }),
);

export function noRegistrationPath(language, topic) {
  const cfg = COPY[language] || COPY.en;
  const entry = cfg[topic] || COPY.en[topic];
  return `/${language}/${entry.slug}/`;
}
