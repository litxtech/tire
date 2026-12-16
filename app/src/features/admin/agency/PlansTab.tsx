import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '../AdminContext';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime, fmtNumber, fmtPercentBps } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Pager,
  Sheet,
  StatusBadge,
} from '../ui';
import { CALC_METHOD, PLAN_STATUS, PLAN_TYPE, REVENUE_BASIS, statusMeta } from './labels';
import { Field, RowCard, TextBox, money } from './common';
import type { CommissionPlan, Paged } from './types';

const LIMIT = 20;

function planRate(plan: CommissionPlan): string {
  const rate =
    plan.calculation_method === 'fixed_amount'
      ? money(plan.fixed_amount_minor, plan.currency_code)
      : fmtPercentBps(plan.commission_rate_bps);
  return plan.calculation_method === 'hybrid' && plan.fixed_amount_minor !== null
    ? `${rate} + ${money(plan.fixed_amount_minor, plan.currency_code)}`
    : rate;
}

export function PlansTab() {
  const { has } = useAdmin();
  const canManage = has('agencies.plans.manage');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [editor, setEditor] = useState<{ open: boolean; plan: CommissionPlan | null }>({ open: false, plan: null });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<Paged<CommissionPlan>>('admin_commission_plans', {
        p_type: type || null,
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [type, status, offset]
  );
  const query = useAdminQuery(load);

  const typeOptions = useMemo(
    () => [
      { value: '', label: 'Tüm türler' },
      ...Object.entries(PLAN_TYPE).map(([value, label]) => ({ value, label })),
    ],
    []
  );
  const statusOptions = useMemo(
    () => [
      { value: '', label: 'Tüm durumlar' },
      ...Object.entries(PLAN_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
    ],
    []
  );

  const setPlanStatus = async (plan: CommissionPlan, action: 'approve' | 'activate' | 'archive' | 'revert') => {
    setBusyId(plan.id);
    setError(null);
    try {
      await adminRpc('admin_set_plan_status', { p_id: plan.id, p_action: action });
      query.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  const setDefaultPlan = async (plan: CommissionPlan) => {
    setBusyId(plan.id);
    setError(null);
    try {
      await adminRpc('admin_set_default_commission_plan', { p_id: plan.id });
      query.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      <ChipBar
        options={typeOptions}
        value={type}
        style={{ flexGrow: 0 }}
        onChange={(value) => {
          setType(value);
          setOffset(0);
        }}
      />
      <ChipBar
        options={statusOptions}
        value={status}
        style={{ flexGrow: 0 }}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      {canManage ? (
        <View style={{ flexDirection: 'row' }}>
          <Button label="Yeni plan" variant="secondary" onPress={() => setEditor({ open: true, plan: null })} />
        </View>
      ) : null}
      {error ? <ErrorBlock message={error} onRetry={() => setError(null)} /> : null}
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.rows.length === 0 ? (
        <EmptyBlock title="Plan yok" hint="Yeni bir komisyon planı oluşturun." />
      ) : null}
      {query.data?.rows.map((plan) => {
        const meta = statusMeta(PLAN_STATUS, plan.status);
        return (
          <RowCard
            key={plan.id}
            title={plan.name}
            subtitle={`${PLAN_TYPE[plan.plan_type] ?? plan.plan_type} · ${
              CALC_METHOD[plan.calculation_method] ?? plan.calculation_method
            } · ${planRate(plan)} · ${plan.currency_code} · ${plan.country_code || 'Global'}`}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                {plan.is_default ? <StatusBadge label="Varsayılan" tone="accent" /> : null}
                <StatusBadge label={meta.label} tone={meta.tone} />
              </View>
            }
            footer={
              <View style={{ gap: spacing.xs }}>
                <AppText variant="small" color={colors.muted}>
                  v{plan.version} · {fmtNumber(plan.agencies_using ?? 0)} ajans · Yürürlük{' '}
                  {fmtDateTime(plan.effective_from)}
                </AppText>
                {canManage ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {plan.status === 'draft' ? (
                      <>
                        <ActionPill
                          label="Düzenle"
                          icon="create-outline"
                          tone="neutral"
                          disabled={busyId !== null}
                          onPress={() => setEditor({ open: true, plan })}
                        />
                        <ActionPill
                          label="Onayla"
                          icon="checkmark-circle"
                          disabled={busyId !== null}
                          onPress={() => void setPlanStatus(plan, 'approve')}
                        />
                      </>
                    ) : null}
                    {plan.status === 'approved' ? (
                      <>
                        <ActionPill
                          label="Aktifleştir"
                          icon="flash-outline"
                          disabled={busyId !== null}
                          onPress={() => void setPlanStatus(plan, 'activate')}
                        />
                        <ActionPill
                          label="Taslağa al"
                          icon="arrow-undo-outline"
                          tone="neutral"
                          disabled={busyId !== null}
                          onPress={() => void setPlanStatus(plan, 'revert')}
                        />
                      </>
                    ) : null}
                    {plan.status === 'active' ? (
                      <ActionPill
                        label="Arşivle"
                        icon="archive-outline"
                        tone="neutral"
                        disabled={busyId !== null}
                        onPress={() => void setPlanStatus(plan, 'archive')}
                      />
                    ) : null}
                    {!plan.is_default &&
                    ['approved', 'active'].includes(plan.status) &&
                    (plan.plan_type === 'acquisition' || plan.plan_type === 'creator_revenue') ? (
                      <ActionPill
                        label="Varsayılan yap"
                        icon="star-outline"
                        tone="accent"
                        disabled={busyId !== null}
                        onPress={() => void setDefaultPlan(plan)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            }
          />
        );
      })}
      {query.data ? (
        <Pager total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
      ) : null}
      {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {editor.open ? (
        <PlanSheet
          plan={editor.plan}
          onClose={() => setEditor({ open: false, plan: null })}
          onSaved={query.reload}
        />
      ) : null}
    </ScrollView>
  );
}

interface PlanForm {
  name: string;
  plan_type: string;
  country_code: string;
  currency_code: string;
  calculation_method: string;
  commission_rate_bps: string;
  fixed_amount_minor: string;
  minimum_threshold_minor: string;
  maximum_amount_minor: string;
  revenue_basis: string;
  qualification_events: string;
  tiers: string;
  effective_from: string;
  effective_until: string;
}

function initialForm(plan: CommissionPlan | null): PlanForm {
  if (!plan) {
    return {
      name: '',
      plan_type: 'acquisition',
      country_code: '',
      currency_code: 'USD',
      calculation_method: 'percentage',
      commission_rate_bps: '2000',
      fixed_amount_minor: '',
      minimum_threshold_minor: '0',
      maximum_amount_minor: '',
      revenue_basis: 'net_after_platform',
      qualification_events: 'first_purchase',
      tiers: '',
      effective_from: '',
      effective_until: '',
    };
  }
  return {
    name: plan.name,
    plan_type: plan.plan_type,
    country_code: plan.country_code ?? '',
    currency_code: plan.currency_code,
    calculation_method: plan.calculation_method,
    commission_rate_bps: plan.commission_rate_bps === null ? '' : String(plan.commission_rate_bps),
    fixed_amount_minor: plan.fixed_amount_minor === null ? '' : String(plan.fixed_amount_minor),
    minimum_threshold_minor:
      plan.minimum_threshold_minor === null ? '' : String(plan.minimum_threshold_minor),
    maximum_amount_minor: plan.maximum_amount_minor === null ? '' : String(plan.maximum_amount_minor),
    revenue_basis: plan.revenue_basis,
    qualification_events: (plan.qualification_events ?? []).join(','),
    tiers: plan.tiers ? JSON.stringify(plan.tiers, null, 2) : '',
    effective_from: plan.effective_from ? plan.effective_from.slice(0, 10) : '',
    effective_until: plan.effective_until ? plan.effective_until.slice(0, 10) : '',
  };
}

function PlanSheet({
  plan,
  onClose,
  onSaved,
}: {
  plan: CommissionPlan | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<PlanForm>(() => initialForm(plan));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof PlanForm>(key: K, value: PlanForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const toIso = (value: string): string | null => {
    if (!value.trim()) return null;
    const date = new Date(`${value.trim()}T00:00:00`);
    if (Number.isNaN(date.getTime())) throw new Error('invalid_date');
    return date.toISOString();
  };

  const save = async () => {
    if (!form.name.trim()) {
      setError('Plan adı zorunludur.');
      return;
    }
    let tiers: unknown = null;
    if (form.tiers.trim()) {
      try {
        tiers = JSON.parse(form.tiers);
      } catch {
        setError('Kademe tanımı geçerli JSON olmalıdır (örn. [{"min":0,"rate_bps":1000}]).');
        return;
      }
    }
    let from: string | null = null;
    let until: string | null = null;
    try {
      from = toIso(form.effective_from);
      until = toIso(form.effective_until);
    } catch {
      setError('Yürürlük tarihi YYYY-AA-GG biçiminde olmalıdır.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_save_commission_plan', {
        p_id: plan?.id ?? null,
        p_data: {
          name: form.name.trim(),
          plan_type: form.plan_type,
          country_code: form.country_code.trim() || null,
          currency_code: form.currency_code.trim().toUpperCase(),
          calculation_method: form.calculation_method,
          commission_rate_bps: form.commission_rate_bps.trim() || null,
          fixed_amount_minor: form.fixed_amount_minor.trim() || null,
          minimum_threshold_minor: form.minimum_threshold_minor.trim() || '0',
          maximum_amount_minor: form.maximum_amount_minor.trim() || null,
          revenue_basis: form.revenue_basis,
          qualification_events: form.qualification_events
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          tiers,
          effective_from: from,
          effective_until: until,
        },
      });
      onSaved();
      onClose();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      title={plan ? 'Komisyon planını düzenle' : 'Yeni komisyon planı'}
      subtitle="Taslak olarak kaydedilir; yürürlüğe girmesi için onaylanmalıdır."
      onClose={onClose}
    >
      <Field label="Plan adı">
        <TextBox value={form.name} onChangeText={(value) => set('name', value)} autoCapitalize="sentences" />
      </Field>
      <Field label="Plan türü">
        <ChipBar
          options={Object.entries(PLAN_TYPE).map(([value, label]) => ({ value, label }))}
          value={form.plan_type}
          onChange={(value) => set('plan_type', value)}
        />
      </Field>
      <Field label="Hesaplama yöntemi">
        <ChipBar
          options={Object.entries(CALC_METHOD).map(([value, label]) => ({ value, label }))}
          value={form.calculation_method}
          onChange={(value) => set('calculation_method', value)}
        />
      </Field>
      <Field label="Gelir esası">
        <ChipBar
          options={Object.entries(REVENUE_BASIS).map(([value, label]) => ({ value, label }))}
          value={form.revenue_basis}
          onChange={(value) => set('revenue_basis', value)}
        />
      </Field>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Field label="Para birimi" hint="ISO 4217">
            <TextBox
              value={form.currency_code}
              onChangeText={(value) => set('currency_code', value.toUpperCase())}
              maxLength={3}
              autoCapitalize="characters"
            />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Ülke" hint="Boş = tüm ülkeler">
            <TextBox
              value={form.country_code}
              onChangeText={(value) => set('country_code', value.toUpperCase())}
              maxLength={2}
              autoCapitalize="characters"
            />
          </Field>
        </View>
      </View>
      <Field label="Yüzde (bps)" hint="2000 = %20. Yüzde ve hibrit için zorunlu.">
        <TextBox
          value={form.commission_rate_bps}
          onChangeText={(value) => set('commission_rate_bps', value)}
          keyboardType="number-pad"
        />
      </Field>
      <Field label="Sabit tutar (minor)" hint="Cent/kuruş. Sabit ve hibrit için zorunlu.">
        <TextBox
          value={form.fixed_amount_minor}
          onChangeText={(value) => set('fixed_amount_minor', value)}
          keyboardType="number-pad"
        />
      </Field>
      <Field label="Minimum eşik (minor)">
        <TextBox
          value={form.minimum_threshold_minor}
          onChangeText={(value) => set('minimum_threshold_minor', value)}
          keyboardType="number-pad"
        />
      </Field>
      <Field label="Maksimum tutar (minor)" hint="Boş = sınırsız">
        <TextBox
          value={form.maximum_amount_minor}
          onChangeText={(value) => set('maximum_amount_minor', value)}
          keyboardType="number-pad"
        />
      </Field>
      <Field label="Niteliğe ulaşma olayları" hint="Virgülle ayırın, örn. first_purchase,verification">
        <TextBox
          value={form.qualification_events}
          onChangeText={(value) => set('qualification_events', value)}
        />
      </Field>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Field label="Yürürlük başlangıcı" hint="Boşsa hemen (YYYY-AA-GG)">
            <TextBox
              value={form.effective_from}
              onChangeText={(value) => set('effective_from', value)}
              placeholder="2026-12-31"
            />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Yürürlük bitişi" hint="YYYY-AA-GG">
            <TextBox
              value={form.effective_until}
              onChangeText={(value) => set('effective_until', value)}
              placeholder="2027-12-31"
            />
          </Field>
        </View>
      </View>
      <Field label="Kademeler (JSON)" hint="Yalnızca kademeli yöntemde kullanılır.">
        <TextBox
          value={form.tiers}
          onChangeText={(value) => set('tiers', value)}
          multiline
          placeholder='[{"min":0,"rate_bps":1000}]'
        />
      </Field>
      {error ? (
        <AppText variant="caption" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={onClose} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label="Taslak olarak kaydet"
            loading={busy}
            disabled={busy}
            onPress={() => void save()}
          />
        </View>
      </View>
    </Sheet>
  );
}
