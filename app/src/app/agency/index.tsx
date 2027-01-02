import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import * as WebBrowser from 'expo-web-browser';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, BackHeader, Badge, Button, Card, Input, Notice, Screen } from '@/features/agency/shell';
import { AGENCY, colors, radius, spacing } from '@/features/agency/palette';
import { useDirection } from '@/features/agency/dir';
import { useI18n, type TranslationKey } from '@/i18n';
import { applyAgencyReferralCode, fetchAgencySettings, respondAgencyMember, respondCreatorInvite, withdrawAgencyApplication } from '@/features/agency/api';
import { agencyEntryFor } from '@/features/agency/entry';
import { AgencyDiscovery } from '@/features/agency/AgencyDiscovery';
import { bindPendingAgencyCode } from '@/features/agency/bindReferral';
import { AgencySwitchQuickLink } from '@/features/identitySwitch/AgencySwitchQuickLink';
import { AgencyPersonalAccountCard } from '@/features/identitySwitch/AgencyPersonalAccountCard';
import { savePendingAgencyCode } from '@/features/attribution/capture';
import { AGENCY_POLICY_URL } from '@/features/agency/links';
import type { AgencySettings } from '@/features/agency/types';
import { dateLabel } from '@/features/agency/format';
import { useAgencyMe, useAgencyResource } from '@/features/agency/hooks';
import { fetchAgencyJoinStatus, cancelAgencyJoinRequest } from '@/features/agencies/api';
import { ErrorBlock, LoadingBlock, QuickLink, SectionHeader, StatusBadge } from '@/features/agency/ui';
import { SuccessionPanel } from '@/features/agency/SuccessionPanel';
import {
  APPLICATION_STATUS_KEYS,
  APPLICATION_STATUS_TONES,
  CREATOR_STATUS_KEYS,
  CREATOR_STATUS_TONES,
  MEMBER_STATUS_KEYS,
  MEMBER_STATUS_TONES,
  AGENCY_STATUS_KEYS,
  AGENCY_STATUS_TONES,
  VERIFICATION_STATUS_KEYS,
  VERIFICATION_STATUS_TONES,
  AGENCY_ROLE_KEYS,
} from '@/features/agency/labels';

function firstParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? '').trim().toUpperCase();
}

function applicationBodyKey(status: string): TranslationKey {
  switch (status) {
    case 'draft':
      return 'agency.hub.applicationDraft';
    case 'submitted':
    case 'under_review':
      return 'agency.hub.applicationPending';
    case 'approved':
      return 'agency.hub.applicationApproved';
    case 'rejected':
      return 'agency.hub.applicationRejected';
    default:
      return 'agency.hub.applicationWithdrawn';
  }
}

export default function AgencyHubScreen() {
  return (
    <FeatureGuard feature="agency.screen">
      <AgencyHubScreenInner />
    </FeatureGuard>
  );
}

function AgencyHubScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ ag?: string | string[]; agency_code?: string | string[] }>();
  const referralParam = firstParam(params.ag) || firstParam(params.agency_code);
  const { me, loading, error, reload, authLoading, user } = useAgencyMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error' | 'info'>('success');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const applyOn = useFeature('agency.apply');
  const statusOn = useFeature('agency.status');
  const creatorOn = useFeature('agency.creator');
  const applicationsOn = useFeature('agency.applications');
  const notificationsOn = useFeature('agency.notifications');
  const guideOn = useFeature('agency.guide');

  const showNotice = (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    setNotice(message);
    setNoticeTone(tone);
  };

  const handleMemberInvite = async (memberId: string, accept: boolean) => {
    const run = async () => {
      setBusy(memberId);
      try {
        await respondAgencyMember(memberId, accept);
        showNotice(accept ? t('agency.team.joined') : t('agency.creator.declined'));
        await reload();
      } catch (err) {
        showNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'), 'error');
      } finally {
        setBusy(null);
      }
    };
    if (accept) {
      await run();
      return;
    }
    Alert.alert(t('agency.hub.decline'), t('agency.status.withdrawConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.hub.decline'), style: 'destructive', onPress: () => void run() },
    ]);
  };

  const handleCreatorInvite = async (membershipId: string, accept: boolean) => {
    const invitation = creatorMemberships.find((item) => item.membership_id === membershipId);
    const willTransfer = Boolean(
      accept &&
        invitation &&
        activeCreator.some((item) => item.agency_id !== invitation.agency_id)
    );
    setBusy(membershipId);
    try {
      await respondCreatorInvite(membershipId, accept);
      showNotice(
        accept
          ? t(willTransfer ? 'agency.creator.transferred' : 'agency.creator.accepted')
          : t('agency.creator.declined')
      );
      await reload();
    } catch (err) {
      showNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleApplyCode = async () => {
    const value = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,16}$/.test(value)) {
      setCodeError(t('agency.errors.invalidCode'));
      return;
    }
    setBusy('referral');
    setCodeError(null);
    try {
      const result = await applyAgencyReferralCode(value, 'manual');
      setCode('');
      if (result?.already_attributed) {
        // İlk atıf korunur (first_touch): başka ajansa bağlı hesap yeni koda geçmez.
        showNotice(t('agency.hub.referralAlready', { agency: result.agency_name ?? '—' }), 'info');
      } else {
        showNotice(t('agency.hub.referralApplied', { agency: result.agency_name ?? '—' }));
      }
      await reload();
    } catch (err) {
      const key = (err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic';
      // Sunucu format doğru olduğu hâlde invalid_referral_code döndüyse kod
      // bulunamadı / süresi dolmuş / duraklatılmış demektir.
      setCodeError(t(key === 'agency.errors.invalidCode' ? 'agency.hub.referralInvalid' : key));
    } finally {
      setBusy(null);
    }
  };

  // /sigo/agency?ag=KOD bağlantısıyla açıldığında kodu otomatik bağla.
  // Kod önce bekleyen koda yazılır (oturum yoksa kayıt/giriş sonrası
  // AttributionGate uygular); sunucu çağrısı yalnızca oturum hazırken yapılır.
  const autoReferralSeen = useRef<string | null>(null);
  const autoReferralBound = useRef<string | null>(null);
  useEffect(() => {
    const value = referralParam;
    if (!value) return;
    void (async () => {
      if (autoReferralSeen.current !== value) {
        autoReferralSeen.current = value;
        // Format geçersizse kaydedilmez; kullanıcı kodu alanda görüp düzeltebilsin.
        await savePendingAgencyCode(value, 'link');
        if (!/^[A-Z0-9]{6,16}$/.test(value)) {
          autoReferralBound.current = value;
          setCode(value);
          setCodeError(t('agency.errors.invalidCode'));
          return;
        }
        setCode(value);
        setCodeError(null);
      }
      if (autoReferralBound.current === value || authLoading || !user) return;
      autoReferralBound.current = value;
      const result = await bindPendingAgencyCode({ force: true });
      if (result.outcome === 'applied') {
        setCode('');
        showNotice(t('agency.hub.referralApplied', { agency: result.agencyName ?? '—' }));
        await reload();
      } else if (result.outcome === 'already') {
        setCode('');
        showNotice(t('agency.hub.referralAlready', { agency: result.agencyName ?? '—' }), 'info');
        await reload();
      } else if (result.outcome === 'invalid') {
        setCodeError(t(result.messageKey ?? 'agency.hub.referralInvalid'));
      } else if (result.outcome === 'retry') {
        // Ağ/oturum hatası: bekleyen kod korunur, kullanıcı elle tekrar deneyebilir.
        showNotice(t('agency.hub.referralRetry'), 'error');
      }
    })();
  }, [referralParam, reload, t, user, authLoading]);

  const activeMemberships = me?.memberships.filter((item) => item.member_status === 'active') ?? [];
  // Ajans profilinden gelen katılma başvuruları: yönetim rolü olan ilk üyelik
  // kuyruğu açar. Sayaç tüm yönetilen ajansları toplar (p_agency_id yok).
  const reviewMembership =
    activeMemberships.find((item) => ['owner', 'admin', 'manager'].includes(item.role)) ?? null;
  const joinLoader = useCallback(() => fetchAgencyJoinStatus(), []);
  const joinStatus = useAgencyResource(joinLoader);

  // Kapak ve logo ajans AYARLARINDA üretilir; anasayfa da aynı kaynağı okur ki
  // kullanıcı kapağı eklediği anda panelinin başlığında görsün. Okuma yetkisi
  // owner/admin/viewer ile sınırlı olduğundan temsilci oturumlarında band çizilmez.
  const coverAgencyId =
    activeMemberships.find((item) => ['owner', 'admin', 'viewer'].includes(item.role))?.agency_id ??
    null;
  const coverLoader = useCallback(() => {
    const target = (me?.memberships ?? []).find(
      (item) =>
        item.member_status === 'active' && ['owner', 'admin', 'viewer'].includes(item.role)
    );
    if (!target) return Promise.resolve(null);
    return fetchAgencySettings(target.agency_id);
  }, [me]);
  const coverResource = useAgencyResource<AgencySettings | null>(coverLoader);
  const coverAgency = coverResource.data?.agency ?? null;
  const invitedMemberships = me?.memberships.filter((item) => item.member_status === 'invited') ?? [];
  const creatorMemberships = me?.creator_memberships ?? [];
  const activeCreator = creatorMemberships.filter(
    (item) => item.creator_status === 'active' || item.creator_status === 'paused'
  );
  const invitedCreators = creatorMemberships.filter(
    (item) => item.creator_status === 'invited' || item.creator_status === 'pending_acceptance'
  );
  const application = me?.application ?? null;
  const canApply = !application || !['submitted', 'under_review', 'approved'].includes(application.application_status);
  // Ajansı olmayan kullanıcı (aktif üyelik, temsilci, üretici, onaylı başvuru
  // yok): merkez keşif ekranına dönüşür — ajans listesi, Ajansını kur ve
  // incelemedeki kendi başvurusunu iptal etme kartı burada gösterilir.
  const discoveryMode = Boolean(me) && !agencyEntryFor(me).mine;

  // "İptal etmek istersen tıkla": tek dokunuşta başvuruyu geri çeker
  // (agency_withdraw_application → withdrawn); reload sonrası keşif modu
  // listeden yana döner ve ajanslar listesi açılır.
  const handleWithdrawApplication = async () => {
    if (!application || busy) return;
    setBusy('withdrawApplication');
    try {
      await withdrawAgencyApplication(application.id);
      showNotice(t('agency.hub.applicationWithdrawn'), 'info');
      await reload();
    } catch (err) {
      showNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleCancelJoin = async (requestId: string) => {
    if (busy) return;
    setBusy(`join:${requestId}`);
    try {
      await cancelAgencyJoinRequest(requestId);
      showNotice(t('agencyJoin.withdrawn'));
      await joinStatus.reload();
    } catch (err) {
      showNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen scroll>
      <BackHeader title={t('agency.title')} />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        {coverAgency ? (
          <AgencyCoverBand
            agency={coverAgency}
            onOpenProfile={() =>
              router.push({
                pathname: '/agencies/[username]',
                params: {
                  username: coverAgency.identity_username ?? '',
                  id: coverAgency.agency_user_id ?? '',
                },
              })
            }
            onEditCover={() => router.push('/agency/settings')}
          />
        ) : coverAgencyId || discoveryMode ? null : (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="shield-checkmark" size={24} color={colors.accent} />
            </View>
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('agency.subtitle')}
            </AppText>
          </Card>
        )}

        {notice ? <Notice tone={noticeTone} message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !me ? <LoadingBlock /> : null}

        {discoveryMode && me ? (
          <AgencyDiscovery
            application={application}
            applyOn={applyOn}
            withdrawing={busy === 'withdrawApplication'}
            onWithdraw={() => void handleWithdrawApplication()}
            onOpenApplication={statusOn ? () => router.push('/agency/status') : undefined}
            onApply={() => router.push('/agency/apply')}
            pendingJoins={joinStatus.data?.pending ?? []}
            cancellingJoinId={busy?.startsWith('join:') ? busy.slice(5) : null}
            onCancelJoin={(requestId) => void handleCancelJoin(requestId)}
          />
        ) : null}

        <AgencyPersonalAccountCard />

        {/* Devralma teklifi/adaylık: ajans sahibi hesabını silince açılan vaka
            burada kabul/ret düğmesiyle belirir; yönetici aday sayfasına gider. */}
        <SuccessionPanel />

        {application && !discoveryMode ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader icon='document-text-outline' title={t('agency.hub.applicationTitle')} />
            <Card style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="heading" style={{ flex: 1 }} numberOfLines={2}>
                  {application.requested_agency_name}
                </AppText>
                <StatusBadge
                  status={application.application_status}
                  keys={APPLICATION_STATUS_KEYS}
                  tones={APPLICATION_STATUS_TONES}
                />
              </View>
              <AppText variant="caption" color={colors.textSecondary}>
                {t(applicationBodyKey(application.application_status))}
              </AppText>
              {statusOn ? (
                <Button
                  label={
                    application.application_status === 'draft'
                      ? t('agency.hub.continueApplication')
                      : t('agency.hub.openApplication')
                  }
                  variant="secondary"
                  onPress={() => router.push('/agency/status')}
                />
              ) : null}
            </Card>
          </View>
        ) : null}

        {invitedMemberships.map((membership) => (
          <Card key={membership.member_id} style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1 }}>
                {t('agency.hub.invitedTitle')}
              </AppText>
              <Badge label={t(AGENCY_ROLE_KEYS[membership.role])} tone="accent" />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.hub.invitedBody', { agency: membership.agency_name })}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                label={t('agency.hub.accept')}
                onPress={() => void handleMemberInvite(membership.member_id, true)}
                loading={busy === membership.member_id}
                style={{ flex: 1 }}
              />
              <Button
                label={t('agency.hub.decline')}
                variant="secondary"
                disabled={busy === membership.member_id}
                onPress={() => void handleMemberInvite(membership.member_id, false)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        ))}

        {activeMemberships.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader icon='people-outline' title={t('agency.hub.teamTitle')} />
            {activeMemberships.map((membership) => (
              <Card
                key={membership.member_id}
                onPress={() =>
                  router.push({
                    pathname: membership.role === 'representative' ? '/agency/codes' : '/agency/dashboard',
                    params: { agencyId: membership.agency_id },
                  })
                }
                style={{ gap: spacing.sm }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="heading" style={{ flex: 1 }} numberOfLines={1}>
                    {membership.agency_name}
                  </AppText>
                  <Badge label={t(AGENCY_ROLE_KEYS[membership.role])} tone="accent" />
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.hub.teamSubtitle')}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
                  <StatusBadge status={membership.agency_status} keys={AGENCY_STATUS_KEYS} tones={AGENCY_STATUS_TONES} />
                  <StatusBadge
                    status={membership.verification_status}
                    keys={VERIFICATION_STATUS_KEYS}
                    tones={VERIFICATION_STATUS_TONES}
                  />
                  <StatusBadge status={membership.member_status} keys={MEMBER_STATUS_KEYS} tones={MEMBER_STATUS_TONES} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                    {t('agency.hub.openAgency')}
                  </AppText>
                  <Ionicons name="chevron-forward" size={14} color={colors.accent} />
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        {invitedCreators.map((membership) => {
          const replacesAgency =
            activeCreator.find((item) => item.agency_id !== membership.agency_id) ?? null;
          return (
          <Card key={membership.membership_id} style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1 }}>
                {t('agency.hub.creatorInvitedTitle')}
              </AppText>
              <StatusBadge status={membership.creator_status} keys={CREATOR_STATUS_KEYS} tones={CREATOR_STATUS_TONES} />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.hub.creatorInvitedBody', { agency: membership.agency_name })}
            </AppText>
            {replacesAgency ? (
              <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                {t('agency.creator.transferAcceptHint', {
                  current: replacesAgency.agency_name,
                  agency: membership.agency_name,
                })}
              </AppText>
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                label={t('agency.hub.accept')}
                onPress={() => void handleCreatorInvite(membership.membership_id, true)}
                loading={busy === membership.membership_id}
                style={{ flex: 1 }}
              />
              <Button
                label={t('agency.hub.decline')}
                variant="secondary"
                disabled={busy === membership.membership_id}
                onPress={() => void handleCreatorInvite(membership.membership_id, false)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
          );
        })}

        {creatorOn && (activeCreator.length > 0 || creatorMemberships.length > 0) ? (
          <Card
            onPress={() => router.push('/agency/creator')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="star" size={19} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.hub.creatorTitle')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                {activeCreator.length > 0
                  ? `${activeCreator[0].agency_name} · ${t('agency.hub.creatorSubtitle')}`
                  : t('agency.hub.creatorSubtitle')}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Card>
        ) : null}

        {me?.representative_roles.length ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader icon='key-outline' title={t('agency.hub.repTitle')} />
            {me.representative_roles.map((role) => (
              <Card
                key={`${role.agency_id}-${role.representative_id}`}
                onPress={() => router.push({ pathname: '/agency/codes', params: { agencyId: role.agency_id } })}
                style={{ gap: spacing.xs }}
              >
                <AppText variant="body" style={{ fontWeight: '700' }}>
                  {role.agency_name}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {role.representative_code
                    ? `${t('agency.team.repCode')}: ${role.representative_code}`
                    : t('agency.hub.repSubtitle')}
                </AppText>
              </Card>
            ))}
          </View>
        ) : null}

        {me?.attribution ? (
          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="link" size={18} color={colors.accent} />
              <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
                {t('agency.hub.attributionTitle')}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.hub.attributionBody', {
                agency: me.attribution.agency_name ?? '—',
                date: me.attribution.expires_at ? dateLabel(me.attribution.expires_at, locale) : '—',
              })}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {t('agency.hub.attributionLocked')}
            </AppText>
          </Card>
        ) : (
          <Card style={{ gap: spacing.md }}>
            <View style={{ gap: 2 }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.hub.referralTitle')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.hub.referralBody')}
              </AppText>
            </View>
            <Input
              value={code}
              onChangeText={(value) => {
                setCode(value.toUpperCase());
                setCodeError(null);
              }}
              placeholder={t('agency.hub.referralPlaceholder')}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={16}
              error={codeError ?? undefined}
            />
            <Button
              label={t('agency.hub.referralApply')}
              variant="secondary"
              onPress={() => void handleApplyCode()}
              loading={busy === 'referral'}
              disabled={!code.trim()}
            />
          </Card>
        )}

        {!discoveryMode && canApply && applyOn ? (
          <Button
            label={t('agency.hub.becomeAgency')}
            onPress={() => router.push('/agency/apply')}
            disabled={busy !== null}
          />
        ) : null}

        <SectionHeader icon='shield-checkmark-outline' title={t('agency.hub.policy')} />
        <Card onPress={() => void WebBrowser.openBrowserAsync(AGENCY_POLICY_URL)} style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="document-text" size={18} color={colors.accent} />
            <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
              {t('agency.hub.policyOpen')}
            </AppText>
            <Ionicons name="open-outline" size={16} color={colors.muted} />
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.hub.policyBody')}
          </AppText>
        </Card>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {reviewMembership && applicationsOn ? (
            <QuickLink
              icon="hourglass-outline"
              label={t('agency.command.applicationsTitle')}
              badge={joinStatus.data?.reviewPendingCount}
              onPress={() =>
                router.push({
                  pathname: '/agency/applications',
                  params: { agencyId: reviewMembership.agency_id },
                })
              }
            />
          ) : null}
          {notificationsOn ? (
            <QuickLink
              icon="notifications-outline"
              label={t('agency.hub.notifications')}
              badge={me?.unread_notifications}
              onPress={() => router.push('/agency/notifications')}
            />
          ) : null}
          {/* Kullanım talimatı burada doğrudan yazılmaz; yalnızca küçük bir
              bağlantı kendi sayfasını açar. */}
          {guideOn ? (
            <QuickLink
              icon="book-outline"
              label={t('agency.guide.link')}
              onPress={() => router.push('/agency/guide')}
            />
          ) : null}
          <QuickLink
            icon="help-circle-outline"
            label={t('agency.hub.infoTitle')}
            onPress={() =>
              Alert.alert(t('agency.hub.infoTitle'), t('agency.hub.infoBody'), [{ text: t('common.close') }])
            }
          />
          {/* Profildeki ajans kartı üstteki simgeye taşınınca kimlik geçiş
              düğmesi de merkezde kaldı; yalnızca hazır kimlik varsa görünür. */}
          <AgencySwitchQuickLink />
        </View>

        {!discoveryMode && me && me.memberships.length === 0 && me.creator_memberships.length === 0 && !application ? (
          <Card
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radius.lg,
              backgroundColor: colors.background,
            }}
          >
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.hub.infoBody')}
            </AppText>
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

/**
 * Anasayfa kapak bandı.
 *
 * Ayarlarda eklenen kapak/logo/adalet burada ilk saniyede görünür: ajans sahibi
 * kapağı yüklediği anda panelinin üstü kendi markasıyla dolar. Kapak yoksa band
 * boş kalmaz, royal gradyanının ortasında "Kapak resmi ekle" daveti durur ve
 * dokunuş ayar ekranına götürür. Kapak varsa dokunuş halka açık ajans sayfasını
 * açar; kimlik henüz oluşmadıysa yine ayarlara düşer.
 */
function AgencyCoverBand({
  agency,
  onOpenProfile,
  onEditCover,
}: {
  agency: AgencySettings['agency'];
  onOpenProfile: () => void;
  onEditCover: () => void;
}) {
  const { t } = useI18n();
  const dir = useDirection();
  // Vitrin sayfası yönetici anahtarına bağlı: kapalıyken dokunuş ayarlara düşer,
  // aksi halde kullanıcı "profil görüntülenemiyor" ekranıyla karşılaşır.
  const pageOn = useFeature('profile.agency_panel');
  const cover = agency.cover_url?.trim() || '';
  const logo = agency.logo_url?.trim() || '';
  const handle = agency.identity_username?.trim() || agency.slug?.trim() || '';
  const canOpen = Boolean(agency.identity_username && agency.agency_user_id) && pageOn;
  const verified = agency.verification_status === 'verified';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={agency.name}
      onPress={canOpen ? onOpenProfile : onEditCover}
      style={({ pressed }) => [
        COVER_STYLES.card,
        pressed ? { opacity: 0.94 } : null,
      ]}
    >
      <View style={COVER_STYLES.media}>
        {cover ? (
          <Image
            source={{ uri: cover }}
            style={COVER_STYLES.fill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={160}
          />
        ) : (
          <LinearGradient colors={[AGENCY.heroTop, AGENCY.heroBottom]} style={COVER_STYLES.fill} />
        )}
        <LinearGradient
          colors={['rgba(11,6,22,0)', 'rgba(11,6,22,0.74)']}
          style={COVER_STYLES.fill}
        />

        <View style={[COVER_STYLES.topRow, dir.end(spacing.sm)]}>
          <View style={COVER_STYLES.chip}>
            <Ionicons
              name={verified ? 'ribbon-outline' : 'time-outline'}
              size={11}
              color={verified ? colors.accent : colors.textSecondary}
            />
            <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }}>
              {t(VERIFICATION_STATUS_KEYS[agency.verification_status] ?? 'agency.verification.pending')}
            </AppText>
          </View>
        </View>

        {!cover ? (
          <View style={COVER_STYLES.addHint}>
            <Ionicons name="image-outline" size={14} color={colors.text} />
            <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }}>
              {t('agency.hub.coverCta')}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={COVER_STYLES.foot}>
        {logo ? (
          <Image
            source={{ uri: logo }}
            style={COVER_STYLES.logo}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={140}
          />
        ) : (
          <View style={[COVER_STYLES.logo, COVER_STYLES.logoFallback]}>
            <Ionicons name="business-outline" size={18} color={colors.accent} />
          </View>
        )}
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '800' }}>
            {agency.name}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {handle ? `@${handle}` : t('agency.title')}
          </AppText>
        </View>
        <View style={COVER_STYLES.cta}>
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {t(canOpen ? 'agencyPage.open' : 'agency.settings.title')}
          </AppText>
          <Ionicons
            name={canOpen ? 'arrow-forward' : 'create-outline'}
            size={14}
            color={colors.accent}
          />
        </View>
      </View>
    </Pressable>
  );
}

/** Bant sabitleri: her çizimde yeni stil nesnesi kurulmaz. */
const COVER_STYLES = {
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden' as const,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  media: {
    height: 124,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  fill: { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 },
  topRow: {
    position: 'absolute' as const,
    top: spacing.sm,
    flexDirection: 'row' as const,
    gap: spacing.xs,
  },
  chip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,6,22,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  addHint: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,6,22,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
  },
  foot: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.86)',
    backgroundColor: colors.surfaceStrong,
  },
  logoFallback: { alignItems: 'center' as const, justifyContent: 'center' as const },
  cta: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
};
