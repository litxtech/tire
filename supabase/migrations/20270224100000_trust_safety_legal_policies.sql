-- Trust & Safety / adult-content policy set (EN + TR) — legal CMS seed.
-- 2026-12-18. Idempotent: updates existing translations only when policy exists;
-- admin panelden sonradan düzenlenen içerikleri ezmemek için yalnızca yoksa ekler.

insert into public.legal_policies (slug, status, sort_order)
values
  ('adult-content', 'published', 40),
  ('age-verification', 'published', 45),
  ('image-consent', 'published', 50),
  ('anti-trafficking', 'published', 55),
  ('moderation-enforcement', 'published', 60),
  ('complaints-appeals', 'published', 65),
  ('virtual-coins', 'published', 70),
  ('earnings-payout', 'published', 75),
  ('marketing', 'published', 85)
on conflict (slug) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Adult Content & Acceptable Use Policy', $pol_en$This Adult Content & Acceptable Use Policy explains what is prohibited on Sigo and how we respond to violations. It forms part of our Terms of Service and applies to every profile, message, photo, video, call and payment.

Sigo is an adults-only (18+) platform. Sexual content between consenting adults may be shared only where it is legal, consensual, private and does not involve any prohibited category below. Nothing in this policy creates an entitlement to share explicit material; we may restrict or remove any content that exposes users or the platform to legal or payment-scheme risk.

## 1. Strictly prohibited activities

The following are prohibited on Sigo in any form (profile, feed, private photo, message, call, gift or payment):

- Any sexual content involving, depicting, promoting or suggesting a person under 18, including anime, drawings, AI-generated or digitally altered imagery.
- Child sexual abuse material (CSAM) and child sexual exploitation of any kind. We report such content to the relevant authorities where required by law.
- Non-consensual intimate images or videos, "revenge porn", hidden recordings, upskirting, or sharing private images without the depicted person's consent.
- Sharing another person's private image, identity, documents or personal data without authorisation.
- Human trafficking, sexual trafficking, forced labour, coercion, exploitation, threats, blackmail or physical violence.
- Sexual activity with animals or content promoting it.
- Incest content or content promoting incest.
- Any illegal sexual activity, including prostitution or sexual services offered or solicited through the app.
- Impersonation, fake profiles, stolen photos or false age or identity claims.
- Fraud, stolen payment methods, card testing, chargeback abuse or any attempt to defraud Sigo, its users or payment providers.

## 2. Consent and third parties

You may upload only content you own and have the right to share. Everyone visible or identifiable in a photo or video must have given valid consent to the recording and to its publication on Sigo. If a person withdraws consent, you must stop sharing the content and remove it on request. See our Consent, Image & Video Rights Policy.

## 3. Enforcement levels

Depending on severity and history, we may apply: (1) a content warning or education notice; (2) content removal; (3) temporary feature restrictions; (4) temporary account suspension; (5) an identity or age verification request; (6) permanent account closure; and (7) reporting to law enforcement or the relevant child-safety authority. Severe violations (child sexual exploitation, trafficking, non-consensual content) result in immediate removal, account restriction and, where legally required, external reporting without prior warning.

## 4. Reporting and appeals

Users can report profiles, posts, comments, private photos and calls in the app. A person whose image was shared without consent, or anyone acting for them, can submit a takedown request without a Sigo account through our Complaints, Takedown & Appeals Policy. Misuse of reporting is itself a violation.

## 5. Evidence and cooperation

We preserve reports, moderation decisions and related logs for safety investigations and legal obligations. We cooperate with law enforcement and card-scheme or acquiring-bank investigations where required by law. We do not sell or trade in user content.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'Yetişkin İçerik ve Kabul Edilebilir Kullanım Politikası', $pol_tr$Bu Yetişkin İçerik ve Kabul Edilebilir Kullanım Politikası, Sigo’da nelerin yasak olduğunu ve ihlallere nasıl müdahale ettiğimizi açıklar. Kullanım Koşulları’nın bir parçasıdır ve her profildeki, mesajdaki, fotoğraftaki, videodaki, aramadaki ve ödemedeki içeriğe uygulanır.

Sigo yalnızca yetişkinlere yönelik (18+) bir platformdur. Rıza gösteren yetişkinler arasındaki cinsel içerik yalnızca yasal, rızaya dayalı, özel olması ve aşağıdaki yasak kategorilerden birini içermemesi halinde paylaşılabilir. Bu politika açık içerik paylaşma hakkı doğurmaz; kullanıcıları veya platformu hukuki ya da ödeme kuruluşu riskine açan her içeriği kısıtlayabilir veya kaldırabiliriz.

## 1. Kesin olarak yasaklanan faaliyetler

Aşağıdakiler Sigo’da her biçimde (profil, akış, özel fotoğraf, mesaj, arama, hediye veya ödeme) yasaktır:

- 18 yaşından küçük bir kişiyle ilişkilendirilen, onu tasvir eden, destekleyen veya ima eden her türlü cinsel içerik; anime, çizim, yapay zekâ ile üretilmiş veya dijital olarak değiştirilmiş görseller dahil.
- Çocukların cinsel istismarı ve sömürüsü (CSAM). Bu tür içerikleri kanunen gerekli olduğunda ilgili makamlara bildiririz.
- Rıza dışı özel görüntü veya videolar, intikam amaçlı paylaşımlar, gizli kayıtlar, başkasının izni olmadan özel görüntülerini paylaşma.
- Başka bir kişinin özel görüntüsünü, kimliğini, belgelerini veya kişisel verisini izinsiz paylaşma.
- İnsan ticareti, cinsel amaçlı insan ticareti, zorla çalıştırma, zorlama, sömürü, tehdit, şantaj veya fiziksel şiddet.
- Hayvanlarla cinsel faaliyet veya bunu teşvik eden içerik.
- Ensest içerik veya ensesti teşvik eden içerik.
- Fuhuş veya uygulama üzerinden sunulan ya da talep edilen cinsel hizmetler dahil her türlü yasa dışı cinsel faaliyet.
- Başka birinin kimliğine bürünme, sahte profil, çalıntı fotoğraf, yanlış yaş veya kimlik beyanı.
- Dolandırıcılık, çalıntı ödeme yöntemleri, kart deneme, haksız chargeback veya Sigo’yu, kullanıcıları ya da ödeme kuruluşlarını dolandırmaya yönelik her girişim.

## 2. Rıza ve üçüncü kişiler

Yalnızca sahip olduğunuz ve paylaşma hakkınız bulunan içerikleri yükleyebilirsiniz. Fotoğraf veya videoda görünen ya da tanınabilen herkes, çekim ve Sigo’da yayımlanması için geçerli rıza vermiş olmalıdır. Bir kişi rızasını geri çekerse içeriği paylaşmayı bırakmalı ve talep üzerine kaldırmalısınız. Bkz. Görüntü, Video ve Açık Rıza Politikası.

## 3. Yaptırım seviyeleri

Ağırlığa ve geçmişe göre şu adımları uygulayabiliriz: (1) içerik uyarısı veya bilgilendirme; (2) içeriğin kaldırılması; (3) geçici özellik kısıtlaması; (4) geçici hesap askıya alma; (5) kimlik veya yaş doğrulama talebi; (6) kalıcı hesap kapatma; (7) kolluk kuvvetlerine veya ilgili çocuk güvenliği makamına bildirim. Ağır ihlaller (çocuk cinsel istismarı, insan ticareti, rıza dışı içerik) derhal kaldırma, hesap kısıtlama ve kanunen gerekli olduğunda önceden uyarı olmaksızın dışarıya bildirim ile sonuçlanır.

## 4. Bildirim ve itiraz

Kullanıcılar uygulama içinden profilleri, gönderileri, yorumları, özel fotoğrafları ve aramaları bildirebilir. Görüntüsü izinsiz paylaşılan kişi veya onun adına hareket eden herkes, Sigo hesabı olmadan da Şikâyet, Kaldırma ve İtiraz Politikası üzerinden kaldırma talebi gönderebilir. Bildirim sistemini kötüye kullanmak da ihlaldir.

## 5. Delil ve işbirliği

Güvenlik incelemeleri ve yasal yükümlülükler için şikâyetleri, moderasyon kararlarını ve ilgili kayıtları saklarız. Kanunen gerekli olduğunda kolluk kuvvetleri, kart kuruluşları ve edinen banka incelemeleriyle işbirliği yaparız. Kullanıcı içeriğini satmayız veya ticaretini yapmayız.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'adult-content'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Age Verification & Child Safety Policy', $pol_en$Sigo is strictly for adults aged 18 and over. This policy explains how we enforce that requirement today, what checks we do and do not perform, and how we respond to suspected minors.

## 1. Current age controls

- Every account must declare a date of birth during registration. Our server rejects sign-ups by anyone under 18 and blocks onboarding without a valid adult birth date.
- An age confirmation checkbox is required before an account can be completed.
- We do not currently use a third-party age-estimation or biometric age-assurance provider, and we do not require every user to upload an identity document before accessing the app. We describe our system accurately: access is based on an 18+ declaration plus targeted identity checks.
- We maintain an internal age-verification status on each account. Where an account is flagged (for example a report of minor suspicion, inconsistent profile details or a payment/safety review), a moderator can require identity and age verification.

## 2. Identity and age verification process

Where verification is required, the user submits through the in-app verification flow: a government-issued photo ID (front and back) and a selfie holding the document. The review is performed manually by authorised administrators through the admin panel. Document images are stored in a private storage bucket restricted to the user and authorised reviewers, and are not shown to other users. We do not currently use automated facial recognition or a third-party verification vendor.

Verification is mandatory before earnings can be withdrawn and before a profile can receive the verified badge. Verified users must be 18+. Submitting a false document or another person's document is a serious violation and results in account closure and possible reporting.

## 3. Suspicion of a minor

If we have reason to suspect an account belongs to a person under 18:

1. Access to the account and its content is restricted immediately pending review.
2. The account is asked to complete identity and age verification; failure or refusal keeps the restriction in place.
3. Content that may involve a minor is hidden from public view and preserved for investigation.
4. If the user cannot demonstrate they are 18+, the account is closed and cannot be re-created.

Any sexual content involving a minor is treated with zero tolerance: it is removed immediately, the account is permanently closed, and the matter is reported to the relevant authorities (including child-safety hotlines or law enforcement) where required by law. We preserve evidence according to our legal obligations and do not redistribute it.

## 4. Reporting a minor

Use the "minor suspicion / child safety" report option in the app, or contact support@litxtech.com urgently with the username and any identifying details. In an emergency or if a child is in immediate danger, contact local emergency services first. Reports can also be submitted via our Complaints, Takedown & Appeals Policy.

## 5. Limits and legal requirements

Age assurance laws vary by country and are evolving. We review our controls regularly and will add applicable age-assurance measures where required by law or by payment-provider rules. This policy does not claim compliance with any specific statutory age-assurance regime beyond the controls actually in operation.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'Yaş Doğrulama ve Çocuk Güvenliği Politikası', $pol_tr$Sigo yalnızca 18 yaş ve üzeri yetişkinlere yöneliktir. Bu politika, bu koşulu bugün nasıl uyguladığımızı, hangi kontrolleri yapıp hangilerini yapmadığımızı ve reşit olmayan şüphesinde nasıl hareket ettiğimizi açıklar.

## 1. Mevcut yaş kontrolleri

- Her hesap kayıt sırasında doğum tarihi beyan etmek zorundadır. Sunucumuz 18 yaş altındaki kayıtları reddeder ve geçerli bir yetişkin doğum tarihi olmadan hesap tamamlamayı engeller.
- Hesap tamamlanmadan önce yaş beyanı onay kutusu zorunludur.
- Şu anda üçüncü taraf yaş tahmini veya biyometrik yaş sağlama hizmeti kullanmıyoruz ve her kullanıcıdan uygulamaya erişmeden önce kimlik belgesi yüklemesini istemiyoruz. Sistemimizi doğru anlatıyoruz: erişim 18+ beyanına ve hedefli kimlik kontrollerine dayanır.
- Her hesapta dahili bir yaş doğrulama durumu tutulur. Bayrak alan hesaplarda (örneğin reşit olmama şüphesi bildirimi, tutarsız profil bilgileri veya ödeme/güvenlik incelemesi) moderatör kimlik ve yaş doğrulaması isteyebilir.

## 2. Kimlik ve yaş doğrulama süreci

Doğrulama gerektiğinde kullanıcı uygulama içi doğrulama akışından resmî fotoğraflı kimlik belgesinin ön ve arka yüzü ile belgeyi tuttuğu bir selfie sunar. İnceleme yetkili yöneticiler tarafından yönetim paneli üzerinden manuel olarak yapılır. Belge görselleri yalnızca kullanıcının ve yetkili inceleyicilerin erişebildiği özel bir depolama alanında tutulur ve diğer kullanıcılara gösterilmez. Şu anda otomatik yüz tanıma veya üçüncü taraf doğrulama şirketi kullanmıyoruz.

Kazanç çekimi yapılabilmesi ve profil doğrulama rozetinin alınabilmesi için doğrulama zorunludur. Doğrulanan kullanıcılar 18 yaşından büyük olmalıdır. Sahte belge veya başkasına ait belge sunmak ağır ihlaldir; hesap kapatma ve gerekli durumlarda bildirim ile sonuçlanır.

## 3. Reşit olmama şüphesi

Bir hesabın 18 yaşından küçük bir kişiye ait olduğuna dair makul şüphe oluşursa:

1. İnceleme tamamlanana kadar hesaba ve içeriklerine erişim derhal kısıtlanır.
2. Hesaptan kimlik ve yaş doğrulaması tamamlaması istenir; tamamlamaması veya reddetmesi kısıtlamayı sürdürür.
3. Reşit olmayanla ilişkili olabilecek içerik herkese açık görünümden kaldırılır ve inceleme için saklanır.
4. Kullanıcı 18 yaşında olduğunu kanıtlayamazsa hesap kapatılır ve yeniden oluşturulamaz.

Reşit olmayan kişilerle ilişkili her türlü cinsel içerikte sıfır tolerans uygulanır: içerik derhal kaldırılır, hesap kalıcı olarak kapatılır ve kanunen gerekli olduğunda ilgili makamlara (çocuk güvenliği ihbar hatları veya kolluk kuvvetleri dahil) bildirilir. Delilleri yasal yükümlülüklerimize uygun olarak saklarız ve yeniden dağıtmayız.

## 4. Reşit olmayan kişiyi bildirme

Uygulamadaki "reşit olmama şüphesi / çocuk güvenliği" bildirim seçeneğini kullanın veya kullanıcı adı ve tanımlayıcı bilgilerle acilen support@litxtech.com adresine yazın. Acil durumda veya çocuk doğrudan tehlikedeyse önce yerel acil servisleri arayın. Bildirimler Şikâyet, Kaldırma ve İtiraz Politikası üzerinden de yapılabilir.

## 5. Sınırlar ve yasal gereklilikler

Yaş doğrulama mevzuatı ülkeden ülkeye değişir ve gelişmektedir. Kontrollerimizi düzenli olarak gözden geçirir, kanun veya ödeme kuruluşu kuralları gerektirdiğinde uygun yaş doğrulama önlemlerini ekleriz. Bu politika, fiilen işletilen kontrollerin ötesinde herhangi bir özel yasal yaş doğrulama rejimine uyum iddiası taşımaz.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'age-verification'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Consent, Image & Video Rights Policy', $pol_en$This policy explains your responsibilities when uploading photos, videos or other media to Sigo, and the rights available to people depicted in that content.

## 1. Only upload what you have the right to share

You may upload only content that you created or that you are legally authorised to publish. By uploading, you confirm that the content is not stolen, not copied from another profile or website, and does not infringe copyright, privacy, image rights or any other right.

## 2. Consent of every person shown

For any photo or video in which another person is visible or identifiable, you must have that person's valid consent both to the recording and to its publication on Sigo. This applies to public feed posts, profile photos, private photo sales, messages, calls and any paid content. Consent must be given freely, without pressure, and from a person aged 18 or over. You cannot consent on behalf of another adult.

The publication licence you grant us is limited to hosting, displaying, moderating, processing and distributing the content within Sigo as needed to operate the service. We do not sell your content or use it in advertising without a separate lawful basis.

## 3. On-upload confirmation (technical)

Before a public feed post or a private photo can be uploaded, the app requires you to tick a rights and consent confirmation. The server records the version of the confirmation you accepted, together with the time, and rejects uploads that have not been accepted. The confirmation states that you own or are authorised to share the content, that every identifiable adult depicted has consented, and that the content does not involve minors, coercion or non-consensual material.

## 4. Withdrawal of consent

A person depicted in content may withdraw their consent at any time. If you are the uploader and someone withdraws consent, you must remove the content and stop sharing it. A depicted person, or someone acting on their behalf, can request removal directly through the in-app report flow or through our web takedown form without needing a Sigo account. We aim to review takedown requests within 24 hours and remove illegal or non-consensual material immediately upon confirmation.

## 5. Removal requests from depicted persons

To request removal, provide: your name and email, your relationship to the content (the person depicted, authorised representative, witness or other), the content type, the profile username or URL, and enough detail to locate the content. We may ask for reasonable evidence to verify your identity and authority — for example a matching photo or a statement signed by the depicted person. We do not require you to create an account. Urgent categories (minor safety, non-consensual intimate content, trafficking) are prioritised and escalated.

## 6. Prohibited uploads

Never upload another person's private images without authorisation, hidden recordings, sexual content of a minor, content obtained by coercion, or edited/deepfake content depicting a real person without consent. Such content is removed and the account may be closed and reported.

## 7. Record keeping

Consent confirmations, report records and moderation decisions are retained securely as required for safety investigations and legal obligations. Do not delete report threads or moderation evidence; we retain them even if the content itself is removed.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'Görüntü, Video ve Açık Rıza Politikası', $pol_tr$Bu politika, Sigo’ya fotoğraf, video veya diğer medyaları yüklerken sorumluluklarınızı ve içerikte görünen kişilerin haklarını açıklar.

## 1. Yalnızca paylaşma hakkınız olan içerikleri yükleyin

Yalnızca kendi oluşturduğunuz veya yayımlamaya yasal olarak yetkili olduğunuz içerikleri yükleyebilirsiniz. Yükleyerek içeriğin çalıntı olmadığını, başka bir profilden veya web sitesinden kopyalanmadığını, telif, gizlilik, görüntü hakkı veya başka bir hakkı ihlal etmediğini beyan etmiş olursunuz.

## 2. Görünen her kişinin rızası

Başka bir kişinin göründüğü veya tanınabildiği her fotoğraf ve video için o kişinin hem çekime hem de Sigo’da yayımlanmasına geçerli rızası olmalıdır. Bu durum herkese açık akış gönderileri, profil fotoğrafları, özel fotoğraf satışları, mesajlar, aramalar ve ücretli içerikler için geçerlidir. Rıza baskı olmadan özgürce ve 18 yaşından büyük bir kişi tarafından verilmelidir. Başka bir yetişkin adına rıza veremezsiniz.

Bize verdiğiniz yayın lisansı; içeriği hizmeti işletmek için gerekli ölçüde Sigo içinde barındırma, gösterme, yönetme, işleme ve dağıtmayla sınırlıdır. Ayrı bir hukuki dayanak olmadan içeriğinizi satmayız veya reklamda kullanmayız.

## 3. Yükleme sırasında onay (teknik)

Herkese açık bir akış gönderisi veya özel fotoğraf yüklenmeden önce uygulama sizden hak ve rıza onayını işaretlemenizi ister. Sunucu kabul ettiğiniz onay sürümünü zamanıyla birlikte kaydeder ve onaylanmamış yüklemeleri reddeder. Onay; içeriğe sahip olduğunuzu veya paylaşmaya yetkili olduğunuzu, görünen tanınabilir her yetişkinin rıza verdiğini ve içerikte reşit olmayan, zorlama veya rıza dışı unsur bulunmadığını belirtir.

## 4. Rızanın geri çekilmesi

İçerikte görünen kişi rızasını her zaman geri çekebilir. Yükleyen sizseniz ve bir kişi rızasını geri çekerse içeriği kaldırmalı ve paylaşmayı bırakmalısınız. Görülən kişi veya onun adına hareket eden biri, Sigo hesabı olmadan uygulama içi bildirim akışı veya web kaldırma formumuz üzerinden doğrudan kaldırma talebi gönderebilir. Kaldırma taleplerini 24 saat içinde incelemeyi hedefler, yasa dışı veya rıza dışı içeriği doğrulama sonrası derhal kaldırırız.

## 5. Görüntüdeki kişilerden kaldırma talepleri

Kaldırma talebi için adınız ve e-postanız, içerikle ilişkiniz (içerikteki kişi, yetkili temsilci, tanık veya diğer), içerik türü, profil kullanıcı adı veya bağlantı ve içeriği bulmaya yetecek ayrıntı gerekir. Kimliğinizi ve yetkinizi doğrulamak için makul kanıt isteyebiliriz; örneğin eşleşen bir fotoğraf veya görünen kişinin imzalı beyanı. Hesap açmanız gerekmez. Acil kategoriler (çocuk güvenliği, rıza dışı özel içerik, insan ticareti) önceliklendirilir ve üst seviyeye taşınır.

## 6. Yasak yüklemeler

Başkasının özel görüntülerini izinsiz, gizli kayıtları, reşit olmayanın cinsel içeriğini, zorlamayla elde edilmiş içeriği veya gerçek bir kişiyi rızası olmadan gösteren düzenlenmiş/deepfake içerikleri asla yüklemeyin. Bu tür içerikler kaldırılır, hesap kapatılabilir ve bildirilebilir.

## 7. Kayıtların tutulması

Rıza onayları, bildirim kayıtları ve moderasyon kararları güvenlik incelemeleri ve yasal yükümlülükler için güvenli şekilde saklanır. Bildirim kayıtlarını veya moderasyon delillerini silmeyin; içerik kaldırılsa bile bu kayıtları saklarız.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'image-consent'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Human Trafficking & Anti-Exploitation Policy', $pol_en$Sigo has zero tolerance for human trafficking, sexual exploitation, forced labour and coercion. This policy explains prohibited conduct, warning signs and the procedure our moderators and staff follow.

## 1. Prohibited conduct

It is prohibited to use Sigo to recruit, advertise, arrange, facilitate, profit from or conceal:

- sexual trafficking, prostitution or any form of commercial sexual exploitation;
- forced or coerced labour, domestic servitude or debt bondage;
- moving or harbouring a person for exploitation;
- controlling, threatening, blackmailing or pressuring another person into calls, content, gifts or payments;
- using another person's account, identity or earnings, or requiring someone to work on a profile under pressure;
- any other activity that exploits a person's vulnerability.

## 2. Warning signs

Signs that may indicate exploitation include: one person operating multiple accounts, requests to move conversations or payments off-platform, threats over unpaid "debts", controllers demanding account access, pressure to go on calls, promises of work abroad, mention of "agency" control without consent, or reports from third parties. These signs are not proof on their own, but they trigger review.

## 3. Escalation and emergency procedure

When a report, message or staff observation suggests trafficking or immediate danger:

1. The content or account is reviewed as a priority (critical category) by a senior moderator; if immediate danger is suspected, the account may be restricted immediately.
2. Relevant evidence (reports, messages, payment and device logs) is preserved under access controls for investigation and legal requirements.
3. If a person may be in immediate danger, we contact the appropriate local emergency services or law-enforcement channels where available; in emergencies, users should also contact local authorities themselves.
4. Where we are legally required or permitted to report, we make a report to competent authorities and cooperate with lawful investigations.
5. Accounts confirmed to be involved are permanently closed; related accounts may also be restricted to prevent evasion.
6. Records of the decision, actor, reason and evidence reference are kept in the moderation audit log.

## 4. Staff and moderator procedure

Moderators must: never contact the person at risk directly in a way that could endanger them; never disclose the reporter's identity where confidentiality is required; avoid deleting evidence; escalate critical reports immediately to the designated safety lead; document every decision in the admin panel; and keep information confidential outside the review team.

## 5. Reporting

Use the report option in the app (including "trafficking / exploitation" where shown) or email support@litxtech.com. Third parties, support organisations and anyone without a Sigo account can submit a takedown/exploitation report through our web form under the Complaints, Takedown & Appeals Policy. Reports can be made confidentially.

## 6. Cooperation

We cooperate with law enforcement and victim-support organisations as permitted by law and protect the rights and safety of victims and reporters. We do not notify an accused account that a report has been made where doing so could put someone at risk.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'İnsan Ticareti ve İstismarla Mücadele Politikası', $pol_tr$Sigo insan ticaretine, cinsel sömürüye, zorla çalıştırmaya ve zorlamaya sıfır tolerans gösterir. Bu politika yasak davranışları, uyarı işaretlerini ve moderatörlerimiz ile personelimizin izlediği prosedürü açıklar.

## 1. Yasak davranışlar

Sigo’yu aşağıdaki amaçlarla kullanmak yasaktır: kişi temin etmek, reklamını yapmak, düzenlemek, kolaylaştırmak, bundan kazanç sağlamak veya gizlemek:

- cinsel amaçlı insan ticareti, fuhuş veya her türlü ticari cinsel sömürü;
- zorla veya baskıyla çalıştırma, ev içi esaret veya borç esareti;
- sömürü amacıyla bir kişiyi taşıma veya barındırma;
- bir kişiyi aramalara, içerik üretmeye, hediye veya ödemeye zorlamak, tehdit etmek, şantaj yapmak ya da baskı uygulamak;
- başkasının hesabını, kimliğini veya kazancını kullanmak veya birinin baskı altında bir profil için çalışmasını istemek;
- bir kişinin kırılganlığından yararlanan diğer her faaliyet.

## 2. Uyarı işaretleri

Sömürüye işaret edebilecek durumlar: tek kişinin birden fazla hesap yönetmesi, görüşmeleri veya ödemeleri platform dışına taşıma istekleri, ödenmeyen "borç" tehditleri, hesap erişimi talep eden kontrolcüler, aramalara zorlama, yurt dışında iş vaadi, rıza olmadan "ajans" kontrolünden söz edilmesi veya üçüncü taraf bildirimleri. Bu işaretler tek başına kanıt değildir ancak inceleme başlatır.

## 3. Üst seviyeye taşıma ve acil müdahale prosedürü

Bir bildirim, mesaj veya personel gözlemi insan ticaretine ya da acil tehlikeye işaret ettiğinde:

1. İçerik veya hesap kıdemli bir moderatör tarafından öncelikli (kritik kategori) incelenir; acil tehlike şüphesinde hesap derhal kısıtlanabilir.
2. İlgili deliller (bildirimler, mesajlar, ödeme ve cihaz kayıtları) inceleme ve yasal gereklilikler için erişim kontrolleri altında saklanır.
3. Bir kişi doğrudan tehlikede olabilecekse mevcut olduğu ölçüde uygun yerel acil servis veya kolluk kanallarıyla iletişime geçeriz; acil durumlarda kullanıcılar yerel makamlarla da iletişime geçmelidir.
4. Kanunen gerekli veya izinli olduğunda yetkili makamlara bildirim yapar ve yasal soruşturmalarla işbirliği yaparız.
5. İlgili olduğu doğrulanan hesaplar kalıcı olarak kapatılır; kaçışı önlemek için bağlantılı hesaplar da kısıtlanabilir.
6. Kararın, işlem yapan kişinin, gerekçenin ve delil referansının kaydı moderasyon denetim kaydında tutulur.

## 4. Personel ve moderatör prosedürü

Moderatörler: tehlikede olan kişiye onu riske atacak şekilde doğrudan temasta bulunmamalı; gizlilik gerektiğinde bildirenin kimliğini açıklamamalı; delilleri silmemeli; kritik bildirimleri derhal belirlenmiş güvenlik sorumlusuna iletmeli; her kararı yönetim panelinde belgelemeli ve bilgileri inceleme ekibi dışında gizli tutmalıdır.

## 5. Bildirim

Uygulamadaki bildirim seçeneğini (gösterildiğinde "insan ticareti / sömürü" dahil) kullanın veya support@litxtech.com adresine yazın. Üçüncü kişiler, destek kuruluşları ve Sigo hesabı olmayan herkes Şikâyet, Kaldırma ve İtiraz Politikası kapsamındaki web formumuzdan sömürü bildirimi gönderebilir. Bildirimler gizli yapılabilir.

## 6. İşbirliği

Kanunun izin verdiği ölçüde kolluk kuvvetleri ve mağdur destek kuruluşlarıyla işbirliği yapar, mağdurların ve bildirenlerin haklarını ve güvenliğini koruruz. Birini riske atabilecekse şikâyet edilen hesaba bildirim yapıldığını bildirmeyiz.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'anti-trafficking'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Content Moderation & Enforcement Policy', $pol_en$This policy describes how Sigo moderates content and enforces its rules. We describe only controls that are actually in operation.

## 1. How moderation works today

- **Reports:** users can report profiles, feed posts, comments, private photos and calls using in-app controls. Reports are stored with the reporter, reason, details and content reference.
- **Automated text screening:** new feed posts and captions pass through a keyword/pattern filter that can place a post into "under review" before or after publication. This is rule-based text screening, not generative AI moderation.
- **Human review:** reports and flagged content are reviewed by our moderation team through the admin panel, where content can be marked review-safe, restricted, removed or restored with a written reason. We do not currently claim continuous 24/7 staffing by a fixed number of moderators; review is performed by authorised human moderators as reports arrive.
- **Profile and discovery controls:** accounts and listings can be hidden, restricted or made undiscoverable by administrators; blocked users are removed from each other's discovery and conversations.
- **Verification escalation:** suspected fake accounts, minors or fraud can be referred for identity verification (see our Age Verification & Child Safety Policy).
- **Support channels:** users can contact us in-app via support tickets and by email at support@litxtech.com.

We are committed to beginning review of reported content within 24 hours of the report being submitted, with critical categories prioritised immediately.

## 2. Enforcement levels

Depending on severity, repetition and context, we may apply any of the following:

1. **Content warning / notice** — education or warning without removal for borderline cases.
2. **Content removal** — hiding or deleting a post, comment, photo or message feature with reason recorded.
3. **Temporary feature restriction** — disabling posting, messaging, gift purchases or discovery visibility for a period.
4. **Temporary account suspension** — timed suspension with the account blocked from signing in.
5. **Identity verification request** — requiring government ID and selfie review where identity, age or fraud is in doubt.
6. **Permanent account closure** — for serious or repeated violations, with session revocation.
7. **External reporting** — to law enforcement, child-safety authorities, payment providers or card schemes where legally required or necessary to prevent harm.

Enforcement decisions are written to an admin audit log with the actor, time and reason. Users affected by a decision can contact support to ask for the reason and appeal.

## 3. Emergency procedures

**Child safety:** any report or detection of sexual content involving a minor is marked critical, hidden from public view immediately where technically possible, preserved as evidence and escalated to a senior moderator and external reporting where required.

**Human trafficking / exploitation:** reviewed as critical, account restricted if immediate danger is suspected, evidence preserved, authorities notified where required.

**Non-consensual intimate content:** hidden immediately upon creditable report, reviewed and removed if confirmed; uploader account restricted or closed; repeated or malicious uploads result in permanent closure.

## 4. Appeals

A user whose content or account was restricted may appeal by replying to the notice or contacting support@litxtech.com. Appeals are reviewed by a moderator who was not the original decision-maker where staffing allows, and the outcome and reason are recorded. See our Complaints, Takedown & Appeals Policy.

## 5. Limits

No moderation system is perfect. We do not pre-screen every message or call in real time, and we do not guarantee that all prohibited content will be detected. Reports and cooperation from users are essential to enforcement.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'İçerik Moderasyonu ve Yaptırım Politikası', $pol_tr$Bu politika Sigo’nun içeriği nasıl yönettiğini ve kurallarını nasıl uyguladığını açıklar. Yalnızca fiilen işletilen kontrolleri anlatırız.

## 1. Moderasyon bugün nasıl çalışıyor

- **Bildirimler:** kullanıcılar uygulama içi kontrollerle profilleri, akış gönderilerini, yorumları, özel fotoğrafları ve aramaları bildirebilir. Bildirimler; bildiren, neden, ayrıntı ve içerik referansıyla saklanır.
- **Otomatik metin taraması:** yeni akış gönderileri ve açıklamaları, gönderiyi yayından önce veya sonra "incelemede" durumuna alabilen anahtar kelime/desen filtresinden geçer. Bu, kural tabanlı metin taramasıdır; üretken yapay zekâ moderasyonu değildir.
- **İnsan incelemesi:** bildirimler ve bayraklanan içerikler moderasyon ekibimiz tarafından yönetim panelinden incelenir; içerik gerekçe yazılarak inceleme güvenli, kısıtlı, kaldırılmış veya geri yüklenmiş olarak işaretlenebilir. Şu anda sabit sayıda moderatörün kesintisiz 7/24 nöbetçi olduğunu iddia etmiyoruz; inceleme yetkili insan moderatörlerce bildirim geldikçe yapılır.
- **Profil ve keşfet kontrolleri:** hesaplar ve listelenmeler yöneticiler tarafından gizlenebilir, kısıtlanabilir veya keşfedilemez yapılabilir; engellenen kullanıcılar birbirlerinin keşfet ve sohbetlerinden çıkarılır.
- **Doğrulamaya yönlendirme:** sahte hesap, reşit olmama veya dolandırıcılık şüphesinde kimlik doğrulaması istenebilir (bkz. Yaş Doğrulama ve Çocuk Güvenliği Politikası).
- **Destek kanalları:** kullanıcılar uygulama içi destek talepleri ve support@litxtech.com e-postasıyla bize ulaşabilir.

Bildirilen içeriklerin incelemesine, bildirim yapıldıktan sonra 24 saat içinde başlamayı taahhüt ederiz; kritik kategoriler derhal önceliklendirilir.

## 2. Yaptırım seviyeleri

Ağırlığa, tekrara ve bağlama göre şunlardan birini veya birkaçını uygulayabiliriz:

1. **İçerik uyarısı / bildirimi** — sınırdaki durumlarda kaldırma olmadan eğitim veya uyarı.
2. **İçerik kaldırma** — gerekçe kaydedilerek gönderi, yorum, fotoğraf veya mesaj özelliğinin gizlenmesi ya da silinmesi.
3. **Geçici özellik kısıtlaması** — bir süre için paylaşım, mesajlaşma, hediye alımı veya keşfet görünürlüğünün kapatılması.
4. **Geçici hesap askıya alma** — hesabın oturum açmasının engellendiği süreli askı.
5. **Kimlik doğrulama talebi** — kimlik, yaş veya dolandırıcılık şüphesinde resmî kimlik ve selfie incelemesi istenmesi.
6. **Kalıcı hesap kapatma** — ağır veya tekrarlanan ihlallerde oturumların iptaliyle.
7. **Dışarıya bildirim** — kanunen gerekli veya zararı önlemek için gerekli olduğunda kolluk kuvvetleri, çocuk güvenliği makamları, ödeme sağlayıcıları veya kart kuruluşlarına bildirim.

Yaptırım kararları; işlemi yapan, zaman ve gerekçeyle yönetici denetim kaydına yazılır. Karardan etkilenen kullanıcılar gerekçeyi öğrenmek ve itiraz etmek için destekle iletişime geçebilir.

## 3. Acil prosedürler

**Çocuk güvenliği:** reşit olmayanı içeren cinsel içerik bildirimi veya tespiti kritik olarak işaretlenir, teknik olarak mümkünse derhal herkese açık görünümden gizlenir, delil olarak saklanır, kıdemli moderatöre iletilir ve gerektiğinde dışarıya bildirilir.

**İnsan ticareti / sömürü:** kritik olarak incelenir, acil tehlike şüphesinde hesap kısıtlanır, deliller saklanır, gerektiğinde yetkili makamlara bildirilir.

**Rıza dışı özel içerik:** güvenilir bildirimde derhal gizlenir, doğrulanırsa kaldırılır; yükleyen hesap kısıtlanır veya kapatılır; tekrarlanan veya kötü niyetli yüklemeler kalıcı kapatmayla sonuçlanır.

## 4. İtirazlar

İçeriği veya hesabı kısıtlanan kullanıcı, bildirime yanıt vererek veya support@litxtech.com adresine yazarak itiraz edebilir. İtirazlar, personel imkân verdiğinde ilk kararı vermeyen bir moderatör tarafından incelenir ve sonuç ile gerekçe kaydedilir. Bkz. Şikâyet, Kaldırma ve İtiraz Politikası.

## 5. Sınırlar

Hiçbir moderasyon sistemi kusursuz değildir. Her mesajı veya aramayı gerçek zamanlı önceden taramayız ve tüm yasak içeriğin tespit edileceğini garanti etmeyiz. Kullanıcı bildirimleri ve işbirliği yaptırım için hayatidir.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'moderation-enforcement'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Complaint, Takedown & Appeals Policy', $pol_en$This policy explains how to report content, request removal of content you appear in even without a Sigo account, and appeal moderation decisions.

## 1. Reporting in the app

Signed-in users can report a profile, feed post, comment, private photo or call from the relevant menu. Choose a reason category (for example harassment, fake account, minor suspicion, non-consensual content, child safety, threats, fraud, other) and add details. Reports are transmitted through our security-definer server functions or the authenticated reports table under row-level security.

## 2. Takedown requests without an account

If you appear in content shared without your consent, you or an authorised representative can submit a takedown request without creating a Sigo account through our web form at https://sigochat.com/report-content (linked from this policy). You will be asked for: your name and email; your relationship to the content (the person depicted, authorised representative, witness, other); content type (feed post, private photo, profile, call, message, other); the profile username and/or URL; the reason category (non-consensual, minor safety, trafficking, impersonation, harassment, copyright, other); a description; and optional evidence URL.

Takedown requests are stored server-side with a 24-hour response target; critical categories (minor safety, non-consensual content, trafficking) receive a 4-hour target and are escalated immediately. Duplicate requests within 24 hours are merged.

## 3. Review targets and immediate removal

We aim to review standard reports and takedown requests within 24 hours of receipt. Illegal content and content that presents an immediate risk of harm are removed as soon as it is confirmed, without waiting for the normal review period. Each report has a due time and priority in our moderation queue, and overdue items appear in the admin panel.

## 4. Response to the complainant

We may contact you at the email address you provided if we need more information. Once a decision is made, the resolution is recorded. We do not disclose the personal data of other users; we confirm whether content was removed or the request rejected and, where appropriate, the general reason.

## 5. Appeals

If your content was removed or your account was restricted, you may appeal by replying to the notice or emailing support@litxtech.com with the username, the decision and your explanation. Appeals should be submitted within 30 days of the decision. We aim to decide appeals within a reasonable period, normally within 5 business days for standard cases, and sooner for urgent restrictions. Where staffing allows, the appeal is reviewed by a moderator who did not make the original decision. The appeal outcome and reason are recorded in the moderation audit log. Appeals do not suspend lawful safety measures such as hiding child-safety material.

## 6. Record keeping and confidentiality

Reports, report status history, takedown requests, appeals, actor identifiers and decisions are kept securely under access controls and retained for safety investigations and legal obligations. We do not delete report or moderation records on request unless required by law; users cannot edit or delete them. Reporter identities are kept confidential where required.

## 7. Misuse

Knowingly false, spam or abusive reports and takedown requests may be rejected and may lead to restrictions on the reporting account. Evidence must be truthful; do not upload illegal material as evidence — provide a link or description instead.

Contact and takedown form: https://sigochat.com/report-content · support@litxtech.com$pol_en$),
  ('tr', 'Şikâyet, Kaldırma ve İtiraz Politikası', $pol_tr$Bu politika, içeriğin nasıl bildirileceğini, Sigo hesabı olmasa bile göründüğünüz içeriğin kaldırılmasının nasıl isteneceğini ve moderasyon kararlarına nasıl itiraz edileceğini açıklar.

## 1. Uygulama içinde bildirim

Giriş yapmış kullanıcılar ilgili menüden bir profili, akış gönderisini, yorumu, özel fotoğrafı veya aramayı bildirebilir. Bir neden kategorisi (örneğin taciz, sahte hesap, reşit olmama şüphesi, rıza dışı içerik, çocuk güvenliği, tehdit, dolandırıcılık, diğer) seçin ve ayrıntı ekleyin. Bildirimler güvenlik tanımlayıcılı sunucu fonksiyonları veya satır düzeyi güvenlik altındaki kimlik doğrulamalı reports tablosu üzerinden iletilir.

## 2. Hesap olmadan kaldırma talebi

Rızanız olmadan paylaşılan bir içerikte görünüyorsanız, siz veya yetkili temsilciniz https://sigochat.com/report-content adresindeki web formumuzdan Sigo hesabı açmadan kaldırma talebi gönderebilirsiniz (bu politikadan bağlantılıdır). Sizden şunlar istenir: adınız ve e-postanız; içerikle ilişkiniz (görünen kişi, yetkili temsilci, tanık, diğer); içerik türü (akış gönderisi, özel fotoğraf, profil, arama, mesaj, diğer); profil kullanıcı adı ve/veya bağlantı; neden kategorisi (rıza dışı, çocuk güvenliği, insan ticareti, kimliğe bürünme, taciz, telif hakkı, diğer); açıklama ve isteğe bağlı delil bağlantısı.

Kaldırma talepleri sunucuda 24 saatlik yanıt hedefiyle saklanır; kritik kategoriler (çocuk güvenliği, rıza dışı içerik, insan ticareti) 4 saatlik hedef alır ve derhal üst seviyeye taşınır. 24 saat içindeki tekrar talepleri birleştirilir.

## 3. İnceleme hedefleri ve derhal kaldırma

Standart bildirimleri ve kaldırma taleplerini alındıktan sonra 24 saat içinde incelemeyi hedefleriz. Yasa dışı içerik ve acil zarar riski taşıyan içerik, doğrulandığı anda normal inceleme süresi beklenmeden kaldırılır. Her bildirim için moderasyon kuyruğumuzda bir termin ve öncelik bulunur; geciken kayıtlar yönetim panelinde görünür.

## 4. Bildiren kişiye dönüş

Daha fazla bilgiye ihtiyaç duyarsak verdiğiniz e-posta adresinden sizinle iletişime geçebiliriz. Karar verildiğinde çözüm kaydedilir. Başka kullanıcıların kişisel verilerini açıklamayız; içeriğin kaldırılıp kaldırılmadığını veya talebin reddedildiğini ve uygun olduğunda genel gerekçeyi bildiririz.

## 5. İtirazlar

İçeriğiniz kaldırıldıysa veya hesabınız kısıtlandıysa, bildirime yanıt vererek ya da kullanıcı adı, karar ve açıklamanızla support@litxtech.com adresine yazarak itiraz edebilirsiniz. İtirazlar karardan itibaren 30 gün içinde yapılmalıdır. İtirazları makul sürede, standart durumlarda normalde 5 iş günü içinde, acil kısıtlamalarda daha önce karara bağlamayı hedefleriz. Personel imkân verdiğinde itiraz, ilk kararı vermeyen bir moderatör tarafından incelenir. İtiraz sonucu ve gerekçesi moderasyon denetim kaydına yazılır. İtirazlar çocuk güvenliği materyalini gizlemek gibi hukuki güvenlik önlemlerini durdurmaz.

## 6. Kayıtların tutulması ve gizlilik

Bildirimler, bildirim durum geçmişi, kaldırma talepleri, itirazlar, işlem yapan kimlikleri ve kararlar erişim kontrolleri altında güvenli şekilde saklanır ve güvenlik incelemeleri ile yasal yükümlülükler için muhafaza edilir. Yasal zorunluluk olmadıkça bildirim veya moderasyon kayıtlarını talebinizle silmeyiz; kullanıcılar bunları düzenleyemez veya silemez. Gerektiğinde bildirenlerin kimliği gizli tutulur.

## 7. Kötüye kullanım

Bilerek asılsız, spam veya kötü niyetli bildirim ve kaldırma talepleri reddedilebilir ve bildirim hesabına kısıtlama getirebilir. Deliller gerçek olmalıdır; yasa dışı materyali delil olarak yüklemeyin — bunun yerine bağlantı veya açıklama verin.

İletişim ve kaldırma formu: https://sigochat.com/report-content · support@litxtech.com$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'complaints-appeals'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Payment Card & Virtual Coins Policy', $pol_en$This policy explains how Sigo coins are sold and used and how payment-card rules are respected. It applies together with our Terms of Service and Cancellation & Refund Policy.

## 1. Buying coins

Coins are virtual credits bought in packages inside the Sigo mobile app through the Apple App Store or Google Play where offered. Where web or bank payment channels are offered, the price, currency, taxes and merchant identity are shown before payment. The final price and applicable tax are always displayed before you confirm a purchase. Purchases are one-time; they do not renew automatically.

## 2. How coins are used

Coins can be spent on: virtual gifts and post gifts; per-minute voice and video calls (the rate is shown before the call starts, and billing applies to connected time); avatar frames and selected profile items; private photo unlocks; call voice effects; and other in-app features where clearly priced. Coins have no cash value, are not redeemable for money, are not transferable between users outside gifting features, and cannot be exchanged for cash.

## 3. Pricing and transparency

The cost in coins and the equivalent cash price of a package are shown before purchase. For paid calls, the per-minute coin price is displayed before the call starts and a balance is visible in the app. Transaction history and coin ledger are available in the wallet. We show the business name LITXTECH LTD and support contact support@litxtech.com in purchase and billing communications, and the transaction descriptor is the merchant descriptor configured by the store or payment provider.

## 4. Unused coins, refunds and cancellation

Unspent purchased coins may be refunded under our Cancellation & Refund Policy within the stated window when none of the coins from that purchase have been spent. Once coins are spent, the purchase is final except where law requires otherwise. If a refund is approved, unspent coins from the purchase are removed; for spent coins, earnings recovered from recipients and any unrecovered amount are handled under our refund rules, and the buyer's balance may go negative and be offset by future purchases. Refunds go to the original payment method through the store or payment provider.

## 5. Unauthorised payments and fraud

Never use a payment method you are not authorised to use. We and our payment providers monitor for stolen cards, card testing, account takeover, resale of coins, refund abuse and chargeback fraud. We may suspend accounts, freeze balances, cancel coin credits and cooperate with banks, card networks and law enforcement. Report an unrecognised charge to support@litxtech.com immediately.

## 6. Chargebacks and payment disputes

If you dispute a payment with your bank or card issuer, we cooperate with the store, payment institution and card scheme and provide order, login and usage records as required. While a dispute is open, related coins or balance may be placed on hold or deducted. If the dispute is resolved in your favour, affected coins are restored or refunded according to the provider's decision.

## 7. Payment history and support

Your coin purchases and spends are listed in the wallet and transaction history in-app where available; for billing documents contact support@litxtech.com. We never receive or store your full card number when the store processes payment.

## 8. Card-scheme standards

We do not permit our services to be used for fraud, illegal content, minors, non-consensual content or trafficking. We maintain reporting, block and moderation controls, age declaration and targeted identity checks, and cooperate with adult-content merchant compliance reviews. This policy does not guarantee approval by any payment provider or card scheme.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'Kart Ödemeleri ve Sanal Para Politikası', $pol_tr$Bu politika Sigo coinlerinin nasıl satıldığını ve kullanıldığını ve ödeme kartı kurallarına nasıl uyulduğunu açıklar. Kullanım Koşulları ve İptal ve İade Politikası ile birlikte uygulanır.

## 1. Coin satın alma

Coinler, sunulduğu yerlerde Sigo mobil uygulaması içinden Apple App Store veya Google Play üzerinden paket olarak satın alınan sanal kredilerdir. Web veya banka ödeme kanalları sunulduğunda fiyat, para birimi, vergiler ve satıcı kimliği ödemeden önce gösterilir. Kesin fiyat ve uygulanabilir vergi her zaman satın alımı onaylamadan önce gösterilir. Satın alımlar tek seferliktir; otomatik yenilenmez.

## 2. Coinlerin kullanımı

Coinler şunlara harcanabilir: sanal hediyeler ve gönderi hediyeleri; dakika başına sesli ve görüntülü aramalar (ücret arama başlamadan önce gösterilir, ücretlendirme bağlanan süreye uygulanır); avatar çerçeveleri ve seçili profil öğeleri; özel fotoğraf kilit açma; arama ses efektleri ve fiyatı açıkça belirtilen diğer uygulama içi özellikler. Coinlerin nakit değeri yoktur, paraya çevrilemez, hediye özellikleri dışında kullanıcılar arasında devredilemez ve nakit karşılığında takas edilemez.

## 3. Fiyatlandırma ve şeffaflık

Paketin coin maliyeti ve karşılık gelen nakit fiyatı satın almadan önce gösterilir. Ücretli aramalarda dakika başına coin fiyatı arama başlamadan önce gösterilir ve uygulamada bakiye görünür. İşlem geçmişi ve coin defteri cüzdanda bulunur. Satın alma ve faturalandırma iletişimlerinde LITXTECH LTD ticari unvanını ve support@litxtech.com destek iletişimini gösteririz; işlem açıklaması mağaza veya ödeme sağlayıcısının yapılandırdığı satıcı açıklamasıdır.

## 4. Kullanılmayan coinler, iadeler ve iptaller

Kullanılmamış satın alınan coinler, o satın alımdan hiçbir coin harcanmamışsa İptal ve İade Politikamızda belirtilen süre içinde iade edilebilir. Coinler harcandıktan sonra satın alım, kanun aksini gerektirmedikçe kesindir. İade onaylanırsa satın alımın kullanılmamış coinleri kaldırılır; harcanmış coinlerde alıcılardan geri alınan kazançlar ve geri alınamayan tutarlar iade kurallarımıza göre işlenir, alıcının bakiyesi negatife düşebilir ve sonraki satın alımlarla mahsup edilir. İadeler mağaza veya ödeme sağlayıcısı üzerinden orijinal ödeme yöntemine yapılır.

## 5. Yetkisiz ödemeler ve dolandırıcılık

Yetkili olmadığınız bir ödeme yöntemini asla kullanmayın. Biz ve ödeme sağlayıcılarımız çalıntı kart, kart deneme, hesap ele geçirme, coin satışı, iade kötüye kullanımı ve chargeback dolandırıcılığını izleriz. Hesapları askıya alabilir, bakiyeleri dondurup coin kredilerini iptal edebilir ve bankalar, kart ağları ile kolluk kuvvetleriyle işbirliği yapabiliriz. Tanımadığınız bir ödemeyi derhal support@litxtech.com adresine bildirin.

## 6. Chargeback ve ödeme itirazları

Bir ödemeye bankanız veya kart düzenleyiciniz nezdinde itiraz ederseniz mağaza, ödeme kuruluşu ve kart kuruluşuyla işbirliği yapar, talep edildiğinde sipariş, giriş ve kullanım kayıtlarını sağlarız. İtiraz açıkken ilgili coinler veya bakiye geçici olarak dondurulabilir ya da düşülebilir. İtiraz lehinize sonuçlanırsa etkilenen coinler sağlayıcının kararına göre geri yüklenir veya iade edilir.

## 7. Ödeme geçmişi ve destek

Coin satın alımları ve harcamaları mevcut olduğu ölçüde uygulama içi cüzdan ve işlem geçmişinde listelenir; fatura belgeleri için support@litxtech.com adresine yazın. Mağaza ödemeyi işlediğinde tam kart numaranızı asla almayız veya saklamayız.

## 8. Kart kuruluşu standartları

Hizmetlerimizin dolandırıcılık, yasa dışı içerik, reşit olmayanlar, rıza dışı içerik veya insan ticareti için kullanılmasına izin vermeyiz. Bildirim, engelleme ve moderasyon kontrolleri, yaş beyanı ve hedefli kimlik kontrolleri işletir ve yetişkin içerikli satıcı uyum incelemeleriyle işbirliği yaparız. Bu politika herhangi bir ödeme sağlayıcısı veya kart kuruluşu tarafından onay garanti etmez.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'virtual-coins'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Earnings, Payout & KYC Policy', $pol_en$This policy explains how users can earn on Sigo, how earnings differ from purchased coins, and the rules for withdrawals.

## 1. Earning on Sigo

Users may earn from paid calls (per-minute charges paid by the caller in coins) and from other eligible features where the app shows an earning share, such as gifts or task rewards. Earnings are calculated in minor currency units using the platform's published commission rate and coin conversion rate. The commission rate and conversion rate are shown in the app or admin pricing information and may change prospectively.

Earnings credited from a call are net of the platform commission. Credits initially appear as **pending** while the call settles and the risk review window passes, then become **available** for withdrawal. Bonuses, promotional coins, cashback coins and purchased coins are not withdrawable cash and are not earnings.

## 2. Purchased coins vs earnings

Coins are prepaid virtual credits bought by users and spent inside the app; they cannot be cashed out. Earnings are amounts owed to a creator from other users' spending, held in a separate earnings wallet. Sigo does not sell earnings as a product; a withdrawal is a payout of the creator's own earned balance to the creator's verified bank account.

## 3. Withdrawals, minimum and limits

Withdrawal is available only when: the account is active and not restricted; the creator's identity verification (KYC) is approved; the payout method (bank account / IBAN or supported local method) is registered and passes validation; and the balance meets the minimum withdrawal amount displayed in the app. Withdrawals are reviewed by finance administrators and may be delayed for risk, compliance or banking reasons.

## 4. Identity verification (KYC) and bank account checks

Before any withdrawal, KYC is mandatory. We collect a government-issued ID (front/back) and a selfie, and the account holder's name must match the payout account holder. Documents are reviewed manually by authorised administrators; they are stored privately and are not visible to other users. We may ask for additional proof of address or source of funds for high-value or unusual withdrawals. Third-party identity verification providers are not currently used.

## 5. Suspicious activity and refusal

We may refuse, pause or reverse a withdrawal and restrict an account if we detect: duplicate or fake accounts, stolen payment methods, chargeback abuse, collusion, non-existent or coerced services, money laundering, sanctions or terrorist-financing risk, mismatched bank account ownership, or fraud reports. We may request explanations or documents. Decisions are recorded in the finance audit log and communicated to the user.

## 6. Sanctions, taxes and legal obligations

Creators are responsible for their own taxes and declarations in their country of residence. Sigo may be required to collect tax information, report payments to tax authorities or withhold amounts where law requires. We may screen accounts against applicable sanctions lists and refuse payouts where required by law. Nothing in this policy is tax advice.

## 7. Fees and payout timing

Any payout fees or currency conversion spread, if applicable, are shown before the withdrawal is confirmed. Payout timing depends on the selected method, banking days and review; status is visible in the app.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'Kazançlar, Para Çekme ve KYC Politikası', $pol_tr$Bu politika kullanıcıların Sigo’da nasıl kazanç elde edebileceğini, kazançların satın alınan coinlerden farkını ve para çekme kurallarını açıklar.

## 1. Sigo’da kazanç

Kullanıcılar ücretli aramalardan (arayanın coinle ödediği dakika başına ücretler) ve uygulamanın kazanç payı gösterdiği diğer uygun özelliklerden (örneğin hediyeler veya görev ödülleri) kazanç elde edebilir. Kazançlar platformun yayımladığı komisyon oranı ve coin dönüşüm kuru kullanılarak küçük para birimi birimlerinde hesaplanır. Komisyon ve dönüşüm oranı uygulamada veya yönetim fiyatlandırma bilgisinde gösterilir ve ileriye yönelik değişebilir.

Bir aramadan kazanılan tutar platform komisyonu düşüldükten sonraki net tutardır. Krediler önce arama mutabık kalınıp risk inceleme süresi geçene kadar **bekleyen** olarak görünür, ardından çekilebilir **kullanılabilir** hale gelir. Bonuslar, promosyon coinleri, cashback coinleri ve satın alınan coinler çekilebilir nakit değildir ve kazanç sayılmaz.

## 2. Satın alınan coinler ve kazançlar

Coins kullanıcıların satın aldığı ve uygulama içinde harcadığı ön ödemeli sanal kredilerdir; nakde çevrilemez. Kazançlar, başka kullanıcıların harcamalarından içerik üreticisine borçlu olunan tutarlardır ve ayrı bir kazanç cüzdanında tutulur. Sigo kazancı bir ürün olarak satmaz; çekim, üreticinin kendi kazanç bakiyesinin doğrulanmış banka hesabına ödenmesidir.

## 3. Çekimler, minimum ve limitler

Çekim yalnızca şu durumlarda mümkündür: hesap aktif ve kısıtlanmamış olmalıdır; içerik üreticinin kimlik doğrulaması (KYC) onaylanmış olmalıdır; ödeme yöntemi (banka hesabı / IBAN veya desteklenen yerel yöntem) kayıtlı ve doğrulanmış olmalıdır; bakiye uygulamada gösterilen minimum çekim tutarını karşılamalıdır. Çekimler finans yöneticileri tarafından incelenir ve risk, uyum veya bankacılık nedenleriyle gecikebilir.

## 4. Kimlik doğrulama (KYC) ve banka hesabı kontrolleri

Her çekimden önce KYC zorunludur. Resmî fotoğraflı kimlik (ön/arka) ve selfie toplarız; hesap sahibinin adı ödeme hesabı sahibiyle eşleşmelidir. Belgeler yetkili yöneticiler tarafından manuel incelenir; özel olarak saklanır ve diğer kullanıcılara görünmez. Yüksek tutarlı veya olağan dışı çekimlerde ek adres veya fon kaynağı kanıtı isteyebiliriz. Şu anda üçüncü taraf kimlik doğrulama sağlayıcısı kullanmıyoruz.

## 5. Şüpheli faaliyet ve reddetme

Şu durumları tespit ettiğimizde çekimi reddedebilir, durdurabilir veya geri alabilir ve hesabı kısıtlayabiliriz: mükerrer veya sahte hesaplar, çalıntı ödeme yöntemleri, chargeback kötüye kullanımı, danışıklı işlem, gerçekleşmemiş veya zorla yapılmış hizmetler, kara para aklama, yaptırım veya terör finansmanı riski, banka hesabı sahipliği uyuşmazlığı ya da dolandırıcılık bildirimleri. Açıklama veya belge isteyebiliriz. Kararlar finans denetim kaydına yazılır ve kullanıcıya bildirilir.

## 6. Yaptırımlar, vergiler ve yasal yükümlülükler

İçerik üreticileri kendi ülkelerindeki vergilerinden ve beyanlarından sorumludur. Sigo’nun vergi bilgisi toplaması, ödemeleri vergi makamlarına bildirmesi veya kanunen gerekli olduğunda stopaj yapması gerekebilir. Hesapları uygulanabilir yaptırım listeleriyle tarayabilir ve kanunen gerekli olduğunda ödemeleri reddedebiliriz. Bu politika vergi danışmanlığı değildir.

## 7. Ücretler ve ödeme zamanlaması

Uygulanabilir ödeme ücretleri veya döviz dönüşüm farkı çekim onaylanmadan önce gösterilir. Ödeme zamanlaması seçilen yönteme, bankacılık günlerine ve incelemeye bağlıdır; durum uygulamada görülebilir.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'earnings-payout'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Marketing & Advertising Compliance Policy', $pol_en$This policy sets out the standards we apply to Sigo's own marketing and to promotional content published by creators, agencies and partners on or about Sigo.

## 1. Adults only

Sigo is an 18+ service. We do not advertise to, target or knowingly reach minors. Advertising, landing pages and app-store listings include clear age information (18+) and do not use imagery, language or placements likely to appeal primarily to children. Creator and affiliate partners must not promote Sigo in schools, youth-oriented channels or any content aimed at minors.

## 2. Prohibited themes and wording

Marketing must not contain or suggest: child sexual exploitation or anything sexualising minors; non-consensual sexual content; human trafficking or exploitation; coercion or violence; or deceptive claims. We do not use "live streaming" or "AI companion/content generation" claims for features Sigo does not operate. We do not present third-party verification providers or certifications that are not actually in place.

## 3. Honest claims and earnings

We do not guarantee income, earnings, follower counts or popularity. Any creator earnings figures or examples must be truthful, appropriately caveated and based on actual platform terms; no "get rich" promises or fake user testimonials. Simulated or illustrative scenarios must be clearly labelled as examples, not real earnings. We do not use fake profiles, bots or inorganic engagement to promote the service.

## 4. Promotions, bonuses and virtual coins

Coin bonuses, cashback, referral rewards and campaigns are subject to their published terms, including eligibility, limits and expiry. We do not misrepresent the value of coins: coins have no cash value and cannot be exchanged for money. Prices and coin amounts in promotions must be accurate and not misleading by omission.

## 5. Payment-provider and advertising standards

Our advertising and merchant practices are designed to comply with applicable advertising law and with the standards of app stores, payment providers and card schemes. We use clear business identity (LITXTECH LTD), accurate support contact support@litxtech.com, and age and content disclosures. Adult-oriented creatives are not placed on general-audience placements in violation of the platform's or provider's policy.

## 6. Creator and partner marketing

Creators, agencies and affiliates who promote Sigo must: identify themselves where required; not impersonate Sigo staff; not offer services that violate our policies; not promise sexual services or offline meetings; and comply with this policy and our Terms. We may suspend or terminate cooperation for violations.

## 7. Review and complaints

We review marketing materials periodically for accuracy and tone. Complaints about a Sigo advert or campaign can be sent to support@litxtech.com; we investigate and correct inaccurate claims promptly. This policy is reviewed as laws, app-store rules and payment-provider standards change.

Contact: support@litxtech.com.$pol_en$),
  ('tr', 'Reklam ve Pazarlama Uyum Politikası', $pol_tr$Bu politika, Sigo’nun kendi pazarlamasına ve içerik üreticileri, ajanslar ile iş ortaklarının Sigo’da veya Sigo hakkında yayımladığı tanıtım içeriklerine uygulanan standartları belirler.

## 1. Yalnızca yetişkinler

Sigo 18+ bir hizmettir. Reşit olmayanları hedeflemeyiz, onlara reklam göstermeyiz veya bilerek ulaşmayız. Reklamlar, açılış sayfaları ve mağaza listeleme bilgileri açık yaş bilgisi (18+) içerir; çocuklara ağırlıklı olarak hitap edebilecek görsel, dil veya yerleşimler kullanılmaz. İçerik üreticisi ve iş ortakları Sigo’yu okullarda, gençlere yönelik kanallarda veya reşit olmayanları hedefleyen içeriklerde tanıtamaz.

## 2. Yasak konular ve ifadeler

Pazarlama içeriği şunları içeremez veya ima edemez: çocukların cinsel sömürüsü veya reşit olmayanları cinselleştiren herhangi bir şey; rıza dışı cinsel içerik; insan ticareti veya sömürü; zorlama ya da şiddet; aldatıcı iddialar. Sigo’nun işletmediği özellikler için "canlı yayın" veya "yapay zekâ arkadaş/içerik üretimi" iddiaları kullanmayız. Fiilen mevcut olmayan üçüncü taraf doğrulama sağlayıcılarını veya sertifikalarını varmış gibi göstermeyiz.

## 3. Dürüst iddialar ve kazanç

Gelir, kazanç, takipçi sayısı veya popülerlik garanti etmeyiz. İçerik üreticisi kazanç rakamları veya örnekleri gerçek, uygun kayıtlarla desteklenen ve platformun gerçek koşullarına dayalı olmalıdır; "hızlı zengin olma" vaatleri veya sahte kullanıcı yorumları yasaktır. Simüle edilmiş veya örnek senaryolar gerçek kazanç değil örnek olarak açıkça etiketlenmelidir. Hizmeti tanıtmak için sahte profil, bot veya yapay etkileşim kullanmayız.

## 4. Kampanyalar, bonuslar ve sanal coinler

Coin bonusları, cashback, davet ödülleri ve kampanyalar; uygunluk, limit ve süre dahil yayımlanmış koşullarına tabidir. Coinlerin değerini yanlış göstermeyiz: coinlerin nakit değeri yoktur ve paraya çevrilemez. Kampanyalardaki fiyatlar ve coin tutarları doğru olmalı ve önemli bilgilerin gizlenmesiyle yanıltıcı olmamalıdır.

## 5. Ödeme sağlayıcısı ve reklam standartları

Reklam ve satıcı uygulamalarımız yürürlükteki reklam hukukuna ve uygulama mağazaları, ödeme sağlayıcıları ile kart kuruluşlarının standartlarına uyumlu olacak şekilde tasarlanmıştır. Açık ticari kimlik (LITXTECH LTD), doğru destek iletişimi support@litxtech.com, yaş ve içerik açıklamaları kullanırız. Yetişkin içerikli görseller platform veya sağlayıcı politikasını ihlal edecek şekilde genel kitle yerleşimlerinde kullanılmaz.

## 6. İçerik üreticisi ve iş ortağı pazarlaması

Sigo’yu tanıtan içerik üreticileri, ajanslar ve iş ortakları: gerektiğinde kimliklerini açıkça belirtmeli; Sigo personeli gibi davranmamalı; politikalarımızı ihlal eden hizmetler sunmamalı; cinsel hizmet veya çevrimdışı buluşma vaat etmemeli ve bu politika ile Koşullarımıza uymalıdır. İhlallerde işbirliğini askıya alabilir veya sonlandırabiliriz.

## 7. İnceleme ve şikâyetler

Pazarlama materyallerini doğruluk ve ton açısından düzenli olarak inceleriz. Bir Sigo reklamı veya kampanyasıyla ilgili şikâyetler support@litxtech.com adresine gönderilebilir; inceler ve yanlış iddiaları derhal düzeltiriz. Bu politika; kanunlar, mağaza kuralları ve ödeme sağlayıcısı standartları değiştikçe gözden geçirilir.

İletişim: support@litxtech.com.$pol_tr$)
) as v(locale, title, body_md)
where p.slug = 'marketing'
on conflict (policy_id, locale) do nothing;

notify pgrst, 'reload schema';
