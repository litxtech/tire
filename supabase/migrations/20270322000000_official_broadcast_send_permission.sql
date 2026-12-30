-- Resmî toplu mesaj (mobil uygulama "Toplu Mesaj" ekranı):
-- admin yetkili hesaplar (yalnızca official_messages.send izni olanlar dahil) admin
-- paneline girmeden uygulamadan toplu mesaj gönderebilsin diye alıcı tahmini ve
-- kampanya listesi okuma izni official_messages.view yerine
-- official_messages.view VEYA official_messages.send kabul eder.
-- Gönderim/yürütme/iptal zaten official_messages.send istiyor; alıcı listesi ve
-- okunma istatistikleri (kişisel veri) eskisi gibi yalnız official_messages.view.
begin;

CREATE OR REPLACE FUNCTION public.admin_official_broadcast_estimate(p_audience text DEFAULT 'all'::text, p_user_ids uuid[] DEFAULT NULL::uuid[], p_filters jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_out jsonb;
begin
  if not (
    public.admin_has_permission('official_messages.view')
    or public.admin_has_permission('official_messages.send')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with audience as materialized (
    select * from public.official_broadcast_audience(p_audience, p_user_ids, p_filters)
  )
  select jsonb_build_object(
    'total', count(*)::integer,
    'eligible', count(*) filter (where a.eligible)::integer,
    'skipped', count(*) filter (where not a.eligible)::integer,
    'reasons', coalesce(
      (
        select jsonb_object_agg(r.reason, r.n)
        from (
          select a2.reason, count(*)::integer as n
          from audience a2
          where not a2.eligible
          group by 1
        ) r
      ),
      '{}'::jsonb
    )
  )
  into v_out
  from audience a;

  return coalesce(v_out, '{"total":0,"eligible":0,"skipped":0,"reasons":{}}'::jsonb);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_official_broadcasts(p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, label text, body text, audience text, filters jsonb, status text, total integer, sent integer, skipped integer, failed integer, created_by uuid, creator_username text, created_at timestamp with time zone, started_at timestamp with time zone, finished_at timestamp with time zone, pending integer, attachments jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not (
    public.admin_has_permission('official_messages.view')
    or public.admin_has_permission('official_messages.send')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    b.id,
    b.label,
    b.body,
    b.audience,
    b.filters,
    b.status,
    b.total,
    b.sent,
    b.skipped,
    b.failed,
    b.created_by,
    c.username,
    b.created_at,
    b.started_at,
    b.finished_at,
    (
      select count(*)::integer
      from public.official_broadcast_recipients r
      where r.broadcast_id = b.id and r.status = 'pending'
    ),
    b.attachments
  from public.official_broadcasts b
  left join public.profiles c on c.id = b.created_by
  order by b.created_at desc, b.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$function$
;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270322000000', 'official_broadcast_send_permission')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;
