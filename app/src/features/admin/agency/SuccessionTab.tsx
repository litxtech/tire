import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '../AdminContext';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime, fmtNumber } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Sheet,
  StatusBadge,
} from '../ui';
import type { Tone } from '../labels';
import { ActionSheet, RowCard } from './common';

interface SuccessionCaseRow {
  case_id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string | null;
  agency_logo_url: string | null;
  agency_country_code: string | null;
  agency_user_id: string | null;
  agency_status: string;
  former_owner_id: string | null;
  former_owner_username: string | null;
  former_owner_name: string | null;
  opened_at: string;
  status: string;
  candidate_count: number;
  offered_count: number;
  declined_count: number;
  offer_count: number;
  members_count: number;
  creators_count: number;
  selected_user_id: string | null;
  selected_username: string | null;
  selected_name: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  note: string | null;
}

interface SuccessionCaseDetail {
  case_id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string | null;
  agency_logo_url: string | null;
  agency_country_code: string | null;
  agency_status: string;
  agency_created_at: string | null;
  former_owner_id: string | null;
  former_owner_username: string | null;
  opened_at: string;
  status: string;
  selected_user_id: string | null;
  selected_username: string | null;
  resolved_at: string | null;
  note: string | null;
  members_count: number;
  creators_count: number;
}

interface SuccessionOfferRow {
  offer_id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  original_role: string | null;
  status: string;
  responded_at: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  tenure_days: number;
  minutes_30d: number;
  minutes_all: number;
  calls_30d: number;
  coins_spent_30d: number;
  coins_spent_all: number;
  earnings_coins_30d: number;
  earnings_coins_all: number;
  messages_30d: number;
  active_days_30d: number;
  live_minutes_30d: number;
  potential_score: number;
  potential_grade: string | null;
  contribution_coins_30d: number;
}

interface SuccessionMemberRow {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string | null;
  status: string | null;
  is_online: boolean;
}

interface SuccessionDetailResponse {
  case: SuccessionCaseDetail;
  offers: SuccessionOfferRow[];
  members: SuccessionMemberRow[];
}

interface PickTarget {
  caseId: string;
  agencyName: string;
  offer: SuccessionOfferRow;
}

const FILTER_OPTIONS = [
  { value: 'all', label: 'Tümü' },
  { value: 'open', label: 'Açık' },
  { value: 'resolved', label: 'Sonuçlanan' },
];

const OFFER_STATUS: Record<string, { label: string; tone: Tone }> = {
  candidate: { label: 'Talip', tone: 'accent' },
  offered: { label: 'Sahibi teklif iletti', tone: 'warning' },
  declined: { label: 'Reddetti', tone: 'neutral' },
  selected: { label: 'Lider seçildi', tone: 'success' },
  not_selected: { label: 'Seçilmedi', tone: 'neutral' },
};

const ROLE_LABEL: Record<string, string> = {
  owner: 'Sahip',
  admin: 'Yönetici',
  manager: 'Müdür',
  representative: 'Temsilci',
  finance: 'Finans',
  viewer: 'Görüntüleyici',
};

const AGENCY_STATUS_LABEL: Record<string, string> = {
  pending: 'Bekliyor',
  under_review: 'İncelemede',
  active: 'Aktif',
  rejected: 'Reddedildi',
  suspended: 'Askıda',
  terminated: 'Sonlandırıldı',
};

function personName(first: string | null, last: string | null, username: string | null): string {
  const full = `${first ?? ''} ${last ?? ''}`.trim();
  if (full) return full;
  return username ? `@${username}` : 'Silinmiş kullanıcı';
}

function gradeInfo(grade: string | null, score: number): { label: string; tone: Tone } {
  const key = (grade ?? '').toLowerCase();
  if (key === 'good' || key === 'iyi' || key === 'high' || key === 'great') {
    return { label: `İyi · ${fmtNumber(score)}`, tone: 'success' };
  }
  if (key === 'bad' || key === 'kötü' || key === 'kotu' || key === 'low' || key === 'poor') {
    return { label: `Kötü · ${fmtNumber(score)}`, tone: 'danger' };
  }
  return { label: `Normal · ${fmtNumber(score)}`, tone: 'warning' };
}

function caseStatusMeta(status: string, selectedUsername?: string | null): { label: string; tone: Tone } {
  if (status === 'open') return { label: 'Açık', tone: 'accent' };
  if (selectedUsername) return { label: 'Sonuçlandı', tone: 'success' };
  return { label: status === 'resolved' ? 'Sonuçlandı' : status, tone: 'neutral' };
}

function StatBox({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '47%',
        minWidth: 130,
        backgroundColor: colors.surface,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.sm,
        gap: 2,
      }}
    >
      <AppText variant="small" color={colors.textSecondary}>
        {label}
      </AppText>
      <AppText variant="heading">{value}</AppText>
      {hint ? (
        <AppText variant="small" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function SuccessionTab() {
  const { has } = useAdmin();
  const canPick = has('agencies.manage');
  const [filter, setFilter] = useState('all');
  const [detailCaseId, setDetailCaseId] = useState<string | null>(null);
  const [pick, setPick] = useState<PickTarget | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listLoader = useCallback(
    () =>
      adminRpc<{ rows: SuccessionCaseRow[] }>('admin_agency_succession_cases', {
        p_status: filter === 'all' ? null : filter,
      }),
    [filter]
  );
  const query = useAdminQuery(listLoader);

  const detailLoader = useCallback(
    () =>
      detailCaseId
        ? adminRpc<SuccessionDetailResponse>('admin_agency_succession_detail', {
            p_case_id: detailCaseId,
          })
        : Promise.resolve(null),
    [detailCaseId]
  );
  const detail = useAdminQuery(detailLoader, detailCaseId !== null);

  const detailData =
    detail.data && detail.data.case.case_id === detailCaseId ? detail.data : null;

  const rows = useMemo(() => query.data?.rows ?? [], [query.data]);
  const counts = useMemo(() => {
    const open = rows.filter((row) => row.status === 'open').length;
    const pendingCandidates = rows
      .filter((row) => row.status === 'open')
      .reduce((sum, row) => sum + (row.candidate_count ?? 0), 0);
    return { open, pendingCandidates };
  }, [rows]);

  const openDetail = (caseId: string) => {
    setNotice(null);
    setDetailCaseId(caseId);
  };

  const closeDetail = () => {
    if (busy) return;
    setDetailCaseId(null);
    setPick(null);
    setPickError(null);
    setNote('');
  };

  const beginPick = (detailCase: SuccessionCaseDetail, offer: SuccessionOfferRow) => {
    setPick({ caseId: detailCase.case_id, agencyName: detailCase.agency_name, offer });
    setNote('');
    setPickError(null);
  };

  const confirmPick = async () => {
    if (!pick || busy) return;
    setBusy(true);
    setPickError(null);
    try {
      await adminRpc('admin_agency_succession_pick', {
        p_case_id: pick.caseId,
        p_user_id: pick.offer.user_id,
        p_note: note.trim() || null,
      });
      const name = personName(pick.offer.first_name, pick.offer.last_name, pick.offer.username);
      setNotice(`${name}, "${pick.agencyName}" ajansının yeni lideri olarak atandı; ajans kendisine devredildi.`);
      setPick(null);
      setNote('');
      setDetailCaseId(null);
      query.reload();
    } catch (caught) {
      setPickError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const sheetVisible = detailCaseId !== null && pick === null;

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {notice ? (
          <View
            style={{
              backgroundColor: colors.successSoft,
              borderRadius: radius.md,
              padding: spacing.md,
            }}
          >
            <AppText variant="small" color={colors.success}>
              {notice}
            </AppText>
          </View>
        ) : null}

        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.md,
            gap: 4,
          }}
        >
          <AppText variant="body">
            Ajans sahibi hesabını sildiğinde ajans liderliği boşta kalır: eski ekibe “ajansı sen almak ister misin?”
            teklifi giderek aday toplanır. Buradan adayların tüm istatistiklerini inceleyip en uygun kişiyi yeni lider
            olarak atayabilirsiniz.
          </AppText>
          {query.data ? (
            <AppText variant="small" color={colors.textSecondary}>
              Açık devralma vakası: {fmtNumber(counts.open)} · Bekleyen talip: {fmtNumber(counts.pendingCandidates)}
            </AppText>
          ) : null}
        </View>

        <ChipBar options={FILTER_OPTIONS} value={filter} onChange={setFilter} />

        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Devralma vakası yok"
            hint={
              filter === 'all'
                ? 'Şu anda açık veya sonuçlanmış bir ajans devralma vakası bulunmuyor.'
                : 'Bu filtrede gösterilecek vaka bulunmuyor.'
            }
          />
        ) : null}

        {rows.map((row) => {
          const meta = caseStatusMeta(row.status, row.selected_username);
          const owner = row.former_owner_username
            ? `@${row.former_owner_username}`
            : row.former_owner_name ?? '———';
          const lines = [
            `Eski sahip: ${owner} · Açılış: ${fmtDateTime(row.opened_at)}`,
            `Talip ${fmtNumber(row.candidate_count)} · Teklif ${fmtNumber(row.offered_count)} · Reddeden ${fmtNumber(
              row.declined_count
            )} · Ekip ${fmtNumber(row.members_count)} · Üretici ${fmtNumber(row.creators_count)}`,
          ];
          if (row.selected_username) {
            lines.push(
              `Yeni lider: @${row.selected_username}${row.resolved_at ? ` · ${fmtDateTime(row.resolved_at)}` : ''}`
            );
          }
          return (
            <RowCard
              key={row.case_id}
              title={`${row.agency_name}${row.agency_country_code ? ` · ${row.agency_country_code}` : ''}`}
              subtitle={lines.join('\n')}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
              footer={
                row.note ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Not: {row.note}
                  </AppText>
                ) : undefined
              }
              onPress={() => openDetail(row.case_id)}
            />
          );
        })}
        {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      </ScrollView>

      <Sheet
        visible={sheetVisible}
        title={detailData ? detailData.case.agency_name : 'Devralma vakası'}
        subtitle={detailData ? `Açılış: ${fmtDateTime(detailData.case.opened_at)}` : undefined}
        onClose={closeDetail}
        scroll
        lead={
          detailData ? (
            <Avatar uri={detailData.case.agency_logo_url} name={detailData.case.agency_name} size={40} />
          ) : undefined
        }
      >
        <View style={{ gap: spacing.md }}>
          {detail.loading && !detailData ? <LoadingBlock /> : null}
          {detail.error && !detailData ? (
            <ErrorBlock message={detail.error} onRetry={detail.reload} />
          ) : null}

          {detailData ? (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <StatusBadge
                  label={detailData.case.status === 'open' ? 'Açık vaka' : 'Sonuçlandı'}
                  tone={detailData.case.status === 'open' ? 'accent' : 'success'}
                />
                <StatusBadge
                  label={`Ajans: ${
                    AGENCY_STATUS_LABEL[detailData.case.agency_status] ?? detailData.case.agency_status
                  }`}
                  tone={detailData.case.agency_status === 'active' ? 'success' : 'warning'}
                />
                {detailData.case.agency_country_code ? (
                  <StatusBadge label={detailData.case.agency_country_code} tone="neutral" />
                ) : null}
              </View>

              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.md,
                  gap: 4,
                }}
              >
                <AppText variant="small" color={colors.textSecondary}>
                  Eski sahip:{' '}
                  {detailData.case.former_owner_username
                    ? `@${detailData.case.former_owner_username}`
                    : '———'}
                </AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  Ekip: {fmtNumber(detailData.case.members_count)} üye ·{' '}
                  {fmtNumber(detailData.case.creators_count)} üretici · Ajans kuruluşu:{' '}
                  {fmtDateTime(detailData.case.agency_created_at)}
                </AppText>
                {detailData.case.selected_username ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Yeni lider: @{detailData.case.selected_username}
                    {detailData.case.resolved_at ? ` · ${fmtDateTime(detailData.case.resolved_at)}` : ''}
                  </AppText>
                ) : null}
                {detailData.case.note ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Not: {detailData.case.note}
                  </AppText>
                ) : null}
              </View>

              <AppText variant="heading">
                Talipler ({fmtNumber(detailData.offers.length)})
              </AppText>
              {detailData.case.status === 'open' ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Her talibin son 30 gün ve tüm zamanlara ait görüşme dakikası, harcadığı coin, kazandığı ödül,
                  aktif gün ve potansiyel göstergesi aşağıda listelenir. En çok katkı sunan kişiyi seçmeniz önerilir.
                </AppText>
              ) : null}

              {detailData.offers.length === 0 ? (
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: radius.md,
                    padding: spacing.md,
                  }}
                >
                  <AppText variant="small" color={colors.textSecondary}>
                    Bu vakada henüz talip bulunmuyor. Ekip üyelerine teklif gidiyor; kabul edenler burada listelenecek.
                  </AppText>
                </View>
              ) : null}

              {detailData.offers.map((offer) => {
                const name = personName(offer.first_name, offer.last_name, offer.username);
                const meta = OFFER_STATUS[offer.status] ?? { label: offer.status, tone: 'neutral' as Tone };
                const grade = gradeInfo(offer.potential_grade, offer.potential_score);
                return (
                  <View
                    key={offer.offer_id}
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: spacing.md,
                      gap: spacing.sm,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Avatar uri={offer.avatar_url} name={name} userId={offer.user_id} size={42} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="heading" numberOfLines={1}>
                          {name}
                        </AppText>
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {offer.username ? `@${offer.username}` : '—'}
                          {offer.country_code ? ` · ${offer.country_code}` : ''}
                          {` · ${offer.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}`}
                        </AppText>
                        <AppText variant="small" color={colors.muted} numberOfLines={1}>
                          Uygulamada {fmtNumber(offer.tenure_days)} gündür
                          {offer.original_role
                            ? ` · Eski rol: ${ROLE_LABEL[offer.original_role] ?? offer.original_role}`
                            : ''}
                          {offer.responded_at ? ` · ${fmtDateTime(offer.responded_at)}` : ''}
                        </AppText>
                      </View>
                      <StatusBadge label={meta.label} tone={meta.tone} />
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                      <StatusBadge label={`Potansiyel: ${grade.label}`} tone={grade.tone} />
                      <StatusBadge label={`Aktif gün (30g): ${fmtNumber(offer.active_days_30d)}`} tone="neutral" />
                      <StatusBadge label={`Mesaj (30g): ${fmtNumber(offer.messages_30d)}`} tone="neutral" />
                      <StatusBadge label={`Canlı dk (30g): ${fmtNumber(offer.live_minutes_30d)}`} tone="neutral" />
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <StatBox
                        label="Görüşme dakikası (30g)"
                        value={fmtNumber(offer.minutes_30d)}
                        hint={`Tüm zaman: ${fmtNumber(offer.minutes_all)} · ${fmtNumber(offer.calls_30d)} görüşme`}
                      />
                      <StatBox
                        label="Harcanan coin (30g)"
                        value={fmtNumber(offer.coins_spent_30d)}
                        hint={`Tüm zaman: ${fmtNumber(offer.coins_spent_all)}`}
                      />
                      <StatBox
                        label="Kazanılan ödül (30g)"
                        value={fmtNumber(offer.earnings_coins_30d)}
                        hint={`Tüm zaman: ${fmtNumber(offer.earnings_coins_all)}`}
                      />
                      <StatBox
                        label="Ajansa katkı (30g)"
                        value={fmtNumber(offer.contribution_coins_30d)}
                        hint="Harcanan coin üzerinden ajans komisyon payı (%20)"
                      />
                    </View>

                    {detailData.case.status === 'open' && canPick && offer.status !== 'selected' ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                        <ActionPill
                          label="Lider seç"
                          icon="ribbon-outline"
                          tone="accent"
                          onPress={() => beginPick(detailData.case, offer)}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}

              <AppText variant="heading">
                Ekip ({fmtNumber(detailData.members.length)})
              </AppText>
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.sm,
                  gap: spacing.sm,
                }}
              >
                {detailData.members.length === 0 ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Ajanda kayıtlı ekip üyesi yok.
                  </AppText>
                ) : (
                  detailData.members.map((member) => (
                    <View
                      key={member.user_id}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                    >
                      <Avatar
                        uri={member.avatar_url}
                        name={personName(member.first_name, member.last_name, member.username)}
                        userId={member.user_id}
                        size={30}
                      />
                      <View style={{ flex: 1 }}>
                        <AppText variant="small" numberOfLines={1}>
                          {personName(member.first_name, member.last_name, member.username)}
                        </AppText>
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {member.username ? `@${member.username}` : '—'}
                          {member.role ? ` · ${ROLE_LABEL[member.role] ?? member.role}` : ''}
                          {member.status && member.status !== 'active' ? ` · ${member.status}` : ''}
                        </AppText>
                      </View>
                      <StatusBadge
                        label={member.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}
                        tone={member.is_online ? 'success' : 'neutral'}
                      />
                    </View>
                  ))
                )}
              </View>
            </>
          ) : null}
        </View>
      </Sheet>

      <ActionSheet
        visible={pick !== null}
        title={
          pick
            ? `Lider seç: ${personName(pick.offer.first_name, pick.offer.last_name, pick.offer.username)}`
            : ''
        }
        subtitle={pick ? `${pick.agencyName} · @${pick.offer.username ?? '—'}` : undefined}
        description="Seçilen talip ajansın yeni sahibi (lideri) olur; ajans onun hesabına devredilir, vaka kapanır. Yeni lidere ve diğer taliplere ajans bildirimi gönderilir; işlem denetim kaydına yazılır."
        confirmLabel="Lider olarak ata"
        busy={busy}
        error={pickError}
        showReason
        reasonRequired={false}
        reason={note}
        onChangeReason={setNote}
        onCancel={() => {
          if (!busy) {
            setPick(null);
            setNote('');
            setPickError(null);
          }
        }}
        onConfirm={() => void confirmPick()}
      >
        {pick ? (
          <View
            style={{
              backgroundColor: colors.surfaceStrong,
              borderRadius: radius.md,
              padding: spacing.md,
              gap: 4,
            }}
          >
            <AppText variant="small" color={colors.textSecondary}>
              Görüşme dakikası (30g / tüm): {fmtNumber(pick.offer.minutes_30d)} / {fmtNumber(pick.offer.minutes_all)}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              Harcanan coin (30g / tüm): {fmtNumber(pick.offer.coins_spent_30d)} /{' '}
              {fmtNumber(pick.offer.coins_spent_all)} · Kazanılan ödül (30g / tüm):{' '}
              {fmtNumber(pick.offer.earnings_coins_30d)} / {fmtNumber(pick.offer.earnings_coins_all)}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              Katkı (30g): {fmtNumber(pick.offer.contribution_coins_30d)} · Potansiyel:{' '}
              {gradeInfo(pick.offer.potential_grade, pick.offer.potential_score).label} · Uygulamada{' '}
              {fmtNumber(pick.offer.tenure_days)} gün
            </AppText>
          </View>
        ) : null}
      </ActionSheet>
    </>
  );
}
