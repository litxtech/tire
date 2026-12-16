// Localized "invite friends and earn" landing pages for all 17 languages.
// Explains referral codes, eligibility, server-tracked attribution, reviewed
// withdrawals and anti-fraud rules. Bulk recruitment is routed to the agency
// program; no fixed rewards or guaranteed income are promised.

function page(language, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-invite`,
    language,
    topic: 'invite',
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const INVITE_LANDINGS = [
  // ---------------------------------------------------------------- English
  page(
    'en',
    "Invite friends to Sigo and earn — Referral program guide",
    'Invite adult friends to Sigo with your referral code and earn under active campaign terms. Server-tracked attribution, verification and anti-fraud rules.',
    'Invite friends to Sigo. Earn when the invitation is real.',
    'Your personal referral code makes it simple to share Sigo with adult friends who want private chat and consent-first video calls. Invitations are tracked on the server, and rewards are granted only for eligible, verified sign-ups that follow the campaign rules. If you want to recruit at scale, the agency program provides separate codes, plans and payout verification.',
    [
      ['How the referral invite works', 'Copy your code or link from the invite screen and send it to friends who are 18 or older. When they create their own account and enter your code, the sign-up is attributed to you. The friend decides whether to continue; nobody should be pressured to join or asked to create a fake profile.'],
      ['What counts as an eligible invitation', 'Campaign terms define which countries, dates and verification steps qualify. A sign-up normally needs to be new, real and compliant with the community rules. Self-referral, duplicate accounts, bots and mass spam do not count and can cancel rewards.'],
      ['Rewards, wallet and payout review', 'Eligible rewards are calculated on the server and recorded in your account ledger, so you can check the history instead of relying on screenshots. Withdrawals go to a verified destination and may be reviewed before they are marked paid. Availability, minimums and currencies depend on your country.'],
      ['From friends to agency scale', 'If you move from inviting a few friends to recruiting or managing creators in bulk, apply to the Sigo Agency Program. An approved agency gets referral-code and campaign setup, creator-management orientation and payout walkthroughs under a written agreement, plus verification requirements that protect both the agency and its creators.'],
    ],
    [
      ['Where do I find my invite code?', 'Open the invite or referral section of Sigo after signing in. Your personal code and share link are tied to your account; never sell them or post them in spam comments.'],
      ['Does my friend need to be 18+?', 'Yes. Sigo is strictly for adults 18 and older, and inviting minors is prohibited.'],
      ['Can I earn by inviting many people at once?', 'You can share your code with your own adult network, but bulk spam is not allowed. For systematic recruitment or creator management, apply to the Agency Program for proper codes, plans and payout verification.'],
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  page(
    'tr',
    "Arkadaşını Sigo'ya davet et, para kazan — Referans rehberi",
    "Arkadaşlarını Sigo'ya davet koduyla getir ve aktif kampanya koşullarıyla para kazan. Sunucuda izlenen davet, doğrulama ve sahtekârlık önleme kuralları.",
    "Arkadaşını Sigo'ya davet et, gerçek davetle kazan.",
    "Kişisel davet kodun, özel sohbet ve karşılıklı rızayla görüntülü görüşme isteyen 18 yaş üstü arkadaşlarınla Sigo'yu paylaşmayı kolaylaştırır. Davetler sunucuda izlenir; ödül yalnızca uygun, doğrulanmış ve kampanya kurallarına uyan kayıtlar için verilir. Toplu çalışmak istersen ajans programı ayrı kod, plan ve ödeme doğrulaması sunar.",
    [
      ['Davet nasıl çalışır?', "Kodunu veya bağlantını davet ekranından kopyala ve 18 yaşında veya büyük arkadaşlarına gönder. Arkadaşın kendi hesabını açıp kodunu girdiğinde kayıt hesabına bağlanır. Devam edip etmemeye arkadaşın karar verir; kimseye baskı yapılmamalı ve sahte profil açması istenmemelidir."],
      ['Hangi davetler sayılır?', "Kampanya koşulları hangi ülkelerin, tarihlerin ve doğrulama adımlarının geçerli olduğunu belirler. Kayıt genellikle yeni, gerçek ve topluluk kurallarına uygun olmalıdır. Kendi kendine davet, çoklu hesap, bot ve toplu spam sayılmaz; mevcut ödülleri de iptal edebilir."],
      ['Ödül, cüzdan ve ödeme incelemesi', "Uygun ödüller sunucuda hesaplanır ve hesap defterine işlenir; geçmişi ekran görüntüsüne güvenmeden cüzdanından kontrol edebilirsin. Para çekme talebi doğrulanmış bir hedefe gider ve ödendi işaretlenmeden önce incelenebilir. Erişilebilirlik, minimum tutar ve para birimi ülkene bağlıdır."],
      ['Arkadaş davetinden ajans ölçeğine', "Birkaç arkadaş davet etmekten toplu üretici yönetimine geçmek istersen Sigo Ajans Programı'na başvur. Onaylanan ajans yazılı sözleşmeyle referans kodu ve kampanya kurulumu, üretici yönetimi oryantasyonu ve ödeme süreci rehberliği alır; ayrıca hem ajanstan hem üreticiden koruma için doğrulama şartları uygulanır."],
    ],
    [
      ['Davet kodumu nerede bulurum?', "Giriş yaptıktan sonra Sigo içindeki davet veya referans bölümünü aç. Kişisel kodun ve paylaşım bağlantın hesabına bağlıdır; kodu satma veya spam yorumlarda yayımlama."],
      ['Arkadaşımın 18 yaş üstü olması şart mı?', "Evet. Sigo yalnızca 18 yaş ve üstü yetişkinler içindir; reşit olmayan kişileri davet etmek yasaktır."],
      ['Ajans olarak toplu davet yapabilir miyim?', "Evet, başvurun onaylanır ve doğrulanırsa. Ajans ekibi yazılı plan, onaylı kodlar ve doğrulanmış ödeme süreciyle çalışır; onaysız toplu spam yasaktır."],
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  page(
    'es',
    'Invita amigos a Sigo y gana — Guía de referidos',
    'Invita a amigos adultos a Sigo con tu código y gana según las condiciones de la campaña activa. Atribución en servidor, verificación y reglas antifraude.',
    'Invita amigos a Sigo. Gana cuando la invitación es real.',
    'Tu código de referido personal facilita compartir Sigo con amigos adultos que buscan chat privado y videollamadas con consentimiento. Las invitaciones se registran en el servidor y las recompensas solo se otorgan por registros elegibles y verificados que cumplen las reglas de la campaña. Si quieres reclutar a escala, el programa de agencias ofrece códigos, planes y verificación de pagos propios.',
    [
      ['Cómo funciona la invitación', 'Copia tu código o enlace desde la pantalla de invitación y envíalo a amigos mayores de 18 años. Cuando crean su propia cuenta e introducen tu código, el registro queda atribuido a ti. Tu amigo decide si continúa; nadie debe sentirse presionado ni crear un perfil falso.'],
      ['Qué invitación es elegible', 'Las condiciones de la campaña definen países, fechas y pasos de verificación válidos. El registro debe ser nuevo, real y respetar las normas de la comunidad. El autoreferido, las cuentas duplicadas, los bots y el spam masivo no cuentan y pueden anular recompensas.'],
      ['Recompensas, billetera y revisión de pagos', 'Las recompensas elegibles se calculan en el servidor y se anotan en el libro de tu cuenta, así que puedes revisar el historial sin depender de capturas. Los retiros van a un destino verificado y pueden revisarse antes de marcarse como pagados. Disponibilidad, mínimos y monedas dependen de tu país.'],
      ['De amigos a escala de agencia', 'Si pasas de invitar a unos amigos a reclutar o gestionar creadores en volumen, solicita el Programa de Agencias de Sigo. Una agencia aprobada recibe configuración de códigos y campañas, orientación de gestión de creadores y explicación de pagos bajo contrato escrito, además de requisitos de verificación que protegen a la agencia y a sus creadores.'],
    ],
    [
      ['¿Dónde encuentro mi código de invitación?', 'Abre la sección de invitación o referidos de Sigo tras iniciar sesión. Tu código y enlace personal están vinculados a tu cuenta; no los vendas ni los publiques en comentarios spam.'],
      ['¿Mi amigo debe tener 18 años o más?', 'Sí. Sigo es estrictamente para adultos de 18 años o más y está prohibido invitar a menores.'],
      ['¿Puedo ganar invitando a muchas personas a la vez?', 'Puedes compartir tu código con tu propia red de adultos, pero el spam masivo no se permite. Para reclutamiento sistemático o gestión de creadores, solicita el Programa de Agencias.'],
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  page(
    'ar',
    'ادعُ أصدقاءك إلى Sigo واربح — دليل الإحالة',
    'ادعُ أصدقاء بالغين إلى Sigo برمز الإحالة واربح وفق شروط الحملة النشطة. تتبع الإحالة في الخادم وتحقق وقواعد واضحة لمكافحة الغش والاحتيال.',
    'ادعُ أصدقاءك إلى Sigo واربح عندما تكون الدعوة حقيقية.',
    'رمز الإحالة الشخصي يسهّل مشاركة Sigo مع أصدقاء بالغين يبحثون عن دردشة خاصة ومكالمات فيديو بموافقة الطرفين. تُسجَّل الدعوات في الخادم، ولا تُمنح المكافآت إلا لتسجيلات مؤهلة وموثقة تلتزم بقواعد الحملة. وإذا أردت التوظيف على نطاق واسع فإن برنامج الوكالات يقدم رموزاً وخططاً وتحققاً من payout منفصلاً.',
    [
      ['كيف تعمل دعوة الإحالة', 'انسخ رمزك أو رابطك من شاشة الدعوة وأرسله لأصدقاء بعمر 18 عاماً فأكثر. عندما ينشئون حسابهم الخاص ويدخلون رمزك تُنسب التسجيل إليك. الصديق يقرر المتابعة؛ لا يجوز الضغط على أحد أو طلب إنشاء ملف مزيف.'],
      ['ما هي الدعوة المؤهلة', 'تحدد شروط الحملة البلدان والتواريخ وخطوات التحقق المقبولة. يجب أن يكون التسجيل جديداً وحقيقياً وملتزماً بقواعد المجتمع. الإحالة الذاتية والحسابات المكررة والبوتات والسبام الجماعي لا تُحتسب وقد تُلغي المكافآت.'],
      ['المكافآت والمحفظة ومراجعة payout', 'تُحسب المكافآت المؤهلة في الخادم وتُسجَّل في دفتر حسابك، فتستطيع مراجعة السجل دون الاعتماد على لقطات الشاشة. تذهب السحوبات إلى وجهة موثقة وقد تُراجع قبل تعليمها مدفوعة. التوفر والحدود الدنيا والعملات تعتمد على بلدك.'],
      ['من الأصدقاء إلى نطاق الوكالة', 'إذا انتقلت من دعوة بضعة أصدقاء إلى توظيف أو إدارة منشئين بشكل جماعي فتقدّم إلى برنامج وكالات Sigo. تحصل الوكالة المعتمدة على إعداد الرمز والحملة وتوجيه إدارة المنشئين وشرح payout بموجب عقد مكتوب، إلى جانب شروط تحقق تحمي الوكالة ومنشئيها.'],
    ],
    [
      ['أين أجد رمز الدعوة؟', 'افتح قسم الدعوة أو الإحالة في Sigo بعد تسجيل الدخول. رمزك ورابط المشاركة مرتبطان بحسابك؛ لا تبعهما ولا تنشرهما في تعليقات سبام.'],
      ['هل يجب أن يكون صديقي بعمر 18 عاماً فأكثر؟', 'نعم. Sigo للبالغين 18 عاماً فأكثر فقط، ودعوة القاصرين ممنوعة.'],
      ['هل أربح بدعوة أشخاص كثيرين دفعة واحدة؟', 'يمكنك مشاركة رمزك مع شبكتك من البالغين، لكن السبام الجماعي ممنوع. للتوظيف المنظم أو إدارة المنشئين قدّم إلى برنامج الوكالات.'],
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  page(
    'fil',
    'Mag-imbita ng kaibigan sa Sigo at kumita — Gabay sa referral',
    'Mag-imbita ng adultong kaibigan sa Sigo gamit ang referral code at kumita ayon sa active campaign. Server-tracked attribution, verification at anti-fraud rules.',
    'Mag-imbita ng kaibigan sa Sigo. Kumita kapag totoo ang imbitasyon.',
    'Pinapadali ng personal referral code mo ang pagbabahagi ng Sigo sa mga adultong kaibigang naghahanap ng pribadong chat at consent-first na video call. Nakatala sa server ang mga imbitasyon, at ang reward ay ibinibigay lamang sa karapat-dapat at verified na sign-up na sumusunod sa campaign rules. Kung gusto mong mag-recruit nang maramihan, may hiwalay na code, plan at payout verification ang agency program.',
    [
      ['Paano gumagana ang referral invite', 'Kopyahin ang code o link sa invite screen at ipadala sa kaibigang 18 pataas. Kapag gumawa sila ng sariling account at nailagay ang code mo, ang sign-up ay naka-attribute sa iyo. Desisyon ng kaibigan kung magpapatuloy; walang dapat pilitin o utusang gumawa ng pekeng profile.'],
      ['Ano ang karapat-dapat na imbitasyon', 'Itinatakda ng campaign terms ang mga bansa, petsa at verification step na valid. Kailangang bago, totoo at sumusunod sa community rules ang sign-up. Hindi binibilang ang self-referral, duplicate account, bot at mass spam, at maaaring makansela ang reward.'],
      ['Reward, wallet at payout review', 'Kinalkula sa server ang karapat-dapat na reward at nakatala sa ledger ng account mo, kaya masusuri mo ang history nang hindi umaasa sa screenshot. Mapupunta ang withdrawal sa verified destination at maaaring i-review bago markahang bayad. Depende sa bansa mo ang availability, minimum at currency.'],
      ['Mula sa kaibigan tungo sa agency scale', 'Kung lumilipat ka mula sa pag-imbita ng ilang kaibigan tungo sa maramihang pag-recruit o pamamahala ng creator, mag-apply sa Sigo Agency Program. Ang aprubadong agency ay binibigyan ng setup ng code at campaign, creator-management orientation at payout walkthrough sa ilalim ng written agreement, kasama ang verification na nagpoprotekta sa agency at creator nito.'],
    ],
    [
      ['Saan ko makikita ang invite code ko?', 'Buksan ang invite o referral section ng Sigo pagkatapos mag-sign in. Naka-link sa account mo ang personal code at share link; huwag itong ibenta o i-post sa spam comments.'],
      ['Kailangan bang 18+ ang kaibigan ko?', 'Oo. Para lang sa mga adultong 18 pataas ang Sigo, at ipinagbabawal ang pag-imbita sa mga menor de edad.'],
      ['Puwede ba akong kumita sa pag-imbita ng maraming tao nang sabay?', 'Puwede mong ibahagi ang code sa sarili mong adult network, pero hindi pinapayagan ang mass spam. Para sa sistematikong recruitment o creator management, mag-apply sa Agency Program.'],
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  page(
    'pt',
    'Convide amigos para o Sigo e ganhe — Guia de indicados',
    'Convide amigos adultos para o Sigo com seu código e ganhe conforme a campanha ativa. Atribuição no servidor, verificação e regras antifraude claras.',
    'Convide amigos para o Sigo. Ganhe quando o convite é real.',
    'Seu código de indicação pessoal facilita compartilhar o Sigo com amigos adultos que procuram chat privado e chamadas de vídeo com consentimento. Os convites são registrados no servidor e as recompensas só são dadas a cadastros elegíveis e verificados que cumprem as regras da campanha. Se quiser recrutar em escala, o programa de agências oferece códigos, planos e verificação de pagamento próprios.',
    [
      ['Como funciona o convite', 'Copie seu código ou link na tela de convite e envie a amigos com 18 anos ou mais. Quando eles criam a própria conta e inserem seu código, o cadastro fica atribuído a você. O amigo decide se continua; ninguém deve ser pressionado nem criar um perfil falso.'],
      ['O que é um convite elegível', 'As condições da campanha definem países, datas e etapas de verificação válidos. O cadastro precisa ser novo, real e seguir as regras da comunidade. Autoindicação, contas duplicadas, bots e spam em massa não contam e podem cancelar recompensas.'],
      ['Recompensas, carteira e revisão de pagamentos', 'As recompensas elegíveis são calculadas no servidor e anotadas no livro da sua conta, então você confere o histórico sem depender de capturas de tela. Saques vão para um destino verificado e podem ser revisados antes de serem marcados como pagos. Disponibilidade, mínimos e moedas dependem do seu país.'],
      ['De amigos para escala de agência', 'Se você passar de convidar alguns amigos para recrutar ou gerenciar criadores em volume, candidate-se ao Programa de Agências do Sigo. Uma agência aprovada recebe configuração de códigos e campanhas, orientação de gestão de criadores e explicação do pagamento sob contrato escrito, além de requisitos de verificação que protegem a agência e seus criadores.'],
    ],
    [
      ['Onde encontro meu código de convite?', 'Abra a seção de convite ou indicação do Sigo após entrar na conta. Seu código e link pessoais ficam vinculados à conta; não os venda nem publique em comentários de spam.'],
      ['Meu amigo precisa ter 18 anos ou mais?', 'Sim. O Sigo é estritamente para adultos de 18 anos ou mais e convidar menores é proibido.'],
      ['Posso ganhar convidando muitas pessoas de uma vez?', 'Você pode compartilhar o código com sua própria rede de adultos, mas spam em massa não é permitido. Para recrutamento sistemático ou gestão de criadores, candidate-se ao Programa de Agências.'],
    ],
  ),

  // ---------------------------------------------------------------- French
  page(
    'fr',
    'Inviter des amis sur Sigo et gagner — Guide parrainage',
    "Invitez des amis adultes sur Sigo avec votre code et gagnez selon la campagne active. Attribution sur le serveur, vérification et règles anti-fraude.",
    'Invitez vos amis sur Sigo. Gagnez quand l’invitation est réelle.',
    "Votre code de parrainage personnel simplifie le partage de Sigo avec des amis adultes qui cherchent un chat privé et des appels vidéo consentis. Les invitations sont suivies sur le serveur et les récompenses ne sont accordées qu'aux inscriptions éligibles et vérifiées qui respectent les règles de la campagne. Pour recruter à grande échelle, le programme d'agences propose ses propres codes, plans et contrôles de paiement.",
    [
      ["Comment fonctionne l’invitation", "Copiez votre code ou lien depuis l'écran d'invitation et envoyez-le à des amis de 18 ans ou plus. Quand ils créent leur propre compte et saisissent votre code, l'inscription vous est attribuée. L'ami décide de continuer ; personne ne doit être forcé ni créer un faux profil."],
      ["Quelle invitation est éligible", "Les conditions de la campagne définissent les pays, dates et étapes de vérification valables. L'inscription doit être nouvelle, réelle et conforme aux règles de la communauté. L'auto-parrainage, les comptes en double, les robots et le spam massif ne comptent pas et peuvent annuler des récompenses."],
      ["Récompenses, portefeuille et contrôle des paiements", "Les récompenses éligibles sont calculées sur le serveur et inscrites au registre de votre compte, pour consulter l'historique sans dépendre de captures. Les retraits partent vers une destination vérifiée et peuvent être contrôlés avant d'être marqués payés. Disponibilité, minimums et devises dépendent du pays."],
      ["Des amis à l’échelle d’une agence", "Si vous passez de quelques amis au recrutement ou à la gestion de créateurs en volume, rejoignez le Programme d'agences Sigo. Une agence approuvée reçoit la configuration des codes et campagnes, une formation à la gestion des créateurs et la présentation des paiements sous contrat écrit, ainsi que des exigences de vérification qui protègent l'agence et ses créateurs."],
    ],
    [
      ['Où trouver mon code d’invitation ?', "Ouvrez la section invitation ou parrainage de Sigo après connexion. Votre code et lien personnels sont liés à votre compte ; ne les vendez pas et ne les publiez pas dans des commentaires spam."],
      ['Mon ami doit-il avoir 18 ans ou plus ?', 'Oui. Sigo est strictement réservé aux adultes de 18 ans et plus et inviter des mineurs est interdit.'],
      ['Puis-je gagner en invitant beaucoup de personnes ?', "Vous pouvez partager votre code avec votre propre réseau d'adultes, mais le spam massif est interdit. Pour un recrutement structuré ou la gestion de créateurs, rejoignez le Programme d'agences."],
    ],
  ),

  // ---------------------------------------------------------------- German
  page(
    'de',
    'Freunde zu Sigo einladen und verdienen — Empfehlung',
    'Laden Sie erwachsene Freunde mit Ihrem Code zu Sigo ein und verdienen Sie nach den Bedingungen der aktiven Kampagne. Server-Nachverfolgung, Prüfung und Anti-Betrugsregeln.',
    'Freunde zu Sigo einladen. Verdienen, wenn die Einladung echt ist.',
    'Mit Ihrem persönlichen Empfehlungscode teilen Sie Sigo einfach mit erwachsenen Freunden, die privaten Chat und einvernehmliche Videoanrufe suchen. Einladungen werden serverseitig erfasst, und Prämien gibt es nur für berechtigte, geprüfte Anmeldungen nach den Kampagnenregeln. Wer im großen Stil rekrutieren will, nutzt das Agenturprogramm mit eigenen Codes, Plänen und Auszahlungsprüfung.',
    [
      ['So funktioniert die Empfehlungseinladung', 'Kopieren Sie Ihren Code oder Link vom Einladungsbildschirm und senden Sie ihn an Freunde ab 18 Jahren. Sobald sie ein eigenes Konto erstellen und Ihren Code eingeben, wird die Anmeldung Ihnen zugeordnet. Der Freund entscheidet, ob er weitermacht; niemand darf gedrängt werden oder ein Fake-Profil anlegen.'],
      ['Was als berechtigte Einladung zählt', 'Die Kampagnenbedingungen legen fest, welche Länder, Zeiträume und Prüfschritte gültig sind. Eine Anmeldung muss neu, echt und regelkonform sein. Selbstempfehlung, Doppelkonten, Bots und Massenspam zählen nicht und können Prämien annullieren.'],
      ['Prämien, Wallet und Auszahlungsprüfung', 'Berechtigte Prämien werden serverseitig berechnet und im Konto-Journal verbucht, sodass Sie den Verlauf ohne Screenshots prüfen können. Auszahlungen gehen an ein verifiziertes Ziel und können vor der Bezahlt-Markierung geprüft werden. Verfügbarkeit, Mindestbeträge und Währungen hängen vom Land ab.'],
      ['Von Freunden zur Agentur-Größe', 'Wenn Sie von ein paar Freunden zu systematischer Rekrutierung oder Creator-Management wechseln, bewerben Sie sich beim Sigo-Agenturprogramm. Eine freigegebene Agentur erhält Code- und Kampagneneinrichtung, Creator-Management-Einweisung und Auszahlungserklärung nach schriftlichem Vertrag sowie Prüfanforderungen, die Agentur und Creator schützen.'],
    ],
    [
      ['Wo finde ich meinen Einladungscode?', 'Öffnen Sie nach der Anmeldung den Einladungs- oder Empfehlungsbereich von Sigo. Ihr persönlicher Code und Link sind mit Ihrem Konto verbunden; verkaufen oder spammen Sie sie nicht.'],
      ['Muss mein Freund mindestens 18 sein?', 'Ja. Sigo ist ausschließlich für Erwachsene ab 18 Jahren, und Einladungen an Minderjährige sind verboten.'],
      ['Kann ich durch viele Einladungen auf einmal verdienen?', 'Sie können Ihren Code in Ihrem eigenen erwachsenen Netzwerk teilen, Massenspam ist aber verboten. Für systematische Rekrutierung oder Creator-Management bewerben Sie sich beim Agenturprogramm.'],
    ],
  ),

  // ---------------------------------------------------------------- Russian
  page(
    'ru',
    'Пригласите друзей в Sigo и получайте доход — гид',
    'Приглашайте взрослых друзей в Sigo по своему реферальному коду и получайте вознаграждение по условиям активной кампании. Учёт на сервере, проверка и антифрод.',
    'Приглашайте друзей в Sigo. Получайте доход за реальные приглашения.',
    'Личный реферальный код помогает легко делиться Sigo со взрослыми друзьями, которые ищут приватный чат и видеозвонки с согласия. Приглашения учитываются на сервере, а вознаграждение начисляется только за подходящие проверенные регистрации по правилам кампании. Для массового набора действует агентская программа с отдельными кодами, планами и проверкой выплат.',
    [
      ['Как работает приглашение', 'Скопируйте код или ссылку с экрана приглашения и отправьте друзьям от 18 лет. Когда они создают свой аккаунт и вводят ваш код, регистрация привязывается к вам. Друг сам решает, продолжать ли; давить или просить создать фейковый профиль нельзя.'],
      ['Какое приглашение считается подходящим', 'Условия кампании определяют страны, даты и допустимые шаги проверки. Регистрация должна быть новой, реальной и соблюдать правила сообщества. Самоприглашения, дубли аккаунтов, боты и массовый спам не учитываются и могут отменить вознаграждение.'],
      ['Вознаграждение, кошелёк и проверка выплат', 'Подходящие вознаграждения рассчитываются на сервере и записываются в реестр аккаунта, поэтому историю можно проверить без скриншотов. Выводы идут на проверенный реквизит и могут проверяться до отметки «оплачено». Доступность, минимумы и валюты зависят от страны.'],
      ['От друзей к масштабу агентства', 'Если вы переходите от нескольких друзей к системному набору или управлению авторами, подайте заявку в Агентскую программу Sigo. Одобренное агентство получает настройку кодов и кампаний, обучение управлению авторами и разъяснение выплат по письменному договору, а также требования проверки, защищающие агентство и его авторов.'],
    ],
    [
      ['Где найти свой код приглашения?', 'Откройте раздел приглашений или рефералов в Sigo после входа. Личный код и ссылка привязаны к аккаунту; не продавайте их и не размещайте в спам-комментариях.'],
      ['Друг должен быть старше 18 лет?', 'Да. Sigo строго для взрослых от 18 лет, приглашать несовершеннолетних запрещено.'],
      ['Можно зарабатывать, пригласив много людей сразу?', 'Делитесь кодом со своим взрослым кругом, но массовый спам запрещён. Для системного набора или управления авторами подайте заявку в агентскую программу.'],
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  page(
    'hi',
    'दोस्तों को Sigo पर बुलाएँ और कमाएँ — रेफरल गाइड',
    'रेफरल कोड से वयस्क दोस्तों को Sigo पर बुलाएँ और सक्रिय कैंपेन की शर्तों पर कमाएँ। सर्वर पर ट्रैकिंग, सत्यापन और धोखाधड़ी-रोधी नियम।',
    'दोस्तों को Sigo पर बुलाएँ। असली निमंत्रण पर ही कमाएँ।',
    'आपका व्यक्तिगत रेफरल कोड Sigo को उन वयस्क दोस्तों के साथ साझा करना आसान बनाता है जो निजी चैट और सहमति-आधारित वीडियो कॉल चाहते हैं। निमंत्रण सर्वर पर दर्ज होते हैं और इनाम केवल पात्र, सत्यापित और कैंपेन नियमों का पालन करने वाले साइन-अप के लिए दिए जाते हैं। बड़े पैमाने पर भर्ती के लिए एजेंसी प्रोग्राम अलग कोड, योजना और भुगतान सत्यापन देता है।',
    [
      ['रेफरल निमंत्रण कैसे काम करता है', 'इनवाइट स्क्रीन से अपना कोड या लिंक कॉपी करें और 18 वर्ष या अधिक उम्र के दोस्तों को भेजें। जब वे अपना खाता बनाकर आपका कोड डालते हैं, तो साइन-अप आपके नाम दर्ज होता है। आगे बढ़ना या नहीं दोस्त तय करता है; किसी पर दबाव न डालें और नकली प्रोफ़ाइल न बनवाएँ।'],
      ['कौन सा निमंत्रण पात्र होता है', 'कैंपेन की शर्तें देश, तारीखें और सत्यापन चरण तय करती हैं। साइन-अप नया, असली और समुदाय नियमों के अनुरूप होना चाहिए। स्वयं-रेफरल, डुप्लिकेट खाते, बॉट और सामूहिक स्पैम नहीं गिने जाते और इनाम रद्द कर सकते हैं।'],
      ['इनाम, वॉलेट और भुगतान समीक्षा', 'पात्र इनाम सर्वर पर गणना होकर आपके खाते के लेजर में दर्ज होते हैं, इसलिए इतिहास स्क्रीनशॉट पर निर्भर हुए बिना देख सकते हैं। निकासी सत्यापित गंतव्य पर जाती है और भुगतान चिह्नित होने से पहले समीक्षा हो सकती है। उपलब्धता, न्यूनतम और मुद्रा आपके देश पर निर्भर करते हैं।'],
      ['दोस्तों से एजेंसी पैमाने तक', 'कुछ दोस्तों को बुलाने से बढ़कर व्यवस्थित भर्ती या क्रिएटर प्रबंधन करना हो तो Sigo एजेंसी प्रोग्राम के लिए आवेदन करें। स्वीकृत एजेंसी को लिखित अनुबंध के तहत कोड और कैंपेन सेटअप, क्रिएटर-प्रबंधन मार्गदर्शन और भुगतान प्रक्रिया मिलती है, साथ ही एजेंसी और उसके क्रिएटर्स की सुरक्षा के सत्यापन नियम लागू होते हैं।'],
    ],
    [
      ['मेरा इनवाइट कोड कहाँ मिलेगा?', 'साइन इन के बाद Sigo का इनवाइट या रेफरल सेक्शन खोलें। आपका व्यक्तिगत कोड और लिंक खाते से जुड़े हैं; इन्हें बेचें या स्पैम टिप्पणियों में पोस्ट न करें।'],
      ['क्या मेरा दोस्त 18+ होना जरूरी है?', 'हाँ। Sigo केवल 18 वर्ष और उससे अधिक उम्र के वयस्कों के लिए है और नाबालिगों को बुलाना प्रतिबंधित है।'],
      ['क्या एक साथ कई लोगों को बुलाकर कमा सकते हैं?', 'अपने वयस्क नेटवर्क में कोड साझा कर सकते हैं, पर सामूहिक स्पैम मना है। व्यवस्थित भर्ती या क्रिएटर प्रबंधन के लिए एजेंसी प्रोग्राम में आवेदन करें।'],
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  page(
    'id',
    'Undang teman ke Sigo dan dapat penghasilan — Panduan',
    'Undang teman dewasa ke Sigo dengan kode referensi dan dapatkan penghasilan sesuai kampanye aktif. Atribusi di server, verifikasi, dan aturan anti-penipuan.',
    'Undang teman ke Sigo. Dapatkan penghasilan saat undangannya nyata.',
    'Kode referensi pribadi memudahkan Anda membagikan Sigo kepada teman dewasa yang mencari obrolan privat dan panggilan video dengan persetujuan. Undangan dicatat di server, dan hadiah hanya diberikan untuk pendaftaran yang memenuhi syarat dan terverifikasi sesuai aturan kampanye. Untuk merekrut dalam jumlah besar, program agensi menyediakan kode, rencana, dan verifikasi pembayaran tersendiri.',
    [
      ['Cara kerja undangan referensi', 'Salin kode atau tautan dari layar undangan dan kirim kepada teman berusia 18 tahun ke atas. Saat mereka membuat akun sendiri dan memasukkan kode Anda, pendaftaran tercatat atas nama Anda. Teman yang memutuskan melanjutkan; jangan menekan siapa pun atau meminta membuat profil palsu.'],
      ['Undangan yang memenuhi syarat', 'Ketentuan kampanye menentukan negara, tanggal, dan langkah verifikasi yang berlaku. Pendaftaran harus baru, asli, dan patuh aturan komunitas. Referensi diri sendiri, akun ganda, bot, dan spam massal tidak dihitung serta dapat membatalkan hadiah.'],
      ['Hadiah, dompet, dan peninjauan pembayaran', 'Hadiah yang memenuhi syarat dihitung di server dan dicatat di buku besar akun Anda, jadi riwayat bisa diperiksa tanpa bergantung pada screenshot. Penarikan dikirim ke tujuan terverifikasi dan dapat ditinjau sebelum ditandai dibayar. Ketersediaan, minimum, dan mata uang bergantung pada negara Anda.'],
      ['Dari teman ke skala agensi', 'Jika beralih dari mengundang beberapa teman ke perekrutan atau pengelolaan kreator dalam jumlah besar, daftar ke Program Agensi Sigo. Agensi yang disetujui mendapat penyiapan kode dan kampanye, orientasi manajemen kreator, dan penjelasan pembayaran berdasarkan perjanjian tertulis, ditambah syarat verifikasi yang melindungi agensi dan kreatornya.'],
    ],
    [
      ['Di mana kode undangan saya?', 'Buka bagian undangan atau referensi di Sigo setelah masuk. Kode dan tautan pribadi Anda terikat ke akun; jangan dijual atau diposting di komentar spam.'],
      ['Apakah teman saya harus berusia 18+?', 'Ya. Sigo hanya untuk dewasa 18 tahun ke atas dan mengundang anak di bawah umur dilarang.'],
      ['Bisakah saya mendapat penghasilan dengan mengundang banyak orang sekaligus?', 'Anda boleh membagikan kode ke jaringan dewasa sendiri, tetapi spam massal dilarang. Untuk perekrutan sistematis atau manajemen kreator, daftar ke Program Agensi.'],
    ],
  ),

  // ---------------------------------------------------------------- Thai
  page(
    'th',
    'ชวนเพื่อนมา Sigo แล้วรับรายได้ — คู่มือแนะนำเพื่อน',
    'ชวนเพื่อนผู้ใหญ่มาที่ Sigo ด้วยโค้ดแนะนำและรับรายได้ตามเงื่อนไขแคมเปญที่เปิดอยู่ ติดตามบนเซิร์ฟเวอร์ ตรวจสอบได้ และมีกฎป้องกันการฉ้อโกง',
    'ชวนเพื่อนมา Sigo รับรายได้เมื่อการชวนนั้นเป็นของจริง',
    'โค้ดแนะนำส่วนตัวช่วยให้แชร์ Sigo กับเพื่อนผู้ใหญ่ที่ต้องการแชทส่วนตัวและการโทรวิดีโอที่雙方ยินยอม การแนะนำถูกบันทึกบนเซิร์ฟเวอร์ และรางวัลมอบให้เฉพาะการสมัครที่เข้าเกณฑ์และผ่านการยืนยันตามกฎแคมเปญเท่านั้น หากต้องการสรรหาจำนวนมาก โปรแกรมเอเจนซีมีโค้ด แผน และการตรวจสอบการจ่ายเงินแยกต่างหาก',
    [
      ['การชวนผ่านโค้ดแนะนำทำงานอย่างไร', 'คัดลอกโค้ดหรือลิงก์จากหน้าชวนเพื่อนและส่งให้เพื่อนอายุ 18 ปีขึ้นไป เมื่อพวกเขาสร้างบัญชีเองและกรอกโค้ดของคุณ การสมัครจะถูกบันทึกในชื่อคุณ เพื่อนตัดสินใจเองว่าจะทำต่อหรือไม่ อย่ากดดันหรือขอให้สร้างโปรไฟล์ปลอม'],
      ['การชวนแบบไหนเข้าเกณฑ์', 'เงื่อนไขแคมเปญกำหนดประเทศ วันที่ และขั้นตอนยืนยันที่ใช้ได้ การสมัครต้องใหม่ เป็นของจริง และเป็นไปตามกฎชุมชน การแนะนำตัวเอง บัญชีซ้ำ บอต และสแปมจำนวนมากไม่นับและอาจยกเลิกรางวัลได้'],
      ['รางวัล กระเป๋าเงิน และการตรวจสอบการจ่าย', 'รางวัลที่เข้าเกณฑ์คำนวณบนเซิร์ฟเวอร์และบันทึกในบัญชีแยกประเภทของคุณ จึงตรวจประวัติได้โดยไม่ต้องพึ่งภาพหน้าจอ การถอนเงินส่งไปยังปลายทางที่ยืนยันแล้วและอาจถูกตรวจก่อนทำเครื่องหมายว่าจ่ายแล้ว ความพร้อม ยอดขั้นต่ำ และสกุลเงินขึ้นอยู่กับประเทศของคุณ'],
      ['จากเพื่อนสู่ระดับเอเจนซี', 'หากเปลี่ยนจากการชวนเพื่อนไม่กี่คนไปสู่การสรรหาหรือดูแลครีเอเตอร์จำนวนมาก ให้สมัครโปรแกรมเอเจนซี Sigo เอเจนซีที่อนุมัติจะได้รับการตั้งค่าโค้ดและแคมเปญ แนะนำการจัดการครีเอเตอร์ และอธิบายการจ่ายเงินตามสัญญาเป็นลายลักษณ์อักษร พร้อมข้อกำหนดการยืนยันที่ปกป้องทั้งเอเจนซีและครีเอเตอร์'],
    ],
    [
      ['หาโค้ดชวนเพื่อนได้ที่ไหน', 'เปิดส่วนชวนเพื่อนหรือแนะนำใน Sigo หลังเข้าสู่ระบบ โค้ดและลิงก์ส่วนตัวผูกกับบัญชีของคุณ อย่าขายหรือโพสต์ในคอมเมนต์สแปม'],
      ['เพื่อนต้องอายุ 18 ปีขึ้นไปไหม', 'ใช่ Sigo สำหรับผู้ใหญ่ 18 ปีขึ้นไปเท่านั้น และห้ามชวนผู้เยาว์'],
      ['ชวนหลายคนพร้อมกันเพื่อรับรายได้ได้ไหม', 'แชร์โค้ดกับเครือข่ายผู้ใหญ่ของคุณได้ แต่ห้ามสแปมจำนวนมาก หากต้องการสรรหาอย่างเป็นระบบหรือดูแลครีเอเตอร์ ให้สมัครโปรแกรมเอเจนซี'],
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  page(
    'ja',
    'Sigo に友だちを招待して報酬 — 紹介ガイド',
    '紹介コードで成人の友だちを Sigo に招待し、実施中のキャンペーン条件で報酬を受け取る方法。サーバー記録、本人確認、不正防止ルール。大人数ならエージェンシー制度があり、報酬は保証されません。',
    '友だちを Sigo に招待。本物の招待で報酬を。',
    '個人の紹介コードがあれば、プライベートチャットと合意のあるビデオ通話を求める成人の友だちに Sigo を簡単に共有できます。招待はサーバーで記録され、報酬はキャンペーン規約を満たす対象で確認済みの登録にのみ付与されます。大人数で募集する場合は、専用のコード・プラン・支払い確認を備えたエージェンシープログラムを利用します。',
    [
      ['紹介招待の仕組み', '招待画面からコードまたはリンクをコピーし、18歳以上の友だちに送ります。友だちが自分のアカウントを作成してコードを入力すると、登録があなたに紐づきます。続けるかどうかは友だちが決めます。強要したり偽プロフィールを作らせたりしてはいけません。'],
      ['対象になる招待とは', 'キャンペーン条件が対象国、期間、確認ステップを定めます。登録は新規で実在し、コミュニティ規約に従う必要があります。自己紹介、重複アカウント、ボット、大量スパムは対象外で、報酬が取り消されることがあります。'],
      ['報酬、ウォレット、支払い確認', '対象報酬はサーバーで計算されアカウント台帳に記録されるため、スクリーンショットに頼らず履歴を確認できます。出金は確認済みの宛先に送られ、支払い済みになる前に審査される場合があります。提供状況、最低額、通貨は国によります。'],
      ['友だち招待からエージェンシー規模へ', '数人の友だち招待から、大人数の募集やクリエイター管理へ進む場合は Sigo エージェンシープログラムに応募します。承認されたエージェンシーは書面契約のもとでコードとキャンペーンの設定、クリエイター管理の説明、支払い手続きの案内を受け、エージェンシーとクリエイターを守る確認要件が適用されます。'],
    ],
    [
      ['招待コードはどこで確認できますか？', 'ログイン後、Sigo の招待または紹介セクションを開きます。個人コードと共有リンクはアカウントに紐づくので、販売したりスパムコメントに載せたりしないでください。'],
      ['友だちは18歳以上である必要がありますか？', 'はい。Sigo は18歳以上の成人専用で、未成年の招待は禁止されています。'],
      ['多くの人を一度に招待して報酬を得られますか？', '自分の成人ネットワークにコードを共有することはできますが、大量スパムは禁止です。体系的な募集やクリエイター管理にはエージェンシープログラムに応募してください。'],
    ],
  ),

  // ---------------------------------------------------------------- Korean
  page(
    'ko',
    'Sigo에 친구 초대하고 수익 받기 — 추천 가이드',
    '추천 코드로 성인 친구를 Sigo에 초대하고 진행 중인 캠페인 조건에 따라 수익을 받으세요. 서버 기록, 검증, 부정행위 방지 규칙을 안내하며 수익은 보장되지 않습니다.',
    'Sigo에 친구를 초대하세요. 진짜 초대에만 수익이 따릅니다.',
    '개인 추천 코드로 비공개 채팅과 상호 동의 영상 통화를 원하는 성인 친구에게 Sigo를 쉽게 공유할 수 있습니다. 초대는 서버에 기록되며 보상은 캠페인 규칙을 충족하는 유효하고 검증된 가입에만 지급됩니다. 대규모 모집이 필요하면 별도 코드, 플랜, 정산 검증을 제공하는 에이전시 프로그램을 이용하세요.',
    [
      ['추천 초대 작동 방식', '초대 화면에서 코드나 링크를 복사해 18세 이상 친구에게 보내세요. 친구가 직접 계정을 만들고 내 코드를 입력하면 가입이 내 계정에 연결됩니다. 계속할지는 친구가 결정하며 누구도 강요하거나 가짜 프로필을 만들게 해서는 안 됩니다.'],
      ['유효한 초대의 조건', '캠페인 조건이 적용 국가, 기간, 검증 단계를 정합니다. 가입은 신규이고 실제이며 커뮤니티 규칙을 지켜야 합니다. 자기 추천, 중복 계정, 봇, 대량 스팸은 인정되지 않으며 보상이 취소될 수 있습니다.'],
      ['보상, 지갑, 정산 검토', '유효한 보상은 서버에서 계산되어 계정 원장에 기록되므로 스크린샷 없이 내역을 확인할 수 있습니다. 출금은 검증된 목적지로 가며 지급 완료 표시 전에 검토될 수 있습니다. 이용 가능 여부, 최소 금액, 통화는 국가에 따라 다릅니다.'],
      ['친구 초대에서 에이전시 규모로', '몇 명의 친구 초대를 넘어 체계적인 모집이나 대규모 크리에이터 관리로 가려면 Sigo 에이전시 프로그램에 지원하세요. 승인된 에이전시는 서면 계약에 따라 코드와 캠페인 설정, 크리에이터 관리 안내, 정산 절차 설명을 받으며 에이전시와 소속 크리에이터를 보호하는 검증 요건이 적용됩니다.'],
    ],
    [
      ['초대 코드는 어디서 찾나요?', '로그인 후 Sigo의 초대 또는 추천 섹션을 여세요. 개인 코드와 공유 링크는 계정에 연결되며 판매하거나 스팸 댓글에 올리면 안 됩니다.'],
      ['친구가 18세 이상이어야 하나요?', '예. Sigo는 18세 이상 성인 전용이며 미성년자 초대는 금지됩니다.'],
      ['한 번에 많은 사람을 초대해 수익을 얻을 수 있나요?', '본인의 성인 네트워크에 코드를 공유할 수는 있지만 대량 스팸은 금지됩니다. 체계적인 모집이나 크리에이터 관리는 에이전시 프로그램에 지원하세요.'],
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  page(
    'zh',
    '邀请好友加入 Sigo 并赚钱 — 推荐指南',
    '使用推荐码邀请成年好友加入 Sigo，并按当前活动条款赚钱。服务器记录归因，身份验证，明确的防作弊规则。奖励仅限符合条件的真实注册，禁止垃圾信息，收入不保证固定。',
    '邀请好友加入 Sigo，真实邀请才带来收益。',
    '你的个人推荐码可以轻松把 Sigo 分享给寻找私密聊天和双方同意的视频通话的成年好友。邀请会在服务器上记录，奖励只发给符合活动规则、经过验证的有效注册。如果想大规模招募，代理商计划提供独立的推荐码、方案和结算审核。',
    [
      ['推荐邀请如何运作', '从邀请页面复制你的推荐码或链接，发送给 18 岁及以上的好友。好友自行创建账户并输入你的推荐码后，注册就会归因到你名下。好友自己决定是否继续；不应强迫任何人，也不应要求对方创建虚假资料。'],
      ['哪些邀请符合条件', '活动条款规定适用的国家、日期和验证步骤。注册必须是新用户、真实且遵守社区规则。自我推荐、重复账户、机器人和大量垃圾信息不算有效，并可能导致奖励被取消。'],
      ['奖励、钱包与结算审核', '符合条件的奖励在服务器上计算并记入你的账户账本，因此可以查看记录而不依赖截图。提现会发送到已验证的收款方式，并可能在标记为已支付前接受审核。可用性、最低金额和币种取决于你所在的国家。'],
      ['从邀请好友到代理商规模', '如果你从邀请几位好友过渡到批量招募或管理创作者，请申请 Sigo 代理商计划。获批代理商会按书面协议获得推荐码和活动设置、创作者管理入门指导以及结算流程说明，同时适用保护代理商及其创作者的验证要求。'],
    ],
    [
      ['在哪里找到我的邀请码？', '登录后打开 Sigo 的邀请或推荐栏目。你的个人推荐码和分享链接与账户绑定，不要出售或在垃圾评论中发布。'],
      ['好友必须年满 18 岁吗？', '是的。Sigo 严格面向 18 岁及以上成年人，禁止邀请未成年人。'],
      ['可以一次邀请很多人来赚钱吗？', '可以把推荐码分享给你自己的成年人社交圈，但禁止批量垃圾信息。如需系统化招募或创作者管理，请申请代理商计划。'],
    ],
  ),

  // ---------------------------------------------------------------- Malay
  page(
    'ms',
    'Jemput rakan ke Sigo dan jana wang — Panduan rujukan',
    'Jemput rakan dewasa ke Sigo dengan kod rujukan dan jana wang mengikut syarat kempen aktif. Atribusi di pelayan, pengesahan dan peraturan anti-penipuan.',
    'Jemput rakan ke Sigo. Jana wang apabila jemputan itu benar.',
    'Kod rujukan peribadi memudahkan anda berkongsi Sigo dengan rakan dewasa yang mencari sembang peribadi dan panggilan video dengan persetujuan. Jemputan direkodkan di pelayan, dan ganjaran hanya diberikan untuk pendaftaran layak dan disahkan yang mematuhi peraturan kempen. Untuk merekrut secara besar-besaran, program agensi menyediakan kod, pelan dan pengesahan pembayaran sendiri.',
    [
      ['Cara jemputan rujukan berfungsi', 'Salin kod atau pautan dari skrin jemputan dan hantar kepada rakan berumur 18 tahun ke atas. Apabila mereka membuka akaun sendiri dan memasukkan kod anda, pendaftaran diatribusikan kepada anda. Rakan yang menentukan sama ada mahu meneruskan; jangan paksa sesiapa atau minta mereka membuat profil palsu.'],
      ['Jemputan yang layak', 'Syarat kempen menetapkan negara, tarikh dan langkah pengesahan yang sah. Pendaftaran mesti baharu, benar dan mematuhi peraturan komuniti. Rujukan diri sendiri, akaun pendua, bot dan spam pukal tidak dikira serta boleh membatalkan ganjaran.'],
      ['Ganjaran, dompet dan semakan pembayaran', 'Ganjaran layak dikira di pelayan dan dicatat dalam lejar akaun anda, jadi sejarah boleh disemak tanpa bergantung pada tangkapan skrin. Pengeluaran pergi ke destinasi disahkan dan boleh disemak sebelum ditanda dibayar. Ketersediaan, minimum dan mata wang bergantung pada negara anda.'],
      ['Daripada rakan kepada skala agensi', 'Jika anda beralih daripada menjemput beberapa rakan kepada merekrut atau mengurus pencipta secara pukal, mohon Program Agensi Sigo. Agensi yang diluluskan mendapat persediaan kod dan kempen, orientasi pengurusan pencipta dan penjelasan pembayaran di bawah perjanjian bertulis, serta syarat pengesahan yang melindungi agensi dan penciptanya.'],
    ],
    [
      ['Di mana saya boleh mendapatkan kod jemputan?', 'Buka bahagian jemputan atau rujukan Sigo selepas log masuk. Kod dan pautan peribadi terikat pada akaun anda; jangan jual atau siarkan dalam komen spam.'],
      ['Adakah rakan saya perlu berumur 18+?', 'Ya. Sigo hanya untuk dewasa 18 tahun ke atas dan menjemput kanak-kanak bawah umur adalah dilarang.'],
      ['Bolehkah saya menjana wang dengan menjemput ramai orang sekaligus?', 'Anda boleh berkongsi kod dengan rangkaian dewasa sendiri, tetapi spam pukal tidak dibenarkan. Untuk merekrut secara sistematik atau mengurus pencipta, mohon Program Agensi.'],
    ],
  ),

  // ---------------------------------------------------------------- Persian
  page(
    'fa',
    'دعوت دوستان به Sigo و کسب درآمد — راهنمای معرفی',
    'دوستان بزرگسال خود را با کد معرف به Sigo دعوت کنید و بر اساس شرایط کمپین فعال درآمد کسب کنید. ثبت در سرور، راستی‌آزمایی و قوانین ضد تقلب.',
    'دوستان را به Sigo دعوت کنید؛ وقتی دعوت واقعی باشد درآمد بگیرید.',
    'کد معرف شخصی شما اشتراک‌گذاری Sigo با دوستان بزرگسالی که به دنبال گفتگوی خصوصی و تماس ویدیویی با رضایت طرفین هستند را آسان می‌کند. دعوت‌ها در سرور ثبت می‌شوند و پاداش فقط برای ثبت‌نام‌های واجد شرایط و تأییدشده مطابق قوانین کمپین داده می‌شود. برای جذب در مقیاس بزرگ، برنامه آژانس کدها، طرح‌ها و بررسی پرداخت جداگانه دارد.',
    [
      ['دعوت معرفی چگونه کار می‌کند', 'کد یا لینک خود را از صفحه دعوت کپی کنید و برای دوستان ۱۸ سال به بالا بفرستید. وقتی آن‌ها حساب خود را می‌سازند و کد شما را وارد می‌کنند، ثبت‌نام به نام شما ثبت می‌شود. ادامه دادن با خود دوست است؛ کسی را تحت فشار نگذارید و از او نخواهید پروفایل جعلی بسازد.'],
      ['کدام دعوت واجد شرایط است', 'شرایط کمپین کشورها، تاریخ‌ها و مراحل راستی‌آزمایی معتبر را تعیین می‌کند. ثبت‌نام باید جدید، واقعی و مطابق قوانین انجمن باشد. معرفی خودی، حساب‌های تکراری، ربات‌ها و اسپم انبوه حساب نمی‌شوند و ممکن است پاداش را لغو کنند.'],
      ['پاداش، کیف پول و بررسی پرداخت', 'پاداش‌های واجد شرایط در سرور محاسبه و در دفتر حساب شما ثبت می‌شوند، بنابراین بدون اتکا به اسکرین‌شات تاریخچه را می‌بینید. برداشت‌ها به مقصد تأییدشده ارسال می‌شوند و ممکن است پیش از ثبت پرداخت‌شده بررسی شوند. دسترس‌پذیری، حداقل مبلغ و ارز به کشور شما بستگی دارد.'],
      ['از دوستان تا مقیاس آژانس', 'اگر از دعوت چند دوست به جذب یا مدیریت گروهی سازندگان می‌روید، برای برنامه آژانس Sigo درخواست دهید. آژانس تأییدشده طبق قرارداد مکتوب راه‌اندازی کد و کمپین، آموزش مدیریت سازنده و توضیح پرداخت را می‌گیرد و الزامات راستی‌آزمایی برای محافظت از آژانس و سازندگانش اعمال می‌شود.'],
    ],
    [
      ['کد دعوت خود را کجا پیدا کنم؟', 'پس از ورود، بخش دعوت یا معرفی Sigo را باز کنید. کد و لینک شخصی به حساب شما متصل است؛ آن را نفروشید و در نظرات اسپم منتشر نکنید.'],
      ['آیا دوستم باید ۱۸ سال یا بیشتر داشته باشد؟', 'بله. Sigo فقط برای بزرگسالان ۱۸ سال به بالا است و دعوت افراد زیر سن قانونی ممنوع است.'],
      ['آیا با دعوت هم‌زمان افراد زیاد می‌توانم درآمد کسب کنم؟', 'می‌توانید کد را در شبکه بزرگسالان خودتان به اشتراک بگذارید، اما اسپم انبوه ممنوع است. برای جذب نظام‌مند یا مدیریت سازندگان، درخواست برنامه آژانس دهید.'],
    ],
  ),
];
