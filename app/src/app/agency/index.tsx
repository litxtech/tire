import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { BackHeader } from '@/components/ui/BackHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { applyAgencyReferralCode, respondAgencyMember, respondCreatorInvite } from '@/features/agency/api';
import { bindPendingAgencyCode } from '@/features/agency/bindReferral';
import { savePendingAgencyCode } from '@/features/attribution/capture';
import { AGENCY_POLICY_URL } from '@/features/agency/links';
import { dateLabel } from '@/features/agency/format';
import { useAgencyMe } from '@/features/agency/hooks';
import { ErrorBlock, LoadingBlock, QuickLink, SectionHeader, StatusBadge } from '@/features/agency/ui';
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
  const { me, loading, error, reload } = useAgencyMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const applyOn = useFeature('agency.apply');

  const showNotice = (message: string, tone: 'success' | 'error' = 'success') => {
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
    setBusy(membershipId);
    try {
      await respondCreatorInvite(membershipId, accept);
      showNotice(accept ? t('agency.creator.accepted') : t('agency.creator.declined'));
      await reload();
    } catch (err) {
      showNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleApplyCode = async () => {
    const value = code.trim().toUpperCase();
    if (value.length < 4) {
      setCodeError(t('agency.errors.invalidCode'));
      return;
    }
    setBusy('referral');
    setCodeError(null);
    try {
      await applyAgencyReferralCode(value);
      setCode('');
      showNotice(t('agency.hub.referralApplied'));
      await reload();
    } catch (err) {
      setCodeError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(null);
    }
  };

  // /sigo/agency?ag=KOD bağlantısıyla açıldığında kodu otomatik bağla.
  const autoReferralDone = useRef(false);
  useEffect(() => {
    const value = referralParam;
    if (!value || autoReferralDone.current) return;
    autoReferralDone.current = true;
    void (async () => {
      await savePendingAgencyCode(value, 'link');
      setCode(value);
      const outcome = await bindPendingAgencyCode({ force: true });
      if (outcome === 'applied') {
        setCode('');
        showNotice(t('agency.hub.referralApplied'));
        await reload();
      } else if (outcome === 'already') {
        setCode('');
        await reload();
      } else if (outcome === 'invalid') {
        setCodeError(t('agency.errors.invalidCode'));
      }
    })();
  }, [referralParam, reload, t]);

  const activeMemberships = me?.memberships.filter((item) => item.member_status === 'active') ?? [];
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

  return (
    <Screen scroll>
      <BackHeader title={t('agency.title')} />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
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

        {notice ? <Notice tone={noticeTone} message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !me ? <LoadingBlock /> : null}

        {application ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title={t('agency.hub.applicationTitle')} />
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
              <Button
                label={
                  application.application_status === 'draft'
                    ? t('agency.hub.continueApplication')
                    : t('agency.hub.openApplication')
                }
                variant="secondary"
                onPress={() => router.push('/agency/status')}
              />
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
            <SectionHeader title={t('agency.hub.teamTitle')} />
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

        {invitedCreators.map((membership) => (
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
        ))}

        {activeCreator.length > 0 || creatorMemberships.length > 0 ? (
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
            <SectionHeader title={t('agency.hub.repTitle')} />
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

        {canApply && applyOn ? (
          <Button
            label={t('agency.hub.becomeAgency')}
            onPress={() => router.push('/agency/apply')}
            disabled={busy !== null}
          />
        ) : null}

        <SectionHeader title={t('agency.hub.policy')} />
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
          <QuickLink
            icon="notifications-outline"
            label={t('agency.hub.notifications')}
            badge={me?.unread_notifications}
            onPress={() => router.push('/agency/notifications')}
          />
          <QuickLink
            icon="help-circle-outline"
            label={t('agency.hub.infoTitle')}
            onPress={() =>
              Alert.alert(t('agency.hub.infoTitle'), t('agency.hub.infoBody'), [{ text: t('common.close') }])
            }
          />
        </View>

        {me && me.memberships.length === 0 && me.creator_memberships.length === 0 && !application ? (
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
