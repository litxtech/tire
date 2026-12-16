// Localized "earn money" landing pages for all 17 languages.
// Copy is written per language and states only what the product and program
// rules actually support: referral rewards under active campaign terms, the
// agency program, server-calculated commission and reviewed payouts. No
// earnings guarantees or automatic cash bonuses are promised.

function page(language, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-earn`,
    language,
    topic: 'earn',
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const EARN_LANDINGS = [
  // ---------------------------------------------------------------- English
  page(
    'en',
    'Earn money on Sigo — Invite friends, apply as an agency',
    'Earn on Sigo by inviting adult friends with your referral code or applying as an agency. Server-calculated commissions, verification and clear payout rules.',
    'Earn money on Sigo by bringing real people, not fake clicks.',
    'Sigo has two legitimate ways to earn: invite adult friends with your personal referral code, or apply to the Global Agency Program to recruit and manage adult creators. Every eligible reward or commission is calculated on the server from an approved campaign or agency plan, verified before payout, and paid only through the official payout process.',
    [
      ['Invite friends with your referral code', 'Share your code or invite link with adults you actually know. When a friend signs up and completes the eligibility steps in the active campaign, the attribution is recorded to your account. Rewards depend on the campaign terms in effect, not on screenshots, promises or verbal deals.'],
      ['Scale with an agency account', 'If you bring people in bulk, apply as an agency: user-acquisition agencies promote Sigo with approved referral codes and campaigns, while creator-management agencies represent adult creators under a written plan. Agencies verify their business and at least one verified owner before earning or withdrawing.'],
      ['Platform support when an agency moves in bulk', 'For an agency moving a team or creator roster to Sigo, the platform provides operational onboarding defined in the written agency agreement: launch calls, verification help, referral-code and campaign setup, creator-management orientation and payout-process walkthroughs. This is guidance and setup support, not a guaranteed cash bonus or income promise.'],
      ['Transparent commissions, payouts and rules', 'Commission is computed from recorded transactions under the plan attached to your agency, and the ledger is append-only so corrections appear as new entries. A payout request reserves the amount, finance reviews it, and it is marked paid only after the payment is actually sent. Fake accounts, bots, self-referral, spam and targeting minors are prohibited, and methods, minimums and currencies vary by country.'],
    ],
    [
      ['Is earning on Sigo guaranteed?', 'No. Sigo does not promise a fixed income. Rewards and commissions depend on eligibility, verified conversions, the active campaign or approved agency plan, and successful payout review.'],
      ['Can I invite friends without becoming an agency?', 'Yes, when a referral campaign is available for your country. Share your own code; friends must sign up themselves as adults 18+ and meet the campaign conditions.'],
      ['What support does Sigo give an agency moving a team?', 'Onboarding guidance, verification help, referral-code and campaign setup, creator-management orientation and payout walkthroughs under the written agency agreement. It is operational support, not a guaranteed cash bonus.'],
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  page(
    'tr',
    "Sigo'da para kazan — Arkadaşını davet et, ajans ol",
    "Sigo'da para kazan: arkadaşlarını davet koduyla getir veya ajans programına başvur. Sunucuda hesaplanan komisyon, doğrulama ve şeffaf ödeme kuralları.",
    "Sigo'da para kazan: gerçek insanları getir, sahte tıklama değil.",
    "Sigo'da iki meşru kazanç yolu var: kişisel davet kodunla yetişkin arkadaşlarını davet etmek ya da Global Ajans Programı'na başvurarak yetişkin içerik üreticilerini toplu olarak yönetmek. Uygun ödül ve komisyonlar sunucuda, onaylı kampanya veya ajans planına göre hesaplanır; ödeme yalnızca doğrulama ve resmi ödeme süreciyle yapılır.",
    [
      ['Arkadaşını davet et, kodunu paylaş', "Davet ekranındaki kişisel kodunu veya bağlantını gerçekten tanıdığın 18 yaş üstü arkadaşlarınla paylaş. Arkadaşın kendi hesabını açıp aktif kampanyadaki uygunluk adımlarını tamamladığında davet sunucuda hesabına kaydedilir. Ödül, o an yürürlükte olan kampanya koşullarına bağlıdır; ekran görüntüsü veya sözle değişmez."],
      ['Toplu getir, ajans hesabıyla büyü', "Daha fazla kişiyi ekip olarak getirmek istiyorsan ajans programına başvur. Kullanıcı kazanımı ajansları onaylı referans kodları ve kampanyalarla Sigo'yu tanıtır; içerik üretici yönetimi ajansları yetişkin üreticileri yazılı plan kapsamında temsil eder. Ajans, kazanç ve ödemeden önce işletmesini ve en az bir doğrulanmış sahibini doğrulatır."],
      ['Ajansını toplu taşıyana platform desteği', "Ekibini ve üretici listesini toplu olarak Sigo'ya taşıyan ajanslara; yazılı ajans sözleşmesinde tanımlanan kapsamda açılış görüşmeleri, doğrulama yardımı, referans kodu ve kampanya kurulumu, üretici yönetimi oryantasyonu ve ödeme süreci rehberliği sağlanır. Bu operasyonel kurulum desteğidir; nakit bonus veya kazanç garantisi değildir."],
      ['Şeffaf komisyon, ödeme ve kurallar', "Komisyon, ajansına bağlı plandaki kayıtlı işlemlerden sunucuda hesaplanır ve defter yalnızca ekleme yapılarak tutulur; düzeltmeler geçmişi silmeden yeni kayıt olarak görünür. Ödeme talebi tutarı rezerve eder, finans inceler ve ancak ödeme gerçekten yapıldığında ödendi işaretlenir. Sahte hesap, bot, kendi kendine davet, spam ve reşit olmayanları hedeflemek yasaktır; yöntem, minimum ve para birimi ülkeye göre değişir."],
    ],
    [
      ["Sigo'da para kazanmak garanti mi?", "Hayır. Sigo sabit gelir vaat etmez. Kazanç; uygunluk, doğrulanmış dönüşüm, yürürlükteki kampanya veya onaylı ajans planı ve ödeme incelemesine bağlıdır."],
      ['Ajans olmadan arkadaşlarımı davet edebilir miyim?', 'Ülkende aktif referans kampanyası varsa evet. Kişisel kodunu paylaşırsın; arkadaşın 18 yaş üstü yetişkin olarak kendi hesabını açar ve kampanya koşullarını tamamlar.'],
      ['Ajansımı toplu taşırsam platform ne sağlar?', 'Yazılı ajans sözleşmesi kapsamında kurulum rehberliği, doğrulama desteği, kod ve kampanya kurulumu, üretici oryantasyonu ve ödeme süreci anlatımı sağlanır. Operasyonel destektir; nakit bonus veya kazanç garantisi değildir.'],
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  page(
    'es',
    'Ganar dinero en Sigo — Invita amigos o crea una agencia',
    'Gana dinero en Sigo invitando a amigos adultos con tu código o solicitando el programa de agencias. Comisiones calculadas en servidor y pagos verificados.',
    'Gana dinero en Sigo trayendo personas reales, no clics falsos.',
    'Sigo ofrece dos vías legítimas para ganar: invitar a amigos adultos con tu código de referido personal o solicitar el Programa Global de Agencias para reclutar y gestionar creadores adultos. Cada recompensa o comisión elegible se calcula en el servidor según la campaña o el plan de agencia aprobado, se verifica antes de pagar y solo se abona mediante el proceso oficial.',
    [
      ['Invita amigos con tu código de referido', 'Comparte tu código o enlace con adultos que conozcas de verdad. Cuando tu amigo crea su cuenta y completa los pasos de elegibilidad de la campaña activa, la atribución queda registrada en tu cuenta. Las recompensas dependen de las condiciones vigentes, no de capturas de pantalla ni promesas verbales.'],
      ['Crece como agencia', 'Si traes personas en volumen, solicita el programa de agencias: las agencias de adquisición promocionan Sigo con códigos y campañas aprobados, y las agencias de gestión representan a creadores adultos bajo un plan escrito. La agencia verifica su negocio y al menos un propietario verificado antes de ganar o retirar.'],
      ['Apoyo de la plataforma al trasladar una agencia', 'Si una agencia traslada un equipo o una cartera de creadores a Sigo, recibe acompañamiento operativo definido en el contrato de agencia: reunión de inicio, ayuda con la verificación, configuración de códigos y campañas, orientación de gestión de creadores y explicación del proceso de pago. Es apoyo de puesta en marcha, no un bono garantizado ni una promesa de ingresos.'],
      ['Comisiones, pagos y reglas transparentes', 'La comisión se calcula en el servidor a partir de las transacciones registradas bajo el plan de la agencia, y el libro es de solo adición: las correcciones aparecen como asientos nuevos. Una solicitud de pago reserva el importe, finanzas la revisa y solo se marca pagada cuando la transferencia se envía de verdad. Las cuentas falsas, bots, autoreferidos, spam y dirigirse a menores están prohibidos; métodos, mínimos y monedas varían por país.'],
    ],
    [
      ['¿Ganar dinero en Sigo está garantizado?', 'No. Sigo no promete ingresos fijos. Las recompensas y comisiones dependen de la elegibilidad, conversiones verificadas, la campaña activa o el plan de agencia aprobado y la revisión del pago.'],
      ['¿Puedo invitar amigos sin ser agencia?', 'Sí, cuando hay una campaña de referidos activa en tu país. Comparte tu código; tu amigo debe registrarse como adulto 18+ y cumplir las condiciones de la campaña.'],
      ['¿Qué apoyo da Sigo si muevo mi agencia en bloque?', 'Orientación de incorporación, ayuda de verificación, configuración de códigos y campañas, formación de gestión de creadores y recorrido del proceso de pago según el contrato de agencia. Es apoyo operativo, no un bono en efectivo garantizado.'],
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  page(
    'ar',
    'الربح من Sigo — ادعُ أصدقاءك أو انضم كوكالة',
    'اربح من Sigo بدعوة أصدقاء بالغين برمز الإحالة أو بالتقديم إلى برنامج الوكالات. عمولات تُحسب في الخادم وتحقق من الهوية وقواعد payout واضحة.',
    'اربح من Sigo بجلب أشخاص حقيقيين لا بنقرات وهمية.',
    'في Sigo طريقتان مشروعتان للربح: دعوة أصدقاء بالغين برمز الإحالة الشخصي، أو التقديم إلى برنامج الوكالات العالمي لتوظيف وإدارة منشئي محتوى بالغين. تُحسب كل مكافأة أو عمولة مؤهلة في الخادم وفق الحملة أو خطة الوكالة المعتمدة، وتُتحقق قبل الدفع، ولا تُصرف إلا عبر مسار payout الرسمي.',
    [
      ['ادعُ أصدقاءك برمز الإحالة', 'شارك رمزك أو رابط الدعوة مع بالغين تعرفهم فعلاً. عندما ينشئ صديقك حسابه ويكمل خطوات الأهلية في الحملة النشطة، تُسجَّل الإحالة في حسابك. تعتمد المكافأة على شروط الحملة السارية لا على لقطات الشاشة أو الوعود الشفهية.'],
      ['انمُ كوكالة', 'إذا كنت تجلب أشخاصاً بشكل جماعي فقدّم إلى برنامج الوكالات: وكالات جذب المستخدمين تروّج لـ Sigo برموز وحملات معتمدة، ووكالات إدارة المنشئين تمثّل منشئي محتوى بالغين بموجب خطة مكتوبة. وتتحقق الوكالة من نشاطها ومن مالك موثّق واحد على الأقل قبل الأرباح أو السحب.'],
      ['دعم المنصة للوكالة المنتقلة جماعياً', 'عندما تنقل وكالة فريقاً أو قائمة منشئين إلى Sigo تقدم المنصة دعماً تشغيلياً محدداً في عقد الوكالة المكتوب: اجتماع انطلاق، مساعدة في التحقق، إعداد رموز الإحالة والحملات، إرشاد لإدارة المنشئين، وشرح مسار payout. هذا دعم إعداد وتوجيه وليس مكافأة نقدية مضمونة.'],
      ['عمولات ومدفوعات وقواعد شفافة', 'تُحسب العمولة في الخادم من المعاملات المسجلة وفق خطة الوكالة، ودفتر الأستاذ للإضافة فقط فتظهر التصحيحات كقيود جديدة. طلب payout يحجز المبلغ، تراجعه المالية، ولا يُعلَّم مدفوعاً إلا بعد إرسال الدفعة فعلاً. الحسابات المزيفة والبوتات والإحالة الذاتية والسبام واستهداف القاصرين ممنوعة؛ وتختلف الأساليب والحدود الأدنى والعملات حسب البلد.'],
    ],
    [
      ['هل الربح من Sigo مضمون؟', 'لا. لا تقدم Sigo دخلاً ثابتاً. تعتمد المكافآت والعمولات على الأهلية والتحويلات الموثقة والحملة النشطة أو خطة الوكالة المعتمدة ومراجعة payout.'],
      ['هل أدعو الأصدقاء دون أن أصبح وكالة؟', 'نعم إذا كانت هناك حملة إحالة نشطة في بلدك. شارك رمزك؛ ويسجّل صديقك نفسه كبالغ 18 عاماً فأكثر ويستكمل شروط الحملة.'],
      ['ما الذي تقدمه المنصة إذا نقلت وكالتي دفعة واحدة؟', 'إرشاد إعداد، ومساعدة في التحقق، وإعداد الرمز والحملة، وتوجيه إدارة المنشئين، وشرح مسار payout وفق عقد الوكالة المكتوب. إنه دعم تشغيلي لا مكافأة نقدية مضمونة.'],
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  page(
    'fil',
    'Kumita sa Sigo — Mag-imbita ng kaibigan o mag-agency',
    'Kumita sa Sigo sa pag-imbita ng adultong kaibigan gamit ang referral code o pag-apply sa agency program. Commission na kinalkula sa server at verified payout.',
    'Kumita sa Sigo sa pamamagitan ng totoong tao, hindi pekeng click.',
    'May dalawang lehitimong paraan para kumita sa Sigo: mag-imbita ng adultong kaibigan gamit ang personal na referral code, o mag-apply sa Global Agency Program para mag-recruit at mangasiwa ng adultong creator. Ang bawat karapat-dapat na reward o commission ay kinalkula sa server mula sa aprubadong campaign o agency plan, vine-verify bago magbayad, at ibinabayad lamang sa opisyal na payout process.',
    [
      ['Mag-imbita ng kaibigan gamit ang referral code', 'Ibahagi ang code o invite link sa mga adultong kilala mo talaga. Kapag nag-sign up ang kaibigan mo at natapos ang eligibility steps sa active campaign, nakatala ang attribution sa account mo. Depende ang reward sa kasalukuyang campaign terms, hindi sa screenshot o pangakong salita lang.'],
      ['Lumaki bilang agency', 'Kung marami kang taong dala, mag-apply bilang agency: ang acquisition agencies ay nagpo-promote ng Sigo gamit ang aprubadong referral code at campaign, habang ang creator-management agencies ay kumakatawan sa adultong creator sa ilalim ng written plan. Nagpapa-verify ang agency ng negosyo at hindi bababa sa isang verified owner bago kumita o mag-withdraw.'],
      ['Suporta ng platform sa agency na lumilipat nang sabay-sabay', 'Kapag inililipat ng agency ang isang team o roster ng creator sa Sigo, nagbibigay ang platform ng operational onboarding na nakasaad sa written agency agreement: launch call, tulong sa verification, setup ng referral code at campaign, orientation sa creator management at walkthrough ng payout process. Ito ay guidance at setup support, hindi guaranteed cash bonus o pangako ng kita.'],
      ['Transparent na commission, payout at rules', 'Kinalkula ang commission sa server mula sa nakatalang transactions sa ilalim ng plan ng agency, at append-only ang ledger kaya lumilitaw ang corrections bilang bagong entry. Nagre-reserve ang payout request ng halaga, sinusuri ito ng finance, at minamarkahang bayad lamang kapag totoong naipadala ang payment. Ipinagbabawal ang pekeng account, bot, self-referral, spam at pag-target sa menor de edad; iba-iba ang paraan, minimum at currency ayon sa bansa.'],
    ],
    [
      ['Garantisado ba ang pagkita sa Sigo?', 'Hindi. Walang ipinapangakong fixed income ang Sigo. Depende ang reward at commission sa eligibility, verified conversions, active campaign o aprubadong agency plan, at payout review.'],
      ['Puwede ba akong mag-imbita ng kaibigan nang hindi agency?', 'Oo kung may active referral campaign sa bansa mo. Ibahagi ang sariling code; kailangang mag-sign up ng kaibigan mo bilang 18+ adult at matugunan ang campaign conditions.'],
      ['Anong suporta ang ibinibigay sa agency na lumilipat nang buo?', 'Onboarding guidance, verification help, setup ng code at campaign, creator-management orientation at payout walkthrough ayon sa written agency agreement. Operasyonal na suporta ito, hindi guaranteed cash bonus.'],
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  page(
    'pt',
    'Ganhar dinheiro no Sigo — Convide amigos ou seja agência',
    'Ganhe dinheiro no Sigo convidando amigos adultos com seu código ou candidatando-se ao programa de agências. Comissões calculadas no servidor e pagamentos verificados.',
    'Ganhe dinheiro no Sigo trazendo pessoas reais, não cliques falsos.',
    'O Sigo tem dois caminhos legítimos para ganhar: convidar amigos adultos com seu código de indicação pessoal ou se candidatar ao Programa Global de Agências para recrutar e gerenciar criadores adultos. Cada recompensa ou comissão elegível é calculada no servidor conforme a campanha ou o plano de agência aprovado, verificada antes do pagamento e paga somente pelo processo oficial.',
    [
      ['Convide amigos com seu código de indicação', 'Compartilhe seu código ou link com adultos que você realmente conhece. Quando seu amigo cria a própria conta e conclui as etapas de elegibilidade da campanha ativa, a atribuição fica registrada na sua conta. As recompensas dependem das condições vigentes, não de capturas de tela ou promessas verbais.'],
      ['Cresça como agência', 'Se você traz pessoas em volume, candidate-se ao programa de agências: agências de aquisição promovem o Sigo com códigos e campanhas aprovados, e agências de gestão representam criadores adultos sob um plano escrito. A agência verifica o negócio e ao menos um proprietário verificado antes de ganhar ou sacar.'],
      ['Suporte da plataforma na migração em bloco de uma agência', 'Quando uma agência migra uma equipe ou carteira de criadores para o Sigo, recebe suporte operacional definido no contrato de agência: reunião inicial, ajuda na verificação, configuração de códigos e campanhas, orientação de gestão de criadores e explicação do processo de pagamento. É apoio de implantação, não bônus em dinheiro garantido nem promessa de renda.'],
      ['Comissões, pagamentos e regras transparentes', 'A comissão é calculada no servidor a partir das transações registradas sob o plano da agência, e o livro é apenas de adição: correções aparecem como novos lançamentos. Um pedido de pagamento reserva o valor, o financeiro revisa e só é marcado como pago quando a transferência é realmente enviada. Contas falsas, bots, autoindicação, spam e direcionamento a menores são proibidos; métodos, mínimos e moedas variam por país.'],
    ],
    [
      ['Ganhar dinheiro no Sigo é garantido?', 'Não. O Sigo não promete renda fixa. Recompensas e comissões dependem de elegibilidade, conversões verificadas, campanha ativa ou plano de agência aprovado e revisão do pagamento.'],
      ['Posso convidar amigos sem ser agência?', 'Sim, quando existe campanha de indicação ativa no seu país. Compartilhe seu código; o amigo precisa se cadastrar como adulto 18+ e cumprir as condições da campanha.'],
      ['Que suporte o Sigo dá ao migrar uma agência em bloco?', 'Orientação de integração, ajuda na verificação, configuração de códigos e campanhas, capacitação em gestão de criadores e explicação do processo de pagamento conforme o contrato de agência. É suporte operacional, não bônus garantido.'],
    ],
  ),

  // ---------------------------------------------------------------- French
  page(
    'fr',
    "Gagner de l'argent sur Sigo — Invitez ou créez une agence",
    "Gagnez sur Sigo en invitant des amis adultes avec votre code ou en créant une agence. Commissions calculées sur le serveur, vérification et paiements transparents.",
    'Gagnez sur Sigo en amenant de vraies personnes.',
    "Sigo propose deux voies légitimes pour gagner : inviter des amis adultes avec votre code de parrainage personnel, ou rejoindre le Programme mondial d'agences pour recruter et gérer des créateurs adultes. Chaque récompense ou commission éligible est calculée sur le serveur à partir de la campagne ou du plan d'agence approuvé, vérifiée avant paiement et versée uniquement par le processus officiel.",
    [
      ['Invitez vos amis avec votre code de parrainage', "Partagez votre code ou lien avec des adultes que vous connaissez réellement. Quand votre ami crée son compte et termine les étapes d'éligibilité de la campagne active, le parrainage est enregistré sur votre compte. Les récompenses dépendent des conditions en vigueur, pas de captures d'écran ni de promesses verbales."],
      ['Évoluez en tant qu’agence', "Si vous amenez des personnes en volume, rejoignez le programme d'agences : les agences d'acquisition font découvrir Sigo avec des codes et campagnes approuvés, tandis que les agences de gestion représentent des créateurs adultes selon un plan écrit. L'agence fait vérifier son activité et au moins un propriétaire vérifié avant de gagner ou de retirer."],
      ['Accompagnement d’une agence transférée en groupe', "Lorsqu'une agence déplace une équipe ou un portefeuille de créateurs vers Sigo, la plateforme fournit un accompagnement opérationnel défini dans le contrat d'agence : réunion de lancement, aide à la vérification, configuration des codes et campagnes, prise en main de la gestion des créateurs et présentation du processus de paiement. C'est un appui au démarrage, pas un bonus garanti ni une promesse de revenus."],
      ['Commissions, paiements et règles transparents', "La commission est calculée sur le serveur à partir des transactions enregistrées selon le plan de l'agence ; le registre est en ajout seul et les corrections créent de nouvelles lignes. Une demande de paiement réserve le montant, l'équipe finance l'examine et le statut payé n'apparaît qu'après l'envoi réel. Faux comptes, robots, auto-parrainage, spam et ciblage des mineurs sont interdits ; méthodes, minimums et devises varient selon le pays."],
    ],
    [
      ["Gagner de l'argent sur Sigo est-il garanti ?", "Non. Sigo ne promet aucun revenu fixe. Les récompenses et commissions dépendent de l'éligibilité, des conversions vérifiées, de la campagne active ou du plan d'agence approuvé et du contrôle du paiement."],
      ['Puis-je inviter des amis sans devenir agence ?', "Oui, lorsqu'une campagne de parrainage est active dans votre pays. Partagez votre code ; votre ami doit s'inscrire comme adulte 18+ et remplir les conditions de la campagne."],
      ['Quel soutien pour transférer mon agence en groupe ?', "Un accompagnement d'intégration, d'aide à la vérification, de configuration des codes et campagnes, de formation à la gestion des créateurs et d'explication des paiements prévu par le contrat d'agence. Ce n'est pas un bonus garanti."],
    ],
  ),

  // ---------------------------------------------------------------- German
  page(
    'de',
    'Geld verdienen auf Sigo — Freunde einladen oder Agentur',
    'Verdienen Sie auf Sigo, indem Sie erwachsene Freunde mit Ihrem Empfehlungscode einladen oder eine Agentur werden. Serverseitig berechnete Provisionen und geprüfte Auszahlungen.',
    'Geld verdienen auf Sigo — mit echten Menschen, nicht mit Tricks.',
    'Sigo bietet zwei legitime Wege zum Verdienen: erwachsene Freunde mit Ihrem persönlichen Empfehlungscode einladen oder sich für das Globale Agenturprogramm bewerben, um erwachsene Creator zu gewinnen und zu betreuen. Jede berechtigte Prämie oder Provision wird serverseitig nach der gültigen Kampagne bzw. dem freigegebenen Agenturplan berechnet, vor der Auszahlung geprüft und nur über den offiziellen Auszahlungsprozess geleistet.',
    [
      ['Freunde mit Ihrem Empfehlungscode einladen', 'Teilen Sie Ihren Code oder Link mit Erwachsenen, die Sie wirklich kennen. Sobald ein Freund ein eigenes Konto erstellt und die Berechtigungsschritte der aktiven Kampagne abschließt, wird die Zuordnung Ihrem Konto zugeordnet. Prämien hängen von den geltenden Kampagnenbedingungen ab, nicht von Screenshots oder mündlichen Versprechen.'],
      ['Als Agentur skalieren', 'Wenn Sie viele Personen bringen, bewerben Sie sich als Agentur: Akquise-Agenturen bewerben Sigo mit freigegebenen Empfehlungscodes und Kampagnen, während Creator-Management-Agenturen erwachsene Creator nach einem schriftlichen Plan vertreten. Die Agentur verifiziert ihr Geschäft und mindestens einen verifizierten Inhaber, bevor sie verdient oder auszahlt.'],
      ['Plattformunterstützung beim Umzug einer Agentur', 'Zieht eine Agentur mit Team oder Creator-Liste zu Sigo um, erhält sie operative Unterstützung nach dem schriftlichen Agenturvertrag: Startgespräche, Hilfe bei der Verifizierung, Einrichtung von Codes und Kampagnen, Einweisung in das Creator-Management und Erläuterung des Auszahlungsprozesses. Das ist Einrichtungshilfe, kein garantierter Geldbonus und kein Einkommensversprechen.'],
      ['Transparente Provisionen, Auszahlungen und Regeln', 'Die Provision wird serverseitig aus den verbuchten Transaktionen nach dem Agenturplan berechnet; das Journal ist nur fortschreibbar, Korrekturen erscheinen als neue Buchungen. Eine Auszahlungsanfrage reserviert den Betrag, die Finanzabteilung prüft sie, und als bezahlt gilt sie erst nach tatsächlicher Überweisung. Fake-Konten, Bots, Selbstempfehlung, Spam und das Ansprechen von Minderjährigen sind verboten; Methoden, Mindestbeträge und Währungen variieren je nach Land.'],
    ],
    [
      ['Ist der Verdienst auf Sigo garantiert?', 'Nein. Sigo verspricht kein festes Einkommen. Prämien und Provisionen hängen von Berechtigung, verifizierten Conversionen, der aktiven Kampagne oder dem freigegebenen Agenturplan und der Auszahlungsprüfung ab.'],
      ['Kann ich Freunde einladen, ohne Agentur zu sein?', 'Ja, wenn in Ihrem Land eine Empfehlungskampagne aktiv ist. Teilen Sie Ihren eigenen Code; der Freund muss sich selbst als Erwachsener ab 18 registrieren und die Kampagnenbedingungen erfüllen.'],
      ['Welche Unterstützung erhält eine Agentur beim Gruppenumzug?', 'Einführungsbegleitung, Verifizierungshilfe, Einrichtung von Code und Kampagne, Creator-Management-Einweisung und Auszahlungserklärung gemäß schriftlichem Agenturvertrag. Es ist operative Unterstützung, kein garantierter Geldbonus.'],
    ],
  ),

  // ---------------------------------------------------------------- Russian
  page(
    'ru',
    'Заработок на Sigo — приглашайте друзей или агентство',
    'Зарабатывайте в Sigo: приглашайте взрослых друзей по реферальному коду или подайте заявку агентства. Комиссия считается на сервере, выплаты проверяются.',
    'Зарабатывайте в Sigo на реальных людях, а не на фальшивых кликах.',
    'В Sigo есть два законных способа заработать: приглашать взрослых друзей по личному реферальному коду или подать заявку в Глобальную агентскую программу, чтобы набирать и вести взрослых авторов. Каждое подходящее вознаграждение или комиссия рассчитываются на сервере по действующей кампании или утверждённому плану агентства, проверяются до выплаты и перечисляются только через официальный процесс.',
    [
      ['Пригласите друзей по реферальному коду', 'Поделитесь кодом или ссылкой с взрослыми, которых действительно знаете. Когда друг создаёт свой аккаунт и проходит условия активной кампании, приглашение фиксируется на вашем аккаунте. Вознаграждение зависит от действующих условий кампании, а не от скриншотов или устных обещаний.'],
      ['Масштабируйтесь как агентство', 'Если вы приводите людей массово, подайте заявку агентства: агентства привлечения продвигают Sigo по одобренным реферальным кодам и кампаниям, а агентства по управлению авторами представляют взрослых авторов по письменному плану. Агентство подтверждает бизнес и минимум одного проверенного владельца до заработка и вывода.'],
      ['Поддержка платформы при массовом переходе агентства', 'Если агентство переносит команду или список авторов в Sigo, платформа оказывает операционную поддержку по письменному агентскому договору: установочные встречи, помощь с верификацией, настройка кодов и кампаний, обучение управлению авторами и разъяснение процесса выплат. Это помощь с запуском, а не гарантированный денежный бонус и не обещание дохода.'],
      ['Прозрачные комиссии, выплаты и правила', 'Комиссия рассчитывается на сервере из учтённых операций по плану агентства, а реестр только дополняется: исправления появляются новыми записями. Заявка на выплату резервирует сумму, финансовая служба её проверяет, и статус «оплачено» ставится только после реального перевода. Фейковые аккаунты, боты, самоприглашения, спам и работа с несовершеннолетними запрещены; способы, минимумы и валюты зависят от страны.'],
    ],
    [
      ['Гарантирован ли заработок на Sigo?', 'Нет. Sigo не обещает фиксированный доход. Вознаграждения и комиссии зависят от соответствия условиям, подтверждённых конверсий, активной кампании или утверждённого плана агентства и проверки выплаты.'],
      ['Можно ли приглашать друзей без агентства?', 'Да, если в вашей стране действует реферальная кампания. Поделитесь своим кодом; друг должен сам зарегистрироваться как взрослый 18+ и выполнить условия кампании.'],
      ['Что платформа даёт агентству при массовом переезде?', 'Сопровождение запуска, помощь с верификацией, настройку кода и кампании, обучение управлению авторами и объяснение выплат по письменному договору. Это операционная поддержка, а не гарантированный бонус.'],
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  page(
    'hi',
    'Sigo पर पैसे कमाएँ — दोस्तों को बुलाएँ या एजेंसी बनें',
    'Sigo पर पैसे कमाएँ: रेफरल कोड से वयस्क दोस्तों को बुलाएँ या एजेंसी प्रोग्राम के लिए आवेदन करें। सर्वर पर गणना किया गया कमीशन, सत्यापन और साफ भुगतान नियम।',
    'Sigo पर असली लोगों को जोड़कर कमाएँ, नकली क्लिक से नहीं।',
    'Sigo में कमाने के दो वैध रास्ते हैं: अपने व्यक्तिगत रेफरल कोड से वयस्क दोस्तों को आमंत्रित करें, या ग्लोबल एजेंसी प्रोग्राम के लिए आवेदन करके वयस्क क्रिएटर्स को भर्ती और प्रबंधित करें। हर पात्र इनाम या कमीशन सक्रिय कैंपेन या स्वीकृत एजेंसी योजना के अनुसार सर्वर पर गणना होता है, भुगतान से पहले सत्यापित होता है और केवल आधिकारिक प्रक्रिया से दिया जाता है।',
    [
      ['रेफरल कोड से दोस्तों को बुलाएँ', 'अपना कोड या लिंक उन वयस्कों से साझा करें जिन्हें आप सच में जानते हैं। जब दोस्त अपना खाता बनाकर सक्रिय कैंपेन के पात्रता चरण पूरे करता है, तो रेफरल आपके खाते में दर्ज होता है। इनाम मौजूदा कैंपेन शर्तों पर निर्भर करता है, स्क्रीनशॉट या मौखिक वादों पर नहीं।'],
      ['एजेंसी खाते से बड़े पैमाने पर बढ़ें', 'अगर आप समूह में लोग लाते हैं तो एजेंसी के लिए आवेदन करें: यूज़र-एक्विज़िशन एजेंसियाँ स्वीकृत रेफरल कोड और कैंपेन से Sigo का प्रचार करती हैं, जबकि क्रिएटर-मैनेजमेंट एजेंसियाँ लिखित योजना के अंतर्गत वयस्क क्रिएटर्स का प्रतिनिधित्व करती हैं। एजेंसी को कमाई या निकासी से पहले अपना व्यवसाय और कम से कम एक सत्यापित मालिक सत्यापित करना होता है।'],
      ['एजेंसी को समूह में स्थानांतरित करने पर प्लेटफ़ॉर्म सहायता', 'जब कोई एजेंसी अपनी टीम या क्रिएटर सूची को Sigo पर स्थानांतरित करती है, तो लिखित एजेंसी अनुबंध के अनुसार प्लेटफ़ॉर्म परिचालन सहायता देता है: शुरुआती बैठक, सत्यापन में मदद, रेफरल कोड और कैंपेन सेटअप, क्रिएटर प्रबंधन मार्गदर्शन और भुगतान प्रक्रिया की जानकारी। यह सेटअप सहायता है, गारंटीकृत नकद बोनस या कमाई का वादा नहीं।'],
      ['पारदर्शी कमीशन, भुगतान और नियम', 'कमीशन एजेंसी की योजना के तहत दर्ज लेन-देन से सर्वर पर गणना होता है और लेजर केवल जोड़ने वाला है, इसलिए सुधार नई प्रविष्टियों के रूप में दिखते हैं। भुगतान अनुरोध राशि आरक्षित करता है, वित्त टीम उसकी समीक्षा करती है और वास्तविक भुगतान भेजे जाने पर ही भुगतान चिह्नित होता है। नकली खाते, बॉट, स्वयं-रेफरल, स्पैम और नाबालिगों को निशाना बनाना प्रतिबंधित है; तरीके, न्यूनतम राशि और मुद्राएँ देश के अनुसार बदलती हैं।'],
    ],
    [
      ['क्या Sigo पर कमाई की गारंटी है?', 'नहीं। Sigo निश्चित आय का वादा नहीं करता। इनाम और कमीशन पात्रता, सत्यापित रूपांतरण, सक्रिय कैंपेन या स्वीकृत एजेंसी योजना और भुगतान समीक्षा पर निर्भर करते हैं।'],
      ['क्या एजेंसी बने बिना दोस्तों को बुला सकते हैं?', 'हाँ, अगर आपके देश में सक्रिय रेफरल कैंपेन है। अपना कोड साझा करें; दोस्त को स्वयं 18+ वयस्क के रूप में पंजीकरण करना और कैंपेन की शर्तें पूरी करनी होंगी।'],
      ['एजेंसी को समूह में ले जाने पर प्लेटफ़ॉर्म क्या सहायता देता है?', 'लिखित एजेंसी अनुबंध के अनुसार ऑनबोर्डिंग मार्गदर्शन, सत्यापन मदद, कोड और कैंपेन सेटअप, क्रिएटर प्रबंधन प्रशिक्षण और भुगतान प्रक्रिया की जानकारी। यह परिचालन सहायता है, गारंटीकृत बोनस नहीं।'],
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  page(
    'id',
    'Cari uang di Sigo — Undang teman atau jadi agensi',
    'Dapatkan penghasilan di Sigo dengan mengundang teman dewasa memakai kode referensi atau mendaftar sebagai agensi. Komisi dihitung server dan pembayaran terverifikasi.',
    'Cari uang di Sigo dengan orang nyata, bukan klik palsu.',
    'Sigo punya dua cara sah untuk mendapatkan penghasilan: mengundang teman dewasa dengan kode referensi pribadi, atau mendaftar ke Program Agensi Global untuk merekrut dan mengelola kreator dewasa. Setiap hadiah atau komisi yang memenuhi syarat dihitung di server dari kampanye atau rencana agensi yang disetujui, diverifikasi sebelum dibayar, dan dibayarkan hanya melalui proses resmi.',
    [
      ['Undang teman dengan kode referensi', 'Bagikan kode atau tautan undangan kepada orang dewasa yang benar-benar Anda kenal. Saat teman membuat akun sendiri dan menyelesaikan langkah kelayakan di kampanye aktif, atribusi dicatat ke akun Anda. Hadiah bergantung pada ketentuan kampanye yang berlaku, bukan screenshot atau janji lisan.'],
      ['Berkembang sebagai agensi', 'Jika Anda membawa orang dalam jumlah besar, daftarlah sebagai agensi: agensi akuisisi pengguna mempromosikan Sigo dengan kode dan kampanye yang disetujui, sedangkan agensi manajemen kreator mewakili kreator dewasa berdasarkan rencana tertulis. Agensi memverifikasi usahanya dan minimal satu pemilik terverifikasi sebelum memperoleh penghasilan atau menarik dana.'],
      ['Dukungan platform saat agensi pindah secara massal', 'Saat agensi memindahkan tim atau daftar kreator ke Sigo, platform memberikan pendampingan operasional sesuai perjanjian agensi tertulis: sesi awal, bantuan verifikasi, penyiapan kode dan kampanye, orientasi manajemen kreator, dan penjelasan proses pembayaran. Ini dukungan penyiapan, bukan bonus tunai terjamin atau janji penghasilan.'],
      ['Komisi, pembayaran, dan aturan transparan', 'Komisi dihitung di server dari transaksi tercatat berdasarkan rencana agensi, dan buku besar hanya bertambah sehingga koreksi muncul sebagai entri baru. Permintaan pembayaran mereservasi jumlah, tim finance meninjau, dan status dibayar baru muncul setelah pembayaran benar-benar dikirim. Akun palsu, bot, referensi diri sendiri, spam, dan menyasar anak di bawah umur dilarang; metode, minimum, dan mata uang berbeda per negara.'],
    ],
    [
      ['Apakah penghasilan di Sigo dijamin?', 'Tidak. Sigo tidak menjanjikan penghasilan tetap. Hadiah dan komisi bergantung pada kelayakan, konversi terverifikasi, kampanye aktif atau rencana agensi yang disetujui, serta peninjauan pembayaran.'],
      ['Bisakah saya mengundang teman tanpa menjadi agensi?', 'Bisa jika ada kampanye referensi aktif di negara Anda. Bagikan kode sendiri; teman harus mendaftar sebagai dewasa 18+ dan memenuhi ketentuan kampanye.'],
      ['Dukungan apa yang diberikan saat agensi pindah massal?', 'Panduan onboarding, bantuan verifikasi, penyiapan kode dan kampanye, orientasi manajemen kreator, dan penjelasan pembayaran sesuai perjanjian agensi tertulis. Ini dukungan operasional, bukan bonus tunai terjamin.'],
    ],
  ),

  // ---------------------------------------------------------------- Thai
  page(
    'th',
    'หาเงินบน Sigo — ชวนเพื่อนหรือสมัครเป็นเอเจนซี',
    'หาเงินบน Sigo ด้วยการชวนเพื่อนผู้ใหญ่ผ่านโค้ดแนะนำหรือสมัครเป็นเอเจนซี ค่าคอมมิชชันคำนวณบนเซิร์ฟเวอร์และมีการยืนยันการจ่ายเงิน',
    'หาเงินบน Sigo ด้วยคนจริง ไม่ใช่คลิกปลอม',
    'Sigo มีสองช่องทางที่ถูกต้องในการสร้างรายได้: ชวนเพื่อนผู้ใหญ่ด้วยโค้ดแนะนำส่วนตัว หรือสมัครโครงการเอเจนซีทั่วโลกเพื่อสรรหาและดูแลครีเอเตอร์ผู้ใหญ่ รางวัลหรือค่าคอมมิชชันที่มีสิทธิ์ทุกบาทคำนวณบนเซิร์ฟเวอร์ตามแคมเปญหรือแผนเอเจนซีที่อนุมัติ ตรวจสอบก่อนจ่าย และจ่ายผ่านขั้นตอนทางการเท่านั้น',
    [
      ['ชวนเพื่อนด้วยโค้ดแนะนำ', 'แชร์โค้ดหรือลิงก์เชิญให้ผู้ใหญ่ที่คุณรู้จักจริง ๆ เมื่อเพื่อนสมัครบัญชีของตัวเองและทำขั้นตอนคุณสมบัติในแคมเปญที่เปิดอยู่ การแนะนำจะถูกบันทึกในบัญชีของคุณ รางวัลขึ้นอยู่กับเงื่อนไขแคมเปญที่ใช้อยู่ ไม่ใช่ภาพหน้าจอหรือคำสัญญาปากเปล่า'],
      ['เติบโตในฐานะเอเจนซี', 'หากคุณพาคนเข้ามาเป็นจำนวนมาก ให้สมัครเป็นเอเจนซี: เอเจนซีหาผู้ใช้โปรโมต Sigo ด้วยโค้ดแนะนำและแคมเปญที่อนุมัติ ส่วนเอเจนซีดูแลครีเอเตอร์เป็นตัวแทนครีเอเตอร์ผู้ใหญ่ภายใต้แผนเป็นลายลักษณ์อักษร เอเจนซีต้องยืนยันธุรกิจและเจ้าของที่ยืนยันแล้วอย่างน้อยหนึ่งคนก่อนสร้างรายได้หรือถอนเงิน'],
      ['การสนับสนุนแพลตฟอร์มเมื่อเอเจนซีย้ายทีมทั้งชุด', 'เมื่อเอเจนซี نقلทีมหรือรายชื่อครีเอเตอร์มายัง Sigo แพลตฟอร์มให้การสนับสนุนด้านปฏิบัติการตามสัญญาเอเจนซีเป็นลายลักษณ์อักษร: ประชุมเริ่มต้น ช่วยเรื่องการยืนยัน ตั้งค่าโค้ดและแคมเปญ แนะนำการจัดการครีเอเตอร์ และอธิบายขั้นตอนการจ่ายเงิน นี่คือการช่วยตั้งค่า ไม่ใช่โบนัสเงินสดที่รับประกันหรือคำสัญญารายได้'],
      ['ค่าคอมมิชชัน การจ่ายเงิน และกฎที่โปร่งใส', 'ค่าคอมมิชชันคำนวณบนเซิร์ฟเวอร์จากธุรกรรมที่บันทึกตามแผนของเอเจนซี และบัญชีแยกประเภทเพิ่มรายการเท่านั้น การแก้ไขจึงปรากฏเป็นรายการใหม่ คำขอถอนเงินจะกันจำนวนไว้ ฝ่ายการเงินตรวจสอบ และจะทำเครื่องหมายว่าจ่ายแล้วเมื่อโอนจริงเท่านั้น ห้ามบัญชีปลอม บอต การแนะนำตัวเอง สแปม และการมุ่งเป้าไปที่ผู้เยาว์ วิธีการ ยอดขั้นต่ำ และสกุลเงินแตกต่างกันตามประเทศ'],
    ],
    [
      ['รับประกันรายได้บน Sigo ไหม', 'ไม่ Sigo ไม่ได้สัญญารายได้คงที่ รางวัลและค่าคอมมิชชันขึ้นอยู่กับคุณสมบัติ การแปลงที่ยืนยันแล้ว แคมเปญที่ใช้อยู่หรือแผนเอเจนซีที่อนุมัติ และการตรวจสอบการจ่ายเงิน'],
      ['ชวนเพื่อนได้โดยไม่เป็นเอเจนซีไหม', 'ได้ หากมีแคมเปญแนะนำที่เปิดอยู่ในประเทศของคุณ แชร์โค้ดของคุณ เพื่อนต้องสมัครเองในฐานะผู้ใหญ่ 18 ปีขึ้นไปและผ่านเงื่อนไขแคมเปญ'],
      ['แพลตฟอร์มช่วยอะไรเมื่อย้ายเอเจนซีทั้งทีม', 'ให้คำแนะนำเริ่มต้น ช่วยยืนยัน ตั้งค่าโค้ดและแคมเปญ แนะนำการจัดการครีเอเตอร์ และอธิบายการจ่ายเงินตามสัญญาเอเจนซีเป็นลายลักษณ์อักษร เป็นการสนับสนุนด้านปฏิบัติการ ไม่ใช่โบนัสที่รับประกัน'],
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  page(
    'ja',
    'Sigo で稼ぐ — 友だち招待とエージェンシー',
    'Sigo で収入を得る方法：紹介コードで成人の友だちを招待するか、エージェンシーに応募。サーバー計算の報酬、本人確認、明確な支払いルールと不正防止の仕組みです。',
    '本物の人を連れて Sigo で稼ぐ。偽クリックではなく。',
    'Sigo には正当な収入の道が二つあります。個人の紹介コードで成人の友だちを招待するか、グローバルエージェンシープログラムに応募して成人クリエイターを募集・管理する方法です。対象となる報酬やコミッションは、承認済みキャンペーンまたはエージェンシー契約のプランに基づきサーバーで計算され、支払い前に確認され、公式の支払い手続きを通じてのみ支払われます。',
    [
      ['紹介コードで友だちを招待する', '本当に知っている成人の友だちにコードや招待リンクを共有します。友だちが自分のアカウントを作成し、実施中のキャンペーンの条件を満たすと、紹介があなたのアカウントに記録されます。報酬はその時点のキャンペーン条件に基づき、スクリーンショットや口約束では変わりません。'],
      ['エージェンシーとして拡大する', 'まとまった人数を連れてくるならエージェンシーに応募しましょう。ユーザー獲得エージェンシーは承認済みの紹介コードとキャンペーンで Sigo を紹介し、クリエイター管理エージェンシーは書面プランのもとで成人クリエイターを代理します。エージェンシーは収入や出金の前に事業と最低一人の確認済みオーナーを審査されます。'],
      ['エージェンシーの一括移行をプラットフォームが支援', 'チームやクリエイター名簿をまとめて Sigo に移すエージェンシーには、書面のエージェンシー契約に定めた範囲で運営支援を提供します。開始ミーティング、本人確認の補助、紹介コードとキャンペーンの設定、クリエイター管理の説明、支払い手続きの案内です。これは設定支援であり、現金ボーナスや収入の保証ではありません。'],
      ['透明なコミッション、支払い、ルール', 'コミッションはエージェンシーに紐づくプランの記録済み取引からサーバーで計算され、台帳は追記のみなので修正は新しい記録として現れます。出金申請は金額を確保し、財務が確認し、実際に送金された後でなければ支払い済みになりません。偽アカウント、ボット、自己紹介、スパム、未成年への勧誘は禁止され、方法・最低額・通貨は国により異なります。'],
    ],
    [
      ['Sigo での収入は保証されていますか？', 'いいえ。固定収入は約束しません。報酬とコミッションは条件達成、確認済みの転換、実施中のキャンペーンまたは承認済みプラン、支払い審査によって決まります。'],
      ['エージェンシーにならず友だちを招待できますか？', 'はい。お住まいの国で紹介キャンペーンが実施中の場合に限ります。自分のコードを共有し、友だち本人が18歳以上の成人として登録して条件を満たす必要があります。'],
      ['エージェンシーを一括移行するとき何が支援されますか？', '書面契約に基づく導入案内、本人確認の補助、コードとキャンペーンの設定、クリエイター管理の説明、支払い手続きの案内です。運営支援であり保証されたボーナスではありません。'],
    ],
  ),

  // ---------------------------------------------------------------- Korean
  page(
    'ko',
    'Sigo에서 수익 만들기 — 친구 초대와 에이전시',
    'Sigo에서 수익을 얻는 방법: 추천 코드로 성인 친구를 초대하거나 에이전시에 지원하세요. 서버에서 계산되는 커미션, 본인 확인, 투명한 정산 규칙.',
    '진짜 사람을 데려와 Sigo에서 수익을 만드세요. 가짜 클릭이 아닙니다.',
    'Sigo에는 두 가지 합법적인 수익 경로가 있습니다. 개인 추천 코드로 성인 친구를 초대하거나 글로벌 에이전시 프로그램에 지원해 성인 크리에이터를 모집·관리하는 것입니다. 자격을 갖춘 보상과 커미션은 승인된 캠페인 또는 에이전시 플랜에 따라 서버에서 계산되고 정산 전에 검증되며 공식 정산 절차를 통해서만 지급됩니다.',
    [
      ['추천 코드로 친구 초대하기', '실제로 아는 성인에게 코드나 초대 링크를 공유하세요. 친구가 본인 계정을 만들고 진행 중인 캠페인의 자격 단계를 완료하면 추천이 내 계정에 기록됩니다. 보상은 당시 시행 중인 캠페인 조건에 따르며 스크린샷이나 말로 한 약속은 효력이 없습니다.'],
      ['에이전시로 규모 키우기', '여러 명을 한꺼번에 데려온다면 에이전시로 지원하세요. 사용자 유치 에이전시는 승인된 추천 코드와 캠페인으로 Sigo를 홍보하고, 크리에이터 관리 에이전시는 서면 플랜에 따라 성인 크리에이터를 대리합니다. 에이전시는 수익이나 출금 전에 사업자와 최소 한 명의 검증된 소유자를 인증해야 합니다.'],
      ['에이전시 일괄 이전을 위한 플랫폼 지원', '에이전시가 팀이나 크리에이터 명단을 한꺼번에 Sigo로 옮기면 서면 에이전시 계약에 정의된 운영 지원을 제공합니다. 시작 미팅, 인증 지원, 추천 코드와 캠페인 설정, 크리에이터 관리 안내, 정산 절차 설명입니다. 이는 설정 지원이며 현금 보너스나 수익 보장이 아닙니다.'],
      ['투명한 커미션, 정산, 규칙', '커미션은 에이전시 플랜에 따라 기록된 거래에서 서버로 계산되며 원장은 추가만 되므로 정정은 새 항목으로 나타납니다. 출금 요청은 금액을 예약하고 재무팀이 검토하며 실제 송금이 완료된 뒤에만 지급 완료로 표시됩니다. 가짜 계정, 봇, 자기 추천, 스팸, 미성년자 대상 행위는 금지되며 방식, 최소 금액, 통화는 국가별로 다릅니다.'],
    ],
    [
      ['Sigo 수익은 보장되나요?', '아니요. Sigo는 고정 수익을 약속하지 않습니다. 보상과 커미션은 자격 요건, 검증된 전환, 진행 중인 캠페인 또는 승인된 에이전시 플랜, 정산 검토에 따라 달라집니다.'],
      ['에이전시 없이 친구를 초대할 수 있나요?', '예, 국가에 활성 추천 캠페인이 있는 경우 가능합니다. 본인 코드를 공유하고 친구가 18세 이상 성인으로 직접 가입해 캠페인 조건을 충족해야 합니다.'],
      ['에이전시를 일괄 이전하면 플랫폼이 무엇을 지원하나요?', '서면 에이전시 계약에 따른 온보딩 안내, 인증 지원, 코드와 캠페인 설정, 크리에이터 관리 안내, 정산 절차 설명을 제공합니다. 운영 지원이며 보장된 보너스는 아닙니다.'],
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  page(
    'zh',
    '在 Sigo 赚钱 — 邀请好友或申请代理商',
    '在 Sigo 赚钱：用推荐码邀请成年好友，或申请代理商计划。佣金由服务器计算，身份经过验证，结算规则清晰透明。邀请和佣金须符合活动条款，禁止虚假账户和垃圾信息，收入不保证固定。',
    '在 Sigo 用真实用户赚钱，而不是假点击。',
    'Sigo 提供两种正当的赚钱方式：用个人推荐码邀请成年好友，或申请全球代理商计划来招募和管理成年创作者。每笔符合条件的奖励或佣金都根据生效的推广活动或获批代理商方案在服务器上计算，结算前经过审核，并且只通过官方流程支付。',
    [
      ['用推荐码邀请好友', '把你自己的推荐码或邀请链接分享给你真正认识的成年人。好友自行注册并完成当前活动规定的资格步骤后，推荐关系会记录到你的账户。奖励取决于当时有效的活动条款，而不是截图或口头承诺。'],
      ['以代理商身份扩大规模', '如果你批量带来用户，可以申请成为代理商：用户获取代理商使用获批的推荐码和推广活动推广 Sigo，创作者管理代理商则按书面方案代理成年创作者。代理商在获得收入或提现前必须验证企业资质和至少一位已验证的负责人。'],
      ['代理商批量迁移时的平台支持', '代理商把团队或创作者名单整体迁到 Sigo 时，平台按书面代理商协议提供运营支持：启动会议、验证协助、推荐码和活动设置、创作者管理入门指导以及结算流程说明。这属于配置和指导支持，不是保证的现金奖励或收入承诺。'],
      ['透明的佣金、结算与规则', '佣金根据代理商方案下记录的交易在服务器上计算，账本只追加记录，因此调整会以新条目出现。提现申请会预留金额，财务审核后，只有在实际打款后才会标记为已支付。禁止虚假账户、机器人、自推、垃圾信息和针对未成年人；方式、最低金额和币种因国家而异。'],
    ],
    [
      ['在 Sigo 赚钱有保证吗？', '没有。Sigo 不承诺固定收入。奖励和佣金取决于资格、经验证的转化、当前活动或获批代理商方案以及结算审核。'],
      ['不当代理商也能邀请好友吗？', '可以，只要你所在国家有正在进行的推荐活动。分享你自己的推荐码；好友必须以 18 岁以上成年人身份自行注册并满足活动条件。'],
      ['代理商整体迁移时平台提供什么支持？', '按书面代理商协议提供入门指导、验证协助、推荐码和活动设置、创作者管理培训以及结算流程说明。这是运营支持，不是保证的现金奖励。'],
    ],
  ),

  // ---------------------------------------------------------------- Malay
  page(
    'ms',
    'Jana wang di Sigo — Jemput rakan atau jadi agensi',
    'Jana wang di Sigo dengan menjemput rakan dewasa melalui kod rujukan atau memohon program agensi. Komisen dikira di pelayan dan pembayaran disahkan.',
    'Jana wang di Sigo dengan orang sebenar, bukan klik palsu.',
    'Sigo mempunyai dua cara sah untuk menjana pendapatan: menjemput rakan dewasa menggunakan kod rujukan peribadi, atau memohon Program Agensi Global untuk merekrut dan mengurus pencipta dewasa. Setiap ganjaran atau komisen yang layak dikira di pelayan berdasarkan kempen atau pelan agensi yang diluluskan, disahkan sebelum pembayaran, dan dibayar hanya melalui proses rasmi.',
    [
      ['Jemput rakan dengan kod rujukan', 'Kongsi kod atau pautan jemputan dengan dewasa yang anda benar-benar kenal. Apabila rakan membuka akaun sendiri dan melengkapkan langkah kelayakan dalam kempen aktif, rujukan direkodkan pada akaun anda. Ganjaran bergantung pada syarat kempen semasa, bukan tangkapan skrin atau janji lisan.'],
      ['Berkembang sebagai agensi', 'Jika anda membawa ramai orang, mohon sebagai agensi: agensi pemerolehan pengguna mempromosikan Sigo dengan kod dan kempen yang diluluskan, manakala agensi pengurusan pencipta mewakili pencipta dewasa di bawah pelan bertulis. Agensi mesti mengesahkan perniagaan dan sekurang-kurangnya seorang pemilik disahkan sebelum menjana pendapatan atau mengeluarkan wang.'],
      ['Sokongan platform apabila agensi berpindah secara pukal', 'Apabila agensi memindahkan pasukan atau senarai pencipta ke Sigo, platform menyediakan sokongan operasi seperti yang dinyatakan dalam perjanjian agensi bertulis: mesyuarat permulaan, bantuan pengesahan, persediaan kod dan kempen, orientasi pengurusan pencipta dan penjelasan proses pembayaran. Ini sokongan persediaan, bukan bonus tunai terjamin atau janji pendapatan.'],
      ['Komisen, pembayaran dan peraturan telus', 'Komisen dikira di pelayan daripada transaksi direkodkan di bawah pelan agensi, dan lejar hanya ditambah supaya pembetulan muncul sebagai catatan baharu. Permintaan pembayaran menyimpan jumlah, bahagian kewangan menyemaknya, dan status dibayar hanya ditanda selepas pembayaran benar-benar dihantar. Akaun palsu, bot, rujukan sendiri, spam dan menyasarkan kanak-kanak bawah umur adalah dilarang; kaedah, minimum dan mata wang berbeza mengikut negara.'],
    ],
    [
      ['Adakah pendapatan di Sigo dijamin?', 'Tidak. Sigo tidak menjanjikan pendapatan tetap. Ganjaran dan komisen bergantung pada kelayakan, penukaran disahkan, kempen aktif atau pelan agensi diluluskan dan semakan pembayaran.'],
      ['Bolehkah saya menjemput rakan tanpa menjadi agensi?', 'Boleh jika ada kempen rujukan aktif di negara anda. Kongsi kod anda; rakan perlu mendaftar sendiri sebagai dewasa 18+ dan memenuhi syarat kempen.'],
      ['Apakah sokongan jika agensi berpindah secara pukal?', 'Panduan onboarding, bantuan pengesahan, persediaan kod dan kempen, orientasi pengurusan pencipta dan penjelasan pembayaran mengikut perjanjian agensi bertulis. Ia sokongan operasi, bukan bonus tunai terjamin.'],
    ],
  ),

  // ---------------------------------------------------------------- Persian
  page(
    'fa',
    'کسب درآمد در Sigo — دعوت دوستان یا آژانس',
    'با دعوت دوستان بزرگسال از طریق کد معرف یا درخواست برنامه آژانس در Sigo درآمد کسب کنید. کمیسیون در سرور محاسبه و پرداخت‌ها تأیید می‌شود.',
    'در Sigo با آدم‌های واقعی درآمد کسب کنید، نه با کلیک تقلبی.',
    'Sigo دو راه قانونی برای درآمد دارد: دعوت دوستان بزرگسال با کد معرف شخصی، یا درخواست برنامه جهانی آژانس برای جذب و مدیریت سازندگان بزرگسال. هر پاداش یا کمیسیون واجد شرایط بر اساس کمپین فعال یا طرح آژانس تأییدشده در سرور محاسبه می‌شود، پیش از پرداخت بررسی می‌شود و فقط از مسیر رسمی پرداخت می‌گردد.',
    [
      ['دوستان را با کد معرف دعوت کنید', 'کد یا لینک دعوت خود را با بزرگسالانی که واقعاً می‌شناسید به اشتراک بگذارید. وقتی دوست شما حساب خود را می‌سازد و مراحل شرایط کمپین فعال را کامل می‌کند، معرفی در حساب شما ثبت می‌شود. پاداش به شرایط جاری کمپین بستگی دارد، نه به اسکرین‌شات یا قول شفاهی.'],
      ['به‌عنوان آژانس رشد کنید', 'اگر افراد را گروهی می‌آورید، به‌عنوان آژانس درخواست دهید: آژانس‌های جذب کاربر Sigo را با کدهای معرف و کمپین‌های تأییدشده معرفی می‌کنند و آژانس‌های مدیریت سازنده بر اساس طرح مکتوب نماینده سازندگان بزرگسال هستند. آژانس پیش از درآمد یا برداشت باید کسب‌وکار و حداقل یک مالک تأییدشده را راستی‌آزمایی کند.'],
      ['پشتیبانی پلتفرم هنگام انتقال گروهی آژانس', 'وقتی آژانسی تیم یا فهرست سازندگان را به‌صورت گروهی به Sigo منتقل می‌کند، پلتفرم بر اساس قرارداد مکتوب آژانس پشتیبانی عملیاتی ارائه می‌دهد: جلسه شروع، کمک در راستی‌آزمایی، راه‌اندازی کد و کمپین، آموزش مدیریت سازنده و توضیح روند پرداخت. این پشتیبانی راه‌اندازی است، نه پاداش نقدی تضمینی یا وعده درآمد.'],
      ['کمیسیون، پرداخت و قوانین شفاف', 'کمیسیون از تراکنش‌های ثبت‌شده طبق طرح آژانس در سرور محاسبه می‌شود و دفتر فقط افزودنی است، بنابراین اصلاحات به‌صورت ردیف جدید ظاهر می‌شوند. درخواست پرداخت مبلغ را رزرو می‌کند، بخش مالی آن را بررسی می‌کند و وضعیت پرداخت‌شده فقط پس از ارسال واقعی وجه ثبت می‌شود. حساب جعلی، ربات، معرفی خودی، اسپم و هدف‌گیری افراد زیر سن قانونی ممنوع است؛ روش‌ها، حداقل مبلغ و ارز بر اساس کشور متفاوت است.'],
    ],
    [
      ['آیا درآمد در Sigo تضمینی است؟', 'خیر. Sigo درآمد ثابتی وعده نمی‌دهد. پاداش و کمیسیون به شرایط واجد شرایط بودن، تبدیل‌های تأییدشده، کمپین فعال یا طرح آژانس تأییدشده و بررسی پرداخت بستگی دارد.'],
      ['آیا بدون آژانس می‌توانم دوستان را دعوت کنم؟', 'بله، اگر کمپین معرفی فعالی در کشور شما وجود داشته باشد. کد خود را به اشتراک بگذارید؛ دوست باید خودش به‌عنوان بزرگسال ۱۸ سال به بالا ثبت‌نام کند و شرایط کمپین را کامل کند.'],
      ['در انتقال گروهی آژانس چه پشتیبانی می‌شود؟', 'راهنمایی شروع، کمک در راستی‌آزمایی، راه‌اندازی کد و کمپین، آموزش مدیریت سازنده و توضیح پرداخت طبق قرارداد مکتوب آژانس. این پشتیبانی عملیاتی است، نه پاداش تضمینی.'],
    ],
  ),
];
