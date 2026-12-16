// Localized coin, wallet and payout guides for all 17 languages. The copy is
// grounded in Sigo's public Terms, Refund Policy, Cashback Policy and Agency
// Program Policy: coins are optional virtual credit with no cash value, while
// payouts exist only inside the reviewed agency program.

function post(language, slug, title, description, h1, intro, sections, tips) {
  return {
    key: `${language}-coin-wallet-guide`,
    language,
    topic: 'coin-wallet-guide',
    slug,
    date: '2026-12-15',
    updated: '2026-12-15',
    title,
    description,
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    tips,
  };
}

export const COIN_GUIDE_POSTS = [
  // ---------------------------------------------------------------- English
  post(
    'en', 'sigo-coins-wallet-payout-system-explained',
    'Sigo coins, wallet and payout system: how it works',
    'How Sigo Coins, the in-app wallet, cashback and agency payouts really work: optional coins, no cash value, server-tracked history and reviewed payouts. 18+.',
    'Sigo coins, wallet and payout system: how it works.',
    'Sigo is free to use, and coins are an optional layer on top. This guide explains what coins are, how the wallet and coin history work, how promotional cashback is credited, and how creator earnings and agency payouts differ from a bank balance.',
    [
      ['Coins are optional and are not a bank balance', 'Coins are an in-app currency for virtual gifts, paid calls and select extras. They have no cash value, cannot be transferred outside Sigo, cannot be exchanged for money and do not expire. An optional VIP subscription unlocks extra features where available; you can cancel it in your store account. Purchases on iPhone and Android are handled by the App Store or Google Play, which show the final price, currency and taxes before you confirm. Coin sales are only available through the Sigo mobile app on the App Store or Google Play; they cannot be bought on this website.'],
      ['How the wallet and coin history work', 'Your coin balance belongs to your account and stays in sync across iOS, Android and the web app. The wallet records purchases, spends, gifts, refunds and reversals on the server, so your history is not edited by the app on your phone. If promotional cashback is offered, it is credited as bonus coins rather than money — normally within 24 hours after the store confirms payment, and sometimes up to 7 days. Refunds, chargebacks or abuse can reverse cashback.'],
      ['Calls, gifts and earnings', 'Some calls have a per-minute coin price that is shown before you connect, and coins are deducted for connected call time; you are responsible for ending a call. Coins spent on connected time are not refundable except where the law or the Refund Policy requires it. Creators can receive virtual gifts and paid-call earnings, while the agency program adds commission records and payouts for verified teams.'],
      ['Agency payouts are reviewed, not instant withdrawals', 'Payouts are available only to active, verified agencies using a verified payout destination. Commission is recorded in an append-only ledger, and amounts carry an explicit currency. A payout request reserves the amount; finance staff review it, and payment may be processed manually in some countries. A payout is marked paid only when the money has actually been sent and recorded, and methods, minimums and currencies vary by country. Sigo is not a bank and does not provide deposit insurance, interest or investment advice.'],
    ],
    [
      'Treat coins as virtual credit, not money in a bank.',
      'Buy coins only inside the Sigo mobile app through the App Store or Google Play.',
      'Check coin history and the Cashback Policy before contacting support.',
      'Remember that agency payouts require verification and review.',
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  post(
    'tr', 'sigo-coin-cuzdan-banka-odeme-sistemi',
    'Sigo coin, cüzdan ve banka/ödeme sistemi nasıl çalışır?',
    'Sigo Coin, uygulama içi cüzdan, cashback ve ajans ödemeleri nasıl işler? İsteğe bağlı coinler, nakit değer yok, sunucuda tutulan geçmiş ve incelenen ödemeler. 18+.',
    'Sigo coin, cüzdan ve banka/ödeme sistemi nasıl çalışır?',
    'Sigo ücretsiz kullanılır; coinler isteğe bağlı bir ek katmandır. Bu rehber coinlerin ne olduğunu, cüzdan ve coin geçmişinin nasıl çalıştığını, kampanya cashback’inin nasıl yüklendiğini ve içerik üretici kazançları ile ajans ödemelerinin banka hesabından neden farklı olduğunu anlatır.',
    [
      ['Coins isteğe bağlıdır, banka bakiyesi değildir', 'Coinler sanal hediyeler, ücretli aramalar ve seçili ekstralar için uygulama içi para birimidir. Nakit değeri yoktur, Sigo dışına transfer edilemez, parayla değiştirilemez ve süresi dolmaz. İsteğe bağlı VIP abonelik, sunulduğu yerlerde ek özellikler açar; mağaza hesabından iptal edilebilir. iPhone ve Android’de satın almalar App Store veya Google Play üzerinden yapılır; mağaza onaydan önce son fiyatı, para birimini ve vergileri gösterir. Coin satışları yalnızca Sigo mobil uygulamasında App Store veya Google Play üzerinden yapılır; bu web sitesinde satın alınamaz.'],
      ['Cüzdan ve coin geçmişi nasıl çalışır?', 'Coin bakiyen hesabına bağlıdır ve iOS, Android ile web uygulamasında eşitlenir. Cüzdan; satın almaları, harcamaları, hediyeleri, iadeleri ve geri almaları sunucuda kaydeder; geçmiş telefonundaki uygulamadan değiştirilemez. Kampanya cashback’i sunulursa para olarak değil bonus coin olarak yüklenir: normalde mağaza ödemeyi onayladıktan sonra 24 saat içinde, bazen 7 güne kadar sürebilir. İade, ters ibraz veya kötüye kullanım cashback’i geri alabilir.'],
      ['Aramalar, hediyeler ve kazançlar', 'Bazı aramalarda bağlanmadan önce gösterilen dakikalık coin fiyatı vardır ve bağlı görüşme süresi için coin düşülür; aramayı bitirmek senin sorumluluğundadır. Bağlı sürede harcanan coinler kanun veya İade Politikası gerektirmediği sürece iade edilmez. İçerik üreticileri sanal hediye ve ücretli arama kazancı alabilir; ajans programı doğrulanmış ekipler için komisyon kaydı ve ödeme imkânı ekler.'],
      ['Ajans ödemeleri incelenir, anında çekim değildir', 'Ödemeler yalnızca aktif, doğrulanmış ajanslara ve doğrulanmış ödeme hedefine yapılır. Komisyon ekleme yöntemiyle büyüyen bir deftere kaydedilir ve tutarlar açık para birimiyle tutulur. Ödeme talebi tutarı rezerve eder; finans ekibi inceler ve bazı ülkelerde ödeme elle işlenebilir. Ödeme ancak para gerçekten gönderilip kaydedildiğinde “ödendi” sayılır; yöntemler, alt limitler ve para birimleri ülkeye göre değişir. Sigo bir banka değildir; mevduat güvencesi, faiz veya yatırım tavsiyesi sunmaz.'],
    ],
    [
      'Coini bankadaki para değil, sanal kredi olarak gör.',
      'Coinleri yalnızca Sigo mobil uygulaması içinden resmi App Store veya Google Play üzerinden satın al.',
      'Destekle görüşmeden önce coin geçmişine ve Cashback Politikası’na bak.',
      'Ajans ödemelerinin doğrulama ve inceleme gerektirdiğini unutma.',
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  post(
    'es', 'monedas-sigo-cartera-pagos-como-funciona',
    'Monedas Sigo, cartera y pagos: cómo funciona el sistema',
    'Cómo funcionan las monedas Sigo, la cartera de la app, el cashback y los pagos a agencias: monedas opcionales, sin valor en efectivo, historial en servidor y pagos revisados. 18+.',
    'Monedas Sigo, cartera y pagos: cómo funciona el sistema.',
    'Sigo es gratis y las monedas son una capa opcional. Esta guía explica qué son las monedas, cómo funcionan la cartera y el historial, cómo se acredita el cashback promocional y por qué las ganancias de creadores y los pagos a agencias no son una cuenta bancaria.',
    [
      ['Las monedas son opcionales y no son un saldo bancario', 'Las monedas son una moneda dentro de la app para regalos virtuales, llamadas de pago y extras seleccionados. No tienen valor en efectivo, no se transfieren fuera de Sigo, no se cambian por dinero y no caducan. Una suscripción VIP opcional desbloquea funciones extra donde esté disponible; puedes cancelarla en tu cuenta de la tienda. En iPhone y Android las compras las procesa App Store o Google Play, que muestran el precio final, la moneda y los impuestos antes de confirmar. La venta de monedas solo está disponible en la app móvil de Sigo a través de la App Store o Google Play; no se pueden comprar en este sitio web.'],
      ['Cómo funcionan la cartera y el historial', 'Tu saldo de monedas pertenece a tu cuenta y se sincroniza entre iOS, Android y la web. La cartera registra compras, gastos, regalos, reembolsos y reversiones en el servidor, así que el historial no se edita desde la app del móvil. Si hay cashback promocional, se acredita como monedas de bonificación, no como dinero: normalmente en 24 horas tras la confirmación de la tienda y a veces hasta 7 días. Los reembolsos, contracargos o abusos pueden revertir el cashback.'],
      ['Llamadas, regalos y ganancias', 'Algunas llamadas tienen un precio por minuto en monedas que se muestra antes de conectar, y las monedas se descuentan por el tiempo conectado; terminar la llamada es responsabilidad tuya. Las monedas gastadas en tiempo conectado no son reembolsables salvo que la ley o la Política de Reembolsos lo exijan. Los creadores pueden recibir regalos virtuales y ganancias por llamadas de pago; el programa de agencias añade registros de comisión y pagos para equipos verificados.'],
      ['Los pagos a agencias se revisan, no son retiros instantáneos', 'Los pagos solo están disponibles para agencias activas y verificadas con un destino de pago verificado. La comisión se registra en un libro de solo adición y los importes llevan una moneda explícita. Una solicitud reserva el importe; finanzas la revisa y el pago puede procesarse manualmente en algunos países. Un pago solo se marca como pagado cuando el dinero se envió y registró; métodos, mínimos y monedas varían según el país. Sigo no es un banco y no ofrece seguro de depósitos, intereses ni asesoría de inversión.'],
    ],
    [
      'Trata las monedas como crédito virtual, no como dinero bancario.',
      'Compra monedas solo dentro de la app móvil de Sigo mediante la App Store o Google Play.',
      'Revisa el historial y la Política de Cashback antes de escribir a soporte.',
      'Recuerda que los pagos a agencias requieren verificación y revisión.',
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  post(
    'ar', 'sharh-omlat-sigo-walmahfaza-walmadfuaat',
    'عملات Sigo والمحفظة ونظام الدفع: كيف يعمل؟',
    'كيف تعمل عملات Sigo ومحفظة التطبيق والكاش باك ومدفوعات الوكالات: عملات اختيارية بلا قيمة نقدية، وسجل يُحفظ على الخادم، ومدفوعات تخضع للمراجعة. 18+.',
    'عملات Sigo والمحفظة ونظام الدفع: كيف يعمل؟',
    'Sigo مجاني للاستخدام، والعملات طبقة اختيارية إضافية. يشرح هذا الدليل ما هي العملات، وكيف تعمل المحفظة وسجل العملات، وكيف يُضاف الكاش باك الترويجي، ولماذا تختلف أرباح صنّاع المحتوى ومدفوعات الوكالات عن الرصيد البنكي.',
    [
      ['العملات اختيارية وليست رصيداً بنكياً', 'العملات عملة داخل التطبيق للهدايا الافتراضية والمكالمات المدفوعة وبعض الإضافات المختارة. ليس لها قيمة نقدية، ولا يمكن تحويلها خارج Sigo أو استبدالها بالمال، ولا تنتهي صلاحيتها. يوفّر اشتراك VIP اختياري مزايا إضافية حيثما يتوفر، ويمكنك إلغاؤه من حساب المتجر. تُعالج المشتريات على iPhone وAndroid عبر App Store أو Google Play، اللذين يعرضان السعر النهائي والعملة والضرائب قبل التأكيد. بيع العملات متاح فقط عبر تطبيق Sigo للجوال على App Store أو Google Play، ولا يمكن شراؤها على هذا الموقع.'],
      ['كيف تعمل المحفظة وسجل العملات؟', 'رصيد عملاتك مرتبط بحسابك ويتزامن بين iOS وAndroid وتطبيق الويب. تسجّل المحفظة المشتريات والإنفاق والهدايا والاسترداد والعمليات العكسية على الخادم، لذا لا يستطيع التطبيق على هاتفك تعديل السجل. عند توفر كاش باك ترويجي يُضاف كعملات مكافأة لا كمال: عادة خلال 24 ساعة بعد تأكيد المتجر للدفع، وأحياناً حتى 7 أيام. قد يؤدي الاسترداد أو ردّ المبالغ أو إساءة الاستخدام إلى عكس الكاش باك.'],
      ['المكالمات والهدايا والأرباح', 'بعض المكالمات لها سعر بالعملات لكل دقيقة يظهر قبل الاتصال، وتُخصم العملات عن مدة الاتصال الفعلية؛ وإنهاء المكالمة مسؤوليتك. لا تُرد العملات المستهلكة في وقت الاتصال إلا إذا تطلب القانون أو سياسة الاسترداد ذلك. يمكن لصنّاع المحتوى استلام الهدايا الافتراضية وأرباح المكالمات المدفوعة، بينما يضيف برنامج الوكالات سجلات عمولة ومدفوعات للفرق الموثّقة.'],
      ['مدفوعات الوكالات تُراجع ولا تُسحب فوراً', 'المدفوعات متاحة فقط للوكالات النشطة الموثّقة وباستخدام وجهة دفع موثّقة. تُسجّل العمولة في دفتر إضافي فقط، وتُحفظ المبالغ بعملة واضحة. طلب الدفع يحجز المبلغ؛ ويراجعه فريق المالية، وقد تُعالج الدفعة يدوياً في بعض الدول. لا تُعتبر الدفعة مدفوعة إلا بعد إرسال المال فعلياً وتسجيله، وتختلف الطرق والحدود الأدنى والعملات حسب الدولة. Sigo ليست بنكاً ولا تقدّم تأمين ودائع أو فوائد أو نصائح استثمارية.'],
    ],
    [
      'تعامل مع العملات كرصيد افتراضي لا كمال في البنك.',
      'اشترِ العملات فقط داخل تطبيق Sigo للجوال عبر App Store أو Google Play.',
      'راجع سجل العملات وسياسة الكاش باك قبل التواصل مع الدعم.',
      'تذكّر أن مدفوعات الوكالات تحتاج إلى توثيق ومراجعة.',
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  post(
    'fil', 'sigo-coins-wallet-at-payout-system-paliwanag',
    'Sigo coins, wallet at payout system: paano ito gumagana?',
    'Paano gumagana ang Sigo Coins, in-app wallet, cashback at payout sa agency: opsyonal na barya, walang cash value, server-tracked na history at nire-review na payout. 18+.',
    'Sigo coins, wallet at payout system: paano ito gumagana?',
    'Libre ang Sigo at ang coins ay opsyonal na dagdag na layer. Ipaliwanag ng gabay na ito kung ano ang coins, paano gumagana ang wallet at coin history, paano idinadagdag ang promotional cashback, at bakit iba ang kita ng creators at agency payout sa bank balance.',
    [
      ['Opsyonal ang coins at hindi ito bank balance', 'Ang coins ay in-app currency para sa virtual gifts, bayad na tawag at select extras. Wala itong cash value, hindi maililipat sa labas ng Sigo, hindi mapapalitan ng pera at hindi nag-expire. May opsyonal na VIP subscription na nagbubukas ng dagdag na features kung available; makakakansela ka nito sa iyong store account. Sa iPhone at Android, ang mga purchase ay dumadaan sa App Store o Google Play na nagpapakita ng final price, currency at taxes bago ka mag-confirm. Ang coin sales ay available lamang sa Sigo mobile app sa App Store o Google Play; hindi ito mabibili sa website na ito.'],
      ['Paano gumagana ang wallet at coin history', 'Ang coin balance mo ay nakatali sa account mo at naka-sync sa iOS, Android at web app. Itinatala ng wallet sa server ang purchases, spends, gifts, refunds at reversals, kaya hindi ito binabago ng app sa phone mo. Kapag may promotional cashback, bonus coins ang idinadagdag at hindi pera: karaniwang within 24 hours matapos kumpirmahin ng store ang bayad, at minsan hanggang 7 days. Maaaring bawiin ang cashback kapag may refund, chargeback o abuse.'],
      ['Mga tawag, regalo at kita', 'May mga tawag na may per-minute coin price na ipinapakita bago kumonekta, at binabawas ang coins sa connected call time; responsibilidad mo ang pagtatapos ng tawag. Hindi refundable ang coins na nagastos sa connected time maliban kung hinihingi ng batas o Refund Policy. Maaaring makatanggap ang creators ng virtual gifts at kita sa bayad na tawag, habang ang agency program ay nagdadagdag ng commission records at payouts para sa verified teams.'],
      ['Nire-review ang agency payout, hindi instant withdrawal', 'Para sa active at verified agencies lang ang payouts, gamit ang verified payout destination. Ang commission ay nakatala sa append-only ledger at may malinaw na currency ang bawat halaga. Ang payout request ay nagre-reserve ng halaga; nire-review ito ng finance staff at maaaring manual na iproseso sa ilang bansa. Minamarkahang paid ang payout kapag naipadala at naitala na talaga ang pera; nagkakaiba ang methods, minimums at currencies ayon sa bansa. Hindi bangko ang Sigo at walang deposit insurance, interest o investment advice.'],
    ],
    [
      'Ituring ang coins na virtual credit, hindi pera sa bangko.',
      'Bumili ng coins sa loob lang ng Sigo mobile app gamit ang App Store o Google Play.',
      'Tingnan ang coin history at Cashback Policy bago mag-message sa support.',
      'Tandaan na kailangan ng verification at review ang agency payouts.',
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  post(
    'pt', 'moedas-sigo-carteira-e-pagamentos-como-funciona',
    'Moedas Sigo, carteira e pagamentos: como funciona o sistema',
    'Como funcionam as moedas Sigo, a carteira do app, o cashback e os pagamentos a agências: moedas opcionais, sem valor em dinheiro, histórico no servidor e pagamentos revisados. 18+.',
    'Moedas Sigo, carteira e pagamentos: como funciona o sistema.',
    'O Sigo é gratuito e as moedas são uma camada opcional. Este guia explica o que são as moedas, como funcionam a carteira e o histórico, como o cashback promocional é creditado e por que os ganhos de criadores e os pagamentos a agências não são uma conta bancária.',
    [
      ['As moedas são opcionais e não são saldo bancário', 'As moedas são uma moeda dentro do app para presentes virtuais, chamadas pagas e extras selecionados. Não têm valor em dinheiro, não podem ser transferidas para fora do Sigo, não são trocadas por dinheiro e não expiram. Uma assinatura VIP opcional desbloqueia recursos extras onde disponível; você pode cancelá-la na sua conta da loja. No iPhone e Android, as compras são processadas pela App Store ou Google Play, que mostram o preço final, a moeda e os impostos antes da confirmação. A venda de moedas só está disponível no app móvel do Sigo pela App Store ou Google Play; elas não podem ser compradas neste site.'],
      ['Como funcionam a carteira e o histórico', 'Seu saldo de moedas pertence à sua conta e fica sincronizado entre iOS, Android e web. A carteira registra compras, gastos, presentes, reembolsos e estornos no servidor, então o histórico não é editado pelo app no celular. Se houver cashback promocional, ele é creditado como moedas bônus, não como dinheiro: normalmente em 24 horas após a confirmação da loja e às vezes em até 7 dias. Reembolsos, chargebacks ou abuso podem reverter o cashback.'],
      ['Chamadas, presentes e ganhos', 'Algumas chamadas têm preço por minuto em moedas, mostrado antes de conectar, e as moedas são descontadas pelo tempo conectado; encerrar a chamada é responsabilidade sua. Moedas gastas em tempo conectado não são reembolsáveis, exceto quando a lei ou a Política de Reembolso exigir. Criadores podem receber presentes virtuais e ganhos de chamadas pagas, enquanto o programa de agências adiciona registros de comissão e pagamentos para equipes verificadas.'],
      ['Pagamentos a agências são revisados, não saques instantâneos', 'Os pagamentos estão disponíveis apenas para agências ativas e verificadas com um destino de pagamento verificado. A comissão é registrada em um livro somente de adição e os valores têm moeda explícita. Um pedido reserva o valor; a equipe financeira revisa e o pagamento pode ser processado manualmente em alguns países. Um pagamento só é marcado como pago quando o dinheiro foi realmente enviado e registrado; métodos, mínimos e moedas variam por país. O Sigo não é um banco e não oferece seguro de depósitos, juros ou consultoria de investimento.'],
    ],
    [
      'Trate as moedas como crédito virtual, não como dinheiro no banco.',
      'Compre moedas apenas dentro do app móvel do Sigo pela App Store ou Google Play.',
      'Confira o histórico e a Política de Cashback antes de falar com o suporte.',
      'Lembre que pagamentos a agências exigem verificação e revisão.',
    ],
  ),

  // ---------------------------------------------------------------- French
  post(
    'fr', 'pieces-sigo-portefeuille-paiements-comment-ca-marche',
    'Pièces Sigo, portefeuille et paiements : comment ça marche',
    'Comment fonctionnent les pièces Sigo, le portefeuille, le cashback et les paiements aux agences : pièces optionnelles, sans valeur en espèces, historique serveur et paiements vérifiés. 18+.',
    'Pièces Sigo, portefeuille et paiements : comment ça marche.',
    'Sigo est gratuit et les pièces sont une couche optionnelle. Ce guide explique ce que sont les pièces, comment fonctionnent le portefeuille et l’historique, comment le cashback promotionnel est crédité et pourquoi les revenus des créateurs et les paiements aux agences ne sont pas un compte bancaire.',
    [
      ['Les pièces sont optionnelles et ne sont pas un solde bancaire', 'Les pièces sont une monnaie interne pour les cadeaux virtuels, les appels payants et certains extras. Elles n’ont aucune valeur en espèces, ne peuvent pas être transférées hors de Sigo, ne sont pas échangeables contre de l’argent et n’expirent pas. Un abonnement VIP facultatif débloque des fonctionnalités supplémentaires lorsqu’il est proposé ; vous pouvez l’annuler depuis votre compte de boutique. Sur iPhone et Android, les achats passent par l’App Store ou Google Play, qui affichent le prix final, la devise et les taxes avant confirmation . La vente de pièces est uniquement disponible dans l’application mobile Sigo via l’App Store ou Google Play ; elles ne peuvent pas être achetées sur ce site.'],
      ['Comment fonctionnent le portefeuille et l’historique', 'Votre solde de pièces appartient à votre compte et se synchronise sur iOS, Android et le web. Le portefeuille enregistre achats, dépenses, cadeaux, remboursements et annulations sur le serveur : l’historique n’est donc pas modifiable depuis l’application du téléphone. Si un cashback promotionnel est offert, il est crédité en pièces bonus et non en argent — normalement sous 24 heures après confirmation du magasin, parfois jusqu’à 7 jours. Un remboursement, un impayé ou un abus peut annuler le cashback.'],
      ['Appels, cadeaux et revenus', 'Certains appels affichent un prix par minute en pièces avant la connexion, et les pièces sont déduites pour le temps connecté ; c’est à vous de raccrocher. Les pièces dépensées pendant le temps connecté ne sont pas remboursables, sauf obligation légale ou selon la Politique de remboursement. Les créateurs peuvent recevoir des cadeaux virtuels et des revenus d’appels payants ; le programme d’agences ajoute des relevés de commission et des paiements pour les équipes vérifiées.'],
      ['Les paiements aux agences sont contrôlés, pas des retraits instantanés', 'Les paiements sont réservés aux agences actives et vérifiées disposant d’une destination de paiement vérifiée. La commission est inscrite dans un registre en ajout seul et les montants portent une devise explicite. Une demande réserve le montant ; l’équipe financière l’examine et le paiement peut être traité manuellement dans certains pays. Un paiement n’est marqué payé que lorsque l’argent a réellement été envoyé et enregistré ; méthodes, minimums et devises varient selon le pays. Sigo n’est pas une banque et ne propose ni assurance des dépôts, ni intérêts, ni conseil en investissement.'],
    ],
    [
      'Considérez les pièces comme un crédit virtuel, pas comme de l’argent bancaire.',
      'Achetez des pièces uniquement dans l’application mobile Sigo via l’App Store ou Google Play.',
      'Consultez l’historique et la Politique de cashback avant de contacter le support.',
      'Rappelez-vous que les paiements aux agences exigent vérification et contrôle.',
    ],
  ),

  // ---------------------------------------------------------------- German
  post(
    'de', 'sigo-coins-wallet-und-auszahlungen-erklaert',
    'Sigo Coins, Wallet und Auszahlungen: So funktioniert es',
    'Wie Sigo Coins, das In-App-Wallet, Cashback und Auszahlungen an Agenturen funktionieren: optionale Coins ohne Barwert, serverseitiger Verlauf und geprüfte Auszahlungen. 18+.',
    'Sigo Coins, Wallet und Auszahlungen: So funktioniert es.',
    'Sigo ist kostenlos, und Coins sind eine optionale Zusatzschicht. Dieser Guide erklärt, was Coins sind, wie Wallet und Verlauf funktionieren, wie Promo-Cashback gutgeschrieben wird und warum Einnahmen von Creators und Auszahlungen an Agenturen kein Bankkonto sind.',
    [
      ['Coins sind optional und kein Bankguthaben', 'Coins sind eine In-App-Währung für virtuelle Geschenke, bezahlte Anrufe und ausgewählte Extras. Sie haben keinen Barwert, lassen sich nicht außerhalb von Sigo übertragen, nicht in Geld umtauschen und verfallen nicht. Ein optionales VIP-Abo schaltet zusätzliche Funktionen frei, wo verfügbar; du kannst es in deinem Store-Konto kündigen. Käufe auf iPhone und Android laufen über App Store oder Google Play, die Endpreis, Währung und Steuern vor der Bestätigung anzeigen. Coin-Verkäufe gibt es nur in der Sigo-Mobil-App über den App Store oder Google Play; auf dieser Website können Coins nicht gekauft werden.'],
      ['So funktionieren Wallet und Coin-Verlauf', 'Dein Coin-Guthaben gehört zu deinem Konto und wird zwischen iOS, Android und Web-App synchronisiert. Das Wallet speichert Käufe, Ausgaben, Geschenke, Erstattungen und Rückbuchungen auf dem Server, sodass der Verlauf nicht von der App auf deinem Handy geändert wird. Promo-Cashback wird als Bonus-Coins und nicht als Geld gutgeschrieben – normalerweise innerhalb von 24 Stunden nach Bestätigung durch den Store, manchmal bis zu 7 Tage. Erstattungen, Chargebacks oder Missbrauch können Cashback zurückbuchen.'],
      ['Anrufe, Geschenke und Einnahmen', 'Manche Anrufe haben einen Coin-Preis pro Minute, der vor dem Verbinden angezeigt wird; Coins werden für verbundene Anrufzeit abgezogen, und du bist dafür verantwortlich, den Anruf zu beenden. Für verbundene Zeit ausgegebene Coins werden nur erstattet, wenn Gesetz oder Erstattungsrichtlinie es verlangen. Creators können virtuelle Geschenke und Einnahmen aus bezahlten Anrufen erhalten; das Agenturprogramm ergänzt Provisionsaufzeichnungen und Auszahlungen für verifizierte Teams.'],
      ['Agentur-Auszahlungen werden geprüft, nicht sofort ausgezahlt', 'Auszahlungen gibt es nur für aktive, verifizierte Agenturen mit verifiziertem Auszahlungsziel. Provisionen werden in einem Append-only-Ledger erfasst und Beträge tragen eine ausdrückliche Währung. Eine Auszahlungsanfrage reserviert den Betrag; das Finanzteam prüft sie, und in einigen Ländern kann die Zahlung manuell bearbeitet werden. Als bezahlt gilt eine Auszahlung erst, wenn das Geld tatsächlich gesendet und verbucht wurde; Methoden, Mindestbeträge und Währungen unterscheiden sich je nach Land. Sigo ist keine Bank und bietet keine Einlagensicherung, Zinsen oder Anlageberatung.'],
    ],
    [
      'Behandle Coins als virtuelles Guthaben, nicht als Geld auf der Bank.',
      'Kaufe Coins nur in der Sigo-Mobil-App über den App Store oder Google Play.',
      'Prüfe Verlauf und Cashback-Richtlinie, bevor du den Support kontaktierst.',
      'Denke daran: Agentur-Auszahlungen brauchen Verifizierung und Prüfung.',
    ],
  ),

  // ---------------------------------------------------------------- Russian
  post(
    'ru', 'sigo-monety-koshelek-i-vyplaty-kak-rabotaet',
    'Монеты Sigo, кошелёк и выплаты: как устроена система',
    'Как работают монеты Sigo, кошелёк в приложении, кэшбэк и выплаты агентствам: необязательные монеты без денежной стоимости, история на сервере и проверяемые выплаты. 18+.',
    'Монеты Sigo, кошелёк и выплаты: как устроена система.',
    'Sigo бесплатен, а монеты — необязательный дополнительный уровень. В этом руководстве объясняется, что такое монеты, как работают кошелёк и история операций, как начисляется промокэшбэк и почему доход авторов и выплаты агентствам — не банковский счёт.',
    [
      ['Монеты необязательны и не являются банковским балансом', 'Монеты — внутренняя валюта приложения для виртуальных подарков, платных звонков и отдельных дополнений. У них нет денежной стоимости, их нельзя передавать за пределы Sigo, обменивать на деньги, и они не сгорают. VIP-подписка необязательна и открывает дополнительные функции. На iPhone и Android покупки проходят через App Store или Google Play, которые показывают итоговую цену, валюту и налоги до подтверждения. Продажа монет доступна только в мобильном приложении Sigo через App Store или Google Play; на этом сайте их купить нельзя.'],
      ['Как работают кошелёк и история монет', 'Баланс монет привязан к аккаунту и синхронизируется между iOS, Android и веб-приложением. Кошелёк сохраняет покупки, списания, подарки, возвраты и отмены на сервере, поэтому историю нельзя изменить из приложения на телефоне. Промокэшбэк, если он предлагается, начисляется бонусными монетами, а не деньгами: обычно в течение 24 часов после подтверждения платежа магазином, иногда до 7 дней. Возврат, чарджбэк или злоупотребление могут отменить кэшбэк.'],
      ['Звонки, подарки и заработок', 'У некоторых звонков есть цена за минуту в монетах, показанная до соединения, и монеты списываются за время соединения; завершить звонок — ваша ответственность. Монеты за подключённое время не возвращаются, кроме случаев, предусмотренных законом или Политикой возврата. Авторы могут получать виртуальные подарки и доход от платных звонков, а агентская программа добавляет записи комиссий и выплаты для проверенных команд.'],
      ['Выплаты агентствам проверяются, это не мгновенный вывод', 'Выплаты доступны только активным проверенным агентствам с подтверждённым способом получения. Комиссия записывается в журнал только с добавлением записей, а суммы хранятся с явной валютой. Запрос на выплату резервирует сумму; финансовая команда его проверяет, и в некоторых странах выплата может обрабатываться вручную. Выплата считается оплаченной только после того, как деньги реально отправлены и зафиксированы; способы, минимумы и валюты зависят от страны. Sigo не является банком и не предоставляет страхование вкладов, проценты или инвестиционные советы.'],
    ],
    [
      'Относитесь к монетам как к виртуальному кредиту, а не деньгам в банке.',
      'Покупайте монеты только в мобильном приложении Sigo через официальный App Store или Google Play.',
      'Проверьте историю и Политику кэшбэка перед обращением в поддержку.',
      'Помните: выплаты агентствам требуют проверки и одобрения.',
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  post(
    'hi', 'sigo-coins-wallet-payout-system-kaise-kam-karta-hai',
    'Sigo Coins, वॉलेट और पेआउट सिस्टम: यह कैसे काम करता है?',
    'Sigo Coins, इन-ऐप वॉलेट, कैशबैक और एजेंसी पेआउट कैसे काम करते हैं: वैकल्पिक सिक्के, कोई नकद मूल्य नहीं, सर्वर पर सुरक्षित इतिहास और समीक्षा वाले पेआउट। 18+.',
    'Sigo Coins, वॉलेट और पेआउट सिस्टम: यह कैसे काम करता है?',
    'Sigo मुफ़्त है और सिक्के एक वैकल्पिक अतिरिक्त परत हैं। यह गाइड बताती है कि सिक्के क्या हैं, वॉलेट और सिक्कों का इतिहास कैसे काम करता है, प्रोमो कैशबैक कैसे जुड़ता है और क्रिएटर कमाई तथा एजेंसी पेआउट बैंक बैलेंस से क्यों अलग हैं।',
    [
      ['सिक्के वैकल्पिक हैं, बैंक बैलेंस नहीं', 'सिक्के वर्चुअल गिफ़्ट, पेड कॉल और चुनिंदा अतिरिक्त सुविधाओं के लिए इन-ऐप करेंसी हैं। इनका कोई नकद मूल्य नहीं है, इन्हें Sigo के बाहर ट्रांसफ़र नहीं किया जा सकता, पैसे में नहीं बदला जा सकता और ये समाप्त नहीं होते। एक वैकल्पिक VIP सब्सक्रिप्शन, जहां उपलब्ध हो, अतिरिक्त सुविधाएं खोलता है; आप इसे अपने स्टोर खाते से रद्द कर सकते हैं। iPhone और Android पर खरीदारी App Store या Google Play से होती है, जो पुष्टि से पहले अंतिम कीमत, मुद्रा और टैक्स दिखाते हैं। कॉइन की बिक्री केवल Sigo मोबाइल ऐप में App Store या Google Play के ज़रिए होती है; इन्हें इस वेबसाइट पर नहीं खरीदा जा सकता।'],
      ['वॉलेट और सिक्कों का इतिहास कैसे काम करता है', 'आपका सिक्का बैलेंस आपके अकाउंट से जुड़ा है और iOS, Android तथा वेब ऐप में सिंक रहता है। वॉलेट खरीद, खर्च, गिफ़्ट, रिफ़ंड और रिवर्सल को सर्वर पर दर्ज करता है, इसलिए फ़ोन ऐप से इतिहास बदला नहीं जा सकता। प्रोमो कैशबैक मिलने पर वह पैसे के बजाय बोनस सिक्कों के रूप में जुड़ता है — सामान्यतः स्टोर द्वारा भुगतान की पुष्टि के 24 घंटे में, कभी-कभी 7 दिन तक। रिफ़ंड, चार्जबैक या दुरुपयोग पर कैशबैक वापस लिया जा सकता है।'],
      ['कॉल, गिफ़्ट और कमाई', 'कुछ कॉल में कनेक्ट होने से पहले प्रति मिनट सिक्कों की कीमत दिखती है और कनेक्टेड समय के लिए सिक्के कटते हैं; कॉल खत्म करना आपकी ज़िम्मेदारी है। कनेक्टेड समय में खर्च हुए सिक्के कानून या रिफ़ंड पॉलिसी के अनुसार ही वापस मिलते हैं। क्रिएटर वर्चुअल गिफ़्ट और पेड कॉल से कमाई पा सकते हैं, जबकि एजेंसी प्रोग्राम सत्यापित टीमों के लिए कमीशन रिकॉर्ड और पेआउट जोड़ता है।'],
      ['एजेंसी पेआउट की समीक्षा होती है, तुरंत निकासी नहीं', 'पेआउट केवल सक्रिय, सत्यापित एजेंसी को और सत्यापित पेआउट डेस्टिनेशन पर मिलते हैं। कमीशन append-only लेजर में दर्ज होता है और हर राशि की स्पष्ट मुद्रा होती है। पेआउट अनुरोध राशि को आरक्षित करता है; वित्त टीम उसकी समीक्षा करती है और कुछ देशों में भुगतान मैन्युअली हो सकता है। पेआउट तभी “भुगतान” माना जाता है जब पैसा वास्तव में भेजा और दर्ज किया गया हो; तरीके, न्यूनतम राशि और मुद्राएँ देश के अनुसार बदलती हैं। Sigo बैंक नहीं है और जमा बीमा, ब्याज या निवेश सलाह नहीं देता।'],
    ],
    [
      'सिक्कों को बैंक के पैसे नहीं, वर्चुअल क्रेडिट मानें।',
      'सिक्के केवल Sigo मोबाइल ऐप के अंदर आधिकारिक App Store या Google Play से खरीदें।',
      'सपोर्ट से बात करने से पहले सिक्का इतिहास और कैशबैक पॉलिसी देखें।',
      'याद रखें कि एजेंसी पेआउट के लिए सत्यापन और समीक्षा ज़रूरी है।',
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  post(
    'id', 'koin-sigo-dompet-dan-pembayaran-cara-kerja',
    'Koin Sigo, dompet, dan sistem pembayaran: cara kerjanya',
    'Cara koin Sigo, dompet dalam aplikasi, cashback, dan pembayaran agensi bekerja: koin opsional, tanpa nilai tunai, riwayat di server, dan pembayaran yang ditinjau. 18+.',
    'Koin Sigo, dompet, dan sistem pembayaran: cara kerjanya.',
    'Sigo gratis digunakan dan koin adalah lapisan tambahan yang opsional. Panduan ini menjelaskan apa itu koin, cara kerja dompet dan riwayat koin, cara cashback promosi dikreditkan, serta mengapa pendapatan kreator dan pembayaran agensi berbeda dari saldo bank.',
    [
      ['Koin bersifat opsional dan bukan saldo bank', 'Koin adalah mata uang dalam aplikasi untuk hadiah virtual, panggilan berbayar, dan fitur tambahan tertentu. Koin tidak memiliki nilai tunai, tidak dapat ditransfer ke luar Sigo, tidak dapat ditukar dengan uang, dan tidak kedaluwarsa. Langganan VIP opsional membuka fitur tambahan bila tersedia; Anda dapat membatalkannya di akun toko Anda. Pembelian di iPhone dan Android diproses App Store atau Google Play, yang menampilkan harga akhir, mata uang, dan pajak sebelum konfirmasi. Penjualan koin hanya tersedia di aplikasi mobile Sigo melalui App Store atau Google Play; koin tidak dapat dibeli di situs web ini.'],
      ['Cara kerja dompet dan riwayat koin', 'Saldo koin terikat pada akunmu dan tersinkron di iOS, Android, serta web. Dompet mencatat pembelian, pengeluaran, hadiah, refund, dan pembalikan di server, jadi riwayat tidak diedit oleh aplikasi di ponselmu. Jika ada cashback promosi, itu dikreditkan sebagai koin bonus, bukan uang: biasanya dalam 24 jam setelah toko mengonfirmasi pembayaran, kadang hingga 7 hari. Refund, chargeback, atau penyalahgunaan dapat membatalkan cashback.'],
      ['Panggilan, hadiah, dan penghasilan', 'Beberapa panggilan memiliki harga koin per menit yang ditampilkan sebelum tersambung, dan koin dipotong untuk waktu panggilan tersambung; mengakhiri panggilan adalah tanggung jawabmu. Koin yang terpakai untuk waktu tersambung tidak dapat dikembalikan kecuali diwajibkan hukum atau Kebijakan Refund. Kreator dapat menerima hadiah virtual dan penghasilan panggilan berbayar, sedangkan program agensi menambahkan catatan komisi dan pembayaran untuk tim terverifikasi.'],
      ['Pembayaran agensi ditinjau, bukan penarikan instan', 'Pembayaran hanya tersedia untuk agensi aktif dan terverifikasi dengan tujuan pembayaran terverifikasi. Komisi dicatat dalam ledger append-only dan setiap nominal memakai mata uang yang jelas. Permintaan pembayaran mereservasi jumlah; staf keuangan meninjaunya dan pembayaran dapat diproses manual di beberapa negara. Pembayaran baru ditandai lunas setelah uang benar-benar dikirim dan dicatat; metode, minimum, dan mata uang berbeda per negara. Sigo bukan bank dan tidak memberikan asuransi simpanan, bunga, atau saran investasi.'],
    ],
    [
      'Anggap koin sebagai kredit virtual, bukan uang di bank.',
      'Beli koin hanya di dalam aplikasi mobile Sigo melalui App Store atau Google Play.',
      'Periksa riwayat koin dan Kebijakan Cashback sebelum menghubungi dukungan.',
      'Ingat bahwa pembayaran agensi memerlukan verifikasi dan peninjauan.',
    ],
  ),

  // ---------------------------------------------------------------- Thai
  post(
    'th', 'sigo-coin-krapao-ngoen-lae-kan-cham-ra-yang-rai',
    'เหรียญ Sigo กระเป๋าเงิน และระบบจ่ายเงินทำงานอย่างไร',
    'อธิบายการทำงานของเหรียญ Sigo กระเป๋าเงินในแอป แคชแบ็ก และการจ่ายเงินเอเจนซี: เหรียญเสริม ไม่มีมูลค่าเป็นเงินสด ประวัติเก็บบนเซิร์ฟเวอร์ และการจ่ายเงินที่มีการตรวจสอบ 18+.',
    'เหรียญ Sigo กระเป๋าเงิน และระบบจ่ายเงินทำงานอย่างไร',
    'Sigo ใช้งานฟรี และเหรียญเป็นชั้นเสริมที่ไม่บังคับใช้ บทความนี้อธิบายว่าเหรียญคืออะไร กระเป๋าเงินและประวัติเหรียญทำงานอย่างไร แคชแบ็กโปรโมชันถูกเติมอย่างไร และเหตุใดรายได้ของผู้สร้างกับการจ่ายเงินเอเจนซีจึงต่างจากยอดเงินในบัญชีธนาคาร',
    [
      ['เหรียญเป็นทางเลือก ไม่ใช่ยอดเงินในธนาคาร', 'เหรียญคือสกุลเงินในแอปสำหรับของขวัญเสมือน การโทรแบบชำระเงิน และฟีเจอร์เสริมบางอย่าง เหรียญไม่มีมูลค่าเป็นเงินสด ไม่สามารถโอนออกนอก Sigo แลกเป็นเงินไม่ได้ และไม่มีวันหมดอายุ การสมัครสมาชิก VIP แบบไม่บังคับจะปลดล็อกฟีเจอร์เพิ่มเติมเมื่อมีให้ใช้ และยกเลิกได้จากบัญชีร้านค้าของคุณ การซื้อบน iPhone และ Android ดำเนินการผ่าน App Store หรือ Google Play ซึ่งแสดงราคาสุดท้าย สกุลเงิน และภาษีก่อนยืนยัน การขายเหรียญมีเฉพาะในแอปมือถือ Sigo ผ่าน App Store หรือ Google Play และไม่สามารถซื้อบนเว็บไซต์นี้ได้'],
      ['กระเป๋าเงินและประวัติเหรียญทำงานอย่างไร', 'ยอดเหรียญผูกกับบัญชีของคุณและซิงก์ระหว่าง iOS, Android และเว็บแอป กระเป๋าเงินบันทึกการซื้อ การใช้จ่าย ของขวัญ การคืนเงิน และการกลับรายการไว้บนเซิร์ฟเวอร์ ประวัติจึงไม่ถูกแก้จากแอปในโทรศัพท์ แคชแบ็กโปรโมชันจะเติมเป็นเหรียญโบนัสไม่ใช่เงิน โดยปกติภายใน 24 ชั่วโมงหลังร้านค้ายืนยันการชำระเงิน และบางครั้งอาจถึง 7 วัน การคืนเงิน ชาร์จแบ็ก หรือการใช้ในทางที่ผิดอาจทำให้แคชแบ็กถูกดึงกลับ'],
      ['การโทร ของขวัญ และรายได้', 'การโทรบางประเภทมีราคาต่อนาที เป็นเหรียญที่แสดงก่อนเชื่อมต่อ และ ระบบจะหักเหรียญตามเวลาเชื่อมต่อจริง ผู้ใช้ต้องเป็นผู้วางสายเอง เหรียญที่ใช้กับเวลาเชื่อมต่อจะไม่คืนเงิน ยกเว้นกฎหมายหรือนโยบายการคืนเงินกำหนด ผู้สร้างสามารถรับของขวัญเสมือนและรายได้จากการโทรแบบชำระเงิน ส่วนโปรแกรมเอเจนซีเพิ่มบันทึกค่าคอมมิชชันและการจ่ายเงินสำหรับทีมที่ยืนยันตัวตนแล้ว'],
      ['การจ่ายเงินเอเจนซีมีการตรวจสอบ ไม่ใช่การถอนทันที', 'การจ่ายเงินมีเฉพาะเอเจนซีที่ใช้งานอยู่และยืนยันแล้วซึ่งมีปลายทางการรับเงินที่ยืนยันแล้ว ค่าคอมมิชชันบันทึกในสมุดบัญชีแบบเพิ่มรายการอย่างเดียว และจำนวนเงินมีสกุลเงินระบุชัดเจน คำขอจ่ายเงินจะกันจำนวนเงินไว้ ทีมการเงินตรวจสอบ และในบางประเทศอาจดำเนินการด้วยมือ การจ่ายจะถือว่าเสร็จสิ้นเมื่อส่งเงินจริงและบันทึกแล้วเท่านั้น วิธีการ ขั้นต่ำ และสกุลเงินแตกต่างตามประเทศ Sigo ไม่ใช่ธนาคารและไม่มีการประกันเงินฝาก ดอกเบี้ย หรือคำแนะนำการลงทุน'],
    ],
    [
      'มองเหรียญเป็นเครดิตเสมือน ไม่ใช่เงินในธนาคาร',
      'ซื้อเหรียญภายในแอปมือถือ Sigo ผ่าน App Store หรือ Google Play เท่านั้น',
      'ตรวจสอบประวัติเหรียญและนโยบายแคชแบ็กก่อนติดต่อฝ่ายสนับสนุน',
      'จำไว้ว่าการจ่ายเงินเอเจนซีต้องมีการยืนยันตัวตนและการตรวจสอบ',
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  post(
    'ja', 'sigo-coin-wallet-to-shiharai-no-shikumi',
    'Sigoコイン・ウォレット・支払いの仕組みを解説',
    'Sigoコイン、アプリ内ウォレット、キャッシュバック、エージェンシーへの支払いの仕組みを解説。任意のコイン、現金価値なし、サーバー管理の履歴、審査される支払い。18歳以上。',
    'Sigoコイン・ウォレット・支払いの仕組みを解説。',
    'Sigoは無料で使え、コインは任意の追加レイヤーです。この記事では、コインとは何か、ウォレットとコイン履歴の仕組み、プロモーションキャッシュバックの付与、そしてクリエイター収益やエージェンシーへの支払いが銀行口座とどう違うのかを説明します。',
    [
      ['コインは任意で、銀行残高ではありません', 'コインはバーチャルギフト、有料通話、一部の追加機能に使うアプリ内通貨です。現金価値はなく、Sigoの外へ移すことも、お金に交換することもできず、期限もありません。任意のVIPサブスクリプションは提供地域で追加機能を利用可能にし、ストアのアカウントから解約できます。iPhoneとAndroidでの購入はApp StoreまたはGoogle Playが処理し、確認前に最終価格・通貨・税を表示します。コインの販売はSigoモバイルアプリ内のみで、App StoreまたはGoogle Playから購入できます。このウェブサイトでは購入できません。'],
      ['ウォレットとコイン履歴の仕組み', 'コイン残高はアカウントに紐づき、iOS・Android・Webアプリで同期されます。ウォレットは購入、利用、ギフト、返金、取消をサーバーに記録するため、スマホのアプリから履歴を書き換えることはできません。プロモーションキャッシュバックはお金ではなくボーナスコインとして付与され、通常はストアが支払いを確認してから24時間以内、場合により最大7日かかります。返金・チャージバック・不正利用があるとキャッシュバックは取り消されることがあります。'],
      ['通話・ギフト・収益', '一部の通話には接続前に表示される1分あたりのコイン料金があり、接続時間に応じてコインが差し引かれます。通話を終了するのは利用者の責任です。接続時間に使ったコインは、法律や返金ポリシーが求める場合を除き返金されません。クリエイターはバーチャルギフトや有料通話の収益を受け取れ、エージェンシープログラムでは認証済みチーム向けに報酬記録と支払いが追加されます。'],
      ['エージェンシーへの支払いは審査制で、即時出金ではありません', '支払いは、認証済みの受取先を持つ有効な認証エージェンシーに限られます。報酬は追記のみの台帳に記録され、金額には明確な通貨が付きます。支払い申請は金額を予約するだけで、財務担当が審査し、国によっては手動で処理されます。実際に送金して記録されて初めて支払い済みとなります。方法・最低額・通貨は国により異なります。Sigoは銀行ではなく、預金保険・利息・投資助言は提供しません。'],
    ],
    [
      'コインは銀行のお金ではなく、仮想クレジットとして考えよう。',
      'コインはSigoモバイルアプリ内の公式App StoreまたはGoogle Playからのみ購入しよう。',
      'サポートに連絡する前にコイン履歴とキャッシュバックポリシーを確認しよう。',
      'エージェンシーへの支払いには認証と審査が必要だと覚えておこう。',
    ],
  ),

  // ---------------------------------------------------------------- Korean
  post(
    'ko', 'sigo-coin-jigap-gwa-chulgeum-siseutem',
    'Sigo 코인·지갑·정산 시스템은 어떻게 작동하나요?',
    'Sigo 코인, 앱 내 지갑, 캐시백, 에이전시 정산의 작동 방식을 설명합니다. 선택형 코인, 현금 가치 없음, 서버에 기록되는 내역, 심사를 거치는 정산. 18세 이상.',
    'Sigo 코인·지갑·정산 시스템은 어떻게 작동하나요?',
    'Sigo는 무료이며 코인은 선택형 추가 레이어입니다. 이 글에서는 코인이 무엇인지, 지갑과 코인 내역이 어떻게 관리되는지, 프로모션 캐시백이 어떻게 적립되는지, 그리고 크리에이터 수익과 에이전시 정산이 은행 잔액과 어떻게 다른지 설명합니다.',
    [
      ['코인은 선택 사항이며 은행 잔액이 아닙니다', '코인은 가상 선물, 유료 통화, 일부 추가 기능에 쓰는 앱 내 화폐입니다. 현금 가치가 없고 Sigo 밖으로 이전하거나 돈으로 교환할 수 없으며 만료되지 않습니다. 선택형 VIP 구독은 제공되는 지역에서 추가 기능을 열어 주며, 스토어 계정에서 해지할 수 있습니다. iPhone과 Android의 결제는 App Store 또는 Google Play가 처리하며, 확정 전에 최종 가격·통화·세금을 표시합니다. 코인 판매는 Sigo 모바일 앱에서만 App Store 또는 Google Play를 통해 제공되며, 이 웹사이트에서는 구매할 수 없습니다.'],
      ['지갑과 코인 내역의 작동 방식', '코인 잔액은 계정에 속하고 iOS, Android, 웹앱에서 동기화됩니다. 지갑은 구매, 사용, 선물, 환불, 취소 내역을 서버에 기록하므로 휴대폰 앱에서 내역을 수정할 수 없습니다. 프로모션 캐시백은 돈이 아니라 보너스 코인으로 적립되며, 보통 스토어가 결제를 확인한 뒤 24시간 이내, 경우에 따라 최대 7일 걸립니다. 환불, 차지백, 남용이 있으면 캐시백이 회수될 수 있습니다.'],
      ['통화, 선물, 수익', '일부 통화는 연결 전에 분당 코인 가격이 표시되고 연결된 통화 시간만큼 코인이 차감됩니다. 통화 종료는 사용자 책임입니다. 연결 시간에 사용한 코인은 법률이나 환불 정책이 요구하는 경우를 제외하고 환불되지 않습니다. 크리에이터는 가상 선물과 유료 통화 수익을 받을 수 있고, 에이전시 프로그램은 인증된 팀을 위해 수수료 기록과 정산을 추가합니다.'],
      ['에이전시 정산은 심사를 거치며 즉시 출금이 아닙니다', '정산은 인증된 수령처를 등록한 활성 인증 에이전시만 이용할 수 있습니다. 수수료는 추가만 가능한 원장에 기록되고 금액에는 명시적 통화가 붙습니다. 정산 요청은 금액을 예약할 뿐이며 재무 담당자가 검토하고 일부 국가에서는 수동으로 처리될 수 있습니다. 실제로 송금되고 기록되어야 지급 완료로 표시됩니다. 방법, 최소 금액, 통화는 국가마다 다릅니다. Sigo는 은행이 아니며 예금 보험, 이자, 투자 조언을 제공하지 않습니다.'],
    ],
    [
      '코인은 은행 돈이 아닌 가상 크레딧으로 생각하세요.',
      '코인은 Sigo 모바일 앱 안의 공식 App Store 또는 Google Play로만 구매하세요.',
      '고객지원에 문의하기 전에 코인 내역과 캐시백 정책을 확인하세요.',
      '에이전시 정산에는 인증과 심사가 필요합니다.',
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  post(
    'zh', 'sigo-coin-qianbao-yu-fukuan-xitong-jieshi',
    'Sigo 金币、钱包与结算系统到底怎么运作？',
    '详解 Sigo 金币、应用内钱包、返现与代理商结算：金币是可选虚拟额度，没有现金价值，记录保存在服务器，结算需要审核。仅限 18 岁及以上。',
    'Sigo 金币、钱包与结算系统到底怎么运作？',
    'Sigo 可以免费使用，金币是建立在之上的可选功能。本文说明金币是什么、钱包和金币记录如何运作、促销返现如何到账，以及创作者收益和代理商结算为什么不同于银行账户余额。',
    [
      ['金币是可选的，不是银行余额', '金币是应用内货币，用于虚拟礼物、付费通话和部分额外功能。金币没有现金价值，不能转出 Sigo，不能兑换成钱，也不会过期。可选的 VIP 订阅可在提供地区解锁额外功能，你可以在商店账户中取消。iPhone 和 Android 上的购买由 App Store 或 Google Play 处理，确认前会显示最终价格、币种和税费。金币仅在 Sigo 移动应用内通过 App Store 或 Google Play 销售，无法在本网站购买。'],
      ['钱包和金币记录如何运作', '金币余额属于你的账户，并在 iOS、Android 和网页应用之间同步。钱包在服务器上记录购买、消费、礼物、退款和撤销，因此手机应用无法修改历史记录。如果提供促销返现，会以奖励金币而不是现金发放：通常在商店确认付款后 24 小时内到账，有时最长需要 7 天。退款、拒付或滥用可能导致返现被收回。'],
      ['通话、礼物与收益', '部分通话有按分钟计算的金币价格，连接前会显示，并按已连接的通话时间扣费；结束通话由你负责。已连接时间消耗的金币除法律或退款政策要求外不予退还。创作者可以获得虚拟礼物和付费通话收益，代理商计划则为已认证团队提供佣金记录和结算。'],
      ['代理商结算需要审核，不是即时提现', '结算只面向已通过认证、绑定已验证收款方式的活跃代理商。佣金记录在只能追加的账本中，金额带有明确的币种。提交结算申请会先冻结相应金额；财务人员会进行审核，部分国家可能手动处理。只有款项实际汇出并记录后，结算才标记为已支付；方式、最低金额和币种因国家而异。Sigo 不是银行，不提供存款保险、利息或投资建议。'],
    ],
    [
      '把金币当作虚拟额度，而不是银行里的钱。',
      '只在 Sigo 移动应用内通过官方 App Store 或 Google Play 购买金币。',
      '联系客服前先查看金币记录和返现政策。',
      '记住代理商结算需要认证和审核。',
    ],
  ),

  // ---------------------------------------------------------------- Malay
  post(
    'ms', 'syiling-sigo-dompet-dan-pembayaran-cara-berfungsi',
    'Syiling Sigo, dompet dan sistem pembayaran: cara ia berfungsi',
    'Cara syiling Sigo, dompet dalam aplikasi, cashback dan pembayaran agensi berfungsi: syiling pilihan, tiada nilai tunai, sejarah disimpan di pelayan dan pembayaran disemak. 18+.',
    'Syiling Sigo, dompet dan sistem pembayaran: cara ia berfungsi.',
    'Sigo percuma digunakan dan syiling ialah lapisan tambahan yang pilihan. Panduan ini menerangkan apa itu syiling, cara dompet dan sejarah syiling berfungsi, cara cashback promosi dikreditkan, serta mengapa pendapatan pencipta dan pembayaran agensi berbeza daripada baki bank.',
    [
      ['Syiling adalah pilihan dan bukan baki bank', 'Syiling ialah mata wang dalam aplikasi untuk hadiah maya, panggilan berbayar dan tambahan terpilih. Ia tiada nilai tunai, tidak boleh dipindahkan ke luar Sigo, tidak boleh ditukar kepada wang dan tidak luput. Langganan VIP pilihan membuka ciri tambahan jika tersedia; anda boleh membatalkannya dalam akaun kedai anda. Pembelian di iPhone dan Android diproses oleh App Store atau Google Play yang memaparkan harga akhir, mata wang dan cukai sebelum pengesahan. Jualan syiling hanya tersedia dalam aplikasi mudah alih Sigo melalui App Store atau Google Play; syiling tidak boleh dibeli di laman web ini.'],
      ['Cara dompet dan sejarah syiling berfungsi', 'Baki syiling anda terikat pada akaun dan disegerakkan antara iOS, Android dan aplikasi web. Dompet merekodkan pembelian, perbelanjaan, hadiah, bayaran balik dan pembalikan di pelayan, jadi sejarah tidak boleh disunting oleh aplikasi di telefon anda. Jika ada cashback promosi, ia dikreditkan sebagai syiling bonus dan bukan wang: biasanya dalam 24 jam selepas kedai mengesahkan pembayaran, kadang-kadang sehingga 7 hari. Bayaran balik, chargeback atau penyalahgunaan boleh membatalkan cashback.'],
      ['Panggilan, hadiah dan pendapatan', 'Sesetengah panggilan mempunyai harga syiling seminit yang dipaparkan sebelum bersambung, dan syiling ditolak untuk masa panggilan bersambung; menamatkan panggilan adalah tanggungjawab anda. Syiling yang digunakan untuk masa bersambung tidak dikembalikan kecuali dikehendaki undang-undang atau Dasar Bayaran Balik. Pencipta boleh menerima hadiah maya dan pendapatan panggilan berbayar, manakala program agensi menambah rekod komisen dan pembayaran untuk pasukan yang disahkan.'],
      ['Pembayaran agensi disemak, bukan pengeluaran segera', 'Pembayaran hanya tersedia untuk agensi aktif dan disahkan yang menggunakan destinasi pembayaran disahkan. Komisen direkodkan dalam lejar tambah-sahaja dan jumlahnya mempunyai mata wang yang jelas. Permintaan pembayaran merizabkan jumlah; kakitangan kewangan menyemaknya dan pembayaran mungkin diproses secara manual di sesetengah negara. Pembayaran hanya ditanda dibayar selepas wang benar-benar dihantar dan direkodkan; kaedah, minimum dan mata wang berbeza mengikut negara. Sigo bukan bank dan tidak menyediakan insurans deposit, faedah atau nasihat pelaburan.'],
    ],
    [
      'Anggap syiling sebagai kredit maya, bukan wang di bank.',
      'Beli syiling hanya di dalam aplikasi mudah alih Sigo melalui App Store atau Google Play.',
      'Semak sejarah syiling dan Dasar Cashback sebelum menghubungi sokongan.',
      'Ingat pembayaran agensi memerlukan pengesahan dan semakan.',
    ],
  ),

  // ---------------------------------------------------------------- Persian
  post(
    'fa', 'sigo-coin-kif-pul-va-nezam-pardakht',
    'سکه‌های Sigo، کیف پول و سیستم پرداخت چگونه کار می‌کند؟',
    'نحوه کار سکه‌های Sigo، کیف پول درون‌برنامه‌ای، کش‌بک و پرداخت به آژانس‌ها: سکه‌های اختیاری بدون ارزش نقدی، تاریخچه ذخیره‌شده روی سرور و پرداخت‌های بررسی‌شده. ۱۸+.',
    'سکه‌های Sigo، کیف پول و سیستم پرداخت چگونه کار می‌کند؟',
    'استفاده از Sigo رایگان است و سکه‌ها یک لایه اختیاری اضافه هستند. این راهنما توضیح می‌دهد سکه‌ها چیستند، کیف پول و تاریخچه سکه‌ها چگونه کار می‌کنند، کش‌بک تبلیغاتی چطور اضافه می‌شود و چرا درآمد سازندگان و پرداخت به آژانس‌ها با موجودی بانکی متفاوت است.',
    [
      ['سکه‌ها اختیاری هستند و موجودی بانکی نیستند', 'سکه‌ها ارز درون برنامه برای هدایای مجازی، تماس‌های پرداختی و برخی امکانات اضافه هستند. ارزش نقدی ندارند، به بیرون از Sigo منتقل نمی‌شوند، به پول تبدیل نمی‌شوند و منقضی نمی‌شوند. اشتراک VIP اختیاری در صورت ارائه، امکانات بیشتری را باز می‌کند و می‌توانید آن را از حساب فروشگاه لغو کنید. خرید در iPhone و Android از طریق App Store یا Google Play انجام می‌شود که پیش از تأیید، قیمت نهایی، ارز و مالیات را نشان می‌دهند. فروش سکه فقط در اپلیکیشن موبایل Sigo از طریق App Store یا Google Play ارائه می‌شود و در این وب‌سایت قابل خرید نیست.'],
      ['کیف پول و تاریخچه سکه‌ها چگونه کار می‌کنند؟', 'موجودی سکه به حساب شما وابسته است و میان iOS، Android و نسخه وب همگام می‌شود. کیف پول خریدها، هزینه‌ها، هدایا، بازپرداخت‌ها و برگشت‌ها را روی سرور ثبت می‌کند، بنابراین تاریخچه از برنامه روی گوشی قابل ویرایش نیست. کش‌بک تبلیغاتی در صورت ارائه به‌صورت سکه پاداش و نه پول اضافه می‌شود: معمولاً تا ۲۴ ساعت پس از تأیید پرداخت توسط فروشگاه و گاهی تا ۷ روز. بازپرداخت، برگشت وجه یا سوءاستفاده می‌تواند کش‌بک را لغو کند.'],
      ['تماس‌ها، هدایا و درآمد', 'برخی تماس‌ها قیمت هر دقیقه به سکه دارند که پیش از اتصال نمایش داده می‌شود و سکه بر اساس زمان اتصال کم می‌شود؛ پایان دادن به تماس بر عهده شماست. سکه‌های مصرف‌شده در زمان اتصال جز در مواردی که قانون یا سیاست بازپرداخت الزام کند برگشت داده نمی‌شوند. سازندگان می‌توانند هدایای مجازی و درآمد تماس‌های پرداختی دریافت کنند و برنامه آژانس برای تیم‌های تأییدشده سوابق کمیسیون و پرداخت اضافه می‌کند.'],
      ['پرداخت به آژانس‌ها بررسی می‌شود، برداشت فوری نیست', 'پرداخت فقط برای آژانس‌های فعال و تأییدشده با مقصد پرداخت تأییدشده ممکن است. کمیسیون در دفتری فقط افزودنی ثبت می‌شود و مبلغ‌ها ارز مشخص دارند. درخواست پرداخت مبلغ را رزرو می‌کند؛ تیم مالی آن را بررسی می‌کند و در برخی کشورها پرداخت ممکن است دستی انجام شود. پرداخت تنها زمانی پرداخت‌شده علامت می‌خورد که پول واقعاً ارسال و ثبت شده باشد؛ روش‌ها، حداقل‌ها و ارزها بسته به کشور متفاوت‌اند. Sigo بانک نیست و بیمه سپرده، سود یا مشاوره سرمایه‌گذاری ارائه نمی‌دهد.'],
    ],
    [
      'با سکه‌ها مثل اعتبار مجازی رفتار کنید، نه پول بانکی.',
      'سکه را فقط داخل اپلیکیشن موبایل Sigo و از App Store یا Google Play رسمی بخرید.',
      'پیش از تماس با پشتیبانی، تاریخچه سکه و سیاست کش‌بک را بررسی کنید.',
      'به یاد داشته باشید پرداخت آژانس به تأیید و بررسی نیاز دارد.',
    ],
  ),
];
