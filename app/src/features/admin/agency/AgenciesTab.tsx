import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '../AdminContext';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime, fmtNumber } from '../format';
import { useAdminQuery, useDebouncedValue } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
} from '../ui';
import {
  AGENCY_ROLE,
  AGENCY_STATUS,
  CALC_METHOD,
  LEDGER_STATUS,
  MEMBER_STATUS,
  PAYOUT_STATUS,
  VERIFICATION,
  statusMeta,
} from './labels';
import { ActionSheet, Field, RowCard, TextBox, money } from './common';
import type { AgencyDetail, AgencyRow, CommissionPlan, Paged } from './types';

const LIMIT = 20;

export function AgenciesTab({
  onChanged,
  initialAgencyId,
}: {
  onChanged: () => void;
  initialAgencyId?: string | null;
}) {
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  // Bildirimden ajans kimliğiyle gelindiyse detay sayfası kendiliğinden açılır.
  const [openId, setOpenId] = useState<string | null>(initialAgencyId ?? null);
  const debounced = useDebouncedValue(search);

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: 'Tüm durumlar' },
      ...Object.entries(AGENCY_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
    ],
    []
  );

  const load = useCallback(
    () =>
      adminRpc<Paged<AgencyRow>>('admin_agencies', {
        p_status: status,
        p_search: debounced.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debounced, offset]
  );
  const query = useAdminQuery(load);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
      <SearchField
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setOffset(0);
        }}
        placeholder="Ad, slug veya unvan ara…"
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
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data && query.data.rows.length === 0 ? (
        <EmptyBlock title="Ajans yok" hint="Bu filtrelerle eşleşen ajans bulunmuyor." />
      ) : null}
      {query.data?.rows.map((row) => {
        const statusMetaValue = statusMeta(AGENCY_STATUS, row.status);
        const verification = statusMeta(VERIFICATION, row.verification_status);
        return (
          <RowCard
            key={row.id}
            title={row.name}
            subtitle={`/${row.slug} · @${row.owner_username} · ${row.country_code}`}
            leading={<Avatar uri={row.logo_url} name={row.name} size={44} />}
            right={<StatusBadge label={statusMetaValue.label} tone={statusMetaValue.tone} />}
            footer={
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
                <StatusBadge label={verification.label} tone={verification.tone} />
                <AppText variant="small" color={colors.textSecondary}>
                  Ekip {fmtNumber(row.members)} · Üretici {fmtNumber(row.creators)} · Atıf{' '}
                  {fmtNumber(row.referrals)}
                </AppText>
                <ActionPill label="Detay" icon="open-outline" onPress={() => setOpenId(row.id)} />
              </View>
            }
          />
        );
      })}
      {query.data ? (
        <Pager total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
      ) : null}
      {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {openId ? (
        <AgencySheet
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            query.reload();
            onChanged();
          }}
        />
      ) : null}
    </ScrollView>
  );
}

function AgencySheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { has } = useAdmin();
  const canManage = has('agencies.manage');

  const load = useCallback(() => adminRpc<AgencyDetail>('admin_agency_detail', { p_agency_id: id }), [id]);
  const query = useAdminQuery(load);
  const plansLoad = useCallback(
    () => adminRpc<Paged<CommissionPlan>>('admin_commission_plans', { p_limit: 100, p_offset: 0 }),
    []
  );
  const plansQuery = useAdminQuery(plansLoad);

  const [status, setStatus] = useState('');
  const [verification, setVerification] = useState('');
  const [level, setLevel] = useState('');
  const [planChoice, setPlanChoice] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Üye çıkarma onayı: seçili üye + gerekçe. Onay açıkken ajans sayfası gizlenir
  // (iki modal üst üste binmesin; SuccessionTab ile aynı desen).
  const [removeTarget, setRemoveTarget] = useState<AgencyDetail['members'][number] | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const eligiblePlans = useMemo(
    () =>
      (plansQuery.data?.rows ?? []).filter(
        (plan) =>
          ['acquisition', 'representative'].includes(plan.plan_type) &&
          ['approved', 'active'].includes(plan.status)
      ),
    [plansQuery.data]
  );

  const data = query.data;
  const agency = data?.agency;
  const wallets = data?.wallets ?? [];

  const save = async () => {
    if (!agency) return;
    if (!status && !verification && !level && planChoice === '') {
      setError('Değiştirmek için en az bir alan seçin.');
      return;
    }
    if (status === 'suspended' && reason.trim().length < 3) {
      setError('Askıya almak için gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setBusy(true);
    setError(null);
    const patch: Record<string, unknown> = {};
    if (status) patch.status = status;
    if (verification) patch.verification_status = verification;
    if (level) patch.agency_level = Number(level);
    if (planChoice !== '') patch.commission_plan_id = planChoice === 'none' ? null : planChoice;
    if (reason.trim()) patch.reason = reason.trim();
    try {
      await adminRpc('admin_update_agency', { p_agency_id: id, p_patch: patch });
      setNotice('Ajans güncellendi.');
      setStatus('');
      setVerification('');
      setLevel('');
      setPlanChoice('');
      setReason('');
      query.reload();
      onChanged();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const beginRemove = (member: AgencyDetail['members'][number]) => {
    setRemoveTarget(member);
    setRemoveReason('');
    setRemoveError(null);
  };

  const cancelRemove = () => {
    if (removeBusy) return;
    setRemoveTarget(null);
    setRemoveReason('');
    setRemoveError(null);
  };

  const confirmRemove = async () => {
    if (!removeTarget || removeBusy) return;
    if (removeReason.trim().length < 3) {
      setRemoveError('Üyeyi çıkarmak için gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      await adminRpc('admin_agency_remove_member', {
        p_agency_id: id,
        p_user_id: removeTarget.user_id,
        p_reason: removeReason.trim(),
      });
      setNotice(`@${removeTarget.username} ajandan çıkarıldı.`);
      setRemoveTarget(null);
      setRemoveReason('');
      query.reload();
      onChanged();
    } catch (caught) {
      setRemoveError(adminErrorMessage(caught));
    } finally {
      setRemoveBusy(false);
    }
  };

  return (
    <>
      <Sheet
        visible={removeTarget === null}
        title={agency?.name ?? 'Ajans'}
        subtitle={agency ? `/${agency.slug} · ${agency.country_code}` : undefined}
        lead={<Avatar uri={agency?.logo_url} name={agency?.name ?? 'Ajans'} size={40} />}
        onClose={onClose}
      >
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {notice ? (
        <View style={{ backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }}>
          <AppText variant="small" color={colors.success}>
            {notice}
          </AppText>
        </View>
      ) : null}
      {data && agency ? (
        <>
          <SectionCard title="Ajans bilgileri">
            <KeyValueList
              rows={[
                { label: 'Durum', value: <StatusBadge {...statusMeta(AGENCY_STATUS, agency.status)} /> },
                {
                  label: 'Doğrulama',
                  value: <StatusBadge {...statusMeta(VERIFICATION, agency.verification_status)} />,
                },
                { label: 'Seviye', value: String(agency.agency_level) },
                { label: 'Ülke', value: agency.country_code },
                { label: 'Faaliyet ülkeleri', value: agency.operating_countries?.join(', ') || '—' },
                { label: 'Sahip ID', value: agency.owner_user_id },
                { label: 'Ticari unvan', value: agency.legal_name || '—' },
                {
                  label: 'İletişim',
                  value: [agency.contact_email, agency.contact_phone].filter(Boolean).join(' · ') || '—',
                },
                { label: 'Web sitesi', value: agency.website_url || '—' },
                {
                  label: 'Komisyon planı',
                  value: agency.commission_plan?.name ?? "Atanmamış — varsayılan plan uygulanır",
                },
                { label: 'Kuruluş', value: fmtDateTime(agency.created_at) },
                { label: 'Onay', value: fmtDateTime(agency.approved_at) },
              ]}
            />
          </SectionCard>

          <SectionCard title="Cüzdanlar" subtitle="Komisyon defterinden türetilir; doğrudan yazılamaz.">
            {wallets.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Henüz komisyon kaydı bulunmuyor.
              </AppText>
            ) : (
              <KeyValueList
                rows={wallets.map((wallet) => ({
                  label: wallet.currency_code,
                  value: `Kullanılabilir ${money(wallet.available_balance_minor, wallet.currency_code)} · Beklemede ${money(
                    wallet.on_hold_balance_minor,
                    wallet.currency_code
                  )} · Ödenen ${money(wallet.lifetime_paid_minor, wallet.currency_code)}`,
                }))}
              />
            )}
          </SectionCard>

          <SectionCard
            title={`Ekip (${data.members.length})`}
            subtitle={
              canManage
                ? 'Üyeleri avatarlarıyla görürsünüz; sahip dışındaki üyeleri ajandan çıkarabilirsiniz.'
                : 'Üyeler avatarlarıyla listelenir. Çıkarma için agencies.manage yetkisi gerekir.'
            }
          >
            {data.members.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Üye yok.
              </AppText>
            ) : (
              data.members.map((member, index) => {
                const memberStatus = statusMeta(MEMBER_STATUS, member.status);
                const isOwner = member.role === 'owner';
                return (
                  <View
                    key={member.member_id}
                    style={[
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingVertical: spacing.sm,
                      },
                      index === 0
                        ? null
                        : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}
                  >
                    <Avatar
                      uri={member.avatar_url}
                      name={member.username}
                      userId={member.user_id}
                      size={42}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="heading" numberOfLines={1}>
                        @{member.username}
                      </AppText>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                        {AGENCY_ROLE[member.role] ?? member.role}
                        {member.joined_at ? ` · ${fmtDateTime(member.joined_at)}` : ''}
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                        <StatusBadge label={memberStatus.label} tone={memberStatus.tone} />
                      </View>
                    </View>
                    {canManage && !isOwner ? (
                      <ActionPill
                        label="Çıkar"
                        icon="person-remove-outline"
                        tone="danger"
                        onPress={() => beginRemove(member)}
                      />
                    ) : null}
                  </View>
                );
              })
            )}
          </SectionCard>

          <SectionCard title="Son komisyonlar">
            {data.recent_ledger.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Kayıt yok.
              </AppText>
            ) : (
              <KeyValueList
                rows={data.recent_ledger.map((row) => ({
                  label: row.commission_type,
                  value: `${money(row.commission_amount_minor, row.currency_code)} · ${
                    statusMeta(LEDGER_STATUS, row.ledger_status).label
                  } · ${fmtDateTime(row.created_at)}`,
                }))}
              />
            )}
          </SectionCard>

          <SectionCard title="Son ödemeler">
            {data.recent_payouts.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Ödeme yok.
              </AppText>
            ) : (
              <KeyValueList
                rows={data.recent_payouts.map((row) => ({
                  label: money(row.amount_minor, row.currency_code),
                  value: `${statusMeta(PAYOUT_STATUS, row.payout_status).label} · ${fmtDateTime(row.requested_at)}`,
                }))}
              />
            )}
          </SectionCard>

          {canManage ? (
            <SectionCard
              title="Ajansı güncelle"
              subtitle="Yalnızca onaylı/aktif kazanım veya temsilci planı atanabilir."
            >
              <Field label="Durum">
                <ChipBar
                  options={[
                    { value: '', label: 'Değiştirme' },
                    ...Object.entries(AGENCY_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
                  ]}
                  value={status}
                  onChange={setStatus}
                />
              </Field>
              <Field label="Doğrulama">
                <ChipBar
                  options={[
                    { value: '', label: 'Değiştirme' },
                    ...Object.entries(VERIFICATION).map(([value, meta]) => ({ value, label: meta.label })),
                  ]}
                  value={verification}
                  onChange={setVerification}
                />
              </Field>
              <Field label="Seviye (1-10)">
                <TextBox
                  value={level}
                  onChangeText={setLevel}
                  keyboardType="number-pad"
                  placeholder="Örn. 3"
                />
              </Field>
              <Field label="Komisyon planı">
                <ChipBar
                  options={[
                    { value: '', label: 'Değiştirme' },
                    { value: 'none', label: 'Planı kaldır' },
                    ...eligiblePlans.map((plan) => ({
                      value: plan.id,
                      label: `${plan.name} · ${CALC_METHOD[plan.calculation_method] ?? plan.calculation_method}`,
                    })),
                  ]}
                  value={planChoice}
                  onChange={setPlanChoice}
                />
              </Field>
              <Field label="Gerekçe" hint="Askıya alma ve önemli değişikliklerde zorunlu.">
                <TextBox value={reason} onChangeText={setReason} multiline maxLength={500} />
              </Field>
              {error ? (
                <AppText variant="caption" color={colors.danger}>
                  {error}
                </AppText>
              ) : null}
              <Button label="Değişiklikleri kaydet" loading={busy} disabled={busy} onPress={() => void save()} />
            </SectionCard>
          ) : (
            <SectionCard title="Ajansı güncelle">
              <AppText variant="caption" color={colors.textSecondary}>
                Ajans durumunu değiştirmek için agencies.manage yetkisi gerekir.
              </AppText>
            </SectionCard>
          )}
        </>
      ) : null}
      </Sheet>
      <ActionSheet
        visible={removeTarget !== null}
        title={removeTarget ? `Üyeyi çıkar: @${removeTarget.username}` : ''}
        subtitle={agency ? agency.name : undefined}
        description="Üye ajans ekibinden çıkarılır; varsa temsilci kaydı da kapatılır ve ajans grubu odasından otomatik düşürülür. Üyeye ajans bildirimi gider; işlem ajans ve yönetici denetim kaydına yazılır. Ajans sahibi çıkarılamaz."
        confirmLabel="Ajandan çıkar"
        danger
        busy={removeBusy}
        error={removeError}
        reason={removeReason}
        onChangeReason={setRemoveReason}
        onCancel={cancelRemove}
        onConfirm={() => void confirmRemove()}
      >
        {removeTarget ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              backgroundColor: colors.surfaceStrong,
              borderRadius: radius.md,
              padding: spacing.md,
            }}
          >
            <Avatar
              uri={removeTarget.avatar_url}
              name={removeTarget.username}
              userId={removeTarget.user_id}
              size={42}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" numberOfLines={1}>
                @{removeTarget.username}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                {AGENCY_ROLE[removeTarget.role] ?? removeTarget.role} ·{' '}
                {statusMeta(MEMBER_STATUS, removeTarget.status).label}
              </AppText>
            </View>
          </View>
        ) : null}
      </ActionSheet>
    </>
  );
}
