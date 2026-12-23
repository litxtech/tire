-- Trust & safety legal reconciliation — 2026-12-18.
-- Aligns existing published CMS policies with live systems:
--   * refund-policy (EN/TR): spent-coin refunds/reversals now recover earnings from recipients
--     first and may make the buyer's balance negative (migration 20270222100000).
--   * privacy (EN/TR): adds KYC/identity verification data and trust & safety record processing;
--     removes stale chat location-message wording.
--   * terms (EN/TR): adds trust, safety and payments policies section and age/identity wording.
-- Idempotent: each block is skipped when its marker text already exists.

-- refund-policy / en
update public.legal_policy_translations t
set body_md = replace(replace(replace(replace(replace(t.body_md, $old1_0$why a purchase from which any coin has already been spent — on a virtual gift to another user, a call or any other in-app feature — cannot be refunded, and how refunds work$old1_0$, $new1_0$why a purchase from which any coin has already been spent — on a virtual gift to another user, a call or any other in-app feature — is normally non-refundable, what happens if a spent-coin purchase is exceptionally refunded or reversed, and how refunds work$new1_0$), $old1_1$- Once any coin from a purchase is spent — a virtual gift to another user, a voice or video call, a frame, a photo unlock or any other in-app feature — that purchase is non-refundable.
- A refund is never taken back from the person who received your gift or from the user who earned on a call. That is exactly why spent coins are final.$old1_1$, $new1_1$- Once any coin from a purchase is spent — a virtual gift to another user, a voice or video call, a frame, a photo unlock or any other in-app feature — that purchase is normally non-refundable. A spent-coin purchase is refunded or reversed only if we approve an exceptional refund or the payment is reversed (for example by a chargeback); the recovery steps in section 4 then apply.
- If a spent-coin purchase is refunded or reversed, value already credited to other users as earnings is first recovered from their pending or withdrawable earnings. Any part that cannot be recovered is deducted from your coin balance, which may go negative and is offset automatically by your next coin purchases.$new1_1$), $old1_2$Once any part of your coin balance has been spent, the purchase is final and non-refundable. This applies whether the coins were bought minutes ago or weeks ago, whether one coin or the whole package was used, and whether the purchase was made inside the app or on our website.$old1_2$, $new1_2$Once any part of your coin balance has been spent, the purchase is final and non-refundable in the ordinary 24-hour process. This applies whether the coins were bought minutes ago or weeks ago, whether one coin or the whole package was used, and whether the purchase was made inside the app or on our website. The only exception is an exceptional refund approved by us or a payment reversal such as a chargeback; in that case the recovery steps below apply.$new1_2$), $old1_3$That is why the rule is strict: spend nothing from a purchase if you may want a refund.$old1_3$, $new1_3$That is why the rule is strict: spend nothing from a purchase if you may want a refund.

### If a refund is approved or a payment is reversed after coins were spent

In exceptional cases — for example where the law requires it, where a bank or card issuer reverses a payment, or where we decide that a refund is justified — we may refund or reverse a purchase even though some of its coins were already spent. In that case:

- Coins from the purchase that are still unspent in your wallet are removed.
- For spent coins, the related earnings are first recovered from the users who received them: first from earnings that are still pending, then from withdrawable earnings. We do not write a debt against those users for any amount that cannot be recovered.
- Any amount that cannot be recovered from those users — together with Sigo's own commission share on the transaction — is deducted from your coin balance. This may make your purchased and bonus coin balance negative.
- A negative balance prevents new spending until it is cleared. When you buy coins later, the negative balance is offset automatically and your balance returns to positive.
- Coins already paid out to other users in earlier withdrawals are not taken back from them.$new1_3$), $old1_4$No. A gift is spent the moment it is delivered, and the person who received it would be harmed by a reversal. Purchases from which any coins have been spent — on gifts, calls or any other feature — are non-refundable.$old1_4$, $new1_4$Normally no. A gift is spent the moment it is delivered, so purchases from which coins were spent — on gifts, calls or any other feature — are non-refundable in the ordinary 24-hour process. The only exception is an exceptional refund or payment reversal under section 4: earnings may then be recovered from the recipient’s pending or withdrawable balance, and any amount that cannot be recovered is deducted from your own balance, which may go negative.$new1_4$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'refund-policy'
  and t.locale = 'en'
  and position($mark1$If a refund is approved or a payment is reversed after coins were spent$mark1$ in t.body_md) = 0;

-- refund-policy / tr
update public.legal_policy_translations t
set body_md = replace(replace(replace(replace(replace(t.body_md, $old2_0$herhangi bir coinin harcandığı bir satın alımın — başka bir kullanıcıya sanal hediye, arama veya başka bir uygulama içi özellik — neden iade edilemeyeceğini ve$old2_0$, $new2_0$herhangi bir coinin harcandığı bir satın alımın — başka bir kullanıcıya sanal hediye, arama veya başka bir uygulama içi özellik — neden normal olarak iade edilemeyeceğini, harcanmış coin içeren bir satın alım istisnai olarak iade edilir veya tersine çevrilirse ne olduğunu ve$new2_0$), $old2_1$- Bir satın alımdan herhangi bir coin harcandığında — başka bir kullanıcıya sanal hediye, sesli veya görüntülü arama, çerçeve, fotoğraf kilidi açma ya da başka bir uygulama içi özellik — o satın alma iade edilemez.
- İade, hediyeni alan kişiden veya aramadan kazanan kullanıcıdan asla geri alınmaz. Harcanan coinlerin kesin olmasının nedeni tam olarak budur.$old2_1$, $new2_1$- Bir satın alımdan herhangi bir coin harcandığında — başka bir kullanıcıya sanal hediye, sesli veya görüntülü arama, çerçeve, fotoğraf kilidi açma ya da başka bir uygulama içi özellik — o satın alma normal olarak iade edilemez. Harcanmış coin içeren bir satın alma yalnızca istisnai bir iadeyi onayladığımızda veya ödeme tersine çevrildiğinde (örneğin ters ibraz) iade edilir ya da geri alınır; bu durumda bölüm 4’teki tahsil adımları uygulanır.
- Harcanmış coin içeren bir satın alma iade edilir veya tersine çevrilirse, diğer kullanıcılara kazanç olarak yazılmış değer önce onların bekleyen veya çekilebilir kazançlarından geri alınır. Tahsil edilemeyen kısım senin coin bakiyenden düşülür; bakiye eksiye düşebilir ve sonraki coin satın alımlarınla otomatik olarak mahsup edilir.$new2_1$), $old2_2$Coin bakiyenin herhangi bir kısmı harcandığında satın alma kesinleşir ve iade edilemez. Bu durum, coinlerin dakikalar önce mi yoksa haftalar önce mi alındığına, bir coinin mi yoksa tüm paketin mi kullanıldığına ve satın alımın uygulama içinden mi yoksa web sitemizden mi yapıldığına bakılmaksızın geçerlidir.$old2_2$, $new2_2$Coin bakiyenin herhangi bir kısmı harcandığında satın alma olağan 24 saatlik süreçte kesinleşir ve iade edilemez. Bu durum, coinlerin dakikalar önce mi yoksa haftalar önce mi alındığına, bir coinin mi yoksa tüm paketin mi kullanıldığına ve satın alımın uygulama içinden mi yoksa web sitemizden mi yapıldığına bakılmaksızın geçerlidir. Tek istisna, onayladığımız istisnai bir iade veya ters ibraz gibi bir ödeme tersine çevrilmesidir; bu durumda aşağıdaki tahsil adımları uygulanır.$new2_2$), $old2_3$Kuralın sıkı olmasının nedeni budur: iade isteyebileceğin bir satın alımdan hiçbir coin harcama.$old2_3$, $new2_3$Kuralın sıkı olmasının nedeni budur: iade isteyebileceğin bir satın alımdan hiçbir coin harcama.

### Harcanmış coinler varken iade onaylanır veya ödeme tersine çevrilirse

Bazı istisnai durumlarda — örneğin kanun bunu gerektirdiğinde, banka veya kart çıkarıcı bir ödemeyi tersine çevirdiğinde ya da iadenin haklı olduğuna karar verdiğimizde — bir satın alımın coinlerinin bir kısmı harcanmış olsa bile iade veya tersine çevirme yapabiliriz. Bu durumda:

- Satın alımdan cüzdanında hâlâ harcanmamış olan coinler kaldırılır.
- Harcanmış coinler için ilgili kazançlar önce onları alan kullanıcıların bekleyen kazançlarından, ardından çekilebilir kazançlarından geri alınır. Tahsil edilemeyen tutar için o kullanıcılara borç yazılmaz.
- Bu kullanıcılardan tahsil edilemeyen tutar — işlemdeki Sigo komisyon payıyla birlikte — senin coin bakiyenden düşülür. Bu durum satın alınmış ve bonus coin bakiyeni eksiye düşürebilir.
- Eksi bakiye, kapatılana kadar yeni harcama yapmayı engeller. Sonradan coin satın aldığında eksi bakiye otomatik olarak mahsup edilir ve bakiyen yeniden artıya geçer.
- Diğer kullanıcılara önceki çekimlerde ödenmiş coinler onlardan geri alınmaz.$new2_3$), $old2_4$Hayır. Hediye teslim edildiği anda harcanmış sayılır ve iadenin geri alınması hediyeyi alan kişiyi mağdur eder. Herhangi bir coinin harcandığı satın alımlar — hediyeler, aramalar veya başka özellikler — iade edilemez.$old2_4$, $new2_4$Normalde hayır. Hediye teslim edildiği anda harcanmış sayılır; bu nedenle coin harcanan satın alımlar — hediyeler, aramalar veya başka özellikler — olağan 24 saatlik süreçte iade edilemez. Tek istisna bölüm 4 kapsamındaki istisnai iade veya ödeme tersine çevrilmesidir: bu durumda kazançlar hediyeyi alanın bekleyen veya çekilebilir bakiyesinden geri alınabilir, tahsil edilemeyen tutar senin bakiyenden düşülür ve bakiyen eksiye düşebilir.$new2_4$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'refund-policy'
  and t.locale = 'tr'
  and position($mark2$Harcanmış coinler varken iade onaylanır veya ödeme tersine çevrilirse$mark2$ in t.body_md) = 0;

-- privacy / en
update public.legal_policy_translations t
set body_md = replace(replace(replace(replace(t.body_md, $old3_0$attachments such as photos, location messages you choose to
send, timestamps$old3_0$, $new3_0$attachments such as photos (and, in older chats, location messages sent before that feature was removed), timestamps$new3_0$), $old3_1$- If you send a location message in a chat, that specific location is shared with the members of that conversation at that moment.$old3_1$, $new3_1$- Location messages are no longer offered in chat. Location messages sent before that feature was removed remain visible in the conversation to its members.$new3_1$), $old3_2$
## 12. Changes to this policy$old3_2$, $new3_2$
## 12. Identity verification, KYC and safety records

We do not ask every user for an identity document to open an account. Where our rules require it — for example when a user applies for identity verification, requests a payout (withdrawal), or when activity or a report raises a concern about age, identity, fraud or safety — we may ask you to provide identity information and documents, such as photos of the front and back of an identity document, a selfie, and, where relevant, proof of address or bank account ownership details. We do not currently use an external identity-verification provider; these documents are reviewed by our authorised staff. Verification documents are stored in restricted private storage accessible only to authorised staff and are used only for verification, fraud prevention, safety, legal and payout compliance. You can ask about the status of a verification request through the contact channels in section 14.

Trust and safety records — reports you or others submit, content reports, takedown requests (including guest requests made without an account through sigochat.com/report-content), moderation decisions, appeals, restriction and closure actions, and related logs and evidence — are processed to keep Sigo safe, to enforce our policies, to handle appeals and to meet legal obligations. Guest takedown requests contain the name, email address, relationship to the content, and description you choose to provide. We keep these records as described in section 7, we do not sell them, and we do not delete moderation or complaint records merely because a related account is closed, except where the law requires it.

## 13. Changes to this policy$new3_2$), $old3_3$
## 13. Contact us$old3_3$, $new3_3$
## 14. Contact us$new3_3$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'privacy'
  and t.locale = 'en'
  and position($mark3$## 12. Identity verification, KYC and safety records$mark3$ in t.body_md) = 0;

-- privacy / tr
update public.legal_policy_translations t
set body_md = replace(replace(replace(replace(t.body_md, $old4_0$fotoğraf gibi ekler, göndermeyi seçtiğiniz konum mesajları, zaman damgaları$old4_0$, $new4_0$fotoğraf gibi ekler (ve eski sohbetlerde, özellik kaldırılmadan önce gönderilen konum mesajları), zaman damgaları$new4_0$), $old4_1$- Bir sohbette konum mesajı gönderirseniz, o belirli konum o anda o konuşmanın üyeleriyle paylaşılır.$old4_1$, $new4_1$- Konum mesajları artık sohbette sunulmuyor. Özellik kaldırılmadan önce gönderilen konum mesajları, konuşma üyeleri için sohbette görünür kalır.$new4_1$), $old4_2$
## 12. Bu politikadaki değişiklikler$old4_2$, $new4_2$
## 12. Kimlik doğrulama, KYC ve güvenlik kayıtları

Her kullanıcıdan hesap açmak için kimlik belgesi istemiyoruz. Kurallarımız gerektirdiğinde — örneğin bir kullanıcı kimlik doğrulaması başvurusu yaptığında, para çekme talebinde bulunduğunda ya da bir faaliyet veya şikâyet yaş, kimlik, dolandırıcılık veya güvenlik açısından endişe doğurduğunda — senden kimlik bilgileri ve belgeleri isteyebiliriz: kimlik belgesinin ön ve arka yüzünün fotoğrafları, bir selfie ve gerektiğinde adres kanıtı veya banka hesabı sahiplik bilgileri gibi. Şu anda harici bir kimlik doğrulama sağlayıcısı kullanmıyoruz; bu belgeler yetkili ekibimiz tarafından incelenir. Doğrulama belgeleri yalnızca yetkili personelin erişebildiği kısıtlı özel depolama alanında tutulur ve yalnızca doğrulama, dolandırıcılık önleme, güvenlik, hukuki ve ödeme (payout) uyumu için kullanılır. Bir doğrulama talebinin durumunu bölüm 14’teki iletişim kanallarından sorabilirsin.

Güvenlik kayıtları — senin veya başkalarının gönderdiği şikâyetler, içerik bildirimleri, kaldırma talepleri (sigochat.com/report-content üzerinden hesapsız yapılan misafir talepleri dâhil), moderasyon kararları, itirazlar, kısıtlama ve kapatma işlemleri ile ilgili kayıtlar ve deliller — Sigo’yu güvende tutmak, politikalarımızı uygulamak, itirazları sonuçlandırmak ve yasal yükümlülükleri yerine getirmek için işlenir. Misafir kaldırma talepleri, sağlamayı seçtiğin ad, e-posta adresi, içerikle ilişki ve açıklama bilgilerini içerir. Bu kayıtları bölüm 7’de açıklandığı şekilde saklarız, satmayız ve kanun aksini gerektirmedikçe yalnızca ilgili hesap kapatıldı diye moderasyon veya şikâyet kayıtlarını silmeyiz.

## 13. Bu politikadaki değişiklikler$new4_2$), $old4_3$
## 13. Bizimle iletişime geçin$old4_3$, $new4_3$
## 14. Bizimle iletişime geçin$new4_3$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'privacy'
  and t.locale = 'tr'
  and position($mark4$## 12. Kimlik doğrulama, KYC ve güvenlik kayıtları$mark4$ in t.body_md) = 0;

-- terms / en
update public.legal_policy_translations t
set body_md = replace(replace(replace(t.body_md, $old5_0$including messages, photos, and location
messages.$old5_0$, $new5_0$including messages, photos, and other attachments.$new5_0$), $old5_1$
## 17. Changes to these Terms$old5_1$, $new5_1$
## 17. Trust, safety and payments policies

The following policies form part of these Terms and explain how we enforce the rules and handle content, reports, payments and payouts:

- Adult Content & Acceptable Use Policy — what content and conduct is prohibited.
- Age Verification & Child Safety Policy — how the 18+ requirement works and how we respond to reports involving minors.
- Consent, Image & Video Rights Policy — the consent needed before uploading or sharing someone's image, voice or video.
- Human Trafficking & Anti-Exploitation Policy.
- Content Moderation & Enforcement Policy — how reports are reviewed, what actions we may take and how long records are kept.
- Complaint, Takedown & Appeals Policy — how users and third parties can report content, request a takedown without an account, and appeal moderation decisions.
- Payment Card & Virtual Coins Policy — coin purchases, billing, refunds, chargebacks and prohibited payment activity.
- Earnings, Payout & KYC Policy — creator earnings, withdrawal rules and identity verification (KYC).

These policies are available in the app under Settings → All policies and on this website. Where these Terms and a policy conflict, the policy that specifically addresses the subject applies to that subject.

Age and identity verification: we rely on your 18+ declaration at registration and server-side age checks; we do not currently verify the age of every user before access. Where a concern arises — for example from a report, a safety review or a payout request — we may ask you to complete identity verification or KYC. Refusing a reasonable verification request may lead to temporary restrictions or account closure as described in the policies above.

## 18. Changes to these Terms$new5_1$), $old5_2$
## 18. Contact$old5_2$, $new5_2$
## 19. Contact$new5_2$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'terms'
  and t.locale = 'en'
  and position($mark5$## 17. Trust, safety and payments policies$mark5$ in t.body_md) = 0;

-- terms / tr
update public.legal_policy_translations t
set body_md = replace(replace(replace(t.body_md, $old6_0$Mesajlar, fotoğraflar ve konum mesajları dâhil olmak üzere$old6_0$, $new6_0$Mesajlar, fotoğraflar ve diğer ekler dâhil olmak üzere$new6_0$), $old6_1$
## 17. İşbu Şartlarda yapılan değişiklikler$old6_1$, $new6_1$
## 17. Güvenlik, topluluk ve ödeme politikaları

Aşağıdaki politikalar bu Kullanım Şartları’nın bir parçasıdır ve kuralları nasıl uyguladığımızı, içerik, şikâyet, ödeme ve kazançlarla nasıl ilgilendiğimizi açıklar:

- Yetişkin İçerik ve Kabul Edilebilir Kullanım Politikası — hangi içerik ve davranışların yasak olduğu.
- Yaş Doğrulama ve Çocuk Güvenliği Politikası — 18+ koşulunun nasıl işlediği ve reşit olmayanlarla ilgili bildirimlere nasıl karşılık verdiğimiz.
- Rıza, Görsel ve Video Hakları Politikası — bir kişinin görüntüsünü, sesini veya videosunu yüklemeden ya da paylaşmadan önce gereken rıza.
- İnsan Ticareti ve Sömürüyle Mücadele Politikası.
- İçerik Moderasyonu ve Yaptırım Politikası — şikâyetlerin nasıl incelendiği, hangi işlemleri uygulayabileceğimiz ve kayıtların ne kadar tutulduğu.
- Şikâyet, Kaldırma ve İtiraz Politikası — kullanıcıların ve üçüncü kişilerin içeriği nasıl bildirebileceği, hesap olmadan nasıl kaldırma talebi yapabileceği ve moderasyon kararlarına nasıl itiraz edebileceği.
- Ödeme Kartı ve Sanal Coin Politikası — coin satın alımları, faturalandırma, iadeler, ters ibrazlar ve yasak ödeme faaliyetleri.
- Kazançlar, Ödeme ve KYC Politikası — içerik üretici kazançları, çekim kuralları ve kimlik doğrulaması (KYC).

Bu politikalara uygulamada Ayarlar → Tüm politikalar altından ve bu web sitesinden ulaşabilirsin. Bu Şartlar ile bir politika çeliştiğinde, o konuyu özel olarak düzenleyen politika o konuda uygulanır.

Yaş ve kimlik doğrulaması: Kayıtta 18+ beyanına ve sunucu tarafı yaş kontrollerine dayanırız; şu anda her kullanıcının yaşını erişim öncesinde doğrulamıyoruz. Bir endişe doğduğunda — örneğin bir şikâyet, güvenlik incelemesi veya para çekme talebi nedeniyle — senden kimlik doğrulaması veya KYC tamamlamanı isteyebiliriz. Makul bir doğrulama talebini reddetmek, yukarıdaki politikalarda açıklandığı şekilde geçici kısıtlamalara veya hesabın kapatılmasına yol açabilir.

## 18. İşbu Şartlarda yapılan değişiklikler$new6_1$), $old6_2$
## 18. İletişim$old6_2$, $new6_2$
## 19. İletişim$new6_2$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'terms'
  and t.locale = 'tr'
  and position($mark6$## 17. Güvenlik, topluluk ve ödeme politikaları$mark6$ in t.body_md) = 0;

notify pgrst, 'reload schema';
