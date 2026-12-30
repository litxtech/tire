-- =============================================================================
-- 20270512000000_user_reputation.sql
--
-- Kullanıcı puanlama (saygı değerlendirmesi) + cevap verme olasılığı.
--
-- Parçalar:
--   1) user_ratings: bir kullanıcının diğerini tek değerlendirmesi
--      (rater_id, ratee_id) çifti; respect = -1/0/1 + seçilmiş etiketler.
--      Yalnız kendi satırını okuyabilir, doğrudan yazamaz.
--   2) user_reputation: değerlendirilen kişi başına sayaç özeti (herkese açık
--      okuma; yazım yalnız RPC içinden).
--   3) submit_user_rating: gerçek etkileşim şartıyla (son 30 günde bitmiş
--      görüşme ya da iki tarafın da yazdığı birebir sohbet) puanı kaydeder /
--      günceller ve özeti yeniden hesaplar.
--   4) get_user_reputation: tanıtım kartı için saygı özeti + son 30 günün
--      cevap verme olasılığı (gelen aramalar + birebir mesajlar) + kartı açan
--      kişinin puanlama durumu.
--
-- Eşikler: istatistikler en az 3 örnek/değerlendirme toplanmadan gösterilmez
-- (tek bir olumsuz oy profili damgalamasın). Hesaplama sunucuda yapılır;
-- istemci yalnız hazır sayıları gösterir.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Değerlendirmeler
-- ---------------------------------------------------------------------------

create table if not exists public.user_ratings (
  rater_id uuid not null references public.profiles(id) on delete cascade,
  ratee_id uuid not null references public.profiles(id) on delete cascade,
  respect smallint not null default 0 check (respect in (-1, 0, 1)),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (rater_id, ratee_id),
  constraint user_ratings_not_self check (rater_id <> ratee_id)
);

create index if not exists user_ratings_ratee_idx
  on public.user_ratings (ratee_id);

alter table public.user_ratings enable row level security;

revoke all on table public.user_ratings from public, anon, authenticated;
grant select on table public.user_ratings to authenticated;

drop policy if exists user_ratings_select_own on public.user_ratings;
create policy user_ratings_select_own on public.user_ratings
  for select to authenticated
  using (rater_id = (select auth.uid()));

comment on table public.user_ratings is
  'Kullanıcıdan kullanıcıya saygı değerlendirmesi; çift başına tek satır, yalnız submit_user_rating RPC''si yazar.';

-- ---------------------------------------------------------------------------
-- 2) Sayaç özeti (tanıtım kartındaki "Saygılı" göstergesinin kaynağı)
-- ---------------------------------------------------------------------------

create table if not exists public.user_reputation (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ratings_count integer not null default 0,
  respectful_count integer not null default 0,
  neutral_count integer not null default 0,
  disrespectful_count integer not null default 0,
  tag_counts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_reputation enable row level security;

revoke all on table public.user_reputation from public, anon, authenticated;
grant select on table public.user_reputation to authenticated;

drop policy if exists user_reputation_select_all on public.user_reputation;
create policy user_reputation_select_all on public.user_reputation
  for select to authenticated
  using (true);

comment on table public.user_reputation is
  'Kullanıcı başına değerlendirme sayaçları; get_user_reputation RPC''si bunları eşikle birlikte döndürür.';

-- ---------------------------------------------------------------------------
-- 3) Yardımcılar
-- ---------------------------------------------------------------------------

-- Değerlendirilen kişinin sayaçlarını user_ratings üzerinden baştan yazar.
-- Güvenlik tanımlayıcı; istemciye açılmaz.
create or replace function public.recompute_user_reputation(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_count integer;
  v_pos integer;
  v_neu integer;
  v_neg integer;
  v_tags jsonb;
begin
  if p_user_id is null then
    return;
  end if;

  select count(*)::integer,
         count(*) filter (where r.respect = 1)::integer,
         count(*) filter (where r.respect = 0)::integer,
         count(*) filter (where r.respect = -1)::integer
    into v_count, v_pos, v_neu, v_neg
    from public.user_ratings r
   where r.ratee_id = p_user_id;

  select coalesce(jsonb_object_agg(x.tag, x.cnt), '{}'::jsonb)
    into v_tags
    from (
      select t.tag as tag, count(*)::integer as cnt
        from public.user_ratings r
        cross join lateral unnest(r.tags) as t(tag)
       where r.ratee_id = p_user_id
       group by t.tag
    ) x;

  if v_count = 0 then
    delete from public.user_reputation where user_id = p_user_id;
    return;
  end if;

  insert into public.user_reputation (
    user_id, ratings_count, respectful_count, neutral_count, disrespectful_count, tag_counts, updated_at
  )
  values (p_user_id, v_count, v_pos, v_neu, v_neg, v_tags, now())
  on conflict (user_id) do update
    set ratings_count = excluded.ratings_count,
        respectful_count = excluded.respectful_count,
        neutral_count = excluded.neutral_count,
        disrespectful_count = excluded.disrespectful_count,
        tag_counts = excluded.tag_counts,
        updated_at = now();
end;
$function$;

revoke all on function public.recompute_user_reputation(uuid) from public, anon, authenticated;

-- Puanlama yetkisi: daha önce aramış olmak yeterlidir (zaman sınırı yok) —
-- puanlayanın aradığı cevaplanmış/cevapsız/reddedilmiş arama ya da karşı
-- tarafın aradığı ve cevaplanıp biten görüşme; ek olarak iki tarafın da son
-- 30 günde mesaj yazdığı birebir sohbet de puanlama hakkı verir.
create or replace function public.user_rating_eligible(p_rater uuid, p_ratee uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select
    p_rater is not null
    and p_ratee is not null
    and p_rater <> p_ratee
    and (
      exists (
        select 1
          from public.calls c
         where (
           (c.caller_id = p_rater and c.callee_id = p_ratee and c.status in ('ended', 'timeout', 'rejected'))
           or (c.caller_id = p_ratee and c.callee_id = p_rater and c.status = 'ended')
         )
      )
      or exists (
        select 1
          from public.conversations c
         where c.kind = 'direct'
           and c.pair_key = least(p_rater::text, p_ratee::text) || ':' || greatest(p_rater::text, p_ratee::text)
           and exists (
             select 1
               from public.messages m
              where m.conversation_id = c.id
                and m.sender_id = p_rater
                and m.deleted_at is null
                and coalesce(m.kind, 'text') not in ('system', 'call')
                and m.created_at >= now() - interval '30 days'
           )
           and exists (
             select 1
               from public.messages m
              where m.conversation_id = c.id
                and m.sender_id = p_ratee
                and m.deleted_at is null
                and coalesce(m.kind, 'text') not in ('system', 'call')
                and m.created_at >= now() - interval '30 days'
           )
      )
    );
$function$;

revoke all on function public.user_rating_eligible(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Puan gönderimi
-- ---------------------------------------------------------------------------

create or replace function public.submit_user_rating(
  p_ratee_id uuid,
  p_respect smallint default 0,
  p_tags text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rater uuid := (select auth.uid());
  v_respect smallint := coalesce(p_respect, 0);
  v_tags text[];
  v_allowed constant text[] := array['polite', 'friendly', 'good_chat', 'funny', 'rude', 'spam', 'fake'];
  v_positive constant text[] := array['polite', 'friendly', 'good_chat', 'funny'];
  v_negative constant text[] := array['rude', 'spam', 'fake'];
begin
  if v_rater is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  perform public.assert_account_active(v_rater);

  if p_ratee_id is null or p_ratee_id = v_rater then
    raise exception 'rating_invalid_target' using errcode = 'P0001';
  end if;

  if v_respect not in (-1, 0, 1) then
    raise exception 'rating_invalid_value' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_ratee_id) then
    raise exception 'rating_invalid_target' using errcode = 'P0001';
  end if;

  if not public.user_rating_eligible(v_rater, p_ratee_id) then
    raise exception 'rating_not_eligible' using errcode = 'P0001';
  end if;

  -- Etiketler: bilinmeyenler düşer, tekrarlar tekilleşir ve seçilen saygı
  -- yönüyle çelişen etiketler (ör. "Saygılı" + "Kaba") atılır.
  select coalesce(array_agg(distinct t), '{}')
    into v_tags
    from unnest(coalesce(p_tags, '{}'::text[])) as t
   where t = any (v_allowed);

  if v_respect >= 0 then
    v_tags := array(select t from unnest(v_tags) as t where t = any (v_positive));
  else
    v_tags := array(select t from unnest(v_tags) as t where t = any (v_negative));
  end if;

  insert into public.user_ratings (rater_id, ratee_id, respect, tags)
  values (v_rater, p_ratee_id, v_respect, v_tags)
  on conflict (rater_id, ratee_id) do update
    set respect = excluded.respect,
        tags = excluded.tags,
        updated_at = now();

  perform public.recompute_user_reputation(p_ratee_id);

  return jsonb_build_object(
    'ok', true,
    'respect', v_respect,
    'tags', to_jsonb(v_tags)
  );
end;
$function$;

revoke all on function public.submit_user_rating(uuid, smallint, text[]) from public, anon;
grant execute on function public.submit_user_rating(uuid, smallint, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Tanıtım kartı için özet okuma
-- ---------------------------------------------------------------------------

create or replace function public.get_user_reputation(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_viewer uuid := (select auth.uid());
  v_rep public.user_reputation%rowtype;
  v_min constant integer := 3;
  v_call_total integer := 0;
  v_call_answered integer := 0;
  v_msg_total integer := 0;
  v_msg_answered integer := 0;
  v_sample integer;
  v_call_rate integer;
  v_msg_rate integer;
  v_reply_rate integer;
  v_respect_pct integer;
  v_verdict text;
  v_tags jsonb;
  v_viewer_respect smallint;
  v_viewer_tags text[];
begin
  if p_user_id is null then
    return null;
  end if;

  select * into v_rep from public.user_reputation where user_id = p_user_id;

  -- Son 30 gün: bu kişi aranan olarak gelen aramalar. Arayanın iptal ettiği
  -- (cancelled) aramalar sayılmaz; cevapsız (timeout) ve reddedilen (rejected)
  -- aramalar cevaplanmamış sayılır.
  select count(*)::integer,
         count(*) filter (where c.status = 'ended')::integer
    into v_call_total, v_call_answered
    from public.calls c
   where c.callee_id = p_user_id
     and c.created_at >= now() - interval '30 days'
     and c.status in ('ended', 'timeout', 'rejected');

  -- Son 30 gün: birebir sohbetlerde karşı taraftan gelen mesajlara 24 saat
  -- içinde yazılan yanıt. Sistem ve arama kaydı mesajları sayılmaz.
  with my_convs as (
    select c.id as conversation_id
      from public.conversations c
      join public.conversation_participants me
        on me.conversation_id = c.id and me.user_id = p_user_id and me.left_at is null
      join public.conversation_participants peer
        on peer.conversation_id = c.id and peer.user_id <> p_user_id and peer.left_at is null
     where c.kind = 'direct'
  ),
  incoming as (
    select m.conversation_id
      from public.messages m
      join my_convs mc on mc.conversation_id = m.conversation_id
     where m.sender_id <> p_user_id
       and m.created_at >= now() - interval '30 days'
       and m.deleted_at is null
       and coalesce(m.kind, 'text') not in ('system', 'call')
     group by m.conversation_id
  )
  select count(*)::integer,
         count(*) filter (
           where exists (
             select 1
               from public.messages pm
               join public.messages r
                 on r.conversation_id = pm.conversation_id
                and r.sender_id = p_user_id
                and r.deleted_at is null
                and coalesce(r.kind, 'text') not in ('system', 'call')
                and r.created_at >= pm.created_at
                and r.created_at <= pm.created_at + interval '24 hours'
              where pm.conversation_id = i.conversation_id
                and pm.sender_id <> p_user_id
                and pm.created_at >= now() - interval '30 days'
                and pm.deleted_at is null
                and coalesce(pm.kind, 'text') not in ('system', 'call')
           )
         )::integer
    into v_msg_total, v_msg_answered
    from incoming i;

  v_sample := v_call_total + v_msg_total;

  if v_call_total >= v_min then
    v_call_rate := round(100.0 * v_call_answered / v_call_total)::integer;
  end if;
  if v_msg_total >= v_min then
    v_msg_rate := round(100.0 * v_msg_answered / v_msg_total)::integer;
  end if;
  if v_sample >= v_min then
    v_reply_rate := round(100.0 * (v_call_answered + v_msg_answered) / v_sample)::integer;
  end if;

  if v_rep.user_id is not null and coalesce(v_rep.ratings_count, 0) >= v_min then
    v_respect_pct := round(100.0 * v_rep.respectful_count / v_rep.ratings_count)::integer;
    v_verdict := case
      when v_respect_pct >= 65 then 'respectful'
      when v_respect_pct <= 35 then 'disrespectful'
      else 'mixed'
    end;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('tag', x.tag, 'count', x.cnt) order by x.cnt desc, x.tag), '[]'::jsonb)
    into v_tags
    from (
      select e.key as tag, e.value::integer as cnt
        from jsonb_each_text(coalesce(v_rep.tag_counts, '{}'::jsonb)) as e
       where e.value::integer > 0
       order by e.value::integer desc, e.key
       limit 3
    ) x;

  if v_viewer is not null and v_viewer <> p_user_id then
    select r.respect, r.tags into v_viewer_respect, v_viewer_tags
      from public.user_ratings r
     where r.rater_id = v_viewer and r.ratee_id = p_user_id;
  end if;

  return jsonb_build_object(
    'user_id', p_user_id,
    'min_sample', v_min,
    'reply', jsonb_build_object(
      'rate', v_reply_rate,
      'sample', v_sample,
      'answered', v_call_answered + v_msg_answered,
      'call_rate', v_call_rate,
      'call_sample', v_call_total,
      'message_rate', v_msg_rate,
      'message_sample', v_msg_total
    ),
    'respect', jsonb_build_object(
      'pct', v_respect_pct,
      'verdict', v_verdict,
      'total', coalesce(v_rep.ratings_count, 0),
      'respectful', coalesce(v_rep.respectful_count, 0),
      'neutral', coalesce(v_rep.neutral_count, 0),
      'disrespectful', coalesce(v_rep.disrespectful_count, 0),
      'tags', v_tags
    ),
    'viewer', jsonb_build_object(
      'can_rate', v_viewer is not null
        and v_viewer <> p_user_id
        and public.user_rating_eligible(v_viewer, p_user_id),
      'respect', v_viewer_respect,
      'tags', coalesce(to_jsonb(v_viewer_tags), '[]'::jsonb)
    ),
    'computed_at', now()
  );
end;
$function$;

revoke all on function public.get_user_reputation(uuid) from public, anon;
grant execute on function public.get_user_reputation(uuid) to authenticated;

commit;
