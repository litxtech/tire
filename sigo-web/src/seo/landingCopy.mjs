/**
 * sigochat.com "/sigo/*" açılış sayfası metinleri.
 *
 * Kaynak: app/src/i18n (en, tr ve 15 dil dosyası). Davet sayfası ile
 * uygulama birebir aynı dili ve aynı cümleleri gösterir.
 *
 * Bu dosya `scripts/build-landing-copy.mjs` tarafından üretilir; elle
 * düzenlemeyin, önce uygulama sözlüğünü güncelleyip betiği çalıştırın.
 *
 * Kampanya değerleri (gün / onay saati / tutarlar) canlı referral_campaigns
 * satırıyla eşleşmelidir: expiration_days=30, reward_hold_hours=72,
 * min_purchase_minor=499, min_sale_minor=199.
 */

export const LANDING_CAMPAIGN = {"days":30,"hours":72,"amount":"$4.99","amount2":"$1.99"};

export const RTL_LANGUAGES = new Set(['ar', 'fa']);

export const LANDING_COPY = {
  en: {
    "inviteTitle": "You're invited to Sigo",
    "inviteBody": "Your friend invited you to Sigo. Join with a new account using the code below; as you complete the stages, rewards are added to the inviter's withdrawable earnings balance.",
    "howTitle": "What you need to do",
    "stepTitles": [
      "First package purchase",
      "Package sale in a call"
    ],
    "stepDescs": [
      "When they buy their first coin package of $4.99 or more.",
      "When they sell a coin package of $4.99 or more in a video call."
    ],
    "rulesTitle": "Good to know",
    "rules": [
      "Invites are for new accounts only; existing accounts cannot use an invite code.",
      "You must verify a phone or email, pass the 18+ age check and complete your profile.",
      "Your friend earns rewards when you buy your first coin package of $4.99 or more, and when you sell a package of $1.99 or more in a video call.",
      "Rewards wait 72 hours for approval before they are added to your friend's balance.",
      "If the purchase or sale is refunded, the reward is cancelled.",
      "The invite must be completed within 30 days; expired invites earn no reward.",
      "Invites from the same device and using your own invite code are invalid.",
      "Rewards for invites under security review may be held until the review is complete.",
      "Rewards are added to the inviter's withdrawable earnings balance in USD; standard withdrawal rules and periods apply."
    ],
    "note": "The invite is valid for 30 days. Rewards are credited only to the inviter's withdrawable earnings balance.",
    "codeLabel": "Your invite code",
    "copy": "Copy code",
    "copied": "Copied",
    "copyHint": "You can also copy the code and enter it manually when you sign up.",
    "openTitle": "Open this in the Sigo app",
    "openApp": "Open in app",
    "openHint": "If Sigo is installed, the app opens automatically. If it doesn't open, tap the button below.",
    "desktopHint": "Open this link on the phone where Sigo is installed, or download the app below.",
    "noApp": "Don't have Sigo yet? Download it:",
    "appStore": "Download on the App Store",
    "googlePlay": "Get it on Google Play",
    "invalidCode": "This link does not contain a valid invite code."
  },
  tr: {
    "inviteTitle": "Sigo’ya davet edildin",
    "inviteBody": "Arkadaşın seni Sigo’ya davet etti. Aşağıdaki kodu kullanarak yeni bir hesapla katıl; aşamaları tamamladıkça ödüller davet edenin çekilebilir kazanç bakiyesine eklenir.",
    "howTitle": "Ne yapmalısın?",
    "stepTitles": [
      "İlk paket alımı",
      "Görüşmede paket satışı"
    ],
    "stepDescs": [
      "İlk coin paketini $4.99 ve üzeri satın aldığında.",
      "Görüntülü görüşmede $4.99 ve üzeri coin paketi sattığında."
    ],
    "rulesTitle": "Bilmen gerekenler",
    "rules": [
      "Davet yalnızca yeni hesaplar içindir; mevcut hesaplar davet kodunu kullanamaz.",
      "Telefon veya e-posta doğrulaman, 18 yaş kontrolünden geçmen ve profilini tamamlaman gerekir.",
      "İlk coin paketini $4.99 ve üzeri aldığında ya da görüntülü görüşmede $1.99 ve üzeri paket sattığında arkadaşın ödül kazanır.",
      "Ödüller onay için 72 saat bekletildikten sonra arkadaşının bakiyesine eklenir.",
      "Satın alma ya da satış iade edilirse ödül iptal edilir.",
      "Davet 30 gün içinde tamamlanmalı; süresi dolan davetlerde ödül verilmez.",
      "Aynı cihazdan yapılan davetler ve kendi davet kodunu kullanmak geçersiz sayılır.",
      "Güvenlik incelemesine alınan davetlerde ödül, inceleme tamamlanana kadar bekletilebilir.",
      "Ödüller davet edenin çekilebilir kazanç bakiyesine USD olarak eklenir; çekim için geçerli kural ve süreler uygulanır."
    ],
    "note": "Davet 30 gün boyunca geçerli. Ödüller yalnızca davet eden hesabın çekilebilir kazanç bakiyesine eklenir.",
    "codeLabel": "Davet kodun",
    "copy": "Kodu kopyala",
    "copied": "Kopyalandı",
    "copyHint": "Kodu kopyalayıp kayıt olurken elle de girebilirsin.",
    "openTitle": "Sigo’yu uygulamada aç",
    "openApp": "Uygulamada aç",
    "openHint": "Sigo yüklüyse uygulama otomatik açılır. Açılmazsa aşağıdaki butona dokun.",
    "desktopHint": "Bu bağlantıyı Sigo yüklü telefonunda aç ya da aşağıdan uygulamayı indir.",
    "noApp": "Sigo yüklü değil mi? Hemen indir:",
    "appStore": "App Store'dan indir",
    "googlePlay": "Google Play'den indir",
    "invalidCode": "Bu bağlantıda geçerli bir davet kodu yok."
  },
  de: {
    "inviteTitle": "Du bist zu Sigo eingeladen",
    "inviteBody": "Dein Freund hat dich zu Sigo eingeladen. Tritt mit einem neuen Konto und dem Code unten bei; während du die Schritte abschließt, werden Belohnungen dem auszahlbaren Einkommensguthaben des Einladenden gutgeschrieben.",
    "howTitle": "Das musst du tun",
    "stepTitles": [
      "Erster Paketkauf",
      "Paketverkauf im Anruf"
    ],
    "stepDescs": [
      "Wenn er sein erstes Münzpaket ab $4.99 kauft.",
      "Wenn er in einem Videoanruf ein Münzpaket ab $4.99 verkauft."
    ],
    "rulesTitle": "Gut zu wissen",
    "rules": [
      "Einladungen gelten nur für neue Konten; bestehende Konten können keinen Einladungscode nutzen.",
      "Du musst eine Telefonnummer oder E-Mail-Adresse verifizieren, die Altersprüfung ab 18 bestehen und dein Profil vervollständigen.",
      "Dein Freund verdient Belohnungen, wenn du dein erstes Münzpaket ab $4.99 kaufst und wenn du in einem Videoanruf ein Paket ab $1.99 verkaufst.",
      "Belohnungen warten 72 Stunden auf die Freigabe, bevor sie dem Guthaben deines Freundes gutgeschrieben werden.",
      "Wird der Kauf oder Verkauf erstattet, wird die Belohnung storniert.",
      "Die Einladung muss innerhalb von 30 Tagen abgeschlossen werden; abgelaufene Einladungen bringen keine Belohnung.",
      "Einladungen vom selben Gerät oder mit deinem eigenen Einladungscode sind ungültig.",
      "Belohnungen für Einladungen, die sich in einer Sicherheitsprüfung befinden, können bis zum Abschluss der Prüfung zurückgehalten werden.",
      "Belohnungen werden dem auszahlbaren Einkommensguthaben des Einladenden in USD gutgeschrieben; es gelten die üblichen Auszahlungsregeln und -fristen."
    ],
    "note": "Die Einladung ist 30 Tage gültig. Belohnungen werden nur dem auszahlbaren Einkommensguthaben des Einladenden gutgeschrieben.",
    "codeLabel": "Dein Einladungscode",
    "copy": "Code kopieren",
    "copied": "Kopiert",
    "copyHint": "Du kannst den Code auch kopieren und bei der Registrierung manuell eingeben.",
    "openTitle": "Öffne dies in der Sigo-App",
    "openApp": "In der App öffnen",
    "openHint": "Wenn Sigo installiert ist, öffnet sich die App automatisch. Falls nicht, tippe auf die Schaltfläche unten.",
    "desktopHint": "Öffne diesen Link auf dem Smartphone mit installiertem Sigo oder lade die App unten herunter.",
    "noApp": "Noch kein Sigo? Lade die App herunter:",
    "appStore": "Im App Store laden",
    "googlePlay": "Bei Google Play erhältlich",
    "invalidCode": "Dieser Link enthält keinen gültigen Einladungscode."
  },
  ar: {
    "inviteTitle": "تمت دعوتك إلى Sigo",
    "inviteBody": "دعاك صديقك إلى Sigo. انضم بحساب جديد باستخدام الرمز أدناه؛ وعند إكمالك المراحل تُضاف المكافآت إلى رصيد أرباح الداعي القابل للسحب.",
    "howTitle": "ما عليك فعله",
    "stepTitles": [
      "أول شراء باقة",
      "بيع باقة في مكالمة"
    ],
    "stepDescs": [
      "عند شرائه أول باقة عملات بقيمة $4.99 أو أكثر.",
      "عند بيعه باقة عملات بقيمة $4.99 أو أكثر في مكالمة فيديو."
    ],
    "rulesTitle": "معلومات مهمة",
    "rules": [
      "الدعوات مخصصة للحسابات الجديدة فقط؛ لا يمكن للحسابات الحالية استخدام رمز الدعوة.",
      "يجب عليك التحقق من رقم الهاتف أو البريد الإلكتروني، واجتياز فحص العمر 18+، وإكمال ملفك الشخصي.",
      "يكسب صديقك مكافآت عندما تشتري أول باقة عملات بقيمة $4.99 أو أكثر، وعندما تبيع باقة بقيمة $1.99 أو أكثر في مكالمة فيديو.",
      "تنتظر المكافآت 72 ساعة للموافقة قبل إضافتها إلى رصيد صديقك.",
      "إذا تم استرداد الشراء أو البيع تُلغى المكافأة.",
      "يجب إكمال الدعوة خلال 30 يوم؛ الدعوات المنتهية لا تمنح أي مكافأة.",
      "الدعوات الصادرة من الجهاز نفسه أو باستخدام رمز الدعوة الخاص بك غير صالحة.",
      "قد تُحتجز مكافآت الدعوات الخاضعة للمراجعة الأمنية حتى اكتمال المراجعة.",
      "تُضاف المكافآت إلى رصيد أرباح الداعي القابل للسحب بالدولار الأمريكي؛ وتُطبَّق قواعد ومدد السحب المعتادة."
    ],
    "note": "الدعوة صالحة لمدة 30 يومًا. تُضاف المكافآت فقط إلى رصيد الأرباح القابل للسحب الخاص بالداعي.",
    "codeLabel": "رمز الدعوة الخاص بك",
    "copy": "نسخ الرمز",
    "copied": "تم النسخ",
    "copyHint": "يمكنك أيضًا نسخ الرمز وإدخاله يدويًا عند التسجيل.",
    "openTitle": "افتح هذا في تطبيق Sigo",
    "openApp": "افتح في التطبيق",
    "openHint": "إذا كان Sigo مثبتًا، سيُفتح التطبيق تلقائيًا. إن لم يُفتح، اضغط على الزر أدناه.",
    "desktopHint": "افتح هذا الرابط على الهاتف المثبّت عليه Sigo، أو نزّل التطبيق أدناه.",
    "noApp": "ليس لديك Sigo بعد؟ نزّله الآن:",
    "appStore": "نزّل التطبيق من App Store",
    "googlePlay": "احصل عليه من Google Play",
    "invalidCode": "هذا الرابط لا يحتوي على رمز دعوة صالح."
  },
  es: {
    "inviteTitle": "Te invitaron a Sigo",
    "inviteBody": "Tu amigo te invitó a Sigo. Únete con una cuenta nueva usando el código de abajo; a medida que completes las etapas, las recompensas se añaden al saldo de ganancias retirable de quien te invitó.",
    "howTitle": "Qué debes hacer",
    "stepTitles": [
      "Primera compra de paquete",
      "Venta de paquete en llamada"
    ],
    "stepDescs": [
      "Cuando compra su primer paquete de monedas de $4.99 o más.",
      "Cuando vende un paquete de monedas de $4.99 o más en una videollamada."
    ],
    "rulesTitle": "Conviene saber",
    "rules": [
      "Las invitaciones son solo para cuentas nuevas; las cuentas existentes no pueden usar un código de invitación.",
      "Debes verificar un teléfono o correo, superar la comprobación de edad 18+ y completar tu perfil.",
      "Tu amigo gana recompensas cuando compras tu primer paquete de monedas de $4.99 o más y cuando vendes un paquete de $1.99 o más en una videollamada.",
      "Las recompensas esperan 72 horas de aprobación antes de añadirse al saldo de tu amigo.",
      "Si se reembolsa la compra o la venta, la recompensa se cancela.",
      "La invitación debe completarse en 30 días; las invitaciones caducadas no dan recompensa.",
      "Las invitaciones desde el mismo dispositivo y con tu propio código de invitación no son válidas.",
      "Las recompensas de invitaciones en revisión de seguridad pueden retenerse hasta que finalice la revisión.",
      "Las recompensas se añaden al saldo de ganancias retirable de quien invita en USD; se aplican las reglas y plazos de retiro habituales."
    ],
    "note": "La invitación es válida durante 30 días. Las recompensas se abonan solo al saldo de ganancias retirable de quien invita.",
    "codeLabel": "Tu código de invitación",
    "copy": "Copiar código",
    "copied": "Copiado",
    "copyHint": "También puedes copiar el código e introducirlo manualmente al registrarte.",
    "openTitle": "Abre esto en la app de Sigo",
    "openApp": "Abrir la app",
    "openHint": "Si Sigo está instalada, la app se abre automáticamente. Si no se abre, toca el botón de abajo.",
    "desktopHint": "Abre este enlace en el teléfono donde tengas Sigo instalado o descarga la app abajo.",
    "noApp": "¿Aún no tienes Sigo? Descárgala:",
    "appStore": "Descargar en App Store",
    "googlePlay": "Consíguelo en Google Play",
    "invalidCode": "Este enlace no contiene un código de invitación válido."
  },
  fa: {
    "inviteTitle": "شما به Sigo دعوت شده‌اید",
    "inviteBody": "دوستتان شما را به Sigo دعوت کرد. با یک حساب جدید و کد زیر بپیوندید؛ با تکمیل مراحل، پاداش‌ها به موجودی درآمد قابل برداشت دعوت‌کننده اضافه می‌شود.",
    "howTitle": "چه کاری باید انجام دهید",
    "stepTitles": [
      "اولین خرید بسته",
      "فروش بسته در تماس"
    ],
    "stepDescs": [
      "وقتی اولین بسته سکه‌اش را به ارزش $4.99 یا بیشتر می‌خرد.",
      "وقتی در یک تماس تصویری بسته سکه‌ای به ارزش $4.99 یا بیشتر می‌فروشد."
    ],
    "rulesTitle": "نکات مهم",
    "rules": [
      "دعوت‌ها فقط برای حساب‌های جدید است؛ حساب‌های موجود نمی‌توانند از کد دعوت استفاده کنند.",
      "باید شماره تلفن یا ایمیل خود را تأیید کنید، بررسی سن ۱۸+ را بگذرانید و پروفایلتان را تکمیل کنید.",
      "دوست شما وقتی پاداش می‌گیرد که شما اولین بسته سکه‌تان را به ارزش $4.99 یا بیشتر بخرید یا بسته‌ای به ارزش $1.99 یا بیشتر در تماس تصویری بفروشید.",
      "پاداش‌ها پیش از اضافه‌شدن به موجودی دوستتان 72 ساعت در انتظار تأیید می‌مانند.",
      "اگر خرید یا فروش بازپرداخت شود، پاداش لغو می‌شود.",
      "دعوت باید ظرف 30 روز تکمیل شود؛ دعوت‌های منقضی‌شده پاداشی ندارند.",
      "دعوت‌های ارسال‌شده از یک دستگاه و استفاده از کد دعوت خودتان نامعتبر است.",
      "پاداش دعوت‌هایی که تحت بررسی امنیتی هستند ممکن است تا پایان بررسی نگه داشته شود.",
      "پاداش‌ها به‌صورت دلار آمریکا به موجودی درآمد قابل برداشت دعوت‌کننده اضافه می‌شود؛ قوانین و مهلت‌های معمول برداشت اعمال می‌شود."
    ],
    "note": "دعوت به مدت 30 روز معتبر است. پاداش‌ها فقط به موجودی درآمد قابل برداشت دعوت‌کننده اضافه می‌شود.",
    "codeLabel": "کد دعوت شما",
    "copy": "کپی کد",
    "copied": "کپی شد",
    "copyHint": "می‌توانید کد را کپی کنید و هنگام ثبت‌نام به‌صورت دستی وارد کنید.",
    "openTitle": "این را در اپلیکیشن Sigo باز کنید",
    "openApp": "باز کردن در برنامه",
    "openHint": "اگر Sigo نصب است، برنامه به‌طور خودکار باز می‌شود. اگر باز نشد، دکمه زیر را لمس کنید.",
    "desktopHint": "این لینک را در گوشی‌ای که Sigo روی آن نصب است باز کنید یا برنامه را از پایین دانلود کنید.",
    "noApp": "هنوز Sigo ندارید؟ همین حالا دانلود کنید:",
    "appStore": "از App Store دانلود کنید",
    "googlePlay": "از Google Play دریافت کنید",
    "invalidCode": "این لینک حاوی کد دعوت معتبری نیست."
  },
  fil: {
    "inviteTitle": "Inimbitahan ka sa Sigo",
    "inviteBody": "Inimbitahan ka ng kaibigan mo sa Sigo. Sumali gamit ang bagong account at ang code sa ibaba; habang kinukumpleto mo ang mga yugto, idinadagdag ang mga gantimpala sa madadala na balanse ng kita ng nag-imbita.",
    "howTitle": "Ang kailangan mong gawin",
    "stepTitles": [
      "Unang pagbili ng package",
      "Pagbenta ng package sa call"
    ],
    "stepDescs": [
      "Kapag bumili siya ng unang coin package na $4.99 o higit pa.",
      "Kapag nagbenta siya ng coin package na $4.99 o higit pa sa video call."
    ],
    "rulesTitle": "Mabuting malaman",
    "rules": [
      "Para sa mga bagong account lang ang mga imbitasyon; hindi magagamit ng mga existing account ang invite code.",
      "Kailangang mag-verify ka ng phone o email, pumasa sa 18+ age check at kumpletuhin ang iyong profile.",
      "Kumikita ang kaibigan mo ng reward kapag bumili ka ng unang coin package na $4.99 o higit pa, at kapag nagbenta ka ng package na $1.99 o higit pa sa video call.",
      "Naghihintay ng 72 oras na aprubado ang mga reward bago idagdag sa balance ng kaibigan mo.",
      "Kapag na-refund ang bili o benta, kanselado ang reward.",
      "Kailangang makumpleto ang imbitasyon sa loob ng 30 araw; walang reward ang mga nag-expire na imbitasyon.",
      "Hindi valid ang mga invite mula sa parehong device at gamit ang sarili mong invite code.",
      "Maaaring i-hold ang reward para sa mga invite na nasa security review hanggang matapos ang review.",
      "Idinadagdag ang mga gantimpala sa madadala na balanse ng kita ng nag-imbita sa USD; nalalapat ang karaniwang mga tuntunin at panahon ng pag-withdraw."
    ],
    "note": "Valid ang imbitasyon sa loob ng 30 araw. Ang mga gantimpala ay idinadagdag lamang sa madadala na balanse ng kita ng nag-imbita.",
    "codeLabel": "Ang iyong invite code",
    "copy": "Kopyahin ang code",
    "copied": "Nakopya",
    "copyHint": "Puwede mo ring kopyahin ang code at manu-manong ilagay kapag nag-sign up.",
    "openTitle": "Buksan ito sa Sigo app",
    "openApp": "Buksan sa app",
    "openHint": "Kung naka-install ang Sigo, automatic na bubukas ang app. Kung hindi bumukas, i-tap ang button sa ibaba.",
    "desktopHint": "Buksan ang link na ito sa phone na may naka-install na Sigo, o i-download ang app sa ibaba.",
    "noApp": "Wala ka pang Sigo? I-download ito:",
    "appStore": "I-download sa App Store",
    "googlePlay": "Kunin sa Google Play",
    "invalidCode": "Walang valid na invite code ang link na ito."
  },
  fr: {
    "inviteTitle": "Vous êtes invité sur Sigo",
    "inviteBody": "Votre ami vous a invité sur Sigo. Rejoignez avec un nouveau compte en utilisant le code ci-dessous ; au fur et à mesure que vous complétez les étapes, les récompenses sont ajoutées au solde de gains retirable de votre ami.",
    "howTitle": "Ce que vous devez faire",
    "stepTitles": [
      "Premier achat de forfait",
      "Vente de forfait en appel"
    ],
    "stepDescs": [
      "Lorsqu'il achète son premier forfait de pièces de $4.99 ou plus.",
      "Lorsqu'il vend un forfait de pièces de $4.99 ou plus en appel vidéo."
    ],
    "rulesTitle": "Bon à savoir",
    "rules": [
      "Les invitations sont réservées aux nouveaux comptes ; les comptes existants ne peuvent pas utiliser de code d'invitation.",
      "Vous devez vérifier un numéro de téléphone ou une adresse e-mail, passer la vérification d'âge 18+ et compléter votre profil.",
      "Ton ami gagne des récompenses quand tu achètes ton premier forfait de pièces de $4.99 ou plus, et quand tu vends un forfait de $1.99 ou plus en appel vidéo.",
      "Les récompenses attendent 72 heures de validation avant d'être ajoutées au solde de ton ami.",
      "Si l'achat ou la vente est remboursé, la récompense est annulée.",
      "L'invitation doit être complétée dans un délai de 30 jours ; les invitations expirées ne rapportent aucune récompense.",
      "Les invitations provenant du même appareil et l'utilisation de votre propre code d'invitation sont invalides.",
      "Les récompenses des invitations en cours d'examen de sécurité peuvent être retenues jusqu'à la fin de l'examen.",
      "Les récompenses sont ajoutées au solde de gains retirable de l'inviteur en USD ; les règles et délais de retrait habituels s'appliquent."
    ],
    "note": "L’invitation est valable 30 jours. Les récompenses sont créditées uniquement sur le solde de gains retirable de l’inviteur.",
    "codeLabel": "Votre code d'invitation",
    "copy": "Copier le code",
    "copied": "Copié",
    "copyHint": "Vous pouvez aussi copier le code et le saisir manuellement lors de l'inscription.",
    "openTitle": "Ouvrez ce lien dans l'application Sigo",
    "openApp": "Ouvrir l'application",
    "openHint": "Si Sigo est installée, l'application s'ouvre automatiquement. Sinon, touchez le bouton ci-dessous.",
    "desktopHint": "Ouvrez ce lien sur le téléphone où Sigo est installée, ou téléchargez l'application ci-dessous.",
    "noApp": "Vous n'avez pas encore Sigo ? Téléchargez-la :",
    "appStore": "Télécharger sur l'App Store",
    "googlePlay": "Obtenir sur Google Play",
    "invalidCode": "Ce lien ne contient pas de code d'invitation valide."
  },
  hi: {
    "inviteTitle": "आपको Sigo पर आमंत्रित किया गया है",
    "inviteBody": "आपके दोस्त ने आपको Sigo पर आमंत्रित किया है। नीचे दिए कोड के साथ नए अकाउंट से जुड़ें; चरण पूरे करने पर इनाम आमंत्रण देने वाले के निकासी-योग्य कमाई बैलेंस में जुड़ते हैं।",
    "howTitle": "आपको क्या करना है",
    "stepTitles": [
      "पहली पैकेज खरीद",
      "कॉल में पैकेज बिक्री"
    ],
    "stepDescs": [
      "जब वह पहली बार $4.99 या अधिक का कॉइन पैकेज खरीदता है।",
      "जब वह वीडियो कॉल में $4.99 या अधिक का कॉइन पैकेज बेचता है।"
    ],
    "rulesTitle": "जानने योग्य बातें",
    "rules": [
      "आमंत्रण केवल नए अकाउंट के लिए हैं; मौजूदा अकाउंट इनवाइट कोड का उपयोग नहीं कर सकते।",
      "आपको फ़ोन या ईमेल वेरिफ़ाई करना, 18+ आयु जाँच पास करना और अपनी प्रोफ़ाइल पूरी करनी होगी।",
      "आपके मित्र को इनाम तब मिलता है जब आप पहली बार $4.99 या अधिक का कॉइन पैकेज खरीदते हैं, और जब आप वीडियो कॉल में $1.99 या अधिक का पैकेज बेचते हैं।",
      "इनाम आपके मित्र के बैलेंस में जुड़ने से पहले 72 घंटे मंज़ूरी का इंतज़ार करते हैं।",
      "खरीद या बिक्री रिफंड होने पर इनाम रद्द हो जाता है।",
      "आमंत्रण 30 दिनों के भीतर पूरा होना चाहिए; समय-सीमा बीतने पर कोई रिवॉर्ड नहीं मिलेगा।",
      "एक ही डिवाइस से किए गए आमंत्रण और अपने ही इनवाइट कोड का उपयोग अमान्य है।",
      "सुरक्षा समीक्षा के तहत आमंत्रणों के रिवॉर्ड समीक्षा पूरी होने तक रोके जा सकते हैं।",
      "इनाम USD में आमंत्रण देने वाले के निकासी-योग्य कमाई बैलेंस में जोड़े जाते हैं; सामान्य निकासी नियम और अवधि लागू होती है।"
    ],
    "note": "आमंत्रण 30 दिनों तक मान्य है। इनाम केवल आमंत्रण देने वाले के निकासी-योग्य कमाई बैलेंस में जोड़े जाते हैं।",
    "codeLabel": "आपका इनवाइट कोड",
    "copy": "कोड कॉपी करें",
    "copied": "कॉपी हो गया",
    "copyHint": "आप कोड कॉपी करके साइन अप करते समय इसे खुद भी डाल सकते हैं।",
    "openTitle": "इसे Sigo ऐप में खोलें",
    "openApp": "ऐप में खोलें",
    "openHint": "अगर Sigo इंस्टॉल है तो ऐप अपने-आप खुल जाएगा। न खुले तो नीचे दिए बटन पर टैप करें।",
    "desktopHint": "यह लिंक उस फ़ोन पर खोलें जिसमें Sigo इंस्टॉल है, या नीचे से ऐप डाउनलोड करें।",
    "noApp": "Sigo नहीं है? अभी डाउनलोड करें:",
    "appStore": "App Store से डाउनलोड करें",
    "googlePlay": "Google Play से पाएं",
    "invalidCode": "इस लिंक में कोई मान्य इनवाइट कोड नहीं है।"
  },
  id: {
    "inviteTitle": "Kamu diundang ke Sigo",
    "inviteBody": "Temanmu mengundangmu ke Sigo. Bergabunglah dengan akun baru memakai kode di bawah; saat kamu menyelesaikan tahapan, hadiah ditambahkan ke saldo penghasilan yang dapat ditarik milik pengundang.",
    "howTitle": "Yang perlu kamu lakukan",
    "stepTitles": [
      "Pembelian paket pertama",
      "Penjualan paket saat panggilan"
    ],
    "stepDescs": [
      "Saat dia membeli paket koin pertamanya senilai $4.99 atau lebih.",
      "Saat dia menjual paket koin senilai $4.99 atau lebih dalam panggilan video."
    ],
    "rulesTitle": "Perlu diketahui",
    "rules": [
      "Undangan hanya untuk akun baru; akun yang sudah ada tidak bisa memakai kode undangan.",
      "Kamu harus memverifikasi nomor telepon atau email, lolos cek usia 18+, dan melengkapi profilmu.",
      "Temanmu mendapat hadiah saat kamu membeli paket koin pertama senilai $4.99 atau lebih, dan saat kamu menjual paket senilai $1.99 atau lebih dalam panggilan video.",
      "Hadiah menunggu 72 jam untuk persetujuan sebelum ditambahkan ke saldo temanmu.",
      "Jika pembelian atau penjualan di-refund, hadiah dibatalkan.",
      "Undangan harus diselesaikan dalam 30 hari; undangan yang kedaluwarsa tidak mendapat hadiah.",
      "Undangan dari perangkat yang sama dan memakai kode undanganmu sendiri tidak berlaku.",
      "Hadiah untuk undangan yang sedang ditinjau keamanannya bisa ditahan sampai peninjauan selesai.",
      "Hadiah ditambahkan ke saldo penghasilan yang dapat ditarik milik pengundang dalam USD; aturan dan jangka waktu penarikan biasa berlaku."
    ],
    "note": "Undangan berlaku selama 30 hari. Hadiah hanya dikreditkan ke saldo penghasilan yang dapat ditarik milik pengundang.",
    "codeLabel": "Kode undanganmu",
    "copy": "Salin kode",
    "copied": "Tersalin",
    "copyHint": "Kamu juga bisa menyalin kode dan memasukkannya secara manual saat mendaftar.",
    "openTitle": "Buka ini di aplikasi Sigo",
    "openApp": "Buka di aplikasi",
    "openHint": "Jika Sigo sudah terpasang, aplikasi akan terbuka otomatis. Jika tidak terbuka, ketuk tombol di bawah.",
    "desktopHint": "Buka tautan ini di ponsel yang terpasang Sigo, atau unduh aplikasinya di bawah.",
    "noApp": "Belum punya Sigo? Unduh sekarang:",
    "appStore": "Unduh di App Store",
    "googlePlay": "Dapatkan di Google Play",
    "invalidCode": "Tautan ini tidak berisi kode undangan yang valid."
  },
  ja: {
    "inviteTitle": "Sigo に招待されました",
    "inviteBody": "友達があなたを Sigo に招待しました。下のコードを使って新規アカウントで参加しましょう。ステージを完了すると、報酬は招待した人の出金可能な収益残高に追加されます。",
    "howTitle": "やること",
    "stepTitles": [
      "初回パッケージ購入",
      "通話でのパッケージ販売"
    ],
    "stepDescs": [
      "初めて$4.99以上のコインパッケージを購入したとき。",
      "ビデオ通話で$4.99以上のコインパッケージを販売したとき。"
    ],
    "rulesTitle": "ご注意",
    "rules": [
      "招待は新規アカウントのみ対象です。既存アカウントでは招待コードを利用できません。",
      "電話番号またはメールの認証、18歳以上の年齢確認、プロフィールの完了が必要です。",
      "あなたが初めて$4.99以上のコインパッケージを購入したとき、またはビデオ通話で$1.99以上のパッケージを販売したとき、友だちに報酬が付与されます。",
      "報酬は72時間の承認期間後に友だちの残高に追加されます。",
      "購入または販売が返金された場合、報酬はキャンセルされます。",
      "招待は 30 日以内に完了する必要があります。期限切れの招待には報酬が付与されません。",
      "同一端末からの招待や、ご自身の招待コードの使用は無効です。",
      "セキュリティ審査中の招待の報酬は、審査完了まで保留される場合があります。",
      "報酬は米ドル（USD）で招待した人の出金可能な収益残高に追加されます。通常の出金ルールと期間が適用されます。"
    ],
    "note": "招待は 30 日間有効です。報酬は招待した人の出金可能な収益残高にのみ追加されます。",
    "codeLabel": "あなたの招待コード",
    "copy": "コードをコピー",
    "copied": "コピーしました",
    "copyHint": "コードをコピーして、登録時に手動で入力することもできます。",
    "openTitle": "Sigo アプリで開く",
    "openApp": "アプリで開く",
    "openHint": "Sigo がインストールされている場合、アプリは自動的に開きます。開かない場合は下のボタンをタップしてください。",
    "desktopHint": "Sigo がインストールされたスマートフォンでこのリンクを開くか、下からアプリをダウンロードしてください。",
    "noApp": "Sigo はまだお持ちでないですか？ダウンロード：",
    "appStore": "App Store からダウンロード",
    "googlePlay": "Google Play で入手",
    "invalidCode": "このリンクには有効な招待コードが含まれていません。"
  },
  ko: {
    "inviteTitle": "Sigo에 초대되었습니다",
    "inviteBody": "친구가 당신을 Sigo에 초대했습니다. 아래 코드로 새 계정으로 가입하세요. 단계를 완료하면 보상이 초대한 사람의 출금 가능한 수익 잔액에 추가됩니다.",
    "howTitle": "해야 할 일",
    "stepTitles": [
      "첫 패키지 구매",
      "통화 중 패키지 판매"
    ],
    "stepDescs": [
      "처음으로 $4.99 이상의 코인 패키지를 구매했을 때.",
      "영상 통화에서 $4.99 이상의 코인 패키지를 판매했을 때."
    ],
    "rulesTitle": "알아두세요",
    "rules": [
      "초대는 신규 계정 전용이며, 기존 계정은 초대 코드를 사용할 수 없습니다.",
      "휴대폰 또는 이메일 인증, 18세 이상 확인, 프로필 작성을 완료해야 합니다.",
      "내가 처음으로 $4.99 이상의 코인 패키지를 구매하거나 영상 통화에서 $1.99 이상의 패키지를 판매하면 친구가 보상을 받습니다.",
      "보상은 72시간 승인 대기 후 친구의 잔액에 추가됩니다.",
      "구매 또는 판매가 환불되면 보상은 취소됩니다.",
      "초대는 30일 이내에 완료해야 하며, 만료된 초대는 보상을 받을 수 없습니다.",
      "동일 기기에서의 초대 및 본인의 초대 코드 사용은 무효입니다.",
      "보안 검토 중인 초대의 보상은 검토가 완료될 때까지 보류될 수 있습니다.",
      "보상은 USD로 초대한 사람의 출금 가능한 수익 잔액에 추가되며, 일반 출금 규칙과 기간이 적용됩니다."
    ],
    "note": "초대는 30일 동안 유효합니다. 보상은 초대한 사람의 출금 가능한 수익 잔액에만 적립됩니다.",
    "codeLabel": "내 초대 코드",
    "copy": "코드 복사",
    "copied": "복사됨",
    "copyHint": "코드를 복사해 가입할 때 직접 입력할 수도 있습니다.",
    "openTitle": "Sigo 앱에서 열기",
    "openApp": "앱에서 열기",
    "openHint": "Sigo가 설치되어 있으면 앱이 자동으로 열립니다. 열리지 않으면 아래 버튼을 탭하세요.",
    "desktopHint": "Sigo가 설치된 휴대폰에서 이 링크를 열거나, 아래에서 앱을 다운로드하세요.",
    "noApp": "아직 Sigo가 없나요? 다운로드하세요:",
    "appStore": "App Store에서 다운로드",
    "googlePlay": "Google Play에서 받기",
    "invalidCode": "이 링크에는 유효한 초대 코드가 없습니다."
  },
  ms: {
    "inviteTitle": "Anda dijemput ke Sigo",
    "inviteBody": "Rakan anda menjemput anda ke Sigo. Sertai dengan akaun baharu menggunakan kod di bawah; apabila anda melengkapkan peringkat, ganjaran ditambah ke baki pendapatan boleh dikeluarkan penjemput.",
    "howTitle": "Apa yang perlu anda lakukan",
    "stepTitles": [
      "Pembelian pakej pertama",
      "Jualan pakej semasa panggilan"
    ],
    "stepDescs": [
      "Apabila dia membeli pakej syiling pertamanya bernilai $4.99 atau lebih.",
      "Apabila dia menjual pakej syiling bernilai $4.99 atau lebih dalam panggilan video."
    ],
    "rulesTitle": "Perlu tahu",
    "rules": [
      "Jemputan hanya untuk akaun baharu; akaun sedia ada tidak boleh menggunakan kod jemputan.",
      "Anda mesti mengesahkan telefon atau e-mel, lulus semakan umur 18+ dan melengkapkan profil anda.",
      "Rakan anda mendapat ganjaran apabila anda membeli pakej syiling pertama bernilai $4.99 atau lebih, dan apabila anda menjual pakej bernilai $1.99 atau lebih dalam panggilan video.",
      "Ganjaran menunggu 72 jam untuk kelulusan sebelum ditambah ke baki rakan anda.",
      "Jika pembelian atau jualan dikembalikan wang, ganjaran dibatalkan.",
      "Jemputan mesti diselesaikan dalam 30 hari; jemputan yang tamat tempoh tidak mendapat ganjaran.",
      "Jemputan daripada peranti yang sama dan menggunakan kod jemputan anda sendiri adalah tidak sah.",
      "Ganjaran untuk jemputan dalam semakan keselamatan mungkin ditahan sehingga semakan selesai.",
      "Ganjaran ditambah ke baki pendapatan boleh dikeluarkan penjemput dalam USD; peraturan dan tempoh pengeluaran biasa terpakai."
    ],
    "note": "Jemputan sah selama 30 hari. Ganjaran dikreditkan hanya ke baki pendapatan boleh dikeluarkan penjemput.",
    "codeLabel": "Kod jemputan anda",
    "copy": "Salin kod",
    "copied": "Disalin",
    "copyHint": "Anda juga boleh menyalin kod dan memasukkannya secara manual semasa mendaftar.",
    "openTitle": "Buka ini dalam aplikasi Sigo",
    "openApp": "Buka dalam aplikasi",
    "openHint": "Jika Sigo dipasang, aplikasi akan dibuka secara automatik. Jika tidak, ketik butang di bawah.",
    "desktopHint": "Buka pautan ini pada telefon yang mempunyai Sigo, atau muat turun aplikasi di bawah.",
    "noApp": "Belum ada Sigo? Muat turun sekarang:",
    "appStore": "Muat turun di App Store",
    "googlePlay": "Dapatkan di Google Play",
    "invalidCode": "Pautan ini tidak mengandungi kod jemputan yang sah."
  },
  pt: {
    "inviteTitle": "Você foi convidado para o Sigo",
    "inviteBody": "Seu amigo te convidou para o Sigo. Entre com uma conta nova usando o código abaixo; conforme você conclui as etapas, as recompensas são adicionadas ao saldo de ganhos sacáveis de quem convidou.",
    "howTitle": "O que você precisa fazer",
    "stepTitles": [
      "Primeira compra de pacote",
      "Venda de pacote em chamada"
    ],
    "stepDescs": [
      "Quando compra o primeiro pacote de moedas de $4.99 ou mais.",
      "Quando vende um pacote de moedas de $4.99 ou mais em uma chamada de vídeo."
    ],
    "rulesTitle": "Bom saber",
    "rules": [
      "Os convites valem apenas para contas novas; contas existentes não podem usar um código de convite.",
      "Você precisa verificar um telefone ou e-mail, passar pela verificação de idade 18+ e completar seu perfil.",
      "Seu amigo ganha recompensas quando você compra seu primeiro pacote de moedas de $4.99 ou mais e quando vende um pacote de $1.99 ou mais em uma chamada de vídeo.",
      "As recompensas aguardam 72 horas de aprovação antes de entrarem no saldo do seu amigo.",
      "Se a compra ou venda for reembolsada, a recompensa é cancelada.",
      "O convite deve ser concluído em até 30 dias; convites expirados não geram recompensa.",
      "Convites do mesmo dispositivo e usando seu próprio código de convite são inválidos.",
      "Recompensas de convites em análise de segurança podem ficar retidas até a conclusão da análise.",
      "As recompensas são adicionadas ao saldo de ganhos sacáveis de quem convida em USD; aplicam-se as regras e prazos de saque habituais."
    ],
    "note": "O convite é válido por 30 dias. As recompensas são creditadas apenas no saldo de ganhos sacáveis de quem convida.",
    "codeLabel": "Seu código de convite",
    "copy": "Copiar código",
    "copied": "Copiado",
    "copyHint": "Você também pode copiar o código e digitá-lo manualmente ao se cadastrar.",
    "openTitle": "Abra isto no app Sigo",
    "openApp": "Abrir no app",
    "openHint": "Se o Sigo estiver instalado, o app abre automaticamente. Se não abrir, toque no botão abaixo.",
    "desktopHint": "Abra este link no celular com o Sigo instalado ou baixe o app abaixo.",
    "noApp": "Ainda não tem o Sigo? Baixe agora:",
    "appStore": "Baixe na App Store",
    "googlePlay": "Baixe no Google Play",
    "invalidCode": "Este link não contém um código de convite válido."
  },
  ru: {
    "inviteTitle": "Вас пригласили в Sigo",
    "inviteBody": "Ваш друг пригласил вас в Sigo. Присоединяйтесь с новым аккаунтом по коду ниже; по мере прохождения этапов награды зачисляются на выводимый баланс заработка пригласившего.",
    "howTitle": "Что нужно сделать",
    "stepTitles": [
      "Первая покупка пакета",
      "Продажа пакета в звонке"
    ],
    "stepDescs": [
      "Когда он покупает свой первый пакет монет от $4.99.",
      "Когда он продаёт пакет монет от $4.99 в видеозвонке."
    ],
    "rulesTitle": "Полезно знать",
    "rules": [
      "Приглашения только для новых аккаунтов; существующие аккаунты не могут использовать код приглашения.",
      "Вам нужно подтвердить телефон или email, пройти проверку возраста 18+ и заполнить профиль.",
      "Твой друг получает награды, когда ты покупаешь первый пакет монет от $4.99 и когда продаёшь пакет от $1.99 в видеозвонке.",
      "Награды ждут одобрения 72 ч, прежде чем попасть на баланс твоего друга.",
      "Если покупка или продажа возвращена, награда отменяется.",
      "Приглашение должно быть завершено в течение 30 дн.; просроченные приглашения не приносят награду.",
      "Приглашения с того же устройства и с использованием собственного кода приглашения недействительны.",
      "Награды за приглашения, находящиеся на проверке безопасности, могут быть задержаны до её завершения.",
      "Награды зачисляются на выводимый баланс заработка пригласившего в USD; действуют обычные правила и сроки вывода."
    ],
    "note": "Приглашение действительно 30 дней. Награды зачисляются только на выводимый баланс заработка пригласившего.",
    "codeLabel": "Ваш код приглашения",
    "copy": "Копировать код",
    "copied": "Скопировано",
    "copyHint": "Вы также можете скопировать код и ввести его вручную при регистрации.",
    "openTitle": "Откройте это в приложении Sigo",
    "openApp": "Открыть в приложении",
    "openHint": "Если Sigo установлен, приложение откроется автоматически. Если нет, нажмите кнопку ниже.",
    "desktopHint": "Откройте эту ссылку на телефоне с установленным Sigo или скачайте приложение ниже.",
    "noApp": "Ещё нет Sigo? Скачайте:",
    "appStore": "Загрузите в App Store",
    "googlePlay": "Доступно в Google Play",
    "invalidCode": "В этой ссылке нет действительного кода приглашения."
  },
  th: {
    "inviteTitle": "คุณได้รับเชิญเข้าร่วม Sigo",
    "inviteBody": "เพื่อนของคุณเชิญคุณเข้าร่วม Sigo เข้าร่วมด้วยบัญชีใหม่โดยใช้รหัสด้านล่าง เมื่อคุณทำแต่ละขั้นตอนเสร็จ รางวัลจะถูกเพิ่มเข้ายอดรายได้ที่ถอนได้ของผู้เชิญ",
    "howTitle": "สิ่งที่คุณต้องทำ",
    "stepTitles": [
      "ซื้อแพ็กเกจครั้งแรก",
      "ขายแพ็กเกจระหว่างโทร"
    ],
    "stepDescs": [
      "เมื่อเขาซื้อแพ็กเกจเหรียญครั้งแรกมูลค่า $4.99 ขึ้นไป",
      "เมื่อเขาขายแพ็กเกจเหรียญมูลค่า $4.99 ขึ้นไปในการโทรวิดีโอ"
    ],
    "rulesTitle": "สิ่งที่ควรทราบ",
    "rules": [
      "การเชิญใช้ได้เฉพาะบัญชีใหม่เท่านั้น บัญชีที่มีอยู่แล้วไม่สามารถใช้รหัสเชิญได้",
      "คุณต้องยืนยันเบอร์โทรหรืออีเมล ผ่านการตรวจสอบอายุ 18+ และกรอกโปรไฟล์ให้ครบ",
      "เพื่อนของคุณจะได้รับรางวัลเมื่อคุณซื้อแพ็กเกจเหรียญครั้งแรกมูลค่า $4.99 ขึ้นไป และเมื่อคุณขายแพ็กเกจมูลค่า $1.99 ขึ้นไปในการโทรวิดีโอ",
      "รางวัลจะรออนุมัติ 72 ชั่วโมงก่อนเพิ่มเข้าบัญชีของเพื่อนคุณ",
      "หากการซื้อหรือการขายถูกคืนเงิน รางวัลจะถูกยกเลิก",
      "ต้องทำการเชิญให้เสร็จภายใน 30 วัน การเชิญที่หมดอายุจะไม่ได้รับรางวัล",
      "การเชิญจากอุปกรณ์เดียวกันและการใช้รหัสเชิญของคุณเองถือว่าไม่ถูกต้อง",
      "รางวัลสำหรับการเชิญที่อยู่ระหว่างการตรวจสอบความปลอดภัยอาจถูกระงับจนกว่าการตรวจสอบจะเสร็จสิ้น",
      "รางวัลจะถูกเพิ่มเข้ายอดรายได้ที่ถอนได้ของผู้เชิญเป็นดอลลาร์สหรัฐ (USD) และเป็นไปตามกฎและระยะเวลาการถอนตามปกติ"
    ],
    "note": "คำเชิญมีอายุ 30 วัน รางวัลจะถูกเพิ่มเข้าบัญชียอดรายได้ที่ถอนได้ของผู้เชิญเท่านั้น",
    "codeLabel": "รหัสเชิญของคุณ",
    "copy": "คัดลอกรหัส",
    "copied": "คัดลอกแล้ว",
    "copyHint": "คุณยังคัดลอกรหัสแล้วกรอกเองตอนสมัครสมาชิกก็ได้",
    "openTitle": "เปิดสิ่งนี้ในแอป Sigo",
    "openApp": "เปิดในแอป",
    "openHint": "หากติดตั้ง Sigo ไว้ แอปจะเปิดขึ้นอัตโนมัติ หากไม่เปิด ให้แตะปุ่มด้านล่าง",
    "desktopHint": "เปิดลิงก์นี้บนโทรศัพท์ที่ติดตั้ง Sigo หรือดาวน์โหลดแอปด้านล่าง",
    "noApp": "ยังไม่มี Sigo ใช่ไหม ดาวน์โหลดเลย:",
    "appStore": "ดาวน์โหลดบน App Store",
    "googlePlay": "รับได้ที่ Google Play",
    "invalidCode": "ลิงก์นี้ไม่มีรหัสเชิญที่ถูกต้อง"
  },
  zh: {
    "inviteTitle": "你受邀加入 Sigo",
    "inviteBody": "你的朋友邀请你加入 Sigo。请使用下方邀请码注册新账号；完成各阶段后，奖励会添加到邀请人的可提现收益余额。",
    "howTitle": "你需要做什么",
    "stepTitles": [
      "首次购买套餐",
      "通话中售出套餐"
    ],
    "stepDescs": [
      "当对方首次购买 $4.99 及以上的金币套餐时。",
      "当对方在视频通话中售出 $4.99 及以上的金币套餐时。"
    ],
    "rulesTitle": "须知",
    "rules": [
      "邀请仅限新账号；已有账号无法使用邀请码。",
      "你需要验证手机或邮箱、通过 18+ 年龄检查并完善个人资料。",
      "当你首次购买 $4.99 及以上的金币套餐，或在视频通话中售出 $1.99 及以上的套餐时，你的好友会获得奖励。",
      "奖励需等待 72 小时审核后才会添加到好友的余额。",
      "如果购买或销售被退款，奖励将被取消。",
      "邀请须在 30 天内完成；过期邀请无奖励。",
      "同一设备发出的邀请或使用自己的邀请码均无效。",
      "处于安全审核中的邀请奖励可能会暂扣，直至审核完成。",
      "奖励以美元（USD）添加到邀请人的可提现收益余额；适用常规提现规则和期限。"
    ],
    "note": "邀请有效期为 30 天。奖励仅计入邀请人的可提现收益余额。",
    "codeLabel": "你的邀请码",
    "copy": "复制邀请码",
    "copied": "已复制",
    "copyHint": "你也可以复制邀请码，在注册时手动输入。",
    "openTitle": "在 Sigo 应用中打开",
    "openApp": "在应用中打开",
    "openHint": "如果已安装 Sigo，应用会自动打开。若未打开，请点击下方按钮。",
    "desktopHint": "请在已安装 Sigo 的手机上打开此链接，或在下方下载应用。",
    "noApp": "还没有 Sigo？立即下载：",
    "appStore": "从 App Store 下载",
    "googlePlay": "从 Google Play 下载",
    "invalidCode": "此链接不包含有效的邀请码。"
  },
};
