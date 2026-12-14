-- Hukuki politika merkezi: gizlilik, kullanım şartları, çocuk güvenliği vb.
-- Web sitesi (litxtech.com/sigo) bu içerikleri anon olarak okur; düzenleme yalnızca
-- legal.manage yetkisiyle admin RPC'lerinden yapılır ve admin_log'a yazılır.

create table if not exists public.legal_policies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create table if not exists public.legal_policy_translations (
  policy_id uuid not null references public.legal_policies (id) on delete cascade,
  locale text not null check (locale in (
    'en','tr','es','pt','de','fr','ru','ar','fa','fil','id','zh','ja','ko','hi','th','ms'
  )),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body_md text not null check (char_length(body_md) between 1 and 200000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (policy_id, locale)
);

alter table public.legal_policies enable row level security;
alter table public.legal_policy_translations enable row level security;

revoke all on public.legal_policies from public, anon, authenticated;
revoke all on public.legal_policy_translations from public, anon, authenticated;

create index if not exists legal_policy_translations_policy_idx
  on public.legal_policy_translations (policy_id, locale);

-- ---------------------------------------------------------------- public reads

create or replace function public.get_public_legal_policies()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'slug', p.slug,
        'sort_order', p.sort_order,
        'updated_at', p.updated_at,
        'languages', coalesce((
          select jsonb_agg(t.locale order by t.locale)
          from public.legal_policy_translations t
          where t.policy_id = p.id
        ), '[]'::jsonb)
      )
      order by p.sort_order, p.slug
    ),
    '[]'::jsonb
  )
  from public.legal_policies p
  where p.status = 'published';
$$;

revoke all on function public.get_public_legal_policies() from public;
grant execute on function public.get_public_legal_policies() to anon, authenticated, service_role;

create or replace function public.get_public_legal_policy(p_slug text, p_locale text default 'en')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_locale text := lower(btrim(coalesce(p_locale, 'en')));
  v_policy public.legal_policies%rowtype;
  v_tr public.legal_policy_translations%rowtype;
  v_available jsonb;
begin
  select * into v_policy
  from public.legal_policies p
  where p.slug = v_slug and p.status = 'published';
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(t.locale order by t.locale), '[]'::jsonb)
    into v_available
  from public.legal_policy_translations t
  where t.policy_id = v_policy.id;

  select * into v_tr
  from public.legal_policy_translations t
  where t.policy_id = v_policy.id
    and t.locale = v_locale;
  if not found then
    select * into v_tr
    from public.legal_policy_translations t
    where t.policy_id = v_policy.id
      and t.locale = 'en';
  end if;
  if not found then
    select * into v_tr
    from public.legal_policy_translations t
    where t.policy_id = v_policy.id
    order by t.locale
    limit 1;
  end if;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'slug', v_policy.slug,
    'locale', v_tr.locale,
    'requested_locale', v_locale,
    'fallback', v_tr.locale <> v_locale,
    'title', v_tr.title,
    'body_md', v_tr.body_md,
    'updated_at', v_tr.updated_at,
    'available_languages', v_available
  );
end;
$$;

revoke all on function public.get_public_legal_policy(text, text) from public;
grant execute on function public.get_public_legal_policy(text, text) to anon, authenticated, service_role;


-- ---------------------------------------------------------------- admin reads

create or replace function public.admin_list_legal_policies()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('legal.view');
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
      'status', p.status,
      'sort_order', p.sort_order,
      'created_at', p.created_at,
      'updated_at', p.updated_at,
      'translations', coalesce((
        select jsonb_agg(jsonb_build_object(
          'locale', t.locale,
          'title', t.title,
          'updated_at', t.updated_at
        ) order by t.locale)
        from public.legal_policy_translations t
        where t.policy_id = p.id
      ), '[]'::jsonb)
    )
    order by p.sort_order, p.slug
  ), '[]'::jsonb)
  into v_items
  from public.legal_policies p;
  return v_items;
end;
$$;

revoke all on function public.admin_list_legal_policies() from public, anon;
grant execute on function public.admin_list_legal_policies() to authenticated;

create or replace function public.admin_get_legal_policy(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_policy public.legal_policies%rowtype;
begin
  perform public.admin_require('legal.view');
  select * into v_policy from public.legal_policies p where p.id = p_id;
  if not found then
    raise exception 'policy_not_found';
  end if;
  return jsonb_build_object(
    'id', v_policy.id,
    'slug', v_policy.slug,
    'status', v_policy.status,
    'sort_order', v_policy.sort_order,
    'created_at', v_policy.created_at,
    'updated_at', v_policy.updated_at,
    'translations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locale', t.locale,
        'title', t.title,
        'body_md', t.body_md,
        'updated_at', t.updated_at
      ) order by t.locale)
      from public.legal_policy_translations t
      where t.policy_id = v_policy.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_get_legal_policy(uuid) from public, anon;
grant execute on function public.admin_get_legal_policy(uuid) to authenticated;

-- ---------------------------------------------------------------- admin writes

create or replace function public.admin_create_legal_policy(
  p_slug text,
  p_sort_order integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_id uuid;
begin
  perform public.admin_require('legal.manage');
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,63}$' then
    raise exception 'invalid_slug';
  end if;
  if p_sort_order is null or p_sort_order not between 0 and 1000 then
    raise exception 'invalid_sort';
  end if;
  if exists (select 1 from public.legal_policies p where p.slug = v_slug) then
    raise exception 'slug_exists';
  end if;

  insert into public.legal_policies (slug, sort_order, status, updated_by)
  values (v_slug, p_sort_order, 'draft', (select auth.uid()))
  returning id into v_id;

  perform public.admin_log(
    'legal.policy.create', 'legal_policies', v_id::text,
    null,
    jsonb_build_object('slug', v_slug, 'sort_order', p_sort_order, 'status', 'draft'),
    null
  );

  return jsonb_build_object('id', v_id, 'slug', v_slug, 'status', 'draft', 'sort_order', p_sort_order);
end;
$$;

revoke all on function public.admin_create_legal_policy(text, integer) from public, anon;
grant execute on function public.admin_create_legal_policy(text, integer) to authenticated;

create or replace function public.admin_update_legal_policy(
  p_id uuid,
  p_slug text,
  p_status text,
  p_sort_order integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('legal.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,63}$' then
    raise exception 'invalid_slug';
  end if;
  if v_status not in ('draft', 'published') then
    raise exception 'invalid_status';
  end if;
  if p_sort_order is null or p_sort_order not between 0 and 1000 then
    raise exception 'invalid_sort';
  end if;
  if exists (select 1 from public.legal_policies p where p.slug = v_slug and p.id <> p_id) then
    raise exception 'slug_exists';
  end if;
  if v_status = 'published'
     and not exists (select 1 from public.legal_policy_translations t where t.policy_id = p_id) then
    raise exception 'translation_required';
  end if;

  select to_jsonb(p) into v_before from public.legal_policies p where p.id = p_id;
  if v_before is null then
    raise exception 'policy_not_found';
  end if;

  update public.legal_policies
     set slug = v_slug,
         status = v_status,
         sort_order = p_sort_order,
         updated_at = now(),
         updated_by = (select auth.uid())
   where id = p_id;

  select to_jsonb(p) into v_after from public.legal_policies p where p.id = p_id;

  perform public.admin_log(
    'legal.policy.update', 'legal_policies', p_id::text, v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_legal_policy(uuid, text, text, integer, text) from public, anon;
grant execute on function public.admin_update_legal_policy(uuid, text, text, integer, text) to authenticated;

create or replace function public.admin_delete_legal_policy(p_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
begin
  perform public.admin_require('legal.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  select to_jsonb(p) into v_before from public.legal_policies p where p.id = p_id;
  if v_before is null then
    raise exception 'policy_not_found';
  end if;

  delete from public.legal_policies p where p.id = p_id;

  perform public.admin_log(
    'legal.policy.delete', 'legal_policies', p_id::text, v_before, null, v_reason
  );

  return jsonb_build_object('id', p_id, 'deleted', true);
end;
$$;

revoke all on function public.admin_delete_legal_policy(uuid, text) from public, anon;
grant execute on function public.admin_delete_legal_policy(uuid, text) to authenticated;

create or replace function public.admin_upsert_legal_translation(
  p_policy_id uuid,
  p_locale text,
  p_title text,
  p_body_md text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_locale text := lower(btrim(coalesce(p_locale, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := coalesce(p_body_md, '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('legal.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if v_locale not in ('en','tr','es','pt','de','fr','ru','ar','fa','fil','id','zh','ja','ko','hi','th','ms') then
    raise exception 'invalid_locale';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 200 then
    raise exception 'invalid_title';
  end if;
  if char_length(btrim(v_body)) < 1 or char_length(v_body) > 200000 then
    raise exception 'invalid_body';
  end if;
  if not exists (select 1 from public.legal_policies p where p.id = p_policy_id) then
    raise exception 'policy_not_found';
  end if;

  select to_jsonb(t) into v_before
  from public.legal_policy_translations t
  where t.policy_id = p_policy_id and t.locale = v_locale;

  insert into public.legal_policy_translations (policy_id, locale, title, body_md, updated_by)
  values (p_policy_id, v_locale, v_title, v_body, (select auth.uid()))
  on conflict (policy_id, locale) do update
    set title = excluded.title,
        body_md = excluded.body_md,
        updated_at = now(),
        updated_by = excluded.updated_by;

  select to_jsonb(t) into v_after
  from public.legal_policy_translations t
  where t.policy_id = p_policy_id and t.locale = v_locale;

  perform public.admin_log(
    case when v_before is null then 'legal.translation.create' else 'legal.translation.update' end,
    'legal_policy_translations', p_policy_id::text || ':' || v_locale,
    case when v_before is null then null else jsonb_build_object('title', v_before->>'title') end,
    jsonb_build_object('locale', v_locale, 'title', v_title),
    v_reason
  );

  return jsonb_build_object(
    'policy_id', p_policy_id,
    'locale', v_locale,
    'title', v_title,
    'updated_at', v_after->>'updated_at'
  );
end;
$$;

revoke all on function public.admin_upsert_legal_translation(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_upsert_legal_translation(uuid, text, text, text, text) to authenticated;

create or replace function public.admin_delete_legal_translation(
  p_policy_id uuid,
  p_locale text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_locale text := lower(btrim(coalesce(p_locale, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
begin
  perform public.admin_require('legal.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  select to_jsonb(t) into v_before
  from public.legal_policy_translations t
  where t.policy_id = p_policy_id and t.locale = v_locale;
  if v_before is null then
    raise exception 'translation_not_found';
  end if;

  delete from public.legal_policy_translations t
  where t.policy_id = p_policy_id and t.locale = v_locale;

  perform public.admin_log(
    'legal.translation.delete', 'legal_policy_translations',
    p_policy_id::text || ':' || v_locale,
    jsonb_build_object('title', v_before->>'title'),
    null,
    v_reason
  );

  return jsonb_build_object('policy_id', p_policy_id, 'locale', v_locale, 'deleted', true);
end;
$$;

revoke all on function public.admin_delete_legal_translation(uuid, text, text) from public, anon;
grant execute on function public.admin_delete_legal_translation(uuid, text, text) to authenticated;


-- ---------------------------------------------------------------- permissions

insert into public.admin_permissions_catalog (permission, description) values
  ('legal.view', 'Hukuki politikaları listede görüntüleme'),
  ('legal.manage', 'Hukuki politika oluşturma, düzenleme, silme ve yayınlama')
on conflict do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'legal.view'),
  ('super_admin', 'legal.manage'),
  ('admin', 'legal.view'),
  ('admin', 'legal.manage'),
  ('moderator', 'legal.view'),
  ('support', 'legal.view')
on conflict do nothing;


-- ---------------------------------------------------------------- seed policies
-- Kaynak: litxtech.com/sigo mevcut uzun metinleri (EN) + otomatik TR taslak.
-- Admin panelinden düzenlenebilir; silinebilir; yeni dil/metin eklenebilir.

insert into public.legal_policies (slug, status, sort_order)
values ('privacy', 'published', 10)
on conflict (slug) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, 'en', $t$Sigo Privacy Policy$t$, $b$## 1. Scope and data controller

This Privacy Policy explains how LitxTech LLC ("LitxTech", "we", "us", or "our") collects, uses, shares, and protects personal
information when you use the Sigo mobile application on Android and iOS, and when you interact with Sigo-related support channels.
LitxTech LLC is a limited liability company registered in Wyoming, United States, and acts as the data controller for the processing
described in this policy.

Sigo is an adults-only social discovery and communication service. It is intended exclusively for users who are at least 18 years old.
By creating an account or using Sigo, you confirm that you meet this age requirement and that you have read this Privacy Policy. If you
do not agree with this policy, you must not use Sigo.

This policy is written to satisfy the transparency expectations of the Apple App Store and Google Play, as well as applicable data
protection frameworks, including the EU/UK General Data Protection Regulation (GDPR) where it applies and the Turkish Personal Data
Protection Law (KVKK) where it applies. It does not create rights beyond those provided by mandatory law.

## 2. Information we collect

We collect information that you provide directly, information generated when you use the service, and limited technical information
needed to operate, secure, and improve Sigo. The categories below describe the data we process.

**Account and identity data.** Email address, username, password credentials (stored in hashed or otherwise irreversibly
protected form by our authentication provider), date of birth (used for age eligibility and safety), country or region, preferred
language, and account status. We do not store your plain-text password.

**Profile data.** Optional display name, biography, profile photo, interests or other profile fields you choose to add,
and privacy settings such as whether you appear in discovery, whether you show a last-seen indicator, your per-minute call rate, and
whether you have enabled location sharing.

**Messaging and content data.** Messages you send and receive, attachments such as photos, location messages you choose to
send, timestamps, delivery and read indicators, reactions, edits and deletion records, mute and archive flags, block lists, and reports.
When you use the translation feature, the text of the message you ask to translate is transmitted to our translation provider so that a
translation can be returned. Sigo messages are not end-to-end encrypted; see Section 8 for details.

**Call data.** The participants in a call, call start and end times, duration, connection quality signals, and coin
transaction records associated with paid call features. We do not use the content of your video or audio for advertising or marketing.
LiveKit provides the real-time media infrastructure used for calls.

**Location data.** When you set a location, we store latitude, longitude, an optional location label, and the time of the
update. Your exact coordinates are visible only to you and are not shared with other users by default. In nearby discovery, your
location is rounded to approximately one kilometer and distances are rounded to whole kilometers. If you explicitly send a location in
a chat, that location becomes visible to the members of that conversation. You can remove your saved location at any time from your
profile settings.

**Technical and security data.** Device model and operating system, app version, language and locale, IP address,
authentication and session records, crash reports, error logs, and security event logs. We use this information to operate the service,
prevent abuse, investigate reports, and maintain reliability.

**Coins and transactions.** Coin balance, coin grants, spending history, and records of paid feature usage. If an in-app
purchase provider is enabled, payment card details are processed directly by that provider and its platform; Sigo does not store full
card numbers.

## 3. Why we process your information

We process personal information only when we have a lawful basis to do so. Depending on the context, we rely on the following bases:

- **Performance of a contract.** To create and maintain your account, provide messaging, calls, discovery, location
features you enable, and customer support.
- **Legal obligation.** To enforce the 18+ requirement, respond to lawful requests, maintain required records, and comply
with applicable law.
- **Legitimate interests.** To keep Sigo safe, detect fraud and abuse, moderate content, prevent spam, improve reliability,
and protect our users and our service. We balance these interests against your rights and freedoms.
- **Consent.** For optional features that require it, such as enabling location sharing or granting device permissions for
camera, microphone, photos, or location. You may withdraw consent at any time through your device settings or the relevant in-app
control.

We do not sell your personal information, and we do not use the content of your private messages or calls to build advertising profiles.

## 4. How location features work

Location is optional and off by default. Sigo is designed to let you benefit from nearby discovery without exposing your exact
position. The following rules apply:

- Your exact saved coordinates are stored in a private area of our database and are visible only to you.
- Nearby discovery uses rounded coordinates and rounded distances, so other users see an approximate area rather than your precise location.
- Other users cannot obtain your exact coordinates through the app.
- If you send a location message in a chat, that specific location is shared with the members of that conversation at that moment.
- You can change or remove your saved location at any time in your profile settings.

You are responsible for the locations you choose to send and for respecting the privacy of other people. Do not share another person's
location without their permission.

## 5. When we share information

We share personal information only as described in this policy, with service providers that help us operate Sigo, or when required by
law. We do not sell personal information.

**Infrastructure and service providers.** We use Supabase for authentication and database services, Cloudflare for media
storage and API infrastructure, LiveKit for real-time video call infrastructure, Mapbox for maps and reverse geocoding, and a translation
provider (currently DeepSeek) when you request a translation. These providers process information on our behalf or as independent
controllers where required by their terms, and are permitted to use it only to provide their services to us.

**Other users.** Your public profile information, messages you send, and locations you deliberately share are visible to the
users you interact with according to your settings. Profile photos may be served through publicly readable object URLs. Do not upload
content you are not comfortable sharing.

**Safety and legal requests.** We may disclose information when we believe in good faith that disclosure is necessary to
comply with law, respond to valid legal process, protect the safety of any person, investigate child safety concerns, address fraud or
security issues, or enforce our Terms of Service. Where legally permitted, we may notify you of such requests.

**Professional advisers and business transfers.** We may share information with accountants, auditors, and legal advisers
under confidentiality obligations. If LitxTech is involved in a merger, acquisition, financing, or sale of assets, information may be
transferred as part of that transaction, subject to this policy and applicable law.

## 6. International transfers

LitxTech LLC is based in the United States, and our service providers may process information in the United States and other countries.
As a result, your personal information may be transferred to, stored in, or accessed from a country other than your own, where data
protection laws may differ.

Where required, we use appropriate safeguards for these transfers, such as contractual data protection terms with our providers, and we
rely on your consent where a transfer requires it under applicable law, including for transfers from Turkey under the KVKK. You may
contact us for more information about the safeguards we use.

## 7. Retention and deletion

We retain personal information for as long as your account remains active and for as long as needed to provide the service, comply with
legal obligations, resolve disputes, and enforce our agreements. Retention periods vary by data type and purpose.

When you request account deletion and we verify the request, we aim to delete or anonymize your account and associated personal data
within 30 days, except where we are required or permitted to retain certain records. Examples of records that may be retained for a
limited period include security and fraud logs, records needed to comply with law, records related to ongoing investigations or
reports, and records needed to establish or defend legal claims.

Messages you have sent may remain visible to other participants in their chat history even after your account is deleted, because those
messages form part of their conversation records. Removing the app from your device does not delete your account or your data.

## 8. Security

We use technical and organizational measures designed to protect personal information, including encryption in transit, database access
controls and row-level security, separation of privileges, and access logging. We limit access to personal information to personnel and
providers who need it to operate and secure the service.

No system is completely secure, and no method of transmission or storage can be guaranteed to be perfectly secure. Sigo messages are
not end-to-end encrypted, which means they are protected in transit and by access controls but are not encrypted in a way that prevents
the service from accessing their content. Do not use Sigo to send highly sensitive information such as financial account numbers,
government identifiers, or medical records.

If we become aware of a security incident that affects your personal information, we will notify you and relevant authorities as required
by applicable law.

## 9. Your privacy rights

Depending on where you live, you may have some or all of the following rights: to access your personal information, to correct
inaccurate information, to delete information, to restrict or object to certain processing, to receive a portable copy of information
you provided, and to withdraw consent where processing is based on consent.

To exercise a right, contact us at support@litxtech.com
. We may ask for information to verify your identity before fulfilling a request. We will respond within the time required by
applicable law. You also have the right to lodge a complaint with your local data protection authority, such as the Turkish Personal
Data Protection Authority (KVKK) or the supervisory authority in your EU/UK country of residence.

You can update much of your profile information directly in the app and can remove your saved location from your profile settings. To
delete your account, see our
Account Deletion page

.

## 10. Children and age eligibility

Sigo is not directed to anyone under 18, and we do not knowingly collect personal information from children. Accounts that we identify
as belonging to a person under 18 are closed and the associated data is deleted, subject to legal retention obligations.

If you believe that a child has created a Sigo account or is otherwise using the service, please report it immediately through the
in-app reporting tools or by contacting support@litxtech.com
. See our
Child Safety Policy
for more information.

## 11. Cookies and similar technologies

The Sigo mobile app does not use advertising cookies. Our website may use strictly necessary cookies and similar technologies to
operate, secure, and measure the performance of the site. Where required, we ask for consent before using non-essential technologies.
You can control cookies through your browser settings.

## 12. Changes to this policy

We may update this Privacy Policy to reflect changes in our service, legal requirements, or industry practices. When we make material
changes, we will publish the updated version on this page, update the "Last updated" date, and provide additional notice in the app or
by email where appropriate.

Your continued use of Sigo after the effective date of an updated policy means that you accept the updated policy. If you do not agree,
you should stop using the service and delete your account.

## 13. Contact us

If you have questions, requests, or complaints about this Privacy Policy or our handling of your personal information, contact:

**LitxTech LLC**


Wyoming, United States


Email: support@litxtech.com


Privacy requests: use the subject line "Sigo Privacy Request".$b$
from public.legal_policies p where p.slug = 'privacy'
on conflict (policy_id, locale) do nothing;


insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, 'tr', $t$Gizlilik Politikası$t$, $b$## 1. Kapsam ve veri sorumlusu

Bu Gizlilik Politikası, LitxTech LLC'nin ("LitxTech", "biz" veya "bizim") Android ve iOS üzerinde Sigo mobil uygulamasını kullandığınızda ve Sigo ile ilgili destek kanallarıyla etkileşimde bulunduğunuzda kişisel bilgileri nasıl topladığını, kullandığını, paylaştığını ve koruduğunu açıklar. LitxTech LLC, Amerika Birleşik Devletleri'nin Wyoming eyaletinde tescil edilmiş bir limited şirket olup bu politikada açıklanan işleme faaliyetleri bakımından veri sorumlusu olarak hareket eder.

Sigo, yalnızca yetişkinlere yönelik bir sosyal keşif ve iletişim hizmetidir. Yalnızca en az 18 yaşında olan kullanıcılara yöneliktir. Bir hesap oluşturarak veya Sigo'yu kullanarak bu yaş koşulunu karşıladığınızı ve bu Gizlilik Politikasını okuduğunuzu teyit edersiniz. Bu politikayla aynı görüşte değilseniz Sigo'yu kullanmamalısınız.

Bu politika, Apple App Store ve Google Play'in şeffaflık beklentilerini ve yürürlükte olduğu ölçüde AB/BK Genel Veri Koruma Tüzüğü (GDPR) ile yürürlükte olduğu ölçüde Türkiye Kişisel Verilerin Korunması Kanunu (KVKK) dahil olmak üzere geçerli veri koruma çerçevelerini karşılamak üzere yazılmıştır. Emredici hukukun sağladıklarının ötesinde haklar yaratmaz.

## 2. Topladığımız bilgiler

Doğrudan sağladığınız bilgileri, hizmeti kullandığınızda oluşturulan bilgileri ve Sigo'yu işletmek, güvenliğini sağlamak ve geliştirmek için gereken sınırlı teknik bilgileri toplarız. Aşağıdaki kategoriler işlediğimiz verileri açıklar.

**Hesap ve kimlik verileri.** E-posta adresi, kullanıcı adı, parola kimlik bilgileri (kimlik doğrulama sağlayıcımız tarafından karma veya başka şekilde geri döndürülemez biçimde korunmuş olarak saklanır), doğum tarihi (yaş uygunluğu ve güvenlik için kullanılır), ülke veya bölge, tercih edilen dil ve hesap durumu. Düz metin parolanızı saklamayız.

**Profil verileri.** İsteğe bağlı görünen ad, biyografi, profil fotoğrafı, ilgi alanları veya eklemeyi seçtiğiniz diğer profil alanları ve keşifte görünüp görünmediğiniz, son görülme göstergesi gösterip göstermediğiniz, dakika başına arama ücretiniz ve konum paylaşımını etkinleştirip etkinleştirmediğiniz gibi gizlilik ayarları.

**Mesajlaşma ve içerik verileri.** Gönderdiğiniz ve aldığınız mesajlar, fotoğraf gibi ekler, göndermeyi seçtiğiniz konum mesajları, zaman damgaları, teslim ve okundu göstergeleri, tepkiler, düzenleme ve silme kayıtları, sessize alma ve arşivleme işaretleri, engel listeleri ve bildirimler. Çeviri özelliğini kullandığınızda, çevrilmesini istediğiniz mesajın metni, bir çeviri döndürülebilmesi için çeviri sağlayıcımıza iletilir. Sigo mesajları uçtan uca şifreli değildir; ayrıntılar için Bölüm 8'e bakın.

**Arama verileri.** Aramadaki katılımcılar, arama başlangıç ve bitiş zamanları, süre, bağlantı kalitesi sinyalleri ve ücretli arama özellikleriyle ilişkili coin işlem kayıtları. Video veya ses içeriğinizi reklam veya pazarlama amacıyla kullanmayız. LiveKit, aramalar için kullanılan gerçek zamanlı medya altyapısını sağlar.

**Konum verileri.** Bir konum belirlediğinizde enlem, boylam, isteğe bağlı bir konum etiketi ve güncelleme zamanını saklarız. Kesin koordinatlarınız yalnızca sizin tarafınızdan görülebilir ve varsayılan olarak diğer kullanıcılarla paylaşılmaz. Yakındaki keşifte konumunuz yaklaşık bir kilometreye yuvarlanır ve mesafeler tam kilometreye yuvarlanır. Bir sohbette açıkça bir konum gönderirseniz, o konum o konuşmanın üyeleri tarafından görülebilir hale gelir. Kaydedilmiş konumunuzu istediğiniz zaman profil ayarlarınızdan kaldırabilirsiniz.

**Teknik ve güvenlik verileri.** Cihaz modeli ve işletim sistemi, uygulama sürümü, dil ve yerel ayar, IP adresi, kimlik doğrulama ve oturum kayıtları, çökme raporları, hata günlükleri ve güvenlik olay günlükleri. Bu bilgileri hizmeti işletmek, kötüye kullanımı önlemek, bildirimleri soruşturmak ve güvenilirliği sürdürmek için kullanırız.

**Coinler ve işlemler.** Coin bakiyesi, coin tahsisleri, harcama geçmişi ve ücretli özellik kullanım kayıtları. Bir uygulama içi satın alma sağlayıcısı etkinleştirilmişse, ödeme kartı bilgileri doğrudan o sağlayıcı ve platformu tarafından işlenir; Sigo tam kart numaralarını saklamaz.

## 3. Bilgilerinizi neden işliyoruz

Kişisel bilgileri yalnızca bunu yapmak için hukuki bir dayanağımız olduğunda işleriz. Bağlama göre aşağıdaki dayanaklara güveniriz:

- **Sözleşmenin ifası.** Hesabınızı oluşturmak ve sürdürmek, mesajlaşma, aramalar, keşif, etkinleştirdiğiniz konum özellikleri ve müşteri desteği sağlamak için.
- **Hukuki yükümlülük.** 18+ koşulunu uygulamak, hukuka uygun taleplere yanıt vermek, gerekli kayıtları tutmak ve geçerli hukuka uymak için.
- **Meşru menfaatler.** Sigo'yu güvenli tutmak, dolandırıcılık ve kötüye kullanımı tespit etmek, içeriği denetlemek, spam'i önlemek, güvenilirliği artırmak ve kullanıcılarımızı ve hizmetimizi korumak için. Bu menfaatleri haklarınız ve özgürlüklerinizle dengeleriz.
- **Açık rıza.** Konum paylaşımını etkinleştirmek veya kamera, mikrofon, fotoğraflar ya da konum için cihaz izinleri vermek gibi bunu gerektiren isteğe bağlı özellikler için. Açık rızanızı istediğiniz zaman cihaz ayarlarınız veya ilgili uygulama içi kontrol aracılığıyla geri çekebilirsiniz.

Kişisel bilgilerinizi satmayız ve özel mesajlarınızın veya aramalarınızın içeriğini reklam profilleri oluşturmak için kullanmayız.

## 4. Konum özellikleri nasıl çalışır

Konum isteğe bağlıdır ve varsayılan olarak kapalıdır. Sigo, kesin konumunuzu açığa çıkarmadan yakındaki keşiften yararlanmanızı sağlamak üzere tasarlanmıştır. Aşağıdaki kurallar geçerlidir:

- Kaydedilmiş kesin koordinatlarınız veritabanımızın özel bir alanında saklanır ve yalnızca sizin tarafınızdan görülebilir.
- Yakındaki keşif, yuvarlanmış koordinatlar ve yuvarlanmış mesafeler kullanır; böylece diğer kullanıcılar kesin konumunuz yerine yaklaşık bir bölge görür.
- Diğer kullanıcılar uygulama aracılığıyla kesin koordinatlarınızı elde edemez.
- Bir sohbette konum mesajı gönderirseniz, o belirli konum o anda o konuşmanın üyeleriyle paylaşılır.
- Kaydedilmiş konumunuzu istediğiniz zaman profil ayarlarınızdan değiştirebilir veya kaldırabilirsiniz.

Göndermeyi seçtiğiniz konumlardan ve diğer kişilerin gizliliğine saygı göstermekten siz sorumlusunuz. Başka bir kişinin konumunu izni olmadan paylaşmayın.

## 5. Bilgileri ne zaman paylaşırız

Kişisel bilgileri yalnızca bu politikada açıklandığı şekilde, Sigo'yu işletmemize yardımcı olan hizmet sağlayıcılarla veya hukuken gerekli olduğunda paylaşırız. Kişisel bilgileri satmayız.

**Altyapı ve hizmet sağlayıcıları.** Kimlik doğrulama ve veritabanı hizmetleri için Supabase, medya depolama ve API altyapısı için Cloudflare, gerçek zamanlı görüntülü arama altyapısı için LiveKit, haritalar ve ters coğrafi kodlama için Mapbox ve bir çeviri talep ettiğinizde bir çeviri sağlayıcısı (şu anda DeepSeek) kullanırız. Bu sağlayıcılar bilgileri bizim adımıza veya kendi koşullarının gerektirdiği durumlarda bağımsız veri sorumluları olarak işler ve bu bilgileri yalnızca bize hizmetlerini sağlamak için kullanmalarına izin verilir.

**Diğer kullanıcılar.** Herkese açık profil bilgileriniz, gönderdiğiniz mesajlar ve kasıtlı olarak paylaştığınız konumlar, ayarlarınıza göre etkileşimde bulunduğunuz kullanıcılar tarafından görülebilir. Profil fotoğrafları herkese açık okunabilir nesne URL'leri aracılığıyla sunulabilir. Paylaşmaktan rahatsız olmadığınız içerikleri yükleyin.

**Güvenlik ve hukuki talepler.** Hukuka uymak, geçerli hukuki sürece yanıt vermek, herhangi bir kişinin güvenliğini korumak, çocuk güvenliği endişelerini soruşturmak, dolandırıcılık veya güvenlik sorunlarını ele almak ya da Hizmet Koşullarımızı uygulamak için açıklamanın gerekli olduğuna iyi niyetle inandığımızda bilgileri açıklayabiliriz. Hukuken izin verildiği durumlarda, bu tür talepleri size bildirebiliriz.

**Profesyonel danışmanlar ve işletme devirleri.** Bilgileri gizlilik yükümlülükleri altında muhasebeciler, denetçiler ve hukuk danışmanlarıyla paylaşabiliriz. LitxTech bir birleşme, devralma, finansman veya varlık satışına dahil olursa, bilgiler bu işlemin bir parçası olarak, bu politikaya ve geçerli hukuka tabi olarak devredilebilir.

## 6. Uluslararası aktarımlar

LitxTech LLC Amerika Birleşik Devletleri'nde yerleşiktir ve hizmet sağlayıcılarımız bilgileri Amerika Birleşik Devletleri'nde ve diğer ülkelerde işleyebilir. Sonuç olarak, kişisel bilgileriniz veri koruma yasalarının farklı olabileceği, kendi ülkenizden başka bir ülkeye aktarılabilir, orada saklanabilir veya oradan erişilebilir.

Gerektiğinde, bu aktarımlar için sağlayıcılarımızla yapılan sözleşmesel veri koruma hükümleri gibi uygun güvenceler kullanırız ve KVKK kapsamında Türkiye'den yapılan aktarımlar dahil olmak üzere, geçerli hukuk uyarınca bir aktarımın açık rıza gerektirdiği durumlarda açık rızanıza dayanırız. Kullandığımız güvenceler hakkında daha fazla bilgi için bizimle iletişime geçebilirsiniz.

## 7. Saklama ve silme

Kişisel bilgileri, hesabınız aktif kaldığı sürece ve hizmeti sağlamak, hukuki yükümlülüklere uymak, uyuşmazlıkları çözmek ve anlaşmalarımızı uygulamak için gereken süre boyunca saklarız. Saklama süreleri veri türüne ve amaca göre değişir.

Hesap silme talebinde bulunduğunuzda ve talebi doğruladığımızda, belirli kayıtları saklamamızın gerekli veya izinli olduğu durumlar hariç olmak üzere, hesabınızı ve ilgili kişisel verileri 30 gün içinde silmeyi veya anonim hale getirmeyi hedefleriz. Sınırlı bir süre boyunca saklanabilecek kayıtlara örnek olarak güvenlik ve dolandırıcılık günlükleri, hukuka uymak için gereken kayıtlar, devam eden soruşturmalar veya bildirimlerle ilgili kayıtlar ve hukuki talepleri tesis etmek veya savunmak için gereken kayıtlar sayılabilir.

Gönderdiğiniz mesajlar, hesabınız silindikten sonra bile diğer katılımcıların sohbet geçmişlerinde görünür kalabilir, çünkü bu mesajlar onların konuşma kayıtlarının bir parçasını oluşturur. Uygulamayı cihazınızdan kaldırmak hesabınızı veya verilerinizi silmez.

## 8. Güvenlik

Kişisel bilgileri korumak üzere tasarlanmış teknik ve idari tedbirler kullanırız; bunlar arasında aktarım sırasında şifreleme, veritabanı erişim kontrolleri ve satır düzeyi güvenlik, yetki ayrımı ve erişim günlüklemesi yer alır. Kişisel bilgilere erişimi, hizmeti işletmek ve güvenliğini sağlamak için buna ihtiyaç duyan personel ve sağlayıcılarla sınırlarız.

Hiçbir sistem tamamen güvenli değildir ve hiçbir aktarım veya saklama yönteminin kusursuz biçimde güvenli olduğu garanti edilemez. Sigo mesajları uçtan uca şifreli değildir; bu, aktarım sırasında ve erişim kontrolleriyle korundukları, ancak hizmetin içeriklerine erişmesini engelleyecek şekilde şifrelenmedikleri anlamına gelir. Finansal hesap numaraları, devlet kimlik numaraları veya tıbbi kayıtlar gibi son derece hassas bilgileri göndermek için Sigo'yu kullanmayın.

Kişisel bilgilerinizi etkileyen bir güvenlik olayından haberdar olursak, geçerli hukukun gerektirdiği şekilde sizi ve ilgili makamları bilgilendiririz.

## 9. Gizlilik haklarınız

Yaşadığınız yere bağlı olarak, aşağıdaki hakların bazılarına veya tamamına sahip olabilirsiniz: kişisel bilgilerinize erişme, yanlış bilgileri düzeltme, bilgileri silme, belirli işleme faaliyetlerini kısıtlama veya bunlara itiraz etme, sağladığınız bilgilerin taşınabilir bir kopyasını alma ve işlemenin açık rızaya dayandığı durumlarda açık rızayı geri çekme.

Bir hakkı kullanmak için support@litxtech.com
 adresinden bizimle iletişime geçin. Bir talebi yerine getirmeden önce kimliğinizi doğrulamak için bilgi isteyebiliriz. Geçerli hukukun gerektirdiği süre içinde yanıt veririz. Ayrıca, Türkiye Kişisel Verileri Koruma Kurumu (KVKK) veya ikamet ettiğiniz AB/BK ülkesindeki denetim makamı gibi yerel veri koruma makamına şikayette bulunma hakkınız da vardır.

Profil bilgilerinizin çoğunu doğrudan uygulamada güncelleyebilir ve kaydedilmiş konumunuzu profil ayarlarınızdan kaldırabilirsiniz. Hesabınızı silmek için
Hesap Silme
sayfamıza bakın

.

## 10. Çocuklar ve yaş uygunluğu

Sigo 18 yaşından küçük hiç kimseye yönelik değildir ve çocuklardan bilerek kişisel bilgi toplamayız. 18 yaşından küçük bir kişiye ait olduğunu tespit ettiğimiz hesaplar kapatılır ve ilgili veriler, hukuki saklama yükümlülüklerine tabi olarak silinir.

Bir çocuğun Sigo hesabı oluşturduğuna veya hizmeti başka bir şekilde kullandığına inanıyorsanız, lütfen bunu derhal uygulama içi bildirim araçları aracılığıyla veya support@litxtech.com
 adresinden iletişime geçerek bildirin. Daha fazla bilgi için
Çocuk Güvenliği Politikamıza
bakın.

## 11. Çerezler ve benzer teknolojiler

Sigo mobil uygulaması reklam çerezleri kullanmaz. Web sitemiz, siteyi işletmek, güvenliğini sağlamak ve performansını ölçmek için kesinlikle gerekli çerezler ve benzer teknolojiler kullanabilir. Gerektiğinde, temel olmayan teknolojileri kullanmadan önce açık rıza isteriz. Çerezleri tarayıcı ayarlarınız aracılığıyla kontrol edebilirsiniz.

## 12. Bu politikadaki değişiklikler

Bu Gizlilik Politikasını hizmetimizdeki, hukuki gerekliliklerdeki veya sektör uygulamalarındaki değişiklikleri yansıtmak üzere güncelleyebiliriz. Önemli değişiklikler yaptığımızda, güncellenmiş sürümü bu sayfada yayımlar, "Son güncelleme" tarihini günceller ve uygun olduğu durumlarda uygulamada veya e-posta yoluyla ek bildirimde bulunuruz.

Güncellenmiş bir politikanın yürürlük tarihinden sonra Sigo'yu kullanmaya devam etmeniz, güncellenmiş politikayı kabul ettiğiniz anlamına gelir. Aynı görüşte değilseniz hizmeti kullanmayı bırakmalı ve hesabınızı silmelisiniz.

## 13. Bizimle iletişime geçin

Bu Gizlilik Politikası veya kişisel bilgilerinizi işleme şeklimiz hakkında sorularınız, talepleriniz veya şikayetleriniz varsa iletişime geçin:

**LitxTech LLC**


Wyoming, Amerika Birleşik Devletleri


E-posta: support@litxtech.com


Gizlilik talepleri: "Sigo Privacy Request" konu satırını kullanın.$b$
from public.legal_policies p where p.slug = 'privacy'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policies (slug, status, sort_order)
values ('terms', 'published', 20)
on conflict (slug) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, 'en', $t$Sigo Terms of Service$t$, $b$## 1. Agreement and parties

These Terms of Service ("Terms") form a binding agreement between LitxTech LLC, a limited liability company registered in Wyoming,
United States ("LitxTech", "we", "us", or "our"), and you, the individual using the Sigo mobile application and related services
(collectively, the "Service"). By creating an account, accessing, or using the Service, you agree to these Terms.

If you do not agree to these Terms, you must not access or use the Service. If you use the Service on behalf of an organization, you
represent that you have authority to bind that organization to these Terms.

## 2. Eligibility and age requirement

Sigo is strictly for adults. You must be at least 18 years old, and must be legally permitted to use the Service under the laws of your
country of residence, to create an account. The Service is not intended for anyone under 18.

You must provide a truthful date of birth and accurate account information. We apply server-side age checks and may request additional
verification where permitted by law. Providing a false age, using another person's identity, or creating an account for or on behalf of
a person under 18 is a serious violation of these Terms and may result in immediate suspension or termination, deletion of the account,
and, where required, reporting to the appropriate authorities.

## 3. Your account and security

You are responsible for maintaining the confidentiality of your login credentials and for all activity that occurs under your account.
Do not share your password with anyone. If you believe your account has been accessed without authorization, notify us immediately at support@litxtech.com
.

Accounts are personal and may not be sold, transferred, rented, or shared. You may not create multiple accounts to evade a suspension,
block, or other enforcement action. We may require you to verify your email address or other account information to protect the Service
and its users.

## 4. Acceptable use

You agree to use Sigo lawfully and respectfully. The following conduct is prohibited and may result in suspension, termination, content
removal, and reporting to authorities where appropriate:

- Any sexual content involving minors, child sexual abuse material, grooming, sextortion, trafficking, or any attempt to contact or recruit a person under 18.
- Harassment, threats, stalking, bullying, hate speech, discrimination, or incitement to violence.
- Recording or sharing another person's image, voice, or personal information without their consent.
- Fraud, scams, impersonation, catfishing, spam, or promotion of illegal products or services.
- Sharing or tracking another person's location without permission, or using location features to deceive or endanger others.
- Attempting to access accounts or data that do not belong to you, or circumventing security, age, or moderation controls.
- Reverse engineering, scraping, automated access, malware, or any activity that disrupts or burdens the Service.
- Using the Service to violate applicable law or the rights of any person, including intellectual property and privacy rights.

## 5. Messaging, calls, and user content

You are solely responsible for the content you send, upload, or share through the Service, including messages, photos, and location
messages. You must have all necessary permissions before recording or sharing another person's image, voice, or information.

Sigo messages are not end-to-end encrypted. This means that messages are protected in transit and by access controls, but the Service is
technically able to access their content for purposes such as delivering, storing, and moderating them. Do not use Sigo to transmit
highly sensitive information such as financial account numbers, government identifiers, or medical records.

We may review reports and, where necessary, content associated with a report in order to investigate safety issues, enforce these
Terms, comply with law, or protect users. We may remove content and restrict or terminate accounts that violate these Terms. We are not
obligated to monitor all content, and we do not guarantee that any content will remain available.

Calls are provided through third-party real-time infrastructure. Call quality depends on your device, network, and other factors outside
our control. We do not guarantee that calls will be uninterrupted, error-free, or available at all times.

## 6. Location features

Location features are optional. When you enable location sharing or set a location, you consent to the processing described in our
Privacy Policy. Nearby discovery uses approximate coordinates and distances, but if you send a location in a chat, that location is
shared with the members of that conversation.

You must not use location features to mislead, track, threaten, or endanger another person. You must not share another person's location
without their knowledge and consent. Location information may not be accurate, complete, or current, and you should not rely on it for
emergency, navigation, or safety-critical purposes.

## 7. Coins and paid features

Sigo may offer in-app coins and paid features, such as per-minute calls or other premium interactions. Coins are a limited, revocable
license to use in-app features. They are not money, do not earn interest, have no cash value, and cannot be redeemed, transferred, or
exchanged for cash except where required by applicable law.

Bonus or promotional coins may be subject to additional conditions and may expire or be removed if we detect abuse. Prices, features,
and availability may change. If purchases are offered through the Apple App Store or Google Play, the platform's payment terms,
refund policies, and consumer protections also apply. Nothing in these Terms limits mandatory consumer rights.

We may correct coin balances or transaction records affected by errors, fraud, or abuse. If we terminate your account for a violation of
these Terms, you may lose access to unused coins and paid features, to the extent permitted by law.

## 8. Your content and licence to us

You retain ownership of the content you create and share through Sigo. To operate, provide, and improve the Service, you grant LitxTech a
worldwide, non-exclusive, royalty-free licence to host, store, reproduce, transmit, display, and process your content solely as
necessary to provide the Service, comply with law, and enforce these Terms. This licence ends when your content is deleted from our
systems, except for copies retained in backups or as required by law.

You represent that you have the rights necessary to grant this licence and that your content does not infringe the rights of any third
party. We do not claim ownership of your private messages or profile content.

## 9. Our intellectual property

The Service, including the Sigo app, software, design, graphics, trademarks, logos, and documentation, is owned by LitxTech or its
licensors and is protected by intellectual property laws. Subject to these Terms, we grant you a limited, personal, non-exclusive,
non-transferable, revocable licence to use the app for your personal, non-commercial use.

You may not copy, modify, distribute, sell, lease, reverse engineer, or create derivative works from the Service except as expressly
permitted by law. All rights not expressly granted are reserved.

## 10. Moderation and enforcement

We may investigate suspected violations, remove content, restrict features, suspend accounts, or terminate accounts. Enforcement
decisions may consider the severity and context of the conduct, prior violations, and the safety of our users. Child safety violations
are treated as zero-tolerance matters and may result in immediate permanent termination and reporting to law enforcement or child
protection authorities.

If your account is restricted or terminated, you may appeal by contacting support@litxtech.com
. We will review appeals in good faith but are not obligated to restore any account or content.

## 11. Third-party services and app stores

The Service relies on third-party providers, including Supabase, Cloudflare, LiveKit, Mapbox, and translation services. Your use of
third-party services may be subject to their own terms and privacy policies. We are not responsible for third-party services that we do
not control.

If you download Sigo from the Apple App Store or Google Play, you acknowledge that these Terms are between you and LitxTech, not with
Apple or Google. Apple and Google have no obligation to provide maintenance or support for the Service. Their respective terms and
policies apply to your use of their platforms. Nothing in these Terms limits rights you may have under applicable app store rules or
mandatory consumer law.

## 12. Suspension and termination

You may stop using the Service at any time and may request deletion of your account as described on our Account Deletion page. We may
suspend or terminate your access if you violate these Terms, if required by law, or if we discontinue the Service. We may also remove
or disable features for operational, security, or legal reasons.

Upon termination, your right to use the Service ends immediately. Sections that by their nature should survive termination, including
intellectual property, disclaimers, limitation of liability, indemnity, and governing law, will survive.

## 13. Disclaimers

The Service is provided on an "as is" and "as available" basis to the maximum extent permitted by law. We do not warrant that the
Service will be uninterrupted, secure, error-free, or free of harmful components, or that content will be accurate or reliable. We do
not endorse or verify the identity, intentions, or statements of any user.

You are responsible for your interactions with other users, both online and offline. Use caution when communicating with strangers and
never share sensitive information or meet someone in an unsafe manner. Sigo is not an emergency service and must not be used to request
emergency assistance.

Some jurisdictions do not allow the exclusion of certain warranties, so some of the above exclusions may not apply to you. Mandatory
consumer rights are not affected.

## 14. Limitation of liability

To the maximum extent permitted by applicable law, LitxTech and its officers, directors, employees, and service providers will not be
liable for indirect, incidental, special, consequential, or punitive damages, or for loss of profits, data, goodwill, or other
intangible losses, arising from or related to your use of the Service or interactions with other users.

To the maximum extent permitted by law, our total aggregate liability for all claims relating to the Service will not exceed the greater
of the amount you paid to LitxTech for the Service in the twelve months before the claim or USD 100. This limitation does not apply to
liability that cannot be limited by law, including liability for intentional misconduct or gross negligence where such limitation is
prohibited.

## 15. Indemnity

To the extent permitted by law, you agree to indemnify and hold harmless LitxTech and its officers, directors, employees, and agents from
claims, liabilities, damages, losses, and expenses, including reasonable legal fees, arising from your content, your use of the Service,
your violation of these Terms, or your violation of the rights of another person.

## 16. Governing law and disputes

These Terms are governed by the laws of the State of Wyoming, United States, without regard to conflict-of-law rules. This choice of
law does not deprive you of mandatory protections under the law of your country of residence.

Subject to any mandatory local law, disputes arising out of or relating to these Terms or the Service will be resolved in the state or
federal courts located in Wyoming, United States, and you consent to their jurisdiction. Before filing a formal claim, you agree to
contact us at support@litxtech.com so that we can try to resolve the issue informally.

## 17. Changes to these Terms

We may update these Terms from time to time. When we make material changes, we will publish the updated Terms on this page, update the
"Last updated" date, and provide additional notice in the app where appropriate. Changes take effect when published unless we state
otherwise.

Your continued use of the Service after the effective date means that you accept the updated Terms. If you do not agree, you must stop
using the Service and delete your account.

## 18. Contact

Questions about these Terms should be sent to:

**LitxTech LLC**


Wyoming, United States


Email: support@litxtech.com


Subject line: "Sigo Terms".$b$
from public.legal_policies p where p.slug = 'terms'
on conflict (policy_id, locale) do nothing;


insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, 'tr', $t$Kullanım Şartları$t$, $b$## 1. Sözleşme ve taraflar

İşbu Hizmet Şartları ("Şartlar"), Amerika Birleşik Devletleri'nin Wyoming eyaletinde tescil edilmiş bir limited şirket olan LitxTech LLC
("LitxTech", "biz" veya "bizim") ile Sigo mobil uygulamasını ve ilgili hizmetleri (topluca "Hizmet") kullanan siz gerçek kişi arasında
bağlayıcı bir sözleşme oluşturur. Bir hesap oluşturarak, Hizmete erişerek veya Hizmeti kullanarak işbu Şartları kabul etmiş olursunuz.

İşbu Şartları kabul etmiyorsanız, Hizmete erişmemeli veya Hizmeti kullanmamalısınız. Hizmeti bir kuruluş adına kullanmanız halinde, söz
konusu kuruluşu işbu Şartlarla bağlamaya yetkili olduğunuzu beyan edersiniz.

## 2. Uygunluk ve yaş şartı

Sigo yalnızca yetişkinlere yöneliktir. Hesap oluşturabilmek için en az 18 yaşında olmanız ve ikamet ettiğiniz ülkenin yasaları uyarınca
Hizmeti kullanmaya yasal olarak izinli olmanız gerekir. Hizmet, 18 yaşından küçük hiç kimseye yönelik değildir.

Gerçeğe uygun bir doğum tarihi ve doğru hesap bilgileri sağlamalısınız. Sunucu tarafında yaş kontrolleri uygularız ve yasaların izin
verdiği durumlarda ek doğrulama talep edebiliriz. Yanlış yaş bildirmek, başka bir kişinin kimliğini kullanmak veya 18 yaşından küçük bir
kişi için ya da onun adına hesap oluşturmak işbu Şartların ciddi bir ihlalidir ve derhal askıya alma veya fesih, hesabın silinmesi ve
gerektiği hallerde ilgili makamlara bildirim ile sonuçlanabilir.

## 3. Hesabınız ve güvenlik

Giriş bilgilerinizin gizliliğini korumak ve hesabınız altında gerçekleşen tüm faaliyetlerden siz sorumlusunuz. Parolanızı hiç kimseyle
paylaşmayın. Hesabınıza yetkisiz olarak erişildiğini düşünüyorsanız, derhal support@litxtech.com
 adresinden bize bildirin.

Hesaplar kişiseldir ve satılamaz, devredilemez, kiralanamaz veya paylaşılamaz. Bir askıya alma, engelleme veya diğer yaptırım
işlemlerinden kaçınmak için birden fazla hesap oluşturamazsınız. Hizmeti ve kullanıcılarını korumak amacıyla e-posta adresinizi veya
diğer hesap bilgilerinizi doğrulamanızı talep edebiliriz.

## 4. Kabul edilebilir kullanım

Sigo'yu hukuka uygun ve saygılı bir şekilde kullanmayı kabul edersiniz. Aşağıdaki davranışlar yasaktır ve uygun olduğu hallerde askıya
alma, fesih, içeriğin kaldırılması ve yetkililere bildirim ile sonuçlanabilir:

- Reşit olmayanları içeren her türlü cinsel içerik, çocukların cinsel istismarına ilişkin materyal, çocuklara yönelik kandırma (grooming), cinsel şantaj, insan ticareti veya 18 yaşından küçük bir kişiyle iletişim kurma ya da onu kazanma girişimi.
- Taciz, tehdit, ısrarlı takip, zorbalık, nefret söylemi, ayrımcılık veya şiddete teşvik.
- Başka bir kişinin görüntüsünü, sesini veya kişisel bilgilerini rızası olmaksızın kaydetmek veya paylaşmak.
- Dolandırıcılık, sahtekârlık, kimliğe bürünme, sahte profil oluşturma (catfishing), istenmeyen toplu mesaj (spam) veya yasa dışı ürün ya da hizmetlerin tanıtımı.
- Başka bir kişinin konumunu izinsiz paylaşmak veya takip etmek ya da konum özelliklerini başkalarını aldatmak veya tehlikeye atmak için kullanmak.
- Size ait olmayan hesaplara veya verilere erişmeye çalışmak ya da güvenlik, yaş veya moderasyon kontrollerini atlatmak.
- Tersine mühendislik, veri kazıma, otomatik erişim, kötü amaçlı yazılım veya Hizmeti aksatan ya da yükleyen her türlü faaliyet.
- Hizmeti, yürürlükteki yasaları veya fikri mülkiyet ve gizlilik hakları dâhil olmak üzere herhangi bir kişinin haklarını ihlal etmek için kullanmak.

## 5. Mesajlaşma, aramalar ve kullanıcı içeriği

Mesajlar, fotoğraflar ve konum mesajları dâhil olmak üzere Hizmet aracılığıyla gönderdiğiniz, yüklediğiniz veya paylaştığınız içerikten
yalnızca siz sorumlusunuz. Başka bir kişinin görüntüsünü, sesini veya bilgilerini kaydetmeden ya da paylaşmadan önce gerekli tüm izinlere
sahip olmalısınız.

Sigo mesajları uçtan uca şifrelenmez. Bu, mesajların aktarım sırasında ve erişim kontrolleriyle korunduğu, ancak Hizmetin bunları
iletme, saklama ve denetleme gibi amaçlarla içeriklerine teknik olarak erişebildiği anlamına gelir. Finansal hesap numaraları, resmi
kimlik bilgileri veya tıbbi kayıtlar gibi son derece hassas bilgileri iletmek için Sigo'yu kullanmayın.

Güvenlik sorunlarını araştırmak, işbu Şartları uygulamak, yasalara uymak veya kullanıcıları korumak amacıyla bildirimleri ve gerektiğinde
bir bildirimle ilişkili içeriği inceleyebiliriz. İşbu Şartları ihlal eden içeriği kaldırabilir ve hesapları kısıtlayabilir veya
feshedebiliriz. Tüm içeriği izleme yükümlülüğümüz yoktur ve herhangi bir içeriğin erişilebilir kalacağını garanti etmeyiz.

Aramalar üçüncü taraf gerçek zamanlı altyapı aracılığıyla sağlanır. Arama kalitesi cihazınıza, ağınıza ve kontrolümüz dışındaki diğer
faktörlere bağlıdır. Aramaların kesintisiz, hatasız veya her zaman kullanılabilir olacağını garanti etmeyiz.

## 6. Konum özellikleri

Konum özellikleri isteğe bağlıdır. Konum paylaşımını etkinleştirdiğinizde veya bir konum belirlediğinizde, Gizlilik Politikamızda
açıklanan işlemeye onay vermiş olursunuz. Yakındaki keşif, yaklaşık koordinatları ve mesafeleri kullanır; ancak bir sohbette konum
gönderirseniz, bu konum o konuşmanın üyeleriyle paylaşılır.

Konum özelliklerini başka bir kişiyi yanıltmak, takip etmek, tehdit etmek veya tehlikeye atmak için kullanmamalısınız. Başka bir kişinin
konumunu bilgisi ve rızası olmaksızın paylaşmamalısınız. Konum bilgileri doğru, eksiksiz veya güncel olmayabilir ve acil durum, navigasyon
veya güvenlik açısından kritik amaçlarla bunlara güvenmemelisiniz.

## 7. Jetonlar ve ücretli özellikler

Sigo, dakika başına aramalar veya diğer premium etkileşimler gibi uygulama içi jetonlar ve ücretli özellikler sunabilir. Jetonlar,
uygulama içi özellikleri kullanmaya yönelik sınırlı ve geri alınabilir bir lisanstır. Para değildir, faiz kazandırmaz, nakit değeri
yoktur ve yürürlükteki yasaların gerektirdiği haller dışında nakde çevrilemez, devredilemez veya değiştirilemez.

Bonus veya promosyon jetonları ek koşullara tabi olabilir ve kötüye kullanım tespit etmemiz halinde süresi dolabilir veya kaldırılabilir.
Fiyatlar, özellikler ve kullanılabilirlik değişebilir. Satın alımlar Apple App Store veya Google Play aracılığıyla sunuluyorsa,
platformun ödeme koşulları, iade politikaları ve tüketici korumaları da geçerlidir. İşbu Şartlardaki hiçbir hüküm emredici tüketici
haklarını sınırlamaz.

Hata, dolandırıcılık veya kötüye kullanımdan etkilenen jeton bakiyelerini veya işlem kayıtlarını düzeltebiliriz. İşbu Şartların ihlali
nedeniyle hesabınızı feshetmemiz halinde, yasaların izin verdiği ölçüde kullanılmamış jetonlara ve ücretli özelliklere erişiminizi
kaybedebilirsiniz.

## 8. İçeriğiniz ve bize verdiğiniz lisans

Sigo aracılığıyla oluşturduğunuz ve paylaştığınız içeriğin mülkiyetini elinizde tutarsınız. Hizmeti işletmek, sunmak ve geliştirmek
amacıyla, LitxTech'e içeriğinizi yalnızca Hizmeti sunmak, yasalara uymak ve işbu Şartları uygulamak için gerekli olduğu ölçüde barındırma,
saklama, çoğaltma, iletme, görüntüleme ve işleme konusunda dünya çapında, münhasır olmayan, telifsiz bir lisans verirsiniz. Bu lisans,
yedeklemelerde saklanan kopyalar veya yasaların gerektirdiği kopyalar hariç olmak üzere, içeriğiniz sistemlerimizden silindiğinde sona erer.

Bu lisansı vermek için gerekli haklara sahip olduğunuzu ve içeriğinizin herhangi bir üçüncü tarafın haklarını ihlal etmediğini beyan
edersiniz. Özel mesajlarınızın veya profil içeriğinizin mülkiyeti üzerinde hak iddia etmeyiz.

## 9. Fikri mülkiyetimiz

Sigo uygulaması, yazılım, tasarım, grafikler, ticari markalar, logolar ve dokümantasyon dâhil olmak üzere Hizmet, LitxTech'e veya
lisans verenlerine aittir ve fikri mülkiyet yasalarıyla korunmaktadır. İşbu Şartlara tabi olarak, size uygulamayı kişisel, ticari olmayan
kullanımınız için kullanmaya yönelik sınırlı, kişisel, münhasır olmayan, devredilemez ve geri alınabilir bir lisans veririz.

Yasaların açıkça izin verdiği haller dışında Hizmeti kopyalayamaz, değiştiremez, dağıtamaz, satamaz, kiralayamaz, tersine mühendislik
uygulayamaz veya Hizmetten türev çalışmalar oluşturamazsınız. Açıkça verilmeyen tüm haklar saklıdır.

## 10. Moderasyon ve yaptırım

Şüpheli ihlalleri araştırabilir, içeriği kaldırabilir, özellikleri kısıtlayabilir, hesapları askıya alabilir veya hesapları feshedebiliriz.
Yaptırım kararları, davranışın ciddiyetini ve bağlamını, önceki ihlalleri ve kullanıcılarımızın güvenliğini dikkate alabilir. Çocuk
güvenliği ihlalleri sıfır toleranslı konular olarak ele alınır ve derhal kalıcı fesih ile kolluk kuvvetlerine veya çocuk koruma
makamlarına bildirim ile sonuçlanabilir.

Hesabınız kısıtlanır veya feshedilirse, support@litxtech.com
 adresinden iletişime geçerek itiraz edebilirsiniz. İtirazları iyi niyetle inceleriz, ancak herhangi bir hesabı veya içeriği geri
yükleme yükümlülüğümüz yoktur.

## 11. Üçüncü taraf hizmetleri ve uygulama mağazaları

Hizmet; Supabase, Cloudflare, LiveKit, Mapbox ve çeviri hizmetleri dâhil olmak üzere üçüncü taraf sağlayıcılara dayanır. Üçüncü taraf
hizmetlerini kullanımınız, bu hizmetlerin kendi şartlarına ve gizlilik politikalarına tabi olabilir. Kontrolümüzde olmayan üçüncü taraf
hizmetlerinden sorumlu değiliz.

Sigo'yu Apple App Store veya Google Play'den indirmeniz halinde, işbu Şartların Apple veya Google ile değil, sizinle LitxTech arasında
olduğunu kabul edersiniz. Apple ve Google'ın Hizmet için bakım veya destek sağlama yükümlülüğü yoktur. İlgili şartları ve politikaları,
platformlarını kullanımınıza uygulanır. İşbu Şartlardaki hiçbir hüküm, geçerli uygulama mağazası kuralları veya emredici tüketici
hukuku kapsamında sahip olabileceğiniz hakları sınırlamaz.

## 12. Askıya alma ve fesih

Hizmeti kullanmayı istediğiniz zaman bırakabilir ve Hesap Silme sayfamızda açıklandığı şekilde hesabınızın silinmesini talep edebilirsiniz.
İşbu Şartları ihlal etmeniz, yasaların gerektirmesi veya Hizmeti sonlandırmamız halinde erişiminizi askıya alabilir veya feshedebiliriz.
Ayrıca operasyonel, güvenlik veya yasal nedenlerle özellikleri kaldırabilir veya devre dışı bırakabiliriz.

Fesih üzerine, Hizmeti kullanma hakkınız derhal sona erer. Nitelikleri gereği fesihten sonra da geçerli olması gereken bölümler; fikri
mülkiyet, sorumluluk reddi, sorumluluğun sınırlandırılması, tazminat ve uygulanacak hukuk dâhil olmak üzere yürürlükte kalacaktır.

## 13. Sorumluluk reddi

Hizmet, yasaların izin verdiği azami ölçüde "olduğu gibi" ve "mevcut olduğu şekliyle" sunulmaktadır. Hizmetin kesintisiz, güvenli,
hatasız veya zararlı bileşenlerden arındırılmış olacağını ya da içeriğin doğru veya güvenilir olacağını garanti etmeyiz. Herhangi bir
kullanıcının kimliğini, niyetlerini veya beyanlarını onaylamayız ya da doğrulamayız.

Diğer kullanıcılarla çevrimiçi ve çevrimdışı etkileşimlerinizden siz sorumlusunuz. Yabancılarla iletişim kurarken dikkatli olun ve asla
hassas bilgiler paylaşmayın veya güvenli olmayan bir şekilde biriyle buluşmayın. Sigo bir acil durum hizmeti değildir ve acil yardım
talep etmek için kullanılmamalıdır.

Bazı yargı bölgeleri belirli garantilerin hariç tutulmasına izin vermez, bu nedenle yukarıdaki istisnalardan bazıları sizin için geçerli
olmayabilir. Emredici tüketici hakları etkilenmez.

## 14. Sorumluluğun sınırlandırılması

Yürürlükteki yasaların izin verdiği azami ölçüde, LitxTech ile yöneticileri, direktörleri, çalışanları ve hizmet sağlayıcıları; Hizmeti
kullanımınızdan veya diğer kullanıcılarla etkileşimlerinizden kaynaklanan ya da bunlarla ilgili dolaylı, arızi, özel, sonuçsal veya cezai
zararlardan ya da kâr, veri, itibar veya diğer maddi olmayan kayıplardan sorumlu olmayacaktır.

Yasaların izin verdiği azami ölçüde, Hizmetle ilgili tüm talepler için toplam sorumluluğumuz, talepten önceki on iki ay içinde Hizmet için
LitxTech'e ödediğiniz tutarın veya 100 ABD dolarının daha yüksek olanını aşmayacaktır. Bu sınırlama, kasıtlı kötü davranış veya ağır
ihmal sorumluluğu dâhil olmak üzere, yasayla sınırlandırılamayan ve bu tür sınırlamanın yasak olduğu sorumluluklar için geçerli değildir.

## 15. Tazminat

Yasaların izin verdiği ölçüde, içeriğinizden, Hizmeti kullanımınızdan, işbu Şartları ihlal etmenizden veya başka bir kişinin haklarını
ihlal etmenizden kaynaklanan makul avukatlık ücretleri dâhil olmak üzere talepler, yükümlülükler, zararlar, kayıplar ve masraflara karşı
LitxTech'i ve yöneticilerini, direktörlerini, çalışanlarını ve temsilcilerini tazmin etmeyi ve zarar görmemelerini sağlamayı kabul
edersiniz.

## 16. Uygulanacak hukuk ve uyuşmazlıklar

İşbu Şartlar, kanunlar ihtilafı kuralları dikkate alınmaksızın Amerika Birleşik Devletleri'nin Wyoming eyaletinin yasalarına tabidir. Bu
hukuk seçimi, ikamet ettiğiniz ülkenin yasaları kapsamındaki emredici korumalardan sizi yoksun bırakmaz.

Emredici yerel yasalar saklı kalmak kaydıyla, işbu Şartlardan veya Hizmetten kaynaklanan ya da bunlarla ilgili uyuşmazlıklar, Amerika
Birleşik Devletleri'nin Wyoming eyaletinde bulunan eyalet veya federal mahkemelerde çözülecek ve bu mahkemelerin yargı yetkisini kabul
edersiniz. Resmi bir talep sunmadan önce, sorunu gayri resmi olarak çözmeye çalışabilmemiz için support@litxtech.com
 adresinden bizimle iletişime geçmeyi kabul edersiniz.

## 17. İşbu Şartlarda yapılan değişiklikler

İşbu Şartları zaman zaman güncelleyebiliriz. Önemli değişiklikler yaptığımızda, güncellenmiş Şartları bu sayfada yayımlayacak, "Son
güncelleme" tarihini güncelleyecek ve uygun olduğu hallerde uygulama içinde ek bildirimde bulunacağız. Aksi belirtilmedikçe değişiklikler
yayımlandığında yürürlüğe girer.

Yürürlük tarihinden sonra Hizmeti kullanmaya devam etmeniz, güncellenmiş Şartları kabul ettiğiniz anlamına gelir. Kabul etmiyorsanız,
Hizmeti kullanmayı bırakmalı ve hesabınızı silmelisiniz.

## 18. İletişim

İşbu Şartlarla ilgili sorular şu adrese gönderilmelidir:

**LitxTech LLC**


Wyoming, United States


E-posta: support@litxtech.com


Konu satırı: "Sigo Terms".$b$
from public.legal_policies p where p.slug = 'terms'
on conflict (policy_id, locale) do nothing;

insert into public.legal_policies (slug, status, sort_order)
values ('child-safety', 'published', 30)
on conflict (slug) do nothing;

insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, 'en', $t$Sigo Child Safety Policy$t$, $b$## 1. Our commitment

Sigo is an adults-only service. Protecting children from harm is a fundamental requirement of how we operate, not an afterthought.
LitxTech has zero tolerance for child sexual abuse and exploitation (CSAE), child sexual abuse material (CSAM), grooming,
sextortion, trafficking, and any other form of abuse or inappropriate conduct involving minors.

Any account that we determine belongs to a person under 18 is closed, and associated personal data is deleted, subject to legal
retention obligations. We cooperate with law enforcement and child protection organizations where required or appropriate.

## 2. Age safeguards

Sigo requires users to declare their date of birth during registration and applies a server-side check to enforce the 18+ requirement.
We may use additional signals and manual review to detect and remove underage accounts. We do not knowingly allow anyone under 18 to
create or maintain an account.

Misrepresenting your age, using another person's identity, or helping a person under 18 access Sigo is a serious violation and will
result in account termination. We may report such conduct to the appropriate authorities.

## 3. Prohibited conduct

The following conduct is strictly prohibited on Sigo and will be treated as a zero-tolerance violation:

- Creating, uploading, requesting, sharing, or attempting to access child sexual abuse material.
- Sexual or inappropriate communication with a person under 18, including grooming or sextortion.
- Sharing a child's image, voice, or personal information without appropriate consent.
- Recruiting, luring, arranging to meet, or exploiting a child through the Service.
- Encouraging, facilitating, or concealing any of the conduct above.
- Failing to report known or suspected child safety violations to us or to the appropriate authorities.

## 4. Reporting and blocking

If you encounter an account, message, image, or behavior that may involve a child, use the in-app **Report** and **Block** actions available on profiles and in chats. Blocking prevents the blocked user from starting new conversations
with you and from discovering you through the Service.

You can also contact us directly at support@litxtech.com with the subject line "Sigo Child Safety". Please include the username involved, any relevant chat or profile details, and a description
of what happened. Do not forward or distribute suspected abuse material; describe it instead.

If there is an immediate risk to a child's life or safety, contact your local emergency services or law enforcement first. You can also
report suspected CSAM to the National Center for Missing & Exploited Children (NCMEC) through its reporting channels or to the
relevant authority in your country.

## 5. Review and enforcement

Child safety reports are prioritized. We may review the reported account, associated content, and relevant metadata to assess the risk and
take appropriate action. Depending on the circumstances, we may remove content, restrict features, suspend the account, permanently
terminate the account, preserve evidence, and report to law enforcement, NCMEC, or other child protection authorities.

Accounts and content involved in child sexual abuse or exploitation will be permanently removed, and we will send reports to the
competent authorities whenever the law requires it.

We maintain records of child safety reports and enforcement actions as required by applicable law and to support the safety of our
community. We do not disclose the identity of reporters except where required by law or necessary to protect a child.

## 6. User responsibility

Every user shares responsibility for keeping Sigo safe. You must not use the Service to contact, solicit, or harm a minor, and you must
report suspected abuse when you encounter it. You must not share or redistribute suspected abuse material, even for the purpose of
reporting it. Report it through the in-app tools or to the appropriate authorities instead.

You are also responsible for the content you upload. If you are unsure whether content is appropriate, do not upload it. When in doubt,
ask us before sharing.

## 7. Cooperation with authorities

LitxTech cooperates with law enforcement, child protection agencies, and industry partners in the investigation and prevention of child
sexual exploitation. We may preserve and disclose information when we believe in good faith that it is necessary to comply with law,
respond to valid legal process, or protect the safety of a child or any other person.

## 8. Prevention and awareness

We design our age controls, reporting tools, and moderation processes to reduce the risk of child exploitation. We may also provide
safety information in the app and on this website, and we review our practices as our Service and applicable standards evolve.

Parents and guardians can help by monitoring their children's device use and by contacting us if they believe a child has accessed Sigo.
We will investigate and take appropriate action.

## 9. Policy updates and contact

We may update this Child Safety Policy to reflect changes in law, platform requirements, or our practices. The current version will
always be published on this page.

For child safety questions or reports, contact:

**LitxTech LLC**


Wyoming, United States


Email: support@litxtech.com


Subject line: "Sigo Child Safety".$b$
from public.legal_policies p where p.slug = 'child-safety'
on conflict (policy_id, locale) do nothing;


insert into public.legal_policy_translations (policy_id, locale, title, body_md)
select p.id, 'tr', $t$Çocuk Güvenliği Politikası$t$, $b$## 1. Taahhüdümüz

Sigo yalnızca yetişkinlere yönelik bir hizmettir. Çocukları zarardan korumak, faaliyet şeklimizin sonradan düşünülmüş bir unsuru değil, temel bir gerekliliğidir.
LitxTech'in çocukların cinsel istismarı ve sömürüsüne (CSAE), çocuk cinsel istismarı materyaline (CSAM), grooming'e,
sextortion'a, insan ticaretine ve reşit olmayanları içeren her türlü istismar veya uygunsuz davranışa karşı sıfır toleransı vardır.

18 yaşından küçük bir kişiye ait olduğunu tespit ettiğimiz her hesap kapatılır ve ilgili kişisel veriler, yasal saklama
yükümlülükleri saklı kalmak kaydıyla silinir. Gerekli olduğunda veya uygun düştüğünde kolluk kuvvetleri ve çocuk koruma kuruluşlarıyla işbirliği yaparız.

## 2. Yaş güvenceleri

Sigo, kullanıcıların kayıt sırasında doğum tarihlerini bildirmesini gerektirir ve 18+ şartını uygulamak için sunucu tarafında bir kontrol uygular.
Reşit olmayan hesapları tespit etmek ve kaldırmak için ek sinyaller ve manuel inceleme kullanabiliriz. 18 yaşından küçük hiç kimsenin
hesap oluşturmasına veya sürdürmesine bilerek izin vermeyiz.

Yaşınızı yanlış beyan etmeniz, başka bir kişinin kimliğini kullanmanız veya 18 yaşından küçük bir kişinin Sigo'ya erişmesine yardımcı olmanız ciddi bir ihlaldir ve
hesabın sonlandırılmasıyla sonuçlanır. Bu tür davranışları ilgili makamlara bildirebiliriz.

## 3. Yasaklanan davranışlar

Aşağıdaki davranışlar Sigo'da kesinlikle yasaktır ve sıfır tolerans ihlali olarak değerlendirilecektir:

- Çocuk cinsel istismarı materyali oluşturmak, yüklemek, talep etmek, paylaşmak veya erişmeye çalışmak.
- 18 yaşından küçük bir kişiyle cinsel veya uygunsuz iletişim kurmak, buna grooming veya sextortion dahildir.
- Bir çocuğun görüntüsünü, sesini veya kişisel bilgilerini uygun rıza olmaksızın paylaşmak.
- Hizmet aracılığıyla bir çocuğu işe almak, kandırmak, buluşma ayarlamak veya sömürmek.
- Yukarıdaki davranışlardan herhangi birini teşvik etmek, kolaylaştırmak veya gizlemek.
- Bilinen veya şüphelenilen çocuk güvenliği ihlallerini bize veya ilgili makamlara bildirmemek.

## 4. Bildirme ve engelleme

Bir çocuğu içerebilecek bir hesap, mesaj, görüntü veya davranışla karşılaşırsanız, profillerde ve sohbetlerde bulunan uygulama içi **Bildir** ve **Engelle** işlemlerini kullanın. Engelleme, engellenen kullanıcının sizinle yeni sohbetler başlatmasını
ve Hizmet aracılığıyla sizi keşfetmesini engeller.

Ayrıca "Sigo Child Safety" konu satırıyla support@litxtech.com adresinden bizimle doğrudan iletişime geçebilirsiniz. Lütfen ilgili kullanıcı adını, ilgili sohbet veya profil ayrıntılarını ve
ne olduğuna dair bir açıklamayı ekleyin. Şüphelenilen istismar materyalini iletmeyin veya dağıtmayın; bunun yerine tarif edin.

Bir çocuğun hayatına veya güvenliğine yönelik acil bir risk varsa, önce yerel acil servislerle veya kolluk kuvvetleriyle iletişime geçin. Ayrıca
şüphelenilen CSAM'ı Ulusal Kayıp ve İstismar Edilmiş Çocuklar Merkezi'ne (NCMEC) bildirim kanalları aracılığıyla veya
ülkenizdeki ilgili makama bildirebilirsiniz.

## 5. İnceleme ve uygulama

Çocuk güvenliği bildirimlerine öncelik verilir. Riski değerlendirmek ve uygun işlemleri yapmak için bildirilen hesabı, ilgili içeriği ve ilgili meta verileri inceleyebiliriz. Koşullara bağlı olarak, içeriği kaldırabilir, özellikleri kısıtlayabilir, hesabı askıya alabilir, hesabı kalıcı olarak
sonlandırabilir, kanıtları saklayabilir ve kolluk kuvvetlerine, NCMEC'e veya diğer çocuk koruma makamlarına bildirebiliriz.

Çocukların cinsel istismarı veya sömürüsüne karışan hesaplar ve içerikler kalıcı olarak kaldırılacak ve yasaların gerektirdiği her durumda
yetkili makamlara bildirim göndereceğiz.

Çocuk güvenliği bildirimlerinin ve uygulama işlemlerinin kayıtlarını, yürürlükteki yasaların gerektirdiği şekilde ve topluluğumuzun güvenliğini desteklemek amacıyla tutarız. Bildirimde bulunanların kimliğini, yasaların gerektirdiği veya bir çocuğu korumak için gerekli olduğu durumlar dışında açıklamayız.

## 6. Kullanıcı sorumluluğu

Her kullanıcı Sigo'yu güvenli tutma sorumluluğunu paylaşır. Hizmeti bir reşit olmayanla iletişim kurmak, ondan talepte bulunmak veya ona zarar vermek için kullanamazsınız ve
şüphelenilen istismarla karşılaştığınızda bunu bildirmelisiniz. Şüphelenilen istismar materyalini, bildirme amacıyla bile olsa paylaşmamalı veya yeniden dağıtmamalısınız. Bunun yerine uygulama içi araçlar aracılığıyla veya ilgili makamlara bildirin.

Yüklediğiniz içerikten de siz sorumlusunuz. İçeriğin uygun olup olmadığından emin değilseniz, yüklemeyin. Şüpheniz varsa,
paylaşmadan önce bize sorun.

## 7. Makamlarla işbirliği

LitxTech, çocukların cinsel sömürüsünün soruşturulması ve önlenmesinde kolluk kuvvetleri, çocuk koruma kuruluşları ve sektör ortaklarıyla işbirliği yapar. Yasaya uymak,
geçerli yasal sürece yanıt vermek veya bir çocuğun ya da başka bir kişinin güvenliğini korumak için gerekli olduğuna iyi niyetle inandığımızda bilgileri saklayabilir ve açıklayabiliriz.

## 8. Önleme ve farkındalık

Yaş kontrollerimizi, bildirim araçlarımızı ve moderasyon süreçlerimizi çocuk sömürüsü riskini azaltmak için tasarlıyoruz. Ayrıca
uygulamada ve bu web sitesinde güvenlik bilgileri sağlayabilir ve Hizmetimiz ile yürürlükteki standartlar geliştikçe uygulamalarımızı gözden geçirebiliriz.

Ebeveynler ve vasiler, çocuklarının cihaz kullanımını izleyerek ve bir çocuğun Sigo'ya eriştiğine inanıyorlarsa bizimle iletişime geçerek yardımcı olabilirler.
İnceleme yapacak ve uygun işlemleri yapacağız.

## 9. Politika güncellemeleri ve iletişim

Bu Çocuk Güvenliği Politikasını yasalardaki, platform gereksinimlerindeki veya uygulamalarımızdaki değişiklikleri yansıtmak için güncelleyebiliriz. Güncel sürüm
her zaman bu sayfada yayımlanacaktır.

Çocuk güvenliği soruları veya bildirimleri için iletişim:

**LitxTech LLC**


Wyoming, Amerika Birleşik Devletleri


E-posta: support@litxtech.com


Konu satırı: "Sigo Child Safety".$b$
from public.legal_policies p where p.slug = 'child-safety'
on conflict (policy_id, locale) do nothing;
