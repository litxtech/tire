// Localized agency-program landing pages for the eleven languages that did not
// yet have one (fr, de, ru, hi, id, th, ja, ko, zh, ms, fa). Each page is
// written in its own language. Copy states only what the program actually
// supports: referral codes, creator management, server-calculated commission,
// verification, reviewed payouts and written terms. No earnings guarantees.

function page(language, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-agency`,
    language,
    topic: 'agency',
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const AGENCY_EXTRA_LANDINGS = [
  // ---------------------------------------------------------------- French
  page(
    'fr',
    "Programme d'agences Sigo — Commission et paiements",
    "Rejoignez le programme d'agences Sigo : codes de parrainage, gestion de créateurs, commissions calculées sur le serveur, paiements vérifiés et règles claires.",
    'Développez Sigo avec de vraies personnes, pas des astuces.',
    "Le programme d'agences Sigo s'adresse aux entreprises et aux particuliers qui aident des adultes à découvrir Sigo ou qui représentent des créateurs sur la plateforme. Chaque agence travaille avec des codes de parrainage approuvés, un plan de commission écrit et le même système contrôlé de suivi et de paiements, pour que ce que vous gagnez soit calculé sur le serveur et visible dans votre espace agence.",
    [
      ["Deux modèles pour votre agence", "Une agence d'acquisition promeut Sigo avec des codes et campagnes approuvés et perçoit une commission sur les conversions éligibles et vérifiées. Une agence de gestion de créateurs invite des créateurs adultes et partage leurs revenus éligibles selon un plan validé. Les deux modèles passent par la même infrastructure d'autorisations, de vérification et de paiements."],
      ["Accompagnement d’une agence transférée en groupe", "Vous déplacez une équipe ou un portefeuille de créateurs vers Sigo ? L'agence bénéficie d'un accompagnement opérationnel défini dans le contrat écrit : réunion de lancement, aide à la vérification, création des codes et campagnes, prise en main de la gestion des créateurs et présentation du processus de paiement. C'est un appui au démarrage, jamais un bonus en espèces garanti ni une promesse de revenus."],
      ["Une commission vérifiable", "Chaque commission est calculée sur le serveur à partir du plan approuvé et des transactions enregistrées. Les taux peuvent varier selon le pays, la devise, la campagne, le représentant, le créateur et le type de revenu, mais ils ne sont jamais écrits en dur dans l'application ni convenus seulement dans un chat. Le registre est en ajout seul : remboursements, contestations et corrections créent de nouvelles lignes."],
      ["Vérification, paiements et règles", "L'agence vérifie son activité et ses coordonnées de paiement avant de gagner ou de retirer. Une demande de paiement réserve le montant, l'équipe finance l'examine et le statut payé n'apparaît qu'après l'envoi réel et enregistré de la somme. Les faux comptes, robots, inscriptions rémunérées non déclarées, le spam et le ciblage des mineurs sont interdits, et les violations graves peuvent mettre fin à la participation."],
    ],
    [
      ['Qui peut devenir agence Sigo ?', "Toute entreprise ou personne capable d'opérer légalement dans son pays et de terminer la vérification, avec au moins un propriétaire vérifié. L'approbation de l'agence est discrétionnaire et l'agence doit respecter la publicité, la protection des consommateurs, les sanctions et les lois antifraude."],
      ["Comment la commission d'agence est-elle calculée ?", "Sur le serveur, selon le plan de commission attaché à l'agence et les transactions éligibles enregistrées. Le plan définit la méthode et le taux par segment ; les changements ne s'appliquent pas rétroactivement."],
      ['Quel soutien pour transférer mon agence en groupe ?', "Un accompagnement d'intégration, d'aide à la vérification, de configuration des codes et campagnes, de formation à la gestion des créateurs et d'explication des paiements prévu par le contrat d'agence. Aucun bonus automatique ni gain garanti n'est promis."],
    ],
  ),

  // ---------------------------------------------------------------- German
  page(
    'de',
    'Sigo Agenturprogramm — Provision und Auszahlungen',
    'Bewerben Sie sich beim Sigo-Agenturprogramm: Empfehlungscodes, Creator-Management, serverseitig berechnete Provisionen, geprüfte Auszahlungen und klare Regeln.',
    'Sigo wachsen lassen — mit echten Menschen, nicht mit Tricks.',
    'Das Sigo-Agenturprogramm richtet sich an Unternehmen und Einzelpersonen, die Erwachsenen helfen, Sigo zu entdecken, oder Creator auf der Plattform vertreten. Jede Agentur arbeitet mit freigegebenen Empfehlungscodes, einem schriftlichen Provisionsplan und demselben geprüften System für Nachverfolgung und Auszahlung, sodass Ihr Verdienst serverseitig berechnet und in Ihrem Agenturbereich sichtbar ist.',
    [
      ['Zwei Modelle für Ihre Agentur', 'Akquise-Agenturen bewerben Sigo mit freigegebenen Codes und Kampagnen und erhalten eine Provision auf berechtigte, verifizierte Conversionen. Creator-Management-Agenturen laden erwachsene Creator ein und teilen deren berechtigte Einnahmen nach einem freigegebenen Plan. Beide Modelle nutzen dieselbe Infrastruktur für Berechtigungen, Verifizierung und Auszahlungen.'],
      ['Unterstützung beim Umzug einer Agentur', 'Sie verlegen ein Team oder eine Creator-Liste zu Sigo? Dann erhält die Agentur operative Begleitung nach dem schriftlichen Vertrag: Startgespräche, Hilfe bei der Verifizierung, Einrichtung von Codes und Kampagnen, Einweisung in das Creator-Management und Erläuterung des Auszahlungsprozesses. Das ist Einrichtungshilfe, kein garantierter Geldbonus und kein Einkommensversprechen.'],
      ['Nachvollziehbare Provision', 'Jede Provision wird serverseitig aus dem freigegebenen Plan und verbuchten Transaktionen berechnet. Sätze können je nach Land, Währung, Kampagne, Vertreter, Creator und Einnahmeart variieren, sind aber nie in der App fest kodiert oder nur im Chat vereinbart. Das Journal ist nur fortschreibbar: Erstattungen, Rückbuchungen und Korrekturen erscheinen als neue Buchungen.'],
      ['Verifizierung, Auszahlungen und Regeln', 'Die Agentur verifiziert Geschäft und Auszahlungsdaten, bevor sie verdient oder auszahlt. Eine Auszahlungsanfrage reserviert den Betrag, die Finanzabteilung prüft ihn und als bezahlt gilt sie erst nach tatsächlicher Überweisung. Fake-Konten, Bots, nicht offengelegte bezahlte Anmeldungen, Spam und das Ansprechen Minderjähriger sind verboten; schwere Verstöße können die Teilnahme beenden.'],
    ],
    [
      ['Wer kann Sigo-Agentur werden?', 'Unternehmen oder Personen, die in ihrem Land legal operieren und die Verifizierung abschließen können, mit mindestens einem verifizierten Inhaber. Die Freigabe ist diskretionär, und Agenturen müssen Werbe-, Verbraucherschutz-, Sanktions- und Betrugsgesetze einhalten.'],
      ['Wie wird die Agenturprovision berechnet?', 'Serverseitig nach dem Provisionsplan der Agentur und den verbuchten, berechtigten Transaktionen. Der Plan legt Methode und Satz je Segment fest; Änderungen wirken nicht rückwirkend.'],
      ['Welche Unterstützung beim Gruppenumzug?', 'Einführungsbegleitung, Verifizierungshilfe, Einrichtung von Codes und Kampagnen, Creator-Management-Schulung und Auszahlungserklärung nach schriftlichem Agenturvertrag. Ein automatischer Bonus oder garantierter Verdienst wird nicht versprochen.'],
    ],
  ),

  // ---------------------------------------------------------------- Russian
  page(
    'ru',
    'Агентская программа Sigo — комиссия и выплаты',
    'Подайте заявку в агентскую программу Sigo: реферальные коды, управление авторами, комиссия с расчётом на сервере, проверенные выплаты и понятные правила.',
    'Развивайте Sigo с реальными людьми, а не хитростями.',
    'Агентская программа Sigo создана для компаний и частных лиц, которые помогают взрослым узнать Sigo или представляют авторов на платформе. Каждое агентство работает по одобренным реферальным кодам, письменному плану комиссии и единой проверяемой системе учёта и выплат, поэтому ваш доход рассчитывается на сервере и виден в кабинете агентства.',
    [
      ['Две модели для агентства', 'Агентства привлечения пользователей продвигают Sigo по одобренным кодам и кампаниям и получают комиссию с подходящих подтверждённых конверсий. Агентства по управлению авторами приглашают взрослых авторов и делят их подходящий доход по утверждённому плану. Обе модели используют одну инфраструктуру разрешений, верификации и выплат.'],
      ['Поддержка при массовом переходе агентства', 'Переносите команду или список авторов в Sigo? Агентство получает операционное сопровождение по письменному договору: установочные встречи, помощь с верификацией, настройку кодов и кампаний, обучение управлению авторами и разъяснение процесса выплат. Это помощь с запуском, а не гарантированный денежный бонус и не обещание дохода.'],
      ['Прозрачная комиссия', 'Комиссия рассчитывается на сервере по утверждённому плану и учтённым операциям. Ставки могут зависеть от страны, валюты, кампании, представителя, автора и типа дохода, но они никогда не зашиты в приложении и не согласуются только в чате. Реестр только дополняется: возвраты, чарджбэки и исправления создают новые записи.'],
      ['Верификация, выплаты и правила', 'Агентство проверяет бизнес и платёжные реквизиты до заработка или вывода. Заявка на вывод резервирует сумму, финансовая служба её проверяет, и статус «оплачено» появляется только после реального перевода. Фейковые аккаунты, боты, нераскрытые платные регистрации, спам и работа с несовершеннолетними запрещены; серьёзные нарушения могут прекратить участие.'],
    ],
    [
      ['Кто может стать агентством Sigo?', 'Компания или человек, законно работающий в своей стране и способный пройти проверку, включая хотя бы одного подтверждённого владельца. Одобрение дискреционное, агентство обязано соблюдать рекламное, потребительское, санкционное и антифрод-законодательство.'],
      ['Как рассчитывается комиссия агентства?', 'На сервере по плану комиссии агентства и учтённым подходящим операциям. План определяет метод и ставку по сегментам; изменения не применяются задним числом.'],
      ['Какая поддержка при массовом переезде?', 'Сопровождение запуска, помощь с верификацией, настройка кодов и кампаний, обучение управлению авторами и объяснение выплат по письменному договору. Автоматический бонус или гарантированный доход не обещаются.'],
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  page(
    'hi',
    'Sigo एजेंसी प्रोग्राम — कमीशन और भुगतान',
    'Sigo एजेंसी प्रोग्राम के लिए आवेदन करें: रेफरल कोड, क्रिएटर प्रबंधन, सर्वर पर गणना किया गया कमीशन, सत्यापित भुगतान और स्पष्ट नियम।',
    'असली लोगों के साथ Sigo बढ़ाएँ, नकली तरकीबों से नहीं।',
    'Sigo एजेंसी प्रोग्राम उन कंपनियों और व्यक्तियों के लिए है जो वयस्कों को Sigo खोजने में मदद करते हैं या प्लेटफ़ॉर्म पर क्रिएटर्स का प्रतिनिधित्व करते हैं। हर एजेंसी स्वीकृत रेफरल कोड, लिखित कमीशन योजना और एक ही सत्यापित ट्रैकिंग व भुगतान प्रणाली पर काम करती है, ताकि आपकी कमाई सर्वर पर गणना हो और एजेंसी क्षेत्र में दिखे।',
    [
      ['एजेंसी के दो मॉडल', 'यूज़र-एक्विज़िशन एजेंसियाँ स्वीकृत कोड और कैंपेन से Sigo का प्रचार करती हैं और पात्र, सत्यापित रूपांतरणों पर कमीशन पाती हैं। क्रिएटर-मैनेजमेंट एजेंसियाँ वयस्क क्रिएटर्स को आमंत्रित करती हैं और स्वीकृत योजना के अनुसार उनकी पात्र आय साझा करती हैं। दोनों मॉडल अनुमति, सत्यापन और भुगतान की उसी संरचना का उपयोग करते हैं।'],
      ['एजेंसी को समूह में स्थानांतरित करने पर सहायता', 'क्या आप कोई टीम या क्रिएटर सूची Sigo पर ले जा रहे हैं? एजेंसी को लिखित अनुबंध के अनुसार परिचालन सहायता मिलती है: शुरुआती बैठक, सत्यापन में मदद, कोड और कैंपेन सेटअप, क्रिएटर प्रबंधन की ट्रेनिंग और भुगतान प्रक्रिया की जानकारी। यह सेटअप सहायता है, गारंटीकृत नकद बोनस या कमाई का वादा नहीं।'],
      ['जाँचने योग्य कमीशन', 'हर कमीशन स्वीकृत योजना और दर्ज लेन-देन से सर्वर पर गणना होता है। दरें देश, मुद्रा, कैंपेन, प्रतिनिधि, क्रिएटर और आय के प्रकार के अनुसार बदल सकती हैं, लेकिन ऐप में हार्डकोड या केवल चैट में तय नहीं होतीं। लेजर केवल जोड़ने वाला है: रिफंड, चार्जबैक और सुधार नई प्रविष्टियाँ बनाते हैं।'],
      ['सत्यापन, भुगतान और नियम', 'एजेंसी कमाई या निकासी से पहले व्यवसाय और भुगतान विवरण सत्यापित करती है। भुगतान अनुरोध राशि आरक्षित करता है, वित्त टीम समीक्षा करती है और वास्तविक भुगतान के बाद ही भुगतान चिह्नित होता है। नकली खाते, बॉट, छिपी हुई पेड साइन-अप, स्पैम और नाबालिगों को निशाना बनाना प्रतिबंधित है; गंभीर उल्लंघन भागीदारी समाप्त कर सकते हैं।'],
    ],
    [
      ['Sigo एजेंसी कौन बन सकता है?', 'ऐसी कंपनी या व्यक्ति जो अपने देश में कानूनी रूप से काम कर सके और सत्यापन पूरा कर सके, जिसमें कम से कम एक सत्यापित मालिक हो। स्वीकृति विवेकाधीन है और एजेंसी को विज्ञापन, उपभोक्ता संरक्षण, प्रतिबंध और धोखाधड़ी-रोधी कानून मानने होंगे।'],
      ['एजेंसी कमीशन कैसे गणना होता है?', 'एजेंसी की योजना और दर्ज पात्र लेन-देन के आधार पर सर्वर पर। योजना हर खंड की विधि और दर तय करती है; बदलाव पुराने लेन-देन पर लागू नहीं होते।'],
      ['समूह में स्थानांतरण पर क्या सहायता मिलती है?', 'लिखित अनुबंध के अनुसार ऑनबोर्डिंग मार्गदर्शन, सत्यापन मदद, कोड और कैंपेन सेटअप, क्रिएटर प्रबंधन ट्रेनिंग और भुगतान प्रक्रिया की जानकारी। स्वतः बोनस या गारंटीकृत कमाई का वादा नहीं।'],
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  page(
    'id',
    'Program Agensi Sigo — Komisi dan Pembayaran',
    'Gabung Program Agensi Sigo: kode referensi, kelola kreator, komisi yang dihitung di server, pembayaran terverifikasi, dan aturan kepatuhan yang jelas.',
    'Kembangkan Sigo dengan orang nyata, bukan trik.',
    'Program Agensi Sigo ditujukan bagi perusahaan dan individu yang membantu orang dewasa menemukan Sigo atau mewakili kreator di platform. Setiap agensi bekerja dengan kode referensi yang disetujui, rencana komisi tertulis, dan sistem pelacakan serta pembayaran yang sama, sehingga penghasilan Anda dihitung di server dan terlihat di ruang agensi.',
    [
      ['Dua model untuk agensi Anda', 'Agensi akuisisi pengguna mempromosikan Sigo melalui kode dan kampanye yang disetujui lalu memperoleh komisi dari konversi yang layak dan terverifikasi. Agensi manajemen kreator mengundang kreator dewasa dan berbagi penghasilan layak mereka sesuai rencana yang disetujui. Kedua model memakai infrastruktur izin, verifikasi, dan pembayaran yang sama.'],
      ['Dukungan saat agensi pindah massal', 'Memindahkan tim atau daftar kreator ke Sigo? Agensi mendapatkan pendampingan operasional sesuai perjanjian tertulis: sesi awal, bantuan verifikasi, penyiapan kode dan kampanye, orientasi manajemen kreator, dan penjelasan proses pembayaran. Ini dukungan penyiapan, bukan bonus tunai terjamin atau janji penghasilan.'],
      ['Komisi yang bisa diperiksa', 'Setiap komisi dihitung di server dari rencana yang disetujui dan transaksi tercatat. Tarif dapat berbeda menurut negara, mata uang, kampanye, perwakilan, kreator, dan jenis pendapatan, tetapi tidak pernah di-hardcode di aplikasi atau hanya disepakati di chat. Buku besar hanya bertambah: refund, chargeback, dan koreksi muncul sebagai entri baru.'],
      ['Verifikasi, pembayaran, dan aturan', 'Agensi memverifikasi usaha dan data pembayaran sebelum memperoleh penghasilan atau menarik dana. Permintaan pembayaran mereservasi jumlah, tim finance meninjau, dan status dibayar baru muncul setelah pembayaran benar-benar dikirim dan dicatat. Akun palsu, bot, pendaftaran berbayar yang tidak diungkap, spam, dan menyasar anak di bawah umur dilarang; pelanggaran serius dapat mengakhiri keikutsertaan.'],
    ],
    [
      ['Siapa yang bisa menjadi agensi Sigo?', 'Perusahaan atau individu yang dapat beroperasi secara hukum di negaranya dan menyelesaikan verifikasi, termasuk minimal satu pemilik terverifikasi. Persetujuan bersifat diskresioner, dan agensi harus mematuhi hukum iklan, perlindungan konsumen, sanksi, dan antikecurangan.'],
      ['Bagaimana komisi agensi dihitung?', 'Di server berdasarkan rencana komisi agensi dan transaksi layak yang tercatat. Rencana menetapkan metode dan tarif tiap segmen; perubahan tidak berlaku surut.'],
      ['Dukungan apa saat agensi pindah massal?', 'Panduan onboarding, bantuan verifikasi, penyiapan kode dan kampanye, pelatihan manajemen kreator, dan penjelasan pembayaran sesuai perjanjian tertulis. Tidak ada janji bonus otomatis atau penghasilan terjamin.'],
    ],
  ),

  // ---------------------------------------------------------------- Thai
  page(
    'th',
    'โปรแกรมเอเจนซี Sigo — ค่าคอมมิชชันและการจ่ายเงิน',
    'สมัครโปรแกรมเอเจนซี Sigo: โค้ดแนะนำ จัดการครีเอเตอร์ ค่าคอมมิชชันคำนวณบนเซิร์ฟเวอร์ การจ่ายเงินที่ตรวจสอบได้ และกฎที่ชัดเจน',
    'เติบโต Sigo ด้วยคนจริง ไม่ใช่เล่ห์เหลี่ยม',
    'โปรแกรมเอเจนซี Sigo สำหรับธุรกิจและบุคคลที่ช่วยให้ผู้ใหญ่รู้จัก Sigo หรือเป็นตัวแทนครีเอเตอร์บนแพลตฟอร์ม เอเจนซีทุกแห่งใช้โค้ดแนะนำที่อนุมัติ แผนค่าคอมมิชชันเป็นลายลักษณ์อักษร และระบบติดตามกับการจ่ายเงินเดียวกัน รายได้จึงคำนวณบนเซิร์ฟเวอร์และตรวจดูได้ในพื้นที่เอเจนซี',
    [
      ['สองโมเดลสำหรับเอเจนซี', 'เอเจนซีหาผู้ใช้โปรโมต Sigo ด้วยโค้ดและแคมเปญที่อนุมัติ แล้วรับค่าคอมมิชชันจากการแปลงที่เข้าเกณฑ์และตรวจสอบแล้ว ส่วนเอเจนซีดูแลครีเอเตอร์เชิญครีเอเตอร์ผู้ใหญ่และแบ่งรายได้ที่เข้าเกณฑ์ตามแผนที่อนุมัติ ทั้งสองโมเดลใช้อนุญาต การยืนยัน และการจ่ายเงินในระบบเดียวกัน'],
      ['การสนับสนุนเมื่อเอเจนซีย้ายแบบกลุ่ม', 'กำลังย้ายทีมหรือรายชื่อครีเอเตอร์มา Sigo ใช่ไหม เอเจนซีจะได้รับการสนับสนุนด้านปฏิบัติการตามสัญญาเป็นลายลักษณ์อักษร: ประชุมเริ่มต้น ช่วยการยืนยัน ตั้งค่าโค้ดและแคมเปญ แนะนำการจัดการครีเอเตอร์ และอธิบายขั้นตอนการจ่ายเงิน นี่คือการช่วยตั้งค่า ไม่ใช่โบนัสเงินสดที่รับประกันหรือคำสัญญารายได้'],
      ['ค่าคอมมิชชันที่ตรวจสอบได้', 'ค่าคอมมิชชันทุกครั้งคำนวณบนเซิร์ฟเวอร์จากแผนที่อนุมัติและธุรกรรมที่บันทึก อัตราอาจต่างตามประเทศ สกุลเงิน แคมเปญ ตัวแทน ครีเอเตอร์ และประเภทรายได้ แต่ไม่เคยเขียนตายตัวในแอปหรือตกลงกันแค่ในแชท บัญชีแยกประเภทเพิ่มรายการเท่านั้น: การคืนเงิน ชาร์จแบ็ก และการแก้ไขจะกลายเป็นรายการใหม่'],
      ['การยืนยัน การจ่ายเงิน และกฎ', 'เอเจนซียืนยันธุรกิจและข้อมูลการจ่ายเงินก่อนสร้างรายได้หรือถอนเงิน คำขอถอนเงินกันจำนวนไว้ ฝ่ายการเงินตรวจสอบ และสถานะจ่ายแล้วจะปรากฏเมื่อโอนและบันทึกจริงเท่านั้น ห้ามบัญชีปลอม บอต การสมัครแบบจ่ายเงินที่ไม่เปิดเผย สแปม และการมุ่งเป้าไปที่ผู้เยาว์ การละเมิดร้ายแรงอาจสิ้นสุดการเข้าร่วม'],
    ],
    [
      ['ใครสมัครเป็นเอเจนซี Sigo ได้', 'ธุรกิจหรือบุคคลที่สามารถดำเนินงานอย่างถูกกฎหมายในประเทศของตนและผ่านการยืนยัน รวมถึงมีเจ้าของที่ยืนยันแล้วอย่างน้อยหนึ่งคน การอนุมัติเป็นดุลยพินิจ และเอเจนซีต้องปฏิบัติตามกฎหมายโฆษณา ผู้บริโภค มาตรการคว่ำบาตร และต่อต้านการฉ้อโกง'],
      ['ค่าคอมมิชชันเอเจนซีคำนวณอย่างไร', 'บนเซิร์ฟเวอร์ตามแผนค่าคอมมิชชันของเอเจนซีและธุรกรรมที่เข้าเกณฑ์ซึ่งบันทึกไว้ แผนกำหนดวิธีและอัตราแต่ละส่วน การเปลี่ยนแปลงไม่มีผลย้อนหลัง'],
      ['ช่วยอะไรเมื่อย้ายเอเจนซีทั้งกลุ่ม', 'คำแนะนำเริ่มต้น ช่วยยืนยัน ตั้งค่าโค้ดและแคมเปญ อบรมการจัดการครีเอเตอร์ และอธิบายการจ่ายเงินตามสัญญาเป็นลายลักษณ์อักษร ไม่มีการรับประกันโบนัสอัตโนมัติหรือรายได้'],
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  page(
    'ja',
    'Sigo エージェンシープログラム — 報酬と支払い',
    'Sigo エージェンシープログラムに応募：紹介コード、クリエイター管理、サーバー計算のコミッション、確認済みの支払い、明確なルール。支払い前に本人確認と審査があり、収入は保証されません。',
    'Sigo を伸ばすのは、裏技ではなく本物の人。',
    'Sigo エージェンシープログラムは、成人が Sigo を見つけるのを助ける企業や個人、またはプラットフォーム上でクリエイターを代理する方を対象としています。各エージェンシーは承認済みの紹介コード、書面のコミッションプラン、共通の追跡・支払いシステムを使い、収入はサーバーで計算されてエージェンシー画面で確認できます。',
    [
      ['エージェンシーの二つのモデル', 'ユーザー獲得エージェンシーは承認済みのコードとキャンペーンで Sigo を紹介し、対象で確認済みの転換にコミッションを得ます。クリエイター管理エージェンシーは成人クリエイターを招待し、承認プランに従って対象収入を分け合います。どちらも同じ権限・本人確認・支払いの仕組みを使います。'],
      ['エージェンシーの一括移行サポート', 'チームやクリエイター名簿を Sigo に移しますか？書面契約に定めた範囲で、開始ミーティング、本人確認の補助、コードとキャンペーンの設定、クリエイター管理の研修、支払い手続きの説明という運営支援を受けられます。これは設定支援であり、現金ボーナスや収入の保証ではありません。'],
      ['確認できるコミッション', 'コミッションは承認プランと記録された取引からサーバーで計算されます。料率は国、通貨、キャンペーン、担当者、クリエイター、収入の種類で異なることがありますが、アプリに固定されたりチャットだけで合意されたりしません。台帳は追記のみで、返金・チャージバック・修正は新しい記録になります。'],
      ['本人確認、支払い、ルール', 'エージェンシーは収入や出金の前に事業と支払い先を確認します。出金申請は金額を確保し、財務が審査し、実際に送金・記録された後にだけ支払い済みになります。偽アカウント、ボット、未開示の有料登録、スパム、未成年への勧誘は禁止され、重大な違反は参加終了につながります。'],
    ],
    [
      ['Sigo エージェンシーになれるのは？', '自国で適法に運営でき、審査を完了できる企業または個人で、確認済みオーナーが少なくとも一人必要です。承認は裁量で、広告・消費者保護・制裁・不正防止の法令を守る必要があります。'],
      ['エージェンシーのコミッションはどう計算されますか？', 'エージェンシーに紐づくプランと記録された対象取引に基づきサーバーで計算します。プランが区分ごとの方法と料率を定め、変更は遡及しません。'],
      ['一括移行ではどんな支援がありますか？', '書面契約に基づく導入案内、本人確認の補助、コードとキャンペーンの設定、クリエイター管理研修、支払い手続きの説明です。自動ボーナスや収入保証は約束しません。'],
    ],
  ),

  // ---------------------------------------------------------------- Korean
  page(
    'ko',
    'Sigo 에이전시 프로그램 — 수수료와 정산',
    'Sigo 에이전시 프로그램에 지원하세요: 추천 코드, 크리에이터 관리, 서버에서 계산되는 커미션, 검증된 정산, 명확한 규칙. 지급 전 검증과 심사가 있으며 수익은 보장되지 않습니다.',
    'Sigo는 진짜 사람으로 성장합니다. 요령이 아니라.',
    'Sigo 에이전시 프로그램은 성인이 Sigo를 찾도록 돕는 기업과 개인, 또는 플랫폼에서 크리에이터를 대리하는 분들을 위한 것입니다. 모든 에이전시는 승인된 추천 코드, 서면 커미션 플랜, 동일한 추적·정산 시스템을 사용하므로 수익은 서버에서 계산되고 에이전시 화면에서 확인됩니다.',
    [
      ['에이전시를 위한 두 가지 모델', '사용자 유치 에이전시는 승인된 코드와 캠페인으로 Sigo를 홍보하고 자격을 갖춘 검증 전환에서 커미션을 받습니다. 크리에이터 관리 에이전시는 성인 크리에이터를 초대하고 승인된 플랜에 따라 자격 있는 수익을 나눕니다. 두 모델 모두 같은 권한, 인증, 정산 인프라를 이용합니다.'],
      ['에이전시 일괄 이전 지원', '팀이나 크리에이터 명단을 Sigo로 옮기시나요? 서면 계약에 정의된 범위에서 시작 미팅, 인증 지원, 코드와 캠페인 설정, 크리에이터 관리 교육, 정산 절차 설명 같은 운영 지원을 받습니다. 이는 설정 지원이며 현금 보너스나 수익 보장이 아닙니다.'],
      ['확인 가능한 커미션', '모든 커미션은 승인 플랜과 기록된 거래를 바탕으로 서버에서 계산됩니다. 요율은 국가, 통화, 캠페인, 담당자, 크리에이터, 수익 유형에 따라 달라질 수 있지만 앱에 하드코딩되거나 채팅으로만 합의되지 않습니다. 원장은 추가만 되며 환불, 차지백, 정정은 새 항목으로 표시됩니다.'],
      ['인증, 정산, 규칙', '에이전시는 수익이나 출금 전에 사업자와 정산 정보를 인증합니다. 출금 요청은 금액을 예약하고 재무팀이 검토하며 실제로 송금·기록된 뒤에만 지급 완료가 됩니다. 가짜 계정, 봇, 미공개 유료 가입, 스팸, 미성년자 대상 행위는 금지되며 중대한 위반은 참여 종료로 이어질 수 있습니다.'],
    ],
    [
      ['누가 Sigo 에이전시가 될 수 있나요?', '자국에서 합법적으로 운영하고 검증을 완료할 수 있는 기업 또는 개인이며, 최소 한 명의 검증된 소유자가 필요합니다. 승인은 재량이며 광고, 소비자 보호, 제재, 부정행위 방지 법규를 준수해야 합니다.'],
      ['에이전시 커미션은 어떻게 계산되나요?', '에이전시 플랜과 기록된 자격 거래를 기반으로 서버에서 계산됩니다. 플랜이 구간별 방식과 요율을 정하며 변경은 소급 적용되지 않습니다.'],
      ['일괄 이전 시 어떤 지원을 받나요?', '서면 계약에 따른 온보딩 안내, 인증 지원, 코드와 캠페인 설정, 크리에이터 관리 교육, 정산 절차 설명입니다. 자동 보너스나 수익 보장은 약속하지 않습니다.'],
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  page(
    'zh',
    'Sigo 代理商计划 — 佣金与结算',
    '申请 Sigo 全球代理商计划：推荐码、创作者管理、服务器计算的佣金、经过审核的结算付款以及清晰的合规规则。代理商需完成验证并遵守当地法律，收入不保证固定，严禁虚假账户与垃圾信息。',
    '用真实用户发展 Sigo，而不是靠套路。',
    'Sigo 代理商计划面向帮助成年人发现 Sigo 的企业和个人，以及在平台上代理创作者的团队。每个代理商都使用获批的推荐码、书面佣金方案和同一套可审核的追踪与结算系统，因此你的收入由服务器计算，并在代理商空间中可见。',
    [
      ['代理商的两种模式', '用户获取代理商使用获批的推荐码和推广活动宣传 Sigo，并对符合条件且经验证的转化获得佣金。创作者管理代理商邀请成年创作者，并按照获批方案分享其符合条件的收入。两种模式共用同一套权限、验证和结算基础设施。'],
      ['代理商批量迁移支持', '代理商要把团队或创作者名单迁到 Sigo 时，平台按书面代理商协议提供运营支持：启动会议、验证协助、推荐码和推广活动设置、创作者管理入门培训以及结算流程说明。这属于配置与指导支持，不是保证的现金奖励或收入承诺。'],
      ['可核对的佣金', '每笔佣金都根据获批方案和记录的交易在服务器上计算。费率可能因国家、币种、活动、代表、创作者和收入类型而不同，但绝不会写死在应用里，也不会只在聊天中约定。账本只追加记录：退款、拒付和调整会以新条目出现。'],
      ['验证、结算与规则', '代理商在获得收入或提现前必须验证企业和收款信息。提现申请会预留金额，财务团队审核，只有在实际打款并记录后才会标记为已支付。虚假账户、机器人、未披露的付费注册、垃圾信息以及针对未成年人的行为均被禁止，严重违规可能导致终止参与。'],
    ],
    [
      ['谁可以申请成为 Sigo 代理商？', '能够在所在国家合法经营并完成验证的企业或个人，且至少有一位经验证的负责人。审批具有裁量权，代理商必须遵守广告、消费者保护、制裁和反欺诈法律。'],
      ['代理商佣金如何计算？', '由服务器根据代理商佣金方案和记录的有效交易计算。方案规定各细分的方式和费率，变更不追溯适用。'],
      ['代理商整体迁移时有哪些支持？', '按书面代理商协议提供入门指导、验证协助、推荐码和活动设置、创作者管理培训以及结算流程说明。不承诺自动奖金或保证收入。'],
    ],
  ),

  // ---------------------------------------------------------------- Malay
  page(
    'ms',
    'Program Agensi Sigo — Komisen dan Pembayaran',
    'Sertai Program Agensi Sigo: kod rujukan, pengurusan pencipta, komisen dikira di pelayan, pembayaran disahkan dan peraturan pematuhan yang jelas.',
    'Kembangkan Sigo dengan orang sebenar, bukan helah.',
    'Program Agensi Sigo adalah untuk perniagaan dan individu yang membantu orang dewasa menemui Sigo atau mewakili pencipta di platform. Setiap agensi menggunakan kod rujukan yang diluluskan, pelan komisen bertulis dan sistem penjejakan serta pembayaran yang sama, jadi pendapatan anda dikira di pelayan dan boleh dilihat dalam ruang agensi.',
    [
      ['Dua model untuk agensi anda', 'Agensi pemerolehan pengguna mempromosikan Sigo dengan kod dan kempen diluluskan lalu memperoleh komisen daripada penukaran layak yang disahkan. Agensi pengurusan pencipta menjemput pencipta dewasa dan berkongsi pendapatan layak mereka mengikut pelan yang diluluskan. Kedua-dua model menggunakan infrastruktur kebenaran, pengesahan dan pembayaran yang sama.'],
      ['Sokongan apabila agensi berpindah secara pukal', 'Memindahkan pasukan atau senarai pencipta ke Sigo? Agensi mendapat pendampingan operasi seperti dalam perjanjian bertulis: mesyuarat permulaan, bantuan pengesahan, persediaan kod dan kempen, orientasi pengurusan pencipta dan penjelasan proses pembayaran. Ini sokongan persediaan, bukan bonus tunai terjamin atau janji pendapatan.'],
      ['Komisen yang boleh disemak', 'Setiap komisen dikira di pelayan daripada pelan diluluskan dan transaksi direkodkan. Kadar boleh berbeza mengikut negara, mata wang, kempen, wakil, pencipta dan jenis pendapatan, tetapi tidak pernah ditetapkan dalam aplikasi atau dipersetujui hanya dalam sembang. Lejar hanya ditambah: bayaran balik, chargeback dan pembetulan muncul sebagai catatan baharu.'],
      ['Pengesahan, pembayaran dan peraturan', 'Agensi mengesahkan perniagaan dan butiran pembayaran sebelum menjana pendapatan atau mengeluarkan wang. Permintaan pembayaran menyimpan jumlah, bahagian kewangan menyemaknya dan status dibayar hanya muncul selepas wang benar-benar dihantar dan direkodkan. Akaun palsu, bot, pendaftaran berbayar yang tidak didedahkan, spam dan menyasarkan kanak-kanak bawah umur adalah dilarang; pelanggaran serius boleh menamatkan penyertaan.'],
    ],
    [
      ['Siapa boleh menjadi agensi Sigo?', 'Perniagaan atau individu yang boleh beroperasi secara sah di negaranya dan melengkapkan pengesahan, termasuk sekurang-kurangnya seorang pemilik disahkan. Kelulusan adalah budi bicara dan agensi mesti mematuhi undang-undang pengiklanan, perlindungan pengguna, sekatan dan anti-penipuan.'],
      ['Bagaimana komisen agensi dikira?', 'Di pelayan berdasarkan pelan komisen agensi dan transaksi layak yang direkodkan. Pelan menetapkan kaedah dan kadar setiap segmen; perubahan tidak terpakai secara retroaktif.'],
      ['Apakah sokongan ketika agensi berpindah pukal?', 'Panduan onboarding, bantuan pengesahan, persediaan kod dan kempen, latihan pengurusan pencipta dan penjelasan pembayaran mengikut perjanjian bertulis. Tiada janji bonus automatik atau pendapatan terjamin.'],
    ],
  ),

  // ---------------------------------------------------------------- Persian
  page(
    'fa',
    'برنامه آژانس Sigo — کمیسیون و پرداخت',
    'به برنامه آژانس Sigo بپیوندید: کد معرف، مدیریت سازنده، کمیسیون محاسبه‌شده در سرور، پرداخت تأییدشده و قوانین شفاف. هر آژانس پیش از درآمد باید راستی‌آزمایی شود.',
    'Sigo را با آدم‌های واقعی رشد دهید، نه با ترفند.',
    'برنامه آژانس Sigo برای شرکت‌ها و افرادی است که به بزرگسالان در پیدا کردن Sigo کمک می‌کنند یا در پلتفرم نماینده سازندگان هستند. هر آژانس با کدهای معرف تأییدشده، طرح کمیسیون مکتوب و همان سیستم ثبت و پرداخت قابل بررسی کار می‌کند تا درآمد شما در سرور محاسبه و در فضای آژانس قابل مشاهده باشد.',
    [
      ['دو مدل برای آژانس شما', 'آژانس‌های جذب کاربر Sigo را با کدها و کمپین‌های تأییدشده معرفی می‌کنند و از تبدیل‌های واجد شرایط و تأییدشده کمیسیون می‌گیرند. آژانس‌های مدیریت سازنده سازندگان بزرگسال را دعوت می‌کنند و درآمد واجد شرایط آن‌ها را طبق طرح تأییدشده سهیم می‌شوند. هر دو مدل از زیرساخت مجوز، راستی‌آزمایی و پرداخت یکسان استفاده می‌کنند.'],
      ['پشتیبانی هنگام انتقال گروهی آژانس', 'تیم یا فهرست سازندگان را به Sigo منتقل می‌کنید؟ آژانس طبق قرارداد مکتوب پشتیبانی عملیاتی می‌گیرد: جلسه شروع، کمک در راستی‌آزمایی، راه‌اندازی کد و کمپین، آموزش مدیریت سازنده و توضیح روند پرداخت. این پشتیبانی راه‌اندازی است، نه پاداش نقدی تضمینی یا وعده درآمد.'],
      ['کمیسیون قابل بررسی', 'هر کمیسیون از طرح تأییدشده و تراکنش‌های ثبت‌شده در سرور محاسبه می‌شود. نرخ‌ها می‌توانند بر اساس کشور، ارز، کمپین، نماینده، سازنده و نوع درآمد متفاوت باشند، اما هرگز در برنامه ثابت یا فقط در چت توافق نمی‌شوند. دفتر فقط افزودنی است: بازپرداخت، برگشت و اصلاحات ردیف‌های جدید می‌سازند.'],
      ['راستی‌آزمایی، پرداخت و قوانین', 'آژانس پیش از درآمد یا برداشت کسب‌وکار و اطلاعات پرداخت را تأیید می‌کند. درخواست پرداخت مبلغ را رزرو می‌کند، بخش مالی بررسی می‌کند و وضعیت پرداخت‌شده فقط پس از ارسال و ثبت واقعی ظاهر می‌شود. حساب جعلی، ربات، ثبت‌نام پولی افشا نشده، اسپم و هدف‌گیری افراد زیر سن قانونی ممنوع است و تخلف جدی می‌تواند به پایان مشارکت منجر شود.'],
    ],
    [
      ['چه کسی می‌تواند آژانس Sigo شود؟', 'شرکت یا فردی که بتواند به‌طور قانونی در کشورش فعالیت کند و راستی‌آزمایی را کامل کند، با حداقل یک مالک تأییدشده. تأیید آژانس اختیاری است و آژانس باید قوانین تبلیغات، حمایت از مصرف‌کننده، تحریم و ضد تقلب را رعایت کند.'],
      ['کمیسیون آژانس چگونه محاسبه می‌شود؟', 'در سرور بر اساس طرح کمیسیون آژانس و تراکنش‌های واجد شرایط ثبت‌شده. طرح روش و نرخ هر بخش را تعیین می‌کند و تغییرات عطف به ماسبق نمی‌شوند.'],
      ['در انتقال گروهی چه پشتیبانی وجود دارد؟', 'راهنمایی شروع، کمک در راستی‌آزمایی، راه‌اندازی کد و کمپین، آموزش مدیریت سازنده و توضیح پرداخت طبق قرارداد مکتوب. پاداش خودکار یا درآمد تضمینی وعده داده نمی‌شود.'],
    ],
  ),
];
