import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState, memo, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/features/featureControls';
import { listConversations } from '@/features/messages/api';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { createRoom, joinRoomByCode } from '@/features/messages/rooms';
import { useCreateMemberSearch, type GroupMemberCandidate } from '@/features/messages/useCreateMemberSearch';
import type { ConversationSummary } from '@/features/messages/types';
import { CAPS_PREVIEW_MARKER } from '@/features/stickers/types';
import { uploadMedia } from '@/features/media/upload';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

/**
 * Oda listesi (§11.6 ana hat).
 *
 * Liste ayrı bir sorgu değiliz: odalar `list_conversations` içindeki
 * `kind !== 'direct'` satırlarıdır, yani her satır zaten sunucu politikasının
 * (`messaging_room_of`) çıktısıdır. Yeni oda yalnızca iki yolla gelir:
 * oluştur (`group_create`) veya davet koduyla katıl (`group_join_by_code`).
 */

type Sheet = 'none' | 'create' | 'join';

function stampOf(value: string | null, formatTime: (iso: string) => string, formatShortDate: (iso: string) => string): string {
  if (!value) return '';
  return new Date(value).toDateString() === new Date().toDateString()
    ? formatTime(value)
    : formatShortDate(value);
}

const RoomRow = memo(function RoomRow({
  item,
  onPress,
}: {
  item: ConversationSummary;
  onPress: (item: ConversationSummary) => void;
}) {
  const { t, formatTime, formatShortDate } = useI18n();
  const room = item.room;
  const title = room?.title?.trim() || t('rooms.title');
  const unread = item.unreadCount > 0;
  const isAgency = room?.kind === 'agency';
  const roleKey: TranslationKey | null =
    room?.role === 'owner'
      ? 'rooms.roleOwner'
      : room?.role === 'admin'
        ? 'rooms.roleAdmin'
        : room?.role === 'guest'
          ? 'rooms.roleGuest'
          : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => onPress(item)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.xs,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Avatar uri={room?.avatarUrl ?? room?.agencyLogoUrl ?? null} name={title} size={48} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <AppText
            variant="body"
            style={{ fontWeight: unread ? '700' : '600', flexShrink: 1 }}
            numberOfLines={1}
          >
            {title}
          </AppText>
          {isAgency ? <Badge label={t('rooms.badgeAgency')} tone="accent" /> : null}
          {room?.isPlatform ? <Badge label={t('rooms.badgePlatform')} tone="success" /> : null}
          <View style={{ flex: 1 }} />
          {stampOf(item.lastMessageAt, formatTime, formatShortDate) ? (
            <AppText variant="small" color={unread ? colors.accent : colors.muted}>
              {stampOf(item.lastMessageAt, formatTime, formatShortDate)}
            </AppText>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="people-outline" size={13} color={colors.muted} />
            <AppText variant="small" color={colors.muted}>
              {t('rooms.members', { count: room?.memberCount ?? 0 })}
            </AppText>
          </View>
          {roleKey ? (
            <AppText variant="small" color={colors.textSecondary}>
              {t(roleKey)}
            </AppText>
          ) : null}
          {item.archived ? (
            <AppText variant="small" color={colors.muted}>
              {t('rooms.badgeArchived')}
            </AppText>
          ) : null}
          <View style={{ flex: 1 }} />
          {unread ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                borderRadius: radius.full,
                paddingHorizontal: 5,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="small" color={colors.onPrimary}>
                {item.unreadCount > 99 ? '99+' : item.unreadCount}
              </AppText>
            </View>
          ) : null}
        </View>
        {item.lastMessagePreview ? (
          <AppText
            variant="caption"
            color={unread ? colors.textSecondary : colors.muted}
            numberOfLines={1}
          >
            {item.lastMessagePreview === CAPS_PREVIEW_MARKER
              ? t('messages.previewCaps')
              : item.lastMessagePreview}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
});

export default function RoomsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const groupsOn = useFeature('chat.groups');
  const { user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [sheet, setSheet] = useState<Sheet>('none');
  const [title, setTitle] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [firstMessage, setFirstMessage] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<GroupMemberCandidate[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<TranslationKey | null>(null);
  /** Oda oluşturma sheet'inin kaydırıcısı; alt alana odaklanınca kullanılır. */
  const createSheetScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Yeni bireysel grup kurarken üye seçimi: mevcut oda olmadığı için kişi
  // araması `group_member_search` üzerinden tüm aktif hesaplardan gelir.
  const memberSearch = useCreateMemberSearch(memberQuery, sheet === 'create', user?.id ?? null);

  const load = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!options.silent) setLoading(true);
      try {
        const rows = await listConversations(undefined, { includeBadges: false });
        setItems(rows.filter((row) => row.kind !== 'direct'));
        setError(null);
      } catch (loadError) {
        setError((loadError as { messageKey?: TranslationKey }).messageKey ?? 'rooms.loadFailed');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      if (!user || authLoading) return;
      void load({ silent: items.length > 0 });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, user, authLoading])
  );

  const openRoom = useCallback(
    (item: ConversationSummary) => {
      router.push({ pathname: '/rooms/[id]', params: { id: item.id } });
    },
    [router]
  );

  const rooms = useMemo(() => items, [items]);

  function openCreateSheet() {
    setMemberQuery('');
    setSelectedMembers([]);
    setFormError(null);
    setSheet('create');
  }

  function closeSheet() {
    setSheet('none');
    setFormError(null);
    setBusy(false);
  }

  function toggleSelectedMember(candidate: GroupMemberCandidate) {
    setSelectedMembers((current) =>
      current.some((member) => member.id === candidate.id)
        ? current.filter((member) => member.id !== candidate.id)
        : [...current, candidate]
    );
  }

  function candidateName(candidate: Pick<GroupMemberCandidate, 'displayName' | 'username'>): string {
    const name = (candidate.displayName ?? '').trim();
    if (name) return name;
    return candidate.username ? `@${candidate.username}` : '—';
  }

  async function handlePickRoomPhoto() {
    if (!user || avatarBusy) return;
    setFormError(null);
    setAvatarBusy(true);
    try {
      const picked = await pickAvatar();
      if (picked.status === 'cancelled') return;
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      setAvatarUrl(uploaded.url);
    } catch (pickError) {
      if (pickError instanceof AvatarPickError) {
        setFormError(
          pickError.code === 'permission'
            ? 'profile.avatar.permission'
            : pickError.code === 'size'
              ? 'errors.fileTooLarge'
              : 'errors.fileType'
        );
      } else {
        setFormError(
          (pickError as { messageKey?: TranslationKey }).messageKey ?? 'errors.uploadFailed'
        );
      }
    } finally {
      setAvatarBusy(false);
    }
  }

  async function submitCreate() {
    const trimmed = title.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const result = await createRoom({
        title: trimmed,
        avatarUrl: avatarUrl ?? undefined,
        memberIds: selectedMembers.map((member) => member.id),
        firstMessage: firstMessage.trim() ? firstMessage.trim() : null,
      });
      setTitle('');
      setAvatarUrl(null);
      setFirstMessage('');
      setMemberQuery('');
      setSelectedMembers([]);
      closeSheet();
      if (result.conversationId) {
        router.push({ pathname: '/rooms/[id]', params: { id: result.conversationId } });
      } else {
        void load({ silent: true });
      }
    } catch (createError) {
      setFormError(
        (createError as { messageKey?: TranslationKey }).messageKey ?? 'rooms.createFailed'
      );
      setBusy(false);
    }
  }

  async function submitJoin() {
    const trimmed = code.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const result = await joinRoomByCode(trimmed);
      setCode('');
      closeSheet();
      if (result.conversationId) {
        router.push({ pathname: '/rooms/[id]', params: { id: result.conversationId } });
      } else {
        void load({ silent: true });
      }
    } catch (joinError) {
      setFormError(
        (joinError as { messageKey?: TranslationKey }).messageKey ?? 'rooms.joinFailed'
      );
      setBusy(false);
    }
  }

  if (!groupsOn) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md }}>
          <BackHeader title={t('rooms.title')} fallbackHref="/(tabs)/messages" />
          <Notice tone="info" message={t('rooms.featureDisabled')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={t('rooms.title')}
          subtitle={t('rooms.subtitle')}
          fallbackHref="/(tabs)/messages"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('rooms.createRoom')}
              hitSlop={8}
              onPress={openCreateSheet}
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="add" size={22} color={colors.text} />
            </Pressable>
          }
        />
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.xl, gap: spacing.sm }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load()} />
        </View>
      ) : null}

      {loading ? (
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.lg }}>
          {[0, 1, 2].map((slot) => (
            <View key={slot} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface }} />
              <View style={{ flex: 1, gap: 8 }}>
                <View style={{ width: '40%', height: 13, borderRadius: 7, backgroundColor: colors.surface }} />
                <View style={{ width: '65%', height: 10, borderRadius: 5, backgroundColor: colors.surface }} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(item) => item.id}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load({ silent: true });
              }}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item }) => <RoomRow item={item} onPress={openRoom} />}
          ListEmptyComponent={
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
              }}
            >
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="people-outline" size={30} color={colors.muted} />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t('rooms.emptyTitle')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 300 }}>
                {t('rooms.emptyBody')}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                <Button label={t('rooms.createRoom')} variant="secondary" onPress={openCreateSheet} />
                <Button label={t('rooms.joinRoom')} onPress={() => setSheet('join')} />
              </View>
            </View>
          }
          ListFooterComponent={
            rooms.length > 0 ? (
              <View style={{ paddingTop: spacing.lg, gap: spacing.sm }}>
                <Button label={t('rooms.joinRoom')} variant="ghost" onPress={() => setSheet('join')} />
              </View>
            ) : undefined
          }
        />
      )}

      <BottomSheet
        visible={sheet === 'create'}
        title={t('rooms.createHeading')}
        onClose={closeSheet}
        scrollable
        scrollRef={createSheetScroll}
      >
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {t('rooms.createHint')}
        </AppText>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            marginBottom: spacing.md,
          }}
        >
          <Avatar uri={avatarUrl} name={title.trim() || t('rooms.title')} size={58} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('rooms.roomPhoto')}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
              <Button
                label={
                  avatarBusy
                    ? t('autoMessage.uploading')
                    : avatarUrl
                      ? t('profile.avatar.change')
                      : t('profile.avatar.ctaButton')
                }
                variant="secondary"
                onPress={() => void handlePickRoomPhoto()}
                disabled={avatarBusy || !user}
                style={{ minHeight: 36, paddingHorizontal: spacing.md }}
              />
              {avatarUrl ? (
                <Button
                  label={t('profile.avatar.remove')}
                  variant="ghost"
                  onPress={() => setAvatarUrl(null)}
                  disabled={avatarBusy}
                  style={{ minHeight: 36 }}
                />
              ) : null}
            </View>
          </View>
        </View>
        <Input
          label={t('rooms.roomNameLabel')}
          value={title}
          onChangeText={setTitle}
          placeholder={t('rooms.roomNamePlaceholder')}
          maxLength={60}
          autoCorrect={false}
        />
        <View style={{ marginBottom: spacing.md }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>
            {t('rooms.membersTitle')}
          </AppText>
          {selectedMembers.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm }}>
              {selectedMembers.map((member) => (
                <Pressable
                  key={member.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('common.remove')} ${candidateName(member)}`}
                  onPress={() => toggleSelectedMember(member)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingLeft: 4,
                    paddingRight: 8,
                    paddingVertical: 4,
                    borderRadius: radius.full,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Avatar uri={member.avatarUrl} name={candidateName(member)} size={22} userId={member.id} />
                  <AppText variant="small" numberOfLines={1} style={{ maxWidth: 140 }}>
                    {candidateName(member)}
                  </AppText>
                  <Ionicons name="close" size={13} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <Input
            value={memberQuery}
            onChangeText={setMemberQuery}
            placeholder={t('rooms.searchMembersPlaceholder')}
            autoCorrect={false}
            autoCapitalize="none"
            style={{ height: 42 }}
          />
          {memberQuery.trim().length >= 2 ? (
            memberSearch.loading ? (
              <View style={{ paddingVertical: spacing.md, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : memberSearch.error ? (
              <View style={{ marginTop: spacing.sm }}>
                <Notice tone="error" message={t(memberSearch.error)} />
              </View>
            ) : memberSearch.items.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.sm }}>
                {t('rooms.noUserFound')}
              </AppText>
            ) : (
              <View style={{ marginTop: spacing.xs }}>
                {memberSearch.items.slice(0, 8).map((candidate) => {
                  const selected = selectedMembers.some((member) => member.id === candidate.id);
                  return (
                    <Pressable
                      key={candidate.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => toggleSelectedMember(candidate)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingVertical: 7,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Avatar
                        uri={candidate.avatarUrl}
                        name={candidateName(candidate)}
                        size={34}
                        userId={candidate.id}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                          {candidateName(candidate)}
                        </AppText>
                        {candidate.username ? (
                          <AppText variant="small" color={colors.muted} numberOfLines={1}>
                            @{candidate.username}
                          </AppText>
                        ) : null}
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'add-circle-outline'}
                        size={22}
                        color={selected ? colors.accent : colors.muted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )
          ) : (
            <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.xs }}>
              {t('rooms.searchUsersHint')}
            </AppText>
          )}
        </View>
        <Input
          label={t('rooms.firstMessageLabel')}
          value={firstMessage}
          onChangeText={setFirstMessage}
          placeholder={t('rooms.firstMessagePlaceholder')}
          multiline
          maxLength={4000}
          style={{ minHeight: 72, textAlignVertical: 'top' }}
          onFocus={() => {
            // Kaldırma pozu klavye yerleştikten sonra alınıyor; ekranlarda
            // kullanılan scrollRef + scrollToEnd alışının aynısı burada da
            // gerekiyor — küçük cihazlarda çok satırlı alan kaldırılmış
            // sheet'in içinde de klavyenin altında kalabiliyor.
            setTimeout(() => createSheetScroll.current?.scrollToEnd({ animated: true }), 250);
          }}
        />
        {formError ? <Notice tone="error" message={t(formError)} /> : null}
        <Button
          label={t('rooms.createAction')}
          onPress={() => void submitCreate()}
          loading={busy}
          disabled={!title.trim()}
          style={{ marginTop: spacing.sm }}
        />
      </BottomSheet>

      <BottomSheet visible={sheet === 'join'} title={t('rooms.joinHeading')} onClose={closeSheet}>
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {t('rooms.joinHint')}
        </AppText>
        <Input
          label={t('rooms.codeLabel')}
          value={code}
          onChangeText={(value) => setCode(value.toUpperCase())}
          placeholder={t('rooms.codePlaceholder')}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={32}
        />
        {formError ? <Notice tone="error" message={t(formError)} /> : null}
        <Button
          label={t('rooms.joinAction')}
          onPress={() => void submitJoin()}
          loading={busy}
          disabled={!code.trim()}
          style={{ marginTop: spacing.sm }}
        />
      </BottomSheet>

      {authLoading ? (
        <View style={{ position: 'absolute', top: spacing.xl, alignSelf: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
