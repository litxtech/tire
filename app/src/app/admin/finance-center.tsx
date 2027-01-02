import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import { logFinanceAction } from '@/features/admin/financeCenter/api';
import { AgenciesTab } from '@/features/admin/financeCenter/AgenciesTab';
import { AuditTab } from '@/features/admin/financeCenter/AuditTab';
import { CallsTab } from '@/features/admin/financeCenter/CallsTab';
import { filterSummaryText, FINANCE_PRESETS, FINANCE_TABS, FINANCE_TIMEZONES, INITIAL_FINANCE_FILTERS, presetRange, safeTz, type FinanceDrillExtra, type FinanceDrillOptions, type FinanceFiltersState, type FinanceSectionKey } from '@/features/admin/financeCenter/filters';
import { FieldInput } from '@/features/admin/financeCenter/common';
import { IncomeTab } from '@/features/admin/financeCenter/IncomeTab';
import { LedgerTab } from '@/features/admin/financeCenter/LedgerTab';
import { LiveTab } from '@/features/admin/financeCenter/LiveTab';
import { OverviewTab } from '@/features/admin/financeCenter/OverviewTab';
import { PaymentsTab } from '@/features/admin/financeCenter/PaymentsTab';
import { PurchasesTab } from '@/features/admin/financeCenter/PurchasesTab';
import { ReportsTab } from '@/features/admin/financeCenter/ReportsTab';
import { SpendingTab } from '@/features/admin/financeCenter/SpendingTab';
import { UsersTab } from '@/features/admin/financeCenter/UsersTab';
import { adminRole } from '@/features/admin/labels';
import { AdminHeader, AdminPage, ActionPill, ChipBar, InfoBanner, SectionCard, Sheet, TabsBar } from '@/features/admin/ui';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PLATFORMS = [
  { value: '', label: 'Tüm platformlar' },
  { value: 'ios', label: 'iOS' },
  { value: 'android', label: 'Android' },
  { value: 'web', label: 'Web' },
];

export default function AdminFinanceCenterScreen() {
  const { me, has, isSuper } = useAdmin();
  const params = useLocalSearchParams<{ section?: string; payment_id?: string; preset?: string }>();
  const sectionParam = Array.isArray(params.section) ? params.section[0] : params.section;
  const paymentParam = Array.isArray(params.payment_id) ? params.payment_id[0] : params.payment_id;
  const presetParam = Array.isArray(params.preset) ? params.preset[0] : params.preset;
  const [rawTab, setTab] = useState<FinanceSectionKey>(() => {
    const found = FINANCE_TABS.find((item) => item.key === sectionParam);
    return found ? found.key : 'overview';
  });
  // Sekme bazlı yasak: Admin Yetkileri ekranından kapatılan bölümler ne
  // şeritte görünür ne de içerik olarak çizilir (derin bağlantı dahil).
  const canTab = useAdminTabGate('finance_center');
  const visibleTabs = useMemo(() => FINANCE_TABS.filter((item) => canTab(item.key)), [canTab]);
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab) as FinanceSectionKey;
  const [state, setState] = useState<FinanceFiltersState>(() => {
    let next: FinanceFiltersState = { ...INITIAL_FINANCE_FILTERS };
    if (presetParam && FINANCE_PRESETS.some((preset) => preset.id === presetParam)) {
      const range = presetRange(presetParam, safeTz(next.timezone));
      next = { ...next, preset: presetParam, from: range.from, to: range.to };
      if (presetParam === 'today') next = { ...next, status: 'paid' };
    }
    if (paymentParam) next = { ...next, txnId: paymentParam };
    return next;
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<FinanceFiltersState>(INITIAL_FINANCE_FILTERS);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [drillExtra, setDrillExtra] = useState<FinanceDrillExtra>({ nonce: 0 });

  const canView = isSuper || has('finance.center.view');
  const canExport = isSuper || has('finance.center.export');
  const adminName = me?.display_name || me?.username || 'Admin';

  useEffect(() => {
    if (!canView) return;
    logFinanceAction('view_finance_center', 'finance_center', null, { section: 'finance-center', source: 'mobile' });
  }, [canView]);

  useEffect(() => {
    if (!canView) return;
    logFinanceAction('view_section', 'finance_center', null, { section: tab, source: 'mobile' });
  }, [canView, tab]);

  const update = useCallback((patch: Partial<FinanceFiltersState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      if (patch.preset !== undefined && patch.preset !== 'custom') {
        const range = presetRange(next.preset, safeTz(next.timezone));
        next.from = range.from;
        next.to = range.to;
      } else if (patch.timezone !== undefined && next.preset !== 'custom') {
        const range = presetRange(next.preset, safeTz(next.timezone));
        next.from = range.from;
        next.to = range.to;
      }
      return next;
    });
  }, []);

  const openFilters = () => {
    setDraft(state);
    setFilterError(null);
    setFilterOpen(true);
  };

  const applyDraft = () => {
    const tz = safeTz(draft.timezone.trim() || 'Europe/Istanbul');
    const from = draft.from.trim();
    const to = draft.to.trim();
    if (!ISO_DATE.test(from) || !ISO_DATE.test(to)) {
      setFilterError('Tarihler YYYY-AA-GG biçiminde olmalıdır (ör. 2026-12-01).');
      return;
    }
    if (from > to) {
      setFilterError('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
      return;
    }
    const hf = draft.hourFrom.trim();
    const ht = draft.hourTo.trim();
    if (hf !== '' && (!/^\d{1,2}$/.test(hf) || Number(hf) > 23)) {
      setFilterError('Başlangıç saati 0–23 arasında olmalıdır.');
      return;
    }
    if (ht !== '' && (!/^\d{1,2}$/.test(ht) || Number(ht) > 23)) {
      setFilterError('Bitiş saati 0–23 arasında olmalıdır.');
      return;
    }
    if (hf !== '' && ht !== '' && Number(hf) > Number(ht)) {
      setFilterError('Başlangıç saati bitiş saatinden sonra olamaz.');
      return;
    }
    let preset = draft.preset;
    if (preset !== 'custom') {
      const range = presetRange(preset, tz);
      if (range.from !== from || range.to !== to) preset = 'custom';
    }
    setState({ ...draft, timezone: tz, preset, from, to, hourFrom: hf, hourTo: ht });
    setFilterError(null);
    setFilterOpen(false);
  };

  const navigateFromOverview = useCallback((nextTab: FinanceSectionKey, options?: FinanceDrillOptions) => {
    const patch: Partial<FinanceFiltersState> = {
      status: options?.status ?? '',
      txnType: options?.txnType ?? '',
    };
    if (options?.preset) patch.preset = options.preset;
    if (options?.userId !== undefined) patch.userId = options.userId;
    if (options?.country !== undefined) patch.country = options.country;
    if (options?.platform !== undefined) patch.platform = options.platform;
    if (options?.agencyId !== undefined) patch.agencyId = options.agencyId;
    if (options?.search !== undefined) patch.search = options.search;
    update(patch);
    setDrillExtra({
      nonce: Date.now(),
      sort: options?.sort,
      group: options?.group,
      subTab: options?.subTab,
      withdrawalStatus: options?.withdrawalStatus,
    });
    setTab(nextTab);
  }, [update]);

  const resetAll = () => {
    const fresh: FinanceFiltersState = { ...INITIAL_FINANCE_FILTERS, ...presetRange(INITIAL_FINANCE_FILTERS.preset, INITIAL_FINANCE_FILTERS.timezone) };
    setDraft(fresh);
    setFilterError(null);
  };

  const draftPresetChange = (preset: string) => {
    setDraft((prev) => {
      if (preset === 'custom' || !preset) return { ...prev, preset: 'custom' };
      const range = presetRange(preset, safeTz(prev.timezone));
      return { ...prev, preset, from: range.from, to: range.to };
    });
  };

  const draftTzChange = (timezone: string) => {
    setDraft((prev) => {
      if (prev.preset === 'custom') return { ...prev, timezone };
      const range = presetRange(prev.preset, safeTz(timezone));
      return { ...prev, timezone, from: range.from, to: range.to };
    });
  };

  const patchDraft = (patch: Partial<FinanceFiltersState>) => setDraft((prev) => ({ ...prev, ...patch }));

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Finansal Kontrol Merkezi" subtitle="Yetkili erişim gerekli" />
        <InfoBanner tone="danger">
          Bu ekran yalnızca yetkili finansal rollere açıktır. Erişim için finance.center.view yetkisi gerekir; destek ve standart roller finansal raporları göremez.
        </InfoBanner>
      </AdminPage>
    );
  }

  const activeTab = FINANCE_TABS.find((t) => t.key === tab) ?? FINANCE_TABS[0];
  const role = adminRole(me?.role);
  const customLabel = state.preset === 'custom' ? 'Özel aralık' : FINANCE_PRESETS.find((p) => p.id === state.preset)?.label ?? state.preset;

  return (
    <AdminPage>
      <AdminHeader
        title="Finansal Kontrol Merkezi"
        subtitle={`${adminName} · ${role.label} · ${canExport ? 'Dışa aktarma açık' : 'Salt görüntüleme'}`}
        right={<ActionPill label="Filtreler" icon="options-outline" tone="neutral" onPress={openFilters} />}
      />
      <TabsBar
        tabs={visibleTabs}
        value={tab}
        onChange={(key) => {
          setDrillExtra({ nonce: Date.now() });
          setTab(key as FinanceSectionKey);
        }}
      />
      <ChipBar
        options={FINANCE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        value={state.preset === 'custom' ? '' : state.preset}
        onChange={(value) => update({ preset: value })}
      />
      <View style={{ marginTop: spacing.sm, marginBottom: spacing.xs, gap: 2 }}>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
          {customLabel} · {state.from} – {state.to} · {state.timezone}
          {state.hourFrom || state.hourTo ? ` · Saat: ${state.hourFrom || '00'}–${state.hourTo || '23'}` : ''}
        </AppText>
        <AppText variant="small" color={colors.muted} numberOfLines={2}>
          {filterSummaryText(state)}
        </AppText>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ marginBottom: spacing.md }}>
          <AppText variant="heading">{activeTab.label.replace(/^\d+\s*/, '')}</AppText>
        </View>
        {tab === 'overview' ? (
          <OverviewTab
            state={state}
            update={update}
            adminName={adminName}
            onNavigate={navigateFromOverview}
          />
        ) : null}
        {tab === 'live' ? <LiveTab state={state} update={update} adminName={adminName} /> : null}
        {tab === 'income' ? <IncomeTab state={state} update={update} adminName={adminName} /> : null}
        {tab === 'users' ? <UsersTab key={`users-${drillExtra.nonce}`} state={state} update={update} adminName={adminName} drillExtra={drillExtra} /> : null}
        {tab === 'calls' ? <CallsTab state={state} update={update} adminName={adminName} /> : null}
        {tab === 'purchases' ? <PurchasesTab state={state} update={update} adminName={adminName} /> : null}
        {tab === 'spending' ? <SpendingTab state={state} update={update} adminName={adminName} /> : null}
        {tab === 'agencies' ? <AgenciesTab state={state} update={update} adminName={adminName} /> : null}
        {tab === 'payments' ? <PaymentsTab key={`payments-${drillExtra.nonce}`} state={state} update={update} adminName={adminName} drillExtra={drillExtra} /> : null}
        {tab === 'ledger' ? <LedgerTab key={`ledger-${drillExtra.nonce}`} state={state} update={update} adminName={adminName} drillExtra={drillExtra} /> : null}
        {tab === 'reports' ? <ReportsTab state={state} update={update} adminName={adminName} canExport={canExport} /> : null}
        {tab === 'audit' ? <AuditTab state={state} update={update} adminName={adminName} /> : null}
      </ScrollView>

      <Sheet
        visible={filterOpen}
        title="Finansal filtreler"
        subtitle="Tarih aralığı, saat dilimi, saat filtresi ve ortak filtreler tüm bölümlere uygulanır."
        onClose={() => setFilterOpen(false)}
        footer={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Temizle" variant="secondary" onPress={resetAll} style={{ flex: 1 }} />
            <Button label="Uygula" variant="primary" onPress={applyDraft} style={{ flex: 1 }} />
          </View>
        }
      >
        <SectionCard title="Hazır aralıklar">
          <ChipBar
            options={[...FINANCE_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Özel' }]}
            value={draft.preset === 'custom' ? 'custom' : draft.preset}
            onChange={draftPresetChange}
          />
        </SectionCard>
        <SectionCard title="Tarih aralığı (YYYY-AA-GG)">
          <FieldInput label="Başlangıç" value={draft.from} onChangeText={(v) => patchDraft({ from: v, preset: 'custom' })} placeholder="2026-11-01" />
          <FieldInput label="Bitiş" value={draft.to} onChangeText={(v) => patchDraft({ to: v, preset: 'custom' })} placeholder="2026-11-30" />
        </SectionCard>
        <SectionCard title="Saat dilimi">
          <ChipBar
            options={FINANCE_TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
            value={draft.timezone}
            onChange={draftTzChange}
          />
        </SectionCard>
        <SectionCard title="Saat filtresi (0–23)">
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <FieldInput label="Başlangıç saati" value={draft.hourFrom} onChangeText={(v) => patchDraft({ hourFrom: v })} placeholder="00" keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldInput label="Bitiş saati" value={draft.hourTo} onChangeText={(v) => patchDraft({ hourTo: v })} placeholder="23" keyboardType="numeric" />
            </View>
          </View>
        </SectionCard>
        <SectionCard title="Ortak filtreler">
          <FieldInput label="Arama" value={draft.search} onChangeText={(v) => patchDraft({ search: v })} placeholder="kullanıcı, açıklama, referans…" />
          <FieldInput label="Kullanıcı ID (UUID)" value={draft.userId} onChangeText={(v) => patchDraft({ userId: v })} placeholder="uuid" />
          <FieldInput label="İşlem / ödeme ID" value={draft.txnId} onChangeText={(v) => patchDraft({ txnId: v })} placeholder="uuid" />
          <FieldInput label="Görüşme ID" value={draft.callId} onChangeText={(v) => patchDraft({ callId: v })} placeholder="uuid" />
          <FieldInput label="İşlem türü (ön ek)" value={draft.txnType} onChangeText={(v) => patchDraft({ txnType: v })} placeholder="ör. coin_" />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <FieldInput label="Para birimi" value={draft.currency} onChangeText={(v) => patchDraft({ currency: v })} placeholder="USD" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldInput label="Ülke kodu" value={draft.country} onChangeText={(v) => patchDraft({ country: v })} placeholder="TR" />
            </View>
          </View>
          <AppText variant="small" color={colors.textSecondary}>Platform</AppText>
          <ChipBar
            options={PLATFORMS}
            value={draft.platform}
            onChange={(v) => patchDraft({ platform: v })}
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <FieldInput label="Sağlayıcı" value={draft.provider} onChangeText={(v) => patchDraft({ provider: v })} placeholder="apple / google / stripe" />
            </View>
            <View style={{ flex: 1 }}>
              <FieldInput label="Durum" value={draft.status} onChangeText={(v) => patchDraft({ status: v })} placeholder="paid / refunded" />
            </View>
          </View>
          <FieldInput label="Ajans ID (UUID)" value={draft.agencyId} onChangeText={(v) => patchDraft({ agencyId: v })} placeholder="uuid" />
          {filterError ? <InfoBanner tone="danger">{filterError}</InfoBanner> : null}
        </SectionCard>
      </Sheet>
    </AdminPage>
  );
}
