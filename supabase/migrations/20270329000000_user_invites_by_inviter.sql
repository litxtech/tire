-- 20270329000000_user_invites_by_inviter.sql
-- Kullanıcı Davetleri ekranı için davet edene göre gruplu rapor.
--
-- admin_user_invites_report zaten davetli bazlı satırları ve davet eden
-- özetlerini (inviters) döndürüyor. Bu fonksiyon aynı raporu sayfa sayfa
-- çağırıp davetlileri kod sahibine göre gruplar; sayfalama davet eden
-- bazındadır: her davet eden, kendi davetli listesiyle tek gruptur.
-- Toplamlar (totals) ve toplam davetli sayısı filtreye uyan tüm küme üzerinden
-- gelir; mevcut rapor fonksiyonu ve sözleşmesi değiştirilmez.

begin;

create or replace function public.admin_user_invites_by_inviter(
  p_search text default null,
  p_state text default null,
  p_source text default null,
  p_from date default null,
  p_to date default null,
  p_limit integer default 10,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_chunk constant integer := 1000;
  v_first jsonb;
  v_chunk_result jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_inviters jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_fetched integer := 0;
  v_next_offset integer := 0;
  v_groups jsonb;
begin
  perform public.admin_require('invite.view');

  -- İlk çağrı: tüm özetler, davet eden listesi ve ilk 1000 davetli.
  v_first := public.admin_user_invites_report(
    p_search, p_state, p_source, p_from, p_to, v_chunk, 0
  );
  v_total := coalesce((v_first->>'total')::integer, 0);
  v_inviters := coalesce(v_first->'inviters', '[]'::jsonb);
  v_rows := coalesce(v_first->'rows', '[]'::jsonb);
  v_fetched := jsonb_array_length(v_rows);

  -- 1000'den fazla davetli varsa grupların tam olması için kalan sayfaları topla.
  while v_fetched < v_total loop
    v_next_offset := v_next_offset + v_chunk;
    v_chunk_result := public.admin_user_invites_report(
      p_search, p_state, p_source, p_from, p_to, v_chunk, v_next_offset
    );
    exit when coalesce(jsonb_array_length(coalesce(v_chunk_result->'rows', '[]'::jsonb)), 0) = 0;
    v_rows := v_rows || coalesce(v_chunk_result->'rows', '[]'::jsonb);
    v_fetched := jsonb_array_length(v_rows);
  end loop;

  -- Sayfadaki davet edenler (rapor sırası: en çok davetli önce) ve davetlileri.
  -- Davetliler, raporun sırasını (davet tarihi yeniden eskiye) korur.
  select coalesce(jsonb_agg(
    g.inviter || jsonb_build_object(
      'invitees',
      coalesce((
        select jsonb_agg(r.elem order by r.ord)
        from jsonb_array_elements(v_rows) with ordinality as r(elem, ord)
        where r.elem->'inviter'->>'id' = g.inviter->>'inviter_id'
      ), '[]'::jsonb)
    ) order by g.ord
  ), '[]'::jsonb)
  into v_groups
  from (
    select t.elem as inviter, t.ord
    from jsonb_array_elements(v_inviters) with ordinality as t(elem, ord)
    where t.ord > v_offset and t.ord <= v_offset + v_limit
  ) g;

  return jsonb_build_object(
    'generated_at', coalesce(v_first->'generated_at', to_jsonb(now())),
    'timezone', coalesce(v_first->'timezone', to_jsonb('Europe/Istanbul'::text)),
    'filters', coalesce(v_first->'filters', '{}'::jsonb),
    'limit', v_limit,
    'offset', v_offset,
    -- Sayfalama toplamı: davet eden (kod paylaşan) kullanıcı sayısı.
    'total', jsonb_array_length(v_inviters),
    -- Filtreye uyan toplam davetli sayısı.
    'total_invitees', v_total,
    'totals', coalesce(v_first->'totals', '{}'::jsonb),
    'groups', v_groups
  );
end;
$$;

revoke all on function public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer) from public, anon;
grant execute on function public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer) to authenticated;

comment on function public.admin_user_invites_by_inviter(text, text, text, date, date, integer, integer) is
  'Kullanıcı Davetleri gruplu rapor: davet kodu sahibine göre davetli listeleri; sayfalama davet eden bazındadır. invite.view izni gerekir.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270329000000', 'user_invites_by_inviter')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
