-- Add the main and additional responsible companies to the published legal policies.
-- Main responsible company: LITXTECH LTD
-- Additional responsible companies: Toprak Travel Tourism Agency, LitxTech LLC
-- Safe to re-run: rows already containing the new clause are left unchanged.

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor1$It supplements the SigoChat Terms of Service and Privacy Policy.
$anchor1$, $repl1$It supplements the SigoChat Terms of Service and Privacy Policy.

**Responsible companies.** LITXTECH LTD is the main responsible company for the Service. Toprak Travel Tourism Agency and LitxTech LLC also act as responsible companies for the Service within their respective roles. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States.
$repl1$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'agency-terms'
  and t.locale = 'en'
  and position($marker1$**Responsible companies.**$marker1$ in t.body_md) = 0
  and position($check1$It supplements the SigoChat Terms of Service and Privacy Policy.
$check1$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor2$SigoChat Kullanım Şartları ve Gizlilik Politikası'nı tamamlar.
$anchor2$, $repl2$SigoChat Kullanım Şartları ve Gizlilik Politikası'nı tamamlar.

**Sorumlu firmalar.** LITXTECH LTD, Hizmetin ana sorumlu firmasıdır. Toprak Travel Tourism Agency ve LitxTech LLC de kendi rolleri kapsamında Hizmet bakımından sorumlu firmalar olarak hareket eder. LitxTech LLC, Amerika Birleşik Devletleri'nin Wyoming eyaletinde tescil edilmiş bir limited şirket olup adresi 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, Amerika Birleşik Devletleri'dir.
$repl2$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'agency-terms'
  and t.locale = 'tr'
  and position($marker2$**Sorumlu firmalar.**$marker2$ in t.body_md) = 0
  and position($check2$SigoChat Kullanım Şartları ve Gizlilik Politikası'nı tamamlar.
$check2$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor3$We cooperate with law enforcement and child protection organizations where required or appropriate.
$anchor3$, $repl3$We cooperate with law enforcement and child protection organizations where required or appropriate.

**Responsible companies.** LITXTECH LTD is the main responsible company for the Service. Toprak Travel Tourism Agency and LitxTech LLC also act as responsible companies for the Service within their respective roles. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States.
$repl3$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'child-safety'
  and t.locale = 'en'
  and position($marker3$**Responsible companies.**$marker3$ in t.body_md) = 0
  and position($check3$We cooperate with law enforcement and child protection organizations where required or appropriate.
$check3$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor4$Gerekli olduğunda veya uygun düştüğünde kolluk kuvvetleri ve çocuk koruma kuruluşlarıyla işbirliği yaparız.
$anchor4$, $repl4$Gerekli olduğunda veya uygun düştüğünde kolluk kuvvetleri ve çocuk koruma kuruluşlarıyla işbirliği yaparız.

**Sorumlu firmalar.** LITXTECH LTD, Hizmetin ana sorumlu firmasıdır. Toprak Travel Tourism Agency ve LitxTech LLC de kendi rolleri kapsamında Hizmet bakımından sorumlu firmalar olarak hareket eder. LitxTech LLC, Amerika Birleşik Devletleri'nin Wyoming eyaletinde tescil edilmiş bir limited şirket olup adresi 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, Amerika Birleşik Devletleri'dir.
$repl4$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'child-safety'
  and t.locale = 'tr'
  and position($marker4$**Sorumlu firmalar.**$marker4$ in t.body_md) = 0
  and position($check4$Gerekli olduğunda veya uygun düştüğünde kolluk kuvvetleri ve çocuk koruma kuruluşlarıyla işbirliği yaparız.
$check4$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor5$processing described in this policy.
$anchor5$, $repl5$processing described in this policy.

**Responsible companies.** LITXTECH LTD is the main responsible company and data controller for the Service. Toprak Travel Tourism Agency and LitxTech LLC also act as responsible companies for the Service within their respective roles and may process personal data as described in this Privacy Policy and applicable law. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States.
$repl5$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'privacy'
  and t.locale = 'en'
  and position($marker5$**Responsible companies.**$marker5$ in t.body_md) = 0
  and position($check5$processing described in this policy.
$check5$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor6$bu politikada açıklanan işleme faaliyetleri bakımından veri sorumlusu olarak hareket eder.
$anchor6$, $repl6$bu politikada açıklanan işleme faaliyetleri bakımından veri sorumlusu olarak hareket eder.

**Sorumlu firmalar.** LITXTECH LTD, Hizmetin ana sorumlu firması ve veri sorumlusudur. Toprak Travel Tourism Agency ve LitxTech LLC de kendi rolleri kapsamında Hizmet bakımından sorumlu firmalar olarak hareket eder ve bu Gizlilik Politikası ile yürürlükteki hukuka uygun olarak kişisel verileri işleyebilir. LitxTech LLC, Amerika Birleşik Devletleri'nin Wyoming eyaletinde tescil edilmiş bir limited şirket olup adresi 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, Amerika Birleşik Devletleri'dir.
$repl6$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'privacy'
  and t.locale = 'tr'
  and position($marker6$**Sorumlu firmalar.**$marker6$ in t.body_md) = 0
  and position($check6$bu politikada açıklanan işleme faaliyetleri bakımından veri sorumlusu olarak hareket eder.
$check6$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor7$By creating an account, accessing, or using the Service, you agree to these Terms.
$anchor7$, $repl7$By creating an account, accessing, or using the Service, you agree to these Terms.

**Responsible companies.** LITXTECH LTD is the main responsible company for the Service and your primary counterparty under these Terms. Toprak Travel Tourism Agency and LitxTech LLC also act as responsible companies for the Service within their respective roles. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States. References to "LitxTech", "we", "us", or "our" include the responsible companies where the context requires.
$repl7$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'terms'
  and t.locale = 'en'
  and position($marker7$**Responsible companies.**$marker7$ in t.body_md) = 0
  and position($check7$By creating an account, accessing, or using the Service, you agree to these Terms.
$check7$ in t.body_md) > 0;

update public.legal_policy_translations t
set body_md = replace(t.body_md, $anchor8$arasında bağlayıcı bir sözleşme oluşturur. Bir hesap oluşturarak, Hizmete erişerek veya Hizmeti kullanarak işbu Şartları kabul etmiş olursunuz.
$anchor8$, $repl8$arasında bağlayıcı bir sözleşme oluşturur. Bir hesap oluşturarak, Hizmete erişerek veya Hizmeti kullanarak işbu Şartları kabul etmiş olursunuz.

**Sorumlu firmalar.** LITXTECH LTD, Hizmetin ana sorumlu firması ve işbu Şartlar kapsamındaki asıl muhatabınızdır. Toprak Travel Tourism Agency ve LitxTech LLC de kendi rolleri kapsamında Hizmet bakımından sorumlu firmalar olarak hareket eder. LitxTech LLC, Amerika Birleşik Devletleri'nin Wyoming eyaletinde tescil edilmiş bir limited şirket olup adresi 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, Amerika Birleşik Devletleri'dir. Bağlamın gerektirdiği hallerde "LitxTech", "biz" veya "bizim" ifadeleri sorumlu firmaları da kapsar.
$repl8$),
    updated_at = now()
from public.legal_policies p
where p.id = t.policy_id
  and p.slug = 'terms'
  and t.locale = 'tr'
  and position($marker8$**Sorumlu firmalar.**$marker8$ in t.body_md) = 0
  and position($check8$arasında bağlayıcı bir sözleşme oluşturur. Bir hesap oluşturarak, Hizmete erişerek veya Hizmeti kullanarak işbu Şartları kabul etmiş olursunuz.
$check8$ in t.body_md) > 0;

-- Verification: every published policy translation should contain the clause.
select p.slug, t.locale,
       position('**Responsible companies.**' in t.body_md) > 0 as has_en_clause,
       position('**Sorumlu firmalar.**' in t.body_md) > 0 as has_tr_clause,
       position('Toprak Travel Tourism Agency' in t.body_md) > 0 as has_toprak,
       position('LitxTech LLC' in t.body_md) > 0 as has_llc
from public.legal_policies p
join public.legal_policy_translations t on t.policy_id = p.id
order by p.slug, t.locale;
