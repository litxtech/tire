-- 2026-12-24 — Gorev coinleri tek alandan, CANLI duzenlenebilir hale geliyor.
--
-- Istek: "gorev coinlerini admin panelinden anlik olarak degistirebileyim, canliya
-- yansisin; gorev tamamlaninca degisen coin yatsin hesabima."
--
-- Canli veritabaninda dogrulanan mevcut durum:
--   * Odeme ZATEN gorev satirindaki guncel degeri kullanir: claim_task_reward,
--     claim_task_earn, task_earn_process_invite ve admin_review_task_earn_submission
--     hepsi v_task.reward_coins okur. Deger degisikligi uygulama surumu istemez;
--     kullanici gorevi bir daha tamamladiginda yeni rakami alir.
--   * AMA panelden coini yukseltmek gorevi KIRIYOR: task_reward_rules satirlarindaki
--     coin tavanlari odulle birebir esit sayilara ayarlanmis (earn_feedback 30/30/360,
--     earn_profile_complete 25/25/25, earn_invite_friend 750/3000/15000). Coin
--     yukselince get_my_task_earn_board limit_reached=true veriyor, submit_task_earn ve
--     task_earn_credit "task_earn_limit_reached" ile patliyor; gorev sessizce odemez.
--   * tasks.daily_budget_coins sabit kaldigi icin gunluk kota dolup
--     "task_budget_exhausted" uretiyor.
--   * Metinler coin rakamini iceriyor: sekiz earn gorevinin description alani 15 dilde
--     "100 coins / 100 coin kazan / 100 金币" diyor. Sadece sayiyi degistirince
--     kullaniciya yanlis rakam gosterilir (ve bu metin sunucudan geldigi icin eski
--     surumlerde de gorunur).
--
-- Bu migration ucsunu kapatir:
--   1) tasks.reward_coins degistiginde gunluk butce ve task_reward_rules coin tavanlari
--      oransal tasinir (tetikleyici; hangi yazma yolundan gelirse gelsin calisir, eski
--      admin formlari dahil). Yonetici butceyi kendisi degistirdiyse ona dokunulmaz.
--   2) Metindeki coin rakami, yaninda coin kelimesi varsa otomatik tasinir; coin
--      kelimesi olmadan rakam gecen diller raporda "uncovered_locales" olarak doner.
--   3) admin_set_task_rewards(p_changes, p_reason): tek alandan, toplu, denetim kaydiyla
--      yazan canli duzenleyici. admin_task_reward_catalog(): panelin tek istekte gordugu
--      envanter (deger, tavalar, son 30 gunun odemesi, metin uyarisi).
--
-- Geri alis: dosyanin sonundaki drop bloğu. Bu dosya hicbir coin degerini degistirmez;
-- degerleri yonetici paneli yazar.

-- ---------------------------------------------------------------------------
-- 1) Yardimcilar
-- ---------------------------------------------------------------------------

-- "1500" degerini "1.500" / "1,500" yazimlariyla da eslestirmek icin rakamlar arasina
-- istege bagli ayirici koyar; kucuk degerler duz rakam kalir.
create or replace function public.task_coin_number_pattern(p_number integer)
returns text
language sql
immutable
as $$
  select case
    when coalesce(p_number, 0) >= 1000
      then regexp_replace(p_number::text, '(?<=\d)(?=\d{3}\b)', '[.,]?', 'g')
    else p_number::text
  end;
$$;

-- Yorum: bir rakamin "coin odulu" olduguna karar vermenin tek temiz yolu, yakininda
-- coin kelimesi aramak. Pencere rakam iceremez; boylece "24 hours and earn 100 coins"
-- cumlesinde 24 ile 100 birbirine karismaz.
create or replace function public.task_coin_window_pattern(p_number integer)
returns text
language sql
immutable
as $$
  select '(^|[^0-9])'
    || public.task_coin_number_pattern(p_number)
    || '(?![0-9])([^0-9]{0,24}?(coin|koin|moned|moeda|moneta|pièce|piece|कॉइन|코인|コイン|币|เหรียญ|монет|عملة|syiling))';
$$;

-- Saf rakam eslesmesi (coin kelimesi sart degil): panelin "bu dilde rakam geciyor" uyarisi.
create or replace function public.task_coin_bare_pattern(p_number integer)
returns text
language sql
immutable
as $$
  select '(^|[^0-9])' || public.task_coin_number_pattern(p_number) || '(?![0-9])';
$$;

create or replace function public.task_text_coin_hits(p_text text, p_number integer)
returns integer
language sql
stable
as $$
  select case
    when p_text is null or coalesce(p_number, 0) <= 0 then 0
    else (select count(*) from regexp_matches(p_text, public.task_coin_window_pattern(p_number), 'gi'))
  end;
$$;

create or replace function public.task_text_number_hits(p_text text, p_number integer)
returns integer
language sql
stable
as $$
  select case
    when p_text is null or coalesce(p_number, 0) <= 0 then 0
    else (select count(*) from regexp_matches(p_text, public.task_coin_bare_pattern(p_number), 'gi'))
  end;
$$;

-- Metindeki coin rakamini yeni degerle degistirir; eslesme yoksa metne dokunmaz.
create or replace function public.task_text_swap_coins(
  p_text text,
  p_old integer,
  p_new integer
)
returns text
language sql
stable
as $$
  select case
    when p_text is null or coalesce(p_old, 0) <= 0 or coalesce(p_new, 0) <= 0 or p_old = p_new
      then p_text
    else regexp_replace(
      p_text,
      public.task_coin_window_pattern(p_old),
      '\1' || p_new::text || '\2',
      'gi'
    )
  end;
$$;

-- jsonb metin alanlari icin ayni degisiklik. Dil alanlari ya dize (title, description,
-- cta_label, share_text) ya da dize dizisi (instructions) olabilir.
create or replace function public.task_json_swap_coins(p_value jsonb, p_old integer, p_new integer)
returns jsonb
language plpgsql
stable
as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_key text;
  v_item jsonb;
  v_list jsonb := '[]'::jsonb;
  v_text jsonb;
begin
  if p_value is null or jsonb_typeof(p_value) <> 'object' then
    return p_value;
  end if;

  for v_key, v_item in select key, value from jsonb_each(p_value) loop
    if jsonb_typeof(v_item) = 'string' then
      v_out := v_out || jsonb_build_object(v_key, public.task_text_swap_coins(v_item #>> '{}', p_old, p_new));
    elsif jsonb_typeof(v_item) = 'array' then
      v_list := '[]'::jsonb;
      for v_text in select value from jsonb_array_elements(v_item) loop
        v_list := v_list || case
          when jsonb_typeof(v_text) = 'string'
            then jsonb_build_array(public.task_text_swap_coins(v_text #>> '{}', p_old, p_new))
          else jsonb_build_array(v_text)
        end;
      end loop;
      v_out := v_out || jsonb_build_object(v_key, v_list);
    else
      v_out := v_out || jsonb_build_object(v_key, v_item);
    end if;
  end loop;

  return v_out;
end;
$$;

-- Gorev metin alanlarinda rakam gecen (p_require_word = false) veya coin kelimesiyle
-- eslesen (true) dilleri verir. Panel bu iki kume farkini "elle duzeltilmeli" diye gosterir.
create or replace function public.task_coin_locales(
  p_task public.tasks,
  p_number integer,
  p_require_word boolean
)
returns text[]
language sql
stable
as $$
  select coalesce(array_agg(distinct s.locale order by s.locale), '{}'::text[])
  from (
    select
      e.key as locale,
      case
        when jsonb_typeof(e.value) = 'string' then e.value #>> '{}'
        when jsonb_typeof(e.value) = 'array'
          then (
            select string_agg(x #>> '{}', ' ')
            from jsonb_array_elements(e.value) x
            where jsonb_typeof(x) = 'string'
          )
      end as body
    from (
      values (p_task.title), (p_task.description), (p_task.instructions),
             (p_task.cta_label), (p_task.share_text)
    ) f(doc)
    cross join lateral jsonb_each(f.doc) e
    where f.doc is not null and jsonb_typeof(f.doc) = 'object'
  ) s
  where s.body is not null
    and (
      case
        when p_require_word then public.task_text_coin_hits(s.body, p_number)
        else public.task_text_number_hits(s.body, p_number)
      end
    ) > 0;
$$;

-- Guardrail tasima: eski degerin oraniyla yeni deger. 0 = sinirsiz demektir, dokunulmaz.
-- Sonuc her zaman en az yeni odul kadar olmali; aksi halde tek kullanicinin odemesi bile
-- imkansizlasir.
create or replace function public.task_reward_scaled(p_old integer, p_new integer, p_value integer)
returns integer
language sql
immutable
as $$
  select case
    when p_value is null then null
    when coalesce(p_value, 0) = 0 then 0
    when coalesce(p_old, 0) <= 0 or coalesce(p_new, 0) <= 0 or p_old = p_new then p_value
    else greatest(
      p_new,
      ceil(p_value::numeric * p_new::numeric / p_old::numeric)::int
    )
  end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Guardrail tetikleyicileri
-- ---------------------------------------------------------------------------

create or replace function public.tasks_reward_guardrails()
returns trigger
language plpgsql
as $$
begin
  if NEW.reward_coins is null or OLD.reward_coins is null or NEW.reward_coins = OLD.reward_coins then
    return NEW;
  end if;

  -- Yonetici butceyi bu yazimda kendisi degistirdiyse (NEW <> OLD) karisilmaz.
  if NEW.daily_budget_coins is not distinct from OLD.daily_budget_coins then
    NEW.daily_budget_coins := public.task_reward_scaled(
      OLD.reward_coins, NEW.reward_coins, OLD.daily_budget_coins
    );
  end if;

  if NEW.max_claims_total is not null and NEW.max_claims_total < NEW.reward_coins then
    NEW.max_claims_total := null;
  end if;

  -- Metin tasima: kullaniciya gorunen coin rakami gorev satirinin icinde yasiyor.
  -- Yonetici yeni rakami kendisi yazmissa eski rakam artIk metinde yoktur, swap
  -- sessiz kalir. Eski formlar (admin_upsert_task) rakami hic guncellemediginda
  -- ise burasi duzeltir; boylece hangi yoldan yazilirsa yazilsin baslik/aciklama
  -- odemeden farkli bir rakam soz vermez.
  NEW.title := public.task_json_swap_coins(NEW.title, OLD.reward_coins, NEW.reward_coins);
  NEW.description := public.task_json_swap_coins(NEW.description, OLD.reward_coins, NEW.reward_coins);
  NEW.instructions := public.task_json_swap_coins(NEW.instructions, OLD.reward_coins, NEW.reward_coins);
  NEW.cta_label := public.task_json_swap_coins(NEW.cta_label, OLD.reward_coins, NEW.reward_coins);
  NEW.share_text := public.task_json_swap_coins(NEW.share_text, OLD.reward_coins, NEW.reward_coins);

  return NEW;
end;
$$;

drop trigger if exists tasks_reward_guardrails on public.tasks;
create trigger tasks_reward_guardrails
  before update of reward_coins on public.tasks
  for each row execute function public.tasks_reward_guardrails();

create or replace function public.task_reward_rules_follow_reward()
returns trigger
language plpgsql
as $$
declare
  v_row public.task_reward_rules;
begin
  if NEW.reward_coins is null or OLD.reward_coins is null or NEW.reward_coins = OLD.reward_coins then
    return null;
  end if;

  select * into v_row from public.task_reward_rules r where r.task_id = NEW.id;
  if not found then
    return null;
  end if;

  update public.task_reward_rules r
     set daily_reward_coins_limit = case
           when r.daily_reward_coins_limit > 0
             then public.task_reward_scaled(OLD.reward_coins, NEW.reward_coins, r.daily_reward_coins_limit)
           else r.daily_reward_coins_limit
         end,
         monthly_reward_coins_limit = case
           when r.monthly_reward_coins_limit > 0
             then public.task_reward_scaled(OLD.reward_coins, NEW.reward_coins, r.monthly_reward_coins_limit)
           else r.monthly_reward_coins_limit
         end,
         lifetime_reward_coins_limit = case
           when r.lifetime_reward_coins_limit > 0
             then public.task_reward_scaled(OLD.reward_coins, NEW.reward_coins, r.lifetime_reward_coins_limit)
           else r.lifetime_reward_coins_limit
         end,
         updated_at = now()
   where r.task_id = NEW.id;

  return null;
end;
$$;

drop trigger if exists task_reward_rules_follow_reward on public.tasks;
create trigger task_reward_rules_follow_reward
  after update of reward_coins on public.tasks
  for each row execute function public.task_reward_rules_follow_reward();

-- task_localizations, ayni metnin dil bazli kaynagi: tasks satirina geri yazildigi
-- icin orada eski rakam birakirsak sonraki bir lokalizasyon duzenlemesi eski sayiyi
-- goreve geri yukler. Odev degisince orasi da tasinir.
create or replace function public.tasks_reward_localizations_follow()
returns trigger
language plpgsql
as $$
begin
  if NEW.reward_coins is null or OLD.reward_coins is null or NEW.reward_coins = OLD.reward_coins then
    return null;
  end if;

  update public.task_localizations l
     set title = public.task_text_swap_coins(l.title, OLD.reward_coins, NEW.reward_coins),
         short_description = public.task_text_swap_coins(l.short_description, OLD.reward_coins, NEW.reward_coins),
         description = public.task_text_swap_coins(l.description, OLD.reward_coins, NEW.reward_coins),
         instructions = public.task_text_swap_coins(l.instructions, OLD.reward_coins, NEW.reward_coins),
         cta_label = public.task_text_swap_coins(l.cta_label, OLD.reward_coins, NEW.reward_coins),
         share_text = public.task_text_swap_coins(l.share_text, OLD.reward_coins, NEW.reward_coins),
         updated_at = now()
   where l.task_id = NEW.id;

  return null;
end;
$$;

drop trigger if exists tasks_reward_localizations_follow on public.tasks;
create trigger tasks_reward_localizations_follow
  after update of reward_coins on public.tasks
  for each row execute function public.tasks_reward_localizations_follow();

-- ---------------------------------------------------------------------------
-- 3) Panel envanteri
-- ---------------------------------------------------------------------------

create or replace function public.admin_task_reward_catalog()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_out jsonb;
begin
  perform public.admin_require('tasks.view');

  select jsonb_build_object(
    'generated_at', now(),
    'items', coalesce(jsonb_agg(x.payload order by x.ord, x.code), '[]'::jsonb),
    'totals', jsonb_build_object(
      'tasks', coalesce((select count(*) from public.tasks t where t.archived_at is null), 0)::int,
      'daily_coins', coalesce((
        select sum(t.reward_coins) from public.tasks t
         where t.archived_at is null and t.active and t.task_type = 'daily'
      ), 0)::int,
      'weekly_coins', coalesce((
        select sum(t.reward_coins) from public.tasks t
         where t.archived_at is null and t.active and t.task_type = 'weekly'
      ), 0)::int,
      'paid_7d', coalesce((
        select sum(s.coins)
        from (
          select tr.coins::bigint as coins, tr.created_at as at
            from public.task_rewards tr
          union all
          select tl.coins::bigint, tl.credited_at
            from public.task_reward_ledger tl where tl.status = 'credited'
        ) s
        where s.at >= now() - interval '7 days'
      ), 0)::bigint
    )
  )
  into v_out
  from (
    select
      t.code,
      case t.task_type when 'daily' then 1 when 'weekly' then 2 else 3 end as ord,
      jsonb_build_object(
        'id', t.id,
        'code', t.code,
        'title', t.title,
        'task_type', t.task_type,
        'condition_type', t.condition_type,
        'earn_category', t.earn_category,
        'active', t.active,
        'auto_claim', t.auto_claim,
        'target_count', t.target_count,
        'reward_coins', t.reward_coins,
        'daily_budget_coins', t.daily_budget_coins,
        'max_claims_total', t.max_claims_total,
        'updated_at', t.updated_at,
        'rules', case
          when r.task_id is null then null
          else jsonb_build_object(
            'daily_reward_coins_limit', r.daily_reward_coins_limit,
            'monthly_reward_coins_limit', r.monthly_reward_coins_limit,
            'lifetime_reward_coins_limit', r.lifetime_reward_coins_limit,
            'daily_submission_limit', r.daily_submission_limit,
            'monthly_submission_limit', r.monthly_submission_limit,
            'lifetime_submission_limit', r.lifetime_submission_limit,
            'hold_hours', r.hold_hours,
            'auto_approve', r.auto_approve
          )
        end,
        'paid', jsonb_build_object(
          'coins_7d', coalesce(p.coins7, 0),
          'count_7d', coalesce(p.n7, 0),
          'coins_30d', coalesce(p.coins30, 0),
          'count_30d', coalesce(p.n30, 0),
          'held', coalesce((
            select count(*)
            from public.task_reward_ledger hl
            where hl.task_id = t.id and hl.status = 'held'
          ), 0)::int
        ),
        'copy', jsonb_build_object(
          'rewritten_locales', public.task_coin_locales(t, t.reward_coins, true),
          'uncovered_locales', (
            select coalesce(array_agg(distinct x.l order by x.l), '{}'::text[])
            from unnest(public.task_coin_locales(t, t.reward_coins, false)) x(l)
            where x.l <> all (public.task_coin_locales(t, t.reward_coins, true))
          )
        )
      ) as payload
    from public.tasks t
    left join public.task_reward_rules r on r.task_id = t.id
    left join lateral (
      select
        coalesce(sum(s.coins) filter (where s.at >= now() - interval '7 days'), 0)::bigint as coins7,
        count(*) filter (where s.at >= now() - interval '7 days')::int as n7,
        coalesce(sum(s.coins), 0)::bigint as coins30,
        count(*)::int as n30
      from (
        select tr.created_at as at, tr.coins::bigint as coins
          from public.task_rewards tr
         where tr.task_id = t.id and tr.created_at >= now() - interval '30 days'
        union all
        select tl.credited_at as at, tl.coins::bigint as coins
          from public.task_reward_ledger tl
         where tl.task_id = t.id and tl.status = 'credited'
           and tl.credited_at >= now() - interval '30 days'
      ) s
    ) p on true
    where t.archived_at is null
  ) x;

  return v_out;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Canli yazici
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_task_rewards(p_changes jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_task public.tasks;
  v_old integer;
  v_new integer;
  v_before jsonb;
  v_rules jsonb;
  v_num_before text[];
  v_coin_before text[];
  v_coin_after text[];
  v_residual text[];
  v_uncovered text[];
  v_results jsonb := '[]'::jsonb;
  v_changed integer := 0;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('tasks.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  if p_changes is null or jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) = 0 then
    raise exception 'invalid_reward_changes' using errcode = '22023';
  end if;

  -- Onceden denetle: tek bir bozuk satir bile hicbir sey yazmadan reddedilsin.
  if exists (
    select 1
    from jsonb_array_elements(p_changes) as e(value)
    where jsonb_typeof(e.value) <> 'object'
       or coalesce(e.value ->> 'reward_coins', '') !~ '^[1-9][0-9]{0,5}$'
       or (e.value ->> 'reward_coins')::int not between 1 and 100000
       or (e.value ? 'task_id') = (e.value ? 'code')
       or (e.value ? 'code' and lower(btrim(e.value ->> 'code')) !~ '^[a-z0-9_]{3,40}$')
  ) then
    raise exception 'invalid_reward_changes' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_changes) as e(value)
    where not exists (
      select 1 from public.tasks t
       where (e.value ? 'task_id' and t.id = (e.value ->> 'task_id')::uuid)
          or (e.value ? 'code' and t.code = lower(btrim(e.value ->> 'code')))
    )
  ) then
    raise exception 'task_not_found' using errcode = '22023';
  end if;

  for v_item in
    select e.value
    from jsonb_array_elements(p_changes) as e(value)
    order by lower(btrim(coalesce(e.value ->> 'code', e.value ->> 'task_id')))
  loop
    select * into v_task
    from public.tasks t
     where (v_item ? 'task_id' and t.id = (v_item ->> 'task_id')::uuid)
        or (v_item ? 'code' and t.code = lower(btrim(v_item ->> 'code')))
    for update;

    if not found then
      raise exception 'task_not_found' using errcode = '22023';
    end if;

    v_old := v_task.reward_coins;
    v_new := (v_item ->> 'reward_coins')::int;

    if v_old = v_new then
      continue;
    end if;

    -- Degisiklik ONCESI metin envanteri: hangi dillerde rakam geciyor, hangileri
    -- coin kelimesiyle otomatik tasinabilir.
    v_num_before := public.task_coin_locales(v_task, v_old, false);
    v_coin_before := public.task_coin_locales(v_task, v_old, true);

    v_before := jsonb_build_object(
      'reward_coins', v_old,
      'daily_budget_coins', v_task.daily_budget_coins,
      'rules', (
        select to_jsonb(r) - 'task_id' - 'metadata' - 'created_at' - 'updated_at'
        from public.task_reward_rules r where r.task_id = v_task.id
      )
    );

    -- Tek kalem yazim: butce, coin tavanlari, görev metinleri ve task_localizations
    -- kopyasi tetikleyicilerden tasinir (eski admin formlari dahil her yol ayni
    -- kuralla duzelir). Bu yuzden burada sadece reward_coins guncellenir.
    update public.tasks
       set reward_coins = v_new
     where id = v_task.id;

    select * into v_task from public.tasks where id = v_task.id;

    v_rules := (
      select to_jsonb(r) - 'task_id' - 'metadata' - 'created_at' - 'updated_at'
      from public.task_reward_rules r where r.task_id = v_task.id
    );

    v_coin_after := public.task_coin_locales(v_task, v_new, true);
    -- Eski rakam hala okunabiliyorsa regex orayi yakalamamistir; panel bunu elle
    -- duzeltilmesi gereken dil olarak bildirir.
    v_residual := public.task_coin_locales(v_task, v_old, false);

    select coalesce(array_agg(distinct u.l order by u.l), '{}'::text[])
      into v_uncovered
    from (
      select x.l from unnest(v_num_before) as x(l) where x.l <> all (v_coin_before)
      union
      select y.l from unnest(v_residual) as y(l)
    ) u;

    perform public.admin_log(
      'task_rewards.set',
      'task',
      v_task.id::text,
      v_before,
      jsonb_build_object(
        'reward_coins', v_task.reward_coins,
        'daily_budget_coins', v_task.daily_budget_coins,
        'rules', v_rules,
        'title', v_task.title,
        'description', v_task.description
      ),
      v_reason
    );

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'code', v_task.code,
      'name', coalesce(v_task.title ->> 'tr', v_task.title ->> 'en', v_task.code),
      'from', v_old,
      'to', v_new,
      'budget_from', nullif(v_before ->> 'daily_budget_coins', '')::int,
      'budget_to', v_task.daily_budget_coins,
      'rules_from', v_before -> 'rules',
      'rules_to', v_rules,
      'rewritten_locales', v_coin_after,
      'uncovered_locales', v_uncovered
    ));

    v_changed := v_changed + 1;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'changed', v_changed,
    'items', v_results
  );
end;
$$;

comment on function public.tasks_reward_guardrails() is
  'Görev ödülü değiştiğinde günlük coin bütçesini oransal taşır; panelden yapılan hiçbir coin değişikliği ödemeyi kısıntıya sokmaz.';
comment on function public.task_reward_rules_follow_reward() is
  'earn_* görevlerinin günlük/aylık/toplam coin tavanlarını yeni ödüle göre yeniler. Tavan sabit kalırsa yükseltilen ödül task_earn_limit_reached ile hiç ödenemez.';
comment on function public.tasks_reward_localizations_follow() is
  'Görev ödülü değişince task_localizations içindeki coin rakamını da taşır; aksi halde sonraki bir çeviri düzenlemesi eski rakamı görev satırına geri yazar.';
comment on function public.task_coin_window_pattern(integer) is
  'Bir sayının coin ödülü olduğunu anlamanın yolu: yakınında coin kelimesi geçmeli. Pencere rakam içeremez, böylece "24 hours and earn 100 coins" cümlesinde 24 ile 100 karışmaz.';
comment on function public.admin_set_task_rewards(jsonb, text) is
  'Görev coin ödüllerini yazar: değer, günlük bütçe ve earn limitleri birlikte taşınır; metindeki coin rakamı tüm dillerde güncellenir; her değişiklik denetim kaydına işlenir.';
comment on function public.admin_task_reward_catalog() is
  'Admin panelinin tek istekte gördüğü görev-coin envanteri: değerler, tavanlar, son 30 günün ödemesi, metin uyarıları.';

-- ---------------------------------------------------------------------------
-- 5) Yetkiler
-- ---------------------------------------------------------------------------

revoke all on function public.admin_task_reward_catalog() from public, anon;
revoke all on function public.admin_set_task_rewards(jsonb, text) from public, anon;
grant execute on function public.admin_task_reward_catalog() to authenticated;
grant execute on function public.admin_set_task_rewards(jsonb, text) to authenticated;

revoke all on function public.task_coin_number_pattern(integer) from public, anon, authenticated;
revoke all on function public.task_coin_window_pattern(integer) from public, anon, authenticated;
revoke all on function public.task_coin_bare_pattern(integer) from public, anon, authenticated;
revoke all on function public.task_text_coin_hits(text, integer) from public, anon, authenticated;
revoke all on function public.task_text_number_hits(text, integer) from public, anon, authenticated;
revoke all on function public.task_text_swap_coins(text, integer, integer) from public, anon, authenticated;
revoke all on function public.task_json_swap_coins(jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.task_coin_locales(public.tasks, integer, boolean) from public, anon, authenticated;
revoke all on function public.task_reward_scaled(integer, integer, integer) from public, anon, authenticated;

grant execute on function public.task_coin_number_pattern(integer) to service_role;
grant execute on function public.task_coin_window_pattern(integer) to service_role;
grant execute on function public.task_coin_bare_pattern(integer) to service_role;
grant execute on function public.task_text_coin_hits(text, integer) to service_role;
grant execute on function public.task_text_number_hits(text, integer) to service_role;
grant execute on function public.task_text_swap_coins(text, integer, integer) to service_role;
grant execute on function public.task_json_swap_coins(jsonb, integer, integer) to service_role;
grant execute on function public.task_coin_locales(public.tasks, integer, boolean) to service_role;
grant execute on function public.task_reward_scaled(integer, integer, integer) to service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228810000', 'task_reward_live_editor')
on conflict (version) do nothing;

-- ============================================================================
-- Geri alis (yalnizca elle calistirilir)
-- ============================================================================
-- drop trigger if exists task_reward_rules_follow_reward on public.tasks;
-- drop trigger if exists tasks_reward_localizations_follow on public.tasks;
-- drop trigger if exists tasks_reward_guardrails on public.tasks;
-- drop function if exists public.tasks_reward_localizations_follow();
-- drop function if exists public.task_reward_rules_follow_reward();
-- drop function if exists public.tasks_reward_guardrails();
-- drop function if exists public.admin_set_task_rewards(jsonb, text);
-- drop function if exists public.admin_task_reward_catalog();
-- drop function if exists public.task_coin_locales(public.tasks, integer, boolean);
-- drop function if exists public.task_json_swap_coins(jsonb, integer, integer);
-- drop function if exists public.task_text_swap_coins(text, integer, integer);
-- drop function if exists public.task_text_number_hits(text, integer);
-- drop function if exists public.task_text_coin_hits(text, integer);
-- drop function if exists public.task_coin_bare_pattern(integer);
-- drop function if exists public.task_coin_window_pattern(integer);
-- drop function if exists public.task_coin_number_pattern(integer);
-- delete from supabase_migrations.schema_migrations where version = '20270228810000';
