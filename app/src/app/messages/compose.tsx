import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { startDirectConversation } from '@/features/messages/api';
import type { MessageContact } from '@/features/messages/contacts';
import { ContactRow } from '@/features/messages/components/ContactRow';
import { useContactSearch } from '@/features/messages/useContactSearch';
import { primeChatConversation } from '@/features/messages/useChat';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useI18n } from '@/i18n';

export default function NewMessageScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  // Yönetici hesaplar yeni sohbet ekranından kanıt alabilsin diye kilit yok.
  const isAdminAccount = useAdminAccount(user?.id ?? null);
  useScreenProtection(
    'messages:compose',
    Boolean(user) && !authLoading && !isAdminAccount,
    {
      surface: 'messages_compose',
    }
  );

  const [query, setQuery] = useState('');
  const [showAllPeople, setShowAllPeople] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);

  const searching = query.trim().length > 0;

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const { items, loading, error, reload } = useContactSearch(
    query,
    !searching && !showAllPeople,
    !searching,
    showAllPeople
  );

  const sectionTitle = searching
    ? t('messages.searchResults')
    : showAllPeople
      ? t('messages.suggestedPeople')
      : t('messages.suggestedWomen');

  const startingRef = useRef(false);
  const openChat = useCallback(async (contact: MessageContact) => {
    if (!user || startingRef.current) return;
    startingRef.current = true;
    setStartingId(contact.id);
    try {
      const conversationId = await startDirectConversation(contact.id);
      primeChatConversation(user.id, {
      kind: 'direct',
      room: null,
        id: conversationId,
        peer: {
          id: contact.id,
          username: contact.username,
          firstName: contact.firstName,
          lastName: contact.lastName,
          avatarUrl: contact.avatarUrl,
          countryCode: contact.countryCode,
          identityVerified: contact.identityVerified,
          identityGender: null,
          language: null,
        },
        online: contact.isOnline,
        lastSeenAt: contact.lastSeenAt,
        unreadCount: 0,
        pinned: false,
        archived: false,
        muted: false,
        lastReadAt: null,
        lastMessageAt: null,
        lastMessagePreview: null,
        lastMessageKind: null,
      });
      router.replace({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.startFailed'));
    } finally {
      startingRef.current = false;
      setStartingId(null);
    }
  }, [user, router, t]);

  function renderEmpty() {
    if (loading) {
      return (
        <View style={{ paddingTop: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      );
    }
    if (error) return undefined;
    const womenSuggestions = !searching && !showAllPeople;
    return (
      <View style={{ paddingTop: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="people-outline" size={28} color={colors.muted} />
        </View>
        <AppText variant="heading" style={{ textAlign: 'center' }}>
          {womenSuggestions ? t('messages.noWomenTitle') : t('messages.noContactsTitle')}
        </AppText>
        <AppText
          variant="caption"
          color={colors.textSecondary}
          style={{ textAlign: 'center', maxWidth: 280 }}
        >
          {womenSuggestions ? t('messages.noWomenBody') : t('messages.noContactsBody')}
        </AppText>
        {womenSuggestions ? (
          <Button
            label={t('messages.showAllPeople')}
            variant="secondary"
            onPress={() => setShowAllPeople(true)}
          />
        ) : null}
      </View>
    );
  }

  return (
    <Screen padded={false} edges={['top']}>
      <View style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: spacing.xl }}>
          <BackHeader title={t('messages.newMessage')} fallbackHref="/(tabs)/messages" />
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder={t('messages.contactSearchPlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            returnKeyType="search"
            style={{ height: 46 }}
          />
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
            {t('messages.composeSubtitle')}
          </AppText>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.sm,
              marginTop: spacing.lg,
              marginBottom: spacing.xs,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                {sectionTitle}
              </AppText>
              {loading && items.length > 0 ? (
                <ActivityIndicator size="small" color={colors.muted} />
              ) : null}
            </View>
            {!searching && !showAllPeople ? (
              <TextButton
                label={t('messages.showAllPeople')}
                onPress={() => setShowAllPeople(true)}
              />
            ) : null}
          </View>
        </View>

        {error ? (
          <View style={{ paddingHorizontal: spacing.xl, gap: spacing.sm, marginBottom: spacing.md }}>
            <Notice tone="error" message={t(error)} />
            <Button label={t('common.retry')} variant="secondary" onPress={reload} />
          </View>
        ) : null}

        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xxl,
            flexGrow: 1,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          renderItem={({ item }) => (
            <ContactRow
              contact={item}
              starting={startingId === item.id}
              onPress={openChat}
            />
          )}
          ListEmptyComponent={renderEmpty()}
        />
      </View>
    </Screen>
  );
}
