-- Fastcoin mesajları için tam sunucu taraflı çeviri sistemi.
--
-- 1) `fastcoin_message_i18n`: Fastcoin'in sunucuda ürettiği tüm sabit metinlerin
--    (sipariş kartı mesajı, ödeme tamam/iptal mesajı, teklif girişi, karşılama
--    metinleri, ekip bildirimleri, banka bilgisi etiketleri) 17 dildeki
--    karşılıklarını tutan katalog tablosu.
-- 2) `fastcoin_normalize_lang` / `fastcoin_lang` / `fastcoin_text` /
--    `fastcoin_method_name`: alıcının hesap dilini okuyup katalogdan yerel
--    metni üreten yardımcılar (eksik dilde İngilizce'ye düşer).
-- 3) Mesaj üreten fonksiyonlar (`seller_start_order`,
--    `seller_complete_paid_order`, `admin_seller_order_action`,
--    `admin_seller_reply`, `seller_onboarding_welcome`, `seller_format_details`,
--    `seller_order_payload`, `seller_notify_members_i18n`) katalogla yeniden
--    tanımlanır. Sunucunun kendisi çevirdiği mesajların `seller_offer`
--    yüküne `lang` alanı eklenir; istemci bu mesajları tekrar LLM'e
--    çevirtmez.
-- 4) Panelden özel yazılmış serbest metinler (özel karşılama, elle yanıt,
--    kampanya) olduğu gibi gönderilmeye devam eder; onlar mevcut istemci
--    çeviri akışından geçer.
begin;

create table if not exists public.fastcoin_message_i18n (
  template_key text not null,
  lang text not null,
  body text not null,
  updated_at timestamptz not null default now(),
  primary key (template_key, lang)
);

alter table public.fastcoin_message_i18n enable row level security;
revoke all on table public.fastcoin_message_i18n from public, anon, authenticated;

-- ===========================================================================
-- Yardımcılar
-- ===========================================================================

create or replace function public.fastcoin_normalize_lang(p_lang text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when lower(left(btrim(coalesce(p_lang, '')), 3)) = 'fil' then 'fil'
    when lower(left(btrim(coalesce(p_lang, '')), 2)) = 'tl' then 'fil'
    when lower(left(btrim(coalesce(p_lang, '')), 2)) = 'in' then 'id'
    when lower(left(btrim(coalesce(p_lang, '')), 2)) in (
      'tr', 'en', 'de', 'es', 'fa', 'fr', 'hi', 'id', 'ja', 'ko', 'ms', 'pt', 'ru', 'th', 'zh'
    ) then lower(left(btrim(p_lang), 2))
    else 'en'
  end;
$$;

create or replace function public.fastcoin_lang(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.fastcoin_normalize_lang(
    (select pp.language from public.profiles_private pp where pp.user_id = p_user_id)
  );
$$;

create or replace function public.fastcoin_text(
  p_key text,
  p_lang text,
  p_vars jsonb default '{}'::jsonb
)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text := public.fastcoin_normalize_lang(p_lang);
  v_template text;
  v_out text;
  v_key text;
  v_value text;
begin
  if p_key is null then
    return null;
  end if;

  select t.body into v_template
  from public.fastcoin_message_i18n t
  where t.template_key = p_key
    and t.lang = v_lang;

  if v_template is null then
    select t.body into v_template
    from public.fastcoin_message_i18n t
    where t.template_key = p_key
      and t.lang = 'en';
  end if;

  if v_template is null then
    return null;
  end if;

  v_out := v_template;
  if p_vars is not null and jsonb_typeof(p_vars) = 'object' then
    for v_key, v_value in select key, value from jsonb_each_text(p_vars)
    loop
      v_out := replace(v_out, '{' || v_key || '}', coalesce(v_value, ''));
    end loop;
  end if;
  return v_out;
end;
$$;

create or replace function public.fastcoin_method_name(
  p_method text,
  p_title text,
  p_lang text
)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text := public.fastcoin_normalize_lang(p_lang);
  v_method text := lower(btrim(coalesce(p_method, '')));
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_localized text;
begin
  -- Panelde yöntem adı varsayılan İngilizce başlıktaysa (Card, Crypto,
  -- Bank Transfer) alıcının dilindeki karşılığı kullanılır; özel başlık
  -- olduğu gibi korunur.
  if v_title is not null
     and lower(v_title) not in ('card', 'crypto', 'bank transfer', 'bank_transfer', 'banktransfer') then
    return v_title;
  end if;

  v_localized := public.fastcoin_text('method.' || v_method, v_lang);
  return coalesce(v_localized, v_title, nullif(p_method, ''), '');
end;
$$;

revoke all on function public.fastcoin_normalize_lang(text) from public, anon, authenticated;
revoke all on function public.fastcoin_lang(uuid) from public, anon, authenticated;
revoke all on function public.fastcoin_text(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.fastcoin_method_name(text, text, text) from public, anon, authenticated;

-- ===========================================================================
-- Katalog içeriği (17 dil × 32 anahtar)
-- ===========================================================================

insert into public.fastcoin_message_i18n (template_key, lang, body) values
  ($tpl$method.card$tpl$, $tpl$tr$tpl$, $tpl$Kart$tpl$),
  ($tpl$method.card$tpl$, $tpl$en$tpl$, $tpl$Card$tpl$),
  ($tpl$method.card$tpl$, $tpl$de$tpl$, $tpl$Karte$tpl$),
  ($tpl$method.card$tpl$, $tpl$es$tpl$, $tpl$Tarjeta$tpl$),
  ($tpl$method.card$tpl$, $tpl$fa$tpl$, $tpl$کارت$tpl$),
  ($tpl$method.card$tpl$, $tpl$fil$tpl$, $tpl$Card$tpl$),
  ($tpl$method.card$tpl$, $tpl$fr$tpl$, $tpl$Carte$tpl$),
  ($tpl$method.card$tpl$, $tpl$hi$tpl$, $tpl$कार्ड$tpl$),
  ($tpl$method.card$tpl$, $tpl$id$tpl$, $tpl$Kartu$tpl$),
  ($tpl$method.card$tpl$, $tpl$ja$tpl$, $tpl$カード$tpl$),
  ($tpl$method.card$tpl$, $tpl$ko$tpl$, $tpl$카드$tpl$),
  ($tpl$method.card$tpl$, $tpl$ms$tpl$, $tpl$Kad$tpl$),
  ($tpl$method.card$tpl$, $tpl$pt$tpl$, $tpl$Cartão$tpl$),
  ($tpl$method.card$tpl$, $tpl$ru$tpl$, $tpl$Карта$tpl$),
  ($tpl$method.card$tpl$, $tpl$th$tpl$, $tpl$บัตร$tpl$),
  ($tpl$method.card$tpl$, $tpl$zh$tpl$, $tpl$银行卡$tpl$),
  ($tpl$method.card$tpl$, $tpl$ar$tpl$, $tpl$بطاقة$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$tr$tpl$, $tpl$Kripto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$en$tpl$, $tpl$Crypto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$de$tpl$, $tpl$Krypto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$es$tpl$, $tpl$Cripto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$fa$tpl$, $tpl$کریپتو$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$fil$tpl$, $tpl$Crypto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$fr$tpl$, $tpl$Crypto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$hi$tpl$, $tpl$क्रिप्टो$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$id$tpl$, $tpl$Kripto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$ja$tpl$, $tpl$暗号資産$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$ko$tpl$, $tpl$크립토$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$ms$tpl$, $tpl$Kripto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$pt$tpl$, $tpl$Cripto$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$ru$tpl$, $tpl$Крипто$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$th$tpl$, $tpl$คริปโต$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$zh$tpl$, $tpl$加密货币$tpl$),
  ($tpl$method.crypto$tpl$, $tpl$ar$tpl$, $tpl$كريبتو$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$tr$tpl$, $tpl$Banka transferi$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$en$tpl$, $tpl$Bank transfer$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$de$tpl$, $tpl$Banküberweisung$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$es$tpl$, $tpl$Transferencia bancaria$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$fa$tpl$, $tpl$انتقال بانکی$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$fil$tpl$, $tpl$Bank transfer$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$fr$tpl$, $tpl$Virement bancaire$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$hi$tpl$, $tpl$बैंक ट्रांसफ़र$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$id$tpl$, $tpl$Transfer bank$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$ja$tpl$, $tpl$銀行振込$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$ko$tpl$, $tpl$계좌 이체$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$ms$tpl$, $tpl$Pemindahan bank$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$pt$tpl$, $tpl$Transferência bancária$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$ru$tpl$, $tpl$Банковский перевод$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$th$tpl$, $tpl$โอนผ่านธนาคาร$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$zh$tpl$, $tpl$银行转账$tpl$),
  ($tpl$method.bank_transfer$tpl$, $tpl$ar$tpl$, $tpl$تحويل بنكي$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$tr$tpl$, $tpl$Hesap sahibi adı$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$en$tpl$, $tpl$Account holder name$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$de$tpl$, $tpl$Kontoinhaber$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$es$tpl$, $tpl$Titular de la cuenta$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$fa$tpl$, $tpl$نام صاحب حساب$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$fil$tpl$, $tpl$Pangalan ng may-ari ng account$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$fr$tpl$, $tpl$Titulaire du compte$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$hi$tpl$, $tpl$खाताधारक का नाम$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$id$tpl$, $tpl$Nama pemilik rekening$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$ja$tpl$, $tpl$口座名義人$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$ko$tpl$, $tpl$예금주명$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$ms$tpl$, $tpl$Nama pemilik akaun$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$pt$tpl$, $tpl$Nome do titular$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$ru$tpl$, $tpl$Имя владельца счёта$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$th$tpl$, $tpl$ชื่อเจ้าของบัญชี$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$zh$tpl$, $tpl$账户持有人姓名$tpl$),
  ($tpl$detail.account_holder_name$tpl$, $tpl$ar$tpl$, $tpl$اسم صاحب الحساب$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$tr$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$en$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$de$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$es$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$fa$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$fil$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$fr$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$hi$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$id$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$ja$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$ko$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$ms$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$pt$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$ru$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$th$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$zh$tpl$, $tpl$IBAN$tpl$),
  ($tpl$detail.iban$tpl$, $tpl$ar$tpl$, $tpl$آيبان (IBAN)$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$tr$tpl$, $tpl$Hesap numarası$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$en$tpl$, $tpl$Account number$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$de$tpl$, $tpl$Kontonummer$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$es$tpl$, $tpl$Número de cuenta$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$fa$tpl$, $tpl$شماره حساب$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$fil$tpl$, $tpl$Numero ng account$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$fr$tpl$, $tpl$Numéro de compte$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$hi$tpl$, $tpl$खाता संख्या$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$id$tpl$, $tpl$Nomor rekening$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$ja$tpl$, $tpl$口座番号$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$ko$tpl$, $tpl$계좌 번호$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$ms$tpl$, $tpl$Nombor akaun$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$pt$tpl$, $tpl$Número da conta$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$ru$tpl$, $tpl$Номер счёта$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$th$tpl$, $tpl$เลขบัญชี$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$zh$tpl$, $tpl$账号$tpl$),
  ($tpl$detail.account_number$tpl$, $tpl$ar$tpl$, $tpl$رقم الحساب$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$tr$tpl$, $tpl$ACH yönlendirme numarası$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$en$tpl$, $tpl$ACH routing number$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$de$tpl$, $tpl$ACH-Routing-Nummer$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$es$tpl$, $tpl$Número de ruta ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$fa$tpl$, $tpl$شماره مسیریابی ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$fil$tpl$, $tpl$ACH routing number$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$fr$tpl$, $tpl$Numéro de routage ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$hi$tpl$, $tpl$ACH रूटिंग नंबर$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$id$tpl$, $tpl$Nomor routing ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$ja$tpl$, $tpl$ACHルーティング番号$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$ko$tpl$, $tpl$ACH 라우팅 번호$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$ms$tpl$, $tpl$Nombor routing ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$pt$tpl$, $tpl$Número de roteamento ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$ru$tpl$, $tpl$Номер маршрута ACH$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$th$tpl$, $tpl$เลข ACH routing$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$zh$tpl$, $tpl$ACH 路由号$tpl$),
  ($tpl$detail.ach_routing_number$tpl$, $tpl$ar$tpl$, $tpl$رقم التوجيه ACH$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$tr$tpl$, $tpl$Wire gönderim numarası$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$en$tpl$, $tpl$Wire remittance route number$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$de$tpl$, $tpl$Wire-Routing-Nummer$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$es$tpl$, $tpl$Número de ruta para transferencia (wire)$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$fa$tpl$, $tpl$شماره مسیریابی وایر$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$fil$tpl$, $tpl$Wire routing number$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$fr$tpl$, $tpl$Numéro de routage wire$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$hi$tpl$, $tpl$वायर रूटिंग नंबर$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$id$tpl$, $tpl$Nomor routing wire$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$ja$tpl$, $tpl$Wire送金ルーティング番号$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$ko$tpl$, $tpl$Wire 송금 라우팅 번호$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$ms$tpl$, $tpl$Nombor routing wire$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$pt$tpl$, $tpl$Número de roteamento wire$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$ru$tpl$, $tpl$Номер маршрута wire$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$th$tpl$, $tpl$เลข wire routing$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$zh$tpl$, $tpl$电汇路由号$tpl$),
  ($tpl$detail.wire_route_number$tpl$, $tpl$ar$tpl$, $tpl$رقم توجيه التحويل (wire)$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$tr$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$en$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$de$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$es$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$fa$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$fil$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$fr$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$hi$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$id$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$ja$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$ko$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$ms$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$pt$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$ru$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$th$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$zh$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.swift_bic$tpl$, $tpl$ar$tpl$, $tpl$SWIFT / BIC$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$tr$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$en$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$de$tpl$, $tpl$Sort Code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$es$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$fa$tpl$, $tpl$سورت کد$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$fil$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$fr$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$hi$tpl$, $tpl$सॉर्ट कोड$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$id$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$ja$tpl$, $tpl$ソートコード$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$ko$tpl$, $tpl$소트 코드$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$ms$tpl$, $tpl$Kod sort$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$pt$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$ru$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$th$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$zh$tpl$, $tpl$Sort code$tpl$),
  ($tpl$detail.sort_code$tpl$, $tpl$ar$tpl$, $tpl$رمز الفرع (Sort code)$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$tr$tpl$, $tpl$Para birimi$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$en$tpl$, $tpl$Currency$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$de$tpl$, $tpl$Währung$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$es$tpl$, $tpl$Moneda$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$fa$tpl$, $tpl$واحد پول$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$fil$tpl$, $tpl$Currency$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$fr$tpl$, $tpl$Devise$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$hi$tpl$, $tpl$मुद्रा$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$id$tpl$, $tpl$Mata uang$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$ja$tpl$, $tpl$通貨$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$ko$tpl$, $tpl$통화$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$ms$tpl$, $tpl$Mata wang$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$pt$tpl$, $tpl$Moeda$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$ru$tpl$, $tpl$Валюта$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$th$tpl$, $tpl$สกุลเงิน$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$zh$tpl$, $tpl$货币$tpl$),
  ($tpl$detail.currency$tpl$, $tpl$ar$tpl$, $tpl$العملة$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$tr$tpl$, $tpl$Banka adı$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$en$tpl$, $tpl$Bank name$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$de$tpl$, $tpl$Bankname$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$es$tpl$, $tpl$Nombre del banco$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$fa$tpl$, $tpl$نام بانک$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$fil$tpl$, $tpl$Pangalan ng bangko$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$fr$tpl$, $tpl$Nom de la banque$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$hi$tpl$, $tpl$बैंक का नाम$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$id$tpl$, $tpl$Nama bank$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$ja$tpl$, $tpl$銀行名$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$ko$tpl$, $tpl$은행 이름$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$ms$tpl$, $tpl$Nama bank$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$pt$tpl$, $tpl$Nome do banco$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$ru$tpl$, $tpl$Название банка$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$th$tpl$, $tpl$ชื่อธนาคาร$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$zh$tpl$, $tpl$银行名称$tpl$),
  ($tpl$detail.bank_name$tpl$, $tpl$ar$tpl$, $tpl$اسم البنك$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$tr$tpl$, $tpl$Banka adresi$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$en$tpl$, $tpl$Bank address$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$de$tpl$, $tpl$Bankadresse$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$es$tpl$, $tpl$Dirección del banco$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$fa$tpl$, $tpl$آدرس بانک$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$fil$tpl$, $tpl$Address ng bangko$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$fr$tpl$, $tpl$Adresse de la banque$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$hi$tpl$, $tpl$बैंक का पता$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$id$tpl$, $tpl$Alamat bank$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$ja$tpl$, $tpl$銀行住所$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$ko$tpl$, $tpl$은행 주소$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$ms$tpl$, $tpl$Alamat bank$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$pt$tpl$, $tpl$Endereço do banco$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$ru$tpl$, $tpl$Адрес банка$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$th$tpl$, $tpl$ที่อยู่ธนาคาร$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$zh$tpl$, $tpl$银行地址$tpl$),
  ($tpl$detail.bank_address$tpl$, $tpl$ar$tpl$, $tpl$عنوان البنك$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$tr$tpl$, $tpl$Banka ülkesi / bölgesi$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$en$tpl$, $tpl$Bank country / region$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$de$tpl$, $tpl$Land / Region der Bank$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$es$tpl$, $tpl$País / región del banco$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$fa$tpl$, $tpl$کشور / منطقه بانک$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$fil$tpl$, $tpl$Bansa / rehiyon ng bangko$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$fr$tpl$, $tpl$Pays / région de la banque$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$hi$tpl$, $tpl$बैंक का देश / क्षेत्र$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$id$tpl$, $tpl$Negara / wilayah bank$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$ja$tpl$, $tpl$銀行の国 / 地域$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$ko$tpl$, $tpl$은행 국가 / 지역$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$ms$tpl$, $tpl$Negara / wilayah bank$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$pt$tpl$, $tpl$País / região do banco$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$ru$tpl$, $tpl$Страна / регион банка$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$th$tpl$, $tpl$ประเทศ / เขตของธนาคาร$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$zh$tpl$, $tpl$银行所在国家 / 地区$tpl$),
  ($tpl$detail.bank_region$tpl$, $tpl$ar$tpl$, $tpl$دولة / منطقة البنك$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$tr$tpl$, $tpl$Hesap takma adı$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$en$tpl$, $tpl$Account nickname$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$de$tpl$, $tpl$Kontoname$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$es$tpl$, $tpl$Apodo de la cuenta$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$fa$tpl$, $tpl$نام مستعار حساب$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$fil$tpl$, $tpl$Palayaw ng account$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$fr$tpl$, $tpl$Pseudo du compte$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$hi$tpl$, $tpl$खाता उपनाम$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$id$tpl$, $tpl$Nama panggilan rekening$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$ja$tpl$, $tpl$口座のニックネーム$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$ko$tpl$, $tpl$계좌 별명$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$ms$tpl$, $tpl$Nama samaran akaun$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$pt$tpl$, $tpl$Apelido da conta$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$ru$tpl$, $tpl$Название счёта$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$th$tpl$, $tpl$ชื่อเล่นบัญชี$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$zh$tpl$, $tpl$账户昵称$tpl$),
  ($tpl$detail.account_nickname$tpl$, $tpl$ar$tpl$, $tpl$الاسم المستعار للحساب$tpl$),
  ($tpl$common.there$tpl$, $tpl$tr$tpl$, $tpl$değerli üyemiz$tpl$),
  ($tpl$common.there$tpl$, $tpl$en$tpl$, $tpl$there$tpl$),
  ($tpl$common.there$tpl$, $tpl$de$tpl$, $tpl$lieber Freund$tpl$),
  ($tpl$common.there$tpl$, $tpl$es$tpl$, $tpl$amigo$tpl$),
  ($tpl$common.there$tpl$, $tpl$fa$tpl$, $tpl$کاربر گرامی$tpl$),
  ($tpl$common.there$tpl$, $tpl$fil$tpl$, $tpl$kaibigan$tpl$),
  ($tpl$common.there$tpl$, $tpl$fr$tpl$, $tpl$cher client$tpl$),
  ($tpl$common.there$tpl$, $tpl$hi$tpl$, $tpl$मित्र$tpl$),
  ($tpl$common.there$tpl$, $tpl$id$tpl$, $tpl$teman$tpl$),
  ($tpl$common.there$tpl$, $tpl$ja$tpl$, $tpl$お客様$tpl$),
  ($tpl$common.there$tpl$, $tpl$ko$tpl$, $tpl$고객님$tpl$),
  ($tpl$common.there$tpl$, $tpl$ms$tpl$, $tpl$rakan$tpl$),
  ($tpl$common.there$tpl$, $tpl$pt$tpl$, $tpl$amigo$tpl$),
  ($tpl$common.there$tpl$, $tpl$ru$tpl$, $tpl$друг$tpl$),
  ($tpl$common.there$tpl$, $tpl$th$tpl$, $tpl$คุณลูกค้า$tpl$),
  ($tpl$common.there$tpl$, $tpl$zh$tpl$, $tpl$朋友$tpl$),
  ($tpl$common.there$tpl$, $tpl$ar$tpl$, $tpl$صديقنا$tpl$),
  ($tpl$common.member$tpl$, $tpl$tr$tpl$, $tpl$üye$tpl$),
  ($tpl$common.member$tpl$, $tpl$en$tpl$, $tpl$member$tpl$),
  ($tpl$common.member$tpl$, $tpl$de$tpl$, $tpl$Mitglied$tpl$),
  ($tpl$common.member$tpl$, $tpl$es$tpl$, $tpl$miembro$tpl$),
  ($tpl$common.member$tpl$, $tpl$fa$tpl$, $tpl$کاربر$tpl$),
  ($tpl$common.member$tpl$, $tpl$fil$tpl$, $tpl$miyembro$tpl$),
  ($tpl$common.member$tpl$, $tpl$fr$tpl$, $tpl$membre$tpl$),
  ($tpl$common.member$tpl$, $tpl$hi$tpl$, $tpl$सदस्य$tpl$),
  ($tpl$common.member$tpl$, $tpl$id$tpl$, $tpl$anggota$tpl$),
  ($tpl$common.member$tpl$, $tpl$ja$tpl$, $tpl$メンバー$tpl$),
  ($tpl$common.member$tpl$, $tpl$ko$tpl$, $tpl$회원$tpl$),
  ($tpl$common.member$tpl$, $tpl$ms$tpl$, $tpl$ahli$tpl$),
  ($tpl$common.member$tpl$, $tpl$pt$tpl$, $tpl$membro$tpl$),
  ($tpl$common.member$tpl$, $tpl$ru$tpl$, $tpl$участник$tpl$),
  ($tpl$common.member$tpl$, $tpl$th$tpl$, $tpl$สมาชิก$tpl$),
  ($tpl$common.member$tpl$, $tpl$zh$tpl$, $tpl$成员$tpl$),
  ($tpl$common.member$tpl$, $tpl$ar$tpl$, $tpl$عضو$tpl$),
  ($tpl$order.header$tpl$, $tpl$tr$tpl$, $tpl$Sipariş #FC-{no} — {coins} coin — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$en$tpl$, $tpl$Order #FC-{no} — {coins} coins — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$de$tpl$, $tpl$Bestellung #FC-{no} — {coins} Coins — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$es$tpl$, $tpl$Pedido #FC-{no} — {coins} monedas — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$fa$tpl$, $tpl$سفارش #FC-{no} — {coins} سکه — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$fil$tpl$, $tpl$Order #FC-{no} — {coins} na coin — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$fr$tpl$, $tpl$Commande #FC-{no} — {coins} coins — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$hi$tpl$, $tpl$ऑर्डर #FC-{no} — {coins} कॉइन — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$id$tpl$, $tpl$Pesanan #FC-{no} — {coins} coin — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$ja$tpl$, $tpl$注文 #FC-{no} — {coins}コイン — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$ko$tpl$, $tpl$주문 #FC-{no} — {coins}코인 — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$ms$tpl$, $tpl$Pesanan #FC-{no} — {coins} syiling — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$pt$tpl$, $tpl$Pedido #FC-{no} — {coins} moedas — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$ru$tpl$, $tpl$Заказ #FC-{no} — {coins} монет — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$th$tpl$, $tpl$คำสั่งซื้อ #FC-{no} — {coins} เหรียญ — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$zh$tpl$, $tpl$订单 #FC-{no} — {coins} 金币 — ${price} · {method}$tpl$),
  ($tpl$order.header$tpl$, $tpl$ar$tpl$, $tpl$الطلب #FC-{no} — {coins} عملة — ${price} · {method}$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$tr$tpl$, $tpl$Güvenli ödeme sayfasını açmak için bu karttaki ödeme düğmesine dokun. Ödeme onaylandığında coinler otomatik olarak cüzdanına eklenir.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$en$tpl$, $tpl$Tap the payment button on this card to open the secure payment page. Your coins are added to your wallet automatically once the payment is confirmed.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$de$tpl$, $tpl$Tippe auf die Schaltfläche zum Bezahlen auf dieser Karte, um die sichere Zahlungsseite zu öffnen. Sobald die Zahlung bestätigt ist, werden deine Coins automatisch deinem Wallet gutgeschrieben.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$es$tpl$, $tpl$Toca el botón de pago en esta tarjeta para abrir la página de pago segura. Tus monedas se añaden a tu monedero automáticamente en cuanto se confirme el pago.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$fa$tpl$, $tpl$برای باز کردن صفحه پرداخت امن، دکمه پرداخت روی این کارت را بزنید. سکه‌های شما پس از تأیید پرداخت به‌طور خودکار به کیف پولتان اضافه می‌شود.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$fil$tpl$, $tpl$I-tap ang payment button sa card na ito para buksan ang secure na payment page. Awtomatikong idadagdag ang mga coin mo sa wallet mo kapag nakumpirma na ang bayad.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$fr$tpl$, $tpl$Appuyez sur le bouton de paiement de cette carte pour ouvrir la page de paiement sécurisée. Vos coins sont ajoutés automatiquement à votre portefeuille dès que le paiement est confirmé.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$hi$tpl$, $tpl$सुरक्षित भुगतान पृष्ठ खोलने के लिए इस कार्ड पर भुगतान बटन दबाएँ। भुगतान की पुष्टि होते ही आपके कॉइन अपने-आप आपके वॉलेट में जुड़ जाएँगे।$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$id$tpl$, $tpl$Ketuk tombol pembayaran di kartu ini untuk membuka halaman pembayaran aman. Coin kamu otomatis ditambahkan ke dompet setelah pembayaran dikonfirmasi.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$ja$tpl$, $tpl$このカードの支払いボタンをタップすると、安全な決済ページが開きます。お支払いが確認されると、コインは自動でウォレットに追加されます。$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$ko$tpl$, $tpl$이 카드의 결제 버튼을 눌러 안전한 결제 페이지를 여세요. 결제가 확인되면 코인이 자동으로 지갑에 추가됩니다.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$ms$tpl$, $tpl$Ketik butang pembayaran pada kad ini untuk membuka halaman pembayaran selamat. Syiling anda ditambah ke dompet secara automatik setelah pembayaran disahkan.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$pt$tpl$, $tpl$Toque no botão de pagamento deste cartão para abrir a página de pagamento segura. Suas moedas são adicionadas à carteira automaticamente assim que o pagamento for confirmado.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$ru$tpl$, $tpl$Нажмите кнопку оплаты на этой карточке, чтобы открыть защищённую страницу оплаты. Монеты будут автоматически добавлены в ваш кошелёк сразу после подтверждения платежа.$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$th$tpl$, $tpl$แตะปุ่มชำระเงินบนการ์ดนี้เพื่อเปิดหน้าชำระเงินที่ปลอดภัย เหรียญของคุณจะถูกเพิ่มเข้ากระเป๋าเงินโดยอัตโนมัติเมื่อยืนยันการชำระเงินแล้ว$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$zh$tpl$, $tpl$点击此卡片上的支付按钮打开安全支付页面。支付确认后，金币会自动添加到你的钱包。$tpl$),
  ($tpl$order.hint.online$tpl$, $tpl$ar$tpl$, $tpl$اضغط على زر الدفع في هذه البطاقة لفتح صفحة الدفع الآمنة. ستُضاف عملاتك إلى محفظتك تلقائيًا بمجرد تأكيد الدفع.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$tr$tpl$, $tpl$Ödemeyi tamamladıktan sonra dekontunu (fotoğraf veya ekran görüntüsü) bu sohbete gönder. Dekont doğrulandığında coinler hesabına yüklenir.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$en$tpl$, $tpl$Please complete the payment, then send your payment receipt (photo or screenshot) in this chat. Your coins are loaded once the receipt is verified.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$de$tpl$, $tpl$Schließe die Überweisung ab und sende dann deinen Zahlungsbeleg (Foto oder Screenshot) in diesen Chat. Nach Prüfung des Belegs werden deine Coins gutgeschrieben.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$es$tpl$, $tpl$Realiza la transferencia y luego envía tu comprobante de pago (foto o captura de pantalla) en este chat. Tus monedas se cargan en cuanto se verifique el comprobante.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$fa$tpl$, $tpl$پس از تکمیل پرداخت، رسید پرداخت خود (عکس یا اسکرین‌شات) را در همین چت ارسال کنید. سکه‌های شما پس از بررسی رسید شارژ می‌شود.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$fil$tpl$, $tpl$Kumpletuhin ang bayad, pagkatapos ay ipadala ang resibo ng bayad (litrato o screenshot) sa chat na ito. Iloload ang mga coin mo kapag na-verify na ang resibo.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$fr$tpl$, $tpl$Effectuez le paiement, puis envoyez votre reçu (photo ou capture d'écran) dans cette discussion. Vos coins sont crédités dès que le reçu est vérifié.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$hi$tpl$, $tpl$भुगतान पूरा करने के बाद अपनी भुगतान रसीद (फ़ोटो या स्क्रीनशॉट) इस चैट में भेजें। रसीद सत्यापित होते ही आपके कॉइन जोड़ दिए जाएँगे।$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$id$tpl$, $tpl$Selesaikan pembayaran, lalu kirim bukti pembayaran (foto atau tangkapan layar) di chat ini. Coin kamu dimuat setelah bukti diverifikasi.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$ja$tpl$, $tpl$お支払い手続きが完了したら、支払いの領収書（写真またはスクリーンショット）をこのチャットに送信してください。領収書の確認後、コインが付与されます。$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$ko$tpl$, $tpl$결제를 완료한 후 결제 영수증(사진 또는 스크린샷)을 이 채팅에 보내 주세요. 영수증이 확인되면 코인이 적립됩니다.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$ms$tpl$, $tpl$Selesaikan pembayaran, kemudian hantar resit pembayaran (foto atau tangkapan skrin) dalam chat ini. Syiling anda dimuatkan setelah resit disahkan.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$pt$tpl$, $tpl$Conclua o pagamento e depois envie o comprovante (foto ou captura de tela) neste chat. Suas moedas são creditadas assim que o comprovante for verificado.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$ru$tpl$, $tpl$Завершите оплату, затем отправьте квитанцию (фото или скриншот) в этот чат. Монеты будут зачислены после проверки квитанции.$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$th$tpl$, $tpl$หลังจากชำระเงินเรียบร้อยแล้ว โปรดส่งหลักฐานการชำระเงิน (รูปถ่ายหรือภาพหน้าจอ) ในแชทนี้ เหรียญของคุณจะถูกเติมเมื่อตรวจสอบหลักฐานแล้ว$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$zh$tpl$, $tpl$完成付款后，请在此聊天中发送付款凭证（照片或截图）。凭证审核通过后，金币将立即到账。$tpl$),
  ($tpl$order.hint.bank$tpl$, $tpl$ar$tpl$, $tpl$أكمل عملية الدفع ثم أرسل إيصال الدفع (صورة أو لقطة شاشة) في هذه المحادثة. تُضاف عملاتك بعد التحقق من الإيصال.$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$tr$tpl$, $tpl$Ödeme alındı. #FC-{no} numaralı sipariş tamamlandı — {coins} coin cüzdanına eklendi. {seller} hesabını tercih ettiğin için teşekkürler!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$en$tpl$, $tpl$Payment received. Order #FC-{no} is complete — {coins} coins have been added to your wallet. Thank you for choosing {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$de$tpl$, $tpl$Zahlung erhalten. Bestellung #FC-{no} ist abgeschlossen — {coins} Coins wurden deinem Wallet gutgeschrieben. Danke, dass du dich für {seller} entschieden hast!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$es$tpl$, $tpl$Pago recibido. El pedido #FC-{no} está completo — se han añadido {coins} monedas a tu monedero. ¡Gracias por elegir {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$fa$tpl$, $tpl$پرداخت دریافت شد. سفارش #FC-{no} تکمیل شد — {coins} سکه به کیف پول شما اضافه شد. از انتخاب {seller} سپاسگزاریم!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$fil$tpl$, $tpl$Natanggap na ang bayad. Kumpleto na ang order #FC-{no} — {coins} na coin ang naidagdag sa wallet mo. Salamat sa pagpili sa {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$fr$tpl$, $tpl$Paiement reçu. La commande #FC-{no} est terminée — {coins} coins ont été ajoutés à votre portefeuille. Merci d'avoir choisi {seller} !$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$hi$tpl$, $tpl$भुगतान प्राप्त हुआ। ऑर्डर #FC-{no} पूरा हो गया — {coins} कॉइन आपके वॉलेट में जोड़ दिए गए हैं। {seller} चुनने के लिए धन्यवाद!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$id$tpl$, $tpl$Pembayaran diterima. Pesanan #FC-{no} selesai — {coins} coin telah ditambahkan ke dompet kamu. Terima kasih telah memilih {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$ja$tpl$, $tpl$お支払いを確認しました。注文 #FC-{no} は完了し、{coins}コインがウォレットに追加されました。{seller} をお選びいただきありがとうございます！$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$ko$tpl$, $tpl$결제가 확인되었습니다. 주문 #FC-{no}이(가) 완료되었으며 {coins}코인이 지갑에 추가되었습니다. {seller}을(를) 선택해 주셔서 감사합니다!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$ms$tpl$, $tpl$Pembayaran diterima. Pesanan #FC-{no} selesai — {coins} syiling telah ditambah ke dompet anda. Terima kasih kerana memilih {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$pt$tpl$, $tpl$Pagamento recebido. O pedido #FC-{no} está completo — {coins} moedas foram adicionadas à sua carteira. Obrigado por escolher {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$ru$tpl$, $tpl$Платёж получен. Заказ #FC-{no} завершён — {coins} монет добавлено в ваш кошелёк. Спасибо, что выбрали {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$th$tpl$, $tpl$ได้รับการชำระเงินแล้ว คำสั่งซื้อ #FC-{no} เสร็จสมบูรณ์ — เพิ่ม {coins} เหรียญเข้ากระเป๋าเงินของคุณแล้ว ขอบคุณที่เลือก {seller}!$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$zh$tpl$, $tpl$已收到付款。订单 #FC-{no} 已完成 — {coins} 金币已添加到你的钱包。感谢你选择 {seller}！$tpl$),
  ($tpl$order.paid.body$tpl$, $tpl$ar$tpl$, $tpl$تم استلام الدفع. الطلب #FC-{no} مكتمل — تمت إضافة {coins} عملة إلى محفظتك. شكرًا لاختيارك {seller}!$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$tr$tpl$, $tpl${coins} coin cüzdanına eklendi · Sipariş #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$en$tpl$, $tpl${coins} coins added to your wallet · Order #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$de$tpl$, $tpl${coins} Coins wurden deinem Wallet gutgeschrieben · Bestellung #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$es$tpl$, $tpl${coins} monedas añadidas a tu monedero · Pedido #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$fa$tpl$, $tpl${coins} سکه به کیف پول شما اضافه شد · سفارش #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$fil$tpl$, $tpl${coins} na coin ang naidagdag sa wallet mo · Order #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$fr$tpl$, $tpl${coins} coins ajoutés à votre portefeuille · Commande #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$hi$tpl$, $tpl${coins} कॉइन आपके वॉलेट में जोड़े गए · ऑर्डर #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$id$tpl$, $tpl${coins} coin ditambahkan ke dompet kamu · Pesanan #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$ja$tpl$, $tpl${coins}コインをウォレットに追加しました · 注文 #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$ko$tpl$, $tpl${coins}코인이 지갑에 추가되었습니다 · 주문 #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$ms$tpl$, $tpl${coins} syiling ditambah ke dompet anda · Pesanan #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$pt$tpl$, $tpl${coins} moedas adicionadas à sua carteira · Pedido #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$ru$tpl$, $tpl${coins} монет добавлено в ваш кошелёк · Заказ #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$th$tpl$, $tpl$เพิ่ม {coins} เหรียญเข้ากระเป๋าเงินของคุณแล้ว · คำสั่งซื้อ #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$zh$tpl$, $tpl${coins} 金币已添加到你的钱包 · 订单 #FC-{no}$tpl$),
  ($tpl$order.paid.notif$tpl$, $tpl$ar$tpl$, $tpl$تمت إضافة {coins} عملة إلى محفظتك · الطلب #FC-{no}$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$tr$tpl$, $tpl$#FC-{no} numaralı sipariş iptal edildi.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$en$tpl$, $tpl$Order #FC-{no} has been cancelled.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$de$tpl$, $tpl$Bestellung #FC-{no} wurde storniert.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$es$tpl$, $tpl$El pedido #FC-{no} ha sido cancelado.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$fa$tpl$, $tpl$سفارش #FC-{no} لغو شد.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$fil$tpl$, $tpl$Kinansela ang order #FC-{no}.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$fr$tpl$, $tpl$La commande #FC-{no} a été annulée.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$hi$tpl$, $tpl$ऑर्डर #FC-{no} रद्द कर दिया गया है।$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$id$tpl$, $tpl$Pesanan #FC-{no} telah dibatalkan.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$ja$tpl$, $tpl$注文 #FC-{no} はキャンセルされました。$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$ko$tpl$, $tpl$주문 #FC-{no}이(가) 취소되었습니다.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$ms$tpl$, $tpl$Pesanan #FC-{no} telah dibatalkan.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$pt$tpl$, $tpl$O pedido #FC-{no} foi cancelado.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$ru$tpl$, $tpl$Заказ #FC-{no} отменён.$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$th$tpl$, $tpl$คำสั่งซื้อ #FC-{no} ถูกยกเลิกแล้ว$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$zh$tpl$, $tpl$订单 #FC-{no} 已取消。$tpl$),
  ($tpl$order.cancelled$tpl$, $tpl$ar$tpl$, $tpl$تم إلغاء الطلب #FC-{no}.$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$tr$tpl$, $tpl$Neden: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$en$tpl$, $tpl$Reason: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$de$tpl$, $tpl$Grund: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$es$tpl$, $tpl$Motivo: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$fa$tpl$, $tpl$دلیل: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$fil$tpl$, $tpl$Dahilan: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$fr$tpl$, $tpl$Motif : {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$hi$tpl$, $tpl$कारण: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$id$tpl$, $tpl$Alasan: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$ja$tpl$, $tpl$理由：{reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$ko$tpl$, $tpl$사유: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$ms$tpl$, $tpl$Sebab: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$pt$tpl$, $tpl$Motivo: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$ru$tpl$, $tpl$Причина: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$th$tpl$, $tpl$เหตุผล: {reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$zh$tpl$, $tpl$原因：{reason}$tpl$),
  ($tpl$order.cancelled.reason$tpl$, $tpl$ar$tpl$, $tpl$السبب: {reason}$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$tr$tpl$, $tpl$Ödemeni zaten yaptıysan bu sohbette bize bildir.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$en$tpl$, $tpl$If you already made a payment, please let us know in this chat.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$de$tpl$, $tpl$Falls du bereits bezahlt hast, lass es uns bitte in diesem Chat wissen.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$es$tpl$, $tpl$Si ya realizaste un pago, avísanos en este chat.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$fa$tpl$, $tpl$اگر قبلاً پرداختی انجام داده‌اید، لطفاً در همین چت به ما اطلاع دهید.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$fil$tpl$, $tpl$Kung nakapagbayad ka na, sabihin mo sa amin sa chat na ito.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$fr$tpl$, $tpl$Si vous avez déjà effectué un paiement, merci de nous le signaler dans cette discussion.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$hi$tpl$, $tpl$यदि आपने पहले ही भुगतान कर दिया है, तो कृपया इस चैट में हमें बताएँ।$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$id$tpl$, $tpl$Jika kamu sudah melakukan pembayaran, beri tahu kami di chat ini.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$ja$tpl$, $tpl$すでにお支払いいただいている場合は、このチャットでお知らせください。$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$ko$tpl$, $tpl$이미 결제하셨다면 이 채팅으로 알려 주세요.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$ms$tpl$, $tpl$Jika anda sudah membuat pembayaran, sila maklumkan kepada kami dalam chat ini.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$pt$tpl$, $tpl$Se você já fez um pagamento, avise-nos neste chat.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$ru$tpl$, $tpl$Если вы уже произвели оплату, сообщите нам в этом чате.$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$th$tpl$, $tpl$หากคุณชำระเงินไว้แล้ว โปรดแจ้งให้เราทราบในแชทนี้$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$zh$tpl$, $tpl$如果你已经付款，请在此聊天中告知我们。$tpl$),
  ($tpl$order.cancelled.after$tpl$, $tpl$ar$tpl$, $tpl$إذا كنت قد أجريت دفعة بالفعل، فيرجى إخبارنا في هذه المحادثة.$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$tr$tpl$, $tpl$Güncel {seller} paketlerimiz şunlar:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$en$tpl$, $tpl$Here are our current {seller} packages:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$de$tpl$, $tpl$Hier sind unsere aktuellen {seller}-Pakete:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$es$tpl$, $tpl$Estos son nuestros paquetes actuales de {seller}:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$fa$tpl$, $tpl$بسته‌های فعلی {seller} ما:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$fil$tpl$, $tpl$Narito ang aming kasalukuyang mga package ng {seller}:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$fr$tpl$, $tpl$Voici nos forfaits {seller} actuels :$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$hi$tpl$, $tpl$ये रहे हमारे मौजूदा {seller} पैकेज:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$id$tpl$, $tpl$Berikut paket {seller} kami saat ini:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$ja$tpl$, $tpl$現在の {seller} パッケージはこちらです：$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$ko$tpl$, $tpl$현재 {seller} 패키지입니다:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$ms$tpl$, $tpl$Berikut ialah pakej {seller} semasa kami:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$pt$tpl$, $tpl$Estes são nossos pacotes {seller} atuais:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$ru$tpl$, $tpl$Наши актуальные пакеты {seller}:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$th$tpl$, $tpl$แพ็กเกจ {seller} ปัจจุบันของเราคือ:$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$zh$tpl$, $tpl$这是我们当前的 {seller} 套餐：$tpl$),
  ($tpl$offer.intro$tpl$, $tpl$ar$tpl$, $tpl$هذه هي باقات {seller} الحالية:$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$tr$tpl$, $tpl${seller} · Yeni sipariş$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$en$tpl$, $tpl${seller} · New order$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$de$tpl$, $tpl${seller} · Neue Bestellung$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$es$tpl$, $tpl${seller} · Nuevo pedido$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$fa$tpl$, $tpl${seller} · سفارش جدید$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$fil$tpl$, $tpl${seller} · Bagong order$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$fr$tpl$, $tpl${seller} · Nouvelle commande$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$hi$tpl$, $tpl${seller} · नया ऑर्डर$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$id$tpl$, $tpl${seller} · Pesanan baru$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$ja$tpl$, $tpl${seller} · 新しい注文$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$ko$tpl$, $tpl${seller} · 새 주문$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$ms$tpl$, $tpl${seller} · Pesanan baharu$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$pt$tpl$, $tpl${seller} · Novo pedido$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$ru$tpl$, $tpl${seller} · Новый заказ$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$th$tpl$, $tpl${seller} · คำสั่งซื้อใหม่$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$zh$tpl$, $tpl${seller} · 新订单$tpl$),
  ($tpl$notify.new_order.title$tpl$, $tpl$ar$tpl$, $tpl${seller} · طلب جديد$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$tr$tpl$, $tpl$@{username} · #FC-{no} · {coins} coin · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$en$tpl$, $tpl$@{username} · #FC-{no} · {coins} coins · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$de$tpl$, $tpl$@{username} · #FC-{no} · {coins} Coins · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$es$tpl$, $tpl$@{username} · #FC-{no} · {coins} monedas · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$fa$tpl$, $tpl$@{username} · #FC-{no} · {coins} سکه · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$fil$tpl$, $tpl$@{username} · #FC-{no} · {coins} na coin · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$fr$tpl$, $tpl$@{username} · #FC-{no} · {coins} coins · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$hi$tpl$, $tpl$@{username} · #FC-{no} · {coins} कॉइन · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$id$tpl$, $tpl$@{username} · #FC-{no} · {coins} coin · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$ja$tpl$, $tpl$@{username} · #FC-{no} · {coins}コイン · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$ko$tpl$, $tpl$@{username} · #FC-{no} · {coins}코인 · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$ms$tpl$, $tpl$@{username} · #FC-{no} · {coins} syiling · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$pt$tpl$, $tpl$@{username} · #FC-{no} · {coins} moedas · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$ru$tpl$, $tpl$@{username} · #FC-{no} · {coins} монет · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$th$tpl$, $tpl$@{username} · #FC-{no} · {coins} เหรียญ · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$zh$tpl$, $tpl$@{username} · #FC-{no} · {coins} 金币 · ${price} · {method}$tpl$),
  ($tpl$notify.new_order.body$tpl$, $tpl$ar$tpl$, $tpl$@{username} · #FC-{no} · {coins} عملة · ${price} · {method}$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$tr$tpl$, $tpl${seller} hesabı yanıt verdi$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$en$tpl$, $tpl${seller} account replied$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$de$tpl$, $tpl${seller}-Konto hat geantwortet$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$es$tpl$, $tpl$La cuenta {seller} ha respondido$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$fa$tpl$, $tpl$حساب {seller} پاسخ داد$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$fil$tpl$, $tpl$Sumagot ang account ng {seller}$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$fr$tpl$, $tpl$Le compte {seller} a répondu$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$hi$tpl$, $tpl${seller} खाते ने जवाब दिया$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$id$tpl$, $tpl$Akun {seller} membalas$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$ja$tpl$, $tpl${seller} アカウントが返信しました$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$ko$tpl$, $tpl${seller} 계정이 답장했습니다$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$ms$tpl$, $tpl$Akaun {seller} membalas$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$pt$tpl$, $tpl$A conta {seller} respondeu$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$ru$tpl$, $tpl$Аккаунт {seller} ответил$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$th$tpl$, $tpl$บัญชี {seller} ตอบกลับแล้ว$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$zh$tpl$, $tpl${seller} 账号已回复$tpl$),
  ($tpl$notify.reply.title$tpl$, $tpl$ar$tpl$, $tpl$ردّ حساب {seller}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$tr$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$en$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$de$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$es$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$fa$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$fil$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$fr$tpl$, $tpl$@{username} : {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$hi$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$id$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$ja$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$ko$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$ms$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$pt$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$ru$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$th$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$zh$tpl$, $tpl$@{username}：{preview}$tpl$),
  ($tpl$notify.reply.body$tpl$, $tpl$ar$tpl$, $tpl$@{username}: {preview}$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$tr$tpl$, $tpl$Merhaba {name}! Ben {seller}, Sigo platformunun yetkili coin satıcısıyım.

Uygulama mağazasındaki coinler platform ücretleri nedeniyle biraz daha pahalıdır. {seller} üzerinden toplu coin paketlerini doğrudan, mağazadan çok daha uygun fiyata satın alabilir ve ödeme yöntemini kendin seçebilirsin: Kart, Kripto veya Banka Transferi.

Aşağıdan bir paket seç ve nasıl ödeyeceğini belirle: Kart veya Kripto, hemen bu sohbette güvenli bir ödeme bağlantısı açar ve coinlerin otomatik yüklenir. Banka Transferi için ödeme dekontunu bu sohbete gönder. Coinlerin doğrudan cüzdanına yüklenir.

Hızlı, güvenli ve mağazadan daha uygun.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$en$tpl$, $tpl$Hello {name}! I am {seller}, the authorized coin seller of the Sigo platform.

Coins in the app store are a bit more expensive because of platform fees. At {seller} you can buy bulk coin packages directly, much cheaper than the store — and you choose how to pay: Card, Crypto or Bank Transfer.

Pick a package below and choose how to pay: Card or Crypto opens a secure payment link right here in the chat and your coins are added automatically. For Bank Transfer, send your payment receipt in this chat. Your coins are loaded straight to your wallet.

Fast, secure and cheaper than the store.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$de$tpl$, $tpl$Hallo {name}! Ich bin {seller}, der autorisierte Coin-Verkäufer der Sigo-Plattform.

Coins im App Store sind wegen der Plattformgebühren etwas teurer. Bei {seller} kannst du Coin-Pakete direkt in größeren Mengen kaufen – deutlich günstiger als im Store – und du entscheidest, wie du zahlst: Karte, Krypto oder Banküberweisung.

Wähle unten ein Paket und wähle, wie du zahlen möchtest: Karte oder Krypto öffnet direkt hier im Chat einen sicheren Zahlungslink und deine Coins werden automatisch gutgeschrieben. Bei Banküberweisung sende deinen Zahlungsbeleg in diesen Chat. Deine Coins werden direkt deinem Wallet gutgeschrieben.

Schnell, sicher und günstiger als im Store.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$es$tpl$, $tpl$¡Hola, {name}! Soy {seller}, el vendedor autorizado de monedas de la plataforma Sigo.

Las monedas en la tienda de aplicaciones son un poco más caras por las comisiones de la plataforma. En {seller} puedes comprar paquetes de monedas al por mayor directamente, mucho más baratos que en la tienda, y tú eliges cómo pagar: Tarjeta, Cripto o Transferencia bancaria.

Elige un paquete abajo y elige cómo pagar: Tarjeta o Cripto abre un enlace de pago seguro aquí mismo en el chat y tus monedas se añaden automáticamente. Para Transferencia bancaria, envía tu comprobante de pago en este chat. Tus monedas se cargan directamente en tu monedero.

Rápido, seguro y más barato que en la tienda.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$fa$tpl$, $tpl$سلام {name}! من {seller} هستم، فروشنده مجاز سکه در پلتفرم Sigo.

سکه‌ها در فروشگاه اپلیکیشن به دلیل کارمزد پلتفرم کمی گران‌تر هستند. در {seller} می‌توانید بسته‌های سکه را به‌صورت عمده و مستقیم، بسیار ارزان‌تر از فروشگاه خریداری کنید و روش پرداخت را خودتان انتخاب کنید: کارت، کریپتو یا انتقال بانکی.

یک بسته را در پایین انتخاب کنید و روش پرداخت را برگزینید: کارت یا کریپتو یک لینک پرداخت امن را همین‌جا در چت باز می‌کند و سکه‌های شما به‌طور خودکار اضافه می‌شود. برای انتقال بانکی، رسید پرداخت را در همین چت ارسال کنید. سکه‌های شما مستقیم به کیف پولتان شارژ می‌شود.

سریع، امن و ارزان‌تر از فروشگاه.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$fil$tpl$, $tpl$Kamusta, {name}! Ako si {seller}, ang awtorisadong coin seller ng Sigo platform.

Medyo mas mahal ang mga coin sa app store dahil sa platform fees. Sa {seller}, mabibili mo nang direkta ang mga bulk coin package, mas mura kaysa sa store — at ikaw ang pipili kung paano magbabayad: Card, Crypto o Bank Transfer.

Pumili ng package sa ibaba at piliin kung paano magbabayad: ang Card o Crypto ay magbubukas ng secure na payment link dito mismo sa chat at awtomatikong idadagdag ang mga coin mo. Para sa Bank Transfer, ipadala ang resibo ng bayad sa chat na ito. Direktang iloload ang mga coin mo sa wallet mo.

Mabilis, secure at mas mura kaysa sa store.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$fr$tpl$, $tpl$Bonjour {name} ! Je suis {seller}, le vendeur de coins agréé de la plateforme Sigo.

Les coins de l’App Store sont un peu plus chers en raison des frais de plateforme. Chez {seller}, vous pouvez acheter des packs de coins en gros directement, bien moins cher que dans la boutique — et vous choisissez comment payer : Carte, Crypto ou Virement bancaire.

Choisissez un pack ci-dessous et votre moyen de paiement : Carte ou Crypto ouvre un lien de paiement sécurisé directement dans cette discussion et vos coins sont ajoutés automatiquement. Pour le Virement bancaire, envoyez votre reçu de paiement dans cette discussion. Vos coins sont crédités directement dans votre portefeuille.

Rapide, sécurisé et moins cher que la boutique.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$hi$tpl$, $tpl$नमस्ते {name}! मैं {seller} हूँ, Sigo प्लेटफ़ॉर्म का अधिकृत कॉइन विक्रेता।

ऐप स्टोर में कॉइन प्लेटफ़ॉर्म शुल्क के कारण थोड़े महँगे होते हैं। {seller} पर आप थोक कॉइन पैकेज सीधे खरीद सकते हैं, स्टोर से बहुत सस्ते में — और भुगतान का तरीका आप चुनते हैं: कार्ड, क्रिप्टो या बैंक ट्रांसफ़र।

नीचे से एक पैकेज चुनें और भुगतान का तरीका चुनें: कार्ड या क्रिप्टो इसी चैट में सुरक्षित भुगतान लिंक खोलता है और आपके कॉइन अपने-आप जुड़ जाते हैं। बैंक ट्रांसफ़र के लिए अपनी भुगतान रसीद इस चैट में भेजें। आपके कॉइन सीधे आपके वॉलेट में जुड़ जाते हैं।

तेज़, सुरक्षित और स्टोर से सस्ता।$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$id$tpl$, $tpl$Halo {name}! Saya {seller}, penjual coin resmi platform Sigo.

Coin di app store sedikit lebih mahal karena biaya platform. Di {seller} kamu bisa membeli paket coin grosir langsung, jauh lebih murah daripada di store — dan kamu bisa memilih cara membayar: Kartu, Kripto, atau Transfer bank.

Pilih paket di bawah dan pilih cara membayar: Kartu atau Kripto membuka tautan pembayaran aman tepat di chat ini dan coin kamu ditambahkan otomatis. Untuk Transfer bank, kirim bukti pembayaran di chat ini. Coin kamu langsung dimuat ke dompetmu.

Cepat, aman, dan lebih murah daripada store.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$ja$tpl$, $tpl$こんにちは、{name}！Sigoプラットフォームの正規コイン販売店 {seller} です。

アプリストアのコインはプラットフォーム手数料のため少し高めです。{seller} なら大量のコインパッケージをストアよりずっと安く直接購入でき、お支払い方法もカード、暗号資産、銀行振込から選べます。

下のパッケージを選んでお支払い方法を選択してください。カードまたは暗号資産はこのチャット上の安全な決済リンクが開き、コインは自動で追加されます。銀行振込の場合は支払いの領収書をこのチャットに送信してください。コインは直接ウォレットに付与されます。

速くて安全、ストアよりお得です。$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$ko$tpl$, $tpl$안녕하세요, {name}! Sigo 플랫폼의 공식 코인 판매자 {seller}입니다.

앱 스토어의 코인은 플랫폼 수수료 때문에 조금 더 비쌉니다. {seller}에서는 대용량 코인 패키지를 스토어보다 훨씬 저렴하게 직접 구매할 수 있고, 결제 방법도 카드, 크립토, 계좌 이체 중에서 선택할 수 있습니다.

아래에서 패키지를 선택하고 결제 방법을 고르세요. 카드나 크립토는 이 채팅에서 바로 안전한 결제 링크가 열리고 코인이 자동으로 추가됩니다. 계좌 이체는 결제 영수증을 이 채팅에 보내 주세요. 코인은 바로 지갑에 적립됩니다.

빠르고 안전하며 스토어보다 저렴합니다.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$ms$tpl$, $tpl$Hai {name}! Saya {seller}, penjual syiling rasmi platform Sigo.

Syiling di app store sedikit lebih mahal kerana caj platform. Di {seller} anda boleh membeli pakej syiling pukal secara terus, jauh lebih murah daripada store — dan anda pilih cara membayar: Kad, Kripto atau Pemindahan bank.

Pilih pakej di bawah dan pilih cara membayar: Kad atau Kripto membuka pautan pembayaran selamat di sini dalam chat dan syiling anda ditambah secara automatik. Untuk Pemindahan bank, hantar resit pembayaran dalam chat ini. Syiling anda dimuatkan terus ke dompet anda.

Pantas, selamat dan lebih murah daripada store.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$pt$tpl$, $tpl$Olá, {name}! Sou {seller}, o vendedor autorizado de moedas da plataforma Sigo.

As moedas na loja de aplicativos são um pouco mais caras por causa das taxas da plataforma. Em {seller} você pode comprar pacotes de moedas em lote diretamente, muito mais barato que na loja — e escolhe como pagar: Cartão, Cripto ou Transferência bancária.

Escolha um pacote abaixo e escolha como pagar: Cartão ou Cripto abre um link de pagamento seguro bem aqui no chat e suas moedas são adicionadas automaticamente. Para Transferência bancária, envie o comprovante de pagamento neste chat. Suas moedas são creditadas direto na sua carteira.

Rápido, seguro e mais barato que a loja.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$ru$tpl$, $tpl$Здравствуйте, {name}! Я {seller}, официальный продавец монет платформы Sigo.

Монеты в магазине приложений немного дороже из-за комиссий платформы. У {seller} вы можете купить оптовые пакеты монет напрямую, намного дешевле магазина, и сами выбрать способ оплаты: Карта, Крипто или Банковский перевод.

Выберите пакет ниже и способ оплаты: Карта или Крипто открывает защищённую ссылку на оплату прямо в этом чате, и монеты добавляются автоматически. Для банковского перевода отправьте квитанцию об оплате в этот чат. Монеты зачисляются сразу в ваш кошелёк.

Быстро, безопасно и дешевле магазина.$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$th$tpl$, $tpl$สวัสดี {name}! ฉันคือ {seller} ผู้ขายเหรียญอย่างเป็นทางการของแพลตฟอร์ม Sigo

เหรียญในแอปสโตร์มีราคาแพงกว่าเล็กน้อยเนื่องจากค่าธรรมเนียมแพลตฟอร์ม ที่ {seller} คุณสามารถซื้อแพ็กเกจเหรียญแบบรวมได้โดยตรงในราคาถูกกว่ามาก และเลือกวิธีชำระเงินได้เอง: บัตร คริปโต หรือโอนผ่านธนาคาร

เลือกแพ็กเกจด้านล่างและเลือกวิธีชำระเงิน: บัตรหรือคริปโตจะเปิดลิงก์ชำระเงินที่ปลอดภัยในแชทนี้และเพิ่มเหรียญให้อัตโนมัติ ส่วนการโอนผ่านธนาคาร โปรดส่งหลักฐานการชำระเงินในแชทนี้ เหรียญจะถูกเติมเข้ากระเป๋าเงินของคุณโดยตรง

รวดเร็ว ปลอดภัย และถูกกว่าสโตร์$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$zh$tpl$, $tpl$你好，{name}！我是 {seller}，Sigo 平台的授权金币卖家。

应用商店里的金币因为平台手续费会稍贵一些。在 {seller}，你可以直接批量购买金币套餐，比商店便宜得多，还可以自选支付方式：银行卡、加密货币或银行转账。

请在下方选择套餐并选择支付方式：银行卡或加密货币会在此聊天中打开安全支付链接，金币会自动到账。银行转账请在此聊天中发送付款凭证，金币会直接充入你的钱包。

快速、安全，比商店更实惠。$tpl$),
  ($tpl$welcome.default$tpl$, $tpl$ar$tpl$, $tpl$مرحبًا {name}! أنا {seller}، البائع المعتمد للعملات في منصة Sigo.

العملات في متجر التطبيقات أغلى قليلًا بسبب رسوم المنصة. لدى {seller} يمكنك شراء باقات العملات بالجملة مباشرة وبسعر أرخص بكثير من المتجر، كما تختار طريقة الدفع بنفسك: بطاقة أو كريبتو أو تحويل بنكي.

اختر باقة من الأسفل واختر طريقة الدفع: البطاقة أو الكريبتو تفتح رابط دفع آمن هنا في المحادثة وتُضاف عملاتك تلقائيًا. للتحويل البنكي، أرسل إيصال الدفع في هذه المحادثة. تُضاف عملاتك مباشرة إلى محفظتك.

سريع وآمن وأرخص من المتجر.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$tr$tpl$, $tpl$Merhaba {name}! Ben Fast Coin, Sigo platformunun yetkili coin satıcısıyım.

Uygulama mağazasındaki coinler platform ücretleri nedeniyle biraz daha pahalıdır. {seller} üzerinden toplu coin paketlerini doğrudan, mağazadan çok daha uygun fiyata satın alabilirsin; ödeme yöntemini de sen seçersin: Kart, Kripto veya Banka Transferi.

Aşağıdan bir paket seç ve nasıl ödeyeceğini belirle: Kart veya Kripto, hemen bu sohbette güvenli bir ödeme bağlantısı açar ve coinlerin otomatik yüklenir. Banka Transferi için ödeme dekontunu bu sohbete gönder. Coinlerin doğrudan cüzdanına yüklenir.

Hızlı, güvenli ve mağazadan daha uygun.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$en$tpl$, $tpl$Hello {name}! I'm Fast Coin, the authorized coin seller of the Sigo platform.

Coins in the app store are a bit more expensive because of platform fees. At Fastcoin you can buy bulk coin packages directly, much cheaper than the store — and you choose how to pay: Card, Crypto or Bank Transfer.

Pick a package below and choose how to pay: Card or Crypto opens a secure payment link right here in the chat and your coins are added automatically. For Bank Transfer, send your payment receipt in this chat. Your coins are loaded straight to your wallet.

Fast, secure and cheaper than the store.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$de$tpl$, $tpl$Hallo {name}! Ich bin Fast Coin, der autorisierte Coin-Verkäufer der Sigo-Plattform.

Coins im App Store sind wegen der Plattformgebühren etwas teurer. Bei {seller} kannst du Coin-Pakete direkt in größeren Mengen kaufen – deutlich günstiger als im Store – und du entscheidest, wie du zahlst: Karte, Krypto oder Banküberweisung.

Wähle unten ein Paket und wähle, wie du zahlen möchtest: Karte oder Krypto öffnet direkt hier im Chat einen sicheren Zahlungslink und deine Coins werden automatisch gutgeschrieben. Bei Banküberweisung sende deinen Zahlungsbeleg in diesen Chat. Deine Coins werden direkt deinem Wallet gutgeschrieben.

Schnell, sicher und günstiger als im Store.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$es$tpl$, $tpl$¡Hola, {name}! Soy Fast Coin, el vendedor autorizado de monedas de la plataforma Sigo.

Las monedas en la tienda de aplicaciones son un poco más caras por las comisiones de la plataforma. En {seller} puedes comprar paquetes de monedas al por mayor directamente, mucho más baratos que en la tienda, y tú eliges cómo pagar: Tarjeta, Cripto o Transferencia bancaria.

Elige un paquete abajo y elige cómo pagar: Tarjeta o Cripto abre un enlace de pago seguro aquí mismo en el chat y tus monedas se añaden automáticamente. Para Transferencia bancaria, envía tu comprobante de pago en este chat. Tus monedas se cargan directamente en tu monedero.

Rápido, seguro y más barato que en la tienda.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$fa$tpl$, $tpl$سلام {name}! من Fast Coin هستم، فروشنده مجاز سکه در پلتفرم Sigo.

سکه‌ها در فروشگاه اپلیکیشن به دلیل کارمزد پلتفرم کمی گران‌تر هستند. در {seller} می‌توانید بسته‌های سکه را به‌صورت عمده و مستقیم، بسیار ارزان‌تر از فروشگاه خریداری کنید و روش پرداخت را خودتان انتخاب کنید: کارت، کریپتو یا انتقال بانکی.

یک بسته را در پایین انتخاب کنید و روش پرداخت را برگزینید: کارت یا کریپتو یک لینک پرداخت امن را همین‌جا در چت باز می‌کند و سکه‌های شما به‌طور خودکار اضافه می‌شود. برای انتقال بانکی، رسید پرداخت را در همین چت ارسال کنید. سکه‌های شما مستقیم به کیف پولتان شارژ می‌شود.

سریع، امن و ارزان‌تر از فروشگاه.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$fil$tpl$, $tpl$Kamusta, {name}! Ako si Fast Coin, ang awtorisadong coin seller ng Sigo platform.

Medyo mas mahal ang mga coin sa app store dahil sa platform fees. Sa {seller}, mabibili mo nang direkta ang mga bulk coin package, mas mura kaysa sa store — at ikaw ang pipili kung paano magbabayad: Card, Crypto o Bank Transfer.

Pumili ng package sa ibaba at piliin kung paano magbabayad: ang Card o Crypto ay magbubukas ng secure na payment link dito mismo sa chat at awtomatikong idadagdag ang mga coin mo. Para sa Bank Transfer, ipadala ang resibo ng bayad sa chat na ito. Direktang iloload ang mga coin mo sa wallet mo.

Mabilis, secure at mas mura kaysa sa store.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$fr$tpl$, $tpl$Bonjour {name} ! Je suis Fast Coin, le vendeur de coins agréé de la plateforme Sigo.

Les coins de l’App Store sont un peu plus chers en raison des frais de plateforme. Chez {seller}, vous pouvez acheter des packs de coins en gros directement, bien moins cher que dans la boutique — et vous choisissez comment payer : Carte, Crypto ou Virement bancaire.

Choisissez un pack ci-dessous et votre moyen de paiement : Carte ou Crypto ouvre un lien de paiement sécurisé directement dans cette discussion et vos coins sont ajoutés automatiquement. Pour le Virement bancaire, envoyez votre reçu de paiement dans cette discussion. Vos coins sont crédités directement dans votre portefeuille.

Rapide, sécurisé et moins cher que la boutique.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$hi$tpl$, $tpl$नमस्ते {name}! मैं Fast Coin हूँ, Sigo प्लेटफ़ॉर्म का अधिकृत कॉइन विक्रेता।

ऐप स्टोर में कॉइन प्लेटफ़ॉर्म शुल्क के कारण थोड़े महँगे होते हैं। {seller} पर आप थोक कॉइन पैकेज सीधे खरीद सकते हैं, स्टोर से बहुत सस्ते में — और भुगतान का तरीका आप चुनते हैं: कार्ड, क्रिप्टो या बैंक ट्रांसफ़र।

नीचे से एक पैकेज चुनें और भुगतान का तरीका चुनें: कार्ड या क्रिप्टो इसी चैट में सुरक्षित भुगतान लिंक खोलता है और आपके कॉइन अपने-आप जुड़ जाते हैं। बैंक ट्रांसफ़र के लिए अपनी भुगतान रसीद इस चैट में भेजें। आपके कॉइन सीधे आपके वॉलेट में जुड़ जाते हैं।

तेज़, सुरक्षित और स्टोर से सस्ता।$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$id$tpl$, $tpl$Halo {name}! Saya Fast Coin, penjual coin resmi platform Sigo.

Coin di app store sedikit lebih mahal karena biaya platform. Di {seller} kamu bisa membeli paket coin grosir langsung, jauh lebih murah daripada di store — dan kamu bisa memilih cara membayar: Kartu, Kripto, atau Transfer bank.

Pilih paket di bawah dan pilih cara membayar: Kartu atau Kripto membuka tautan pembayaran aman tepat di chat ini dan coin kamu ditambahkan otomatis. Untuk Transfer bank, kirim bukti pembayaran di chat ini. Coin kamu langsung dimuat ke dompetmu.

Cepat, aman, dan lebih murah daripada store.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$ja$tpl$, $tpl$こんにちは、{name}！Sigoプラットフォームの正規コイン販売店 Fast Coin です。

アプリストアのコインはプラットフォーム手数料のため少し高めです。{seller} なら大量のコインパッケージをストアよりずっと安く直接購入でき、お支払い方法もカード、暗号資産、銀行振込から選べます。

下のパッケージを選んでお支払い方法を選択してください。カードまたは暗号資産はこのチャット上の安全な決済リンクが開き、コインは自動で追加されます。銀行振込の場合は支払いの領収書をこのチャットに送信してください。コインは直接ウォレットに付与されます。

速くて安全、ストアよりお得です。$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$ko$tpl$, $tpl$안녕하세요, {name}! Sigo 플랫폼의 공식 코인 판매자 Fast Coin입니다.

앱 스토어의 코인은 플랫폼 수수료 때문에 조금 더 비쌉니다. {seller}에서는 대용량 코인 패키지를 스토어보다 훨씬 저렴하게 직접 구매할 수 있고, 결제 방법도 카드, 크립토, 계좌 이체 중에서 선택할 수 있습니다.

아래에서 패키지를 선택하고 결제 방법을 고르세요. 카드나 크립토는 이 채팅에서 바로 안전한 결제 링크가 열리고 코인이 자동으로 추가됩니다. 계좌 이체는 결제 영수증을 이 채팅에 보내 주세요. 코인은 바로 지갑에 적립됩니다.

빠르고 안전하며 스토어보다 저렴합니다.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$ms$tpl$, $tpl$Hai {name}! Saya Fast Coin, penjual syiling rasmi platform Sigo.

Syiling di app store sedikit lebih mahal kerana caj platform. Di {seller} anda boleh membeli pakej syiling pukal secara terus, jauh lebih murah daripada store — dan anda pilih cara membayar: Kad, Kripto atau Pemindahan bank.

Pilih pakej di bawah dan pilih cara membayar: Kad atau Kripto membuka pautan pembayaran selamat di sini dalam chat dan syiling anda ditambah secara automatik. Untuk Pemindahan bank, hantar resit pembayaran dalam chat ini. Syiling anda dimuatkan terus ke dompet anda.

Pantas, selamat dan lebih murah daripada store.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$pt$tpl$, $tpl$Olá, {name}! Sou Fast Coin, o vendedor autorizado de moedas da plataforma Sigo.

As moedas na loja de aplicativos são um pouco mais caras por causa das taxas da plataforma. Em {seller} você pode comprar pacotes de moedas em lote diretamente, muito mais barato que na loja — e escolhe como pagar: Cartão, Cripto ou Transferência bancária.

Escolha um pacote abaixo e escolha como pagar: Cartão ou Cripto abre um link de pagamento seguro bem aqui no chat e suas moedas são adicionadas automaticamente. Para Transferência bancária, envie o comprovante de pagamento neste chat. Suas moedas são creditadas direto na sua carteira.

Rápido, seguro e mais barato que a loja.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$ru$tpl$, $tpl$Здравствуйте, {name}! Я Fast Coin, официальный продавец монет платформы Sigo.

Монеты в магазине приложений немного дороже из-за комиссий платформы. У {seller} вы можете купить оптовые пакеты монет напрямую, намного дешевле магазина, и сами выбрать способ оплаты: Карта, Крипто или Банковский перевод.

Выберите пакет ниже и способ оплаты: Карта или Крипто открывает защищённую ссылку на оплату прямо в этом чате, и монеты добавляются автоматически. Для банковского перевода отправьте квитанцию об оплате в этот чат. Монеты зачисляются сразу в ваш кошелёк.

Быстро, безопасно и дешевле магазина.$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$th$tpl$, $tpl$สวัสดี {name}! ฉันคือ Fast Coin ผู้ขายเหรียญอย่างเป็นทางการของแพลตฟอร์ม Sigo

เหรียญในแอปสโตร์มีราคาแพงกว่าเล็กน้อยเนื่องจากค่าธรรมเนียมแพลตฟอร์ม ที่ {seller} คุณสามารถซื้อแพ็กเกจเหรียญแบบรวมได้โดยตรงในราคาถูกกว่ามาก และเลือกวิธีชำระเงินได้เอง: บัตร คริปโต หรือโอนผ่านธนาคาร

เลือกแพ็กเกจด้านล่างและเลือกวิธีชำระเงิน: บัตรหรือคริปโตจะเปิดลิงก์ชำระเงินที่ปลอดภัยในแชทนี้และเพิ่มเหรียญให้อัตโนมัติ ส่วนการโอนผ่านธนาคาร โปรดส่งหลักฐานการชำระเงินในแชทนี้ เหรียญจะถูกเติมเข้ากระเป๋าเงินของคุณโดยตรง

รวดเร็ว ปลอดภัย และถูกกว่าสโตร์$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$zh$tpl$, $tpl$你好，{name}！我是 Fast Coin，Sigo 平台的授权金币卖家。

应用商店里的金币因为平台手续费会稍贵一些。在 {seller}，你可以直接批量购买金币套餐，比商店便宜得多，还可以自选支付方式：银行卡、加密货币或银行转账。

请在下方选择套餐并选择支付方式：银行卡或加密货币会在此聊天中打开安全支付链接，金币会自动到账。银行转账请在此聊天中发送付款凭证，金币会直接充入你的钱包。

快速、安全，比商店更实惠。$tpl$),
  ($tpl$welcome.fastcoin$tpl$, $tpl$ar$tpl$, $tpl$مرحبًا {name}! أنا Fast Coin، البائع المعتمد للعملات في منصة Sigo.

العملات في متجر التطبيقات أغلى قليلًا بسبب رسوم المنصة. لدى {seller} يمكنك شراء باقات العملات بالجملة مباشرة وبسعر أرخص بكثير من المتجر، كما تختار طريقة الدفع بنفسك: بطاقة أو كريبتو أو تحويل بنكي.

اختر باقة من الأسفل واختر طريقة الدفع: البطاقة أو الكريبتو تفتح رابط دفع آمن هنا في المحادثة وتُضاف عملاتك تلقائيًا. للتحويل البنكي، أرسل إيصال الدفع في هذه المحادثة. تُضاف عملاتك مباشرة إلى محفظتك.

سريع وآمن وأرخص من المتجر.$tpl$)
on conflict (template_key, lang) do update
  set body = excluded.body,
      updated_at = now();

-- ===========================================================================
-- Banka bilgisi metni (sipariş mesajındaki satırlar)
-- ===========================================================================

drop function if exists public.seller_format_details(jsonb);

create or replace function public.seller_format_details(
  p_details jsonb,
  p_lang text default 'en'
)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with rows as (
    select
      kv.key,
      btrim(kv.value) as value,
      array_position(
        array[
          'account_holder_name', 'iban', 'account_number', 'ach_routing_number',
          'wire_route_number', 'swift_bic', 'sort_code', 'currency',
          'bank_name', 'bank_address', 'bank_region', 'account_nickname'
        ],
        kv.key
      ) as pos
    from jsonb_each_text(
      case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end
    ) as kv
    where nullif(btrim(kv.value), '') is not null
  )
  select nullif(
    string_agg(
      coalesce(
        public.fastcoin_text('detail.' || rows.key, p_lang),
        rows.key
      ) || ': ' || rows.value,
      E'\n'
      order by rows.pos nulls last, rows.key
    ),
    ''
  )
  from rows;
$$;

revoke all on function public.seller_format_details(jsonb, text) from public, anon, authenticated;

-- ===========================================================================
-- Satıcı ekibi bildirimi (dile göre, katalogdan)
-- ===========================================================================

create or replace function public.seller_notify_members_i18n(
  p_seller_id uuid,
  p_event text,
  p_title_key text,
  p_body_key text,
  p_vars jsonb default '{}'::jsonb,
  p_deep_link text default null,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_subject_id uuid default null,
  p_extra jsonb default '{}'::jsonb,
  p_exclude uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member record;
  v_vars jsonb;
  v_lang text;
  v_title text;
  v_body text;
  v_dedupe text;
begin
  if p_deep_link is null or p_deep_link not like '/admin%' then
    return;
  end if;

  v_dedupe := p_event || ':' || coalesce(p_entity_id::text, p_subject_id::text, '');

  for v_member in
    select sm.user_id
    from public.seller_members sm
    join public.admin_members am on am.user_id = sm.user_id and am.active
    where sm.seller_id = p_seller_id
      and (p_exclude is null or sm.user_id <> p_exclude)
    order by sm.user_id
  loop
    if not public.notifications_enabled(v_member.user_id, 'admin_alert') then
      continue;
    end if;

    if exists (
      select 1 from public.notifications n
       where n.user_id = v_member.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'dedupe_key' = v_dedupe
    ) then
      continue;
    end if;

    v_lang := public.fastcoin_lang(v_member.user_id);
    v_vars := coalesce(p_vars, '{}'::jsonb);

    -- Kullanıcı adı yoksa alıcının diline uygun "üye / member" karşılığı yazılır.
    if nullif(btrim(coalesce(v_vars ->> 'username', '')), '') is null then
      v_vars := jsonb_set(
        v_vars,
        '{username}',
        to_jsonb(coalesce(public.fastcoin_text('common.member', v_lang), 'member')),
        true
      );
    end if;

    -- Bildirim metnindeki ödeme yöntemi de alıcının dilinde yazılır; panelde
    -- özel başlık girilmişse o korunur.
    if nullif(btrim(coalesce(v_vars ->> 'method_key', '')), '') is not null then
      v_vars := jsonb_set(
        v_vars,
        '{method}',
        to_jsonb(public.fastcoin_method_name(
          v_vars ->> 'method_key',
          v_vars ->> 'method_title',
          v_lang
        )),
        true
      );
    end if;

    v_title := coalesce(public.fastcoin_text(p_title_key, v_lang, v_vars), p_title_key);
    v_body := coalesce(public.fastcoin_text(p_body_key, v_lang, v_vars), '');

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_member.user_id,
      'system',
      p_subject_id,
      p_entity_type,
      p_entity_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', p_event,
        'title', v_title,
        'body', v_body,
        'deep_link', p_deep_link,
        'dedupe_key', v_dedupe,
        'user_id', p_subject_id::text,
        'entity_id', p_entity_id::text,
        'seller_id', p_seller_id::text
      ) || coalesce(p_extra, '{}'::jsonb)
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_member.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_member.user_id,
        'admin_alert',
        'admin_alert:' || v_dedupe || ':' || v_member.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', p_deep_link,
            'type', 'admin_alert',
            'event', p_event,
            'user_id', p_subject_id::text,
            'seller_id', p_seller_id::text
          ) || coalesce(p_extra, '{}'::jsonb)
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$$;

revoke all on function public.seller_notify_members_i18n(uuid, text, text, text, jsonb, text, text, uuid, uuid, jsonb, uuid) from public, anon, authenticated;

-- ===========================================================================
-- Sipariş kartı yükü ve kart yükünün tazelenmesi
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.seller_order_payload(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'type', 'order',
    'order_id', o.id,
    'order_no', o.order_no,
    'status', o.status,
    'package', jsonb_build_object(
      'id', o.package_id,
      'code', o.package_code,
      'name', o.package_name,
      'coins', o.coins,
      'price_usd_minor', o.price_minor
    ),
    'method', o.payment_method,
    'method_title', o.payment_title,
    'instructions', o.payment_instructions,
    'details', coalesce(o.payment_details, '{}'::jsonb),
    'created_at', o.created_at,
    'completed_at', o.completed_at,
    'cancel_reason', o.cancel_reason,
    'payment', case when p.id is null then null else jsonb_build_object(
      'id', p.id,
      'provider', p.provider,
      'status', p.status::text,
      'checkout_url', case when p.status = 'requires_action' then p.checkout_url else null end,
      'amount_minor', p.amount_minor,
      'currency', p.currency::text,
      'environment', p.environment,
      'expires_at', p.expires_at
    ) end
  )
  from public.seller_orders o
  left join public.payments p on p.id = o.payment_id
  where o.id = p_order_id;
$function$;

revoke all on function public.seller_order_payload(uuid) from public, anon, authenticated;

-- Siparişin kart mesajları yeni yük ile tazelenirken, sunucunun mesajı hangi
-- dilde yazdığını belirten `lang` etiketi korunur. Bu etiket yalnız yeni
-- (sunucuda yerelleştirilmiş) kartlarda bulunur; eski İngilizce kartlara
-- eklenmez ve onlar istemci çeviri akışıyla çevrilmeye devam eder.
CREATE OR REPLACE FUNCTION public.seller_sync_order_messages(p_order_id uuid, p_exclude_message_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_order public.seller_orders;
  v_payload jsonb;
  v_count integer := 0;
begin
  select * into v_order from public.seller_orders o where o.id = p_order_id;
  if not found then
    return 0;
  end if;

  v_payload := public.seller_order_payload(v_order.id);

  update public.messages m
     set seller_offer = v_payload
           || case
                when m.seller_offer ? 'lang'
                     and nullif(m.seller_offer ->> 'lang', '') is not null
                  then jsonb_build_object('lang', m.seller_offer ->> 'lang')
                else '{}'::jsonb
              end
   where m.conversation_id = v_order.conversation_id
     and (p_exclude_message_id is null or m.id <> p_exclude_message_id)
     and m.seller_offer ->> 'type' = 'order'
     and m.seller_offer ->> 'order_id' = v_order.id::text
     and m.seller_offer is distinct from (
       v_payload
       || case
            when m.seller_offer ? 'lang'
                 and nullif(m.seller_offer ->> 'lang', '') is not null
              then jsonb_build_object('lang', m.seller_offer ->> 'lang')
            else '{}'::jsonb
          end
     );

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

revoke all on function public.seller_sync_order_messages(uuid, uuid) from public, anon, authenticated;
grant execute on function public.seller_sync_order_messages(uuid, uuid) to service_role;

-- ===========================================================================
-- Sipariş açma: sipariş mesajı ve ekip bildirimi alıcının dilinde
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.seller_start_order(p_conversation_id uuid, p_package_id uuid, p_method text, p_message_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_seller public.sellers;
  v_pkg public.seller_packages;
  v_method public.seller_payment_methods;
  v_method_key text := lower(nullif(btrim(coalesce(p_method, '')), ''));
  v_order public.seller_orders;
  v_recent integer;
  v_buyer_username text;
  v_unit_price integer;
  v_msg_price integer;
  v_price text;
  v_details text;
  v_body text;
  v_payload jsonb;
  v_delivered record;
  v_lang text;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  if p_conversation_id is null or p_package_id is null or v_method_key is null then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_uid
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select s.* into v_seller
  from public.sellers s
  join public.conversation_participants cp
    on cp.conversation_id = p_conversation_id
   and cp.user_id = s.user_id
  where s.active
    and s.user_id <> v_uid
  order by s.sort_order, s.created_at
  limit 1;

  if not found then
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = v_seller.user_id)
       or (b.blocker_id = v_seller.user_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  select * into v_pkg
  from public.seller_packages sp
  where sp.id = p_package_id
    and sp.seller_id = v_seller.id
    and sp.active;

  if not found then
    raise exception 'package_not_found' using errcode = 'P0002';
  end if;

  -- Sipariş fiyatı: normalde paketin güncel fiyatı; kullanıcı bir teklif/
  -- kampanya mesajındaki karttan sipariş açtıysa (mesaj aynı sohbete satıcı
  -- hesabından gitmiş bir teklif kartıysa ve paket o kartta varsa) kartta
  -- yazan kampanya fiyatı (indirim ya da zam) uygulanır.
  v_unit_price := v_pkg.price_minor;

  if p_message_id is not null then
    select case
             when (pkg ->> 'price_usd_minor') ~ '^[0-9]{1,9}$'
               then (pkg ->> 'price_usd_minor')::integer
           end
      into v_msg_price
    from public.messages m
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(m.seller_offer -> 'packages') = 'array'
          then m.seller_offer -> 'packages'
        else '[]'::jsonb
      end
    ) as pkg
    where m.id = p_message_id
      and m.conversation_id = p_conversation_id
      and m.sender_id = v_seller.user_id
      and m.seller_offer ->> 'type' = 'offer'
      and pkg ->> 'id' = p_package_id::text
    limit 1;

    if v_msg_price between 1 and 100000000 then
      v_unit_price := v_msg_price;
    end if;
  end if;

  select * into v_method
  from public.seller_payment_methods m
  where m.seller_id = v_seller.id
    and m.method = v_method_key
    and m.active
  order by m.sort_order, m.created_at
  limit 1;

  if not found then
    raise exception 'payment_method_not_found' using errcode = 'P0002';
  end if;

  -- Aynı paket + yöntem + fiyat için son 15 dakikada açık sipariş varsa
  -- yeniden kullan (kampanya fiyatı değiştiyse yeni fiyatla sipariş açılır).
  select * into v_order
  from public.seller_orders o
  where o.seller_id = v_seller.id
    and o.buyer_id = v_uid
    and o.package_id = v_pkg.id
    and o.payment_method = v_method.method
    and o.price_minor = v_unit_price
    and o.status = 'awaiting_payment'
    and o.created_at > now() - interval '15 minutes'
  order by o.created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'order_id', v_order.id,
      'order_no', v_order.order_no,
      'message_id', null,
      'conversation_id', p_conversation_id,
      'payload', public.seller_order_payload(v_order.id),
      'existing', true
    );
  end if;

  -- Kötüye kullanım sınırı: 24 saatte en fazla 10 sipariş.
  select count(*) into v_recent
  from public.seller_orders o
  where o.buyer_id = v_uid
    and o.created_at > now() - interval '24 hours';

  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  insert into public.seller_orders (
    seller_id, buyer_id, conversation_id, package_id, package_code,
    package_name, coins, price_minor, currency, payment_method,
    payment_title, payment_instructions, payment_details, status
  )
  values (
    v_seller.id, v_uid, p_conversation_id, v_pkg.id, v_pkg.code,
    v_pkg.name, v_pkg.coins, v_unit_price, 'USD', v_method.method,
    v_method.title, v_method.instructions, coalesce(v_method.details, '{}'::jsonb),
    'awaiting_payment'
  )
  returning * into v_order;

  -- Mesaj gövdesi tamamen alıcının hesap dilinde katalogdan üretilir; kart
  -- içeriği (tutarlar, banka bilgileri, ödeme düğmesi) aynı dilde gösterilir.
  v_lang := public.fastcoin_lang(v_uid);
  v_price := to_char(v_order.price_minor::numeric / 100.0, 'FM999999990.00');
  v_body := coalesce(
    public.fastcoin_text('order.header', v_lang, jsonb_build_object(
      'no', v_order.order_no::text,
      'coins', v_order.coins::text,
      'price', v_price,
      'method', public.fastcoin_method_name(v_order.payment_method, v_order.payment_title, v_lang)
    )),
    'Order #FC-' || v_order.order_no || ' — ' || v_order.coins || ' coins — $' || v_price
      || ' · ' || v_order.payment_title
  );

  if v_order.payment_method in ('card', 'crypto') then
    v_body := v_body || E'\n\n' || coalesce(
      public.fastcoin_text('order.hint.online', v_lang),
      'Tap the payment button on this card to open the secure payment page. Your coins are added to your wallet automatically once the payment is confirmed.'
    );
  else
    v_details := public.seller_format_details(v_order.payment_details, v_lang);
    if v_details is not null then
      v_body := v_body || E'\n\n' || v_details;
    end if;
    v_body := v_body || E'\n\n' || coalesce(
      public.fastcoin_text('order.hint.bank', v_lang),
      'Please complete the payment, then send your payment receipt (photo or screenshot) in this chat. Your coins are loaded once the receipt is verified.'
    );
  end if;

  v_payload := public.seller_order_payload(v_order.id) || jsonb_build_object('lang', v_lang);

  select * into v_delivered
  from public.seller_deliver(
    v_seller.id, v_uid, v_body, 'system', 'order', v_payload, v_order.id, v_uid, false
  );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  select p.username into v_buyer_username from public.profiles p where p.id = v_uid;

  perform public.seller_notify_members_i18n(
    v_seller.id,
    'seller_new_order',
    'notify.new_order.title',
    'notify.new_order.body',
    jsonb_build_object(
      'seller', v_seller.display_name,
      'username', v_buyer_username,
      'no', v_order.order_no::text,
      'coins', v_order.coins::text,
      'price', v_price,
      'method_key', v_order.payment_method,
      'method_title', v_order.payment_title
    ),
    '/admin/sellers?seller=' || v_seller.id::text
      || '&conversation=' || v_delivered.delivered_conversation_id::text
      || '&user=' || v_uid::text,
    'message',
    v_delivered.delivered_message_id,
    v_uid,
    jsonb_build_object(
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_uid::text,
      'message_id', v_delivered.delivered_message_id::text,
      'order_id', v_order.id::text,
      'order_no', v_order.order_no::text
    ),
    null
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_no', v_order.order_no,
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'payload', v_payload,
    'existing', false
  );
end;
$function$;

revoke all on function public.seller_start_order(uuid, uuid, text, uuid) from public;
grant execute on function public.seller_start_order(uuid, uuid, text, uuid) to authenticated;

-- ===========================================================================
-- Otomatik ödeme tamamlama
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.seller_complete_paid_order(p_order_id uuid, p_payment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_order public.seller_orders;
  v_seller public.sellers;
  v_delivered record;
  v_body text;
  v_notif_body text;
  v_payload jsonb;
  v_lang text;
begin
  select * into v_order
  from public.seller_orders o
  where o.id = p_order_id
  for update;

  if not found then
    return;
  end if;

  <<part_paid>>
  begin
    if v_order.status = 'completed' then
      perform public.seller_sync_order_messages(v_order.id, null);
      return;
    end if;

    select * into v_seller from public.sellers s where s.id = v_order.seller_id;

    update public.seller_orders
       set status = 'completed',
           completed_at = now(),
           completed_by = null,
           cancelled_at = null,
           cancel_reason = null,
           updated_at = now()
     where id = v_order.id
    returning * into v_order;

    v_lang := public.fastcoin_lang(v_order.buyer_id);
    v_payload := public.seller_order_payload(v_order.id) || jsonb_build_object('lang', v_lang);

    v_body := coalesce(
      public.fastcoin_text('order.paid.body', v_lang, jsonb_build_object(
        'no', v_order.order_no::text,
        'coins', v_order.coins::text,
        'seller', coalesce(v_seller.display_name, 'Fastcoin')
      )),
      'Payment received. Order #FC-' || v_order.order_no || ' is complete — '
        || v_order.coins || ' coins have been added to your wallet. Thank you for choosing '
        || coalesce(v_seller.display_name, 'Fastcoin') || '!'
    );

    select * into v_delivered
    from public.seller_deliver(
      v_order.seller_id, v_order.buyer_id, v_body, 'system', 'order_paid',
      v_payload, v_order.id, null, false
    );

    perform public.seller_sync_order_messages(
      v_order.id, v_delivered.delivered_message_id
    );

    v_notif_body := coalesce(
      public.fastcoin_text('order.paid.notif', v_lang, jsonb_build_object(
        'no', v_order.order_no::text,
        'coins', v_order.coins::text
      )),
      v_order.coins || ' coins added to your wallet · Order #FC-' || v_order.order_no
    );

    if public.notifications_enabled(v_order.buyer_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        v_order.buyer_id,
        'system',
        v_seller.user_id,
        'seller_order',
        v_order.id,
        jsonb_build_object(
          'source', 'seller_order',
          'seller_id', v_order.seller_id::text,
          'title', coalesce(v_seller.display_name, 'Fastcoin'),
          'body', v_notif_body,
          'deep_link', '/chat/'
            || coalesce(v_delivered.delivered_conversation_id, v_order.conversation_id)::text,
          'conversation_id',
            coalesce(v_delivered.delivered_conversation_id, v_order.conversation_id)::text,
          'message_id', v_delivered.delivered_message_id::text,
          'order_id', v_order.id::text,
          'order_no', v_order.order_no,
          'coins', v_order.coins,
          'status', 'completed'
        )
      );
    end if;

    insert into public.finance_audit_log (
      actor_id, action, target_user_id, entity, entity_id, details
    )
    values (
      null, 'seller_order_auto_completed', v_order.buyer_id, 'coin_wallets', v_order.buyer_id,
      jsonb_build_object(
        'order_id', v_order.id,
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id,
        'coins', v_order.coins,
        'price_minor', v_order.price_minor,
        'currency', v_order.currency,
        'payment_method', v_order.payment_method,
        'payment_id', p_payment_id
      )
    );
  exception when others then
    raise warning 'seller_complete_paid_order failed for %: %', p_order_id, sqlerrm;
  end part_paid;
end;
$function$;

revoke all on function public.seller_complete_paid_order(uuid, uuid) from public, anon, authenticated;

-- ===========================================================================
-- Panelden sipariş tamamlama / iptal
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.admin_seller_order_action(p_order_id uuid, p_action text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_order public.seller_orders;
  v_payment public.payments;
  v_prev_status text;
  v_seller public.sellers;
  v_action text := lower(nullif(btrim(coalesce(p_action, '')), ''));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_wallet public.coin_wallets;
  v_delivered record;
  v_body text;
  v_notif_body text;
  v_lang text;
begin
  if p_order_id is null then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  select * into v_order from public.seller_orders o where o.id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  perform public.seller_operator_require(v_order.seller_id, false);

  if v_action = 'complete' then
    if not (public.admin_has_permission('sellers.orders') or public.admin_has_permission('sellers.manage')) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  select * into v_seller from public.sellers s where s.id = v_order.seller_id;
  v_prev_status := v_order.status;
  v_lang := public.fastcoin_lang(v_order.buyer_id);

  if v_action = 'complete' then
    if v_order.status = 'completed' then
      return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'status', v_order.status, 'already', true);
    end if;
    if v_order.status not in ('awaiting_payment', 'receipt_sent') then
      raise exception 'order_not_open' using errcode = '22023';
    end if;

    -- Bağlı canlı ödeme bağlantısı hâlâ açıkken elle tamamlama çifte coin
    -- yükleyebilir; ödeme tamamlanması veya bağlantının düşmesi beklenir.
    if v_order.payment_id is not null then
      select * into v_payment from public.payments p where p.id = v_order.payment_id;
      if found and v_payment.environment = 'live'
         and v_payment.status in ('pending', 'requires_action') then
        raise exception 'order_payment_pending' using errcode = '55000';
      end if;
    end if;

    perform public.ensure_finance_accounts(v_order.buyer_id);
    select * into v_wallet from public.coin_wallets w where w.user_id = v_order.buyer_id for update;

    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      v_order.buyer_id, 'admin_adjustment', 'purchased', v_order.coins,
      v_wallet.purchased_coins, v_wallet.purchased_coins + v_order.coins,
      'completed', 'seller_order:' || v_order.id::text
    );

    update public.coin_wallets
       set purchased_coins = purchased_coins + v_order.coins,
           updated_at = now()
     where user_id = v_order.buyer_id
    returning * into v_wallet;

    insert into public.finance_audit_log (
      actor_id, action, target_user_id, entity, entity_id, details
    )
    values (
      v_uid, 'seller_order_completed', v_order.buyer_id, 'coin_wallets', v_order.buyer_id,
      jsonb_build_object(
        'order_id', v_order.id,
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id,
        'coins', v_order.coins,
        'price_minor', v_order.price_minor,
        'currency', v_order.currency,
        'payment_method', v_order.payment_method,
        'reason', v_reason
      )
    );

    update public.seller_orders
       set status = 'completed',
           completed_at = now(),
           completed_by = v_uid,
           updated_at = now()
     where id = v_order.id
    returning * into v_order;

    v_body := coalesce(
      public.fastcoin_text('order.paid.body', v_lang, jsonb_build_object(
        'no', v_order.order_no::text,
        'coins', v_order.coins::text,
        'seller', coalesce(v_seller.display_name, 'Fastcoin')
      )),
      'Payment received. Order #FC-' || v_order.order_no || ' is complete — '
        || v_order.coins || ' coins have been added to your wallet. Thank you for choosing '
        || coalesce(v_seller.display_name, 'Fastcoin') || '!'
    );

    select * into v_delivered
    from public.seller_deliver(
      v_order.seller_id, v_order.buyer_id, v_body, 'system', 'order_complete',
      public.seller_order_payload(v_order.id) || jsonb_build_object('lang', v_lang),
      v_order.id, v_uid, false
    );

    if v_delivered.delivered_message_id is null then
      raise exception 'message_not_delivered' using errcode = 'P0001';
    end if;

    perform public.seller_sync_order_messages(
      v_order.id, v_delivered.delivered_message_id
    );

    v_notif_body := coalesce(
      public.fastcoin_text('order.paid.notif', v_lang, jsonb_build_object(
        'no', v_order.order_no::text,
        'coins', v_order.coins::text
      )),
      v_order.coins || ' coins added to your wallet · Order #FC-' || v_order.order_no
    );

    if public.notifications_enabled(v_order.buyer_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        v_order.buyer_id,
        'system',
        v_seller.user_id,
        'seller_order',
        v_order.id,
        jsonb_build_object(
          'source', 'seller_order',
          'seller_id', v_order.seller_id::text,
          'title', coalesce(v_seller.display_name, 'Fastcoin'),
          'body', v_notif_body,
          'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
          'conversation_id', v_delivered.delivered_conversation_id::text,
          'message_id', v_delivered.delivered_message_id::text,
          'order_id', v_order.id::text,
          'order_no', v_order.order_no,
          'coins', v_order.coins,
          'status', 'completed'
        )
      );
    end if;

    perform public.admin_log(
      'seller_order.completed',
      'seller_orders',
      v_order.id::text,
      jsonb_build_object('status', v_prev_status),
      jsonb_build_object(
        'status', 'completed',
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id::text,
        'buyer_id', v_order.buyer_id::text,
        'coins', v_order.coins,
        'price_minor', v_order.price_minor,
        'balance_after', v_wallet.purchased_coins,
        'message_id', v_delivered.delivered_message_id::text
      ),
      coalesce(v_reason, 'Satıcı siparişi onaylandı, coin yüklendi')
    );

    return jsonb_build_object(
      'order_id', v_order.id,
      'order_no', v_order.order_no,
      'status', 'completed',
      'coins', v_order.coins,
      'balance_after', v_wallet.purchased_coins,
      'message_id', v_delivered.delivered_message_id,
      'conversation_id', v_delivered.delivered_conversation_id,
      'already', false
    );
  elsif v_action = 'cancel' then
    if v_order.status = 'cancelled' then
      return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'status', v_order.status, 'already', true);
    end if;
    if v_order.status = 'completed' then
      raise exception 'order_already_completed' using errcode = '22023';
    end if;

    update public.seller_orders
       set status = 'cancelled',
           cancelled_at = now(),
           cancel_reason = v_reason,
           updated_at = now()
     where id = v_order.id
    returning * into v_order;

    v_body := coalesce(
      public.fastcoin_text('order.cancelled', v_lang, jsonb_build_object('no', v_order.order_no::text)),
      'Order #FC-' || v_order.order_no || ' has been cancelled.'
    )
      || case when v_reason is not null then ' ' || coalesce(
        public.fastcoin_text('order.cancelled.reason', v_lang, jsonb_build_object('reason', v_reason)),
        'Reason: ' || v_reason
      ) else '' end
      || ' ' || coalesce(
        public.fastcoin_text('order.cancelled.after', v_lang),
        'If you already made a payment, please let us know in this chat.'
      );

    select * into v_delivered
    from public.seller_deliver(
      v_order.seller_id, v_order.buyer_id, v_body, 'system', 'order_cancelled',
      public.seller_order_payload(v_order.id) || jsonb_build_object('lang', v_lang),
      v_order.id, v_uid, false
    );

    perform public.seller_sync_order_messages(
      v_order.id, v_delivered.delivered_message_id
    );

    perform public.admin_log(
      'seller_order.cancelled',
      'seller_orders',
      v_order.id::text,
      jsonb_build_object('status', v_prev_status),
      jsonb_build_object(
        'status', 'cancelled',
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id::text,
        'buyer_id', v_order.buyer_id::text,
        'reason', v_reason,
        'message_id', v_delivered.delivered_message_id::text
      ),
      coalesce(v_reason, 'Satıcı siparişi iptal edildi')
    );

    return jsonb_build_object(
      'order_id', v_order.id,
      'order_no', v_order.order_no,
      'status', 'cancelled',
      'message_id', v_delivered.delivered_message_id,
      'conversation_id', v_delivered.delivered_conversation_id,
      'already', false
    );
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;
end;
$function$;

revoke all on function public.admin_seller_order_action(uuid, text, text) from public;
grant execute on function public.admin_seller_order_action(uuid, text, text) to authenticated;

-- ===========================================================================
-- Panelden (veya Fastcoin ekibinden) sohbet yanıtı
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.admin_seller_reply(p_seller_id uuid, p_conversation_id uuid, p_body text DEFAULT NULL::text, p_attach_offer boolean DEFAULT false, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_seller public.sellers;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_peer uuid;
  v_username text;
  v_status public.account_status;
  v_offer jsonb;
  v_delivered record;
  v_lang text;
  v_localized boolean := false;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select * into v_seller from public.sellers s where s.id = p_seller_id;
  if not found then
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if p_conversation_id is null or not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_seller.user_id
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select cp.user_id
    into v_peer
    from public.conversation_participants cp
   where cp.conversation_id = p_conversation_id
     and cp.user_id <> v_seller.user_id
   order by cp.joined_at
   limit 1;

  if v_peer is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  -- Yalnızca teklif kartı eklenirken mesaj yazılmadıysa varsayılan giriş
  -- metni gönderilir; bu metin alıcının dilinde katalogdan üretilir.
  if v_body is null and coalesce(p_attach_offer, false) then
    v_lang := public.fastcoin_lang(v_peer);
    v_body := coalesce(
      public.fastcoin_text('offer.intro', v_lang, jsonb_build_object(
        'seller', v_seller.display_name
      )),
      'Here are our current ' || v_seller.display_name || ' packages:'
    );
    v_localized := v_lang is not null;
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select pr.username, pp.status
    into v_username, v_status
    from public.profiles pr
    join public.profiles_private pp on pp.user_id = pr.id
   where pr.id = v_peer;

  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_peer and b.blocked_id = v_seller.user_id)
       or (b.blocker_id = v_seller.user_id and b.blocked_id = v_peer)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  if coalesce(p_attach_offer, false) then
    v_offer := public.seller_offer_json(p_seller_id);
    if v_localized and v_offer is not null then
      v_offer := v_offer || jsonb_build_object('lang', v_lang);
    end if;
  end if;

  select * into v_delivered
  from public.seller_deliver(
    p_seller_id, v_peer, v_body, 'reply',
    case when v_offer is not null then 'offer' else 'reply' end,
    v_offer, null, v_uid, false
  );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  -- Yanıt verildiğine göre bekleyen iletiler satıcı tarafında okunmuş sayılır.
  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_seller.user_id, now(), now()
    from public.messages m
   where m.conversation_id = v_delivered.delivered_conversation_id
     and m.sender_id <> v_seller.user_id
  on conflict do nothing;

  update public.message_receipts mr
     set delivered_at = coalesce(mr.delivered_at, now()),
         read_at = coalesce(mr.read_at, now())
    from public.messages answered
   where mr.message_id = answered.id
     and answered.conversation_id = v_delivered.delivered_conversation_id
     and mr.user_id = v_seller.user_id
     and answered.sender_id <> v_seller.user_id
     and mr.read_at is null;

  perform public.seller_notify_members_i18n(
    p_seller_id,
    'seller_inbox_reply',
    'notify.reply.title',
    'notify.reply.body',
    jsonb_build_object(
      'seller', v_seller.display_name,
      'username', v_username,
      'preview', left(v_body, 120)
    ),
    '/admin/sellers?seller=' || p_seller_id::text
      || '&conversation=' || v_delivered.delivered_conversation_id::text
      || '&user=' || v_peer::text,
    'message',
    v_delivered.delivered_message_id,
    v_peer,
    jsonb_build_object(
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_peer::text,
      'message_id', v_delivered.delivered_message_id::text
    ),
    v_uid
  );

  perform public.admin_log(
    'seller_message.reply',
    'seller_message',
    v_delivered.delivered_message_id::text,
    null,
    jsonb_build_object(
      'seller_id', p_seller_id::text,
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_peer::text,
      'target_username', v_username,
      'body_preview', left(v_body, 160),
      'offer', v_offer is not null
    ),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı hesabından gelen kutusu yanıtı')
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'target_user_id', v_peer,
    'target_username', v_username
  );
end;
$function$;

revoke all on function public.admin_seller_reply(uuid, uuid, text, boolean, text) from public;
grant execute on function public.admin_seller_reply(uuid, uuid, text, boolean, text) to authenticated;

-- ===========================================================================
-- Karşılama mesajı: bilinen varsayılan metinler katalogdan alıcının diline
-- çevrilir; panelden özel yazılmış metinler olduğu gibi gönderilir.
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.seller_onboarding_welcome(p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_first text;
  v_status public.account_status;
  v_name text;
  v_tpl_name text;
  v_lang text;
  v_welcome_key text;
  v_offer jsonb;
  v_seller record;
  v_body text;
  v_delivered record;
  v_count integer := 0;
begin
  if p_user_id is null then
    return 0;
  end if;

  -- İnceleme (review) hesabına satıcı tanıtım/karşılama mesajı gönderilmez.
  if public.seller_review_account(p_user_id) then
    return 0;
  end if;

  select p.first_name, pp.status
    into v_first, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_user_id;

  if not found or v_status <> 'active' then
    return 0;
  end if;

  -- Satıcı hesapları, resmî hesaplar, ajans kimliği ve ajans alt hesapları hariç.
  if exists (select 1 from public.sellers s where s.user_id = p_user_id) then
    return 0;
  end if;
  if exists (select 1 from public.official_accounts oa where oa.user_id = p_user_id) then
    return 0;
  end if;
  if public.account_is_agency_identity(
       p_user_id, (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)
     ) then
    return 0;
  end if;
  if public.account_is_agency_personal_subaccount(
       p_user_id, (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)
     ) then
    return 0;
  end if;

  v_name := coalesce(nullif(btrim(coalesce(v_first, '')), ''), 'there');
  v_lang := public.fastcoin_lang(p_user_id);
  v_tpl_name := coalesce(
    nullif(btrim(coalesce(v_first, '')), ''),
    public.fastcoin_text('common.there', v_lang),
    v_name
  );

  for v_seller in
    select s.id, s.user_id, s.display_name, s.welcome_body
    from public.sellers s
    where s.active
      and s.promo_enabled
      and s.welcome_body is not null
    order by s.sort_order, s.created_at
  loop
    -- Karşılama metni varsayılan şablonlardan birinin (boşluk farkları
    -- yok sayılarak) aynısıysa alıcının dilinde gönderilir.
    v_welcome_key := null;
    select t.template_key into v_welcome_key
    from public.fastcoin_message_i18n t
    where t.lang = 'en'
      and t.template_key like 'welcome.%'
      and regexp_replace(t.body, '\s+', ' ', 'g')
          = regexp_replace(btrim(v_seller.welcome_body), '\s+', ' ', 'g')
    order by t.template_key
    limit 1;

    if v_welcome_key is not null then
      v_body := trim(coalesce(
        public.fastcoin_text(v_welcome_key, v_lang, jsonb_build_object(
          'name', v_tpl_name,
          'seller', v_seller.display_name
        )),
        replace(replace(v_seller.welcome_body, '{name}', v_name), '{seller}', v_seller.display_name)
      ));
    else
      v_body := trim(replace(replace(v_seller.welcome_body, '{name}', v_name), '{seller}', v_seller.display_name));
    end if;

    if char_length(v_body) = 0 or char_length(v_body) > 4000 then
      continue;
    end if;

    v_offer := public.seller_offer_json(v_seller.id);
    if v_welcome_key is not null and v_offer is not null then
      v_offer := v_offer || jsonb_build_object('lang', v_lang);
    end if;

    select * into v_delivered
    from public.seller_deliver(
      v_seller.id, p_user_id, v_body, 'welcome', 'promo',
      v_offer, null, v_seller.user_id, true
    );

    if v_delivered.delivered_message_id is null then
      continue;
    end if;

    v_count := v_count + 1;

    if public.notifications_enabled(p_user_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        p_user_id,
        'system',
        v_seller.user_id,
        'seller_welcome',
        v_seller.id,
        jsonb_build_object(
          'source', 'seller_welcome',
          'seller_id', v_seller.id::text,
          'title', v_seller.display_name,
          'body', left(v_body, 180),
          'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
          'conversation_id', v_delivered.delivered_conversation_id::text,
          'message_id', v_delivered.delivered_message_id::text
        )
      );
    end if;
  end loop;

  return v_count;
end;
$function$;

revoke all on function public.seller_onboarding_welcome(uuid) from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270321000000', 'fastcoin_i18n_messages')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
