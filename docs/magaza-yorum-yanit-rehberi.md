# Mağaza yorum yanıt rehberi — Sigo

Hazırlık: 2026-12-25. Amacı: gelen yorumlara hızla ve politikalara uygun yanıt
vermek. Yanıtlar hem yazan kişi hem mağazada gezinen binlerce kişi için görünür;
puanı etkileyen en ucuz lever budur — coin ödüllü kampanya değil.

## 0) Sert kurallar (ikisini de ihlal etmek uygulamanın kaldırılmasına kadar gider)

- Yanıtta **puanı değiştirmesini/return almasını isteme** ("5 yıldızı geri ver",
  "yorumu sil" dahil). Play fake-engagement, Apple 3.2.2 ihlali.
- Yanıt karşılığı **coin/VIP/içerik teklif etme**. Çözüm teklif edebilirsin,
  ödülü şart olarak değil.
- **Bağlantı, e-posta, telefon yazma.** Play yanıtlarında URL'ler çalışmaz ve
  metinler otomatik filtreye takılabiliyor; yönlendirmeyi "uygulama içi Ayarlar >
  Yardım ve destek" ile yap.
- Kullanıcının adını/e-postasını yanıtta tekrarlama (KVKK/GDPR + store politikası).
- Uzunluk: **Play 350 karakter** (editör sayar, aşarsan göndermez). App Store
  yanıtları çok daha uzun olabilir ama Apple yanıtları yayından önce kontrol eder;
  kısa tutmak iki tarafta da avantaj. Aşağıdaki tüm şablonlar 350'ın altında.
- Ton: 2-4 cümle, sahiplenme + tek adımlık çözüm + isim imzası.

## 1) Nereye yazılır

- Play Console: `Kullanıcılar > Yorumlar` → yanıt verilmek istenen satır.
  (Gömülü tarayıcıda panel mount olmadığı için bu ekran **senin açtığın Browser
  paneliyle** ya da elle doldurulur; şablonları kopyala-yapıştır yapabilirsin.)
- App Store Connect: `Users and Access` değil → `Apps > Sigo > Ratings and Reviews`
  → yanıtla. (iOS 1.2.x incelemede olduğu için yeni iOS yorumları zaten az.)
- Politika ihlali olan yorumlar (spam, nefret, kişisel veri, konuyla ilgisiz)
  Play'de "Şikâyet et" ile kaldırma talebi edilebilir; App Store'da "Report a
  Problem" üzerinden. Kaldırma talebini çözüm yerine kullanma, önce yanıtla.

## 2) Şablonlar

### 2.1 Olumlu (4-5 yıldız)

TR:
```
Teşekkürler! Görüşme deneyiminin bu kadar iyi olması bizim için büyük motivasyon.
Yaşadığın bir aksaklığı ya da eksik gördüğün bir özelliği Ayarlar > Yardım ve
destek ekranından yazarsan doğrudan ekibe ulaşır. Sigo Ekibi — Soner
```

EN:
```
Thank you! Hearing that your calls went well is the best signal for us. If you ever
spot something missing or broken, Settings > Help & support reaches our team directly.
Sigo Team — Soner
```

### 2.2 Olumlu ama yakınmalı (3-4 yıldız)

TR:
```
Geri bildirimin için teşekkürler, samimiyetle okuduk. Bahsettiğin konuyu ürün
listemize aldık; sıradaki sürümde takibe alacağız. Detay paylaşırsan (Ayarlar >
Yardım ve destek) tam olarak neyi kastettiğini çözüp hızla düzeltmek isteriz.
```

EN:
```
Thanks for the honest feedback — we read every one. Your point is on our product
list and we will pick it up in an upcoming release. Share the detail in Settings >
Help & support and we will reproduce it and fix it quickly.
```

### 2.3 Coin/satın alma sorunu (1-2 yıldız, en kritik kategori)

TR:
```
Üzgünüz, ödediğin coin hemen görünmeli. Mağazadan gelen işlem kayıtlarımızda
duruyor; Ayarlar > Yardım ve destek ekranından bir talep aç, aynı cihazda
bekleyen işlemi otomatik yeniden doğruluyoruz. Çözülmeden bırakmayız. Sigo Ekibi
```

EN:
```
Sorry about that — paid coins should appear right away. The store transaction is
recorded on our side. Open a ticket in Settings > Help & support and we will
re-verify the pending purchase on the same device. We will not leave it unresolved.
```

### 2.4 Hesap kapatıldı / erişim engeli (1-2 yıldız)

TR:
```
Hesabınla ilgili kararı yeniden incelettirebiliriz. Ayarlar > Yardım ve destek
ekranından "hesabım" konusuyla bir talep aç; inceleme sonucunu ve itiraz yolunu
yazılı olarak bildiriyoruz. Yanlış bir eşleşme varsa aynı gün düzeltiyoruz.
```

EN:
```
We can have that decision reviewed. Open a ticket about your account in Settings >
Help & support and we will send you the outcome and the appeal path in writing. If
it was a wrong match, we fix it the same day.
```

### 2.5 Sahte profil / dolandırıcı şikâyeti (1-2 yıldız)

TR:
```
Bu ciddiye aldığımız bir konu. Profil raporla: rapora eklediğin ekran görüntüsü
moderasyon kuyruğunu hızlandırır. Onaylanan hesaplarda coin iadesi ve kalıcı
engelleme uygulanıyor. Yardım için Ayarlar > Yardım ve destek. Sigo Güvenlik Ekibi
```

EN:
```
We take this seriously. Please report the profile — a screenshot in the report
speeds up moderation. Confirmed accounts are permanently removed and coins are
refunded. Reach us in Settings > Help & support. Sigo Trust & Safety
```

### 2.6 Arama kalitesi / bağlantı sorunu (1-2 yıldız)

TR:
```
Görüntülü aramdaki donma için üzgünüz. Sürüm notlarımızda arama kararlılığına
düzeltmeler koyduk; lütfen uygulamayı güncel sürüme al. Hâlâ oluyorsa Ayarlar >
Yardım ve destek ekranından yaz: cihaz, ülke ve saat bilgisiyle iz sürüyoruz.
```

EN:
```
Sorry about the call freezing. We shipped call-stability fixes, so please update to
the latest version. If it still happens, tell us via Settings > Help & support —
device, country and the time help us trace the exact session.
```

### 2.7 Fiyat pahalı (1-3 yıldız)

TR:
```
Coin fiyatlarını geri bildiriminizle ayarlıyoruz: daha küçük giriş paketleri
eklendi ve görüşme başına harcama şeffaf görünür durumda. Yine de pahalı
bulduğun bir şey varsa Ayarlar > Yardım ve destek ekranından yaz, hangi pakette
neyi beklediğini not alıyoruz.
```

EN:
```
We tune coin pricing based on this feedback: smaller entry packs were added and
per-call spending is now visible. If something still feels expensive, write to us in
Settings > Help & support and tell us which pack and what you expected.
```

### 2.8 Kısa/kimliksiz olumsuz (1 yıldız, metin yok)

TR:
```
Yorumun ayrıntı içermediği için tam olarak neyi düzelteceğimizi bilemedik.
Yaşadığın sorunu Ayarlar > Yardım ve destek ekranından yazarsan aynı gün
bakıyoruz. Sigo Ekibi
```

EN:
```
The review has no details, so we cannot tell what to fix. If you describe the issue
in Settings > Help & support we will look at it the same day. Sigo Team
```

### 2.9 Uygulama mağazası dışı kanal talebi (gölge ban vb. iddialar)

TR:
```
Dağıtım kanalıyla ilgili iddianı inceledik; mağaza tarafında kısıtlama yok,
uygulama güncellemeler hâlâ yayında. Sorunun kaynağı cihaz ayarları olabilir:
Ayarlar > Yardım ve destek ekranından yaz, birlikte bakalım.
```

EN:
```
We checked the distribution claim: there is no store restriction and updates are
still being served. It may be a device setting. Message us in Settings > Help &
support and we will look into it together.
```

## 3) Ritüel ve ölçüm

- SLA: yeni yorumlara **48 saat** içinde yanıt. 1-2★ ise aynı gün talep açıldı mı
  diye destek kutusuyla eşleştir.
- Haftada bir not et: Play puanı, yeni yorum sayısı, yanıtlanan/yüzde. Play
  Console'un Yorumlar ekranındaki sayılar + `store_review.requested` olayları
  birlikte okunursa dialogun gerçekten yorum ürettiği görülür.
- 1.2.2 (görüşme sonrası native dialog) yayında; satın alma anı ve Ayarlar
  kısayolu bir sonraki build ile gelir. Build'ler arasında metin değişikliği
  gerekmez, şablonlar sürümden bağımsız.

## 4) Kaynaklar

- Google Play Developer API — Reply to Reviews: https://developers.google.com/android-publisher/reply-to-reviews
- Play 350 karakter yanıtlar: https://aso.dev/google-play/metadata/reviews/
- Apple yanıt limiti/incelemesi: https://replient.ai/en/blog/respond-to-app-store-reviews
