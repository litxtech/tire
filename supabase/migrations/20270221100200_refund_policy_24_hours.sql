-- Sigo Cancellation & Refund Policy (İptal ve İade Politikası): iade süresi 24 GÜN -> 24 SAAT düzeltmesi.
-- 17 dildeki başlık ve gövdeleri günceller; admin panelden yapılmış olabilecek içerik değişikliklerini korumaz.

insert into public.legal_policies (slug, status, sort_order)
values ('refund-policy', 'published', 90)
on conflict (slug) do update
set status = excluded.status,
    updated_at = now();

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Cancellation & Refund Policy', $rp_en$This Cancellation & Refund Policy explains when a Sigo coin purchase can be cancelled and refunded, how the 24-hour rule works for coins you have not spent, and why a purchase from which any coin has already been spent — on a virtual gift to another user, a call or any other in-app feature — cannot be refunded. It should be read together with our Terms of Service.

**The short version**

- Purchased coins that are still untouched in your wallet can be cancelled and refunded within 24 hours of the purchase date.
- Once any coin from a purchase is spent — a virtual gift to another user, a voice or video call, a frame, a photo unlock or any other in-app feature — that purchase is non-refundable.
- A refund is never taken back from the person who received your gift or from the user who earned on a call. That is exactly why spent coins are final.
- If you do not request a refund, unspent purchased coins simply stay in your Sigo wallet and remain available for you to use.
- Promotional, bonus and cashback coins have no cash value and are never paid out in cash.
- Refunds always go back to the original payment method through the App Store or Google Play, never to another card or account.

## 1. Scope of this policy

This policy applies to virtual coins purchased inside the Sigo mobile app for iOS (App Store) and Android (Google Play), and to any promotional or bonus coins credited with those purchases. It does not cover VIP subscriptions or other store products, which are dealt with separately in section 10.

In this policy, “purchased coins” means coins you paid for; “bonus coins” means coins Sigo added as a promotion, bundle bonus or cashback; “spent coins” means any coins that were deducted from your wallet for a feature, gift, call or other item. Sigo coins are prepaid virtual credit with no cash value: they cannot be transferred to another person and cannot be cashed out.

## 2. The 24-hour rule for unspent coins

If you have purchased coins and not a single coin from that purchase has been spent, you may cancel the purchase and request a refund within 24 hours of the purchase date, counted from the moment the store confirms the payment to your account.

The rule is deliberately simple: the coins must still be in your wallet, whole and untouched. When the conditions in this policy are met, we initiate the refund to the original payment method, the purchase is cancelled, and the coins covered by the refund are removed from your wallet together with any bonus coins credited for that purchase.

After the 24-hour window has passed, purchased coins can no longer be cancelled and refunded under this policy. They do not disappear: they stay in your wallet for as long as your account remains active.

## 3. When a purchase is not refundable

Once any part of your coin balance has been spent, the purchase is final and non-refundable. This applies whether the coins were bought minutes ago or weeks ago, and whether one coin or the whole package was used.

The reason is not a technicality. A spent coin has already delivered something of value to someone else. When you send a virtual gift, the person who receives it sees a real gift from you; the value credited to them, or to a creator on a call, is real to them too. If Sigo reversed the purchase afterwards, an innocent third person — the gift recipient or the user who earned from that call — would be left out of pocket or unfairly penalised for a decision they had no part in. That is why the rule is strict: spend nothing from a purchase if you may want a refund.

**Spending that makes a purchase non-refundable includes, for example:**

- virtual gifts sent to another user in a chat, on a call or on a post;
- voice and video calls, where coins are charged per minute of connected time;
- avatar frames, private photo unlocks, profile boosts and any other coin-priced item;
- any other feature, reward or extra that deducts coins from your wallet.

## 4. If you do not request a refund

Requesting a refund is optional. If you do not ask for one, nothing happens to your balance: unspent purchased coins stay in your Sigo wallet, keep their full value and can be used at any time on any feature they cover.

Purchased coins do not expire while your account is in good standing. Bonus coins may expire or be withdrawn under their promotional terms, so it is best to use them within any period shown when they were credited.

You can check your current balance and the history of purchases, spends, gifts and refunds in the wallet section of the app. If you are unsure how many coins remain from a particular purchase, contact support before spending anything.

## 5. Bonus, promotional and cashback coins

Promotional coins, package bonuses and cashback are a gift from Sigo, not a purchase. They have no cash value, are never refunded in cash and are not transferred to another account.

When a purchase that earned bonus coins is refunded, the bonus coins credited for it are removed together with the refunded coins. If some bonus coins were already spent, Sigo may offset their value against the refundable amount, or decline the refund where the terms of the promotion say so, always within the limits of applicable law.

Bonuses may also be reversed if a payment is reversed, a chargeback is filed or a promotion is abused.

## 6. How to request a cancellation or refund

Refunds are handled by a small support team and every request is reviewed by a person. Please follow these steps so your request can be processed without delay.

## 7. Store processing and timing

All coin payments are processed by Apple or Google, not by Sigo directly. Every refund therefore also travels back through the store that handled the payment: Apple for iOS purchases and Google for Android purchases. Sigo cannot send a refund to a different card, bank account or wallet.

We initiate approved refunds within 2 business days of confirming that the coins are unspent. The time until the money appears on your statement depends on the store and your bank and is typically 5–10 business days; some payment methods take longer.

If the store requires you to submit the request directly — for example through “Report a Problem” on Apple’s website or the Google Play order history — we will tell you exactly where to click. You may also contact the store yourself at any time; where the store approves a refund, the coins covered by it are removed from your wallet.

Refunds are normally issued in the same currency and for the amount charged, including taxes. Currency exchange differences applied by your bank are outside Sigo’s control.

## 8. Your statutory rights

Nothing in this policy limits or excludes any right you have under mandatory consumer protection law in your country of residence. The 24-hour rule is an additional, voluntary commitment by Sigo; it does not replace or reduce your legal rights.

Where mandatory law gives you a right to cancel a digital purchase, that right remains available under the conditions and time limits set by that law. Where this policy is more generous than the law — for example by allowing 24 hours for unspent coins — this policy applies. Where the law is more generous than this policy, the law prevails.

## 9. Failed, duplicate or unauthorised purchases

If you paid but the coins never arrived, the same package was charged twice, or you do not recognise a purchase, contact support immediately at support@litxtech.com. We will check the transaction with the store and, where the purchase was not delivered, restore the coins or refund them.

If you believe someone else used your account or payment method without permission, change your password, sign out of all devices and contact us. Where the coins are still unspent, we can usually help by refunding them and securing the account.

If your card was charged and you start a chargeback with your bank instead of contacting us first, we will cooperate with the store and the bank. Please note that after an account has spent coins that were later charged back, Sigo may suspend the account and may recover the value of gifts or calls already delivered to other users, to the extent the law allows.

## 10. VIP subscriptions and other products

VIP is a recurring subscription, not a coin package. It is billed and renewed by the App Store or Google Play, and it is cancelled through the same store — never by deleting the app or your account.

Refund requests for a VIP subscription are governed by the store’s rules and applicable consumer law, and our VIP pages explain how to cancel, manage and restore a purchase. This Cancellation & Refund Policy applies only to coins and does not change any right you have regarding a subscription.

## 11. Account deletion

Deleting your Sigo account permanently removes your wallet, your coins and your purchase history. Unspent coins cannot be refunded after the account has been deleted, because the balance no longer exists to verify.

If you want a refund for unspent coins, request it before you delete your account, while the coins are still in your wallet.

## 12. Fraud, abuse and changes to this policy

Sigo may refuse a refund and, where appropriate, suspend or close an account if it reasonably believes that a request is fraudulent or abusive — for example repeated refund requests for the same purchase, forged receipts, chargeback abuse, resale of coins, use of stolen payment methods, or purchases made by or for a minor.

We may update this policy to reflect changes to the app, the stores or the law. The “Updated” date at the top of this page shows the latest revision, and the version in force when you purchased is the one that applies to that purchase. Material changes are announced in the app or by email before they take effect.

This policy is governed by the laws of England and Wales, without affecting mandatory protections available to you where you live.

Questions about a purchase or this policy are welcome at support@litxtech.com. Sigo is published by LITXTECH LTD, company no. 16745093, registered in England and Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Four steps to request a refund

1. **Contact us from your registered email** — Write to support@litxtech.com from the email address linked to your Sigo account, or open Settings → Help in the app. A request from an unrelated address cannot be verified.
2. **Send the store receipt or order number** — Include the receipt you received from the App Store or Google Play, or the order number, the purchase date, the package name and the Apple ID or Google account used for the payment.
3. **Keep the coins unspent until we reply** — Leave the coins untouched while the request is open. If any coin from the purchase is spent before the review is complete, the purchase becomes non-refundable.
4. **Receive our decision and the refund** — We reply within 2 business days. If the request is approved, we initiate the refund through the same store; the money returns to your original payment method, usually within 5–10 business days depending on your bank.

> **EU and UK customers.** If you are a consumer in the European Union or the United Kingdom, you normally have 14 days to withdraw from a digital content purchase unless supply began with your prior express consent and acknowledgement that your right to withdraw is lost. Our 24-hour unspent-coin rule runs in addition to these rights and never takes them away.

## Questions about a refund?

Our support team reads every message and replies within 2 business days. Write to us from the email linked to your account: support@litxtech.com

### Can I get a refund for coins I already sent as a gift?

No. A gift is spent the moment it is delivered, and the person who received it would be harmed by a reversal. Purchases from which any coins have been spent — on gifts, calls or any other feature — are non-refundable.

### How long do I have to request a refund?

Purchased coins that are still unspent can be refunded within 24 hours of the purchase date. After 24 hours the purchase can no longer be cancelled or refunded under this policy, but the coins stay in your wallet and remain usable.

### How do I request a refund for unspent coins?

Email support@litxtech.com from your registered address with the App Store or Google Play receipt or order number, the purchase date and the package name. Keep the coins unspent until we reply, usually within 2 business days.

### What happens to bonus coins if I get a refund?

Bonus, promotional and cashback coins are not refunded in cash. When a purchase is refunded, the bonus coins credited for it are removed from your wallet; if they were already spent, their value may be offset against the refund.

### How long does the refund take?

We initiate approved refunds within 2 business days. The money returns to your original payment method, usually within 5–10 business days, depending on the App Store, Google Play and your bank.

### My coins are still in my wallet after 24 hours. Will they disappear?

No. Unspent purchased coins stay in your wallet for as long as your account is active and keep their full value. They simply can no longer be exchanged for a cash refund under this policy.$rp_en$),
  ('tr', 'İptal ve İade Politikası', $rp_tr$Bu İptal ve İade Politikası, bir Sigo coin satın alımının ne zaman iptal edilip iade edilebileceğini, harcanmamış coinler için 24 saatlik kuralın nasıl işlediğini ve herhangi bir coinin harcandığı bir satın alımın — başka bir kullanıcıya gönderilen sanal hediye, bir arama veya uygulama içi başka bir özellik — neden iade edilemeyeceğini açıklar. Kullanım Şartları ile birlikte okunmalıdır.

**Kısa özet**

- Cüzdanında hâlâ el değmemiş duran satın alınmış coinler, satın alma tarihinden itibaren 24 saat içinde iptal edilip iade edilebilir.
- Bir satın alımdan herhangi bir coin harcandığında — başka bir kullanıcıya sanal hediye, sesli veya görüntülü arama, çerçeve, fotoğraf açma ya da başka bir uygulama içi özellik — o satın alım iade edilemez.
- İade, hediyeyi alan kişiden veya aramadan kazanan kullanıcıdan asla geri alınmaz. Harcanan coinlerin kesin olmasının nedeni tam olarak budur.
- İade talep etmezsen harcanmamış satın alınmış coinler Sigo cüzdanında kalır ve kullanmaya hazır olmaya devam eder.
- Promosyon, bonus ve geri ödeme coinlerinin nakit değeri yoktur ve asla nakden ödenmez.
- İadeler her zaman App Store veya Google Play üzerinden ödemenin yapıldığı asıl yönteme yapılır; başka bir karta veya hesaba asla gönderilmez.

## 1. Bu politikanın kapsamı

Bu politika, Sigo mobil uygulaması içinde iOS (App Store) ve Android (Google Play) için satın alınan sanal coinler ile bu satın alımlarla hesaba eklenen promosyon veya bonus coinleri kapsar. VIP abonelikleri ve diğer mağaza ürünleri bu kapsamda değildir; bunlar 10. bölümde ayrıca ele alınır.

Bu politikada “satın alınmış coin”, bedelini ödediğin coinleri; “bonus coin”, Sigo’nun promosyon, paket bonusu veya geri ödeme olarak eklediği coinleri; “harcanmış coin” ise bir özellik, hediye, arama veya başka bir ürün için cüzdanından düşülen coinleri ifade eder. Sigo coinleri nakit değeri olmayan ön ödemeli sanal kredidir: başka bir kişiye devredilemez ve nakde çevrilemez.

## 2. Harcanmamış coinler için 24 saatlik kural

Coin satın aldıysan ve o satın alıma ait tek bir coin bile harcanmadıysa, mağazanın ödemeyi hesabına onayladığı andan itibaren 24 saat içinde satın alımı iptal edip iade talep edebilirsin.

Kural bilerek basittir: coinler hâlâ cüzdanında, eksiksiz ve el değmemiş olmalıdır. Bu politikadaki koşullar sağlandığında iadeyi asıl ödeme yöntemine başlatırız, satın alım iptal edilir ve iade kapsamındaki coinler, o satın alım için verilen bonus coinlerle birlikte cüzdanından çıkarılır.

24 saatlik süre geçtikten sonra satın alınmış coinler bu politika kapsamında artık iptal edilip iade edilemez. Yine de kaybolmazlar: hesabın açık olduğu sürece cüzdanında kalırlar.

## 3. Satın alımın iade edilemeyeceği durumlar

Coin bakiyenin herhangi bir kısmı harcandığında satın alım kesinleşir ve iade edilemez. Bu, coinlerin birkaç dakika önce ya da haftalar önce alınmış olmasına ve bir coinin mi yoksa paketin tamamının mı kullanıldığına bakılmaksızın geçerlidir.

Bunun nedeni teknik bir ayrıntı değildir. Harcanan coin, başka birine çoktan bir değer ulaştırmıştır. Sanal bir hediye gönderdiğinde, hediyeyi alan kişi senden gerçek bir hediye görür; ona ya da bir aramada içerik üreticisine yazılan değer onlar için de gerçektir. Sigo satın alımı sonradan geri alsaydı, masum bir üçüncü kişi — hediyeyi alan ya da o aramadan kazanan kullanıcı — hiç dahli olmadığı bir karar yüzünden mağdur olur veya cezalandırılmış hissederdi. Kuralın sıkı olmasının nedeni budur: iade isteyebileceğin bir satın alımdan hiçbir coin harcama.

**Satın alımı iade edilemez kılan harcamalara örnekler:**

- sohbette, aramada veya gönderide başka bir kullanıcıya gönderilen sanal hediyeler;
- bağlı kalınan süre için dakika başına coin ücretlendirilen sesli ve görüntülü aramalar;
- avatar çerçeveleri, özel fotoğraf açma, profil öne çıkarma ve coin ile satılan diğer öğeler;
- cüzdanından coin düşen her türlü özellik, ödül veya ekstra.

## 4. İade talep etmezsen ne olur?

İade talep etmek isteğe bağlıdır. Talep etmezsen bakiyende bir değişiklik olmaz: harcanmamış satın alınmış coinler Sigo cüzdanında kalır, tam değerini korur ve kapsadıkları her özellik için istediğin zaman kullanılabilir.

Satın alınmış coinler, hesabın iyi durumda olduğu sürece sona ermez. Bonus coinler ise promosyon şartlarına göre sona erebilir veya geri alınabilir; bu yüzden onları hesaba eklendiği anda gösterilen süre içinde kullanmak en iyisidir.

Güncel bakiyeni ve satın alma, harcama, hediye ve iade geçmişini uygulamanın cüzdan bölümünden görebilirsin. Belirli bir satın alımdan kaç coin kaldığından emin değilsen bir şey harcamadan önce destekle iletişime geç.

## 5. Bonus, promosyon ve geri ödeme coinleri

Promosyon coinleri, paket bonusları ve geri ödemeler Sigo’nun bir hediyesidir, satın alım değildir. Nakit değerleri yoktur, asla nakden iade edilmez ve başka bir hesaba aktarılmaz.

Bonus coin kazandıran bir satın alım iade edildiğinde, o satın alım için verilen bonus coinler de iade edilen coinlerle birlikte çıkarılır. Bonus coinlerin bir kısmı harcanmışsa Sigo bunların değerini iade tutarından mahsup edebilir veya promosyon şartları bunu öngörüyorsa iadeyi reddedebilir; bu her zaman yürürlükteki hukukun sınırları içinde yapılır.

Bir ödeme geri alınırsa, ters ibraz başlatılırsa veya bir promosyon kötüye kullanılırsa bonuslar da geri alınabilir.

## 6. İptal veya iade nasıl talep edilir?

İadeler küçük bir destek ekibi tarafından yürütülür ve her talep bir kişi tarafından incelenir. Talebinin gecikmeden işleme alınması için lütfen şu adımları izle.

## 7. Mağaza işlemi ve süreler

Tüm coin ödemeleri Sigo tarafından değil, Apple veya Google tarafından işlenir. Bu nedenle her iade de ödemeyi yürüten mağazadan geri geçer: iOS satın alımları için Apple, Android satın alımları için Google. Sigo iadeyi farklı bir karta, banka hesabına veya cüzdana gönderemez.

Onaylanan iadeleri, coinlerin harcanmadığını doğruladıktan sonra 2 iş günü içinde başlatırız. Paranın ekstrene yansıması mağazaya ve bankana bağlıdır ve genellikle 5–10 iş günü sürer; bazı ödeme yöntemlerinde daha uzun olabilir.

Mağaza talebi doğrudan senin iletmeni istiyorsa — örneğin Apple’ın web sitesindeki “Sorun Bildirin” ya da Google Play sipariş geçmişi üzerinden — tam olarak nereye tıklaman gerektiğini sana söyleriz. Mağazayla istediğin zaman kendin de iletişime geçebilirsin; mağazanın onayladığı iadede kapsanan coinler cüzdanından çıkarılır.

İadeler normalde aynı para biriminde ve vergiler dahil tahsil edilen tutar üzerinden yapılır. Bankanın uyguladığı kur farkları Sigo’nun kontrolü dışındadır.

## 8. Yasal hakların

Bu politikadaki hiçbir hüküm, ikamet ettiğin ülkenin zorunlu tüketici koruma mevzuatından doğan haklarını sınırlamaz veya ortadan kaldırmaz. 24 saatlik kural Sigo’nun ek ve gönüllü taahhüdüdür; yasal haklarının yerine geçmez ve onları azaltmaz.

Zorunlu mevzuat sana bir dijital satın alımı iptal etme hakkı veriyorsa, bu hak kanunun öngördüğü koşullar ve süreler içinde geçerliliğini korur. Bu politika kanundan daha cömert olduğunda — örneğin harcanmamış coinler için 24 saat tanıdığında — bu politika uygulanır. Kanun bu politikadan daha geniş hak veriyorsa kanun geçerlidir.

## 9. Ulaşmayan, mükerrer veya izinsiz satın alımlar

Ödeme yaptıysan ama coinler gelmediyse, aynı paket iki kez ücretlendirildiyse veya tanımadığın bir satın alma görüyorsan hemen support@litxtech.com adresinden destekle iletişime geç. İşlemi mağazayla kontrol eder; satın alım teslim edilmediyse coinleri yükler veya iade ederiz.

Hesabını veya ödeme yöntemini bir başkasının izinsiz kullandığını düşünüyorsan şifreni değiştir, tüm cihazlardan çıkış yap ve bizimle iletişime geç. Coinler hâlâ harcanmamışsa genellikle iade ederek ve hesabı güvenceye alarak yardımcı olabiliriz.

Kartından ücret alındıysa ve önce bizimle iletişime geçmek yerine bankanda ters ibraz başlattıysan, mağaza ve bankayla iş birliği yaparız. Unutma: bir hesap, sonradan ters ibraz edilen coinleri harcamışsa Sigo hesabı askıya alabilir ve yasaların izin verdiği ölçüde başka kullanıcılara ulaştırılmış hediye veya aramaların değerini talep edebilir.

## 10. VIP abonelikleri ve diğer ürünler

VIP bir coin paketi değil, yenilenen bir aboneliktir. App Store veya Google Play tarafından faturalandırılır ve yenilenir; aynı mağaza üzerinden iptal edilir — uygulamayı veya hesabını silerek asla iptal edilmiş olmaz.

VIP aboneliği için iade talepleri mağazanın kurallarına ve yürürlükteki tüketici hukukuna tabidir; VIP sayfalarımız satın alımın nasıl iptal edileceğini, yönetileceğini ve geri yükleneceğini açıklar. Bu İptal ve İade Politikası yalnızca coinler için geçerlidir ve aboneliğe ilişkin haklarını değiştirmez.

## 11. Hesap silme

Sigo hesabını silmek cüzdanını, coinlerini ve satın alma geçmişini kalıcı olarak kaldırır. Hesap silindikten sonra harcanmamış coinler iade edilemez, çünkü doğrulanacak bir bakiye artık yoktur.

Harcanmamış coinler için iade istiyorsan, hesabını silmeden önce ve coinler hâlâ cüzdanındayken talep et.

## 12. Kötüye kullanım, dolandırıcılık ve bu politikadaki değişiklikler

Sigo, bir talebin hileli veya kötüye kullanım niteliğinde olduğuna makul olarak inanırsa iadeyi reddedebilir ve uygun olduğunda hesabı askıya alabilir ya da kapatabilir — örneğin aynı satın alım için tekrarlanan iade talepleri, sahte fişler, ters ibraz istismarı, coin satışı, çalıntı ödeme yöntemlerinin kullanımı veya bir çocuk tarafından ya da çocuk için yapılan satın alımlar.

Uygulamadaki, mağazalardaki veya mevzuattaki değişiklikleri yansıtmak için bu politikayı güncelleyebiliriz. Bu sayfanın üstündeki “Güncellendi” tarihi son revizyonu gösterir ve satın alımını yaptığın anda yürürlükte olan sürüm o satın alıma uygulanır. Önemli değişiklikler yürürlüğe girmeden önce uygulamada veya e-posta ile duyurulur.

Bu politika, bulunduğun yerde sana tanınan zorunlu korumaları etkilemeksizin İngiltere ve Galler hukukuna tabidir.

Satın alımlar veya bu politika hakkındaki sorularını support@litxtech.com adresine iletebilirsin. Sigo, İngiltere ve Galler’de tescil edilmiş LITXTECH LTD (şirket no. 16745093, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Birleşik Krallık) tarafından yayımlanır.

## İade talebi için dört adım

1. **Kayıtlı e-postandan bize yaz** — Sigo hesabına bağlı e-posta adresinden support@litxtech.com adresine yaz veya uygulamada Ayarlar → Yardım bölümünü aç. İlgisiz bir adresten gelen talep doğrulanamaz.
2. **Mağaza fişini veya sipariş numarasını gönder** — App Store ya da Google Play’den aldığın fişi veya sipariş numarasını, satın alma tarihini, paket adını ve ödemede kullanılan Apple ID veya Google hesabını ekle.
3. **Yanıt gelene kadar coinleri harcama** — Talep açıkken coinlere dokunma. İnceleme tamamlanmadan satın alımdan herhangi bir coin harcanırsa satın alım iade edilemez hâle gelir.
4. **Kararımızı ve iadeni al** — 2 iş günü içinde yanıt veririz. Talep onaylanırsa iadeyi aynı mağaza üzerinden başlatırız; para bankana bağlı olarak genellikle 5–10 iş günü içinde asıl ödeme yöntemine döner.

> **AB ve Birleşik Krallık müşterileri.** Avrupa Birliği veya Birleşik Krallık’ta tüketiciysen, dijital içerik satın alımından normalde 14 gün içinde cayabilirsin; ancak içerik, cayma hakkını kaybettiğini kabul ederek önceden açık onay verdiğin için teslim edilmeye başlandıysa bu hak sona erer. 24 saatlik harcanmamış coin kuralımız bu haklara ek olarak işler ve onları asla ortadan kaldırmaz.

## İadeyle ilgili sorular

Destek ekibimiz her mesajı okur ve 2 iş günü içinde yanıtlar. Hesabına bağlı e-posta adresinden bize yaz: support@litxtech.com

### Hediye olarak gönderdiğim coinler için iade alabilir miyim?

Hayır. Hediye teslim edildiği anda harcanmış sayılır ve iadenin geri alınması hediyeyi alan kişiyi mağdur eder. Herhangi bir coinin harcandığı satın alımlar — hediyeler, aramalar veya başka özellikler — iade edilemez.

### İade talep etmek için ne kadar sürem var?

Hâlâ harcanmamış satın alınmış coinler, satın alma tarihinden itibaren 24 saat içinde iade edilebilir. 24 saatten sonra satın alım bu politika kapsamında artık iptal edilip iade edilemez; ancak coinler cüzdanında kalır ve kullanılabilir.

### Harcanmamış coinler için iadeyi nasıl talep ederim?

Kayıtlı adresinden support@litxtech.com’a App Store ya da Google Play fişi veya sipariş numarası, satın alma tarihi ve paket adıyla e-posta gönder. Genellikle 2 iş günü içinde yanıt verene kadar coinleri harcama.

### İade alırsam bonus coinlere ne olur?

Bonus, promosyon ve geri ödeme coinleri nakden iade edilmez. Bir satın alım iade edildiğinde o satın alım için verilen bonus coinler cüzdanından çıkarılır; daha önce harcanmışlarsa değerleri iade tutarından mahsup edilebilir.

### İade ne kadar sürer?

Onaylanan iadeleri 2 iş günü içinde başlatırız. Para, App Store, Google Play ve bankana bağlı olarak genellikle 5–10 iş günü içinde asıl ödeme yöntemine döner.

### 24 saat geçti, coinlerim hâlâ cüzdanımda. Kaybolacaklar mı?

Hayır. Harcanmamış satın alınmış coinler hesabın açık olduğu sürece cüzdanında kalır ve tam değerini korur. Yalnızca bu politika kapsamında artık nakden iadeye konu olamazlar.$rp_tr$),
  ('es', 'Política de Cancelación y Reembolso', $rp_es$Esta Política de Cancelación y Reembolso explica cuándo se puede cancelar y reembolsar una compra de monedas Sigo, cómo funciona la regla de 24 horas para las monedas que no has gastado y por qué una compra de la que ya se ha gastado alguna moneda — en un regalo virtual a otro usuario, una llamada o cualquier otra función de la app — no puede reembolsarse. Debe leerse junto con nuestros Términos del Servicio.

**Resumen breve**

- Las monedas compradas que siguen intactas en tu cartera pueden cancelarse y reembolsarse dentro de las 24 horas siguientes a la fecha de compra.
- En cuanto se gasta cualquier moneda de una compra — un regalo virtual a otro usuario, una llamada de voz o vídeo, un marco, un desbloqueo de foto o cualquier otra función — esa compra no es reembolsable.
- El reembolso nunca se recupera de la persona que recibió tu regalo ni del usuario que ganó en una llamada. Por eso mismo las monedas gastadas son definitivas.
- Si no solicitas un reembolso, las monedas compradas no gastadas simplemente se quedan en tu cartera Sigo y siguen disponibles para ti.
- Las monedas promocionales, de bonificación y de cashback no tienen valor en efectivo y nunca se pagan en dinero.
- Los reembolsos siempre vuelven al método de pago original a través de la App Store o Google Play, nunca a otra tarjeta o cuenta.

## 1. Alcance de esta política

Esta política se aplica a las monedas virtuales compradas dentro de la app móvil de Sigo para iOS (App Store) y Android (Google Play), y a las monedas promocionales o de bonificación acreditadas con esas compras. No cubre las suscripciones VIP ni otros productos de la tienda, que se tratan por separado en la sección 10.

En esta política, «monedas compradas» son las monedas que pagaste; «monedas de bonificación» son las que Sigo añadió como promoción, bonificación de paquete o cashback; «monedas gastadas» son las monedas descontadas de tu cartera por una función, regalo, llamada u otro artículo. Las monedas Sigo son crédito virtual prepago sin valor en efectivo: no se pueden transferir a otra persona ni cambiar por dinero.

## 2. La regla de 24 horas para monedas no gastadas

Si has comprado monedas y no se ha gastado ni una sola moneda de esa compra, puedes cancelar la compra y solicitar un reembolso dentro de las 24 horas siguientes a la fecha de compra, contados desde el momento en que la tienda confirma el pago en tu cuenta.

La regla es deliberadamente sencilla: las monedas deben seguir en tu cartera, completas e intactas. Cuando se cumplen las condiciones de esta política, iniciamos el reembolso al método de pago original, se cancela la compra y las monedas cubiertas por el reembolso se retiran de tu cartera junto con las monedas de bonificación acreditadas por esa compra.

Transcurridas las 24 horas, las monedas compradas ya no pueden cancelarse ni reembolsarse conforme a esta política. No desaparecen: se quedan en tu cartera mientras tu cuenta siga activa.

## 3. Cuándo una compra no es reembolsable

Una vez gastada cualquier parte del saldo de monedas, la compra es definitiva y no reembolsable. Esto se aplica tanto si las monedas se compraron hace unos minutos como hace semanas, y tanto si se usó una moneda como todo el paquete.

La razón no es un tecnicismo. Una moneda gastada ya ha entregado algo de valor a otra persona. Cuando envías un regalo virtual, quien lo recibe ve un regalo real de tu parte; el valor acreditado a esa persona, o a un creador en una llamada, también es real para ellos. Si Sigo revirtiera la compra después, un tercero inocente — quien recibió el regalo o quien ganó con esa llamada — se quedaría con las manos vacías o sería castigado injustamente por una decisión en la que no participó. Por eso la regla es estricta: no gastes nada de una compra si crees que podrías querer un reembolso.

**Entre los gastos que hacen la compra no reembolsable están, por ejemplo:**

- regalos virtuales enviados a otro usuario en un chat, una llamada o una publicación;
- llamadas de voz y vídeo, en las que las monedas se cobran por minuto conectado;
- marcos de avatar, desbloqueos de fotos privadas, impulsos de perfil y cualquier otro artículo con precio en monedas;
- cualquier otra función, recompensa o extra que descuente monedas de tu cartera.

## 4. Si no solicitas un reembolso

Solicitar un reembolso es opcional. Si no lo pides, no cambia nada en tu saldo: las monedas compradas no gastadas siguen en tu cartera Sigo, conservan todo su valor y pueden usarse en cualquier momento en las funciones que cubren.

Las monedas compradas no caducan mientras tu cuenta esté en regla. Las monedas de bonificación pueden caducar o retirarse según sus términos promocionales, así que conviene usarlas dentro del plazo indicado cuando se acreditaron.

Puedes consultar tu saldo actual y el historial de compras, gastos, regalos y reembolsos en la sección de cartera de la app. Si dudas cuántas monedas te quedan de una compra concreta, contacta con soporte antes de gastar nada.

## 5. Monedas de bonificación, promocionales y de cashback

Las monedas promocionales, los bonos de paquete y el cashback son un obsequio de Sigo, no una compra. No tienen valor en efectivo, nunca se reembolsan en dinero y no se transfieren a otra cuenta.

Cuando se reembolsa una compra que generó monedas de bonificación, estas se retiran junto con las monedas reembolsadas. Si parte de las monedas de bonificación ya se gastó, Sigo puede compensar su valor contra el importe reembolsable o denegar el reembolso cuando los términos de la promoción lo indiquen, siempre dentro de los límites de la ley aplicable.

Los bonos también pueden revertirse si se revierte un pago, se presenta un contracargo o se abusa de una promoción.

## 6. Cómo solicitar una cancelación o un reembolso

Los reembolsos los gestiona un pequeño equipo de soporte y cada solicitud la revisa una persona. Sigue estos pasos para que tu solicitud se tramite sin demora.

## 7. Tramitación en la tienda y plazos

Todos los pagos con monedas los procesa Apple o Google, no Sigo directamente. Por eso cada reembolso también vuelve a través de la tienda que gestionó el pago: Apple para compras en iOS y Google para compras en Android. Sigo no puede enviar un reembolso a otra tarjeta, cuenta bancaria o cartera.

Iniciamos los reembolsos aprobados en un plazo de 2 días hábiles tras confirmar que las monedas no se han gastado. El tiempo hasta que el dinero aparece en tu extracto depende de la tienda y de tu banco, y suele ser de 5 a 10 días hábiles; algunos métodos de pago tardan más.

Si la tienda exige que envíes tú la solicitud directamente — por ejemplo mediante «Informar de un problema» en la web de Apple o el historial de pedidos de Google Play — te diremos exactamente dónde hacer clic. También puedes contactar con la tienda por tu cuenta en cualquier momento; si la tienda aprueba un reembolso, las monedas cubiertas se retiran de tu cartera.

Los reembolsos se emiten normalmente en la misma moneda y por el importe cobrado, impuestos incluidos. Las diferencias de cambio aplicadas por tu banco quedan fuera del control de Sigo.

## 8. Tus derechos legales

Nada en esta política limita o excluye ningún derecho que tengas conforme a la legislación obligatoria de protección de consumidores de tu país de residencia. La regla de 24 horas es un compromiso adicional y voluntario de Sigo; no sustituye ni reduce tus derechos legales.

Cuando la ley obligatoria te da derecho a cancelar una compra digital, ese derecho sigue disponible en las condiciones y plazos que fije esa ley. Cuando esta política es más favorable que la ley — por ejemplo al permitir 24 horas para monedas no gastadas — se aplica esta política. Cuando la ley es más favorable que esta política, prevalece la ley.

## 9. Compras fallidas, duplicadas o no autorizadas

Si pagaste pero las monedas no llegaron, si se cobró dos veces el mismo paquete o si no reconoces una compra, contacta de inmediato con soporte en support@litxtech.com. Revisaremos la transacción con la tienda y, si la compra no se entregó, repondremos o reembolsaremos las monedas.

Si crees que otra persona usó tu cuenta o tu método de pago sin permiso, cambia tu contraseña, cierra sesión en todos los dispositivos y contáctanos. Si las monedas siguen sin gastar, normalmente podemos ayudarte reembolsándolas y protegiendo la cuenta.

Si te cobraron en la tarjeta e inicias un contracargo con tu banco sin contactarnos antes, colaboraremos con la tienda y el banco. Ten en cuenta que, si una cuenta gastó monedas que después fueron objeto de contracargo, Sigo puede suspender la cuenta y recuperar el valor de los regalos o llamadas ya entregados a otros usuarios, en la medida en que la ley lo permita.

## 10. Suscripciones VIP y otros productos

VIP es una suscripción recurrente, no un paquete de monedas. La factura y renueva la App Store o Google Play, y se cancela a través de la misma tienda — nunca eliminando la app ni tu cuenta.

Las solicitudes de reembolso de una suscripción VIP se rigen por las reglas de la tienda y la legislación de consumo aplicable, y nuestras páginas VIP explican cómo cancelar, gestionar y restaurar una compra. Esta Política de Cancelación y Reembolso solo se aplica a las monedas y no modifica ningún derecho que tengas sobre una suscripción.

## 11. Eliminación de la cuenta

Eliminar tu cuenta de Sigo borra de forma permanente tu cartera, tus monedas y tu historial de compras. Las monedas no gastadas no pueden reembolsarse después de eliminar la cuenta, porque el saldo ya no existe para verificarlo.

Si quieres un reembolso por monedas no gastadas, solicítalo antes de eliminar tu cuenta, mientras las monedas siguen en tu cartera.

## 12. Fraude, abuso y cambios en esta política

Sigo puede denegar un reembolso y, cuando proceda, suspender o cerrar una cuenta si cree razonablemente que una solicitud es fraudulenta o abusiva — por ejemplo solicitudes repetidas para la misma compra, recibos falsificados, abuso de contracargos, reventa de monedas, uso de métodos de pago robados o compras realizadas por un menor o para un menor.

Podemos actualizar esta política para reflejar cambios en la app, en las tiendas o en la ley. La fecha de «Actualizado» en la parte superior de esta página muestra la última revisión, y la versión vigente cuando compraste es la que se aplica a esa compra. Los cambios importantes se anuncian en la app o por correo electrónico antes de entrar en vigor.

Esta política se rige por las leyes de Inglaterra y Gales, sin afectar a las protecciones obligatorias que te correspondan donde vives.

Las preguntas sobre una compra o sobre esta política pueden enviarse a support@litxtech.com. Sigo es publicada por LITXTECH LTD, sociedad n.º 16745093, registrada en Inglaterra y Gales, 71-75 Shelton Street, Covent Garden, Londres WC2H 9JQ, Reino Unido.

## Cuatro pasos para solicitar un reembolso

1. **Escríbenos desde tu correo registrado** — Escribe a support@litxtech.com desde la dirección de correo vinculada a tu cuenta de Sigo, o abre Ajustes → Ayuda en la app. Una solicitud desde una dirección no relacionada no se puede verificar.
2. **Envía el recibo de la tienda o el número de pedido** — Incluye el recibo que recibiste de la App Store o Google Play, o bien el número de pedido, la fecha de compra, el nombre del paquete y el Apple ID o la cuenta de Google usados en el pago.
3. **No gastes las monedas hasta que respondamos** — Deja las monedas intactas mientras la solicitud siga abierta. Si se gasta alguna moneda de la compra antes de completar la revisión, la compra deja de ser reembolsable.
4. **Recibe nuestra decisión y el reembolso** — Respondemos en 2 días hábiles. Si se aprueba, iniciamos el reembolso a través de la misma tienda; el dinero vuelve a tu método de pago original, normalmente en 5–10 días hábiles según tu banco.

> **Clientes de la UE y el Reino Unido.** Si eres consumidor en la Unión Europea o el Reino Unido, normalmente tienes 14 días para desistir de una compra de contenido digital, salvo que el suministro haya comenzado con tu consentimiento expreso previo y la aceptación de que pierdes tu derecho de desistimiento. Nuestra regla de 24 horas para monedas no gastadas se suma a estos derechos y nunca los elimina.

## ¿Preguntas sobre un reembolso?

Nuestro equipo de soporte lee todos los mensajes y responde en 2 días hábiles. Escríbenos desde el correo vinculado a tu cuenta: support@litxtech.com

### ¿Puedo obtener un reembolso por monedas que ya envié como regalo?

No. Un regalo se gasta en el momento en que se entrega y la persona que lo recibió se vería perjudicada por una reversión. Las compras de las que se ha gastado alguna moneda — en regalos, llamadas o cualquier otra función — no son reembolsables.

### ¿Cuánto tiempo tengo para solicitar un reembolso?

Las monedas compradas que siguen sin gastar pueden reembolsarse en las 24 horas siguientes a la fecha de compra. Pasadas las 24 horas, la compra ya no puede cancelarse ni reembolsarse conforme a esta política, pero las monedas permanecen en tu cartera y siguen siendo utilizables.

### ¿Cómo solicito un reembolso por monedas no gastadas?

Envía un correo a support@litxtech.com desde tu dirección registrada con el recibo o número de pedido de la App Store o Google Play, la fecha de compra y el nombre del paquete. No gastes las monedas hasta que respondamos, normalmente en 2 días hábiles.

### ¿Qué pasa con las monedas de bonificación si me reembolsan?

Las monedas de bonificación, promocionales y de cashback no se reembolsan en dinero. Cuando se reembolsa una compra, las monedas de bonificación acreditadas por ella se retiran de tu cartera; si ya se habían gastado, su valor puede compensarse contra el reembolso.

### ¿Cuánto tarda el reembolso?

Iniciamos los reembolsos aprobados en 2 días hábiles. El dinero vuelve a tu método de pago original, normalmente en 5–10 días hábiles, según la App Store, Google Play y tu banco.

### Mis monedas siguen en mi cartera después de 24 horas. ¿Desaparecerán?

No. Las monedas compradas no gastadas permanecen en tu cartera mientras tu cuenta esté activa y conservan todo su valor. Simplemente ya no pueden cambiarse por un reembolso en efectivo conforme a esta política.$rp_es$),
  ('ar', 'سياسة الإلغاء والاسترداد', $rp_ar$توضح سياسة الإلغاء والاسترداد هذه متى يمكن إلغاء عملية شراء عملات Sigo واسترداد قيمتها، وكيف تعمل قاعدة الـ 24 ساعة للعملات التي لم تستخدمها، ولماذا لا يمكن استرداد أي عملية شراء تم استخدام أي عملة منها — على هدية افتراضية لمستخدم آخر، أو مكالمة، أو أي ميزة أخرى داخل التطبيق. يُقرأ هذا المستند مع شروط الخدمة.

**الخلاصة باختصار**

- العملات المشتراة التي لا تزال كما هي في محفظتك يمكن إلغاؤها واسترداد قيمتها خلال 24 ساعة من تاريخ الشراء.
- بمجرد استخدام أي عملة من عملية الشراء — هدية افتراضية لمستخدم آخر، أو مكالمة صوتية أو مرئية، أو إطار، أو فتح صورة، أو أي ميزة أخرى — تصبح تلك العملية غير قابلة للاسترداد.
- لا يُسترد المبلغ أبدًا من الشخص الذي تلقى هديتك ولا من المستخدم الذي كسب من مكالمة. ولهذا السبب تحديدًا تكون العملات المستخدمة نهائية.
- إذا لم تطلب استردادًا، تبقى العملات المشتراة غير المستخدمة في محفظة Sigo الخاصة بك وتبقى متاحة لك للاستخدام.
- العملات الترويجية وعملات المكافآت والاسترداد النقدي ليس لها قيمة نقدية ولا تُصرف نقدًا أبدًا.
- تعود المبالغ المستردة دائمًا إلى طريقة الدفع الأصلية عبر App Store أو Google Play، ولا تُرسل أبدًا إلى بطاقة أو حساب آخر.

## 1. نطاق هذه السياسة

تنطبق هذه السياسة على العملات الافتراضية المشتراة داخل تطبيق Sigo للهاتف على iOS (App Store) وAndroid (Google Play)، وعلى أي عملات ترويجية أو مكافآت تُضاف إلى الحساب مع تلك المشتريات. ولا تشمل اشتراكات VIP أو منتجات المتجر الأخرى، التي تُعالج بشكل منفصل في القسم 10.

في هذه السياسة، تعني «العملات المشتراة» العملات التي دفعت مقابلها؛ وتعني «عملات المكافآت» العملات التي أضافتها Sigo كترويج أو مكافأة باقة أو استرداد نقدي؛ وتعني «العملات المستخدمة» أي عملات خُصمت من محفظتك مقابل ميزة أو هدية أو مكالمة أو عنصر آخر. عملات Sigo هي رصيد افتراضي مدفوع مقدمًا لا قيمة نقدية له: لا يمكن تحويله إلى شخص آخر ولا صرفه نقدًا.

## 2. قاعدة الـ 24 ساعة للعملات غير المستخدمة

إذا اشتريت عملات ولم تُستخدم ولا عملة واحدة من تلك العملية، يمكنك إلغاء الشراء وطلب استرداد قيمته خلال 24 ساعة من تاريخ الشراء، تُحتسب من لحظة تأكيد المتجر للدفع في حسابك.

القاعدة بسيطة عمدًا: يجب أن تكون العملات لا تزال في محفظتك كاملة ولم تُمس. وعند تحقق الشروط الواردة في هذه السياسة، نبدأ الاسترداد إلى طريقة الدفع الأصلية، وتُلغى عملية الشراء، وتُسحب العملات المشمولة بالاسترداد من محفظتك مع أي عملات مكافآت أُضيفت بسبب تلك العملية.

بعد انقضاء فترة الـ 24 ساعة، لا يمكن إلغاء العملات المشتراة واسترداد قيمتها بموجب هذه السياسة. لكنها لا تختفي: تبقى في محفظتك ما دام حسابك نشطًا.

## 3. متى لا تكون عملية الشراء قابلة للاسترداد

بمجرد استخدام أي جزء من رصيد عملاتك، تصبح عملية الشراء نهائية وغير قابلة للاسترداد. ينطبق ذلك سواء اشتريت العملات قبل دقائق أو قبل أسابيع، وسواء استُخدمت عملة واحدة أو الباقة كاملة.

والسبب ليس تفصيلًا تقنيًا. فالعملة المستخدمة قد أوصلت بالفعل قيمة إلى شخص آخر. عندما ترسل هدية افتراضية، يرى الشخص الذي يستلمها هدية حقيقية منك؛ والقيمة المضافة إليه أو إلى صانع محتوى في مكالمة هي قيمة حقيقية بالنسبة له أيضًا. وإذا عكست Sigo عملية الشراء بعد ذلك، فإن طرفًا ثالثًا بريئًا — متلقي الهدية أو المستخدم الذي كسب من تلك المكالمة — سيتضرر أو يُعاقب بغير حق بسبب قرار لم يكن له يد فيه. ولهذا السبب القاعدة صارمة: لا تستخدم شيئًا من عملية الشراء إن كنت قد ترغب لاحقًا في استردادها.

**من الاستخدامات التي تجعل عملية الشراء غير قابلة للاسترداد على سبيل المثال:**

- الهدايا الافتراضية المرسلة إلى مستخدم آخر في الدردشة أو أثناء مكالمة أو على منشور؛
- المكالمات الصوتية والمرئية، حيث تُحتسب العملات عن كل دقيقة اتصال؛
- إطارات الصورة الرمزية، وفتح الصور الخاصة، وتعزيز الملف الشخصي، وأي عنصر آخر يُشترى بالعملات؛
- أي ميزة أو مكافأة أو إضافة أخرى تخصم عملات من محفظتك.

## 4. إذا لم تطلب استردادًا

طلب الاسترداد اختياري. وإذا لم تطلبْه، فلا يتغير شيء في رصيدك: تبقى العملات المشتراة غير المستخدمة في محفظة Sigo وتحتفظ بقيمتها الكاملة ويمكن استخدامها في أي وقت على أي ميزة تشملها.

لا تنتهي صلاحية العملات المشتراة ما دام حسابك في وضع سليم. أما عملات المكافآت فقد تنتهي صلاحيتها أو تُسحب وفقًا لشروط العرض الترويجي، لذا يُفضّل استخدامها خلال المدة الموضحة عند إضافتها.

يمكنك مراجعة رصيدك الحالي وسجل المشتريات والاستخدامات والهدايا والمبالغ المستردة في قسم المحفظة داخل التطبيق. وإذا لم تكن متأكدًا من عدد العملات المتبقية من عملية شراء معينة، فتواصل مع الدعم قبل استخدام أي شيء.

## 5. عملات المكافآت والترويج والاسترداد النقدي

العملات الترويجية ومكافآت الباقات والاسترداد النقدي هي هدية من Sigo وليست عملية شراء. ليس لها قيمة نقدية ولا تُسترد نقدًا أبدًا ولا تُحوَّل إلى حساب آخر.

عند استرداد عملية شراء منحت عملات مكافآت، تُسحب عملات المكافآت المضافة بسببها مع العملات المستردة. وإذا كان قد استُخدم بعض هذه المكافآت، يجوز لـ Sigo خصم قيمتها من المبلغ القابل للاسترداد أو رفض الاسترداد حيث تنص شروط العرض على ذلك، وذلك دائمًا في حدود القانون المعمول به.

كما يجوز سحب المكافآت إذا عُكست عملية دفع أو رُفع اعتراض على الدفع أو أُسيء استخدام عرض ترويجي.

## 6. كيفية طلب الإلغاء أو الاسترداد

يتولى فريق دعم صغير معالجة الاسترداد، ويُراجع كل طلب شخص مختص. يُرجى اتباع الخطوات التالية ليُعالج طلبك دون تأخير.

## 7. معالجة المتجر والمدة الزمنية

تتم جميع مدفوعات العملات عبر Apple أو Google وليس عبر Sigo مباشرة. لذلك يمر كل استرداد أيضًا عبر المتجر الذي نفذ الدفع: Apple لمشتريات iOS وGoogle لمشتريات Android. ولا تستطيع Sigo إرسال الاسترداد إلى بطاقة أو حساب بنكي أو محفظة مختلفة.

نبدأ المبالغ المستردة المعتمدة خلال يومي عمل (2) من التأكد من أن العملات غير مستخدمة. وتعتمد المدة حتى ظهور المبلغ في كشف حسابك على المتجر وبنكك، وهي عادة من 5 إلى 10 أيام عمل؛ وقد تستغرق بعض طرق الدفع وقتًا أطول.

إذا كان المتجر يشترط أن تقدّم الطلب مباشرة — مثلًا عبر خاصية «الإبلاغ عن مشكلة» على موقع Apple أو سجل طلبات Google Play — فسنخبرك بالضبط أين تنقر. ويمكنك أيضًا التواصل مع المتجر بنفسك في أي وقت؛ وإذا وافق المتجر على الاسترداد، تُسحب العملات المشمولة به من محفظتك.

تُصدر المبالغ المستردة عادة بالعملة نفسها وبقيمة المبلغ المدفوع شاملًا الضرائب. أما فروق أسعار الصرف التي يطبقها بنكك فهي خارج سيطرة Sigo.

## 8. حقوقك القانونية

لا شيء في هذه السياسة يحدّ من أي حق لك بموجب قوانين حماية المستهلك الإلزامية في بلد إقامتك أو يستبعده. وقاعدة الـ 24 ساعة هي التزام إضافي وطوعي من Sigo؛ ولا تحل محل حقوقك القانونية أو تقللها.

حيث يمنحك القانون الإلزامي حق إلغاء عملية شراء رقمية، يظل هذا الحق متاحًا وفقًا للشروط والمدد التي يحددها ذلك القانون. وحيث تكون هذه السياسة أكثر سخاءً من القانون — مثلًا بمنح 24 ساعة للعملات غير المستخدمة — تُطبَّق هذه السياسة. وحيث يكون القانون أكثر سخاءً من هذه السياسة، تكون الغلبة للقانون.

## 9. المشتريات الفاشلة أو المكررة أو غير المصرح بها

إذا دفعت ولم تصل العملات، أو خُصم ثمن الباقة نفسها مرتين، أو لم تتعرف على عملية شراء، فتواصل مع الدعم فورًا على support@litxtech.com. سنراجع المعاملة مع المتجر، وإذا لم تُسلَّم عملية الشراء فسنعيد العملات أو نسترد قيمتها.

إذا كنت تعتقد أن شخصًا آخر استخدم حسابك أو طريقة دفعك دون إذن، فغيّر كلمة المرور وسجّل الخروج من جميع الأجهزة وتواصل معنا. وإذا كانت العملات لا تزال غير مستخدمة، فيمكننا عادةً مساعدتك باستردادها وتأمين الحساب.

إذا خُصم المبلغ من بطاقتك ورفعت اعتراضًا لدى بنكك قبل التواصل معنا، فسنتعاون مع المتجر والبنك. يُرجى ملاحظة أنه بعد استخدام حساب لعملات جرت المطالبة بها لاحقًا عبر اعتراض الدفع، يجوز لـ Sigo تعليق الحساب واسترداد قيمة الهدايا أو المكالمات التي سُلّمت بالفعل إلى مستخدمين آخرين، في حدود ما يسمح به القانون.

## 10. اشتراكات VIP والمنتجات الأخرى

VIP هو اشتراك متجدد وليس باقة عملات. تُفوتر وتُجدَّد بواسطة App Store أو Google Play، ويُلغى عبر المتجر نفسه — ولا يُلغى أبدًا بحذف التطبيق أو حسابك.

تخضع طلبات استرداد اشتراك VIP لقواعد المتجر وقوانين حماية المستهلك المعمول بها، وتشرح صفحات VIP لدينا كيفية الإلغاء وإدارة الاشتراك واستعادة الشراء. تنطبق سياسة الإلغاء والاسترداد هذه على العملات فقط ولا تغيّر أي حق لك يتعلق بالاشتراك.

## 11. حذف الحساب

يؤدي حذف حساب Sigo إلى إزالة محفظتك وعملاتك وسجل مشترياتك نهائيًا. ولا يمكن استرداد العملات غير المستخدمة بعد حذف الحساب، لأن الرصيد لم يعد موجودًا للتحقق منه.

إذا أردت استرداد قيمة عملات غير مستخدمة، فاطلب ذلك قبل حذف حسابك، ما دامت العملات لا تزال في محفظتك.

## 12. الاحتيال وإساءة الاستخدام والتغييرات على هذه السياسة

يجوز لـ Sigo رفض طلب استرداد، وعند الاقتضاء تعليق الحساب أو إغلاقه، إذا اعتقدت بشكل معقول أن الطلب احتيالي أو مسيء — مثل تكرار طلبات الاسترداد لعملية الشراء نفسها، أو الإيصالات المزورة، أو إساءة استخدام اعتراضات الدفع، أو إعادة بيع العملات، أو استخدام وسائل دفع مسروقة، أو مشتريات قام بها قاصر أو تمت لحسابه.

يجوز لنا تحديث هذه السياسة لتعكس التغييرات في التطبيق أو المتاجر أو القانون. ويُظهر تاريخ «تم التحديث» أعلى هذه الصفحة آخر مراجعة، وتنطبق على عملية الشراء النسخة السارية وقت الشراء. وتُعلَن التغييرات الجوهرية في التطبيق أو عبر البريد الإلكتروني قبل سريانها.

تخضع هذه السياسة لقوانين إنجلترا وويلز، دون المساس بالحمايات الإلزامية المقررة لك في مكان إقامتك.

نرحب بأسئلتك حول أي عملية شراء أو حول هذه السياسة على support@litxtech.com. تصدر Sigo عن شركة LITXTECH LTD، رقم الشركة 16745093، المسجلة في إنجلترا وويلز، 71-75 Shelton Street، Covent Garden، لندن WC2H 9JQ، المملكة المتحدة.

## أربع خطوات لطلب الاسترداد

1. **تواصل معنا من بريدك الإلكتروني المسجل** — اكتب إلى support@litxtech.com من عنوان البريد الإلكتروني المرتبط بحسابك في Sigo، أو افتح الإعدادات ← المساعدة في التطبيق. لا يمكن التحقق من طلب مرسل من عنوان غير مرتبط.
2. **أرسل إيصال المتجر أو رقم الطلب** — أرفق الإيصال الذي تلقيته من App Store أو Google Play، أو رقم الطلب وتاريخ الشراء واسم الباقة ومعرّف Apple ID أو حساب Google المستخدم في الدفع.
3. **لا تستخدم العملات حتى نرد عليك** — اترك العملات دون استخدام ما دام الطلب مفتوحًا. إذا استُخدمت أي عملة من عملية الشراء قبل اكتمال المراجعة، تصبح العملية غير قابلة للاسترداد.
4. **استلم قرارنا والمبلغ المسترد** — نرد خلال يومي عمل (2). وإذا وُوفق على الطلب، نبدأ الاسترداد عبر المتجر نفسه؛ ويعود المبلغ إلى طريقة الدفع الأصلية عادة خلال 5–10 أيام عمل حسب بنكك.

> **عملاء الاتحاد الأوروبي والمملكة المتحدة.** إذا كنت مستهلكًا في الاتحاد الأوروبي أو المملكة المتحدة، فلديك عادةً 14 يومًا للعدول عن شراء محتوى رقمي، ما لم يبدأ التسليم بموافقتك الصريحة المسبقة وإقرارك بفقدان حق العدول. تسري قاعدة الـ 24 ساعة للعملات غير المستخدمة إضافة إلى هذه الحقوق ولا تلغيها أبدًا.

## هل لديك سؤال عن الاسترداد؟

يقرأ فريق الدعم كل رسالة ويرد خلال يومي عمل (2). راسلنا من البريد الإلكتروني المرتبط بحسابك: support@litxtech.com

### هل يمكنني استرداد قيمة عملات أرسلتها كهدية؟

لا. تُعد الهدية مستخدمة لحظة تسليمها، وسيتضرر الشخص الذي استلمها إذا عُكس الاسترداد. عمليات الشراء التي استُخدمت منها أي عملة — في الهدايا أو المكالمات أو أي ميزة أخرى — غير قابلة للاسترداد.

### كم من الوقت لدي لطلب الاسترداد؟

يمكن استرداد العملات المشتراة التي لا تزال غير مستخدمة خلال 24 ساعة من تاريخ الشراء. وبعد 24 ساعة لا يمكن إلغاء عملية الشراء أو استردادها بموجب هذه السياسة، لكن العملات تبقى في محفظتك وقابلة للاستخدام.

### كيف أطلب استرداد قيمة العملات غير المستخدمة؟

أرسل بريدًا إلى support@litxtech.com من عنوانك المسجل مرفقًا به إيصال أو رقم طلب App Store أو Google Play وتاريخ الشراء واسم الباقة. لا تستخدم العملات حتى نرد عليك، وعادةً خلال يومي عمل (2).

### ماذا يحدث لعملات المكافآت إذا استرددت المبلغ؟

لا تُسترد عملات المكافآت والترويج والاسترداد النقدي نقدًا. وعند استرداد عملية شراء، تُسحب عملات المكافآت المضافة بسببها من محفظتك؛ وإذا كانت قد استُخدمت، فقد تُخصم قيمتها من المبلغ المسترد.

### كم يستغرق الاسترداد؟

نبدأ المبالغ المستردة المعتمدة خلال يومي عمل (2). ويعود المبلغ إلى طريقة الدفع الأصلية عادة خلال 5–10 أيام عمل، حسب App Store وGoogle Play وبنكك.

### بقيت عملاتي في محفظتي بعد 24 ساعة. هل ستختفي؟

لا. تبقى العملات المشتراة غير المستخدمة في محفظتك ما دام حسابك نشطًا وتحتفظ بقيمتها الكاملة. كل ما يحدث أنها لم تعد قابلة للصرف النقدي بموجب هذه السياسة.$rp_ar$),
  ('fil', 'Patakaran sa Pagkansela at Refund', $rp_fil$Ipinaliliwanag ng Patakaran sa Pagkansela at Refund na ito kung kailan makakansela at maire-refund ang isang biniling Sigo coin, paano gumagana ang 24-oras na panuntunan para sa mga coin na hindi mo pa nagagamit, at bakit hindi na maire-refund ang isang binili kung saan may nagamit nang coin — sa virtual na regalo sa ibang user, sa tawag o sa iba pang feature ng app. Dapat itong basahin kasama ng aming Mga Tuntunin ng Serbisyo.

**Maikling bersyon**

- Ang biniling coin na hindi pa ginalaw sa iyong wallet ay maaaring kanselahin at i-refund sa loob ng 24 oras mula sa petsa ng pagbili.
- Kapag may nagamit nang coin mula sa isang pagbili — virtual na regalo sa ibang user, voice o video call, frame, pag-unlock ng larawan o iba pang feature — hindi na maire-refund ang pagbiling iyon.
- Hindi kailanman binabawi ang refund mula sa tumanggap ng regalo mo o sa user na kumita sa isang tawag. Iyon mismo ang dahilan kung bakit final ang nagamit na coin.
- Kung hindi ka hihingi ng refund, mananatili lang ang hindi nagamit na biniling coin sa iyong Sigo wallet at magagamit mo pa rin ito.
- Walang cash value ang promotional, bonus at cashback coins at hindi ito kailanman binabayaran ng cash.
- Bumabalik lagi ang refund sa orihinal na paraan ng pagbabayad sa pamamagitan ng App Store o Google Play, hindi kailanman sa ibang card o account.

## 1. Saklaw ng patakarang ito

Nalalapat ang patakarang ito sa mga virtual na coin na binili sa loob ng Sigo mobile app para sa iOS (App Store) at Android (Google Play), at sa anumang promotional o bonus coin na idinagdag sa mga pagbiling iyon. Hindi nito saklaw ang VIP subscriptions o iba pang produkto ng store, na hiwalay na tinatalakay sa seksyon 10.

Sa patakarang ito, ang “biniling coin” ay ang coin na binayaran mo; ang “bonus coin” ay ang coin na idinagdag ng Sigo bilang promo, package bonus o cashback; ang “nagamit na coin” ay anumang coin na nabawas sa iyong wallet para sa feature, regalo, tawag o iba pang item. Ang Sigo coin ay prepaid na virtual credit na walang cash value: hindi ito maaaring ilipat sa ibang tao at hindi maaaring i-cash out.

## 2. Ang 24-oras na panuntunan para sa hindi nagamit na coin

Kung bumili ka ng coin at wala pang isang coin mula sa pagbiling iyon ang nagamit, maaari mong kanselahin ang pagbili at humingi ng refund sa loob ng 24 oras mula sa petsa ng pagbili, bilang mula sa sandaling kumpirmahin ng store ang bayad sa iyong account.

Sadyang simple ang panuntunan: dapat nasa wallet mo pa rin ang mga coin, kumpleto at hindi pa nagalaw. Kapag natugunan ang mga kundisyon sa patakarang ito, sinisimulan namin ang refund sa orihinal na paraan ng pagbabayad, kinakansela ang pagbili, at inaalis sa wallet mo ang mga coin na saklaw ng refund kasama ang anumang bonus coin na naidagdag dahil sa pagbiling iyon.

Pagkatapos ng 24-oras na palugit, hindi na makakansela at maire-refund ang biniling coin sa ilalim ng patakarang ito. Hindi ito nawawala: nananatili ito sa iyong wallet hangga’t aktibo ang iyong account.

## 3. Kailan hindi maire-refund ang isang pagbili

Kapag may nagamit nang bahagi ng iyong coin balance, final na ang pagbili at hindi na ito maire-refund. Nalalapat ito kahit ilang minuto o ilang linggo pa lang nabili ang coin, at kahit isang coin o ang buong package ang nagamit.

Hindi ito teknikalidad. Ang nagamit na coin ay may naibigay nang halaga sa ibang tao. Kapag nagpadala ka ng virtual na regalo, nakikita ng tumanggap nito ang totoong regalo mula sa iyo; totoo rin sa kanila ang halagang naikredito sa kanila o sa isang creator sa isang tawag. Kung bawiin ng Sigo ang pagbili pagkatapos, isang inosenteng third party — ang tumanggap ng regalo o ang user na kumita sa tawag na iyon — ang mawawalan o mapaparusahan nang hindi makatarungan dahil sa desisyong wala silang kinalaman. Kaya mahigpit ang panuntunan: huwag gamitin ang kahit ano mula sa isang pagbili kung maaaring maghihingi ka pa ng refund.

**Kabilang sa mga paggamit na nagpapawalang-bisa sa refund, halimbawa:**

- mga virtual na regalong ipinadala sa ibang user sa chat, sa tawag o sa post;
- voice at video call, kung saan sinisingil ang coin bawat minuto ng konektadong oras;
- mga avatar frame, pag-unlock ng pribadong larawan, profile boost at iba pang item na may presyong coin;
- anumang iba pang feature, reward o extra na nagbabawas ng coin sa wallet mo.

## 4. Kung hindi ka hihingi ng refund

Opsyonal ang paghingi ng refund. Kung hindi ka hihingi, walang mangyayari sa balance mo: mananatili sa iyong Sigo wallet ang hindi nagamit na biniling coin, buo ang halaga nito at magagamit mo ito anumang oras sa anumang feature na saklaw nito.

Hindi nag-expire ang biniling coin habang maayos ang kalagayan ng account mo. Ang bonus coin ay maaaring mag-expire o bawiin ayon sa mga tuntunin ng promo, kaya pinakamabuting gamitin ito sa loob ng panahong nakasaad nang maikredito ito.

Makikita mo ang kasalukuyang balance at ang history ng mga pagbili, paggamit, regalo at refund sa wallet section ng app. Kung hindi ka sigurado kung ilang coin pa ang natitira mula sa isang partikular na pagbili, makipag-ugnayan sa support bago gumamit ng kahit ano.

## 5. Bonus, promotional at cashback coins

Ang promotional coin, package bonus at cashback ay regalo ng Sigo, hindi pagbili. Walang cash value ang mga ito, hindi kailanman ibinabalik nang cash at hindi inililipat sa ibang account.

Kapag ni-refund ang isang pagbiling nagbigay ng bonus coin, inaalis ang bonus coin na idinagdag dahil dito kasama ng mga coin na ni-refund. Kung may nagamit na bahagi ng bonus coin, maaaring i-offset ng Sigo ang halaga nito sa refundable na halaga, o tanggihan ang refund kung ganun ang nakasaad sa promo, laging sa loob ng hangganan ng naaangkop na batas.

Maaari ring bawiin ang bonus kung nabalik ang bayad, may inihain na chargeback o inabuso ang promo.

## 6. Paano humingi ng pagkansela o refund

Ang refund ay pinangangasiwaan ng maliit na support team at bawat kahilingan ay sinusuri ng tao. Sundin ang mga hakbang na ito para maproseso ang kahilingan mo nang walang abala.

## 7. Pagproseso ng store at tagal

Ang lahat ng bayad sa coin ay pinoproseso ng Apple o Google, hindi ng Sigo mismo. Kaya bumabalik din ang bawat refund sa store na humawak sa bayad: Apple para sa mga pagbili sa iOS at Google para sa mga pagbili sa Android. Hindi maaaring ipadala ng Sigo ang refund sa ibang card, bank account o wallet.

Sinisimulan namin ang inaprubahang refund sa loob ng 2 business day matapos makumpirma na hindi nagamit ang mga coin. Ang tagal bago lumitaw ang pera sa statement mo ay depende sa store at sa iyong bangko, at karaniwang 5–10 business day; mas matagal ang ilang paraan ng pagbabayad.

Kung kailangan ng store na ikaw mismo ang maghain ng kahilingan — halimbawa sa “Iulat ang Isang Problema” sa website ng Apple o sa order history ng Google Play — sasabihin namin sa iyo nang eksakto kung saan i-click. Maaari ka ring makipag-ugnayan sa store mismo anumang oras; kapag inaprubahan ng store ang refund, aalisin sa wallet mo ang mga coin na saklaw nito.

Karaniwang ibinabalik ang refund sa parehong currency at sa halagang sinisingil, kasama ang buwis. Ang mga pagkakaiba sa palitan ng currency na ipinapataw ng bangko mo ay wala sa kontrol ng Sigo.

## 8. Ang iyong mga karapatan sa batas

Walang probisyon sa patakarang ito na naglilimita o nagtatanggal ng anumang karapatan mo sa ilalim ng mandatoryong batas sa proteksyon ng mamimili sa iyong bansa. Ang 24-oras na panuntunan ay karagdagang kusang-loob na pangako ng Sigo; hindi nito pinapalitan o binabawasan ang iyong legal na karapatan.

Kung binibigyan ka ng mandatoryong batas ng karapatang kanselahin ang isang digital na pagbili, nananatili ang karapatang iyon sa ilalim ng mga kundisyon at takdang panahon na itinakda ng batas. Kung mas mapagbigay ang patakarang ito kaysa sa batas — halimbawa sa pagbibigay ng 24 oras para sa hindi nagamit na coin — ito ang umiiral. Kung mas mapagbigay ang batas kaysa sa patakarang ito, ang batas ang masusunod.

## 9. Nabigong, nadoble o hindi awtorisadong pagbili

Kung nagbayad ka ngunit hindi dumating ang coin, na-charge nang dalawang beses ang parehong package, o may pagbiling hindi mo nakikilala, makipag-ugnayan agad sa support sa support@litxtech.com. Susuriin namin ang transaksyon sa store at, kung hindi naipadala ang binili, ibabalik o ire-refund namin ang coin.

Kung sa tingin mo ay may ibang tao na gumamit ng account o paraan ng pagbabayad mo nang walang pahintulot, palitan ang password mo, mag-sign out sa lahat ng device at makipag-ugnayan sa amin. Kung hindi pa nagagamit ang coin, karaniwang matutulungan ka namin sa pamamagitan ng refund at pag-secure ng account.

Kung na-charge ang card mo at naghain ka ng chargeback sa bangko mo sa halip na makipag-ugnayan muna sa amin, makikipagtulungan kami sa store at sa bangko. Tandaan na kapag ang isang account ay gumamit ng coin na na-chargeback pagkatapos, maaaring suspindihin ng Sigo ang account at maaaring bawiin ang halaga ng mga regalo o tawag na naipadala na sa ibang user, sa abot ng hinahayaan ng batas.

## 10. Mga VIP subscription at iba pang produkto

Ang VIP ay paulit-ulit na subscription, hindi coin package. Sinisingil at pinapa-renew ito ng App Store o Google Play, at kinakansela sa parehong store — hindi kailanman sa pamamagitan ng pag-delete sa app o account mo.

Ang mga kahilingan ng refund para sa VIP subscription ay nasa ilalim ng mga tuntunin ng store at ng naaangkop na batas sa proteksyon ng mamimili, at ipinapaliwanag ng aming mga VIP page kung paano kanselahin, pamahalaan at ibalik ang isang pagbili. Ang Patakaran sa Pagkansela at Refund na ito ay para lamang sa coin at hindi nagbabago ng anumang karapatan mo sa isang subscription.

## 11. Pag-delete ng account

Ang pag-delete sa iyong Sigo account ay permanenteng nag-aalis ng wallet mo, mga coin mo at history ng pagbili. Hindi na maire-refund ang hindi nagamit na coin pagkatapos ma-delete ang account, dahil wala nang balance na maaaring i-verify.

Kung gusto mo ng refund para sa hindi nagamit na coin, humingi bago mo i-delete ang account mo, habang nasa wallet mo pa ang mga coin.

## 12. Pandaraya, pag-abuso at mga pagbabago sa patakarang ito

Maaaring tanggihan ng Sigo ang isang refund at, kung angkop, suspindihin o isara ang account kung makatuwiran nitong pinaniniwalaang mapanlinlang o mapang-abuso ang isang kahilingan — halimbawa paulit-ulit na refund request para sa parehong pagbili, pekeng resibo, pag-abuso sa chargeback, pagbebenta ng coin, paggamit ng ninakaw na paraan ng pagbabayad, o pagbiling ginawa ng o para sa isang menor de edad.

Maaari naming i-update ang patakarang ito upang ipakita ang mga pagbabago sa app, sa mga store o sa batas. Ipinapakita ng petsa ng “Na-update” sa itaas ng page na ito ang pinakabagong rebisyon, at ang bersyong umiiral nang bumili ka ang siyang tumatalab sa pagbiling iyon. Ang mahahalagang pagbabago ay inaanunsyo sa app o sa email bago ito magkabisa.

Ang patakarang ito ay nasa ilalim ng mga batas ng England at Wales, nang hindi naaapektuhan ang mga mandatoryong proteksyong nararapat sa iyo sa iyong lugar.

Malugod naming tinatanggap ang mga tanong tungkol sa isang pagbili o sa patakarang ito sa support@litxtech.com. Ang Sigo ay inilalathala ng LITXTECH LTD, company no. 16745093, nakarehistro sa England at Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Apat na hakbang para humingi ng refund

1. **Makipag-ugnayan mula sa nakarehistrong email** — Sumulat sa support@litxtech.com mula sa email address na nakakabit sa iyong Sigo account, o buksan ang Settings → Help sa app. Hindi maaaring i-verify ang kahilingan mula sa walang kaugnayang address.
2. **Ipadala ang resibo ng store o order number** — Isama ang resibong natanggap mo mula sa App Store o Google Play, o ang order number, petsa ng pagbili, pangalan ng package at ang Apple ID o Google account na ginamit sa pagbabayad.
3. **Huwag gamitin ang coin hanggang tumugon kami** — Iwanang hindi nagagalaw ang mga coin habang bukas ang kahilingan. Kung may magagamit na coin mula sa pagbili bago matapos ang pagsusuri, hindi na maire-refund ang pagbili.
4. **Tanggapin ang aming desisyon at ang refund** — Tumutugon kami sa loob ng 2 business day. Kung inaprubahan, sinisimulan namin ang refund sa parehong store; bumabalik ang pera sa orihinal na paraan ng pagbabayad, karaniwang sa loob ng 5–10 business day depende sa bangko mo.

> **Mga customer sa EU at UK.** Kung consumer ka sa European Union o United Kingdom, karaniwan kang may 14 araw para mag-withdraw mula sa pagbili ng digital content, maliban kung nagsimula ang paghahatid nang may naunang malinaw na pahintulot mo at pag-amin na mawawala ang karapatang mag-withdraw. Ang aming 24-oras na panuntunan para sa hindi nagamit na coin ay karagdagan sa mga karapatang ito at hindi kailanman inaalis ang mga ito.

## May tanong tungkol sa refund?

Binabasa ng aming support team ang bawat mensahe at tumutugon sa loob ng 2 business day. Sumulat sa amin mula sa email na nakakabit sa iyong account: support@litxtech.com

### Maaari ba akong makakuha ng refund sa mga coin na naipadala ko na bilang regalo?

Hindi. Nagamit na ang regalo sa sandaling maipadala ito, at mapapahamak ang tumanggap nito kung babawiin ang refund. Ang mga pagbiling may nagamit nang coin — sa regalo, tawag o iba pang feature — ay hindi na maire-refund.

### Gaano katagal ako bago makahingi ng refund?

Ang hindi nagamit na biniling coin ay maaaring i-refund sa loob ng 24 oras mula sa petsa ng pagbili. Pagkalipas ng 24 oras, hindi na makakansela o maire-refund ang pagbili sa ilalim ng patakarang ito, ngunit nananatili ang coin sa wallet mo at magagamit pa rin.

### Paano ako hihingi ng refund para sa hindi nagamit na coin?

Mag-email sa support@litxtech.com mula sa nakarehistrong address mo kasama ang resibo o order number ng App Store o Google Play, petsa ng pagbili at pangalan ng package. Huwag gamitin ang coin hanggang tumugon kami, karaniwang sa loob ng 2 business day.

### Ano ang mangyayari sa bonus coin kung makuha ko ang refund?

Ang bonus, promotional at cashback coin ay hindi ibinabalik nang cash. Kapag ni-refund ang isang pagbili, inaalis sa wallet mo ang bonus coin na idinagdag dahil dito; kung nagamit na ang mga ito, maaaring i-offset ang halaga nila sa refund.

### Gaano katagal ang refund?

Sinisimulan namin ang inaprubahang refund sa loob ng 2 business day. Bumabalik ang pera sa orihinal na paraan ng pagbabayad, karaniwang sa loob ng 5–10 business day, depende sa App Store, Google Play at bangko mo.

### Nasa wallet ko pa rin ang coin ko pagkatapos ng 24 oras. Mawawala ba ito?

Hindi. Ang hindi nagamit na biniling coin ay nananatili sa wallet mo hangga’t aktibo ang account mo at buo ang halaga nito. Hindi na lang ito maaaring ipalit sa cash refund sa ilalim ng patakarang ito.$rp_fil$),
  ('pt', 'Política de Cancelamento e Reembolso', $rp_pt$Esta Política de Cancelamento e Reembolso explica quando uma compra de moedas Sigo pode ser cancelada e reembolsada, como funciona a regra de 24 horas para as moedas que você não gastou e por que uma compra da qual alguma moeda já foi gasta — num presente virtual a outro usuário, numa chamada ou em qualquer outro recurso do app — não pode ser reembolsada. Ela deve ser lida em conjunto com os nossos Termos de Serviço.

**Resumo rápido**

- As moedas compradas que ainda estão intactas na sua carteira podem ser canceladas e reembolsadas dentro de 24 horas a contar da data da compra.
- Assim que qualquer moeda de uma compra é gasta — um presente virtual a outro usuário, uma chamada de voz ou vídeo, uma moldura, o desbloqueio de uma foto ou qualquer outro recurso — essa compra não é reembolsável.
- O reembolso nunca é retirado da pessoa que recebeu o seu presente nem do usuário que ganhou numa chamada. É exatamente por isso que as moedas gastas são finais.
- Se você não pedir reembolso, as moedas compradas e não gastas simplesmente ficam na sua carteira Sigo e continuam disponíveis para uso.
- As moedas promocionais, de bônus e de cashback não têm valor em dinheiro e nunca são pagas em espécie.
- Os reembolsos sempre voltam ao método de pagamento original pela App Store ou pelo Google Play, nunca para outro cartão ou conta.

## 1. Abrangência desta política

Esta política se aplica às moedas virtuais compradas dentro do app móvel Sigo para iOS (App Store) e Android (Google Play), e às moedas promocionais ou de bônus creditadas com essas compras. Não abrange assinaturas VIP nem outros produtos da loja, que são tratados separadamente na seção 10.

Nesta política, “moedas compradas” são as moedas que você pagou; “moedas de bônus” são as que a Sigo adicionou como promoção, bônus de pacote ou cashback; “moedas gastas” são as moedas debitadas da sua carteira por um recurso, presente, chamada ou outro item. As moedas Sigo são crédito virtual pré-pago sem valor em dinheiro: não podem ser transferidas para outra pessoa nem trocadas por dinheiro.

## 2. A regra das 24 horas para moedas não gastas

Se você comprou moedas e nem uma única moeda dessa compra foi gasta, poderá cancelar a compra e pedir o reembolso dentro de 24 horas a contar da data da compra, contados a partir do momento em que a loja confirma o pagamento na sua conta.

A regra é deliberadamente simples: as moedas precisam estar na sua carteira, completas e intocadas. Quando as condições desta política são atendidas, iniciamos o reembolso pelo método de pagamento original, a compra é cancelada e as moedas cobertas pelo reembolso são removidas da sua carteira junto com quaisquer moedas de bônus creditadas por essa compra.

Depois de passadas as 24 horas, as moedas compradas não podem mais ser canceladas ou reembolsadas sob esta política. Elas não desaparecem: permanecem na sua carteira enquanto a sua conta estiver ativa.

## 3. Quando uma compra não é reembolsável

Uma vez gasto qualquer parte do seu saldo de moedas, a compra é definitiva e não reembolsável. Isso vale tanto se as moedas foram compradas há poucos minutos quanto há semanas, e tanto se foi usada uma moeda quanto o pacote inteiro.

O motivo não é uma tecnicidade. Uma moeda gasta já entregou algo de valor a outra pessoa. Quando você envia um presente virtual, quem o recebe vê um presente real vindo de você; o valor creditado a essa pessoa, ou a um criador numa chamada, também é real para ela. Se a Sigo revertesse a compra depois, um terceiro inocente — quem recebeu o presente ou quem ganhou naquela chamada — ficaria no prejuízo ou seria injustamente penalizado por uma decisão da qual não participou. É por isso que a regra é rígida: não gaste nada de uma compra se puder vir a querer reembolso.

**Entre os gastos que tornam a compra não reembolsável estão, por exemplo:**

- presentes virtuais enviados a outro usuário num chat, numa chamada ou numa publicação;
- chamadas de voz e vídeo, em que as moedas são cobradas por minuto de tempo conectado;
- molduras de avatar, desbloqueio de fotos privadas, impulsos de perfil e qualquer outro item com preço em moedas;
- qualquer outro recurso, recompensa ou extra que debite moedas da sua carteira.

## 4. Se você não pedir reembolso

Pedir reembolso é opcional. Se você não pedir, nada muda no seu saldo: as moedas compradas e não gastas ficam na sua carteira Sigo, mantêm o valor integral e podem ser usadas a qualquer momento nos recursos que cobrem.

As moedas compradas não expiram enquanto a sua conta estiver em ordem. As moedas de bônus podem expirar ou ser retiradas conforme os termos promocionais, por isso convém usá-las dentro do prazo indicado quando foram creditadas.

Você pode consultar o saldo atual e o histórico de compras, gastos, presentes e reembolsos na seção de carteira do app. Em caso de dúvida sobre quantas moedas restam de uma compra específica, fale com o suporte antes de gastar qualquer coisa.

## 5. Moedas de bônus, promocionais e de cashback

Moedas promocionais, bônus de pacote e cashback são um presente da Sigo, não uma compra. Não têm valor em dinheiro, nunca são reembolsadas em espécie e não são transferidas para outra conta.

Quando uma compra que gerou moedas de bônus é reembolsada, as moedas de bônus creditadas por ela são removidas junto com as moedas reembolsadas. Se parte das moedas de bônus já tiver sido gasta, a Sigo pode compensar o valor delas contra o montante reembolsável ou recusar o reembolso quando os termos da promoção assim o disserem, sempre dentro dos limites da lei aplicável.

Os bônus também podem ser revertidos se um pagamento for revertido, se houver contestação (chargeback) ou se uma promoção for usada de forma abusiva.

## 6. Como pedir cancelamento ou reembolso

Os reembolsos são tratados por uma pequena equipe de suporte e cada pedido é analisado por uma pessoa. Siga estes passos para que o seu pedido seja processado sem demora.

## 7. Processamento pela loja e prazos

Todos os pagamentos de moedas são processados pela Apple ou pelo Google, e não diretamente pela Sigo. Por isso, todo reembolso também passa de volta pela loja que processou o pagamento: Apple para compras no iOS e Google para compras no Android. A Sigo não pode enviar um reembolso para outro cartão, conta bancária ou carteira.

Iniciamos os reembolsos aprovados em até 2 dias úteis após confirmar que as moedas não foram gastas. O tempo até o dinheiro aparecer no seu extrato depende da loja e do seu banco e costuma ser de 5 a 10 dias úteis; alguns métodos de pagamento demoram mais.

Se a loja exigir que você mesmo envie o pedido diretamente — por exemplo, pelo “Relatar um problema” no site da Apple ou pelo histórico de pedidos do Google Play — diremos exatamente onde clicar. Você também pode falar com a loja por conta própria a qualquer momento; quando a loja aprova um reembolso, as moedas cobertas por ele são removidas da sua carteira.

Os reembolsos são normalmente emitidos na mesma moeda e pelo valor cobrado, incluindo impostos. As diferenças cambiais aplicadas pelo seu banco estão fora do controle da Sigo.

## 8. Os seus direitos legais

Nada nesta política limita ou exclui qualquer direito que você tenha nos termos da legislação obrigatória de defesa do consumidor do país onde reside. A regra das 24 horas é um compromisso adicional e voluntário da Sigo; não substitui nem reduz os seus direitos legais.

Quando a lei obrigatória lhe confere o direito de cancelar uma compra digital, esse direito permanece disponível nas condições e prazos fixados por essa lei. Quando esta política é mais generosa do que a lei — por exemplo, ao permitir 24 horas para moedas não gastas — aplica-se esta política. Quando a lei é mais generosa do que esta política, prevalece a lei.

## 9. Compras com falha, duplicadas ou não autorizadas

Se você pagou mas as moedas não chegaram, se o mesmo pacote foi cobrado duas vezes ou se não reconhece uma compra, fale imediatamente com o suporte em support@litxtech.com. Vamos verificar a transação com a loja e, se a compra não foi entregue, repor ou reembolsar as moedas.

Se você acredita que outra pessoa usou a sua conta ou o seu método de pagamento sem permissão, altere a sua senha, encerre a sessão em todos os dispositivos e fale conosco. Se as moedas ainda não foram gastas, geralmente podemos ajudar reembolsando-as e protegendo a conta.

Se o seu cartão foi cobrado e você abrir uma contestação (chargeback) junto ao seu banco sem antes falar conosco, cooperaremos com a loja e com o banco. Observe que, depois que uma conta gastou moedas que mais tarde foram objeto de chargeback, a Sigo pode suspender a conta e recuperar o valor de presentes ou chamadas já entregues a outros usuários, na medida em que a lei permitir.

## 10. Assinaturas VIP e outros produtos

O VIP é uma assinatura recorrente, não um pacote de moedas. É cobrado e renovado pela App Store ou pelo Google Play e é cancelado pela mesma loja — nunca apagando o app ou a sua conta.

Os pedidos de reembolso de uma assinatura VIP regem-se pelas regras da loja e pela legislação de defesa do consumidor aplicável, e as nossas páginas VIP explicam como cancelar, gerenciar e restaurar uma compra. Esta Política de Cancelamento e Reembolso aplica-se apenas às moedas e não altera qualquer direito seu relativo a uma assinatura.

## 11. Exclusão da conta

Excluir a sua conta Sigo remove de forma permanente a sua carteira, as suas moedas e o seu histórico de compras. As moedas não gastas não podem ser reembolsadas depois que a conta é excluída, porque o saldo já não existe para verificação.

Se quiser um reembolso pelas moedas não gastas, solicite-o antes de excluir a conta, enquanto as moedas ainda estão na sua carteira.

## 12. Fraude, abuso e alterações nesta política

A Sigo pode recusar um reembolso e, quando apropriado, suspender ou encerrar uma conta se acreditar razoavelmente que o pedido é fraudulento ou abusivo — por exemplo, pedidos repetidos para a mesma compra, recibos falsificados, abuso de chargeback, revenda de moedas, uso de métodos de pagamento roubados ou compras feitas por ou para um menor de idade.

Podemos atualizar esta política para refletir mudanças no app, nas lojas ou na lei. A data de “Atualizado” no topo desta página mostra a última revisão, e a versão em vigor quando você comprou é a que se aplica a essa compra. Mudanças relevantes são anunciadas no app ou por e-mail antes de entrar em vigor.

Esta política é regida pelas leis da Inglaterra e do País de Gales, sem afetar as proteções obrigatórias disponíveis para você onde reside.

Perguntas sobre uma compra ou sobre esta política são bem-vindas em support@litxtech.com. A Sigo é publicada pela LITXTECH LTD, sociedade n.º 16745093, registrada na Inglaterra e no País de Gales, 71-75 Shelton Street, Covent Garden, Londres WC2H 9JQ, Reino Unido.

## Quatro passos para pedir um reembolso

1. **Fale conosco pelo e-mail cadastrado** — Escreva para support@litxtech.com a partir do endereço de e-mail vinculado à sua conta Sigo, ou abra Configurações → Ajuda no app. Um pedido enviado de um endereço não relacionado não pode ser verificado.
2. **Envie o recibo da loja ou o número do pedido** — Inclua o recibo que você recebeu da App Store ou do Google Play, ou o número do pedido, a data da compra, o nome do pacote e o Apple ID ou a conta Google usados no pagamento.
3. **Não gaste as moedas até respondermos** — Deixe as moedas intocadas enquanto o pedido estiver aberto. Se alguma moeda da compra for gasta antes de concluída a análise, a compra deixa de ser reembolsável.
4. **Receba a nossa decisão e o reembolso** — Respondemos em 2 dias úteis. Se o pedido for aprovado, iniciamos o reembolso pela mesma loja; o dinheiro volta ao seu método de pagamento original, normalmente em 5–10 dias úteis, conforme o seu banco.

> **Clientes da UE e do Reino Unido.** Se você é consumidor na União Europeia ou no Reino Unido, normalmente tem 14 dias para desistir de uma compra de conteúdo digital, salvo se o fornecimento tiver começado com o seu consentimento expresso prévio e o reconhecimento de que perde o direito de desistência. A nossa regra de 24 horas para moedas não gastas soma-se a esses direitos e nunca os elimina.

## Dúvidas sobre um reembolso?

A nossa equipe de suporte lê todas as mensagens e responde em 2 dias úteis. Escreva para nós a partir do e-mail vinculado à sua conta: support@litxtech.com

### Posso receber reembolso por moedas que já enviei como presente?

Não. Um presente é gasto no momento em que é entregue, e a pessoa que o recebeu seria prejudicada por uma reversão. As compras das quais alguma moeda já foi gasta — em presentes, chamadas ou qualquer outro recurso — não são reembolsáveis.

### Quanto tempo tenho para pedir um reembolso?

As moedas compradas que ainda não foram gastas podem ser reembolsadas em até 24 horas a contar da data da compra. Depois de 24 horas, a compra não pode mais ser cancelada ou reembolsada sob esta política, mas as moedas permanecem na sua carteira e continuam utilizáveis.

### Como peço reembolso das moedas não gastas?

Envie um e-mail para support@litxtech.com a partir do seu endereço cadastrado com o recibo ou número do pedido da App Store ou do Google Play, a data da compra e o nome do pacote. Não gaste as moedas até respondermos, normalmente em 2 dias úteis.

### O que acontece com as moedas de bônus se eu receber o reembolso?

Moedas de bônus, promocionais e de cashback não são reembolsadas em dinheiro. Quando uma compra é reembolsada, as moedas de bônus creditadas por ela são removidas da sua carteira; se já tiverem sido gastas, o valor delas pode ser compensado contra o reembolso.

### Quanto tempo demora o reembolso?

Iniciamos os reembolsos aprovados em até 2 dias úteis. O dinheiro volta ao seu método de pagamento original, normalmente em 5–10 dias úteis, conforme a App Store, o Google Play e o seu banco.

### As minhas moedas continuam na carteira depois de 24 horas. Elas vão desaparecer?

Não. As moedas compradas e não gastas permanecem na sua carteira enquanto a sua conta estiver ativa e mantêm o valor integral. Elas apenas deixam de poder ser trocadas por um reembolso em dinheiro sob esta política.$rp_pt$),
  ('fr', 'Politique d’annulation et de remboursement', $rp_fr$Cette Politique d’annulation et de remboursement explique quand un achat de pièces Sigo peut être annulé et remboursé, comment fonctionne la règle des 24 heures pour les pièces que vous n’avez pas dépensées, et pourquoi un achat dont une pièce a déjà été dépensée — en cadeau virtuel à un autre utilisateur, en appel ou dans toute autre fonction de l’application — ne peut pas être remboursé. Elle se lit avec nos Conditions d’utilisation.

**En résumé**

- Les pièces achetées encore intactes dans votre portefeuille peuvent être annulées et remboursées dans les 24 heures suivant la date d’achat.
- Dès qu’une pièce d’un achat est dépensée — cadeau virtuel à un autre utilisateur, appel audio ou vidéo, cadre, déverrouillage de photo ou toute autre fonction — cet achat n’est plus remboursable.
- Le remboursement n’est jamais repris à la personne qui a reçu votre cadeau ni à l’utilisateur qui a gagné lors d’un appel. C’est précisément pour cela que les pièces dépensées sont définitives.
- Si vous ne demandez pas de remboursement, les pièces achetées non dépensées restent simplement dans votre portefeuille Sigo et demeurent à votre disposition.
- Les pièces promotionnelles, bonus et cashback n’ont aucune valeur en espèces et ne sont jamais versées en argent.
- Les remboursements retournent toujours sur le moyen de paiement d’origine via l’App Store ou Google Play, jamais sur une autre carte ou un autre compte.

## 1. Champ d’application de cette politique

Cette politique s’applique aux pièces virtuelles achetées dans l’application mobile Sigo pour iOS (App Store) et Android (Google Play), ainsi qu’aux pièces promotionnelles ou bonus créditées avec ces achats. Elle ne couvre pas les abonnements VIP ni les autres produits des magasins, traités séparément à la section 10.

Dans cette politique, les « pièces achetées » désignent les pièces que vous avez payées ; les « pièces bonus » celles que Sigo a ajoutées au titre d’une promotion, d’un bonus de pack ou d’un cashback ; les « pièces dépensées » toute pièce débitée de votre portefeuille pour une fonction, un cadeau, un appel ou un autre élément. Les pièces Sigo sont un crédit virtuel prépayé sans valeur en espèces : elles ne peuvent être transférées à une autre personne ni converties en argent.

## 2. La règle des 24 heures pour les pièces non dépensées

Si vous avez acheté des pièces et qu’aucune pièce de cet achat n’a été dépensée, vous pouvez annuler l’achat et demander un remboursement dans les 24 heures suivant la date d’achat, décomptés à partir du moment où le magasin confirme le paiement sur votre compte.

La règle est volontairement simple : les pièces doivent toujours se trouver dans votre portefeuille, entières et intactes. Lorsque les conditions de cette politique sont réunies, nous lançons le remboursement sur le moyen de paiement d’origine, l’achat est annulé et les pièces couvertes par le remboursement sont retirées de votre portefeuille, ainsi que les éventuelles pièces bonus créditées pour cet achat.

Passé le délai de 24 heures, les pièces achetées ne peuvent plus être annulées ni remboursées au titre de cette politique. Elles ne disparaissent pas : elles restent dans votre portefeuille tant que votre compte est actif.

## 3. Quand un achat n’est pas remboursable

Dès qu’une partie de votre solde de pièces a été dépensée, l’achat est définitif et non remboursable. Cela vaut que les pièces aient été achetées il y a quelques minutes ou quelques semaines, et qu’une seule pièce ou le pack entier ait été utilisé.

La raison n’est pas une subtilité technique. Une pièce dépensée a déjà apporté quelque chose de valeur à quelqu’un d’autre. Lorsque vous envoyez un cadeau virtuel, la personne qui le reçoit voit un vrai cadeau de votre part ; la valeur créditée à cette personne, ou à un créateur lors d’un appel, est tout aussi réelle pour elle. Si Sigo annulait l’achat ensuite, un tiers innocent — le destinataire du cadeau ou l’utilisateur qui a gagné lors de cet appel — se retrouverait lésé ou pénalisé injustement pour une décision à laquelle il n’a pris aucune part. C’est pourquoi la règle est stricte : ne dépensez rien d’un achat si vous pensez pouvoir en demander le remboursement.

**Parmi les dépenses qui rendent un achat non remboursable :**

- les cadeaux virtuels envoyés à un autre utilisateur dans un chat, pendant un appel ou sur une publication ;
- les appels audio et vidéo, où les pièces sont facturées par minute de temps connecté ;
- les cadres d’avatar, le déverrouillage de photos privées, les mises en avant de profil et tout autre élément vendu en pièces ;
- toute autre fonction, récompense ou supplément qui débite des pièces de votre portefeuille.

## 4. Si vous ne demandez pas de remboursement

Demander un remboursement est facultatif. Si vous ne le faites pas, rien ne change pour votre solde : les pièces achetées non dépensées restent dans votre portefeuille Sigo, conservent toute leur valeur et peuvent être utilisées à tout moment sur les fonctions qu’elles couvrent.

Les pièces achetées n’expirent pas tant que votre compte est en règle. Les pièces bonus peuvent expirer ou être retirées selon leurs conditions promotionnelles ; il est donc préférable de les utiliser dans le délai indiqué lors de leur crédit.

Vous pouvez consulter votre solde actuel et l’historique des achats, dépenses, cadeaux et remboursements dans la section portefeuille de l’application. En cas de doute sur le nombre de pièces restantes d’un achat précis, contactez le support avant de dépenser quoi que ce soit.

## 5. Pièces bonus, promotionnelles et cashback

Les pièces promotionnelles, les bonus de pack et le cashback sont un cadeau de Sigo, pas un achat. Ils n’ont aucune valeur en espèces, ne sont jamais remboursés en argent et ne sont pas transférés sur un autre compte.

Lorsqu’un achat ayant généré des pièces bonus est remboursé, les pièces bonus créditées pour cet achat sont retirées en même temps que les pièces remboursées. Si une partie des pièces bonus a déjà été dépensée, Sigo peut compenser leur valeur sur le montant remboursable ou refuser le remboursement lorsque les conditions de la promotion le prévoient, toujours dans les limites de la loi applicable.

Les bonus peuvent également être annulés si un paiement est annulé, si un impayé (chargeback) est ouvert ou si une promotion est détournée.

## 6. Comment demander une annulation ou un remboursement

Les remboursements sont traités par une petite équipe de support et chaque demande est examinée par une personne. Veuillez suivre ces étapes pour que votre demande soit traitée sans retard.

## 7. Traitement par le magasin et délais

Tous les paiements en pièces sont traités par Apple ou Google, et non directement par Sigo. Chaque remboursement repasse donc par le magasin qui a traité le paiement : Apple pour les achats iOS et Google pour les achats Android. Sigo ne peut pas envoyer un remboursement sur une autre carte, un autre compte bancaire ou un autre portefeuille.

Nous lançons les remboursements approuvés dans un délai de 2 jours ouvrés après avoir confirmé que les pièces n’ont pas été dépensées. Le délai d’apparition de la somme sur votre relevé dépend du magasin et de votre banque ; il est généralement de 5 à 10 jours ouvrés, davantage pour certains moyens de paiement.

Si le magasin exige que vous soumettiez la demande vous-même — par exemple via « Signaler un problème » sur le site d’Apple ou l’historique des commandes Google Play — nous vous indiquerons précisément où cliquer. Vous pouvez aussi contacter le magasin de votre côté à tout moment ; si le magasin approuve un remboursement, les pièces couvertes sont retirées de votre portefeuille.

Les remboursements sont normalement émis dans la même devise et pour le montant facturé, taxes comprises. Les écarts de change appliqués par votre banque échappent au contrôle de Sigo.

## 8. Vos droits légaux

Rien dans cette politique ne limite ni n’exclut un droit que vous tenez de la législation obligatoire de protection des consommateurs de votre pays de résidence. La règle des 24 heures est un engagement supplémentaire et volontaire de Sigo ; elle ne remplace ni ne réduit vos droits légaux.

Lorsque la loi obligatoire vous donne le droit d’annuler un achat numérique, ce droit reste disponible dans les conditions et délais fixés par cette loi. Lorsque cette politique est plus favorable que la loi — par exemple en accordant 24 heures pour les pièces non dépensées — c’est cette politique qui s’applique. Lorsque la loi est plus favorable que cette politique, la loi prévaut.

## 9. Achats échoués, en double ou non autorisés

Si vous avez payé sans recevoir les pièces, si le même pack a été débité deux fois ou si vous ne reconnaissez pas un achat, contactez immédiatement le support à support@litxtech.com. Nous vérifierons la transaction auprès du magasin et, si l’achat n’a pas été livré, nous restaurerons ou rembourserons les pièces.

Si vous pensez que quelqu’un d’autre a utilisé votre compte ou votre moyen de paiement sans autorisation, changez votre mot de passe, déconnectez-vous de tous les appareils et contactez-nous. Si les pièces n’ont pas encore été dépensées, nous pouvons généralement vous aider en les remboursant et en sécurisant le compte.

Si votre carte a été débitée et que vous ouvrez un impayé (chargeback) auprès de votre banque sans nous avoir contactés d’abord, nous coopérerons avec le magasin et la banque. Veuillez noter qu’après qu’un compte a dépensé des pièces ayant ensuite fait l’objet d’un chargeback, Sigo peut suspendre le compte et récupérer la valeur des cadeaux ou appels déjà livrés à d’autres utilisateurs, dans la mesure permise par la loi.

## 10. Abonnements VIP et autres produits

VIP est un abonnement récurrent, pas un pack de pièces. Il est facturé et renouvelé par l’App Store ou Google Play, et il s’annule via le même magasin — jamais en supprimant l’application ou votre compte.

Les demandes de remboursement d’un abonnement VIP sont régies par les règles du magasin et le droit de la consommation applicable, et nos pages VIP expliquent comment annuler, gérer et restaurer un achat. Cette Politique d’annulation et de remboursement ne s’applique qu’aux pièces et ne modifie aucun de vos droits concernant un abonnement.

## 11. Suppression du compte

La suppression de votre compte Sigo efface définitivement votre portefeuille, vos pièces et votre historique d’achats. Les pièces non dépensées ne peuvent pas être remboursées après la suppression du compte, car le solde n’existe plus pour être vérifié.

Si vous souhaitez un remboursement pour des pièces non dépensées, demandez-le avant de supprimer votre compte, tant que les pièces sont encore dans votre portefeuille.

## 12. Fraude, abus et modifications de cette politique

Sigo peut refuser un remboursement et, le cas échéant, suspendre ou fermer un compte s’il est raisonnablement convaincu qu’une demande est frauduleuse ou abusive — par exemple demandes répétées pour le même achat, faux reçus, abus de chargeback, revente de pièces, utilisation de moyens de paiement volés ou achats effectués par un mineur ou pour son compte.

Nous pouvons mettre à jour cette politique pour refléter des changements de l’application, des magasins ou de la loi. La date « Mis à jour » en haut de cette page indique la dernière révision, et la version en vigueur au moment de votre achat est celle qui s’applique à cet achat. Les changements importants sont annoncés dans l’application ou par e-mail avant leur entrée en vigueur.

Cette politique est régie par le droit de l’Angleterre et du Pays de Galles, sans préjudice des protections obligatoires dont vous bénéficiez là où vous résidez.

Les questions sur un achat ou sur cette politique sont bienvenues à support@litxtech.com. Sigo est édité par LITXTECH LTD, société n° 16745093, immatriculée en Angleterre et au Pays de Galles, 71-75 Shelton Street, Covent Garden, Londres WC2H 9JQ, Royaume-Uni.

## Quatre étapes pour demander un remboursement

1. **Écrivez-nous depuis votre e-mail enregistré** — Écrivez à support@litxtech.com depuis l’adresse e-mail liée à votre compte Sigo, ou ouvrez Réglages → Aide dans l’application. Une demande envoyée depuis une adresse sans lien ne peut pas être vérifiée.
2. **Envoyez le reçu du magasin ou le numéro de commande** — Joignez le reçu reçu de l’App Store ou de Google Play, ou le numéro de commande, la date d’achat, le nom du pack et l’identifiant Apple ou le compte Google utilisé pour le paiement.
3. **Ne dépensez pas les pièces jusqu’à notre réponse** — Laissez les pièces intactes tant que la demande est en cours. Si une pièce de l’achat est dépensée avant la fin de l’examen, l’achat devient non remboursable.
4. **Recevez notre décision et le remboursement** — Nous répondons sous 2 jours ouvrés. Si la demande est approuvée, nous lançons le remboursement via le même magasin ; l’argent revient sur votre moyen de paiement d’origine, généralement sous 5 à 10 jours ouvrés selon votre banque.

> **Clients de l’UE et du Royaume-Uni.** Si vous êtes consommateur dans l’Union européenne ou au Royaume-Uni, vous disposez normalement de 14 jours pour vous rétracter d’un achat de contenu numérique, sauf si la fourniture a commencé avec votre consentement préalable exprès et la reconnaissance de la perte de votre droit de rétractation. Notre règle des 24 heures pour les pièces non dépensées s’ajoute à ces droits et ne les supprime jamais.

## Des questions sur un remboursement ?

Notre équipe de support lit chaque message et répond sous 2 jours ouvrés. Écrivez-nous depuis l’e-mail lié à votre compte : support@litxtech.com

### Puis-je obtenir le remboursement de pièces déjà envoyées en cadeau ?

Non. Un cadeau est dépensé dès sa livraison, et la personne qui l’a reçu serait lésée par une annulation. Les achats dont des pièces ont été dépensées — en cadeaux, appels ou toute autre fonction — ne sont pas remboursables.

### Combien de temps ai-je pour demander un remboursement ?

Les pièces achetées encore non dépensées peuvent être remboursées dans les 24 heures suivant la date d’achat. Passé 24 heures, l’achat ne peut plus être annulé ni remboursé au titre de cette politique, mais les pièces restent dans votre portefeuille et demeurent utilisables.

### Comment demander le remboursement de pièces non dépensées ?

Envoyez un e-mail à support@litxtech.com depuis votre adresse enregistrée avec le reçu ou le numéro de commande de l’App Store ou de Google Play, la date d’achat et le nom du pack. Ne dépensez pas les pièces jusqu’à notre réponse, généralement sous 2 jours ouvrés.

### Que deviennent les pièces bonus en cas de remboursement ?

Les pièces bonus, promotionnelles et cashback ne sont pas remboursées en argent. Lorsqu’un achat est remboursé, les pièces bonus créditées pour cet achat sont retirées de votre portefeuille ; si elles ont déjà été dépensées, leur valeur peut être compensée sur le remboursement.

### Combien de temps prend le remboursement ?

Nous lançons les remboursements approuvés sous 2 jours ouvrés. L’argent revient sur votre moyen de paiement d’origine, généralement sous 5 à 10 jours ouvrés, selon l’App Store, Google Play et votre banque.

### Mes pièces sont toujours dans mon portefeuille après 24 heures. Vont-elles disparaître ?

Non. Les pièces achetées non dépensées restent dans votre portefeuille tant que votre compte est actif et conservent toute leur valeur. Elles ne peuvent simplement plus être échangées contre un remboursement en espèces au titre de cette politique.$rp_fr$),
  ('de', 'Storno- und Erstattungsrichtlinie', $rp_de$Diese Storno- und Erstattungsrichtlinie erklärt, wann ein Kauf von Sigo Coins storniert und erstattet werden kann, wie die 24-Stunden-Regel für Coins funktioniert, die du noch nicht ausgegeben hast, und warum ein Kauf, von dem bereits ein Coin ausgegeben wurde — für ein virtuelles Geschenk an einen anderen Nutzer, einen Anruf oder eine andere Funktion der App — nicht erstattet werden kann. Sie ist zusammen mit unseren Nutzungsbedingungen zu lesen.

**Die Kurzfassung**

- Gekaufte Coins, die noch unangetastet in deinem Wallet liegen, können innerhalb von 24 Stunden nach dem Kaufdatum storniert und erstattet werden.
- Sobald ein Coin aus einem Kauf ausgegeben wurde — ein virtuelles Geschenk an einen anderen Nutzer, ein Sprach- oder Videoanruf, ein Rahmen, das Freischalten eines Fotos oder eine andere Funktion — ist dieser Kauf nicht erstattungsfähig.
- Eine Erstattung wird niemals von der Person zurückgeholt, die dein Geschenk erhalten hat, oder von dem Nutzer, der mit einem Anruf verdient hat. Genau deshalb sind ausgegebene Coins endgültig.
- Wenn du keine Erstattung beantragst, bleiben nicht ausgegebene gekaufte Coins einfach in deinem Sigo-Wallet und stehen dir weiter zur Verfügung.
- Promotions-, Bonus- und Cashback-Coins haben keinen Barwert und werden nie in Geld ausgezahlt.
- Erstattungen gehen immer über den App Store oder Google Play an die ursprüngliche Zahlungsmethode zurück, niemals an eine andere Karte oder ein anderes Konto.

## 1. Geltungsbereich dieser Richtlinie

Diese Richtlinie gilt für virtuelle Coins, die in der Sigo-App für iOS (App Store) und Android (Google Play) gekauft werden, sowie für alle Promotions- oder Bonus-Coins, die mit diesen Käufen gutgeschrieben werden. Nicht erfasst sind VIP-Abonnements und andere Store-Produkte; diese werden in Abschnitt 10 gesondert behandelt.

In dieser Richtlinie bezeichnet „gekaufte Coins“ die Coins, die du bezahlt hast; „Bonus-Coins“ die Coins, die Sigo als Aktion, Paketbonus oder Cashback hinzugefügt hat; „ausgegebene Coins“ alle Coins, die für eine Funktion, ein Geschenk, einen Anruf oder einen anderen Artikel von deinem Wallet abgebucht wurden. Sigo Coins sind vorausbezahltes virtuelles Guthaben ohne Barwert: Sie können nicht auf eine andere Person übertragen und nicht in Bargeld umgewandelt werden.

## 2. Die 24-Stunden-Regel für nicht ausgegebene Coins

Wenn du Coins gekauft hast und kein einziger Coin aus diesem Kauf ausgegeben wurde, kannst du den Kauf innerhalb von 24 Stunden nach dem Kaufdatum stornieren und eine Erstattung beantragen, gerechnet ab dem Zeitpunkt, an dem der Store die Zahlung auf deinem Konto bestätigt.

Die Regel ist bewusst einfach: Die Coins müssen sich noch vollständig und unangetastet in deinem Wallet befinden. Sind die Voraussetzungen dieser Richtlinie erfüllt, veranlassen wir die Erstattung auf die ursprüngliche Zahlungsmethode, der Kauf wird storniert und die von der Erstattung erfassten Coins werden zusammen mit den dafür gutgeschriebenen Bonus-Coins aus deinem Wallet entfernt.

Nach Ablauf der 24 Stunden können gekaufte Coins im Rahmen dieser Richtlinie nicht mehr storniert und erstattet werden. Sie verschwinden aber nicht: Sie bleiben in deinem Wallet, solange dein Konto aktiv ist.

## 3. Wann ein Kauf nicht erstattungsfähig ist

Sobald ein Teil deines Coin-Guthabens ausgegeben wurde, ist der Kauf endgültig und nicht erstattungsfähig. Das gilt unabhängig davon, ob die Coins vor wenigen Minuten oder vor Wochen gekauft wurden und ob ein Coin oder das gesamte Paket verwendet wurde.

Der Grund ist keine Formalie. Ein ausgegebener Coin hat bereits jemand anderem einen Wert geliefert. Wenn du ein virtuelles Geschenk sendest, sieht die empfangende Person ein echtes Geschenk von dir; der Wert, der ihr oder einem Creator bei einem Anruf gutgeschrieben wird, ist auch für sie real. Würde Sigo den Kauf danach rückgängig machen, würde eine unschuldige dritte Person — die Empfängerin des Geschenks oder der Nutzer, der mit dem Anruf verdient hat — für eine Entscheidung benachteiligt, an der sie nicht beteiligt war. Deshalb ist die Regel streng: Gib nichts aus einem Kauf aus, wenn du möglicherweise eine Erstattung möchtest.

**Ausgaben, die einen Kauf nicht erstattungsfähig machen, sind zum Beispiel:**

- virtuelle Geschenke an einen anderen Nutzer in einem Chat, während eines Anrufs oder auf einem Beitrag;
- Sprach- und Videoanrufe, bei denen Coins pro verbundener Minute berechnet werden;
- Avatar-Rahmen, das Freischalten privater Fotos, Profil-Boosts und andere Artikel mit Coin-Preis;
- jede andere Funktion, Belohnung oder Zusatz, die Coins von deinem Wallet abbucht.

## 4. Wenn du keine Erstattung beantragst

Eine Erstattung ist freiwillig. Beantragst du keine, ändert sich an deinem Guthaben nichts: Nicht ausgegebene gekaufte Coins bleiben in deinem Sigo-Wallet, behalten ihren vollen Wert und können jederzeit für alle Funktionen verwendet werden, die sie abdecken.

Gekaufte Coins verfallen nicht, solange dein Konto in Ordnung ist. Bonus-Coins können nach ihren Aktionsbedingungen verfallen oder zurückgezogen werden; nutze sie daher am besten innerhalb des Zeitraums, der bei der Gutschrift angegeben wurde.

Dein aktuelles Guthaben und den Verlauf von Käufen, Ausgaben, Geschenken und Erstattungen findest du im Wallet-Bereich der App. Wenn du unsicher bist, wie viele Coins aus einem bestimmten Kauf noch übrig sind, kontaktiere den Support, bevor du etwas ausgibst.

## 5. Bonus-, Promotions- und Cashback-Coins

Promotions-Coins, Paketboni und Cashback sind ein Geschenk von Sigo und kein Kauf. Sie haben keinen Barwert, werden nie in Geld erstattet und nicht auf ein anderes Konto übertragen.

Wird ein Kauf erstattet, der Bonus-Coins eingebracht hat, werden die dafür gutgeschriebenen Bonus-Coins zusammen mit den erstatteten Coins entfernt. Wurden Bonus-Coins bereits ausgegeben, kann Sigo ihren Wert mit dem Erstattungsbetrag verrechnen oder die Erstattung ablehnen, wenn die Aktionsbedingungen dies vorsehen — stets innerhalb der Grenzen des anwendbaren Rechts.

Boni können außerdem zurückgenommen werden, wenn eine Zahlung rückabgewickelt, eine Rückbuchung veranlasst oder eine Aktion missbraucht wird.

## 6. So beantragst du eine Stornierung oder Erstattung

Erstattungen werden von einem kleinen Support-Team bearbeitet, und jede Anfrage wird von einem Menschen geprüft. Bitte folge diesen Schritten, damit deine Anfrage ohne Verzögerung bearbeitet werden kann.

## 7. Bearbeitung durch den Store und Dauer

Alle Coin-Zahlungen werden von Apple oder Google abgewickelt, nicht direkt von Sigo. Daher läuft auch jede Erstattung über den Store zurück, der die Zahlung abgewickelt hat: Apple bei iOS-Käufen und Google bei Android-Käufen. Sigo kann keine Erstattung auf eine andere Karte, ein anderes Bankkonto oder Wallet senden.

Genehmigte Erstattungen veranlassen wir innerhalb von 2 Werktagen, nachdem bestätigt wurde, dass die Coins nicht ausgegeben sind. Wann das Geld auf deinem Kontoauszug erscheint, hängt vom Store und deiner Bank ab und dauert in der Regel 5–10 Werktage; bei manchen Zahlungsmethoden länger.

Verlangt der Store, dass du die Anfrage selbst einreichst — etwa über „Problem melden“ auf der Apple-Website oder den Bestellverlauf von Google Play —, sagen wir dir genau, wo du klicken musst. Du kannst dich auch jederzeit selbst an den Store wenden; genehmigt der Store eine Erstattung, werden die erfassten Coins aus deinem Wallet entfernt.

Erstattungen erfolgen in der Regel in derselben Währung und über den berechneten Betrag einschließlich Steuern. Wechselkursdifferenzen deiner Bank liegen außerhalb des Einflussbereichs von Sigo.

## 8. Deine gesetzlichen Rechte

Nichts in dieser Richtlinie beschränkt oder schließt Rechte aus, die dir nach zwingendem Verbraucherschutzrecht deines Wohnsitzlandes zustehen. Die 24-Stunden-Regel ist eine zusätzliche, freiwillige Zusage von Sigo; sie ersetzt oder schmälert deine gesetzlichen Rechte nicht.

Sieht zwingendes Recht ein Widerrufsrecht für einen digitalen Kauf vor, bleibt dieses Recht unter den Bedingungen und Fristen jenes Rechts bestehen. Ist diese Richtlinie großzügiger als das Gesetz — etwa weil sie 24 Stunden für nicht ausgegebene Coins einräumt —, gilt diese Richtlinie. Ist das Gesetz großzügiger als diese Richtlinie, geht das Gesetz vor.

## 9. Fehlgeschlagene, doppelte oder unbefugte Käufe

Wenn du bezahlt hast, die Coins aber nie ankamen, dasselbe Paket doppelt berechnet wurde oder du einen Kauf nicht wiedererkennst, kontaktiere den Support sofort unter support@litxtech.com. Wir prüfen die Transaktion mit dem Store und stellen die Coins wieder her oder erstatten sie, wenn der Kauf nicht geliefert wurde.

Wenn du glaubst, dass jemand anderes dein Konto oder deine Zahlungsmethode unbefugt verwendet hat, ändere dein Passwort, melde dich auf allen Geräten ab und kontaktiere uns. Sind die Coins noch nicht ausgegeben, können wir meist helfen, indem wir sie erstatten und das Konto sichern.

Wenn deine Karte belastet wurde und du bei deiner Bank eine Rückbuchung veranlasst, statt zuerst uns zu kontaktieren, arbeiten wir mit dem Store und der Bank zusammen. Beachte: Hat ein Konto Coins ausgegeben, die später zurückgebucht wurden, kann Sigo das Konto sperren und den Wert bereits an andere Nutzer gelieferter Geschenke oder Anrufe zurückfordern, soweit das Gesetz es erlaubt.

## 10. VIP-Abonnements und andere Produkte

VIP ist ein wiederkehrendes Abonnement und kein Coin-Paket. Es wird vom App Store oder von Google Play abgerechnet und verlängert und über denselben Store gekündigt — niemals durch Löschen der App oder deines Kontos.

Erstattungsanfragen für ein VIP-Abonnement richten sich nach den Store-Regeln und dem anwendbaren Verbraucherrecht; unsere VIP-Seiten erklären, wie du kündigst, verwaltest und einen Kauf wiederherstellst. Diese Storno- und Erstattungsrichtlinie gilt nur für Coins und ändert keine Rechte, die dir in Bezug auf ein Abonnement zustehen.

## 11. Kontolöschung

Mit der Löschung deines Sigo-Kontos werden dein Wallet, deine Coins und dein Kaufverlauf dauerhaft entfernt. Nicht ausgegebene Coins können nach der Kontolöschung nicht erstattet werden, weil das Guthaben zur Überprüfung nicht mehr existiert.

Wenn du eine Erstattung für nicht ausgegebene Coins möchtest, beantrage sie, bevor du dein Konto löschst, solange die Coins noch in deinem Wallet sind.

## 12. Betrug, Missbrauch und Änderungen dieser Richtlinie

Sigo kann eine Erstattung ablehnen und gegebenenfalls ein Konto sperren oder schließen, wenn es nach vernünftiger Einschätzung von einem betrügerischen oder missbräuchlichen Antrag ausgeht — etwa wiederholte Erstattungsanträge für denselben Kauf, gefälschte Belege, Missbrauch von Rückbuchungen, Weiterverkauf von Coins, Nutzung gestohlener Zahlungsmittel oder Käufe durch oder für Minderjährige.

Wir können diese Richtlinie aktualisieren, um Änderungen der App, der Stores oder der Rechtslage Rechnung zu tragen. Das Datum „Aktualisiert“ oben auf dieser Seite zeigt die letzte Fassung; maßgeblich für einen Kauf ist die Fassung, die beim Kauf galt. Wesentliche Änderungen werden in der App oder per E-Mail angekündigt, bevor sie wirksam werden.

Diese Richtlinie unterliegt dem Recht von England und Wales, ohne zwingende Schutzbestimmungen zu beeinträchtigen, die dir an deinem Wohnsitz zustehen.

Fragen zu einem Kauf oder zu dieser Richtlinie sind willkommen unter support@litxtech.com. Sigo wird herausgegeben von der LITXTECH LTD, Gesellschaftsnummer 16745093, eingetragen in England und Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Vereinigtes Königreich.

## Vier Schritte zum Erstattungsantrag

1. **Schreibe uns von deiner registrierten E-Mail-Adresse** — Schreibe an support@litxtech.com von der E-Mail-Adresse, die mit deinem Sigo-Konto verknüpft ist, oder öffne Einstellungen → Hilfe in der App. Eine Anfrage von einer nicht zugehörigen Adresse kann nicht geprüft werden.
2. **Sende den Store-Beleg oder die Bestellnummer** — Füge den Beleg aus dem App Store oder von Google Play bei, oder die Bestellnummer, das Kaufdatum, den Paketnamen und die Apple ID bzw. das Google-Konto, mit dem bezahlt wurde.
3. **Gib die Coins bis zu unserer Antwort nicht aus** — Lass die Coins unangetastet, solange die Anfrage läuft. Wird vor Abschluss der Prüfung ein Coin aus dem Kauf ausgegeben, wird der Kauf nicht erstattungsfähig.
4. **Erhalte unsere Entscheidung und die Erstattung** — Wir antworten innerhalb von 2 Werktagen. Wird die Anfrage genehmigt, veranlassen wir die Erstattung über denselben Store; das Geld geht auf deine ursprüngliche Zahlungsmethode zurück, in der Regel innerhalb von 5–10 Werktagen je nach Bank.

> **Kunden in der EU und im Vereinigten Königreich.** Als Verbraucher in der Europäischen Union oder im Vereinigten Königreich hast du normalerweise 14 Tage, um einen Vertrag über digitale Inhalte zu widerrufen, es sei denn, die Bereitstellung hat mit deiner vorherigen ausdrücklichen Zustimmung und deiner Kenntnis vom Erlöschen des Widerrufsrechts begonnen. Unsere 24-Stunden-Regel für nicht ausgegebene Coins gilt zusätzlich zu diesen Rechten und hebt sie niemals auf.

## Fragen zu einer Erstattung?

Unser Support-Team liest jede Nachricht und antwortet innerhalb von 2 Werktagen. Schreibe uns von der mit deinem Konto verknüpften E-Mail-Adresse: support@litxtech.com

### Kann ich Coins erstattet bekommen, die ich bereits als Geschenk gesendet habe?

Nein. Ein Geschenk ist mit der Zustellung ausgegeben, und die empfangende Person würde durch eine Rückabwicklung benachteiligt. Käufe, aus denen Coins ausgegeben wurden — für Geschenke, Anrufe oder andere Funktionen —, sind nicht erstattungsfähig.

### Wie lange habe ich Zeit für einen Erstattungsantrag?

Nicht ausgegebene gekaufte Coins können innerhalb von 24 Stunden nach dem Kaufdatum erstattet werden. Nach 24 Stunden kann der Kauf im Rahmen dieser Richtlinie nicht mehr storniert oder erstattet werden, die Coins bleiben aber in deinem Wallet und weiterhin nutzbar.

### Wie beantrage ich eine Erstattung für nicht ausgegebene Coins?

Schreibe eine E-Mail an support@litxtech.com von deiner registrierten Adresse mit dem Beleg bzw. der Bestellnummer von App Store oder Google Play, dem Kaufdatum und dem Paketnamen. Gib die Coins bis zu unserer Antwort, in der Regel innerhalb von 2 Werktagen, nicht aus.

### Was passiert mit Bonus-Coins bei einer Erstattung?

Bonus-, Promotions- und Cashback-Coins werden nicht in Geld erstattet. Wird ein Kauf erstattet, werden die dafür gutgeschriebenen Bonus-Coins aus deinem Wallet entfernt; wurden sie bereits ausgegeben, kann ihr Wert mit der Erstattung verrechnet werden.

### Wie lange dauert die Erstattung?

Genehmigte Erstattungen veranlassen wir innerhalb von 2 Werktagen. Das Geld geht auf deine ursprüngliche Zahlungsmethode zurück, in der Regel innerhalb von 5–10 Werktagen, je nach App Store, Google Play und deiner Bank.

### Meine Coins sind nach 24 Stunden noch im Wallet. Verschwinden sie?

Nein. Nicht ausgegebene gekaufte Coins bleiben in deinem Wallet, solange dein Konto aktiv ist, und behalten ihren vollen Wert. Sie können lediglich nicht mehr im Rahmen dieser Richtlinie gegen eine Barerstattung eingetauscht werden.$rp_de$),
  ('ru', 'Политика отмены и возврата', $rp_ru$Настоящая Политика отмены и возврата объясняет, когда покупку монет Sigo можно отменить и вернуть, как работает правило 24 часов для не потраченных вами монет и почему покупка, из которой уже потрачена хотя бы одна монета — на виртуальный подарок другому пользователю, звонок или другую функцию приложения, — возврату не подлежит. Её следует читать вместе с нашими Условиями использования.

**Коротко о главном**

- Купленные монеты, которые всё ещё нетронутыми лежат в вашем кошельке, можно отменить и вернуть в течение 24 часов с даты покупки.
- Как только любая монета из покупки потрачена — виртуальный подарок другому пользователю, аудио- или видеозвонок, рамка, открытие фото или другая функция, — такая покупка возврату не подлежит.
- Возврат никогда не удерживается с человека, получившего ваш подарок, и с пользователя, заработавшего на звонке. Именно поэтому потраченные монеты окончательны.
- Если вы не запрашиваете возврат, неиспользованные купленные монеты просто остаются в вашем кошельке Sigo и по-прежнему доступны вам.
- Рекламные, бонусные и кешбэк-монеты не имеют денежной стоимости и никогда не выплачиваются деньгами.
- Возвраты всегда поступают на исходный способ оплаты через App Store или Google Play и никогда — на другую карту или счёт.

## 1. Сфера действия политики

Политика распространяется на виртуальные монеты, купленные в мобильном приложении Sigo для iOS (App Store) и Android (Google Play), а также на рекламные и бонусные монеты, начисленные при таких покупках. Она не охватывает подписки VIP и другие продукты магазинов, которые рассматриваются отдельно в разделе 10.

В настоящей политике «купленные монеты» — это монеты, за которые вы заплатили; «бонусные монеты» — монеты, добавленные Sigo в рамках акции, бонуса к пакету или кешбэка; «потраченные монеты» — любые монеты, списанные из вашего кошелька за функцию, подарок, звонок или другой товар. Монеты Sigo — это предоплаченный виртуальный кредит без денежной стоимости: его нельзя передать другому лицу и нельзя обменять на деньги.

## 2. Правило 24 часов для неиспользованных монет

Если вы купили монеты и ни одна монета из этой покупки не была потрачена, вы можете отменить покупку и запросить возврат в течение 24 часов с даты покупки, отсчитываемых с момента подтверждения магазином оплаты на вашем счёте.

Правило намеренно простое: монеты должны всё ещё находиться в вашем кошельке, в полном объёме и нетронутыми. При соблюдении условий настоящей политики мы инициируем возврат на исходный способ оплаты, покупка отменяется, а монеты, охваченные возвратом, списываются из кошелька вместе с бонусными монетами, начисленными за эту покупку.

По истечении 24 часов купленные монеты больше не могут быть отменены и возвращены в рамках настоящей политики. Они не исчезают: они остаются в вашем кошельке, пока ваш аккаунт активен.

## 3. Когда покупка не подлежит возврату

Как только потрачена любая часть баланса монет, покупка становится окончательной и возврату не подлежит. Это касается и покупок, сделанных несколько минут назад, и покупок недельной давности, и использования одной монеты или всего пакета целиком.

Причина не в формальности. Потраченная монета уже передала ценность другому человеку. Когда вы отправляете виртуальный подарок, получатель видит настоящий подарок от вас; начисленная ему или автору на звонке ценность тоже реальна для них. Если бы Sigo затем отменила покупку, невиновная третья сторона — получатель подарка или пользователь, заработавший на этом звонке, — оказалась бы в убытке или несправедливо наказана за решение, в котором не участвовала. Поэтому правило строгое: не тратьте ничего из покупки, если допускаете, что захотите вернуть деньги.

**К тратам, после которых покупка не подлежит возврату, относятся, например:**

- виртуальные подарки, отправленные другому пользователю в чате, во время звонка или в публикации;
- аудио- и видеозвонки, в которых монеты списываются за каждую минуту соединения;
- рамки аватара, открытие приватных фото, продвижение профиля и другие товары за монеты;
- любая другая функция, награда или дополнение, списывающие монеты из кошелька.

## 4. Если вы не запрашиваете возврат

Запрашивать возврат необязательно. Если вы его не запрашиваете, с балансом ничего не происходит: неиспользованные купленные монеты остаются в вашем кошельке Sigo, сохраняют полную стоимость, и их можно в любой момент использовать для любых охваченных ими функций.

Купленные монеты не сгорают, пока ваш аккаунт находится в хорошем состоянии. Бонусные монеты могут сгорать или отзываться по условиям акции, поэтому их лучше использовать в срок, указанный при начислении.

Текущий баланс и историю покупок, трат, подарков и возвратов можно посмотреть в разделе кошелька в приложении. Если вы не уверены, сколько монет осталось от конкретной покупки, обратитесь в поддержку, прежде чем что-либо тратить.

## 5. Бонусные, рекламные и кешбэк-монеты

Рекламные монеты, бонусы к пакетам и кешбэк — это подарок от Sigo, а не покупка. Они не имеют денежной стоимости, никогда не возвращаются деньгами и не переводятся на другой аккаунт.

Если покупка, за которую были начислены бонусные монеты, возвращается, эти бонусные монеты списываются вместе с возвращаемыми. Если часть бонусных монет уже потрачена, Sigo может зачесть их стоимость в счёт суммы возврата или отказать в возврате, когда это предусмотрено условиями акции, — всегда в пределах применимого законодательства.

Бонусы также могут быть отозваны, если платёж отменён, инициирован чарджбэк или акция используется недобросовестно.

## 6. Как запросить отмену или возврат

Возвратами занимается небольшая служба поддержки, и каждый запрос рассматривает человек. Пожалуйста, выполните следующие шаги, чтобы ваш запрос был обработан без задержки.

## 7. Обработка магазином и сроки

Все платежи за монеты обрабатываются Apple или Google, а не самой Sigo. Поэтому и каждый возврат проходит обратно через магазин, обработавший платёж: Apple — для покупок в iOS, Google — для покупок в Android. Sigo не может отправить возврат на другую карту, банковский счёт или кошелёк.

Одобренные возвраты мы инициируем в течение 2 рабочих дней после подтверждения того, что монеты не потрачены. Срок появления денег в выписке зависит от магазина и вашего банка и обычно составляет 5–10 рабочих дней; для некоторых способов оплаты — дольше.

Если магазин требует, чтобы вы оформили запрос самостоятельно — например, через «Сообщить о проблеме» на сайте Apple или историю заказов Google Play, — мы подскажем, куда именно нажать. Вы также можете в любой момент обратиться в магазин напрямую; если магазин одобрит возврат, охваченные им монеты будут списаны из кошелька.

Возвраты обычно производятся в той же валюте и в размере списанной суммы, включая налоги. Курсовые разницы вашего банка находятся вне контроля Sigo.

## 8. Ваши законные права

Ничто в настоящей политике не ограничивает и не исключает прав, предоставленных вам императивным законодательством о защите прав потребителей страны вашего проживания. Правило 24 часов — дополнительное добровольное обязательство Sigo; оно не заменяет и не уменьшает ваши законные права.

Если императивное законодательство даёт вам право отказаться от цифровой покупки, это право сохраняется на условиях и в сроки, установленные таким законом. Если настоящая политика более щедра, чем закон, — например, предоставляя 24 часа для неиспользованных монет, — применяется политика. Если закон более щедр, чем политика, действует закон.

## 9. Несостоявшиеся, повторные или несанкционированные покупки

Если вы заплатили, но монеты не поступили, один и тот же пакет списали дважды или вы не узнаёте покупку, немедленно обратитесь в поддержку по адресу support@litxtech.com. Мы проверим транзакцию с магазином и, если покупка не была доставлена, восстановим или вернём монеты.

Если вы полагаете, что кто-то другой воспользовался вашим аккаунтом или способом оплаты без разрешения, смените пароль, выйдите из аккаунта на всех устройствах и свяжитесь с нами. Если монеты ещё не потрачены, мы обычно можем помочь, вернув их и защитив аккаунт.

Если с вашей карты списали деньги и вы инициируете чарджбэк в банке, не связавшись сначала с нами, мы будем сотрудничать с магазином и банком. Обратите внимание: если аккаунт потратил монеты, по которым позже был инициирован чарджбэк, Sigo может приостановить аккаунт и взыскать стоимость уже доставленных другим пользователям подарков или звонков в той мере, в какой это позволяет закон.

## 10. Подписки VIP и другие продукты

VIP — это продлеваемая подписка, а не пакет монет. Её выставляет и продлевает App Store или Google Play, и отменяется она через тот же магазин — никогда путём удаления приложения или аккаунта.

Запросы на возврат по подписке VIP регулируются правилами магазина и применимым потребительским законодательством; на наших страницах VIP объясняется, как отменить подписку, управлять ею и восстановить покупку. Настоящая Политика отмены и возврата применяется только к монетам и не меняет ваших прав в отношении подписки.

## 11. Удаление аккаунта

Удаление аккаунта Sigo безвозвратно удаляет ваш кошелёк, монеты и историю покупок. Неиспользованные монеты нельзя вернуть после удаления аккаунта, поскольку баланса больше не существует для проверки.

Если вы хотите вернуть деньги за неиспользованные монеты, запросите возврат до удаления аккаунта, пока монеты ещё в вашем кошельке.

## 12. Мошенничество, злоупотребления и изменения политики

Sigo может отказать в возврате и, когда это уместно, приостановить или закрыть аккаунт, если обоснованно полагает, что запрос мошеннический или недобросовестный, — например, неоднократные запросы по одной и той же покупке, поддельные чеки, злоупотребление чарджбэками, перепродажа монет, использование украденных способов оплаты или покупки, совершённые несовершеннолетним либо для него.

Мы можем обновлять настоящую политику, отражая изменения в приложении, магазинах или законодательстве. Дата «Обновлено» в верхней части страницы показывает последнюю редакцию; к покупке применяется редакция, действовавшая на момент её совершения. О существенных изменениях сообщается в приложении или по электронной почте до их вступления в силу.

Настоящая политика регулируется правом Англии и Уэльса и не затрагивает императивные гарантии, предоставленные вам по месту жительства.

Вопросы о покупке или об этой политике направляйте на support@litxtech.com. Sigo издаётся компанией LITXTECH LTD, регистрационный номер 16745093, зарегистрированной в Англии и Уэльсе по адресу: 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Четыре шага для запроса возврата

1. **Напишите нам с зарегистрированной почты** — Отправьте письмо на support@litxtech.com с адреса электронной почты, привязанного к вашему аккаунту Sigo, или откройте «Настройки → Помощь» в приложении. Запрос с постороннего адреса проверить невозможно.
2. **Приложите чек магазина или номер заказа** — Укажите чек из App Store или Google Play либо номер заказа, дату покупки, название пакета и Apple ID или аккаунт Google, использованные при оплате.
3. **Не тратьте монеты до нашего ответа** — Не трогайте монеты, пока запрос открыт. Если до завершения проверки будет потрачена хоть одна монета из покупки, покупка станет невозвратной.
4. **Получите наше решение и возврат** — Мы отвечаем в течение 2 рабочих дней. Если запрос одобрен, мы инициируем возврат через тот же магазин; деньги вернутся на исходный способ оплаты, обычно в течение 5–10 рабочих дней в зависимости от вашего банка.

> **Покупатели в ЕС и Великобритании.** Если вы являетесь потребителем в Европейском союзе или Великобритании, у вас обычно есть 14 дней на отказ от покупки цифрового контента, если только его предоставление не началось с вашего предварительного явного согласия и подтверждения того, что вы утрачиваете право на отказ. Наше правило 24 часов для неиспользованных монет действует дополнительно к этим правам и никогда их не отменяет.

## Вопросы о возврате?

Наша служба поддержки читает каждое сообщение и отвечает в течение 2 рабочих дней. Напишите нам с электронной почты, привязанной к вашему аккаунту: support@litxtech.com

### Можно ли вернуть деньги за монеты, которые я уже отправил в подарок?

Нет. Подарок считается потраченным в момент доставки, и его отмена нанесла бы вред получателю. Покупки, из которых потрачена хоть одна монета, — на подарки, звонки или другие функции, — возврату не подлежат.

### Сколько времени у меня есть на запрос возврата?

Неиспользованные купленные монеты можно вернуть в течение 24 часов с даты покупки. По истечении 24 часов покупку нельзя отменить или вернуть в рамках этой политики, но монеты остаются в вашем кошельке и могут использоваться дальше.

### Как запросить возврат неиспользованных монет?

Отправьте письмо на support@litxtech.com со своей зарегистрированной почты, приложив чек или номер заказа App Store или Google Play, дату покупки и название пакета. Не тратьте монеты до нашего ответа, обычно в течение 2 рабочих дней.

### Что происходит с бонусными монетами при возврате?

Бонусные, рекламные и кешбэк-монеты не возвращаются деньгами. При возврате покупки начисленные за неё бонусные монеты списываются из кошелька; если они уже потрачены, их стоимость может быть зачтена в счёт возврата.

### Сколько длится возврат?

Одобренные возвраты мы инициируем в течение 2 рабочих дней. Деньги возвращаются на исходный способ оплаты, обычно в течение 5–10 рабочих дней, в зависимости от App Store, Google Play и вашего банка.

### Монеты остались в кошельке после 24 часов. Они исчезнут?

Нет. Неиспользованные купленные монеты остаются в вашем кошельке, пока аккаунт активен, и сохраняют полную стоимость. Просто обменять их на денежный возврат в рамках этой политики больше нельзя.$rp_ru$),
  ('hi', 'रद्दीकरण और रिफंड नीति', $rp_hi$यह रद्दीकरण और रिफंड नीति बताती है कि Sigo कॉइन की खरीद को कब रद्द और रिफंड किया जा सकता है, जिन कॉइन को आपने खर्च नहीं किया उनके लिए 24 घंटों का नियम कैसे काम करता है, और जिस खरीद से कोई भी कॉइन खर्च हो चुका है — किसी दूसरे उपयोगकर्ता को वर्चुअल गिफ्ट, कॉल या ऐप की कोई अन्य सुविधा — वह खरीद रिफंड योग्य क्यों नहीं है। इसे हमारी सेवा की शर्तों के साथ पढ़ा जाना चाहिए।

**संक्षेप में**

- आपके वॉलेट में अभी तक अछूते पड़े खरीदे गए कॉइन खरीद की तारीख से 24 घंटों के भीतर रद्द और रिफंड किए जा सकते हैं।
- जैसे ही किसी खरीद का कोई भी कॉइन खर्च होता है — किसी दूसरे उपयोगकर्ता को वर्चुअल गिफ्ट, वॉइस या वीडियो कॉल, फ्रेम, फोटो अनलॉक या कोई अन्य सुविधा — वह खरीद रिफंड योग्य नहीं रहती।
- रिफंड कभी भी आपका गिफ्ट पाने वाले व्यक्ति या कॉल से कमाने वाले उपयोगकर्ता से वापस नहीं लिया जाता। खर्च किए गए कॉइन अंतिम होने का कारण ठीक यही है।
- यदि आप रिफंड का अनुरोध नहीं करते, तो बिना खर्च किए गए खरीदे गए कॉइन बस आपके Sigo वॉलेट में रहते हैं और आपके उपयोग के लिए उपलब्ध रहते हैं।
- प्रोमोशनल, बोनस और कैशबैक कॉइन की कोई नकदी कीमत नहीं होती और वे कभी नकद में नहीं दिए जाते।
- रिफंड हमेशा App Store या Google Play के ज़रिए मूल भुगतान विधि पर ही लौटता है, कभी किसी दूसरे कार्ड या खाते में नहीं।

## 1. इस नीति का दायरा

यह नीति iOS (App Store) और Android (Google Play) के लिए Sigo मोबाइल ऐप के अंदर खरीदे गए वर्चुअल कॉइन और उन खरीद के साथ जोड़े गए किसी भी प्रोमोशनल या बोनस कॉइन पर लागू होती है। इसमें VIP सदस्यताएँ या अन्य स्टोर उत्पाद शामिल नहीं हैं, जिन्हें अनुभाग 10 में अलग से समझाया गया है।

इस नीति में “खरीदे गए कॉइन” वे कॉइन हैं जिनके लिए आपने भुगतान किया; “बोनस कॉइन” वे हैं जो Sigo ने प्रोमोशन, पैकेज बोनस या कैशबैक के रूप में जोड़े; “खर्च किए गए कॉइन” वे हैं जो किसी सुविधा, गिफ्ट, कॉल या अन्य वस्तु के लिए आपके वॉलेट से काटे गए। Sigo कॉइन बिना नकदी कीमत वाला प्रीपेड वर्चुअल क्रेडिट है: इसे किसी दूसरे व्यक्ति को हस्तांतरित नहीं किया जा सकता और नकद नहीं किया जा सकता।

## 2. बिना खर्च कॉइन के लिए 24 घंटों का नियम

यदि आपने कॉइन खरीदे हैं और उस खरीद का एक भी कॉइन खर्च नहीं हुआ है, तो आप खरीद की तारीख से 24 घंटों के भीतर खरीद रद्द करके रिफंड का अनुरोध कर सकते हैं, जिसकी गणना स्टोर द्वारा आपके खाते में भुगतान की पुष्टि के क्षण से होती है।

नियम जानबूझकर सरल रखा गया है: कॉइन आपके वॉलेट में पूरे और अछूते होने चाहिए। इस नीति की शर्तें पूरी होने पर हम मूल भुगतान विधि पर रिफंड शुरू करते हैं, खरीद रद्द हो जाती है, और रिफंड में शामिल कॉइन उस खरीद के लिए दिए गए बोनस कॉइन सहित आपके वॉलेट से हटा दिए जाते हैं।

24 घंटों की अवधि बीत जाने के बाद खरीदे गए कॉइन इस नीति के तहत रद्द और रिफंड नहीं किए जा सकते। वे गायब नहीं होते: जब तक आपका खाता सक्रिय है, वे आपके वॉलेट में रहते हैं।

## 3. कब खरीद रिफंड योग्य नहीं होती

जैसे ही आपके कॉइन बैलेंस का कोई भी हिस्सा खर्च हो जाता है, खरीद अंतिम हो जाती है और रिफंड योग्य नहीं रहती। यह इस बात से अलग है कि कॉइन कुछ मिनट पहले खरीदे गए थे या हफ़्तों पहले, और एक कॉइन इस्तेमाल हुआ या पूरा पैकेज।

कारण कोई तकनीकी बात नहीं है। खर्च किया गया कॉइन किसी और तक मूल्य पहुँचा चुका होता है। जब आप वर्चुअल गिफ्ट भेजते हैं, तो पाने वाले को आपकी ओर से असली गिफ्ट दिखता है; उसे या कॉल में किसी क्रिएटर को जोड़ा गया मूल्य उनके लिए भी असली है। यदि Sigo बाद में खरीद वापस ले लेता, तो एक निर्दोष तीसरा व्यक्ति — गिफ्ट पाने वाला या उस कॉल से कमाने वाला उपयोगकर्ता — उस निर्णय के लिए नुकसान उठाता या अन्यायपूर्ण दंड पाता जिसमें उनकी कोई भूमिका नहीं थी। इसीलिए नियम सख़्त है: यदि आपको रिफंड की ज़रूरत पड़ सकती है, तो खरीद में से कुछ भी खर्च न करें।

**जिन खर्चों से खरीद रिफंड योग्य नहीं रहती, उनके उदाहरण:**

- चैट, कॉल या पोस्ट में किसी दूसरे उपयोगकर्ता को भेजे गए वर्चुअल गिफ्ट;
- वॉइस और वीडियो कॉल, जिनमें जुड़े रहने के हर मिनट का कॉइन काटा जाता है;
- अवतार फ्रेम, प्राइवेट फोटो अनलॉक, प्रोफ़ाइल बूस्ट और कॉइन में बिकने वाली अन्य वस्तुएँ;
- कोई भी अन्य सुविधा, इनाम या एक्स्ट्रा जो आपके वॉलेट से कॉइन काटता है।

## 4. यदि आप रिफंड का अनुरोध नहीं करते

रिफंड माँगना वैकल्पिक है। यदि आप नहीं माँगते, तो आपके बैलेंस में कुछ नहीं बदलता: बिना खर्च किए गए खरीदे गए कॉइन आपके Sigo वॉलेट में रहते हैं, उनका पूरा मूल्य बना रहता है और आप उन्हें कभी भी उन सभी सुविधाओं पर इस्तेमाल कर सकते हैं जिन्हें वे कवर करते हैं।

जब तक आपका खाता ठीक स्थिति में है, खरीदे गए कॉइन की अवधि समाप्त नहीं होती। बोनस कॉइन अपनी प्रोमोशन शर्तों के अनुसार समाप्त या वापस लिए जा सकते हैं, इसलिए उन्हें जोड़े जाने के समय बताई गई अवधि के भीतर इस्तेमाल करना बेहतर है।

आप अपना मौजूदा बैलेंस और खरीद, खर्च, गिफ्ट तथा रिफंड का इतिहास ऐप के वॉलेट सेक्शन में देख सकते हैं। यदि आपको निश्चित नहीं कि किसी खरीद से कितने कॉइन बचे हैं, तो कुछ भी खर्च करने से पहले सहायता से संपर्क करें।

## 5. बोनस, प्रोमोशनल और कैशबैक कॉइन

प्रोमोशनल कॉइन, पैकेज बोनस और कैशबैक Sigo की ओर से उपहार हैं, खरीद नहीं। इनकी कोई नकदी कीमत नहीं होती, ये कभी नकद में रिफंड नहीं होते और किसी दूसरे खाते में हस्तांतरित नहीं होते।

जिस खरीद से बोनस कॉइन मिले थे, उसका रिफंड होने पर उसके लिए जोड़े गए बोनस कॉइन भी रिफंड किए गए कॉइन के साथ हटा दिए जाते हैं। यदि कुछ बोनस कॉइन पहले ही खर्च हो चुके हैं, तो Sigo उनका मूल्य रिफंड राशि में समायोजित कर सकता है, या जहाँ प्रोमोशन की शर्तें ऐसा कहती हैं वहाँ रिफंड अस्वीकार कर सकता है — हमेशा लागू कानून की सीमाओं के भीतर।

भुगतान वापस लिए जाने, चार्जबैक दायर होने या किसी प्रोमोशन के दुरुपयोग पर भी बोनस वापस लिए जा सकते हैं।

## 6. रद्दीकरण या रिफंड का अनुरोध कैसे करें

रिफंड एक छोटी सहायता टीम संभालती है और हर अनुरोध की समीक्षा एक व्यक्ति करता है। कृपया इन चरणों का पालन करें ताकि आपका अनुरोध बिना देरी संसाधित हो सके।

## 7. स्टोर द्वारा प्रोसेसिंग और समय

सभी कॉइन भुगतान Apple या Google द्वारा संसाधित होते हैं, स्वयं Sigo द्वारा नहीं। इसलिए हर रिफंड भी उसी स्टोर से वापस जाता है जिसने भुगतान संभाला था: iOS खरीद के लिए Apple और Android खरीद के लिए Google। Sigo किसी दूसरे कार्ड, बैंक खाते या वॉलेट में रिफंड नहीं भेज सकता।

कॉइन खर्च न होने की पुष्टि के बाद हम स्वीकृत रिफंड 2 कार्यदिवसों के भीतर शुरू करते हैं। आपके स्टेटमेंट में पैसा दिखने का समय स्टोर और आपके बैंक पर निर्भर करता है और आमतौर पर 5–10 कार्यदिवस होता है; कुछ भुगतान विधियों में इसमें अधिक समय लग सकता है।

यदि स्टोर चाहता है कि अनुरोध आप स्वयं जमा करें — उदाहरण के लिए Apple की वेबसाइट पर “समस्या की रिपोर्ट करें” या Google Play के ऑर्डर इतिहास के ज़रिए — तो हम आपको ठीक-ठीक बताएँगे कि कहाँ क्लिक करना है। आप कभी भी स्टोर से सीधे भी संपर्क कर सकते हैं; जहाँ स्टोर रिफंड स्वीकृत करता है, वहाँ उसमें शामिल कॉइन आपके वॉलेट से हटा दिए जाते हैं।

रिफंड आमतौर पर उसी मुद्रा में और करों सहित ली गई राशि के लिए जारी किए जाते हैं। आपके बैंक द्वारा लगाए गए विनिमय अंतर Sigo के नियंत्रण से बाहर हैं।

## 8. आपके कानूनी अधिकार

इस नीति में कुछ भी आपके निवास देश के अनिवार्य उपभोक्ता संरक्षण कानून के तहत आपके किसी अधिकार को सीमित या बाहर नहीं करता। 24 घंटों का नियम Sigo की अतिरिक्त, स्वैच्छिक प्रतिबद्धता है; यह आपके कानूनी अधिकारों की जगह नहीं लेता और उन्हें घटाता नहीं।

जहाँ अनिवार्य कानून आपको डिजिटल खरीद रद्द करने का अधिकार देता है, वहाँ वह अधिकार उस कानून की शर्तों और समय-सीमा के अनुसार उपलब्ध रहता है। जहाँ यह नीति कानून से अधिक उदार है — जैसे बिना खर्च कॉइन के लिए 24 घंटे देना — वहाँ यह नीति लागू होती है। जहाँ कानून इस नीति से अधिक उदार है, वहाँ कानून प्रभावी होता है।

## 9. विफल, दोहरी या अनधिकृत खरीद

यदि आपने भुगतान किया लेकिन कॉइन कभी नहीं आए, एक ही पैकेज दो बार चार्ज हुआ, या आप किसी खरीद को नहीं पहचानते, तो तुरंत support@litxtech.com पर सहायता से संपर्क करें। हम स्टोर के साथ लेनदेन जाँचेंगे और यदि खरीद डिलीवर नहीं हुई तो कॉइन बहाल या रिफंड करेंगे।

यदि आपको लगता है कि किसी और ने आपकी अनुमति के बिना आपका खाता या भुगतान विधि इस्तेमाल की, तो अपना पासवर्ड बदलें, सभी डिवाइस से साइन आउट करें और हमसे संपर्क करें। यदि कॉइन अभी खर्च नहीं हुए हैं, तो हम आमतौर पर उन्हें रिफंड करके और खाता सुरक्षित करके मदद कर सकते हैं।

यदि आपके कार्ड से राशि कटी है और आपने पहले हमसे संपर्क करने के बजाय बैंक में चार्जबैक शुरू किया है, तो हम स्टोर और बैंक के साथ सहयोग करेंगे। ध्यान दें कि यदि किसी खाते ने ऐसे कॉइन खर्च किए जिनका बाद में चार्जबैक हुआ, तो Sigo खाते को निलंबित कर सकता है और कानून द्वारा अनुमत सीमा तक दूसरे उपयोगकर्ताओं को पहुँच चुके गिफ्ट या कॉल का मूल्य वसूल सकता है।

## 10. VIP सदस्यताएँ और अन्य उत्पाद

VIP एक आवर्ती सदस्यता है, कॉइन पैकेज नहीं। इसका बिल और नवीनीकरण App Store या Google Play करता है, और इसे उसी स्टोर से रद्द किया जाता है — ऐप या अपना खाता हटाकर कभी नहीं।

VIP सदस्यता के रिफंड अनुरोध स्टोर के नियमों और लागू उपभोक्ता कानून के अधीन हैं, और हमारे VIP पेज बताते हैं कि खरीद को कैसे रद्द, प्रबंधित और पुनर्स्थापित करें। यह रद्दीकरण और रिफंड नीति केवल कॉइन पर लागू होती है और सदस्यता से जुड़े आपके किसी अधिकार को नहीं बदलती।

## 11. खाता हटाना

अपना Sigo खाता हटाने से आपका वॉलेट, कॉइन और खरीद का इतिहास स्थायी रूप से हट जाता है। खाता हटने के बाद बिना खर्च किए गए कॉइन रिफंड नहीं हो सकते, क्योंकि सत्यापन के लिए बैलेंस अब मौजूद नहीं रहता।

यदि आप बिना खर्च किए गए कॉइन का रिफंड चाहते हैं, तो खाता हटाने से पहले उसका अनुरोध करें, जब कॉइन अभी आपके वॉलेट में हों।

## 12. धोखाधड़ी, दुरुपयोग और इस नीति में बदलाव

यदि Sigo को उचित रूप से लगता है कि कोई अनुरोध धोखाधड़ी या दुरुपयोग है — जैसे एक ही खरीद के लिए बार-बार रिफंड अनुरोध, नकली रसीदें, चार्जबैक का दुरुपयोग, कॉइन की पुनर्बिक्री, चोरी हुई भुगतान विधियों का उपयोग, या नाबालिग द्वारा या उसके लिए की गई खरीद — तो वह रिफंड अस्वीकार कर सकता है और उचित होने पर खाता निलंबित या बंद कर सकता है।

हम ऐप, स्टोर या कानून में बदलाव दिखाने के लिए इस नीति को अपडेट कर सकते हैं। इस पेज के ऊपर “अपडेट किया गया” की तारीख नवीनतम संशोधन दिखाती है, और आपकी खरीद के समय प्रभावी संस्करण ही उस खरीद पर लागू होता है। महत्वपूर्ण बदलाव लागू होने से पहले ऐप में या ईमेल से घोषित किए जाते हैं।

यह नीति इंग्लैंड और वेल्स के कानूनों के अधीन है, और आपके निवास स्थान पर उपलब्ध अनिवार्य सुरक्षाओं को प्रभावित नहीं करती।

खरीद या इस नीति से जुड़े सवाल support@litxtech.com पर आमंत्रित हैं। Sigo को LITXTECH LTD (कंपनी नं. 16745093, इंग्लैंड और वेल्स में पंजीकृत, 71-75 Shelton Street, Covent Garden, लंदन WC2H 9JQ, यूनाइटेड किंगडम) द्वारा प्रकाशित किया जाता है।

## रिफंड अनुरोध के चार चरण

1. **अपनी पंजीकृत ईमेल से हमें लिखें** — अपने Sigo खाते से जुड़े ईमेल पते से support@litxtech.com पर लिखें, या ऐप में सेटिंग्स → सहायता खोलें। किसी असंबंधित पते से किया गया अनुरोध सत्यापित नहीं किया जा सकता।
2. **स्टोर रसीद या ऑर्डर नंबर भेजें** — App Store या Google Play से मिली रसीद, या ऑर्डर नंबर, खरीद की तारीख, पैकेज का नाम और भुगतान में इस्तेमाल किया गया Apple ID या Google खाता शामिल करें।
3. **हमारे जवाब तक कॉइन खर्च न करें** — अनुरोध खुला रहने तक कॉइन को अछूता रखें। समीक्षा पूरी होने से पहले खरीद का कोई भी कॉइन खर्च होने पर खरीद रिफंड योग्य नहीं रहेगी।
4. **हमारा निर्णय और रिफंड प्राप्त करें** — हम 2 कार्यदिवसों में जवाब देते हैं। अनुरोध स्वीकृत होने पर हम उसी स्टोर के ज़रिए रिफंड शुरू करते हैं; पैसा आपके बैंक के अनुसार आमतौर पर 5–10 कार्यदिवसों में मूल भुगतान विधि पर लौट आता है।

> **यूरोपीय संघ और ब्रिटेन के ग्राहक.** यदि आप यूरोपीय संघ या यूनाइटेड किंगडम में उपभोक्ता हैं, तो डिजिटल सामग्री की खरीद से पीछे हटने के लिए आपके पास आमतौर पर 14 दिन होते हैं, सिवाय इसके कि आपकी पूर्व स्पष्ट सहमति और पीछे हटने के अधिकार के समाप्त होने की स्वीकृति के साथ आपूर्ति शुरू हो गई हो। हमारा 24 घंटों वाला बिना खर्च कॉइन नियम इन अधिकारों के अतिरिक्त चलता है और उन्हें कभी समाप्त नहीं करता।

## रिफंड के बारे में सवाल हैं?

हमारी सहायता टीम हर संदेश पढ़ती है और 2 कार्यदिवसों में जवाब देती है। अपने खाते से जुड़े ईमेल से हमें लिखें: support@litxtech.com

### क्या मैं उन कॉइन का रिफंड पा सकता हूँ जो पहले ही गिफ्ट के रूप में भेज चुका हूँ?

नहीं। गिफ्ट डिलीवर होते ही खर्च हो जाता है, और उसे वापस लेने से पाने वाले को नुकसान होगा। जिन खरीद का कोई भी कॉइन खर्च हो चुका है — गिफ्ट, कॉल या किसी अन्य सुविधा पर — वे रिफंड योग्य नहीं हैं।

### रिफंड का अनुरोध करने के लिए मेरे पास कितना समय है?

बिना खर्च किए गए खरीदे गए कॉइन खरीद की तारीख से 24 घंटों के भीतर रिफंड हो सकते हैं। 24 घंटों के बाद खरीद इस नीति के तहत रद्द या रिफंड नहीं हो सकती, लेकिन कॉइन आपके वॉलेट में रहते हैं और इस्तेमाल योग्य बने रहते हैं।

### बिना खर्च कॉइन का रिफंड कैसे माँगें?

अपने पंजीकृत पते से support@litxtech.com पर App Store या Google Play की रसीद या ऑर्डर नंबर, खरीद की तारीख और पैकेज के नाम के साथ ईमेल करें। हमारे जवाब तक, आमतौर पर 2 कार्यदिवसों में, कॉइन खर्च न करें।

### रिफंड मिलने पर बोनस कॉइन का क्या होता है?

बोनस, प्रोमोशनल और कैशबैक कॉइन नकद में रिफंड नहीं होते। किसी खरीद का रिफंड होने पर उसके लिए जोड़े गए बोनस कॉइन आपके वॉलेट से हटा दिए जाते हैं; यदि वे पहले ही खर्च हो चुके हैं, तो उनका मूल्य रिफंड में समायोजित किया जा सकता है।

### रिफंड में कितना समय लगता है?

स्वीकृत रिफंड हम 2 कार्यदिवसों के भीतर शुरू करते हैं। पैसा आपकी मूल भुगतान विधि पर आमतौर पर 5–10 कार्यदिवसों में लौट आता है, जो App Store, Google Play और आपके बैंक पर निर्भर करता है।

### 24 घंटों बाद भी मेरे कॉइन वॉलेट में हैं। क्या वे गायब हो जाएँगे?

नहीं। बिना खर्च किए गए खरीदे गए कॉइन जब तक आपका खाता सक्रिय है, आपके वॉलेट में रहते हैं और उनका पूरा मूल्य बना रहता है। बस उन्हें इस नीति के तहत नकद रिफंड में नहीं बदला जा सकता।$rp_hi$),
  ('id', 'Kebijakan Pembatalan & Pengembalian Dana', $rp_id$Kebijakan Pembatalan & Pengembalian Dana ini menjelaskan kapan pembelian Koin Sigo dapat dibatalkan dan dikembalikan, bagaimana aturan 24 jam berlaku untuk koin yang belum Anda pakai, dan mengapa pembelian yang salah satu koinnya sudah terpakai — untuk hadiah virtual ke pengguna lain, panggilan, atau fitur lain di aplikasi — tidak dapat dikembalikan. Kebijakan ini dibaca bersama Ketentuan Layanan kami.

**Versi singkat**

- Koin yang dibeli dan masih utuh di dompet Anda dapat dibatalkan dan dikembalikan dalam 24 jam sejak tanggal pembelian.
- Setelah ada koin dari suatu pembelian yang terpakai — hadiah virtual ke pengguna lain, panggilan suara atau video, bingkai, buka foto, atau fitur lain di aplikasi — pembelian itu tidak dapat dikembalikan.
- Pengembalian dana tidak pernah ditarik dari orang yang menerima hadiah Anda atau dari pengguna yang berpenghasilan dari panggilan. Itulah sebabnya koin yang sudah terpakai bersifat final.
- Jika Anda tidak meminta pengembalian dana, koin yang dibeli dan belum terpakai tetap berada di dompet Sigo Anda dan tetap bisa Anda gunakan.
- Koin promosi, bonus, dan cashback tidak memiliki nilai uang dan tidak pernah dibayarkan secara tunai.
- Pengembalian dana selalu dikembalikan ke metode pembayaran semula melalui App Store atau Google Play, tidak pernah ke kartu atau akun lain.

## 1. Ruang lingkup kebijakan ini

Kebijakan ini berlaku untuk koin virtual yang dibeli di dalam aplikasi seluler Sigo untuk iOS (App Store) dan Android (Google Play), serta koin promosi atau bonus yang dikreditkan bersama pembelian tersebut. Kebijakan ini tidak mencakup langganan VIP atau produk toko lainnya, yang dibahas terpisah di bagian 10.

Dalam kebijakan ini, “koin yang dibeli” adalah koin yang Anda bayar; “koin bonus” adalah koin yang ditambahkan Sigo sebagai promosi, bonus paket, atau cashback; “koin terpakai” adalah koin yang telah dipotong dari dompet Anda untuk suatu fitur, hadiah, panggilan, atau item lain. Koin Sigo adalah kredit virtual prabayar tanpa nilai uang: tidak dapat dialihkan ke orang lain dan tidak dapat diuangkan.

## 2. Aturan 24 jam untuk koin yang belum terpakai

Jika Anda telah membeli koin dan tidak satu pun koin dari pembelian itu terpakai, Anda dapat membatalkan pembelian dan meminta pengembalian dana dalam 24 jam sejak tanggal pembelian, dihitung dari saat toko mengonfirmasi pembayaran ke akun Anda.

Aturannya sengaja dibuat sederhana: koin harus masih berada di dompet Anda, utuh dan belum disentuh. Bila syarat dalam kebijakan ini terpenuhi, kami memulai pengembalian dana ke metode pembayaran semula, pembelian dibatalkan, dan koin yang tercakup pengembalian dana dihapus dari dompet Anda bersama koin bonus yang dikreditkan untuk pembelian itu.

Setelah jendela 24 jam lewat, koin yang dibeli tidak dapat lagi dibatalkan dan dikembalikan berdasarkan kebijakan ini. Koin tersebut tidak hilang: tetap berada di dompet Anda selama akun Anda aktif.

## 3. Kapan pembelian tidak dapat dikembalikan

Begitu sebagian saldo koin Anda terpakai, pembelian menjadi final dan tidak dapat dikembalikan. Ini berlaku baik koin dibeli beberapa menit lalu maupun berminggu-minggu lalu, dan baik satu koin maupun seluruh paket yang digunakan.

Alasannya bukan hal teknis. Koin yang terpakai sudah memberikan nilai kepada orang lain. Saat Anda mengirim hadiah virtual, penerimanya melihat hadiah nyata dari Anda; nilai yang dikreditkan kepadanya, atau kepada kreator dalam panggilan, juga nyata bagi mereka. Jika Sigo kemudian membatalkan pembelian, pihak ketiga yang tidak bersalah — penerima hadiah atau pengguna yang berpenghasilan dari panggilan itu — akan dirugikan atau dihukum secara tidak adil karena keputusan yang tidak melibatkan mereka. Karena itu aturannya ketat: jangan pakai apa pun dari pembelian jika Anda mungkin menginginkan pengembalian dana.

**Pemakaian yang membuat pembelian tidak dapat dikembalikan, antara lain:**

- hadiah virtual yang dikirim ke pengguna lain di chat, saat panggilan, atau di postingan;
- panggilan suara dan video, di mana koin ditagihkan per menit waktu terhubung;
- bingkai avatar, buka foto pribadi, boost profil, dan item lain yang berharga koin;
- fitur, hadiah, atau tambahan lain yang memotong koin dari dompet Anda.

## 4. Jika Anda tidak meminta pengembalian dana

Permintaan pengembalian dana bersifat opsional. Jika Anda tidak memintanya, saldo Anda tidak berubah: koin yang dibeli dan belum terpakai tetap di dompet Sigo Anda, nilainya tetap penuh, dan dapat digunakan kapan saja untuk fitur yang dicakupnya.

Koin yang dibeli tidak kedaluwarsa selama akun Anda dalam kondisi baik. Koin bonus dapat kedaluwarsa atau ditarik sesuai ketentuan promosi, jadi sebaiknya gunakan dalam periode yang ditunjukkan saat dikreditkan.

Anda dapat memeriksa saldo saat ini dan riwayat pembelian, pemakaian, hadiah, dan pengembalian dana di bagian dompet aplikasi. Jika ragu berapa koin yang tersisa dari pembelian tertentu, hubungi dukungan sebelum memakai apa pun.

## 5. Koin bonus, promosi, dan cashback

Koin promosi, bonus paket, dan cashback adalah hadiah dari Sigo, bukan pembelian. Koin tersebut tidak memiliki nilai uang, tidak pernah dikembalikan secara tunai, dan tidak dialihkan ke akun lain.

Saat pembelian yang menghasilkan koin bonus dikembalikan, koin bonus yang dikreditkan untuknya dihapus bersama koin yang dikembalikan. Jika sebagian koin bonus sudah terpakai, Sigo dapat memperhitungkan nilainya terhadap jumlah yang dapat dikembalikan, atau menolak pengembalian dana bila ketentuan promosi menyatakan demikian, selalu dalam batas hukum yang berlaku.

Bonus juga dapat ditarik kembali jika pembayaran dibalik, diajukan chargeback, atau promosi disalahgunakan.

## 6. Cara meminta pembatalan atau pengembalian dana

Pengembalian dana ditangani oleh tim dukungan kecil dan setiap permintaan ditinjau oleh manusia. Ikuti langkah berikut agar permintaan Anda diproses tanpa penundaan.

## 7. Pemrosesan oleh toko dan waktu

Semua pembayaran koin diproses oleh Apple atau Google, bukan langsung oleh Sigo. Karena itu setiap pengembalian dana juga melewati toko yang memproses pembayaran: Apple untuk pembelian iOS dan Google untuk pembelian Android. Sigo tidak dapat mengirim pengembalian dana ke kartu, rekening bank, atau dompet yang berbeda.

Kami memulai pengembalian dana yang disetujui dalam 2 hari kerja setelah memastikan koin belum terpakai. Waktu hingga uang muncul di mutasi rekening tergantung pada toko dan bank Anda, biasanya 5–10 hari kerja; beberapa metode pembayaran memerlukan waktu lebih lama.

Jika toko mengharuskan Anda mengajukan permintaan sendiri — misalnya melalui “Laporkan Masalah” di situs Apple atau riwayat pesanan Google Play — kami akan memberi tahu tepatnya di mana harus mengeklik. Anda juga dapat menghubungi toko sendiri kapan saja; jika toko menyetujui pengembalian dana, koin yang tercakup akan dihapus dari dompet Anda.

Pengembalian dana biasanya dikembalikan dalam mata uang yang sama dan sebesar jumlah yang ditagihkan, termasuk pajak. Selisih kurs yang dikenakan bank Anda di luar kendali Sigo.

## 8. Hak hukum Anda

Tidak ada dalam kebijakan ini yang membatasi atau menghapus hak apa pun yang Anda miliki berdasarkan hukum perlindungan konsumen yang wajib di negara tempat Anda tinggal. Aturan 24 jam adalah komitmen tambahan yang bersifat sukarela dari Sigo; aturan ini tidak menggantikan atau mengurangi hak hukum Anda.

Jika hukum yang wajib memberi Anda hak untuk membatalkan pembelian digital, hak itu tetap tersedia sesuai syarat dan tenggat yang ditetapkan hukum tersebut. Jika kebijakan ini lebih menguntungkan daripada hukum — misalnya dengan memberi 24 jam untuk koin yang belum terpakai — kebijakan inilah yang berlaku. Jika hukum lebih menguntungkan daripada kebijakan ini, hukum yang berlaku.

## 9. Pembelian gagal, ganda, atau tanpa izin

Jika Anda sudah membayar tetapi koin tidak pernah masuk, paket yang sama ditagihkan dua kali, atau Anda tidak mengenali suatu pembelian, segera hubungi dukungan di support@litxtech.com. Kami akan memeriksa transaksi bersama toko dan, jika pembelian tidak terkirim, memulihkan atau mengembalikan koin tersebut.

Jika Anda menduga orang lain menggunakan akun atau metode pembayaran Anda tanpa izin, ganti kata sandi, keluar dari semua perangkat, dan hubungi kami. Jika koin belum terpakai, kami biasanya dapat membantu dengan mengembalikan dana dan mengamankan akun.

Jika kartu Anda ditagihkan dan Anda mengajukan chargeback ke bank tanpa menghubungi kami terlebih dahulu, kami akan bekerja sama dengan toko dan bank. Perhatikan bahwa setelah suatu akun memakai koin yang kemudian di-chargeback, Sigo dapat menangguhkan akun dan memulihkan nilai hadiah atau panggilan yang telah diberikan kepada pengguna lain, sepanjang diizinkan oleh hukum.

## 10. Langganan VIP dan produk lain

VIP adalah langganan berulang, bukan paket koin. Tagihan dan perpanjangannya dilakukan oleh App Store atau Google Play, dan pembatalannya melalui toko yang sama — tidak pernah dengan menghapus aplikasi atau akun Anda.

Permintaan pengembalian dana untuk langganan VIP diatur oleh aturan toko dan hukum perlindungan konsumen yang berlaku, dan halaman VIP kami menjelaskan cara membatalkan, mengelola, dan memulihkan pembelian. Kebijakan Pembatalan & Pengembalian Dana ini hanya berlaku untuk koin dan tidak mengubah hak Anda terkait langganan.

## 11. Penghapusan akun

Menghapus akun Sigo Anda akan menghapus dompet, koin, dan riwayat pembelian secara permanen. Koin yang belum terpakai tidak dapat dikembalikan setelah akun dihapus, karena saldonya sudah tidak ada untuk diverifikasi.

Jika Anda ingin pengembalian dana untuk koin yang belum terpakai, ajukan sebelum menghapus akun Anda, selagi koin masih berada di dompet.

## 12. Penipuan, penyalahgunaan, dan perubahan kebijakan ini

Sigo dapat menolak pengembalian dana dan, bila perlu, menangguhkan atau menutup akun jika secara wajar meyakini suatu permintaan bersifat menipu atau menyalahgunakan — misalnya permintaan berulang untuk pembelian yang sama, struk palsu, penyalahgunaan chargeback, penjualan kembali koin, penggunaan metode pembayaran curian, atau pembelian oleh atau untuk anak di bawah umur.

Kami dapat memperbarui kebijakan ini untuk mencerminkan perubahan pada aplikasi, toko, atau hukum. Tanggal “Diperbarui” di atas halaman ini menunjukkan revisi terbaru, dan versi yang berlaku saat Anda membeli adalah versi yang berlaku untuk pembelian tersebut. Perubahan penting diumumkan di aplikasi atau melalui email sebelum berlaku.

Kebijakan ini diatur oleh hukum Inggris dan Wales, tanpa memengaruhi perlindungan wajib yang berlaku bagi Anda di tempat tinggal Anda.

Pertanyaan tentang pembelian atau kebijakan ini dapat dikirim ke support@litxtech.com. Sigo diterbitkan oleh LITXTECH LTD, nomor perusahaan 16745093, terdaftar di Inggris dan Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Inggris Raya.

## Empat langkah meminta pengembalian dana

1. **Hubungi kami dari email terdaftar Anda** — Tulis ke support@litxtech.com dari alamat email yang tertaut ke akun Sigo Anda, atau buka Pengaturan → Bantuan di aplikasi. Permintaan dari alamat yang tidak terkait tidak dapat diverifikasi.
2. **Kirim struk toko atau nomor pesanan** — Sertakan struk yang Anda terima dari App Store atau Google Play, atau nomor pesanan, tanggal pembelian, nama paket, dan Apple ID atau akun Google yang digunakan untuk pembayaran.
3. **Jangan pakai koin sampai kami membalas** — Biarkan koin tidak tersentuh selama permintaan terbuka. Jika ada koin dari pembelian terpakai sebelum peninjauan selesai, pembelian menjadi tidak dapat dikembalikan.
4. **Terima keputusan dan pengembalian dana** — Kami membalas dalam 2 hari kerja. Jika disetujui, kami memulai pengembalian dana melalui toko yang sama; uang kembali ke metode pembayaran semula, biasanya dalam 5–10 hari kerja tergantung bank Anda.

> **Pelanggan UE dan Inggris.** Jika Anda konsumen di Uni Eropa atau Inggris Raya, Anda biasanya memiliki 14 hari untuk membatalkan pembelian konten digital, kecuali penyediaan telah dimulai dengan persetujuan tegas Anda sebelumnya dan pengakuan bahwa hak membatalkan Anda hilang. Aturan 24 jam kami untuk koin yang belum terpakai berlaku di samping hak-hak tersebut dan tidak pernah menghapusnya.

## Ada pertanyaan tentang pengembalian dana?

Tim dukungan kami membaca setiap pesan dan membalas dalam 2 hari kerja. Tulis kepada kami dari email yang tertaut ke akun Anda: support@litxtech.com

### Dapatkah saya mendapat pengembalian dana untuk koin yang sudah saya kirim sebagai hadiah?

Tidak. Hadiah terpakai saat dikirim, dan penerimanya akan dirugikan jika ditarik kembali. Pembelian yang sudah ada koin terpakai — untuk hadiah, panggilan, atau fitur lain — tidak dapat dikembalikan.

### Berapa lama saya bisa meminta pengembalian dana?

Koin yang dibeli dan belum terpakai dapat dikembalikan dalam 24 jam sejak tanggal pembelian. Setelah 24 jam, pembelian tidak dapat lagi dibatalkan atau dikembalikan berdasarkan kebijakan ini, tetapi koin tetap di dompet Anda dan tetap dapat digunakan.

### Bagaimana cara meminta pengembalian dana untuk koin yang belum terpakai?

Kirim email ke support@litxtech.com dari alamat terdaftar Anda dengan struk atau nomor pesanan App Store atau Google Play, tanggal pembelian, dan nama paket. Jangan pakai koin sampai kami membalas, biasanya dalam 2 hari kerja.

### Apa yang terjadi pada koin bonus jika saya mendapat pengembalian dana?

Koin bonus, promosi, dan cashback tidak dikembalikan secara tunai. Saat pembelian dikembalikan, koin bonus yang dikreditkan untuknya dihapus dari dompet Anda; jika sudah terpakai, nilainya dapat diperhitungkan terhadap pengembalian dana.

### Berapa lama pengembalian dana diproses?

Kami memulai pengembalian dana yang disetujui dalam 2 hari kerja. Uang kembali ke metode pembayaran semula, biasanya dalam 5–10 hari kerja, tergantung App Store, Google Play, dan bank Anda.

### Koin saya masih di dompet setelah 24 jam. Apakah akan hilang?

Tidak. Koin yang dibeli dan belum terpakai tetap di dompet Anda selama akun aktif dan nilainya tetap penuh. Koin tersebut hanya tidak lagi dapat ditukar dengan pengembalian dana tunai berdasarkan kebijakan ini.$rp_id$),
  ('th', 'นโยบายการยกเลิกและคืนเงิน', $rp_th$นโยบายการยกเลิกและคืนเงินนี้อธิบายว่าเมื่อใดการซื้อ Sigo Coin จึงจะยกเลิกและขอคืนเงินได้ กฎ 24 ชั่วโมงสำหรับเหรียญที่คุณยังไม่ได้ใช้ทำงานอย่างไร และทำไมการซื้อที่เหรียญบางส่วนถูกใช้ไปแล้ว — สำหรับของขวัญเสมือนที่ส่งให้ผู้ใช้อื่น การโทร หรือฟีเจอร์อื่นในแอป — จึงไม่สามารถขอคืนเงินได้ นโยบายนี้ควรอ่านคู่กับข้อกำหนดการให้บริการของเรา

**ฉบับย่อ**

- เหรียญที่ซื้อแล้วและยังอยู่ครบในกระเป๋าเงินของคุณสามารถยกเลิกและขอคืนเงินได้ภายใน 24 ชั่วโมงนับจากวันที่ซื้อ
- เมื่อเหรียญจากการซื้อใดถูกใช้ไปแม้เพียงเหรียญเดียว — ของขวัญเสมือนให้ผู้ใช้อื่น การโทรด้วยเสียงหรือวิดีโอ กรอบรูป ปลดล็อกภาพส่วนตัว หรือฟีเจอร์อื่นในแอป — การซื้อนั้นจะไม่สามารถขอคืนเงินได้
- การคืนเงินจะไม่ถูกเรียกคืนจากผู้ที่ได้รับของขวัญของคุณ หรือจากผู้ใช้ที่มีรายได้จากการโทร นั่นคือเหตุผลที่เหรียญที่ใช้ไปแล้วถือเป็นที่สิ้นสุด
- หากคุณไม่ขอคืนเงิน เหรียญที่ซื้อแล้วและยังไม่ได้ใช้จะยังคงอยู่ในกระเป๋าเงิน Sigo ของคุณและใช้งานได้ตามปกติ
- เหรียญโปรโมชัน โบนัส และเงินคืนไม่มีมูลค่าเป็นเงิน และไม่มีการจ่ายเป็นเงินสด
- การคืนเงินจะกลับไปยังวิธีการชำระเงินเดิมผ่าน App Store หรือ Google Play เท่านั้น ไม่คืนไปยังบัตรหรือบัญชีอื่น

## 1. ขอบเขตนโยบายนี้

นโยบายนี้ใช้กับเหรียญเสมือนที่ซื้อภายในแอป Sigo บน iOS (App Store) และ Android (Google Play) รวมถึงเหรียญโปรโมชันหรือโบนัสที่เครดิต همراهการซื้อนั้น นโยบายนี้ไม่ครอบคลุมการสมัครสมาชิก VIP หรือผลิตภัณฑ์อื่นในสโตร์ ซึ่งกล่าวถึงแยกต่างหากในข้อ 10

ในนโยบายนี้ “เหรียญที่ซื้อ” หมายถึงเหรียญที่คุณจ่ายเงินซื้อ “เหรียญโบนัส” หมายถึงเหรียญที่ Sigo เพิ่มให้ในฐานะโปรโมชัน โบนัสแพ็กเกจ หรือเงินคืน “เหรียญที่ใช้ไป” หมายถึงเหรียญที่ถูกหักออกจากกระเป๋าเงินของคุณสำหรับฟีเจอร์ ของขวัญ การโทร หรือรายการอื่น Sigo Coin เป็นเครดิตเสมือนแบบชำระล่วงหน้าที่ไม่มีมูลค่าเป็นเงิน: ไม่สามารถโอนให้ผู้อื่นและไม่สามารถแลกเป็นเงินสดได้

## 2. กฎ 24 ชั่วโมงสำหรับเหรียญที่ยังไม่ได้ใช้

หากคุณซื้อเหรียญและไม่มีเหรียญใดจากการซื้อนั้นถูกใช้ไปเลย คุณสามารถยกเลิกการซื้อและขอคืนเงินได้ภายใน 24 ชั่วโมงนับจากวันที่ซื้อ โดยนับจากเวลาที่สโตร์ยืนยันการชำระเงินเข้าบัญชีของคุณ

กฎนี้ตั้งใจให้เรียบง่าย: เหรียญต้องยังอยู่ในกระเป๋าเงินของคุณครบถ้วนและยังไม่ถูกแตะต้อง เมื่อเป็นไปตามเงื่อนไขในนโยบายนี้ เราจะเริ่มการคืนเงินไปยังวิธีการชำระเงินเดิม การซื้อจะถูกยกเลิก และเหรียญที่อยู่ในขอบเขตการคืนเงินจะถูกลบออกจากกระเป๋าเงินของคุณพร้อมกับเหรียญโบนัสที่เครดิตจากการซื้อนั้น

เมื่อพ้นช่วง 24 ชั่วโมง เหรียญที่ซื้อจะไม่สามารถยกเลิกและขอคืนเงินตามนโยบายนี้ได้อีกต่อไป แต่เหรียญจะไม่หายไป: ยังคงอยู่ในกระเป๋าเงินของคุณตราบใดที่บัญชีของคุณยังใช้งานได้

## 3. เมื่อใดการซื้อจึงขอคืนเงินไม่ได้

เมื่อยอดเหรียญของคุณถูกใช้ไปบางส่วน การซื้อถือเป็นที่สิ้นสุดและขอคืนเงินไม่ได้ ทั้งนี้ใช้ได้ไม่ว่าจะซื้อไม่กี่นาทีหรือหลายสัปดาห์ก่อน และไม่ว่าจะใช้ไปแค่เหรียญเดียวหรือทั้งแพ็กเกจ

เหตุผลไม่ใช่เรื่องทางเทคนิค แต่เป็นเพราะเหรียญที่ใช้ไปได้มอบคุณค่าให้ผู้อื่นแล้ว เมื่อคุณส่งของขวัญเสมือน ผู้รับจะเห็นของขวัญจริงจากคุณ มูลค่าที่เครดิตให้ผู้รับ หรือให้ครีเอเตอร์ระหว่างการโทร ก็เป็นของจริงสำหรับพวกเขาเช่นกัน หาก Sigo ยกเลิกการซื้อภายหลัง บุคคลที่สามที่ไม่ได้ทำผิด — ผู้รับของขวัญหรือผู้ใช้ที่มีรายได้จากการโทรนั้น — จะได้รับความเสียหายหรือถูกลงโทษอย่างไม่เป็นธรรมจากการตัดสินใจที่พวกเขาไม่มีส่วนเกี่ยวข้อง ดังนั้นกฎจึงเข้มงวด: อย่าใช้เหรียญใด ๆ จากการซื้อหากคุณอาจต้องการขอคืนเงิน

**การใช้จ่ายที่ทำให้การซื้อขอคืนเงินไม่ได้ ได้แก่:**

- ของขวัญเสมือนที่ส่งให้ผู้ใช้อื่นในแชต ระหว่างการโทร หรือบนโพสต์
- การโทรด้วยเสียงและวิดีโอ ซึ่งเหรียญจะถูกคิดต่อนาทีที่เชื่อมต่ออยู่
- กรอบอวตาร ปลดล็อกภาพส่วนตัว บูสต์โปรไฟล์ และรายการอื่นที่มีราคาเป็นเหรียญ
- ฟีเจอร์ รางวัล หรือส่วนเสริมอื่นใดที่หักเหรียญออกจากกระเป๋าเงินของคุณ

## 4. หากคุณไม่ขอคืนเงิน

การขอคืนเงินเป็นทางเลือก หากคุณไม่ขอ ยอดเงินของคุณจะไม่เปลี่ยนแปลง: เหรียญที่ซื้อและยังไม่ได้ใช้จะยังอยู่ในกระเป๋าเงิน Sigo ของคุณ มูลค่ายังเต็มจำนวน และใช้ได้ทุกเมื่อสำหรับฟีเจอร์ที่ครอบคลุม

เหรียญที่ซื้อจะไม่หมดอายุตราบใดที่บัญชีของคุณอยู่ในสภาพปกติ เหรียญโบนัสอาจหมดอายุหรือถูกเรียกคืนตามเงื่อนไขโปรโมชัน จึงควรใช้ภายในระยะเวลาที่ระบุไว้ขณะเครดิต

คุณสามารถตรวจสอบยอดคงเหลือและประวัติการซื้อ การใช้จ่าย ของขวัญ และการคืนเงินได้ในส่วนกระเป๋าเงินของแอป หากไม่แน่ใจว่าเหลือเหรียญจากการซื้อใดเท่าใด โปรดติดต่อฝ่ายสนับสนุนก่อนใช้เหรียญใด ๆ

## 5. เหรียญโบนัส โปรโมชัน และเงินคืน

เหรียญโปรโมชัน โบนัสแพ็กเกจ และเงินคืนเป็นของขวัญจาก Sigo ไม่ใช่การซื้อ เหรียญเหล่านี้ไม่มีมูลค่าเป็นเงิน ไม่มีการคืนเป็นเงินสด และไม่ถูกโอนไปยังบัญชีอื่น

เมื่อการซื้อที่ให้เหรียญโบนัสถูกคืนเงิน เหรียญโบนัสที่เครดิตจากการซื้อนั้นจะถูกลบออกพร้อมกับเหรียญที่ถูกคืน หากเหรียญโบนัสบางส่วนถูกใช้ไปแล้ว Sigo อาจหักมูลค่าส่วนนั้นจากจำนวนที่คืนได้ หรือปฏิเสธการคืนเงินหากเงื่อนไขโปรโมชันกำหนดไว้ โดยอยู่ภายในขอบเขตของกฎหมายที่ใช้บังคับเสมอ

โบนัสอาจถูกเรียกคืนได้เช่นกันหากการชำระเงินถูกย้อนกลับ มีการเรียกเก็บเงินคืน (chargeback) หรือมีการใช้โปรโมชันในทางที่ผิด

## 6. วิธีขอยกเลิกหรือขอคืนเงิน

การคืนเงินดูแลโดยทีมสนับสนุนขนาดเล็ก และทุกคำขอจะได้รับการตรวจสอบโดยเจ้าหน้าที่ โปรดปฏิบัติตามขั้นตอนต่อไปนี้เพื่อให้คำขอของคุณได้รับการดำเนินการโดยไม่ล่าช้า

## 7. การดำเนินการโดยสโตร์และระยะเวลา

การชำระเงินค่าเหรียญทั้งหมดดำเนินการโดย Apple หรือ Google ไม่ใช่โดย Sigo โดยตรง ดังนั้นการคืนเงินทุกครั้งจึงต้องผ่านสโตร์ที่ดำเนินการชำระเงิน: Apple สำหรับการซื้อบน iOS และ Google สำหรับการซื้อบน Android Sigo ไม่สามารถส่งเงินคืนไปยังบัตร บัญชีธนาคาร หรือกระเป๋าเงินอื่นได้

เราจะเริ่มการคืนเงินที่ได้รับอนุมัติภายใน 2 วันทำการหลังจากยืนยันว่าเหรียญยังไม่ได้ถูกใช้ ระยะเวลาที่เงินจะปรากฏในรายการเดินบัญชีขึ้นอยู่กับสโตร์และธนาคารของคุณ โดยทั่วไปใช้เวลา 5–10 วันทำการ และบางวิธีการชำระเงินอาจใช้เวลานานกว่านั้น

หากสโตร์กำหนดให้คุณยื่นคำขอเอง — เช่น ผ่าน “รายงานปัญหา” บนเว็บไซต์ Apple หรือประวัติคำสั่งซื้อของ Google Play — เราจะบอกคุณอย่างชัดเจนว่าต้องคลิกที่ใด คุณยังสามารถติดต่อสโตร์ด้วยตนเองได้ทุกเมื่อ หากสโตร์อนุมัติการคืนเงิน เหรียญที่อยู่ในขอบเขตจะถูกลบออกจากกระเป๋าเงินของคุณ

โดยปกติการคืนเงินจะคืนเป็นสกุลเงินเดิมและจำนวนที่ถูกเรียกเก็บรวมภาษีแล้ว ความแตกต่างของอัตราแลกเปลี่ยนที่ธนาคารของคุณเรียกเก็บอยู่นอกเหนือการควบคุมของ Sigo

## 8. สิทธิ์ตามกฎหมายของคุณ

ไม่มีข้อใดในนโยบายนี้ที่จำกัดหรือลบสิทธิ์ใด ๆ ที่คุณมีตามกฎหมายคุ้มครองผู้บริโภคภาคบังคับของประเทศที่คุณอาศัยอยู่ กฎ 24 ชั่วโมงคือคำมั่นเพิ่มเติมโดยสมัครใจของ Sigo และไม่แทนที่หรือลดทอนสิทธิ์ตามกฎหมายของคุณ

หากกฎหมายภาคบังคับให้สิทธิ์คุณในการยกเลิกการซื้อดิจิทัล สิทธิ์นั้นยังคงมีอยู่ตามเงื่อนไขและกำหนดเวลาที่กฎหมายนั้นกำหนด หากนโยบายนี้เอื้อประโยชน์กว่ากฎหมาย — เช่นให้เวลา 24 ชั่วโมงสำหรับเหรียญที่ยังไม่ได้ใช้ — นโยบายนี้จะใช้บังคับ หากกฎหมายเอื้อประโยชน์กว่านโยบายนี้ กฎหมายจะใช้บังคับ

## 9. การซื้อที่ล้มเหลว ซ้ำซ้อน หรือไม่ได้รับอนุญาต

หากคุณชำระเงินแล้วแต่เหรียญไม่เข้าบัญชี แพ็กเกจเดียวกันถูกเรียกเก็บซ้ำ หรือคุณไม่รู้จักการซื้อบางรายการ โปรดติดต่อฝ่ายสนับสนุนที่ support@litxtech.com ทันที เราจะตรวจสอบธุรกรรมร่วมกับสโตร์ และหากการซื้อไม่ถูกส่งมอบ เราจะคืนหรือคืนเงินเหรียญนั้น

หากคุณสงสัยว่ามีผู้อื่นใช้บัญชีหรือวิธีการชำระเงินของคุณโดยไม่ได้รับอนุญาต ให้เปลี่ยนรหัสผ่าน ออกจากระบบทุกอุปกรณ์ และติดต่อเรา หากเหรียญยังไม่ได้ถูกใช้ โดยปกติเราสามารถช่วยคืนเงินและรักษาความปลอดภัยบัญชีได้

หากบัตรของคุณถูกเรียกเก็บเงินและคุณเรียกเก็บเงินคืนผ่านธนาคารโดยไม่ติดต่อเราก่อน เราจะให้ความร่วมมือกับสโตร์และธนาคาร โปรดทราบว่าหากบัญชีใดใช้เหรียญที่ถูกเรียกเก็บเงินคืนภายหลัง Sigo อาจระงับบัญชีและเรียกคืนมูลค่าของขวัญหรือการโทรที่มอบให้ผู้ใช้อื่นไปแล้ว ตามที่กฎหมายอนุญาต

## 10. การสมัครสมาชิก VIP และผลิตภัณฑ์อื่น

VIP เป็นการสมัครสมาชิกแบบต่ออายุ ไม่ใช่แพ็กเกจเหรียญ การเรียกเก็บเงินและการต่ออายุดำเนินการโดย App Store หรือ Google Play และการยกเลิกทำผ่านสโตร์เดียวกัน — ไม่ใช่การลบแอปหรือบัญชีของคุณ

คำขอคืนเงินสำหรับการสมัครสมาชิก VIP อยู่ภายใต้กฎของสโตร์และกฎหมายคุ้มครองผู้บริโภคที่ใช้บังคับ และหน้า VIP ของเราอธิบายวิธียกเลิก จัดการ และกู้คืนการซื้อ นโยบายการยกเลิกและคืนเงินนี้ใช้เฉพาะกับเหรียญเท่านั้น และไม่เปลี่ยนแปลงสิทธิ์ของคุณเกี่ยวกับการสมัครสมาชิก

## 11. การลบบัญชี

การลบบัญชี Sigo ของคุณจะลบกระเป๋าเงิน เหรียญ และประวัติการซื้ออย่างถาวร เหรียญที่ยังไม่ได้ใช้จะไม่สามารถขอคืนเงินได้หลังลบบัญชี เพราะยอดเงินที่ใช้ตรวจสอบไม่มีอยู่แล้ว

หากคุณต้องการขอคืนเงินสำหรับเหรียญที่ยังไม่ได้ใช้ โปรดยื่นคำขอก่อนลบบัญชี ขณะที่เหรียญยังอยู่ในกระเป๋าเงิน

## 12. การฉ้อโกง การใช้ในทางที่ผิด และการเปลี่ยนแปลงนโยบายนี้

Sigo อาจปฏิเสธการคืนเงิน และหากจำเป็นระงับหรือปิดบัญชี หากเชื่อโดยสมเหตุสมผลว่าคำขอเป็นการฉ้อโกงหรือใช้ในทางที่ผิด — เช่น คำขอซ้ำสำหรับการซื้อเดียวกัน ใบเสร็จปลอม การใช้ chargeback ในทางที่ผิด การขายเหรียญต่อ การใช้วิธีการชำระเงินที่ถูกขโมย หรือการซื้อโดยหรือเพื่อผู้เยาว์

เราอาจปรับปรุงนโยบายนี้เพื่อสะท้อนการเปลี่ยนแปลงของแอป สโตร์ หรือกฎหมาย วันที่ “อัปเดต” ด้านบนหน้าเว็บนี้แสดงการแก้ไขล่าสุด และฉบับที่มีผลในขณะที่คุณซื้อคือฉบับที่ใช้กับการซื้อนั้น การเปลี่ยนแปลงที่สำคัญจะประกาศในแอปหรือทางอีเมลก่อนมีผล

นโยบายนี้อยู่ภายใต้กฎหมายของอังกฤษและเวลส์ โดยไม่กระทบต่อการคุ้มครองภาคบังคับที่ใช้กับคุณ ณ ที่พำนักของคุณ

คำถามเกี่ยวกับการซื้อหรือนโยบายนี้สามารถส่งมาที่ support@litxtech.com Sigo เผยแพร่โดย LITXTECH LTD หมายเลขบริษัท 16745093 จดทะเบียนในอังกฤษและเวลส์ 71-75 Shelton Street, Covent Garden, London WC2H 9JQ สหราชอาณาจักร

## สี่ขั้นตอนในการขอคืนเงิน

1. **ติดต่อเราจากอีเมลที่ลงทะเบียนไว้** — เขียนถึง support@litxtech.com จากที่อยู่อีเมลที่ผูกกับบัญชี Sigo ของคุณ หรือเปิด การตั้งค่า → ความช่วยเหลือ ในแอป คำขอจากที่อยู่ที่ไม่เกี่ยวข้องจะไม่สามารถตรวจสอบได้
2. **ส่งใบเสร็จจากสโตร์หรือหมายเลขคำสั่งซื้อ** — แนบใบเสร็จที่คุณได้รับจาก App Store หรือ Google Play หรือหมายเลขคำสั่งซื้อ วันที่ซื้อ ชื่อแพ็กเกจ และ Apple ID หรือบัญชี Google ที่ใช้ชำระเงิน
3. **อย่าใช้เหรียญจนกว่าเราจะตอบกลับ** — ปล่อยให้เหรียญไม่ถูกแตะต้องระหว่างที่คำขออยู่ระหว่างการพิจารณา หากเหรียญจากการซื้อถูกใช้ก่อนการตรวจสอบเสร็จสิ้น การซื้อจะกลายเป็นขอคืนเงินไม่ได้
4. **รับคำตัดสินและการคืนเงิน** — เราตอบกลับภายใน 2 วันทำการ หากได้รับอนุมัติ เราจะเริ่มการคืนเงินผ่านสโตร์เดียวกัน เงินจะกลับไปยังวิธีการชำระเงินเดิม ปกติภายใน 5–10 วันทำการขึ้นอยู่กับธนาคารของคุณ

> **ลูกค้าในสหภาพยุโรปและสหราชอาณาจักร.** หากคุณเป็นผู้บริโภคในสหภาพยุโรปหรือสหราชอาณาจักร โดยปกติคุณมีเวลา 14 วันในการยกเลิกการซื้อเนื้อหาดิจิทัล เว้นแต่การให้บริการได้เริ่มต้นขึ้นแล้วโดยมีความยินยอมอย่างชัดแจ้งล่วงหน้าจากคุณและมีการรับทราบว่าสิทธิ์ในการยกเลิกของคุณสิ้นสุดลง กฎ 24 ชั่วโมงของเราสำหรับเหรียญที่ยังไม่ได้ใช้ใช้บังคับเพิ่มเติมจากสิทธิ์เหล่านั้นและไม่เคยลบสิทธิ์ดังกล่าว

## มีคำถามเกี่ยวกับการคืนเงินหรือไม่?

ทีมสนับสนุนของเราอ่านทุกข้อความและตอบกลับภายใน 2 วันทำการ เขียนถึงเราจากอีเมลที่ผูกกับบัญชีของคุณ: support@litxtech.com

### ฉันขอคืนเงินสำหรับเหรียญที่ส่งเป็นของขวัญไปแล้วได้หรือไม่?

ไม่ได้ ของขวัญถือว่าใช้ไปเมื่อส่งมอบ และผู้รับจะได้รับความเสียหายหากถูกเรียกคืน การซื้อที่มีเหรียญถูกใช้ไปแล้ว — สำหรับของขวัญ การโทร หรือฟีเจอร์อื่น — ไม่สามารถขอคืนเงินได้

### ฉันมีเวลาขอคืนเงินนานเท่าใด?

เหรียญที่ซื้อและยังไม่ได้ใช้สามารถขอคืนเงินได้ภายใน 24 ชั่วโมงนับจากวันที่ซื้อ หลังจาก 24 ชั่วโมง การซื้อจะไม่สามารถยกเลิกหรือขอคืนเงินตามนโยบายนี้ได้อีก แต่เหรียญยังอยู่ในกระเป๋าเงินของคุณและยังใช้งานได้

### จะขอคืนเงินสำหรับเหรียญที่ยังไม่ได้ใช้ได้อย่างไร?

ส่งอีเมลถึง support@litxtech.com จากที่อยู่ที่ลงทะเบียนไว้ พร้อมใบเสร็จหรือหมายเลขคำสั่งซื้อจาก App Store หรือ Google Play วันที่ซื้อ และชื่อแพ็กเกจ อย่าใช้เหรียญจนกว่าเราจะตอบกลับ โดยปกติภายใน 2 วันทำการ

### เหรียญโบนัสจะเป็นอย่างไรหากฉันได้รับเงินคืน?

เหรียญโบนัส โปรโมชัน และเงินคืนไม่มีการคืนเป็นเงินสด เมื่อการซื้อถูกคืนเงิน เหรียญโบนัสที่เครดิตจากการซื้อนั้นจะถูกลบออกจากกระเป๋าเงินของคุณ หากใช้ไปแล้ว มูลค่าอาจถูกหักจากเงินคืน

### การคืนเงินใช้เวลานานเท่าใด?

เราจะเริ่มการคืนเงินที่ได้รับอนุมัติภายใน 2 วันทำการ เงินจะกลับไปยังวิธีการชำระเงินเดิม ปกติภายใน 5–10 วันทำการ ขึ้นอยู่กับ App Store, Google Play และธนาคารของคุณ

### เหรียญของฉันยังอยู่ในกระเป๋าเงินหลัง 24 ชั่วโมง จะหายไปหรือไม่?

ไม่หาย เหรียญที่ซื้อและยังไม่ได้ใช้จะยังอยู่ในกระเป๋าเงินของคุณตราบใดที่บัญชียังใช้งานได้และมูลค่ายังเต็มจำนวน เพียงแต่ไม่สามารถแลกเป็นเงินคืนตามนโยบายนี้ได้อีกต่อไป$rp_th$),
  ('ja', 'キャンセル・返金ポリシー', $rp_ja$このキャンセル・返金ポリシーでは、Sigoコインの購入をいつキャンセル・返金できるか、まだ使用していないコインに適用される24時間ルールの仕組み、そして購入したコインの一部でも使用された場合 — 他のユーザーへのバーチャルギフト、通話、その他のアプリ機能に使われた場合 — になぜ返金できないのかを説明します。本ポリシーは利用規約とあわせてお読みください。

**要点まとめ**

- 購入したコインがウォレットにそのまま残っている場合、購入日から24時間以内であればキャンセルして返金を申請できます。
- ある購入から1枚でもコインを使用した時点で — 他のユーザーへのバーチャルギフト、音声・ビデオ通話、フレーム、写真の解放、その他のアプリ機能 — その購入は返金できなくなります。
- 返金によって、ギフトを受け取った人や通話で収益を得たユーザーからお金が取り戻されることは決してありません。だからこそ使用済みのコインは確定なのです。
- 返金を申請しない場合、購入した未使用のコインはそのままSigoウォレットに残り、引き続き利用できます。
- プロモーション、ボーナス、キャッシュバックのコインに金銭的価値はなく、現金で支払われることはありません。
- 返金は常にApp StoreまたはGoogle Playを通じて元の支払い方法に返され、別のカードやアカウントに返されることはありません。

## 1. 本ポリシーの適用範囲

本ポリシーは、Sigoアプリ内で購入されたiOS（App Store）およびAndroid（Google Play）向けのバーチャルコイン、ならびにその購入に伴って付与されたプロモーションまたはボーナスコインに適用されます。VIPサブスクリプションやその他のストア商品は対象外で、第10項で別途説明します。

本ポリシーにおいて、「購入コイン」とはユーザーが代金を支払ったコインを指し、「ボーナスコイン」とはSigoがプロモーション、パッケージ特典、またはキャッシュバックとして追加したコインを指し、「使用済みコイン」とは機能、ギフト、通話、その他のアイテムのためにウォレットから差し引かれたコインを指します。Sigoコインは金銭的価値を持たない前払いのバーチャルクレジットであり、他人に譲渡することも現金化することもできません。

## 2. 未使用コインの24時間ルール

購入したコインのうち1枚も使用していない場合、ストアがアカウントへの支払いを確認した時点から起算して、購入日から24時間以内であれば購入をキャンセルして返金を申請できます。

ルールはあえてシンプルにしています。コインはウォレットにそのまま、手つかずの状態で残っていなければなりません。本ポリシーの条件を満たしている場合、当社は元の支払い方法への返金を開始し、購入をキャンセルし、返金対象のコインをその購入で付与されたボーナスコインとともにウォレットから削除します。

24時間を過ぎると、購入済みのコインは本ポリシーに基づくキャンセル・返金の対象外となります。ただしコインが消えるわけではありません。アカウントが有効である限りウォレットに残ります。

## 3. 返金できない場合

コイン残高の一部でも使用した時点で、その購入は確定し返金できなくなります。コインを数分前に購入したか数週間前に購入したか、1枚使ったかパッケージ全体を使ったかは関係ありません。

理由は事務的なものではありません。使用されたコインはすでに他の誰かに価値を提供しています。バーチャルギフトを送ると、受け取った人はあなたからの本物のギフトを見ることができます。受け取った人や通話中のクリエイターに付与される価値も、彼らにとって現実のものです。その後でSigoが購入を取り消すと、無関係な第三者 — ギフトの受取人や通話で収益を得たユーザー — が、自分たちには関係のない決定によって不利益を被ったり、不当に罰せられたりします。だからこそルールは厳格です。返金を考える可能性があるなら、その購入からは何も使用しないでください。

**購入を返金不可にする使用の例：**

- チャット、通話中、または投稿で他のユーザーに送ったバーチャルギフト
- 接続時間1分ごとにコインが課金される音声通話およびビデオ通話
- アバターフレーム、プライベート写真の解放、プロフィールブーストなど、コインが必要なアイテム
- ウォレットからコインを差し引くその他の機能、ご褒美、追加アイテム

## 4. 返金を申請しない場合

返金の申請は任意です。申請しない場合、残高は変わりません。購入した未使用のコインはSigoウォレットに残り、価値は満額のままで、対象となる機能にいつでも使用できます。

購入したコインは、アカウントが正常である限り有効期限はありません。ボーナスコインはプロモーション条件に従って期限切れや取り消しの対象となることがあるため、付与時に表示された期間内にご利用ください。

現在の残高や、購入・使用・ギフト・返金の履歴はアプリのウォレットセクションで確認できます。特定の購入で残っているコインの数が分からない場合は、何かを使用する前にサポートへお問い合わせください。

## 5. ボーナス、プロモーション、キャッシュバックのコイン

プロモーションコイン、パッケージボーナス、キャッシュバックはSigoからの贈り物であり、購入ではありません。金銭的価値はなく、現金で返金されることも、別のアカウントへ移されることもありません。

ボーナスコインが付与された購入が返金される場合、その購入で付与されたボーナスコインは返金対象のコインとともに削除されます。ボーナスコインの一部がすでに使用されている場合、Sigoはその価値を返金額から差し引くこと、またはプロモーション条件に定めがある場合には返金を拒否することがありますが、常に適用法令の範囲内で行います。

支払いが取り消された場合、チャージバックが申し立てられた場合、またはプロモーションが不正に利用された場合にも、ボーナスは取り消されることがあります。

## 6. キャンセル・返金の申し込み方法

返金は少人数のサポートチームが対応し、すべての申請は担当者が確認します。申請が遅延なく処理されるよう、以下の手順に従ってください。

## 7. ストアによる処理と所要時間

コインの支払いはすべてSigoではなくAppleまたはGoogleが処理します。そのため返金も必ず支払いを処理したストアを通ります。iOSの購入はApple、Androidの購入はGoogleです。Sigoが別のカード、銀行口座、ウォレットへ返金することはできません。

承認された返金は、コインが未使用であることを確認した後、2営業日以内に開始します。お客様の口座明細に反映されるまでの期間はストアと銀行によって異なり、通常は5〜10営業日ですが、支払い方法によってはさらに長くかかる場合があります。

ストア側で申請が必要な場合 — たとえばAppleのウェブサイトの「問題を報告」やGoogle Playの注文履歴を通じた申請 — は、どこをクリックすればよいかを正確にお伝えします。お客様がいつでもストアに直接連絡することもできます。ストアが返金を承認した場合、対象のコインはウォレットから削除されます。

返金は通常、同じ通貨で、税込みの請求額と同額が返されます。銀行が適用する為替差額はSigoの管理外です。

## 8. お客様の法的権利

本ポリシーのいかなる規定も、お住まいの国の強行法規である消費者保護法に基づきお客様に認められる権利を制限または排除するものではありません。24時間ルールはSigoによる追加の任意の約束であり、お客様の法的権利に代わるものではなく、これを減らすものでもありません。

強行法規によりデジタル購入のキャンセル権が認められる場合、その権利は当該法令に定める条件と期間に従って引き続き利用できます。本ポリシーが法令より有利な場合 — たとえば未使用コインに24時間を認める場合 — は本ポリシーが適用されます。法令が本ポリシーより有利な場合は法令が適用されます。

## 9. 購入の失敗、二重請求、不正利用

支払ったのにコインが届かない場合、同じパッケージが二重に請求された場合、または身に覚えのない購入がある場合は、直ちに support@litxtech.com のサポートへご連絡ください。ストアとともに取引を確認し、購入が届いていない場合はコインを復元または返金します。

他の誰かがあなたのアカウントや支払い方法を不正に使用している疑いがある場合は、パスワードを変更し、すべての端末からログアウトして、当社にご連絡ください。コインがまだ使用されていなければ、通常は返金とアカウントの保護をお手伝いできます。

カードが請求された後に当社へ先に連絡せず銀行へチャージバックを申し立てた場合、当社はストアおよび銀行と協力します。アカウントが使用したコインが後にチャージバックされた場合、Sigoはアカウントを停止し、他のユーザーに提供済みのギフトや通話の価値を、法令が認める範囲で回収することがあります。

## 10. VIPサブスクリプションとその他の商品

VIPはコインパッケージではなく、自動更新のサブスクリプションです。請求と更新はApp StoreまたはGoogle Playが行い、解約も同じストアを通じて行います — アプリやアカウントを削除して解約することはできません。

VIPサブスクリプションの返金申請はストアの規定と適用される消費者保護法に従います。解約、管理、購入の復元の方法はVIPページで説明しています。本キャンセル・返金ポリシーはコインのみに適用され、サブスクリプションに関するお客様の権利を変更するものではありません。

## 11. アカウントの削除

Sigoアカウントを削除すると、ウォレット、コイン、購入履歴が完全に削除されます。アカウント削除後は、確認すべき残高が存在しないため、未使用のコインを返金することはできません。

未使用のコインの返金を希望する場合は、コインがウォレットにあるうちに、アカウントを削除する前に申請してください。

## 12. 不正、濫用、および本ポリシーの変更

Sigoは、申請が不正または濫用的であると合理的に判断した場合 — たとえば同じ購入に対する繰り返しの返金申請、偽造レシート、チャージバックの濫用、コインの転売、盗難された支払い方法の使用、未成年者による、または未成年者のための購入 — は返金を拒否し、必要に応じてアカウントを停止または閉鎖することがあります。

当社はアプリ、ストア、法令の変更を反映するために本ポリシーを更新することがあります。本ページ上部の「更新日」は最新の改訂日を示し、購入時に有効だった版がその購入に適用されます。重要な変更は、効力を生じる前にアプリ内またはメールでお知らせします。

本ポリシーはイングランドおよびウェールズの法律に準拠し、お住まいの地域に適用される強行的な保護規定を損なうものではありません。

購入または本ポリシーに関するご質問は support@litxtech.com までお送りください。SigoはLITXTECH LTD（会社番号16745093、イングランドおよびウェールズに登録、71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom）が発行しています。

## 返金を申請する4つのステップ

1. **登録メールアドレスからご連絡ください** — Sigoアカウントに紐づくメールアドレスから support@litxtech.com までご連絡いただくか、アプリ内の「設定 → ヘルプ」を開いてください。無関係なアドレスからの申請は確認できません。
2. **ストアのレシートまたは注文番号を送ってください** — App StoreまたはGoogle Playから受け取ったレシート、または注文番号、購入日、パッケージ名、お支払いに使用したApple IDまたはGoogleアカウントをお知らせください。
3. **返信があるまでコインを使用しないでください** — 申請の対応中はコインを手つかずのままにしてください。確認が終わる前にその購入のコインを使用すると、購入は返金不可になります。
4. **結果と返金を受け取る** — 2営業日以内にご返信します。承認された場合は同じストアを通じて返金を開始します。お金は元の支払い方法に、銀行によって通常5〜10営業日で返ります。

> **EUおよび英国のお客様へ.** EUまたは英国の消費者は、通常、デジタルコンテンツの購入を14日以内に撤回できます。ただし、お客様が事前に明確に同意し、撤回権が消滅することを認識したうえで提供が開始された場合は除きます。未使用コインに関する当社の24時間ルールは、これらの権利に加えて適用され、権利を決して消滅させるものではありません。

## 返金についてご質問がありますか？

サポートチームはすべてのメッセージを読み、2営業日以内に返信します。アカウントに紐づくメールアドレスからご連絡ください： support@litxtech.com

### ギフトとして送ったコインの返金は受けられますか？

いいえ。ギフトは送信した時点で使用済みとなり、取り消すと受け取った人が不利益を被ります。ギフト、通話、その他の機能にコインを使用した購入は返金できません。

### 返金を申請できる期間はどのくらいですか？

購入した未使用のコインは購入日から24時間以内であれば返金できます。24時間を過ぎると本ポリシーに基づくキャンセル・返金はできなくなりますが、コインはウォレットに残り、引き続き使用できます。

### 未使用のコインの返金はどう申請しますか？

登録メールアドレスから support@litxtech.com へ、App StoreまたはGoogle Playのレシートまたは注文番号、購入日、パッケージ名を添えてメールしてください。通常2営業日以内に返信するまでコインを使用しないでください。

### 返金された場合、ボーナスコインはどうなりますか？

ボーナス、プロモーション、キャッシュバックのコインは現金で返金されません。購入が返金されると、その購入で付与されたボーナスコインはウォレットから削除されます。すでに使用している場合は、その価値を返金額から差し引くことがあります。

### 返金にはどのくらい時間がかかりますか？

承認された返金は2営業日以内に開始します。お金は元の支払い方法に、App Store、Google Play、銀行によって通常5〜10営業日で返ります。

### 24時間経ってもコインがウォレットに残っています。消えてしまいますか？

いいえ。購入した未使用のコインはアカウントが有効である限りウォレットに残り、価値は満額のままです。本ポリシーに基づく現金返金と交換できなくなるだけです。$rp_ja$),
  ('ko', '취소 및 환불 정책', $rp_ko$이 취소 및 환불 정책은 Sigo 코인 구매를 언제 취소하고 환불받을 수 있는지, 아직 사용하지 않은 코인에 적용되는 24시간 규칙이 어떻게 작동하는지, 그리고 구매한 코인 중 일부라도 사용되면 — 다른 사용자에게 보낸 가상 선물, 통화 또는 앱의 다른 기능에 사용되면 — 왜 환불받을 수 없는지 설명합니다. 이 정책은 이용약관과 함께 읽어야 합니다.

**간단 요약**

- 구매한 코인이 지갑에 그대로 남아 있으면 구매일로부터 24시간 이내에 구매를 취소하고 환불받을 수 있습니다.
- 구매한 코인 중 하나라도 사용되면 — 다른 사용자에게 보낸 가상 선물, 음성 또는 영상 통화, 프레임, 사진 잠금 해제 등 다른 앱 기능 — 해당 구매는 환불받을 수 없습니다.
- 환불은 선물을 받은 사람이나 통화로 수익을 올린 사용자에게서 결코 회수되지 않습니다. 그래서 이미 사용한 코인은 확정입니다.
- 환불을 요청하지 않으면 구매한 미사용 코인은 Sigo 지갑에 그대로 남아 계속 사용할 수 있습니다.
- 프로모션, 보너스 및 캐시백 코인은 금전적 가치가 없으며 현금으로 지급되지 않습니다.
- 환불은 항상 App Store 또는 Google Play를 통해 원래 결제 수단으로만 돌아가며, 다른 카드나 계정으로는 절대 반환되지 않습니다.

## 1. 이 정책의 적용 범위

이 정책은 iOS(App Store) 및 Android(Google Play)용 Sigo 앱에서 구매한 가상 코인과 해당 구매와 함께 적립된 프로모션 또는 보너스 코인에 적용됩니다. VIP 구독 및 기타 스토어 상품은 포함되지 않으며, 제10조에서 별도로 다룹니다.

이 정책에서 “구매 코인”은 사용자가 돈을 지불한 코인을, “보너스 코인”은 Sigo가 프로모션, 패키지 보너스 또는 캐시백으로 추가한 코인을, “사용한 코인”은 기능, 선물, 통화 또는 기타 아이템을 위해 지갑에서 차감된 코인을 의미합니다. Sigo 코인은 금전적 가치가 없는 선불 가상 크레딧으로, 다른 사람에게 양도하거나 현금으로 바꿀 수 없습니다.

## 2. 미사용 코인에 대한 24시간 규칙

코인을 구매했고 그 구매에서 단 한 개의 코인도 사용하지 않았다면, 스토어가 계정에 결제를 확인한 시점부터 계산하여 구매일로부터 24시간 이내에 구매를 취소하고 환불을 요청할 수 있습니다.

규칙은 의도적으로 단순합니다. 코인이 지갑에 손대지 않은 채 온전히 남아 있어야 합니다. 이 정책의 조건을 충족하면 회사는 원래 결제 수단으로 환불을 시작하고, 구매를 취소하며, 환불 대상 코인을 해당 구매로 적립된 보너스 코인과 함께 지갑에서 제거합니다.

24시간이 지나면 구매한 코인은 이 정책에 따라 더 이상 취소하거나 환불받을 수 없습니다. 하지만 코인이 사라지는 것은 아닙니다. 계정이 활성 상태인 동안 지갑에 그대로 남습니다.

## 3. 환불받을 수 없는 경우

코인 잔액 중 일부라도 사용되면 해당 구매는 확정되며 환불받을 수 없습니다. 이는 코인을 몇 분 전에 구매했든 몇 주 전에 구매했든, 한 개를 사용했든 패키지 전체를 사용했든 마찬가지입니다.

그 이유는 기술적인 것이 아닙니다. 사용한 코인은 이미 다른 사람에게 가치를 전달했습니다. 가상 선물을 보내면 받는 사람은 당신이 보낸 실제 선물을 보게 되고, 받는 사람이나 통화 중인 크리에이터에게 적립되는 가치는 그들에게도 실제입니다. 이후에 Sigo가 구매를 취소하면, 아무 잘못이 없는 제3자 — 선물을 받은 사람이나 통화로 수익을 올린 사용자 — 가 자신과 무관한 결정으로 피해를 보거나 부당하게 벌을 받게 됩니다. 그래서 규칙은 엄격합니다. 환불을 원할 수도 있다면 그 구매의 코인을 조금도 사용하지 마세요.

**구매를 환불 불가로 만드는 사용의 예:**

- 채팅, 통화 중 또는 게시물에서 다른 사용자에게 보낸 가상 선물
- 연결된 시간(분)당 코인이 청구되는 음성 및 영상 통화
- 아바타 프레임, 비공개 사진 잠금 해제, 프로필 부스트 등 코인이 드는 아이템
- 지갑에서 코인을 차감하는 기타 기능, 보상 또는 추가 항목

## 4. 환불을 요청하지 않는 경우

환불 요청은 선택 사항입니다. 요청하지 않으면 잔액은 변하지 않습니다. 구매한 미사용 코인은 Sigo 지갑에 그대로 남아 가치가 온전히 유지되며, 적용되는 기능에 언제든 사용할 수 있습니다.

구매한 코인은 계정이 정상인 동안 만료되지 않습니다. 보너스 코인은 프로모션 조건에 따라 만료되거나 회수될 수 있으므로 적립 시 안내된 기간 안에 사용하는 것이 좋습니다.

현재 잔액과 구매, 사용, 선물, 환불 내역은 앱의 지갑 섹션에서 확인할 수 있습니다. 특정 구매에서 코인이 얼마나 남았는지 확실하지 않다면 사용하기 전에 지원팀에 문의하세요.

## 5. 보너스, 프로모션 및 캐시백 코인

프로모션 코인, 패키지 보너스 및 캐시백은 구매가 아니라 Sigo가 드리는 선물입니다. 금전적 가치가 없으며 현금으로 환불되거나 다른 계정으로 이전되지 않습니다.

보너스 코인이 적립된 구매가 환불되면, 해당 구매로 적립된 보너스 코인은 환불된 코인과 함께 제거됩니다. 보너스 코인 일부를 이미 사용했다면 Sigo는 그 가치를 환불 금액에서 공제하거나, 프로모션 조건에 그렇게 정해져 있는 경우 환불을 거부할 수 있으며, 항상 적용 법률의 범위 안에서 합니다.

결제가 취소되거나 지불 거절(차지백)이 청구되거나 프로모션이 남용된 경우에도 보너스가 회수될 수 있습니다.

## 6. 취소 또는 환불 요청 방법

환불은 소규모 지원팀이 처리하며 모든 요청은 담당자가 직접 검토합니다. 요청이 지연 없이 처리되도록 아래 단계를 따라 주세요.

## 7. 스토어 처리 및 소요 기간

모든 코인 결제는 Sigo가 직접 처리하지 않고 Apple 또는 Google이 처리합니다. 따라서 모든 환불도 결제를 처리한 스토어를 거칩니다. iOS 구매는 Apple, Android 구매는 Google입니다. Sigo는 다른 카드, 은행 계좌 또는 지갑으로 환불할 수 없습니다.

승인된 환불은 코인이 사용되지 않았음을 확인한 후 영업일 기준 2일 이내에 시작합니다. 돈이 명세서에 표시되기까지 걸리는 시간은 스토어와 은행에 따라 다르며 보통 영업일 기준 5~10일이고, 일부 결제 수단은 더 오래 걸릴 수 있습니다.

스토어에서 직접 요청해야 하는 경우 — 예를 들어 Apple 웹사이트의 “문제 신고” 또는 Google Play 주문 내역을 통한 요청 — 어디를 눌러야 하는지 정확히 알려드립니다. 언제든 스토어에 직접 연락할 수도 있으며, 스토어가 환불을 승인하면 해당 코인이 지갑에서 제거됩니다.

환불은 보통 같은 통화로 세금을 포함한 청구 금액과 같은 금액이 반환됩니다. 은행이 적용하는 환율 차이는 Sigo가 통제할 수 없습니다.

## 8. 법적 권리

이 정책의 어떤 내용도 거주 국가의 강행 소비자 보호법에 따라 사용자가 가지는 권리를 제한하거나 배제하지 않습니다. 24시간 규칙은 Sigo의 추가적인 자발적 약속이며, 법적 권리를 대체하거나 축소하지 않습니다.

강행법이 디지털 구매의 철회권을 부여한다면, 그 권리는 해당 법률이 정한 조건과 기한에 따라 계속 이용할 수 있습니다. 이 정책이 법보다 유리한 경우 — 예를 들어 미사용 코인에 24시간을 부여하는 경우 — 이 정책이 적용됩니다. 법이 이 정책보다 유리한 경우 법이 우선합니다.

## 9. 실패, 중복 또는 무단 구매

결제했는데 코인이 들어오지 않았거나, 같은 패키지가 두 번 청구되었거나, 기억나지 않는 구매가 있다면 즉시 support@litxtech.com으로 지원팀에 연락하세요. 스토어와 함께 거래를 확인하고, 구매가 전달되지 않았다면 코인을 복구하거나 환불해 드립니다.

다른 사람이 사용자의 계정이나 결제 수단을 무단으로 사용했다고 의심되면 비밀번호를 변경하고 모든 기기에서 로그아웃한 뒤 회사에 연락하세요. 코인이 아직 사용되지 않았다면 보통 환불과 계정 보안을 도와드릴 수 있습니다.

카드가 청구된 후 회사에 먼저 연락하지 않고 은행에 지불 거절을 요청하면 회사는 스토어 및 은행과 협력합니다. 계정이 사용한 코인이 나중에 지불 거절 처리되면 Sigo는 계정을 정지하고, 이미 다른 사용자에게 제공된 선물이나 통화의 가치를 법에서 허용하는 범위 내에서 회수할 수 있습니다.

## 10. VIP 구독 및 기타 상품

VIP는 코인 패키지가 아닌 자동 갱신 구독입니다. 청구와 갱신은 App Store 또는 Google Play가 하며, 해지는 같은 스토어를 통해 합니다 — 앱이나 계정을 삭제해 해지할 수 없습니다.

VIP 구독의 환불 요청은 스토어 규정과 적용 소비자 보호법을 따르며, VIP 페이지에서 해지, 관리, 구매 복원 방법을 설명합니다. 이 취소 및 환불 정책은 코인에만 적용되며 구독과 관련된 사용자의 권리를 변경하지 않습니다.

## 11. 계정 삭제

Sigo 계정을 삭제하면 지갑, 코인, 구매 내역이 영구적으로 삭제됩니다. 계정이 삭제된 후에는 확인할 잔액이 존재하지 않으므로 미사용 코인을 환불받을 수 없습니다.

미사용 코인의 환불을 원한다면 코인이 지갑에 남아 있을 때 계정을 삭제하기 전에 요청하세요.

## 12. 사기, 남용 및 이 정책의 변경

Sigo는 요청이 사기 또는 남용이라고 합리적으로 판단되는 경우 — 예를 들어 같은 구매에 대한 반복 요청, 위조 영수증, 지불 거절 남용, 코인 재판매, 도난 결제 수단 사용, 미성년자에 의한 또는 미성년자를 위한 구매 — 환불을 거부하고 필요한 경우 계정을 정지하거나 차단할 수 있습니다.

회사는 앱, 스토어 또는 법률의 변경을 반영하기 위해 이 정책을 업데이트할 수 있습니다. 이 페이지 상단의 “업데이트” 날짜는 최신 개정일을 보여 주며, 구매 시점에 유효했던 버전이 그 구매에 적용됩니다. 중요한 변경은 효력이 발생하기 전에 앱 또는 이메일로 공지합니다.

이 정책은 잉글랜드 및 웨일스 법률의 적용을 받으며, 거주지에서 사용자에게 적용되는 강행 보호 규정을 침해하지 않습니다.

구매 또는 이 정책에 관한 질문은 support@litxtech.com으로 보내 주세요. Sigo는 LITXTECH LTD(회사 번호 16745093, 잉글랜드 및 웨일스 등록, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom)가 발행합니다.

## 환불 요청 4단계

1. **등록한 이메일 주소로 연락하세요** — Sigo 계정에 연결된 이메일 주소로 support@litxtech.com에 연락하거나 앱에서 설정 → 도움말을 여세요. 관련 없는 주소에서 보낸 요청은 확인할 수 없습니다.
2. **스토어 영수증 또는 주문 번호를 보내세요** — App Store 또는 Google Play에서 받은 영수증, 또는 주문 번호, 구매일, 패키지 이름, 결제에 사용한 Apple ID 또는 Google 계정을 함께 보내 주세요.
3. **답변을 받을 때까지 코인을 사용하지 마세요** — 요청이 처리되는 동안 코인을 그대로 두세요. 검토가 끝나기 전에 해당 구매의 코인을 사용하면 구매가 환불 불가가 됩니다.
4. **결정과 환불을 받으세요** — 영업일 기준 2일 이내에 답변합니다. 승인되면 같은 스토어를 통해 환불을 시작하며, 돈은 은행에 따라 보통 영업일 기준 5~10일 안에 원래 결제 수단으로 돌아갑니다.

> **EU 및 영국 고객.** EU 또는 영국의 소비자는 보통 디지털 콘텐츠 구매를 14일 이내에 철회할 수 있습니다. 다만 사용자가 사전에 명시적으로 동의하고 철회권이 소멸됨을 인지한 상태에서 제공이 시작된 경우는 예외입니다. 미사용 코인에 대한 회사의 24시간 규칙은 이러한 권리에 더해 적용되며 결코 권리를 없애지 않습니다.

## 환불에 대해 궁금한 점이 있나요?

지원팀은 모든 메시지를 읽고 영업일 기준 2일 이내에 답변합니다. 계정에 연결된 이메일로 연락해 주세요: support@litxtech.com

### 선물로 보낸 코인을 환불받을 수 있나요?

아니요. 선물은 보낸 순간 사용된 것이며, 취소하면 받는 사람이 피해를 봅니다. 선물, 통화 또는 다른 기능에 코인을 사용한 구매는 환불받을 수 없습니다.

### 환불을 요청할 수 있는 기간은 얼마인가요?

구매한 미사용 코인은 구매일로부터 24시간 이내에 환불받을 수 있습니다. 24시간이 지나면 이 정책에 따라 취소하거나 환불받을 수 없지만, 코인은 지갑에 남아 계속 사용할 수 있습니다.

### 미사용 코인의 환불은 어떻게 요청하나요?

등록한 이메일 주소로 support@litxtech.com에 App Store 또는 Google Play 영수증 또는 주문 번호, 구매일, 패키지 이름을 보내 주세요. 보통 영업일 기준 2일 이내에 답변할 때까지 코인을 사용하지 마세요.

### 환불받으면 보너스 코인은 어떻게 되나요?

보너스, 프로모션 및 캐시백 코인은 현금으로 환불되지 않습니다. 구매가 환불되면 해당 구매로 적립된 보너스 코인이 지갑에서 제거되며, 이미 사용했다면 그 가치가 환불 금액에서 공제될 수 있습니다.

### 환불은 얼마나 걸리나요?

승인된 환불은 영업일 기준 2일 이내에 시작합니다. 돈은 App Store, Google Play 및 은행에 따라 보통 영업일 기준 5~10일 안에 원래 결제 수단으로 돌아갑니다.

### 24시간이 지났는데 코인이 지갑에 남아 있습니다. 사라지나요?

아니요. 구매한 미사용 코인은 계정이 활성 상태인 동안 지갑에 남아 가치가 온전히 유지됩니다. 다만 이 정책에 따른 현금 환불로 교환할 수 없게 될 뿐입니다.$rp_ko$),
  ('zh', '取消与退款政策', $rp_zh$本取消与退款政策说明何时可以取消 Sigo 金币购买并获得退款，24 小时规则如何适用于您尚未使用的金币，以及为什么一旦某次购买中的金币已被使用——用于向其他用户赠送虚拟礼物、通话或应用中的其他功能——该次购买便无法退款。本政策应与我们的服务条款一并阅读。

**简要说明**

- 已购买且原封不动留在您钱包中的金币，可在购买之日起 24 小时内取消购买并获得退款。
- 一旦某次购买中的任一金币被使用——例如向其他用户赠送虚拟礼物、进行语音或视频通话、购买头像边框、解锁照片或使用其他应用功能——该次购买便不可退款。
- 退款绝不会从收到您礼物的人或通过通话获得收入的用户那里追回。这正是已使用金币一经使用即告最终的原因。
- 如果您不申请退款，已购买但未使用的金币将留在您的 Sigo 钱包中，并可继续使用。
- 促销、奖励和返现金币不具有现金价值，也绝不会以现金支付。
- 退款始终通过 App Store 或 Google Play 退回原支付方式，绝不会退到其他银行卡或账户。

## 1. 本政策的适用范围

本政策适用于在 Sigo 移动应用中为 iOS（App Store）和 Android（Google Play）购买的虚拟金币，以及随这些购买一并发放的促销或奖励金币。本政策不包括 VIP 订阅或其他商店产品，这些内容在第 10 节单独讨论。

在本政策中，“已购买金币”指您付费购买的金币；“奖励金币”指 Sigo 作为促销、套餐赠送或返现而添加的金币；“已使用金币”指已从您的钱包中扣除、用于某项功能、礼物、通话或其他项目的金币。Sigo 金币是不具现金价值的预付虚拟积分：不可转让给他人，也不可兑换成现金。

## 2. 未使用金币的 24 小时规则

如果您购买了金币，且该次购买中没有任何金币被使用，您可以在购买之日起 24 小时内取消购买并申请退款，期限自商店确认向您的账户收款之时起算。

规则特意保持简单：金币必须仍然完整、未被触碰地留在您的钱包中。满足本政策条件时，我们会向原支付方式发起退款、取消该次购买，并将退款所涵盖的金币连同该次购买所赠送的奖励金币一并从您的钱包中移除。

24 小时期限过后，已购买的金币将不能再依据本政策取消或退款。但这些金币不会消失：只要您的账户处于活跃状态，它们就会一直留在您的钱包中。

## 3. 哪些情况下购买不可退款

只要您钱包中的金币余额有部分被使用，该次购买即告最终且不可退款。无论金币是几分钟前还是几周前购买的，也无论使用的是单个金币还是整个套餐，结果都一样。

原因并非技术性的。已被使用的金币已经为他人提供了价值。当您送出虚拟礼物时，对方看到的是来自您的真实礼物；记入对方或通话中主播名下的价值对他们而言也是实实在在的。如果 Sigo 随后撤销该次购买，无辜的第三方——礼物的收件人或通过该通话获得收入的用户——将因与他们无关的决定而受损或被不公平地惩罚。因此规则很严格：如果您可能想要退款，就不要使用该次购买中的任何金币。

**导致购买不可退款的使用行为包括：**

- 在聊天、通话中或帖子中向其他用户赠送的虚拟礼物；
- 按接通分钟数扣除金币的语音和视频通话；
- 头像边框、解锁私密照片、个人资料推广以及其他需要金币的项目；
- 任何从您钱包中扣除金币的其他功能、奖励或附加项目。

## 4. 如果您不申请退款

申请退款是自愿的。如果您不申请，您的余额不会改变：已购买但未使用的金币仍留在您的 Sigo 钱包中，价值保持完整，并可随时用于其涵盖的功能。

只要您的账户状态正常，已购买的金币不会过期。奖励金币可能根据促销条款过期或被收回，因此最好在发放时指明的期限内使用。

您可以在应用的钱包部分查看当前余额以及购买、使用、送礼和退款记录。如果您不确定某次购买还剩多少金币，请在使用任何金币之前联系客服。

## 5. 奖励、促销和返现金币

促销金币、套餐奖励和返现是 Sigo 的赠予，而非购买。它们不具有现金价值，绝不会以现金退还，也不会转入其他账户。

当附带奖励金币的购买被退款时，为该次购买发放的奖励金币将与退款金币一并移除。如果部分奖励金币已被使用，Sigo 可以从退款金额中扣除其价值，或在促销条款有规定时拒绝退款，但始终在适用法律允许的范围内进行。

如果付款被撤销、发生拒付或促销被滥用，奖励也可能被收回。

## 6. 如何申请取消或退款

退款由一个小型客服团队处理，每一项请求都会由专人审核。请按照以下步骤操作，以便您的请求得到及时处理。

## 7. 商店处理与时长

所有金币付款均由 Apple 或 Google 处理，而非由 Sigo 直接处理。因此每笔退款也必须经过处理付款的商店：iOS 购买通过 Apple，Android 购买通过 Google。Sigo 无法将退款退至其他银行卡、银行账户或钱包。

确认金币未被使用后，我们会在 2 个工作日内发起已批准的退款。款项显示在您账单上的时间取决于商店和您的银行，通常为 5–10 个工作日；某些支付方式可能需要更长时间。

如果商店要求您自行提交申请——例如通过 Apple 网站上的“报告问题”或 Google Play 的订单记录——我们会告诉您具体在哪里点击。您也可以随时直接联系商店；如果商店批准退款，所涵盖的金币将从您的钱包中移除。

退款通常以相同货币退回包含税费在内的扣款金额。您的银行收取的汇率差额不在 Sigo 的控制范围内。

## 8. 您的法定权利

本政策中的任何内容均不限制或排除您依据所居住国家/地区的强制性消费者保护法所享有的任何权利。24 小时规则是 Sigo 自愿作出的额外承诺，不替代也不减损您的法定权利。

如果强制性法律赋予您撤销数字购买的权利，该权利仍按该法律规定的条件和期限提供。如果本政策比法律更有利——例如为未使用金币提供 24 小时期限——则适用本政策。如果法律比本政策更有利，则适用法律。

## 9. 失败、重复或未经授权的购买

如果您已付款但金币未到账、同一套餐被扣款两次，或您不认识某笔购买，请立即通过 support@litxtech.com 联系客服。我们将与商店核实交易；如果购买未交付，我们将恢复或退还相应的金币。

如果您怀疑他人未经授权使用了您的账户或支付方式，请更改密码、在所有设备上退出登录并联系我们。如果金币尚未使用，我们通常可以协助退款并保护您的账户安全。

如果您的银行卡被扣款后未先联系我们而向银行发起拒付，我们将与商店和银行合作。请注意，如果某账户使用了后来被拒付的金币，Sigo 可以在法律允许的范围内暂停该账户，并追回已给予其他用户的礼物或通话价值。

## 10. VIP 订阅及其他产品

VIP 是自动续订的订阅，而不是金币套餐。扣款和续订由 App Store 或 Google Play 完成，取消也通过同一商店进行——绝不需要通过删除应用或账户来取消。

VIP 订阅的退款请求适用商店规则和强制性消费者保护法，我们的 VIP 页面说明了如何取消、管理和恢复购买。本取消与退款政策仅适用于金币，不改变您与订阅相关的任何权利。

## 11. 账户删除

删除您的 Sigo 账户将永久删除钱包、金币和购买记录。账户删除后，未使用的金币无法退款，因为相应余额已不存在、无法核实。

如果您希望就未使用的金币获得退款，请在删除账户之前、金币仍在钱包中时提出申请。

## 12. 欺诈、滥用及本政策的变更

如果 Sigo 合理认为某项请求具有欺诈性或构成滥用——例如针对同一购买的重复请求、伪造收据、滥用拒付、转售金币、使用盗取的支付方式，或由未成年人进行或为未成年人进行的购买——Sigo 可以拒绝退款，并在必要时暂停或关闭账户。

我们可以更新本政策以反映应用、商店或法律的变化。本页面顶部的“更新”日期表示最新修订时间，您购买时有效的版本适用于该次购买。重大变更将在生效前通过应用内通知或电子邮件告知。

本政策受英格兰和威尔士法律管辖，但不影响您居住地适用的强制性保护规定。

关于购买或本政策的问题请发送至 support@litxtech.com。Sigo 由 LITXTECH LTD 发行，公司编号 16745093，注册于英格兰和威尔士，地址：71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom。

## 申请退款的四个步骤

1. **使用您注册的邮箱联系我们** — 从与您 Sigo 账户关联的电子邮箱地址写信至 support@litxtech.com，或在应用中打开设置 → 帮助。来自无关地址的请求无法核实。
2. **发送商店收据或订单号** — 请附上您从 App Store 或 Google Play 收到的收据，或提供订单号、购买日期、套餐名称以及用于付款的 Apple ID 或 Google 账户。
3. **在我们回复之前不要使用金币** — 请求处理期间请勿动用金币。如果在审核完成前使用了该次购买中的金币，该次购买将变为不可退款。
4. **收到决定与退款** — 我们会在 2 个工作日内回复。如获批准，我们将通过同一商店发起退款；款项将退回原支付方式，视您的银行而定通常需要 5–10 个工作日。

> **欧盟和英国客户.** 如果您是欧盟或英国的消费者，通常有权在 14 天内撤销数字内容购买，除非内容已您事先明确同意并确认失去撤销权后开始提供。我们的未使用金币 24 小时规则在这些权利之外额外适用，绝不会取消这些权利。

## 对退款有疑问？

我们的客服团队会阅读每一条消息，并在 2 个工作日内回复。请从与您账户关联的电子邮箱写信给我们： support@litxtech.com

### 作为礼物送出的金币可以退款吗？

不可以。礼物一经送出即视为已使用，若撤回将使收件人受损。凡是已有金币被使用——用于礼物、通话或其他功能——的购买均不可退款。

### 我可以申请退款的期限是多久？

已购买但未使用的金币可在购买之日起 24 小时内退款。超过 24 小时后，该次购买不能再依据本政策取消或退款，但金币仍留在您的钱包中并继续可用。

### 如何为未使用的金币申请退款？

请从您注册的邮箱地址发送邮件至 support@litxtech.com，附上 App Store 或 Google Play 的收据或订单号、购买日期和套餐名称。在我们通常于 2 个工作日内回复之前，请不要使用金币。

### 如果我获得退款，奖励金币会怎样？

奖励、促销和返现金币不会以现金退还。购买被退款时，为该次购买发放的奖励金币将从您的钱包中移除；如果已被使用，其价值可能从退款金额中扣除。

### 退款需要多长时间？

已批准的退款会在 2 个工作日内发起。款项将退回原支付方式，视 App Store、Google Play 和您的银行而定，通常需要 5–10 个工作日。

### 24 小时后金币还在钱包里，会消失吗？

不会。已购买但未使用的金币只要账户处于活跃状态就会留在您的钱包中，价值保持完整。只是不能再依据本政策兑换现金退款。$rp_zh$),
  ('ms', 'Dasar Pembatalan & Bayaran Balik', $rp_ms$Dasar Pembatalan & Bayaran Balik ini menerangkan bila pembelian Syiling Sigo boleh dibatalkan dan dibayar balik, bagaimana peraturan 24 jam terpakai untuk syiling yang belum anda gunakan, dan mengapa pembelian yang mana-mana syilingnya sudah digunakan — untuk hadiah maya kepada pengguna lain, panggilan, atau ciri lain dalam aplikasi — tidak boleh dibayar balik. Dasar ini perlu dibaca bersama Terma Perkhidmatan kami.

**Versi ringkas**

- Syiling yang dibeli dan masih utuh di dompet anda boleh dibatalkan dan dibayar balik dalam 24 jam dari tarikh pembelian.
- Sebaik sahaja mana-mana syiling daripada sesuatu pembelian digunakan — hadiah maya kepada pengguna lain, panggilan suara atau video, bingkai, buka kunci foto, atau ciri lain dalam aplikasi — pembelian itu tidak boleh dibayar balik.
- Bayaran balik tidak pernah ditarik balik daripada orang yang menerima hadiah anda atau daripada pengguna yang memperoleh pendapatan daripada panggilan. Itulah sebabnya syiling yang sudah digunakan adalah muktamad.
- Jika anda tidak meminta bayaran balik, syiling yang dibeli dan belum digunakan kekal di dompet Sigo anda dan masih boleh anda gunakan.
- Syiling promosi, bonus dan rebat wang tidak mempunyai nilai wang dan tidak pernah dibayar secara tunai.
- Bayaran balik sentiasa dikembalikan ke kaedah pembayaran asal melalui App Store atau Google Play, tidak pernah ke kad atau akaun lain.

## 1. Skop dasar ini

Dasar ini terpakai untuk syiling maya yang dibeli dalam aplikasi mudah alih Sigo untuk iOS (App Store) dan Android (Google Play), serta syiling promosi atau bonus yang dikreditkan bersama pembelian tersebut. Dasar ini tidak merangkumi langganan VIP atau produk kedai lain, yang dibincangkan secara berasingan di bahagian 10.

Dalam dasar ini, “syiling yang dibeli” ialah syiling yang anda bayar; “syiling bonus” ialah syiling yang ditambah oleh Sigo sebagai promosi, bonus pakej atau rebat wang; “syiling terpakai” ialah syiling yang telah ditolak daripada dompet anda untuk sesuatu ciri, hadiah, panggilan atau item lain. Syiling Sigo ialah kredit maya prabayar tanpa nilai wang: tidak boleh dipindahkan kepada orang lain dan tidak boleh ditunaikan sebagai wang tunai.

## 2. Peraturan 24 jam untuk syiling yang belum digunakan

Jika anda telah membeli syiling dan tidak seorang pun syiling daripada pembelian itu telah digunakan, anda boleh membatalkan pembelian dan meminta bayaran balik dalam masa 24 jam dari tarikh pembelian, dikira dari saat kedai mengesahkan pembayaran ke akaun anda.

Peraturannya sengaja dibuat mudah: syiling mesti masih berada di dompet anda, utuh dan belum disentuh. Apabila syarat dalam dasar ini dipenuhi, kami memulakan bayaran balik ke kaedah pembayaran asal, pembelian dibatalkan, dan syiling yang diliputi bayaran balik dibuang daripada dompet anda bersama syiling bonus yang dikreditkan untuk pembelian itu.

Selepas tempoh 24 jam tamat, syiling yang dibeli tidak lagi boleh dibatalkan dan dibayar balik di bawah dasar ini. Syiling tersebut tidak hilang: ia kekal di dompet anda selagi akaun anda aktif.

## 3. Bila pembelian tidak boleh dibayar balik

Sebaik sahaja sebahagian baki syiling anda digunakan, pembelian menjadi muktamad dan tidak boleh dibayar balik. Ini terpakai sama ada syiling dibeli beberapa minit lalu atau beberapa minggu lalu, dan sama ada satu syiling atau keseluruhan pakej digunakan.

Alasannya bukan perkara teknikal. Syiling yang digunakan sudah memberikan nilai kepada orang lain. Apabila anda menghantar hadiah maya, penerimanya melihat hadiah sebenar daripada anda; nilai yang dikreditkan kepadanya, atau kepada pencipta dalam panggilan, juga nyata bagi mereka. Jika Sigo kemudiannya membatalkan pembelian, pihak ketiga yang tidak bersalah — penerima hadiah atau pengguna yang memperoleh pendapatan daripada panggilan itu — akan dirugikan atau dihukum secara tidak adil atas keputusan yang tidak melibatkan mereka. Oleh itu peraturannya ketat: jangan gunakan apa-apa daripada pembelian jika anda mungkin mahukan bayaran balik.

**Penggunaan yang menjadikan pembelian tidak boleh dibayar balik termasuk:**

- hadiah maya yang dihantar kepada pengguna lain dalam sembang, semasa panggilan atau pada siaran;
- panggilan suara dan video, di mana syiling dicaj seminit masa bersambung;
- bingkai avatar, buka kunci foto peribadi, boost profil dan item lain yang berharga syiling;
- ciri, ganjaran atau tambahan lain yang menolak syiling daripada dompet anda.

## 4. Jika anda tidak meminta bayaran balik

Permintaan bayaran balik adalah pilihan. Jika anda tidak memintanya, baki anda tidak berubah: syiling yang dibeli dan belum digunakan kekal di dompet Sigo anda, nilainya kekal penuh, dan boleh digunakan pada bila-bila masa untuk ciri yang diliputinya.

Syiling yang dibeli tidak tamat tempoh selagi akaun anda dalam keadaan baik. Syiling bonus boleh tamat tempoh atau ditarik balik mengikut terma promosi, jadi sebaiknya gunakannya dalam tempoh yang dinyatakan semasa dikreditkan.

Anda boleh menyemak baki semasa dan sejarah pembelian, penggunaan, hadiah dan bayaran balik di bahagian dompet aplikasi. Jika anda tidak pasti berapa banyak syiling yang tinggal daripada pembelian tertentu, hubungi sokongan sebelum menggunakan apa-apa.

## 5. Syiling bonus, promosi dan rebat wang

Syiling promosi, bonus pakej dan rebat wang ialah hadiah daripada Sigo, bukan pembelian. Ia tidak mempunyai nilai wang, tidak pernah dibayar balik secara tunai, dan tidak dipindahkan ke akaun lain.

Apabila pembelian yang menghasilkan syiling bonus dibayar balik, syiling bonus yang dikreditkan untuknya dibuang bersama syiling yang dibayar balik. Jika sebahagian syiling bonus sudah digunakan, Sigo boleh menolak nilainya daripada jumlah yang boleh dibayar balik, atau menolak bayaran balik jika terma promosi menyatakan demikian, sentiasa dalam had undang-undang yang terpakai.

Bonus juga boleh ditarik balik jika pembayaran dibalikkan, caj balik dibuat, atau promosi disalahgunakan.

## 6. Cara meminta pembatalan atau bayaran balik

Bayaran balik dikendalikan oleh pasukan sokongan yang kecil dan setiap permintaan disemak oleh manusia. Ikut langkah berikut supaya permintaan anda diproses tanpa kelewatan.

## 7. Pemprosesan oleh kedai dan tempoh masa

Semua pembayaran syiling diproses oleh Apple atau Google, bukan oleh Sigo secara langsung. Oleh itu setiap bayaran balik juga melalui kedai yang memproses pembayaran: Apple untuk pembelian iOS dan Google untuk pembelian Android. Sigo tidak boleh menghantar bayaran balik ke kad, akaun bank atau dompet yang berbeza.

Kami memulakan bayaran balik yang diluluskan dalam 2 hari bekerja selepas mengesahkan syiling belum digunakan. Tempoh sehingga wang muncul dalam penyata anda bergantung kepada kedai dan bank anda, biasanya 5–10 hari bekerja; sesetengah kaedah pembayaran mengambil masa lebih lama.

Jika kedai memerlukan anda menghantar permintaan sendiri — contohnya melalui “Laporkan Masalah” di laman web Apple atau sejarah pesanan Google Play — kami akan memberitahu dengan tepat di mana perlu diklik. Anda juga boleh menghubungi kedai sendiri pada bila-bila masa; jika kedai meluluskan bayaran balik, syiling yang diliputi akan dibuang daripada dompet anda.

Bayaran balik biasanya dikembalikan dalam mata wang yang sama dan sejumlah amaun yang dicaj termasuk cukai. Perbezaan kadar pertukaran yang dikenakan oleh bank anda di luar kawalan Sigo.

## 8. Hak undang-undang anda

Tiada apa-apa dalam dasar ini yang mengehadkan atau membatalkan hak yang anda miliki di bawah undang-undang perlindungan pengguna yang wajib di negara tempat anda tinggal. Peraturan 24 jam ialah komitmen tambahan yang bersifat sukarela daripada Sigo; ia tidak menggantikan atau mengurangkan hak undang-undang anda.

Jika undang-undang wajib memberi anda hak untuk membatalkan pembelian digital, hak itu tetap tersedia mengikut syarat dan tempoh yang ditetapkan oleh undang-undang tersebut. Jika dasar ini lebih menguntungkan daripada undang-undang — contohnya dengan memberi 24 jam untuk syiling yang belum digunakan — dasar inilah yang terpakai. Jika undang-undang lebih menguntungkan daripada dasar ini, undang-undang yang terpakai.

## 9. Pembelian gagal, berganda atau tanpa kebenaran

Jika anda sudah membayar tetapi syiling tidak pernah masuk, pakej yang sama dicaj dua kali, atau anda tidak mengenali sesuatu pembelian, hubungi sokongan di support@litxtech.com dengan segera. Kami akan menyemak transaksi bersama kedai dan, jika pembelian tidak dihantar, memulihkan atau membayar balik syiling tersebut.

Jika anda mengesyaki orang lain menggunakan akaun atau kaedah pembayaran anda tanpa kebenaran, tukar kata laluan, log keluar daripada semua peranti dan hubungi kami. Jika syiling belum digunakan, kami biasanya boleh membantu membayar balik dan melindungi akaun.

Jika kad anda dicaj dan anda membuat caj balik dengan bank tanpa menghubungi kami terlebih dahulu, kami akan bekerjasama dengan kedai dan bank. Perhatikan bahawa selepas sesuatu akaun menggunakan syiling yang kemudiannya dicaj balik, Sigo boleh menggantung akaun dan memulihkan nilai hadiah atau panggilan yang telah diberikan kepada pengguna lain, setakat yang dibenarkan oleh undang-undang.

## 10. Langganan VIP dan produk lain

VIP ialah langganan berulang, bukan pakej syiling. Pengebilan dan pembaharuannya dibuat oleh App Store atau Google Play, dan pembatalannya melalui kedai yang sama — tidak sekali-kali dengan memadam aplikasi atau akaun anda.

Permintaan bayaran balik untuk langganan VIP dikawal oleh peraturan kedai dan undang-undang perlindungan pengguna yang terpakai, dan halaman VIP kami menerangkan cara membatalkan, mengurus dan memulihkan pembelian. Dasar Pembatalan & Bayaran Balik ini hanya terpakai untuk syiling dan tidak mengubah hak anda berkaitan langganan.

## 11. Pemadaman akaun

Memadam akaun Sigo anda akan memadam dompet, syiling dan sejarah pembelian secara kekal. Syiling yang belum digunakan tidak boleh dibayar balik selepas akaun dipadam, kerana bakinya sudah tiada untuk disahkan.

Jika anda mahu bayaran balik untuk syiling yang belum digunakan, hantar permintaan sebelum memadam akaun anda, semasa syiling masih berada di dompet.

## 12. Penipuan, penyalahgunaan dan perubahan dasar ini

Sigo boleh menolak bayaran balik dan, jika perlu, menggantung atau menutup akaun jika ia secara munasabah percaya sesuatu permintaan adalah menipu atau menyalahgunakan — contohnya permintaan berulang untuk pembelian yang sama, resit palsu, penyalahgunaan caj balik, penjualan semula syiling, penggunaan kaedah pembayaran yang dicuri, atau pembelian oleh atau untuk kanak-kanak di bawah umur.

Kami boleh mengemas kini dasar ini untuk mencerminkan perubahan pada aplikasi, kedai atau undang-undang. Tarikh “Dikemas kini” di bahagian atas halaman ini menunjukkan semakan terkini, dan versi yang berkuat kuasa semasa anda membeli ialah versi yang terpakai untuk pembelian tersebut. Perubahan penting akan diumumkan dalam aplikasi atau melalui e-mel sebelum berkuat kuasa.

Dasar ini dikawal oleh undang-undang England dan Wales, tanpa menjejaskan perlindungan wajib yang terpakai kepada anda di tempat tinggal anda.

Soalan tentang pembelian atau dasar ini boleh dihantar ke support@litxtech.com. Sigo diterbitkan oleh LITXTECH LTD, nombor syarikat 16745093, berdaftar di England dan Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Empat langkah untuk meminta bayaran balik

1. **Hubungi kami dari e-mel berdaftar anda** — Tulis kepada support@litxtech.com dari alamat e-mel yang dipautkan pada akaun Sigo anda, atau buka Tetapan → Bantuan dalam aplikasi. Permintaan daripada alamat yang tidak berkaitan tidak dapat disahkan.
2. **Hantar resit kedai atau nombor pesanan** — Sertakan resit yang anda terima daripada App Store atau Google Play, atau nombor pesanan, tarikh pembelian, nama pakej dan Apple ID atau akaun Google yang digunakan untuk pembayaran.
3. **Jangan gunakan syiling sehingga kami membalas** — Biarkan syiling tidak disentuh selagi permintaan masih terbuka. Jika mana-mana syiling daripada pembelian digunakan sebelum semakan selesai, pembelian menjadi tidak boleh dibayar balik.
4. **Terima keputusan dan bayaran balik** — Kami membalas dalam 2 hari bekerja. Jika diluluskan, kami memulakan bayaran balik melalui kedai yang sama; wang kembali ke kaedah pembayaran asal, biasanya dalam 5–10 hari bekerja bergantung pada bank anda.

> **Pelanggan EU dan UK.** Jika anda pengguna di Kesatuan Eropah atau United Kingdom, anda biasanya mempunyai 14 hari untuk membatalkan pembelian kandungan digital, kecuali penyediaan telah bermula dengan persetujuan nyata anda terlebih dahulu dan pengakuan bahawa hak pembatalan anda hilang. Peraturan 24 jam kami untuk syiling yang belum digunakan terpakai di samping hak tersebut dan tidak pernah membatalkannya.

## Ada soalan tentang bayaran balik?

Pasukan sokongan kami membaca setiap mesej dan membalas dalam 2 hari bekerja. Tulis kepada kami dari e-mel yang dipautkan pada akaun anda: support@litxtech.com

### Bolehkah saya mendapat bayaran balik untuk syiling yang sudah saya hantar sebagai hadiah?

Tidak. Hadiah digunakan semasa dihantar, dan penerimanya akan dirugikan jika ditarik balik. Pembelian yang sudah mempunyai syiling digunakan — untuk hadiah, panggilan atau ciri lain — tidak boleh dibayar balik.

### Berapa lama saya boleh meminta bayaran balik?

Syiling yang dibeli dan belum digunakan boleh dibayar balik dalam 24 jam dari tarikh pembelian. Selepas 24 jam, pembelian tidak lagi boleh dibatalkan atau dibayar balik di bawah dasar ini, tetapi syiling kekal di dompet anda dan masih boleh digunakan.

### Bagaimana cara meminta bayaran balik untuk syiling yang belum digunakan?

Hantar e-mel ke support@litxtech.com dari alamat berdaftar anda dengan resit atau nombor pesanan App Store atau Google Play, tarikh pembelian dan nama pakej. Jangan gunakan syiling sehingga kami membalas, biasanya dalam 2 hari bekerja.

### Apa yang berlaku kepada syiling bonus jika saya mendapat bayaran balik?

Syiling bonus, promosi dan rebat wang tidak dibayar balik secara tunai. Apabila pembelian dibayar balik, syiling bonus yang dikreditkan untuknya dibuang daripada dompet anda; jika sudah digunakan, nilainya boleh ditolak daripada bayaran balik.

### Berapa lama bayaran balik diproses?

Kami memulakan bayaran balik yang diluluskan dalam 2 hari bekerja. Wang kembali ke kaedah pembayaran asal, biasanya dalam 5–10 hari bekerja, bergantung pada App Store, Google Play dan bank anda.

### Syiling saya masih di dompet selepas 24 jam. Adakah ia akan hilang?

Tidak. Syiling yang dibeli dan belum digunakan kekal di dompet anda selagi akaun aktif dan nilainya kekal penuh. Ia hanya tidak lagi boleh ditukar dengan bayaran balik tunai di bawah dasar ini.$rp_ms$),
  ('fa', 'سیاست لغو و بازپرداخت', $rp_fa$این سیاست لغو و بازپرداخت توضیح می‌دهد که خرید سکه‌های Sigo چه زمانی قابل لغو و بازپرداخت است، قاعده ۲۴ ساعت برای سکه‌هایی که هنوز استفاده نکرده‌اید چگونه عمل می‌کند، و چرا خریدی که حتی یک سکه آن استفاده شده باشد — برای هدیه مجازی به کاربر دیگر، تماس یا سایر قابلیت‌های برنامه — قابل بازپرداخت نیست. این سیاست باید همراه با شرایط استفاده ما خوانده شود.

**خلاصه کوتاه**

- سکه‌های خریداری‌شده که هنوز دست‌نخورده در کیف پول شما هستند، تا ۲۴ ساعت از تاریخ خرید قابل لغو و بازپرداخت هستند.
- به محض اینکه حتی یک سکه از یک خرید استفاده شود — هدیه مجازی به کاربر دیگر، تماس صوتی یا تصویری، قاب، باز کردن عکس یا قابلیت دیگری در برنامه — آن خرید قابل بازپرداخت نیست.
- بازپرداخت هرگز از کسی که هدیه شما را دریافت کرده یا از کاربری که از تماس درآمد کسب کرده پس گرفته نمی‌شود. به همین دلیل سکه‌های مصرف‌شده قطعی هستند.
- اگر درخواست بازپرداخت نکنید، سکه‌های خریداری‌شده و استفاده‌نشده در کیف پول Sigo شما باقی می‌مانند و همچنان قابل استفاده هستند.
- سکه‌های تبلیغاتی، پاداش و بازگشت وجه هیچ ارزش پولی ندارند و هرگز به صورت نقدی پرداخت نمی‌شوند.
- بازپرداخت همیشه از طریق App Store یا Google Play به روش پرداخت اصلی بازگردانده می‌شود، هرگز به کارت یا حساب دیگر.

## ۱. دامنه این سیاست

این سیاست برای سکه‌های مجازی خریداری‌شده در برنامه موبایل Sigo برای iOS (App Store) و Android (Google Play) و همچنین سکه‌های تبلیغاتی یا پاداشی که همراه این خریدها اعتبار می‌گیرند، اعمال می‌شود. اشتراک VIP و سایر محصولات فروشگاه مشمول این سیاست نیستند و در بخش ۱۰ جداگانه بررسی می‌شوند.

در این سیاست، «سکه خریداری‌شده» سکه‌ای است که برای آن پول پرداخت کرده‌اید؛ «سکه پاداشی» سکه‌ای است که Sigo به عنوان تبلیغ، پاداش بسته یا بازگشت وجه اضافه کرده است؛ «سکه مصرف‌شده» سکه‌ای است که برای یک قابلیت، هدیه، تماس یا مورد دیگر از کیف پول شما کسر شده است. سکه‌های Sigo اعتبار مجازی پیش‌پرداخت بدون ارزش پولی است: قابل انتقال به شخص دیگر نیست و نمی‌توان آن را به پول نقد تبدیل کرد.

## ۲. قاعده ۲۴ ساعت برای سکه‌های استفاده‌نشده

اگر سکه خریده‌اید و هیچ‌یک از سکه‌های آن خرید استفاده نشده است، می‌توانید ظرف ۲۴ ساعت از تاریخ خرید — با احتساب از زمانی که فروشگاه پرداخت را به حساب شما تأیید می‌کند — خرید را لغو کرده و درخواست بازپرداخت دهید.

قاعده عمداً ساده است: سکه‌ها باید هنوز کامل و دست‌نخورده در کیف پول شما باشند. در صورت احراز شرایط این سیاست، ما بازپرداخت به روش پرداخت اصلی را آغاز می‌کنیم، خرید لغو می‌شود و سکه‌های مشمول بازپرداخت همراه با سکه‌های پاداشی که برای آن خرید اعتبار گرفته‌اند از کیف پول شما حذف می‌شوند.

پس از پایان دوره ۲۴ ساعته، سکه‌های خریداری‌شده دیگر بر اساس این سیاست قابل لغو و بازپرداخت نیستند. اما این سکه‌ها از بین نمی‌روند: تا زمانی که حساب شما فعال است، در کیف پول شما باقی می‌مانند.

## ۳. چه زمانی خرید قابل بازپرداخت نیست

به محض اینکه بخشی از موجودی سکه‌های شما مصرف شود، خرید قطعی شده و قابل بازپرداخت نیست. این موضوع چه سکه‌ها چند دقیقه پیش و چه چند هفته پیش خریده شده باشند و چه یک سکه و چه کل بسته استفاده شده باشد، صدق می‌کند.

دلیل آن فنی نیست. سکه مصرف‌شده پیش از این به شخص دیگری ارزش رسانده است. وقتی هدیه مجازی می‌فرستید، دریافت‌کننده هدیه واقعی از شما را می‌بیند؛ ارزشی که به او یا به سازنده در تماس اعتبار می‌گیرد نیز برای آن‌ها واقعی است. اگر Sigo پس از آن خرید را لغو کند، شخص ثالث بی‌گناه — دریافت‌کننده هدیه یا کاربری که از آن تماس درآمد کسب کرده — به دلیل تصمیمی که در آن نقشی نداشته متضرر یا به ناحق مجازات می‌شود. بنابراین قاعده سخت‌گیرانه است: اگر ممکن است بازپرداخت بخواهید، از این خرید هیچ‌چیز مصرف نکنید.

**مصرف‌هایی که خرید را غیرقابل بازپرداخت می‌کنند از جمله:**

- هدیه‌های مجازی ارسال‌شده به کاربر دیگر در چت، حین تماس یا در پست‌ها؛
- تماس‌های صوتی و تصویری که در آن‌ها به ازای هر دقیقه اتصال سکه کسر می‌شود؛
- قاب آواتار، باز کردن عکس‌های خصوصی، تقویت پروفایل و سایر مواردی که قیمتشان سکه است؛
- هر قابلیت، پاداش یا افزونه دیگری که از کیف پول شما سکه کسر می‌کند.

## ۴. اگر درخواست بازپرداخت نکنید

درخواست بازپرداخت اختیاری است. اگر درخواست نکنید، موجودی شما تغییری نمی‌کند: سکه‌های خریداری‌شده و استفاده‌نشده در کیف پول Sigo شما باقی می‌مانند، ارزششان کامل می‌ماند و هر زمان می‌توانید برای قابلیت‌های مشمول از آن‌ها استفاده کنید.

سکه‌های خریداری‌شده تا زمانی که حساب شما سالم باشد منقضی نمی‌شوند. سکه‌های پاداشی ممکن است طبق شرایط تبلیغاتی منقضی یا پس گرفته شوند، بنابراین بهتر است آن‌ها را در بازه‌ای که هنگام اعتبار اعلام شده استفاده کنید.

می‌توانید موجودی فعلی و تاریخچه خرید، مصرف، هدیه و بازپرداخت را در بخش کیف پول برنامه ببینید. اگر مطمئن نیستید از یک خرید خاص چه مقدار سکه باقی مانده، پیش از مصرف هر چیزی با پشتیبانی تماس بگیرید.

## ۵. سکه‌های پاداشی، تبلیغاتی و بازگشت وجه

سکه‌های تبلیغاتی، پاداش بسته و بازگشت وجه هدیه‌ای از Sigo هستند، نه خرید. این سکه‌ها ارزش پولی ندارند، هرگز به صورت نقدی بازپرداخت نمی‌شوند و به حساب دیگری منتقل نمی‌شوند.

هنگامی که خریدی که سکه پاداشی تولید کرده بازپرداخت شود، سکه‌های پاداشی اعتبارگرفته برای آن همراه با سکه‌های بازپرداخت‌شده حذف می‌شوند. اگر بخشی از سکه‌های پاداشی مصرف شده باشد، Sigo می‌تواند ارزش آن را از مبلغ قابل بازپرداخت کسر کند، یا در صورتی که شرایط تبلیغاتی چنین مقرر کند بازپرداخت را رد کند، و این کار همواره در محدوده قانون قابل اجرا انجام می‌شود.

در صورت برگشت پرداخت، ثبت دعوای پرداخت (chargeback) یا سوءاستفاده از تبلیغات، پاداش‌ها نیز قابل پس‌گرفتن هستند.

## ۶. نحوه درخواست لغو یا بازپرداخت

بازپرداخت‌ها توسط یک تیم پشتیبانی کوچک انجام می‌شود و هر درخواست توسط یک انسان بررسی می‌گردد. برای اینکه درخواست شما بدون تأخیر پردازش شود، مراحل زیر را دنبال کنید.

## ۷. پردازش توسط فروشگاه و مدت زمان

همه پرداخت‌های سکه توسط Apple یا Google انجام می‌شود، نه مستقیماً توسط Sigo. بنابراین هر بازپرداخت نیز از همان فروشگاهی عبور می‌کند که پرداخت را انجام داده است: Apple برای خریدهای iOS و Google برای خریدهای Android. Sigo نمی‌تواند بازپرداخت را به کارت، حساب بانکی یا کیف پول دیگری ارسال کند.

ما بازپرداخت‌های تأییدشده را ظرف ۲ روز کاری پس از اطمینان از مصرف‌نشدن سکه‌ها آغاز می‌کنیم. زمان نمایش پول در صورت‌حساب شما به فروشگاه و بانک شما بستگی دارد و معمولاً ۵ تا ۱۰ روز کاری است؛ برخی روش‌های پرداخت بیشتر طول می‌کشند.

اگر فروشگاه از شما بخواهد خودتان درخواست را ثبت کنید — مثلاً از طریق «گزارش مشکل» در وب‌سایت Apple یا تاریخچه سفارش‌های Google Play — دقیقاً به شما می‌گوییم کجا را کلیک کنید. همچنین می‌توانید هر زمان مستقیماً با فروشگاه تماس بگیرید؛ اگر فروشگاه بازپرداخت را تأیید کند، سکه‌های مشمول از کیف پول شما حذف می‌شوند.

بازپرداخت معمولاً به همان ارز و به همان مبلغ کسرشده شامل مالیات انجام می‌شود. تفاوت نرخ ارز اعمال‌شده توسط بانک شما خارج از کنترل Sigo است.

## ۸. حقوق قانونی شما

هیچ بخشی از این سیاست حقوقی را که بر اساس قوانین الزامی حمایت از مصرف‌کننده در کشور محل اقامت شما دارید محدود یا حذف نمی‌کند. قاعده ۲۴ ساعت تعهدی اضافی و داوطلبانه از سوی Sigo است و جایگزین حقوق قانونی شما نیست و آن‌ها را کاهش نمی‌دهد.

اگر قانون الزامی به شما حق لغو خرید دیجیتال را بدهد، آن حق طبق شرایط و مهلت‌های مقرر در همان قانون همچنان در دسترس است. اگر این سیاست سخاوتمندانه‌تر از قانون باشد — مثلاً با اعطای ۲۴ ساعت برای سکه‌های استفاده‌نشده — همین سیاست اعمال می‌شود. اگر قانون سخاوتمندانه‌تر از این سیاست باشد، قانون مقدم است.

## ۹. خریدهای ناموفق، تکراری یا غیرمجاز

اگر پرداخت کرده‌اید اما سکه‌ها هرگز نرسیده‌اند، بسته یکسان دو بار از حساب شما کسر شده، یا خریدی را نمی‌شناسید، فوراً با پشتیبانی به نشانی support@litxtech.com تماس بگیرید. ما تراکنش را همراه فروشگاه بررسی می‌کنیم و اگر خرید تحویل نشده باشد، سکه‌ها را بازیابی یا بازپرداخت می‌کنیم.

اگر گمان می‌کنید شخص دیگری بدون اجازه از حساب یا روش پرداخت شما استفاده کرده است، رمز عبور را تغییر دهید، از همه دستگاه‌ها خارج شوید و با ما تماس بگیرید. اگر سکه‌ها هنوز مصرف نشده باشند، معمولاً می‌توانیم در بازپرداخت و امن‌سازی حساب کمک کنیم.

اگر کارت شما کسر شده و بدون تماس با ما ابتدا در بانک دعوای پرداخت ثبت کرده‌اید، ما با فروشگاه و بانک همکاری خواهیم کرد. توجه داشته باشید که اگر حسابی سکه‌هایی را مصرف کرده باشد که بعداً برگشت داده شده‌اند، Sigo می‌تواند حساب را تعلیق کند و ارزش هدایا یا تماس‌های ارائه‌شده به کاربران دیگر را تا حد مجاز قانون پس بگیرد.

## ۱۰. اشتراک VIP و سایر محصولات

VIP یک اشتراک تمدیدشونده است، نه بسته سکه. صورت‌حساب و تمدید آن توسط App Store یا Google Play انجام می‌شود و لغو آن نیز از همان فروشگاه است — هرگز با حذف برنامه یا حساب شما انجام نمی‌شود.

درخواست بازپرداخت اشتراک VIP تابع قوانین فروشگاه و قوانین الزامی حمایت از مصرف‌کننده است و صفحات VIP ما نحوه لغو، مدیریت و بازیابی خرید را توضیح می‌دهد. این سیاست لغو و بازپرداخت فقط برای سکه‌ها اعمال می‌شود و حقوق شما را در مورد اشتراک تغییر نمی‌دهد.

## ۱۱. حذف حساب

حذف حساب Sigo شما کیف پول، سکه‌ها و تاریخچه خرید را به طور دائمی حذف می‌کند. پس از حذف حساب، سکه‌های استفاده‌نشده قابل بازپرداخت نیستند، زیرا موجودی برای بررسی دیگر وجود ندارد.

اگر برای سکه‌های استفاده‌نشده بازپرداخت می‌خواهید، پیش از حذف حساب و در حالی که سکه‌ها هنوز در کیف پول هستند درخواست دهید.

## ۱۲. تقلب، سوءاستفاده و تغییرات این سیاست

Sigo می‌تواند بازپرداخت را رد کند و در صورت لزوم حساب را تعلیق یا مسدود کند، اگر به طور معقول باور داشته باشد درخواستی متقلبانه یا سوءاستفاده‌گرانه است — مثلاً درخواست‌های مکرر برای یک خرید، رسیدهای جعلی، سوءاستفاده از chargeback، فروش مجدد سکه، استفاده از روش پرداخت سرقتی، یا خرید توسط یا برای افراد زیر سن قانونی.

ما می‌توانیم این سیاست را برای بازتاب تغییرات برنامه، فروشگاه‌ها یا قانون به‌روزرسانی کنیم. تاریخ «به‌روزرسانی» در بالای این صفحه آخرین بازنگری را نشان می‌دهد و نسخه‌ای که هنگام خرید شما معتبر بوده برای همان خرید اعمال می‌شود. تغییرات مهم پیش از اجرا در برنامه یا از طریق ایمیل اطلاع داده می‌شوند.

این سیاست تابع قوانین انگلستان و ولز است، بدون آنکه به حمایت‌های الزامی قابل اعمال برای شما در محل اقامتتان خللی وارد کند.

پرسش‌ها درباره خرید یا این سیاست را می‌توانید به support@litxtech.com ارسال کنید. Sigo توسط LITXTECH LTD، شماره شرکت 16745093، ثبت‌شده در انگلستان و ولز، به نشانی 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom منتشر می‌شود.

## چهار گام برای درخواست بازپرداخت

1. **از ایمیل ثبت‌شده خود با ما تماس بگیرید** — از نشانی ایمیلی که به حساب Sigo شما متصل است به support@litxtech.com بنویسید، یا در برنامه به تنظیمات → راهنما بروید. درخواست از نشانی‌های نامرتبط قابل بررسی نیست.
2. **رسید فروشگاه یا شماره سفارش را بفرستید** — رسیدی را که از App Store یا Google Play دریافت کرده‌اید، یا شماره سفارش، تاریخ خرید، نام بسته و Apple ID یا حساب Google استفاده‌شده برای پرداخت را همراه کنید.
3. **تا زمانی که پاسخ دهیم سکه‌ها را مصرف نکنید** — در طول بررسی درخواست، سکه‌ها را دست‌نخورده بگذارید. اگر پیش از پایان بررسی حتی یک سکه از آن خرید مصرف شود، خرید غیرقابل بازپرداخت می‌شود.
4. **تصمیم و بازپرداخت را دریافت کنید** — ما ظرف ۲ روز کاری پاسخ می‌دهیم. در صورت تأیید، بازپرداخت را از طریق همان فروشگاه آغاز می‌کنیم؛ پول بسته به بانک شما معمولاً ظرف ۵ تا ۱۰ روز کاری به روش پرداخت اصلی بازمی‌گردد.

> **مشتریان اتحادیه اروپا و بریتانیا.** اگر مصرف‌کننده‌ای در اتحادیه اروپا یا بریتانیا هستید، معمولاً ۱۴ روز برای لغو خرید محتوای دیجیتال دارید، مگر اینکه ارائه پیش از آن با رضایت صریح شما و با آگاهی از از بین رفتن حق لغو آغاز شده باشد. قاعده ۲۴ ساعته ما برای سکه‌های استفاده‌نشده در کنار این حقوق اعمال می‌شود و هرگز آن‌ها را حذف نمی‌کند.

## درباره بازپرداخت سؤالی دارید؟

تیم پشتیبانی ما هر پیام را می‌خواند و ظرف ۲ روز کاری پاسخ می‌دهد. از ایمیلی که به حساب شما متصل است برای ما بنویسید: support@litxtech.com

### آیا برای سکه‌هایی که به عنوان هدیه فرستاده‌ام می‌توانم بازپرداخت بگیرم؟

خیر. هدیه به محض ارسال مصرف‌شده محسوب می‌شود و در صورت پس گرفتن، دریافت‌کننده متضرر می‌شود. خریدی که سکه‌های آن مصرف شده — برای هدیه، تماس یا قابلیت‌های دیگر — قابل بازپرداخت نیست.

### چه مدت می‌توانم درخواست بازپرداخت بدهم؟

سکه‌های خریداری‌شده و استفاده‌نشده تا ۲۴ ساعت از تاریخ خرید قابل بازپرداخت هستند. پس از ۲۴ ساعت، خرید دیگر طبق این سیاست قابل لغو یا بازپرداخت نیست، اما سکه‌ها در کیف پول شما باقی می‌مانند و همچنان قابل استفاده هستند.

### چگونه برای سکه‌های استفاده‌نشده درخواست بازپرداخت بدهم؟

از نشانی ثبت‌شده خود با رسید یا شماره سفارش App Store یا Google Play، تاریخ خرید و نام بسته به support@litxtech.com ایمیل بزنید. تا زمانی که ما پاسخ دهیم — معمولاً ظرف ۲ روز کاری — سکه‌ها را مصرف نکنید.

### اگر بازپرداخت بگیرم سکه‌های پاداشی چه می‌شوند؟

سکه‌های پاداشی، تبلیغاتی و بازگشت وجه به صورت نقدی بازپرداخت نمی‌شوند. وقتی خریدی بازپرداخت می‌شود، سکه‌های پاداشی اعتبارگرفته برای آن از کیف پول شما حذف می‌شوند؛ اگر مصرف شده باشند، ارزش آن‌ها ممکن است از مبلغ بازپرداخت کسر شود.

### بازپرداخت چقدر طول می‌کشد؟

ما بازپرداخت‌های تأییدشده را ظرف ۲ روز کاری آغاز می‌کنیم. پول بسته به App Store، Google Play و بانک شما معمولاً ظرف ۵ تا ۱۰ روز کاری به روش پرداخت اصلی بازمی‌گردد.

### سکه‌های من بعد از ۲۴ ساعت هنوز در کیف پول است. آیا از بین می‌رود؟

خیر. سکه‌های خریداری‌شده و استفاده‌نشده تا زمانی که حساب فعال است در کیف پول شما می‌مانند و ارزششان کامل است. فقط دیگر نمی‌توان آن‌ها را طبق این سیاست به بازپرداخت نقدی تبدیل کرد.$rp_fa$)
) as v(locale, title, body_md)
where p.slug = 'refund-policy'
on conflict (policy_id, locale) do update
set title = excluded.title,
    body_md = excluded.body_md,
    updated_at = now();
