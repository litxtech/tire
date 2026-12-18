-- Sigo Cancellation & Refund Policy: web banka / lisanslı ödeme kuruluşu ödemeleri (banka havalesi, kart, e-cüzdan) ve genişletilmiş 16 bölümlü uzun metin.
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
  ('en', 'Cancellation & Refund Policy', $rp_en$This Cancellation & Refund Policy explains when a Sigo coin purchase can be cancelled and refunded, how the 24-hour rule works for coins you have not spent, why a purchase from which any coin has already been spent — on a virtual gift to another user, a call or any other in-app feature — cannot be refunded, and how refunds work for coins bought inside the app through the App Store or Google Play and for coins bought on our website through a bank or licensed payment institution. It should be read together with our Terms of Service.

**The short version**

- Purchased coins that are still untouched in your wallet can be cancelled and refunded within 24 hours of the purchase date.
- Once any coin from a purchase is spent — a virtual gift to another user, a voice or video call, a frame, a photo unlock or any other in-app feature — that purchase is non-refundable.
- A refund is never taken back from the person who received your gift or from the user who earned on a call. That is exactly why spent coins are final.
- If you do not request a refund, unspent purchased coins simply stay in your Sigo wallet and remain available for you to use.
- Promotional, bonus and cashback coins have no cash value and are never paid out in cash.
- Refunds always go back to the original payment method — through the App Store or Google Play, or through the bank or payment institution that processed your web payment — never to another card, bank account or person.

## 1. Scope of this policy

This policy applies to virtual coins purchased inside the Sigo mobile app for iOS (App Store) and Android (Google Play), and to coins purchased on our website at sigochat.com where the payment is collected by a bank or licensed payment institution, together with any promotional or bonus coins credited with those purchases. It does not cover VIP subscriptions or other store products, which are dealt with separately in section 13.

In this policy, “purchased coins” means coins you paid for; “bonus coins” means coins Sigo added as a promotion, bundle bonus or cashback; “spent coins” means any coins that were deducted from your wallet for a feature, gift, call or other item. Sigo coins are prepaid virtual credit with no cash value: they cannot be transferred to another person and cannot be cashed out.

## 2. How you can pay: app stores and web bank payments

You can buy Sigo coins in two ways. Inside the Sigo mobile app, the purchase is processed by the App Store (iOS) or Google Play (Android). On our website at sigochat.com, coin purchases can also be paid by card, bank transfer or another method shown at checkout, collected by the bank or licensed payment institution that processes the payment for Sigo.

When you pay on our website, the payment is handled by a bank or a licensed payment institution (for example a payment service provider, e-wallet or local payment method provider) acting on Sigo’s behalf. The name of that bank or payment institution may appear on your card or bank statement next to the Sigo order. Its role is limited to collecting and, where needed, returning your payment; the coins are credited to your Sigo wallet and remain subject to this policy.

**Depending on your country, web payments on sigochat.com may include:**

- credit and debit card payments (Visa, Mastercard and local card schemes);
- bank transfers and instant bank transfers offered at checkout;
- payments through licensed payment institutions, e-wallets and local payment methods;
- any other method shown as available at the checkout on our website.

## 3. The 24-hour rule for unspent coins

If you have purchased coins and not a single coin from that purchase has been spent, you may cancel the purchase and request a refund within 24 hours of the purchase date, counted from the moment the App Store or Google Play, or for a web payment the bank or payment institution, confirms the payment to your account.

The rule is deliberately simple: the coins must still be in your wallet, whole and untouched. When the conditions in this policy are met, we initiate the refund to the original payment method, the purchase is cancelled, and the coins covered by the refund are removed from your wallet together with any bonus coins credited for that purchase.

After the 24-hour window has passed, purchased coins can no longer be cancelled and refunded under this policy. They do not disappear: they stay in your wallet for as long as your account remains active.

## 4. When a purchase is not refundable

Once any part of your coin balance has been spent, the purchase is final and non-refundable. This applies whether the coins were bought minutes ago or weeks ago, whether one coin or the whole package was used, and whether the purchase was made inside the app or on our website.

The reason is not a technicality. A spent coin has already delivered something of value to someone else. When you send a virtual gift, the person who receives it sees a real gift from you; the value credited to them, or to a creator on a call, is real to them too. If Sigo reversed the purchase afterwards, an innocent third person — the gift recipient or the user who earned from that call — would be left out of pocket or unfairly penalised for a decision they had no part in. That is why the rule is strict: spend nothing from a purchase if you may want a refund.

**Spending that makes a purchase non-refundable includes, for example:**

- virtual gifts sent to another user in a chat, on a call or on a post;
- voice and video calls, where coins are charged per minute of connected time;
- avatar frames, private photo unlocks, profile boosts and any other coin-priced item;
- any other feature, reward or extra that deducts coins from your wallet.

## 5. If you do not request a refund

Requesting a refund is optional. If you do not ask for one, nothing happens to your balance: unspent purchased coins stay in your Sigo wallet, keep their full value and can be used at any time on any feature they cover.

Purchased coins do not expire while your account is in good standing. Bonus coins may expire or be withdrawn under their promotional terms, so it is best to use them within any period shown when they were credited.

You can check your current balance and the history of purchases, spends, gifts and refunds in the wallet section of the app. If you are unsure how many coins remain from a particular purchase, contact support before spending anything.

## 6. Bonus, promotional and cashback coins

Promotional coins, package bonuses and cashback are a gift from Sigo, not a purchase. They have no cash value, are never refunded in cash and are not transferred to another account.

When a purchase that earned bonus coins is refunded, the bonus coins credited for it are removed together with the refunded coins. If some bonus coins were already spent, Sigo may offset their value against the refundable amount, or decline the refund where the terms of the promotion say so, always within the limits of applicable law.

Bonuses may also be reversed if a payment is reversed, a chargeback is filed, a bank or payment institution recalls a transfer or a promotion is abused.

## 7. How to request a cancellation or refund

Refunds are handled by a small support team and every request is reviewed by a person. Please follow these steps so your request can be processed without delay.

For a web purchase paid through a bank or payment institution, include the order number, the amount, the date and the payment reference shown on your bank statement or confirmation message instead of a store receipt. Never send us your full card number, card PIN or online banking password.

## 8. App store purchases: processing and timing

Coin purchases made inside the Sigo mobile app are processed by Apple or Google, not by Sigo directly. Refunds for those purchases therefore also travel back through the store that handled the payment: Apple for iOS purchases and Google for Android purchases. Sigo cannot send a store refund to a different card, bank account or wallet. Purchases paid on our website through a bank or payment institution are covered separately in section 9.

We initiate approved refunds within 2 business days of confirming that the coins are unspent. The time until the money appears on your statement depends on the store and your bank and is typically 5–10 business days; some payment methods take longer.

If the store requires you to submit the request directly — for example through “Report a Problem” on Apple’s website or the Google Play order history — we will tell you exactly where to click. You may also contact the store yourself at any time; where the store approves a refund, the coins covered by it are removed from your wallet.

Refunds are normally issued in the same currency and for the amount charged, including taxes. Currency exchange differences applied by your bank are outside Sigo’s control.

## 9. Web bank and payment institution refunds

If you paid for coins on our website through a bank or payment institution, your refund is sent back through the same payment route. Once we confirm that the coins from that purchase are still unspent and approve the request, we initiate the refund to the original card, bank account or e-wallet used for the purchase. We never send a refund to a different card, IBAN or e-wallet, or to another person’s account.

We initiate approved web refunds within 2 business days of confirming that the coins are unspent. How quickly the money reaches you depends on your bank and the payment institution involved: card refunds usually take 5–10 business days, and bank transfers can take up to 14 business days, especially if the payment passes through intermediary banks. Your bank may show the reversal as pending before the funds are finally credited to your available balance.

If the card, bank account or e-wallet used for the original payment has been closed, expired or is no longer able to receive a refund, contact support. After we verify your identity and the payment, we will agree a secure way to return the money, normally by transfer to a bank account held in your own name.

Sigo does not charge a fee for refunding an approved purchase. Fees charged by your own bank, card issuer, card scheme or payment institution — for example currency conversion costs or transfer fees — are set and kept by them and are not refundable by Sigo. Refunds are issued for the amount charged, including taxes, in the same currency as the original payment.

## 10. Chargebacks and bank disputes

A chargeback is a request you make to your card issuer or bank to reverse a card or bank payment. If you do not recognise a charge on your statement from sigochat.com or from a payment provider shown at checkout, please contact support@litxtech.com first: most payment problems, including duplicate or failed payments, can be resolved faster by us.

For web payments we cooperate with the bank or payment institution that processed the payment and with the relevant card scheme, and we provide the order and delivery records needed to review a dispute. While a chargeback or bank investigation is open, we may temporarily place the disputed coins on hold or restrict the related balance, and we may share transaction data with the bank, the payment institution and the card scheme to the extent necessary to answer the dispute.

If a chargeback is decided in your favour for a purchase from which coins were already spent, any unspent coins from that purchase are removed, and the value already delivered to other users through gifts or calls may be recovered from your balance or account where the law allows. Opening a chargeback instead of contacting us does not take away your rights, and this policy does not limit any statutory right you have.

## 11. Your statutory rights

Nothing in this policy limits or excludes any right you have under mandatory consumer protection law in your country of residence. The 24-hour rule is an additional, voluntary commitment by Sigo; it does not replace or reduce your legal rights.

Where mandatory law gives you a right to cancel a digital purchase, that right remains available under the conditions and time limits set by that law. Where this policy is more generous than the law — for example by allowing 24 hours for unspent coins — this policy applies. Where the law is more generous than this policy, the law prevails.

These rights apply equally whether you bought coins inside the app or on our website through a bank or licensed payment institution.

## 12. Failed, duplicate or unauthorised payments

If you paid but the coins never arrived, the same package was charged twice, or you do not recognise a purchase, contact support immediately at support@litxtech.com. We will check the transaction with the store or, for a web payment, with the bank or payment institution that processed it and, where the purchase was not delivered, restore the coins or refund them.

If you believe someone else used your account or payment method without permission, change your password, sign out of all devices and contact us. Where the coins are still unspent, we can usually help by refunding them and securing the account.

If your card or bank account was charged and you start a chargeback instead of contacting us first, we will cooperate with the store, the bank or payment institution and the relevant card scheme. Please note that after an account has spent coins that were later charged back, Sigo may suspend the account and may recover the value of gifts or calls already delivered to other users, to the extent the law allows.

## 13. VIP subscriptions and other products

VIP is a recurring subscription, not a coin package. Purchases made inside the app are billed and renewed by the App Store or Google Play, and the subscription is cancelled through the same store — never by deleting the app or your account.

Refund requests for a VIP subscription are governed by the store’s rules and applicable consumer law, and our VIP pages explain how to cancel, manage and restore a purchase. This Cancellation & Refund Policy applies only to coins and does not change any right you have regarding a subscription.

## 14. Account deletion

Deleting your Sigo account permanently removes your wallet, your coins and your purchase history. Unspent coins cannot be refunded after the account has been deleted, because the balance no longer exists to verify.

If you want a refund for unspent coins, request it before you delete your account, while the coins are still in your wallet.

If you made a web purchase through a bank or payment institution, we keep the transaction records required for accounting, tax and dispute purposes even after your account is deleted, as explained in our Privacy Policy.

## 15. Identity verification and records

To protect customers from fraud, support may ask you to confirm that you own the Sigo account and the payment method used for the purchase — for example by writing from the email address linked to your account, by providing the order number or a masked copy of the receipt or bank statement, or by answering security questions. We never ask for your full card number, card PIN, password, one-time code or online banking credentials, and you should never send them to anyone.

Sigo keeps records of purchases, spends, refunds, bank and payment institution references and dispute correspondence for as long as needed to handle refunds, chargebacks and legal, tax or accounting obligations. Personal data is processed as described in our Privacy Policy.

## 16. Fraud, abuse and changes to this policy

Sigo may refuse a refund and, where appropriate, suspend or close an account if it reasonably believes that a request is fraudulent or abusive — for example repeated refund requests for the same purchase, forged receipts, chargeback abuse, misuse of bank transfers or payment institution accounts, resale of coins, use of stolen payment methods, or purchases made by or for a minor.

We may update this policy to reflect changes to the app, the stores, the web checkout, the payment institutions or the law. The “Updated” date at the top of this page shows the latest revision, and the version in force when you purchased is the one that applies to that purchase. Material changes are announced in the app or by email before they take effect.

This policy is governed by the laws of England and Wales, without affecting mandatory protections available to you where you live.

Questions about a purchase or this policy are welcome at support@litxtech.com. Sigo is published by LITXTECH LTD, company no. 16745093, registered in England and Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Four steps to request a refund

1. **Contact us from your registered email** — Write to support@litxtech.com from the email address linked to your Sigo account, or open Settings → Help in the app. For a web purchase you can also reply to the payment confirmation email you received. A request from an unrelated address cannot be verified.
2. **Send the receipt or order details** — Include the receipt or order number you received from the App Store or Google Play, or, for a web payment, the order number and the payment confirmation from the bank or payment institution, together with the purchase date, the package or amount and the Apple ID, Google account, email address or payment reference used.
3. **Keep the coins unspent until we reply** — Leave the coins untouched while the request is open. If any coin from the purchase is spent before the review is complete, the purchase becomes non-refundable.
4. **Receive our decision and the refund** — We reply within 2 business days. If the request is approved, we initiate the refund through the same store or, for a web payment, send it back through the same bank or payment institution to the card, bank account or e-wallet you paid with. The money returns to your original payment method, usually within 5–10 business days for stores and cards and up to 14 business days for bank transfers, depending on your bank.

> **EU and UK customers.** If you are a consumer in the European Union or the United Kingdom, you normally have 14 days to withdraw from a digital content purchase unless supply began with your prior express consent and acknowledgement that your right to withdraw is lost. Our 24-hour unspent-coin rule runs in addition to these rights and never takes them away, for app store purchases and for web payments through banks or payment institutions alike.

## Questions about a refund?

Our support team reads every message and replies within 2 business days. Write to us from the email linked to your account: support@litxtech.com

### Can I get a refund for coins I already sent as a gift?

No. A gift is spent the moment it is delivered, and the person who received it would be harmed by a reversal. Purchases from which any coins have been spent — on gifts, calls or any other feature — are non-refundable.

### How long do I have to request a refund?

Purchased coins that are still unspent can be refunded within 24 hours of the purchase date. After 24 hours the purchase can no longer be cancelled or refunded under this policy, but the coins stay in your wallet and remain usable.

### How do I request a refund for unspent coins?

Email support@litxtech.com from your registered address with the App Store or Google Play receipt or order number or, for a web payment, the order number and payment confirmation from your bank or payment institution, the purchase date and the package name. Keep the coins unspent until we reply, usually within 2 business days.

### What happens to bonus coins if I get a refund?

Bonus, promotional and cashback coins are not refunded in cash. When a purchase is refunded, the bonus coins credited for it are removed from your wallet; if they were already spent, their value may be offset against the refund.

### How long does the refund take?

We initiate approved refunds within 2 business days. For app store purchases the money returns through the App Store or Google Play, usually within 5–10 business days. For web payments we send the refund through the same bank or payment institution: card refunds usually take 5–10 business days and bank transfers up to 14 business days, depending on your bank.

### My coins are still in my wallet after 24 hours. Will they disappear?

No. Unspent purchased coins stay in your wallet for as long as your account is active and keep their full value. They simply can no longer be exchanged for a cash refund under this policy.

### Can I buy coins on the sigochat.com website by card or bank transfer?

Yes. Where a web checkout is offered on sigochat.com, you can pay by card, bank transfer or another method shown at checkout. The payment is collected by the bank or licensed payment institution that processes it for Sigo, and the coins are credited to your Sigo wallet once the payment is confirmed.

### How do web bank refunds work?

If you paid on our website and the coins are still unspent, we send the refund back through the same bank or payment institution to the original card, bank account or e-wallet. We never refund to a different card, IBAN or person. Approved web refunds are initiated within 2 business days.

### How long does a bank or card refund take?

Card refunds usually arrive within 5–10 business days, and bank transfers can take up to 14 business days depending on your bank and any intermediary banks. Your bank may show the reversal as pending before the money is credited.

### Can you refund my web payment to a different IBAN or card?

No. Refunds always go back to the original payment method. If that card or account has been closed, contact support; after we verify your identity and the payment, we will agree a secure way to return the money, normally to a bank account in your own name.$rp_en$),
  ('tr', 'İptal ve İade Politikası', $rp_tr$Bu İptal ve İade Politikası, bir Sigo coin satın alımının ne zaman iptal edilip iade alınabileceğini, harcanmamış coinler için 24 saatlik kuralın nasıl işlediğini, herhangi bir coinin harcandığı bir satın alımın — başka bir kullanıcıya sanal hediye, arama veya başka bir uygulama içi özellik — neden iade edilemeyeceğini ve uygulama içinden App Store ya da Google Play üzerinden alınan coinler ile web sitemizden banka veya lisanslı ödeme kuruluşu aracılığıyla alınan coinlerin iadelerinin nasıl işlediğini açıklar. Kullanım Şartları ile birlikte okunmalıdır.

**Kısa özet**

- Cüzdanında henüz dokunulmamış, harcanmamış satın alınmış coinler, satın alma tarihinden itibaren 24 saat içinde iptal edilip iade alınabilir.
- Bir satın alımdan herhangi bir coin harcandığında — başka bir kullanıcıya sanal hediye, sesli veya görüntülü arama, çerçeve, fotoğraf kilidi açma ya da başka bir uygulama içi özellik — o satın alma iade edilemez.
- İade, hediyeni alan kişiden veya aramadan kazanan kullanıcıdan asla geri alınmaz. Harcanan coinlerin kesin olmasının nedeni tam olarak budur.
- İade talep etmezsen, harcanmamış satın alınmış coinler Sigo cüzdanında kalır ve kullanımına açık olmaya devam eder.
- Promosyon, bonus ve geri ödeme coinlerinin nakit değeri yoktur ve asla nakit olarak ödenmez.
- İadeler her zaman ilk ödeme yöntemine gider — App Store veya Google Play üzerinden ya da web ödemeni işleyen banka veya ödeme kuruluşu üzerinden — asla başka bir karta, banka hesabına veya kişiye değil.

## 1. Bu politikanın kapsamı

Bu politika, iOS (App Store) ve Android (Google Play) için Sigo mobil uygulaması içinden satın alınan sanal coinler ile sigochat.com web sitemizden banka veya lisanslı bir ödeme kuruluşu tarafından ödemesi tahsil edilen coinler ve bu satın alımlarla verilen promosyon ya da bonus coinler için geçerlidir. VIP abonelikleri ve diğer mağaza ürünlerini kapsamaz; bunlar 13. bölümde ayrıca ele alınır.

Bu politikada “satın alınmış coin”, bedelini ödediğin coinleri; “bonus coin”, Sigo’nun promosyon, paket bonusu veya geri ödeme olarak eklediği coinleri; “harcanmış coin” ise bir özellik, hediye, arama veya başka bir ürün için cüzdanından düşülen coinleri ifade eder. Sigo coinleri nakit değeri olmayan ön ödemeli sanal kredidir: başka bir kişiye devredilemez ve nakde çevrilemez.

## 2. Ödeme yöntemleri: uygulama mağazaları ve web banka ödemeleri

Sigo coinleri iki şekilde satın alabilirsin. Sigo mobil uygulaması içinde satın alma App Store (iOS) veya Google Play (Android) tarafından işlenir. sigochat.com web sitemizde coin satın alımları ayrıca kart, banka havalesi veya ödeme sırasında gösterilen başka bir yöntemle, Sigo adına ödemeyi işleyen banka veya lisanslı ödeme kuruluşu tarafından tahsil edilerek ödenebilir.

Web sitemizden ödeme yaptığında ödeme, Sigo adına hareket eden bir banka veya lisanslı ödeme kuruluşu (örneğin bir ödeme hizmeti sağlayıcısı, e-cüzdan veya yerel ödeme yöntemi sağlayıcısı) tarafından yürütülür. Bu banka veya ödeme kuruluşunun adı kart veya banka ekstrendeki Sigo siparişinin yanında görünebilir. Rolü yalnızca ödemeni tahsil etmek ve gerektiğinde geri göndermekle sınırlıdır; coinler Sigo cüzdanına yüklenir ve bu politikaya tabi kalır.

**Ülkene bağlı olarak sigochat.com üzerindeki web ödemeleri şunları içerebilir:**

- kredi ve banka kartı ödemeleri (Visa, Mastercard ve yerel kart şemaları);
- banka havaleleri ve ödeme sırasında sunulan anlık banka transferleri;
- lisanslı ödeme kuruluşları, e-cüzdanlar ve yerel ödeme yöntemleri aracılığıyla ödemeler;
- web sitemizdeki ödeme ekranında mevcut olarak gösterilen diğer herhangi bir yöntem.

## 3. Harcanmamış coinler için 24 saatlik kural

Coin satın aldıysan ve bu satın alımdan tek bir coin bile harcanmadıysa, satın alma işlemini iptal edip App Store ya da Google Play’in — web ödemesinde banka veya ödeme kuruluşunun — ödemeyi hesabına onayladığı andan itibaren 24 saat içinde iade talep edebilirsin.

Kural bilerek basittir: coinler hâlâ cüzdanında, eksiksiz ve el değmemiş olmalıdır. Bu politikadaki koşullar sağlandığında iadeyi asıl ödeme yöntemine başlatırız, satın alım iptal edilir ve iade kapsamındaki coinler, o satın alım için verilen bonus coinlerle birlikte cüzdanından çıkarılır.

24 saatlik süre geçtikten sonra satın alınmış coinler bu politika kapsamında artık iptal edilip iade edilemez. Yine de kaybolmazlar: hesabın açık olduğu sürece cüzdanında kalırlar.

## 4. Satın alımın iade edilemeyeceği durumlar

Coin bakiyenin herhangi bir kısmı harcandığında satın alma kesinleşir ve iade edilemez. Bu durum, coinlerin dakikalar önce mi yoksa haftalar önce mi alındığına, bir coinin mi yoksa tüm paketin mi kullanıldığına ve satın alımın uygulama içinden mi yoksa web sitemizden mi yapıldığına bakılmaksızın geçerlidir.

Bunun nedeni teknik bir ayrıntı değildir. Harcanan coin, başka birine çoktan bir değer ulaştırmıştır. Sanal bir hediye gönderdiğinde, hediyeyi alan kişi senden gerçek bir hediye görür; ona ya da bir aramada içerik üreticisine yazılan değer onlar için de gerçektir. Sigo satın alımı sonradan geri alsaydı, masum bir üçüncü kişi — hediyeyi alan ya da o aramadan kazanan kullanıcı — hiç dahli olmadığı bir karar yüzünden mağdur olur veya cezalandırılmış hissederdi. Kuralın sıkı olmasının nedeni budur: iade isteyebileceğin bir satın alımdan hiçbir coin harcama.

**Satın alımı iade edilemez kılan harcamalara örnekler:**

- sohbette, aramada veya gönderide başka bir kullanıcıya gönderilen sanal hediyeler;
- bağlı kalınan süre için dakika başına coin ücretlendirilen sesli ve görüntülü aramalar;
- avatar çerçeveleri, özel fotoğraf açma, profil öne çıkarma ve coin ile satılan diğer öğeler;
- cüzdanından coin düşen her türlü özellik, ödül veya ekstra.

## 5. İade talep etmezsen ne olur?

İade talep etmek isteğe bağlıdır. Talep etmezsen bakiyende bir değişiklik olmaz: harcanmamış satın alınmış coinler Sigo cüzdanında kalır, tam değerini korur ve kapsadıkları her özellik için istediğin zaman kullanılabilir.

Satın alınmış coinler, hesabın iyi durumda olduğu sürece sona ermez. Bonus coinler ise promosyon şartlarına göre sona erebilir veya geri alınabilir; bu yüzden onları hesaba eklendiği anda gösterilen süre içinde kullanmak en iyisidir.

Güncel bakiyeni ve satın alma, harcama, hediye ve iade geçmişini uygulamanın cüzdan bölümünden görebilirsin. Belirli bir satın alımdan kaç coin kaldığından emin değilsen bir şey harcamadan önce destekle iletişime geç.

Güncel bakiyeni ve satın alım, harcama, hediye ve iade geçmişini uygulamanın cüzdan bölümünden kontrol edebilirsin. Belirli bir satın alımdan ne kadar coin kaldığından emin değilsen, herhangi bir şey harcamadan önce destek ekibine yaz.

## 6. Bonus, promosyon ve geri ödeme coinleri

Promosyon coinleri, paket bonusları ve geri ödemeler Sigo’nun bir hediyesidir, satın alım değildir. Nakit değerleri yoktur, asla nakden iade edilmez ve başka bir hesaba aktarılmaz.

Bonus coin kazandıran bir satın alım iade edildiğinde, o satın alım için verilen bonus coinler de iade edilen coinlerle birlikte çıkarılır. Bonus coinlerin bir kısmı harcanmışsa Sigo bunların değerini iade tutarından mahsup edebilir veya promosyon şartları bunu öngörüyorsa iadeyi reddedebilir; bu her zaman yürürlükteki hukukun sınırları içinde yapılır.

Bir ödeme geri alınırsa, ters ibraz başlatılırsa, banka veya ödeme kuruluşu bir havaleyi geri çağırırsa ya da bir promosyon kötüye kullanılırsa bonuslar da geri alınabilir.

## 7. İptal veya iade nasıl talep edilir?

İadeler küçük bir destek ekibi tarafından yürütülür ve her talep bir kişi tarafından incelenir. Talebinin gecikmeden işleme alınması için lütfen şu adımları izle.

Banka veya ödeme kuruluşu aracılığıyla ödenen bir web satın alımı için mağaza fişi yerine sipariş numarasını, tutarı, tarihi ve banka ekstrende ya da onay mesajında görünen ödeme referansını ekle. Bize asla tam kart numaranı, kart PIN’ini veya internet bankacılığı şifreni gönderme.

## 8. Uygulama mağazası satın alımları: işlem ve süreler

Sigo mobil uygulaması içinden yapılan coin satın alımları doğrudan Sigo tarafından değil, Apple veya Google tarafından işlenir. Bu nedenle bu satın alımların iadeleri de ödemeyi işleyen mağaza üzerinden geri döner: iOS satın alımları için Apple, Android satın alımları için Google. Sigo mağaza iadesini farklı bir karta, banka hesabına veya cüzdana gönderemez. Web sitemizden banka veya ödeme kuruluşu aracılığıyla ödenen satın alımlar 9. bölümde ayrıca ele alınır.

Onaylanan iadeleri, coinlerin harcanmadığını doğruladıktan sonra 2 iş günü içinde başlatırız. Paranın ekstrene yansıması mağazaya ve bankana bağlıdır ve genellikle 5–10 iş günü sürer; bazı ödeme yöntemlerinde daha uzun olabilir.

Mağaza talebi doğrudan senin iletmeni istiyorsa — örneğin Apple’ın web sitesindeki “Sorun Bildirin” ya da Google Play sipariş geçmişi üzerinden — tam olarak nereye tıklaman gerektiğini sana söyleriz. Mağazayla istediğin zaman kendin de iletişime geçebilirsin; mağazanın onayladığı iadede kapsanan coinler cüzdanından çıkarılır.

İadeler normalde aynı para biriminde ve vergiler dahil tahsil edilen tutar üzerinden yapılır. Bankanın uyguladığı kur farkları Sigo’nun kontrolü dışındadır.

## 9. Web banka ve ödeme kuruluşu iadeleri

Coinleri web sitemizden bir banka veya ödeme kuruluşu aracılığıyla ödediysen, iaden aynı ödeme güzergâhından geri gönderilir. Bu satın alımdaki coinlerin hâlâ harcanmamış olduğunu doğrulayıp talebi onayladığımızda, iadeyi satın almada kullanılan orijinal karta, banka hesabına veya e-cüzdana başlatırız. İadeyi asla farklı bir karta, IBAN’a veya e-cüzdana ya da başka bir kişinin hesabına göndermeyiz.

Onaylanan web iadelerini, coinlerin harcanmamış olduğunu doğruladıktan sonra 2 iş günü içinde başlatırız. Paranın eline ulaşma süresi bankana ve ilgili ödeme kuruluşuna bağlıdır: kart iadeleri genellikle 5–10 iş günü sürer, banka havaleleri ise özellikle ödeme aracı bankalardan geçtiyse 14 iş gününe kadar sürebilir. Bankan, para kullanılabilir bakiyene geçmeden önce iadeyi beklemede gösterebilir.

Orijinal ödemede kullanılan kart, banka hesabı veya e-cüzdan kapatılmış, süresi dolmuş ya da iade alamaz durumdaysa destek ekibine yaz. Kimliğini ve ödemeyi doğruladıktan sonra, parayı güvenli bir şekilde iade etme yolunu birlikte kararlaştırırız; bu genellikle kendi adına kayıtlı bir banka hesabına transferdir.

Sigo, onaylanan bir satın alımın iadesi için ücret almaz. Kendi bankanın, kart düzenleyicinin, kart şemasının veya ödeme kuruluşunun aldığı ücretler — örneğin döviz dönüşüm maliyetleri veya transfer ücretleri — onlar tarafından belirlenir ve onlarda kalır; Sigo tarafından iade edilmez. İadeler, orijinal ödemeyle aynı para biriminde, vergiler dâhil tahsil edilen tutar için yapılır.

## 10. Ters ibraz (chargeback) ve banka itirazları

Ters ibraz (chargeback), bir kart veya banka ödemesini geri çevirmek için kart düzenleyicine ya da bankana yaptığın taleptir. Ekstrende sigochat.com veya ödeme sırasında gösterilen bir ödeme sağlayıcısından tanımadığın bir harcama görürsen, lütfen önce support@litxtech.com adresine yaz: mükerrer veya başarısız ödemeler dâhil çoğu ödeme sorunu bizim tarafımızdan daha hızlı çözülür.

Web ödemelerinde ödemeyi işleyen banka veya ödeme kuruluşu ve ilgili kart şemasıyla iş birliği yapar, itirazı incelemek için gereken sipariş ve teslim kayıtlarını sağlarız. Ters ibraz veya banka incelemesi devam ederken, ihtilaflı coinleri geçici olarak bloke edebilir ya da ilgili bakiyeyi kısıtlayabiliriz; ayrıca itirazı yanıtlamak için gerekli ölçüde işlem verilerini banka, ödeme kuruluşu ve kart şemasıyla paylaşabiliriz.

Harcanmış coinlerin bulunduğu bir satın alım için ters ibraz lehine sonuçlanırsa, o satın alımdan kalan harcanmamış coinler kaldırılır ve hediyeler ya da aramalar yoluyla diğer kullanıcılara hâlihazırda sunulan değer, yasaların izin verdiği ölçüde bakiyenden veya hesabından tahsil edilebilir. Bize yazmak yerine ters ibraz başlatman haklarını ortadan kaldırmaz ve bu politika sahip olduğun yasal hakları sınırlamaz.

## 11. Yasal hakların

Bu politikadaki hiçbir hüküm, ikamet ettiğin ülkenin zorunlu tüketici koruma mevzuatından doğan haklarını sınırlamaz veya ortadan kaldırmaz. 24 saatlik kural Sigo’nun ek ve gönüllü taahhüdüdür; yasal haklarının yerine geçmez ve onları azaltmaz.

Zorunlu mevzuat sana bir dijital satın alımı iptal etme hakkı veriyorsa, bu hak kanunun öngördüğü koşullar ve süreler içinde geçerliliğini korur. Bu politika kanundan daha cömert olduğunda — örneğin harcanmamış coinler için 24 saat tanıdığında — bu politika uygulanır. Kanun bu politikadan daha geniş hak veriyorsa kanun geçerlidir.

Bu haklar, coinleri uygulama içinden ya da web sitemizden bir banka veya lisanslı ödeme kuruluşu aracılığıyla satın almandan bağımsız olarak eşit şekilde geçerlidir.

## 12. Ulaşmayan, mükerrer veya izinsiz satın alımlar

Ödeme yaptıysan ama coinler gelmediyse, aynı paket iki kez ücretlendirildiyse veya tanımadığın bir satın alma varsa, hemen support@litxtech.com adresinden desteğe yaz. İşlemi mağazayla ya da web ödemesinde ödemeyi işleyen banka veya ödeme kuruluşuyla kontrol eder, satın alma teslim edilmediyse coinleri geri yükler veya iade ederiz.

Hesabını veya ödeme yöntemini bir başkasının izinsiz kullandığını düşünüyorsan şifreni değiştir, tüm cihazlardan çıkış yap ve bizimle iletişime geç. Coinler hâlâ harcanmamışsa genellikle iade ederek ve hesabı güvenceye alarak yardımcı olabiliriz.

Kartından veya banka hesabından tahsilat yapıldıysa ve bize önce yazmak yerine ters ibraz başlattıysan, mağaza, banka veya ödeme kuruluşu ve ilgili kart şemasıyla iş birliği yaparız. Dikkat: daha sonra ters ibraza konu olan coinleri harcamış bir hesapta Sigo, hesabı askıya alabilir ve diğer kullanıcılara hâlihazırda iletilen hediye ya da aramaların değerini yasaların izin verdiği ölçüde geri alabilir.

## 13. VIP abonelikleri ve diğer ürünler

VIP bir coin paketi değil, yenilenen bir aboneliktir. Uygulama içinden yapılan satın alımlar App Store veya Google Play tarafından faturalandırılır ve yenilenir; abonelik de aynı mağaza üzerinden iptal edilir — uygulamayı veya hesabını silerek asla.

VIP aboneliği için iade talepleri mağazanın kurallarına ve yürürlükteki tüketici hukukuna tabidir; VIP sayfalarımız satın alımın nasıl iptal edileceğini, yönetileceğini ve geri yükleneceğini açıklar. Bu İptal ve İade Politikası yalnızca coinler için geçerlidir ve aboneliğe ilişkin haklarını değiştirmez.

## 14. Hesap silme

Sigo hesabını silmek cüzdanını, coinlerini ve satın alma geçmişini kalıcı olarak kaldırır. Hesap silindikten sonra harcanmamış coinler iade edilemez, çünkü doğrulanacak bir bakiye artık yoktur.

Harcanmamış coinler için iade istiyorsan, hesabını silmeden önce ve coinler hâlâ cüzdanındayken talep et.

Web satın alımını bir banka veya ödeme kuruluşu aracılığıyla yaptıysan, muhasebe, vergi ve ihtilaf amaçlarıyla gerekli işlem kayıtlarını Gizlilik Politikamızda açıklandığı şekilde hesabın silindikten sonra da saklarız.

## 15. Kimlik doğrulama ve kayıtlar

Müşterileri dolandırıcılıktan korumak için destek ekibi, Sigo hesabının ve satın almada kullanılan ödeme yönteminin sana ait olduğunu doğrulamanı isteyebilir — örneğin hesabına bağlı e-posta adresinden yazmanı, sipariş numarasını ya da fişin veya banka ekstresinin maskelenmiş bir kopyasını iletmeni veya güvenlik sorularını yanıtlamanı. Asla tam kart numaranı, kart PIN’ini, şifreni, tek kullanımlık kodunu veya internet bankacılığı bilgilerini istemeyiz; bunları kimseye göndermemelisin.

Sigo; satın alım, harcama, iade, banka ve ödeme kuruluşu referansları ile ihtilaf yazışmalarına ait kayıtları; iadeler, ters ibrazlar ve yasal, vergisel ya da muhasebesel yükümlülükler için gerekli olduğu sürece saklar. Kişisel veriler Gizlilik Politikamızda açıklandığı şekilde işlenir.

## 16. Kötüye kullanım, dolandırıcılık ve bu politikadaki değişiklikler

Sigo, bir talebin hileli veya kötüye kullanım niteliğinde olduğuna makul olarak inanırsa iadeyi reddedebilir ve uygun görürse hesabı askıya alabilir veya kapatabilir — örneğin aynı satın alma için tekrarlanan iade talepleri, sahte fişler, ters ibraz kötüye kullanımı, banka havalelerinin veya ödeme kuruluşu hesaplarının kötüye kullanımı, coinlerin yeniden satışı, çalıntı ödeme yöntemlerinin kullanımı ya da reşit olmayan biri tarafından veya onun için yapılan satın alımlar.

Uygulamadaki, mağazalardaki, web ödeme ekranındaki, ödeme kuruluşlarındaki veya mevzuattaki değişiklikleri yansıtmak için bu politikayı güncelleyebiliriz. Bu sayfanın başındaki “Güncellendi” tarihi en son revizyonu gösterir ve satın alımında yürürlükte olan sürüm o satın alıma uygulanır. Önemli değişiklikler yürürlüğe girmeden önce uygulamada veya e-posta yoluyla duyurulur.

Bu politika, bulunduğun yerde sana tanınan zorunlu korumaları etkilemeksizin İngiltere ve Galler hukukuna tabidir.

Satın alımlar veya bu politika hakkındaki sorularını support@litxtech.com adresine iletebilirsin. Sigo, İngiltere ve Galler’de tescil edilmiş LITXTECH LTD (şirket no. 16745093, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Birleşik Krallık) tarafından yayımlanır.

## İade talebi için dört adım

1. **Kayıtlı e-postandan bize yaz** — Sigo hesabına bağlı e-posta adresinden support@litxtech.com adresine yaz veya uygulamada Ayarlar → Yardım bölümünü aç. Web satın alımı için aldığın ödeme onay e-postasını da yanıtlayabilirsin. İlgisiz bir adresten gelen talep doğrulanamaz.
2. **Fişi veya sipariş bilgilerini gönder** — App Store ya da Google Play’den aldığın fişi veya sipariş numarasını ya da web ödemesinde banka veya ödeme kuruluşundan aldığın sipariş numarası ve ödeme onayını; satın alma tarihini, paketi veya tutarı ve kullanılan Apple ID, Google hesabı, e-posta adresi veya ödeme referansını ekle.
3. **Yanıt gelene kadar coinleri harcama** — Talep açıkken coinlere dokunma. İnceleme tamamlanmadan bu satın alımdan herhangi bir coin harcanırsa satın alım iade edilemez hâle gelir.
4. **Kararımızı ve iadeni al** — 2 iş günü içinde yanıt veririz. Talep onaylanırsa iadeyi aynı mağaza üzerinden başlatırız ya da web ödemesinde ödediğin kart, banka hesabı veya e-cüzdana aynı banka veya ödeme kuruluşu aracılığıyla geri göndeririz. Para orijinal ödeme yöntemine döner: mağazalar ve kartlar için genellikle 5–10 iş günü, banka havaleleri için bankana bağlı olarak 14 iş gününe kadar.

> **AB ve Birleşik Krallık müşterileri.** Avrupa Birliği veya Birleşik Krallık’ta tüketiciysen, dijital içerik satın alımından cayma süren norm 14 gündür; ancak teslim, önceden açık rızanla ve cayma hakkını kaybedeceğini kabul etmenle başlamışsa bu süre işlemez. 24 saatlik harcanmamış-coin kuralımız bu haklara ek olarak işler ve onları asla ortadan kaldırmaz; uygulama mağazası satın alımları ile banka veya ödeme kuruluşları üzerinden yapılan web ödemeleri için de aynı şekilde geçerlidir.

## İadeyle ilgili sorular

Destek ekibimiz her mesajı okur ve 2 iş günü içinde yanıtlar. Hesabına bağlı e-posta adresinden bize yaz: support@litxtech.com

### Hediye olarak gönderdiğim coinler için iade alabilir miyim?

Hayır. Hediye teslim edildiği anda harcanmış sayılır ve iadenin geri alınması hediyeyi alan kişiyi mağdur eder. Herhangi bir coinin harcandığı satın alımlar — hediyeler, aramalar veya başka özellikler — iade edilemez.

### İade talep etmek için ne kadar sürem var?

Hâlâ harcanmamış satın alınmış coinler, satın alma tarihinden itibaren 24 saat içinde iade edilebilir. 24 saatten sonra satın alım bu politika kapsamında artık iptal edilip iade edilemez; ancak coinler cüzdanında kalır ve kullanılabilir.

### Harcanmamış coinler için iadeyi nasıl talep ederim?

Sigo hesabına kayıtlı adresten support@litxtech.com adresine App Store ya da Google Play fişi veya sipariş numarasını ya da web ödemesinde banka veya ödeme kuruluşundan aldığın sipariş numarası ve ödeme onayını, satın alma tarihini ve paket adını yazarak başvur. Genellikle 2 iş günü içinde yanıt verene kadar coinleri harcama.

### İade alırsam bonus coinlere ne olur?

Bonus, promosyon ve geri ödeme coinleri nakden iade edilmez. Bir satın alım iade edildiğinde o satın alım için verilen bonus coinler cüzdanından çıkarılır; daha önce harcanmışlarsa değerleri iade tutarından mahsup edilebilir.

### İade ne kadar sürer?

Onaylanan iadeleri 2 iş günü içinde başlatırız. Uygulama mağazası satın alımlarında para App Store veya Google Play üzerinden genellikle 5–10 iş günü içinde döner. Web ödemelerinde iadeyi aynı banka veya ödeme kuruluşu üzerinden göndeririz: kart iadeleri genellikle 5–10 iş günü, banka havaleleri bankana bağlı olarak 14 iş gününe kadar sürer.

### 24 saat geçti, coinlerim hâlâ cüzdanımda. Kaybolacaklar mı?

Hayır. Harcanmamış satın alınmış coinler hesabın açık olduğu sürece cüzdanında kalır ve tam değerini korur. Yalnızca bu politika kapsamında artık nakden iadeye konu olamazlar.

### sigochat.com web sitesinden kartla veya havale ile coin alabilir miyim?

Evet. sigochat.com üzerinde web ödeme ekranı sunulduğunda kart, banka havalesi veya ödeme sırasında gösterilen başka bir yöntemle ödeyebilirsin. Ödeme, Sigo adına işleyen banka veya lisanslı ödeme kuruluşu tarafından tahsil edilir ve onaylandığında coinler Sigo cüzdanına yüklenir.

### Web banka iadeleri nasıl işler?

Web sitemizden ödediysen ve coinler hâlâ harcanmamışsa, iadeyi aynı banka veya ödeme kuruluşu üzerinden orijinal karta, banka hesabına veya e-cüzdana geri göndeririz. Asla farklı bir karta, IBAN’a veya kişiye iade yapmayız. Onaylanan web iadeleri 2 iş günü içinde başlatılır.

### Banka veya kart iadesi ne kadar sürer?

Kart iadeleri genellikle 5–10 iş günü içinde ulaşır; banka havaleleri bankana ve aracı bankalara bağlı olarak 14 iş gününe kadar sürebilir. Bankan, para hesabına geçmeden önce iadeyi beklemede gösterebilir.

### Web ödememi farklı bir IBAN’a veya karta iade edebilir misiniz?

Hayır. İadeler her zaman orijinal ödeme yöntemine gider. O kart veya hesap kapatıldıysa destek ekibine yaz; kimliğini ve ödemeyi doğruladıktan sonra parayı güvenli bir şekilde iade etme yolunu birlikte kararlaştırırız; bu genellikle kendi adına kayıtlı bir banka hesabına transferdir.$rp_tr$),
  ('es', 'Política de Cancelación y Reembolso', $rp_es$Esta Política de Cancelación y Reembolso explica cuándo puede cancelarse y reembolsarse una compra de monedas Sigo, cómo funciona la regla de 24 horas para las monedas que no has gastado, por qué no puede reembolsarse una compra de la que ya se ha gastado alguna moneda — en un regalo virtual a otro usuario, una llamada o cualquier otra función de la app — y cómo se procesan los reembolsos de monedas compradas dentro de la app a través del App Store o Google Play y de monedas compradas en nuestro sitio web a través de un banco o una entidad de pago autorizada. Debe leerse junto con nuestras Condiciones del Servicio.

**Resumen breve**

- Las monedas compradas que siguen intactas en tu monedero pueden cancelarse y reembolsarse dentro de las 24 horas siguientes a la fecha de compra.
- En cuanto se gasta cualquier moneda de una compra — un regalo virtual a otro usuario, una llamada de voz o vídeo, un marco, desbloqueo de foto o cualquier otra función — esa compra no es reembolsable.
- Un reembolso nunca se recupera de quien recibió tu regalo ni del usuario que ganó en una llamada. Por eso precisamente las monedas gastadas son definitivas.
- Si no solicitas un reembolso, las monedas compradas sin gastar simplemente se quedan en tu monedero Sigo y siguen disponibles para ti.
- Las monedas promocionales, de bonificación y de cashback no tienen valor en efectivo y nunca se pagan en efectivo.
- Los reembolsos siempre vuelven al método de pago original — a través del App Store o Google Play, o del banco o entidad de pago que procesó tu pago web — nunca a otra tarjeta, cuenta bancaria o persona.

## 1. Alcance de esta política

Esta política se aplica a las monedas virtuales compradas dentro de la app móvil de Sigo para iOS (App Store) y Android (Google Play), y a las monedas compradas en nuestro sitio web sigochat.com cuyo pago cobra un banco o una entidad de pago autorizada, junto con las monedas promocionales o de bonificación abonadas con esas compras. No cubre las suscripciones VIP ni otros productos de las tiendas, que se tratan por separado en la sección 13.

En esta política, «monedas compradas» son las monedas que pagaste; «monedas de bonificación» son las que Sigo añadió como promoción, bonificación de paquete o cashback; «monedas gastadas» son las monedas descontadas de tu cartera por una función, regalo, llamada u otro artículo. Las monedas Sigo son crédito virtual prepago sin valor en efectivo: no se pueden transferir a otra persona ni cambiar por dinero.

## 2. Métodos de pago: tiendas de apps y pagos bancarios web

Puedes comprar monedas Sigo de dos maneras. Dentro de la app móvil de Sigo, la compra la procesa el App Store (iOS) o Google Play (Android). En nuestro sitio web sigochat.com, las monedas también pueden pagarse con tarjeta, transferencia bancaria u otro método mostrado al finalizar la compra, cobrado por el banco o la entidad de pago autorizada que procesa el pago para Sigo.

Cuando pagas en nuestro sitio web, el pago lo gestiona un banco o una entidad de pago autorizada (por ejemplo, un proveedor de servicios de pago, un monedero electrónico o un proveedor local) que actúa en nombre de Sigo. El nombre de ese banco o entidad de pago puede aparecer en tu tarjeta o extracto bancario junto al pedido de Sigo. Su función se limita a cobrar y, si hace falta, devolver tu pago; las monedas se abonan a tu monedero Sigo y siguen sujetas a esta política.

**Según tu país, los pagos web en sigochat.com pueden incluir:**

- pagos con tarjeta de crédito y débito (Visa, Mastercard y redes locales);
- transferencias bancarias y transferencias instantáneas ofrecidas al pagar;
- pagos a través de entidades de pago autorizadas, monederos electrónicos y métodos locales;
- cualquier otro método mostrado como disponible al finalizar la compra en nuestro sitio web.

## 3. La regla de 24 horas para monedas no gastadas

Si has comprado monedas y no se ha gastado ni una sola moneda de esa compra, puedes cancelarla y solicitar un reembolso dentro de las 24 horas siguientes a la fecha de compra, contadas desde el momento en que el App Store o Google Play, o en un pago web el banco o la entidad de pago, confirma el pago a tu cuenta.

La regla es deliberadamente sencilla: las monedas deben seguir en tu cartera, completas e intactas. Cuando se cumplen las condiciones de esta política, iniciamos el reembolso al método de pago original, se cancela la compra y las monedas cubiertas por el reembolso se retiran de tu cartera junto con las monedas de bonificación acreditadas por esa compra.

Transcurridas las 24 horas, las monedas compradas ya no pueden cancelarse ni reembolsarse conforme a esta política. No desaparecen: se quedan en tu cartera mientras tu cuenta siga activa.

## 4. Cuándo una compra no es reembolsable

En cuanto se ha gastado cualquier parte de tu saldo de monedas, la compra es definitiva y no reembolsable. Se aplica tanto si compraste las monedas hace minutos como hace semanas, tanto si se usó una moneda como si se usó el paquete entero, y tanto si la compra se hizo en la app como en nuestro sitio web.

La razón no es un tecnicismo. Una moneda gastada ya ha entregado algo de valor a otra persona. Cuando envías un regalo virtual, quien lo recibe ve un regalo real de tu parte; el valor acreditado a esa persona, o a un creador en una llamada, también es real para ellos. Si Sigo revirtiera la compra después, un tercero inocente — quien recibió el regalo o quien ganó con esa llamada — se quedaría con las manos vacías o sería castigado injustamente por una decisión en la que no participó. Por eso la regla es estricta: no gastes nada de una compra si crees que podrías querer un reembolso.

**Entre los gastos que hacen la compra no reembolsable están, por ejemplo:**

- regalos virtuales enviados a otro usuario en un chat, una llamada o una publicación;
- llamadas de voz y vídeo, en las que las monedas se cobran por minuto conectado;
- marcos de avatar, desbloqueos de fotos privadas, impulsos de perfil y cualquier otro artículo con precio en monedas;
- cualquier otra función, recompensa o extra que descuente monedas de tu cartera.

## 5. Si no solicitas un reembolso

Solicitar un reembolso es opcional. Si no lo pides, no cambia nada en tu saldo: las monedas compradas no gastadas siguen en tu cartera Sigo, conservan todo su valor y pueden usarse en cualquier momento en las funciones que cubren.

Las monedas compradas no caducan mientras tu cuenta esté en regla. Las monedas de bonificación pueden caducar o retirarse según sus términos promocionales, así que conviene usarlas dentro del plazo indicado cuando se acreditaron.

Puedes consultar tu saldo actual y el historial de compras, gastos, regalos y reembolsos en la sección de cartera de la app. Si dudas cuántas monedas te quedan de una compra concreta, contacta con soporte antes de gastar nada.

Puedes consultar tu saldo actual y el historial de compras, gastos, regalos y reembolsos en la sección del monedero de la app. Si no estás seguro de cuántas monedas quedan de una compra concreta, contacta con soporte antes de gastar nada.

## 6. Monedas de bonificación, promocionales y de cashback

Las monedas promocionales, los bonos de paquete y el cashback son un obsequio de Sigo, no una compra. No tienen valor en efectivo, nunca se reembolsan en dinero y no se transfieren a otra cuenta.

Cuando se reembolsa una compra que generó monedas de bonificación, estas se retiran junto con las monedas reembolsadas. Si parte de las monedas de bonificación ya se gastó, Sigo puede compensar su valor contra el importe reembolsable o denegar el reembolso cuando los términos de la promoción lo indiquen, siempre dentro de los límites de la ley aplicable.

Las bonificaciones también pueden revertirse si se revierte un pago, se abre una devolución de cargo, un banco o una entidad de pago reclama una transferencia o se abusa de una promoción.

## 7. Cómo solicitar una cancelación o un reembolso

Los reembolsos los gestiona un pequeño equipo de soporte y cada solicitud la revisa una persona. Sigue estos pasos para que tu solicitud se tramite sin demora.

Para una compra web pagada mediante banco o entidad de pago, indica el número de pedido, el importe, la fecha y la referencia de pago que aparece en tu extracto bancario o mensaje de confirmación en lugar del recibo de la tienda. Nunca nos envíes tu número completo de tarjeta, el PIN ni tu contraseña de banca en línea.

## 8. Compras en tiendas de apps: procesamiento y plazos

Las compras de monedas hechas dentro de la app móvil de Sigo las procesan Apple o Google, no Sigo directamente. Por eso los reembolsos de esas compras también vuelven a través de la tienda que gestionó el pago: Apple para compras en iOS y Google para compras en Android. Sigo no puede enviar un reembolso de tienda a otra tarjeta, cuenta bancaria o monedero. Las compras pagadas en nuestro sitio web mediante banco o entidad de pago se tratan aparte en la sección 9.

Iniciamos los reembolsos aprobados en un plazo de 2 días hábiles tras confirmar que las monedas no se han gastado. El tiempo hasta que el dinero aparece en tu extracto depende de la tienda y de tu banco, y suele ser de 5 a 10 días hábiles; algunos métodos de pago tardan más.

Si la tienda exige que envíes tú la solicitud directamente — por ejemplo mediante «Informar de un problema» en la web de Apple o el historial de pedidos de Google Play — te diremos exactamente dónde hacer clic. También puedes contactar con la tienda por tu cuenta en cualquier momento; si la tienda aprueba un reembolso, las monedas cubiertas se retiran de tu cartera.

Los reembolsos se emiten normalmente en la misma moneda y por el importe cobrado, impuestos incluidos. Las diferencias de cambio aplicadas por tu banco quedan fuera del control de Sigo.

## 9. Reembolsos de pagos web con bancos y entidades de pago

Si pagaste monedas en nuestro sitio web mediante un banco o una entidad de pago, tu reembolso se envía por la misma vía de pago. Cuando confirmamos que las monedas de esa compra siguen sin gastar y aprobamos la solicitud, iniciamos el reembolso a la tarjeta, cuenta bancaria o monedero electrónico original usado en la compra. Nunca enviamos un reembolso a otra tarjeta, IBAN o monedero electrónico, ni a la cuenta de otra persona.

Iniciamos los reembolsos web aprobados en un plazo de 2 días hábiles tras confirmar que las monedas están sin gastar. La rapidez con que recibes el dinero depende de tu banco y de la entidad de pago implicada: los reembolsos a tarjeta suelen tardar 5–10 días hábiles y las transferencias bancarias pueden tardar hasta 14 días hábiles, sobre todo si el pago pasa por bancos intermediarios. Tu banco puede mostrar el abono como pendiente antes de que los fondos estén disponibles en tu saldo.

Si la tarjeta, cuenta bancaria o monedero electrónico del pago original está cerrado, caducado o ya no puede recibir un reembolso, contacta con soporte. Tras verificar tu identidad y el pago, acordaremos una forma segura de devolverte el dinero, normalmente mediante transferencia a una cuenta bancaria a tu nombre.

Sigo no cobra comisiones por reembolsar una compra aprobada. Las comisiones de tu propio banco, emisor de tarjeta, red de tarjetas o entidad de pago — por ejemplo, conversión de divisa o gastos de transferencia — las fija y las retiene cada uno y no son reembolsables por Sigo. Los reembolsos se emiten por el importe cobrado, impuestos incluidos, en la misma moneda del pago original.

## 10. Contracargos y disputas bancarias

Un contracargo (chargeback) es una solicitud que haces a tu emisor de tarjeta o banco para revertir un pago con tarjeta o bancario. Si no reconoces un cargo en tu extracto procedente de sigochat.com o de un proveedor de pagos mostrado al pagar, escribe primero a support@litxtech.com: la mayoría de problemas de pago, incluidos cobros duplicados o fallidos, los resolvemos más rápido nosotros.

En los pagos web cooperamos con el banco o entidad de pago que procesó el pago y con la red de tarjetas correspondiente, y facilitamos los registros de pedido y entrega necesarios para revisar la disputa. Mientras un contracargo o una investigación bancaria está abierto, podemos bloquear temporalmente las monedas en disputa o restringir el saldo relacionado, y podemos compartir datos de la transacción con el banco, la entidad de pago y la red de tarjetas en la medida necesaria para responder a la disputa.

Si un contracargo se resuelve a tu favor respecto de una compra de la que ya se gastaron monedas, se retiran las monedas sin gastar de esa compra y el valor ya entregado a otros usuarios mediante regalos o llamadas podrá recuperarse de tu saldo o cuenta cuando la ley lo permita. Abrir un contracargo en lugar de escribirnos no elimina tus derechos, y esta política no limita ningún derecho legal que tengas.

## 11. Tus derechos legales

Nada en esta política limita o excluye ningún derecho que tengas conforme a la legislación obligatoria de protección de consumidores de tu país de residencia. La regla de 24 horas es un compromiso adicional y voluntario de Sigo; no sustituye ni reduce tus derechos legales.

Cuando la ley obligatoria te da derecho a cancelar una compra digital, ese derecho sigue disponible en las condiciones y plazos que fije esa ley. Cuando esta política es más favorable que la ley — por ejemplo al permitir 24 horas para monedas no gastadas — se aplica esta política. Cuando la ley es más favorable que esta política, prevalece la ley.

Estos derechos se aplican por igual tanto si compraste monedas dentro de la app como en nuestro sitio web a través de un banco o entidad de pago autorizada.

## 12. Compras fallidas, duplicadas o no autorizadas

Si pagaste pero las monedas no llegaron, si se te cobró dos veces el mismo paquete o si no reconoces una compra, escribe de inmediato a soporte en support@litxtech.com. Revisaremos la transacción con la tienda o, en un pago web, con el banco o entidad de pago que lo procesó y, si la compra no se entregó, restauraremos o reembolsaremos las monedas.

Si crees que otra persona usó tu cuenta o tu método de pago sin permiso, cambia tu contraseña, cierra sesión en todos los dispositivos y contáctanos. Si las monedas siguen sin gastar, normalmente podemos ayudarte reembolsándolas y protegiendo la cuenta.

Si se cobró tu tarjeta o cuenta bancaria y abres un contracargo en lugar de escribirnos primero, cooperaremos con la tienda, el banco o entidad de pago y la red de tarjetas correspondiente. Ten en cuenta que, cuando una cuenta ha gastado monedas que luego fueron objeto de contracargo, Sigo puede suspenderla y recuperar el valor de los regalos o llamadas ya entregados a otros usuarios, en la medida en que la ley lo permita.

## 13. Suscripciones VIP y otros productos

VIP es una suscripción recurrente, no un paquete de monedas. Las compras hechas dentro de la app las factura y renueva el App Store o Google Play, y la suscripción se cancela a través de la misma tienda — nunca borrando la app ni tu cuenta.

Las solicitudes de reembolso de una suscripción VIP se rigen por las reglas de la tienda y la legislación de consumo aplicable, y nuestras páginas VIP explican cómo cancelar, gestionar y restaurar una compra. Esta Política de Cancelación y Reembolso solo se aplica a las monedas y no modifica ningún derecho que tengas sobre una suscripción.

## 14. Eliminación de la cuenta

Eliminar tu cuenta de Sigo borra de forma permanente tu cartera, tus monedas y tu historial de compras. Las monedas no gastadas no pueden reembolsarse después de eliminar la cuenta, porque el saldo ya no existe para verificarlo.

Si quieres un reembolso por monedas no gastadas, solicítalo antes de eliminar tu cuenta, mientras las monedas siguen en tu cartera.

Si realizaste una compra web mediante un banco o entidad de pago, conservamos los registros de la transacción exigidos por contabilidad, fiscalidad y resolución de disputas incluso después de eliminar tu cuenta, según se explica en nuestra Política de Privacidad.

## 15. Verificación de identidad y registros

Para proteger a los clientes frente al fraude, soporte puede pedirte que confirmes que eres titular de la cuenta Sigo y del método de pago usado en la compra — por ejemplo, escribiendo desde el correo vinculado a tu cuenta, facilitando el número de pedido o una copia enmascarada del recibo o extracto bancario, o respondiendo preguntas de seguridad. Nunca pedimos tu número completo de tarjeta, PIN, contraseña, código de un solo uso ni credenciales de banca en línea, y nunca debes enviarlos a nadie.

Sigo conserva registros de compras, gastos, reembolsos, referencias de bancos y entidades de pago y correspondencia sobre disputas durante el tiempo necesario para atender reembolsos, contracargos y obligaciones legales, fiscales o contables. Los datos personales se tratan según nuestra Política de Privacidad.

## 16. Fraude, abuso y cambios en esta política

Sigo puede denegar un reembolso y, si procede, suspender o cerrar una cuenta si cree razonablemente que una solicitud es fraudulenta o abusiva — por ejemplo, solicitudes repetidas para la misma compra, recibos falsificados, abuso de contracargos, uso indebido de transferencias bancarias o cuentas de entidades de pago, reventa de monedas, uso de métodos de pago robados o compras hechas por o para un menor.

Podemos actualizar esta política para reflejar cambios en la app, las tiendas, el pago web, las entidades de pago o la legislación. La fecha de “Actualizado” en la parte superior muestra la última revisión, y la versión vigente cuando realizaste la compra es la que se aplica a esa compra. Los cambios materiales se anuncian en la app o por correo electrónico antes de que entren en vigor.

Esta política se rige por las leyes de Inglaterra y Gales, sin afectar a las protecciones obligatorias que te correspondan donde vives.

Las preguntas sobre una compra o sobre esta política pueden enviarse a support@litxtech.com. Sigo es publicada por LITXTECH LTD, sociedad n.º 16745093, registrada en Inglaterra y Gales, 71-75 Shelton Street, Covent Garden, Londres WC2H 9JQ, Reino Unido.

## Cuatro pasos para solicitar un reembolso

1. **Escríbenos desde tu correo registrado** — Escribe a support@litxtech.com desde la dirección de correo vinculada a tu cuenta Sigo, o abre Ajustes → Ayuda en la app. Para una compra web también puedes responder al correo de confirmación de pago que recibiste. Una solicitud desde una dirección no relacionada no puede verificarse.
2. **Envía el recibo o los datos del pedido** — Incluye el recibo o número de pedido que recibiste del App Store o Google Play o, en un pago web, el número de pedido y la confirmación de pago del banco o entidad de pago, junto con la fecha de compra, el paquete o importe y el Apple ID, cuenta de Google, dirección de correo o referencia de pago utilizados.
3. **No gastes las monedas hasta que respondamos** — Deja las monedas intactas mientras la solicitud esté abierta. Si se gasta alguna moneda de la compra antes de terminar la revisión, la compra pasa a no ser reembolsable.
4. **Recibe nuestra decisión y el reembolso** — Respondemos en un plazo de 2 días hábiles. Si se aprueba, iniciamos el reembolso a través de la misma tienda o, en un pago web, lo enviamos de vuelta por el mismo banco o entidad de pago a la tarjeta, cuenta bancaria o monedero electrónico con que pagaste. El dinero vuelve a tu método de pago original, normalmente en 5–10 días hábiles para tiendas y tarjetas y hasta 14 días hábiles para transferencias bancarias, según tu banco.

> **Clientes de la UE y el Reino Unido.** Si eres consumidor de la Unión Europea o del Reino Unido, normalmente tienes 14 días para desistir de una compra de contenido digital, salvo que el suministro haya comenzado con tu consentimiento previo expreso y el reconocimiento de que pierdes tu derecho de desistimiento. Nuestra regla de 24 horas para monedas sin gastar se suma a esos derechos y nunca los elimina, tanto en compras de tiendas de apps como en pagos web a través de bancos o entidades de pago.

## ¿Preguntas sobre un reembolso?

Nuestro equipo de soporte lee todos los mensajes y responde en 2 días hábiles. Escríbenos desde el correo vinculado a tu cuenta: support@litxtech.com

### ¿Puedo obtener un reembolso por monedas que ya envié como regalo?

No. Un regalo se gasta en el momento en que se entrega y la persona que lo recibió se vería perjudicada por una reversión. Las compras de las que se ha gastado alguna moneda — en regalos, llamadas o cualquier otra función — no son reembolsables.

### ¿Cuánto tiempo tengo para solicitar un reembolso?

Las monedas compradas que siguen sin gastar pueden reembolsarse en las 24 horas siguientes a la fecha de compra. Pasadas las 24 horas, la compra ya no puede cancelarse ni reembolsarse conforme a esta política, pero las monedas permanecen en tu cartera y siguen siendo utilizables.

### ¿Cómo solicito un reembolso por monedas no gastadas?

Escribe a support@litxtech.com desde tu dirección registrada adjuntando el recibo o número de pedido del App Store o Google Play o, en un pago web, el número de pedido y la confirmación de pago de tu banco o entidad de pago, la fecha de compra y el nombre del paquete. No gastes las monedas hasta que respondamos, normalmente en 2 días hábiles.

### ¿Qué pasa con las monedas de bonificación si me reembolsan?

Las monedas de bonificación, promocionales y de cashback no se reembolsan en dinero. Cuando se reembolsa una compra, las monedas de bonificación acreditadas por ella se retiran de tu cartera; si ya se habían gastado, su valor puede compensarse contra el reembolso.

### ¿Cuánto tarda el reembolso?

Iniciamos los reembolsos aprobados en un plazo de 2 días hábiles. En compras de tiendas de apps el dinero vuelve a través del App Store o Google Play, normalmente en 5–10 días hábiles. En pagos web enviamos el reembolso por el mismo banco o entidad de pago: tarjeta suele tardar 5–10 días hábiles y transferencia hasta 14 días hábiles, según tu banco.

### Mis monedas siguen en mi cartera después de 24 horas. ¿Desaparecerán?

No. Las monedas compradas no gastadas permanecen en tu cartera mientras tu cuenta esté activa y conservan todo su valor. Simplemente ya no pueden cambiarse por un reembolso en efectivo conforme a esta política.

### ¿Puedo comprar monedas en el sitio web sigochat.com con tarjeta o transferencia bancaria?

Sí. Cuando se ofrece un pago web en sigochat.com, puedes pagar con tarjeta, transferencia bancaria u otro método mostrado al pagar. El pago lo cobra el banco o la entidad de pago autorizada que lo procesa para Sigo, y las monedas se abonan en tu monedero Sigo en cuanto se confirma el pago.

### ¿Cómo funcionan los reembolsos de pagos web con banco?

Si pagaste en nuestro sitio web y las monedas siguen sin gastar, enviamos el reembolso por el mismo banco o entidad de pago a la tarjeta, cuenta bancaria o monedero electrónico original. Nunca reembolsamos a otra tarjeta, IBAN o persona. Los reembolsos web aprobados se inician en 2 días hábiles.

### ¿Cuánto tarda un reembolso a banco o tarjeta?

Los reembolsos a tarjeta suelen llegar en 5–10 días hábiles, y las transferencias bancarias pueden tardar hasta 14 días hábiles según tu banco y los bancos intermediarios. Tu banco puede mostrar el abono como pendiente antes de que el dinero se acredite.

### ¿Podéis reembolsar mi pago web a otro IBAN o tarjeta?

No. Los reembolsos siempre vuelven al método de pago original. Si esa tarjeta o cuenta está cerrada, contacta con soporte; tras verificar tu identidad y el pago, acordaremos una forma segura de devolver el dinero, normalmente mediante transferencia a una cuenta bancaria a tu nombre.$rp_es$),
  ('ar', 'سياسة الإلغاء والاسترداد', $rp_ar$توضح سياسة الإلغاء والاسترداد هذه متى يمكن إلغاء عملية شراء عملات Sigo واسترداد قيمتها، وكيف تعمل قاعدة الـ 24 ساعة للعملات التي لم تستخدمها، ولماذا لا يمكن استرداد عملية شراء استُخدمت منها أي عملة — كإرسال هدية افتراضية لمستخدم آخر أو مكالمة أو أي ميزة أخرى داخل التطبيق — وكيف تسير عمليات الاسترداد للعملات المشتراة داخل التطبيق عبر App Store أو Google Play، وللعملات المشتراة على موقعنا الإلكتروني عبر بنك أو مؤسسة دفع مرخّصة. يجب قراءتها مع شروط الخدمة.

**الخلاصة باختصار**

- العملات المشتراة التي لا تزال كما هي في محفظتك يمكن إلغاؤها واستردادها خلال 24 ساعة من تاريخ الشراء.
- بمجرد استخدام أي عملة من عملية شراء — هدية افتراضية لمستخدم آخر أو مكالمة صوتية أو مرئية أو إطار أو فتح صورة أو أي ميزة أخرى — تصبح تلك العملية غير قابلة للاسترداد.
- لا يُسترد الاسترداد أبداً من الشخص الذي استلم هديتك أو من المستخدم الذي ربح من مكالمة. ولهذا السبب تحديداً تكون العملات المستخدمة نهائية.
- إذا لم تطلب استرداداً، تبقى العملات المشتراة غير المستخدمة في محفظة Sigo الخاصة بك ومتاحة لك.
- العملات الترويجية والمكافآت وعملات الاسترداد النقدي ليس لها قيمة نقدية ولا تُصرف نقداً أبداً.
- تعود عمليات الاسترداد دائماً إلى وسيلة الدفع الأصلية — عبر App Store أو Google Play، أو عبر البنك أو مؤسسة الدفع التي عالجت دفعتك على الويب — وليس أبداً إلى بطاقة أو حساب بنكي أو شخص آخر.

## 1. نطاق هذه السياسة

تنطبق هذه السياسة على العملات الافتراضية المشتراة داخل تطبيق Sigo للهواتف (iOS عبر App Store وAndroid عبر Google Play)، وعلى العملات المشتراة على موقعنا sigochat.com حيث يحصّلها بنك أو مؤسسة دفع مرخّصة، إلى جانب أي عملات ترويجية أو مكافآت تُمنح مع تلك المشتريات. ولا تشمل اشتراكات VIP أو منتجات المتاجر الأخرى، التي تُعالج بشكل منفصل في القسم 13.

في هذه السياسة، تعني «العملات المشتراة» العملات التي دفعت مقابلها؛ وتعني «عملات المكافآت» العملات التي أضافتها Sigo كترويج أو مكافأة باقة أو استرداد نقدي؛ وتعني «العملات المستخدمة» أي عملات خُصمت من محفظتك مقابل ميزة أو هدية أو مكالمة أو عنصر آخر. عملات Sigo هي رصيد افتراضي مدفوع مقدمًا لا قيمة نقدية له: لا يمكن تحويله إلى شخص آخر ولا صرفه نقدًا.

## 2. طرق الدفع: متاجر التطبيقات ومدفوعات البنوك عبر الويب

يمكنك شراء عملات Sigo بطريقتين. داخل تطبيق Sigo تُعالج عملية الشراء عبر App Store (لـ iOS) أو Google Play (لـ Android). وعلى موقعنا sigochat.com يمكن أيضاً دفع ثمن العملات بالبطاقة أو بالتحويل البنكي أو بأي طريقة أخرى تظهر عند الدفع، ويحصّلها البنك أو مؤسسة الدفع المرخّصة التي تعالج الدفعة لصالح Sigo.

عند الدفع على موقعنا الإلكتروني، يتولى الدفعة بنك أو مؤسسة دفع مرخّصة (مثل مزوّد خدمات دفع أو محفظة إلكترونية أو مزوّد وسيلة دفع محلية) تعمل نيابة عن Sigo. وقد يظهر اسم ذلك البنك أو مؤسسة الدفع على بطاقتك أو كشف حسابك البنكي إلى جانب طلب Sigo. ودورها يقتصر على تحصيل دفعتك وإعادتها عند الحاجة؛ أما العملات فتُضاف إلى محفظتك في Sigo وتبقى خاضعة لهذه السياسة.

**بحسب بلدك، قد تشمل المدفوعات على الويب في sigochat.com:**

- مدفوعات بطاقات الائتمان والخصم (Visa وMastercard وشبكات البطاقات المحلية)؛
- التحويلات البنكية والتحويلات الفورية المعروضة عند الدفع؛
- المدفوعات عبر مؤسسات دفع مرخّصة والمحافظ الإلكترونية ووسائل الدفع المحلية؛
- وأي طريقة أخرى تظهر كمُتاحة عند إتمام الدفع على موقعنا.

## 3. قاعدة الـ 24 ساعة للعملات غير المستخدمة

إذا اشتريت عملات ولم تُستخدم أي عملة منها، يمكنك إلغاء الشراء وطلب استرداد خلال 24 ساعة من تاريخ الشراء، تُحسب من اللحظة التي يؤكد فيها App Store أو Google Play — أو البنك أو مؤسسة الدفع في حالة الدفع عبر الويب — الدفعة لحسابك.

القاعدة بسيطة عمدًا: يجب أن تكون العملات لا تزال في محفظتك كاملة ولم تُمس. وعند تحقق الشروط الواردة في هذه السياسة، نبدأ الاسترداد إلى طريقة الدفع الأصلية، وتُلغى عملية الشراء، وتُسحب العملات المشمولة بالاسترداد من محفظتك مع أي عملات مكافآت أُضيفت بسبب تلك العملية.

بعد انقضاء فترة الـ 24 ساعة، لا يمكن إلغاء العملات المشتراة واسترداد قيمتها بموجب هذه السياسة. لكنها لا تختفي: تبقى في محفظتك ما دام حسابك نشطًا.

## 4. متى لا تكون عملية الشراء قابلة للاسترداد

بمجرد استخدام أي جزء من رصيد عملاتك، تصبح عملية الشراء نهائية وغير قابلة للاسترداد. وينطبق ذلك سواء اشتريت العملات قبل دقائق أم قبل أسابيع، وسواء استُخدمت عملة واحدة أم الحزمة كاملة، وسواء تم الشراء من داخل التطبيق أم من موقعنا الإلكتروني.

والسبب ليس تفصيلًا تقنيًا. فالعملة المستخدمة قد أوصلت بالفعل قيمة إلى شخص آخر. عندما ترسل هدية افتراضية، يرى الشخص الذي يستلمها هدية حقيقية منك؛ والقيمة المضافة إليه أو إلى صانع محتوى في مكالمة هي قيمة حقيقية بالنسبة له أيضًا. وإذا عكست Sigo عملية الشراء بعد ذلك، فإن طرفًا ثالثًا بريئًا — متلقي الهدية أو المستخدم الذي كسب من تلك المكالمة — سيتضرر أو يُعاقب بغير حق بسبب قرار لم يكن له يد فيه. ولهذا السبب القاعدة صارمة: لا تستخدم شيئًا من عملية الشراء إن كنت قد ترغب لاحقًا في استردادها.

**من الاستخدامات التي تجعل عملية الشراء غير قابلة للاسترداد على سبيل المثال:**

- الهدايا الافتراضية المرسلة إلى مستخدم آخر في الدردشة أو أثناء مكالمة أو على منشور؛
- المكالمات الصوتية والمرئية، حيث تُحتسب العملات عن كل دقيقة اتصال؛
- إطارات الصورة الرمزية، وفتح الصور الخاصة، وتعزيز الملف الشخصي، وأي عنصر آخر يُشترى بالعملات؛
- أي ميزة أو مكافأة أو إضافة أخرى تخصم عملات من محفظتك.

## 5. إذا لم تطلب استردادًا

طلب الاسترداد اختياري. وإذا لم تطلبْه، فلا يتغير شيء في رصيدك: تبقى العملات المشتراة غير المستخدمة في محفظة Sigo وتحتفظ بقيمتها الكاملة ويمكن استخدامها في أي وقت على أي ميزة تشملها.

لا تنتهي صلاحية العملات المشتراة ما دام حسابك في وضع سليم. أما عملات المكافآت فقد تنتهي صلاحيتها أو تُسحب وفقًا لشروط العرض الترويجي، لذا يُفضّل استخدامها خلال المدة الموضحة عند إضافتها.

يمكنك مراجعة رصيدك الحالي وسجل المشتريات والاستخدامات والهدايا والمبالغ المستردة في قسم المحفظة داخل التطبيق. وإذا لم تكن متأكدًا من عدد العملات المتبقية من عملية شراء معينة، فتواصل مع الدعم قبل استخدام أي شيء.

يمكنك مراجعة رصيدك الحالي وسجل المشتريات والاستخدامات والهدايا والاستردادات في قسم المحفظة بالتطبيق. وإذا لم تكن متأكداً من عدد العملات المتبقية من عملية شراء معيّنة، فتواصل مع الدعم قبل استخدام أي شيء.

## 6. عملات المكافآت والترويج والاسترداد النقدي

العملات الترويجية ومكافآت الباقات والاسترداد النقدي هي هدية من Sigo وليست عملية شراء. ليس لها قيمة نقدية ولا تُسترد نقدًا أبدًا ولا تُحوَّل إلى حساب آخر.

عند استرداد عملية شراء منحت عملات مكافآت، تُسحب عملات المكافآت المضافة بسببها مع العملات المستردة. وإذا كان قد استُخدم بعض هذه المكافآت، يجوز لـ Sigo خصم قيمتها من المبلغ القابل للاسترداد أو رفض الاسترداد حيث تنص شروط العرض على ذلك، وذلك دائمًا في حدود القانون المعمول به.

يمكن أيضاً سحب المكافآت إذا تم عكس دفعة، أو رُفع نزاع استرداد (chargeback)، أو استرجعت مؤسسة بنكية أو دفع حوالة، أو أُسيء استخدام عرض ترويجي.

## 7. كيفية طلب الإلغاء أو الاسترداد

يتولى فريق دعم صغير معالجة الاسترداد، ويُراجع كل طلب شخص مختص. يُرجى اتباع الخطوات التالية ليُعالج طلبك دون تأخير.

بالنسبة لعملية شراء على الويب دُفعت عبر بنك أو مؤسسة دفع، أرفق رقم الطلب والمبلغ والتاريخ ومرجع الدفع الظاهر في كشف حسابك البنكي أو رسالة التأكيد بدلاً من إيصال المتجر. لا ترسل لنا أبداً رقم بطاقتك كاملاً أو رمز PIN أو كلمة مرور الخدمات المصرفية عبر الإنترنت.

## 8. مشتريات متاجر التطبيقات: المعالجة والمدة

تتم معالجة مشتريات العملات داخل تطبيق Sigo بواسطة Apple أو Google وليس بواسطة Sigo مباشرة. لذلك تعود استردادات تلك المشتريات أيضاً عبر المتجر الذي عالج الدفعة: Apple لمشتريات iOS وGoogle لمشتريات Android. ولا تستطيع Sigo إرسال استرداد المتجر إلى بطاقة أو حساب بنكي أو محفظة مختلفة. أما المشتريات المدفوعة على موقعنا عبر بنك أو مؤسسة دفع فتُعالج على حدة في القسم 9.

نبدأ المبالغ المستردة المعتمدة خلال يومي عمل (2) من التأكد من أن العملات غير مستخدمة. وتعتمد المدة حتى ظهور المبلغ في كشف حسابك على المتجر وبنكك، وهي عادة من 5 إلى 10 أيام عمل؛ وقد تستغرق بعض طرق الدفع وقتًا أطول.

إذا كان المتجر يشترط أن تقدّم الطلب مباشرة — مثلًا عبر خاصية «الإبلاغ عن مشكلة» على موقع Apple أو سجل طلبات Google Play — فسنخبرك بالضبط أين تنقر. ويمكنك أيضًا التواصل مع المتجر بنفسك في أي وقت؛ وإذا وافق المتجر على الاسترداد، تُسحب العملات المشمولة به من محفظتك.

تُصدر المبالغ المستردة عادة بالعملة نفسها وبقيمة المبلغ المدفوع شاملًا الضرائب. أما فروق أسعار الصرف التي يطبقها بنكك فهي خارج سيطرة Sigo.

## 9. استردادات مدفوعات الويب عبر البنوك ومؤسسات الدفع

إذا دفعت ثمن العملات على موقعنا عبر بنك أو مؤسسة دفع، يُعاد استردادك عبر مسار الدفع نفسه. وبعد أن نتأكد أن عملات تلك العملية لا تزال غير مستخدمة ونوافق على الطلب، نبدأ الاسترداد إلى البطاقة أو الحساب البنكي أو المحفظة الإلكترونية الأصلية المستخدمة في الشراء. ولا نرسل الاسترداد أبداً إلى بطاقة أو IBAN أو محفظة إلكترونية مختلفة، أو إلى حساب شخص آخر.

نبدأ عمليات الاسترداد على الويب الموافق عليها خلال يومي عمل (2) من التأكد أن العملات غير مستخدمة. أما سرعة وصول الأموال إليك فتعتمد على بنكك ومؤسسة الدفع المعنية: استردادات البطاقات تستغرق عادةً 5–10 أيام عمل، والتحويلات البنكية قد تستغرق حتى 14 يوم عمل، خصوصاً إذا مرّت الدفعة عبر بنوك وسيطة. وقد يعرض بنكك العملية كقيد معلّق قبل أن تُضاف الأموال فعلياً إلى رصيدك المتاح.

إذا كانت البطاقة أو الحساب البنكي أو المحفظة الإلكترونية المستخدمة في الدفعة الأصلية مغلقة أو منتهية الصلاحية أو لم تعد قادرة على استقبال استرداد، فتواصل مع الدعم. وبعد أن نتحقق من هويتك ومن الدفعة، نتفق معك على طريقة آمنة لإعادة المبلغ، وعادةً تكون بتحويل إلى حساب بنكي باسمك.

لا تتقاضى Sigo أي رسوم مقابل استرداد عملية شراء موافق عليها. أما الرسوم التي يتقاضاها بنكك أو جهة إصدار بطاقتك أو شبكة البطاقات أو مؤسسة الدفع — مثل تكاليف تحويل العملة أو رسوم الحوالة — فتحددها تلك الجهات وتحتفظ بها، ولا تردها Sigo. وتُصدر الاستردادات بالمبلغ المحصّل شاملًا الضرائب وبالعملة نفسها للدفعة الأصلية.

## 10. نزاعات الاسترداد (chargeback) والنزاعات البنكية

نزاع الاسترداد (chargeback) هو طلب تقدّمه إلى جهة إصدار بطاقتك أو بنكك لعكس دفعة ببطاقة أو دفعة بنكية. إذا لم تعرف خصماً في كشف حسابك من sigochat.com أو من مزوّد دفع ظهر عند إتمام الدفع، فراسلنا أولاً على support@litxtech.com: فمعظم مشكلات الدفع، بما فيها الدفعات المكررة أو الفاشلة، نستطيع حلها بشكل أسرع.

في المدفوعات على الويب نتعاون مع البنك أو مؤسسة الدفع التي عالجت الدفعة ومع شبكة البطاقات المعنية، ونقدّم سجلات الطلب والتسليم اللازمة لمراجعة النزاع. وأثناء فتح نزاع استرداد أو تحقيق بنكي، قد نضع العملات المتنازع عليها قيد التجميد مؤقتاً أو نقيّد الرصيد المرتبط بها، وقد نشارك بيانات المعاملة مع البنك ومؤسسة الدفع وشبكة البطاقات بالقدر اللازم للرد على النزاع.

إذا صدر قرار نزاع الاسترداد لصالحك في عملية شراء استُخدمت منها عملات، تُسحب العملات غير المستخدمة المتبقية من تلك العملية، وقد تُستوفى قيمة ما سُلّم بالفعل لمستخدمين آخرين عبر الهدايا أو المكالمات من رصيدك أو حسابك حيث يسمح القانون. وفتح نزاع استرداد بدلاً من مراسلتنا لا يُسقط حقوقك، وهذه السياسة لا تحدّ من أي حق قانوني تتمتع به.

## 11. حقوقك القانونية

لا شيء في هذه السياسة يحدّ من أي حق لك بموجب قوانين حماية المستهلك الإلزامية في بلد إقامتك أو يستبعده. وقاعدة الـ 24 ساعة هي التزام إضافي وطوعي من Sigo؛ ولا تحل محل حقوقك القانونية أو تقللها.

حيث يمنحك القانون الإلزامي حق إلغاء عملية شراء رقمية، يظل هذا الحق متاحًا وفقًا للشروط والمدد التي يحددها ذلك القانون. وحيث تكون هذه السياسة أكثر سخاءً من القانون — مثلًا بمنح 24 ساعة للعملات غير المستخدمة — تُطبَّق هذه السياسة. وحيث يكون القانون أكثر سخاءً من هذه السياسة، تكون الغلبة للقانون.

تنطبق هذه الحقوق بالتساوي سواء اشتريت العملات داخل التطبيق أم على موقعنا الإلكتروني عبر بنك أو مؤسسة دفع مرخّصة.

## 12. المشتريات الفاشلة أو المكررة أو غير المصرح بها

إذا دفعت ولم تصل العملات، أو خُصم ثمن الحزمة نفسها مرتين، أو لم تعرف عملية شراء ما، فتواصل فوراً مع الدعم على support@litxtech.com. سنراجع المعاملة مع المتجر أو، في حالة الدفع على الويب، مع البنك أو مؤسسة الدفع التي عالجتها، وإذا لم تُسلَّم العملية فسنعيد العملات أو نسترد قيمتها.

إذا كنت تعتقد أن شخصًا آخر استخدم حسابك أو طريقة دفعك دون إذن، فغيّر كلمة المرور وسجّل الخروج من جميع الأجهزة وتواصل معنا. وإذا كانت العملات لا تزال غير مستخدمة، فيمكننا عادةً مساعدتك باستردادها وتأمين الحساب.

إذا خُصم من بطاقتك أو حسابك البنكي مبلغ ورفعت نزاع استرداد بدلاً من مراسلتنا أولاً، فسنتعاون مع المتجر أو البنك أو مؤسسة الدفع وشبكة البطاقات المعنية. لاحظ أنه إذا كان الحساب قد استخدم عملات نُزع عنها لاحقاً عبر نزاع استرداد، فقد تعلّق Sigo الحساب وقد تستوفي قيمة الهدايا أو المكالمات التي سُلّمت بالفعل لمستخدمين آخرين، بالقدر الذي يسمح به القانون.

## 13. اشتراكات VIP والمنتجات الأخرى

VIP اشتراك متجدد وليس حزمة عملات. أما المشتريات داخل التطبيق فيفوترها ويجدّدها App Store أو Google Play، ويُلغى الاشتراك عبر المتجر نفسه — وليس أبداً بحذف التطبيق أو حسابك.

تخضع طلبات استرداد اشتراك VIP لقواعد المتجر وقوانين حماية المستهلك المعمول بها، وتشرح صفحات VIP لدينا كيفية الإلغاء وإدارة الاشتراك واستعادة الشراء. تنطبق سياسة الإلغاء والاسترداد هذه على العملات فقط ولا تغيّر أي حق لك يتعلق بالاشتراك.

## 14. حذف الحساب

يؤدي حذف حساب Sigo إلى إزالة محفظتك وعملاتك وسجل مشترياتك نهائيًا. ولا يمكن استرداد العملات غير المستخدمة بعد حذف الحساب، لأن الرصيد لم يعد موجودًا للتحقق منه.

إذا أردت استرداد قيمة عملات غير مستخدمة، فاطلب ذلك قبل حذف حسابك، ما دامت العملات لا تزال في محفظتك.

إذا أجريت عملية شراء على الويب عبر بنك أو مؤسسة دفع، فإننا نحتفظ بسجلات المعاملة المطلوبة لأغراض المحاسبة والضرائب والنزاعات حتى بعد حذف حسابك، على النحو الموضح في سياسة الخصوصية.

## 15. التحقق من الهوية والسجلات

لحماية العملاء من الاحتيال، قد يطلب الدعم منك تأكيد أنك صاحب حساب Sigo ووسيلة الدفع المستخدمة في الشراء — مثلاً بالكتابة من البريد الإلكتروني المرتبط بحسابك، أو بتقديم رقم الطلب أو نسخة محجوبة من الإيصال أو كشف الحساب البنكي، أو بالإجابة عن أسئلة أمنية. ولا نطلب أبداً رقم بطاقتك كاملاً أو رمز PIN أو كلمة المرور أو الرمز لمرة واحدة أو بيانات الخدمات المصرفية عبر الإنترنت، ولا يجب أن ترسلها لأي شخص.

تحتفظ Sigo بسجلات المشتريات والاستخدامات والاستردادات ومراجع البنوك ومؤسسات الدفع ومراسلات النزاعات للمدة اللازمة لمعالجة الاستردادات ونزاعات الاسترداد والالتزامات القانونية والضريبية والمحاسبية. وتُعالج البيانات الشخصية على النحو الموضح في سياسة الخصوصية.

## 16. الاحتيال وإساءة الاستخدام والتغييرات على هذه السياسة

قد ترفض Sigo الاسترداد، وعند الاقتضاء تعلّق الحساب أو تغلقه، إذا ارتأت بشكل معقول أن الطلب احتيالي أو مسيء — مثل طلبات استرداد متكررة للعملية نفسها، أو إيصالات مزوّرة، أو إساءة استخدام نزاعات الاسترداد، أو إساءة استخدام التحويلات البنكية أو حسابات مؤسسات الدفع، أو إعادة بيع العملات، أو استخدام وسائل دفع مسروقة، أو مشتريات يقوم بها قاصر أو تُجرى لصالحه.

قد نحدّث هذه السياسة لتعكس التغييرات في التطبيق أو المتاجر أو الدفع على الويب أو مؤسسات الدفع أو القانون. ويبيّن تاريخ «آخر تحديث» أعلى الصفحة أحدث مراجعة، والنسخة السارية وقت شرائك هي التي تنطبق على تلك العملية. وتُعلن التغييرات الجوهرية في التطبيق أو عبر البريد الإلكتروني قبل سريانها.

تخضع هذه السياسة لقوانين إنجلترا وويلز، دون المساس بالحمايات الإلزامية المقررة لك في مكان إقامتك.

نرحب بأسئلتك حول أي عملية شراء أو حول هذه السياسة على support@litxtech.com. تصدر Sigo عن شركة LITXTECH LTD، رقم الشركة 16745093، المسجلة في إنجلترا وويلز، 71-75 Shelton Street، Covent Garden، لندن WC2H 9JQ، المملكة المتحدة.

## أربع خطوات لطلب الاسترداد

1. **تواصل معنا من بريدك المسجّل** — راسل support@litxtech.com من عنوان البريد الإلكتروني المرتبط بحساب Sigo، أو افتح الإعدادات ← المساعدة في التطبيق. وفي حالة الشراء على الويب يمكنك أيضاً الرد على رسالة تأكيد الدفع التي وصلتك. ولا يمكن التحقق من طلب مرسل من عنوان غير مرتبط.
2. **أرسل الإيصال أو تفاصيل الطلب** — أرفق الإيصال أو رقم الطلب الذي استلمته من App Store أو Google Play، أو في حالة الدفع على الويب رقم الطلب وتأكيد الدفع من البنك أو مؤسسة الدفع، مع تاريخ الشراء والحزمة أو المبلغ وApple ID أو حساب Google أو البريد الإلكتروني أو مرجع الدفع المستخدم.
3. **لا تستخدم العملات حتى نرد** — اترك العملات كما هي ما دام الطلب مفتوحاً. وإذا استُخدمت أي عملة من العملية قبل اكتمال المراجعة، تصبح العملية غير قابلة للاسترداد.
4. **استلم قرارنا والاسترداد** — نرد خلال يومي عمل (2). وإذا تمت الموافقة، نبدأ الاسترداد عبر المتجر نفسه أو، في حالة الدفع على الويب، نعيده عبر البنك أو مؤسسة الدفع نفسها إلى البطاقة أو الحساب البنكي أو المحفظة الإلكترونية التي دفعت بها. وتعود الأموال إلى وسيلة دفعك الأصلية، عادةً خلال 5–10 أيام عمل للمتاجر والبطاقات وحتى 14 يوم عمل للتحويلات البنكية، وفقاً لبنكك.

> **عملاء الاتحاد الأوروبي والمملكة المتحدة.** إذا كنت مستهلكاً في الاتحاد الأوروبي أو المملكة المتحدة، فلديك عادةً 14 يوماً للعدول عن شراء محتوى رقمي، ما لم يبدأ التسليم بموافقتك الصريحة المسبقة وإقرارك بفقدان حقك في العدول. وقاعدة الـ 24 ساعة للعملات غير المستخدمة تسير إلى جانب هذه الحقوق ولا تُلغيها أبداً، سواء في مشتريات متاجر التطبيقات أم في المدفوعات على الويب عبر البنوك أو مؤسسات الدفع.

## هل لديك سؤال عن الاسترداد؟

يقرأ فريق الدعم كل رسالة ويرد خلال يومي عمل (2). راسلنا من البريد الإلكتروني المرتبط بحسابك: support@litxtech.com

### هل يمكنني استرداد قيمة عملات أرسلتها كهدية؟

لا. تُعد الهدية مستخدمة لحظة تسليمها، وسيتضرر الشخص الذي استلمها إذا عُكس الاسترداد. عمليات الشراء التي استُخدمت منها أي عملة — في الهدايا أو المكالمات أو أي ميزة أخرى — غير قابلة للاسترداد.

### كم من الوقت لدي لطلب الاسترداد؟

يمكن استرداد العملات المشتراة التي لا تزال غير مستخدمة خلال 24 ساعة من تاريخ الشراء. وبعد 24 ساعة لا يمكن إلغاء عملية الشراء أو استردادها بموجب هذه السياسة، لكن العملات تبقى في محفظتك وقابلة للاستخدام.

### كيف أطلب استرداد قيمة العملات غير المستخدمة؟

راسل support@litxtech.com من عنوانك المسجّل مرفقاً إيصال App Store أو Google Play أو رقم الطلب، أو في حالة الدفع على الويب رقم الطلب وتأكيد الدفع من البنك أو مؤسسة الدفع، مع تاريخ الشراء واسم الحزمة. لا تستخدم العملات حتى نرد، وعادةً خلال يومي عمل (2).

### ماذا يحدث لعملات المكافآت إذا استرددت المبلغ؟

لا تُسترد عملات المكافآت والترويج والاسترداد النقدي نقدًا. وعند استرداد عملية شراء، تُسحب عملات المكافآت المضافة بسببها من محفظتك؛ وإذا كانت قد استُخدمت، فقد تُخصم قيمتها من المبلغ المسترد.

### كم يستغرق الاسترداد؟

نبدأ الاستردادات الموافق عليها خلال يومي عمل (2). في مشتريات متاجر التطبيقات تعود الأموال عبر App Store أو Google Play، عادةً خلال 5–10 أيام عمل. وفي المدفوعات على الويب نرسل الاسترداد عبر البنك أو مؤسسة الدفع نفسها: استردادات البطاقات عادةً 5–10 أيام عمل والتحويلات البنكية حتى 14 يوم عمل، وفقاً لبنكك.

### بقيت عملاتي في محفظتي بعد 24 ساعة. هل ستختفي؟

لا. تبقى العملات المشتراة غير المستخدمة في محفظتك ما دام حسابك نشطًا وتحتفظ بقيمتها الكاملة. كل ما يحدث أنها لم تعد قابلة للصرف النقدي بموجب هذه السياسة.

### هل يمكنني شراء عملات على الموقع sigochat.com بالبطاقة أو بالتحويل البنكي؟

نعم. عندما تتوفر الدفع على الويب في sigochat.com، يمكنك الدفع بالبطاقة أو بالتحويل البنكي أو بأي طريقة أخرى تظهر عند الدفع. ويحصّل الدفعة البنك أو مؤسسة الدفع المرخّصة التي تعالجها لصالح Sigo، وتُضاف العملات إلى محفظتك في Sigo بمجرد تأكيد الدفعة.

### كيف تعمل استردادات الويب عبر البنوك؟

إذا دفعت على موقعنا وكانت العملات لا تزال غير مستخدمة، نعيد الاسترداد عبر البنك أو مؤسسة الدفع نفسها إلى البطاقة أو الحساب البنكي أو المحفظة الإلكترونية الأصلية. ولا نسترد أبداً إلى بطاقة أو IBAN أو شخص مختلف. وتبدأ استردادات الويب الموافق عليها خلال يومي عمل (2).

### كم يستغرق الاسترداد إلى البنك أو البطاقة؟

تصل استردادات البطاقات عادةً خلال 5–10 أيام عمل، وقد تستغرق التحويلات البنكية حتى 14 يوم عمل بحسب بنكك والبنوك الوسيطة. وقد يعرض بنكك العملية كقيد معلّق قبل إضافة المبلغ.

### هل يمكنكم استرداد دفعتي على الويب إلى IBAN أو بطاقة مختلفة؟

لا. تعود الاستردادات دائماً إلى وسيلة الدفع الأصلية. وإذا كانت تلك البطاقة أو الحساب مغلقاً، فتواصل مع الدعم؛ وبعد التحقق من هويتك ومن الدفعة نتفق على طريقة آمنة لإعادة المبلغ، وعادةً بتحويل إلى حساب بنكي باسمك.$rp_ar$),
  ('fil', 'Patakaran sa Pagkansela at Refund', $rp_fil$Ipapaliwanag ng Patakaran sa Pagkansela at Refund na ito kung kailan makakansela at maire-refund ang pagbili ng Sigo coin, kung paano gumagana ang 24-oras na rule para sa mga coin na hindi mo pa nagagamit, kung bakit hindi na maire-refund ang pagbili kung saan may nagamit nang coin — sa virtual gift sa ibang user, tawag o iba pang feature sa app — at kung paano gumagana ang refund para sa mga coin na binili sa app sa pamamagitan ng App Store o Google Play at sa mga binili sa aming website sa pamamagitan ng bangko o lisensyadong payment institution. Dapat itong basahin kasama ng aming Terms of Service.

**Maikling bersyon**

- Ang mga biniling coin na buo pa sa iyong wallet ay makakansela at maire-refund sa loob ng 24 oras mula sa petsa ng pagbili.
- Kapag may nagamit nang kahit isang coin mula sa pagbili — virtual gift sa ibang user, voice o video call, frame, photo unlock o iba pang feature — hindi na maire-refund ang pagbili.
- Hindi kailanman kinukuha ang refund mula sa nakatanggap ng regalo mo o sa user na kumita sa tawag. Iyan mismo ang dahilan kung bakit panghabang-buhay ang mga nagamit nang coin.
- Kung hindi ka hihingi ng refund, mananatili lang sa Sigo wallet mo ang mga biniling coin na hindi pa nagagamit at magagamit mo pa rin.
- Walang cash value ang promo, bonus at cashback coins at hindi kailanman binabayad nang cash.
- Palaging bumabalik ang refund sa orihinal na paraan ng pagbabayad — sa App Store o Google Play, o sa bangko o payment institution na nagproseso ng web payment mo — hindi kailanman sa ibang card, bank account o tao.

## 1. Saklaw ng patakarang ito

Saklaw ng patakarang ito ang mga virtual coin na binili sa loob ng Sigo mobile app para sa iOS (App Store) at Android (Google Play), at mga coin na binili sa aming website na sigochat.com kung saan ang bayad ay kinokolekta ng bangko o lisensyadong payment institution, kasama ang mga promo o bonus coin na ibinibigay sa mga pagbiling iyon. Hindi nito saklaw ang VIP subscription o iba pang store product, na hiwalay na tinatalakay sa seksyon 13.

Sa patakarang ito, ang “biniling coin” ay ang coin na binayaran mo; ang “bonus coin” ay ang coin na idinagdag ng Sigo bilang promo, package bonus o cashback; ang “nagamit na coin” ay anumang coin na nabawas sa iyong wallet para sa feature, regalo, tawag o iba pang item. Ang Sigo coin ay prepaid na virtual credit na walang cash value: hindi ito maaaring ilipat sa ibang tao at hindi maaaring i-cash out.

## 2. Paano ka makakabayad: app stores at web bank payments

Dalawang paraan ang pagbili ng Sigo coin. Sa loob ng Sigo mobile app, ang pagbili ay pinoproseso ng App Store (iOS) o Google Play (Android). Sa aming website na sigochat.com, maaari ring bayaran ang coin gamit ang card, bank transfer o iba pang paraan na makikita sa checkout, na kinokolekta ng bangko o lisensyadong payment institution na nagpoproseso ng bayad para sa Sigo.

Kapag nagbabayad ka sa aming website, ang bayad ay hinahawakan ng bangko o lisensyadong payment institution (halimbawa payment service provider, e-wallet o local payment method provider) na kumikilos para sa Sigo. Maaaring lumitaw ang pangalan ng bangko o payment institution na iyon sa card o bank statement mo sa tabi ng Sigo order. Limitado ang papel nito sa pagkolekta at, kung kailangan, pagbabalik ng bayad mo; ang mga coin ay idadagdag sa Sigo wallet mo at saklaw pa rin ng patakarang ito.

**Depende sa bansa mo, maaaring kabilang sa web payment sa sigochat.com ang:**

- credit at debit card payment (Visa, Mastercard at local card scheme);
- bank transfer at instant bank transfer na inaalok sa checkout;
- payment sa pamamagitan ng lisensyadong payment institution, e-wallet at local payment method;
- anumang iba pang paraan na nakikitang available sa checkout sa aming website.

## 3. Ang 24-oras na panuntunan para sa hindi nagamit na coin

Kung bumili ka ng coin at wala pang nagamit kahit isang coin mula sa pagbiling iyon, maaari mong kanselahin ang pagbili at humingi ng refund sa loob ng 24 oras mula sa petsa ng pagbili, binibilang mula sa sandaling kumpirmahin ng App Store o Google Play — o sa web payment, ng bangko o payment institution — ang bayad sa account mo.

Sadyang simple ang panuntunan: dapat nasa wallet mo pa rin ang mga coin, kumpleto at hindi pa nagalaw. Kapag natugunan ang mga kundisyon sa patakarang ito, sinisimulan namin ang refund sa orihinal na paraan ng pagbabayad, kinakansela ang pagbili, at inaalis sa wallet mo ang mga coin na saklaw ng refund kasama ang anumang bonus coin na naidagdag dahil sa pagbiling iyon.

Pagkatapos ng 24-oras na palugit, hindi na makakansela at maire-refund ang biniling coin sa ilalim ng patakarang ito. Hindi ito nawawala: nananatili ito sa iyong wallet hangga’t aktibo ang iyong account.

## 4. Kailan hindi maire-refund ang isang pagbili

Kapag may nagamit nang bahagi ng coin balance mo, final na ang pagbili at hindi na maire-refund. Totoo ito kahit ilang minuto o ilang linggo pa lang bago nabili ang coin, kahit isang coin o buong package ang nagamit, at kahit sa app o sa website mo ito binili.

Hindi ito teknikalidad. Ang nagamit na coin ay may naibigay nang halaga sa ibang tao. Kapag nagpadala ka ng virtual na regalo, nakikita ng tumanggap nito ang totoong regalo mula sa iyo; totoo rin sa kanila ang halagang naikredito sa kanila o sa isang creator sa isang tawag. Kung bawiin ng Sigo ang pagbili pagkatapos, isang inosenteng third party — ang tumanggap ng regalo o ang user na kumita sa tawag na iyon — ang mawawalan o mapaparusahan nang hindi makatarungan dahil sa desisyong wala silang kinalaman. Kaya mahigpit ang panuntunan: huwag gamitin ang kahit ano mula sa isang pagbili kung maaaring maghihingi ka pa ng refund.

**Kabilang sa mga paggamit na nagpapawalang-bisa sa refund, halimbawa:**

- mga virtual na regalong ipinadala sa ibang user sa chat, sa tawag o sa post;
- voice at video call, kung saan sinisingil ang coin bawat minuto ng konektadong oras;
- mga avatar frame, pag-unlock ng pribadong larawan, profile boost at iba pang item na may presyong coin;
- anumang iba pang feature, reward o extra na nagbabawas ng coin sa wallet mo.

## 5. Kung hindi ka hihingi ng refund

Opsyonal ang paghingi ng refund. Kung hindi ka hihingi, walang mangyayari sa balance mo: mananatili sa iyong Sigo wallet ang hindi nagamit na biniling coin, buo ang halaga nito at magagamit mo ito anumang oras sa anumang feature na saklaw nito.

Hindi nag-expire ang biniling coin habang maayos ang kalagayan ng account mo. Ang bonus coin ay maaaring mag-expire o bawiin ayon sa mga tuntunin ng promo, kaya pinakamabuting gamitin ito sa loob ng panahong nakasaad nang maikredito ito.

Makikita mo ang kasalukuyang balance at ang history ng mga pagbili, paggamit, regalo at refund sa wallet section ng app. Kung hindi ka sigurado kung ilang coin pa ang natitira mula sa isang partikular na pagbili, makipag-ugnayan sa support bago gumamit ng kahit ano.

Makikita mo ang kasalukuyang balance at history ng pagbili, paggamit, regalo at refund sa wallet section ng app. Kung hindi ka sigurado kung ilang coin pa ang natitira sa isang pagbili, makipag-ugnayan sa support bago gumamit ng kahit ano.

## 6. Bonus, promotional at cashback coins

Ang promotional coin, package bonus at cashback ay regalo ng Sigo, hindi pagbili. Walang cash value ang mga ito, hindi kailanman ibinabalik nang cash at hindi inililipat sa ibang account.

Kapag ni-refund ang isang pagbiling nagbigay ng bonus coin, inaalis ang bonus coin na idinagdag dahil dito kasama ng mga coin na ni-refund. Kung may nagamit na bahagi ng bonus coin, maaaring i-offset ng Sigo ang halaga nito sa refundable na halaga, o tanggihan ang refund kung ganun ang nakasaad sa promo, laging sa loob ng hangganan ng naaangkop na batas.

Maaari ring bawiin ang bonus kung na-reverse ang bayad, nag-file ng chargeback, binawi ng bangko o payment institution ang isang transfer, o inabuso ang promo.

## 7. Paano humingi ng pagkansela o refund

Ang refund ay pinangangasiwaan ng maliit na support team at bawat kahilingan ay sinusuri ng tao. Sundin ang mga hakbang na ito para maproseso ang kahilingan mo nang walang abala.

Para sa web purchase na binayaran sa bangko o payment institution, isama ang order number, halaga, petsa at payment reference na nakikita sa bank statement o confirmation message mo sa halip na store receipt. Huwag kailanman ipadala sa amin ang buong card number, card PIN o online banking password mo.

## 8. Mga app store purchase: proseso at tagal

Ang mga coin purchase sa loob ng Sigo mobile app ay pinoproseso ng Apple o Google, hindi mismo ng Sigo. Kaya bumabalik din sa store na humawak ng bayad ang mga refund ng pagbiling iyon: Apple para sa iOS purchase at Google para sa Android purchase. Hindi makapagpadala ang Sigo ng store refund sa ibang card, bank account o wallet. Ang mga pagbiling binayaran sa aming website sa pamamagitan ng bangko o payment institution ay hiwalay na tinatalakay sa seksyon 9.

Sinisimulan namin ang inaprubahang refund sa loob ng 2 business day matapos makumpirma na hindi nagamit ang mga coin. Ang tagal bago lumitaw ang pera sa statement mo ay depende sa store at sa iyong bangko, at karaniwang 5–10 business day; mas matagal ang ilang paraan ng pagbabayad.

Kung kailangan ng store na ikaw mismo ang maghain ng kahilingan — halimbawa sa “Iulat ang Isang Problema” sa website ng Apple o sa order history ng Google Play — sasabihin namin sa iyo nang eksakto kung saan i-click. Maaari ka ring makipag-ugnayan sa store mismo anumang oras; kapag inaprubahan ng store ang refund, aalisin sa wallet mo ang mga coin na saklaw nito.

Karaniwang ibinabalik ang refund sa parehong currency at sa halagang sinisingil, kasama ang buwis. Ang mga pagkakaiba sa palitan ng currency na ipinapataw ng bangko mo ay wala sa kontrol ng Sigo.

## 9. Mga refund ng web bank at payment institution

Kung binayaran mo ang coin sa aming website sa pamamagitan ng bangko o payment institution, ibinabalik ang refund sa parehong payment route. Kapag nakumpirma naming hindi pa nagagamit ang mga coin mula sa pagbiling iyon at inaprubahan ang request, sisimulan namin ang refund sa orihinal na card, bank account o e-wallet na ginamit sa pagbili. Hindi kami kailanman nagpapadala ng refund sa ibang card, IBAN o e-wallet, o sa account ng ibang tao.

Sinisimulan namin ang aprubadong web refund sa loob ng 2 business day matapos kumpirmahing hindi pa nagagamit ang mga coin. Depende sa bangko mo at sa kabilang payment institution kung gaano kabilis marating ang pera: karaniwang 5–10 business day ang card refund, at umaabot hanggang 14 business day ang bank transfer, lalo na kung dadaan pa ito sa mga intermediary bank. Maaaring ipakita ng bangko mo ang reversal bilang pending bago tuluyang ma-credit ang pera sa available balance mo.

Kung sarado na, expired na o hindi na makakatanggap ng refund ang card, bank account o e-wallet na ginamit sa orihinal na bayad, makipag-ugnayan sa support. Matapos naming ma-verify ang identity at bayad mo, magkasundo tayo sa ligtas na paraan ng pagbabalik ng pera, karaniwang sa pamamagitan ng transfer sa bank account na nakapangalan sa iyo.

Walang sinisingil na fee ang Sigo para sa refund ng aprubadong pagbili. Ang mga fee ng sarili mong bangko, card issuer, card scheme o payment institution — halimbawa currency conversion o transfer fee — ay sila ang nagtatakda at nagtatago noon at hindi ire-refund ng Sigo. Ang refund ay ibinibigay para sa halagang siningil, kasama ang buwis, sa parehong currency ng orihinal na bayad.

## 10. Mga chargeback at bangko dispute

Ang chargeback ay request mo sa card issuer o bangko mo na bawiin ang card o bank payment. Kung hindi mo re-recognize ang isang charge sa statement mo mula sa sigochat.com o sa payment provider na lumitaw sa checkout, mag-email muna sa support@litxtech.com: karamihan ng problema sa bayad, kabilang ang duplicate o failed payment, ay mas mabilis naming masosolusyunan.

Sa web payment, nakikipagtulungan kami sa bangko o payment institution na nagproseso ng bayad at sa kaugnay na card scheme, at ibinibigay namin ang order at delivery record na kailangan sa pag-review ng dispute. Habang bukas ang chargeback o bank investigation, maaari naming pansamantalang i-hold ang pinagtatalunang coin o limitahan ang kaugnay na balance, at maaari naming ibahagi ang transaction data sa bangko, payment institution at card scheme sa abot ng kinakailangan para sagutin ang dispute.

Kung mapapaboran ka ng desisyon sa chargeback para sa pagbiling may nagamit nang coin, aalisin ang natitirang hindi nagamit na coin mula sa pagbiling iyon, at ang halagang naipadala na sa ibang user sa pamamagitan ng regalo o tawag ay maaaring bawiin mula sa balance o account mo kung pinapayagan ng batas. Ang pag-file ng chargeback sa halip na makipag-ugnayan sa amin ay hindi nag-aalis ng karapatan mo, at hindi nililimitahan ng patakarang ito ang anumang karapatan mo sa batas.

## 11. Ang iyong mga karapatan sa batas

Walang probisyon sa patakarang ito na naglilimita o nagtatanggal ng anumang karapatan mo sa ilalim ng mandatoryong batas sa proteksyon ng mamimili sa iyong bansa. Ang 24-oras na panuntunan ay karagdagang kusang-loob na pangako ng Sigo; hindi nito pinapalitan o binabawasan ang iyong legal na karapatan.

Kung binibigyan ka ng mandatoryong batas ng karapatang kanselahin ang isang digital na pagbili, nananatili ang karapatang iyon sa ilalim ng mga kundisyon at takdang panahon na itinakda ng batas. Kung mas mapagbigay ang patakarang ito kaysa sa batas — halimbawa sa pagbibigay ng 24 oras para sa hindi nagamit na coin — ito ang umiiral. Kung mas mapagbigay ang batas kaysa sa patakarang ito, ang batas ang masusunod.

Pantay na naaangkop ang mga karapatang ito kahit binili mo ang coin sa loob ng app o sa aming website sa pamamagitan ng bangko o lisensyadong payment institution.

## 12. Nabigong, nadoble o hindi awtorisadong pagbili

Kung nagbayad ka pero hindi dumating ang coin, na-charge nang dalawang beses ang parehong package, o may hindi mo re-recognize na pagbili, agad na mag-email sa support@litxtech.com. Che-check namin ang transaction sa store o, sa web payment, sa bangko o payment institution na nagproseso nito, at kung hindi naipadala ang pagbili, ibabalik namin ang coin o ire-refund ito.

Kung sa tingin mo ay may ibang tao na gumamit ng account o paraan ng pagbabayad mo nang walang pahintulot, palitan ang password mo, mag-sign out sa lahat ng device at makipag-ugnayan sa amin. Kung hindi pa nagagamit ang coin, karaniwang matutulungan ka namin sa pamamagitan ng refund at pag-secure ng account.

Kung na-charge ang card o bank account mo at nag-file ka ng chargeback sa halip na mag-email muna sa amin, makikipagtulungan kami sa store, bangko o payment institution at kaugnay na card scheme. Tandaan na kapag may account na nagamit ng coin na na-chargeback kalaunan, maaaring suspindihin ng Sigo ang account at mabawi ang halaga ng regalo o tawag na naipadala na sa ibang user, sa abot ng pinapayagan ng batas.

## 13. Mga VIP subscription at iba pang produkto

Ang VIP ay paulit-ulit na subscription, hindi coin package. Ang mga pagbili sa loob ng app ay sinisingil at nire-renew ng App Store o Google Play, at kinakansela ang subscription sa parehong store — hindi kailanman sa pag-delete ng app o account mo.

Ang mga kahilingan ng refund para sa VIP subscription ay nasa ilalim ng mga tuntunin ng store at ng naaangkop na batas sa proteksyon ng mamimili, at ipinapaliwanag ng aming mga VIP page kung paano kanselahin, pamahalaan at ibalik ang isang pagbili. Ang Patakaran sa Pagkansela at Refund na ito ay para lamang sa coin at hindi nagbabago ng anumang karapatan mo sa isang subscription.

## 14. Pag-delete ng account

Ang pag-delete sa iyong Sigo account ay permanenteng nag-aalis ng wallet mo, mga coin mo at history ng pagbili. Hindi na maire-refund ang hindi nagamit na coin pagkatapos ma-delete ang account, dahil wala nang balance na maaaring i-verify.

Kung gusto mo ng refund para sa hindi nagamit na coin, humingi bago mo i-delete ang account mo, habang nasa wallet mo pa ang mga coin.

Kung gumawa ka ng web purchase sa pamamagitan ng bangko o payment institution, itinatago namin ang transaction record na kailangan para sa accounting, buwis at dispute kahit matapos ma-delete ang account mo, gaya ng nakasaad sa aming Privacy Policy.

## 15. Pagpapatunay ng pagkakakilanlan at mga rekord

Para maprotektahan ang mga customer sa fraud, maaaring hilingin ng support na kumpirmahin mo na pag-aari mo ang Sigo account at ang paraan ng pagbabayad na ginamit sa pagbili — halimbawa sa pagsusulat mula sa email na naka-link sa account mo, sa pagbibigay ng order number o nakatakip na kopya ng resibo o bank statement, o sa pagsagot sa security question. Hindi namin kailanman hinihingi ang buong card number, card PIN, password, one-time code o online banking credentials mo, at hindi mo dapat ito ipadala kaninuman.

Itinatago ng Sigo ang record ng pagbili, paggamit, refund, bank at payment institution reference at sulat sa dispute hangga't kailangan para sa refund, chargeback at legal, buwis o accounting na obligasyon. Pinoproseso ang personal data gaya ng nakasaad sa aming Privacy Policy.

## 16. Pandaraya, pag-abuso at mga pagbabago sa patakarang ito

Maaaring tanggihan ng Sigo ang refund at, kung naaangkop, suspindihin o isara ang account kung may makatwirang dahilan upang paniwalaan na ang request ay fraudulent o abusive — halimbawa paulit-ulit na refund request para sa parehong pagbili, pekeng resibo, abuso sa chargeback, maling paggamit ng bank transfer o payment institution account, pag-resell ng coin, paggamit ng stolen payment method, o pagbiling ginawa ng o para sa isang menor de edad.

Maaari naming i-update ang patakarang ito para i-reflect ang mga pagbabago sa app, sa mga store, sa web checkout, sa mga payment institution o sa batas. Ipinapakita ng petsa ng “Updated” sa itaas ng page ang pinakabagong revision, at ang bersyong in effect noong bumili ka ang naaangkop sa pagbiling iyon. Inaanunsyo ang mahahalagang pagbabago sa app o sa email bago ito magkabisa.

Ang patakarang ito ay nasa ilalim ng mga batas ng England at Wales, nang hindi naaapektuhan ang mga mandatoryong proteksyong nararapat sa iyo sa iyong lugar.

Malugod naming tinatanggap ang mga tanong tungkol sa isang pagbili o sa patakarang ito sa support@litxtech.com. Ang Sigo ay inilalathala ng LITXTECH LTD, company no. 16745093, nakarehistro sa England at Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Apat na hakbang para humingi ng refund

1. **Makipag-ugnayan sa amin mula sa registered email mo** — Mag-email sa support@litxtech.com mula sa email address na naka-link sa Sigo account mo, o buksan ang Settings → Help sa app. Para sa web purchase, maaari mo rin sagutin ang payment confirmation email na natanggap mo. Hindi ma-verify ang request mula sa hindi kaugnay na address.
2. **Ipadala ang resibo o detalye ng order** — Isama ang resibo o order number na natanggap mo mula sa App Store o Google Play o, sa web payment, ang order number at payment confirmation mula sa bangko o payment institution, kasama ang petsa ng pagbili, package o halaga at ang Apple ID, Google account, email address o payment reference na ginamit.
3. **Huwag gamitin ang coin hanggang sumagot kami** — Iwanang hindi nagagamit ang coin habang bukas ang request. Kapag may nagamit na coin mula sa pagbili bago matapos ang review, hindi na maire-refund ang pagbili.
4. **Tanggapin ang desisyon at refund** — Sumasagot kami sa loob ng 2 business day. Kung aprubado, sisimulan namin ang refund sa parehong store o, sa web payment, ibabalik ito sa parehong bangko o payment institution patungo sa card, bank account o e-wallet na pinagbayaran mo. Bumabalik ang pera sa orihinal na paraan ng pagbabayad, karaniwang 5–10 business day para sa store at card at hanggang 14 business day para sa bank transfer, depende sa bangko mo.

> **Mga customer sa EU at UK.** Kung consumer ka sa European Union o United Kingdom, karaniwang may 14 araw ka para mag-withdraw sa digital content purchase maliban kung nagsimula ang supply nang may naunang malinaw na pahintulot mo at pag-amin na mawawala ang karapatan mong mag-withdraw. Ang 24-oras na rule namin sa hindi nagagamit na coin ay karagdagan sa mga karapatang ito at hindi kailanman inaalis ang mga ito, sa app store purchase man o sa web payment sa bangko o payment institution.

## May tanong tungkol sa refund?

Binabasa ng aming support team ang bawat mensahe at tumutugon sa loob ng 2 business day. Sumulat sa amin mula sa email na nakakabit sa iyong account: support@litxtech.com

### Maaari ba akong makakuha ng refund sa mga coin na naipadala ko na bilang regalo?

Hindi. Nagamit na ang regalo sa sandaling maipadala ito, at mapapahamak ang tumanggap nito kung babawiin ang refund. Ang mga pagbiling may nagamit nang coin — sa regalo, tawag o iba pang feature — ay hindi na maire-refund.

### Gaano katagal ako bago makahingi ng refund?

Ang hindi nagamit na biniling coin ay maaaring i-refund sa loob ng 24 oras mula sa petsa ng pagbili. Pagkalipas ng 24 oras, hindi na makakansela o maire-refund ang pagbili sa ilalim ng patakarang ito, ngunit nananatili ang coin sa wallet mo at magagamit pa rin.

### Paano ako hihingi ng refund para sa hindi nagamit na coin?

Mag-email sa support@litxtech.com mula sa registered address mo kasama ang resibo o order number mula sa App Store o Google Play o, sa web payment, ang order number at payment confirmation mula sa bangko o payment institution, petsa ng pagbili at pangalan ng package. Huwag gamitin ang coin hanggang sumagot kami, karaniwang sa loob ng 2 business day.

### Ano ang mangyayari sa bonus coin kung makuha ko ang refund?

Ang bonus, promotional at cashback coin ay hindi ibinabalik nang cash. Kapag ni-refund ang isang pagbili, inaalis sa wallet mo ang bonus coin na idinagdag dahil dito; kung nagamit na ang mga ito, maaaring i-offset ang halaga nila sa refund.

### Gaano katagal ang refund?

Sinisimulan namin ang aprubadong refund sa loob ng 2 business day. Sa app store purchase, bumabalik ang pera sa pamamagitan ng App Store o Google Play, karaniwang sa loob ng 5–10 business day. Sa web payment, ipinapadala namin ang refund sa parehong bangko o payment institution: karaniwang 5–10 business day ang card at hanggang 14 business day ang bank transfer, depende sa bangko mo.

### Nasa wallet ko pa rin ang coin ko pagkatapos ng 24 oras. Mawawala ba ito?

Hindi. Ang hindi nagamit na biniling coin ay nananatili sa wallet mo hangga’t aktibo ang account mo at buo ang halaga nito. Hindi na lang ito maaaring ipalit sa cash refund sa ilalim ng patakarang ito.

### Maaari ba akong bumili ng coin sa website na sigochat.com gamit ang card o bank transfer?

Oo. Kapag may web checkout sa sigochat.com, maaari kang magbayad gamit ang card, bank transfer o iba pang paraan na makikita sa checkout. Kinokolekta ang bayad ng bangko o lisensyadong payment institution na nagpoproseso nito para sa Sigo, at idinadagdag ang coin sa Sigo wallet mo kapag nakumpirma ang bayad.

### Paano gumagana ang web bank refund?

Kung nagbayad ka sa aming website at hindi pa nagagamit ang coin, ibinabalik namin ang refund sa parehong bangko o payment institution patungo sa orihinal na card, bank account o e-wallet. Hindi kami kailanman nagre-refund sa ibang card, IBAN o tao. Sinisimulan ang aprubadong web refund sa loob ng 2 business day.

### Gaano katagal ang bank o card refund?

Karaniwang dumarating ang card refund sa loob ng 5–10 business day, at umaabot hanggang 14 business day ang bank transfer depende sa bangko mo at sa mga intermediary bank. Maaaring ipakita ng bangko mo ang reversal bilang pending bago ma-credit ang pera.

### Maire-refund ba ninyo ang web payment ko sa ibang IBAN o card?

Hindi. Palaging bumabalik ang refund sa orihinal na paraan ng pagbabayad. Kung sarado na ang card o account na iyon, makipag-ugnayan sa support; matapos naming ma-verify ang identity at bayad mo, magkasundo tayo sa ligtas na paraan ng pagbabalik ng pera, karaniwang sa bank account na nakapangalan sa iyo.$rp_fil$),
  ('pt', 'Política de Cancelamento e Reembolso', $rp_pt$Esta Política de Cancelamento e Reembolso explica quando uma compra de moedas Sigo pode ser cancelada e reembolsada, como funciona a regra de 24 horas para as moedas que você não gastou, por que uma compra da qual qualquer moeda já foi gasta — em um presente virtual para outro usuário, uma chamada ou qualquer outro recurso do app — não pode ser reembolsada, e como funcionam os reembolsos de moedas compradas dentro do app pela App Store ou Google Play e de moedas compradas em nosso site através de um banco ou instituição de pagamento licenciada. Deve ser lida em conjunto com nossos Termos de Serviço.

**Resumo rápido**

- As moedas compradas que ainda estão intactas na sua carteira podem ser canceladas e reembolsadas em até 24 horas da data da compra.
- Assim que qualquer moeda de uma compra é gasta — um presente virtual para outro usuário, uma chamada de voz ou vídeo, uma moldura, desbloqueio de foto ou qualquer outro recurso — essa compra não é reembolsável.
- Um reembolso nunca é retirado de quem recebeu seu presente nem do usuário que ganhou em uma chamada. É exatamente por isso que as moedas gastas são definitivas.
- Se você não pedir reembolso, as moedas compradas não gastas continuam na sua carteira Sigo e permanecem disponíveis para você.
- Moedas promocionais, de bônus e de cashback não têm valor em dinheiro e nunca são pagas em dinheiro.
- Os reembolsos sempre voltam ao método de pagamento original — pela App Store ou Google Play, ou pelo banco ou instituição de pagamento que processou seu pagamento web — nunca para outro cartão, conta bancária ou pessoa.

## 1. Abrangência desta política

Esta política se aplica às moedas virtuais compradas dentro do app móvel Sigo para iOS (App Store) e Android (Google Play), e às moedas compradas em nosso site sigochat.com cujo pagamento é coletado por um banco ou instituição de pagamento licenciada, junto com quaisquer moedas promocionais ou de bônus creditadas nessas compras. Não abrange assinaturas VIP ou outros produtos das lojas, tratados separadamente na seção 13.

Nesta política, “moedas compradas” são as moedas que você pagou; “moedas de bônus” são as que a Sigo adicionou como promoção, bônus de pacote ou cashback; “moedas gastas” são as moedas debitadas da sua carteira por um recurso, presente, chamada ou outro item. As moedas Sigo são crédito virtual pré-pago sem valor em dinheiro: não podem ser transferidas para outra pessoa nem trocadas por dinheiro.

## 2. Como você pode pagar: lojas de apps e pagamentos bancários web

Você pode comprar moedas Sigo de duas formas. Dentro do app móvel Sigo, a compra é processada pela App Store (iOS) ou pelo Google Play (Android). Em nosso site sigochat.com, as compras de moedas também podem ser pagas com cartão, transferência bancária ou outro método mostrado no checkout, coletado pelo banco ou instituição de pagamento licenciada que processa o pagamento para a Sigo.

Quando você paga em nosso site, o pagamento é tratado por um banco ou instituição de pagamento licenciada (por exemplo, um provedor de serviços de pagamento, carteira digital ou provedor local) que atua em nome da Sigo. O nome desse banco ou instituição de pagamento pode aparecer na sua fatura ou extrato bancário ao lado do pedido da Sigo. O papel dele se limita a coletar e, quando necessário, devolver seu pagamento; as moedas são creditadas na sua carteira Sigo e continuam sujeitas a esta política.

**Dependendo do seu país, os pagamentos web no sigochat.com podem incluir:**

- pagamentos com cartão de crédito e débito (Visa, Mastercard e bandeiras locais);
- transferências bancárias e transferências instantâneas oferecidas no checkout;
- pagamentos por instituições de pagamento licenciadas, carteiras digitais e métodos locais;
- qualquer outro método mostrado como disponível no checkout em nosso site.

## 3. A regra das 24 horas para moedas não gastas

Se você comprou moedas e nenhuma moeda dessa compra foi gasta, você pode cancelar a compra e pedir reembolso em até 24 horas da data da compra, contadas a partir do momento em que a App Store ou o Google Play — ou, em um pagamento web, o banco ou a instituição de pagamento — confirma o pagamento para a sua conta.

A regra é deliberadamente simples: as moedas precisam estar na sua carteira, completas e intocadas. Quando as condições desta política são atendidas, iniciamos o reembolso pelo método de pagamento original, a compra é cancelada e as moedas cobertas pelo reembolso são removidas da sua carteira junto com quaisquer moedas de bônus creditadas por essa compra.

Depois de passadas as 24 horas, as moedas compradas não podem mais ser canceladas ou reembolsadas sob esta política. Elas não desaparecem: permanecem na sua carteira enquanto a sua conta estiver ativa.

## 4. Quando uma compra não é reembolsável

Assim que qualquer parte do seu saldo de moedas é gasta, a compra se torna definitiva e não reembolsável. Isso vale tanto se as moedas foram compradas minutos ou semanas atrás, tanto se uma moeda ou todo o pacote foi usado, e tanto se a compra foi feita no app como em nosso site.

O motivo não é uma tecnicidade. Uma moeda gasta já entregou algo de valor a outra pessoa. Quando você envia um presente virtual, quem o recebe vê um presente real vindo de você; o valor creditado a essa pessoa, ou a um criador numa chamada, também é real para ela. Se a Sigo revertesse a compra depois, um terceiro inocente — quem recebeu o presente ou quem ganhou naquela chamada — ficaria no prejuízo ou seria injustamente penalizado por uma decisão da qual não participou. É por isso que a regra é rígida: não gaste nada de uma compra se puder vir a querer reembolso.

**Entre os gastos que tornam a compra não reembolsável estão, por exemplo:**

- presentes virtuais enviados a outro usuário num chat, numa chamada ou numa publicação;
- chamadas de voz e vídeo, em que as moedas são cobradas por minuto de tempo conectado;
- molduras de avatar, desbloqueio de fotos privadas, impulsos de perfil e qualquer outro item com preço em moedas;
- qualquer outro recurso, recompensa ou extra que debite moedas da sua carteira.

## 5. Se você não pedir reembolso

Pedir reembolso é opcional. Se você não pedir, nada muda no seu saldo: as moedas compradas e não gastas ficam na sua carteira Sigo, mantêm o valor integral e podem ser usadas a qualquer momento nos recursos que cobrem.

As moedas compradas não expiram enquanto a sua conta estiver em ordem. As moedas de bônus podem expirar ou ser retiradas conforme os termos promocionais, por isso convém usá-las dentro do prazo indicado quando foram creditadas.

Você pode consultar o saldo atual e o histórico de compras, gastos, presentes e reembolsos na seção de carteira do app. Em caso de dúvida sobre quantas moedas restam de uma compra específica, fale com o suporte antes de gastar qualquer coisa.

Você pode conferir seu saldo atual e o histórico de compras, gastos, presentes e reembolsos na seção de carteira do app. Se não tiver certeza de quantas moedas restam de uma compra específica, fale com o suporte antes de gastar qualquer coisa.

## 6. Moedas de bônus, promocionais e de cashback

Moedas promocionais, bônus de pacote e cashback são um presente da Sigo, não uma compra. Não têm valor em dinheiro, nunca são reembolsadas em espécie e não são transferidas para outra conta.

Quando uma compra que gerou moedas de bônus é reembolsada, as moedas de bônus creditadas por ela são removidas junto com as moedas reembolsadas. Se parte das moedas de bônus já tiver sido gasta, a Sigo pode compensar o valor delas contra o montante reembolsável ou recusar o reembolso quando os termos da promoção assim o disserem, sempre dentro dos limites da lei aplicável.

Os bônus também podem ser revertidos se um pagamento for estornado, uma contestação de cobrança for aberta, um banco ou instituição de pagamento solicitar a devolução de uma transferência ou uma promoção for abusada.

## 7. Como pedir cancelamento ou reembolso

Os reembolsos são tratados por uma pequena equipe de suporte e cada pedido é analisado por uma pessoa. Siga estes passos para que o seu pedido seja processado sem demora.

Para uma compra web paga por banco ou instituição de pagamento, inclua o número do pedido, o valor, a data e a referência de pagamento que aparece no seu extrato bancário ou mensagem de confirmação, em vez do recibo da loja. Nunca nos envie o número completo do cartão, a senha do cartão ou a senha do internet banking.

## 8. Compras em lojas de apps: processamento e prazos

As compras de moedas feitas dentro do app móvel Sigo são processadas pela Apple ou pelo Google, não diretamente pela Sigo. Por isso os reembolsos dessas compras também voltam pela loja que processou o pagamento: Apple para compras iOS e Google para compras Android. A Sigo não pode enviar um reembolso da loja para outro cartão, conta bancária ou carteira. As compras pagas em nosso site por banco ou instituição de pagamento são tratadas separadamente na seção 9.

Iniciamos os reembolsos aprovados em até 2 dias úteis após confirmar que as moedas não foram gastas. O tempo até o dinheiro aparecer no seu extrato depende da loja e do seu banco e costuma ser de 5 a 10 dias úteis; alguns métodos de pagamento demoram mais.

Se a loja exigir que você mesmo envie o pedido diretamente — por exemplo, pelo “Relatar um problema” no site da Apple ou pelo histórico de pedidos do Google Play — diremos exatamente onde clicar. Você também pode falar com a loja por conta própria a qualquer momento; quando a loja aprova um reembolso, as moedas cobertas por ele são removidas da sua carteira.

Os reembolsos são normalmente emitidos na mesma moeda e pelo valor cobrado, incluindo impostos. As diferenças cambiais aplicadas pelo seu banco estão fora do controle da Sigo.

## 9. Reembolsos de pagamentos web por bancos e instituições de pagamento

Se você pagou moedas em nosso site por meio de um banco ou instituição de pagamento, seu reembolso é enviado pela mesma via de pagamento. Depois que confirmamos que as moedas dessa compra continuam não gastas e aprovamos o pedido, iniciamos o reembolso para o cartão, conta bancária ou carteira digital original usado na compra. Nunca enviamos reembolso para outro cartão, IBAN ou carteira digital, nem para a conta de outra pessoa.

Iniciamos os reembolsos web aprovados em até 2 dias úteis após confirmar que as moedas estão não gastas. A rapidez com que o dinheiro chega até você depende do seu banco e da instituição de pagamento envolvida: reembolsos em cartão costumam levar 5–10 dias úteis e transferências bancárias podem levar até 14 dias úteis, especialmente se o pagamento passar por bancos intermediários. Seu banco pode mostrar o estorno como pendente antes que os valores entrem no seu saldo disponível.

Se o cartão, a conta bancária ou a carteira digital usados no pagamento original estiverem encerrados, vencidos ou impossibilitados de receber o reembolso, fale com o suporte. Depois de verificarmos sua identidade e o pagamento, combinaremos uma forma segura de devolver o dinheiro, normalmente por transferência para uma conta bancária em seu nome.

A Sigo não cobra taxa para reembolsar uma compra aprovada. Taxas cobradas pelo seu próprio banco, emissor do cartão, bandeira ou instituição de pagamento — por exemplo, conversão de moeda ou tarifas de transferência — são definidas e retidas por eles e não são reembolsáveis pela Sigo. Os reembolsos são emitidos pelo valor cobrado, incluindo impostos, na mesma moeda do pagamento original.

## 10. Chargebacks e disputas bancárias

Um chargeback (contestação de cobrança) é um pedido que você faz ao emissor do cartão ou ao seu banco para reverter um pagamento em cartão ou bancário. Se você não reconhece uma cobrança na sua fatura vinda de sigochat.com ou de um provedor de pagamento mostrado no checkout, fale primeiro com support@litxtech.com: a maioria dos problemas de pagamento, incluindo cobranças duplicadas ou falhas, conseguimos resolver mais rápido.

Nos pagamentos web cooperamos com o banco ou instituição de pagamento que processou o pagamento e com a bandeira aplicável, e fornecemos os registros de pedido e entrega necessários para analisar a disputa. Enquanto um chargeback ou investigação bancária estiver aberto, podemos bloquear temporariamente as moedas contestadas ou restringir o saldo relacionado, e podemos compartilhar dados da transação com o banco, a instituição de pagamento e a bandeira na medida necessária para responder à disputa.

Se um chargeback for decidido a seu favor em relação a uma compra da qual moedas já foram gastas, as moedas não gastas dessa compra serão removidas, e o valor já entregue a outros usuários por presentes ou chamadas poderá ser recuperado do seu saldo ou conta quando a lei permitir. Abrir um chargeback em vez de falar conosco não retira seus direitos, e esta política não limita nenhum direito legal que você tenha.

## 11. Os seus direitos legais

Nada nesta política limita ou exclui qualquer direito que você tenha nos termos da legislação obrigatória de defesa do consumidor do país onde reside. A regra das 24 horas é um compromisso adicional e voluntário da Sigo; não substitui nem reduz os seus direitos legais.

Quando a lei obrigatória lhe confere o direito de cancelar uma compra digital, esse direito permanece disponível nas condições e prazos fixados por essa lei. Quando esta política é mais generosa do que a lei — por exemplo, ao permitir 24 horas para moedas não gastas — aplica-se esta política. Quando a lei é mais generosa do que esta política, prevalece a lei.

Esses direitos se aplicam igualmente, quer você tenha comprado moedas dentro do app, quer em nosso site por meio de um banco ou instituição de pagamento licenciada.

## 12. Compras com falha, duplicadas ou não autorizadas

Se você pagou mas as moedas não chegaram, se o mesmo pacote foi cobrado duas vezes ou se você não reconhece uma compra, fale imediatamente com o suporte em support@litxtech.com. Vamos verificar a transação com a loja ou, em pagamento web, com o banco ou instituição de pagamento que o processou e, se a compra não foi entregue, restaurar ou reembolsar as moedas.

Se você acredita que outra pessoa usou a sua conta ou o seu método de pagamento sem permissão, altere a sua senha, encerre a sessão em todos os dispositivos e fale conosco. Se as moedas ainda não foram gastas, geralmente podemos ajudar reembolsando-as e protegendo a conta.

Se seu cartão ou conta bancária foi cobrado e você abrir um chargeback em vez de falar conosco primeiro, cooperaremos com a loja, o banco ou instituição de pagamento e a bandeira aplicável. Lembre-se de que, quando uma conta gastou moedas que depois foram objeto de chargeback, a Sigo pode suspender a conta e recuperar o valor de presentes ou chamadas já entregues a outros usuários, na medida permitida por lei.

## 13. Assinaturas VIP e outros produtos

O VIP é uma assinatura recorrente, não um pacote de moedas. As compras feitas dentro do app são cobradas e renovadas pela App Store ou pelo Google Play, e a assinatura é cancelada pela mesma loja — nunca apagando o app ou sua conta.

Os pedidos de reembolso de uma assinatura VIP regem-se pelas regras da loja e pela legislação de defesa do consumidor aplicável, e as nossas páginas VIP explicam como cancelar, gerenciar e restaurar uma compra. Esta Política de Cancelamento e Reembolso aplica-se apenas às moedas e não altera qualquer direito seu relativo a uma assinatura.

## 14. Exclusão da conta

Excluir a sua conta Sigo remove de forma permanente a sua carteira, as suas moedas e o seu histórico de compras. As moedas não gastas não podem ser reembolsadas depois que a conta é excluída, porque o saldo já não existe para verificação.

Se quiser um reembolso pelas moedas não gastas, solicite-o antes de excluir a conta, enquanto as moedas ainda estão na sua carteira.

Se você fez uma compra web por meio de um banco ou instituição de pagamento, mantemos os registros da transação exigidos para contabilidade, impostos e disputas mesmo após a exclusão da sua conta, conforme explicado na nossa Política de Privacidade.

## 15. Verificação de identidade e registros

Para proteger os clientes contra fraude, o suporte pode pedir que você confirme que é o titular da conta Sigo e do método de pagamento usado na compra — por exemplo, escrevendo do e-mail vinculado à sua conta, informando o número do pedido ou uma cópia mascarada do recibo ou extrato bancário, ou respondendo a perguntas de segurança. Nunca pedimos o número completo do cartão, a senha do cartão, sua senha, código de uso único ou credenciais de internet banking, e você nunca deve enviá-los a ninguém.

A Sigo mantém registros de compras, gastos, reembolsos, referências de bancos e instituições de pagamento e correspondência sobre disputas pelo tempo necessário para tratar reembolsos, chargebacks e obrigações legais, fiscais ou contábeis. Os dados pessoais são tratados conforme descrito na nossa Política de Privacidade.

## 16. Fraude, abuso e alterações nesta política

A Sigo pode recusar um reembolso e, quando cabível, suspender ou encerrar uma conta se acreditar razoavelmente que o pedido é fraudulento ou abusivo — por exemplo, pedidos repetidos de reembolso para a mesma compra, recibos falsificados, abuso de chargeback, uso indevido de transferências bancárias ou contas de instituições de pagamento, revenda de moedas, uso de métodos de pagamento roubados ou compras feitas por ou para um menor de idade.

Podemos atualizar esta política para refletir mudanças no app, nas lojas, no checkout web, nas instituições de pagamento ou na lei. A data de “Atualizado” no topo da página mostra a revisão mais recente, e a versão vigente quando você comprou é a que se aplica àquela compra. Mudanças relevantes são anunciadas no app ou por e-mail antes de entrarem em vigor.

Esta política é regida pelas leis da Inglaterra e do País de Gales, sem afetar as proteções obrigatórias disponíveis para você onde reside.

Perguntas sobre uma compra ou sobre esta política são bem-vindas em support@litxtech.com. A Sigo é publicada pela LITXTECH LTD, sociedade n.º 16745093, registrada na Inglaterra e no País de Gales, 71-75 Shelton Street, Covent Garden, Londres WC2H 9JQ, Reino Unido.

## Quatro passos para pedir um reembolso

1. **Fale conosco pelo e-mail cadastrado** — Escreva para support@litxtech.com a partir do endereço de e-mail vinculado à sua conta Sigo, ou abra Configurações → Ajuda no app. Para uma compra web você também pode responder ao e-mail de confirmação de pagamento que recebeu. Um pedido de um endereço não relacionado não pode ser verificado.
2. **Envie o recibo ou os dados do pedido** — Inclua o recibo ou número do pedido recebido da App Store ou do Google Play ou, em um pagamento web, o número do pedido e a confirmação de pagamento do banco ou instituição de pagamento, junto com a data da compra, o pacote ou valor e o Apple ID, conta Google, e-mail ou referência de pagamento utilizados.
3. **Não gaste as moedas até respondermos** — Deixe as moedas intactas enquanto o pedido estiver aberto. Se qualquer moeda da compra for gasta antes de concluirmos a análise, a compra deixa de ser reembolsável.
4. **Receba nossa decisão e o reembolso** — Respondemos em até 2 dias úteis. Se aprovado, iniciamos o reembolso pela mesma loja ou, em pagamento web, devolvemos pelo mesmo banco ou instituição de pagamento para o cartão, conta bancária ou carteira digital com que você pagou. O dinheiro volta ao método de pagamento original, normalmente em 5–10 dias úteis para lojas e cartões e até 14 dias úteis para transferências bancárias, dependendo do seu banco.

> **Clientes da UE e do Reino Unido.** Se você é consumidor na União Europeia ou no Reino Unido, normalmente tem 14 dias para desistir de uma compra de conteúdo digital, salvo se o fornecimento começou com o seu consentimento prévio expresso e o reconhecimento de que perde o direito de desistência. Nossa regra de 24 horas para moedas não gastas soma-se a esses direitos e nunca os remove, tanto em compras de lojas de apps quanto em pagamentos web por bancos ou instituições de pagamento.

## Dúvidas sobre um reembolso?

A nossa equipe de suporte lê todas as mensagens e responde em 2 dias úteis. Escreva para nós a partir do e-mail vinculado à sua conta: support@litxtech.com

### Posso receber reembolso por moedas que já enviei como presente?

Não. Um presente é gasto no momento em que é entregue, e a pessoa que o recebeu seria prejudicada por uma reversão. As compras das quais alguma moeda já foi gasta — em presentes, chamadas ou qualquer outro recurso — não são reembolsáveis.

### Quanto tempo tenho para pedir um reembolso?

As moedas compradas que ainda não foram gastas podem ser reembolsadas em até 24 horas a contar da data da compra. Depois de 24 horas, a compra não pode mais ser cancelada ou reembolsada sob esta política, mas as moedas permanecem na sua carteira e continuam utilizáveis.

### Como peço reembolso das moedas não gastas?

Envie um e-mail para support@litxtech.com a partir do seu endereço cadastrado com o recibo ou número do pedido da App Store ou do Google Play ou, em pagamento web, o número do pedido e a confirmação de pagamento do seu banco ou instituição de pagamento, a data da compra e o nome do pacote. Não gaste as moedas até respondermos, normalmente em 2 dias úteis.

### O que acontece com as moedas de bônus se eu receber o reembolso?

Moedas de bônus, promocionais e de cashback não são reembolsadas em dinheiro. Quando uma compra é reembolsada, as moedas de bônus creditadas por ela são removidas da sua carteira; se já tiverem sido gastas, o valor delas pode ser compensado contra o reembolso.

### Quanto tempo demora o reembolso?

Iniciamos os reembolsos aprovados em até 2 dias úteis. Em compras de lojas de apps, o dinheiro volta pela App Store ou pelo Google Play, normalmente em 5–10 dias úteis. Em pagamentos web, enviamos o reembolso pelo mesmo banco ou instituição de pagamento: cartão costuma levar 5–10 dias úteis e transferência até 14 dias úteis, conforme o seu banco.

### As minhas moedas continuam na carteira depois de 24 horas. Elas vão desaparecer?

Não. As moedas compradas e não gastas permanecem na sua carteira enquanto a sua conta estiver ativa e mantêm o valor integral. Elas apenas deixam de poder ser trocadas por um reembolso em dinheiro sob esta política.

### Posso comprar moedas no site sigochat.com com cartão ou transferência bancária?

Sim. Quando existe um checkout web no sigochat.com, você pode pagar com cartão, transferência bancária ou outro método mostrado no checkout. O pagamento é coletado pelo banco ou instituição de pagamento licenciada que o processa para a Sigo, e as moedas são creditadas na sua carteira Sigo assim que o pagamento é confirmado.

### Como funcionam os reembolsos de pagamentos web por banco?

Se você pagou em nosso site e as moedas ainda não foram gastas, enviamos o reembolso pelo mesmo banco ou instituição de pagamento para o cartão, conta bancária ou carteira digital original. Nunca reembolsamos para outro cartão, IBAN ou pessoa. Os reembolsos web aprovados são iniciados em até 2 dias úteis.

### Quanto tempo leva um reembolso para banco ou cartão?

Os reembolsos em cartão costumam chegar em 5–10 dias úteis, e transferências bancárias podem levar até 14 dias úteis conforme o seu banco e os bancos intermediários. Seu banco pode mostrar o estorno como pendente antes de o valor ser creditado.

### Vocês podem reembolsar meu pagamento web para outro IBAN ou cartão?

Não. Os reembolsos sempre voltam ao método de pagamento original. Se esse cartão ou conta estiver encerrado, fale com o suporte; depois de verificarmos sua identidade e o pagamento, combinaremos uma forma segura de devolver o dinheiro, normalmente por transferência para uma conta bancária em seu nome.$rp_pt$),
  ('fr', 'Politique d’annulation et de remboursement', $rp_fr$La présente Politique d’annulation et de remboursement explique quand un achat de pièces Sigo peut être annulé et remboursé, comment fonctionne la règle des 24 heures pour les pièces que vous n’avez pas dépensées, pourquoi un achat dont une pièce a déjà été dépensée — en cadeau virtuel à un autre utilisateur, en appel ou dans toute autre fonctionnalité de l’application — ne peut pas être remboursé, et comment fonctionnent les remboursements des pièces achetées dans l’application via l’App Store ou Google Play et des pièces achetées sur notre site web via une banque ou un établissement de paiement agréé. Elle doit être lue avec nos Conditions d’utilisation.

**En résumé**

- Les pièces achetées encore intactes dans votre portefeuille peuvent être annulées et remboursées dans les 24 heures suivant la date d’achat.
- Dès qu’une pièce d’un achat est dépensée — cadeau virtuel à un autre utilisateur, appel audio ou vidéo, cadre, déverrouillage de photo ou toute autre fonctionnalité — cet achat n’est plus remboursable.
- Un remboursement n’est jamais repris à la personne qui a reçu votre cadeau ni à l’utilisateur qui a gagné sur un appel. C’est précisément pour cela que les pièces dépensées sont définitives.
- Si vous ne demandez pas de remboursement, les pièces achetées non dépensées restent simplement dans votre portefeuille Sigo et demeurent à votre disposition.
- Les pièces promotionnelles, bonus et cashback n’ont aucune valeur monétaire et ne sont jamais versées en espèces.
- Les remboursements reviennent toujours sur le moyen de paiement d’origine — via l’App Store ou Google Play, ou via la banque ou l’établissement de paiement qui a traité votre paiement web — jamais sur une autre carte, un autre compte bancaire ou une autre personne.

## 1. Champ d’application de cette politique

Cette politique s’applique aux pièces virtuelles achetées dans l’application mobile Sigo pour iOS (App Store) et Android (Google Play), ainsi qu’aux pièces achetées sur notre site web sigochat.com dont le paiement est encaissé par une banque ou un établissement de paiement agréé, y compris toute pièce promotionnelle ou bonus créditée avec ces achats. Elle ne couvre pas les abonnements VIP ni les autres produits des boutiques, traités séparément à la section 13.

Dans cette politique, les « pièces achetées » désignent les pièces que vous avez payées ; les « pièces bonus » celles que Sigo a ajoutées au titre d’une promotion, d’un bonus de pack ou d’un cashback ; les « pièces dépensées » toute pièce débitée de votre portefeuille pour une fonction, un cadeau, un appel ou un autre élément. Les pièces Sigo sont un crédit virtuel prépayé sans valeur en espèces : elles ne peuvent être transférées à une autre personne ni converties en argent.

## 2. Moyens de paiement : boutiques d’applications et paiements bancaires web

Vous pouvez acheter des pièces Sigo de deux façons. Dans l’application mobile Sigo, l’achat est traité par l’App Store (iOS) ou Google Play (Android). Sur notre site web sigochat.com, l’achat de pièces peut aussi être payé par carte, virement bancaire ou tout autre moyen affiché au paiement, encaissé par la banque ou l’établissement de paiement agréé qui traite le paiement pour Sigo.

Lorsque vous payez sur notre site web, le paiement est géré par une banque ou un établissement de paiement agréé (par exemple un prestataire de services de paiement, un portefeuille électronique ou un moyen de paiement local) agissant pour le compte de Sigo. Le nom de cette banque ou de cet établissement de paiement peut apparaître sur votre carte ou votre relevé bancaire à côté de la commande Sigo. Son rôle se limite à encaisser et, si nécessaire, à restituer votre paiement ; les pièces sont créditées sur votre portefeuille Sigo et restent soumises à la présente politique.

**Selon votre pays, les paiements web sur sigochat.com peuvent comprendre :**

- les paiements par carte de crédit et de débit (Visa, Mastercard et réseaux locaux) ;
- les virements bancaires et virements instantanés proposés au paiement ;
- les paiements via des établissements de paiement agréés, portefeuilles électroniques et moyens locaux ;
- tout autre moyen affiché comme disponible au paiement sur notre site web.

## 3. La règle des 24 heures pour les pièces non dépensées

Si vous avez acheté des pièces et qu’aucune pièce de cet achat n’a été dépensée, vous pouvez annuler l’achat et demander un remboursement dans les 24 heures suivant la date d’achat, comptées à partir du moment où l’App Store ou Google Play — ou, pour un paiement web, la banque ou l’établissement de paiement — confirme le paiement sur votre compte.

La règle est volontairement simple : les pièces doivent toujours se trouver dans votre portefeuille, entières et intactes. Lorsque les conditions de cette politique sont réunies, nous lançons le remboursement sur le moyen de paiement d’origine, l’achat est annulé et les pièces couvertes par le remboursement sont retirées de votre portefeuille, ainsi que les éventuelles pièces bonus créditées pour cet achat.

Passé le délai de 24 heures, les pièces achetées ne peuvent plus être annulées ni remboursées au titre de cette politique. Elles ne disparaissent pas : elles restent dans votre portefeuille tant que votre compte est actif.

## 4. Quand un achat n’est pas remboursable

Dès qu’une partie de votre solde de pièces a été dépensée, l’achat est définitif et non remboursable. Cela vaut que les pièces aient été achetées il y a quelques minutes ou quelques semaines, qu’une seule pièce ou le forfait entier ait été utilisé, et que l’achat ait été fait dans l’application ou sur notre site web.

La raison n’est pas une subtilité technique. Une pièce dépensée a déjà apporté quelque chose de valeur à quelqu’un d’autre. Lorsque vous envoyez un cadeau virtuel, la personne qui le reçoit voit un vrai cadeau de votre part ; la valeur créditée à cette personne, ou à un créateur lors d’un appel, est tout aussi réelle pour elle. Si Sigo annulait l’achat ensuite, un tiers innocent — le destinataire du cadeau ou l’utilisateur qui a gagné lors de cet appel — se retrouverait lésé ou pénalisé injustement pour une décision à laquelle il n’a pris aucune part. C’est pourquoi la règle est stricte : ne dépensez rien d’un achat si vous pensez pouvoir en demander le remboursement.

**Parmi les dépenses qui rendent un achat non remboursable :**

- les cadeaux virtuels envoyés à un autre utilisateur dans un chat, pendant un appel ou sur une publication ;
- les appels audio et vidéo, où les pièces sont facturées par minute de temps connecté ;
- les cadres d’avatar, le déverrouillage de photos privées, les mises en avant de profil et tout autre élément vendu en pièces ;
- toute autre fonction, récompense ou supplément qui débite des pièces de votre portefeuille.

## 5. Si vous ne demandez pas de remboursement

Demander un remboursement est facultatif. Si vous ne le faites pas, rien ne change pour votre solde : les pièces achetées non dépensées restent dans votre portefeuille Sigo, conservent toute leur valeur et peuvent être utilisées à tout moment sur les fonctions qu’elles couvrent.

Les pièces achetées n’expirent pas tant que votre compte est en règle. Les pièces bonus peuvent expirer ou être retirées selon leurs conditions promotionnelles ; il est donc préférable de les utiliser dans le délai indiqué lors de leur crédit.

Vous pouvez consulter votre solde actuel et l’historique des achats, dépenses, cadeaux et remboursements dans la section portefeuille de l’application. En cas de doute sur le nombre de pièces restantes d’un achat précis, contactez le support avant de dépenser quoi que ce soit.

Vous pouvez consulter votre solde actuel et l’historique des achats, dépenses, cadeaux et remboursements dans la section portefeuille de l’application. Si vous ne savez pas combien de pièces restent d’un achat précis, contactez le support avant de dépenser quoi que ce soit.

## 6. Pièces bonus, promotionnelles et cashback

Les pièces promotionnelles, les bonus de pack et le cashback sont un cadeau de Sigo, pas un achat. Ils n’ont aucune valeur en espèces, ne sont jamais remboursés en argent et ne sont pas transférés sur un autre compte.

Lorsqu’un achat ayant généré des pièces bonus est remboursé, les pièces bonus créditées pour cet achat sont retirées en même temps que les pièces remboursées. Si une partie des pièces bonus a déjà été dépensée, Sigo peut compenser leur valeur sur le montant remboursable ou refuser le remboursement lorsque les conditions de la promotion le prévoient, toujours dans les limites de la loi applicable.

Les bonus peuvent aussi être annulés si un paiement est annulé, si une rétrofacturation est ouverte, si une banque ou un établissement de paiement rappelle un virement ou si une promotion est détournée.

## 7. Comment demander une annulation ou un remboursement

Les remboursements sont traités par une petite équipe de support et chaque demande est examinée par une personne. Veuillez suivre ces étapes pour que votre demande soit traitée sans retard.

Pour un achat web payé par banque ou établissement de paiement, indiquez le numéro de commande, le montant, la date et la référence de paiement figurant sur votre relevé bancaire ou votre message de confirmation à la place du reçu de la boutique. Ne nous envoyez jamais votre numéro de carte complet, votre code PIN ou votre mot de passe de banque en ligne.

## 8. Achats en boutique d’application : traitement et délais

Les achats de pièces effectués dans l’application mobile Sigo sont traités par Apple ou Google, et non directement par Sigo. Les remboursements de ces achats reviennent donc aussi par la boutique qui a traité le paiement : Apple pour les achats iOS et Google pour les achats Android. Sigo ne peut pas envoyer un remboursement boutique sur une autre carte, un autre compte bancaire ou un autre portefeuille. Les achats payés sur notre site web via une banque ou un établissement de paiement sont traités séparément à la section 9.

Nous lançons les remboursements approuvés dans un délai de 2 jours ouvrés après avoir confirmé que les pièces n’ont pas été dépensées. Le délai d’apparition de la somme sur votre relevé dépend du magasin et de votre banque ; il est généralement de 5 à 10 jours ouvrés, davantage pour certains moyens de paiement.

Si le magasin exige que vous soumettiez la demande vous-même — par exemple via « Signaler un problème » sur le site d’Apple ou l’historique des commandes Google Play — nous vous indiquerons précisément où cliquer. Vous pouvez aussi contacter le magasin de votre côté à tout moment ; si le magasin approuve un remboursement, les pièces couvertes sont retirées de votre portefeuille.

Les remboursements sont normalement émis dans la même devise et pour le montant facturé, taxes comprises. Les écarts de change appliqués par votre banque échappent au contrôle de Sigo.

## 9. Remboursements des paiements web par banque et établissement de paiement

Si vous avez payé des pièces sur notre site web via une banque ou un établissement de paiement, votre remboursement est renvoyé par le même canal de paiement. Une fois que nous confirmons que les pièces de cet achat ne sont toujours pas dépensées et que la demande est approuvée, nous lançons le remboursement sur la carte, le compte bancaire ou le portefeuille électronique d’origine utilisé pour l’achat. Nous n’envoyons jamais de remboursement sur une autre carte, un autre IBAN ou portefeuille électronique, ni sur le compte d’une autre personne.

Nous lançons les remboursements web approuvés dans les 2 jours ouvrés suivant la confirmation que les pièces ne sont pas dépensées. Le délai de réception dépend de votre banque et de l’établissement de paiement concerné : les remboursements sur carte prennent généralement 5 à 10 jours ouvrés, et les virements bancaires jusqu’à 14 jours ouvrés, surtout si le paiement transite par des banques intermédiaires. Votre banque peut afficher le remboursement comme en attente avant que les fonds ne soient crédités sur votre solde disponible.

Si la carte, le compte bancaire ou le portefeuille électronique utilisé pour le paiement d’origine a été clôturé, a expiré ou ne peut plus recevoir de remboursement, contactez le support. Après vérification de votre identité et du paiement, nous conviendrons d’un moyen sûr de vous restituer l’argent, généralement par virement sur un compte bancaire à votre nom.

Sigo ne facture aucun frais pour rembourser un achat approuvé. Les frais prélevés par votre propre banque, l’émetteur de votre carte, le réseau de cartes ou l’établissement de paiement — par exemple les frais de change ou de virement — sont fixés et conservés par eux et ne sont pas remboursés par Sigo. Les remboursements sont émis pour le montant facturé, taxes comprises, dans la même devise que le paiement d’origine.

## 10. Rétrofacturations et litiges bancaires

Une rétrofacturation (chargeback) est une demande que vous adressez à l’émetteur de votre carte ou à votre banque pour annuler un paiement par carte ou bancaire. Si vous ne reconnaissez pas un prélèvement figurant sur votre relevé provenant de sigochat.com ou d’un prestataire de paiement affiché au paiement, écrivez-nous d’abord à support@litxtech.com : la plupart des problèmes de paiement, y compris les paiements en double ou échoués, se règlent plus vite avec nous.

Pour les paiements web, nous coopérons avec la banque ou l’établissement de paiement qui a traité le paiement et avec le réseau de cartes concerné, et nous fournissons les justificatifs de commande et de livraison nécessaires à l’examen du litige. Tant qu’une rétrofacturation ou une enquête bancaire est en cours, nous pouvons temporairement bloquer les pièces contestées ou restreindre le solde concerné, et partager les données de transaction avec la banque, l’établissement de paiement et le réseau de cartes dans la mesure nécessaire pour répondre au litige.

Si une rétrofacturation est décidée en votre faveur pour un achat dont des pièces ont déjà été dépensées, les pièces non dépensées de cet achat sont retirées, et la valeur déjà livrée à d’autres utilisateurs par des cadeaux ou des appels peut être récupérée sur votre solde ou votre compte lorsque la loi le permet. Ouvrir une rétrofacturation au lieu de nous écrire ne supprime pas vos droits, et la présente politique ne limite aucun droit légal dont vous disposez.

## 11. Vos droits légaux

Rien dans cette politique ne limite ni n’exclut un droit que vous tenez de la législation obligatoire de protection des consommateurs de votre pays de résidence. La règle des 24 heures est un engagement supplémentaire et volontaire de Sigo ; elle ne remplace ni ne réduit vos droits légaux.

Lorsque la loi obligatoire vous donne le droit d’annuler un achat numérique, ce droit reste disponible dans les conditions et délais fixés par cette loi. Lorsque cette politique est plus favorable que la loi — par exemple en accordant 24 heures pour les pièces non dépensées — c’est cette politique qui s’applique. Lorsque la loi est plus favorable que cette politique, la loi prévaut.

Ces droits s’appliquent de la même manière que vous ayez acheté des pièces dans l’application ou sur notre site web via une banque ou un établissement de paiement agréé.

## 12. Achats échoués, en double ou non autorisés

Si vous avez payé mais que les pièces ne sont jamais arrivées, que le même forfait a été facturé deux fois ou que vous ne reconnaissez pas un achat, contactez immédiatement le support à support@litxtech.com. Nous vérifierons la transaction auprès de la boutique ou, pour un paiement web, auprès de la banque ou de l’établissement de paiement qui l’a traité et, si l’achat n’a pas été livré, nous restaurerons ou rembourserons les pièces.

Si vous pensez que quelqu’un d’autre a utilisé votre compte ou votre moyen de paiement sans autorisation, changez votre mot de passe, déconnectez-vous de tous les appareils et contactez-nous. Si les pièces n’ont pas encore été dépensées, nous pouvons généralement vous aider en les remboursant et en sécurisant le compte.

Si votre carte ou votre compte bancaire a été débité et que vous ouvrez une rétrofacturation au lieu de nous écrire d’abord, nous coopérerons avec la boutique, la banque ou l’établissement de paiement et le réseau de cartes concerné. Notez que lorsqu’un compte a dépensé des pièces qui ont ensuite fait l’objet d’une rétrofacturation, Sigo peut suspendre le compte et récupérer la valeur des cadeaux ou appels déjà livrés à d’autres utilisateurs, dans la mesure permise par la loi.

## 13. Abonnements VIP et autres produits

VIP est un abonnement récurrent, et non un forfait de pièces. Les achats effectués dans l’application sont facturés et renouvelés par l’App Store ou Google Play, et l’abonnement se résilie via la même boutique — jamais en supprimant l’application ou votre compte.

Les demandes de remboursement d’un abonnement VIP sont régies par les règles du magasin et le droit de la consommation applicable, et nos pages VIP expliquent comment annuler, gérer et restaurer un achat. Cette Politique d’annulation et de remboursement ne s’applique qu’aux pièces et ne modifie aucun de vos droits concernant un abonnement.

## 14. Suppression du compte

La suppression de votre compte Sigo efface définitivement votre portefeuille, vos pièces et votre historique d’achats. Les pièces non dépensées ne peuvent pas être remboursées après la suppression du compte, car le solde n’existe plus pour être vérifié.

Si vous souhaitez un remboursement pour des pièces non dépensées, demandez-le avant de supprimer votre compte, tant que les pièces sont encore dans votre portefeuille.

Si vous avez effectué un achat web via une banque ou un établissement de paiement, nous conservons les justificatifs de transaction exigés pour la comptabilité, les impôts et les litiges même après la suppression de votre compte, comme expliqué dans notre Politique de confidentialité.

## 15. Vérification d’identité et archives

Pour protéger les clients contre la fraude, le support peut vous demander de confirmer que vous êtes titulaire du compte Sigo et du moyen de paiement utilisé pour l’achat — par exemple en écrivant depuis l’adresse e-mail liée à votre compte, en fournissant le numéro de commande ou une copie masquée du reçu ou du relevé bancaire, ou en répondant à des questions de sécurité. Nous ne demandons jamais votre numéro de carte complet, votre code PIN, votre mot de passe, votre code à usage unique ou vos identifiants de banque en ligne, et vous ne devez jamais les envoyer à personne.

Sigo conserve les archives des achats, dépenses, remboursements, références de banques et d’établissements de paiement et correspondance relative aux litiges aussi longtemps que nécessaire pour traiter les remboursements, les rétrofacturations et les obligations légales, fiscales ou comptables. Les données personnelles sont traitées comme décrit dans notre Politique de confidentialité.

## 16. Fraude, abus et modifications de cette politique

Sigo peut refuser un remboursement et, le cas échéant, suspendre ou fermer un compte si elle estime raisonnablement que la demande est frauduleuse ou abusive — par exemple des demandes répétées pour le même achat, de faux reçus, un abus de rétrofacturation, un usage détourné des virements bancaires ou des comptes d’établissements de paiement, la revente de pièces, l’utilisation de moyens de paiement volés ou des achats effectués par ou pour un mineur.

Nous pouvons mettre à jour cette politique pour refléter les changements de l’application, des boutiques, du paiement web, des établissements de paiement ou de la loi. La date « Mis à jour » en haut de cette page indique la dernière révision, et la version en vigueur lors de votre achat est celle qui s’applique à cet achat. Les changements importants sont annoncés dans l’application ou par e-mail avant leur entrée en vigueur.

Cette politique est régie par le droit de l’Angleterre et du Pays de Galles, sans préjudice des protections obligatoires dont vous bénéficiez là où vous résidez.

Les questions sur un achat ou sur cette politique sont bienvenues à support@litxtech.com. Sigo est édité par LITXTECH LTD, société n° 16745093, immatriculée en Angleterre et au Pays de Galles, 71-75 Shelton Street, Covent Garden, Londres WC2H 9JQ, Royaume-Uni.

## Quatre étapes pour demander un remboursement

1. **Écrivez-nous depuis votre e-mail enregistré** — Écrivez à support@litxtech.com depuis l’adresse e-mail liée à votre compte Sigo, ou ouvrez Paramètres → Aide dans l’application. Pour un achat web, vous pouvez aussi répondre à l’e-mail de confirmation de paiement reçu. Une demande provenant d’une adresse non liée ne peut pas être vérifiée.
2. **Envoyez le reçu ou les détails de la commande** — Joignez le reçu ou le numéro de commande reçu de l’App Store ou Google Play ou, pour un paiement web, le numéro de commande et la confirmation de paiement de la banque ou de l’établissement de paiement, ainsi que la date d’achat, le forfait ou montant et l’Apple ID, le compte Google, l’adresse e-mail ou la référence de paiement utilisés.
3. **Ne dépensez pas les pièces avant notre réponse** — Laissez les pièces intactes tant que la demande est en cours. Si une pièce de l’achat est dépensée avant la fin de l’examen, l’achat devient non remboursable.
4. **Recevez notre décision et le remboursement** — Nous répondons sous 2 jours ouvrés. Si la demande est approuvée, nous lançons le remboursement via la même boutique ou, pour un paiement web, le renvoyons par la même banque ou le même établissement de paiement sur la carte, le compte bancaire ou le portefeuille électronique utilisé. L’argent revient sur votre moyen de paiement d’origine, généralement sous 5 à 10 jours ouvrés pour les boutiques et les cartes et jusqu’à 14 jours ouvrés pour les virements bancaires, selon votre banque.

> **Clients de l’UE et du Royaume-Uni.** Si vous êtes consommateur dans l’Union européenne ou au Royaume-Uni, vous disposez normalement de 14 jours pour vous rétracter d’un achat de contenu numérique, sauf si la fourniture a commencé avec votre accord préalable exprès et la reconnaissance de la perte de votre droit de rétractation. Notre règle des 24 heures pour les pièces non dépensées s’ajoute à ces droits et ne les supprime jamais, que l’achat ait été fait en boutique d’application ou par paiement web via une banque ou un établissement de paiement.

## Des questions sur un remboursement ?

Notre équipe de support lit chaque message et répond sous 2 jours ouvrés. Écrivez-nous depuis l’e-mail lié à votre compte : support@litxtech.com

### Puis-je obtenir le remboursement de pièces déjà envoyées en cadeau ?

Non. Un cadeau est dépensé dès sa livraison, et la personne qui l’a reçu serait lésée par une annulation. Les achats dont des pièces ont été dépensées — en cadeaux, appels ou toute autre fonction — ne sont pas remboursables.

### Combien de temps ai-je pour demander un remboursement ?

Les pièces achetées encore non dépensées peuvent être remboursées dans les 24 heures suivant la date d’achat. Passé 24 heures, l’achat ne peut plus être annulé ni remboursé au titre de cette politique, mais les pièces restent dans votre portefeuille et demeurent utilisables.

### Comment demander le remboursement de pièces non dépensées ?

Écrivez à support@litxtech.com depuis votre adresse enregistrée avec le reçu ou le numéro de commande de l’App Store ou Google Play ou, pour un paiement web, le numéro de commande et la confirmation de paiement de votre banque ou établissement de paiement, la date d’achat et le nom du forfait. Ne dépensez pas les pièces avant notre réponse, généralement sous 2 jours ouvrés.

### Que deviennent les pièces bonus en cas de remboursement ?

Les pièces bonus, promotionnelles et cashback ne sont pas remboursées en argent. Lorsqu’un achat est remboursé, les pièces bonus créditées pour cet achat sont retirées de votre portefeuille ; si elles ont déjà été dépensées, leur valeur peut être compensée sur le remboursement.

### Combien de temps prend le remboursement ?

Nous lançons les remboursements approuvés sous 2 jours ouvrés. Pour les achats en boutique d’application, l’argent revient via l’App Store ou Google Play, généralement sous 5 à 10 jours ouvrés. Pour les paiements web, nous envoyons le remboursement par la même banque ou le même établissement de paiement : carte généralement 5 à 10 jours ouvrés, virement jusqu’à 14 jours ouvrés, selon votre banque.

### Mes pièces sont toujours dans mon portefeuille après 24 heures. Vont-elles disparaître ?

Non. Les pièces achetées non dépensées restent dans votre portefeuille tant que votre compte est actif et conservent toute leur valeur. Elles ne peuvent simplement plus être échangées contre un remboursement en espèces au titre de cette politique.

### Puis-je acheter des pièces sur le site sigochat.com par carte ou par virement bancaire ?

Oui. Lorsqu’un paiement web est proposé sur sigochat.com, vous pouvez payer par carte, virement bancaire ou tout autre moyen affiché au paiement. Le paiement est encaissé par la banque ou l’établissement de paiement agréé qui le traite pour Sigo, et les pièces sont créditées sur votre portefeuille Sigo dès la confirmation du paiement.

### Comment fonctionnent les remboursements web par banque ?

Si vous avez payé sur notre site web et que les pièces ne sont pas dépensées, nous renvoyons le remboursement par la même banque ou le même établissement de paiement sur la carte, le compte bancaire ou le portefeuille électronique d’origine. Nous ne remboursons jamais sur une autre carte, un autre IBAN ou une autre personne. Les remboursements web approuvés sont lancés sous 2 jours ouvrés.

### Combien de temps prend un remboursement bancaire ou carte ?

Les remboursements sur carte arrivent généralement sous 5 à 10 jours ouvrés, et les virements bancaires peuvent prendre jusqu’à 14 jours ouvrés selon votre banque et les banques intermédiaires. Votre banque peut afficher le remboursement comme en attente avant le crédit.

### Pouvez-vous rembourser mon paiement web sur un autre IBAN ou une autre carte ?

Non. Les remboursements reviennent toujours sur le moyen de paiement d’origine. Si cette carte ou ce compte a été clôturé, contactez le support ; après vérification de votre identité et du paiement, nous conviendrons d’un moyen sûr de vous restituer l’argent, généralement par virement sur un compte bancaire à votre nom.$rp_fr$),
  ('de', 'Storno- und Erstattungsrichtlinie', $rp_de$Diese Storno- und Erstattungsrichtlinie erklärt, wann ein Sigo-Coin-Kauf storniert und erstattet werden kann, wie die 24-Stunden-Regel für Coins funktioniert, die du nicht verbraucht hast, warum ein Kauf, von dem bereits ein Coin verbraucht wurde — für ein virtuelles Geschenk an eine andere Person, einen Anruf oder eine andere In-App-Funktion — nicht erstattet werden kann, und wie Erstattungen für Coins ablaufen, die in der App über den App Store oder Google Play gekauft wurden, sowie für Coins, die auf unserer Website über eine Bank oder ein zugelassenes Zahlungsinstitut gekauft wurden. Sie ist zusammen mit unseren Nutzungsbedingungen zu lesen.

**Die Kurzfassung**

- Gekaufte Coins, die noch unberührt in deiner Wallet liegen, können innerhalb von 24 Stunden nach dem Kaufdatum storniert und erstattet werden.
- Sobald ein Coin aus einem Kauf verbraucht ist — ein virtuelles Geschenk an eine andere Person, ein Sprach- oder Videoanruf, ein Rahmen, ein Foto-Unlock oder eine andere In-App-Funktion — ist dieser Kauf nicht mehr erstattungsfähig.
- Eine Erstattung wird niemals von der Person zurückgeholt, die dein Geschenk erhalten hat, oder von dem Nutzer, der mit einem Anruf verdient hat. Genau deshalb sind verbrauchte Coins endgültig.
- Wenn du keine Erstattung beantragst, bleiben unverbrauchte gekaufte Coins einfach in deiner Sigo-Wallet und stehen dir weiter zur Verfügung.
- Promotions-, Bonus- und Cashback-Coins haben keinen Barwert und werden nie bar ausgezahlt.
- Erstattungen gehen immer an die ursprüngliche Zahlungsmethode zurück — über den App Store oder Google Play oder über die Bank bzw. das Zahlungsinstitut, das deine Web-Zahlung abgewickelt hat — niemals an eine andere Karte, ein anderes Bankkonto oder eine andere Person.

## 1. Geltungsbereich dieser Richtlinie

Diese Richtlinie gilt für virtuelle Coins, die in der Sigo-App für iOS (App Store) und Android (Google Play) gekauft werden, sowie für Coins, die auf unserer Website sigochat.com gekauft werden, wobei die Zahlung von einer Bank oder einem zugelassenen Zahlungsinstitut eingezogen wird, einschließlich aller damit gutgeschriebenen Promotions- oder Bonus-Coins. Sie gilt nicht für VIP-Abonnements oder andere Store-Produkte, die gesondert in Abschnitt 13 behandelt werden.

In dieser Richtlinie bezeichnet „gekaufte Coins“ die Coins, die du bezahlt hast; „Bonus-Coins“ die Coins, die Sigo als Aktion, Paketbonus oder Cashback hinzugefügt hat; „ausgegebene Coins“ alle Coins, die für eine Funktion, ein Geschenk, einen Anruf oder einen anderen Artikel von deinem Wallet abgebucht wurden. Sigo Coins sind vorausbezahltes virtuelles Guthaben ohne Barwert: Sie können nicht auf eine andere Person übertragen und nicht in Bargeld umgewandelt werden.

## 2. Zahlungsmöglichkeiten: App-Stores und Web-Bankzahlungen

Du kannst Sigo-Coins auf zwei Wegen kaufen. In der Sigo-App wird der Kauf über den App Store (iOS) oder Google Play (Android) abgewickelt. Auf unserer Website sigochat.com können Coin-Käufe auch per Karte, Banküberweisung oder einer anderen an der Kasse angezeigten Methode bezahlt werden, eingezogen von der Bank oder dem zugelassenen Zahlungsinstitut, das die Zahlung für Sigo abwickelt.

Wenn du auf unserer Website bezahlst, wird die Zahlung von einer Bank oder einem zugelassenen Zahlungsinstitut (z. B. einem Zahlungsdienstleister, einer E-Wallet oder einem lokalen Zahlungsanbieter) im Namen von Sigo abgewickelt. Der Name dieser Bank bzw. dieses Zahlungsinstituts kann neben der Sigo-Bestellung auf deiner Karten- oder Bankabrechnung erscheinen. Ihre Rolle beschränkt sich auf den Einzug und, falls nötig, die Rückerstattung deiner Zahlung; die Coins werden deiner Sigo-Wallet gutgeschrieben und unterliegen weiterhin dieser Richtlinie.

**Je nach Land können Web-Zahlungen auf sigochat.com Folgendes umfassen:**

- Kredit- und Debitkartenzahlungen (Visa, Mastercard und lokale Kartensysteme);
- Banküberweisungen und an der Kasse angebotene Sofortüberweisungen;
- Zahlungen über zugelassene Zahlungsinstitute, E-Wallets und lokale Zahlungsmethoden;
- jede andere an der Kasse unserer Website als verfügbar angezeigte Methode.

## 3. Die 24-Stunden-Regel für nicht ausgegebene Coins

Wenn du Coins gekauft hast und kein einziger Coin dieses Kaufs verbraucht wurde, kannst du den Kauf innerhalb von 24 Stunden nach dem Kaufdatum stornieren und eine Erstattung beantragen — gerechnet ab dem Zeitpunkt, an dem der App Store oder Google Play bzw. bei einer Web-Zahlung die Bank oder das Zahlungsinstitut die Zahlung auf deinem Konto bestätigt.

Die Regel ist bewusst einfach: Die Coins müssen sich noch vollständig und unangetastet in deinem Wallet befinden. Sind die Voraussetzungen dieser Richtlinie erfüllt, veranlassen wir die Erstattung auf die ursprüngliche Zahlungsmethode, der Kauf wird storniert und die von der Erstattung erfassten Coins werden zusammen mit den dafür gutgeschriebenen Bonus-Coins aus deinem Wallet entfernt.

Nach Ablauf der 24 Stunden können gekaufte Coins im Rahmen dieser Richtlinie nicht mehr storniert und erstattet werden. Sie verschwinden aber nicht: Sie bleiben in deinem Wallet, solange dein Konto aktiv ist.

## 4. Wann ein Kauf nicht erstattungsfähig ist

Sobald irgendein Teil deines Coin-Guthabens verbraucht wurde, ist der Kauf endgültig und nicht erstattungsfähig. Das gilt unabhängig davon, ob die Coins vor Minuten oder vor Wochen gekauft wurden, ob ein einzelner Coin oder das ganze Paket verwendet wurde und ob der Kauf in der App oder auf unserer Website getätigt wurde.

Der Grund ist keine Formalie. Ein ausgegebener Coin hat bereits jemand anderem einen Wert geliefert. Wenn du ein virtuelles Geschenk sendest, sieht die empfangende Person ein echtes Geschenk von dir; der Wert, der ihr oder einem Creator bei einem Anruf gutgeschrieben wird, ist auch für sie real. Würde Sigo den Kauf danach rückgängig machen, würde eine unschuldige dritte Person — die Empfängerin des Geschenks oder der Nutzer, der mit dem Anruf verdient hat — für eine Entscheidung benachteiligt, an der sie nicht beteiligt war. Deshalb ist die Regel streng: Gib nichts aus einem Kauf aus, wenn du möglicherweise eine Erstattung möchtest.

**Ausgaben, die einen Kauf nicht erstattungsfähig machen, sind zum Beispiel:**

- virtuelle Geschenke an einen anderen Nutzer in einem Chat, während eines Anrufs oder auf einem Beitrag;
- Sprach- und Videoanrufe, bei denen Coins pro verbundener Minute berechnet werden;
- Avatar-Rahmen, das Freischalten privater Fotos, Profil-Boosts und andere Artikel mit Coin-Preis;
- jede andere Funktion, Belohnung oder Zusatz, die Coins von deinem Wallet abbucht.

## 5. Wenn du keine Erstattung beantragst

Eine Erstattung ist freiwillig. Beantragst du keine, ändert sich an deinem Guthaben nichts: Nicht ausgegebene gekaufte Coins bleiben in deinem Sigo-Wallet, behalten ihren vollen Wert und können jederzeit für alle Funktionen verwendet werden, die sie abdecken.

Gekaufte Coins verfallen nicht, solange dein Konto in Ordnung ist. Bonus-Coins können nach ihren Aktionsbedingungen verfallen oder zurückgezogen werden; nutze sie daher am besten innerhalb des Zeitraums, der bei der Gutschrift angegeben wurde.

Dein aktuelles Guthaben und den Verlauf von Käufen, Ausgaben, Geschenken und Erstattungen findest du im Wallet-Bereich der App. Wenn du unsicher bist, wie viele Coins aus einem bestimmten Kauf noch übrig sind, kontaktiere den Support, bevor du etwas ausgibst.

Dein aktuelles Guthaben und den Verlauf von Käufen, Ausgaben, Geschenken und Erstattungen findest du im Wallet-Bereich der App. Wenn du unsicher bist, wie viele Coins von einem bestimmten Kauf übrig sind, kontaktiere den Support, bevor du etwas ausgibst.

## 6. Bonus-, Promotions- und Cashback-Coins

Promotions-Coins, Paketboni und Cashback sind ein Geschenk von Sigo und kein Kauf. Sie haben keinen Barwert, werden nie in Geld erstattet und nicht auf ein anderes Konto übertragen.

Wird ein Kauf erstattet, der Bonus-Coins eingebracht hat, werden die dafür gutgeschriebenen Bonus-Coins zusammen mit den erstatteten Coins entfernt. Wurden Bonus-Coins bereits ausgegeben, kann Sigo ihren Wert mit dem Erstattungsbetrag verrechnen oder die Erstattung ablehnen, wenn die Aktionsbedingungen dies vorsehen — stets innerhalb der Grenzen des anwendbaren Rechts.

Boni können auch zurückgenommen werden, wenn eine Zahlung umgekehrt wird, eine Rückbuchung eingeleitet wird, eine Bank oder ein Zahlungsinstitut eine Überweisung zurückruft oder eine Aktion missbraucht wird.

## 7. So beantragst du eine Stornierung oder Erstattung

Erstattungen werden von einem kleinen Support-Team bearbeitet, und jede Anfrage wird von einem Menschen geprüft. Bitte folge diesen Schritten, damit deine Anfrage ohne Verzögerung bearbeitet werden kann.

Bei einem Web-Kauf, der per Bank oder Zahlungsinstitut bezahlt wurde, gib statt des Store-Belegs die Bestellnummer, den Betrag, das Datum und die Zahlungsreferenz aus deinem Kontoauszug oder deiner Bestätigungsnachricht an. Sende uns niemals deine vollständige Kartennummer, deine Kartengeheimzahl (PIN) oder dein Online-Banking-Passwort.

## 8. Käufe im App-Store: Abwicklung und Fristen

Coin-Käufe in der Sigo-App werden von Apple oder Google abgewickelt, nicht direkt von Sigo. Erstattungen für diese Käufe laufen daher ebenfalls über den Store zurück, der die Zahlung abgewickelt hat: Apple für iOS-Käufe und Google für Android-Käufe. Sigo kann eine Store-Erstattung nicht auf eine andere Karte, ein anderes Bankkonto oder eine andere Wallet senden. Auf unserer Website per Bank oder Zahlungsinstitut bezahlte Käufe werden gesondert in Abschnitt 9 behandelt.

Genehmigte Erstattungen veranlassen wir innerhalb von 2 Werktagen, nachdem bestätigt wurde, dass die Coins nicht ausgegeben sind. Wann das Geld auf deinem Kontoauszug erscheint, hängt vom Store und deiner Bank ab und dauert in der Regel 5–10 Werktage; bei manchen Zahlungsmethoden länger.

Verlangt der Store, dass du die Anfrage selbst einreichst — etwa über „Problem melden“ auf der Apple-Website oder den Bestellverlauf von Google Play —, sagen wir dir genau, wo du klicken musst. Du kannst dich auch jederzeit selbst an den Store wenden; genehmigt der Store eine Erstattung, werden die erfassten Coins aus deinem Wallet entfernt.

Erstattungen erfolgen in der Regel in derselben Währung und über den berechneten Betrag einschließlich Steuern. Wechselkursdifferenzen deiner Bank liegen außerhalb des Einflussbereichs von Sigo.

## 9. Erstattungen von Web-Zahlungen über Banken und Zahlungsinstitute

Wenn du Coins auf unserer Website über eine Bank oder ein Zahlungsinstitut bezahlt hast, wird deine Erstattung über denselben Zahlungsweg zurückgeschickt. Sobald wir bestätigen, dass die Coins dieses Kaufs noch unverbraucht sind, und den Antrag genehmigen, veranlassen wir die Erstattung auf die ursprünglich verwendete Karte, das Bankkonto oder die E-Wallet. Wir senden Erstattungen niemals an eine andere Karte, IBAN oder E-Wallet oder an das Konto einer anderen Person.

Genehmigte Web-Erstattungen veranlassen wir innerhalb von 2 Werktagen nach Bestätigung, dass die Coins unverbraucht sind. Wie schnell das Geld bei dir ankommt, hängt von deiner Bank und dem beteiligten Zahlungsinstitut ab: Kartenerstattungen dauern in der Regel 5–10 Werktage, Banküberweisungen können bis zu 14 Werktage dauern, besonders wenn die Zahlung über zwischengeschaltete Banken läuft. Deine Bank zeigt die Stornierung möglicherweise als ausstehend an, bevor der Betrag deinem verfügbaren Guthaben gutgeschrieben wird.

Wenn die für die ursprüngliche Zahlung verwendete Karte, das Bankkonto oder die E-Wallet geschlossen, abgelaufen oder nicht mehr empfangsbereit ist, kontaktiere den Support. Nach Prüfung deiner Identität und der Zahlung vereinbaren wir einen sicheren Weg zur Rückzahlung, in der Regel per Überweisung auf ein Bankkonto auf deinen Namen.

Sigo erhebt keine Gebühr für die Erstattung eines genehmigten Kaufs. Gebühren deiner eigenen Bank, deines Kartenherausgebers, Kartensystems oder Zahlungsinstituts — etwa Währungsumrechnungs- oder Überweisungskosten — werden von diesen festgelegt und einbehalten und sind nicht von Sigo erstattungsfähig. Erstattungen erfolgen über den belasteten Betrag einschließlich Steuern in derselben Währung wie die ursprüngliche Zahlung.

## 10. Rückbuchungen und Bankstreitigkeiten

Eine Rückbuchung (Chargeback) ist ein Antrag an deinen Kartenherausgeber oder deine Bank, eine Karten- oder Bankzahlung rückgängig zu machen. Wenn du eine Belastung auf deiner Abrechnung von sigochat.com oder einem an der Kasse angezeigten Zahlungsanbieter nicht erkennst, schreibe bitte zuerst an support@litxtech.com: Die meisten Zahlungsprobleme, einschließlich doppelter oder fehlgeschlagener Zahlungen, können wir schneller lösen.

Bei Web-Zahlungen arbeiten wir mit der Bank oder dem Zahlungsinstitut, das die Zahlung abgewickelt hat, und dem jeweiligen Kartensystem zusammen und stellen die Bestell- und Lieferdaten bereit, die zur Prüfung eines Streitfalls nötig sind. Solange eine Rückbuchung oder Bankuntersuchung läuft, können wir die betroffenen Coins vorübergehend sperren oder das zugehörige Guthaben einschränken; zudem können wir Transaktionsdaten im erforderlichen Umfang mit der Bank, dem Zahlungsinstitut und dem Kartensystem teilen, um den Streitfall zu beantworten.

Wird eine Rückbuchung zu deinen Gunsten für einen Kauf entschieden, aus dem bereits Coins verbraucht wurden, werden verbliebene unverbrauchte Coins aus diesem Kauf entfernt, und der Wert, der anderen Nutzern bereits über Geschenke oder Anrufe zugutegekommen ist, kann — soweit gesetzlich zulässig — von deinem Guthaben oder Konto zurückgefordert werden. Eine Rückbuchung statt einer Kontaktaufnahme mit uns nimmt dir keine Rechte, und diese Richtlinie beschränkt keine gesetzlichen Ansprüche.

## 11. Deine gesetzlichen Rechte

Nichts in dieser Richtlinie beschränkt oder schließt Rechte aus, die dir nach zwingendem Verbraucherschutzrecht deines Wohnsitzlandes zustehen. Die 24-Stunden-Regel ist eine zusätzliche, freiwillige Zusage von Sigo; sie ersetzt oder schmälert deine gesetzlichen Rechte nicht.

Sieht zwingendes Recht ein Widerrufsrecht für einen digitalen Kauf vor, bleibt dieses Recht unter den Bedingungen und Fristen jenes Rechts bestehen. Ist diese Richtlinie großzügiger als das Gesetz — etwa weil sie 24 Stunden für nicht ausgegebene Coins einräumt —, gilt diese Richtlinie. Ist das Gesetz großzügiger als diese Richtlinie, geht das Gesetz vor.

Diese Rechte gelten gleichermaßen, ob du Coins in der App oder auf unserer Website über eine Bank oder ein zugelassenes Zahlungsinstitut gekauft hast.

## 12. Fehlgeschlagene, doppelte oder unbefugte Käufe

Wenn du bezahlt hast, aber die Coins nie angekommen sind, dasselbe Paket doppelt belastet wurde oder du einen Kauf nicht erkennst, kontaktiere sofort den Support unter support@litxtech.com. Wir prüfen die Transaktion mit dem Store oder, bei einer Web-Zahlung, mit der Bank oder dem Zahlungsinstitut, das sie abgewickelt hat, und stellen die Coins wieder her oder erstatten sie, wenn der Kauf nicht geliefert wurde.

Wenn du glaubst, dass jemand anderes dein Konto oder deine Zahlungsmethode unbefugt verwendet hat, ändere dein Passwort, melde dich auf allen Geräten ab und kontaktiere uns. Sind die Coins noch nicht ausgegeben, können wir meist helfen, indem wir sie erstatten und das Konto sichern.

Wenn deine Karte oder dein Bankkonto belastet wurde und du eine Rückbuchung einleitest, statt uns zuerst zu schreiben, arbeiten wir mit dem Store, der Bank oder dem Zahlungsinstitut und dem jeweiligen Kartensystem zusammen. Bitte beachte: Hat ein Konto Coins verbraucht, die später zurückgebucht wurden, kann Sigo das Konto sperren und den Wert bereits an andere Nutzer gelieferter Geschenke oder Anrufe zurückfordern, soweit gesetzlich zulässig.

## 13. VIP-Abonnements und andere Produkte

VIP ist ein wiederkehrendes Abonnement, kein Coin-Paket. Käufe in der App werden vom App Store oder Google Play abgerechnet und verlängert, und das Abonnement wird über denselben Store gekündigt — niemals durch Löschen der App oder deines Kontos.

Erstattungsanfragen für ein VIP-Abonnement richten sich nach den Store-Regeln und dem anwendbaren Verbraucherrecht; unsere VIP-Seiten erklären, wie du kündigst, verwaltest und einen Kauf wiederherstellst. Diese Storno- und Erstattungsrichtlinie gilt nur für Coins und ändert keine Rechte, die dir in Bezug auf ein Abonnement zustehen.

## 14. Kontolöschung

Mit der Löschung deines Sigo-Kontos werden dein Wallet, deine Coins und dein Kaufverlauf dauerhaft entfernt. Nicht ausgegebene Coins können nach der Kontolöschung nicht erstattet werden, weil das Guthaben zur Überprüfung nicht mehr existiert.

Wenn du eine Erstattung für nicht ausgegebene Coins möchtest, beantrage sie, bevor du dein Konto löschst, solange die Coins noch in deinem Wallet sind.

Wenn du einen Web-Kauf über eine Bank oder ein Zahlungsinstitut getätigt hast, bewahren wir die für Buchhaltung, Steuern und Streitfälle erforderlichen Transaktionsdaten auch nach Löschung deines Kontos auf, wie in unserer Datenschutzerklärung beschrieben.

## 15. Identitätsprüfung und Aufzeichnungen

Zum Schutz der Kunden vor Betrug kann der Support dich bitten, zu bestätigen, dass du Inhaber des Sigo-Kontos und der beim Kauf verwendeten Zahlungsmethode bist — beispielsweise, indem du von der mit deinem Konto verknüpften E-Mail-Adresse schreibst, die Bestellnummer oder eine geschwärzte Kopie des Belegs oder Kontoauszugs angibst oder Sicherheitsfragen beantwortest. Wir fragen niemals nach deiner vollständigen Kartennummer, PIN, deinem Passwort, Einmalcode oder Online-Banking-Zugangsdaten, und du solltest diese niemals an jemanden senden.

Sigo bewahrt Aufzeichnungen über Käufe, Ausgaben, Erstattungen, Bank- und Zahlungsinstitut-Referenzen sowie Korrespondenz zu Streitfällen so lange auf, wie es für Erstattungen, Rückbuchungen und rechtliche, steuerliche oder buchhalterische Pflichten erforderlich ist. Personenbezogene Daten werden wie in unserer Datenschutzerklärung beschrieben verarbeitet.

## 16. Betrug, Missbrauch und Änderungen dieser Richtlinie

Sigo kann eine Erstattung ablehnen und gegebenenfalls ein Konto sperren oder schließen, wenn sie vernünftigerweise annimmt, dass ein Antrag betrügerisch oder missbräuchlich ist — etwa wiederholte Erstattungsanträge für denselben Kauf, gefälschte Belege, Rückbuchungsmissbrauch, missbräuchliche Nutzung von Banküberweisungen oder Zahlungsinstitut-Konten, Weiterverkauf von Coins, Nutzung gestohlener Zahlungsmethoden oder Käufe durch oder für Minderjährige.

Wir können diese Richtlinie aktualisieren, um Änderungen an der App, den Stores, dem Web-Checkout, den Zahlungsinstituten oder der Rechtslage widerzuspiegeln. Das Datum „Aktualisiert“ oben auf dieser Seite zeigt die letzte Fassung; maßgeblich ist die Version, die zum Zeitpunkt deines Kaufs gilt. Wesentliche Änderungen werden vor ihrem Inkrafttreten in der App oder per E-Mail angekündigt.

Diese Richtlinie unterliegt dem Recht von England und Wales, ohne zwingende Schutzbestimmungen zu beeinträchtigen, die dir an deinem Wohnsitz zustehen.

Fragen zu einem Kauf oder zu dieser Richtlinie sind willkommen unter support@litxtech.com. Sigo wird herausgegeben von der LITXTECH LTD, Gesellschaftsnummer 16745093, eingetragen in England und Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Vereinigtes Königreich.

## Vier Schritte zum Erstattungsantrag

1. **Schreibe uns von deiner registrierten E-Mail-Adresse** — Schreibe an support@litxtech.com von der mit deinem Sigo-Konto verknüpften E-Mail-Adresse oder öffne in der App Einstellungen → Hilfe. Bei einem Web-Kauf kannst du auch auf die erhaltene Zahlungsbestätigungs-E-Mail antworten. Ein Antrag von einer nicht verknüpften Adresse kann nicht geprüft werden.
2. **Sende den Beleg oder die Bestelldaten** — Gib den Beleg oder die Bestellnummer an, die du vom App Store oder Google Play erhalten hast, oder bei einer Web-Zahlung die Bestellnummer und die Zahlungsbestätigung der Bank bzw. des Zahlungsinstituts, zusammen mit dem Kaufdatum, dem Paket oder Betrag und der verwendeten Apple-ID, dem Google-Konto, der E-Mail-Adresse oder der Zahlungsreferenz.
3. **Verbrauche die Coins erst nach unserer Antwort** — Lass die Coins unberührt, solange der Antrag läuft. Wird vor Abschluss der Prüfung auch nur ein Coin aus dem Kauf verbraucht, ist der Kauf nicht mehr erstattungsfähig.
4. **Erhalte unsere Entscheidung und die Erstattung** — Wir antworten innerhalb von 2 Werktagen. Wird der Antrag genehmigt, veranlassen wir die Erstattung über denselben Store oder senden sie bei einer Web-Zahlung über dieselbe Bank bzw. dasselbe Zahlungsinstitut an die Karte, das Bankkonto oder die E-Wallet zurück, mit der du bezahlt hast. Das Geld kehrt auf deine ursprüngliche Zahlungsmethode zurück, in der Regel innerhalb von 5–10 Werktagen bei Stores und Karten und bis zu 14 Werktagen bei Banküberweisungen, je nach deiner Bank.

> **Kunden in der EU und im Vereinigten Königreich.** Wenn du Verbraucher in der Europäischen Union oder im Vereinigten Königreich bist, hast du in der Regel 14 Tage Widerrufsrecht für einen Kauf digitaler Inhalte, es sei denn, die Bereitstellung begann mit deiner vorherigen ausdrücklichen Zustimmung und der Bestätigung, dass dein Widerrufsrecht erlischt. Unsere 24-Stunden-Regel für unverbrauchte Coins gilt zusätzlich zu diesen Rechten und nimmt sie niemals weg — sowohl bei App-Store-Käufen als auch bei Web-Zahlungen über Banken oder Zahlungsinstitute.

## Fragen zu einer Erstattung?

Unser Support-Team liest jede Nachricht und antwortet innerhalb von 2 Werktagen. Schreibe uns von der mit deinem Konto verknüpften E-Mail-Adresse: support@litxtech.com

### Kann ich Coins erstattet bekommen, die ich bereits als Geschenk gesendet habe?

Nein. Ein Geschenk ist mit der Zustellung ausgegeben, und die empfangende Person würde durch eine Rückabwicklung benachteiligt. Käufe, aus denen Coins ausgegeben wurden — für Geschenke, Anrufe oder andere Funktionen —, sind nicht erstattungsfähig.

### Wie lange habe ich Zeit für einen Erstattungsantrag?

Nicht ausgegebene gekaufte Coins können innerhalb von 24 Stunden nach dem Kaufdatum erstattet werden. Nach 24 Stunden kann der Kauf im Rahmen dieser Richtlinie nicht mehr storniert oder erstattet werden, die Coins bleiben aber in deinem Wallet und weiterhin nutzbar.

### Wie beantrage ich eine Erstattung für nicht ausgegebene Coins?

Schreibe an support@litxtech.com von deiner registrierten Adresse mit dem Beleg oder der Bestellnummer von App Store oder Google Play oder, bei einer Web-Zahlung, der Bestellnummer und der Zahlungsbestätigung deiner Bank bzw. deines Zahlungsinstituts, dem Kaufdatum und dem Paketnamen. Verbrauche die Coins nicht, bis wir antworten, in der Regel innerhalb von 2 Werktagen.

### Was passiert mit Bonus-Coins bei einer Erstattung?

Bonus-, Promotions- und Cashback-Coins werden nicht in Geld erstattet. Wird ein Kauf erstattet, werden die dafür gutgeschriebenen Bonus-Coins aus deinem Wallet entfernt; wurden sie bereits ausgegeben, kann ihr Wert mit der Erstattung verrechnet werden.

### Wie lange dauert die Erstattung?

Genehmigte Erstattungen veranlassen wir innerhalb von 2 Werktagen. Bei App-Store-Käufen kehrt das Geld über App Store oder Google Play zurück, in der Regel innerhalb von 5–10 Werktagen. Bei Web-Zahlungen senden wir die Erstattung über dieselbe Bank bzw. dasselbe Zahlungsinstitut: Karte in der Regel 5–10 Werktage, Überweisung bis zu 14 Werktage, je nach deiner Bank.

### Meine Coins sind nach 24 Stunden noch im Wallet. Verschwinden sie?

Nein. Nicht ausgegebene gekaufte Coins bleiben in deinem Wallet, solange dein Konto aktiv ist, und behalten ihren vollen Wert. Sie können lediglich nicht mehr im Rahmen dieser Richtlinie gegen eine Barerstattung eingetauscht werden.

### Kann ich Coins auf der Website sigochat.com per Karte oder Banküberweisung kaufen?

Ja. Wo auf sigochat.com ein Web-Checkout angeboten wird, kannst du per Karte, Banküberweisung oder einer anderen an der Kasse angezeigten Methode bezahlen. Die Zahlung wird von der Bank oder dem zugelassenen Zahlungsinstitut eingezogen, das sie für Sigo abwickelt, und die Coins werden deiner Sigo-Wallet gutgeschrieben, sobald die Zahlung bestätigt ist.

### Wie funktionieren Web-Erstattungen über Banken?

Wenn du auf unserer Website bezahlt hast und die Coins noch unverbraucht sind, senden wir die Erstattung über dieselbe Bank bzw. dasselbe Zahlungsinstitut an die ursprüngliche Karte, das Bankkonto oder die E-Wallet zurück. Wir erstatten niemals auf eine andere Karte, IBAN oder Person. Genehmigte Web-Erstattungen werden innerhalb von 2 Werktagen veranlasst.

### Wie lange dauert eine Bank- oder Kartenerstattung?

Kartenerstattungen kommen in der Regel innerhalb von 5–10 Werktagen an, Banküberweisungen können je nach deiner Bank und zwischengeschalteten Banken bis zu 14 Werktage dauern. Deine Bank zeigt die Stornierung möglicherweise als ausstehend an, bevor das Geld gutgeschrieben wird.

### Könnt ihr meine Web-Zahlung auf eine andere IBAN oder Karte erstatten?

Nein. Erstattungen gehen immer an die ursprüngliche Zahlungsmethode zurück. Wenn diese Karte oder dieses Konto geschlossen wurde, kontaktiere den Support; nach Prüfung deiner Identität und der Zahlung vereinbaren wir einen sicheren Weg zur Rückzahlung, in der Regel per Überweisung auf ein Bankkonto auf deinen Namen.$rp_de$),
  ('ru', 'Политика отмены и возврата', $rp_ru$Настоящая Политика отмены и возврата объясняет, когда покупку монет Sigo можно отменить и вернуть, как работает правило 24 часов для неизрасходованных монет, почему покупка, из которой уже израсходована хотя бы одна монета — на виртуальный подарок другому пользователю, звонок или другую функцию приложения, — не подлежит возврату, а также как проходят возвраты монет, купленных в приложении через App Store или Google Play, и монет, купленных на нашем сайте через банк или лицензированную платёжную организацию. Политику следует читать вместе с Условиями обслуживания.

**Коротко о главном**

- Купленные монеты, которые ещё лежат нетронутыми в вашем кошельке, можно отменить и вернуть в течение 24 часов с даты покупки.
- Как только из покупки израсходована хотя бы одна монета — виртуальный подарок другому пользователю, аудио- или видеозвонок, рамка, открытие фото или другая функция, — эта покупка не подлежит возврату.
- Возврат никогда не удерживается с человека, получившего ваш подарок, и с пользователя, заработавшего на звонке. Именно поэтому израсходованные монеты окончательны.
- Если вы не запрашиваете возврат, неизрасходованные купленные монеты остаются в вашем кошельке Sigo и доступны вам для использования.
- Промо-, бонусные монеты и кэшбэк не имеют денежной стоимости и никогда не выплачиваются деньгами.
- Возврат всегда идёт на исходный способ оплаты — через App Store или Google Play либо через банк или платёжную организацию, обработавшую ваш веб-платёж, — никогда на другую карту, банковский счёт или другое лицо.

## 1. Сфера действия политики

Настоящая политика распространяется на виртуальные монеты, купленные в мобильном приложении Sigo для iOS (App Store) и Android (Google Play), а также на монеты, купленные на нашем сайте sigochat.com, оплата которых принимается банком или лицензированной платёжной организацией, вместе с промо- и бонусными монетами, начисленными за такие покупки. Она не охватывает VIP-подписки и другие продукты магазинов, которые рассматриваются отдельно в разделе 13.

В настоящей политике «купленные монеты» — это монеты, за которые вы заплатили; «бонусные монеты» — монеты, добавленные Sigo в рамках акции, бонуса к пакету или кешбэка; «потраченные монеты» — любые монеты, списанные из вашего кошелька за функцию, подарок, звонок или другой товар. Монеты Sigo — это предоплаченный виртуальный кредит без денежной стоимости: его нельзя передать другому лицу и нельзя обменять на деньги.

## 2. Способы оплаты: магазины приложений и веб-платежи через банки

Монеты Sigo можно купить двумя способами. В приложении Sigo покупку обрабатывает App Store (iOS) или Google Play (Android). На нашем сайте sigochat.com монеты также можно оплатить картой, банковским переводом или другим способом, показанным при оплате; платёж принимает банк или лицензированная платёжная организация, обрабатывающая его для Sigo.

При оплате на нашем сайте платёж проходит через банк или лицензированную платёжную организацию (например, платёжного провайдера, электронный кошелёк или локальный платёжный сервис), действующую от имени Sigo. Название такого банка или платёжной организации может отображаться в выписке по карте или счёту рядом с заказом Sigo. Их роль ограничивается приёмом платежа и, при необходимости, его возвратом; монеты зачисляются в ваш кошелёк Sigo и подчиняются настоящей политике.

**В зависимости от страны веб-платежи на sigochat.com могут включать:**

- оплату кредитными и дебетовыми картами (Visa, Mastercard и локальные карточные системы);
- банковские переводы и мгновенные переводы, предложенные при оплате;
- платежи через лицензированные платёжные организации, электронные кошельки и локальные способы оплаты;
- любой другой способ, показанный как доступный при оплате на нашем сайте.

## 3. Правило 24 часов для неиспользованных монет

Если вы купили монеты и из этой покупки не израсходована ни одна монета, вы можете отменить покупку и запросить возврат в течение 24 часов с даты покупки, отсчитывая с момента, когда App Store или Google Play — а при веб-платеже банк или платёжная организация — подтвердит оплату на ваш счёт.

Правило намеренно простое: монеты должны всё ещё находиться в вашем кошельке, в полном объёме и нетронутыми. При соблюдении условий настоящей политики мы инициируем возврат на исходный способ оплаты, покупка отменяется, а монеты, охваченные возвратом, списываются из кошелька вместе с бонусными монетами, начисленными за эту покупку.

По истечении 24 часов купленные монеты больше не могут быть отменены и возвращены в рамках настоящей политики. Они не исчезают: они остаются в вашем кошельке, пока ваш аккаунт активен.

## 4. Когда покупка не подлежит возврату

Как только израсходована любая часть вашего баланса монет, покупка становится окончательной и не подлежит возврату. Это действует независимо от того, куплены ли монеты минуты или недели назад, использована ли одна монета или весь пакет и совершена ли покупка в приложении или на нашем сайте.

Причина не в формальности. Потраченная монета уже передала ценность другому человеку. Когда вы отправляете виртуальный подарок, получатель видит настоящий подарок от вас; начисленная ему или автору на звонке ценность тоже реальна для них. Если бы Sigo затем отменила покупку, невиновная третья сторона — получатель подарка или пользователь, заработавший на этом звонке, — оказалась бы в убытке или несправедливо наказана за решение, в котором не участвовала. Поэтому правило строгое: не тратьте ничего из покупки, если допускаете, что захотите вернуть деньги.

**К тратам, после которых покупка не подлежит возврату, относятся, например:**

- виртуальные подарки, отправленные другому пользователю в чате, во время звонка или в публикации;
- аудио- и видеозвонки, в которых монеты списываются за каждую минуту соединения;
- рамки аватара, открытие приватных фото, продвижение профиля и другие товары за монеты;
- любая другая функция, награда или дополнение, списывающие монеты из кошелька.

## 5. Если вы не запрашиваете возврат

Запрашивать возврат необязательно. Если вы его не запрашиваете, с балансом ничего не происходит: неиспользованные купленные монеты остаются в вашем кошельке Sigo, сохраняют полную стоимость, и их можно в любой момент использовать для любых охваченных ими функций.

Купленные монеты не сгорают, пока ваш аккаунт находится в хорошем состоянии. Бонусные монеты могут сгорать или отзываться по условиям акции, поэтому их лучше использовать в срок, указанный при начислении.

Текущий баланс и историю покупок, трат, подарков и возвратов можно посмотреть в разделе кошелька в приложении. Если вы не уверены, сколько монет осталось от конкретной покупки, обратитесь в поддержку, прежде чем что-либо тратить.

Текущий баланс и историю покупок, списаний, подарков и возвратов можно посмотреть в разделе кошелька приложения. Если вы не уверены, сколько монет осталось от конкретной покупки, обратитесь в поддержку, прежде чем что-либо тратить.

## 6. Бонусные, рекламные и кешбэк-монеты

Рекламные монеты, бонусы к пакетам и кешбэк — это подарок от Sigo, а не покупка. Они не имеют денежной стоимости, никогда не возвращаются деньгами и не переводятся на другой аккаунт.

Если покупка, за которую были начислены бонусные монеты, возвращается, эти бонусные монеты списываются вместе с возвращаемыми. Если часть бонусных монет уже потрачена, Sigo может зачесть их стоимость в счёт суммы возврата или отказать в возврате, когда это предусмотрено условиями акции, — всегда в пределах применимого законодательства.

Бонусы также могут быть отменены, если платёж отменён, открыт чарджбэк, банк или платёжная организация отозвали перевод либо акция используется недобросовестно.

## 7. Как запросить отмену или возврат

Возвратами занимается небольшая служба поддержки, и каждый запрос рассматривает человек. Пожалуйста, выполните следующие шаги, чтобы ваш запрос был обработан без задержки.

Для веб-покупки, оплаченной через банк или платёжную организацию, вместо чека магазина укажите номер заказа, сумму, дату и платёжную ссылку (reference) из выписки или сообщения о подтверждении. Никогда не отправляйте нам полный номер карты, PIN-код или пароль от интернет-банка.

## 8. Покупки в магазинах приложений: обработка и сроки

Покупки монет в приложении Sigo обрабатывают Apple или Google, а не сама Sigo. Поэтому возвраты по таким покупкам тоже идут через магазин, обработавший платёж: Apple — для покупок в iOS, Google — для покупок в Android. Sigo не может отправить возврат магазина на другую карту, банковский счёт или кошелёк. Покупки, оплаченные на нашем сайте через банк или платёжную организацию, рассматриваются отдельно в разделе 9.

Одобренные возвраты мы инициируем в течение 2 рабочих дней после подтверждения того, что монеты не потрачены. Срок появления денег в выписке зависит от магазина и вашего банка и обычно составляет 5–10 рабочих дней; для некоторых способов оплаты — дольше.

Если магазин требует, чтобы вы оформили запрос самостоятельно — например, через «Сообщить о проблеме» на сайте Apple или историю заказов Google Play, — мы подскажем, куда именно нажать. Вы также можете в любой момент обратиться в магазин напрямую; если магазин одобрит возврат, охваченные им монеты будут списаны из кошелька.

Возвраты обычно производятся в той же валюте и в размере списанной суммы, включая налоги. Курсовые разницы вашего банка находятся вне контроля Sigo.

## 9. Возвраты веб-платежей через банки и платёжные организации

Если вы оплатили монеты на нашем сайте через банк или платёжную организацию, возврат направляется тем же платёжным путём. После того как мы подтвердим, что монеты этой покупки всё ещё не израсходованы, и одобрим запрос, мы инициируем возврат на исходную карту, банковский счёт или электронный кошелёк, использованный при покупке. Мы никогда не возвращаем средства на другую карту, IBAN или электронный кошелёк либо на счёт другого лица.

Одобренные веб-возвраты мы инициируем в течение 2 рабочих дней после подтверждения, что монеты не израсходованы. Скорость поступления денег зависит от вашего банка и платёжной организации: возвраты на карту обычно занимают 5–10 рабочих дней, банковские переводы — до 14 рабочих дней, особенно если платёж проходит через банки-корреспонденты. Ваш банк может отображать возврат как «в обработке», пока средства не поступят на доступный баланс.

Если карта, банковский счёт или электронный кошелёк, использованные для исходной оплаты, закрыты, истекли или больше не могут принимать возврат, обратитесь в поддержку. После проверки вашей личности и платежа мы согласуем безопасный способ возврата денег, обычно переводом на банковский счёт на ваше имя.

Sigo не взимает комиссию за возврат одобренной покупки. Комиссии вашего банка, эмитента карты, платёжной системы или платёжной организации — например, за конвертацию валюты или перевод, — устанавливаются и удерживаются ими и не возмещаются Sigo. Возврат производится на уплаченную сумму, включая налоги, в той же валюте, что и исходный платёж.

## 10. Чарджбэки и банковские споры

Чарджбэк (chargeback) — это запрос в ваш банк или эмитента карты об отмене платежа по карте или банковского перевода. Если вы не узнаёте списание в выписке от sigochat.com или платёжного провайдера, указанного при оплате, сначала напишите на support@litxtech.com: большинство проблем с оплатой, включая двойные или неудавшиеся платежи, мы решаем быстрее.

По веб-платежам мы сотрудничаем с банком или платёжной организацией, обработавшей платёж, и с соответствующей платёжной системой, а также предоставляем записи о заказе и доставке, необходимые для рассмотрения спора. Пока чарджбэк или банковская проверка открыты, мы можем временно заблокировать оспариваемые монеты или ограничить связанный баланс, а также передать данные транзакции банку, платёжной организации и платёжной системе в объёме, необходимом для ответа на спор.

Если чарджбэк решён в вашу пользу по покупке, из которой монеты уже были израсходованы, оставшиеся неизрасходованные монеты этой покупки аннулируются, а стоимость подарков или звонков, уже доставленных другим пользователям, может быть взыскана с вашего баланса или аккаунта в пределах, допустимых законом. Обращение в чарджбэк вместо связи с нами не лишает вас прав, и настоящая политика не ограничивает ваши законные права.

## 11. Ваши законные права

Ничто в настоящей политике не ограничивает и не исключает прав, предоставленных вам императивным законодательством о защите прав потребителей страны вашего проживания. Правило 24 часов — дополнительное добровольное обязательство Sigo; оно не заменяет и не уменьшает ваши законные права.

Если императивное законодательство даёт вам право отказаться от цифровой покупки, это право сохраняется на условиях и в сроки, установленные таким законом. Если настоящая политика более щедра, чем закон, — например, предоставляя 24 часа для неиспользованных монет, — применяется политика. Если закон более щедр, чем политика, действует закон.

Эти права действуют одинаково, независимо от того, купили ли вы монеты в приложении или на нашем сайте через банк или лицензированную платёжную организацию.

## 12. Несостоявшиеся, повторные или несанкционированные покупки

Если вы оплатили, но монеты не пришли, с вас дважды списали за один пакет или вы не узнаёте покупку, немедленно напишите в поддержку на support@litxtech.com. Мы проверим транзакцию в магазине или, при веб-платеже, в банке или платёжной организации, обработавшей её, и, если покупка не была доставлена, восстановим или вернём монеты.

Если вы полагаете, что кто-то другой воспользовался вашим аккаунтом или способом оплаты без разрешения, смените пароль, выйдите из аккаунта на всех устройствах и свяжитесь с нами. Если монеты ещё не потрачены, мы обычно можем помочь, вернув их и защитив аккаунт.

Если с вашей карты или счёта списали средства, а вы открыли чарджбэк вместо того, чтобы сначала написать нам, мы будем сотрудничать с магазином, банком или платёжной организацией и соответствующей платёжной системой. Обратите внимание: если аккаунт израсходовал монеты, которые затем были оспорены через чарджбэк, Sigo может приостановить аккаунт и взыскать стоимость уже доставленных другим пользователям подарков или звонков в пределах, допустимых законом.

## 13. Подписки VIP и другие продукты

VIP — это периодическая подписка, а не пакет монет. Покупки в приложении списываются и продлеваются App Store или Google Play, и подписка отменяется через тот же магазин — никогда удалением приложения или аккаунта.

Запросы на возврат по подписке VIP регулируются правилами магазина и применимым потребительским законодательством; на наших страницах VIP объясняется, как отменить подписку, управлять ею и восстановить покупку. Настоящая Политика отмены и возврата применяется только к монетам и не меняет ваших прав в отношении подписки.

## 14. Удаление аккаунта

Удаление аккаунта Sigo безвозвратно удаляет ваш кошелёк, монеты и историю покупок. Неиспользованные монеты нельзя вернуть после удаления аккаунта, поскольку баланса больше не существует для проверки.

Если вы хотите вернуть деньги за неиспользованные монеты, запросите возврат до удаления аккаунта, пока монеты ещё в вашем кошельке.

Если вы совершили веб-покупку через банк или платёжную организацию, мы храним записи транзакции, необходимые для бухгалтерского, налогового и спорового учёта, даже после удаления вашего аккаунта, как описано в Политике конфиденциальности.

## 15. Проверка личности и записи

Чтобы защитить клиентов от мошенничества, поддержка может попросить подтвердить, что аккаунт Sigo и способ оплаты принадлежат вам — например, написав с почты, привязанной к аккаунту, предоставив номер заказа или копию чека/выписки с замаскированными данными, либо ответив на контрольные вопросы. Мы никогда не запрашиваем полный номер карты, PIN-код, пароль, одноразовый код или данные интернет-банка, и вы никогда не должны никому их отправлять.

Sigo хранит записи о покупках, списаниях, возвратах, реквизитах банков и платёжных организаций и переписке по спорам столько времени, сколько необходимо для обработки возвратов, чарджбэков и выполнения правовых, налоговых и бухгалтерских обязанностей. Персональные данные обрабатываются согласно Политике конфиденциальности.

## 16. Мошенничество, злоупотребления и изменения политики

Sigo может отказать в возврате и, при необходимости, приостановить или закрыть аккаунт, если разумно полагает, что запрос мошеннический или недобросовестный — например, повторные запросы возврата по одной покупке, поддельные чеки, злоупотребление чарджбэком, неправомерное использование банковских переводов или счетов платёжных организаций, перепродажа монет, использование украденных платёжных средств или покупки, совершённые несовершеннолетним или для него.

Мы можем обновлять настоящую политику, отражая изменения в приложении, магазинах, веб-оплате, платёжных организациях или законодательстве. Дата «Обновлено» вверху страницы показывает последнюю редакцию; к покупке применяется версия, действовавшая на момент её совершения. О существенных изменениях сообщается в приложении или по почте до вступления в силу.

Настоящая политика регулируется правом Англии и Уэльса и не затрагивает императивные гарантии, предоставленные вам по месту жительства.

Вопросы о покупке или об этой политике направляйте на support@litxtech.com. Sigo издаётся компанией LITXTECH LTD, регистрационный номер 16745093, зарегистрированной в Англии и Уэльсе по адресу: 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Четыре шага для запроса возврата

1. **Напишите нам с зарегистрированной почты** — Напишите на support@litxtech.com с адреса, привязанного к вашему аккаунту Sigo, или откройте в приложении «Настройки → Помощь». Для веб-покупки можно также ответить на письмо с подтверждением платежа. Запрос с постороннего адреса проверить невозможно.
2. **Отправьте чек или данные заказа** — Укажите чек или номер заказа из App Store или Google Play либо, при веб-платеже, номер заказа и подтверждение оплаты от банка или платёжной организации, а также дату покупки, пакет или сумму и использованный Apple ID, аккаунт Google, адрес почты или платёжную ссылку.
3. **Не тратьте монеты до нашего ответа** — Не расходуйте монеты, пока запрос на рассмотрении. Если до завершения проверки будет израсходована хотя бы одна монета из покупки, покупка перестанет подлежать возврату.
4. **Получите решение и возврат** — Мы отвечаем в течение 2 рабочих дней. При одобрении мы запускаем возврат через тот же магазин или, при веб-платеже, отправляем его тем же банком или платёжной организацией на карту, банковский счёт или электронный кошелёк, с которого вы платили. Деньги возвращаются на исходный способ оплаты: обычно в течение 5–10 рабочих дней для магазинов и карт и до 14 рабочих дней для банковских переводов, в зависимости от вашего банка.

> **Покупатели в ЕС и Великобритании.** Если вы потребитель в Европейском союзе или Великобритании, у вас обычно есть 14 дней на отказ от покупки цифрового контента, если только предоставление не началось с вашего предварительного явного согласия и подтверждения потери права на отказ. Наше правило 24 часов для неизрасходованных монет действует дополнительно к этим правам и никогда их не отменяет — как для покупок в магазинах приложений, так и для веб-платежей через банки или платёжные организации.

## Вопросы о возврате?

Наша служба поддержки читает каждое сообщение и отвечает в течение 2 рабочих дней. Напишите нам с электронной почты, привязанной к вашему аккаунту: support@litxtech.com

### Можно ли вернуть деньги за монеты, которые я уже отправил в подарок?

Нет. Подарок считается потраченным в момент доставки, и его отмена нанесла бы вред получателю. Покупки, из которых потрачена хоть одна монета, — на подарки, звонки или другие функции, — возврату не подлежат.

### Сколько времени у меня есть на запрос возврата?

Неиспользованные купленные монеты можно вернуть в течение 24 часов с даты покупки. По истечении 24 часов покупку нельзя отменить или вернуть в рамках этой политики, но монеты остаются в вашем кошельке и могут использоваться дальше.

### Как запросить возврат неиспользованных монет?

Напишите на support@litxtech.com с зарегистрированного адреса, приложив чек или номер заказа из App Store или Google Play либо, при веб-платеже, номер заказа и подтверждение оплаты от банка или платёжной организации, дату покупки и название пакета. Не тратьте монеты до нашего ответа, обычно в течение 2 рабочих дней.

### Что происходит с бонусными монетами при возврате?

Бонусные, рекламные и кешбэк-монеты не возвращаются деньгами. При возврате покупки начисленные за неё бонусные монеты списываются из кошелька; если они уже потрачены, их стоимость может быть зачтена в счёт возврата.

### Сколько длится возврат?

Одобренные возвраты мы запускаем в течение 2 рабочих дней. При покупках в магазинах приложений деньги возвращаются через App Store или Google Play, обычно в течение 5–10 рабочих дней. При веб-платежах мы отправляем возврат тем же банком или платёжной организацией: карта обычно 5–10 рабочих дней, перевод — до 14 рабочих дней, в зависимости от банка.

### Монеты остались в кошельке после 24 часов. Они исчезнут?

Нет. Неиспользованные купленные монеты остаются в вашем кошельке, пока аккаунт активен, и сохраняют полную стоимость. Просто обменять их на денежный возврат в рамках этой политики больше нельзя.

### Можно ли купить монеты на сайте sigochat.com картой или банковским переводом?

Да. Когда на sigochat.com доступна веб-оплата, вы можете заплатить картой, банковским переводом или другим способом, показанным при оплате. Платёж принимает банк или лицензированная платёжная организация, обрабатывающая его для Sigo, а монеты зачисляются в ваш кошелёк Sigo после подтверждения платежа.

### Как работают веб-возвраты через банк?

Если вы заплатили на нашем сайте и монеты ещё не израсходованы, мы возвращаем средства тем же банком или платёжной организацией на исходную карту, банковский счёт или электронный кошелёк. Мы никогда не возвращаем на другую карту, IBAN или другое лицо. Одобренные веб-возвраты запускаются в течение 2 рабочих дней.

### Сколько идёт возврат на банк или карту?

Возвраты на карту обычно поступают в течение 5–10 рабочих дней, банковские переводы могут идти до 14 рабочих дней в зависимости от банка и банков-корреспондентов. Ваш банк может отображать возврат как «в обработке» до зачисления средств.

### Можете ли вы вернуть мой веб-платёж на другой IBAN или карту?

Нет. Возврат всегда идёт на исходный способ оплаты. Если эта карта или счёт закрыты, обратитесь в поддержку; после проверки личности и платежа мы согласуем безопасный способ возврата денег, обычно переводом на банковский счёт на ваше имя.$rp_ru$),
  ('hi', 'रद्दीकरण और रिफंड नीति', $rp_hi$यह कैंसिलेशन और रिफंड नीति बताती है कि Sigo कॉइन की खरीद को कब रद्द और रिफंड किया जा सकता है, जो कॉइन आपने खर्च नहीं किए उनके लिए 24 घंटे का नियम कैसे काम करता है, ऐसी खरीद को रिफंड क्यों नहीं किया जा सकता जिसका कोई भी कॉइन खर्च हो चुका हो — किसी दूसरे यूज़र को वर्चुअल गिफ्ट, कॉल या ऐप की कोई अन्य सुविधा — और ऐप के अंदर App Store या Google Play से खरीदे गए कॉइन तथा हमारी वेबसाइट पर किसी बैंक या लाइसेंस प्राप्त पेमेंट संस्थान के ज़रिए खरीदे गए कॉइन का रिफंड कैसे होता है। इसे हमारी सेवा शर्तों के साथ पढ़ा जाना चाहिए।

**संक्षेप में**

- आपके वॉलेट में अभी तक अछूते, बिना खर्च किए खरीदे गए कॉइन खरीद की तारीख से 24 घंटे के भीतर रद्द और रिफंड किए जा सकते हैं।
- किसी खरीद का कोई एक भी कॉइन खर्च होते ही — किसी दूसरे यूज़र को वर्चुअल गिफ्ट, वॉइस या वीडियो कॉल, फ्रेम, फोटो अनलॉक या कोई अन्य सुविधा — वह खरीद रिफंड योग्य नहीं रहती।
- रिफंड कभी भी उस व्यक्ति से वापस नहीं लिया जाता जिसे आपका गिफ्ट मिला या जिस यूज़र ने कॉल से कमाया। इसीलिए खर्च किए गए कॉइन फ़ाइनल होते हैं।
- अगर आप रिफंड का अनुरोध नहीं करते, तो बिना खर्च किए खरीदे गए कॉइन बस आपके Sigo वॉलेट में रहते हैं और आपके उपयोग के लिए उपलब्ध रहते हैं।
- प्रोमोशनल, बोनस और कैशबैक कॉइन की कोई नकद कीमत नहीं होती और वे कभी नकद में नहीं दिए जाते।
- रिफंड हमेशा मूल भुगतान विधि पर ही लौटता है — App Store या Google Play के ज़रिए, या उस बैंक या पेमेंट संस्थान के ज़रिए जिसने आपका वेब भुगतान प्रोसेस किया — कभी भी किसी दूसरे कार्ड, बैंक खाते या व्यक्ति को नहीं।

## 1. इस नीति का दायरा

यह नीति iOS (App Store) और Android (Google Play) के लिए Sigo मोबाइल ऐप के अंदर खरीदे गए वर्चुअल कॉइन पर लागू होती है, और हमारी वेबसाइट sigochat.com पर खरीदे गए उन कॉइन पर भी जिनका भुगतान किसी बैंक या लाइसेंस प्राप्त पेमेंट संस्थान द्वारा लिया जाता है, साथ ही उन खरीदों पर दिए गए प्रोमोशनल या बोनस कॉइन पर भी। यह VIP सब्सक्रिप्शन या अन्य स्टोर उत्पादों को शामिल नहीं करती, जिन्हें धारा 13 में अलग से समझाया गया है।

इस नीति में “खरीदे गए कॉइन” वे कॉइन हैं जिनके लिए आपने भुगतान किया; “बोनस कॉइन” वे हैं जो Sigo ने प्रोमोशन, पैकेज बोनस या कैशबैक के रूप में जोड़े; “खर्च किए गए कॉइन” वे हैं जो किसी सुविधा, गिफ्ट, कॉल या अन्य वस्तु के लिए आपके वॉलेट से काटे गए। Sigo कॉइन बिना नकदी कीमत वाला प्रीपेड वर्चुअल क्रेडिट है: इसे किसी दूसरे व्यक्ति को हस्तांतरित नहीं किया जा सकता और नकद नहीं किया जा सकता।

## 2. भुगतान विधियां: ऐप स्टोर और वेब बैंक भुगतान

आप Sigo कॉइन दो तरह से खरीद सकते हैं। Sigo मोबाइल ऐप के अंदर खरीद को App Store (iOS) या Google Play (Android) प्रोसेस करता है। हमारी वेबसाइट sigochat.com पर कॉइन की खरीद कार्ड, बैंक ट्रांसफ़र या चेकआउट पर दिखाई गई किसी अन्य विधि से भी की जा सकती है, जिसे Sigo की ओर से बैंक या लाइसेंस प्राप्त पेमेंट संस्थान वसूलता है।

जब आप हमारी वेबसाइट पर भुगतान करते हैं, तो भुगतान Sigo की ओर से कार्य करने वाला कोई बैंक या लाइसेंस प्राप्त पेमेंट संस्थान (जैसे पेमेंट सर्विस प्रोवाइडर, ई-वॉलेट या स्थानीय भुगतान विधि प्रदाता) संभालता है। उस बैंक या पेमेंट संस्थान का नाम आपके कार्ड या बैंक स्टेटमेंट में Sigo ऑर्डर के साथ दिख सकता है। उसकी भूमिका केवल आपका भुगतान वसूलने और ज़रूरत पड़ने पर लौटाने तक सीमित है; कॉइन आपके Sigo वॉलेट में जमा होते हैं और इस नीति के अधीन रहते हैं।

**आपके देश के अनुसार, sigochat.com पर वेब भुगतान में शामिल हो सकते हैं:**

- क्रेडिट और डेबिट कार्ड भुगतान (Visa, Mastercard और स्थानीय कार्ड नेटवर्क);
- बैंक ट्रांसफ़र और चेकआउट पर मिलने वाले तत्काल बैंक ट्रांसफ़र;
- लाइसेंस प्राप्त पेमेंट संस्थानों, ई-वॉलेट और स्थानीय भुगतान विधियों से भुगतान;
- हमारी वेबसाइट के चेकआउट पर उपलब्ध दिखाई देने वाली कोई भी अन्य विधि।

## 3. बिना खर्च कॉइन के लिए 24 घंटों का नियम

अगर आपने कॉइन खरीदे हैं और उस खरीद का एक भी कॉइन खर्च नहीं हुआ है, तो आप खरीद की तारीख से 24 घंटे के भीतर खरीद रद्द करके रिफंड का अनुरोध कर सकते हैं — समय की गिनती उस क्षण से, जब App Store या Google Play, या वेब भुगतान में बैंक या पेमेंट संस्थान, आपके खाते में भुगतान की पुष्टि करता है।

नियम जानबूझकर सरल रखा गया है: कॉइन आपके वॉलेट में पूरे और अछूते होने चाहिए। इस नीति की शर्तें पूरी होने पर हम मूल भुगतान विधि पर रिफंड शुरू करते हैं, खरीद रद्द हो जाती है, और रिफंड में शामिल कॉइन उस खरीद के लिए दिए गए बोनस कॉइन सहित आपके वॉलेट से हटा दिए जाते हैं।

24 घंटों की अवधि बीत जाने के बाद खरीदे गए कॉइन इस नीति के तहत रद्द और रिफंड नहीं किए जा सकते। वे गायब नहीं होते: जब तक आपका खाता सक्रिय है, वे आपके वॉलेट में रहते हैं।

## 4. कब खरीद रिफंड योग्य नहीं होती

आपके कॉइन बैलेंस का कोई भी हिस्सा खर्च होते ही खरीद फ़ाइनल और रिफंड योग्य नहीं रह जाती। यह इस बात पर निर्भर नहीं करता कि कॉइन कुछ मिनट पहले या कुछ हफ़्ते पहले खरीदे गए थे, एक कॉइन इस्तेमाल हुआ या पूरा पैकेज, और खरीद ऐप में हुई या हमारी वेबसाइट पर।

कारण कोई तकनीकी बात नहीं है। खर्च किया गया कॉइन किसी और तक मूल्य पहुँचा चुका होता है। जब आप वर्चुअल गिफ्ट भेजते हैं, तो पाने वाले को आपकी ओर से असली गिफ्ट दिखता है; उसे या कॉल में किसी क्रिएटर को जोड़ा गया मूल्य उनके लिए भी असली है। यदि Sigo बाद में खरीद वापस ले लेता, तो एक निर्दोष तीसरा व्यक्ति — गिफ्ट पाने वाला या उस कॉल से कमाने वाला उपयोगकर्ता — उस निर्णय के लिए नुकसान उठाता या अन्यायपूर्ण दंड पाता जिसमें उनकी कोई भूमिका नहीं थी। इसीलिए नियम सख़्त है: यदि आपको रिफंड की ज़रूरत पड़ सकती है, तो खरीद में से कुछ भी खर्च न करें।

**जिन खर्चों से खरीद रिफंड योग्य नहीं रहती, उनके उदाहरण:**

- चैट, कॉल या पोस्ट में किसी दूसरे उपयोगकर्ता को भेजे गए वर्चुअल गिफ्ट;
- वॉइस और वीडियो कॉल, जिनमें जुड़े रहने के हर मिनट का कॉइन काटा जाता है;
- अवतार फ्रेम, प्राइवेट फोटो अनलॉक, प्रोफ़ाइल बूस्ट और कॉइन में बिकने वाली अन्य वस्तुएँ;
- कोई भी अन्य सुविधा, इनाम या एक्स्ट्रा जो आपके वॉलेट से कॉइन काटता है।

## 5. यदि आप रिफंड का अनुरोध नहीं करते

रिफंड माँगना वैकल्पिक है। यदि आप नहीं माँगते, तो आपके बैलेंस में कुछ नहीं बदलता: बिना खर्च किए गए खरीदे गए कॉइन आपके Sigo वॉलेट में रहते हैं, उनका पूरा मूल्य बना रहता है और आप उन्हें कभी भी उन सभी सुविधाओं पर इस्तेमाल कर सकते हैं जिन्हें वे कवर करते हैं।

जब तक आपका खाता ठीक स्थिति में है, खरीदे गए कॉइन की अवधि समाप्त नहीं होती। बोनस कॉइन अपनी प्रोमोशन शर्तों के अनुसार समाप्त या वापस लिए जा सकते हैं, इसलिए उन्हें जोड़े जाने के समय बताई गई अवधि के भीतर इस्तेमाल करना बेहतर है।

आप अपना मौजूदा बैलेंस और खरीद, खर्च, गिफ्ट तथा रिफंड का इतिहास ऐप के वॉलेट सेक्शन में देख सकते हैं। यदि आपको निश्चित नहीं कि किसी खरीद से कितने कॉइन बचे हैं, तो कुछ भी खर्च करने से पहले सहायता से संपर्क करें।

आप अपना मौजूदा बैलेंस और खरीद, खर्च, गिफ्ट तथा रिफंड का इतिहास ऐप के वॉलेट सेक्शन में देख सकते हैं। अगर आपको यकीन नहीं है कि किसी खास खरीद से कितने कॉइन बचे हैं, तो कुछ भी खर्च करने से पहले सपोर्ट से संपर्क करें।

## 6. बोनस, प्रोमोशनल और कैशबैक कॉइन

प्रोमोशनल कॉइन, पैकेज बोनस और कैशबैक Sigo की ओर से उपहार हैं, खरीद नहीं। इनकी कोई नकदी कीमत नहीं होती, ये कभी नकद में रिफंड नहीं होते और किसी दूसरे खाते में हस्तांतरित नहीं होते।

जिस खरीद से बोनस कॉइन मिले थे, उसका रिफंड होने पर उसके लिए जोड़े गए बोनस कॉइन भी रिफंड किए गए कॉइन के साथ हटा दिए जाते हैं। यदि कुछ बोनस कॉइन पहले ही खर्च हो चुके हैं, तो Sigo उनका मूल्य रिफंड राशि में समायोजित कर सकता है, या जहाँ प्रोमोशन की शर्तें ऐसा कहती हैं वहाँ रिफंड अस्वीकार कर सकता है — हमेशा लागू कानून की सीमाओं के भीतर।

भुगतान वापस होने, चार्जबैक दायर होने, बैंक या पेमेंट संस्थान द्वारा ट्रांसफ़र वापस बुलाए जाने, या किसी प्रोमोशन के दुरुपयोग पर भी बोनस वापस लिए जा सकते हैं।

## 7. रद्दीकरण या रिफंड का अनुरोध कैसे करें

रिफंड एक छोटी सहायता टीम संभालती है और हर अनुरोध की समीक्षा एक व्यक्ति करता है। कृपया इन चरणों का पालन करें ताकि आपका अनुरोध बिना देरी संसाधित हो सके।

बैंक या पेमेंट संस्थान से भुगतान की गई वेब खरीद के लिए स्टोर रसीद के बजाय ऑर्डर नंबर, राशि, तारीख और बैंक स्टेटमेंट या पुष्टि संदेश में दिखने वाला पेमेंट रेफ़रेंस शामिल करें। हमें कभी भी अपना पूरा कार्ड नंबर, कार्ड PIN या इंटरनेट बैंकिंग पासवर्ड न भेजें।

## 8. ऐप स्टोर खरीद: प्रोसेसिंग और समय

Sigo मोबाइल ऐप के अंदर की गई कॉइन खरीद को Apple या Google प्रोसेस करता है, न कि सीधे Sigo। इसलिए उन खरीदों का रिफंड भी उसी स्टोर के ज़रिए लौटता है जिसने भुगतान प्रोसेस किया: iOS खरीद के लिए Apple और Android खरीद के लिए Google। Sigo स्टोर रिफंड को किसी दूसरे कार्ड, बैंक खाते या वॉलेट पर नहीं भेज सकता। हमारी वेबसाइट पर बैंक या पेमेंट संस्थान से किए गए भुगतान धारा 9 में अलग से समझाए गए हैं।

कॉइन खर्च न होने की पुष्टि के बाद हम स्वीकृत रिफंड 2 कार्यदिवसों के भीतर शुरू करते हैं। आपके स्टेटमेंट में पैसा दिखने का समय स्टोर और आपके बैंक पर निर्भर करता है और आमतौर पर 5–10 कार्यदिवस होता है; कुछ भुगतान विधियों में इसमें अधिक समय लग सकता है।

यदि स्टोर चाहता है कि अनुरोध आप स्वयं जमा करें — उदाहरण के लिए Apple की वेबसाइट पर “समस्या की रिपोर्ट करें” या Google Play के ऑर्डर इतिहास के ज़रिए — तो हम आपको ठीक-ठीक बताएँगे कि कहाँ क्लिक करना है। आप कभी भी स्टोर से सीधे भी संपर्क कर सकते हैं; जहाँ स्टोर रिफंड स्वीकृत करता है, वहाँ उसमें शामिल कॉइन आपके वॉलेट से हटा दिए जाते हैं।

रिफंड आमतौर पर उसी मुद्रा में और करों सहित ली गई राशि के लिए जारी किए जाते हैं। आपके बैंक द्वारा लगाए गए विनिमय अंतर Sigo के नियंत्रण से बाहर हैं।

## 9. वेब बैंक और पेमेंट संस्थान रिफंड

अगर आपने हमारी वेबसाइट पर किसी बैंक या पेमेंट संस्थान से कॉइन का भुगतान किया है, तो आपका रिफंड उसी भुगतान मार्ग से वापस भेजा जाता है। जैसे ही हम पुष्टि करते हैं कि उस खरीद के कॉइन अभी भी खर्च नहीं हुए हैं और अनुरोध मंज़ूर करते हैं, हम खरीद में इस्तेमाल किए गए मूल कार्ड, बैंक खाते या ई-वॉलेट में रिफंड शुरू कर देते हैं। हम कभी भी रिफंड किसी दूसरे कार्ड, IBAN या ई-वॉलेट में या किसी दूसरे व्यक्ति के खाते में नहीं भेजते।

खर्च न होने की पुष्टि के बाद हम मंज़ूरशुदा वेब रिफंड 2 कार्यदिवसों के भीतर शुरू करते हैं। पैसा आप तक कितनी जल्दी पहुंचता है यह आपके बैंक और संबंधित पेमेंट संस्थान पर निर्भर करता है: कार्ड रिफंड में आमतौर पर 5–10 कार्यदिवस लगते हैं, और बैंक ट्रांसफ़र में 14 कार्यदिवस तक लग सकते हैं, ख़ासकर जब भुगतान बीच के बैंकों से गुज़रता हो। आपका बैंक राशि उपलब्ध होने से पहले रिफंड को पेंडिंग दिखा सकता है।

अगर मूल भुगतान में इस्तेमाल किया गया कार्ड, बैंक खाता या ई-वॉलेट बंद हो गया है, समाप्त हो गया है या अब रिफंड नहीं ले सकता, तो सपोर्ट से संपर्क करें। आपकी पहचान और भुगतान की पुष्टि के बाद हम पैसा लौटाने का कोई सुरक्षित तरीका तय करेंगे, आमतौर पर आपके नाम के बैंक खाते में ट्रांसफ़र के ज़रिए।

मंज़ूर खरीद के रिफंड पर Sigo कोई शुल्क नहीं लेता। आपके अपने बैंक, कार्ड जारीकर्ता, कार्ड नेटवर्क या पेमेंट संस्थान द्वारा लगाए गए शुल्क — जैसे मुद्रा विनिमय या ट्रांसफ़र शुल्क — वे खुद तय करते हैं और रखते हैं, और Sigo द्वारा वापस नहीं किए जाते। रिफंड मूल भुगतान की उसी मुद्रा में, करों सहित वसूली गई राशि के लिए जारी किया जाता है।

## 10. चार्जबैक और बैंक विवाद

चार्जबैक (chargeback) कार्ड या बैंक भुगतान को पलटने के लिए आपके कार्ड जारीकर्ता या बैंक को दिया गया अनुरोध है। अगर आप अपने स्टेटमेंट में sigochat.com या चेकआउट पर दिखे किसी पेमेंट प्रदाता से कोई ऐसा शुल्क नहीं पहचानते, तो पहले support@litxtech.com पर लिखें: डुप्लिकेट या विफल भुगतान सहित ज़्यादातर भुगतान समस्याएं हम जल्दी हल कर सकते हैं।

वेब भुगतान में हम भुगतान प्रोसेस करने वाले बैंक या पेमेंट संस्थान और संबंधित कार्ड नेटवर्क के साथ सहयोग करते हैं, और विवाद की समीक्षा के लिए ज़रूरी ऑर्डर व डिलीवरी रिकॉर्ड देते हैं। चार्जबैक या बैंक जांच के दौरान हम विवादित कॉइन को अस्थायी रूप से होल्ड पर रख सकते हैं या संबंधित बैलेंस को सीमित कर सकते हैं, और विवाद का जवाब देने के लिए आवश्यक सीमा तक बैंक, पेमेंट संस्थान और कार्ड नेटवर्क के साथ लेनदेन डेटा साझा कर सकते हैं।

अगर किसी ऐसी खरीद के लिए चार्जबैक आपके पक्ष में तय होता है जिसके कॉइन पहले ही खर्च हो चुके थे, तो उस खरीद के बचे बिना खर्च किए कॉइन हटा दिए जाते हैं, और गिफ्ट या कॉल से दूसरे यूज़रों को पहले ही दिया जा चुका मूल्य कानून की अनुमति के अनुसार आपके बैलेंस या खाते से वसूल किया जा सकता है। हमसे संपर्क करने के बजाय चार्जबैक खोलने से आपके अधिकार खत्म नहीं होते, और यह नीति आपके किसी कानूनी अधिकार को सीमित नहीं करती।

## 11. आपके कानूनी अधिकार

इस नीति में कुछ भी आपके निवास देश के अनिवार्य उपभोक्ता संरक्षण कानून के तहत आपके किसी अधिकार को सीमित या बाहर नहीं करता। 24 घंटों का नियम Sigo की अतिरिक्त, स्वैच्छिक प्रतिबद्धता है; यह आपके कानूनी अधिकारों की जगह नहीं लेता और उन्हें घटाता नहीं।

जहाँ अनिवार्य कानून आपको डिजिटल खरीद रद्द करने का अधिकार देता है, वहाँ वह अधिकार उस कानून की शर्तों और समय-सीमा के अनुसार उपलब्ध रहता है। जहाँ यह नीति कानून से अधिक उदार है — जैसे बिना खर्च कॉइन के लिए 24 घंटे देना — वहाँ यह नीति लागू होती है। जहाँ कानून इस नीति से अधिक उदार है, वहाँ कानून प्रभावी होता है।

ये अधिकार समान रूप से लागू होते हैं, चाहे आपने कॉइन ऐप के अंदर खरीदे हों या हमारी वेबसाइट पर किसी बैंक या लाइसेंस प्राप्त पेमेंट संस्थान के ज़रिए।

## 12. विफल, दोहरी या अनधिकृत खरीद

अगर आपने भुगतान किया है लेकिन कॉइन नहीं आए, उसी पैकेज का दो बार शुल्क लिया गया है, या आप कोई खरीद नहीं पहचानते, तो तुरंत support@litxtech.com पर सपोर्ट से संपर्क करें। हम स्टोर के साथ, या वेब भुगतान में उसे प्रोसेस करने वाले बैंक या पेमेंट संस्थान के साथ, लेनदेन जांचेंगे और अगर खरीद डिलीवर नहीं हुई है तो कॉइन बहाल या रिफंड करेंगे।

यदि आपको लगता है कि किसी और ने आपकी अनुमति के बिना आपका खाता या भुगतान विधि इस्तेमाल की, तो अपना पासवर्ड बदलें, सभी डिवाइस से साइन आउट करें और हमसे संपर्क करें। यदि कॉइन अभी खर्च नहीं हुए हैं, तो हम आमतौर पर उन्हें रिफंड करके और खाता सुरक्षित करके मदद कर सकते हैं।

अगर आपके कार्ड या बैंक खाते से शुल्क लिया गया है और आपने हमें पहले लिखने के बजाय चार्जबैक खोल दिया है, तो हम स्टोर, बैंक या पेमेंट संस्थान और संबंधित कार्ड नेटवर्क के साथ सहयोग करेंगे। ध्यान रखें कि ऐसे खाते के साथ, जिसने ऐसे कॉइन खर्च किए हैं जिनका बाद में चार्जबैक हुआ, Sigo खाते को निलंबित कर सकता है और दूसरे यूज़रों को पहले ही दिए गए गिफ्ट या कॉल का मूल्य कानून की अनुमति के अनुसार वसूल सकता है।

## 13. VIP सदस्यताएँ और अन्य उत्पाद

VIP एक आवर्ती सब्सक्रिप्शन है, कॉइन पैकेज नहीं। ऐप के अंदर की खरीद का बिल और नवीनीकरण App Store या Google Play करता है, और सब्सक्रिप्शन उसी स्टोर के ज़रिए रद्द होता है — ऐप या अपना खाता हटाकर कभी नहीं।

VIP सदस्यता के रिफंड अनुरोध स्टोर के नियमों और लागू उपभोक्ता कानून के अधीन हैं, और हमारे VIP पेज बताते हैं कि खरीद को कैसे रद्द, प्रबंधित और पुनर्स्थापित करें। यह रद्दीकरण और रिफंड नीति केवल कॉइन पर लागू होती है और सदस्यता से जुड़े आपके किसी अधिकार को नहीं बदलती।

## 14. खाता हटाना

अपना Sigo खाता हटाने से आपका वॉलेट, कॉइन और खरीद का इतिहास स्थायी रूप से हट जाता है। खाता हटने के बाद बिना खर्च किए गए कॉइन रिफंड नहीं हो सकते, क्योंकि सत्यापन के लिए बैलेंस अब मौजूद नहीं रहता।

यदि आप बिना खर्च किए गए कॉइन का रिफंड चाहते हैं, तो खाता हटाने से पहले उसका अनुरोध करें, जब कॉइन अभी आपके वॉलेट में हों।

अगर आपने किसी बैंक या पेमेंट संस्थान के ज़रिए वेब खरीद की है, तो लेखांकन, कर और विवाद संबंधी ज़रूरतों के लिए आवश्यक लेनदेन रिकॉर्ड हम आपके खाता हटने के बाद भी रखते हैं, जैसा कि हमारी गोपनीयता नीति में बताया गया है।

## 15. पहचान सत्यापन और रिकॉर्ड

ग्राहकों को धोखाधड़ी से बचाने के लिए सपोर्ट आपसे यह पुष्टि करने के लिए कह सकता है कि Sigo खाता और खरीद में इस्तेमाल किया गया भुगतान माध्यम आपका ही है — उदाहरण के लिए, खाते से जुड़े ईमेल पते से लिखकर, ऑर्डर नंबर या रसीद/बैंक स्टेटमेंट की मास्क की हुई प्रति देकर, या सुरक्षा प्रश्नों का उत्तर देकर। हम कभी भी आपका पूरा कार्ड नंबर, कार्ड PIN, पासवर्ड, वन-टाइम कोड या इंटरनेट बैंकिंग क्रेडेंशियल नहीं मांगते, और आपको ये कभी किसी को नहीं भेजने चाहिए।

Sigo खरीद, खर्च, रिफंड, बैंक व पेमेंट संस्थान संदर्भों और विवाद पत्राचार के रिकॉर्ड उतने समय तक रखता है जितना रिफंड, चार्जबैक और कानूनी, कर या लेखांकन दायित्वों के लिए ज़रूरी हो। व्यक्तिगत डेटा हमारी गोपनीयता नीति में वर्णित अनुसार प्रोसेस किया जाता है।

## 16. धोखाधड़ी, दुरुपयोग और इस नीति में बदलाव

अगर Sigo को उचित रूप से लगता है कि कोई अनुरोध धोखाधड़ीपूर्ण या दुरुपयोगी है, तो वह रिफंड अस्वीकार कर सकता है और ज़रूरत पड़ने पर खाता निलंबित या बंद कर सकता है — उदाहरण के लिए, उसी खरीद के लिए बार-बार रिफंड अनुरोध, फर्जी रसीदें, चार्जबैक का दुरुपयोग, बैंक ट्रांसफ़र या पेमेंट संस्थान खातों का गलत उपयोग, कॉइन की दोबारा बिक्री, चोरी हुए भुगतान माध्यमों का उपयोग, या नाबालिग द्वारा या उसके लिए की गई खरीद।

हम ऐप, स्टोर, वेब चेकआउट, पेमेंट संस्थानों या कानून में बदलावों को दर्शाने के लिए इस नीति को अपडेट कर सकते हैं। पृष्ठ के ऊपर “अपडेट किया गया” तारीख नवीनतम संशोधन दिखाती है, और आपकी खरीद के समय लागू संस्करण ही उस खरीद पर लागू होता है। महत्वपूर्ण बदलाव प्रभावी होने से पहले ऐप में या ईमेल से सूचित किए जाते हैं।

यह नीति इंग्लैंड और वेल्स के कानूनों के अधीन है, और आपके निवास स्थान पर उपलब्ध अनिवार्य सुरक्षाओं को प्रभावित नहीं करती।

खरीद या इस नीति से जुड़े सवाल support@litxtech.com पर आमंत्रित हैं। Sigo को LITXTECH LTD (कंपनी नं. 16745093, इंग्लैंड और वेल्स में पंजीकृत, 71-75 Shelton Street, Covent Garden, लंदन WC2H 9JQ, यूनाइटेड किंगडम) द्वारा प्रकाशित किया जाता है।

## रिफंड अनुरोध के चार चरण

1. **अपने रजिस्टर्ड ईमेल से संपर्क करें** — अपने Sigo खाते से जुड़े ईमेल पते से support@litxtech.com पर लिखें, या ऐप में Settings → Help खोलें। वेब खरीद के लिए आपको मिले भुगतान पुष्टि ईमेल का जवाब भी दे सकते हैं। किसी असंबंधित पते से किया अनुरोध सत्यापित नहीं किया जा सकता।
2. **रसीद या ऑर्डर विवरण भेजें** — App Store या Google Play से मिली रसीद या ऑर्डर नंबर, या वेब भुगतान में बैंक या पेमेंट संस्थान से मिला ऑर्डर नंबर और भुगतान पुष्टि, साथ में खरीद की तारीख, पैकेज या राशि और इस्तेमाल किया गया Apple ID, Google खाता, ईमेल पता या पेमेंट रेफ़रेंस शामिल करें।
3. **जवाब आने तक कॉइन खर्च न करें** — अनुरोध खुला रहने तक कॉइन को अछूता रहने दें। समीक्षा पूरी होने से पहले खरीद का कोई भी कॉइन खर्च हो गया, तो खरीद रिफंड योग्य नहीं रहेगी।
4. **हमारा निर्णय और रिफंड प्राप्त करें** — हम 2 कार्यदिवसों में जवाब देते हैं। मंज़ूरी मिलने पर हम रिफंड उसी स्टोर के ज़रिए शुरू करते हैं या वेब भुगतान में उसी बैंक या पेमेंट संस्थान के ज़रिए आपके भुगतान किए कार्ड, बैंक खाते या ई-वॉलेट में वापस भेजते हैं। पैसा आपकी मूल भुगतान विधि पर लौटता है — स्टोर और कार्ड के लिए आमतौर पर 5–10 कार्यदिवस, बैंक ट्रांसफ़र के लिए आपके बैंक के अनुसार 14 कार्यदिवस तक।

> **यूरोपीय संघ और ब्रिटेन के ग्राहक.** यदि आप यूरोपीय संघ या यूनाइटेड किंगडम में उपभोक्ता हैं, तो डिजिटल सामग्री की खरीद से मुकरने के लिए आपके पास आमतौर पर 14 दिन होते हैं, जब तक कि डिलीवरी आपकी पूर्व स्पष्ट सहमति और मुकरने का अधिकार खत्म होने की पुष्टि के साथ शुरू न हुई हो। बिना खर्च किए कॉइन का हमारा 24 घंटे का नियम इन अधिकारों के अतिरिक्त चलता है और उन्हें कभी खत्म नहीं करता — ऐप स्टोर खरीद और बैंक या पेमेंट संस्थानों से वेब भुगतान, दोनों पर समान रूप से।

## रिफंड के बारे में सवाल हैं?

हमारी सहायता टीम हर संदेश पढ़ती है और 2 कार्यदिवसों में जवाब देती है। अपने खाते से जुड़े ईमेल से हमें लिखें: support@litxtech.com

### क्या मैं उन कॉइन का रिफंड पा सकता हूँ जो पहले ही गिफ्ट के रूप में भेज चुका हूँ?

नहीं। गिफ्ट डिलीवर होते ही खर्च हो जाता है, और उसे वापस लेने से पाने वाले को नुकसान होगा। जिन खरीद का कोई भी कॉइन खर्च हो चुका है — गिफ्ट, कॉल या किसी अन्य सुविधा पर — वे रिफंड योग्य नहीं हैं।

### रिफंड का अनुरोध करने के लिए मेरे पास कितना समय है?

बिना खर्च किए गए खरीदे गए कॉइन खरीद की तारीख से 24 घंटों के भीतर रिफंड हो सकते हैं। 24 घंटों के बाद खरीद इस नीति के तहत रद्द या रिफंड नहीं हो सकती, लेकिन कॉइन आपके वॉलेट में रहते हैं और इस्तेमाल योग्य बने रहते हैं।

### बिना खर्च कॉइन का रिफंड कैसे माँगें?

अपने रजिस्टर्ड पते से support@litxtech.com पर App Store या Google Play की रसीद या ऑर्डर नंबर, या वेब भुगतान में बैंक या पेमेंट संस्थान से मिला ऑर्डर नंबर व भुगतान पुष्टि, खरीद की तारीख और पैकेज का नाम लिखकर ईमेल करें। जवाब आने तक कॉइन खर्च न करें, आमतौर पर हम 2 कार्यदिवसों में जवाब देते हैं।

### रिफंड मिलने पर बोनस कॉइन का क्या होता है?

बोनस, प्रोमोशनल और कैशबैक कॉइन नकद में रिफंड नहीं होते। किसी खरीद का रिफंड होने पर उसके लिए जोड़े गए बोनस कॉइन आपके वॉलेट से हटा दिए जाते हैं; यदि वे पहले ही खर्च हो चुके हैं, तो उनका मूल्य रिफंड में समायोजित किया जा सकता है।

### रिफंड में कितना समय लगता है?

हम मंज़ूर रिफंड 2 कार्यदिवसों के भीतर शुरू करते हैं। ऐप स्टोर खरीद में पैसा App Store या Google Play के ज़रिए लौटता है, आमतौर पर 5–10 कार्यदिवसों में। वेब भुगतान में हम रिफंड उसी बैंक या पेमेंट संस्थान के ज़रिए भेजते हैं: कार्ड आमतौर पर 5–10 कार्यदिवस, बैंक ट्रांसफ़र आपके बैंक के अनुसार 14 कार्यदिवस तक।

### 24 घंटों बाद भी मेरे कॉइन वॉलेट में हैं। क्या वे गायब हो जाएँगे?

नहीं। बिना खर्च किए गए खरीदे गए कॉइन जब तक आपका खाता सक्रिय है, आपके वॉलेट में रहते हैं और उनका पूरा मूल्य बना रहता है। बस उन्हें इस नीति के तहत नकद रिफंड में नहीं बदला जा सकता।

### क्या मैं sigochat.com वेबसाइट से कार्ड या बैंक ट्रांसफ़र से कॉइन खरीद सकता हूं?

हां। जब sigochat.com पर वेब चेकआउट उपलब्ध होता है, तो आप कार्ड, बैंक ट्रांसफ़र या चेकआउट पर दिखाई गई किसी अन्य विधि से भुगतान कर सकते हैं। भुगतान Sigo की ओर से उसे प्रोसेस करने वाला बैंक या लाइसेंस प्राप्त पेमेंट संस्थान वसूलता है, और पुष्टि होने पर कॉइन आपके Sigo वॉलेट में जमा हो जाते हैं।

### वेब बैंक रिफंड कैसे काम करते हैं?

अगर आपने हमारी वेबसाइट पर भुगतान किया है और कॉइन अभी खर्च नहीं हुए हैं, तो हम रिफंड उसी बैंक या पेमेंट संस्थान के ज़रिए मूल कार्ड, बैंक खाते या ई-वॉलेट में वापस भेजते हैं। हम कभी किसी दूसरे कार्ड, IBAN या व्यक्ति को रिफंड नहीं करते। मंज़ूर वेब रिफंड 2 कार्यदिवसों में शुरू किए जाते हैं।

### बैंक या कार्ड रिफंड में कितना समय लगता है?

कार्ड रिफंड आमतौर पर 5–10 कार्यदिवसों में पहुंचते हैं, और बैंक ट्रांसफ़र आपके बैंक व बीच के बैंकों के अनुसार 14 कार्यदिवस तक ले सकते हैं। आपका बैंक राशि जमा होने से पहले रिफंड को पेंडिंग दिखा सकता है।

### क्या आप मेरा वेब भुगतान किसी दूसरे IBAN या कार्ड में रिफंड कर सकते हैं?

नहीं। रिफंड हमेशा मूल भुगतान विधि पर ही लौटता है। अगर वह कार्ड या खाता बंद हो गया है, तो सपोर्ट से संपर्क करें; पहचान और भुगतान की पुष्टि के बाद हम पैसा लौटाने का सुरक्षित तरीका तय करेंगे, आमतौर पर आपके नाम के बैंक खाते में ट्रांसफ़र के ज़रिए।$rp_hi$),
  ('id', 'Kebijakan Pembatalan & Pengembalian Dana', $rp_id$Kebijakan Pembatalan dan Pengembalian Dana ini menjelaskan kapan pembelian koin Sigo dapat dibatalkan dan dikembalikan, bagaimana aturan 24 jam untuk koin yang belum Anda gunakan, mengapa pembelian yang sudah menggunakan koin — untuk hadiah virtual ke pengguna lain, panggilan, atau fitur lain di aplikasi — tidak dapat dikembalikan, serta bagaimana pengembalian dana bekerja untuk koin yang dibeli di dalam aplikasi melalui App Store atau Google Play dan koin yang dibeli di situs web kami melalui bank atau lembaga pembayaran berlisensi. Kebijakan ini harus dibaca bersama Syarat Layanan kami.

**Versi singkat**

- Koin yang dibeli dan masih utuh di dompet Anda dapat dibatalkan dan dikembalikan dalam 24 jam sejak tanggal pembelian.
- Begitu satu koin saja dari sebuah pembelian digunakan — hadiah virtual ke pengguna lain, panggilan suara atau video, bingkai, buka foto, atau fitur lain — pembelian itu tidak dapat dikembalikan lagi.
- Pengembalian dana tidak pernah ditarik dari orang yang menerima hadiah Anda atau pengguna yang berpenghasilan dari panggilan. Itulah alasan koin yang sudah digunakan bersifat final.
- Jika Anda tidak meminta pengembalian dana, koin yang dibeli dan belum digunakan tetap berada di dompet Sigo Anda dan dapat Anda gunakan kapan saja.
- Koin promosi, bonus, dan cashback tidak memiliki nilai tunai dan tidak pernah dibayarkan secara tunai.
- Pengembalian dana selalu kembali ke metode pembayaran asli — melalui App Store atau Google Play, atau melalui bank atau lembaga pembayaran yang memproses pembayaran web Anda — bukan ke kartu, rekening bank, atau orang lain.

## 1. Ruang lingkup kebijakan ini

Kebijakan ini berlaku untuk koin virtual yang dibeli di dalam aplikasi seluler Sigo untuk iOS (App Store) dan Android (Google Play), serta koin yang dibeli di situs web kami sigochat.com yang pembayarannya ditagih oleh bank atau lembaga pembayaran berlisensi, termasuk koin promosi atau bonus yang diberikan atas pembelian tersebut. Kebijakan ini tidak mencakup langganan VIP atau produk toko lainnya yang dibahas terpisah di bagian 13.

Dalam kebijakan ini, “koin yang dibeli” adalah koin yang Anda bayar; “koin bonus” adalah koin yang ditambahkan Sigo sebagai promosi, bonus paket, atau cashback; “koin terpakai” adalah koin yang telah dipotong dari dompet Anda untuk suatu fitur, hadiah, panggilan, atau item lain. Koin Sigo adalah kredit virtual prabayar tanpa nilai uang: tidak dapat dialihkan ke orang lain dan tidak dapat diuangkan.

## 2. Cara membayar: toko aplikasi dan pembayaran bank web

Anda dapat membeli koin Sigo dengan dua cara. Di dalam aplikasi Sigo, pembelian diproses oleh App Store (iOS) atau Google Play (Android). Di situs web kami sigochat.com, pembelian koin juga dapat dibayar dengan kartu, transfer bank, atau metode lain yang ditampilkan saat checkout, yang ditagih oleh bank atau lembaga pembayaran berlisensi yang memprosesnya untuk Sigo.

Saat Anda membayar di situs web kami, pembayaran ditangani oleh bank atau lembaga pembayaran berlisensi (misalnya penyedia layanan pembayaran, dompet digital, atau penyedia metode pembayaran lokal) yang bertindak atas nama Sigo. Nama bank atau lembaga pembayaran tersebut dapat muncul di kartu atau rekening koran Anda di samping pesanan Sigo. Perannya terbatas pada menagih dan, bila perlu, mengembalikan pembayaran Anda; koin dikreditkan ke dompet Sigo Anda dan tetap tunduk pada kebijakan ini.

**Tergantung negara Anda, pembayaran web di sigochat.com dapat mencakup:**

- pembayaran kartu kredit dan debit (Visa, Mastercard, dan jaringan kartu lokal);
- transfer bank dan transfer bank instan yang ditawarkan saat checkout;
- pembayaran melalui lembaga pembayaran berlisensi, dompet digital, dan metode pembayaran lokal;
- metode lain yang ditampilkan tersedia saat checkout di situs web kami.

## 3. Aturan 24 jam untuk koin yang belum terpakai

Jika Anda telah membeli koin dan tidak satu pun koin dari pembelian itu digunakan, Anda dapat membatalkan pembelian dan meminta pengembalian dana dalam 24 jam sejak tanggal pembelian, dihitung sejak saat App Store atau Google Play — atau untuk pembayaran web, bank atau lembaga pembayaran — mengonfirmasi pembayaran ke akun Anda.

Aturannya sengaja dibuat sederhana: koin harus masih berada di dompet Anda, utuh dan belum disentuh. Bila syarat dalam kebijakan ini terpenuhi, kami memulai pengembalian dana ke metode pembayaran semula, pembelian dibatalkan, dan koin yang tercakup pengembalian dana dihapus dari dompet Anda bersama koin bonus yang dikreditkan untuk pembelian itu.

Setelah jendela 24 jam lewat, koin yang dibeli tidak dapat lagi dibatalkan dan dikembalikan berdasarkan kebijakan ini. Koin tersebut tidak hilang: tetap berada di dompet Anda selama akun Anda aktif.

## 4. Kapan pembelian tidak dapat dikembalikan

Begitu bagian mana pun dari saldo koin Anda digunakan, pembelian menjadi final dan tidak dapat dikembalikan. Ini berlaku baik koin dibeli beberapa menit atau beberapa minggu lalu, satu koin atau seluruh paket yang digunakan, dan pembelian dilakukan di aplikasi atau di situs web kami.

Alasannya bukan hal teknis. Koin yang terpakai sudah memberikan nilai kepada orang lain. Saat Anda mengirim hadiah virtual, penerimanya melihat hadiah nyata dari Anda; nilai yang dikreditkan kepadanya, atau kepada kreator dalam panggilan, juga nyata bagi mereka. Jika Sigo kemudian membatalkan pembelian, pihak ketiga yang tidak bersalah — penerima hadiah atau pengguna yang berpenghasilan dari panggilan itu — akan dirugikan atau dihukum secara tidak adil karena keputusan yang tidak melibatkan mereka. Karena itu aturannya ketat: jangan pakai apa pun dari pembelian jika Anda mungkin menginginkan pengembalian dana.

**Pemakaian yang membuat pembelian tidak dapat dikembalikan, antara lain:**

- hadiah virtual yang dikirim ke pengguna lain di chat, saat panggilan, atau di postingan;
- panggilan suara dan video, di mana koin ditagihkan per menit waktu terhubung;
- bingkai avatar, buka foto pribadi, boost profil, dan item lain yang berharga koin;
- fitur, hadiah, atau tambahan lain yang memotong koin dari dompet Anda.

## 5. Jika Anda tidak meminta pengembalian dana

Permintaan pengembalian dana bersifat opsional. Jika Anda tidak memintanya, saldo Anda tidak berubah: koin yang dibeli dan belum terpakai tetap di dompet Sigo Anda, nilainya tetap penuh, dan dapat digunakan kapan saja untuk fitur yang dicakupnya.

Koin yang dibeli tidak kedaluwarsa selama akun Anda dalam kondisi baik. Koin bonus dapat kedaluwarsa atau ditarik sesuai ketentuan promosi, jadi sebaiknya gunakan dalam periode yang ditunjukkan saat dikreditkan.

Anda dapat memeriksa saldo saat ini dan riwayat pembelian, pemakaian, hadiah, dan pengembalian dana di bagian dompet aplikasi. Jika ragu berapa koin yang tersisa dari pembelian tertentu, hubungi dukungan sebelum memakai apa pun.

Anda dapat melihat saldo saat ini serta riwayat pembelian, penggunaan, hadiah, dan pengembalian dana di bagian dompet aplikasi. Jika Anda tidak yakin berapa koin yang tersisa dari pembelian tertentu, hubungi dukungan sebelum menggunakan apa pun.

## 6. Koin bonus, promosi, dan cashback

Koin promosi, bonus paket, dan cashback adalah hadiah dari Sigo, bukan pembelian. Koin tersebut tidak memiliki nilai uang, tidak pernah dikembalikan secara tunai, dan tidak dialihkan ke akun lain.

Saat pembelian yang menghasilkan koin bonus dikembalikan, koin bonus yang dikreditkan untuknya dihapus bersama koin yang dikembalikan. Jika sebagian koin bonus sudah terpakai, Sigo dapat memperhitungkan nilainya terhadap jumlah yang dapat dikembalikan, atau menolak pengembalian dana bila ketentuan promosi menyatakan demikian, selalu dalam batas hukum yang berlaku.

Bonus juga dapat ditarik kembali jika pembayaran dibalik, chargeback diajukan, bank atau lembaga pembayaran menarik kembali transfer, atau promosi disalahgunakan.

## 7. Cara meminta pembatalan atau pengembalian dana

Pengembalian dana ditangani oleh tim dukungan kecil dan setiap permintaan ditinjau oleh manusia. Ikuti langkah berikut agar permintaan Anda diproses tanpa penundaan.

Untuk pembelian web yang dibayar melalui bank atau lembaga pembayaran, sertakan nomor pesanan, jumlah, tanggal, dan referensi pembayaran yang tertera di rekening koran atau pesan konfirmasi, alih-alih bukti pembelian toko. Jangan pernah mengirimkan nomor kartu lengkap, PIN kartu, atau kata sandi internet banking Anda kepada kami.

## 8. Pembelian toko aplikasi: pemrosesan dan waktu

Pembelian koin di dalam aplikasi Sigo diproses oleh Apple atau Google, bukan langsung oleh Sigo. Karena itu pengembalian dana pembelian tersebut juga kembali melalui toko yang memproses pembayaran: Apple untuk pembelian iOS dan Google untuk pembelian Android. Sigo tidak dapat mengirim pengembalian dana toko ke kartu, rekening bank, atau dompet lain. Pembelian yang dibayar di situs web kami melalui bank atau lembaga pembayaran dibahas terpisah di bagian 9.

Kami memulai pengembalian dana yang disetujui dalam 2 hari kerja setelah memastikan koin belum terpakai. Waktu hingga uang muncul di mutasi rekening tergantung pada toko dan bank Anda, biasanya 5–10 hari kerja; beberapa metode pembayaran memerlukan waktu lebih lama.

Jika toko mengharuskan Anda mengajukan permintaan sendiri — misalnya melalui “Laporkan Masalah” di situs Apple atau riwayat pesanan Google Play — kami akan memberi tahu tepatnya di mana harus mengeklik. Anda juga dapat menghubungi toko sendiri kapan saja; jika toko menyetujui pengembalian dana, koin yang tercakup akan dihapus dari dompet Anda.

Pengembalian dana biasanya dikembalikan dalam mata uang yang sama dan sebesar jumlah yang ditagihkan, termasuk pajak. Selisih kurs yang dikenakan bank Anda di luar kendali Sigo.

## 9. Pengembalian dana pembayaran web via bank dan lembaga pembayaran

Jika Anda membayar koin di situs web kami melalui bank atau lembaga pembayaran, pengembalian dana Anda dikirim kembali melalui jalur pembayaran yang sama. Setelah kami memastikan bahwa koin dari pembelian tersebut belum digunakan dan menyetujui permintaan, kami memulai pengembalian dana ke kartu, rekening bank, atau dompet digital asli yang digunakan untuk pembelian. Kami tidak pernah mengirim pengembalian dana ke kartu, IBAN, atau dompet digital lain, atau ke rekening orang lain.

Kami memulai pengembalian dana web yang disetujui dalam 2 hari kerja setelah memastikan koin belum digunakan. Seberapa cepat dana sampai kepada Anda bergantung pada bank Anda dan lembaga pembayaran yang terlibat: pengembalian ke kartu biasanya 5–10 hari kerja, dan transfer bank bisa sampai 14 hari kerja, terutama jika pembayaran melalui bank perantara. Bank Anda dapat menampilkan pengembalian sebagai pending sebelum dana masuk ke saldo tersedia Anda.

Jika kartu, rekening bank, atau dompet digital yang digunakan untuk pembayaran asli telah ditutup, kedaluwarsa, atau tidak dapat menerima pengembalian dana, hubungi dukungan. Setelah kami memverifikasi identitas dan pembayaran Anda, kami akan menyepakati cara aman untuk mengembalikan dana, biasanya melalui transfer ke rekening bank atas nama Anda sendiri.

Sigo tidak mengenakan biaya untuk pengembalian dana pembelian yang disetujui. Biaya dari bank, penerbit kartu, jaringan kartu, atau lembaga pembayaran Anda sendiri — misalnya biaya konversi mata uang atau biaya transfer — ditetapkan dan disimpan oleh mereka dan tidak dapat dikembalikan oleh Sigo. Pengembalian dana diberikan sebesar jumlah yang ditagih, termasuk pajak, dalam mata uang yang sama dengan pembayaran asli.

## 10. Chargeback dan sengketa bank

Chargeback adalah permintaan yang Anda ajukan kepada penerbit kartu atau bank Anda untuk membalikkan pembayaran kartu atau bank. Jika Anda tidak mengenali tagihan di rekening koran Anda dari sigochat.com atau dari penyedia pembayaran yang tampil saat checkout, hubungi support@litxtech.com terlebih dahulu: sebagian besar masalah pembayaran, termasuk tagihan ganda atau gagal, lebih cepat kami selesaikan.

Untuk pembayaran web, kami bekerja sama dengan bank atau lembaga pembayaran yang memproses pembayaran dan dengan jaringan kartu terkait, serta memberikan catatan pesanan dan pengiriman yang diperlukan untuk meninjau sengketa. Selama chargeback atau investigasi bank terbuka, kami dapat menahan sementara koin yang disengketakan atau membatasi saldo terkait, dan dapat membagikan data transaksi kepada bank, lembaga pembayaran, dan jaringan kartu sejauh diperlukan untuk menjawab sengketa.

Jika chargeback diputuskan menguntungkan Anda untuk pembelian yang koinnya sudah digunakan, koin yang tersisa dari pembelian itu dihapus, dan nilai yang sudah diberikan kepada pengguna lain melalui hadiah atau panggilan dapat ditagihkan dari saldo atau akun Anda sesuai hukum yang berlaku. Mengajukan chargeback alih-alih menghubungi kami tidak menghapus hak Anda, dan kebijakan ini tidak membatasi hak hukum apa pun yang Anda miliki.

## 11. Hak hukum Anda

Tidak ada dalam kebijakan ini yang membatasi atau menghapus hak apa pun yang Anda miliki berdasarkan hukum perlindungan konsumen yang wajib di negara tempat Anda tinggal. Aturan 24 jam adalah komitmen tambahan yang bersifat sukarela dari Sigo; aturan ini tidak menggantikan atau mengurangi hak hukum Anda.

Jika hukum yang wajib memberi Anda hak untuk membatalkan pembelian digital, hak itu tetap tersedia sesuai syarat dan tenggat yang ditetapkan hukum tersebut. Jika kebijakan ini lebih menguntungkan daripada hukum — misalnya dengan memberi 24 jam untuk koin yang belum terpakai — kebijakan inilah yang berlaku. Jika hukum lebih menguntungkan daripada kebijakan ini, hukum yang berlaku.

Hak-hak ini berlaku sama baik Anda membeli koin di dalam aplikasi maupun di situs web kami melalui bank atau lembaga pembayaran berlisensi.

## 12. Pembelian gagal, ganda, atau tanpa izin

Jika Anda telah membayar tetapi koin tidak pernah datang, paket yang sama ditagih dua kali, atau Anda tidak mengenali sebuah pembelian, segera hubungi dukungan di support@litxtech.com. Kami akan memeriksa transaksi dengan toko atau, untuk pembayaran web, dengan bank atau lembaga pembayaran yang memprosesnya dan, jika pembelian tidak terkirim, memulihkan atau mengembalikan koin.

Jika Anda menduga orang lain menggunakan akun atau metode pembayaran Anda tanpa izin, ganti kata sandi, keluar dari semua perangkat, dan hubungi kami. Jika koin belum terpakai, kami biasanya dapat membantu dengan mengembalikan dana dan mengamankan akun.

Jika kartu atau rekening bank Anda ditagih dan Anda mengajukan chargeback alih-alih menghubungi kami terlebih dahulu, kami akan bekerja sama dengan toko, bank atau lembaga pembayaran, dan jaringan kartu terkait. Perhatikan bahwa jika sebuah akun telah menggunakan koin yang kemudian di-chargeback, Sigo dapat menangguhkan akun dan menagihkan nilai hadiah atau panggilan yang sudah diberikan kepada pengguna lain, sejauh diizinkan hukum.

## 13. Langganan VIP dan produk lain

VIP adalah langganan berulang, bukan paket koin. Pembelian di dalam aplikasi ditagih dan diperpanjang oleh App Store atau Google Play, dan langganan dibatalkan melalui toko yang sama — tidak pernah dengan menghapus aplikasi atau akun Anda.

Permintaan pengembalian dana untuk langganan VIP diatur oleh aturan toko dan hukum perlindungan konsumen yang berlaku, dan halaman VIP kami menjelaskan cara membatalkan, mengelola, dan memulihkan pembelian. Kebijakan Pembatalan & Pengembalian Dana ini hanya berlaku untuk koin dan tidak mengubah hak Anda terkait langganan.

## 14. Penghapusan akun

Menghapus akun Sigo Anda akan menghapus dompet, koin, dan riwayat pembelian secara permanen. Koin yang belum terpakai tidak dapat dikembalikan setelah akun dihapus, karena saldonya sudah tidak ada untuk diverifikasi.

Jika Anda ingin pengembalian dana untuk koin yang belum terpakai, ajukan sebelum menghapus akun Anda, selagi koin masih berada di dompet.

Jika Anda melakukan pembelian web melalui bank atau lembaga pembayaran, kami menyimpan catatan transaksi yang diperlukan untuk akuntansi, pajak, dan sengketa bahkan setelah akun Anda dihapus, sebagaimana dijelaskan dalam Kebijakan Privasi kami.

## 15. Verifikasi identitas dan catatan

Untuk melindungi pelanggan dari penipuan, dukungan dapat meminta Anda mengonfirmasi bahwa Anda pemilik akun Sigo dan metode pembayaran yang digunakan dalam pembelian — misalnya dengan menulis dari alamat email yang tertaut ke akun Anda, memberikan nomor pesanan atau salinan bukti pembelian/rekening koran yang disamarkan, atau menjawab pertanyaan keamanan. Kami tidak pernah meminta nomor kartu lengkap, PIN kartu, kata sandi, kode sekali pakai, atau kredensial internet banking Anda, dan Anda tidak boleh mengirimkannya kepada siapa pun.

Sigo menyimpan catatan pembelian, penggunaan, pengembalian dana, referensi bank dan lembaga pembayaran, serta korespondensi sengketa selama diperlukan untuk menangani pengembalian dana, chargeback, dan kewajiban hukum, pajak, atau akuntansi. Data pribadi diproses sebagaimana dijelaskan dalam Kebijakan Privasi kami.

## 16. Penipuan, penyalahgunaan, dan perubahan kebijakan ini

Sigo dapat menolak pengembalian dana dan, bila perlu, menangguhkan atau menutup akun jika Sigo secara wajar meyakini permintaan tersebut curang atau menyalahgunakan — misalnya permintaan pengembalian berulang untuk pembelian yang sama, bukti pembelian palsu, penyalahgunaan chargeback, penyalahgunaan transfer bank atau rekening lembaga pembayaran, penjualan kembali koin, penggunaan metode pembayaran curian, atau pembelian oleh atau untuk anak di bawah umur.

Kami dapat memperbarui kebijakan ini untuk mencerminkan perubahan pada aplikasi, toko, checkout web, lembaga pembayaran, atau hukum. Tanggal “Diperbarui” di bagian atas halaman menunjukkan revisi terbaru, dan versi yang berlaku saat Anda membeli adalah versi yang berlaku untuk pembelian tersebut. Perubahan material diumumkan di aplikasi atau melalui email sebelum berlaku.

Kebijakan ini diatur oleh hukum Inggris dan Wales, tanpa memengaruhi perlindungan wajib yang berlaku bagi Anda di tempat tinggal Anda.

Pertanyaan tentang pembelian atau kebijakan ini dapat dikirim ke support@litxtech.com. Sigo diterbitkan oleh LITXTECH LTD, nomor perusahaan 16745093, terdaftar di Inggris dan Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Inggris Raya.

## Empat langkah meminta pengembalian dana

1. **Hubungi kami dari email terdaftar Anda** — Tulis ke support@litxtech.com dari alamat email yang tertaut ke akun Sigo Anda, atau buka Pengaturan → Bantuan di aplikasi. Untuk pembelian web Anda juga dapat membalas email konfirmasi pembayaran yang Anda terima. Permintaan dari alamat yang tidak terkait tidak dapat diverifikasi.
2. **Kirim bukti pembelian atau detail pesanan** — Sertakan bukti pembelian atau nomor pesanan yang Anda terima dari App Store atau Google Play atau, untuk pembayaran web, nomor pesanan dan konfirmasi pembayaran dari bank atau lembaga pembayaran, bersama tanggal pembelian, paket atau jumlah, serta Apple ID, akun Google, alamat email, atau referensi pembayaran yang digunakan.
3. **Jangan gunakan koin sampai kami membalas** — Biarkan koin tidak tersentuh selama permintaan terbuka. Jika ada koin dari pembelian digunakan sebelum peninjauan selesai, pembelian menjadi tidak dapat dikembalikan.
4. **Terima keputusan dan pengembalian dana** — Kami membalas dalam 2 hari kerja. Jika disetujui, kami memulai pengembalian dana melalui toko yang sama atau, untuk pembayaran web, mengirimkannya kembali melalui bank atau lembaga pembayaran yang sama ke kartu, rekening bank, atau dompet digital yang Anda gunakan untuk membayar. Dana kembali ke metode pembayaran asli Anda, biasanya dalam 5–10 hari kerja untuk toko dan kartu serta hingga 14 hari kerja untuk transfer bank, tergantung bank Anda.

> **Pelanggan UE dan Inggris.** Jika Anda konsumen di Uni Eropa atau Inggris Raya, Anda biasanya memiliki 14 hari untuk membatalkan pembelian konten digital, kecuali penyediaan dimulai dengan persetujuan tegas Anda sebelumnya dan pengakuan bahwa hak pembatalan Anda hilang. Aturan 24 jam kami untuk koin yang belum digunakan berlaku di samping hak-hak tersebut dan tidak pernah menghapusnya, baik untuk pembelian toko aplikasi maupun pembayaran web melalui bank atau lembaga pembayaran.

## Ada pertanyaan tentang pengembalian dana?

Tim dukungan kami membaca setiap pesan dan membalas dalam 2 hari kerja. Tulis kepada kami dari email yang tertaut ke akun Anda: support@litxtech.com

### Dapatkah saya mendapat pengembalian dana untuk koin yang sudah saya kirim sebagai hadiah?

Tidak. Hadiah terpakai saat dikirim, dan penerimanya akan dirugikan jika ditarik kembali. Pembelian yang sudah ada koin terpakai — untuk hadiah, panggilan, atau fitur lain — tidak dapat dikembalikan.

### Berapa lama saya bisa meminta pengembalian dana?

Koin yang dibeli dan belum terpakai dapat dikembalikan dalam 24 jam sejak tanggal pembelian. Setelah 24 jam, pembelian tidak dapat lagi dibatalkan atau dikembalikan berdasarkan kebijakan ini, tetapi koin tetap di dompet Anda dan tetap dapat digunakan.

### Bagaimana cara meminta pengembalian dana untuk koin yang belum terpakai?

Kirim email ke support@litxtech.com dari alamat terdaftar Anda dengan melampirkan bukti pembelian atau nomor pesanan dari App Store atau Google Play atau, untuk pembayaran web, nomor pesanan dan konfirmasi pembayaran dari bank atau lembaga pembayaran Anda, tanggal pembelian, dan nama paket. Jangan gunakan koin sampai kami membalas, biasanya dalam 2 hari kerja.

### Apa yang terjadi pada koin bonus jika saya mendapat pengembalian dana?

Koin bonus, promosi, dan cashback tidak dikembalikan secara tunai. Saat pembelian dikembalikan, koin bonus yang dikreditkan untuknya dihapus dari dompet Anda; jika sudah terpakai, nilainya dapat diperhitungkan terhadap pengembalian dana.

### Berapa lama pengembalian dana diproses?

Kami memulai pengembalian dana yang disetujui dalam 2 hari kerja. Untuk pembelian toko aplikasi, dana kembali melalui App Store atau Google Play, biasanya dalam 5–10 hari kerja. Untuk pembayaran web, kami mengirim pengembalian dana melalui bank atau lembaga pembayaran yang sama: kartu biasanya 5–10 hari kerja dan transfer bank hingga 14 hari kerja, tergantung bank Anda.

### Koin saya masih di dompet setelah 24 jam. Apakah akan hilang?

Tidak. Koin yang dibeli dan belum terpakai tetap di dompet Anda selama akun aktif dan nilainya tetap penuh. Koin tersebut hanya tidak lagi dapat ditukar dengan pengembalian dana tunai berdasarkan kebijakan ini.

### Bisakah saya membeli koin di situs web sigochat.com dengan kartu atau transfer bank?

Bisa. Jika checkout web tersedia di sigochat.com, Anda dapat membayar dengan kartu, transfer bank, atau metode lain yang ditampilkan saat checkout. Pembayaran ditagih oleh bank atau lembaga pembayaran berlisensi yang memprosesnya untuk Sigo, dan koin dikreditkan ke dompet Sigo Anda setelah pembayaran dikonfirmasi.

### Bagaimana pengembalian dana web via bank bekerja?

Jika Anda membayar di situs web kami dan koin belum digunakan, kami mengirim pengembalian dana melalui bank atau lembaga pembayaran yang sama ke kartu, rekening bank, atau dompet digital asli. Kami tidak pernah mengembalikan dana ke kartu, IBAN, atau orang lain. Pengembalian dana web yang disetujui dimulai dalam 2 hari kerja.

### Berapa lama pengembalian dana ke bank atau kartu?

Pengembalian dana ke kartu biasanya tiba dalam 5–10 hari kerja, dan transfer bank bisa memakan hingga 14 hari kerja tergantung bank Anda dan bank perantara. Bank Anda dapat menampilkan pengembalian sebagai pending sebelum dana dikreditkan.

### Bisakah kalian mengembalikan pembayaran web saya ke IBAN atau kartu lain?

Tidak. Pengembalian dana selalu kembali ke metode pembayaran asli. Jika kartu atau rekening tersebut sudah ditutup, hubungi dukungan; setelah kami memverifikasi identitas dan pembayaran Anda, kami akan menyepakati cara aman untuk mengembalikan dana, biasanya melalui transfer ke rekening bank atas nama Anda sendiri.$rp_id$),
  ('th', 'นโยบายการยกเลิกและคืนเงิน', $rp_th$นโยบายการยกเลิกและคืนเงินนี้อธิบายว่าเมื่อใดการซื้อเหรียญ Sigo สามารถยกเลิกและขอคืนเงินได้ กฎ 24 ชั่วโมงสำหรับเหรียญที่คุณยังไม่ได้ใช้ทำงานอย่างไร เหตุใดการซื้อที่มีเหรียญใดถูกใช้ไปแล้ว — เช่น ส่งของขวัญเสมือนให้ผู้ใช้อื่น โทร หรือใช้ฟีเจอร์อื่นในแอป — จึงขอคืนเงินไม่ได้ และการคืนเงินสำหรับเหรียญที่ซื้อในแอปผ่าน App Store หรือ Google Play รวมถึงเหรียญที่ซื้อบนเว็บไซต์ของเราผ่านธนาคารหรือสถาบันการชำระเงินที่ได้รับอนุญาตเป็นอย่างไร ควรอ่านควบคู่กับข้อกำหนดการให้บริการของเรา

**ฉบับย่อ**

- เหรียญที่ซื้อและยังคงเดิมอยู่ในกระเป๋าเงินของคุณสามารถยกเลิกและขอคืนเงินได้ภายใน 24 ชั่วโมงนับจากวันที่ซื้อ
- เมื่อเหรียญใดเหรียญหนึ่งจากการซื้อถูกใช้ไป — ของขวัญเสมือนให้ผู้ใช้อื่น การโทรด้วยเสียงหรือวิดีโอ กรอบ รูปภาพที่ปลดล็อก หรือฟีเจอร์อื่น — การซื้อนั้นจะขอคืนเงินไม่ได้อีกต่อไป
- การคืนเงินจะไม่ถูกเรียกคืนจากผู้ที่ได้รับของขวัญหรือผู้ใช้ที่ได้รับรายได้จากการโทร นี่คือเหตุผลที่เหรียญที่ใช้แล้วเป็นที่สิ้นสุด
- หากคุณไม่ขอคืนเงิน เหรียญที่ซื้อและยังไม่ใช้จะยังคงอยู่ในกระเป๋าเงิน Sigo ของคุณและพร้อมให้คุณใช้ได้ตามปกติ
- เหรียญโปรโมชัน โบนัส และแคชแบ็กไม่มีมูลค่าเป็นเงินสดและจะไม่จ่ายเป็นเงินสดเสมอ
- การคืนเงินจะกลับไปยังช่องทางชำระเงินเดิมเสมอ — ผ่าน App Store หรือ Google Play หรือผ่านธนาคารหรือสถาบันการชำระเงินที่ประมวลผลการชำระเงินบนเว็บของคุณ — ไม่ใช่บัตร บัญชีธนาคาร หรือบุคคลอื่น

## 1. ขอบเขตนโยบายนี้

นโยบายนี้ใช้กับเหรียญเสมือนที่ซื้อภายในแอป Sigo สำหรับ iOS (App Store) และ Android (Google Play) และเหรียญที่ซื้อบนเว็บไซต์ sigochat.com ซึ่งธนาคารหรือสถาบันการชำระเงินที่ได้รับอนุญาตเป็นผู้เก็บเงิน รวมถึงเหรียญโปรโมชันหรือโบนัสที่ให้มาพร้อมการซื้อนั้น ไม่ครอบคลุมการสมัครสมาชิก VIP หรือผลิตภัณฑ์ในสโตร์อื่น ๆ ซึ่งกล่าวถึงแยกต่างหากในข้อ 13

ในนโยบายนี้ “เหรียญที่ซื้อ” หมายถึงเหรียญที่คุณจ่ายเงินซื้อ “เหรียญโบนัส” หมายถึงเหรียญที่ Sigo เพิ่มให้ในฐานะโปรโมชัน โบนัสแพ็กเกจ หรือเงินคืน “เหรียญที่ใช้ไป” หมายถึงเหรียญที่ถูกหักออกจากกระเป๋าเงินของคุณสำหรับฟีเจอร์ ของขวัญ การโทร หรือรายการอื่น Sigo Coin เป็นเครดิตเสมือนแบบชำระล่วงหน้าที่ไม่มีมูลค่าเป็นเงิน: ไม่สามารถโอนให้ผู้อื่นและไม่สามารถแลกเป็นเงินสดได้

## 2. วิธีชำระเงิน: สโตร์แอปและการชำระเงินผ่านธนาคารบนเว็บ

คุณซื้อเหรียญ Sigo ได้สองช่องทาง ภายในแอป Sigo การซื้อจะถูกประมวลผลโดย App Store (iOS) หรือ Google Play (Android) บนเว็บไซต์ sigochat.com การซื้อเหรียญยังชำระผ่านบัตร โอนเงินผ่านธนาคาร หรือวิธีอื่นที่แสดงตอนชำระเงิน โดยธนาคารหรือสถาบันการชำระเงินที่ได้รับอนุญาตเป็นผู้เก็บเงินให้ Sigo

เมื่อคุณชำระเงินบนเว็บไซต์ของเรา การชำระเงินจะดำเนินการโดยธนาคารหรือสถาบันการชำระเงินที่ได้รับอนุญาต (เช่น ผู้ให้บริการชำระเงิน กระเป๋าเงินอิเล็กทรอนิกส์ หรือผู้ให้บริการช่องทางชำระเงินในประเทศ) ซึ่งทำหน้าที่ในนามของ Sigo ชื่อของธนาคารหรือสถาบันการชำระเงินนั้นอาจปรากฏบนใบแจ้งยอดบัตรหรือstatement ของคุณคู่กับคำสั่งซื้อ Sigo บทบาทของพวกเขาจำกัดเพียงการเก็บเงินและคืนเงินให้คุณเมื่อจำเป็น เหรียญจะถูกเพิ่มเข้ากระเป๋าเงิน Sigo ของคุณและอยู่ภายใต้นโยบายนี้

**ขึ้นอยู่กับประเทศของคุณ การชำระเงินบนเว็บที่ sigochat.com อาจรวมถึง:**

- การชำระด้วยบัตรเครดิตและเดบิต (Visa, Mastercard และเครือข่ายบัตรในประเทศ);
- การโอนผ่านธนาคารและการโอนผ่านธนาคารทันทีที่เสนอตอนชำระเงิน;
- การชำระผ่านสถาบันการชำระเงินที่ได้รับอนุญาต กระเป๋าเงินอิเล็กทรอนิกส์ และช่องทางชำระเงินท้องถิ่น;
- วิธีอื่นใดที่แสดงว่าพร้อมใช้งานในหน้าชำระเงินบนเว็บไซต์ของเรา

## 3. กฎ 24 ชั่วโมงสำหรับเหรียญที่ยังไม่ได้ใช้

หากคุณซื้อเหรียญและไม่มีเหรียญใดจากการซื้อนั้นถูกใช้เลย คุณสามารถยกเลิกการซื้อและขอคืนเงินได้ภายใน 24 ชั่วโมงนับจากวันที่ซื้อ โดยนับจากวินาทีที่ App Store หรือ Google Play — หรือในกรณีชำระบนเว็บ ธนาคารหรือสถาบันการชำระเงิน — ยืนยันการชำระเงินเข้าบัญชีของคุณ

กฎนี้ตั้งใจให้เรียบง่าย: เหรียญต้องยังอยู่ในกระเป๋าเงินของคุณครบถ้วนและยังไม่ถูกแตะต้อง เมื่อเป็นไปตามเงื่อนไขในนโยบายนี้ เราจะเริ่มการคืนเงินไปยังวิธีการชำระเงินเดิม การซื้อจะถูกยกเลิก และเหรียญที่อยู่ในขอบเขตการคืนเงินจะถูกลบออกจากกระเป๋าเงินของคุณพร้อมกับเหรียญโบนัสที่เครดิตจากการซื้อนั้น

เมื่อพ้นช่วง 24 ชั่วโมง เหรียญที่ซื้อจะไม่สามารถยกเลิกและขอคืนเงินตามนโยบายนี้ได้อีกต่อไป แต่เหรียญจะไม่หายไป: ยังคงอยู่ในกระเป๋าเงินของคุณตราบใดที่บัญชีของคุณยังใช้งานได้

## 4. เมื่อใดการซื้อจึงขอคืนเงินไม่ได้

เมื่อยอดเหรียญของคุณถูกใช้ไปบางส่วน การซื้อจะเป็นที่สิ้นสุดและขอคืนเงินไม่ได้ ไม่ว่าจะซื้อเหรียญเมื่อไม่กี่นาทีหรือไม่กี่สัปดาห์ก่อน ไม่ว่าจะใช้หนึ่งเหรียญหรือทั้งแพ็กเกจ และไม่ว่าจะซื้อในแอปหรือบนเว็บไซต์ของเรา

เหตุผลไม่ใช่เรื่องทางเทคนิค แต่เป็นเพราะเหรียญที่ใช้ไปได้มอบคุณค่าให้ผู้อื่นแล้ว เมื่อคุณส่งของขวัญเสมือน ผู้รับจะเห็นของขวัญจริงจากคุณ มูลค่าที่เครดิตให้ผู้รับ หรือให้ครีเอเตอร์ระหว่างการโทร ก็เป็นของจริงสำหรับพวกเขาเช่นกัน หาก Sigo ยกเลิกการซื้อภายหลัง บุคคลที่สามที่ไม่ได้ทำผิด — ผู้รับของขวัญหรือผู้ใช้ที่มีรายได้จากการโทรนั้น — จะได้รับความเสียหายหรือถูกลงโทษอย่างไม่เป็นธรรมจากการตัดสินใจที่พวกเขาไม่มีส่วนเกี่ยวข้อง ดังนั้นกฎจึงเข้มงวด: อย่าใช้เหรียญใด ๆ จากการซื้อหากคุณอาจต้องการขอคืนเงิน

**การใช้จ่ายที่ทำให้การซื้อขอคืนเงินไม่ได้ ได้แก่:**

- ของขวัญเสมือนที่ส่งให้ผู้ใช้อื่นในแชต ระหว่างการโทร หรือบนโพสต์
- การโทรด้วยเสียงและวิดีโอ ซึ่งเหรียญจะถูกคิดต่อนาทีที่เชื่อมต่ออยู่
- กรอบอวตาร ปลดล็อกภาพส่วนตัว บูสต์โปรไฟล์ และรายการอื่นที่มีราคาเป็นเหรียญ
- ฟีเจอร์ รางวัล หรือส่วนเสริมอื่นใดที่หักเหรียญออกจากกระเป๋าเงินของคุณ

## 5. หากคุณไม่ขอคืนเงิน

การขอคืนเงินเป็นทางเลือก หากคุณไม่ขอ ยอดเงินของคุณจะไม่เปลี่ยนแปลง: เหรียญที่ซื้อและยังไม่ได้ใช้จะยังอยู่ในกระเป๋าเงิน Sigo ของคุณ มูลค่ายังเต็มจำนวน และใช้ได้ทุกเมื่อสำหรับฟีเจอร์ที่ครอบคลุม

เหรียญที่ซื้อจะไม่หมดอายุตราบใดที่บัญชีของคุณอยู่ในสภาพปกติ เหรียญโบนัสอาจหมดอายุหรือถูกเรียกคืนตามเงื่อนไขโปรโมชัน จึงควรใช้ภายในระยะเวลาที่ระบุไว้ขณะเครดิต

คุณสามารถตรวจสอบยอดคงเหลือและประวัติการซื้อ การใช้จ่าย ของขวัญ และการคืนเงินได้ในส่วนกระเป๋าเงินของแอป หากไม่แน่ใจว่าเหลือเหรียญจากการซื้อใดเท่าใด โปรดติดต่อฝ่ายสนับสนุนก่อนใช้เหรียญใด ๆ

คุณสามารถตรวจสอบยอดคงเหลือและประวัติการซื้อ การใช้ ของขวัญ และการคืนเงินได้ในส่วนกระเป๋าเงินของแอป หากคุณไม่แน่ใจว่าการซื้อใดเหลือเหรียญเท่าไร โปรดติดต่อฝ่ายสนับสนุนก่อนใช้เหรียญใด ๆ

## 6. เหรียญโบนัส โปรโมชัน และเงินคืน

เหรียญโปรโมชัน โบนัสแพ็กเกจ และเงินคืนเป็นของขวัญจาก Sigo ไม่ใช่การซื้อ เหรียญเหล่านี้ไม่มีมูลค่าเป็นเงิน ไม่มีการคืนเป็นเงินสด และไม่ถูกโอนไปยังบัญชีอื่น

เมื่อการซื้อที่ให้เหรียญโบนัสถูกคืนเงิน เหรียญโบนัสที่เครดิตจากการซื้อนั้นจะถูกลบออกพร้อมกับเหรียญที่ถูกคืน หากเหรียญโบนัสบางส่วนถูกใช้ไปแล้ว Sigo อาจหักมูลค่าส่วนนั้นจากจำนวนที่คืนได้ หรือปฏิเสธการคืนเงินหากเงื่อนไขโปรโมชันกำหนดไว้ โดยอยู่ภายในขอบเขตของกฎหมายที่ใช้บังคับเสมอ

โบนัสอาจถูกเรียกคืนได้เช่นกัน หากการชำระเงินถูกย้อนกลับ มีการยื่น chargeback ธนาคารหรือสถาบันการชำระเงินเรียกโอนคืน หรือมีการใช้โปรโมชันในทางที่ผิด

## 7. วิธีขอยกเลิกหรือขอคืนเงิน

การคืนเงินดูแลโดยทีมสนับสนุนขนาดเล็ก และทุกคำขอจะได้รับการตรวจสอบโดยเจ้าหน้าที่ โปรดปฏิบัติตามขั้นตอนต่อไปนี้เพื่อให้คำขอของคุณได้รับการดำเนินการโดยไม่ล่าช้า

สำหรับการซื้อบนเว็บที่ชำระผ่านธนาคารหรือสถาบันการชำระเงิน ให้ระบุเลขที่คำสั่งซื้อ จำนวนเงิน วันที่ และเลขอ้างอิงการชำระเงินที่ปรากฏใน statement หรือข้อความยืนยัน แทนใบเสร็จจากสโตร์ ห้ามส่งเลขบัตรเต็ม รหัส PIN หรือรหัสผ่านอินเทอร์เน็ตแบงก์กิ้งของคุณให้เราเด็ดขาด

## 8. การซื้อผ่านสโตร์แอป: การประมวลผลและระยะเวลา

การซื้อเหรียญภายในแอป Sigo ดำเนินการโดย Apple หรือ Google ไม่ใช่โดย Sigo โดยตรง ดังนั้นการคืนเงินสำหรับการซื้อเหล่านั้นจึงกลับผ่านสโตร์ที่ประมวลผลการชำระเงินด้วย: Apple สำหรับการซื้อ iOS และ Google สำหรับการซื้อ Android Sigo ไม่สามารถส่งการคืนเงินจากสโตร์ไปยังบัตร บัญชีธนาคาร หรือกระเป๋าเงินอื่นได้ การซื้อที่ชำระบนเว็บไซต์ของเราผ่านธนาคารหรือสถาบันการชำระเงินกล่าวถึงแยกในข้อ 9

เราจะเริ่มการคืนเงินที่ได้รับอนุมัติภายใน 2 วันทำการหลังจากยืนยันว่าเหรียญยังไม่ได้ถูกใช้ ระยะเวลาที่เงินจะปรากฏในรายการเดินบัญชีขึ้นอยู่กับสโตร์และธนาคารของคุณ โดยทั่วไปใช้เวลา 5–10 วันทำการ และบางวิธีการชำระเงินอาจใช้เวลานานกว่านั้น

หากสโตร์กำหนดให้คุณยื่นคำขอเอง — เช่น ผ่าน “รายงานปัญหา” บนเว็บไซต์ Apple หรือประวัติคำสั่งซื้อของ Google Play — เราจะบอกคุณอย่างชัดเจนว่าต้องคลิกที่ใด คุณยังสามารถติดต่อสโตร์ด้วยตนเองได้ทุกเมื่อ หากสโตร์อนุมัติการคืนเงิน เหรียญที่อยู่ในขอบเขตจะถูกลบออกจากกระเป๋าเงินของคุณ

โดยปกติการคืนเงินจะคืนเป็นสกุลเงินเดิมและจำนวนที่ถูกเรียกเก็บรวมภาษีแล้ว ความแตกต่างของอัตราแลกเปลี่ยนที่ธนาคารของคุณเรียกเก็บอยู่นอกเหนือการควบคุมของ Sigo

## 9. การคืนเงินการชำระบนเว็บผ่านธนาคารและสถาบันการชำระเงิน

หากคุณชำระค่าหรียญบนเว็บไซต์ของเราผ่านธนาคารหรือสถาบันการชำระเงิน การคืนเงินจะถูกส่งกลับผ่านเส้นทางการชำระเงินเดียวกัน เมื่อเรายืนยันว่าเหรียญจากการซื้อนั้นยังไม่ถูกใช้และอนุมัติคำขอ เราจะเริ่มการคืนเงินไปยังบัตร บัญชีธนาคาร หรือกระเป๋าเงินอิเล็กทรอนิกส์เดิมที่ใช้ซื้อ เราจะไม่ส่งการคืนเงินไปยังบัตร IBAN หรือกระเป๋าเงินอิเล็กทรอนิกส์อื่น หรือไปยังบัญชีของผู้อื่นเด็ดขาด

เราเริ่มการคืนเงินบนเว็บที่ได้รับอนุมัติภายใน 2 วันทำการหลังยืนยันว่าเหรียญยังไม่ถูกใช้ ระยะเวลาที่เงินจะถึงคุณขึ้นอยู่กับธนาคารและสถาบันการชำระเงินที่เกี่ยวข้อง: การคืนเงินเข้าบัตรมักใช้ 5–10 วันทำการ และการโอนผ่านธนาคารใช้ได้ถึง 14 วันทำการ โดยเฉพาะหากการชำระเงินผ่านธนาคารตัวกลาง ธนาคารของคุณอาจแสดงรายการคืนเงินเป็นสถานะรอดำเนินการก่อนที่เงินจะเข้าสู่ยอดคงเหลือที่ใช้ได้

หากบัตร บัญชีธนาคาร หรือกระเป๋าเงินอิเล็กทรอนิกส์ที่ใช้ชำระเงินเดิมถูกปิด หมดอายุ หรือไม่สามารถรับการคืนเงินได้อีก โปรดติดต่อฝ่ายสนับสนุน เมื่อเรายืนยันตัวตนและการชำระเงินของคุณแล้ว เราจะตกลงวิธีที่ปลอดภัยในการคืนเงินให้คุณ ซึ่งโดยปกติเป็นการโอนเข้าบัญชีธนาคารในชื่อของคุณเอง

Sigo ไม่เรียกเก็บค่าธรรมเนียมในการคืนเงินสำหรับการซื้อที่ได้รับอนุมัติ ค่าธรรมเนียมที่ธนาคาร ผู้ออกบัตร เครือข่ายบัตร หรือสถาบันการชำระเงินของคุณเรียกเก็บเอง — เช่น ค่าแปลงสกุลเงินหรือค่าธรรมเนียมการโอน — เป็นผู้กำหนดและเก็บไว้เอง และ Sigo ไม่ได้คืนให้ การคืนเงินจะจ่ายตามจำนวนที่เรียกเก็บรวมภาษี ในสกุลเงินเดียวกับการชำระเงินเดิม

## 10. Chargeback และข้อพิพาทกับธนาคาร

Chargeback คือคำขอที่คุณยื่นต่อผู้ออกบัตรหรือธนาคารเพื่อย้อนรายการชำระเงินผ่านบัตรหรือธนาคาร หากคุณไม่รู้จักรายการเรียกเก็บใน statement ที่มาจาก sigochat.com หรือผู้ให้บริการชำระเงินที่แสดงตอนชำระเงิน โปรดติดต่อ support@litxtech.com ก่อน: ปัญหาการชำระเงินส่วนใหญ่ รวมถึงการเรียกเก็บซ้ำหรือล้มเหลว เราช่วยแก้ไขได้เร็วกว่า

สำหรับการชำระเงินบนเว็บ เราให้ความร่วมมือกับธนาคารหรือสถาบันการชำระเงินที่ประมวลผลการชำระเงินและเครือข่ายบัตรที่เกี่ยวข้อง และให้บันทึกคำสั่งซื้อและการส่งมอบที่จำเป็นในการตรวจสอบข้อพิพาท ระหว่างที่ chargeback หรือการสอบสวนของธนาคารยังเปิดอยู่ เราอาจอายัดเหรียญที่ถูกโต้แย้งชั่วคราวหรือจำกัดยอดคงเหลือที่เกี่ยวข้อง และอาจแบ่งปันข้อมูลธุรกรรมกับธนาคาร สถาบันการชำระเงิน และเครือข่ายบัตรเท่าที่จำเป็นเพื่อชี้แจงข้อพิพาท

หากผลของ chargeback ตัดสินให้คุณได้เปรียบสำหรับการซื้อที่มีเหรียญถูกใช้ไปแล้ว เหรียญที่ยังไม่ใช้ของรายการนั้นจะถูกถอนออก และมูลค่าที่ส่งมอบให้ผู้ใช้อื่นไปแล้วผ่านของขวัญหรือการโทรอาจเรียกคืนจากยอดคงเหลือหรือบัญชีของคุณได้ตามที่กฎหมายอนุญาต การยื่น chargeback แทนการติดต่อเราจะไม่ทำให้สิทธิของคุณสิ้นไป และนโยบายนี้ไม่จำกัดสิทธิใด ๆ ตามกฎหมายที่คุณมี

## 11. สิทธิ์ตามกฎหมายของคุณ

ไม่มีข้อใดในนโยบายนี้ที่จำกัดหรือลบสิทธิ์ใด ๆ ที่คุณมีตามกฎหมายคุ้มครองผู้บริโภคภาคบังคับของประเทศที่คุณอาศัยอยู่ กฎ 24 ชั่วโมงคือคำมั่นเพิ่มเติมโดยสมัครใจของ Sigo และไม่แทนที่หรือลดทอนสิทธิ์ตามกฎหมายของคุณ

หากกฎหมายภาคบังคับให้สิทธิ์คุณในการยกเลิกการซื้อดิจิทัล สิทธิ์นั้นยังคงมีอยู่ตามเงื่อนไขและกำหนดเวลาที่กฎหมายนั้นกำหนด หากนโยบายนี้เอื้อประโยชน์กว่ากฎหมาย — เช่นให้เวลา 24 ชั่วโมงสำหรับเหรียญที่ยังไม่ได้ใช้ — นโยบายนี้จะใช้บังคับ หากกฎหมายเอื้อประโยชน์กว่านโยบายนี้ กฎหมายจะใช้บังคับ

สิทธิ์เหล่านี้ใช้เท่าเทียมกันไม่ว่าคุณจะซื้อเหรียญในแอปหรือบนเว็บไซต์ของเราผ่านธนาคารหรือสถาบันการชำระเงินที่ได้รับอนุญาต

## 12. การซื้อที่ล้มเหลว ซ้ำซ้อน หรือไม่ได้รับอนุญาต

หากคุณชำระเงินแล้วแต่เหรียญไม่เข้า แพ็กเกจเดียวกันถูกเรียกเก็บซ้ำสองครั้ง หรือคุณไม่รู้จักการซื้อใด โปรดติดต่อฝ่ายสนับสนุนทันทีที่ support@litxtech.com เราจะตรวจสอบธุรกรรมกับสโตร์ หรือสำหรับการชำระเงินบนเว็บ กับธนาคารหรือสถาบันการชำระเงินที่ประมวลผล และหากการซื้อไม่ถูกส่งมอบ เราจะคืนเหรียญหรือคืนเงินให้

หากคุณสงสัยว่ามีผู้อื่นใช้บัญชีหรือวิธีการชำระเงินของคุณโดยไม่ได้รับอนุญาต ให้เปลี่ยนรหัสผ่าน ออกจากระบบทุกอุปกรณ์ และติดต่อเรา หากเหรียญยังไม่ได้ถูกใช้ โดยปกติเราสามารถช่วยคืนเงินและรักษาความปลอดภัยบัญชีได้

หากบัตรหรือบัญชีธนาคารของคุณถูกเรียกเก็บเงินและคุณยื่น chargeback แทนการติดต่อเราก่อน เราจะให้ความร่วมมือกับสโตร์ ธนาคารหรือสถาบันการชำระเงิน และเครือข่ายบัตรที่เกี่ยวข้อง โปรดทราบว่าหากบัญชีได้ใช้เหรียญที่ต่อมาถูก chargeback Sigo อาจระงับบัญชีและเรียกคืนมูลค่าของขวัญหรือการโทรที่ส่งมอบให้ผู้ใช้อื่นไปแล้ว ตามที่กฎหมายอนุญาต

## 13. การสมัครสมาชิก VIP และผลิตภัณฑ์อื่น

VIP คือการสมัครสมาชิกแบบต่ออายุ ไม่ใช่แพ็กเกจเหรียญ การซื้อในแอปจะถูกเรียกเก็บเงินและต่ออายุโดย App Store หรือ Google Play และยกเลิกการสมัครผ่านสโตร์เดียวกัน — ไม่ใช่ด้วยการลบแอปหรือบัญชีของคุณ

คำขอคืนเงินสำหรับการสมัครสมาชิก VIP อยู่ภายใต้กฎของสโตร์และกฎหมายคุ้มครองผู้บริโภคที่ใช้บังคับ และหน้า VIP ของเราอธิบายวิธียกเลิก จัดการ และกู้คืนการซื้อ นโยบายการยกเลิกและคืนเงินนี้ใช้เฉพาะกับเหรียญเท่านั้น และไม่เปลี่ยนแปลงสิทธิ์ของคุณเกี่ยวกับการสมัครสมาชิก

## 14. การลบบัญชี

การลบบัญชี Sigo ของคุณจะลบกระเป๋าเงิน เหรียญ และประวัติการซื้ออย่างถาวร เหรียญที่ยังไม่ได้ใช้จะไม่สามารถขอคืนเงินได้หลังลบบัญชี เพราะยอดเงินที่ใช้ตรวจสอบไม่มีอยู่แล้ว

หากคุณต้องการขอคืนเงินสำหรับเหรียญที่ยังไม่ได้ใช้ โปรดยื่นคำขอก่อนลบบัญชี ขณะที่เหรียญยังอยู่ในกระเป๋าเงิน

หากคุณซื้อบนเว็บผ่านธนาคารหรือสถาบันการชำระเงิน เราเก็บบันทึกธุรกรรมที่จำเป็นสำหรับการบัญชี ภาษี และข้อพิพาทไว้แม้หลังจากลบบัญชีของคุณแล้ว ตามที่อธิบายในนโยบายความเป็นส่วนตัวของเรา

## 15. การยืนยันตัวตนและบันทึกข้อมูล

เพื่อปกป้องลูกค้าจากการฉ้อโกง ฝ่ายสนับสนุนอาจขอให้คุณยืนยันว่าคุณเป็นเจ้าของบัญชี Sigo และช่องทางชำระเงินที่ใช้ซื้อ — เช่น เขียนจากอีเมลที่ผูกกับบัญชีของคุณ แจ้งเลขที่คำสั่งซื้อหรือสำเนาใบเสร็จ/statement ที่ปิดข้อมูลบางส่วน หรือตอบคำถามความปลอดภัย เราไม่เคยขอเลขบัตรเต็ม รหัส PIN รหัสผ่าน รหัสใช้ครั้งเดียว หรือข้อมูลอินเทอร์เน็ตแบงก์กิ้งของคุณ และคุณไม่ควรส่งข้อมูลเหล่านี้ให้ผู้อื่น

Sigo เก็บบันทึกการซื้อ การใช้ การคืนเงิน ข้อมูลอ้างอิงธนาคารและสถาบันการชำระเงิน และการติดต่อเรื่องข้อพิพาท ไว้ตามระยะเวลาที่จำเป็นต่อการจัดการคืนเงิน chargeback และหน้าที่ตามกฎหมาย ภาษี หรือการบัญชี ข้อมูลส่วนบุคคลจะถูกประมวลผลตามที่อธิบายในนโยบายความเป็นส่วนตัวของเรา

## 16. การฉ้อโกง การใช้ในทางที่ผิด และการเปลี่ยนแปลงนโยบายนี้

Sigo อาจปฏิเสธการคืนเงิน และเมื่อเหมาะสม อาจระงับหรือปิดบัญชี หากมีเหตุอันควรเชื่อว่าคำขอเป็นการฉ้อโกงหรือใช้ในทางที่ผิด — เช่น ขอคืนเงินซ้ำสำหรับการซื้อเดียวกัน ใบเสร็จปลอม ใช้ chargeback ในทางที่ผิด ใช้การโอนผ่านธนาคารหรือบัญชีสถาบันการชำระเงินในทางที่ผิด ขายเหรียญต่อ ใช้ช่องทางชำระเงินที่ถูกขโมย หรือการซื้อที่ทำโดยหรือเพื่อผู้เยาว์

เราอาจปรับปรุงนโยบายนี้เพื่อสะท้อนการเปลี่ยนแปลงในแอป สโตร์ หน้าชำระเงินบนเว็บ สถาบันการชำระเงิน หรือกฎหมาย วันที่ “อัปเดต” ด้านบนของหน้านี้แสดงการแก้ไขล่าสุด และฉบับที่มีผลในขณะที่คุณซื้อคือฉบับที่ใช้กับการซื้อนั้น การเปลี่ยนแปลงที่สำคัญจะประกาศในแอปหรือทางอีเมลก่อนมีผลบังคับใช้

นโยบายนี้อยู่ภายใต้กฎหมายของอังกฤษและเวลส์ โดยไม่กระทบต่อการคุ้มครองภาคบังคับที่ใช้กับคุณ ณ ที่พำนักของคุณ

คำถามเกี่ยวกับการซื้อหรือนโยบายนี้สามารถส่งมาที่ support@litxtech.com Sigo เผยแพร่โดย LITXTECH LTD หมายเลขบริษัท 16745093 จดทะเบียนในอังกฤษและเวลส์ 71-75 Shelton Street, Covent Garden, London WC2H 9JQ สหราชอาณาจักร

## สี่ขั้นตอนในการขอคืนเงิน

1. **ติดต่อเราจากอีเมลที่ลงทะเบียนไว้** — เขียนถึง support@litxtech.com จากอีเมลที่ผูกกับบัญชี Sigo ของคุณ หรือเปิด การตั้งค่า → ช่วยเหลือ ในแอป สำหรับการซื้อบนเว็บ คุณยังตอบกลับอีเมลยืนยันการชำระเงินที่ได้รับได้ คำขอจากที่อยู่อีเมลที่ไม่เกี่ยวข้องจะไม่สามารถยืนยันได้
2. **ส่งใบเสร็จหรือรายละเอียดคำสั่งซื้อ** — แนบใบเสร็จหรือเลขที่คำสั่งซื้อที่ได้รับจาก App Store หรือ Google Play หรือสำหรับการชำระเงินบนเว็บ เลขที่คำสั่งซื้อและข้อความยืนยันการชำระเงินจากธนาคารหรือสถาบันการชำระเงิน พร้อมวันที่ซื้อ แพ็กเกจหรือจำนวนเงิน และ Apple ID บัญชี Google อีเมล หรือเลขอ้างอิงการชำระเงินที่ใช้
3. **อย่าใช้เหรียญจนกว่าเราจะตอบกลับ** — ปล่อยเหรียญไว้ไม่แตะต้องระหว่างที่คำขอยังเปิดอยู่ หากเหรียญใดจากการซื้อถูกใช้ก่อนการตรวจสอบเสร็จสิ้น การซื้อนั้นจะขอคืนเงินไม่ได้
4. **รับทราบผลและรับเงินคืน** — เราตอบกลับภายใน 2 วันทำการ หากอนุมัติ เราจะเริ่มการคืนเงินผ่านสโตร์เดียวกัน หรือสำหรับการชำระเงินบนเว็บ ส่งกลับผ่านธนาคารหรือสถาบันการชำระเงินเดียวกันไปยังบัตร บัญชีธนาคาร หรือกระเป๋าเงินอิเล็กทรอนิกส์ที่คุณใช้ชำระ เงินจะกลับไปยังช่องทางชำระเงินเดิมของคุณ โดยปกติ 5–10 วันทำการสำหรับสโตร์และบัตร และสูงสุด 14 วันทำการสำหรับการโอนผ่านธนาคาร ขึ้นอยู่กับธนาคารของคุณ

> **ลูกค้าในสหภาพยุโรปและสหราชอาณาจักร.** หากคุณเป็นผู้บริโภคในสหภาพยุโรปหรือสหราชอาณาจักร โดยปกติคุณมีเวลา 14 วันในการถอนตัวจากการซื้อเนื้อหาดิจิทัล เว้นแต่การส่งมอบเริ่มต้นด้วยความยินยอมโดยชัดแจ้งล่วงหน้าของคุณและการรับทราบว่าคุณสิ้นสิทธิ์ในการถอนตัว กฎ 24 ชั่วโมงสำหรับเหรียญที่ยังไม่ใช้นั้นทำงานเสริมกับสิทธิ์เหล่านี้และไม่เคยลดทอนสิทธิ์เหล่านั้น ทั้งการซื้อผ่านสโตร์แอปและการชำระเงินบนเว็บผ่านธนาคารหรือสถาบันการชำระเงิน

## มีคำถามเกี่ยวกับการคืนเงินหรือไม่?

ทีมสนับสนุนของเราอ่านทุกข้อความและตอบกลับภายใน 2 วันทำการ เขียนถึงเราจากอีเมลที่ผูกกับบัญชีของคุณ: support@litxtech.com

### ฉันขอคืนเงินสำหรับเหรียญที่ส่งเป็นของขวัญไปแล้วได้หรือไม่?

ไม่ได้ ของขวัญถือว่าใช้ไปเมื่อส่งมอบ และผู้รับจะได้รับความเสียหายหากถูกเรียกคืน การซื้อที่มีเหรียญถูกใช้ไปแล้ว — สำหรับของขวัญ การโทร หรือฟีเจอร์อื่น — ไม่สามารถขอคืนเงินได้

### ฉันมีเวลาขอคืนเงินนานเท่าใด?

เหรียญที่ซื้อและยังไม่ได้ใช้สามารถขอคืนเงินได้ภายใน 24 ชั่วโมงนับจากวันที่ซื้อ หลังจาก 24 ชั่วโมง การซื้อจะไม่สามารถยกเลิกหรือขอคืนเงินตามนโยบายนี้ได้อีก แต่เหรียญยังอยู่ในกระเป๋าเงินของคุณและยังใช้งานได้

### จะขอคืนเงินสำหรับเหรียญที่ยังไม่ได้ใช้ได้อย่างไร?

อีเมลถึง support@litxtech.com จากที่อยู่ที่ลงทะเบียนไว้ พร้อมแนบใบเสร็จหรือเลขที่คำสั่งซื้อจาก App Store หรือ Google Play หรือสำหรับการชำระเงินบนเว็บ เลขที่คำสั่งซื้อและข้อความยืนยันการชำระเงินจากธนาคารหรือสถาบันการชำระเงิน วันที่ซื้อ และชื่อแพ็กเกจ อย่าใช้เหรียญจนกว่าเราจะตอบกลับ ซึ่งโดยปกติภายใน 2 วันทำการ

### เหรียญโบนัสจะเป็นอย่างไรหากฉันได้รับเงินคืน?

เหรียญโบนัส โปรโมชัน และเงินคืนไม่มีการคืนเป็นเงินสด เมื่อการซื้อถูกคืนเงิน เหรียญโบนัสที่เครดิตจากการซื้อนั้นจะถูกลบออกจากกระเป๋าเงินของคุณ หากใช้ไปแล้ว มูลค่าอาจถูกหักจากเงินคืน

### การคืนเงินใช้เวลานานเท่าใด?

เราเริ่มการคืนเงินที่ได้รับอนุมัติภายใน 2 วันทำการ สำหรับการซื้อผ่านสโตร์แอป เงินจะกลับผ่าน App Store หรือ Google Play โดยปกติภายใน 5–10 วันทำการ สำหรับการชำระเงินบนเว็บ เราส่งเงินคืนผ่านธนาคารหรือสถาบันการชำระเงินเดียวกัน: บัตรปกติ 5–10 วันทำการ และการโอนผ่านธนาคารสูงสุด 14 วันทำการ ขึ้นอยู่กับธนาคารของคุณ

### เหรียญของฉันยังอยู่ในกระเป๋าเงินหลัง 24 ชั่วโมง จะหายไปหรือไม่?

ไม่หาย เหรียญที่ซื้อและยังไม่ได้ใช้จะยังอยู่ในกระเป๋าเงินของคุณตราบใดที่บัญชียังใช้งานได้และมูลค่ายังเต็มจำนวน เพียงแต่ไม่สามารถแลกเป็นเงินคืนตามนโยบายนี้ได้อีกต่อไป

### ฉันซื้อเหรียญบนเว็บไซต์ sigochat.com ด้วยบัตรหรือการโอนผ่านธนาคารได้ไหม

ได้ เมื่อมีหน้าชำระเงินบนเว็บที่ sigochat.com คุณสามารถชำระด้วยบัตร การโอนผ่านธนาคาร หรือวิธีอื่นที่แสดงตอนชำระเงิน การชำระเงินจะถูกเก็บโดยธนาคารหรือสถาบันการชำระเงินที่ได้รับอนุญาตซึ่งประมวลผลให้ Sigo และเหรียญจะเข้าสู่กระเป๋าเงิน Sigo ของคุณเมื่อยืนยันการชำระเงินแล้ว

### การคืนเงินบนเว็บผ่านธนาคารทำงานอย่างไร

หากคุณชำระเงินบนเว็บไซต์ของเราและเหรียญยังไม่ถูกใช้ เราจะส่งเงินคืนผ่านธนาคารหรือสถาบันการชำระเงินเดียวกันไปยังบัตร บัญชีธนาคาร หรือกระเป๋าเงินอิเล็กทรอนิกส์เดิม เราไม่คืนเงินไปยังบัตร IBAN หรือบุคคลอื่นเด็ดขาด การคืนเงินบนเว็บที่ได้รับอนุมัติจะเริ่มภายใน 2 วันทำการ

### การคืนเงินเข้าธนาคารหรือบัตรใช้เวลานานเท่าไร

การคืนเงินเข้าบัตรมักใช้เวลา 5–10 วันทำการ และการโอนผ่านธนาคารอาจใช้ได้ถึง 14 วันทำการ ขึ้นอยู่กับธนาคารของคุณและธนาคารตัวกลาง ธนาคารของคุณอาจแสดงรายการคืนเงินเป็นสถานะรอดำเนินการก่อนที่เงินจะเข้าบัญชี

### คุณคืนเงินการชำระบนเว็บของฉันไปยัง IBAN หรือบัตรอื่นได้ไหม

ไม่ได้ การคืนเงินจะกลับไปยังช่องทางชำระเงินเดิมเสมอ หากบัตรหรือบัญชีนั้นถูกปิดแล้ว โปรดติดต่อฝ่ายสนับสนุน หลังจากเรายืนยันตัวตนและการชำระเงินของคุณแล้ว เราจะตกลงวิธีที่ปลอดภัยในการคืนเงิน ซึ่งโดยปกติเป็นการโอนเข้าบัญชีธนาคารในชื่อของคุณเอง$rp_th$),
  ('ja', 'キャンセル・返金ポリシー', $rp_ja$本キャンセル・返金ポリシーは、Sigoコインの購入をいつキャンセル・返金できるか、未使用のコインに関する24時間ルールの仕組み、コインを使った購入（他のユーザーへの仮想ギフト、通話、その他のアプリ内機能に使用した場合）が返金できない理由、およびアプリ内でApp StoreまたはGoogle Playを通じて購入したコインと、当社ウェブサイトで銀行または認可決済機関を通じて購入したコインの返金がどのように行われるかを説明するものです。本ポリシーは利用規約とあわせてお読みください。

**要点まとめ**

- ウォレットにそのまま残っている購入済みコインは、購入日から24時間以内であればキャンセルして返金を請求できます。
- 購入したコインのうち1枚でも使用された時点で（他のユーザーへの仮想ギフト、音声・ビデオ通話、フレーム、写真のアンロック、その他の機能など）、その購入は返金できなくなります。
- 返金は、ギフトを受け取った相手や通話で収益を得たユーザーから取り戻されることはありません。これが使用済みコインが確定となる理由です。
- 返金を請求しない場合、未使用の購入コインはSigoウォレットにそのまま残り、いつでも利用できます。
- プロモーションコイン、ボーナスコイン、キャッシュバックには現金価値はなく、現金で支払われることもありません。
- 返金は常に元の支払い方法へ返されます。App StoreまたはGoogle Playを通じて、またはウェブ決済を処理した銀行・決済機関を通じて返金され、別のカード、銀行口座、他人には返金されません。

## 1. 本ポリシーの適用範囲

本ポリシーは、iOS（App Store）およびAndroid（Google Play）向けSigoモバイルアプリ内で購入した仮想コイン、および当社ウェブサイトsigochat.comで購入し銀行または認可決済機関が代金を収納したコイン（購入に付与されたプロモーションコインやボーナスコインを含む）に適用されます。VIPサブスクリプションやその他のストア商品は対象外であり、第13条で別途説明しています。

本ポリシーにおいて、「購入コイン」とはユーザーが代金を支払ったコインを指し、「ボーナスコイン」とはSigoがプロモーション、パッケージ特典、またはキャッシュバックとして追加したコインを指し、「使用済みコイン」とは機能、ギフト、通話、その他のアイテムのためにウォレットから差し引かれたコインを指します。Sigoコインは金銭的価値を持たない前払いのバーチャルクレジットであり、他人に譲渡することも現金化することもできません。

## 2. お支払い方法：アプリストアとウェブの銀行決済

Sigoコインは2つの方法で購入できます。Sigoアプリ内では、購入はApp Store（iOS）またはGoogle Play（Android）により処理されます。当社ウェブサイトsigochat.comでは、コインの購入をカード、銀行振込、または精算時に表示されるその他の方法で支払うことができ、これらの代金はSigoに代わって銀行または認可決済機関が収納します。

当社ウェブサイトでお支払いいただく場合、決済はSigoを代表して銀行または認可決済機関（決済代行会社、電子ウォレット、地域の決済事業者など）が処理します。当該銀行または決済機関の名称は、Sigoの注文とあわせてカード明細や銀行明細に表示されることがあります。その役割は代金の収納および必要に応じた返金に限られ、コインはSigoウォレットに付与され、本ポリシーに従います。

**お住まいの国に応じて、sigochat.comでのウェブ決済には次のものが含まれます：**

- クレジットカードおよびデビットカード決済（Visa、Mastercard、各国のカードネットワーク）；
- 銀行振込および精算時に提供される即時銀行振込；
- 認可決済機関、電子ウォレット、地域の決済方法による支払い；
- 当社ウェブサイトの精算時に利用可能として表示されるその他の方法。

## 3. 未使用コインの24時間ルール

コインを購入し、その購入のコインが1枚も使用されていない場合、購入日から24時間以内に購入をキャンセルして返金を請求できます。24時間は、App StoreもしくはGoogle Play、またはウェブ決済の場合は銀行もしくは決済機関 がお客様の口座への支払いを確認した時点から起算します。

ルールはあえてシンプルにしています。コインはウォレットにそのまま、手つかずの状態で残っていなければなりません。本ポリシーの条件を満たしている場合、当社は元の支払い方法への返金を開始し、購入をキャンセルし、返金対象のコインをその購入で付与されたボーナスコインとともにウォレットから削除します。

24時間を過ぎると、購入済みのコインは本ポリシーに基づくキャンセル・返金の対象外となります。ただしコインが消えるわけではありません。アカウントが有効である限りウォレットに残ります。

## 4. 返金できない場合

コイン残高のいずれかの部分が使用された時点で、その購入は確定となり返金できません。コインが数分前または数週間前に購入されたか、1枚だけかパッケージ全体が使用されたか、アプリ内または当社ウェブサイトで購入されたかを問いません。

理由は事務的なものではありません。使用されたコインはすでに他の誰かに価値を提供しています。バーチャルギフトを送ると、受け取った人はあなたからの本物のギフトを見ることができます。受け取った人や通話中のクリエイターに付与される価値も、彼らにとって現実のものです。その後でSigoが購入を取り消すと、無関係な第三者 — ギフトの受取人や通話で収益を得たユーザー — が、自分たちには関係のない決定によって不利益を被ったり、不当に罰せられたりします。だからこそルールは厳格です。返金を考える可能性があるなら、その購入からは何も使用しないでください。

**購入を返金不可にする使用の例：**

- チャット、通話中、または投稿で他のユーザーに送ったバーチャルギフト
- 接続時間1分ごとにコインが課金される音声通話およびビデオ通話
- アバターフレーム、プライベート写真の解放、プロフィールブーストなど、コインが必要なアイテム
- ウォレットからコインを差し引くその他の機能、ご褒美、追加アイテム

## 5. 返金を申請しない場合

返金の申請は任意です。申請しない場合、残高は変わりません。購入した未使用のコインはSigoウォレットに残り、価値は満額のままで、対象となる機能にいつでも使用できます。

購入したコインは、アカウントが正常である限り有効期限はありません。ボーナスコインはプロモーション条件に従って期限切れや取り消しの対象となることがあるため、付与時に表示された期間内にご利用ください。

現在の残高や、購入・使用・ギフト・返金の履歴はアプリのウォレットセクションで確認できます。特定の購入で残っているコインの数が分からない場合は、何かを使用する前にサポートへお問い合わせください。

現在の残高や、購入・使用・ギフト・返金の履歴はアプリのウォレットセクションで確認できます。特定の購入のコインがいくつ残っているか分からない場合は、何かを使う前にサポートまでお問い合わせください。

## 6. ボーナス、プロモーション、キャッシュバックのコイン

プロモーションコイン、パッケージボーナス、キャッシュバックはSigoからの贈り物であり、購入ではありません。金銭的価値はなく、現金で返金されることも、別のアカウントへ移されることもありません。

ボーナスコインが付与された購入が返金される場合、その購入で付与されたボーナスコインは返金対象のコインとともに削除されます。ボーナスコインの一部がすでに使用されている場合、Sigoはその価値を返金額から差し引くこと、またはプロモーション条件に定めがある場合には返金を拒否することがありますが、常に適用法令の範囲内で行います。

ボーナスは、支払いが取り消された場合、チャージバックが申し立てられた場合、銀行または決済機関が振込を引き戻した場合、またはプロモーションが不正に利用された場合にも取り消されることがあります。

## 7. キャンセル・返金の申し込み方法

返金は少人数のサポートチームが対応し、すべての申請は担当者が確認します。申請が遅延なく処理されるよう、以下の手順に従ってください。

銀行または決済機関を通じて支払ったウェブ購入の場合は、ストアのレシートの代わりに、明細書または確認メッセージに記載された注文番号、金額、日付、支払い参照番号をお知らせください。カード番号の全桁、カードのPIN、インターネットバンキングのパスワードは決して送らないでください。

## 8. アプリストアでの購入：処理と期間

Sigoアプリ内でのコイン購入は、SigoではなくAppleまたはGoogleが処理します。そのため、これらの購入の返金も支払いを処理したストアを通じて返されます。iOS購入はApple、Android購入はGoogleです。Sigoはストアの返金を別のカード、銀行口座、別のウォレットへ送ることはできません。当社ウェブサイトで銀行または決済機関を通じて支払った購入は第9条で別途説明しています。

承認された返金は、コインが未使用であることを確認した後、2営業日以内に開始します。お客様の口座明細に反映されるまでの期間はストアと銀行によって異なり、通常は5〜10営業日ですが、支払い方法によってはさらに長くかかる場合があります。

ストア側で申請が必要な場合 — たとえばAppleのウェブサイトの「問題を報告」やGoogle Playの注文履歴を通じた申請 — は、どこをクリックすればよいかを正確にお伝えします。お客様がいつでもストアに直接連絡することもできます。ストアが返金を承認した場合、対象のコインはウォレットから削除されます。

返金は通常、同じ通貨で、税込みの請求額と同額が返されます。銀行が適用する為替差額はSigoの管理外です。

## 9. 銀行・決済機関を通じたウェブ決済の返金

当社ウェブサイトでコインを銀行または決済機関を通じてお支払いいただいた場合、返金は同じ支払い経路で返送されます。その購入のコインが未使用であることを確認し返金請求を承認した後、購入に使用された元のカード、銀行口座、電子ウォレットへ返金手続きを開始します。別のカード、IBAN、電子ウォレット、または他人の口座へ返金することは決してありません。

承認されたウェブ返金は、コインが未使用であることを確認してから2営業日以内に開始します。お客様のもとに届くまでの期間は、お客様の銀行および関係する決済機関によって異なります。カードへの返金は通常5～10営業日、銀行振込は最大14営業日かかることがあり、特に中継銀行を経由する場合は長くなります。お客様の銀行では、利用可能残高に反映される前に返金が保留中と表示される場合があります。

元の支払いに使用したカード、銀行口座、電子ウォレットが閉鎖、期限切れ、または返金を受け取れない状態になっている場合は、サポートへお問い合わせください。お客様の本人確認と支払いを確認した後、安全な返金方法を協議します。通常はお客様ご本人名義の銀行口座への振込となります。

Sigoは承認された購入の返金手数料をいただきません。お客様の銀行、カード発行会社、カードネットワーク、決済機関が定めて保留する手数料（通貨換算手数料や振込手数料など）はSigoから返金できません。返金は、税を含む請求額と同額を、元の支払いと同じ通貨で行います。

## 10. チャージバックと銀行との紛争

チャージバック（chargeback）とは、カード発行会社または銀行に対してカード・銀行的な支払いの取り消しを求める申し立てです。sigochat.comまたは精算時に表示された決済事業者からの請求に心当たりがない場合は、まずsupport@litxtech.comへご連絡ください。二重請求や失敗した支払いを含む多くの問題は、当社の方が早く解決できます。

ウェブ決済については、支払いを処理した銀行または決済機関および関係するカードネットワークと協力し、紛争の審査に必要な注文・配信の記録を提供します。チャージバックまたは銀行の調査が進行している間、当社は争いの対象となっているコインを一時的に保留したり、関連する残高を制限したりすることがあり、紛争への回答に必要な範囲で取引データを銀行、決済機関、カードネットワークと共有することがあります。

チャージバックがコインを使用済みの購入についてお客様の有利に決定された場合、その購入の未使用コインは削除され、ギフトや通話を通じて他のユーザーにすでに提供された価値は、適用法が認める範囲でお客様の残高または口座から回収されることがあります。当社への連絡ではなくチャージバックを申し立ててもお客様の権利が失われることはなく、本ポリシーはお客様の法的請求を制限しません。

## 11. お客様の法的権利

本ポリシーのいかなる規定も、お住まいの国の強行法規である消費者保護法に基づきお客様に認められる権利を制限または排除するものではありません。24時間ルールはSigoによる追加の任意の約束であり、お客様の法的権利に代わるものではなく、これを減らすものでもありません。

強行法規によりデジタル購入のキャンセル権が認められる場合、その権利は当該法令に定める条件と期間に従って引き続き利用できます。本ポリシーが法令より有利な場合 — たとえば未使用コインに24時間を認める場合 — は本ポリシーが適用されます。法令が本ポリシーより有利な場合は法令が適用されます。

これらの権利は、アプリ内で購入した場合でも、当社ウェブサイトで銀行または認可決済機関を通じて購入した場合でも同様に適用されます。

## 12. 購入の失敗、二重請求、不正利用

支払ったのにコインが届かない、同じパッケージが二重に請求された、身に覚えのない購入がある場合は、直ちにsupport@litxtech.comのサポートへご連絡ください。当社はストアと、ウェブ決済の場合は処理した銀行または決済機関と取引を確認し、購入が届いていない場合はコインを復元または返金します。

他の誰かがあなたのアカウントや支払い方法を不正に使用している疑いがある場合は、パスワードを変更し、すべての端末からログアウトして、当社にご連絡ください。コインがまだ使用されていなければ、通常は返金とアカウントの保護をお手伝いできます。

カードまたは銀行口座に請求があり、当社へ先に連絡せずにチャージバックを申し立てた場合、当社はストア、銀行または決済機関、および関係するカードネットワークと協力します。コインを使用した後にチャージバックされたアカウントについては、適用法が認める範囲で、Sigoがアカウントを停止し、他のユーザーに提供済みのギフトや通話の価値を回収することがありますのでご注意ください。

## 13. VIPサブスクリプションとその他の商品

VIPは更新制のサブスクリプションであり、コインパッケージではありません。アプリ内での購入はApp StoreまたはGoogle Playにより請求・更新され、サブスクリプションの解約は同じストアを通じて行います。アプリやアカウントを削除しても解約にはなりません。

VIPサブスクリプションの返金申請はストアの規定と適用される消費者保護法に従います。解約、管理、購入の復元の方法はVIPページで説明しています。本キャンセル・返金ポリシーはコインのみに適用され、サブスクリプションに関するお客様の権利を変更するものではありません。

## 14. アカウントの削除

Sigoアカウントを削除すると、ウォレット、コイン、購入履歴が完全に削除されます。アカウント削除後は、確認すべき残高が存在しないため、未使用のコインを返金することはできません。

未使用のコインの返金を希望する場合は、コインがウォレットにあるうちに、アカウントを削除する前に申請してください。

銀行または決済機関を通じてウェブ購入を行った場合、当社は会計、税務、紛争対応に必要な取引記録を、プライバシーポリシーに記載のとおりアカウント削除後も保存します。

## 15. 本人確認と記録

お客様を不正から守るため、サポートは、Sigoアカウントおよび購入に使用した支払い方法の所有者であることを確認するよう求めることがあります。たとえば、アカウントに紐づくメールアドレスから連絡すること、注文番号や一部を隠したレシート・明細書のコピーを提示すること、セキュリティ質問に答えることなどです。当社がカード番号の全桁、PIN、パスワード、ワンタイムコード、インターネットバンキングの認証情報をお尋ねすることは決してなく、これらを誰にも送らないでください。

Sigoは、購入、使用、返金、銀行・決済機関の参照情報、紛争に関するやり取りの記録を、返金、チャージバック、および法的・税務・会計上の義務に必要な期間保存します。個人データはプライバシーポリシーに記載のとおり処理します。

## 16. 不正、濫用、および本ポリシーの変更

Sigoは、返金請求が不正または濫用であると合理的に判断した場合（同じ購入に対する繰り返しの返金請求、偽造されたレシート、チャージバックの濫用、銀行振込や決済機関口座の不正利用、コインの転売、盗まれた支払い方法の使用、未成年者による、または未成年者のための購入など）、返金を拒否し、必要に応じてアカウントを停止または閉鎖することがあります。

当社は、アプリ、ストア、ウェブの精算、決済機関、または法令の変更を反映するため、本ポリシーを更新することがあります。ページ上部の「更新日」は最新の改訂日を示し、お客様が購入した時点で有効な版がその購入に適用されます。重要な変更は、効力発生前にアプリ内またはメールで告知します。

本ポリシーはイングランドおよびウェールズの法律に準拠し、お住まいの地域に適用される強行的な保護規定を損なうものではありません。

購入または本ポリシーに関するご質問は support@litxtech.com までお送りください。SigoはLITXTECH LTD（会社番号16745093、イングランドおよびウェールズに登録、71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom）が発行しています。

## 返金を申請する4つのステップ

1. **登録メールアドレスからご連絡ください** — Sigoアカウントに紐づくメールアドレスからsupport@litxtech.comへご連絡いただくか、アプリの「設定 → ヘルプ」を開いてください。ウェブ購入の場合は、受け取った支払い確認メールに返信することもできます。無関係なアドレスからの請求は確認できません。
2. **レシートまたは注文の詳細をお送りください** — App StoreまたはGoogle Playから受け取ったレシートまたは注文番号、ウェブ決済の場合は銀行または決済機関からの注文番号と支払い確認を、購入日、パッケージまたは金額、使用したApple ID、Googleアカウント、メールアドレス、または支払い参照番号とあわせてお知らせください。
3. **返信があるまでコインを使用しないでください** — 請求の対応中はコインに手を付けないでください。確認が完了する前に購入したコインを1枚でも使用すると、その購入は返金できなくなります。
4. **決定と返金をお受け取りください** — 2営業日以内に返信します。承認された場合、同じストアを通じて返金手続きを行うか、ウェブ決済の場合は同じ銀行または決済機関を通じて、お支払いに使用したカード、銀行口座、または電子ウォレットへ返送します。返金は元の支払い方法に戻り、ストアとカードは通常5～10営業日、銀行振込はお客様の銀行に応じて最大14営業日かかります。

> **EUおよび英国のお客様へ.** 欧州連合（EU）または英国の消費者は、デジタルコンテンツの購入について通常14日間の撤回権を有します。ただし、お客様の事前の明示的な同意と撤回権を失うことの確認のもとで提供が開始された場合を除きます。未使用コインに関する当社の24時間ルールはこれらの権利に加えて適用され、アプリストアでの購入でも銀行・決済機関を通じたウェブ決済でも、これらの権利を奪うことは決してありません。

## 返金についてご質問がありますか？

サポートチームはすべてのメッセージを読み、2営業日以内に返信します。アカウントに紐づくメールアドレスからご連絡ください： support@litxtech.com

### ギフトとして送ったコインの返金は受けられますか？

いいえ。ギフトは送信した時点で使用済みとなり、取り消すと受け取った人が不利益を被ります。ギフト、通話、その他の機能にコインを使用した購入は返金できません。

### 返金を申請できる期間はどのくらいですか？

購入した未使用のコインは購入日から24時間以内であれば返金できます。24時間を過ぎると本ポリシーに基づくキャンセル・返金はできなくなりますが、コインはウォレットに残り、引き続き使用できます。

### 未使用のコインの返金はどう申請しますか？

登録済みのアドレスから、App StoreまたはGoogle Playのレシートもしくは注文番号、またはウェブ決済の場合は銀行・決済機関からの注文番号と支払い確認、購入日、パッケージ名を添えてsupport@litxtech.comへメールしてください。通常2営業日以内に返信するまで、コインは使用しないでください。

### 返金された場合、ボーナスコインはどうなりますか？

ボーナス、プロモーション、キャッシュバックのコインは現金で返金されません。購入が返金されると、その購入で付与されたボーナスコインはウォレットから削除されます。すでに使用している場合は、その価値を返金額から差し引くことがあります。

### 返金にはどのくらい時間がかかりますか？

承認された返金は2営業日以内に開始します。アプリストアでの購入はApp StoreまたはGoogle Playを通じて、通常5～10営業日で返金されます。ウェブ決済の場合は同じ銀行または決済機関を通じて返金し、カードは通常5～10営業日、振込はお客様の銀行に応じて最大14営業日かかります。

### 24時間経ってもコインがウォレットに残っています。消えてしまいますか？

いいえ。購入した未使用のコインはアカウントが有効である限りウォレットに残り、価値は満額のままです。本ポリシーに基づく現金返金と交換できなくなるだけです。

### sigochat.comでカードや銀行振込を使ってコインを購入できますか？

はい。sigochat.comでウェブ精算が提供されている場合、カード、銀行振込、または精算時に表示されるその他の方法で支払えます。代金はSigoに代わって銀行または認可決済機関が収納し、支払いの確認後にコインがSigoウォレットに付与されます。

### 銀行を通じたウェブ返金はどのように行われますか？

当社ウェブサイトで支払い、コインが未使用の場合、同じ銀行または決済機関を通じて元のカード、銀行口座、または電子ウォレットへ返金します。別のカード、IBAN、他人へ返金することは決してありません。承認されたウェブ返金は2営業日以内に開始します。

### 銀行やカードへの返金にはどのくらいかかりますか？

カードへの返金は通常5～10営業日で届き、銀行振込はお客様の銀行や中継銀行に応じて最大14営業日かかることがあります。お客様の銀行では、入金前に返金が保留中と表示される場合があります。

### ウェブ決済を別のIBANやカードへ返金してもらえますか？

いいえ。返金は常に元の支払い方法へ返されます。そのカードや口座が閉鎖されている場合はサポートへご連絡ください。本人確認と支払いの確認後、通常はお客様ご本人名義の銀行口座への振込という安全な返金方法を協議します。$rp_ja$),
  ('ko', '취소 및 환불 정책', $rp_ko$이 취소 및 환불 정책은 Sigo 코인 구매를 언제 취소하고 환불받을 수 있는지, 사용하지 않은 코인에 대한 24시간 규칙이 어떻게 적용되는지, 코인을 하나라도 사용한 구매(다른 사용자에게 보낸 가상 선물, 통화 또는 기타 앱 내 기능)가 왜 환불될 수 없는지, 그리고 앱에서 App Store 또는 Google Play를 통해 구매한 코인과 웹사이트에서 은행 또는 허가받은 결제기관을 통해 구매한 코인의 환불이 어떻게 처리되는지 설명합니다. 본 정책은 이용약관과 함께 읽어야 합니다.

**간단 요약**

- 지갑에 그대로 남아 있는 구매 코인은 구매일로부터 24시간 이내에 취소하고 환불을 요청할 수 있습니다.
- 구매한 코인 중 단 하나라도 사용되면(다른 사용자에게 보낸 가상 선물, 음성·영상 통화, 프레임, 사진 잠금 해제 또는 기타 기능) 해당 구매는 더 이상 환불할 수 없습니다.
- 환불은 선물을 받은 사람이나 통화 수익을 얻은 사용자에게서 회수되지 않습니다. 이것이 사용한 코인이 확정되는 이유입니다.
- 환불을 요청하지 않으면 사용하지 않은 구매 코인은 Sigo 지갑에 그대로 남아 언제든 사용할 수 있습니다.
- 프로모션, 보너스 및 캐시백 코인은 현금 가치가 없으며 현금으로 지급되지 않습니다.
- 환불은 항상 원래 결제 수단으로 반환됩니다. App Store 또는 Google Play를 통해, 또는 웹 결제를 처리한 은행·결제기관을 통해 반환되며, 다른 카드, 은행 계좌 또는 다른 사람에게는 반환되지 않습니다.

## 1. 이 정책의 적용 범위

본 정책은 iOS(App Store) 및 Android(Google Play)용 Sigo 모바일 앱에서 구매한 가상 코인과, 웹사이트 sigochat.com에서 구매하여 은행 또는 허가받은 결제기관이 대금을 수납한 코인(해당 구매로 지급된 프로모션 또는 보너스 코인 포함)에 적용됩니다. VIP 구독 및 기타 스토어 제품은 제외되며 제13조에서 별도로 다룹니다.

이 정책에서 “구매 코인”은 사용자가 돈을 지불한 코인을, “보너스 코인”은 Sigo가 프로모션, 패키지 보너스 또는 캐시백으로 추가한 코인을, “사용한 코인”은 기능, 선물, 통화 또는 기타 아이템을 위해 지갑에서 차감된 코인을 의미합니다. Sigo 코인은 금전적 가치가 없는 선불 가상 크레딧으로, 다른 사람에게 양도하거나 현금으로 바꿀 수 없습니다.

## 2. 결제 방법: 앱 스토어와 웹 은행 결제

Sigo 코인은 두 가지 방법으로 구매할 수 있습니다. Sigo 앱에서는 App Store(iOS) 또는 Google Play(Android)가 결제를 처리합니다. 웹사이트 sigochat.com에서는 카드, 은행 송금 또는 결제 화면에 표시되는 기타 수단으로 코인을 결제할 수 있으며, 대금은 Sigo를 대신하여 은행 또는 허가받은 결제기관이 수납합니다.

웹사이트에서 결제하는 경우, 결제는 Sigo를 대신하여 은행 또는 허가받은 결제기관(결제대행사, 전자지갑 또는 현지 결제 제공업체 등)이 처리합니다. 해당 은행 또는 결제기관의 이름이 Sigo 주문과 함께 카드 거래명세서나 은행 명세서에 표시될 수 있습니다. 이들의 역할은 대금 수납과 필요 시 환불로 제한되며, 코인은 Sigo 지갑에 적립되고 본 정책을 따릅니다.

**국가에 따라 sigochat.com의 웹 결제에는 다음이 포함될 수 있습니다:**

- 신용카드 및 체크카드 결제(Visa, Mastercard 및 현지 카드 네트워크);
- 결제 화면에서 제공되는 은행 송금 및 즉시 은행 송금;
- 허가받은 결제기관, 전자지갑 및 현지 결제 수단을 통한 결제;
- 당사 웹사이트 결제 화면에서 사용 가능한 것으로 표시된 기타 수단.

## 3. 미사용 코인에 대한 24시간 규칙

코인을 구매했고 해당 구매의 코인을 하나도 사용하지 않은 경우, 구매일로부터 24시간 이내에 구매를 취소하고 환불을 요청할 수 있습니다. 24시간은 App Store 또는 Google Play, 웹 결제의 경우 은행 또는 결제기관이 귀하의 계정에 결제를 확인한 시점부터 계산합니다.

규칙은 의도적으로 단순합니다. 코인이 지갑에 손대지 않은 채 온전히 남아 있어야 합니다. 이 정책의 조건을 충족하면 회사는 원래 결제 수단으로 환불을 시작하고, 구매를 취소하며, 환불 대상 코인을 해당 구매로 적립된 보너스 코인과 함께 지갑에서 제거합니다.

24시간이 지나면 구매한 코인은 이 정책에 따라 더 이상 취소하거나 환불받을 수 없습니다. 하지만 코인이 사라지는 것은 아닙니다. 계정이 활성 상태인 동안 지갑에 그대로 남습니다.

## 4. 환불받을 수 없는 경우

코인 잔액의 일부라도 사용되면 해당 구매는 확정되어 환불할 수 없습니다. 코인이 몇 분 전에 또는 몇 주 전에 구매되었는지, 코인 하나를 사용했는지 패키지 전체를 사용했는지, 앱에서 구매했는지 당사 웹사이트에서 구매했는지와 관계없이 적용됩니다.

그 이유는 기술적인 것이 아닙니다. 사용한 코인은 이미 다른 사람에게 가치를 전달했습니다. 가상 선물을 보내면 받는 사람은 당신이 보낸 실제 선물을 보게 되고, 받는 사람이나 통화 중인 크리에이터에게 적립되는 가치는 그들에게도 실제입니다. 이후에 Sigo가 구매를 취소하면, 아무 잘못이 없는 제3자 — 선물을 받은 사람이나 통화로 수익을 올린 사용자 — 가 자신과 무관한 결정으로 피해를 보거나 부당하게 벌을 받게 됩니다. 그래서 규칙은 엄격합니다. 환불을 원할 수도 있다면 그 구매의 코인을 조금도 사용하지 마세요.

**구매를 환불 불가로 만드는 사용의 예:**

- 채팅, 통화 중 또는 게시물에서 다른 사용자에게 보낸 가상 선물
- 연결된 시간(분)당 코인이 청구되는 음성 및 영상 통화
- 아바타 프레임, 비공개 사진 잠금 해제, 프로필 부스트 등 코인이 드는 아이템
- 지갑에서 코인을 차감하는 기타 기능, 보상 또는 추가 항목

## 5. 환불을 요청하지 않는 경우

환불 요청은 선택 사항입니다. 요청하지 않으면 잔액은 변하지 않습니다. 구매한 미사용 코인은 Sigo 지갑에 그대로 남아 가치가 온전히 유지되며, 적용되는 기능에 언제든 사용할 수 있습니다.

구매한 코인은 계정이 정상인 동안 만료되지 않습니다. 보너스 코인은 프로모션 조건에 따라 만료되거나 회수될 수 있으므로 적립 시 안내된 기간 안에 사용하는 것이 좋습니다.

현재 잔액과 구매, 사용, 선물, 환불 내역은 앱의 지갑 섹션에서 확인할 수 있습니다. 특정 구매에서 코인이 얼마나 남았는지 확실하지 않다면 사용하기 전에 지원팀에 문의하세요.

현재 잔액과 구매, 사용, 선물 및 환불 내역은 앱의 지갑 섹션에서 확인할 수 있습니다. 특정 구매에서 코인이 얼마나 남았는지 확실하지 않으면 코인을 사용하기 전에 고객 지원에 문의하세요.

## 6. 보너스, 프로모션 및 캐시백 코인

프로모션 코인, 패키지 보너스 및 캐시백은 구매가 아니라 Sigo가 드리는 선물입니다. 금전적 가치가 없으며 현금으로 환불되거나 다른 계정으로 이전되지 않습니다.

보너스 코인이 적립된 구매가 환불되면, 해당 구매로 적립된 보너스 코인은 환불된 코인과 함께 제거됩니다. 보너스 코인 일부를 이미 사용했다면 Sigo는 그 가치를 환불 금액에서 공제하거나, 프로모션 조건에 그렇게 정해져 있는 경우 환불을 거부할 수 있으며, 항상 적용 법률의 범위 안에서 합니다.

보너스는 결제가 취소되거나, 지불 거절(chargeback)이 제기되거나, 은행 또는 결제기관이 송금을 회수하거나, 프로모션이 남용된 경우에도 회수될 수 있습니다.

## 7. 취소 또는 환불 요청 방법

환불은 소규모 지원팀이 처리하며 모든 요청은 담당자가 직접 검토합니다. 요청이 지연 없이 처리되도록 아래 단계를 따라 주세요.

은행 또는 결제기관을 통해 결제한 웹 구매의 경우, 스토어 영수증 대신 거래명세서 또는 확인 메시지에 기재된 주문 번호, 금액, 날짜, 결제 참조 번호를 알려주세요. 전체 카드 번호, 카드 PIN, 인터넷 뱅킹 비밀번호는 절대 보내지 마세요.

## 8. 앱 스토어 구매: 처리 및 소요 시간

Sigo 앱 내 코인 구매는 Sigo가 아닌 Apple 또는 Google이 처리합니다. 따라서 해당 구매의 환불도 결제를 처리한 스토어를 통해 반환됩니다. iOS 구매는 Apple, Android 구매는 Google입니다. Sigo는 스토어 환불을 다른 카드, 은행 계좌 또는 다른 지갑으로 보낼 수 없습니다. 당사 웹사이트에서 은행 또는 결제기관을 통해 지불한 구매는 제9조에서 별도로 다룹니다.

승인된 환불은 코인이 사용되지 않았음을 확인한 후 영업일 기준 2일 이내에 시작합니다. 돈이 명세서에 표시되기까지 걸리는 시간은 스토어와 은행에 따라 다르며 보통 영업일 기준 5~10일이고, 일부 결제 수단은 더 오래 걸릴 수 있습니다.

스토어에서 직접 요청해야 하는 경우 — 예를 들어 Apple 웹사이트의 “문제 신고” 또는 Google Play 주문 내역을 통한 요청 — 어디를 눌러야 하는지 정확히 알려드립니다. 언제든 스토어에 직접 연락할 수도 있으며, 스토어가 환불을 승인하면 해당 코인이 지갑에서 제거됩니다.

환불은 보통 같은 통화로 세금을 포함한 청구 금액과 같은 금액이 반환됩니다. 은행이 적용하는 환율 차이는 Sigo가 통제할 수 없습니다.

## 9. 은행 및 결제기관을 통한 웹 결제 환불

웹사이트에서 은행 또는 결제기관을 통해 코인을 결제한 경우, 환불은 동일한 결제 경로로 반환됩니다. 해당 구매의 코인이 사용되지 않았음을 확인하고 요청을 승인한 후, 구매에 사용된 원래 카드, 은행 계좌 또는 전자지갑으로 환불을 개시합니다. 다른 카드, IBAN, 전자지갑 또는 다른 사람의 계좌로 환불하는 일은 결코 없습니다.

승인된 웹 환불은 코인이 사용되지 않았음을 확인한 후 2영업일 이내에 개시합니다. 자금이 도착하는 속도는 귀하의 은행과 관련 결제기관에 따라 다릅니다. 카드 환불은 보통 5~10영업일이 걸리며, 은행 송금은 특히 중개 은행을 거치는 경우 최대 14영업일까지 걸릴 수 있습니다. 귀하의 은행은 자금이 사용 가능 잔액에 반영되기 전에 환불을 보류 중으로 표시할 수 있습니다.

원래 결제에 사용된 카드, 은행 계좌 또는 전자지갑이 해지, 만료되었거나 환불을 받을 수 없는 경우 고객 지원에 문의하세요. 본인 확인과 결제를 확인한 후, 일반적으로 귀하 명의의 은행 계좌로 송금하는 등 안전한 환불 방법을 협의합니다.

Sigo는 승인된 구매의 환불 수수료를 받지 않습니다. 귀하의 은행, 카드 발급사, 카드 네트워크 또는 결제기관이 부과하고 보유하는 수수료(예: 환전 수수료, 송금 수수료)는 해당 기관이 정하며 Sigo가 환불할 수 없습니다. 환불은 세금을 포함한 청구 금액 전액을 원래 결제와 동일한 통화로 지급합니다.

## 10. 지불 거절(chargeback) 및 은행 분쟁

지불 거절(chargeback)은 카드 발급사 또는 은행에 카드 또는 은행 결제를 취소해 달라고 요청하는 것입니다. 명세서에서 sigochat.com 또는 결제 화면에 표시된 결제 제공업체가 청구한 내역을 인식하지 못하는 경우, 먼저 support@litxtech.com으로 연락해 주세요. 중복 청구나 실패한 결제를 포함한 대부분의 결제 문제는 저희가 더 빠르게 해결할 수 있습니다.

웹 결제의 경우, 결제를 처리한 은행 또는 결제기관 및 관련 카드 네트워크와 협력하여 분쟁 검토에 필요한 주문 및 제공 기록을 제공합니다. 지불 거절 또는 은행 조사가 진행 중인 동안 분쟁 코인을 일시적으로 보류하거나 관련 잔액을 제한할 수 있으며, 분쟁 대응에 필요한 범위에서 거래 데이터를 은행, 결제기관 및 카드 네트워크와 공유할 수 있습니다.

코인을 이미 사용한 구매에 대해 지불 거절이 귀하의 승리로 결정되면, 해당 구매의 남은 미사용 코인은 삭제되고 선물이나 통화를 통해 다른 사용자에게 이미 제공된 가치는 해당 법률이 허용하는 범위에서 귀하의 잔액 또는 계정에서 회수될 수 있습니다. 저희에게 연락하는 대신 지불 거절을 제기해도 귀하의 권리가 사라지지는 않으며, 본 정책은 귀하의 법적 청구권을 제한하지 않습니다.

## 11. 법적 권리

이 정책의 어떤 내용도 거주 국가의 강행 소비자 보호법에 따라 사용자가 가지는 권리를 제한하거나 배제하지 않습니다. 24시간 규칙은 Sigo의 추가적인 자발적 약속이며, 법적 권리를 대체하거나 축소하지 않습니다.

강행법이 디지털 구매의 철회권을 부여한다면, 그 권리는 해당 법률이 정한 조건과 기한에 따라 계속 이용할 수 있습니다. 이 정책이 법보다 유리한 경우 — 예를 들어 미사용 코인에 24시간을 부여하는 경우 — 이 정책이 적용됩니다. 법이 이 정책보다 유리한 경우 법이 우선합니다.

이러한 권리는 앱에서 코인을 구매한 경우와 웹사이트에서 은행 또는 허가받은 결제기관을 통해 구매한 경우 모두 동일하게 적용됩니다.

## 12. 실패, 중복 또는 무단 구매

결제했는데 코인이 도착하지 않았거나, 같은 패키지가 중복 청구되었거나, 인식할 수 없는 구매가 있는 경우 즉시 support@litxtech.com으로 고객 지원에 연락하세요. 저희는 스토어와, 웹 결제의 경우 이를 처리한 은행 또는 결제기관과 거래를 확인하고, 구매가 제공되지 않은 경우 코인을 복원하거나 환불합니다.

다른 사람이 사용자의 계정이나 결제 수단을 무단으로 사용했다고 의심되면 비밀번호를 변경하고 모든 기기에서 로그아웃한 뒤 회사에 연락하세요. 코인이 아직 사용되지 않았다면 보통 환불과 계정 보안을 도와드릴 수 있습니다.

카드나 은행 계좌에 청구되었고 먼저 저희에게 연락하지 않고 지불 거절을 제기한 경우, 저희는 스토어, 은행 또는 결제기관 및 관련 카드 네트워크와 협력합니다. 코인을 사용한 뒤 지불 거절된 계정에 대해서는 법률이 허용하는 범위에서 Sigo가 계정을 정지하고 다른 사용자에게 제공된 선물이나 통화의 가치를 회수할 수 있습니다.

## 13. VIP 구독 및 기타 상품

VIP는 정기 갱신 구독이며 코인 패키지가 아닙니다. 앱 내 구매는 App Store 또는 Google Play가 청구하고 갱신하며, 구독 취소는 동일한 스토어를 통해야 합니다. 앱이나 계정을 삭제해도 취소되지 않습니다.

VIP 구독의 환불 요청은 스토어 규정과 적용 소비자 보호법을 따르며, VIP 페이지에서 해지, 관리, 구매 복원 방법을 설명합니다. 이 취소 및 환불 정책은 코인에만 적용되며 구독과 관련된 사용자의 권리를 변경하지 않습니다.

## 14. 계정 삭제

Sigo 계정을 삭제하면 지갑, 코인, 구매 내역이 영구적으로 삭제됩니다. 계정이 삭제된 후에는 확인할 잔액이 존재하지 않으므로 미사용 코인을 환불받을 수 없습니다.

미사용 코인의 환불을 원한다면 코인이 지갑에 남아 있을 때 계정을 삭제하기 전에 요청하세요.

은행 또는 결제기관을 통해 웹 구매를 한 경우, 당사는 회계, 세무 및 분쟁 대응에 필요한 거래 기록을 개인정보 처리방침에 설명된 대로 계정 삭제 후에도 보관합니다.

## 15. 본인 확인 및 기록

사기를 예방하기 위해 고객 지원은 귀하가 Sigo 계정과 구매에 사용된 결제 수단의 소유자임을 확인하도록 요청할 수 있습니다. 예를 들어 계정에 연결된 이메일 주소로 연락하거나, 주문 번호 또는 일부를 가린 영수증·명세서 사본을 제시하거나, 보안 질문에 답하도록 요청할 수 있습니다. 저희는 전체 카드 번호, 카드 PIN, 비밀번호, 일회용 코드 또는 인터넷 뱅킹 자격 증명을 절대 묻지 않으며, 귀하도 누구에게도 이를 보내서는 안 됩니다.

Sigo는 구매, 사용, 환불, 은행 및 결제기관 참조 정보, 분쟁 관련 서신 기록을 환불, 지불 거절 및 법적·세무·회계 의무에 필요한 기간 동안 보관합니다. 개인정보는 개인정보 처리방침에 설명된 대로 처리됩니다.

## 16. 사기, 남용 및 이 정책의 변경

Sigo는 환불 요청이 사기이거나 남용이라고 합리적으로 판단하는 경우(동일 구매에 대한 반복 환불 요청, 위조 영수증, 지불 거절 남용, 은행 송금 또는 결제기관 계정의 남용, 코인 재판매, 도난 결제 수단 사용, 미성년자에 의한 또는 미성년자를 위한 구매 등) 환불을 거부하고 필요한 경우 계정을 정지 또는 해지할 수 있습니다.

당사는 앱, 스토어, 웹 결제 화면, 결제기관 또는 법률의 변경을 반영하기 위해 본 정책을 업데이트할 수 있습니다. 페이지 상단의 "업데이트" 날짜는 최신 개정일을 나타내며, 귀하가 구매한 시점에 시행 중인 버전이 해당 구매에 적용됩니다. 중요한 변경은 효력 발생 전에 앱 또는 이메일로 공지합니다.

이 정책은 잉글랜드 및 웨일스 법률의 적용을 받으며, 거주지에서 사용자에게 적용되는 강행 보호 규정을 침해하지 않습니다.

구매 또는 이 정책에 관한 질문은 support@litxtech.com으로 보내 주세요. Sigo는 LITXTECH LTD(회사 번호 16745093, 잉글랜드 및 웨일스 등록, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom)가 발행합니다.

## 환불 요청 4단계

1. **등록된 이메일로 연락하세요** — Sigo 계정에 연결된 이메일 주소로 support@litxtech.com에 글을 보내거나 앱의 설정 → 도움말을 여세요. 웹 구매의 경우 받은 결제 확인 이메일에 답장할 수도 있습니다. 연결되지 않은 주소에서 보낸 요청은 확인할 수 없습니다.
2. **영수증 또는 주문 내역을 보내세요** — App Store 또는 Google Play에서 받은 영수증 또는 주문 번호, 웹 결제의 경우 은행 또는 결제기관의 주문 번호와 결제 확인을 구매일, 패키지 또는 금액, 사용한 Apple ID, Google 계정, 이메일 주소 또는 결제 참조 번호와 함께 알려주세요.
3. **저희가 답하기 전까지 코인을 사용하지 마세요** — 요청이 진행 중인 동안 코인을 그대로 두세요. 검토가 끝나기 전에 구매한 코인을 하나라도 사용하면 해당 구매는 환불할 수 없게 됩니다.
4. **결정과 환불을 받으세요** — 2영업일 이내에 답변드립니다. 승인되면 동일한 스토어를 통해 환불을 개시하거나, 웹 결제의 경우 동일한 은행 또는 결제기관을 통해 결제에 사용한 카드, 은행 계좌 또는 전자지갑으로 반환합니다. 자금은 원래 결제 수단으로 돌아가며, 스토어와 카드는 보통 5~10영업일, 은행 송금은 귀하의 은행에 따라 최대 14영업일이 걸립니다.

> **EU 및 영국 고객.** 유럽연합(EU) 또는 영국의 소비자는 디지털 콘텐츠 구매에 대해 일반적으로 14일의 철회권을 가지며, 단 귀하의 사전 명시적 동의와 철회권 상실에 대한 확인 하에 제공이 시작된 경우는 예외입니다. 미사용 코인에 대한 당사의 24시간 규칙은 이러한 권리에 추가로 적용되며, 앱 스토어 구매와 은행·결제기관을 통한 웹 결제 모두에서 해당 권리를 결코 박탈하지 않습니다.

## 환불에 대해 궁금한 점이 있나요?

지원팀은 모든 메시지를 읽고 영업일 기준 2일 이내에 답변합니다. 계정에 연결된 이메일로 연락해 주세요: support@litxtech.com

### 선물로 보낸 코인을 환불받을 수 있나요?

아니요. 선물은 보낸 순간 사용된 것이며, 취소하면 받는 사람이 피해를 봅니다. 선물, 통화 또는 다른 기능에 코인을 사용한 구매는 환불받을 수 없습니다.

### 환불을 요청할 수 있는 기간은 얼마인가요?

구매한 미사용 코인은 구매일로부터 24시간 이내에 환불받을 수 있습니다. 24시간이 지나면 이 정책에 따라 취소하거나 환불받을 수 없지만, 코인은 지갑에 남아 계속 사용할 수 있습니다.

### 미사용 코인의 환불은 어떻게 요청하나요?

등록된 주소에서 App Store 또는 Google Play의 영수증이나 주문 번호, 또는 웹 결제의 경우 은행·결제기관의 주문 번호와 결제 확인, 구매일, 패키지명을 첨부하여 support@litxtech.com으로 이메일을 보내세요. 보통 2영업일 이내에 답변드릴 때까지 코인을 사용하지 마세요.

### 환불받으면 보너스 코인은 어떻게 되나요?

보너스, 프로모션 및 캐시백 코인은 현금으로 환불되지 않습니다. 구매가 환불되면 해당 구매로 적립된 보너스 코인이 지갑에서 제거되며, 이미 사용했다면 그 가치가 환불 금액에서 공제될 수 있습니다.

### 환불은 얼마나 걸리나요?

승인된 환불은 2영업일 이내에 개시합니다. 앱 스토어 구매는 App Store 또는 Google Play를 통해 보통 5~10영업일 이내에 반환됩니다. 웹 결제의 경우 동일한 은행 또는 결제기관을 통해 환불하며, 카드는 보통 5~10영업일, 송금은 귀하의 은행에 따라 최대 14영업일이 걸립니다.

### 24시간이 지났는데 코인이 지갑에 남아 있습니다. 사라지나요?

아니요. 구매한 미사용 코인은 계정이 활성 상태인 동안 지갑에 남아 가치가 온전히 유지됩니다. 다만 이 정책에 따른 현금 환불로 교환할 수 없게 될 뿐입니다.

### sigochat.com에서 카드나 은행 송금으로 코인을 구매할 수 있나요?

네. sigochat.com에서 웹 결제가 제공되는 경우 카드, 은행 송금 또는 결제 화면에 표시되는 기타 수단으로 결제할 수 있습니다. 대금은 Sigo를 대신하여 은행 또는 허가받은 결제기관이 수납하며, 결제가 확인되면 코인이 Sigo 지갑에 적립됩니다.

### 은행을 통한 웹 환불은 어떻게 진행되나요?

당사 웹사이트에서 결제했고 코인이 사용되지 않은 경우, 동일한 은행 또는 결제기관을 통해 원래 카드, 은행 계좌 또는 전자지갑으로 환불합니다. 다른 카드, IBAN 또는 다른 사람에게 환불하는 일은 결코 없습니다. 승인된 웹 환불은 2영업일 이내에 개시됩니다.

### 은행이나 카드 환불은 얼마나 걸리나요?

카드 환불은 보통 5~10영업일 이내에 도착하며, 은행 송금은 귀하의 은행과 중개 은행에 따라 최대 14영업일까지 걸릴 수 있습니다. 귀하의 은행은 입금 전에 환불을 보류 중으로 표시할 수 있습니다.

### 웹 결제를 다른 IBAN이나 카드로 환불해 줄 수 있나요?

아니요. 환불은 항상 원래 결제 수단으로 반환됩니다. 해당 카드나 계좌가 해지된 경우 고객 지원에 문의하세요. 본인 확인과 결제를 확인한 후, 일반적으로 귀하 명의의 은행 계좌로 송금하는 안전한 환불 방법을 협의합니다.$rp_ko$),
  ('zh', '取消与退款政策', $rp_zh$本取消与退款政策说明 Sigo 金币购买何时可以取消和退款、未使用金币的 24 小时规则如何适用、为什么一旦购买中的金币被使用——用于向其他用户赠送虚拟礼物、通话或应用内其他功能——该购买便不可退款，以及在应用内通过 App Store 或 Google Play 购买的金币，以及在我们网站上通过银行或持牌支付机构购买的金币的退款如何进行。本政策应与我们的服务条款一并阅读。

**简要说明**

- 仍在您钱包中未动用的已购金币，可在购买日期起 24 小时内取消并申请退款。
- 一旦购买中的任何一枚金币被使用——向其他用户赠送虚拟礼物、语音或视频通话、头像框、解锁照片或应用内其他功能——该购买便不可再退款。
- 退款绝不会从收到您礼物的人或通过通话赚取收入用户处追回。这正是已使用金币为最终结果的原因。
- 如果您不申请退款，未使用的已购金币会留在您的 Sigo 钱包中，随时可供使用。
- 促销、奖励和返现金币不具有现金价值，且永远不会以现金支付。
- 退款始终退回原支付方式——通过 App Store 或 Google Play，或通过处理您网页付款的银行或支付机构——绝不会退至其他银行卡、银行账户或他人。

## 1. 本政策的适用范围

本政策适用于在 iOS（App Store）和 Android（Google Play）版 Sigo 移动应用中购买的金币，以及在我们网站 sigochat.com 上购买、由银行或持牌支付机构收取款项的金币（包括随该购买赠送的促销或奖励金币）。本政策不涵盖 VIP 订阅或其他商店产品，这些在单独的商店产品部分（第 13 条）中另行说明。

在本政策中，“已购买金币”指您付费购买的金币；“奖励金币”指 Sigo 作为促销、套餐赠送或返现而添加的金币；“已使用金币”指已从您的钱包中扣除、用于某项功能、礼物、通话或其他项目的金币。Sigo 金币是不具现金价值的预付虚拟积分：不可转让给他人，也不可兑换成现金。

## 2. 支付方式：应用商店与网页银行付款

您可以通过两种方式购买 Sigo 金币。在 Sigo 应用内，购买由 App Store（iOS）或 Google Play（Android）处理。在我们网站 sigochat.com 上，也可以使用银行卡、银行转账或结账时显示的其他方式购买金币，这些款项由代表 Sigo 的银行或持牌支付机构收取。

当您在我们网站上付款时，付款由代表 Sigo 的银行或持牌支付机构（例如支付服务提供商、电子钱包或本地支付服务商）处理。该银行或支付机构的名称可能与 Sigo 订单一起出现在您的银行卡或银行对账单上。其作用仅限于收款以及在必要时退还您的付款；金币随后记入您的 Sigo 钱包，并继续受本政策约束。

**根据您所在国家/地区，sigochat.com 上的网页支付可能包括：**

- 信用卡和借记卡付款（Visa、Mastercard 及本地卡组织）；
- 结账时提供的银行转账和即时银行转账；
- 通过持牌支付机构、电子钱包和本地支付方式的付款；
- 我们网站结账时显示可用的其他方式。

## 3. 未使用金币的 24 小时规则

如果您购买了金币且该购买中的任何金币均未被使用，您可以在购买日期起 24 小时内取消购买并申请退款，24 小时自 App Store 或 Google Play——对于网页付款，则为银行或支付机构——确认款项进入您账户之时起算。

规则特意保持简单：金币必须仍然完整、未被触碰地留在您的钱包中。满足本政策条件时，我们会向原支付方式发起退款、取消该次购买，并将退款所涵盖的金币连同该次购买所赠送的奖励金币一并从您的钱包中移除。

24 小时期限过后，已购买的金币将不能再依据本政策取消或退款。但这些金币不会消失：只要您的账户处于活跃状态，它们就会一直留在您的钱包中。

## 4. 哪些情况下购买不可退款

一旦您金币余额的任何部分被使用，该购买即告最终且不可退款。无论金币是几分钟前还是几周前购买的、使用的是单枚金币还是整包金币，也无论购买是在应用内还是在我们网站上完成的，均适用此规则。

原因并非技术性的。已被使用的金币已经为他人提供了价值。当您送出虚拟礼物时，对方看到的是来自您的真实礼物；记入对方或通话中主播名下的价值对他们而言也是实实在在的。如果 Sigo 随后撤销该次购买，无辜的第三方——礼物的收件人或通过该通话获得收入的用户——将因与他们无关的决定而受损或被不公平地惩罚。因此规则很严格：如果您可能想要退款，就不要使用该次购买中的任何金币。

**导致购买不可退款的使用行为包括：**

- 在聊天、通话中或帖子中向其他用户赠送的虚拟礼物；
- 按接通分钟数扣除金币的语音和视频通话；
- 头像边框、解锁私密照片、个人资料推广以及其他需要金币的项目；
- 任何从您钱包中扣除金币的其他功能、奖励或附加项目。

## 5. 如果您不申请退款

申请退款是自愿的。如果您不申请，您的余额不会改变：已购买但未使用的金币仍留在您的 Sigo 钱包中，价值保持完整，并可随时用于其涵盖的功能。

只要您的账户状态正常，已购买的金币不会过期。奖励金币可能根据促销条款过期或被收回，因此最好在发放时指明的期限内使用。

您可以在应用的钱包部分查看当前余额以及购买、使用、送礼和退款记录。如果您不确定某次购买还剩多少金币，请在使用任何金币之前联系客服。

您可以在应用的钱包部分查看当前余额以及购买、使用、礼物和退款的历史记录。如果您不确定某次购买还剩多少金币，请在使用任何金币之前联系客服。

## 6. 奖励、促销和返现金币

促销金币、套餐奖励和返现是 Sigo 的赠予，而非购买。它们不具有现金价值，绝不会以现金退还，也不会转入其他账户。

当附带奖励金币的购买被退款时，为该次购买发放的奖励金币将与退款金币一并移除。如果部分奖励金币已被使用，Sigo 可以从退款金额中扣除其价值，或在促销条款有规定时拒绝退款，但始终在适用法律允许的范围内进行。

如果付款被撤销、提出拒付（chargeback）、银行或支付机构追回转账，或促销被滥用，奖励也可能被收回。

## 7. 如何申请取消或退款

退款由一个小型客服团队处理，每一项请求都会由专人审核。请按照以下步骤操作，以便您的请求得到及时处理。

对于通过银行或支付机构付款的网页购买，请提供对账单或确认消息中的订单号、金额、日期和付款参考号，而不是应用商店收据。切勿向我们发送完整的银行卡号、银行卡 PIN 码或网上银行密码。

## 8. 应用商店购买：处理与时限

Sigo 应用内的金币购买由 Apple 或 Google 处理，而不是由 Sigo 直接处理。因此，这些购买的退款也通过处理付款的商店退回：iOS 购买通过 Apple，Android 购买通过 Google。Sigo 无法将商店退款发送到其他银行卡、银行账户或其他钱包。在我们网站上通过银行或支付机构付款的购买在第 9 条中另行说明。

确认金币未被使用后，我们会在 2 个工作日内发起已批准的退款。款项显示在您账单上的时间取决于商店和您的银行，通常为 5–10 个工作日；某些支付方式可能需要更长时间。

如果商店要求您自行提交申请——例如通过 Apple 网站上的“报告问题”或 Google Play 的订单记录——我们会告诉您具体在哪里点击。您也可以随时直接联系商店；如果商店批准退款，所涵盖的金币将从您的钱包中移除。

退款通常以相同货币退回包含税费在内的扣款金额。您的银行收取的汇率差额不在 Sigo 的控制范围内。

## 9. 通过银行和支付机构办理的网页付款退款

如果您在我们网站上通过银行或支付机构支付金币，您的退款将沿同一支付路径退回。在我们确认该购买的金币未被使用并批准申请后，我们将向用于购买的原银行卡、银行账户或电子钱包发起退款。我们绝不会将退款发送到其他银行卡、IBAN、电子钱包或他人的账户。

经批准的网页退款将在确认金币未被使用后的 2 个工作日内发起。款项到账速度取决于您的银行和相关支付机构：银行卡退款通常需要 5–10 个工作日，银行转账最长可能需要 14 个工作日，尤其是经由中间银行转账时。您的银行可能会在款项记入您的可用余额之前将退款显示为待处理。

如果用于原付款的银行卡、银行账户或电子钱包已关闭、过期或无法接收退款，请联系客服。在核验您的身份和付款后，我们将商定安全的退款方式，通常是通过转账至您本人名下的银行账户。

Sigo 不会对经批准的购买退款收取费用。您自己的银行、发卡机构、卡组织或支付机构设定并保留的费用——例如货币兑换费或转账费——Sigo 无法退还。退款金额为所收取的金额（含税费），币种与原付款相同。

## 10. 拒付（chargeback）与银行争议

拒付（chargeback）是您向发卡机构或银行提出撤销银行卡或银行付款的请求。如果您在对账单上不认识来自 sigochat.com 或结账时显示的支付服务商的收费，请先联系 support@litxtech.com：大多数付款问题，包括重复或失败的收费，我们能更快解决。

对于网页付款，我们与处理付款的银行或支付机构以及相关卡组织合作，并提供审查争议所需的订单和交付记录。在拒付或银行调查进行期间，我们可能会暂时冻结争议金币或限制相关余额，并可在回应争议所必需的范围内与银行、支付机构和卡组织共享交易数据。

如果拒付裁定支持您，而该购买的金币已被使用，该购买中未使用的金币将被移除，且通过礼物或通话已经交付给其他用户的价值，可在法律允许的范围内从您的余额或账户中追回。提出拒付而不是联系我们不会使您的权利失效，本政策也不限制您的任何法定诉求。

## 11. 您的法定权利

本政策中的任何内容均不限制或排除您依据所居住国家/地区的强制性消费者保护法所享有的任何权利。24 小时规则是 Sigo 自愿作出的额外承诺，不替代也不减损您的法定权利。

如果强制性法律赋予您撤销数字购买的权利，该权利仍按该法律规定的条件和期限提供。如果本政策比法律更有利——例如为未使用金币提供 24 小时期限——则适用本政策。如果法律比本政策更有利，则适用法律。

无论您是在应用内购买金币，还是在我们网站上通过银行或持牌支付机构购买，这些权利同等适用。

## 12. 失败、重复或未经授权的购买

如果您已付款但金币一直未到账、同一套餐被重复扣款，或您不认识某笔购买，请立即通过 support@litxtech.com 联系客服。我们将与应用商店，或对于网页付款，与处理付款的银行或支付机构核实交易；如果购买未被交付，我们将恢复或退还金币。

如果您怀疑他人未经授权使用了您的账户或支付方式，请更改密码、在所有设备上退出登录并联系我们。如果金币尚未使用，我们通常可以协助退款并保护您的账户安全。

如果您的银行卡或银行账户被扣款，而您没有先联系我们而是提出拒付，我们将与应用商店、银行或支付机构以及相关卡组织合作。请注意，如果某个账户使用了后来被拒付的金币，在法律允许的范围内，Sigo 可暂停该账户并追回已交付给其他用户的礼物或通话的价值。

## 13. VIP 订阅及其他产品

VIP 是定期续订的订阅，而不是金币套餐。应用内购买由 App Store 或 Google Play 扣款和续订，取消订阅须通过同一商店进行——绝不能通过删除应用或账户来取消。

VIP 订阅的退款请求适用商店规则和强制性消费者保护法，我们的 VIP 页面说明了如何取消、管理和恢复购买。本取消与退款政策仅适用于金币，不改变您与订阅相关的任何权利。

## 14. 账户删除

删除您的 Sigo 账户将永久删除钱包、金币和购买记录。账户删除后，未使用的金币无法退款，因为相应余额已不存在、无法核实。

如果您希望就未使用的金币获得退款，请在删除账户之前、金币仍在钱包中时提出申请。

如果您通过银行或支付机构进行了网页购买，我们会在您的账户删除后仍按隐私政策所述保留会计、税务和争议处理所需的交易记录。

## 15. 身份验证与记录

为防止欺诈、保护客户，客服可能会要求您确认自己是 Sigo 账户以及购买所用支付方式的所有者——例如从与您账户关联的电子邮箱写信、提供订单号或遮盖了部分信息的收据/对账单副本，或回答安全问题。我们绝不会索要您的完整卡号、卡片 PIN 码、密码、一次性验证码或网上银行凭据，您也不应向任何人发送这些信息。

Sigo 会在处理退款、拒付以及法律、税务或会计义务所需的期间内，保留购买、使用、退款、银行和支付机构参考信息以及争议往来记录。个人数据的处理方式如我们的隐私政策所述。

## 16. 欺诈、滥用及本政策的变更

如果 Sigo 合理认为某项请求具有欺诈性或被滥用——例如对同一购买反复申请退款、伪造收据、滥用拒付、滥用银行转账或支付机构账户、转售金币、使用盗来的支付方式，或由未成年人或为未成年人进行的购买——Sigo 可拒绝退款，并在必要时暂停或关闭账户。

我们可能会更新本政策，以反映应用、商店、网页结账、支付机构或法律的变化。页面顶部的“更新”日期表示最新修订日期，您购买时生效的版本适用于该购买。重大变更会在生效前通过应用内或电子邮件通知。

本政策受英格兰和威尔士法律管辖，但不影响您居住地适用的强制性保护规定。

关于购买或本政策的问题请发送至 support@litxtech.com。Sigo 由 LITXTECH LTD 发行，公司编号 16745093，注册于英格兰和威尔士，地址：71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom。

## 申请退款的四个步骤

1. **从您注册的邮箱联系我们** — 请从与您 Sigo 账户关联的邮箱地址写信至 support@litxtech.com，或在应用中打开“设置 → 帮助”。对于网页购买，您也可以回复收到的付款确认邮件。来自未关联地址的请求无法核实。
2. **发送收据或订单详情** — 请附上您从 App Store 或 Google Play 收到的收据或订单号，或对于网页付款，提供银行或支付机构的订单号和付款确认，以及购买日期、套餐或金额，以及所使用的 Apple ID、Google 账户、电子邮箱地址或付款参考号。
3. **在我们回复前请勿使用金币** — 在请求处理期间请勿动用金币。如果在审核完成前使用了该购买中的任何金币，该购买将变为不可退款。
4. **接收决定与退款** — 我们会在 2 个工作日内回复。如果获批，我们将通过同一应用商店发起退款，或对于网页付款，通过同一银行或支付机构退回至您用于付款的银行卡、银行账户或电子钱包。款项将退回至您的原支付方式，应用商店和银行卡通常需要 5–10 个工作日，银行转账最长 14 个工作日，具体取决于您的银行。

> **欧盟和英国客户.** 如果您是欧盟或英国的消费者，您通常对数字内容购买享有 14 天的撤销权，除非在您事先明确同意并确认放弃撤销权的情况下已开始提供。我们针对未使用金币的 24 小时规则在这些权利之外另行适用，绝不会剥夺这些权利，无论通过应用商店购买还是通过银行或支付机构进行网页付款均如此。

## 对退款有疑问？

我们的客服团队会阅读每一条消息，并在 2 个工作日内回复。请从与您账户关联的电子邮箱写信给我们： support@litxtech.com

### 作为礼物送出的金币可以退款吗？

不可以。礼物一经送出即视为已使用，若撤回将使收件人受损。凡是已有金币被使用——用于礼物、通话或其他功能——的购买均不可退款。

### 我可以申请退款的期限是多久？

已购买但未使用的金币可在购买之日起 24 小时内退款。超过 24 小时后，该次购买不能再依据本政策取消或退款，但金币仍留在您的钱包中并继续可用。

### 如何为未使用的金币申请退款？

请从您的注册邮箱发邮件至 support@litxtech.com，附上 App Store 或 Google Play 的收据或订单号，或对于网页付款，附上银行或支付机构的订单号和付款确认、购买日期及套餐名称。在我们回复（通常 2 个工作日内）之前请勿使用金币。

### 如果我获得退款，奖励金币会怎样？

奖励、促销和返现金币不会以现金退还。购买被退款时，为该次购买发放的奖励金币将从您的钱包中移除；如果已被使用，其价值可能从退款金额中扣除。

### 退款需要多长时间？

经批准的退款我们会在 2 个工作日内发起。应用商店购买通过 App Store 或 Google Play 退回，通常需 5–10 个工作日。对于网页付款，我们通过同一银行或支付机构退款：银行卡通常 5–10 个工作日，转账最长 14 个工作日，具体取决于您的银行。

### 24 小时后金币还在钱包里，会消失吗？

不会。已购买但未使用的金币只要账户处于活跃状态就会留在您的钱包中，价值保持完整。只是不能再依据本政策兑换现金退款。

### 我可以在 sigochat.com 网站上用银行卡或银行转账购买金币吗？

可以。如果 sigochat.com 提供网页结账，您可以使用银行卡、银行转账或结账时显示的其他方式付款。款项由代表 Sigo 处理付款的银行或持牌支付机构收取，确认付款后金币将记入您的 Sigo 钱包。

### 通过银行的网页退款是如何进行的？

如果您在我们网站上付款且金币未被使用，我们将通过同一银行或支付机构退款至原银行卡、银行账户或电子钱包。我们绝不会退款至其他银行卡、IBAN 或他人。经批准的网页退款在 2 个工作日内发起。

### 退到银行或银行卡需要多长时间？

银行卡退款通常 5–10 个工作日到账，银行转账根据您的银行和中间银行最长可能需要 14 个工作日。您的银行可能会在款项入账前将退款显示为待处理。

### 可以把我的网页付款退到其他 IBAN 或银行卡吗？

不可以。退款始终退回原支付方式。如果该银行卡或账户已关闭，请联系客服；在核验您的身份和付款后，我们将商定安全的退款方式，通常是通过转账至您本人名下的银行账户。$rp_zh$),
  ('ms', 'Dasar Pembatalan & Bayaran Balik', $rp_ms$Dasar Pembatalan dan Pembayaran Balik ini menerangkan bila pembelian syiling Sigo boleh dibatalkan dan dibayar balik, cara peraturan 24 jam untuk syiling yang belum anda gunakan berfungsi, mengapa pembelian yang mana sebahagian syilingnya telah digunakan — untuk hadiah maya kepada pengguna lain, panggilan, atau ciri lain dalam aplikasi — tidak boleh dibayar balik, serta cara pembayaran balik berfungsi bagi syiling yang dibeli dalam aplikasi melalui App Store atau Google Play dan syiling yang dibeli di laman web kami melalui bank atau institusi pembayaran berlesen. Ia perlu dibaca bersama Terma Perkhidmatan kami.

**Versi ringkas**

- Syiling yang dibeli dan masih tidak terusik dalam dompet anda boleh dibatalkan dan dibayar balik dalam tempoh 24 jam dari tarikh pembelian.
- Sebaik sahaja mana-mana syiling daripada pembelian digunakan — hadiah maya kepada pengguna lain, panggilan suara atau video, bingkai, buka kunci foto, atau ciri lain — pembelian itu tidak lagi boleh dibayar balik.
- Pembayaran balik tidak akan diambil semula daripada penerima hadiah anda atau pengguna yang memperoleh pendapatan daripada panggilan. Itulah sebabnya syiling yang telah digunakan adalah muktamad.
- Jika anda tidak memohon pembayaran balik, syiling yang dibeli dan belum digunakan kekal dalam dompet Sigo anda dan boleh anda gunakan pada bila-bila masa.
- Syiling promosi, bonus dan cashback tiada nilai tunai dan tidak akan dibayar secara tunai.
- Pembayaran balik sentiasa kembali ke kaedah pembayaran asal — melalui App Store atau Google Play, atau melalui bank atau institusi pembayaran yang memproses pembayaran web anda — tidak pernah ke kad, akaun bank atau orang lain.

## 1. Skop dasar ini

Dasar ini terpakai kepada syiling maya yang dibeli dalam aplikasi mudah alih Sigo untuk iOS (App Store) dan Android (Google Play), serta syiling yang dibeli di laman web kami sigochat.com yang pembayarannya dikutip oleh bank atau institusi pembayaran berlesen, termasuk syiling promosi atau bonus yang diberikan atas pembelian tersebut. Ia tidak merangkumi langganan VIP atau produk kedai lain yang dibincangkan secara berasingan dalam bahagian 13.

Dalam dasar ini, “syiling yang dibeli” ialah syiling yang anda bayar; “syiling bonus” ialah syiling yang ditambah oleh Sigo sebagai promosi, bonus pakej atau rebat wang; “syiling terpakai” ialah syiling yang telah ditolak daripada dompet anda untuk sesuatu ciri, hadiah, panggilan atau item lain. Syiling Sigo ialah kredit maya prabayar tanpa nilai wang: tidak boleh dipindahkan kepada orang lain dan tidak boleh ditunaikan sebagai wang tunai.

## 2. Cara membayar: kedai aplikasi dan pembayaran bank web

Anda boleh membeli syiling Sigo melalui dua cara. Dalam aplikasi Sigo, pembelian diproses oleh App Store (iOS) atau Google Play (Android). Di laman web kami sigochat.com, pembelian syiling juga boleh dibayar dengan kad, pindahan bank atau kaedah lain yang ditunjukkan semasa pembayaran, yang dikutip oleh bank atau institusi pembayaran berlesen bagi pihak Sigo.

Apabila anda membayar di laman web kami, pembayaran dikendalikan oleh bank atau institusi pembayaran berlesen (contohnya penyedia perkhidmatan pembayaran, dompet elektronik atau penyedia kaedah pembayaran tempatan) yang bertindak bagi pihak Sigo. Nama bank atau institusi pembayaran tersebut mungkin muncul pada penyata kad atau bank anda bersama pesanan Sigo. Peranannya terhad kepada mengutip dan, jika perlu, membayar balik pembayaran anda; syiling dikreditkan ke dompet Sigo anda dan kekal tertakluk kepada dasar ini.

**Bergantung pada negara anda, pembayaran web di sigochat.com mungkin merangkumi:**

- pembayaran kad kredit dan debit (Visa, Mastercard dan rangkaian kad tempatan);
- pindahan bank dan pindahan bank segera yang ditawarkan semasa pembayaran;
- pembayaran melalui institusi pembayaran berlesen, dompet elektronik dan kaedah pembayaran tempatan;
- kaedah lain yang ditunjukkan sebagai tersedia semasa pembayaran di laman web kami.

## 3. Peraturan 24 jam untuk syiling yang belum digunakan

Jika anda telah membeli syiling dan tidak satu pun syiling daripada pembelian itu telah digunakan, anda boleh membatalkan pembelian dan memohon pembayaran balik dalam tempoh 24 jam dari tarikh pembelian, dikira sejak App Store atau Google Play — atau bagi pembayaran web, bank atau institusi pembayaran — mengesahkan pembayaran ke akaun anda.

Peraturannya sengaja dibuat mudah: syiling mesti masih berada di dompet anda, utuh dan belum disentuh. Apabila syarat dalam dasar ini dipenuhi, kami memulakan bayaran balik ke kaedah pembayaran asal, pembelian dibatalkan, dan syiling yang diliputi bayaran balik dibuang daripada dompet anda bersama syiling bonus yang dikreditkan untuk pembelian itu.

Selepas tempoh 24 jam tamat, syiling yang dibeli tidak lagi boleh dibatalkan dan dibayar balik di bawah dasar ini. Syiling tersebut tidak hilang: ia kekal di dompet anda selagi akaun anda aktif.

## 4. Bila pembelian tidak boleh dibayar balik

Sebaik sahaja mana-mana bahagian baki syiling anda digunakan, pembelian menjadi muktamad dan tidak boleh dibayar balik. Ini terpakai sama ada syiling dibeli beberapa minit atau beberapa minggu lalu, sama ada satu syiling atau keseluruhan pakej digunakan, dan sama ada pembelian dibuat dalam aplikasi atau di laman web kami.

Alasannya bukan perkara teknikal. Syiling yang digunakan sudah memberikan nilai kepada orang lain. Apabila anda menghantar hadiah maya, penerimanya melihat hadiah sebenar daripada anda; nilai yang dikreditkan kepadanya, atau kepada pencipta dalam panggilan, juga nyata bagi mereka. Jika Sigo kemudiannya membatalkan pembelian, pihak ketiga yang tidak bersalah — penerima hadiah atau pengguna yang memperoleh pendapatan daripada panggilan itu — akan dirugikan atau dihukum secara tidak adil atas keputusan yang tidak melibatkan mereka. Oleh itu peraturannya ketat: jangan gunakan apa-apa daripada pembelian jika anda mungkin mahukan bayaran balik.

**Penggunaan yang menjadikan pembelian tidak boleh dibayar balik termasuk:**

- hadiah maya yang dihantar kepada pengguna lain dalam sembang, semasa panggilan atau pada siaran;
- panggilan suara dan video, di mana syiling dicaj seminit masa bersambung;
- bingkai avatar, buka kunci foto peribadi, boost profil dan item lain yang berharga syiling;
- ciri, ganjaran atau tambahan lain yang menolak syiling daripada dompet anda.

## 5. Jika anda tidak meminta bayaran balik

Permintaan bayaran balik adalah pilihan. Jika anda tidak memintanya, baki anda tidak berubah: syiling yang dibeli dan belum digunakan kekal di dompet Sigo anda, nilainya kekal penuh, dan boleh digunakan pada bila-bila masa untuk ciri yang diliputinya.

Syiling yang dibeli tidak tamat tempoh selagi akaun anda dalam keadaan baik. Syiling bonus boleh tamat tempoh atau ditarik balik mengikut terma promosi, jadi sebaiknya gunakannya dalam tempoh yang dinyatakan semasa dikreditkan.

Anda boleh menyemak baki semasa dan sejarah pembelian, penggunaan, hadiah dan bayaran balik di bahagian dompet aplikasi. Jika anda tidak pasti berapa banyak syiling yang tinggal daripada pembelian tertentu, hubungi sokongan sebelum menggunakan apa-apa.

Anda boleh melihat baki semasa serta sejarah pembelian, penggunaan, hadiah dan pembayaran balik di bahagian dompet aplikasi. Jika anda tidak pasti berapa banyak syiling yang tinggal daripada pembelian tertentu, hubungi sokongan sebelum menggunakan apa-apa.

## 6. Syiling bonus, promosi dan rebat wang

Syiling promosi, bonus pakej dan rebat wang ialah hadiah daripada Sigo, bukan pembelian. Ia tidak mempunyai nilai wang, tidak pernah dibayar balik secara tunai, dan tidak dipindahkan ke akaun lain.

Apabila pembelian yang menghasilkan syiling bonus dibayar balik, syiling bonus yang dikreditkan untuknya dibuang bersama syiling yang dibayar balik. Jika sebahagian syiling bonus sudah digunakan, Sigo boleh menolak nilainya daripada jumlah yang boleh dibayar balik, atau menolak bayaran balik jika terma promosi menyatakan demikian, sentiasa dalam had undang-undang yang terpakai.

Bonus juga boleh ditarik balik jika pembayaran diterbalikkan, chargeback difailkan, bank atau institusi pembayaran menarik balik pindahan, atau promosi disalahgunakan.

## 7. Cara meminta pembatalan atau bayaran balik

Bayaran balik dikendalikan oleh pasukan sokongan yang kecil dan setiap permintaan disemak oleh manusia. Ikut langkah berikut supaya permintaan anda diproses tanpa kelewatan.

Bagi pembelian web yang dibayar melalui bank atau institusi pembayaran, sertakan nombor pesanan, jumlah, tarikh dan rujukan pembayaran yang tertera pada penyata atau mesej pengesahan, bukannya resit kedai. Jangan sekali-kali menghantar nombor kad penuh, PIN kad atau kata laluan perbankan internet anda kepada kami.

## 8. Pembelian kedai aplikasi: pemprosesan dan tempoh

Pembelian syiling dalam aplikasi Sigo diproses oleh Apple atau Google, bukan terus oleh Sigo. Oleh itu pembayaran balik pembelian tersebut juga kembali melalui kedai yang memproses pembayaran: Apple untuk pembelian iOS dan Google untuk pembelian Android. Sigo tidak boleh menghantar pembayaran balik kedai ke kad, akaun bank atau dompet lain. Pembelian yang dibayar di laman web kami melalui bank atau institusi pembayaran dibincangkan secara berasingan dalam bahagian 9.

Kami memulakan bayaran balik yang diluluskan dalam 2 hari bekerja selepas mengesahkan syiling belum digunakan. Tempoh sehingga wang muncul dalam penyata anda bergantung kepada kedai dan bank anda, biasanya 5–10 hari bekerja; sesetengah kaedah pembayaran mengambil masa lebih lama.

Jika kedai memerlukan anda menghantar permintaan sendiri — contohnya melalui “Laporkan Masalah” di laman web Apple atau sejarah pesanan Google Play — kami akan memberitahu dengan tepat di mana perlu diklik. Anda juga boleh menghubungi kedai sendiri pada bila-bila masa; jika kedai meluluskan bayaran balik, syiling yang diliputi akan dibuang daripada dompet anda.

Bayaran balik biasanya dikembalikan dalam mata wang yang sama dan sejumlah amaun yang dicaj termasuk cukai. Perbezaan kadar pertukaran yang dikenakan oleh bank anda di luar kawalan Sigo.

## 9. Pembayaran balik pembayaran web melalui bank dan institusi pembayaran

Jika anda membayar syiling di laman web kami melalui bank atau institusi pembayaran, pembayaran balik anda dihantar semula melalui laluan pembayaran yang sama. Selepas kami mengesahkan bahawa syiling daripada pembelian itu belum digunakan dan meluluskan permintaan, kami memulakan pembayaran balik ke kad, akaun bank atau dompet elektronik asal yang digunakan untuk pembelian. Kami tidak pernah menghantar pembayaran balik ke kad, IBAN, dompet elektronik atau akaun orang lain.

Kami memulakan pembayaran balik web yang diluluskan dalam tempoh 2 hari bekerja selepas mengesahkan syiling belum digunakan. Berapa cepat dana tiba kepada anda bergantung pada bank anda dan institusi pembayaran yang terlibat: pembayaran balik ke kad biasanya 5–10 hari bekerja, dan pindahan bank boleh mengambil masa sehingga 14 hari bekerja, terutamanya jika pembayaran melalui bank perantara. Bank anda mungkin menunjukkan pembayaran balik sebagai belum selesai sebelum dana dikreditkan ke baki tersedia anda.

Jika kad, akaun bank atau dompet elektronik yang digunakan untuk pembayaran asal telah ditutup, tamat tempoh, atau tidak dapat menerima pembayaran balik, hubungi sokongan. Selepas kami mengesahkan identiti dan pembayaran anda, kami akan bersetuju cara selamat untuk memulangkan dana, biasanya melalui pindahan ke akaun bank atas nama anda sendiri.

Sigo tidak mengenakan bayaran untuk pembayaran balik pembelian yang diluluskan. Bayaran yang dikenakan dan disimpan oleh bank, pengeluar kad, rangkaian kad atau institusi pembayaran anda sendiri — seperti bayaran penukaran mata wang atau bayaran pindahan — tidak boleh dibayar balik oleh Sigo. Pembayaran balik adalah bagi jumlah yang dicaj termasuk cukai, dalam mata wang yang sama seperti pembayaran asal.

## 10. Chargeback dan pertikaian bank

Chargeback ialah permintaan yang anda buat kepada pengeluar kad atau bank anda untuk membalikkan pembayaran kad atau bank. Jika anda tidak mengenali caj pada penyata anda daripada sigochat.com atau penyedia pembayaran yang ditunjukkan semasa pembayaran, hubungi support@litxtech.com terlebih dahulu: kebanyakan masalah pembayaran, termasuk caj berganda atau gagal, lebih cepat kami selesaikan.

Bagi pembayaran web, kami bekerjasama dengan bank atau institusi pembayaran yang memproses pembayaran dan rangkaian kad yang berkaitan, serta memberikan rekod pesanan dan penghantaran yang diperlukan untuk menyemak pertikaian. Semasa chargeback atau siasatan bank terbuka, kami boleh menahan sementara syiling yang dipertikaikan atau mengehadkan baki berkaitan, dan boleh berkongsi data transaksi dengan bank, institusi pembayaran dan rangkaian kad setakat yang diperlukan untuk menjawab pertikaian.

Jika chargeback diputuskan memihak kepada anda bagi pembelian yang syilingnya telah digunakan, syiling yang belum digunakan daripada pembelian itu akan dibuang, dan nilai yang telah diberikan kepada pengguna lain melalui hadiah atau panggilan boleh dituntut semula daripada baki atau akaun anda setakat yang dibenarkan oleh undang-undang. Membuat chargeback dan bukannya menghubungi kami tidak menghapuskan hak anda, dan dasar ini tidak mengehadkan sebarang hak undang-undang yang anda miliki.

## 11. Hak undang-undang anda

Tiada apa-apa dalam dasar ini yang mengehadkan atau membatalkan hak yang anda miliki di bawah undang-undang perlindungan pengguna yang wajib di negara tempat anda tinggal. Peraturan 24 jam ialah komitmen tambahan yang bersifat sukarela daripada Sigo; ia tidak menggantikan atau mengurangkan hak undang-undang anda.

Jika undang-undang wajib memberi anda hak untuk membatalkan pembelian digital, hak itu tetap tersedia mengikut syarat dan tempoh yang ditetapkan oleh undang-undang tersebut. Jika dasar ini lebih menguntungkan daripada undang-undang — contohnya dengan memberi 24 jam untuk syiling yang belum digunakan — dasar inilah yang terpakai. Jika undang-undang lebih menguntungkan daripada dasar ini, undang-undang yang terpakai.

Hak-hak ini terpakai sama rata sama ada anda membeli syiling dalam aplikasi atau di laman web kami melalui bank atau institusi pembayaran berlesen.

## 12. Pembelian gagal, berganda atau tanpa kebenaran

Jika anda telah membayar tetapi syiling tidak pernah tiba, pakej yang sama dicaj dua kali, atau anda tidak mengenali pembelian, hubungi sokongan di support@litxtech.com dengan segera. Kami akan menyemak transaksi dengan kedai atau, bagi pembayaran web, dengan bank atau institusi pembayaran yang memprosesnya dan, jika pembelian tidak dihantar, memulihkan atau membayar balik syiling.

Jika anda mengesyaki orang lain menggunakan akaun atau kaedah pembayaran anda tanpa kebenaran, tukar kata laluan, log keluar daripada semua peranti dan hubungi kami. Jika syiling belum digunakan, kami biasanya boleh membantu membayar balik dan melindungi akaun.

Jika kad atau akaun bank anda dicaj dan anda memfailkan chargeback dan bukannya menghubungi kami terlebih dahulu, kami akan bekerjasama dengan kedai, bank atau institusi pembayaran, dan rangkaian kad yang berkaitan. Ambil perhatian bahawa jika sesuatu akaun telah menggunakan syiling yang kemudiannya di-chargeback, Sigo boleh menggantung akaun dan menuntut semula nilai hadiah atau panggilan yang telah diberikan kepada pengguna lain, setakat yang dibenarkan oleh undang-undang.

## 13. Langganan VIP dan produk lain

VIP ialah langganan berulang, bukan pakej syiling. Pembelian dalam aplikasi dicaj dan diperbaharui oleh App Store atau Google Play, dan langganan dibatalkan melalui kedai yang sama — tidak pernah dengan memadam aplikasi atau akaun anda.

Permintaan bayaran balik untuk langganan VIP dikawal oleh peraturan kedai dan undang-undang perlindungan pengguna yang terpakai, dan halaman VIP kami menerangkan cara membatalkan, mengurus dan memulihkan pembelian. Dasar Pembatalan & Bayaran Balik ini hanya terpakai untuk syiling dan tidak mengubah hak anda berkaitan langganan.

## 14. Pemadaman akaun

Memadam akaun Sigo anda akan memadam dompet, syiling dan sejarah pembelian secara kekal. Syiling yang belum digunakan tidak boleh dibayar balik selepas akaun dipadam, kerana bakinya sudah tiada untuk disahkan.

Jika anda mahu bayaran balik untuk syiling yang belum digunakan, hantar permintaan sebelum memadam akaun anda, semasa syiling masih berada di dompet.

Jika anda membuat pembelian web melalui bank atau institusi pembayaran, kami menyimpan rekod transaksi yang diperlukan untuk perakaunan, cukai dan pertikaian walaupun selepas akaun anda dipadam, seperti yang diterangkan dalam Dasar Privasi kami.

## 15. Pengesahan identiti dan rekod

Untuk melindungi pelanggan daripada penipuan, sokongan boleh meminta anda mengesahkan bahawa anda ialah pemilik akaun Sigo dan kaedah pembayaran yang digunakan dalam pembelian — contohnya dengan menulis daripada alamat e-mel yang dipautkan ke akaun anda, memberikan nombor pesanan atau salinan resit/penyata yang dilitupi sebahagiannya, atau menjawab soalan keselamatan. Kami tidak pernah meminta nombor kad penuh, PIN kad, kata laluan, kod sekali guna atau kelayakan perbankan internet anda, dan anda tidak sepatutnya menghantarnya kepada sesiapa.

Sigo menyimpan rekod pembelian, penggunaan, pembayaran balik, rujukan bank dan institusi pembayaran, serta surat-menyurat pertikaian selama yang diperlukan untuk mengendalikan pembayaran balik, chargeback dan kewajipan undang-undang, cukai atau perakaunan. Data peribadi diproses seperti yang diterangkan dalam Dasar Privasi kami.

## 16. Penipuan, penyalahgunaan dan perubahan dasar ini

Sigo boleh menolak pembayaran balik dan, jika perlu, menggantung atau menutup akaun jika Sigo secara munasabah percaya permintaan itu adalah penipuan atau salah guna — contohnya permintaan berulang bagi pembelian yang sama, resit palsu, penyalahgunaan chargeback, penyalahgunaan pindahan bank atau akaun institusi pembayaran, penjualan semula syiling, penggunaan kaedah pembayaran curi, atau pembelian oleh atau untuk kanak-kanak bawah umur.

Kami boleh mengemas kini dasar ini untuk mencerminkan perubahan pada aplikasi, kedai, pembayaran web, institusi pembayaran atau undang-undang. Tarikh “Dikemas kini” di bahagian atas halaman ini menunjukkan semakan terkini, dan versi yang berkuat kuasa semasa anda membeli adalah versi yang terpakai kepada pembelian tersebut. Perubahan penting diumumkan dalam aplikasi atau melalui e-mel sebelum berkuat kuasa.

Dasar ini dikawal oleh undang-undang England dan Wales, tanpa menjejaskan perlindungan wajib yang terpakai kepada anda di tempat tinggal anda.

Soalan tentang pembelian atau dasar ini boleh dihantar ke support@litxtech.com. Sigo diterbitkan oleh LITXTECH LTD, nombor syarikat 16745093, berdaftar di England dan Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.

## Empat langkah untuk meminta bayaran balik

1. **Hubungi kami dari e-mel berdaftar anda** — Tulis kepada support@litxtech.com daripada alamat e-mel yang dipautkan ke akaun Sigo anda, atau buka Tetapan → Bantuan dalam aplikasi. Bagi pembelian web anda juga boleh membalas e-mel pengesahan pembayaran yang anda terima. Permintaan daripada alamat yang tidak berkaitan tidak dapat disahkan.
2. **Hantar resit atau butiran pesanan** — Sertakan resit atau nombor pesanan yang anda terima daripada App Store atau Google Play atau, bagi pembayaran web, nombor pesanan dan pengesahan pembayaran daripada bank atau institusi pembayaran, bersama tarikh pembelian, pakej atau jumlah, serta Apple ID, akaun Google, alamat e-mel atau rujukan pembayaran yang digunakan.
3. **Jangan gunakan syiling sehingga kami membalas** — Biarkan syiling tidak disentuh semasa permintaan terbuka. Jika mana-mana syiling daripada pembelian digunakan sebelum semakan selesai, pembelian itu menjadi tidak boleh dibayar balik.
4. **Terima keputusan dan pembayaran balik** — Kami membalas dalam tempoh 2 hari bekerja. Jika diluluskan, kami memulakan pembayaran balik melalui kedai yang sama atau, bagi pembayaran web, menghantarnya semula melalui bank atau institusi pembayaran yang sama ke kad, akaun bank atau dompet elektronik yang anda gunakan untuk membayar. Dana kembali ke kaedah pembayaran asal anda, biasanya dalam 5–10 hari bekerja untuk kedai dan kad serta sehingga 14 hari bekerja untuk pindahan bank, bergantung pada bank anda.

> **Pelanggan EU dan UK.** Jika anda pengguna di Kesatuan Eropah atau United Kingdom, anda biasanya mempunyai 14 hari untuk membatalkan pembelian kandungan digital, kecuali penyediaan bermula dengan persetujuan jelas anda terlebih dahulu dan pengakuan bahawa hak pembatalan anda terjejas. Peraturan 24 jam kami untuk syiling yang belum digunakan berjalan di samping hak-hak tersebut dan tidak pernah menghapuskannya, sama ada bagi pembelian kedai aplikasi atau pembayaran web melalui bank atau institusi pembayaran.

## Ada soalan tentang bayaran balik?

Pasukan sokongan kami membaca setiap mesej dan membalas dalam 2 hari bekerja. Tulis kepada kami dari e-mel yang dipautkan pada akaun anda: support@litxtech.com

### Bolehkah saya mendapat bayaran balik untuk syiling yang sudah saya hantar sebagai hadiah?

Tidak. Hadiah digunakan semasa dihantar, dan penerimanya akan dirugikan jika ditarik balik. Pembelian yang sudah mempunyai syiling digunakan — untuk hadiah, panggilan atau ciri lain — tidak boleh dibayar balik.

### Berapa lama saya boleh meminta bayaran balik?

Syiling yang dibeli dan belum digunakan boleh dibayar balik dalam 24 jam dari tarikh pembelian. Selepas 24 jam, pembelian tidak lagi boleh dibatalkan atau dibayar balik di bawah dasar ini, tetapi syiling kekal di dompet anda dan masih boleh digunakan.

### Bagaimana cara meminta bayaran balik untuk syiling yang belum digunakan?

E-mel support@litxtech.com daripada alamat berdaftar anda dengan resit atau nombor pesanan daripada App Store atau Google Play atau, bagi pembayaran web, nombor pesanan dan pengesahan pembayaran daripada bank atau institusi pembayaran anda, tarikh pembelian dan nama pakej. Jangan gunakan syiling sehingga kami membalas, biasanya dalam 2 hari bekerja.

### Apa yang berlaku kepada syiling bonus jika saya mendapat bayaran balik?

Syiling bonus, promosi dan rebat wang tidak dibayar balik secara tunai. Apabila pembelian dibayar balik, syiling bonus yang dikreditkan untuknya dibuang daripada dompet anda; jika sudah digunakan, nilainya boleh ditolak daripada bayaran balik.

### Berapa lama bayaran balik diproses?

Kami memulakan pembayaran balik yang diluluskan dalam tempoh 2 hari bekerja. Bagi pembelian kedai aplikasi, dana kembali melalui App Store atau Google Play, biasanya dalam 5–10 hari bekerja. Bagi pembayaran web, kami menghantar pembayaran balik melalui bank atau institusi pembayaran yang sama: kad biasanya 5–10 hari bekerja dan pindahan bank sehingga 14 hari bekerja, bergantung pada bank anda.

### Syiling saya masih di dompet selepas 24 jam. Adakah ia akan hilang?

Tidak. Syiling yang dibeli dan belum digunakan kekal di dompet anda selagi akaun aktif dan nilainya kekal penuh. Ia hanya tidak lagi boleh ditukar dengan bayaran balik tunai di bawah dasar ini.

### Bolehkah saya membeli syiling di laman web sigochat.com dengan kad atau pindahan bank?

Boleh. Jika pembayaran web tersedia di sigochat.com, anda boleh membayar dengan kad, pindahan bank atau kaedah lain yang ditunjukkan semasa pembayaran. Pembayaran dikutip oleh bank atau institusi pembayaran berlesen yang memprosesnya bagi Sigo, dan syiling dikreditkan ke dompet Sigo anda setelah pembayaran disahkan.

### Bagaimana pembayaran balik web melalui bank berfungsi?

Jika anda membayar di laman web kami dan syiling belum digunakan, kami menghantar pembayaran balik melalui bank atau institusi pembayaran yang sama ke kad, akaun bank atau dompet elektronik asal. Kami tidak pernah membayar balik ke kad, IBAN atau orang lain. Pembayaran balik web yang diluluskan dimulakan dalam tempoh 2 hari bekerja.

### Berapa lama pembayaran balik ke bank atau kad?

Pembayaran balik ke kad biasanya tiba dalam 5–10 hari bekerja, dan pindahan bank boleh mengambil masa sehingga 14 hari bekerja bergantung pada bank anda dan bank perantara. Bank anda mungkin menunjukkan pembayaran balik sebagai belum selesai sebelum dana dikreditkan.

### Bolehkah anda membayar balik pembayaran web saya ke IBAN atau kad lain?

Tidak. Pembayaran balik sentiasa kembali ke kaedah pembayaran asal. Jika kad atau akaun itu telah ditutup, hubungi sokongan; selepas kami mengesahkan identiti dan pembayaran anda, kami akan bersetuju cara selamat untuk memulangkan dana, biasanya melalui pindahan ke akaun bank atas nama anda sendiri.$rp_ms$),
  ('fa', 'سیاست لغو و بازپرداخت', $rp_fa$این سیاست لغو و بازپرداخت توضیح می‌دهد که خرید سکه‌های Sigo چه زمانی قابل لغو و بازپرداخت است، قاعده ۲۴ ساعت برای سکه‌هایی که هنوز استفاده نکرده‌اید چگونه عمل می‌کند، چرا خریدی که حتی یک سکه آن استفاده شده باشد — برای هدیه مجازی به کاربر دیگر، تماس یا سایر قابلیت‌های برنامه — قابل بازپرداخت نیست، و بازپرداخت سکه‌هایی که در برنامه از طریق App Store یا Google Play خریده شده‌اند و سکه‌هایی که در وب‌سایت ما از طریق بانک یا مؤسسه پرداخت دارای مجوز خریده شده‌اند چگونه انجام می‌شود. این سیاست باید همراه با شرایط استفاده ما خوانده شود.

**خلاصه کوتاه**

- سکه‌های خریداری‌شده که هنوز دست‌نخورده در کیف پول شما هستند، تا ۲۴ ساعت از تاریخ خرید قابل لغو و بازپرداخت هستند.
- به محض اینکه حتی یک سکه از یک خرید استفاده شود — هدیه مجازی به کاربر دیگر، تماس صوتی یا تصویری، قاب، باز کردن عکس یا قابلیت دیگری در برنامه — آن خرید دیگر قابل بازپرداخت نیست.
- بازپرداخت هرگز از کسی که هدیه شما را دریافت کرده یا از کاربری که از تماس درآمد کسب کرده پس گرفته نمی‌شود. به همین دلیل سکه‌های مصرف‌شده قطعی هستند.
- اگر درخواست بازپرداخت نکنید، سکه‌های خریداری‌شده و استفاده‌نشده در کیف پول Sigo شما باقی می‌مانند و هر زمان می‌توانید از آن‌ها استفاده کنید.
- سکه‌های تبلیغاتی، پاداش و بازگشت وجه هیچ ارزش نقدی ندارند و هرگز به صورت نقدی پرداخت نمی‌شوند.
- بازپرداخت همیشه به روش پرداخت اصلی بازگردانده می‌شود — از طریق App Store یا Google Play، یا از طریق بانک یا مؤسسه پرداختی که پرداخت وب شما را انجام داده است — هرگز به کارت، حساب بانکی یا فرد دیگر.

## ۱. دامنه این سیاست

این سیاست برای سکه‌های مجازی خریداری‌شده در برنامه موبایل Sigo برای iOS (App Store) و Android (Google Play) و همچنین سکه‌هایی که در وب‌سایت ما sigochat.com خریداری می‌شوند و بانک یا مؤسسه پرداخت دارای مجوز وجه آن را دریافت می‌کند — از جمله سکه‌های تبلیغاتی یا پاداشی که همراه این خرید داده می‌شود — اعمال می‌شود. اشتراک VIP یا سایر محصولات فروشگاه را شامل نمی‌شود که به طور جداگانه در بخش ۱۳ درباره آن‌ها صحبت شده است.

در این سیاست، «سکه خریداری‌شده» سکه‌ای است که برای آن پول پرداخت کرده‌اید؛ «سکه پاداشی» سکه‌ای است که Sigo به عنوان تبلیغ، پاداش بسته یا بازگشت وجه اضافه کرده است؛ «سکه مصرف‌شده» سکه‌ای است که برای یک قابلیت، هدیه، تماس یا مورد دیگر از کیف پول شما کسر شده است. سکه‌های Sigo اعتبار مجازی پیش‌پرداخت بدون ارزش پولی است: قابل انتقال به شخص دیگر نیست و نمی‌توان آن را به پول نقد تبدیل کرد.

## ۲. روش‌های پرداخت: فروشگاه‌های برنامه و پرداخت‌های بانکی وب

می‌توانید سکه‌های Sigo را به دو روش بخرید. در برنامه Sigo، خرید توسط App Store (iOS) یا Google Play (Android) پردازش می‌شود. در وب‌سایت ما sigochat.com نیز می‌توان سکه را با کارت، حواله بانکی یا روش‌های دیگری که هنگام پرداخت نمایش داده می‌شود پرداخت کرد؛ وجه این پرداخت‌ها توسط بانک یا مؤسسه پرداخت دارای مجوز که به نمایندگی از Sigo عمل می‌کند دریافت می‌شود.

وقتی در وب‌سایت ما پرداخت می‌کنید، پرداخت توسط بانک یا مؤسسه پرداخت دارای مجوز (مانند ارائه‌دهنده خدمات پرداخت، کیف پول الکترونیکی یا ارائه‌دهنده روش پرداخت محلی) که به نمایندگی از Sigo عمل می‌کند انجام می‌شود. نام این بانک یا مؤسسه پرداخت ممکن است همراه با سفارش Sigo در صورت‌حساب کارت یا بانک شما ظاهر شود. نقش آن‌ها محدود به دریافت وجه و در صورت نیاز بازپرداخت به شماست؛ سکه‌ها به کیف پول Sigo شما واریز می‌شوند و همچنان تابع این سیاست هستند.

**بسته به کشور شما، پرداخت‌های وب در sigochat.com می‌تواند شامل موارد زیر باشد:**

- پرداخت با کارت اعتباری و نقدی (Visa، Mastercard و شبکه‌های کارت محلی)؛
- حواله بانکی و حواله بانکی فوری که هنگام پرداخت ارائه می‌شود؛
- پرداخت از طریق مؤسسه‌های پرداخت دارای مجوز، کیف‌های پول الکترونیکی و روش‌های پرداخت محلی؛
- هر روش دیگری که هنگام پرداخت در وب‌سایت ما به عنوان روش در دسترس نمایش داده شود.

## ۳. قاعده ۲۴ ساعت برای سکه‌های استفاده‌نشده

اگر سکه خریده‌اید و هیچ‌یک از سکه‌های آن خرید استفاده نشده است، می‌توانید ظرف ۲۴ ساعت از تاریخ خرید خرید را لغو کرده و درخواست بازپرداخت بدهید؛ این ۲۴ ساعت از زمانی محاسبه می‌شود که App Store یا Google Play — یا در پرداخت وب، بانک یا مؤسسه پرداخت — پرداخت را به حساب شما تأیید کند.

قاعده عمداً ساده است: سکه‌ها باید هنوز کامل و دست‌نخورده در کیف پول شما باشند. در صورت احراز شرایط این سیاست، ما بازپرداخت به روش پرداخت اصلی را آغاز می‌کنیم، خرید لغو می‌شود و سکه‌های مشمول بازپرداخت همراه با سکه‌های پاداشی که برای آن خرید اعتبار گرفته‌اند از کیف پول شما حذف می‌شوند.

پس از پایان دوره ۲۴ ساعته، سکه‌های خریداری‌شده دیگر بر اساس این سیاست قابل لغو و بازپرداخت نیستند. اما این سکه‌ها از بین نمی‌روند: تا زمانی که حساب شما فعال است، در کیف پول شما باقی می‌مانند.

## ۴. چه زمانی خرید قابل بازپرداخت نیست

به محض اینکه بخشی از موجودی سکه‌های شما مصرف شود، خرید قطعی شده و قابل بازپرداخت نیست. این موضوع فرقی نمی‌کند که سکه‌ها چند دقیقه پیش یا چند هفته پیش خریده شده باشند، یک سکه مصرف شده باشد یا کل بسته، و خرید در برنامه انجام شده باشد یا در وب‌سایت ما.

دلیل آن فنی نیست. سکه مصرف‌شده پیش از این به شخص دیگری ارزش رسانده است. وقتی هدیه مجازی می‌فرستید، دریافت‌کننده هدیه واقعی از شما را می‌بیند؛ ارزشی که به او یا به سازنده در تماس اعتبار می‌گیرد نیز برای آن‌ها واقعی است. اگر Sigo پس از آن خرید را لغو کند، شخص ثالث بی‌گناه — دریافت‌کننده هدیه یا کاربری که از آن تماس درآمد کسب کرده — به دلیل تصمیمی که در آن نقشی نداشته متضرر یا به ناحق مجازات می‌شود. بنابراین قاعده سخت‌گیرانه است: اگر ممکن است بازپرداخت بخواهید، از این خرید هیچ‌چیز مصرف نکنید.

**مصرف‌هایی که خرید را غیرقابل بازپرداخت می‌کنند از جمله:**

- هدیه‌های مجازی ارسال‌شده به کاربر دیگر در چت، حین تماس یا در پست‌ها؛
- تماس‌های صوتی و تصویری که در آن‌ها به ازای هر دقیقه اتصال سکه کسر می‌شود؛
- قاب آواتار، باز کردن عکس‌های خصوصی، تقویت پروفایل و سایر مواردی که قیمتشان سکه است؛
- هر قابلیت، پاداش یا افزونه دیگری که از کیف پول شما سکه کسر می‌کند.

## ۵. اگر درخواست بازپرداخت نکنید

درخواست بازپرداخت اختیاری است. اگر درخواست نکنید، موجودی شما تغییری نمی‌کند: سکه‌های خریداری‌شده و استفاده‌نشده در کیف پول Sigo شما باقی می‌مانند، ارزششان کامل می‌ماند و هر زمان می‌توانید برای قابلیت‌های مشمول از آن‌ها استفاده کنید.

سکه‌های خریداری‌شده تا زمانی که حساب شما سالم باشد منقضی نمی‌شوند. سکه‌های پاداشی ممکن است طبق شرایط تبلیغاتی منقضی یا پس گرفته شوند، بنابراین بهتر است آن‌ها را در بازه‌ای که هنگام اعتبار اعلام شده استفاده کنید.

می‌توانید موجودی فعلی و تاریخچه خرید، مصرف، هدیه و بازپرداخت را در بخش کیف پول برنامه ببینید. اگر مطمئن نیستید از یک خرید خاص چه مقدار سکه باقی مانده، پیش از مصرف هر چیزی با پشتیبانی تماس بگیرید.

می‌توانید موجودی فعلی و تاریخچه خرید، مصرف، هدیه و بازپرداخت را در بخش کیف پول برنامه ببینید. اگر مطمئن نیستید از یک خرید خاص چند سکه باقی مانده است، پیش از مصرف هر سکه‌ای با پشتیبانی تماس بگیرید.

## ۶. سکه‌های پاداشی، تبلیغاتی و بازگشت وجه

سکه‌های تبلیغاتی، پاداش بسته و بازگشت وجه هدیه‌ای از Sigo هستند، نه خرید. این سکه‌ها ارزش پولی ندارند، هرگز به صورت نقدی بازپرداخت نمی‌شوند و به حساب دیگری منتقل نمی‌شوند.

هنگامی که خریدی که سکه پاداشی تولید کرده بازپرداخت شود، سکه‌های پاداشی اعتبارگرفته برای آن همراه با سکه‌های بازپرداخت‌شده حذف می‌شوند. اگر بخشی از سکه‌های پاداشی مصرف شده باشد، Sigo می‌تواند ارزش آن را از مبلغ قابل بازپرداخت کسر کند، یا در صورتی که شرایط تبلیغاتی چنین مقرر کند بازپرداخت را رد کند، و این کار همواره در محدوده قانون قابل اجرا انجام می‌شود.

پاداش‌ها همچنین ممکن است در صورت برگشت پرداخت، ثبت چارج‌بک (chargeback)، پس گرفتن حواله توسط بانک یا مؤسسه پرداخت، یا سوءاستفاده از یک پیشنهاد تبلیغاتی، پس گرفته شوند.

## ۷. نحوه درخواست لغو یا بازپرداخت

بازپرداخت‌ها توسط یک تیم پشتیبانی کوچک انجام می‌شود و هر درخواست توسط یک انسان بررسی می‌گردد. برای اینکه درخواست شما بدون تأخیر پردازش شود، مراحل زیر را دنبال کنید.

برای خریدی که در وب از طریق بانک یا مؤسسه پرداخت انجام شده است، به جای رسید فروشگاه، شماره سفارش، مبلغ، تاریخ و کد مرجع پرداخت را که در صورت‌حساب بانکی یا پیام تأیید آمده است ارائه دهید. هرگز شماره کامل کارت، رمز PIN کارت یا رمز عبور بانکداری اینترنتی خود را برای ما نفرستید.

## ۸. خریدهای فروشگاه برنامه: پردازش و مدت زمان

خرید سکه در برنامه Sigo توسط Apple یا Google انجام می‌شود، نه مستقیماً توسط Sigo. بنابراین بازپرداخت این خریدها نیز از همان فروشگاهی بازمی‌گردد که پرداخت را انجام داده است: Apple برای خریدهای iOS و Google برای خریدهای Android. Sigo نمی‌تواند بازپرداخت فروشگاه را به کارت، حساب بانکی یا کیف پول دیگری بفرستد. خریدهایی که در وب‌سایت ما از طریق بانک یا مؤسسه پرداخت انجام می‌شود به طور جداگانه در بخش ۹ بررسی شده است.

ما بازپرداخت‌های تأییدشده را ظرف ۲ روز کاری پس از اطمینان از مصرف‌نشدن سکه‌ها آغاز می‌کنیم. زمان نمایش پول در صورت‌حساب شما به فروشگاه و بانک شما بستگی دارد و معمولاً ۵ تا ۱۰ روز کاری است؛ برخی روش‌های پرداخت بیشتر طول می‌کشند.

اگر فروشگاه از شما بخواهد خودتان درخواست را ثبت کنید — مثلاً از طریق «گزارش مشکل» در وب‌سایت Apple یا تاریخچه سفارش‌های Google Play — دقیقاً به شما می‌گوییم کجا را کلیک کنید. همچنین می‌توانید هر زمان مستقیماً با فروشگاه تماس بگیرید؛ اگر فروشگاه بازپرداخت را تأیید کند، سکه‌های مشمول از کیف پول شما حذف می‌شوند.

بازپرداخت معمولاً به همان ارز و به همان مبلغ کسرشده شامل مالیات انجام می‌شود. تفاوت نرخ ارز اعمال‌شده توسط بانک شما خارج از کنترل Sigo است.

## ۹. بازپرداخت پرداخت‌های وب از طریق بانک و مؤسسه پرداخت

اگر سکه را در وب‌سایت ما از طریق بانک یا مؤسسه پرداخت پرداخت کرده باشید، بازپرداخت شما از همان مسیر پرداخت بازگردانده می‌شود. پس از اینکه تأیید کردیم سکه‌های آن خرید استفاده نشده‌اند و درخواست را پذیرفتیم، بازپرداخت را به همان کارت، حساب بانکی یا کیف پول الکترونیکی اصلی که برای خرید استفاده شده بود آغاز می‌کنیم. ما هرگز بازپرداخت را به کارت، شماره شبا (IBAN)، کیف پول الکترونیکی یا حساب شخص دیگری نمی‌فرستیم.

بازپرداخت‌های وب تأییدشده را ظرف ۲ روز کاری پس از تأیید استفاده‌نشده بودن سکه‌ها آغاز می‌کنیم. سرعت رسیدن پول به شما به بانک و مؤسسه پرداخت مرتبط بستگی دارد: بازپرداخت به کارت معمولاً ۵ تا ۱۰ روز کاری طول می‌کشد و حواله بانکی می‌تواند تا ۱۴ روز کاری — به‌ویژه اگر پرداخت از طریق بانک‌های واسطه واسط انجام شده باشد — طول بکشد. بانک شما ممکن است بازپرداخت را پیش از واریز به موجودی قابل استفاده به صورت در انتظار نمایش دهد.

اگر کارت، حساب بانکی یا کیف پول الکترونیکی که برای پرداخت اصلی استفاده شده بسته، منقضی یا ناتوان از دریافت بازپرداخت شده است، با پشتیبانی تماس بگیرید. پس از اینکه هویت و پرداخت شما را تأیید کردیم، درباره روشی امن برای بازگرداندن پول توافق می‌کنیم، که معمولاً حواله به یک حساب بانکی به نام خودتان است.

Sigo برای بازپرداخت خریدهای تأییدشده هیچ کارمزدی دریافت نمی‌کند. کارمزدهایی که بانک، صادرکننده کارت، شبکه کارت یا مؤسسه پرداخت شما تعیین و نگه می‌دارد — مانند کارمزد تبدیل ارز یا کارمزد انتقال — از سوی آن‌هاست و Sigo نمی‌تواند آن را بازپرداخت کند. بازپرداخت به اندازه مبلغ کسرشده همراه با مالیات و به همان ارز پرداخت اصلی انجام می‌شود.

## ۱۰. چارج‌بک (chargeback) و اختلاف‌های بانکی

چارج‌بک (chargeback) درخواستی است که شما از صادرکننده کارت یا بانک خود برای برگرداندن یک پرداخت کارتی یا بانکی می‌دهید. اگر تراکنشی را در صورت‌حساب خود از sigochat.com یا ارائه‌دهنده پرداخت نمایش‌داده‌شده هنگام پرداخت نمی‌شناسید، ابتدا با support@litxtech.com تماس بگیرید: بیشتر مشکلات پرداخت، از جمله کسر دوباره یا ناموفق، از سوی ما سریع‌تر حل می‌شود.

در پرداخت‌های وب، ما با بانک یا مؤسسه پرداختی که پرداخت را انجام داده و شبکه کارت مربوطه همکاری می‌کنیم و سوابق سفارش و تحویل لازم برای بررسی اختلاف را ارائه می‌دهیم. در طول زمانی که چارج‌بک یا بررسی بانکی باز است، ممکن است سکه‌های مورد اختلاف را موقتاً مسدود کنیم یا موجودی مرتبط را محدود کنیم، و می‌توانیم داده‌های تراکنش را به میزان لازم برای پاسخ به اختلاف با بانک، مؤسسه پرداخت و شبکه کارت به اشتراک بگذاریم.

اگر چارج‌بک به نفع شما برای خریدی که سکه‌هایش مصرف شده است صادر شود، سکه‌های استفاده‌نشده آن خرید حذف می‌شوند و ارزشی که پیش‌تر از طریق هدیه یا تماس به کاربران دیگر ارائه شده است، تا جایی که قانون اجازه دهد، از موجودی یا حساب شما قابل بازیافت است. ثبت چارج‌بک به جای تماس با ما حقی از شما نمی‌کاهد و این سیاست هیچ‌یک از حقوق قانونی شما را محدود نمی‌کند.

## ۱۱. حقوق قانونی شما

هیچ بخشی از این سیاست حقوقی را که بر اساس قوانین الزامی حمایت از مصرف‌کننده در کشور محل اقامت شما دارید محدود یا حذف نمی‌کند. قاعده ۲۴ ساعت تعهدی اضافی و داوطلبانه از سوی Sigo است و جایگزین حقوق قانونی شما نیست و آن‌ها را کاهش نمی‌دهد.

اگر قانون الزامی به شما حق لغو خرید دیجیتال را بدهد، آن حق طبق شرایط و مهلت‌های مقرر در همان قانون همچنان در دسترس است. اگر این سیاست سخاوتمندانه‌تر از قانون باشد — مثلاً با اعطای ۲۴ ساعت برای سکه‌های استفاده‌نشده — همین سیاست اعمال می‌شود. اگر قانون سخاوتمندانه‌تر از این سیاست باشد، قانون مقدم است.

این حقوق به یک اندازه اعمال می‌شود، چه سکه را در برنامه خریده باشید و چه در وب‌سایت ما از طریق بانک یا مؤسسه پرداخت دارای مجوز.

## ۱۲. خریدهای ناموفق، تکراری یا غیرمجاز

اگر پرداخت کرده‌اید اما سکه‌ها هرگز نرسیده‌اند، بسته یکسان دو بار از حساب شما کسر شده، یا خریدی را نمی‌شناسید، فوراً با پشتیبانی به نشانی support@litxtech.com تماس بگیرید. ما تراکنش را با فروشگاه یا — در پرداخت وب — با بانک یا مؤسسه پرداختی که آن را انجام داده بررسی می‌کنیم و اگر خرید تحویل نشده باشد، سکه‌ها را بازیابی یا بازپرداخت می‌کنیم.

اگر گمان می‌کنید شخص دیگری بدون اجازه از حساب یا روش پرداخت شما استفاده کرده است، رمز عبور را تغییر دهید، از همه دستگاه‌ها خارج شوید و با ما تماس بگیرید. اگر سکه‌ها هنوز مصرف نشده باشند، معمولاً می‌توانیم در بازپرداخت و امن‌سازی حساب کمک کنیم.

اگر مبلغی از کارت یا حساب بانکی شما کسر شده و به جای تماس با ما ابتدا چارج‌بک ثبت کرده‌اید، ما با فروشگاه، بانک یا مؤسسه پرداخت و شبکه کارت مربوطه همکاری می‌کنیم. توجه داشته باشید اگر حسابی از سکه‌هایی استفاده کرده باشد که بعداً چارج‌بک شده‌اند، Sigo می‌تواند حساب را تعلیق کند و ارزش هدایا یا تماس‌های تحویل‌شده به کاربران دیگر را تا جایی که قانون اجازه دهد بازیافت کند.

## ۱۳. اشتراک VIP و سایر محصولات

VIP یک اشتراک تمدیدشونده است، نه بسته سکه. خریدهای درون برنامه توسط App Store یا Google Play صورت‌حساب و تمدید می‌شوند و لغو اشتراک از همان فروشگاه انجام می‌شود — هرگز با حذف برنامه یا حساب شما.

درخواست بازپرداخت اشتراک VIP تابع قوانین فروشگاه و قوانین الزامی حمایت از مصرف‌کننده است و صفحات VIP ما نحوه لغو، مدیریت و بازیابی خرید را توضیح می‌دهد. این سیاست لغو و بازپرداخت فقط برای سکه‌ها اعمال می‌شود و حقوق شما را در مورد اشتراک تغییر نمی‌دهد.

## ۱۴. حذف حساب

حذف حساب Sigo شما کیف پول، سکه‌ها و تاریخچه خرید را به طور دائمی حذف می‌کند. پس از حذف حساب، سکه‌های استفاده‌نشده قابل بازپرداخت نیستند، زیرا موجودی برای بررسی دیگر وجود ندارد.

اگر برای سکه‌های استفاده‌نشده بازپرداخت می‌خواهید، پیش از حذف حساب و در حالی که سکه‌ها هنوز در کیف پول هستند درخواست دهید.

اگر خریدی در وب از طریق بانک یا مؤسسه پرداخت انجام داده‌اید، ما سوابق تراکنش لازم برای حسابداری، مالیات و رسیدگی به اختلاف‌ها را حتی پس از حذف حساب شما نگه می‌داریم، چنان‌که در سیاست حریم خصوصی ما توضیح داده شده است.

## ۱۵. احراز هویت و سوابق

برای محافظت از مشتریان در برابر تقلب، پشتیبانی ممکن است از شما بخواهد تأیید کنید که صاحب حساب Sigo و روش پرداخت استفاده‌شده در خرید هستید — مثلاً با نوشتن از نشانی ایمیلی که به حساب شما متصل است، ارائه شماره سفارش یا نسخه‌ای از رسید/صورت‌حساب با بخش‌های پوشانده‌شده، یا پاسخ به پرسش‌های امنیتی. ما هرگز شماره کامل کارت، رمز PIN کارت، رمز عبور، کد یک‌بارمصرف یا اطلاعات ورود بانکداری اینترنتی شما را نمی‌خواهیم و شما نیز نباید آن‌ها را برای هیچ‌کس بفرستید.

Sigo سوابق خرید، مصرف، بازپرداخت، ارجاع‌های بانکی و مؤسسه پرداخت و مکاتبات مربوط به اختلاف را برای مدتی که برای رسیدگی به بازپرداخت‌ها، چارج‌بک‌ها و تعهدات قانونی، مالیاتی یا حسابداری لازم است نگه می‌دارد. داده‌های شخصی مطابق آنچه در سیاست حریم خصوصی ما توضیح داده شده پردازش می‌شوند.

## ۱۶. تقلب، سوءاستفاده و تغییرات این سیاست

Sigo می‌تواند بازپرداخت را رد کند و در صورت لزوم حساب را تعلیق یا مسدود کند، اگر به طور معقول باور داشته باشد درخواستی متقلبانه یا سوءاستفاده‌گرانه است — مثلاً درخواست‌های مکرر برای یک خرید واحد، رسید جعلی، سوءاستفاده از چارج‌بک، سوءاستفاده از حواله بانکی یا حساب مؤسسه پرداخت، فروش مجدد سکه، استفاده از روش پرداخت دزدیده‌شده، یا خرید توسط یا برای افراد زیر سن قانونی.

ما می‌توانیم این سیاست را برای بازتاب تغییرات در برنامه، فروشگاه‌ها، پرداخت وب، مؤسسه‌های پرداخت یا قوانین به‌روزرسانی کنیم. تاریخ «به‌روزرسانی» در بالای این صفحه آخرین بازنگری را نشان می‌دهد و نسخه‌ای که هنگام خرید شما معتبر بوده بر همان خرید اعمال می‌شود. تغییرات مهم پیش از لازم‌الاجرا شدن در برنامه یا از طریق ایمیل اعلام می‌شود.

این سیاست تابع قوانین انگلستان و ولز است، بدون آنکه به حمایت‌های الزامی قابل اعمال برای شما در محل اقامتتان خللی وارد کند.

پرسش‌ها درباره خرید یا این سیاست را می‌توانید به support@litxtech.com ارسال کنید. Sigo توسط LITXTECH LTD، شماره شرکت 16745093، ثبت‌شده در انگلستان و ولز، به نشانی 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom منتشر می‌شود.

## چهار گام برای درخواست بازپرداخت

1. **از ایمیل ثبت‌شده خود با ما تماس بگیرید** — از نشانی ایمیلی که به حساب Sigo شما متصل است به support@litxtech.com بنویسید یا در برنامه «تنظیمات ← راهنما» را باز کنید. برای خرید وب می‌توانید به ایمیل تأیید پرداختی که دریافت کرده‌اید نیز پاسخ دهید. درخواست‌هایی که از نشانی نامرتبط فرستاده شوند قابل تأیید نیستند.
2. **رسید یا جزئیات سفارش را بفرستید** — رسید یا شماره سفارشی را که از App Store یا Google Play دریافت کرده‌اید، یا در پرداخت وب شماره سفارش و تأییدیه پرداخت بانک یا مؤسسه پرداخت را همراه با تاریخ خرید، نام بسته یا مبلغ و Apple ID، حساب Google، نشانی ایمیل یا کد مرجع پرداخت استفاده‌شده بفرستید.
3. **تا پاسخ ما سکه‌ها را مصرف نکنید** — در طول بررسی درخواست، سکه‌ها را دست‌نخورده نگه دارید. اگر پیش از پایان بررسی حتی یک سکه از آن خرید مصرف شود، آن خرید غیرقابل بازپرداخت می‌شود.
4. **تصمیم و بازپرداخت را دریافت کنید** — ما ظرف ۲ روز کاری پاسخ می‌دهیم. در صورت تأیید، بازپرداخت را از همان فروشگاه آغاز می‌کنیم یا برای پرداخت وب از همان بانک یا مؤسسه پرداخت به کارت، حساب بانکی یا کیف پول الکترونیکی که با آن پرداخت کرده‌اید بازمی‌گردانیم. پول به روش پرداخت اصلی شما بازمی‌گردد؛ معمولاً برای فروشگاه‌ها و کارت‌ها ۵ تا ۱۰ روز کاری و برای حواله بانکی بسته به بانک شما تا ۱۴ روز کاری.

> **مشتریان اتحادیه اروپا و بریتانیا.** اگر مصرف‌کننده‌ای در اتحادیه اروپا یا بریتانیا هستید، معمولاً ۱۴ روز برای لغو خرید محتوای دیجیتال دارید، مگر اینکه ارائه پیش از آن با رضایت صریح پیشین شما و با آگاهی از از بین رفتن حق لغو آغاز شده باشد. قاعده ۲۴ ساعته ما برای سکه‌های استفاده‌نشده در کنار این حقوق اعمال می‌شود و هرگز آن‌ها را از بین نمی‌برد — چه در خریدهای فروشگاه برنامه و چه در پرداخت‌های وب از طریق بانک یا مؤسسه پرداخت.

## درباره بازپرداخت سؤالی دارید؟

تیم پشتیبانی ما هر پیام را می‌خواند و ظرف ۲ روز کاری پاسخ می‌دهد. از ایمیلی که به حساب شما متصل است برای ما بنویسید: support@litxtech.com

### آیا برای سکه‌هایی که به عنوان هدیه فرستاده‌ام می‌توانم بازپرداخت بگیرم؟

خیر. هدیه به محض ارسال مصرف‌شده محسوب می‌شود و در صورت پس گرفتن، دریافت‌کننده متضرر می‌شود. خریدی که سکه‌های آن مصرف شده — برای هدیه، تماس یا قابلیت‌های دیگر — قابل بازپرداخت نیست.

### چه مدت می‌توانم درخواست بازپرداخت بدهم؟

سکه‌های خریداری‌شده و استفاده‌نشده تا ۲۴ ساعت از تاریخ خرید قابل بازپرداخت هستند. پس از ۲۴ ساعت، خرید دیگر طبق این سیاست قابل لغو یا بازپرداخت نیست، اما سکه‌ها در کیف پول شما باقی می‌مانند و همچنان قابل استفاده هستند.

### چگونه برای سکه‌های استفاده‌نشده درخواست بازپرداخت بدهم؟

از نشانی ثبت‌شده خود به support@litxtech.com ایمیل بزنید و رسید یا شماره سفارش App Store یا Google Play، یا در پرداخت وب شماره سفارش و تأییدیه پرداخت بانک یا مؤسسه پرداخت خود، تاریخ خرید و نام بسته را ضمیمه کنید. تا پاسخ ما (معمولاً ظرف ۲ روز کاری) سکه‌ها را مصرف نکنید.

### اگر بازپرداخت بگیرم سکه‌های پاداشی چه می‌شوند؟

سکه‌های پاداشی، تبلیغاتی و بازگشت وجه به صورت نقدی بازپرداخت نمی‌شوند. وقتی خریدی بازپرداخت می‌شود، سکه‌های پاداشی اعتبارگرفته برای آن از کیف پول شما حذف می‌شوند؛ اگر مصرف شده باشند، ارزش آن‌ها ممکن است از مبلغ بازپرداخت کسر شود.

### بازپرداخت چقدر طول می‌کشد؟

بازپرداخت‌های تأییدشده را ظرف ۲ روز کاری آغاز می‌کنیم. در خریدهای فروشگاه برنامه، پول از App Store یا Google Play و معمولاً ظرف ۵ تا ۱۰ روز کاری بازمی‌گردد. در پرداخت‌های وب، بازپرداخت را از همان بانک یا مؤسسه پرداخت می‌فرستیم: کارت معمولاً ۵ تا ۱۰ روز کاری و حواله بانکی تا ۱۴ روز کاری، بسته به بانک شما.

### سکه‌های من بعد از ۲۴ ساعت هنوز در کیف پول است. آیا از بین می‌رود؟

خیر. سکه‌های خریداری‌شده و استفاده‌نشده تا زمانی که حساب فعال است در کیف پول شما می‌مانند و ارزششان کامل است. فقط دیگر نمی‌توان آن‌ها را طبق این سیاست به بازپرداخت نقدی تبدیل کرد.

### آیا می‌توانم سکه را در وب‌سایت sigochat.com با کارت یا حواله بانکی بخرم؟

بله. اگر پرداخت وب در sigochat.com ارائه شود، می‌توانید با کارت، حواله بانکی یا روش دیگری که هنگام پرداخت نمایش داده می‌شود پرداخت کنید. وجه توسط بانک یا مؤسسه پرداخت دارای مجوزی که آن را به نمایندگی از Sigo انجام می‌دهد دریافت می‌شود و پس از تأیید پرداخت، سکه‌ها به کیف پول Sigo شما واریز می‌شوند.

### بازپرداخت پرداخت‌های وب از طریق بانک چگونه است؟

اگر در وب‌سایت ما پرداخت کرده باشید و سکه‌ها استفاده نشده باشند، بازپرداخت را از همان بانک یا مؤسسه پرداخت به کارت، حساب بانکی یا کیف پول الکترونیکی اصلی برمی‌گردانیم. ما هرگز به کارت، شماره شبا (IBAN) یا فرد دیگری بازپرداخت نمی‌کنیم. بازپرداخت‌های وب تأییدشده ظرف ۲ روز کاری آغاز می‌شود.

### بازپرداخت به بانک یا کارت چقدر طول می‌کشد؟

بازپرداخت به کارت معمولاً ظرف ۵ تا ۱۰ روز کاری می‌رسد و حواله بانکی بسته به بانک شما و بانک‌های واسطه می‌تواند تا ۱۴ روز کاری طول بکشد. بانک شما ممکن است بازپرداخت را پیش از واریز به صورت در انتظار نمایش دهد.

### آیا می‌شود پرداخت وب مرا به شبای (IBAN) یا کارت دیگری بازپرداخت کرد؟

خیر. بازپرداخت همیشه به روش پرداخت اصلی بازگردانده می‌شود. اگر آن کارت یا حساب بسته شده است، با پشتیبانی تماس بگیرید؛ پس از تأیید هویت و پرداخت شما، درباره روشی امن برای بازگرداندن پول توافق می‌کنیم، که معمولاً حواله به یک حساب بانکی به نام خودتان است.$rp_fa$)
) as v(locale, title, body_md)
where p.slug = 'refund-policy'
on conflict (policy_id, locale) do update
set title = excluded.title,
    body_md = excluded.body_md,
    updated_at = now();
