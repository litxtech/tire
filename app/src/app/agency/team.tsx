import { FeatureGuard } from '@/features/featureControls';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import {
  AppText,
  Avatar,
  BackHeader,
  Button,
  Card,
  Notice,
  Screen,
} from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { AgencyMetricTile, AgencySectionTitle, AgencyTileGrid } from '@/features/agency/kit';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchAgencyCreators,
  fetchAgencyTeam,
  inviteAgencyMember,
  updateAgencyMember,
} from '@/features/agency/api';
import { InviteUserSearch } from '@/features/agency/InviteUserSearch';
import { dateLabel, dateTimeLabel, money } from '@/features/agency/format';
import { startDirectConversation } from '@/features/messages/api';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_ROLE_KEYS, MEMBER_STATUS_KEYS, MEMBER_STATUS_TONES } from '@/features/agency/labels';
import type { AgencyRole } from '@/features/agency/types';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PillButton,
  RoleBadge,
  StatusBadge,
  StatusPill,
} from '@/features/agency/ui';

const ASSIGNABLE_ROLES: AgencyRole[] = ['admin', 'manager', 'representative', 'finance', 'viewer'];

/**
 * Ekip ekranı.
 *
 * Sıra bilinçli: önce ekibin nabzı (metrik şeridi), sonra tek bir davet kartı,
 * en sonra üyelerin listesi. Burada yalnızca ekip üyesi (rol ataması) davet
 * edilir; içerik üreticisi daveti Üreticiler ekranındadır. Bekleyen davetler
 * "Daveti iptal et" ile geri alınabilir (sunucuda üye removed olur).
 */
export default function AgencyTeamScreen() {
  return (
    <FeatureGuard feature="agency.team">
      <AgencyTeamScreenInner />
    </FeatureGuard>
  );
}

function AgencyTeamScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, me, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const canInviteStaff = capabilities.manageTeam;
  const canInviteCreator = capabilities.manageCreators;

  const loader = useCallback(async () => {
    if (!agencyId) return { members: [], creators: [] };
    const [members, creators] = await Promise.all([
      fetchAgencyTeam(agencyId),
      fetchAgencyCreators(agencyId).catch(() => []),
    ]);
    return { members, creators };
  }, [agencyId]);
  const { data, loading, error, reload } = useAgencyResource(loader);

  const members = useMemo(() => data?.members ?? [], [data]);
  const creators = useMemo(() => data?.creators ?? [], [data]);

  const [username, setUsername] = useState('');
  const [inviteRole, setInviteRole] = useState<AgencyRole>('representative');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<AgencyRole>('viewer');
  const [busyMember, setBusyMember] = useState<string | null>(null);
  const [chatBusy, setChatBusy] = useState<string | null>(null);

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

  const runMemberAction = async (
    memberId: string,
    action: 'suspend' | 'reactivate' | 'remove' | 'change_role',
    role?: AgencyRole,
    noticeKey: TranslationKey = 'agency.team.memberUpdated'
  ) => {
    setBusyMember(memberId);
    setNotice(null);
    try {
      await updateAgencyMember(memberId, action, role);
      setNotice(t(noticeKey));
      setEditing(null);
      await reload();
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusyMember(null);
    }
  };

  const confirmRemove = (memberId: string) => {
    Alert.alert(t('agency.team.remove'), t('agency.team.removeConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('agency.team.remove'),
        style: 'destructive',
        onPress: () => void runMemberAction(memberId, 'remove'),
      },
    ]);
  };

  /** Bekleyen daveti geri al: sunucuda üye 'removed' olur, kullanıcı artık katılamaz. */
  const confirmCancelInvite = (memberId: string) => {
    Alert.alert(t('agency.team.cancelInvite'), t('agency.team.cancelInviteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('agency.team.cancelInvite'),
        style: 'destructive',
        onPress: () => void runMemberAction(memberId, 'remove', undefined, 'agency.team.inviteCancelled'),
      },
    ]);
  };

  const sendInvite = async () => {
    if (!agencyId || !username.trim()) return;
    setInviteBusy(true);
    setInviteError(null);
    setNotice(null);
    try {
      await inviteAgencyMember(agencyId, username.trim().replace(/^@/, ''), inviteRole);
      setUsername('');
      setNotice(t('agency.team.inviteSent'));
      await reload();
    } catch (err) {
      setInviteError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setInviteBusy(false);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll tab="team">
        <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll tab="team">
        <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewTeam) {
    return (
      <Screen scroll tab="team">
        <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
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

  const activeCount = members.filter((member) => member.status === 'active').length;
  const invitedCount = members.filter((member) => member.status === 'invited').length;

  return (
    <Screen scroll tab="team">
      <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.team.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}

        <AgencyTileGrid>
          <AgencyMetricTile icon="people-outline" label={t('agency.team.statMembers')} value={String(members.length)} />
          <AgencyMetricTile
            icon="pulse-outline"
            label={t('agency.team.statActive')}
            value={String(activeCount)}
            tone="success"
          />
          <AgencyMetricTile
            icon="hourglass-outline"
            label={t('agency.team.statPending')}
            value={String(invitedCount)}
            tone={invitedCount > 0 ? 'warning' : 'default'}
          />
          <AgencyMetricTile
            icon="videocam-outline"
            label={t('agency.team.statCreators')}
            value={String(creators.length)}
            tone="accent"
            onPress={() => router.push('/agency/creators')}
          />
        </AgencyTileGrid>

        {canInviteStaff ? (
          <Card style={{ gap: spacing.md }}>
            <AgencySectionTitle icon="person-add-outline" title={t('agency.team.inviteTitle')} />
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
            <Button
              label={t('agency.team.send')}
              onPress={() => void sendInvite()}
              loading={inviteBusy}
              disabled={!username.trim()}
            />
          </Card>
        ) : null}

        <AgencySectionTitle
          icon="people-outline"
          title={`${t('agency.team.membersTitle')} · ${members.length}`}
          actionLabel={canInviteCreator ? t('agency.team.creatorsAction') : undefined}
          onAction={canInviteCreator ? () => router.push('/agency/creators') : undefined}
        />
        {loading && !data ? <LoadingBlock /> : null}
        {!loading && members.length === 0 ? <EmptyState icon="people-outline" title={t('agency.team.empty')} /> : null}

        {members.map((member) => {
          const canManage = capabilities.manageTeam && member.role !== 'owner' && member.user_id !== me?.user_id;
          const isSelf = member.user_id === me?.user_id;
          return (
            <Card key={member.member_id} style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
                <Avatar
                  uri={member.avatar_url}
                  name={member.username}
                  userId={member.user_id}
                  size={44}
                  onPress={isSelf ? undefined : () => void openChat(member.user_id)}
                />
                <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '800' }}>
                    {member.username ? `@${member.username}` : member.user_id.slice(0, 8)}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {[member.country_code, dateLabel(member.joined_at ?? member.created_at, locale)]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                  <StatusBadge status={member.status} keys={MEMBER_STATUS_KEYS} tones={MEMBER_STATUS_TONES} />
                  <RoleBadge role={member.role} />
                </View>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="small" color={colors.muted} style={{ flex: 1 }} numberOfLines={1}>
                  {t('agency.team.lastActive')}:{' '}
                  {member.last_active_at ? dateTimeLabel(member.last_active_at, locale) : '—'}
                </AppText>
                {!isSelf ? (
                  <PillButton
                    label={t('agency.team.message')}
                    icon="chatbubble-ellipses-outline"
                    loading={chatBusy === member.user_id}
                    onPress={() => void openChat(member.user_id)}
                  />
                ) : null}
              </View>

              {member.representative_code ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <StatusPill label={`${t('agency.team.repCode')}: ${member.representative_code}`} icon="barcode-outline" />
                  <StatusPill label={`${t('agency.team.attributions')}: ${member.attributions}`} icon="link-outline" />
                  <StatusPill label={`${t('agency.team.qualified')}: ${member.qualified}`} icon="checkmark-done-outline" />
                  <StatusPill
                    label={`${t('agency.team.commission')}: ${money(
                      member.commission_total,
                      member.commission_currency ?? 'USD',
                      locale,
                    )}`}
                    icon="cash-outline"
                    tone="success"
                  />
                </View>
              ) : null}

              {canManage ? (
                <View style={{ gap: spacing.sm }}>
                  {member.status === 'invited' ? (
                    /* Bekleyen davet: rol/askı anlamsız, tek işlem daveti iptal etmek. */
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <PillButton
                        label={t('agency.team.cancelInvite')}
                        icon="close-circle-outline"
                        tone="danger"
                        loading={busyMember === member.member_id}
                        onPress={() => confirmCancelInvite(member.member_id)}
                      />
                    </View>
                  ) : editing === member.member_id ? (
                    <View style={{ gap: spacing.sm }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                        {ASSIGNABLE_ROLES.map((role) => (
                          <ChoiceChip
                            key={role}
                            label={t(AGENCY_ROLE_KEYS[role])}
                            active={editRole === role}
                            onPress={() => setEditRole(role)}
                          />
                        ))}
                      </View>
                      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                        <Button
                          label={t('common.save')}
                          style={{ flex: 1 }}
                          loading={busyMember === member.member_id}
                          onPress={() => void runMemberAction(member.member_id, 'change_role', editRole)}
                        />
                        <Button
                          label={t('common.cancel')}
                          variant="secondary"
                          style={{ flex: 1 }}
                          onPress={() => setEditing(null)}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <PillButton
                        label={t('agency.team.changeRole')}
                        icon="swap-horizontal-outline"
                        tone="neutral"
                        onPress={() => {
                          setEditing(member.member_id);
                          setEditRole(member.role === 'owner' ? 'admin' : member.role);
                        }}
                      />
                      {member.status === 'suspended' ? (
                        <PillButton
                          label={t('agency.team.reactivate')}
                          icon="play-circle-outline"
                          tone="success"
                          loading={busyMember === member.member_id}
                          onPress={() => void runMemberAction(member.member_id, 'reactivate')}
                        />
                      ) : (
                        <PillButton
                          label={t('agency.team.suspend')}
                          icon="pause-circle-outline"
                          tone="warning"
                          loading={busyMember === member.member_id}
                          onPress={() => void runMemberAction(member.member_id, 'suspend')}
                        />
                      )}
                      <PillButton
                        label={t('agency.team.remove')}
                        icon="person-remove-outline"
                        tone="danger"
                        onPress={() => confirmRemove(member.member_id)}
                      />
                    </View>
                  )}
                </View>
              ) : null}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
