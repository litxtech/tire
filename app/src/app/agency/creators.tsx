import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, BackHeader, Button, Card, Checkbox, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyCreators,
  inviteCreator,
  updateCreatorMembership,
} from '@/features/agency/api';
import { InviteUserSearch } from '@/features/agency/InviteUserSearch';
import { dateLabel, dateTimeLabel, money, numberLabel, numericIsolate } from '@/features/agency/format';
import { startDirectConversation } from '@/features/messages/api';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { CREATOR_STATUS_KEYS, CREATOR_STATUS_TONES } from '@/features/agency/labels';
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

export default function AgencyCreatorsScreen() {
  return (
    <FeatureGuard feature="agency.creators">
      <AgencyCreatorsScreenInner />
    </FeatureGuard>
  );
}

function AgencyCreatorsScreenInner() {
  const { t, locale, isRTL } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(async () => {
    if (!agencyId) return [];
    return fetchAgencyCreators(agencyId);
  }, [agencyId]);
  const { data, loading, error, reload } = useAgencyResource(loader);

  const [username, setUsername] = useState('');
  const [exclusive, setExclusive] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [chatBusy, setChatBusy] = useState<string | null>(null);

  const creators = data ?? [];

  const openChat = async (userId: string) => {
    setChatBusy(userId);
    setNotice(null);
    try {
      const conversationId = await startDirectConversation(userId);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setChatBusy(null);
    }
  };

  const sendInvite = async () => {
    if (!agencyId || !username.trim()) return;
    setInviteBusy(true);
    setInviteError(null);
    setNotice(null);
    try {
      // Komisyon planı seçimi kaldırıldı: davet plandan bağımsız gider
      // (sunucu p_data.commission_plan_id alanını isteğe bağlı kabul eder).
      await inviteCreator(agencyId, {
        username: username.trim().replace(/^@/, ''),
        exclusive,
      });
      setUsername('');
      setExclusive(false);
      setNotice(t('agency.creators.inviteSent'));
      await reload();
    } catch (err) {
      setInviteError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setInviteBusy(false);
    }
  };

  const update = async (
    membershipId: string,
    action: 'pause' | 'resume' | 'terminate',
    confirm?: { title: string; body: string; confirmLabel: string },
    noticeKey: TranslationKey = 'agency.creators.updated'
  ) => {
    const run = async () => {
      setBusyId(membershipId);
      setNotice(null);
      try {
        await updateCreatorMembership(membershipId, action);
        setNotice(t(noticeKey));
        await reload();
      } catch (err) {
        setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
      } finally {
        setBusyId(null);
      }
    };
    if (!confirm && action !== 'terminate') {
      await run();
      return;
    }
    const dialog = confirm ?? {
      title: t('agency.creators.terminate'),
      body: t('agency.terminateConfirm'),
      confirmLabel: t('agency.creators.terminate'),
    };
    Alert.alert(dialog.title, dialog.body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: dialog.confirmLabel, style: 'destructive', onPress: () => void run() },
    ]);
  };

  /** Bekleyen üretici davetini geri al: sunucuda sözleşme sonlanır, kullanıcı artık kabul edemez. */
  const cancelCreatorInvite = (membershipId: string) =>
    void update(
      membershipId,
      'terminate',
      {
        title: t('agency.creators.cancelInvite'),
        body: t('agency.creators.cancelInviteConfirm'),
        confirmLabel: t('agency.creators.cancelInvite'),
      },
      'agency.creators.inviteCancelled'
    );

  const openAgreement = (kind: 'agency' | 'creator') => {
    router.push(
      agencyId
        ? { pathname: '/agency/agreements', params: { agencyId, kind } }
        : { pathname: '/agency/agreements', params: { kind } }
    );
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewTeam) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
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

  const canManage = capabilities.manageCreators;
  const hasUnplannedCreator = creators.some(
    (creator) =>
      ['active', 'paused'].includes(creator.creator_status) &&
      !creator.effective_plan &&
      !creator.commission_plan
  );

  return (
    <Screen scroll>
      <BackHeader title={t('agency.creators.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.creators.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}

        {canManage ? (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              {t('agency.creators.inviteTitle')}
            </AppText>
            {agencyId ? (
              <InviteUserSearch
                agencyId={agencyId}
                label={t('agency.creators.username')}
                value={username}
                onChangeText={(value) => {
                  setUsername(value);
                  setInviteError(null);
                }}
                error={inviteError ?? undefined}
              />
            ) : null}
            <Checkbox
              checked={exclusive}
              onToggle={() => setExclusive((value) => !value)}
              label={`${t('agency.creators.exclusive')} — ${t('agency.creators.exclusiveHint')}`}
            />
            <Button
              label={t('agency.creators.invite')}
              onPress={() => void sendInvite()}
              loading={inviteBusy}
              disabled={!username.trim()}
            />
          </Card>
        ) : (
          <Notice tone="info" message={t('agency.creators.onlyManagers')} />
        )}

        <SectionHeader icon='star-outline' title={t('agency.creators.title')} />
        {hasUnplannedCreator ? <Notice tone="info" message={t('agency.creators.noPlan')} /> : null}
        {loading && !data ? <LoadingBlock /> : null}
        {data && creators.length === 0 ? <EmptyState icon="star-outline" title={t('agency.creators.empty')} /> : null}

        {creators.map((creator) => (
          <Card key={creator.membership_id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {creator.username ? `@${creator.username}` : creator.creator_user_id.slice(0, 8)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {creator.country_code ?? '—'}
                  {creator.start_date ? ` · ${dateLabel(creator.start_date, locale)}` : ''}
                </AppText>
              </View>
              <StatusBadge
                status={creator.creator_status}
                keys={CREATOR_STATUS_KEYS}
                tones={CREATOR_STATUS_TONES}
              />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.revenue30')}: {money(creator.revenue_30d_usd_minor, 'USD', locale)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.commission30')}:{' '}
                {money(creator.agency_commission_30d_minor, creator.commission_currency ?? 'USD', locale)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {creator.exclusive ? t('agency.creators.exclusiveYes') : t('agency.creators.exclusiveNo')}
              </AppText>
              {creator.effective_plan ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.plan')}: {creator.effective_plan.name}
                </AppText>
              ) : creator.commission_plan ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.plan')}: {creator.commission_plan.name}
                </AppText>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.gifts30d')}: {creator.gifts_30d_count} ({creator.gifts_30d_coins}{' '}
                {t('wallet.coinUnit')})
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.calls30d')}: {creator.calls_30d}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.creators.minutes30d')}: {creator.minutes_30d}
              </AppText>
            </View>

            {/* İçerik geçmişi: hikâye ve canlı yayın. Sunucu alanı yeni olduğu
                için eski sürümde gelmez; o durumda bölüm hiç çizilmez. */}
            {creator.stories_all !== undefined && creator.live_minutes_all !== undefined ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.stories30d')}:{' '}
                  {numericIsolate(numberLabel(creator.stories_30d ?? 0, locale))} ·{' '}
                  {t('agency.creators.storiesAll')}:{' '}
                  {numericIsolate(numberLabel(creator.stories_all ?? 0, locale))}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.live30d')}:{' '}
                  {numericIsolate(
                    t('agency.creators.minutesShort', {
                      minutes: numberLabel(creator.live_minutes_30d ?? 0, locale),
                    })
                  )}{' '}
                  · {numericIsolate(numberLabel(creator.lives_30d ?? 0, locale))}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.creators.liveAll')}:{' '}
                  {numericIsolate(
                    t('agency.creators.minutesShort', {
                      minutes: numberLabel(creator.live_minutes_all ?? 0, locale),
                    })
                  )}
                  {(creator.live_peak_viewers ?? 0) > 0
                    ? ` · ${t('agency.creators.livePeak')}: ${numericIsolate(
                        numberLabel(creator.live_peak_viewers ?? 0, locale)
                      )}`
                    : ''}
                </AppText>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                {t('agency.team.lastActive')}:{' '}
                {creator.last_active_at ? dateTimeLabel(creator.last_active_at, locale) : '—'}
              </AppText>
              {creator.creator_status !== 'terminated' && creator.creator_status !== 'rejected' ? (
                <Button
                  label={t('agency.team.message')}
                  variant="secondary"
                  loading={chatBusy === creator.creator_user_id}
                  onPress={() => void openChat(creator.creator_user_id)}
                />
              ) : null}
            </View>

            {canManage && !['terminated', 'rejected'].includes(creator.creator_status) ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {creator.creator_status === 'invited' || creator.creator_status === 'pending_acceptance' ? (
                  /* Bekleyen davet: tek işlem daveti iptal etmek. */
                  <Button
                    label={t('agency.creators.cancelInvite')}
                    variant="danger"
                    loading={busyId === creator.membership_id}
                    onPress={() => cancelCreatorInvite(creator.membership_id)}
                  />
                ) : (
                  <>
                    {creator.creator_status === 'paused' ? (
                      <Button
                        label={t('agency.creators.resume')}
                        variant="secondary"
                        loading={busyId === creator.membership_id}
                        onPress={() => void update(creator.membership_id, 'resume')}
                      />
                    ) : creator.creator_status === 'active' ? (
                      <Button
                        label={t('agency.creators.pause')}
                        variant="secondary"
                        loading={busyId === creator.membership_id}
                        onPress={() => void update(creator.membership_id, 'pause')}
                      />
                    ) : null}
                    <Button
                      label={t('agency.creators.terminate')}
                      variant="danger"
                      onPress={() => void update(creator.membership_id, 'terminate')}
                    />
                  </>
                )}
              </View>
            ) : null}
          </Card>
        ))}

        {/* Sözleşmeler: davet formunun içinde buton değil; listenin altında
            tek tek dizilir. Satıra dokununca sözleşme doğrudan açılır,
            onay istenmez. */}
        <SectionHeader icon="document-text-outline" title={t('agency.agreements.title')} />
        {(
          [
            { kind: 'agency' as const, label: t('agency.agreements.agency') },
            { kind: 'creator' as const, label: t('agency.agreements.creator') },
          ]
        ).map(({ kind, label }) => (
          <Card key={kind} onPress={() => openAgreement(kind)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="document-text-outline" size={17} color={colors.accent} />
              </View>
              <AppText variant="body" style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>
                {label}
              </AppText>
              <Ionicons
                name={isRTL ? 'chevron-back' : 'chevron-forward'}
                size={18}
                color={colors.muted}
              />
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
