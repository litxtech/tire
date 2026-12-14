import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyTeam, inviteAgencyMember, updateAgencyMember } from '@/features/agency/api';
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
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

const ASSIGNABLE_ROLES: AgencyRole[] = ['admin', 'manager', 'representative', 'finance', 'viewer'];

export default function AgencyTeamScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, me, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(async () => (agencyId ? fetchAgencyTeam(agencyId) : []), [agencyId]);
  const { data, loading, error, reload } = useAgencyResource(loader);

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
    role?: AgencyRole
  ) => {
    setBusyMember(memberId);
    setNotice(null);
    try {
      await updateAgencyMember(memberId, action, role);
      setNotice(t('agency.team.memberUpdated'));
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
      <Screen scroll>
        <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewTeam) {
    return (
      <Screen scroll>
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

  return (
    <Screen scroll>
      <BackHeader title={t('agency.team.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.team.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}

        {capabilities.manageTeam ? (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              {t('agency.team.inviteTitle')}
            </AppText>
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

        <SectionHeader title={t('agency.team.title')} />
        {loading && !data ? <LoadingBlock /> : null}
        {data && data.length === 0 ? <EmptyState icon="people-outline" title={t('agency.team.empty')} /> : null}

        {(data ?? []).map((member) => {
          const canManage = capabilities.manageTeam && member.role !== 'owner' && member.user_id !== me?.user_id;
          return (
            <Card key={member.member_id} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                    {member.username ? `@${member.username}` : member.user_id.slice(0, 8)}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {member.country_code ?? '—'} · {dateLabel(member.joined_at ?? member.created_at, locale)}
                  </AppText>
                </View>
                <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                  {t(AGENCY_ROLE_KEYS[member.role])}
                </AppText>
                <StatusBadge status={member.status} keys={MEMBER_STATUS_KEYS} tones={MEMBER_STATUS_TONES} />
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                  {t('agency.team.lastActive')}:{' '}
                  {member.last_active_at ? dateTimeLabel(member.last_active_at, locale) : '—'}
                </AppText>
                {member.user_id !== me?.user_id ? (
                  <Button
                    label={t('agency.team.message')}
                    variant="secondary"
                    loading={chatBusy === member.user_id}
                    onPress={() => void openChat(member.user_id)}
                  />
                ) : null}
              </View>

              {member.representative_code ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.team.repCode')}: {member.representative_code}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.team.attributions')}: {member.attributions}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.team.qualified')}: {member.qualified}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.team.commission')}: {money(member.commission_total, member.commission_currency ?? 'USD', locale)}
                  </AppText>
                </View>
              ) : null}

              {canManage ? (
                <View style={{ gap: spacing.sm }}>
                  {editing === member.member_id ? (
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
                      <Button
                        label={t('agency.team.changeRole')}
                        variant="secondary"
                        onPress={() => {
                          setEditing(member.member_id);
                          setEditRole(member.role === 'owner' ? 'admin' : member.role);
                        }}
                      />
                      {member.status === 'suspended' ? (
                        <Button
                          label={t('agency.team.reactivate')}
                          variant="secondary"
                          loading={busyMember === member.member_id}
                          onPress={() => void runMemberAction(member.member_id, 'reactivate')}
                        />
                      ) : (
                        <Button
                          label={t('agency.team.suspend')}
                          variant="secondary"
                          loading={busyMember === member.member_id}
                          onPress={() => void runMemberAction(member.member_id, 'suspend')}
                        />
                      )}
                      <Button
                        label={t('agency.team.remove')}
                        variant="danger"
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
