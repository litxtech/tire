import { useCallback, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  type CommissionHistoryRow,
  type Paged,
  type PlatformSettings,
} from '@/features/admin/api';
import { fmtDateTime, fmtMoney, fmtNumber, fmtPercentBps, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'general', label: 'Platform' },
  { key: 'finance', label: 'Finans Ayarları' },
];

const LANGUAGES = [
  { value: 'tr', label: 'TR' },
  { value: 'en', label: 'EN' },
  { value: 'de', label: 'DE' },
  { value: 'fr', label: 'FR' },
  { value: 'es', label: 'ES' },
  { value: 'pt', label: 'PT' },
  { value: 'ru', label: 'RU' },
  { value: 'ar', label: 'AR' },
  { value: 'fa', label: 'FA' },
  { value: 'zh', label: 'ZH' },
  { value: 'ja', label: 'JA' },
  { value: 'ko', label: 'KO' },
  { value: 'hi', label: 'HI' },
  { value: 'id', label: 'ID' },
  { value: 'th', label: 'TH' },
  { value: 'ms', label: 'MS' },
  { value: 'fil', label: 'FIL' },
];

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
}));

type Editor = 'platform' | 'commission' | 'usd' | 'payout';

export default function AdminSettingsScreen() {
  const { has } = useAdmin();
  const [tab, setTab] = useState('general');
  const query = useAdminQuery(useCallback(() => adminRpc<PlatformSettings>('admin_get_platform_settings'), []));
  const data = query.data;

  const [editor, setEditor] = useState<Editor | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [platformForm, setPlatformForm] = useState({ language: 'tr', supportEmail: '', minPrice: '', maxPrice: '', maintenance: false });
  const [commissionForm, setCommissionForm] = useState({ ratePercent: '', horizonDays: '1' });
  const [usdForm, setUsdForm] = useState('');
  const [payoutForm, setPayoutForm] = useState({ provider: '', holdHours: '', minMinor: '', maxMinor: '' });

  const open = (next: Editor) => {
    if (!data) return;
    setError(null);
    setReason('');
    if (next === 'platform') {
      setPlatformForm({
        language: data.platform.default_language,
        supportEmail: data.platform.support_email ?? '',
        minPrice: String(data.platform.min_call_price),
        maxPrice: String(data.platform.max_call_price),
        maintenance: data.platform.maintenance_mode,
      });
    }
    if (next === 'commission') {
      setCommissionForm({
        ratePercent: data.finance.commission_rate_bps === null ? '' : String(data.finance.commission_rate_bps / 100),
        horizonDays: '1',
      });
    }
    if (next === 'usd') {
      setUsdForm(data.finance.usd_per_coin_micros === null ? '' : String(data.finance.usd_per_coin_micros / 1_000_000));
    }
    if (next === 'payout') {
      setPayoutForm({
        provider: data.finance.payout_provider ?? '',
        holdHours: data.finance.earnings_hold_hours === null ? '' : String(data.finance.earnings_hold_hours),
        minMinor: String(data.finance.min_withdrawal_minor),
        maxMinor: data.finance.max_withdrawal_minor === null ? '' : String(data.finance.max_withdrawal_minor),
      });
    }
    setEditor(next);
  };

  const close = () => {
    if (busy) return;
    setEditor(null);
    setReason('');
    setError(null);
  };

  const save = async () => {
    if (!editor) return;
    setBusy(true);
    setError(null);
    try {
      if (editor === 'platform') {
        const minPrice = Number.parseInt(platformForm.minPrice, 10);
        const maxPrice = Number.parseInt(platformForm.maxPrice, 10);
        if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) throw new Error('Fiyat alanları sayı olmalı.');
        await adminRpc('admin_update_platform_settings', {
          p_default_language: platformForm.language,
          p_support_email: platformForm.supportEmail.trim(),
          p_maintenance_mode: platformForm.maintenance,
          p_reason: reason.trim(),
        });
        await adminRpc('admin_set_price_limits', {
          p_min_call_price: minPrice,
          p_max_call_price: maxPrice,
          p_reason: reason.trim(),
        });
      } else if (editor === 'commission') {
        const percent = Number.parseFloat(commissionForm.ratePercent.replace(',', '.'));
        if (Number.isNaN(percent)) throw new Error('Komisyon oranı sayı olmalı.');
        const effective = new Date(Date.now() + Number(commissionForm.horizonDays) * 86_400_000 + 60_000);
        await adminRpc('admin_schedule_commission', {
          p_rate_bps: Math.round(percent * 100),
          p_effective_from: effective.toISOString(),
          p_reason: reason.trim(),
        });
      } else if (editor === 'usd') {
        const value = Number.parseFloat(usdForm.replace(',', '.'));
        if (Number.isNaN(value) || value <= 0) throw new Error('Coin değeri sıfırdan büyük bir sayı olmalı.');
        await adminRpc('admin_set_usd_per_coin', {
          p_usd_per_coin_micros: Math.round(value * 1_000_000),
          p_reason: reason.trim(),
        });
      } else if (editor === 'payout') {
        const hold = payoutForm.holdHours.trim() === '' ? null : Number.parseInt(payoutForm.holdHours, 10);
        const minMinor = Number.parseInt(payoutForm.minMinor, 10);
        const maxMinor = payoutForm.maxMinor.trim() === '' ? null : Number.parseInt(payoutForm.maxMinor, 10);
        if (Number.isNaN(minMinor) || (hold !== null && Number.isNaN(hold)) || (maxMinor !== null && Number.isNaN(maxMinor))) {
          throw new Error('Tüm sayı alanları geçerli olmalı.');
        }
        await adminRpc('admin_update_payout_settings', {
          p_payout_provider: payoutForm.provider.trim() || null,
          p_earnings_hold_hours: hold,
          p_min_withdrawal_minor: minMinor,
          p_max_withdrawal_minor: maxMinor,
          p_reason: reason.trim(),
        });
      }
      setBusy(false);
      setEditor(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!has('settings.view')) return <InfoBanner>Platform ayarları için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Sistem Ayarları" subtitle="Platform, fiyat, komisyon ve çekim" />
      <TabsBar tabs={TABS} value={tab} onChange={setTab} />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
        {query.loading && !data ? <LoadingBlock /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

        {data && tab === 'general' ? (
          <>
            <SectionTitle right={has('settings.manage') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('platform')} /> : null}>
              Platform
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  { label: 'Varsayılan dil', value: data.platform.default_language.toUpperCase() },
                  { label: 'Arama fiyatı', value: `${fmtNumber(data.platform.min_call_price)} – ${fmtNumber(data.platform.max_call_price)} coin/dk` },
                  { label: 'Destek e-postası', value: data.platform.support_email ?? '—' },
                  {
                    label: 'Bakım modu',
                    value: <StatusBadge label={data.platform.maintenance_mode ? 'Açık' : 'Kapalı'} tone={data.platform.maintenance_mode ? 'danger' : 'success'} />,
                  },
                  { label: 'Son güncelleme', value: fmtRelative(data.platform.updated_at) },
                ]}
              />
            </SectionCard>
            <InfoBanner tone={data.platform.maintenance_mode ? 'warning' : 'info'}>
              {data.platform.maintenance_mode
                ? 'Bakım modu açık: istemciler yeni işlem başlatamaz.'
                : 'Bakım modu kapalı. Fiyat sınırları 20–70 coin arasında olmalı.'}
            </InfoBanner>
            {!has('settings.manage') ? <InfoBanner>Düzenleme için settings.manage yetkisi gerekir.</InfoBanner> : null}
          </>
        ) : null}

        {data && tab === 'finance' ? (
          <>
            <SectionTitle
              right={has('commission.manage') ? <ActionPill label="Planla" icon="calendar" onPress={() => open('commission')} /> : null}
            >
              Komisyon
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  { label: 'Aktif oran', value: data.finance.commission_rate_bps === null ? 'Tanımsız' : fmtPercentBps(data.finance.commission_rate_bps) },
                  {
                    label: 'Dağıtım',
                    value: <StatusBadge label={data.finance.distribution_ready ? 'Hazır' : 'Eksik ayar'} tone={data.finance.distribution_ready ? 'success' : 'danger'} />,
                  },
                ]}
              />
            </SectionCard>

            <SectionTitle right={has('finance.settings') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('usd')} /> : null}>
              Coin değeri
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  {
                    label: 'USD / coin',
                    value:
                      data.finance.usd_per_coin_micros === null
                        ? 'Tanımsız'
                        : `$${(data.finance.usd_per_coin_micros / 1_000_000).toFixed(6)}`,
                  },
                ]}
              />
            </SectionCard>

            <SectionTitle right={has('finance.settings') ? <ActionPill label="Düzenle" icon="create" onPress={() => open('payout')} /> : null}>
              Çekim ve ödeme
            </SectionTitle>
            <SectionCard>
              <KeyValueList
                rows={[
                  { label: 'Ödeme sağlayıcı', value: data.finance.payout_provider ?? 'Tanımsız' },
                  { label: 'Bekleme süresi', value: data.finance.earnings_hold_hours === null ? 'Tanımsız' : `${fmtNumber(data.finance.earnings_hold_hours)} saat` },
                  { label: 'Min. çekim', value: fmtMoney(data.finance.min_withdrawal_minor) },
                  { label: 'Maks. çekim', value: data.finance.max_withdrawal_minor === null ? 'Sınırsız' : fmtMoney(data.finance.max_withdrawal_minor) },
                ]}
              />
            </SectionCard>

            {has('finance.view') || has('commission.manage') ? <CommissionHistory /> : null}
          </>
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={editor === 'platform'}
        title="Platform ayarlarını güncelle"
        description="Dil, destek e-postası, fiyat sınırları ve bakım modu birlikte kaydedilir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        danger={platformForm.maintenance}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Varsayılan dil</AppText>
        <ChipBar options={LANGUAGES} value={platformForm.language} onChange={(value) => setPlatformForm({ ...platformForm, language: value })} />
        <AppText variant="caption" color={colors.textSecondary}>Destek e-postası</AppText>
        <TextInput
          value={platformForm.supportEmail}
          onChangeText={(value) => setPlatformForm({ ...platformForm, supportEmail: value })}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="destek@sigo.app"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Min. fiyat (coin)</AppText>
            <TextInput
              value={platformForm.minPrice}
              onChangeText={(value) => setPlatformForm({ ...platformForm, minPrice: value })}
              keyboardType="number-pad"
              style={styles.field}
              placeholderTextColor={colors.muted}
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Maks. fiyat (coin)</AppText>
            <TextInput
              value={platformForm.maxPrice}
              onChangeText={(value) => setPlatformForm({ ...platformForm, maxPrice: value })}
              keyboardType="number-pad"
              style={styles.field}
              placeholderTextColor={colors.muted}
            />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <ActionPill
            label={platformForm.maintenance ? 'Bakım açık ✓' : 'Bakım modunu aç'}
            tone="danger"
            onPress={() => setPlatformForm({ ...platformForm, maintenance: true })}
          />
          <ActionPill
            label={platformForm.maintenance ? 'Bakımı kapat' : 'Normal mod ✓'}
            tone="neutral"
            onPress={() => setPlatformForm({ ...platformForm, maintenance: false })}
          />
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'commission'}
        title="Komisyon oranı planla"
        description="Oran ileri bir tarihte yürürlüğe girer; geçmiş işlemler etkilenmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Planla"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Oran (%)</AppText>
        <TextInput
          value={commissionForm.ratePercent}
          onChangeText={(value) => setCommissionForm({ ...commissionForm, ratePercent: value })}
          keyboardType="decimal-pad"
          placeholder="örn. 25"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.textSecondary}>Yürürlük</AppText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {[
            ['1', '24 saat sonra'],
            ['7', '7 gün sonra'],
            ['30', '30 gün sonra'],
          ].map(([days, label]) => (
            <ActionPill
              key={days}
              label={label}
              tone={commissionForm.horizonDays === days ? 'accent' : 'neutral'}
              onPress={() => setCommissionForm({ ...commissionForm, horizonDays: days })}
            />
          ))}
        </View>
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'usd'}
        title="Coin değerini ayarla"
        description="1 coin’in USD karşılığı. Kazanç hesaplarında kullanılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>USD / coin</AppText>
        <TextInput
          value={usdForm}
          onChangeText={setUsdForm}
          keyboardType="decimal-pad"
          placeholder="örn. 0.005"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
      </ReasonSheet>

      <ReasonSheet
        visible={editor === 'payout'}
        title="Çekim ayarları"
        description="Ödeme sağlayıcı, kazanç bekleme süresi ve çekim limitleri (sent cinsinden)."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={close}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>Ödeme sağlayıcı</AppText>
        <TextInput
          value={payoutForm.provider}
          onChangeText={(value) => setPayoutForm({ ...payoutForm, provider: value })}
          autoCapitalize="none"
          placeholder="örn. stripe"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <AppText variant="caption" color={colors.textSecondary}>Kazanç bekleme süresi (saat)</AppText>
        <TextInput
          value={payoutForm.holdHours}
          onChangeText={(value) => setPayoutForm({ ...payoutForm, holdHours: value })}
          keyboardType="number-pad"
          placeholder="0–720"
          placeholderTextColor={colors.muted}
          style={styles.field}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Min. çekim (sent)</AppText>
            <TextInput
              value={payoutForm.minMinor}
              onChangeText={(value) => setPayoutForm({ ...payoutForm, minMinor: value })}
              keyboardType="number-pad"
              style={styles.field}
              placeholderTextColor={colors.muted}
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>Maks. çekim (sent)</AppText>
            <TextInput
              value={payoutForm.maxMinor}
              onChangeText={(value) => setPayoutForm({ ...payoutForm, maxMinor: value })}
              keyboardType="number-pad"
              placeholder="Sınırsız"
              placeholderTextColor={colors.muted}
              style={styles.field}
            />
          </View>
        </View>
      </ReasonSheet>
    </AdminPage>
  );
}

function CommissionHistory() {
  const [offset, setOffset] = useState(0);
  const query = useAdminQuery(
    useCallback(() => adminRpc<Paged<CommissionHistoryRow>>('admin_list_commission_history', { p_limit: 10, p_offset: offset }), [offset])
  );

  return (
    <>
      <SectionTitle>Komisyon geçmişi</SectionTitle>
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Komisyon kaydı yok" /> : null}
      {query.data?.rows.map((row) => (
        <SectionCard
          key={row.id}
          title={fmtPercentBps(row.rate_bps)}
          subtitle={`${fmtDateTime(row.effective_from)} · ${row.created_by_username ? `@${row.created_by_username}` : 'Sistem'}`}
        >
          {row.reason ? <AppText variant="small" color={colors.textSecondary}>{row.reason}</AppText> : null}
        </SectionCard>
      ))}
      {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
    </>
  );
}
