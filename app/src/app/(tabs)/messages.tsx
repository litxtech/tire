import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { ConversationRow } from '@/features/messages/components/ConversationRow';
import { SheetAction } from '@/features/messages/components/SheetAction';
import type { ConversationSummary } from '@/features/messages/types';
import { peerName } from '@/features/messages/utils';
import { useConversations } from '@/features/messages/useConversations';

type Tab = 'all' | 'archived';

export default function MessagesScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { items, loading, refreshing, error, refresh, setFlags, markUnread } = useConversations();

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [actionItem, setActionItem] = useState<ConversationSummary | null>(null);

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items
      .filter((item) => (tab === 'archived' ? item.archived : !item.archived))
      .filter((item) => {
        if (!needle) return true;
        return (
          peerName(item.peer).toLowerCase().includes(needle) ||
          item.peer.username.toLowerCase().includes(needle) ||
          (item.lastMessagePreview ?? '').toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (
          new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime()
        );
      });
  }, [items, query, tab]);

  if (authLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, paddingHorizontal: spacing.xl }}>
          <PageHeader title={t('messages.title')} subtitle={t('messages.subtitle')} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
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
              <Ionicons name="chatbubble-ellipses-outline" size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('messages.signInTitle')}
            </AppText>
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ textAlign: 'center', maxWidth: 280 }}
            >
              {t('messages.signInBody')}
            </AppText>
            <Button
              label={t('calls.signIn')}
              onPress={() => router.push('/login')}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const emptyKey: TranslationKey =
    tab === 'archived' ? 'messages.emptyArchivedTitle' : 'messages.emptyTitle';
  const emptyBodyKey: TranslationKey =
    tab === 'archived' ? 'messages.emptyArchivedBody' : 'messages.emptyBody';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <PageHeader title={t('messages.title')} subtitle={t('messages.subtitle')} />

        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={t('messages.searchPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ height: 44 }}
        />

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
          {(['all', 'archived'] as Tab[]).map((value) => {
            const active = tab === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                onPress={() => setTab(value)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: 6,
                  borderRadius: radius.full,
                  backgroundColor: active ? colors.text : colors.surface,
                }}
              >
                <AppText variant="caption" color={active ? colors.onPrimary : colors.textSecondary}>
                  {value === 'all' ? t('messages.all') : t('messages.archived')}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.xl, marginTop: spacing.md }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="caption" color={colors.muted}>
            {t('common.loading')}
          </AppText>
        </View>
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xl,
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} />
          }
          renderItem={({ item }) => (
            <ConversationRow
              conversation={item}
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
              onLongPress={() => setActionItem(item)}
            />
          )}
          ListEmptyComponent={
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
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
                <Ionicons
                  name={tab === 'archived' ? 'archive-outline' : 'chatbubble-ellipses-outline'}
                  size={30}
                  color={colors.muted}
                />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center' }}>
                {t(emptyKey)}
              </AppText>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ textAlign: 'center', maxWidth: 280 }}
              >
                {t(emptyBodyKey)}
              </AppText>
            </View>
          }
        />
      )}

      <BottomSheet
        visible={Boolean(actionItem)}
        title={actionItem ? peerName(actionItem.peer) : undefined}
        onClose={() => setActionItem(null)}
      >
        {actionItem ? (
          <>
            <SheetAction
              icon={actionItem.pinned ? 'pin-outline' : 'pin'}
              label={actionItem.pinned ? t('messages.unpin') : t('messages.pin')}
              onPress={() => {
                void setFlags(actionItem.id, { pinned: !actionItem.pinned });
                setActionItem(null);
              }}
            />
            <SheetAction
              icon={actionItem.muted ? 'notifications-outline' : 'notifications-off-outline'}
              label={actionItem.muted ? t('messages.unmute') : t('messages.mute')}
              onPress={() => {
                void setFlags(actionItem.id, { muted: !actionItem.muted });
                setActionItem(null);
              }}
            />
            <SheetAction
              icon={actionItem.archived ? 'arrow-up-circle-outline' : 'archive-outline'}
              label={actionItem.archived ? t('messages.unarchive') : t('messages.archive')}
              onPress={() => {
                void setFlags(actionItem.id, { archived: !actionItem.archived });
                setActionItem(null);
              }}
            />
            <SheetAction
              icon="mail-unread-outline"
              label={t('messages.markUnread')}
              onPress={() => {
                void markUnread(actionItem.id);
                setActionItem(null);
              }}
            />
          </>
        ) : null}
      </BottomSheet>
    </SafeAreaView>
  );
}
