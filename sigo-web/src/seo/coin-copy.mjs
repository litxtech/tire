// Homepage coin package cards. Amounts and USD prices mirror the live
// public.coin_packages seed (mini $1.99 / 200 ... vip $79.99 / 14,000).
// Local store prices and taxes can differ; the note under the grid says so.
export const COIN_PACKAGES = [
  { code: 'mini', priceMinor: 199, total: 200, bonus: 0, highlighted: false },
  { code: 'starter', priceMinor: 499, total: 500, bonus: 0, highlighted: false },
  { code: 'standard', priceMinor: 999, total: 1300, bonus: 100, highlighted: false },
  { code: 'popular', priceMinor: 1999, total: 2800, bonus: 300, highlighted: true },
  { code: 'premium', priceMinor: 3999, total: 6300, bonus: 800, highlighted: false },
  { code: 'vip', priceMinor: 7999, total: 14000, bonus: 2000, highlighted: false },
];

export const COIN_COPY = {
  en: {
    title: 'Optional coins, clear prices.',
    intro:
      'Coins are used for virtual gifts and in-app extras. A VIP subscription is optional — buy a pack only when you want one.',
    buy: 'Buy coins',
    popular: 'Most popular',
    unit: 'coins',
    bonus: 'Includes {count} bonus coins',
    names: { mini: 'Mini', starter: 'Starter', standard: 'Standard', popular: 'Popular', premium: 'Premium', vip: 'VIP' },
    note:
      'Coin sales are only available inside the Sigo mobile app through the App Store or Google Play. Prices are shown in USD; local prices and taxes may vary by store and country. Coins have no cash value, cannot be transferred or exchanged for cash, and are for in-app use only. See our',
  },
  tr: {
    title: 'İsteğe bağlı coin, net fiyatlar.',
    intro:
      'Coinler sanal hediyeler ve uygulama içi ekstralar için kullanılır. VIP abonelik isteğe bağlıdır — yalnızca istediğinde paket al.',
    buy: 'Coin satın al',
    popular: 'En popüler',
    unit: 'coin',
    bonus: '{count} bonus coin dahil',
    names: { mini: 'Mini', starter: 'Başlangıç', standard: 'Standart', popular: 'Popüler', premium: 'Premium', vip: 'VIP' },
    note:
      'Coin satışları yalnızca Sigo mobil uygulaması içinde, App Store veya Google Play üzerinden yapılır. Fiyatlar USD olarak gösterilir; yerel fiyat ve vergiler mağazaya ve ülkeye göre değişebilir. Coinlerin nakit değeri yoktur, devredilemez veya nakde çevrilemez ve yalnızca uygulama içinde kullanılır. Ayrıntılar için',
  },
  es: {
    title: 'Monedas opcionales, precios claros.',
    intro:
      'Las monedas se usan para regalos virtuales y extras dentro de la app. La suscripción VIP es opcional: compra un paquete solo si lo quieres.',
    buy: 'Comprar monedas',
    popular: 'Más popular',
    unit: 'monedas',
    bonus: 'Incluye {count} monedas de bonificación',
    names: { mini: 'Mini', starter: 'Inicial', standard: 'Estándar', popular: 'Popular', premium: 'Premium', vip: 'VIP' },
    note:
      'La venta de monedas solo está disponible dentro de la app móvil de Sigo, en App Store o Google Play. Los precios se muestran en USD; los precios locales y los impuestos pueden variar según la tienda y el país. Las monedas no tienen valor en efectivo, no se pueden transferir ni canjear por dinero y son solo para uso dentro de la app. Consulta nuestra',
  },
  ar: {
    title: 'عملات اختيارية بأسعار واضحة.',
    intro:
      'تُستخدم العملات للهدايا الافتراضية والإضافات داخل التطبيق. اشتراك VIP اختياري — اشترِ الباقة فقط عندما تريدها.',
    buy: 'شراء العملات',
    popular: 'الأكثر شيوعًا',
    unit: 'عملة',
    bonus: 'يتضمن {count} عملة إضافية',
    names: { mini: 'صغير', starter: 'مبتدئ', standard: 'عادي', popular: 'شائع', premium: 'فاخر', vip: 'VIP' },
    note:
      'تتوفر مبيعات العملات فقط داخل تطبيق Sigo للهاتف عبر App Store أو Google Play. الأسعار معروضة بالدولار الأمريكي، وقد تختلف الأسعار المحلية والضرائب حسب المتجر والبلد. ليس للعملات قيمة نقدية، ولا يمكن تحويلها أو استبدالها نقدًا، وهي للاستخدام داخل التطبيق فقط. راجع',
  },
  fil: {
    title: 'Opsyonal na coins, malinaw na presyo.',
    intro:
      'Ginagamit ang coins para sa virtual gifts at mga extra sa app. Opsyonal ang VIP subscription — bumili lang ng package kapag gusto mo.',
    buy: 'Bumili ng coins',
    popular: 'Pinakasikat',
    unit: 'coins',
    bonus: 'May kasamang {count} bonus coins',
    names: { mini: 'Mini', starter: 'Panimula', standard: 'Standard', popular: 'Sikat', premium: 'Premium', vip: 'VIP' },
    note:
      'Available lang ang pagbili ng coins sa loob ng Sigo mobile app sa pamamagitan ng App Store o Google Play. Nakasaad ang mga presyo sa USD; maaaring mag-iba ang lokal na presyo at buwis ayon sa store at bansa. Walang cash value ang coins, hindi ito maipapasa o mapapalitan ng pera, at para lang sa app ang paggamit nito. Tingnan ang aming',
  },
  pt: {
    title: 'Moedas opcionais, preços claros.',
    intro:
      'As moedas são usadas para presentes virtuais e extras no app. A assinatura VIP é opcional — compre um pacote só quando quiser.',
    buy: 'Comprar moedas',
    popular: 'Mais popular',
    unit: 'moedas',
    bonus: 'Inclui {count} moedas de bônus',
    names: { mini: 'Mini', starter: 'Inicial', standard: 'Padrão', popular: 'Popular', premium: 'Premium', vip: 'VIP' },
    note:
      'A venda de moedas está disponível apenas no app móvel do Sigo, pela App Store ou Google Play. Os preços são exibidos em USD; preços locais e impostos podem variar por loja e país. As moedas não têm valor em dinheiro, não podem ser transferidas nem trocadas por dinheiro e são apenas para uso no app. Veja nossa',
  },
  fr: {
    title: 'Des pièces optionnelles, des prix clairs.',
    intro:
      'Les pièces servent aux cadeaux virtuels et aux extras dans l’app. L’abonnement VIP est optionnel — achetez un pack seulement si vous en voulez un.',
    buy: 'Acheter des pièces',
    popular: 'Le plus populaire',
    unit: 'pièces',
    bonus: 'Inclut {count} pièces bonus',
    names: { mini: 'Mini', starter: 'Débutant', standard: 'Standard', popular: 'Populaire', premium: 'Premium', vip: 'VIP' },
    note:
      'Les ventes de pièces sont disponibles uniquement dans l’app mobile Sigo, via l’App Store ou Google Play. Les prix sont affichés en USD ; les prix locaux et les taxes peuvent varier selon la boutique et le pays. Les pièces n’ont aucune valeur en espèces, ne peuvent être ni transférées ni échangées contre de l’argent et servent uniquement dans l’app. Consultez notre',
  },
  de: {
    title: 'Optionale Coins, klare Preise.',
    intro:
      'Coins sind für virtuelle Geschenke und Extras in der App gedacht. Das VIP-Abo ist optional — kaufe ein Paket nur, wenn du magst.',
    buy: 'Coins kaufen',
    popular: 'Am beliebtesten',
    unit: 'Coins',
    bonus: 'Inklusive {count} Bonus-Coins',
    names: { mini: 'Mini', starter: 'Starter', standard: 'Standard', popular: 'Beliebt', premium: 'Premium', vip: 'VIP' },
    note:
      'Coins werden nur in der Sigo-App über den App Store oder Google Play verkauft. Die Preise sind in USD angegeben; lokale Preise und Steuern können je nach Store und Land abweichen. Coins haben keinen Barwert, können weder übertragen noch in Bargeld umgetauscht werden und sind nur für die Nutzung in der App bestimmt. Siehe unsere',
  },
  ru: {
    title: 'Необязательные монеты, понятные цены.',
    intro:
      'Монеты используются для виртуальных подарков и дополнительных функций в приложении. VIP-подписка необязательна — покупайте пакет только тогда, когда он вам нужен.',
    buy: 'Купить монеты',
    popular: 'Самый популярный',
    unit: 'монет',
    bonus: 'Включает {count} бонусных монет',
    names: { mini: 'Мини', starter: 'Стартер', standard: 'Стандарт', popular: 'Популярный', premium: 'Премиум', vip: 'VIP' },
    note:
      'Монеты продаются только в мобильном приложении Sigo через App Store или Google Play. Цены указаны в USD; локальные цены и налоги могут отличаться в зависимости от магазина и страны. Монеты не имеют денежной стоимости, их нельзя передавать или обменивать на деньги, и они предназначены только для использования в приложении. См. нашу',
  },
  hi: {
    title: 'वैकल्पिक सिक्के, साफ कीमतें।',
    intro:
      'सिक्के वर्चुअल गिफ़्ट और ऐप के अतिरिक्त फ़ीचर के लिए हैं। VIP सदस्यता वैकल्पिक है — पैक तभी खरीदें जब आप चाहें।',
    buy: 'सिक्के खरीदें',
    popular: 'सबसे लोकप्रिय',
    unit: 'सिक्के',
    bonus: '{count} बोनस सिक्के शामिल',
    names: { mini: 'मिनी', starter: 'स्टार्टर', standard: 'स्टैंडर्ड', popular: 'लोकप्रिय', premium: 'प्रीमियम', vip: 'VIP' },
    note:
      'सिक्कों की बिक्री केवल Sigo मोबाइल ऐप के अंदर App Store या Google Play के ज़रिए उपलब्ध है। कीमतें USD में दिखाई गई हैं; स्थानीय कीमतें और कर स्टोर और देश के अनुसार अलग हो सकते हैं। सिक्कों की कोई नकदीमूल्य नहीं है, इन्हें ट्रांसफ़र या नकद में बदला नहीं जा सकता, और ये केवल ऐप में उपयोग के लिए हैं। हमारी',
  },
  id: {
    title: 'Coin opsional, harga jelas.',
    intro:
      'Coin dipakai untuk hadiah virtual dan fitur tambahan di dalam aplikasi. Langganan VIP bersifat opsional — beli paket hanya saat kamu membutuhkannya.',
    buy: 'Beli coin',
    popular: 'Paling populer',
    unit: 'coin',
    bonus: 'Termasuk {count} bonus coin',
    names: { mini: 'Mini', starter: 'Pemula', standard: 'Standar', popular: 'Populer', premium: 'Premium', vip: 'VIP' },
    note:
      'Penjualan coin hanya tersedia di dalam aplikasi seluler Sigo melalui App Store atau Google Play. Harga ditampilkan dalam USD; harga lokal dan pajak dapat berbeda menurut toko dan negara. Coin tidak memiliki nilai tunai, tidak dapat dipindahtangankan atau ditukar dengan uang, dan hanya untuk penggunaan di aplikasi. Lihat',
  },
  th: {
    title: 'ซื้อ coin ได้ตามต้องการ ราคาชัดเจน',
    intro:
      'coin ใช้สำหรับของขวัญเสมือนและส่วนเสริมในแอป การสมัคร VIP เป็นทางเลือก — ซื้อแพ็กเกจเมื่อคุณต้องการเท่านั้น',
    buy: 'ซื้อ coin',
    popular: 'ยอดนิยมที่สุด',
    unit: 'coin',
    bonus: 'รวม {count} โบนัส coin',
    names: { mini: 'มินิ', starter: 'เริ่มต้น', standard: 'มาตรฐาน', popular: 'ยอดนิยม', premium: 'พรีเมียม', vip: 'วีไอพี' },
    note:
      'การขาย coin มีเฉพาะในแอปมือถือ Sigo ผ่าน App Store หรือ Google Play ราคาแสดงเป็น USD ราคาในท้องถิ่นและภาษีอาจแตกต่างตามร้านค้าและประเทศ coin ไม่มีมูลค่าเป็นเงินสด ไม่สามารถโอนหรือแลกเป็นเงินได้ และใช้ได้เฉพาะในแอปเท่านั้น ดู',
  },
  ja: {
    title: 'コインは任意、料金は明確。',
    intro:
      'コインはバーチャルギフトやアプリ内の追加機能に使います。VIPサブスクリプションは任意です。必要なときだけパックを購入してください。',
    buy: 'コインを購入',
    popular: '一番人気',
    unit: 'コイン',
    bonus: 'ボーナスコイン {count} 枚付き',
    names: { mini: 'ミニ', starter: 'スターター', standard: 'スタンダード', popular: '人気', premium: 'プレミアム', vip: 'VIP' },
    note:
      'コインの販売は Sigo モバイルアプリ内の App Store または Google Play のみで行われます。表示価格は USD で、現地価格や税金はストアや国によって異なる場合があります。コインには現金価値はなく、譲渡や現金への交換はできず、アプリ内での利用に限られます。詳しくは',
  },
  ko: {
    title: '선택형 코인, 명확한 가격.',
    intro:
      '코인은 가상 선물과 앱 내 추가 기능에 사용됩니다. VIP 구독은 선택 사항이며, 원할 때만 패키지를 구매하세요.',
    buy: '코인 구매',
    popular: '가장 인기',
    unit: '코인',
    bonus: '보너스 코인 {count}개 포함',
    names: { mini: '미니', starter: '스타터', standard: '스탠다드', popular: '인기', premium: '프리미엄', vip: 'VIP' },
    note:
      '코인 판매는 Sigo 모바일 앱 내 App Store 또는 Google Play에서만 제공됩니다. 가격은 USD로 표시되며, 현지 가격과 세금은 스토어와 국가에 따라 달라질 수 있습니다. 코인은 현금 가치가 없고 양도하거나 현금으로 교환할 수 없으며 앱 내에서만 사용할 수 있습니다. 자세한 내용은',
  },
  zh: {
    title: '可选金币，价格清晰。',
    intro: '金币用于虚拟礼物和应用内附加功能。VIP 订阅是可选的——需要时再购买套餐即可。',
    buy: '购买金币',
    popular: '最受欢迎',
    unit: '金币',
    bonus: '含 {count} 赠送金币',
    names: { mini: '迷你', starter: '入门', standard: '标准', popular: '热门', premium: '高级', vip: 'VIP' },
    note:
      '金币仅在 Sigo 手机应用内通过 App Store 或 Google Play 销售。价格以美元显示；当地价格和税费可能因商店和国家而异。金币不具备现金价值，不可转让或兑换现金，仅限应用内使用。请查看我们的',
  },
  ms: {
    title: 'Syiling pilihan, harga jelas.',
    intro:
      'Syiling digunakan untuk hadiah maya dan ciri tambahan dalam app. Langganan VIP adalah pilihan — beli pek hanya apabila anda mahu.',
    buy: 'Beli syiling',
    popular: 'Paling popular',
    unit: 'syiling',
    bonus: 'Termasuk {count} syiling bonus',
    names: { mini: 'Mini', starter: 'Permulaan', standard: 'Standard', popular: 'Terpopuler', premium: 'Premium', vip: 'VIP' },
    note:
      'Jualan syiling hanya tersedia dalam app mudah alih Sigo melalui App Store atau Google Play. Harga dipaparkan dalam USD; harga tempatan dan cukai boleh berbeza mengikut kedai dan negara. Syiling tiada nilai tunai, tidak boleh dipindahkan atau ditukar dengan wang, dan hanya untuk kegunaan dalam app. Lihat',
  },
  fa: {
    title: 'سکه‌های اختیاری، قیمت‌های شفاف.',
    intro:
      'سکه‌ها برای هدیه‌های مجازی و امکانات اضافهٔ برنامه استفاده می‌شوند. اشتراک VIP اختیاری است — بسته را فقط وقتی خواستید بخرید.',
    buy: 'خرید سکه',
    popular: 'محبوب‌ترین',
    unit: 'سکه',
    bonus: 'شامل {count} سکهٔ هدیه',
    names: { mini: 'مینی', starter: 'شروع', standard: 'استاندارد', popular: 'محبوب', premium: 'پریمیوم', vip: 'VIP' },
    note:
      'فروش سکه فقط درون برنامهٔ موبایل Sigo از طریق App Store یا Google Play در دسترس است. قیمت‌ها به دلار آمریکا نمایش داده می‌شوند؛ قیمت‌های محلی و مالیات ممکن است بسته به فروشگاه و کشور متفاوت باشد. سکه‌ها ارزش نقدی ندارند، قابل انتقال یا تبدیل به پول نیستند و فقط برای استفاده درون برنامه‌اند. مشاهده',
  },
};
