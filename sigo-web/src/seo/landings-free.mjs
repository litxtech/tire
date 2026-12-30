// "Free video chat" landing pages in all 17 languages.
// Honest about what is free on Sigo: download, browsing, private messaging,
// optional coins for gifts/extras, per-minute coin rates shown before some calls.

function page(language, slug, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-freeVideo`,
    language,
    topic: 'freeVideo',
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const FREE_VIDEO_LANDINGS = [
  page('en', 'free-video-chat',
    'Free video chat: what is free on Sigo and what coins are for',
    'Free video chat without hidden surprises. See what costs nothing on Sigo, how optional coins work for gifts and extras, and why some calls show a per-minute rate first.',
    'Free video chat: free to start, clear before you spend.',
    'Sigo is free to download, browse and message. Video and voice calls start from inside a private chat when both adults agree, and some calls may show a per-minute coin rate before they connect. This page explains exactly what is free and how optional coins work, so there are no surprises.',
    [
      ['What is free on Sigo', 'Downloading the app, creating an adult 18+ account, browsing nearby profiles by approximate distance, sending private messages and using in-chat translation are free. There is no random camera matching; posting and lives are optional, so you are never pushed into a paid call by surprise.'],
      ['How coins work for calls and extras', 'Coins are an optional in-app balance used for virtual gifts and select extras. If a video call has a per-minute coin rate, that rate is shown before the call connects, so you can decline or stay in text. Store checkout displays the final price for any coin pack you choose.'],
      ['What coins are not', 'Coins are not money, do not earn interest and cannot be cashed out through Sigo; Sigo is a chat app, not a bank. Never buy coins from people outside the official App Store or Google Play listing. Use report and block if anyone asks for payment or codes in chat.'],
    ],
    [
      ['Is Sigo really free?', 'Downloading, browsing, private messaging and chat translation are free. Coins are optional for virtual gifts and extras, and some video calls may show a per-minute coin rate before connecting. You choose whether to continue.'],
      ['Will my card be charged without warning?', 'No. Coin packs are purchased through the App Store or Google Play checkout where you see the price, and a call with a coin rate shows it before you connect.'],
      ['Can I use Sigo without buying coins?', 'Yes. You can download, browse nearby profiles, message privately and translate chats without buying coins. Some features and calls may require coins or a shown rate.'],
    ]
  ),
  page('tr', 'ucretsiz-goruntulu-sohbet',
    'Ücretsiz görüntülü sohbet: Sigo’da neler ücretsiz, coin ne işe yarar?',
    'Sürprizsiz ücretsiz görüntülü sohbet. Sigo’da nelerin ücretsiz olduğunu, isteğe bağlı coin’lerin nasıl çalıştığını ve bazı aramalarda dakika ücretinin neden önce gösterildiğini gör.',
    'Ücretsiz görüntülü sohbet: başlamak ücretsiz, harcamadan önce net.',
    'Sigo’yu indirmek, gezinmek ve mesajlaşmak ücretsizdir. Sesli ve görüntülü arama, iki yetişkin de istediğinde özel sohbetin içinden başlar; bazı aramalar bağlanmadan önce dakika başına coin ücreti gösterebilir. Bu sayfa nelerin ücretsiz olduğunu ve isteğe bağlı coin’lerin nasıl işlediğini net anlatır.',
    [
      ['Sigo’da neler ücretsiz?', 'Uygulamayı indirmek, 18+ yetişkin hesabı açmak, yakınındaki profilleri yaklaşık mesafeyle görmek, özel mesaj göndermek ve sohbet içi çeviriyi kullanmak ücretsizdir. Akış ve canlı yayın isteğe bağlıdır, rastgele kamera eşleşmesi yoktur; böylece ansızın ücretli bir aramaya itilmezsin.'],
      ['Coin’ler arama ve ekstralarda nasıl çalışır?', 'Coin’ler sanal hediyeler ve seçili ekstralar için kullanılan isteğe bağlı bir uygulama bakiyesidir. Bir görüntülü aramanın dakika başına coin ücreti varsa bu ücret arama bağlanmadan önce gösterilir; reddedebilir veya yazışmada kalabilirsin. Seçtiğin coin paketinin son fiyatı mağaza ödeme adımında görünür.'],
      ['Coin’ler ne değildir?', 'Coin’ler para değildir, faiz kazandırmaz ve Sigo üzerinden nakde çevrilemez; Sigo bir banka değil, sohbet uygulamasıdır. Coin’leri resmi App Store veya Google Play dışındaki kişilerden asla satın alma. Sohbette ödeme veya kod isteyen biri olursa bildir ve engelle araçlarını kullan.'],
    ],
    [
      ['Sigo gerçekten ücretsiz mi?', 'İndirmek, gezinmek, özel mesajlaşmak ve sohbet çevirisi ücretsizdir. Coin’ler sanal hediye ve ekstralar için isteğe bağlıdır; bazı görüntülü aramalar bağlanmadan önce dakika başına coin ücreti gösterebilir. Devam edip etmemek senin seçimin.'],
      ['Kartımdan habersiz ücret çekilir mi?', 'Hayır. Coin paketleri fiyatı gördüğün App Store veya Google Play ödeme adımından alınır; coin ücretli bir arama da bağlanmadan önce ücreti gösterir.'],
      ['Coin almadan Sigo’yu kullanabilir miyim?', 'Evet. Coin almadan indirebilir, yakınındaki profilleri görebilir, özel mesajlaşabilir ve sohbetleri çevirebilirsin. Bazı özellikler ve aramalar coin veya gösterilen ücret gerektirebilir.'],
    ]
  ),
  page('es', 'videochat-gratis',
    'Videochat gratis: qué es gratis en Sigo y para qué sirven las monedas',
    'Videochat gratis sin sorpresas. Descubre qué es gratis en Sigo, cómo funcionan las monedas opcionales para regalos y extras, y por qué algunas llamadas muestran una tarifa por minuto.',
    'Videochat gratis: empezar es gratis, claro antes de gastar.',
    'Descargar Sigo, explorar y enviar mensajes es gratis. Las llamadas de voz y vídeo empiezan dentro de un chat privado cuando ambas personas adultas aceptan, y algunas llamadas pueden mostrar una tarifa por minuto en monedas antes de conectar. Esta página explica qué es gratis y cómo funcionan las monedas opcionales.',
    [
      ['Qué es gratis en Sigo', 'Descargar la app, crear una cuenta de adulto 18+, ver perfiles cercanos por distancia aproximada, enviar mensajes privados y usar la traducción en el chat es gratis. No hay muro público, transmisión en vivo ni emparejamiento aleatorio de cámara, así que nunca te empujan a una llamada de pago por sorpresa.'],
      ['Cómo funcionan las monedas en llamadas y extras', 'Las monedas son un saldo opcional dentro de la app para regalos virtuales y extras seleccionados. Si una videollamada tiene tarifa por minuto en monedas, se muestra antes de conectar, y puedes rechazar o seguir por texto. El pago en la tienda muestra el precio final del paquete que elijas.'],
      ['Qué no son las monedas', 'Las monedas no son dinero, no generan intereses y no se pueden cobrar a través de Sigo; Sigo es una app de chat, no un banco. Nunca compres monedas a personas fuera de la lista oficial de App Store o Google Play. Usa reportar y bloquear si alguien pide pagos o códigos en el chat.'],
    ],
    [
      ['¿Sigo es realmente gratis?', 'Descargar, explorar, enviar mensajes privados y traducir chats es gratis. Las monedas son opcionales para regalos virtuales y extras, y algunas videollamadas pueden mostrar una tarifa por minuto en monedas antes de conectar. Tú decides si continúas.'],
      ['¿Me cobrarán sin avisar?', 'No. Los paquetes de monedas se compran en el pago de App Store o Google Play donde ves el precio, y una llamada con tarifa en monedas la muestra antes de conectar.'],
      ['¿Puedo usar Sigo sin comprar monedas?', 'Sí. Puedes descargar, ver perfiles cercanos, enviar mensajes privados y traducir chats sin comprar monedas. Algunas funciones y llamadas pueden requerir monedas o una tarifa mostrada.'],
    ]
  ),
  page('ar', 'dardasha-fidyv-majaniya',
    'دردشة فيديو مجانية: ما المجاني في Sigo وما وظيفة العملات؟',
    'دردشة فيديو مجانية بلا مفاجآت. تعرف على ما هو مجاني في Sigo، وكيف تعمل العملات الاختيارية للهدايا والإضافات، ولماذا تعرض بعض المكالمات سعر الدقيقة أولاً.',
    'دردشة فيديو مجانية: البداية مجانية والوضوح قبل الإنفاق.',
    'تنزيل Sigo والتصفح وإرسال الرسائل مجاني. تبدأ المكالمات الصوتية والمرئية داخل دردشة خاصة عندما يوافق شخصان بالغان، وقد تعرض بعض المكالمات سعر الدقيقة بالعملات قبل الاتصال. توضح هذه الصفحة ما هو مجاني وكيف تعمل العملات الاختيارية.',
    [
      ['ما هو المجاني في Sigo؟', 'تنزيل التطبيق وإنشاء حساب للبالغين 18+ وتصفح الملفات القريبة حسب المسافة التقريبية وإرسال الرسائل الخاصة واستخدام الترجمة داخل الدردشة مجانية. الحائط العام اختياري أو بث مباشر أو مطابقة كاميرا عشوائية، لذلك لا تُدفع أبداً إلى مكالمة مدفوعة فجأة.'],
      ['كيف تعمل العملات في المكالمات والإضافات؟', 'العملات رصيد اختياري داخل التطبيق للهدايا الافتراضية وإضافات مختارة. إذا كانت لمكالمة فيديو تسعيرة بالعملات لكل دقيقة فتُعرض قبل الاتصال، ويمكنك الرفض أو البقاء في الرسائل. تظهر صفحة الدفع في المتجر السعر النهائي لحزمة العملات التي تختارها.'],
      ['ما ليست العملات؟', 'العملات ليست نقوداً ولا تدر فوائد ولا يمكن صرفها نقداً عبر Sigo؛ Sigo تطبيق دردشة لا بنك. لا تشترِ العملات من أشخاص خارج صفحة App Store أو Google Play الرسمية. استخدم الإبلاغ والحظر إذا طلب أحد مدفوعات أو رموزاً في الدردشة.'],
    ],
    [
      ['هل Sigo مجاني فعلاً؟', 'التنزيل والتصفح والرسائل الخاصة وترجمة الدردشة مجانية. العملات اختيارية للهدايا والإضافات، وقد تعرض بعض مكالمات الفيديو سعر الدقيقة بالعملات قبل الاتصال. القرار لك في المتابعة.'],
      ['هل يُخصم من بطاقتي دون تنبيه؟', 'لا. تُشترى حزم العملات من صفحة الدفع في App Store أو Google Play حيث ترى السعر، والمكالمة ذات التسعيرة تعرضها قبل الاتصال.'],
      ['هل أستخدم Sigo دون شراء عملات؟', 'نعم. يمكنك التنزيل وتصفح الملفات القريبة وإرسال الرسائل وترجمة الدردشة دون شراء عملات. قد تتطلب بعض الميزات والمكالمات عملات أو سعراً معروضاً.'],
    ]
  ),
  page('fil', 'libreng-video-chat',
    'Libreng video chat: ano ang libre sa Sigo at para saan ang coins?',
    'Libreng video chat na walang sorpresa. Tingnan kung ano ang libre sa Sigo, paano gumagana ang opsyonal na coins para sa gifts at extras, at bakit may call na may per-minute rate muna.',
    'Libreng video chat: libre ang simula, malinaw bago gumastos.',
    'Libre ang pag-download, pag-browse at pag-message sa Sigo. Nagsisimula ang voice at video call sa loob ng pribadong chat kapag parehong pumayag ang mga adulto, at ang ilang call ay maaaring magpakita ng per-minute coin rate bago kumonekta. Ipinapaliwanag ng page na ito kung ano ang libre at paano gumagana ang opsyonal na coins.',
    [
      ['Ano ang libre sa Sigo', 'Libre ang pag-download ng app, paggawa ng adultong 18+ account, pagtingin ng malalapit na profile by approximate distance, pag-send ng private message at paggamit ng in-chat translation. Ang feed at ang live rooms ay opsyonal, at hindi awtomatiko ang camera matching, kaya hindi ka basta itutulak sa paid call.'],
      ['Paano gumagana ang coins sa call at extras', 'Ang coins ay opsyonal na balanse sa app para sa virtual gifts at select extras. Kung may per-minute coin rate ang isang video call, ipinapakita ito bago kumonekta, kaya puwede kang tumanggi o manatili sa text. Ipinapakita ng store checkout ang final price ng coin pack na pipiliin mo.'],
      ['Ano ang hindi coins', 'Ang coins ay hindi pera, hindi kumikita ng interes at hindi maaaring i-cash out sa Sigo; ang Sigo ay chat app, hindi bangko. Huwag bumili ng coins sa mga tao sa labas ng opisyal na App Store o Google Play listing. Gamitin ang report at block kung may humihingi ng bayad o code sa chat.'],
    ],
    [
      ['Libre ba talaga ang Sigo?', 'Libre ang pag-download, pag-browse, private messaging at chat translation. Opsyonal ang coins para sa virtual gifts at extras, at ang ilang video call ay maaaring magpakita ng per-minute coin rate bago kumonekta. Ikaw ang magdedesisyon kung magpapatuloy.'],
      ['May pagsingil ba sa card ko nang walang abiso?', 'Wala. Ang coin packs ay binibili sa App Store o Google Play checkout kung saan nakikita ang presyo, at ang call na may coin rate ay ipinapakita ito bago kumonekta.'],
      ['Maaari ba akong gumamit ng Sigo nang hindi bumibili ng coins?', 'Oo. Maaari kang mag-download, tumingin ng malalapit na profile, mag-private message at mag-translate ng chat nang hindi bumibili ng coins. Ang ilang feature at call ay maaaring mangailangan ng coins o ipinakitang rate.'],
    ]
  ),
  page('pt', 'videochat-gratis',
    'Videochat grátis: o que é grátis no Sigo e para que servem as moedas',
    'Videochat grátis sem surpresas. Veja o que não custa nada no Sigo, como funcionam as moedas opcionais para presentes e extras e por que algumas chamadas mostram uma tarifa por minuto.',
    'Videochat grátis: começar é grátis, claro antes de gastar.',
    'Baixar o Sigo, navegar e enviar mensagens é grátis. Chamadas de voz e vídeo começam dentro de um chat privado quando as duas pessoas adultas concordam, e algumas chamadas podem mostrar uma tarifa por minuto em moedas antes de conectar. Esta página explica o que é grátis e como funcionam as moedas opcionais.',
    [
      ['O que é grátis no Sigo', 'Baixar o app, criar uma conta de adulto 18+, ver perfis próximos por distância aproximada, enviar mensagens privadas e usar a tradução no chat é grátis. Não há mural público, transmissão ao vivo ou pareamento aleatório de câmera, então você nunca é empurrado para uma chamada paga de surpresa.'],
      ['Como as moedas funcionam em chamadas e extras', 'As moedas são um saldo opcional no app para presentes virtuais e extras selecionados. Se uma videochamada tiver tarifa por minuto em moedas, ela é mostrada antes de conectar, e você pode recusar ou ficar no texto. O checkout da loja mostra o preço final do pacote escolhido.'],
      ['O que as moedas não são', 'Moedas não são dinheiro, não rendem juros e não podem ser sacadas pelo Sigo; o Sigo é um app de chat, não um banco. Nunca compre moedas de pessoas fora da listagem oficial da App Store ou Google Play. Use denunciar e bloquear se alguém pedir pagamento ou códigos no chat.'],
    ],
    [
      ['O Sigo é realmente grátis?', 'Baixar, navegar, enviar mensagens privadas e traduzir chats é grátis. As moedas são opcionais para presentes virtuais e extras, e algumas videochamadas podem mostrar uma tarifa por minuto em moedas antes de conectar. Você decide se continua.'],
      ['Vou ser cobrado sem aviso?', 'Não. Pacotes de moedas são comprados no checkout da App Store ou Google Play, onde você vê o preço, e uma chamada com tarifa em moedas mostra a tarifa antes de conectar.'],
      ['Posso usar o Sigo sem comprar moedas?', 'Sim. Você pode baixar, ver perfis próximos, enviar mensagens privadas e traduzir chats sem comprar moedas. Alguns recursos e chamadas podem exigir moedas ou uma tarifa mostrada.'],
    ]
  ),
  page('fr', 'chat-video-gratuit',
    'Chat vidéo gratuit : ce qui est gratuit sur Sigo et à quoi servent les pièces',
    'Chat vidéo gratuit sans surprises. Découvrez ce qui est gratuit sur Sigo, les pièces optionnelles pour cadeaux et extras, et pourquoi certains appels affichent un tarif par minute.',
    'Chat vidéo gratuit : commencer est gratuit, clair avant de dépenser.',
    'Télécharger Sigo, parcourir et envoyer des messages est gratuit. Les appels vocaux et vidéo commencent dans un chat privé lorsque les deux adultes sont d’accord, et certains appels peuvent afficher un tarif par minute en pièces avant de se connecter. Cette page explique ce qui est gratuit et comment fonctionnent les pièces optionnelles.',
    [
      ['Ce qui est gratuit sur Sigo', 'Télécharger l’app, créer un compte adulte 18+, parcourir les profils proches par distance approximative, envoyer des messages privés et utiliser la traduction dans le chat est gratuit. Il n’y a ni fil public, ni direct, ni appariement caméra aléatoire : vous n’êtes jamais poussé dans un appel payant par surprise.'],
      ['Comment fonctionnent les pièces pour les appels et extras', 'Les pièces sont un solde optionnel dans l’app pour les cadeaux virtuels et certains extras. Si un appel vidéo a un tarif par minute en pièces, il s’affiche avant la connexion : vous pouvez refuser ou rester par texte. Le paiement en magasin montre le prix final du pack choisi.'],
      ['Ce que les pièces ne sont pas', 'Les pièces ne sont pas de l’argent, ne rapportent pas d’intérêts et ne peuvent pas être encaissées via Sigo ; Sigo est une app de chat, pas une banque. N’achetez jamais de pièces à des personnes hors de la fiche officielle App Store ou Google Play. Utilisez signaler et bloquer si quelqu’un demande un paiement ou un code dans le chat.'],
    ],
    [
      ['Sigo est-il vraiment gratuit ?', 'Télécharger, parcourir, envoyer des messages privés et traduire les chats est gratuit. Les pièces sont facultatives pour les cadeaux virtuels et les extras, et certains appels vidéo peuvent afficher un tarif par minute en pièces avant de se connecter. Vous choisissez de continuer.'],
      ['Ma carte sera-t-elle débitée sans avertissement ?', 'Non. Les packs de pièces s’achètent au paiement App Store ou Google Play où vous voyez le prix, et un appel avec tarif en pièces l’affiche avant la connexion.'],
      ['Puis-je utiliser Sigo sans acheter de pièces ?', 'Oui. Vous pouvez télécharger, voir les profils proches, envoyer des messages privés et traduire les chats sans acheter de pièces. Certaines fonctions et certains appels peuvent demander des pièces ou un tarif affiché.'],
    ]
  ),
  page('de', 'kostenloser-videochat',
    'Kostenloser Videochat: Was bei Sigo gratis ist und wofür Coins gelten',
    'Kostenloser Videochat ohne Überraschungen. Sieh, was bei Sigo gratis ist, wie optionale Coins für Geschenke und Extras funktionieren und warum manche Anrufe einen Minutenpreis zeigen.',
    'Kostenloser Videochat: gratis starten, klar vor dem Ausgeben.',
    'Sigo herunterzuladen, zu browsen und Nachrichten zu senden ist kostenlos. Sprach- und Videoanrufe starten in einem privaten Chat, wenn beide Erwachsenen zustimmen, und manche Anrufe zeigen vor dem Verbinden einen Minutenpreis in Coins. Diese Seite erklärt genau, was gratis ist und wie optionale Coins funktionieren.',
    [
      ['Was bei Sigo kostenlos ist', 'Download der App, ein Konto für Erwachsene ab 18, nahe Profile nach ungefährer Entfernung ansehen, private Nachrichten senden und die Chat-Übersetzung nutzen ist kostenlos. Es gibt einen optionalen Feed, keine verpflichtende Live-Sendung und kein automatisches Kamera-Matching, daher wirst du nie überraschend in einen bezahlten Anruf geschoben.'],
      ['Wie Coins bei Anrufen und Extras funktionieren', 'Coins sind ein optionales Guthaben in der App für virtuelle Geschenke und ausgewählte Extras. Hat ein Videoanruf einen Minutenpreis in Coins, wird er vor dem Verbinden angezeigt; du kannst ablehnen oder im Text bleiben. Der Store-Checkout zeigt den Endpreis des gewählten Coin-Pakets.'],
      ['Was Coins nicht sind', 'Coins sind kein Geld, bringen keine Zinsen und lassen sich über Sigo nicht auszahlen; Sigo ist eine Chat-App, keine Bank. Kaufe Coins nie bei Personen außerhalb des offiziellen App-Store- oder Google-Play-Eintrags. Nutze Melden und Blockieren, wenn jemand im Chat Zahlung oder Codes verlangt.'],
    ],
    [
      ['Ist Sigo wirklich kostenlos?', 'Download, Browsen, private Nachrichten und Chat-Übersetzung sind kostenlos. Coins sind optional für virtuelle Geschenke und Extras, und manche Videoanrufe zeigen vor dem Verbinden einen Minutenpreis in Coins. Du entscheidest, ob du weitermachst.'],
      ['Wird meine Karte ohne Hinweis belastet?', 'Nein. Coin-Pakete kaufst du im App-Store- oder Google-Play-Checkout, wo du den Preis siehst, und ein Anruf mit Coin-Preis zeigt ihn vor dem Verbinden.'],
      ['Kann ich Sigo ohne Coin-Kauf nutzen?', 'Ja. Download, nahe Profile ansehen, private Nachrichten und Chat-Übersetzung gehen ohne Coin-Kauf. Manche Funktionen und Anrufe können Coins oder einen angezeigten Preis erfordern.'],
    ]
  ),
  page('ru', 'besplatnyy-videochat',
    'Бесплатный видеочат: что бесплатно в Sigo и зачем нужны монеты',
    'Бесплатный видеочат без сюрпризов. Узнайте, что в Sigo бесплатно, как работают необязательные монеты для подарков и дополнений и почему у части звонков заранее показана цена за минуту.',
    'Бесплатный видеочат: начать бесплатно, ясно до траты.',
    'Скачать Sigo, просматривать профили и писать сообщения можно бесплатно. Голосовые и видеозвонки начинаются в личном чате, когда оба взрослых согласны, а у некоторых звонков до соединения может показываться цена за минуту в монетах. Здесь мы объясняем, что именно бесплатно и как работают необязательные монеты.',
    [
      ['Что бесплатно в Sigo', 'Скачивание приложения, создание аккаунта для взрослых 18+, просмотр профилей рядом по примерному расстоянию, личные сообщения и перевод в чате бесплатны. Публичная лента — по желанию, прямых эфиров и случайного подбора по камере, поэтому вас не забрасывают в платный звонок неожиданно.'],
      ['Как монеты работают в звонках и дополнениях', 'Монеты — необязательный баланс в приложении для виртуальных подарков и отдельных дополнений. Если у видеозвонка есть цена за минуту в монетах, она показывается до соединения, и вы можете отказаться или остаться в тексте. В магазине при оплате видна итоговая цена выбранного пакета.'],
      ['Чем монеты не являются', 'Монеты — не деньги, не приносят процентов и не выводятся через Sigo; Sigo — приложение для чата, а не банк. Никогда не покупайте монеты у людей вне официальной страницы App Store или Google Play. Используйте жалобы и блокировку, если в чате просят оплату или коды.'],
    ],
    [
      ['Sigo действительно бесплатный?', 'Скачивание, просмотр, личные сообщения и перевод чата бесплатны. Монеты необязательны для виртуальных подарков и дополнений, а некоторые видеозвонки могут показывать цену за минуту в монетах до соединения. Продолжать или нет — решаете вы.'],
      ['Спишут ли с карты без предупреждения?', 'Нет. Пакеты монет покупаются в оплате App Store или Google Play, где видна цена, а звонок с ценой в монетах показывает её до соединения.'],
      ['Можно ли пользоваться Sigo без покупки монет?', 'Да. Можно скачать, смотреть профили рядом, писать личные сообщения и переводить чат без покупки монет. Некоторые функции и звонки могут требовать монеты или показанную цену.'],
    ]
  ),
  page('hi', 'muft-video-chat',
    'मुफ़्त वीडियो चैट: Sigo में क्या मुफ़्त है और सिक्के किस काम आते हैं?',
    'बिना हैरानी वाली मुफ़्त वीडियो चैट। जानें Sigo में क्या मुफ़्त है, उपहार और अतिरिक्त सुविधाओं के लिए वैकल्पिक सिक्के कैसे काम करते हैं और कुछ कॉल में पहले प्रति मिनट दर क्यों दिखती है।',
    'मुफ़्त वीडियो चैट: शुरुआत मुफ़्त, खर्च से पहले साफ़।',
    'Sigo डाउनलोड करना, ब्राउज़ करना और संदेश भेजना मुफ़्त है। वॉइस और वीडियो कॉल निजी चैट के अंदर से तब शुरू होते हैं जब दोनों वयस्क सहमत हों, और कुछ कॉल कनेक्ट होने से पहले प्रति मिनट सिक्कों की दर दिखा सकते हैं। यह पेज बताता है कि क्या मुफ़्त है और वैकल्पिक सिक्के कैसे काम करते हैं।',
    [
      ['Sigo में क्या मुफ़्त है', 'ऐप डाउनलोड करना, 18+ वयस्क खाता बनाना, आसपास की प्रोफ़ाइल अनुमानित दूरी से देखना, प्राइवेट मैसेज भेजना और चैट अनुवाद मुफ़्त हैं। पब्लिक फ़ीड और लाइव प्रसारण वैकल्पिक हैं, रैंडम कैमरा मैचिंग नहीं है, इसलिए आपको अचानक पेड कॉल में नहीं धकेला जाता।'],
      ['कॉल और अतिरिक्त सुविधाओं में सिक्के कैसे काम करते हैं', 'सिक्के वर्चुअल उपहारों और चुनिंदा अतिरिक्त सुविधाओं के लिए ऐप के भीतर वैकल्पिक बैलेंस हैं। यदि किसी वीडियो कॉल की प्रति मिनट सिक्कों में दर है तो वह कनेक्ट होने से पहले दिखती है; आप मना कर सकते हैं या टेक्स्ट में रह सकते हैं। स्टोर चेकआउट में चुने गए सिक्का पैक की अंतिम कीमत दिखती है।'],
      ['सिक्के क्या नहीं हैं', 'सिक्के पैसा नहीं हैं, ब्याज नहीं देते और Sigo से नकद नहीं निकाले जा सकते; Sigo एक चैट ऐप है, बैंक नहीं। आधिकारिक App Store या Google Play लिस्टिंग के बाहर लोगों से कभी सिक्के न खरीदें। चैट में भुगतान या कोड मांगने वाले को रिपोर्ट और ब्लॉक करें।'],
    ],
    [
      ['क्या Sigo वाकई मुफ़्त है?', 'डाउनलोड, ब्राउज़िंग, प्राइवेट मैसेज और चैट अनुवाद मुफ़्त हैं। सिक्के वर्चुअल उपहार और अतिरिक्त सुविधाओं के लिए वैकल्पिक हैं, और कुछ वीडियो कॉल कनेक्ट होने से पहले प्रति मिनट सिक्कों की दर दिखा सकते हैं। आगे बढ़ना या नहीं आपका निर्णय है।'],
      ['क्या मेरे कार्ड से बिना बताए शुल्क लगेगा?', 'नहीं। सिक्का पैक App Store या Google Play चेकआउट से खरीदे जाते हैं जहाँ कीमत दिखती है, और सिक्कों वाली दर वाला कॉल कनेक्ट होने से पहले वह दिखाता है।'],
      ['क्या मैं बिना सिक्के खरीदे Sigo इस्तेमाल कर सकता हूँ?', 'हाँ। बिना सिक्के खरीदे डाउनलोड, आसपास की प्रोफ़ाइल देखना, प्राइवेट मैसेज और चैट अनुवाद कर सकते हैं। कुछ सुविधाओं और कॉल के लिए सिक्के या दिखाई गई दर लग सकती है।'],
    ]
  ),
  page('id', 'video-chat-gratis',
    'Video chat gratis: apa yang gratis di Sigo dan untuk apa koin?',
    'Video chat gratis tanpa kejutan. Lihat apa yang gratis di Sigo, cara koin opsional untuk hadiah dan tambahan, dan kenapa sebagian panggilan menampilkan tarif per menit.',
    'Video chat gratis: mulai gratis, jelas sebelum berbelanja.',
    'Mengunduh Sigo, menjelajah, dan mengirim pesan gratis. Panggilan suara dan video dimulai di dalam chat privat saat kedua orang dewasa setuju, dan sebagian panggilan dapat menampilkan tarif per menit dalam koin sebelum tersambung. Halaman ini menjelaskan apa yang gratis dan cara koin opsional bekerja.',
    [
      ['Apa yang gratis di Sigo', 'Mengunduh aplikasi, membuat akun dewasa 18+, melihat profil terdekat berdasarkan jarak perkiraan, mengirim pesan privat, dan memakai terjemahan di chat adalah gratis. Feed dan siaran langsung bersifat opsional, dan kamera tidak menyala otomatis, jadi Anda tidak pernah didorong ke panggilan berbayar secara tiba-tiba.'],
      ['Cara koin bekerja untuk panggilan dan tambahan', 'Koin adalah saldo opsional di aplikasi untuk hadiah virtual dan tambahan terpilih. Jika panggilan video memiliki tarif per menit dalam koin, tarif itu ditampilkan sebelum tersambung, sehingga Anda bisa menolak atau tetap di teks. Checkout toko menampilkan harga akhir paket koin yang Anda pilih.'],
      ['Koin bukan apa', 'Koin bukan uang, tidak memberi bunga, dan tidak bisa dicairkan lewat Sigo; Sigo adalah aplikasi chat, bukan bank. Jangan pernah membeli koin dari orang di luar halaman resmi App Store atau Google Play. Gunakan laporkan dan blokir jika ada yang meminta pembayaran atau kode di chat.'],
    ],
    [
      ['Apakah Sigo benar-benar gratis?', 'Mengunduh, menjelajah, mengirim pesan privat, dan menerjemahkan chat gratis. Koin opsional untuk hadiah virtual dan tambahan, dan sebagian panggilan video dapat menampilkan tarif per menit dalam koin sebelum tersambung. Anda yang memutuskan melanjutkan atau tidak.'],
      ['Apakah kartu saya ditagih tanpa pemberitahuan?', 'Tidak. Paket koin dibeli di checkout App Store atau Google Play tempat Anda melihat harga, dan panggilan dengan tarif koin menampilkannya sebelum tersambung.'],
      ['Bisakah saya memakai Sigo tanpa membeli koin?', 'Bisa. Anda dapat mengunduh, melihat profil terdekat, mengirim pesan privat, dan menerjemahkan chat tanpa membeli koin. Beberapa fitur dan panggilan mungkin memerlukan koin atau tarif yang ditampilkan.'],
    ]
  ),
  page('th', 'widieochat-fri',
    'วิดีโอแชทฟรี: อะไรฟรีใน Sigo และเหรียญใช้ทำอะไร?',
    'วิดีโอแชทฟรีแบบไม่ต้องเซอร์ไพรส์ ดูว่าอะไรฟรีใน Sigo เหรียญเสริมสำหรับของขวัญและฟีเจอร์เสริมทำงานอย่างไร และทำไมบางคอลจึงแสดงอัตราต่อนาทีก่อน',
    'วิดีโอแชทฟรี: เริ่มต้นฟรี ชัดเจนก่อนใช้จ่าย',
    'การดาวน์โหลด เรียกดู และส่งข้อความใน Sigo ฟรี วิดีโอคอลและเสียงเริ่มจากในแชทส่วนตัวเมื่อทั้งสองฝ่ายที่เป็นผู้ใหญ่ตกลง และบางคอลอาจแสดงอัตราเหรียญต่อนาทีก่อนเชื่อมต่อ หน้านี้อธิบายว่าอะไรฟรีและเหรียญเสริมทำงานอย่างไร',
    [
      ['อะไรฟรีใน Sigo', 'ดาวน์โหลดแอป สร้างบัญชีผู้ใหญ่อายุ 18+ ดูโปรไฟล์ใกล้เคียงตามระยะทางโดยประมาณ ส่งข้อความส่วนตัว และใช้การแปลในแชทฟรี ฟีดสาธารณะเลือกได้ ไลฟ์สด หรือการจับคู่กล้องสุ่ม จึงไม่มีใครดันคุณเข้าคอลเสียเงินโดยไม่รู้ตัว'],
      ['เหรียญทำงานอย่างไรกับคอลและฟีเจอร์เสริม', 'เหรียญเป็นยอดเงินเสริมในแอปสำหรับของขวัญเสมือนและฟีเจอร์เสริมบางอย่าง หากวิดีโอคอลมีอัตราเหรียญต่อนาที จะแสดงก่อนเชื่อมต่อ คุณจึงปฏิเสธหรือคุยต่อด้วยข้อความได้ หน้าร้านแสดงราคาสุดท้ายของแพ็กเหรียญที่เลือก'],
      ['เหรียญไม่ใช่สิ่งใด', 'เหรียญไม่ใช่เงินไม่ออกดอกเบี้ยและไม่สามารถถอนเป็นเงินผ่าน Sigo ได้ Sigo เป็นแอปแชทไม่ใช่ธนาคาร อย่าซื้อเหรียญจากบุคคลนอกหน้าร้าน App Store หรือ Google Play ทางการ ใช้รายงานและบล็อกหากมีคนขอเงินหรือรหัสในแชท'],
    ],
    [
      ['Sigo ฟรีจริงหรือไม่', 'ดาวน์โหลด เรียกดู ส่งข้อความส่วนตัว และแปลแชทฟรี เหรียญเป็นทางเลือกสำหรับของขวัญเสมือนและฟีเจอร์เสริม และบางวิดีโอคอลอาจแสดงอัตราเหรียญต่อนาทีก่อนเชื่อมต่อ คุณเลือกเองว่าจะทำต่อหรือไม่'],
      ['จะมีการตัดเงินบัตรโดยไม่แจ้งเตือนไหม', 'ไม่ แพ็กเหรียญซื้อที่หน้าชำระเงิน App Store หรือ Google Play ซึ่งเห็นราคา และคอลที่มีอัตราเหรียญจะแสดงก่อนเชื่อมต่อ'],
      ['ใช้ Sigo โดยไม่ซื้อเหรียญได้ไหม', 'ได้ คุณดาวน์โหลด ดูโปรไฟล์ใกล้เคียง ส่งข้อความส่วนตัว และแปลแชทได้โดยไม่ซื้อเหรียญ บางฟีเจอร์และคอลอาจต้องใช้เหรียญหรืออัตราที่แสดง'],
    ]
  ),
  page('ja', 'muryo-bideo-chatto',
    '無料ビデオチャット：Sigoで無料の範囲とコインの使い道',
    '予期せぬ課金のない無料ビデオチャット。Sigoで無料の機能、ギフトと追加機能に使う任意のコインの仕組み、一部の通話で先に1分あたりの料金が表示される理由を解説します。',
    '無料ビデオチャット：始めるのは無料、使う前に明確に。',
    'Sigoはダウンロード、閲覧、メッセージ送信が無料です。音声・ビデオ通話は大人二人が同意したとき、非公開チャットの中から始まり、一部の通話は接続前に1分あたりのコイン料金を表示することがあります。このページでは無料範囲と任意のコインの仕組みを明確に説明します。',
    [
      ['Sigoで無料の機能', 'アプリのダウンロード、18歳以上の大人アカウント作成、近くのプロフィールをおおよその距離で閲覧、非公開メッセージの送信、チャット内翻訳の利用は無料です。公開フィード、ライブ配信、ランダムなカメラマッチングはないため、突然有料通話に押し込まれることはありません。'],
      ['通話と追加機能でコインはどう動く', 'コインはバーチャルギフトや一部の追加機能に使う任意のアプリ内残高です。ビデオ通話に1分あたりのコイン料金がある場合は接続前に表示され、拒否したりテキストのまま続けたりできます。選んだコインパックの最終価格はストアの決済画面に表示されます。'],
      ['コインではないもの', 'コインはお金ではなく、利息も付かず、Sigoを通じて換金もできません。Sigoはチャットアプリであり銀行ではありません。公式のApp Store・Google Playページ以外の人からコインを買わないでください。チャットで支払いやコードを求められたら通報とブロックを使いましょう。'],
    ],
    [
      ['Sigoは本当に無料ですか？', 'ダウンロード、閲覧、非公開メッセージ、チャット翻訳は無料です。コインはバーチャルギフトと追加機能のための任意で、一部のビデオ通話は接続前に1分あたりのコイン料金を表示することがあります。続けるかどうかはあなたが選べます。'],
      ['カードから知らないうちに請求されますか？', 'いいえ。コインパックは価格が表示されるApp StoreまたはGoogle Playの決済で購入し、コイン料金のある通話は接続前に料金を表示します。'],
      ['コインを買わずにSigoを使えますか？', 'はい。コインを買わずにダウンロード、近くのプロフィール閲覧、非公開メッセージ、チャット翻訳が使えます。一部の機能や通話にはコインまたは表示された料金が必要な場合があります。'],
    ]
  ),
  page('ko', 'muryo-bidieo-chaeting',
    '무료 영상 채팅: Sigo에서 무료인 것과 코인의 용도',
    '예상치 못한 과금이 없는 무료 영상 채팅. Sigo에서 무료인 기능, 선물과 추가 기능에 쓰이는 선택형 코인의 작동 방식, 일부 통화에서 분당 요금이 먼저 표시되는 이유를 확인하세요.',
    '무료 영상 채팅: 시작은 무료, 지출 전에 명확하게.',
    'Sigo는 다운로드, 탐색, 메시지 전송이 무료입니다. 음성·영상 통화는 두 성인이 동의할 때 비공개 채팅 안에서 시작되며, 일부 통화는 연결 전 분당 코인 요금을 표시할 수 있습니다. 이 페이지는 무엇이 무료인지와 선택형 코인의 작동 방식을 분명히 설명합니다.',
    [
      ['Sigo에서 무료인 것', '앱 다운로드, 18세 이상 성인 계정 생성, 가까운 프로필을 대략적인 거리로 탐색, 비공개 메시지 전송, 채팅 번역 이용은 무료입니다. 공개 피드, 라이브 방송, 무작위 카메라 매칭이 없어 갑자기 유료 통화로 밀려나지 않습니다.'],
      ['통화와 추가 기능에서 코인 작동 방식', '코인은 가상 선물과 일부 추가 기능에 쓰는 선택형 앱 내 잔액입니다. 영상 통화에 분당 코인 요금이 있으면 연결 전에 표시되므로 거절하거나 텍스트로 남을 수 있습니다. 선택한 코인 패키지의 최종 가격은 스토어 결제 화면에 표시됩니다.'],
      ['코인이 아닌 것', '코인은 돈이 아니고 이자를 주지 않으며 Sigo를 통해 현금화할 수 없습니다. Sigo는 은행이 아닌 채팅 앱입니다. 공식 App Store 또는 Google Play 페이지 밖의 사람에게 코인을 사지 마세요. 채팅에서 결제나 코드를 요구하면 신고와 차단을 사용하세요.'],
    ],
    [
      ['Sigo는 정말 무료인가요?', '다운로드, 탐색, 비공개 메시지, 채팅 번역은 무료입니다. 코인은 가상 선물과 추가 기능을 위한 선택이며, 일부 영상 통화는 연결 전 분당 코인 요금을 표시할 수 있습니다. 계속할지는 본인이 결정합니다.'],
      ['카드에서 모르게 결제되나요?', '아니요. 코인 패키지는 가격이 보이는 App Store 또는 Google Play 결제에서 구매하며, 코인 요금이 있는 통화는 연결 전에 요금을 보여 줍니다.'],
      ['코인을 사지 않고 Sigo를 쓸 수 있나요?', '네. 코인을 사지 않고 다운로드, 가까운 프로필 보기, 비공개 메시지, 채팅 번역을 할 수 있습니다. 일부 기능과 통화는 코인 또는 표시된 요금이 필요할 수 있습니다.'],
    ]
  ),
  page('zh', 'mianfei-shipin-liaotian',
    '免费视频聊天：Sigo 哪些免费，金币有什么用？',
    '没有意外扣费的免费视频聊天。了解 Sigo 的免费范围、可选金币如何在礼物和额外功能中使用，以及为什么部分通话在接通前会显示每分钟费率。Sigo 是面向 18 岁以上成人的聊天应用。',
    '免费视频聊天：开始免费，花钱前先看清。',
    'Sigo 下载、浏览和发送消息免费。语音和视频通话在两名成年人同意后从私密聊天中发起，部分通话在接通前可能显示每分钟金币费率。本页清楚说明哪些免费，以及可选金币如何运作。',
    [
      ['Sigo 上免费的内容', '下载应用、创建 18 岁以上成人账户、按大致距离浏览附近资料、发送私密消息以及使用聊天内翻译均免费。这里的动态、直播和随机镜头匹配都是可选功能，因此不会突然把你推进付费通话。'],
      ['金币在通话和额外功能中的用法', '金币是可选的应用内余额，用于虚拟礼物和部分额外功能。如果视频通话有每分钟金币费率，会在接通前显示，你可以拒绝或继续文字聊天。所选金币套餐的最终价格会在应用商店结算页显示。'],
      ['金币不是什么', '金币不是货币，不产生利息，也不能通过 Sigo 提现；Sigo 是聊天应用，不是银行。绝不要向官方 App Store 或 Google Play 页面以外的人购买金币。如有人在聊天中索要付款或验证码，请使用举报和屏蔽。'],
    ],
    [
      ['Sigo 真的免费吗？', '下载、浏览、发送私密消息和聊天翻译免费。金币是可选的，用于虚拟礼物和额外功能；部分视频通话在接通前可能显示每分钟金币费率。是否继续由你决定。'],
      ['会在没有通知的情况下扣款吗？', '不会。金币套餐通过 App Store 或 Google Play 结算购买，你能看到价格；有金币费率的通话也会在接通前显示。'],
      ['不买金币也能使用 Sigo 吗？', '可以。不买金币也能下载、查看附近资料、发送私密消息和翻译聊天。部分功能和通话可能需要金币或显示的费用。'],
    ]
  ),
  page('ms', 'sembang-video-percuma',
    'Sembang video percuma: apa yang percuma di Sigo dan guna syiling?',
    'Sembang video percuma tanpa kejutan. Lihat apa yang percuma di Sigo, cara syiling pilihan untuk hadiah dan tambahan, dan sebab sebahagian panggilan memaparkan kadar seminit.',
    'Sembang video percuma: mula percuma, jelas sebelum berbelanja.',
    'Memuat turun Sigo, melayari dan menghantar mesej adalah percuma. Panggilan suara dan video bermula dalam chat peribadi apabila kedua-dua dewasa bersetuju, dan sebahagian panggilan mungkin memaparkan kadar syiling seminit sebelum bersambung. Halaman ini menerangkan apa yang percuma dan cara syiling pilihan berfungsi.',
    [
      ['Apa yang percuma di Sigo', 'Memuat turun apl, mencipta akaun dewasa 18+, melihat profil berdekatan mengikut jarak anggaran, menghantar mesej peribadi dan menggunakan terjemahan dalam chat adalah percuma. Suapan adalah pilihan, siaran langsung atau padanan kamera rawak, jadi anda tidak pernah ditolak ke panggilan berbayar secara mengejut.'],
      ['Cara syiling berfungsi untuk panggilan dan tambahan', 'Syiling ialah baki pilihan dalam apl untuk hadiah maya dan tambahan terpilih. Jika panggilan video mempunyai kadar syiling seminit, kadar itu dipaparkan sebelum bersambung, jadi anda boleh menolak atau kekal dalam teks. Pembayaran kedai memaparkan harga akhir pek syiling yang dipilih.'],
      ['Syiling bukan apa', 'Syiling bukan wang, tidak memberi faedah dan tidak boleh dikeluarkan tunai melalui Sigo; Sigo ialah aplikasi chat, bukan bank. Jangan sekali-kali membeli syiling daripada orang di luar halaman rasmi App Store atau Google Play. Gunakan lapor dan sekat jika seseorang meminta bayaran atau kod dalam chat.'],
    ],
    [
      ['Adakah Sigo benar-benar percuma?', 'Memuat turun, melayari, menghantar mesej peribadi dan menterjemah chat adalah percuma. Syiling adalah pilihan untuk hadiah maya dan tambahan, dan sebahagian panggilan video mungkin memaparkan kadar syiling seminit sebelum bersambung. Anda tentukan sama ada mahu meneruskan.'],
      ['Adakah kad saya dicaj tanpa pemberitahuan?', 'Tidak. Pek syiling dibeli di pembayaran App Store atau Google Play tempat anda melihat harga, dan panggilan dengan kadar syiling memaparkannya sebelum bersambung.'],
      ['Bolehkah saya menggunakan Sigo tanpa membeli syiling?', 'Boleh. Anda boleh memuat turun, melihat profil berdekatan, menghantar mesej peribadi dan menterjemah chat tanpa membeli syiling. Sesetengah ciri dan panggilan mungkin memerlukan syiling atau kadar yang dipaparkan.'],
    ]
  ),
  page('fa', 'chat-video-rayegan',
    'چت ویدیویی رایگان: چه چیزی در Sigo رایگان است و سکه‌ها به چه کار می‌آیند؟',
    'چت ویدیویی رایگان بدون غافلگیری. ببینید در Sigo چه چیزی رایگان است، سکه‌های اختیاری برای هدایا و امکانات اضافه چگونه کار می‌کنند و چرا برخی تماس‌ها ابتدا نرخ دقیقه‌ای را نشان می‌دهند.',
    'چت ویدیویی رایگان: شروع رایگان، پیش از خرج شفاف.',
    'دانلود Sigo، مرور و ارسال پیام رایگان است. تماس‌های صوتی و ویدیویی وقتی دو بزرگسال موافق باشند از داخل چت خصوصی شروع می‌شوند و برخی تماس‌ها پیش از اتصال ممکن است نرخ سکه در هر دقیقه را نشان دهند. این صفحه توضیح می‌دهد چه چیزی رایگان است و سکه‌های اختیاری چگونه کار می‌کنند.',
    [
      ['چه چیزی در Sigo رایگان است', 'دانلود برنامه، ساخت حساب بزرگسال ۱۸+، دیدن پروفایل‌های نزدیک بر اساس فاصله تقریبی، ارسال پیام خصوصی و استفاده از ترجمه در چت رایگان است. فید عمومی، پخش زنده یا تطبیق دوربین تصادفی وجود ندارد، بنابراین ناگهان به تماس پولی هل داده نمی‌شوید.'],
      ['سکه‌ها در تماس و امکانات اضافه چگونه کار می‌کنند', 'سکه‌ها موجودی اختیاری داخل برنامه برای هدایای مجازی و امکانات اضافه منتخب است. اگر تماس ویدیویی نرخ سکه در هر دقیقه داشته باشد، پیش از اتصال نمایش داده می‌شود و می‌توانید رد کنید یا در پیام‌رسانی بمانید. صفحه پرداخت فروشگاه قیمت نهایی بسته سکه انتخابی را نشان می‌دهد.'],
      ['سکه‌ها چه چیزهایی نیستند', 'سکه‌ها پول نیستند، سود نمی‌دهند و از طریق Sigo قابل برداشت نقدی نیستند؛ Sigo برنامه چت است نه بانک. هرگز سکه را از افراد بیرون صفحه رسمی App Store یا Google Play نخرید. اگر کسی در چت پرداخت یا کد خواست از گزارش و مسدودسازی استفاده کنید.'],
    ],
    [
      ['آیا Sigo واقعاً رایگان است؟', 'دانلود، مرور، پیام خصوصی و ترجمه چت رایگان است. سکه‌ها برای هدایای مجازی و امکانات اضافه اختیاری‌اند و برخی تماس‌های ویدیویی پیش از اتصال نرخ سکه در هر دقیقه را نشان می‌دهند. ادامه دادن با شماست.'],
      ['آیا بدون اطلاع از کارت من پول کم می‌شود؟', 'نه. بسته‌های سکه از پرداخت App Store یا Google Play که قیمت را می‌بینید خریداری می‌شوند و تماس با نرخ سکه آن را پیش از اتصال نشان می‌دهد.'],
      ['آیا می‌توانم بدون خرید سکه از Sigo استفاده کنم؟', 'بله. بدون خرید سکه می‌توانید دانلود کنید، پروفایل‌های نزدیک را ببینید، پیام خصوصی بفرستید و چت را ترجمه کنید. برخی امکانات و تماس‌ها ممکن است سکه یا نرخ نمایش‌داده‌شده بخواهند.'],
    ]
  ),
];
