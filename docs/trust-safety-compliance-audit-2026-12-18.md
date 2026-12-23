# SİGO — Trust & Safety, Adult Content Compliance & Payment Policy Audit

Tarih: 18 Aralık 2026 · Kapsam: Sigo mobil uygulaması, admin panelleri, Supabase veritabanı/RPC katmanı ve sigochat.com statik hukuk sayfaları.

> Durum etiketleri:
> - **Canlı**: Sistemde hâlihazırda çalışıyor.
> - **Yerel — canlıya bekliyor**: Kod/migration/politika hazırlandı ve çevrimdışı test edildi; canlı veritabanına uygulanmadı.
> - **Açık**: Henüz çözülmedi.

---

## 1. Yönetici özeti

- Mevcut hukuk metinleri (terms, privacy, child-safety, agency-terms, refund-policy) incelendi; yeni 9 politika (A–J) yazıldı ve CMS + statik web sayfalarına eklendi (EN + TR; diğer 15 dil yapısı destekliyor ancak yeni politikaların çevirileri henüz girilmedi).
- Çelişki düzeltmeleri yapıldı: iade politikasındaki "harcanan coin asla geri alınmaz / iade edilemez" ifadeleri canlı negatif bakiye + geri alma mekanizmasıyla uyumlu hale getirildi (EN/TR); gizlilik politikasına KYC/kimlik doğrulama ve güvenlik kayıtları bölümü eklendi (EN/TR); kullanımdan kaldırılan sohbet konum mesajı ifadeleri düzeltildi; uygulama fallback metinlerindeki `destek@litxtech.com` → `support@litxtech.com` ve "kimlik belgesi toplanmaz" ifadesi güncellendi.
- Teknik güvenlik özellikleri (yerel, test edilmiş): yükleme öncesi rıza (istemci onayı + RPC + DB trigger), politika değişikliği re-consent ekranı, hesapsız kaldırma talep formu (web) + RPC, moderatör kaldırma kuyruğu (web admin), şikâyet SLA/öncelik/olay geçmişi, admin SLA özeti.
- 3 migration canlıya uygulandı (18 Aralık 2026, 10:32 UTC) ve `supabase_migrations.schema_migrations`'a kaydedildi; statik web sayfaları sigochat.com'a deploy edildi (Worker Version ID `c5b2a8d7-c944-4eae-99e9-60be44d42d36`).
- **Bu çalışmada yapılmayan / açık kalan**: yeni mobil uygulama sürümünün derlenip mağazalara yayılması (onay kapısı ve yükleme rıza kutusu istemci kodunda var, mevcut kurulu sürümde yok; DB'deki yükleme rızası trigger'ı `trust.content_consent_required` feature flag'i varsayılan **kapalı** olduğu için eski istemcilerde yüklemeyi kırmaz, yeni sürüm yayıldıktan sonra açılmalı), mobil admin kaldırma kuyruğu, 15 dilde iade/gizlilik/şartlar çevirisi, Epoch 12 sayfalık kaynak dokümanı (repoda yok — soru numaraları uydurulmadı), gerçek yaş doğrulama sağlayıcısı entegrasyonu (sözleşme yok, yapılmadı).

---

## 2. Mevcut sistem envanteri (inceleme sonucu)

| Alan | Mevcut durum |
|---|---|
| Yaş kapısı | 18+ beyanı + doğum tarihi; sunucu taraflı yaş kontrolü. Herkes için erişim öncesi belge/yaş doğrulama yok. |
| Kimlik doğrulama | KYC altyapısı var (`kyc_documents`: id_front/id_back/selfie/address_proof/other; özel depolama; yalnızca yetkili incelemesi). Şüpheli hesap/çıkarım/doğrulama başvurusu için kullanılıyor. Harici yaş/ID doğrulama sağlayıcısı sözleşmesi yok. |
| İçerik moderasyonu | Metin tabanlı kural/anahtar kelime filtresi + insan incelemesi. Üretken yapay zekâ moderasyonu yok. |
| Canlı yayın | Yok. |
| Yapay zekâ içerik üretimi | Yok (yalnızca mesaj çevirisi mevcut). |
| Şikâyetler | `reports` tablosu ve admin Reports sayfası vardı; öncelik/SLA/olay geçmişi yoktu. |
| Kaldırma talebi (hesapsız) | Yoktu (içerikteki kişi/temsilci/tanık hesap açmadan talep oluşturamıyordu). |
| Yükleme rızası | Fotoğraf/video yüklemede yazılı rıza kaydı ve zorunlu onay yoktu. |
| Politika değişikliği onayı | `legal_policy_acceptances` altyapısı vardı; uygulama içi zorunlu onay ekranı yoktu. |
| Ödeme/iade | Coin satın alma + negatif bakiye/geri alma akışı canlı (migration `20270222100000`). İade politikası metni bununla çelişiyordu. |
| KYC & çekim | KYC, kazanç ve para çekme akışı mevcut (`earnings-payout` politikası bunları yansıtır). |
| Denetim kaydı | `admin_audit_log` mevcut; kaldırma kararları buraya yazılıyor. |
| Yasal CMS | `legal_policies` + `legal_policy_translations` (17 dil kısıtı), admin Policies sayfası, mobil `LegalPolicyScreen`. |

---

## 3. Tespit edilen çelişkiler ve yapılan düzeltmeler

| # | Çelişki | Düzeltme | Durum |
|---|---|---|---|
| 1 | İade politikası: "coin harcandıysa iade edilemez" / "iade alıcı veya kazanandan asla geri alınmaz" ↔ canlı sistemde iade sonrası kazanç geri alma ve alıcı bakiyesinin eksiye düşmesi | `refund-policy` EN/TR metni güncellendi (bölüm 4 alt maddesi + kısa özet + SSS + giriş). 15 dilin çevirisi açık. | Migration hazır — canlıya bekliyor |
| 2 | Gizlilik politikası KYC/kimlik belgesi toplandığını hiç anlatmıyordu | `privacy` EN/TR'ye "Identity verification, KYC and safety records" bölümü eklendi; statik `/legal/privacy` HTML'e 14. bölüm eklendi | Migration + statik dosya hazır — canlıya/deploy'a bekliyor |
| 3 | Uygulama fallback metni "kimlik belgesi veya selfie bu aşamada toplanmaz" diyordu | 17 dilde `legal.privacySecurity` güncellendi | Yerel |
| 4 | Uygulama fallback e-postası `destek@litxtech.com` ↔ tüm politikalarda `support@litxtech.com` | 17 dilde e-posta düzeltildi | Yerel |
| 5 | Sohbet konum mesajı gönderimi 14 Ara 2026'da kaldırıldığı halde terms/privacy metinleri konum mesajı göndermeyi anlatıyordu | terms/privacy EN/TR'de ifadeler düzeltildi ("artık sunulmuyor; eski mesajlar görünür kalır") | Migration hazır — canlıya bekliyor |
| 6 | `legal.html` sayfası "yetkili sürümler LitxTech web sitesinde" diyordu | Güncel ifadeyle değiştirildi (bağlantılı politika metni esas) | Statik dosya — deploy bekliyor |
| 7 | Terms/privacy eski politikalara atıf yapmıyordu | `terms` EN/TR'ye 17. bölüm (politika listesi + yaş/kimlik doğrulama beyanı) eklendi | Migration + statik HTML hazır |
| 8 | Şikâyet SLA'sında kritik kategoriler de 24 saat terminliydi | Kritik öncelikli yeni şikâyetler için termin 4 saat; SLA özeti panelde | Yerel migration (test edildi) |

---

## 4. Politikalar A–J

Her politika için: önceki durum → eklenen/eksik kapatılan içerik → gereken teknik özellik. Tüm metinler gerçek sistem durumunu anlatır; olmayan özellik iddia edilmez.

| Politika (slug) | Önceki durum | Eklenen / düzeltilen | Teknik karşılık |
|---|---|---|---|
| **A. Adult Content & Acceptable Use** (`adult-content`) | Kısmi (terms madde 4, child-safety) | Yasak kategoriler (CSAM, rıza dışı içerik, ticaret, ensest, hayvan, fuhuş, taklit, dolandırıcılık), yaptırım seviyeleri, rıza, bildirim/itiraz, delil | Raporlama nedenleri + admin moderasyon; yükleme rızası |
| **B. Age Verification & Child Safety** (`age-verification`) | child-safety vardı; yaş doğrulama politikası yoktu | 18+ beyanı + sunucu yaş kontrolü; her kullanıcı için erişim öncesi doğrulama olmadığı açıkça yazıldı; şüphe halinde KYC; harici sağlayıcı olmadığı; acil çocuk güvenliği kanalı; 4 saat hedef | `child_safety` kritik öncelik + 4 saat SLA, in-app neden, web kaldırma formu |
| **C. Consent, Image & Video Rights** (`image-consent`) | Yoktu | Yükleme öncesi rıza beyanı, üçüncü kişi rızası, rıza geri çekme/kaldırma, yasak içerik | Yükleme öncesi onay (istemci + RPC + DB trigger), takedown |
| **D. Human Trafficking & Anti-Exploitation** (`anti-trafficking`) | Yoktu | Sömürü/ticaret tanımları, bildirim yolları, delil koruma, kolluk işbirliği | `trafficking` kritik kaldırma hedefi (4 saat), raporlama |
| **E. Content Moderation & Enforcement** (`moderation-enforcement`) | Kısmi (terms madde 10) | İnceleme süreci (24 saat hedef, kritik öncelik), yaptırım kademeleri, itiraz, kayıt saklama, kural tabanlı filtre (AI moderasyon değil) | `reports` priority/due_at/first_response_at, `report_events`, admin SLA özeti + öncelik sütunu |
| **F. Complaint, Takedown & Appeals** (`complaints-appeals`) | Yoktu | Hesapsız kaldırma formu, 24 saat / kritik 4 saat hedef, mükerrer kayıt engeli, günlük 5 talep sınırı, itiraz (5 iş günü normal hedef), karar kaydı | `content_takedown_requests` + `submit_takedown_request` (anon), `admin_list/decide_takedown_request`, web `/report-content`, admin Kaldırma Talepleri sayfası |
| **G. Payment Card & Virtual Coins** (`virtual-coins`) | Kısmi (refund-policy) | Coin satın alma, faturalandırma, iade/ters ibraz (negatif bakiye dâhil), yasak ödeme faaliyetleri, harcama limitleri | Mevcut coin defteri + iade akışı; politika bağlantıları cüzdanda |
| **H. Earnings, Payout & KYC** (`earnings-payout`) | Kısmi (agency-terms) | Kazanç, komisyon, çekim kuralları, KYC şartları ve veri işleme, vergi/uyum, şüpheli işlem | Mevcut KYC + çekim akışı; gizlilik metniyle uyumlu |
| **I. Privacy & Data Protection** (`privacy` — güncellendi) | Vardı, KYC ve trust kayıtları eksikti | KYC verileri, güvenlik/şikâyet kayıtları, misafir kaldırma talebi verileri, konum mesajı düzeltmesi | KYC özel depolama; `content_takedown_requests` RLS kapalı / yalnız RPC |
| **J. Marketing & Advertising** (`marketing`) | Yoktu | Reklam/promosyon kuralları, izinli iletişim, yanıltıcı iddia yasağı, üçüncü taraf reklam ağları yok beyanı | Mevcut bildirim tercihleri; yeni reklam altyapısı eklenmedi |

Kaynak dosya: `sigo-web/public/legal/*.html` ve `sigo-web/public/legal/tr/*.html` (18 sayfa), CMS seed: `supabase/migrations/20270224100000_trust_safety_legal_policies.sql`.

---

## 5. Teknik özellikler (1–14) durum tablosu

| # | İstenen özellik | Yapılan | Durum |
|---|---|---|---|
| 1 | Fotoğraf/video yüklemeden önce açık rıza | `feed/new.tsx` ve `private-photos/new.tsx`: onay kutusu zorunlu; `accept_content_consent` RPC; `feed_posts`/`private_photos` üzerinde `enforce_content_consent` trigger (`content_consent_required`); trigger `feature_controls.trust.content_consent_required` bayrağına bağlı | Canlı DB; bayrak varsayılan **kapalı** — yeni uygulama sürümü yayılınca açılmalı |
| 2 | Politika değişikliğinde yeniden onay | `PolicyConsentGate` modalı (`_layout.tsx` içinde); `get_pending_legal_consents` + `accept_legal_policies`; gerekli slug'lar: terms, privacy, adult-content, virtual-coins, earnings-payout, complaints-appeals | DB canlı; istemci ekranı yeni uygulama sürümüyle gelir |
| 3 | Kullanıcı içerik şikâyeti | Mevcut şikâyet + yeni nedenler (`child_safety` acil, `non_consensual`, `threats`); DB enum uyumlu | Yerel |
| 4 | Mağdurun hesapsız kaldırma talebi | Web formu `/report-content` + anon RPC (e-posta + içerik bazlı 24 saat mükerrer engeli, saatte 5/gün sınırı); durum sorgusu | Yerel — deploy/migration bekliyor |
| 5 | Moderatör şikâyet kuyruğu | Admin Reports: SLA özet kartı (açık, geciken, yaklaşan, kritik), öncelik/SLA sütunu; yeni `/takedowns` sayfası (durum filtresi, inceleme modalı) | Web admin yerel; **mobil admin kuyruğu Açık** |
| 6 | Acil çocuk güvenliği kategorisi | `child_safety`/`minor_suspicion` → `priority=critical`, 4 saat termin; takedown'da `minor_safety` kritik 4 saat | Yerel |
| 7 | Moderasyon geçmişi / denetim | `report_events` (created / status_changed / priority_changed); takedown kararları `admin_audit_log`'a `takedown.*` | Yerel |
| 8 | Şüpheli hesap için kimlik doğrulama talebi | Mevcut KYC/identity verification akışı ve politikada beyan; admin tarafında yeni bir "doğrulama talep et" aksiyonu eklenmedi | Mevcut altyapı; **admin tetikleme UI'ı Açık** |
| 9 | Hesap kısıtlama / kalıcı kapatma | Mevcut admin ban/kısıtlama akışı; değiştirilmedi | Canlı |
| 10 | 24 saat SLA takibi | `reports.due_at/first_response_at/priority`; `admin_report_sla_overview()`; takedown `due_at` + gecikme rozeti | Yerel |
| 11 | Moderatör işlem kayıtları | `admin_audit_log` + `report_events` | Yerel |
| 12 | Ödeme/çekimlerde KYC | Mevcut çekim/KYC kuralları; politikada açıklandı | Canlı |
| 13 | Admin geçmişi | Mevcut kullanıcı detayı/denetim kaydı; değiştirilmedi | Canlı |
| 14 | Yasal bildirim / delil koruma | Politikada taahhüt; `content_takedown_requests` ve `report_events` tabloları; silme akışlarında moderasyon kayıtlarının korunması politikada yazılı | Yerel; **hesap silme akışının bu kayıtlara etkisi hukuk/teknik inceleme gerektirir (Açık)** |

### Migration özeti (canlıya uygulanacak)

1. `20270223100000_trust_safety_compliance.sql` — `legal_policy_acceptances`, `accept_legal_policies`, `get_pending_legal_consents`; `content_consent_acceptances`, `accept_content_consent`, trigger'lar; `reports` yeni kolonlar + `report_events` + trigger'lar + `admin_report_sla_overview`; `content_takedown_requests` + `submit_takedown_request` + `get_my_takedown_requests` + `admin_list_takedown_requests` + `admin_decide_takedown_request`; `admin_list_reports` yeni sürüm (priority/due alanları ve sıralama).
2. `20270224100000_trust_safety_legal_policies.sql` — 9 yeni politika (published) + EN/TR çevirileri.
3. `20270225100000_trust_safety_legal_reconciliation.sql` — refund-policy, privacy, terms EN/TR güncellemeleri (idempotent).

Bu migration'lar 18 Aralık 2026 10:32 UTC'de canlıya uygulandı, `supabase_migrations.schema_migrations`'a kaydedildi ve canlıda doğrulandı (RLS açık, anon/authenticated tablo yetkisi yok, RPC grant'leri yerinde, 9 politika published + 18 çeviri, tetikleyiciler aktif, `admin_list_reports` güncel). Uygulama sonrası eski istemcilerin yüklemesini kırmamak için rıza trigger'ı `feature_controls.trust.content_consent_required` (varsayılan `false`) bayrağına bağlandı; bu değişiklik `20270223100000` dosyasına da yansıtıldı.

---

## 6. Epoch 12 sayfalık Adult Content Merchant Standards formu

**Kaynak doküman repoda/çalışma alanında bulunamadı.** Bu nedenle soru numaraları ve orijinal soru metinleri bu raporda **yoktur**; uydurulmamıştır. Aşağıdaki tablo yalnızca kullanıcının verdiği konu başlıklarına dayalı hazırlık tablosudur; gerçek form geldiğinde her satır ilgili soru numarasıyla eşlenmelidir.

| Konu (soru no: eksik) | Gereksinim | Mevcut sistem | Boşluk | Değişiklik ihtiyacı | Politika bağlantısı | Teknik özellik | Durum |
|---|---|---|---|---|---|---|---|
| İçerik sağlayıcı sözleşmesi | Adult içerik sağlayanlarla yazılı şartlar | Terms + yeni Adult Content, Consent, Earnings politikaları | Özel "Content Provider Agreement" başlıklı ayrı sözleşme yok | Hukuk onayıyla ayrı sözleşme/ek madde | terms, adult-content, earnings-payout | Kabul kaydı (`legal_policy_acceptances`) | Açık (hukuk) |
| Yazılı rıza | Görüntülenen her kişiden yazılı rıza | Yüklemede onay kutusu + `content_consent_acceptances` kaydı | Kişi bazlı rıza formu/evrakı ve rıza kaydı yok | Yükleme akışında kişi beyanı/imzası veya belge yükleme | image-consent | `accept_content_consent`, DB trigger | Kısmi (yerel) |
| İçerik sağlayıcının kimlik/yaş doğrulaması | Yükleyenin kimliği ve 18+ doğrulaması | 18+ beyanı + KYC altyapısı (şüpheli/çekim durumlarında) | Her içerik sağlayıcı için zorunlu değil | Zorunlu doğrulama akışı + sağlayıcı seçimi | age-verification, earnings-payout | KYC belge/selfie, manuel inceleme | Kısmi |
| Üçüncü taraf ID doğrulaması | Bağımsız doğrulama | Yok (harici sağlayıcı sözleşmesi yok) | Tamamen eksik | Sağlayıcı seçimi, sözleşme, entegrasyon | age-verification, earnings-payout | Yok | Açık |
| Yayın öncesi içerik incelemesi | Yüklemeden önce moderasyon | Yok (gönderi yayınlanıyor, şikâyet sonrası inceleniyor) | Eksik | Pre-mod kuyruğu veya otomatik tarama | moderation-enforcement | `feed_posts` durum akışı eklenmesi gerekir | Açık |
| Gerçek zamanlı izleme | Canlı izleme | Canlı yayın yok; mesaj/çağrı içeriği otomatik izlenmiyor | Eksik | Kapsam kararı + araç | moderation-enforcement | Yok | Açık |
| Şikâyetlerin 5 iş günü içinde çözümü | Yanıt süresi | Şikâyet 24 saat (kritik 4 saat); itiraz normalde 5 iş günü hedefi | Şikâyet için 5 iş günü taahhüdü yok (24 saat daha sıkı) | Formda hedef süreleri netleştir | complaints-appeals | `due_at`, SLA özeti | Hazır (politika + yerel teknik) |
| Yasa dışı içeriğin derhal kaldırılması | Acil kaldırma | Kritik kaldırma 4 saat hedefi; acil kategoriler kritik | 7/24 nöbetçi ekip yok; "derhal" taahhüdü süreçle sınırlı | Nöbet/eskalasyon prosedürü | adult-content, moderation-enforcement | Kritik öncelik + admin bildirimi | Kısmi |
| Rıza geri çekme / kaldırma | Hesapsız talep | Web formu + admin kuyruğu | Canlıya uygulanmadı | Deploy + migration | complaints-appeals, image-consent | `submit_takedown_request` | Hazır (yerel) |
| Erişim öncesi yaş doğrulaması | Her kullanıcı için 18+ doğrulama | 18+ beyanı; erişim öncesi doğrulama yok | Eksik | Sağlayıcı/mevzuat kararı | age-verification | Yok | Açık |
| İnsan ticareti önleme | Politika + bildirim + eğitim | Politika + kritik kategori | Bağlı hesap/cihaz tekrarı tespiti yok | Risk kuralları | anti-trafficking | `trafficking` kritik | Kısmi |
| Çocuk sömürüsüyle mücadele | CSAM tespiti/ihbarı | Yasak + kritik öncelik + kolluk/NCMEC politika taahhüdü | Otomatik CSAM hash eşleştirme (PhotoDNA vb.) yok | Sağlayıcı/araç kararı | age-verification, child-safety | Yok | Açık |
| 7 günlük ödeme şeması inceleme hesabı | Yeni merchant risk incelemesi | Başvuru/hesap sahibi süreci | Bu çalışma kapsamında erişim yok | Ödeme kuruluşu süreci | virtual-coins, earnings-payout | Yok | Açık (operasyonel) |

---

## 7. Yaş doğrulama yöntemleri araştırması

### Teknik gereksinimler
- **Mevcut**: 18+ öz-beyan + doğum tarihi + sunucu tarafı yaş kontrolü; şüpheli durumlarda belge (ön/arka) + selfie ile manuel KYC.
- **Eklenebilir (sağlayıcı/sözleşme gerektirir)**: otomatik belge doğrulama + canlılık (liveness) testi; mağaza/cihaz yaş sinyalleri (ör. App Store/Google Play yaş aralığı API'leri); yüz tabanlı yaş tahmini (biyometrik veri riski nedeniyle önerilmez); kredi kartı/banka doğrulaması. Hiçbiri şu anda entegre değildir.
- **Maliyet/operasyon**: manuel KYC ölçeklenmez; erişim öncesi doğrulama tüm kullanıcılar için zorunlu tutulursa dönüşüm düşer ve sağlayıcı maliyeti doğar. Mevcut kural: risk bazlı doğrulama.

### Hukuki gereksinimler (özet — avukat teyidi gerekir)
- **Türkiye**: 18+ içerik erişimi, KVKK kapsamında biyometrik/kimlik verisi işleme, 5651 ve TCK ilgili maddeleri, BTK erişim engelleme riskleri; içerik kaldırma ve ihbar yükümlülükleri. Yürürlükteki yaş doğrulama düzenlemeleri değişebildiğinden güncel mevzuat kontrolü gerekir.
- **Birleşik Krallık**: Online Safety Act kapsamındaki "highly effective age assurance" beklentileri ve Ofcom kodları (birincil öncelikli içerik için).
- **AB**: DSA, AVMSD ve GDPR (çocuk verileri), üye devlet yaş doğrulama kuralları; AB'nin dijital kimlik/cüzdan girişimleri.
- **ABD**: eyalet bazlı yaş doğrulama kanunları (ör. bazı eyaletlerde yetişkin içerik için kimlik doğrulama zorunluluğu) ve mahkeme kararları; mağaza derecelendirmeleri (18+).
- Sonuç: Epoch gibi ödeme şeması standartları erişim öncesi yaş doğrulaması ve üçüncü taraf ID doğrulaması bekleyebilir; bunlar ürün/hukuk kararı olmadan uygulanmadı ve politikada "yok" olarak dürüstçe yazıldı.

---

## 8. Açık maddeler

1. Migration'ların canlıya uygulanması ve `supabase_migrations.schema_migrations` kaydı (onay bekliyor).
2. Statik web sayfalarının (yeni 18 sayfa + `report-content.html/js` + güncellenen privacy/terms/legal.html) sigochat.com'a deploy'u.
3. 15 dilde refund-policy/privacy/terms eklerinin çevirisi.
4. Mobil admin paneline kaldırma kuyruğu + SLA özeti (web admin yapıldı, mobil yapılmadı).
5. Admin panelden "kimlik doğrulama talebi" oluşturma aksiyonu (altyapı var, UI yok).
6. Yayın öncesi moderasyon, CSAM hash eşleştirme, otomatik gerçek zamanlı izleme (yok).
7. Erişim öncesi yaş doğrulama ve üçüncü taraf ID doğrulama (yok; hukuk/ödeme şeması kararı gerekli).
8. Epoch 12 sayfalık kaynak formun sağlanması ve soru bazlı eşleme.
9. Hesap silme akışının moderasyon/kaldırma kayıtlarıyla etkileşiminin gözden geçirilmesi.
10. Politikada belirtilen "5 iş günü itiraz hedefi"nin operasyonel takibi (uygulamada ayrı SLA alanı yok; manuel takip).

## 9. Hukuki inceleme gerektiren maddeler

- Negatif bakiye / kazanç geri alma mekanizmasının tüketici hukuku ve kart şeması kurallarıyla uyumu; iade politikasındaki yeni dilin avukat onayı.
- `terms` ve `privacy` güncellemelerinin yürürlük ve bildirim usulü (re-consent zorunlu mu, hangi kullanıcılar için).
- KYC verilerinin saklama süresi, yurtdışı aktarımı ve aydınlatma metni.
- Yaş doğrulama yöntemi seçimi (beyan + risk bazlı KYC'nin hedef pazarlar için yeterliliği).
- Misafir kaldırma taleplerinde toplanan kişisel veriler (ad, e-posta) için aydınlatma/veri sorumlusu yükümlülükleri.
- Şirket yapısı/sorumlu şirketler ifadeleri (mevcut metinlerdeki Toprak Travel Tourism Agency ve LitxTech LLC atıfları) doğruluğunun teyidi.

## 10. Test sonuçları

Çevrimdışı Postgres (PGlite) harness `.tmp/star-check/trust-check.mjs` tüm migration'ları uygulayarak çalıştırıldı:

- 9 yeni politika yüklendi; `get_pending_legal_consents` bekleyen 6 zorunlu politikayı döndürdü; `accept_legal_policies` sonrası boş.
- `accept_content_consent` kaydı oluştu; rıza olmadan `private_photos` yükleme `content_consent_required` ile engellendi.
- `submit_takedown_request` anonim çağrı: kritik kategori 4 saat terminle kayıt açtı; aynı e-posta + içerik için ikinci çağrı `duplicate:true` döndü; `@kullanici` girişi normalize edildi.
- Şikâyet oluşturma: `priority` ve `due_at` doldu (`child_safety` → critical, +4 saat); `report_events` 'created' yazdı.
- Admin akışı: `admin_report_sla_overview` beklenen JSON'u döndürdü; `admin_list_takedown_requests` listeledi; çözüm notu olmadan karar `resolution_required` ile reddedildi; notla karar verildi ve `admin_audit_log`'a `takedown.resolved` yazıldı; `admin_list_reports` yeni sürümü çalıştı.
- `20270225100000` ayarlama migration'ı iki kez uygulandı (idempotent), iade politikasındaki çelişkili ifadeler EN/TR'de kalmadı.
- Admin SPA `npm run build` başarılı. Mobil `npx tsc --noEmit`: yalnızca önceden var olan `src/features/admin/agency/PartnerApplicationsTab.tsx` (149, 255) hataları; yeni dosyalarda hata yok.
- Mobil uygulama cihaz/emülatörde çalıştırılıp yeni onay ekranları uçtan uca test edilmedi; migration canlıya uygulanmadığı için canlı RPC doğrulaması yapılmadı.

## 11. Yayın bağlantıları (deploy sonrası geçerli olacak)

- Hub: https://sigochat.com/legal
- Yeni politikalar: `/legal/adult-content`, `/legal/age-verification`, `/legal/image-consent`, `/legal/anti-trafficking`, `/legal/moderation-enforcement`, `/legal/complaints-appeals`, `/legal/virtual-coins`, `/legal/earnings-payout`, `/legal/marketing` (Türkçe: `/legal/tr/<slug>`)
- Kaldırma formu: https://sigochat.com/report-content
- Uygulama içi: Ayarlar → Tüm politikalar (`/legal`), yükleme ekranı rıza onayı, giriş sonrası politika onay kapısı.
