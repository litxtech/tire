import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, type Rec } from './api';
import { fCoins, fDate, fMin, fNum, fText, JsonText, ListRow, RefreshPill, rpcRange, TonePill, type FinanceTabProps } from './common';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, LoadingBlock, Pager, SectionCard, SectionTitle, Sheet, StatGrid, StatTile } from '@/features/admin/ui';

const LIMIT = 50;

const SUB_TABS = [
  { value: 'spending', label: 'Coin harcamaları' },
  { value: 'other', label: 'Diğer coin hareketleri' },
];

export function SpendingTab({ state }: FinanceTabProps) {
  const [tab, setTab] = useState('spending');
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<Rec | null>(null);
  const key = JSON.stringify([state, tab, offset]);

  const spending = useAdminQuery(
    useCallback(() => {
      if (tab !== 'spending') return Promise.resolve(null as Rec | null);
      return fcRpc<Rec>('finance_coin_spending', { ...rpcRange(state), p_limit: LIMIT, p_offset: offset });
    }, [key]),
    tab === 'spending',
  );

  const other = useAdminQuery(
    useCallback(() => {
      if (tab !== 'other') return Promise.resolve(null as Rec | null);
      return fcRpc<Rec>('finance_coin_other_movements', { ...rpcRange(state), p_limit: LIMIT, p_offset: offset });
    }, [key]),
    tab === 'other',
  );

  const active = tab === 'spending' ? spending : other;
  const sData = spending.data;
  const oData = other.data;
  const spendTotals = (sData?.totals ?? {}) as Rec;
  const spendRows = (sData?.rows ?? []) as Rec[];
  const byType = (sData?.by_type ?? []) as Rec[];
  const otherTotals = (oData?.totals ?? {}) as Rec;
  const otherRows = (oData?.rows ?? []) as Rec[];
  const byCategory = (oData?.by_category ?? []) as Rec[];

  return (
    <View style={{ gap: spacing.md }}>
      <ChipBar
        options={SUB_TABS}
        value={tab}
        onChange={(value) => {
          setTab(value);
          setOffset(0);
          setDetail(null);
        }}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={active.reload} loading={active.loading} />
      </View>

      {tab === 'spending' ? (
        <InfoBanner>
          Görüşme, hediye, çerçeve ve özel fotoğraf harcamaları; harcayan, kazanan, platform komisyonu, kullanıcı kazancı ve ajans komisyonu ile listelenir. Coin satın alma nakit geliriyle aynı gelir olarak toplanmaz; buradaki tutarlar coin tüketim değeridir.
        </InfoBanner>
      ) : (
        <InfoBanner>
          Promosyon/bonus, görev ödülü, davet ödülü, kimlik doğrulama ödülü, yıldız ödülü, özel fotoğraf satışı, yönetici düzeltmesi ve iade gibi hareketler ayrı kategorilerde tutulur; nakit gelir veya harcama geliri olarak sayılmaz.
        </InfoBanner>
      )}

      {active.loading && !active.data ? <LoadingBlock label="Coin hareketleri yükleniyor…" /> : null}
      {active.error && !active.data ? <ErrorBlock message={active.error} onRetry={active.reload} /> : null}

      {tab === 'spending' && sData ? (
        <>
          <StatGrid>
            <StatTile label="Harcama işlemi" value={fNum(spendTotals.spend_count)} tone="accent" />
            <StatTile label="Harcanan coin" value={fCoins(spendTotals.total_coins_spent)} hint={`Görüşme ${fCoins(spendTotals.call_spend_coins)} · Hediye ${fCoins(spendTotals.gift_spend_coins)} · Çerçeve ${fCoins(spendTotals.frame_spend_coins)} · Fotoğraf ${fCoins(spendTotals.private_photo_spend_coins)} · Diğer ${fCoins(spendTotals.other_spend_coins)}`} />
            <StatTile label="Tüketim değeri" value={fMin(spendTotals.total_value_minor)} />
            <StatTile label="Platform komisyonu" value={fMin(spendTotals.platform_commission_minor)} tone="success" />
            <StatTile label="Kullanıcı net kazancı" value={fMin(spendTotals.creator_net_minor)} hint={`Brüt: ${fMin(spendTotals.creator_gross_minor)}`} />
            <StatTile label="Ajans komisyonu" value={fMin(spendTotals.agency_commission_minor)} />
          </StatGrid>

          <SectionTitle>Türe göre dağılım</SectionTitle>
          <SectionCard>
            {byType.length === 0 ? <EmptyBlock title="Dağılım yok" /> : null}
            {byType.map((r, i) => (
              <ListRow
                key={`${fText(r.spend_type)}-${i}`}
                title={<TonePill label={fText(r.spend_type)} tone={r.spend_type === 'call_spend' ? 'accent' : 'neutral'} />}
                subtitle={`${fNum(r.count)} işlem · ${fCoins(r.coins)} · Platform kom: ${fMin(r.platform_commission_minor)} · Kullanıcı net: ${fMin(r.creator_net_minor)}`}
                right={fMin(r.value_minor)}
              />
            ))}
          </SectionCard>

          <SectionTitle>Coin harcama hareketleri</SectionTitle>
          <SectionCard>
            {spendRows.length === 0 ? <EmptyBlock title="Coin harcaması bulunamadı" /> : null}
            {spendRows.map((r, i) => (
              <ListRow
                key={`${fText(r.spend_id)}-${i}`}
                onPress={() => setDetail(r)}
                title={`@${fText(r.spender_username)} → ${r.earner_username ? `@${fText(r.earner_username)}` : '—'}`}
                subtitle={`${fDate(r.occurred_at)} · ${fText(r.spend_type)} · ${fText(r.spend_status)} · ${fText(r.spender_country)}${r.agency_name ? ` · Ajans: ${fText(r.agency_name)}` : ''}\nDeğer: ${fMin(r.coins_value_minor)} · Platform kom: ${fMin(r.platform_commission_minor)} · Kazanan net: ${fMin(r.earner_net_minor)} · Ajans kom: ${fMin(r.agency_commission_minor)}`}
                right={fCoins(r.coin_amount)}
              />
            ))}
          </SectionCard>
          <Pager total={Number(sData.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {sData.note ? (
            <AppText variant="small" color={colors.textSecondary}>{fText(sData.note)}</AppText>
          ) : null}
        </>
      ) : null}

      {tab === 'other' && oData ? (
        <>
          <StatGrid>
            <StatTile label="Hareket sayısı" value={fNum(otherTotals.movement_count)} tone="accent" />
            <StatTile label="Net coin" value={fCoins(otherTotals.net_coins)} hint={`Artı ${fCoins(otherTotals.positive_coins)} · eksi ${fCoins(otherTotals.negative_coins)}`} />
            <StatTile label="Promosyon / bonus" value={fCoins(otherTotals.promo_bonus_coins)} />
            <StatTile label="Görev + davet ödülü" value={`${fCoins(otherTotals.task_reward_coins)} + ${fCoins(otherTotals.referral_reward_coins)}`} hint={`Kimlik ${fCoins(otherTotals.identity_reward_coins)} · Yıldız ${fCoins(otherTotals.star_reward_coins)}`} />
            <StatTile label="Özel fotoğraf satışı" value={fCoins(otherTotals.private_photo_sale_coins)} />
            <StatTile label="Yönetici düzeltmesi" value={fCoins(otherTotals.admin_adjustment_coins)} hint={`İade: ${fCoins(otherTotals.refund_coins)} coin`} />
          </StatGrid>

          <SectionTitle>Kategoriye göre dağılım</SectionTitle>
          <SectionCard>
            {byCategory.length === 0 ? <EmptyBlock title="Kategori yok" /> : null}
            {byCategory.map((r, i) => (
              <ListRow
                key={`${fText(r.entry_type)}-${i}`}
                title={fText(r.entry_type)}
                subtitle={`${fNum(r.count)} hareket · artı ${fCoins(r.positive_coins)} · eksi ${fCoins(r.negative_coins)}`}
                right={fCoins(r.coins)}
              />
            ))}
          </SectionCard>

          <SectionTitle>Diğer coin hareketleri</SectionTitle>
          <SectionCard>
            {otherRows.length === 0 ? <EmptyBlock title="Coin hareketi bulunamadı" /> : null}
            {otherRows.map((r) => (
              <ListRow
                key={String(r.id)}
                onPress={() => setDetail(r)}
                title={`@${fText(r.username)} · ${fText(r.entry_type)}`}
                subtitle={`${fDate(r.created_at)} · ${fText(r.coin_kind)} · ${fText(r.status)} · bakiye ${fNum(r.balance_after)} · ${fText(r.country_code)} · ${fText(r.public_id)}`}
                right={`${Number(r.delta) > 0 ? '+' : ''}${fCoins(r.delta)}`}
              />
            ))}
          </SectionCard>
          <Pager total={Number(oData.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {oData.note ? (
            <AppText variant="small" color={colors.textSecondary}>{fText(oData.note)}</AppText>
          ) : null}
        </>
      ) : null}

      <Sheet visible={Boolean(detail)} title="Coin hareketi detayı" onClose={() => setDetail(null)}>
        {detail ? <JsonText value={detail} /> : null}
      </Sheet>
    </View>
  );
}
