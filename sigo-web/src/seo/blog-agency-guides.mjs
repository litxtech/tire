// Localized agency and earnings guides for all 17 languages. Explains referral
// invites, the agency program, server-calculated commission, verification,
// reviewed payouts and operational support for bulk agency moves, without
// promising fixed earnings or automatic cash bonuses.

function post(language, slug, title, description, h1, intro, sections, tips) {
  return {
    key: `${language}-agency-earn-guide`,
    language,
    topic: 'agency-earn-guide',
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

export const AGENCY_GUIDE_POSTS = [
  // ---------------------------------------------------------------- English
  post(
    'en', 'agency-earn-guide-invite-friends-and-grow-with-sigo',
    'Sigo agency and earn guide: invite friends, manage creators',
    'How earning works on Sigo: invite adult friends with a referral code, apply as an agency, understand server-calculated commission, payouts and honest rules.',
    'Sigo agency and earn guide: invite friends, manage creators.',
    'Sigo gives adult users and organized teams two ways to earn from a private chat and video call app: share a personal referral code with friends, or apply to the Global Agency Program to recruit users or manage creators. Here is how both paths work, what the platform actually checks, and what it will never promise.',
    [
      ['Start with a referral code and real friends', 'Your invite code is for adults you genuinely know. A friend creates their own account, enters the code and completes the eligibility steps in the active campaign; the server attributes the sign-up to you. Rewards follow the campaign terms in force. Self-referral, duplicate accounts, bots and mass spam are rejected, and nobody should be pressured into joining.'],
      ['Apply as an agency to work at scale', 'Agencies come in two models: user-acquisition agencies promote Sigo with approved referral codes and campaigns, while creator-management agencies represent adult creators under a written plan. Before earning or withdrawing, an agency verifies its business and at least one verified owner. Commission is calculated on the server from recorded, eligible transactions; the ledger is append-only so corrections appear as new entries, never rewritten history.'],
      ['Support for a bulk move and clear compliance', 'An agency transferring a team or creator roster to Sigo can request operational onboarding under the written agreement: launch calls, verification help, referral-code and campaign setup, creator-management orientation and payout walkthroughs. That is setup guidance, not a guaranteed cash bonus or income promise. Fake accounts, bots, undisclosed paid sign-ups, spam and targeting minors are prohibited, and payout requests reserve the amount, go through finance review and are marked paid only after the transfer is sent.'],
    ],
    [
      'Share your referral code only with adults you know.',
      'Apply as an agency before recruiting a team at scale.',
      'Read the commission plan and verify how it is calculated.',
      'Expect payout review; methods, minimums and currencies vary by country.',
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  post(
    'tr', 'ajans-ve-para-kazanma-rehberi-arkadasini-davet-et',
    'Sigo ajans ve para kazanma rehberi: arkadaşını davet et',
    'Sigo’da para kazanma: davet koduyla arkadaşını getir, ajans ol, sunucuda hesaplanan komisyonu, doğrulanmış ödemeleri ve gerçek kuralları öğren.',
    'Sigo ajans ve para kazanma rehberi: arkadaşını davet et, para kazan.',
    'Sigo, yetişkin kullanıcılara ve ekiplere özel sohbet ile görüntülü arama uygulamasından iki yolla kazanç imkânı sunar: kişisel davet kodunu arkadaşlarınla paylaşmak ya da kullanıcı getirmek veya içerik üreticisi yönetmek için Global Ajans Programı’na başvurmak. İki yolun nasıl işlediğini, platformun neyi kontrol ettiğini ve neyi asla vaat etmeyeceğini anlatıyoruz.',
    [
      ['Davet koduyla gerçek arkadaşlardan başla', 'Davet kodun, gerçekten tanıdığın yetişkinler içindir. Arkadaşın kendi hesabını açar, kodu girer ve aktif kampanyadaki uygunluk adımlarını tamamlar; sunucu kaydı senin adına ilişkilendirir. Ödüller yürürlükteki kampanya koşullarına göre belirlenir. Kendi kendine davet, çoklu hesap, bot ve toplu spam reddedilir; kimse katılmaya zorlanmamalıdır.'],
      ['Büyümek için ajans olarak başvur', 'Ajanslar iki modelde çalışır: kullanıcı kazanımı ajansları Sigo’yu onaylı referans kodları ve kampanyalarla tanıtır; içerik üretici yönetimi ajansları yetişkin üreticileri yazılı plan kapsamında temsil eder. Ajans, kazanç veya ödemeden önce işletmesini ve en az bir doğrulanmış sahibini doğrulatır. Komisyon, kayıtlı ve uygun işlemlerden sunucuda hesaplanır; defter yalnızca ekleme yapılarak tutulur, düzeltmeler geçmişi silmeden yeni kayıt olur.'],
      ['Toplu taşıma desteği ve net kurallar', 'Ekibini veya üretici listesini Sigo’ya taşıyan ajans, yazılı sözleşme kapsamında operasyonel kurulum desteği isteyebilir: açılış görüşmeleri, doğrulama yardımı, referans kodu ve kampanya kurulumu, üretici yönetimi oryantasyonu ve ödeme süreci rehberliği. Bu kurulum rehberliğidir; nakit bonus veya kazanç garantisi değildir. Sahte hesap, bot, gizlenmiş ücretli kayıt, spam ve reşit olmayanları hedeflemek yasaktır; ödeme talebi tutarı rezerve eder, finans incelemesinden geçer ve ancak transfer yapıldıktan sonra ödendi işaretlenir.'],
    ],
    [
      'Davet kodunu yalnızca tanıdığın yetişkinlerle paylaş.',
      'Büyük ekip kurmadan önce ajans olarak başvur.',
      'Komisyon planını oku ve nasıl hesaplandığını doğrula.',
      'Ödeme incelemesini bekle; yöntem, minimum ve para birimi ülkeye göre değişir.',
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  post(
    'es', 'guia-agencias-ganar-dinero-invitar-amigos-sigo',
    'Guía de agencias y ganancias de Sigo: invita amigos y gana',
    'Cómo ganar en Sigo: invita amigos adultos con un código, solicita ser agencia, entiende la comisión calculada en servidor, los pagos verificados y las reglas reales.',
    'Guía de agencias y ganancias de Sigo: invita amigos y gana.',
    'Sigo ofrece a usuarios adultos y equipos organizados dos formas de ganar con una app de chat privado y videollamadas: compartir un código de referido personal con amigos o solicitar el Programa Global de Agencias para captar usuarios o gestionar creadores. Te contamos cómo funcionan ambas vías, qué comprueba la plataforma y qué nunca prometerá.',
    [
      ['Empieza con un código y amigos reales', 'Tu código es para adultos que conoces de verdad. Tu amigo crea su propia cuenta, introduce el código y completa los pasos de elegibilidad de la campaña activa; el servidor te atribuye el registro. Las recompensas siguen las condiciones vigentes. El autoreferido, las cuentas duplicadas, los bots y el spam masivo se rechazan, y nadie debe sentirse presionado a unirse.'],
      ['Solicita ser agencia para crecer', 'Hay dos modelos: las agencias de adquisición promocionan Sigo con códigos y campañas aprobados, y las agencias de gestión representan a creadores adultos bajo un plan escrito. Antes de ganar o retirar, la agencia verifica su negocio y al menos un propietario verificado. La comisión se calcula en el servidor a partir de transacciones registradas y elegibles; el libro es de solo adición, así que las correcciones son asientos nuevos.'],
      ['Apoyo en una migración en bloque y reglas claras', 'Una agencia que traslada un equipo o cartera de creadores a Sigo puede pedir acompañamiento operativo según el contrato escrito: reunión de inicio, ayuda con la verificación, configuración de códigos y campañas, orientación de gestión de creadores y explicación de pagos. Es orientación de puesta en marcha, no un bono garantizado ni promesa de ingresos. Se prohíben cuentas falsas, bots, registros pagados no declarados, spam y dirigirse a menores; la solicitud de pago reserva el importe, pasa por finanzas y se marca pagada solo tras enviar la transferencia.'],
    ],
    [
      'Comparte tu código solo con adultos que conozcas.',
      'Solicita el programa de agencias antes de reclutar en volumen.',
      'Lee el plan de comisión y verifica cómo se calcula.',
      'Espera revisión del pago; métodos, mínimos y monedas varían por país.',
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  post(
    'ar', 'dalil-alwikalat-walarb-min-dawat-alasdiqaa-fi-sigo',
    'دليل الوكالات والربح في Sigo: ادعُ الأصدقاء واربح',
    'كيف تربح في Sigo: ادعُ أصدقاء بالغين برمز إحالة، قدّم كوكالة، وافهم العمولة المحسوبة في الخادم والمدفوعات الموثقة والقواعد الواقعية.',
    'دليل الوكالات والربح في Sigo: ادعُ الأصدقاء واربح.',
    'يوفر Sigo للمستخدمين البالغين والفرق المنظمة طريقتين للكسب عبر تطبيق دردشة خاصة ومكالمات فيديو: مشاركة رمز إحالة شخصي مع الأصدقاء، أو التقديم إلى برنامج الوكالات العالمي لجذب المستخدمين أو إدارة المنشئين. نشرح كيف يعمل المساران، وما تتحقق منه المنصة فعلاً، وما لن تعد به أبداً.',
    [
      ['ابدأ برمز إحالة وأصدقاء حقيقيين', 'رمزك مخصص للبالغين الذين تعرفهم حقاً. ينشئ صديقك حسابه الخاص ويدخل الرمز ويكمل خطوات الأهلية في الحملة النشطة؛ فينسب الخادم التسجيل إليك. تتبع المكافآت شروط الحملة السارية. تُرفض الإحالة الذاتية والحسابات المكررة والبوتات والسبام الجماعي، ولا يجوز إجبار أحد على الانضمام.'],
      ['قدّم كوكالة للعمل على نطاق واسع', 'للوكالات نموذجان: وكالات جذب المستخدمين تروّج لـ Sigo برموز وحملات معتمدة، ووكالات إدارة المنشئين تمثّل المنشئين البالغين بموجب خطة مكتوبة. قبل الربح أو السحب تتحقق الوكالة من نشاطها ومن مالك موثق واحد على الأقل. تُحسب العمولة في الخادم من المعاملات المسجلة المؤهلة؛ الدفتر إضافة فقط لذا تظهر التصحيحات كقيود جديدة.'],
      ['دعم الانتقال الجماعي وقواعد واضحة', 'الوكالة التي تنقل فريقاً أو قائمة منشئين إلى Sigo يمكنها طلب دعم تشغيلي وفق العقد المكتوب: اجتماع انطلاق، مساعدة في التحقق، إعداد الرمز والحملة، إرشاد إدارة المنشئين وشرح payout. هذا إرشاد إعداد وليس مكافأة نقدية مضمونة أو وعداً بالدخل. الحسابات المزيفة والبوتات والتسجيلات المدفوعة غير المعلنة والسبام واستهداف القاصرين ممنوعة؛ طلب payout يحجز المبلغ ويمر على مراجعة المالية ولا يُعلّم مدفوعاً إلا بعد إرسال التحويل.'],
    ],
    [
      'شارك رمز الإحالة مع البالغين الذين تعرفهم فقط.',
      'قدّم كوكالة قبل توظيف فريق على نطاق واسع.',
      'اقرأ خطة العمولة وتحقق من طريقة حسابها.',
      'توقع مراجعة payout؛ الأساليب والحدود الدنيا والعملات تختلف حسب البلد.',
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  post(
    'fil', 'gabay-sa-agency-at-pagkita-mag-imbita-ng-kaibigan-sigo',
    'Gabay sa agency at pagkita sa Sigo: mag-imbita ng kaibigan',
    'Paano kumita sa Sigo: mag-imbita ng adultong kaibigan gamit ang referral code, mag-apply bilang agency, unawain ang commission, payout at tunay na rules.',
    'Gabay sa agency at pagkita sa Sigo: mag-imbita ng kaibigan.',
    'Nagbibigay ang Sigo sa mga adultong user at organisadong team ng dalawang paraan para kumita sa private chat at video call app: ibahagi ang personal referral code sa mga kaibigan, o mag-apply sa Global Agency Program para mag-recruit ng user o mamahala ng creator. Narito kung paano gumagana ang dalawa, ano ang tunay na sinusuri ng platform at ano ang hindi nito ipinapangako.',
    [
      ['Magsimula sa referral code at totoong kaibigan', 'Ang invite code mo ay para sa mga adultong kilala mo talaga. Gagawa ng sariling account ang kaibigan mo, ilalagay ang code at tatapusin ang eligibility steps sa active campaign; itinatala ng server ang sign-up sa iyo. Sumusunod ang reward sa kasalukuyang campaign terms. Tinatanggihan ang self-referral, duplicate account, bot at mass spam, at walang dapat pilitin sa pag-join.'],
      ['Mag-apply bilang agency para lumaki', 'May dalawang modelo ang agency: ang acquisition agencies ay nagpo-promote ng Sigo gamit ang aprubadong code at campaign, habang ang creator-management agencies ay kumakatawan sa adultong creator sa ilalim ng written plan. Bago kumita o mag-withdraw, vine-verify ng agency ang negosyo at kahit isang verified owner. Kinalkula ang commission sa server mula sa nakatalang eligible transactions; append-only ang ledger kaya bagong entry ang corrections.'],
      ['Suporta sa sabay-sabay na paglipat at malinaw na rules', 'Ang agency na inililipat ang team o roster ng creator sa Sigo ay maaaring humiling ng operational onboarding ayon sa written agreement: launch call, tulong sa verification, setup ng code at campaign, creator-management orientation at payout walkthrough. Ito ay gabay sa setup, hindi guaranteed cash bonus o pangako ng kita. Ipinagbabawal ang pekeng account, bot, hindi isinasaad na bayad na sign-up, spam at pag-target sa menor de edad; nagre-reserve ang payout request ng halaga, dumadaan sa finance review at minamarkahang bayad lamang pagkatapos maipadala ang transfer.'],
    ],
    [
      'Ibahagi ang referral code sa adultong kilala mo lang.',
      'Mag-apply bilang agency bago mag-recruit nang maramihan.',
      'Basahin ang commission plan at suriin kung paano ito kinalkula.',
      'Asahan ang payout review; paraan, minimum at currency ay iba-iba ayon sa bansa.',
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  post(
    'pt', 'guia-de-agencias-e-ganhos-convide-amigos-sigo',
    'Guia de agências e ganhos do Sigo: convide amigos e ganhe',
    'Como ganhar no Sigo: convide amigos adultos com um código, candidate-se a agência, entenda a comissão no servidor, pagamentos verificados e regras reais.',
    'Guia de agências e ganhos do Sigo: convide amigos e ganhe.',
    'O Sigo oferece a usuários adultos e equipes organizadas duas formas de ganhar em um app de chat privado e videochamadas: compartilhar seu código de indicação com amigos ou candidatar-se ao Programa Global de Agências para trazer usuários ou gerenciar criadores. Veja como cada caminho funciona, o que a plataforma verifica e o que ela nunca promete.',
    [
      ['Comece com um código e amigos reais', 'Seu código é para adultos que você conhece de verdade. O amigo cria a própria conta, insere o código e conclui as etapas de elegibilidade da campanha ativa; o servidor atribui o cadastro a você. As recompensas seguem as condições vigentes. Autoindicação, contas duplicadas, bots e spam em massa são rejeitados, e ninguém deve ser pressionado a entrar.'],
      ['Candidate-se como agência para crescer', 'Há dois modelos: agências de aquisição promovem o Sigo com códigos e campanhas aprovados, e agências de gestão representam criadores adultos sob plano escrito. Antes de ganhar ou sacar, a agência verifica o negócio e pelo menos um proprietário verificado. A comissão é calculada no servidor a partir de transações registradas e elegíveis; o livro é só de adição, então correções são novos lançamentos.'],
      ['Suporte na migração em bloco e regras claras', 'Uma agência que migra equipe ou carteira de criadores para o Sigo pode pedir suporte operacional conforme o contrato escrito: reunião inicial, ajuda na verificação, configuração de códigos e campanhas, orientação de gestão de criadores e explicação do pagamento. É orientação de implantação, não bônus garantido nem promessa de renda. Contas falsas, bots, cadastros pagos não declarados, spam e direcionamento a menores são proibidos; o pedido de pagamento reserva o valor, passa pela revisão financeira e só é marcado pago após o envio da transferência.'],
    ],
    [
      'Compartilhe o código apenas com adultos que você conhece.',
      'Candidate-se ao programa de agências antes de recrutar em volume.',
      'Leia o plano de comissão e confira como ela é calculada.',
      'Conte com a revisão do pagamento; métodos, mínimos e moedas variam por país.',
    ],
  ),

  // ---------------------------------------------------------------- French
  post(
    'fr', 'guide-agences-et-gains-inviter-amis-sigo',
    'Guide agences et gains Sigo : invitez vos amis et gagnez',
    'Comment gagner sur Sigo : invitez des amis adultes avec un code, devenez agence, comprenez la commission calculée sur le serveur, les paiements vérifiés et les règles réelles.',
    'Guide agences et gains Sigo : invitez vos amis et gagnez.',
    "Sigo propose aux utilisateurs adultes et aux équipes organisées deux façons de gagner avec une appli de chat privé et d'appels vidéo : partager votre code de parrainage avec des amis ou rejoindre le Programme mondial d'agences pour recruter des utilisateurs ou gérer des créateurs. Voici comment chaque voie fonctionne, ce que la plateforme vérifie vraiment et ce qu'elle ne promet jamais.",
    [
      ["Commencez par un code et de vrais amis", "Votre code est destiné aux adultes que vous connaissez réellement. Votre ami crée son propre compte, saisit le code et termine les étapes d'éligibilité de la campagne active ; le serveur vous attribue l'inscription. Les récompenses suivent les conditions en vigueur. L'auto-parrainage, les comptes en double, les robots et le spam massif sont refusés, et personne ne doit être forcé à s'inscrire."],
      ["Devenez agence pour changer d’échelle", "Deux modèles existent : les agences d'acquisition font découvrir Sigo avec des codes et campagnes approuvés, et les agences de gestion représentent des créateurs adultes selon un plan écrit. Avant de gagner ou de retirer, l'agence vérifie son activité et au moins un propriétaire vérifié. La commission est calculée sur le serveur à partir des transactions enregistrées et éligibles ; le registre est en ajout seul, donc les corrections créent de nouvelles lignes."],
      ["Soutien lors d’un transfert groupé et règles claires", "Une agence qui déplace une équipe ou un portefeuille de créateurs vers Sigo peut demander un accompagnement opérationnel prévu par le contrat écrit : réunion de lancement, aide à la vérification, configuration des codes et campagnes, prise en main de la gestion des créateurs et présentation des paiements. C'est un appui au démarrage, pas un bonus garanti ni une promesse de revenus. Faux comptes, robots, inscriptions rémunérées non déclarées, spam et ciblage des mineurs sont interdits ; une demande de paiement réserve le montant, passe par le contrôle financier et n'est marquée payée qu'après l'envoi du virement."],
    ],
    [
      'Partagez votre code uniquement avec des adultes que vous connaissez.',
      'Devenez agence avant de recruter une équipe à grande échelle.',
      'Lisez le plan de commission et vérifiez son mode de calcul.',
      'Attendez le contrôle du paiement ; méthodes, minimums et devises varient.',
    ],
  ),

  // ---------------------------------------------------------------- German
  post(
    'de', 'agentur-und-verdienst-ratgeber-freunde-einladen-sigo',
    'Agentur- und Verdienst-Ratgeber Sigo: Freunde einladen',
    'So verdienen Sie auf Sigo: erwachsene Freunde mit einem Code einladen, eine Agentur werden, serverseitig berechnete Provision, geprüfte Auszahlungen und echte Regeln verstehen.',
    'Agentur- und Verdienst-Ratgeber Sigo: Freunde einladen.',
    'Sigo gibt erwachsenen Nutzern und organisierten Teams zwei Wege, mit einer App für privaten Chat und Videoanrufe zu verdienen: den persönlichen Empfehlungscode mit Freunden teilen oder sich für das Globale Agenturprogramm bewerben, um Nutzer zu gewinnen oder Creator zu betreuen. Hier steht, wie beide Wege funktionieren, was die Plattform wirklich prüft und was sie niemals verspricht.',
    [
      ['Mit Empfehlungscode und echten Freunden starten', 'Ihr Code ist für Erwachsene, die Sie wirklich kennen. Der Freund erstellt ein eigenes Konto, gibt den Code ein und schließt die Berechtigungsschritte der aktiven Kampagne ab; der Server ordnet die Anmeldung Ihnen zu. Prämien folgen den geltenden Kampagnenbedingungen. Selbstempfehlung, Doppelkonten, Bots und Massenspam werden abgelehnt, und niemand darf zum Beitritt gedrängt werden.'],
      ['Als Agentur skalieren', 'Es gibt zwei Modelle: Akquise-Agenturen bewerben Sigo mit freigegebenen Codes und Kampagnen, während Creator-Management-Agenturen erwachsene Creator nach einem schriftlichen Plan vertreten. Vor Verdienst oder Auszahlung verifiziert die Agentur ihr Geschäft und mindestens einen verifizierten Inhaber. Die Provision wird serverseitig aus verbuchten, berechtigten Transaktionen berechnet; das Journal ist nur fortschreibbar, Korrekturen erscheinen als neue Buchungen.'],
      ['Unterstützung beim Gruppenumzug und klare Regeln', 'Eine Agentur, die Team oder Creator-Liste zu Sigo verlegt, kann operative Begleitung nach dem schriftlichen Vertrag anfragen: Startgespräche, Verifizierungshilfe, Einrichtung von Code und Kampagne, Creator-Management-Einweisung und Auszahlungserläuterung. Das ist Einrichtungsbegleitung, kein garantierter Geldbonus und kein Einkommensversprechen. Fake-Konten, Bots, nicht offengelegte bezahlte Anmeldungen, Spam und Ansprache von Minderjährigen sind verboten; eine Auszahlungsanfrage reserviert den Betrag, durchläuft die Finanzprüfung und gilt erst nach Überweisung als bezahlt.'],
    ],
    [
      'Teilen Sie den Code nur mit Erwachsenen, die Sie kennen.',
      'Bewerben Sie sich als Agentur, bevor Sie viele Leute anwerben.',
      'Lesen Sie den Provisionsplan und prüfen Sie die Berechnung.',
      'Rechnen Sie mit Auszahlungsprüfung; Methoden, Minimums und Währungen variieren.',
    ],
  ),

  // ---------------------------------------------------------------- Russian
  post(
    'ru', 'gid-po-agentskoy-programme-i-zarabotku-private-druzei',
    'Гид по агентской программе и заработку в Sigo',
    'Как зарабатывать в Sigo: приглашайте взрослых друзей по коду, становитесь агентством, понимайте серверную комиссию, проверенные выплаты и реальные правила.',
    'Гид по агентской программе и заработку в Sigo.',
    'Sigo даёт взрослым пользователям и организованным командам два способа заработать в приложении для приватного чата и видеозвонков: делиться личным реферальным кодом с друзьями или подать заявку в Глобальную агентскую программу, чтобы привлекать пользователей или вести авторов. Разберём, как работает каждый путь, что платформа реально проверяет и чего никогда не обещает.',
    [
      ['Начните с кода и реальных друзей', 'Ваш код — для взрослых, которых вы действительно знаете. Друг создаёт собственный аккаунт, вводит код и выполняет условия активной кампании; сервер привязывает регистрацию к вам. Вознаграждения следуют действующим условиям. Самоприглашения, дубли аккаунтов, боты и массовый спам отклоняются, а давить на людей нельзя.'],
      ['Подайте заявку агентства для масштаба', 'Есть две модели: агентства привлечения продвигают Sigo по одобренным кодам и кампаниям, а агентства по управлению представляют взрослых авторов по письменному плану. До заработка или вывода агентство подтверждает бизнес и минимум одного проверенного владельца. Комиссия считается на сервере из учтённых подходящих операций; реестр только дополняется, исправления — новые записи.'],
      ['Поддержка массового перехода и понятные правила', 'Агентство, переносящее команду или список авторов в Sigo, может запросить операционное сопровождение по письменному договору: установочные встречи, помощь с верификацией, настройку кода и кампании, обучение управлению авторами и разъяснение выплат. Это помощь с запуском, а не гарантированный бонус и не обещание дохода. Фейковые аккаунты, боты, скрытые платные регистрации, спам и работа с несовершеннолетними запрещены; заявка на выплату резервирует сумму, проходит финансовую проверку и отмечается оплаченной только после перевода.'],
    ],
    [
      'Делитесь кодом только со взрослыми, которых знаете.',
      'Подайте заявку агентства до массового набора команды.',
      'Прочитайте план комиссии и проверьте способ расчёта.',
      'Учитывайте проверку выплаты; способы, минимумы и валюты зависят от страны.',
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  post(
    'hi', 'agency-aur-kamai-guide-dost-ko-bulaye-sigo',
    'Sigo एजेंसी और कमाई गाइड: दोस्तों को बुलाएँ',
    'Sigo पर कैसे कमाएँ: रेफरल कोड से वयस्क दोस्तों को बुलाएँ, एजेंसी बनें, सर्वर पर गणना किया कमीशन, सत्यापित भुगतान और असली नियम समझें।',
    'Sigo एजेंसी और कमाई गाइड: दोस्तों को बुलाएँ और कमाएँ।',
    'Sigo निजी चैट और वीडियो कॉल ऐप में वयस्क उपयोगकर्ताओं और संगठित टीमों को कमाने के दो रास्ते देता है: व्यक्तिगत रेफरल कोड दोस्तों के साथ साझा करना, या उपयोगकर्ता जोड़ने या क्रिएटर प्रबंधन के लिए ग्लोबल एजेंसी प्रोग्राम में आवेदन करना। जानें दोनों रास्ते कैसे काम करते हैं, प्लेटफ़ॉर्म वास्तव में क्या जाँचता है और क्या कभी वादा नहीं करता।',
    [
      ['रेफरल कोड और असली दोस्तों से शुरू करें', 'आपका कोड उन वयस्कों के लिए है जिन्हें आप सच में जानते हैं। दोस्त खुद खाता बनाता है, कोड डालता है और सक्रिय कैंपेन के पात्रता चरण पूरे करता है; सर्वर पंजीकरण आपके नाम दर्ज करता है। इनाम मौजूदा कैंपेन शर्तों के अनुसार मिलता है। स्वयं-रेफरल, डुप्लिकेट खाते, बॉट और सामूहिक स्पैम अस्वीकार होते हैं, और किसी पर शामिल होने का दबाव नहीं डाला जाना चाहिए।'],
      ['बड़े पैमाने पर बढ़ने के लिए एजेंसी बनें', 'एजेंसी के दो मॉडल हैं: यूज़र-एक्विज़िशन एजेंसियाँ स्वीकृत कोड और कैंपेन से Sigo का प्रचार करती हैं, और क्रिएटर-मैनेजमेंट एजेंसियाँ लिखित योजना के तहत वयस्क क्रिएटर्स का प्रतिनिधित्व करती हैं। कमाई या निकासी से पहले एजेंसी अपना व्यवसाय और कम से कम एक सत्यापित मालिक सत्यापित करती है। कमीशन दर्ज और पात्र लेन-देन से सर्वर पर गणना होता है; लेजर केवल जोड़ने वाला है, इसलिए सुधार नई प्रविष्टियाँ बनते हैं।'],
      ['समूह स्थानांतरण में सहायता और स्पष्ट नियम', 'जो एजेंसी टीम या क्रिएटर सूची Sigo पर लाती है वह लिखित अनुबंध के तहत परिचालन ऑनबोर्डिंग माँग सकती है: शुरुआती बैठक, सत्यापन मदद, कोड और कैंपेन सेटअप, क्रिएटर प्रबंधन मार्गदर्शन और भुगतान प्रक्रिया की जानकारी। यह सेटअप मार्गदर्शन है, गारंटीकृत नकद बोनस या कमाई का वादा नहीं। नकली खाते, बॉट, छिपी पेड साइन-अप, स्पैम और नाबालिगों को निशाना बनाना प्रतिबंधित है; भुगतान अनुरोध राशि आरक्षित करता है, वित्त समीक्षा से गुजरता है और ट्रांसफर भेजने के बाद ही भुगतान चिह्नित होता है।'],
    ],
    [
      'रेफरल कोड केवल उन वयस्कों से साझा करें जिन्हें आप जानते हैं।',
      'बड़ी टीम भर्ती करने से पहले एजेंसी के लिए आवेदन करें।',
      'कमीशन योजना पढ़ें और उसकी गणना की पुष्टि करें।',
      'भुगतान समीक्षा की अपेक्षा रखें; तरीके, न्यूनतम और मुद्राएँ देश से बदलती हैं।',
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  post(
    'id', 'panduan-agensi-dan-penghasilan-undang-teman-sigo',
    'Panduan agensi dan penghasilan Sigo: undang teman, cari uang',
    'Cara mendapatkan penghasilan di Sigo: undang teman dewasa dengan kode, daftar jadi agensi, pahami komisi di server, pembayaran terverifikasi dan aturan nyata.',
    'Panduan agensi dan penghasilan Sigo: undang teman, cari uang.',
    'Sigo memberi pengguna dewasa dan tim terorganisir dua cara mendapatkan penghasilan dari aplikasi obrolan privat dan panggilan video: membagikan kode referensi pribadi kepada teman, atau mendaftar ke Program Agensi Global untuk menarik pengguna atau mengelola kreator. Berikut cara keduanya bekerja, apa yang benar-benar diperiksa platform, dan apa yang tidak pernah dijanjikannya.',
    [
      ['Mulai dari kode referensi dan teman nyata', 'Kode Anda untuk orang dewasa yang benar-benar Anda kenal. Teman membuat akun sendiri, memasukkan kode, dan menyelesaikan langkah kelayakan di kampanye aktif; server mencatat pendaftaran atas nama Anda. Hadiah mengikuti ketentuan kampanye yang berlaku. Referensi diri sendiri, akun ganda, bot, dan spam massal ditolak, dan tak seorang pun boleh dipaksa bergabung.'],
      ['Daftar jadi agensi untuk berkembang', 'Ada dua model: agensi akuisisi mempromosikan Sigo dengan kode dan kampanye yang disetujui, sedangkan agensi manajemen mewakili kreator dewasa berdasarkan rencana tertulis. Sebelum memperoleh penghasilan atau menarik dana, agensi memverifikasi usaha dan minimal satu pemilik terverifikasi. Komisi dihitung di server dari transaksi tercatat yang memenuhi syarat; buku besar hanya bertambah sehingga koreksi menjadi entri baru.'],
      ['Dukungan pindah massal dan aturan jelas', 'Agensi yang memindahkan tim atau daftar kreator ke Sigo dapat meminta onboarding operasional sesuai perjanjian tertulis: sesi awal, bantuan verifikasi, penyiapan kode dan kampanye, orientasi manajemen kreator, dan penjelasan pembayaran. Ini panduan penyiapan, bukan bonus tunai terjamin atau janji penghasilan. Akun palsu, bot, pendaftaran berbayar tak diungkap, spam, dan menyasar anak di bawah umur dilarang; permintaan pembayaran mereservasi jumlah, melewati peninjauan finance, dan ditandai dibayar hanya setelah transfer dikirim.'],
    ],
    [
      'Bagikan kode referensi hanya kepada dewasa yang Anda kenal.',
      'Daftar sebagai agensi sebelum merekrut tim dalam jumlah besar.',
      'Baca rencana komisi dan pastikan cara penghitungannya.',
      'Perkirakan peninjauan pembayaran; metode, minimum, dan mata uang berbeda per negara.',
    ],
  ),

  // ---------------------------------------------------------------- Thai
  post(
    'th', 'khu-mue-agnet-lae-karhai-ngoen-chuan-phuean-sigo',
    'คู่มือเอเจนซีและรายได้ Sigo: ชวนเพื่อนและหาเงิน',
    'วิธีสร้างรายได้บน Sigo: ชวนเพื่อนผู้ใหญ่ด้วยโค้ด สมัครเป็นเอเจนซี เข้าใจค่าคอมมิชชันบนเซิร์ฟเวอร์ การจ่ายเงินที่ตรวจสอบได้ และกฎจริง',
    'คู่มือเอเจนซีและรายได้ Sigo: ชวนเพื่อนและหาเงิน',
    'Sigo มอบวิธีสร้างรายได้สองทางให้ผู้ใช้ผู้ใหญ่และทีมที่เป็นระบบในแอปแชทส่วนตัวและวิดีโอคอล: แชร์โค้ดแนะนำส่วนตัวกับเพื่อน หรือสมัครโครงการเอเจนซีทั่วโลกเพื่อหาผู้ใช้หรือดูแลครีเอเตอร์ เราอธิบายว่าทั้งสองทางทำงานอย่างไร แพลตฟอร์มตรวจอะไรจริง และสิ่งใดที่แพลตฟอร์มไม่รับประกัน',
    [
      ['เริ่มจากโค้ดแนะนำและเพื่อนจริง', 'โค้ดของคุณสำหรับผู้ใหญ่ที่คุณรู้จักจริง ๆ เพื่อนสร้างบัญชีของตัวเอง กรอกโค้ด และทำขั้นตอนคุณสมบัติในแคมเปญที่เปิดอยู่ เซิร์ฟเวอร์จะบันทึกการสมัครไว้กับคุณ รางวัลเป็นไปตามเงื่อนไขแคมเปญที่ใช้อยู่ การแนะนำตัวเอง บัญชีซ้ำ บอต และสแปมจำนวนมากจะถูกปฏิเสธ และไม่ควรกดดันใครให้สมัคร'],
      ['สมัครเป็นเอเจนซีเพื่อเติบโต', 'เอเจนซีมีสองโมเดล: เอเจนซีหาผู้ใช้โปรโมต Sigo ด้วยโค้ดและแคมเปญที่อนุมัติ ส่วนเอเจนซีดูแลครีเอเตอร์เป็นตัวแทนครีเอเตอร์ผู้ใหญ่ตามแผนเป็นลายลักษณ์อักษร ก่อนสร้างรายได้หรือถอนเงิน เอเจนซีต้องยืนยันธุรกิจและเจ้าของที่ยืนยันแล้วอย่างน้อยหนึ่งคน ค่าคอมมิชชันคำนวณบนเซิร์ฟเวอร์จากธุรกรรมที่เข้าเกณฑ์และบันทึกไว้ บัญชีแยกประเภทเพิ่มรายการเท่านั้น การแก้ไขจึงเป็นรายการใหม่'],
      ['การช่วยย้ายแบบกลุ่มและกฎที่ชัดเจน', 'เอเจนซีที่ย้ายทีมหรือรายชื่อครีเอเตอร์มา Sigo ขอการเริ่มงานเชิงปฏิบัติการตามสัญญาเป็นลายลักษณ์อักษรได้: ประชุมเริ่มต้น ช่วยยืนยัน ตั้งค่าโค้ดและแคมเปญ แนะนำการจัดการครีเอเตอร์ และอธิบายการจ่ายเงิน นี่คือคำแนะนำตั้งค่า ไม่ใช่โบนัสเงินสดที่รับประกันหรือคำสัญญารายได้ ห้ามบัญชีปลอม บอต การสมัครแบบจ่ายเงินที่ไม่เปิดเผย สแปม และการมุ่งเป้าไปที่ผู้เยาว์ คำขอถอนเงินกันจำนวนไว้ ผ่านการตรวจสอบการเงิน และทำเครื่องหมายจ่ายแล้วเมื่อโอนจริงเท่านั้น'],
    ],
    [
      'แชร์โค้ดแนะนำเฉพาะผู้ใหญ่ที่คุณรู้จัก',
      'สมัครเป็นเอเจนซีก่อนสรรหาทีมจำนวนมาก',
      'อ่านแผนค่าคอมมิชชันและตรวจวิธีคำนวณ',
      'คาดว่ามีการตรวจสอบการจ่าย วิธี ยอดขั้นต่ำ และสกุลเงินต่างตามประเทศ',
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  post(
    'ja', 'agency-to-kasegu-guide-friends-invite-sigo',
    'Sigo エージェンシーと稼ぐガイド：友だち招待の仕組み',
    'Sigo で稼ぐ方法：紹介コードで成人の友だちを招待し、エージェンシーに応募。サーバー計算のコミッション、確認済みの支払い、実際のルールを解説。',
    'Sigo エージェンシーと稼ぐガイド：友だち招待の仕組み。',
    'Sigo はプライベートチャットとビデオ通話アプリとして、成人ユーザーと組織化されたチームに二つの収入ルートを用意しています。個人の紹介コードを友だちに共有するか、グローバルエージェンシープログラムに応募してユーザー獲得やクリエイター管理を行う方法です。両方の仕組み、プラットフォームが実際に確認する点、決して約束しない点を説明します。',
    [
      ['紹介コードと本物の友だちから始める', 'コードは本当に知っている成人のためのものです。友だちが自分のアカウントを作り、コードを入力して実施中のキャンペーンの条件を満たすと、サーバーがあなたに登録を紐づけます。報酬はその時点のキャンペーン条件に従います。自己紹介、重複アカウント、ボット、大量スパムは拒否され、無理に参加させるべきではありません。'],
      ['規模を広げるならエージェンシーに応募', 'モデルは二つあります。ユーザー獲得エージェンシーは承認済みのコードとキャンペーンで Sigo を紹介し、クリエイター管理エージェンシーは書面プランに従って成人クリエイターを代理します。収入や出金の前に、事業と最低一人の確認済みオーナーを審査します。コミッションは記録された対象取引からサーバーで計算され、台帳は追記のみなので修正は新しい記録になります。'],
      ['一括移行のサポートと明確なルール', 'チームやクリエイター名簿を Sigo に移すエージェンシーは、書面契約に基づき運営オンボーディングを依頼できます。開始ミーティング、本人確認の補助、コードとキャンペーンの設定、クリエイター管理の説明、支払い手続きの案内です。これは設定の案内であり、現金ボーナスや収入の保証ではありません。偽アカウント、ボット、未開示の有料登録、スパム、未成年への勧誘は禁止され、出金申請は金額を確保して財務審査を通り、実際に送金された後にだけ支払い済みになります。'],
    ],
    [
      '紹介コードは知っている成人だけに共有する。',
      '大人数の募集前にエージェンシーへ応募する。',
      'コミッションプランを読み、計算方法を確認する。',
      '出金審査を見込む。方法・最低額・通貨は国により異なる。',
    ],
  ),

  // ---------------------------------------------------------------- Korean
  post(
    'ko', 'agency-wa-sudik-gaideu-chingu-chodae-sigo',
    'Sigo 에이전시와 수익 가이드: 친구 초대 활용법',
    'Sigo에서 수익을 만드는 방법: 추천 코드로 성인 친구를 초대하고 에이전시에 지원하세요. 서버 계산 커미션, 검증된 정산, 실제 규칙을 안내합니다.',
    'Sigo 에이전시와 수익 가이드: 친구 초대 활용법.',
    'Sigo는 비공개 채팅과 영상 통화 앱으로서 성인 사용자와 조직화된 팀에게 두 가지 수익 경로를 제공합니다. 개인 추천 코드를 친구에게 공유하거나 글로벌 에이전시 프로그램에 지원해 사용자를 모집하거나 크리에이터를 관리하는 것입니다. 두 경로의 작동 방식, 플랫폼이 실제로 확인하는 것, 절대 약속하지 않는 것을 설명합니다.',
    [
      ['추천 코드와 진짜 친구로 시작', '코드는 실제로 아는 성인을 위한 것입니다. 친구가 직접 계정을 만들고 코드를 입력해 진행 중인 캠페인의 자격 단계를 완료하면 서버가 가입을 내게 연결합니다. 보상은 당시 캠페인 조건을 따릅니다. 자기 추천, 중복 계정, 봇, 대량 스팸은 거부되며 누구도 가입을 강요당해서는 안 됩니다.'],
      ['규모를 키우려면 에이전시로 지원', '두 모델이 있습니다. 사용자 유치 에이전시는 승인된 코드와 캠페인으로 Sigo를 홍보하고, 크리에이터 관리 에이전시는 서면 플랜에 따라 성인 크리에이터를 대리합니다. 수익이나 출금 전에 사업자와 최소 한 명의 검증된 소유자를 인증합니다. 커미션은 기록된 자격 거래에서 서버로 계산되며 원장은 추가만 되므로 정정은 새 항목이 됩니다.'],
      ['일괄 이전 지원과 명확한 규칙', '팀이나 크리에이터 명단을 Sigo로 옮기는 에이전시는 서면 계약에 따라 운영 온보딩을 요청할 수 있습니다. 시작 미팅, 인증 지원, 코드와 캠페인 설정, 크리에이터 관리 안내, 정산 절차 설명입니다. 이는 설정 안내이며 현금 보너스나 수익 보장이 아닙니다. 가짜 계정, 봇, 미공개 유료 가입, 스팸, 미성년자 대상 행위는 금지되며 출금 요청은 금액을 예약해 재무 검토를 거치고 실제 송금 후에만 지급 완료가 됩니다.'],
    ],
    [
      '추천 코드는 아는 성인에게만 공유하세요.',
      '대규모 모집 전에 에이전시로 지원하세요.',
      '커미션 플랜을 읽고 계산 방식을 확인하세요.',
      '정산 검토를 예상하세요. 방식, 최소 금액, 통화는 국가별로 다릅니다.',
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  post(
    'zh', 'dailishang-zhuanqian-zhinan-yaoqing-haoyou-sigo',
    'Sigo 代理商赚钱指南：邀请好友与管理创作者',
    '如何在 Sigo 赚钱：用推荐码邀请成年好友，申请成为代理商，了解服务器计算的佣金、经过审核的结算以及真实规则。',
    'Sigo 代理商赚钱指南：邀请好友与管理创作者。',
    'Sigo 作为私密聊天和视频通话应用，为成年用户和有组织的团队提供两种赚钱方式：把个人推荐码分享给好友，或申请全球代理商计划来获取用户、管理创作者。下面说明两条路径如何运作、平台真正审核什么，以及平台绝不会承诺什么。',
    [
      ['从推荐码和真实好友开始', '你的推荐码是给真正认识的成年人的。好友自行创建账户、输入推荐码并完成当前活动的资格步骤后，服务器会把注册归因到你名下。奖励遵循当时有效的活动条款。自我推荐、重复账户、机器人和大量垃圾信息会被拒绝，也不应强迫任何人加入。'],
      ['申请成为代理商以扩大规模', '代理商有两种模式：用户获取代理商使用获批的推荐码和活动宣传 Sigo，创作者管理代理商按书面方案代理成年创作者。在获得收入或提现前，代理商必须验证企业和至少一位已验证的负责人。佣金根据记录的有效交易在服务器上计算；账本只追加记录，所以调整会以新条目出现。'],
      ['批量迁移支持与清晰合规', '把团队或创作者名单迁到 Sigo 的代理商可按书面协议申请运营入门支持：启动会议、验证协助、推荐码和活动设置、创作者管理指导以及结算流程说明。这属于配置指导，不是保证的现金奖励或收入承诺。禁止虚假账户、机器人、未披露的付费注册、垃圾信息以及针对未成年人的行为；提现申请会预留金额、经过财务审核，并且只有在实际汇款后才标记为已支付。'],
    ],
    [
      '只把推荐码分享给你认识的成年人。',
      '大规模招募团队前先申请成为代理商。',
      '阅读佣金方案并核对计算方式。',
      '预期会有结算审核；方式、最低金额和币种因国家而异。',
    ],
  ),

  // ---------------------------------------------------------------- Malay
  post(
    'ms', 'panduan-agensi-dan-pendapatan-jemput-rakan-sigo',
    'Panduan agensi dan pendapatan Sigo: jemput rakan, jana wang',
    'Cara menjana pendapatan di Sigo: jemput rakan dewasa dengan kod, mohon jadi agensi, fahami komisen di pelayan, pembayaran disahkan dan peraturan sebenar.',
    'Panduan agensi dan pendapatan Sigo: jemput rakan, jana wang.',
    'Sigo memberi pengguna dewasa dan pasukan tersusun dua cara menjana pendapatan dalam aplikasi sembang peribadi dan panggilan video: kongsi kod rujukan peribadi dengan rakan, atau mohon Program Agensi Global untuk menarik pengguna atau mengurus pencipta. Ini cara kedua-duanya berfungsi, apa yang benar-benar disemak platform dan apa yang tidak pernah dijanjikannya.',
    [
      ['Mulakan dengan kod rujukan dan rakan sebenar', 'Kod anda untuk dewasa yang benar-benar anda kenal. Rakan membuka akaun sendiri, memasukkan kod dan melengkapkan langkah kelayakan dalam kempen aktif; pelayan mengatribusikan pendaftaran kepada anda. Ganjaran mengikut syarat kempen semasa. Rujukan diri sendiri, akaun pendua, bot dan spam pukal ditolak, dan tiada sesiapa boleh dipaksa menyertai.'],
      ['Mohon sebagai agensi untuk berkembang', 'Terdapat dua model: agensi pemerolehan mempromosikan Sigo dengan kod dan kempen diluluskan, manakala agensi pengurusan mewakili pencipta dewasa di bawah pelan bertulis. Sebelum menjana pendapatan atau mengeluarkan wang, agensi mengesahkan perniagaan dan sekurang-kurangnya seorang pemilik disahkan. Komisen dikira di pelayan daripada transaksi direkodkan yang layak; lejar hanya ditambah jadi pembetulan menjadi catatan baharu.'],
      ['Sokongan pindah pukal dan peraturan jelas', 'Agensi yang memindahkan pasukan atau senarai pencipta ke Sigo boleh meminta onboarding operasi mengikut perjanjian bertulis: mesyuarat permulaan, bantuan pengesahan, persediaan kod dan kempen, orientasi pengurusan pencipta dan penjelasan pembayaran. Ini panduan persediaan, bukan bonus tunai terjamin atau janji pendapatan. Akaun palsu, bot, pendaftaran berbayar tidak didedahkan, spam dan menyasarkan kanak-kanak bawah umur dilarang; permintaan pembayaran menyimpan jumlah, melalui semakan kewangan dan ditanda dibayar hanya selepas pindahan dihantar.'],
    ],
    [
      'Kongsi kod rujukan hanya dengan dewasa yang anda kenal.',
      'Mohon sebagai agensi sebelum merekrut pasukan besar.',
      'Baca pelan komisen dan sahkan cara pengiraannya.',
      'Jangkakan semakan pembayaran; kaedah, minimum dan mata wang berbeza mengikut negara.',
    ],
  ),

  // ---------------------------------------------------------------- Persian
  post(
    'fa', 'rahnamaye-agence-va-daramad-davat-doustan-sigo',
    'راهنمای آژانس و درآمد Sigo: دعوت دوستان و کسب درآمد',
    'چگونه در Sigo درآمد کسب کنیم: دوستان بزرگسال را با کد معرف دعوت کنید، آژانس شوید، کمیسیون سرور، پرداخت‌های تأییدشده و قوانین واقعی را بشناسید.',
    'راهنمای آژانس و درآمد Sigo: دعوت دوستان و کسب درآمد.',
    'Sigo در اپلیکیشن گفتگوی خصوصی و تماس ویدیویی دو راه برای کسب درآمد به بزرگسالان و تیم‌های سازمان‌یافته می‌دهد: کد معرف شخصی را با دوستان به اشتراک بگذارید، یا برای جذب کاربر یا مدیریت سازندگان در برنامه جهانی آژانس درخواست دهید. اینجا می‌بینید هر مسیر چگونه کار می‌کند، پلتفرم واقعاً چه چیزی را بررسی می‌کند و هرگز چه چیزی را وعده نمی‌دهد.',
    [
      ['با کد معرف و دوستان واقعی شروع کنید', 'کد شما برای بزرگسالانی است که واقعاً می‌شناسید. دوست شما حساب خود را می‌سازد، کد را وارد می‌کند و مراحل شرایط کمپین فعال را کامل می‌کند؛ سرور ثبت‌نام را به شما نسبت می‌دهد. پاداش‌ها از شرایط جاری کمپین پیروی می‌کنند. معرفی خودی، حساب‌های تکراری، ربات‌ها و اسپم انبوه رد می‌شوند و نباید کسی را به عضویت مجبور کرد.'],
      ['برای رشد بزرگ‌تر به‌عنوان آژانس درخواست دهید', 'دو مدل وجود دارد: آژانس‌های جذب کاربر Sigo را با کدها و کمپین‌های تأییدشده معرفی می‌کنند و آژانس‌های مدیریت، سازندگان بزرگسال را طبق طرح مکتوب نمایندگی می‌کنند. آژانس پیش از درآمد یا برداشت کسب‌وکار و حداقل یک مالک تأییدشده را راستی‌آزمایی می‌کند. کمیسیون از تراکنش‌های ثبت‌شده و واجد شرایط در سرور محاسبه می‌شود؛ دفتر فقط افزودنی است، پس اصلاحات ردیف‌های جدید می‌شوند.'],
      ['پشتیبانی انتقال گروهی و قوانین روشن', 'آژانسی که تیم یا فهرست سازندگان را به Sigo منتقل می‌کند می‌تواند طبق قرارداد مکتوب درخواست راه‌اندازی عملیاتی کند: جلسه شروع، کمک در راستی‌آزمایی، راه‌اندازی کد و کمپین، آموزش مدیریت سازنده و توضیح پرداخت. این راهنمای راه‌اندازی است، نه پاداش نقدی تضمینی یا وعده درآمد. حساب جعلی، ربات، ثبت‌نام پولی افشا نشده، اسپم و هدف‌گیری افراد زیر سن قانونی ممنوع است؛ درخواست پرداخت مبلغ را رزرو می‌کند، از بررسی مالی می‌گذرد و فقط پس از ارسال انتقال، پرداخت‌شده علامت می‌خورد.'],
    ],
    [
      'کد معرف را فقط با بزرگسالانی که می‌شناسید به اشتراک بگذارید.',
      'پیش از جذب گروهی تیم، به‌عنوان آژانس درخواست دهید.',
      'طرح کمیسیون را بخوانید و روش محاسبه را بررسی کنید.',
      'منتظر بررسی پرداخت باشید؛ روش‌ها، حداقل‌ها و ارزها بر اساس کشور متفاوت است.',
    ],
  ),
];
