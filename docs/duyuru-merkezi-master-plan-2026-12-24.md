# SIGOCHAT – GLOBAL ANNOUNCEMENT CENTER

## MASTER DEVELOPMENT PROMPT – FULL IMPLEMENTATION (REV. 2 – METİN İÇİ BUTON EKLENDİ)

Tarih: 2026-12-24 · Depo: `C:\tire` (Sigo / repo tire)

Bu revizyon, orijinal plana tek yeni bir zorunlu yetenek ekler: **yönetici duyurunun uzun metninin içinde istediği konuma tıklanabilir bir buton (inline action chip) yerleştirebilir; kullanıcı o butona dokunduğunda ilgili uygulama özelliği/ekranı açılır.** Yeni içerik `«YENİ»` işaretiyle vurgulanmıştır; orijinal maddelerin hiçbiri çıkarılmamıştır.

Önemli: Mevcut uygulamanın tasarım dilini, navigasyon yapısını, kullanıcı sistemini ve mevcut özelliklerini bozma. Önce mevcut kod mimarisini, veritabanını, dil yönetimini, admin yetkilendirmesini ve medya altyapısını analiz et. Ardından mevcut sisteme uyumlu şekilde geliştir.

---

## 0. MEVCUT KOD ANALİZİ – DOĞRULANMIŞ BAĞLANTI NOKTALARI

Aşağıdakiler 2026-12-24 tarihinde depoda gerçekten doğrulandı; plan bunu yeniden icat etmez, mevcut olana oturur.

- **Banner'ın basılacağı yer:** `app/src/app/(tabs)/index.tsx`. Ülke çipleri `renderChips()` içinde (≈ satır 1239) tek bir yatay `ScrollView`'de ülke çipleri + aktif filtrelerle birlikte çiziliyor. Duyuru banner'ı bu satırın **hemen üstüne** eklenecek; Kampanya panosu (`CampaignBannerBoard`) ise başlık eylem satırında (`headerActionRow`, ≈ satır 1567–1575) duruyor, yani ikisi çakışmaz ama görsel hiyerarşi birlikte değerlendirilmeli.
- **Ekran hedef kataloğu hazır:** `app/src/features/featureControls/catalog.ts` içindeki `ALL_FEATURES` (65 rota tanımlı; her hedefte `route` alanı var). `app/src/app/admin/banners.tsx` bunu şu filtreyle kullanıyor: `ALL_FEATURES.filter(f => typeof f.route === 'string' && !f.route.includes('['))` — dinamik parametreli (`[id]`) rotalar hedef seçilemiyor. **Metin içi butonların hedef seçici bu kataloğu ve bu filtreyi aynen kullanacak.**
- **Uygulama içi hedef açma davranışı hazır:** `app/src/features/campaigns/targets.ts` → `openCampaignTarget()`: `route` hedefinde `router.push`, `web` hedefinde **uygulama içi alttan açılan web sayfası** (`openCampaignWebSheet` / `CampaignWebHost`), harici tarayıcı kullanılmıyor. Web/makale bağlantıları için aynı davranış tekrarlanacak.
- **Derin bağlantı altyapısı hazır:** `app/src/features/notifications/PushBridge.tsx` `data.deep_link` ("/" ile başlayan) değerini `router.push` ediyor; mevcut yönetici uyarıları `data.deep_link` sözleşmesine uyuyor. Duyuru push'u `data.deep_link = /announcements/<id>` üretecek.
- **Hedef kitle / kitle filtreleme hazır:** `supabase/migrations/20270228680000_official_broadcast.sql` içindeki `official_broadcasts` + `official_broadcast_recipients`, `p_audience` (`all` | kullanıcı listesi) ve `p_filters` (`country_code`, `language`, `gender`, `active_days`), parti parti teslimat ve durum takibi sağlıyor. Bölüm 5 ve 8'deki hedefleme bunu genişletmeli, **yeni bir paralel hedefleme sistemi kurmamalı**.
- **Blok tabanlı içerik modeli hazır (web tarafında):** `supabase/migrations/20270228310000_site_announcements.sql` JSONB `blocks` + sunucu tarafı `site_announcement_blocks_valid()` deseni, yerelleştirilmiş `site_announcement_translations` ve `announcements.view` / `announcements.manage` izinleri + `admin_log` denetimi mevcut. Uygulama içi duyuru merkezi bu zihinsel modeli (bloklar, blok doğrulaması, dil başına satır) taklit etmeli; site `announcements` CMS'i ile aynı tabloyu paylaşması gerekmez ama **aynı blok/çip şemasını paylaşmalı**.
- **Çift admin yüzü kuralı:** Yönetici sunumu iki bağımsız yüzeyde yaşıyor — `app/src/app/admin/**` (Expo içi mobil admin) ve `admin/` (Vite web SPA, `six7-admin`). Ortak frontend kod yok; backend tek kaynak. Plan **mobil admin** istiyor: asıl iş `app/src/app/admin/**` içinde, web SPA'ya dokunmak opsiyonel ve gerekiyorsa sunum kodu ikinci kez yazılır.
- **Dil altyapısı:** 17 dil (`app/src/i18n/tr.ts`, `en.ts` + `app/src/i18n/locales/` içinde ar, de, es, fa, fil, fr, hi, id, ja, ko, ms, pt, ru, th, zh). Flat dot-key sözlük; `app/scripts/verify-localization.cjs` 17 dil %100 kapsama ve placeholder paritesini denetliyor. Duyuru **içeriği** DB'den gelir, ama duyuru merkezinin **arayüz metinleri** (bölüm başlıkları, butonlar, boş durumlar) 17 dosyaya da eklenmeli.
- **Görsel/içerik bağımlılığı yok:** `app/package.json` içinde markdown veya rich-text kütüphanesi yok. Metin içi butonlar **bağımlılık eklemeden**, React Native'in iç içe `<Text>` yeteneğiyle çizilecek.
- **Migration ve test koşulları:** `supabase/migrations/` sıralı dosya adı deseni (en son `20270228690000_...`), doğrulama için depodaki çevrimdışı Postgres (PGlite) harness'ı kullanılır; bu motor `pg_net` ve `pg_cron` içermiyor, ilgili migration'lar koşulda filtreleniyor. Zamanlı yayın testleri bu yüzden ya live project'te ya da zaman kontrolü enjekte edilerek yapılmalı.

---

## 1. ANA EKRAN DUYURU BANNER'I

Ana ekranda mevcut ülke filtreleme şeridinin hemen üzerine ince bir duyuru banner'ı yerleştir (bkz. 0. bölüm, `renderChips()` üstü).

Banner tasarımı:

- Yükseklik yaklaşık 48–54 px; yatay ve kompakt.
- Mevcut kartların yatay hizasını koru; gereksiz büyük buton kullanma; ana ekranın mevcut yerleşimini bozma.
- Premium, modern, temiz, zarif; Sigo marka renkleriyle uyumlu; hafif pembe, mor ve turkuaz ışık geçişleri.
- İnce kenarlık ve yumuşak köşe yapısı; içerik tek bakışta okunaklı.

Banner içerisinde:

- Küçük duyuru/megafon ikonu.
- Duyuru başlığı veya kısa açıklama.
- Yeni duyuru sayısı.
- Sağ tarafta küçük yönlendirme oku.
- Yeni duyuru varsa kırmızı veya pembe bildirim noktası.

Banner, ana ekranda ülke filtrelerinden önce yer almalı.

### Banner animasyonları

Özel ve Sigo markasına ait bir animasyon sistemi geliştir:

- Banner üzerinde yumuşak ışık geçişleri; kenarlarda hafif parıltı; kontrollü ve zarif ışık hareketleri.
- Yeni duyuru geldiğinde kısa parıltı efekti; yeni duyuru sayısı değiştiğinde küçük bildirim animasyonu.
- Birden fazla aktif duyuru varsa başlıklar belirli aralıklarla yumuşak geçişle değişebilmeli (kayma veya fade).
- Animasyonlar sürekli göz yormamalı; hızlı yanıp sönme ve rahatsız edici efektlerden kaçın.
- Düşük performanslı cihazlarda animasyon yoğunluğu azaltılmalı; kullanıcının cihazında azaltılmış hareket tercihi varsa ona uyulmalı.

Banner'a dokunulduğunda Duyuru Merkezi açılmalı.

---

## 2. OTOMATİK DİL SİSTEMİ

Duyurular kullanıcının uygulama diline göre gösterilmelidir. Bu özellik zorunludur.

- Uygulama dili Türkçe ise Türkçe, İngilizce ise İngilizce, İspanyolca ise İspanyolca, Arapça ise Arapça, Filipince ise Filipince duyuru göster.
- Kullanıcının ülkesini tek başına dil belirleyicisi olarak kullanma; öncelik uygulama dilidir.

Dil seçimi sıralaması:

1. Kullanıcının uygulamada seçtiği dil.
2. Hesapta kayıtlı dil tercihi.
3. Cihaz dili, yalnızca mevcut dil tercihi bulunmuyorsa.
4. Varsayılan dil olarak İngilizce.

Duyuru oluşturulurken her dil için ayrı içerik girilebilmelidir (başlık + kısa açıklama + uzun açıklama + buton metni + **«YENİ» metin içi buton konumu ve etiketi**).

Eksik çeviri davranışı: önce aynı duyurunun varsayılan İngilizce içeriğini kullan; İngilizce içerik de yoksa duyuruyu göstermeme seçeneğini uygula.

«YENİ» Eksik çeviride çip kuralı: o dilde çip etiketi yoksa İngilizce etiket kullanılır; İngilizce etiket de yoksa çip **tıklanabilir buton olmaktan çıkar, düz metne döner** (cümle akışı bozulmaz, kırık navigasyon olmaz).

Otomatik çeviri kullanılacaksa çeviriyi yayınlamadan önce admin onayına sun; makine çevirisini sessizce kesin çeviri kabul etme.

«YENİ» Otomatik çeviri, metin içi buton token'larını korumalıdır: token'lar çeviriye placeholder gibi girip aynı şekilde çıkmalı; token eksik veya bozuk üretilmişse çeviri "eksik" işaretlenir ve admin onayına düşer.

Metinler, butonlar, tarihler, bildirimler ve duyuru detayları uygulamanın diline uygun olmalıdır (tarih biçimlendirme mevcut `app/src/i18n/formatting.ts` deseniyle).

---

## 3. DUYURU MERKEZİ SAYFASI

Kullanıcı banner'a dokunduğunda temiz ve modern bir duyuru sayfası açılmalı.

Sayfa özellikleri:

- Yeni duyurular, Önemli duyurular, Tüm duyurular ve Eski duyurular arşivi bölümleri.
- Tarihe göre sıralama; okunmamış duyuruların belirgin gösterimi.
- Duyuru kartlarında küçük görsel veya video önizlemesi, başlık, kısa açıklama, yayın tarihi, duyuru türü, okundu bilgisi.
- Duyuru kartları kompakt olmalı; gereksiz büyük alan kullanma.

Duyuru detay sayfasında:

- Büyük başlık, yayın tarihi, görsel veya video, tam açıklama, ek bağlantılar, yönlendirme butonları, görüntülenme ve okunma takibi.
- «YENİ» Tam açıklama, metin akışı içindeki butonları (inline chips) 4A bölümüne göre çizer.

Daha önce okunan duyurular tekrar yeni olarak işaretlenmemeli.

---

## 4. DUYURU İÇERİK TÜRLERİ

Yönetici bir duyuru oluştururken aşağıdaki içerik türlerini kullanabilmeli:

1. Sadece yazılı duyuru.
2. Fotoğraflı duyuru.
3. Videolu duyuru.
4. Fotoğraf ve metin içeren duyuru.
5. Video ve metin içeren duyuru.
6. Birden fazla fotoğraf içeren duyuru.
7. Dış bağlantı içeren duyuru.
8. Sosyal medya bağlantısı içeren duyuru.
9. Uygulama içi sayfaya yönlendiren duyuru.
10. Kampanya ve özel etkinlik duyurusu.
11. «YENİ» Metni içinde, istediği cümlesinin arasında buton barındıran duyuru (inline action chip) — 4A bölümü.

Desteklenecek bağlantılar: web sitesi URL, Instagram, Facebook, TikTok, YouTube, diğer geçerli HTTPS bağlantıları. Bağlantılar güvenli şekilde doğrulanmalı; tehlikeli URL şemaları kabul edilmemeli (mevcut sunucu kuralı deseni: `^https://`, 12–500 karakter, boşluk yok).

Yönetici buton metnini de belirleyebilmeli. Örnek butonlar: Daha Fazla Bilgi, Şimdi Katıl, İncele, Coin Yükle, Bizi Takip Et, Web Sitesini Ziyaret Et.

«YENİ» Aynı buton metinleri metin içi çipler için de öneri olarak sunulur; böylece yazım birliği korunur.

---

## 4A. METİN İÇİ EYLEM BUTONU (INLINE ACTION CHIP) — YENİ, ZORUNLU

### 4A.1 Amaç ve kullanıcı davranışı

Yönetici, duyurunun uzun açıklamasını yazarken imlecin olduğu yere, cümlenin tam istediği arasına bir buton yerleştirebilmeli. Kullanıcı duyuruyu okurken bu buton kelime gibi metnin akışında durur; dokunduğunda ilgili uygulama özelliği açılır.

- Çip satır içinde akmalı: satır daralırsa sonraki satıra geçer, kelimeyle birlikte kırılır; ayrı satır veya blok olarak alta inmez.
- Hedef türleri:
  1. **Uygulama ekranı** → `router.push(<route>)`; hedef katalog `ALL_FEATURES` (yalnızca statik rotalar).
  2. **Uygulama içi web sayfası** → `openCampaignWebSheet` ile ekranda alttan açılır; harici tarayıcı açılmaz.
  3. **Harici sosyal/web** → HTTPS doğrulamasından geçmiş adres; mevcut kampanya web davranışıyla aynı yüzeyde açılır.
- Dokunma geri bildirimi: hafif haptik + geçici opacity/hIGHLIGHT; ekran değişimi anı.
- Zarif düşüş (graceful degrade): hedef bu build'de yoksa (rota tanımsız) veya hedef özelliğin `feature_controls` anahtarı kapalıysa çip **pasif düz metne** döner ve navigasyon denenmez. Yönetici bu durumda önizlemede uyarı görür.
- Çip dokunuşu duyuruyu "okundu" yapar; ayrıca tek başına tıklama olayı olarak ölçülür (bkz. 9).
- Bir duyuruda birden çok çip olabilir; aynı hedef birden fazla kez kullanılabilir.

### 4A.2 Veri modeli — token tabanlı (dil başına konum)

Metin içi buton **metne gömülü token + hedef satırı** olarak tutulur. Bunun sebebi: Türkçe, Arapça ve İngilizce cümlelerde butonun dil bilgisi olarak doğru yeri farklıdır; tek bir "buton pozisyonu" sayısı çok dilli sistemde çalışmaz.

- `announcement_links` (Bölüm 10'daki tablo) her bağlantı/buton/çip için bir satır tutar ve şu alanlarla genişler:
  - `kind`: `inline` | `cta_button` | `link`
  - `token`: duyuru içinde benzersiz kısa kimlik (`a1`, `a2`, …) — client ve DB arasında tek köprü
  - `target_kind`: `route` | `in_app_web` | `external`
  - `target_key`: `ALL_FEATURES` anahtarı (ölçüm ve feature-control kontrolü için)
  - `target_route`, `web_url`
  - `labels`: JSONB, dil başına çip/buton metni `{ "en": "...", "tr": "..." }`
  - `icon`, `style` (`pill` | `underline` | `soft`), `position` (yalnızca blok tipi `cta_button` için)
- `announcement_translations.blocks` içinde paragraf metni token'ı taşır: `… hemen ⟦a1⟧ ile coin yükleyebilirsin …`. Sentinel olarak `⟦…⟧` kullanılır; kullanıcı klavyesinde üretilmesi mümkün olmayan bir çift, böylece metne kazara yazılamaz.
- Sunucu tarafı doğrulama (mevcut `site_announcement_blocks_valid()` deseni gibi, security-definer):
  - Metinde geçen her token'ın bir `inline` satırı olmalı; karşılıksız token → `invalid_blocks`.
  - Her `inline` satırı en az bir dilin metninde tam **bir kez** bulunmalı (kullanılmayan çip ve çift çip hataları yayın öncesi engellenir).
  - `target_kind = route` ise `target_route` statik ve katalogda olmalı; `external`/`in_app_web` ise HTTPS regex kuralı.
  - Blok JSON boyutu ve çip sayısı üst sınırlı (ör. duyuru başına 12 çip).
- RLS ve yazma yetkileri Bölüm 10'daki kurallarla aynı: `announcements.manage` + `admin_log`.

### 4A.3 Editör deneyimi (ADIM 1 ve ADIM 4'ün birleştiği yer)

React Native `TextInput` satır içi custom view desteklemez; bu yüzden editör **segmentli** kurulur ve sahte bir "inline pill" hissi verir:

- Uzun açıklama alanı, token sınır noktalarına göre dilimlenir: `TextInput` – `Pressable çip` – `TextInput` … Çip gerçek bir buton gibi görünür ve metnin arasında satır içinde akacak şekilde `flexWrap` ile yerleştirilir.
- İmleç konumuna ekleme: "Metne buton ekle" düğmesi, o anki aktif segment ve imleç indeksine token basar.
- Hedef seçici: `app/src/app/admin/banners.tsx`'teki hedef akışı aynen yeniden kullanılır — gruplar (`TARGET_GROUPS`), arama, seçilen hedefin etiketi ve "Dokununca X ekranı açılır." geri bildirimi. Yeni bir hedef listesi yazma.
- Çipe dokununca küçük eylem menüsü: **Hedefi değiştir · Taşı · Etiket · Sil**.
- Taşıma: "Taşı" seçilip metinde istenen noktaya dokunulunca token o noktaya taşınır (eski yeri silinir). Alternatif olarak çip basılı tutulup bırakılacak segment seçilebilir; sürükle-bırak zorunlu değil, dokun-dokun akışı mobilde daha güvenli.
- Dil sekmeleri: her dilin kendi token konumu ve kendi etiketi düzenlenir. Yeni dil eklendiğinde EN konumu kopyalanır, "konum gözden geçirilmeli" rozeti düşer; eksik etiket 2. bölümün fallback kuralına tabidir.
- Canlı uyarılar: hedef build'de yok, çip etiketi eksik, token karşılıksız, aynı hedef 4+ kez — editörde satır içi ikonla gösterilir, yayın butonu sunucu doğrulamasıyla da kilitlenir.

### 4A.4 Görsel kurallar

- Pill: metin boyutuyla uyumlu (~0.9 em yükseklik), tam yuvarlatılmış köşe, ince kenarlık, marka renklerinden yumuşak dolgu; koyu/açık tema ve 17 tema rengiyle uyumlu token'lar kullan.
- İç içe `Text` içinde ikon bileşeni çizmek iOS/Android'de riskli; çip içinde **unicode glyph** (ör. sondaki `›`) veya metin başında küçük nokta kullan. Ionicons yalnızca blok tipi butonlarda kullanılır.
- Dokunma alanı: dikey padding ile en az ~30 px; `accessibilityRole="button"` ve `accessibilityLabel` = "X ekranını aç"; tek elle erişilebilir olmalı.
- RTL (ar, fa): çip cümle akışında doğru tarafta durmalı, glyph yönü RTL'de simetrik olmalı; Arapça ve Farsça ile ayrıca test edilmeden tamamlanmış sayılmaz.
- Animasyon: çip, banner'daki ışık sistemiyle yarışmaz; yalnızca hafif nabız/opacity ile ilk bakışta fark edilir, azaltılmış hareket tercihinde sabit kalır.

### 4A.5 Önizleme ve simülasyon

- ADIM 7 önizlemesinde çipler, seçilen önizleme dilinin metninde, gerçek konumunda ve tıklanabilir çizilir.
- Yönetici önizlemede çipe dokununca taslak kaybolmasın: varsayılan davranış hedef adını gösteren toast ("Coin Yükle ekranı açılır") + "Canlı dene" seçeneğiyle gerçek navigasyon.
- Önizleme dili değiştiğinde çip konumunun dili nasıl takip ettiği görünür olmalı (aynı buton, farklı cümle içi konum).

### 4A.6 Kabul kriterleri (bu özellik için)

1. Yönetici Türkçe metinde butonu cümlenin ortasına koyabilmeli, İngilizce metinde başka bir noktaya koyabilmeli.
2. Kullanıcı çipe dokunduğunda hedef uygulama ekranı açılmalı; web hedefi uygulama içinde alttan açılmalı.
3. Hedef kapalı veya build'de yoksa çip düz metne dönmeli, hata/kırık ekran üretmemeli.
4. Token'sız/eksik çeviri durumunda 2. bölümün fallback kuralı çalışmalı.
5. Arapça ve Farsça'da çip akışı bozulmamalı.
6. Çip tıklaması istatistikte buton/linke dokunuş olarak ayrı sayılmalı.

---

## 5. MOBİL ADMIN – DUYURU YÖNETİM PANELİ

Mobil admin paneline yeni bölüm ekle: **Announcement Management / Duyuru Yönetimi** (`app/src/app/admin/…`, mevcut `AdminPage`, `AdminHeader`, `SectionCard`, `ChipBar`, `Sheet`, `StatusBadge` UI kit'iyle).

Ana yönetim ekranında gösterilecekler:

- Toplam duyuru sayısı; aktif, taslak, planlanmış, yayından kaldırılmış duyurular.
- Toplam gösterim; toplam tekil görüntülenme; toplam okunma; bağlantı tıklamaları.
- «YENİ» Toplam metin içi buton gösterimi ve tıklaması; en çok tıklanan çip hedefi.

Yönetici tüm duyuruları listeleyebilmeli, arayabilmeli, filtreleyebilmeli, düzenleyebilmeli ve arşivleyebilmelidir. Mobil ekranda rahat kullanılabilen, sade ve profesyonel arayüz tasarla.

Hedef kitle ve push gönderimi mevcut `official_broadcasts` RPC yüzeyi genişletilerek yapılmalı; ikinci bir kitle motoru yazma.

---

## 6. DUYURU HAZIRLAMA SAYFASI

Ekranı anlaşılır adımlara ayır.

### ADIM 1 – TEMEL BİLGİLER

- Duyuru başlığı, kısa açıklama, uzun açıklama, kategori, öncelik, görsel, video.
- «YENİ» Uzun açıklama alanı 4A.3'teki segmentli editördür: imleç konumuna metin içi buton ekleme, taşıma ve hedef seçme bu adımdan yapılır.

Duyuru kategorileri: Genel duyuru, Yeni özellik, Kampanya, Önemli bilgilendirme, Güvenlik bildirimi, Bakım ve sistem bildirimi, Etkinlik, Coin ve VIP kampanyası.

### ADIM 2 – DİL VE ÇEVİRİLER

Dil sekmeleri: English, Türkçe, Español, Português, Filipino, العربية, Français, Deutsch, diğer aktif uygulama dilleri (depo gerçekliği: 17 dil; listeyi `app/src/i18n/languages.ts`'ten al).

Yönetici her dilde başlık, kısa açıklama, detaylı içerik ve buton metnini ayrı ayrı düzenleyebilmeli. «YENİ» Ayrıca her dilde metin içi butonların **konumunu ve etiketini** ayrı ayrı düzenleyebilmeli.

Çeviri tamamlanma durumu gösterilmeli: English: Tamamlandı · Türkçe: Tamamlandı · Español: Eksik · Filipino: Taslak. «YENİ» Bir dilde çip hedefi eksik/çakışık ise durum "Eksik"tir.

### ADIM 3 – MEDYA YÜKLEME

Fotoğraf yükleme, video yükleme, birden fazla fotoğraf, medya sıralama, silme/değiştirme, fotoğraf ve video önizlemesi, dosya boyutu ve format kontrolü. Mobil cihazlardan dosya yükleme sorunsuz çalışmalı.

Medya depolamasında mevcut altyapıyı değerlendir: mevcut kampanya banner görselleri Supabase Storage public bucket'a, site duyuru görselleri de aynı desene yükleniyor; Cloudflare tarafı `sigo-web`/`cloudflare` worker'ları için kullanılıyor. **Mevcut medya sistemini analiz etmeden yeni ve gereksiz depolama altyapısı oluşturma.**

### ADIM 4 – BAĞLANTILAR

Duyuruya bir veya daha fazla bağlantı eklenebilmeli. Alanlar: bağlantı başlığı, URL, bağlantı türü, buton metni, açılış davranışı. Web, Instagram, TikTok, Facebook ve YouTube bağlantıları desteklenmeli.

«YENİ» Bu adımdaki her bağlantı hedefi metin içi buton olarak da kullanılabilir; iki yüzey tek `announcement_links` kaynağını paylaşır, kopya veri tutulmaz.

### ADIM 5 – HEDEF KİTLE

Tüm kullanıcılar / belirli ülkeler / birden fazla ülke / belirli uygulama dilleri / belirli kullanıcı grupları. Ülke ve dil filtreleri birlikte kullanılabilmeli (mevcut `p_filters` alan adlarıyla uyumlu tut).

### ADIM 6 – YAYIN AYARLARI

Hemen yayınla, taslak olarak kaydet, ileri tarihli yayınla, yayın bitiş tarihi, banner'da göster / gösterme, duyuru merkezinde göster, önemli duyuru olarak işaretle, acil bildirim olarak işaretle.

Zamanlanmış yayınlar güvenilir şekilde çalışmalı; saat dilimleri doğru yönetilmeli (mevcut `Europe/Istanbul` ve UTC deseniyle uyum; UI'da kullanıcıya UTC + yerel saat birlikte gösterilsin).

### ADIM 7 – ÖNİZLEME

Yayınlamadan önce gerçek uygulamadaki görünümü gösteren önizleme ekranı oluştur.

A. Ana ekran banner önizlemesi: ince banner, gerçek boyutlara yakın görünüm, parıltı animasyonu, metin kayma animasyonu, yeni duyuru bildirimi, tıklama davranışı.

B. Duyuru detay sayfası önizlemesi: başlık, açıklama, fotoğraf, video, bağlantılar, butonlar, tarih. «YENİ» Metin içi butonlar gerçek konumlarında ve tıklanabilir (4A.5).

Önizleme dilini değiştirebileyim: Türkçe seçildiğinde Türkçe, İngilizce seçildiğinde İngilizce içerik canlı görünmeli. Önizleme alanında animasyonu başlat, durdur ve yeniden oynat kontrolleri bulunmalı. Yayınla butonuna basmadan önce son onay ekranı göster.

---

## 7. ÖZEL ANİMASYON SİMÜLASYONU

Duyuru hazırlama panelinde ayrı bir animasyon önizleme/simülasyon alanı oluştur. Yönetici banner'ın nasıl görüneceğini yayınlamadan önce deneyebilmeli.

Simülasyon özellikleri: ışık geçişi, parıltı yoğunluğu, kenar ışığı, banner geçiş hızı, duyuru metni kayma hızı, yeni duyuru bildirim efekti, otomatik duyuru geçişi, fade geçişi, slide geçişi.

Hazır animasyon stilleri: 1. Soft Glow · 2. Premium Shine · 3. Neon Flow · 4. Aurora · 5. Elegant Pulse.

Bu animasyonlar yalnızca görsel simülasyon olarak kalmamalı; seçilen ayarlar gerçek mobil banner'da da uygulanmalı. Performans dostu animasyonlar kullan; gereksiz sürekli render, yüksek GPU tüketimi ve pil tüketimi oluşturma.

«YENİ» Metin içi butonlar banner animasyonu kadar dikkat çekmemeli: yalnızca opacity/haptik geri bildirimi, nabız ve ışık efektleri devre dışı; azaltılmış hareket tercihinde tamamen sabit.

---

## 8. YENİ DUYURU BİLDİRİM SİSTEMİ

Yeni duyuru yayınlandığında kullanıcıya uygun şekilde bildirim ver:

- Banner üzerinde yeni duyuru sayısı göster; kullanıcı duyuruyu açınca okundu durumunu kaydet; birden fazla yeni duyuru varsa sayıyı güncelle.
- Önemli duyurular farklı görsel işaretle gösterilsin; acil duyurular için yetkili yöneticilerin kullanabileceği ayrı bildirim yöntemi olsun.
- Uygulama içi bildirim ve push notification sistemlerini mevcut altyapıya uygun şekilde entegre et (`notifications` satırı + `push_queue` + `PushBridge`, `data.deep_link = /announcements/<id>`).
- Push bildirimlerini kullanıcı izinlerine ve mevcut bildirim tercihlerine saygılı şekilde kullan (`notification_preference_categories`). Her duyuruda otomatik push gönderme; admin hangi duyuruda push kullanılacağını seçsin.

---

## 9. İSTATİSTİK VE RAPORLAMA

Her duyuru için ayrı istatistik ekranı oluştur. Takip edilecek metrikler:

- Toplam banner gösterimi; tekil banner gösterimi.
- Duyuru detay sayfası görüntülenmesi; tekil kullanıcı görüntülenmesi.
- Okunma sayısı; okunma oranı.
- Bağlantı tıklaması; buton tıklaması.
- Ülkelere göre görüntülenme; dillere göre görüntülenme; günlük ve aylık performans.
- «YENİ» Metin içi buton gösterimi ve tıklaması, hedef ekran/bağlantı bazında (`target_key` kırılımı), çip konumu bazında değil.

Banner gösterimi, duyuru detay görüntülenmesi ve okunma birbirinden ayrı olaylar olarak kaydedilmelidir. Aynı kullanıcının tekrar tekrar açması tekil görüntülenme sayısını yapay olarak artırmamalıdır (oturum başına tek kayıt deseni: `markCampaignImpression` mantığı).

«YENİ» Olay tipleri: `announcement_shown`, `announcement_detail_viewed`, `announcement_read`, `announcement_link_tap`, `announcement_inline_action_tap` (alanlar: `announcement_id`, `link_id`, `target_key`, `target_kind`, `locale`, `country`, `slot`).

---

## 10. VERİTABANI VE GÜVENLİK

Mevcut Supabase veritabanını incele. Gereksiz tablolar oluşturma; var olan uygun yapıları genişlet (`official_broadcasts`, `feature_controls`, `admin_log`, `notifications`, `push_queue`).

İhtiyaç duyulan veri modelleri:

- `announcements`
- `announcement_translations` (dil başına `blocks` JSONB + token'lı metin + çeviri durumu)
- `announcement_media`
- `announcement_links` («YENİ» 4A.2'deki `kind`, `token`, `target_*`, `labels`, `style`, `position` alanlarıyla)
- `announcement_targets`
- `announcement_reads`
- `announcement_events`
- `announcement_settings`

İsimler mevcut mimariye göre uyarlanabilir. Migration'lar `supabase/migrations/` içinde sıradaki numara deseniyle (en son `20270228690000`) ve `announcements` nesnelerini tek dosyada, bağımlılık sırasına uygun yaz.

Güvenlik:

- RLS politikaları zorunlu; okuma RPC'leri `authenticated`, yazımlar security-definer + `announcements.view` / `announcements.manage`.
- Sadece yetkili adminler duyuru oluşturabilmeli; yetkisiz kullanıcılar duyuru yayınlayamamalı; yönetim API'lerine erişememeli.
- Medya yükleme yetkileri sınırlandırılmalı.
- Kullanıcılar yalnızca kendilerine açık duyuruları görebilmeli; okuma kayıtları güvenli tutulmalı.
- Admin işlemleri `admin_log` ile kaydedilmeli.
- «YENİ» Metin içi buton hedefleri serbest metin olarak kabul edilmemeli: yalnızca sunucudaki izinli rota/HTTPS adresiyle eşleşen `target_key` üzerinden yazılabilir; deep-link enjeksiyonu ve `javascript:`/`data:` şemaları reddedilmeli.

---

## 11. TASARIM KURALLARI

- Premium ve minimal; temiz beyaz yüzeyler; Sigo'nun mevcut marka kimliğine uyum.
- Kompakt kartlar; ince ikonlar; tutarlı boşluklar; küçük ve dengeli butonlar; gereksiz büyük başlıklar yok.
- Mobil öncelikli responsive tasarım; modern animasyonlar; kolay anlaşılır yönetim ekranları.
- Mevcut ana ekranın video profil kartlarını, ülke filtresini, coin alanını ve alt navigasyonunu bozma.
- Duyuru banner'ı mevcut ülke şeridinin hemen üstünde konumlandır.
- «YENİ» Metin içi butonlar tipografiyi bozmamalı: aynı satır yüksekliği, gövde metniyle uyumlu punto, en fazla tek vurgu rengi.

---

## 12. TEST VE TESLİM KRİTERLERİ

Geliştirmeyi tamamladığında aşağıdaki senaryoları gerçekten test et:

1. Admin Türkçe duyuru oluşturabilmeli.
2. Admin İngilizce çeviri ekleyebilmeli.
3. Türkçe kullanan hesap Türkçe duyuruyu görmeli.
4. İngilizce kullanan hesap İngilizce duyuruyu görmeli.
5. Bir dilde çeviri eksikse belirlenen fallback kuralı çalışmalı.
6. Fotoğraf yükleme çalışmalı.
7. Video yükleme ve oynatma çalışmalı.
8. Web ve sosyal medya bağlantıları doğru açılmalı.
9. Mobil admin panelinden duyuru hazırlanabilmeli.
10. Animasyon önizlemesi gerçek tasarımla uyumlu olmalı.
11. Yayınlanan duyuru ana ekranda görünmeli.
12. Yeni duyuru sayısı doğru güncellenmeli.
13. Okunma kayıtları doğru tutulmalı.
14. Eski duyurular tarih sırasıyla listelenmeli.
15. Ülke hedeflemesi doğru çalışmalı.
16. Zamanlanmış yayın doğru zamanda başlamalı.
17. Yayın bitiş tarihi geldiğinde duyuru doğru şekilde pasife alınmalı.
18. Yetkisiz kullanıcılar yönetim işlemi yapamamalı.
19. Farklı ekran boyutlarında tasarım bozulmamalı.
20. Mevcut Sigo özelliklerinde regresyon oluşmamalı.

«YENİ» Metin içi buton senaryoları:

21. Admin butonu Türkçe metinde istediği cümlenin arasına koyabilmeli ve sonradan başka bir konuma taşıyabilmeli.
22. Aynı duyurunun İngilizce metninde buton farklı bir konumda durabilmeli.
23. Çipe dokununca hedef uygulama ekranı açılmalı; hedef özelliği kapalı/build'de yoksa çip düz metne dönmeli.
24. Web hedefli çip uygulama içinde alttan açılan sayfada açılmalı, harici tarayıcıya gitmemeli.
25. Arapça ve Farsça'da çip akışı ve RTL hizası bozulmamalı.
26. Karşılıksız token veya karşılıksız çip yayını sunucu doğrulamasıyla engellenmeli.
27. Otomatik çeviri token'ları korumalı; bozarsa çeviri "Eksik" işaretlenmeli.
28. Çip tıklaması istatistiklerde ayrı ve tekilleştirilmiş sayılmalı.

Doğrulama komutları (depo gerçeği): uygulama `typecheck` + hedefli `eslint` (react-hooks kuralları nedeniyle geniş lint değil, ilgili dosyalarda hedefli çalıştır), `npm run i18n:verify` ile 17 dil kapsaması ve placeholder paritesi (mevcut ~3.500 hardcoded-Turkish uyarısı önceden var; kovalama, bozma), migration'lar için çevrimdışı Postgres harness'ı (`pg_net` / `pg_cron` migration'larını filtreleyerek), web SPA'ya dokunulduysa `admin` typecheck/build. Keşfet başlığına banner eklendiğinde mevcut `discover.campaign_banner` panosu ve coin çipiyle birlikte gerçek cihazda görsel kontrol yap.

Test edilmemiş özellikleri tamamlandı olarak raporlama.

---

## SON TALİMAT

Önce mevcut projeyi analiz et; 0. bölümdeki dosyaları ve RPC'leri yeniden yazma, üzerlerine ekle. Ardından veritabanı, backend, mobil uygulama ve mobil admin panelini birlikte ele al.

Sadece görsel bir demo hazırlama. Gerçek veritabanı, gerçek medya yükleme, gerçek yayınlama, dil seçimi, **metin içi buton ve gerçek navigasyon**, bildirim ve istatistik sistemiyle çalışan bir özellik geliştir.

Herhangi bir mevcut sistemi veya tabloyu değiştirmeden önce bağımlılıklarını kontrol et.

Nihai hedef: SigoChat içerisinde küçük, zarif, canlı parıltılı bir ana ekran duyuru banner'ı; arkasında tamamen yönetilebilir, çok dilli, medya destekli profesyonel bir Global Announcement Center ve duyuru metninin içinde istenen yere konan, dokununca ilgili özelliği açan butonlar.
