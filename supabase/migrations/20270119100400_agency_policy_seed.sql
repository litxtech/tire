-- Sigo Ajans Politikası: legal CMS kaydı ve varsayılan üretici sözleşmesi.
-- Mevcut kayıtların üzerine yazmaz; admin panelden düzenlenebilir.

insert into public.legal_policies (slug, status, sort_order)
values ('agency-terms', 'published', 80)
on conflict (slug) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, v.locale, v.title, v.body_md
from public.legal_policies p
cross join (values
  ('en', 'Agency Program Policy', $en$# SigoChat Global Agency Program Policy

**Effective: 13 December 2026**

This policy explains how agencies, representatives and creators participate in the SigoChat Global Agency Program. It supplements the SigoChat Terms of Service and Privacy Policy.

## 1. Who can participate

User-acquisition agencies and creator-management agencies may apply from the SigoChat app or website. Approval is discretionary. We may request business information, identity verification, tax details, and proof of lawful marketing practices. Approved agencies must complete verification before requesting payouts.

## 2. Roles and responsibilities

Agencies may invite team members and creators only through SigoChat tools. Every team member has a scoped role. Agencies are responsible for the acts of their members and representatives within the program. Agencies must never access private messages, call content, or personal data of other users or agencies.

## 3. Referral attribution

A referral is attributed when a new user applies an agency code or link, subject to the attribution window and model configured on the platform (by default, first touch for 30 days). Self-referrals, duplicate accounts, purchased traffic presented as organic, and incentivised fake registrations are prohibited. Attribution may be corrected or rejected after review.

## 4. Commissions

Commissions are calculated server-side under the commission plan in force when the qualifying event occurs. Plans may vary by plan type, country, currency, campaign, representative or creator, and effective date. The plan shown in the dashboard is authoritative. Earned commissions are never recalculated retroactively after a rate change. Refunds, chargebacks and confirmed fraud may create new reversal ledger entries.

## 5. Creator revenue share

Creator participation requires the creator's explicit acceptance. The creator can always see their own revenue and the agency's commission share. An exclusive arrangement prevents the creator from joining another exclusive agency at the same time. Sigo does not deduct an agency's share from the creator's net earnings unless a lawful arrangement has been accepted in writing.

## 6. Wallets and payouts

Agency wallets are derived from the immutable commission ledger and active payout requests. Payouts are reviewed by authorized finance administrators and are sent only to verified destinations in supported countries and currencies. Minimum payout amounts and exchange-rate records apply. Clicking a button never marks a payout as paid; a provider reference or verified manual transfer is required.

## 7. Prohibited conduct

The following are prohibited: misleading income claims, spam, unsolicited bulk messaging, impersonation, use of another agency's code, manipulation of attribution or events, and any attempt to bypass server-side permission checks.

## 8. Data protection and tax

Agencies act as independent businesses, not employees or agents of SigoChat. Each agency is responsible for its own taxes, registrations and lawful processing of personal data. SigoChat processes data under its Privacy Policy and applicable law.

## 9. Suspension and termination

We may suspend or terminate participation, place commissions on hold, or reverse entries where fraud, policy violations, chargebacks or verification failures are confirmed. Accrued eligible commissions remain subject to verification and lawful holds.

## 10. Changes

We may update this policy and the program terms. Material changes will be announced in the app or by email. Continued participation after the effective date constitutes acceptance.

Questions: support@litxtech.com
$en$),
  ('tr', 'Ajans Programı Politikası', $tr$# SigoChat Global Ajans Programı Politikası

**Yürürlük: 13 Aralık 2026**

Bu politika; ajansların, temsilcilerin ve içerik üreticilerinin SigoChat Global Ajans Programı'na katılımını açıklar. SigoChat Kullanım Şartları ve Gizlilik Politikası'nı tamamlar.

## 1. Kimler katılabilir

Kullanıcı kazanım ajansları ve içerik üreticisi yönetim ajansları uygulama veya web sitesi üzerinden başvurabilir. Onay takdirimize bağlıdır. Ticari bilgi, kimlik doğrulaması, vergi bilgileri ve yasal pazarlama uygulamalarının kanıtlarını isteyebiliriz. Onaylanan ajanslar, ödeme talep etmeden önce doğrulamayı tamamlamalıdır.

## 2. Roller ve sorumluluklar

Ajanslar ekip üyelerini ve içerik üreticilerini yalnızca SigoChat araçlarıyla davet edebilir. Her ekip üyesinin kapsamı belirli bir rolü vardır. Ajanslar, program kapsamındaki üye ve temsilcilerinin eylemlerinden sorumludur. Ajanslar başka kullanıcıların veya ajansların özel mesajlarına, görüşme içeriklerine ya da kişisel verilerine asla erişemez.

## 3. Referans atfı

Yeni bir kullanıcı ajans kodu veya bağlantısı uyguladığında, platformda tanımlı atıf penceresi ve modeline göre (varsayılan olarak 30 gün, ilk temas) referans atfedilir. Kendi kendine referans, mükerrer hesaplar, organik gibi sunulan satın alınmış trafik ve teşvikli sahte kayıtlar yasaktır. Atıf, inceleme sonrası düzeltilebilir veya reddedilebilir.

## 4. Komisyonlar

Komisyonlar, nitelendirici olay gerçekleştiğinde yürürlükte olan komisyon planına göre sunucu tarafında hesaplanır. Planlar; plan türü, ülke, para birimi, kampanya, temsilci veya içerik üreticisi ve yürürlük tarihine göre değişebilir. Panelde gösterilen plan esastır. Kazanılmış komisyonlar oran değişikliğinden sonra geçmişe dönük olarak yeniden hesaplanmaz. İadeler, ters ibrazlar ve doğrulanmış sahtecilik yeni ters kayıtlar oluşturabilir.

## 5. İçerik üreticisi gelir paylaşımı

İçerik üreticisi katılımı, üreticinin açık kabulünü gerektirir. Üretici kendi gelirini ve ajansın komisyon payını her zaman görebilir. Münhasır düzenleme, üreticinin aynı anda başka bir münhasır ajansa katılmasını engeller. Yazılı ve hukuka uygun bir düzenleme kabul edilmedikçe Sigo, ajans payını üreticinin net kazancından kesmez.

## 6. Cüzdan ve ödemeler

Ajans cüzdanları değiştirilemez komisyon defterinden ve aktif ödeme taleplerinden türetilir. Ödemeler yetkili finans yöneticileri tarafından incelenir ve yalnızca desteklenen ülke ve para birimlerinde doğrulanmış hesaplara gönderilir. Asgari ödeme tutarları ve döviz kuru kayıtları geçerlidir. Bir düğmeye basmak ödemeyi asla "ödendi" yapmaz; sağlayıcı referansı veya doğrulanmış manuel transfer gerekir.

## 7. Yasak davranışlar

Yanıltıcı gelir iddiaları, spam, istenmeyen toplu mesajlar, kimliğe bürünme, başka bir ajansın kodunu kullanma, atıf veya olayları manipüle etme ve sunucu tarafı yetki kontrollerini aşma girişimleri yasaktır.

## 8. Veri koruma ve vergi

Ajanslar SigoChat'in çalışanı veya temsilcisi değil, bağımsız işletmelerdir. Her ajans kendi vergilerinden, kayıtlarından ve kişisel verilerin hukuka uygun işlenmesinden sorumludur. SigoChat verileri Gizlilik Politikası ve yürürlükteki hukuka göre işler.

## 9. Askıya alma ve sona erdirme

Sahtecilik, politika ihlali, ters ibraz veya doğrulama başarısızlığı doğrulandığında katılımı askıya alabilir, sona erdirebilir, komisyonları beklemeye alabilir veya kayıtları tersine çevirebiliriz. Tahakkuk etmiş uygun komisyonlar doğrulama ve yasal blokelere tabidir.

## 10. Değişiklikler

Bu politikayı ve program şartlarını güncelleyebiliriz. Önemli değişiklikler uygulama içinde veya e-posta ile duyurulur. Yürürlük tarihinden sonra katılımın sürmesi kabul anlamına gelir.

Sorular: support@litxtech.com
$tr$)
) as v(locale, title, body_md)
where p.slug = 'agency-terms'
on conflict (policy_id, locale) do nothing;

-- Varsayılan global içerik üreticisi sözleşmesi (ajansa özel sürüm yoksa kullanılır).
with created as (
  insert into public.creator_agreements (agency_id, title)
  select null, 'Sigo Creator Agency Agreement'
  where not exists (select 1 from public.creator_agreements where agency_id is null)
  returning id
), target as (
  select id from created
  union all
  select id from public.creator_agreements where agency_id is null and not exists (select 1 from created)
  limit 1
), version as (
  insert into public.creator_agreement_versions (agreement_id, version, body_md, terms_hash)
  select t.id, 1, public.agency_agreement_body(), md5(public.agency_agreement_body())
  from target t
  where not exists (
    select 1 from public.creator_agreement_versions v where v.agreement_id = t.id
  )
  returning id, agreement_id
)
update public.creator_agreements a
set current_version_id = v.id
from version v
where a.id = v.agreement_id and a.current_version_id is null;

-- Ajansa özel sözleşme onayı da kaydedilebilsin diye kabul tablosu indeksleri hazır.
