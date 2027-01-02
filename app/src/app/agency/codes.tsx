import { FeatureGuard } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import {
  AppText,
  Avatar,
  BackHeader,
  Badge,
  Button,
  Card,
  Checkbox,
  Input,
  Notice,
  Screen,
} from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { AgencyMetricTile, AgencyTileGrid } from '@/features/agency/kit';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  createAgencyCode,
  fetchAgencyAttributions,
  fetchAgencyCampaigns,
  fetchAgencyCodes,
  fetchAgencyCreators,
  fetchAgencyTeam,
  inviteAgencyMember,
  inviteCreator,
  updateAgencyCode,
  updateAgencyMember,
  updateCreatorMembership,
} from '@/features/agency/api';
import { fetchAgencyJoinRequests } from '@/features/agencies/api';
import { InviteUserSearch } from '@/features/agency/InviteUserSearch';
import { dateLabel } from '@/features/agency/format';
import { agencyReferralLink } from '@/features/agency/links';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  AGENCY_ROLE_KEYS,
  CODE_STATUS_KEYS,
  CODE_STATUS_TONES,
  creatorPlanLabel,
  type BadgeTone,
} from '@/features/agency/labels';
import type {
  AgencyAttributionPage,
  AgencyCampaign,
  AgencyCode,
  AgencyCreatorMembershipRow,
  AgencyRole,
  AgencyTeamMember,
} from '@/features/agency/types';
import type { AgencyJoinRequestPage } from '@/features/agencies/types';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PillButton,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

/**
 * Davet & Takip — ajansın tek davet ekranı.
 *
 * Üstte dört özet karo; altında tek kaydırmada üç bölüm var:
 *   1. Davet Bağlantıların  → link/kod oluştur, kopyala, paylaş, durdur.
 *   2. Manuel Davet         → kullanıcı adıyla ekip üyesi veya yayıncı davet et.
 *   3. Takip                → linkle gelenler, manuel davetliler ve bekleyen
 *                             başvurular tek listede; "Tümü / Bekleyen / Gelen"
 *                             filtreleriyle kimin geldiği, kimin beklemede
 *                             olduğu görünür.
 *
 * Ekip ve İçerik Üreticileri ekranlarındaki davet formları buraya taşındı;
 * orada yalnızca yönetim (rol, askı, duraklat, gelir) kaldı. Tüm veriler
 * güvenlik tanımlayıcı RPC'lerden gelir; rol kapıları sunucuda yeniden
 * denetlenir. Temsilci rolü yalnızca bağlantı bölümünü görür.
 */

interface HubData {
  codes: AgencyCode[];
  team: AgencyTeamMember[];
  creators: AgencyCreatorMembershipRow[];
  campaigns: AgencyCampaign[];
  attributions: AgencyAttributionPage | null;
  applications: AgencyJoinRequestPage | null;
}

const EMPTY_DATA: HubData = {
  codes: [],
  team: [],
  creators: [],
  campaigns: [],
  attributions: null,
  applications: null,
};

type TrackSource = 'link' | 'team' | 'creator' | 'application';
type TrackState = 'pending' | 'joined' | 'ended';
type TrackAction = 'cancel-team' | 'cancel-creator' | 'review-application';
type TrackFilter = 'all' | 'pending' | 'joined';
type InviteMode = 'staff' | 'creator';

interface TrackRow {
  key: string;
  source: TrackSource;
  state: TrackState;
  userId: string | null;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  statusLabelKey: TranslationKey;
  statusTone: BadgeTone;
  at: string | null;
  detail: string | null;
  action: TrackAction | null;
  actionId: string | null;
}

const ASSIGNABLE_ROLES: AgencyRole[] = ['admin', 'manager', 'representative', 'finance', 'viewer'];
const TRACK_FILTERS: TrackFilter[] = ['all', 'pending', 'joined'];
const SOURCE_LABEL_KEYS: Record<TrackSource, TranslationKey> = {
  link: 'agency.inviteHub.sourceLink',
  team: 'agency.inviteHub.sourceTeam',
  creator: 'agency.inviteHub.sourceCreator',
  application: 'agency.inviteHub.sourceApplication',
};

export default function AgencyCodesScreen() {
  return (
    <FeatureGuard feature="agency.codes">
      <AgencyCodesScreenInner />
    </FeatureGuard>
  );
}

function AgencyCodesScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(async (): Promise<HubData> => {
    if (!agencyId) return EMPTY_DATA;
    const codes = await fetchAgencyCodes(agencyId);
    const campaignsPromise: Promise<AgencyCampaign[]> = capabilities.manageCodes
      ? fetchAgencyCampaigns(agencyId).catch(() => [])
      : Promise.resolve([]);
    // Temsilci yalnızca kodları görür; takip verileri ekip görünürlüğü ister.
    if (!capabilities.viewTeam) {
      return { ...EMPTY_DATA, codes, campaigns: await campaignsPromise };
    }
    const [campaigns, team, creators, attributions, applications] = await Promise.all([
      campaignsPromise,
      fetchAgencyTeam(agencyId),
      fetchAgencyCreators(agencyId),
      fetchAgencyAttributions(agencyId, 'all', 50, 0).catch(() => null),
      capabilities.manageCreators
        ? fetchAgencyJoinRequests(agencyId, 'pending', 20, 0).catch(() => null)
        : Promise.resolve(null),
    ]);
    return { codes, team, creators, campaigns, attributions, applications };
  }, [agencyId, capabilities.manageCodes, capabilities.viewTeam, capabilities.manageCreators]);

  const { data, loading, error, reload } = useAgencyResource(loader);

  // ------------------------------------------------------- davet bağlantısı formu
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [representativeId, setRepresentativeId] = useState<string | null>(null);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [validDays, setValidDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  // ------------------------------------------------------------- manuel davet
  const canInviteStaff = capabilities.manageTeam;
  const canInviteCreator = capabilities.manageCreators;
  const modes = useMemo<InviteMode[]>(() => {
    const list: InviteMode[] = [];
    if (canInviteStaff) list.push('staff');
    if (canInviteCreator) list.push('creator');
    return list;
  }, [canInviteStaff, canInviteCreator]);
  const [mode, setMode] = useState<InviteMode | null>(null);
  const activeMode: InviteMode =
    mode && modes.includes(mode) ? mode : canInviteStaff ? 'staff' : 'creator';
  const [username, setUsername] = useState('');
  const [inviteRole, setInviteRole] = useState<AgencyRole>('representative');
  const [exclusive, setExclusive] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // ------------------------------------------------------------------- takip
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState<'links' | 'invites' | null>(null);

  const rows = useMemo<TrackRow[]>(() => {
    if (!data) return [];
    const list: TrackRow[] = [];

    // Ekip davetleri: davet edilen (beklemede), aktif (geldi), askıda (geldi).
    for (const member of data.team) {
      if (member.role === 'owner' || member.status === 'removed') continue;
      let state: TrackState = 'ended';
      let statusLabelKey: TranslationKey = 'agency.memberStatus.removed';
      let statusTone: BadgeTone = 'neutral';
      if (member.status === 'invited') {
        state = 'pending';
        statusLabelKey = 'agency.inviteHub.statePending';
        statusTone = 'warning';
      } else if (member.status === 'active') {
        state = 'joined';
        statusLabelKey = 'agency.inviteHub.stateJoined';
        statusTone = 'success';
      } else if (member.status === 'suspended') {
        state = 'joined';
        statusLabelKey = 'agency.inviteHub.stateSuspended';
        statusTone = 'warning';
      }
      list.push({
        key: `team:${member.member_id}`,
        source: 'team',
        state,
        userId: member.user_id,
        username: member.username,
        displayName: null,
        avatarUrl: member.avatar_url,
        countryCode: member.country_code,
        statusLabelKey,
        statusTone,
        at: member.joined_at ?? member.created_at,
        detail: t(AGENCY_ROLE_KEYS[member.role]),
        action: member.status === 'invited' && capabilities.manageTeam ? 'cancel-team' : null,
        actionId: member.member_id,
      });
    }

    // Yayıncı davetleri.
    for (const creator of data.creators) {
      let state: TrackState;
      let statusLabelKey: TranslationKey;
      let statusTone: BadgeTone;
      switch (creator.creator_status) {
        case 'invited':
        case 'pending_acceptance':
          state = 'pending';
          statusLabelKey = 'agency.inviteHub.statePending';
          statusTone = 'warning';
          break;
        case 'active':
          state = 'joined';
          statusLabelKey = 'agency.inviteHub.stateJoined';
          statusTone = 'success';
          break;
        case 'paused':
          state = 'joined';
          statusLabelKey = 'agency.inviteHub.statePaused';
          statusTone = 'warning';
          break;
        case 'terminated':
          state = 'ended';
          statusLabelKey = 'agency.inviteHub.stateLeft';
          statusTone = 'danger';
          break;
        case 'rejected':
          state = 'ended';
          statusLabelKey = 'agency.inviteHub.stateRejected';
          statusTone = 'danger';
          break;
        default:
          state = 'ended';
          statusLabelKey = 'agency.creatorStatus.invited';
          statusTone = 'neutral';
          break;
      }
      const plan = creator.effective_plan ?? creator.commission_plan;
      const details: string[] = [];
      if (creator.exclusive) details.push(t('agency.creators.exclusiveYes'));
      if (plan) details.push(creatorPlanLabel(plan, t));
      list.push({
        key: `creator:${creator.membership_id}`,
        source: 'creator',
        state,
        userId: creator.creator_user_id,
        username: creator.username,
        displayName: null,
        avatarUrl: creator.avatar_url,
        countryCode: creator.country_code,
        statusLabelKey,
        statusTone,
        at: creator.start_date ?? creator.accepted_at ?? creator.created_at,
        detail: details.length > 0 ? details.join(' · ') : null,
        action: state === 'pending' && capabilities.manageCreators ? 'cancel-creator' : null,
        actionId: creator.membership_id,
      });
    }

    // Link/kod atıfları: nitelikli olan "Geldi", dönüşüm bekleyen "Beklemede".
    for (const attribution of data.attributions?.rows ?? []) {
      if (attribution.status === 'replaced') continue;
      const qualified = attribution.status === 'active' && Boolean(attribution.qualified_at);
      let state: TrackState = 'pending';
      let statusLabelKey: TranslationKey = 'agency.inviteHub.statePending';
      let statusTone: BadgeTone = 'warning';
      if (attribution.status === 'rejected') {
        state = 'ended';
        statusLabelKey = 'agency.inviteHub.stateRejected';
        statusTone = 'danger';
      } else if (attribution.status === 'expired') {
        state = 'ended';
        statusLabelKey = 'agency.inviteHub.stateExpired';
        statusTone = 'neutral';
      } else if (qualified) {
        state = 'joined';
        statusLabelKey = 'agency.inviteHub.stateJoined';
        statusTone = 'success';
      }
      const details: string[] = [];
      if (attribution.status === 'active') {
        details.push(
          t(qualified ? 'agency.inviteHub.detailQualified' : 'agency.inviteHub.detailAwaitingConversion')
        );
      }
      if (attribution.code) details.push(t('agency.inviteHub.viaCode', { code: attribution.code }));
      if (attribution.representative_username) details.push(`@${attribution.representative_username}`);
      list.push({
        key: `link:${attribution.id}`,
        source: 'link',
        state,
        userId: attribution.user_id,
        username: attribution.username,
        displayName: null,
        avatarUrl: null,
        countryCode: attribution.country_code,
        statusLabelKey,
        statusTone,
        at: attribution.attributed_at,
        detail: details.length > 0 ? details.join(' · ') : null,
        action: null,
        actionId: null,
      });
    }

    // Bekleyen katılma başvuruları: inceleme ekranına köprü.
    for (const app of data.applications?.rows ?? []) {
      list.push({
        key: `application:${app.requestId}`,
        source: 'application',
        state: 'pending',
        userId: app.userId,
        username: app.username,
        displayName: app.displayName,
        avatarUrl: app.avatarUrl,
        countryCode: app.countryCode,
        statusLabelKey: 'agency.inviteHub.statePending',
        statusTone: 'warning',
        at: app.createdAt,
        detail: t('agency.inviteHub.applicationDetail'),
        action: capabilities.manageCreators ? 'review-application' : null,
        actionId: app.requestId,
      });
    }

    // Bekleyenler başta, sonra gelenler, en sonda sonlananlar; her grupta yeni üstte.
    const rank: Record<TrackState, number> = { pending: 0, joined: 1, ended: 2 };
    return list.sort((a, b) => {
      if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state];
      const at = a.at ? Date.parse(a.at) : 0;
      const bt = b.at ? Date.parse(b.at) : 0;
      return bt - at;
    });
  }, [data, t, capabilities.manageTeam, capabilities.manageCreators]);

  const representatives = (data?.team ?? []).filter(
    (member) => member.role === 'representative' && member.representative_id
  );
  const campaigns = data?.campaigns ?? [];

  const create = async () => {
    if (!agencyId) return;
    const days = Number(validDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      setFormError(t('agency.errors.invalidDays'));
      return;
    }
    const raw = code.trim().toUpperCase();
    if (raw && !/^[A-Z0-9]{6,16}$/.test(raw)) {
      setFormError(t('agency.errors.invalidCode'));
      return;
    }
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      await createAgencyCode(agencyId, {
        code: raw || undefined,
        representative_id: representativeId,
        campaign_id: campaignId,
        valid_days: days,
      });
      setCode('');
      setNotice({ tone: 'success', message: t('agency.codes.created') });
      setShowCreate(false);
      await reload();
    } catch (err) {
      setFormError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (codeId: string, status: 'active' | 'paused' | 'expired') => {
    setBusyCode(codeId);
    setNotice(null);
    try {
      await updateAgencyCode(codeId, status);
      setNotice({ tone: 'success', message: t('agency.codes.updated') });
      await reload();
    } catch (err) {
      setNotice({
        tone: 'error',
        message: t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'),
      });
    } finally {
      setBusyCode(null);
    }
  };

  const copyLink = async (value: string) => {
    await Clipboard.setStringAsync(value);
    setNotice({ tone: 'success', message: t('agency.codes.copied') });
  };

  const sendInvite = async () => {
    if (!agencyId || !username.trim()) return;
    setInviteBusy(true);
    setInviteError(null);
    setNotice(null);
    try {
      const handle = username.trim().replace(/^@/, '');
      if (activeMode === 'staff') {
        await inviteAgencyMember(agencyId, handle, inviteRole);
        setNotice({ tone: 'success', message: t('agency.team.inviteSent') });
      } else {
        // Komisyon planı seçimi kaldırıldı: davet plandan bağımsız gider
        // (sunucu p_data.commission_plan_id alanını isteğe bağlı kabul eder).
        await inviteCreator(agencyId, { username: handle, exclusive });
        setNotice({ tone: 'success', message: t('agency.creators.inviteSent') });
      }
      setUsername('');
      setExclusive(false);
      await reload();
    } catch (err) {
      setInviteError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setInviteBusy(false);
    }
  };

  const runRowCancel = async (row: TrackRow) => {
    if (!row.actionId) return;
    setBusyRow(row.key);
    setNotice(null);
    try {
      if (row.action === 'cancel-team') {
        await updateAgencyMember(row.actionId, 'remove');
        setNotice({ tone: 'success', message: t('agency.team.inviteCancelled') });
      } else if (row.action === 'cancel-creator') {
        await updateCreatorMembership(row.actionId, 'terminate');
        setNotice({ tone: 'success', message: t('agency.creators.inviteCancelled') });
      }
      await reload();
    } catch (err) {
      setNotice({
        tone: 'error',
        message: t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'),
      });
    } finally {
      setBusyRow(null);
    }
  };

  const confirmCancelRow = (row: TrackRow) => {
    const isTeam = row.action === 'cancel-team';
    const title = t(isTeam ? 'agency.team.cancelInvite' : 'agency.creators.cancelInvite');
    const body = t(isTeam ? 'agency.team.cancelInviteConfirm' : 'agency.creators.cancelInviteConfirm');
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: title, style: 'destructive', onPress: () => void runRowCancel(row) },
    ]);
  };

  const reviewApplication = (requestId: string | null) => {
    if (!requestId) return;
    router.push(
      agencyId
        ? { pathname: '/agency/applications', params: { agencyId, requestId } }
        : { pathname: '/agency/applications', params: { requestId } }
    );
  };

  /** Bağlantıları toplu iptal et: her kodu süresi bitmiş ('expired') durumuna alır. */
  const runCancelAllLinks = async (targets: AgencyCode[]) => {
    if (targets.length === 0) return;
    setBulkBusy('links');
    setNotice(null);
    try {
      for (const target of targets) {
        await updateAgencyCode(target.id, 'expired');
      }
      setNotice({ tone: 'success', message: t('agency.inviteHub.cancelAllLinksDone') });
    } catch (err) {
      setNotice({
        tone: 'error',
        message: t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'),
      });
    } finally {
      setBulkBusy(null);
      await reload();
    }
  };

  const confirmCancelAllLinks = (targets: AgencyCode[]) => {
    if (targets.length === 0) return;
    Alert.alert(
      t('agency.inviteHub.cancelAllLinks'),
      t('agency.inviteHub.cancelAllLinksConfirm', { count: targets.length }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('agency.inviteHub.cancelAllLinks'),
          style: 'destructive',
          onPress: () => void runCancelAllLinks(targets),
        },
      ]
    );
  };

  /** Bekleyen manuel davetleri (ekip + yayıncı) toplu iptal et. */
  const runCancelAllInvites = async (targets: TrackRow[]) => {
    if (targets.length === 0) return;
    setBulkBusy('invites');
    setNotice(null);
    // Her satır ayrı denenir: tek bir davet geri alınamazsa bile kalanlar
    // iptal edilir; döngü ilk hatada yarıda kalmaz.
    let failed = 0;
    try {
      for (const target of targets) {
        if (!target.actionId) continue;
        try {
          if (target.action === 'cancel-team') {
            await updateAgencyMember(target.actionId, 'remove');
          } else if (target.action === 'cancel-creator') {
            await updateCreatorMembership(target.actionId, 'terminate');
          }
        } catch {
          failed += 1;
        }
      }
      setNotice(
        failed > 0
          ? { tone: 'error', message: t('agency.errors.generic') }
          : { tone: 'success', message: t('agency.inviteHub.cancelAllInvitesDone') }
      );
    } finally {
      setBulkBusy(null);
      await reload();
    }
  };

  const confirmCancelAllInvites = (targets: TrackRow[]) => {
    if (targets.length === 0) return;
    Alert.alert(
      t('agency.inviteHub.cancelAllInvites'),
      t('agency.inviteHub.cancelAllInvitesConfirm', { count: targets.length }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('agency.inviteHub.cancelAllInvites'),
          style: 'destructive',
          onPress: () => void runCancelAllInvites(targets),
        },
      ]
    );
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll tab="invite">
        <BackHeader title={t('agency.inviteHub.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll tab="invite">
        <BackHeader title={t('agency.inviteHub.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewCodes) {
    return (
      <Screen scroll tab="invite">
        <BackHeader title={t('agency.inviteHub.title')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('common.back')}
          onAction={() => router.replace('/agency')}
        />
      </Screen>
    );
  }

  const activeLinkCount = (data?.codes ?? []).filter((row) => row.status === 'active').length;
  const cancelableLinks = (data?.codes ?? []).filter((row) => row.status !== 'expired');
  const manualInviteCount = rows.filter(
    (row) => row.source === 'team' || row.source === 'creator'
  ).length;
  const pendingRows = rows.filter((row) => row.state === 'pending');
  const joinedRows = rows.filter((row) => row.state === 'joined');
  const cancelableInvites = rows.filter(
    (row) => row.action === 'cancel-team' || row.action === 'cancel-creator'
  );
  const visibleRows =
    trackFilter === 'all' ? rows : trackFilter === 'pending' ? pendingRows : joinedRows;
  const filterLabels: Record<TrackFilter, string> = {
    all: t('agency.inviteHub.filterAll'),
    pending: t('agency.inviteHub.filterPending'),
    joined: t('agency.inviteHub.filterJoined'),
  };
  const filterCounts: Record<TrackFilter, number> = {
    all: rows.length,
    pending: pendingRows.length,
    joined: joinedRows.length,
  };
  const truncatedAttributions =
    data?.attributions && data.attributions.total > data.attributions.rows.length
      ? data.attributions.total
      : null;

  return (
    <Screen scroll tab="invite">
      <BackHeader title={t('agency.inviteHub.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.inviteHub.subtitle')}
        </AppText>
        {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <>
            {capabilities.viewTeam ? (
              <AgencyTileGrid>
                <AgencyMetricTile
                  icon="link-outline"
                  label={t('agency.inviteHub.statLinks')}
                  value={String(activeLinkCount)}
                  tone="accent"
                />
                <AgencyMetricTile
                  icon="person-add-outline"
                  label={t('agency.inviteHub.statManual')}
                  value={String(manualInviteCount)}
                />
                <AgencyMetricTile
                  icon="checkmark-done-outline"
                  label={t('agency.inviteHub.statJoined')}
                  value={String(joinedRows.length)}
                  tone="success"
                />
                <AgencyMetricTile
                  icon="hourglass-outline"
                  label={t('agency.inviteHub.statPending')}
                  value={String(pendingRows.length)}
                  tone={pendingRows.length > 0 ? 'warning' : 'default'}
                />
              </AgencyTileGrid>
            ) : null}

            {/* 1. Davet Bağlantıların */}
            <View style={{ gap: spacing.sm }}>
              <SectionHeader
                icon="link-outline"
                title={t('agency.inviteHub.linksTitle')}
                subtitle={t('agency.inviteHub.linksHint')}
                actionLabel={capabilities.manageCodes ? t('agency.inviteHub.newLink') : undefined}
                onAction={
                  capabilities.manageCodes
                    ? () => {
                        setShowCreate(true);
                        setFormError(null);
                        setNotice(null);
                      }
                    : undefined
                }
              />

              {capabilities.manageCodes && cancelableLinks.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <PillButton
                    label={`${t('agency.inviteHub.cancelAllLinks')} (${cancelableLinks.length})`}
                    icon="close-circle-outline"
                    tone="danger"
                    loading={bulkBusy === 'links'}
                    disabled={bulkBusy !== null}
                    onPress={() => confirmCancelAllLinks(cancelableLinks)}
                  />
                </View>
              ) : null}

              {capabilities.manageCodes && showCreate ? (
                <Card style={{ gap: spacing.md }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>
                    {t('agency.codes.createTitle')}
                  </AppText>
                  <Input
                    label={t('agency.codes.code')}
                    value={code}
                    onChangeText={(value) => {
                      setCode(value.toUpperCase());
                      setFormError(null);
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={16}
                    placeholder={t('agency.codes.codeHint')}
                    error={formError ?? undefined}
                  />
                  <View style={{ gap: spacing.xs }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.codes.representative')}
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <ChoiceChip
                        label={t('agency.codes.none')}
                        active={representativeId === null}
                        onPress={() => setRepresentativeId(null)}
                      />
                      {representatives.map((member) => (
                        <ChoiceChip
                          key={member.member_id}
                          label={
                            member.username
                              ? `@${member.username}`
                              : member.representative_code ?? '—'
                          }
                          active={representativeId === member.representative_id}
                          onPress={() => setRepresentativeId(member.representative_id)}
                        />
                      ))}
                    </View>
                  </View>
                  {campaigns.length > 0 ? (
                    <View style={{ gap: spacing.xs }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.codes.campaign')}
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                        <ChoiceChip
                          label={t('agency.codes.none')}
                          active={campaignId === null}
                          onPress={() => setCampaignId(null)}
                        />
                        {campaigns.map((campaign) => (
                          <ChoiceChip
                            key={campaign.id}
                            label={campaign.name}
                            active={campaignId === campaign.id}
                            onPress={() => setCampaignId(campaign.id)}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
                  <Input
                    label={t('agency.codes.validDays')}
                    value={validDays}
                    onChangeText={setValidDays}
                    keyboardType="number-pad"
                  />
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Button
                      label={t('agency.codes.create')}
                      onPress={() => void create()}
                      loading={busy}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label={t('common.cancel')}
                      variant="secondary"
                      style={{ flex: 1 }}
                      onPress={() => {
                        setShowCreate(false);
                        setFormError(null);
                      }}
                    />
                  </View>
                </Card>
              ) : null}

              {data.codes.length === 0 ? (
                <EmptyState icon="pricetags-outline" title={t('agency.codes.empty')} />
              ) : null}

              {data.codes.map((row) => {
                const link = agencyReferralLink(row.code, { campaign: row.campaign_name });
                return (
                  <Card key={row.id} style={{ gap: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <AppText
                        variant="heading"
                        style={{ flex: 1, letterSpacing: 1.5 }}
                        numberOfLines={1}
                      >
                        {row.code}
                      </AppText>
                      <StatusBadge
                        status={row.status}
                        keys={CODE_STATUS_KEYS}
                        tones={CODE_STATUS_TONES}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.codes.attributions')}: {row.attributions}
                      </AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.codes.validUntil')}: {dateLabel(row.valid_until, locale)}
                      </AppText>
                      {row.campaign_name ? (
                        <AppText variant="caption" color={colors.textSecondary}>
                          {t('agency.codes.campaign')}: {row.campaign_name}
                        </AppText>
                      ) : null}
                      {row.representative_username ? (
                        <AppText variant="caption" color={colors.textSecondary}>
                          {t('agency.codes.representative')}: @{row.representative_username}
                        </AppText>
                      ) : null}
                    </View>
                    <View style={{ gap: spacing.xs }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.codes.link')}
                      </AppText>
                      <AppText selectable variant="caption" style={{ opacity: 0.85 }}>
                        {link}
                      </AppText>
                      {row.status !== 'active' ? (
                        <AppText variant="caption" color={colors.warning}>
                          {t('agency.codes.linkInactiveHint')}
                        </AppText>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <Button
                        label={t('agency.codes.copyLink')}
                        onPress={() => void copyLink(link)}
                      />
                      <Button
                        label={t('agency.codes.share')}
                        variant="secondary"
                        onPress={() => void Share.share({ message: `${row.code}\n${link}` })}
                      />
                      {capabilities.manageCodes && row.status !== 'active' ? (
                        <Button
                          label={t('agency.codes.activate')}
                          variant="secondary"
                          loading={busyCode === row.id}
                          onPress={() => void changeStatus(row.id, 'active')}
                        />
                      ) : null}
                      {capabilities.manageCodes && row.status === 'active' ? (
                        <Button
                          label={t('agency.codes.pause')}
                          variant="secondary"
                          loading={busyCode === row.id}
                          onPress={() => void changeStatus(row.id, 'paused')}
                        />
                      ) : null}
                      {capabilities.manageCodes && row.status !== 'expired' ? (
                        <Button
                          label={t('agency.codes.expire')}
                          variant="danger"
                          loading={busyCode === row.id}
                          onPress={() => void changeStatus(row.id, 'expired')}
                        />
                      ) : null}
                    </View>
                  </Card>
                );
              })}
            </View>

            {/* 2. Manuel Davet */}
            {canInviteStaff || canInviteCreator ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader
                  icon="person-add-outline"
                  title={t('agency.inviteHub.manualTitle')}
                  subtitle={t('agency.inviteHub.manualHint')}
                />
                <Card style={{ gap: spacing.md }}>
                  {modes.length > 1 ? (
                    <View style={{ gap: spacing.xs }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.inviteHub.inviteAs')}
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                        {modes.map((value) => (
                          <ChoiceChip
                            key={value}
                            label={t(
                              value === 'staff' ? 'agency.team.modeStaff' : 'agency.team.modeCreator'
                            )}
                            active={activeMode === value}
                            onPress={() => {
                              setMode(value);
                              setInviteError(null);
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
                  {agencyId ? (
                    <InviteUserSearch
                      agencyId={agencyId}
                      label={t('agency.team.username')}
                      value={username}
                      onChangeText={(value) => {
                        setUsername(value);
                        setInviteError(null);
                      }}
                      error={inviteError ?? undefined}
                    />
                  ) : null}
                  {activeMode === 'staff' ? (
                    <View style={{ gap: spacing.xs }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('agency.team.role')}
                      </AppText>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                        {ASSIGNABLE_ROLES.map((role) => (
                          <ChoiceChip
                            key={role}
                            label={t(AGENCY_ROLE_KEYS[role])}
                            active={inviteRole === role}
                            onPress={() => setInviteRole(role)}
                          />
                        ))}
                      </View>
                    </View>
                  ) : (
                    <Checkbox
                      checked={exclusive}
                      onToggle={() => setExclusive((value) => !value)}
                      label={`${t('agency.creators.exclusive')} — ${t('agency.creators.exclusiveHint')}`}
                    />
                  )}
                  <Button
                    label={t(
                      activeMode === 'staff' ? 'agency.team.send' : 'agency.creators.invite'
                    )}
                    onPress={() => void sendInvite()}
                    loading={inviteBusy}
                    disabled={!username.trim()}
                  />
                </Card>
              </View>
            ) : null}

            {/* 3. Takip */}
            {capabilities.viewTeam ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader
                  icon="pulse-outline"
                  title={t('agency.inviteHub.trackTitle')}
                  subtitle={t('agency.inviteHub.trackHint')}
                  actionLabel={
                    capabilities.manageCreators && agencyId
                      ? t('agency.inviteHub.applicationsAction')
                      : undefined
                  }
                  onAction={
                    capabilities.manageCreators && agencyId
                      ? () => router.push({ pathname: '/agency/applications', params: { agencyId } })
                      : undefined
                  }
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {TRACK_FILTERS.map((value) => (
                    <ChoiceChip
                      key={value}
                      label={`${filterLabels[value]} (${filterCounts[value]})`}
                      active={trackFilter === value}
                      onPress={() => setTrackFilter(value)}
                    />
                  ))}
                </View>
                {cancelableInvites.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    <PillButton
                      label={`${t('agency.inviteHub.cancelAllInvites')} (${cancelableInvites.length})`}
                      icon="close-circle-outline"
                      tone="danger"
                      loading={bulkBusy === 'invites'}
                      disabled={bulkBusy !== null}
                      onPress={() => confirmCancelAllInvites(cancelableInvites)}
                    />
                  </View>
                ) : null}
                {truncatedAttributions ? (
                  <AppText variant="caption" color={colors.muted}>
                    {t('agency.inviteHub.truncated', { count: truncatedAttributions })}
                  </AppText>
                ) : null}
                {visibleRows.length === 0 ? (
                  <EmptyState
                    icon="people-outline"
                    title={t(
                      trackFilter === 'pending'
                        ? 'agency.inviteHub.emptyPending'
                        : trackFilter === 'joined'
                          ? 'agency.inviteHub.emptyJoined'
                          : 'agency.inviteHub.emptyTrack'
                    )}
                  />
                ) : null}
                {visibleRows.map((row) => {
                  const display =
                    row.displayName && row.displayName.trim()
                      ? row.displayName.trim()
                      : row.username
                        ? `@${row.username}`
                        : row.userId
                          ? row.userId.slice(0, 8)
                          : '—';
                  const meta: string[] = [t(SOURCE_LABEL_KEYS[row.source])];
                  if (row.displayName && row.username) meta.push(`@${row.username}`);
                  if (row.at) meta.push(dateLabel(row.at, locale));
                  if (row.countryCode) meta.push(row.countryCode);
                  return (
                    <Card key={row.key} style={{ gap: spacing.sm }}>
                      <View
                        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                      >
                        <Avatar
                          uri={row.avatarUrl}
                          name={row.displayName ?? row.username}
                          userId={row.userId}
                          size={40}
                        />
                        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                            {display}
                          </AppText>
                          <AppText
                            variant="caption"
                            color={colors.textSecondary}
                            numberOfLines={1}
                          >
                            {meta.join(' · ')}
                          </AppText>
                        </View>
                        <Badge label={t(row.statusLabelKey)} tone={row.statusTone} />
                      </View>
                      {row.detail ? (
                        <AppText variant="caption" color={colors.textSecondary}>
                          {row.detail}
                        </AppText>
                      ) : null}
                      {row.action ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                          {row.action === 'review-application' ? (
                            <PillButton
                              label={t('agency.inviteHub.reviewApplication')}
                              icon="eye-outline"
                              tone="accent"
                              onPress={() => reviewApplication(row.actionId)}
                            />
                          ) : (
                            <PillButton
                              label={t(
                                row.action === 'cancel-team'
                                  ? 'agency.team.cancelInvite'
                                  : 'agency.creators.cancelInvite'
                              )}
                              icon="close-circle-outline"
                              tone="danger"
                              loading={busyRow === row.key}
                              onPress={() => confirmCancelRow(row)}
                            />
                          )}
                        </View>
                      ) : null}
                    </Card>
                  );
                })}
                {capabilities.viewDashboard && agencyId ? (
                  <Card
                    onPress={() =>
                      router.push({ pathname: '/agency/performance', params: { agencyId } })
                    }
                  >
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                    >
                      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                        {t('agency.inviteHub.performanceHint')}
                      </AppText>
                      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                        {t('agency.performance.title')}
                      </AppText>
                    </View>
                  </Card>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
