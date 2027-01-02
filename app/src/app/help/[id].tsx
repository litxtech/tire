import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  closeTicket,
  getMyTicket,
  replyToTicket,
  type SupportMessage,
  type SupportTicket,
} from '@/features/support/api';
import { SUPPORT_CATEGORY_META, SUPPORT_STATUS_META } from '@/features/support/meta';
import { useTicketTranslations } from '@/features/support/useTicketTranslations';
import { markSupportRepliesRead } from '@/features/support/unread';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import { useI18n } from '@/i18n';
import { FeatureGuard } from '@/features/featureControls';
import { DataError } from '@/services/dataErrors';

export default function TicketDetailScreen() {
  return (
    <FeatureGuard feature="support.ticket_detail" fallback="/help">
      <TicketDetailScreenInner />
    </FeatureGuard>
  );
}

function TicketDetailScreenInner() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, language, formatDateTime } = useI18n();
  const { refresh: refreshNotifications } = useNotifications();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const load = useCallback(
    async (initial = false) => {
      if (!id) return;
      try {
        const data = await getMyTicket(id);
        setTicket(data.ticket);
        setMessages(data.messages);
        setLoadError(null);
        // Yanıt görüntülendi: destek bildirimi ve profil noktası temizlenir.
        void markSupportRepliesRead(id)
          .then(() => refreshNotifications())
          .catch(() => {
            // Okundu işaretlenemezse nokta bir sonraki açılışta tekrar denenir.
          });
      } catch (err) {
        setLoadError(t(err instanceof DataError ? err.messageKey : 'help.loadFailed'));
      } finally {
        if (initial) setLoading(false);
      }
    },
    [id, refreshNotifications, t]
  );

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load])
  );

  // Yönetici yanıtları, sohbet ekranındaki gibi butonsuz ve otomatik olarak
  // kullanıcının diline çevrilir. Bekleme satırı çizilmez; çeviri hazır olunca
  // balonun altında yeşil tikle tek adımda görünür (iki aşamalı büyüme
  // sohbeti oynatıyordu).
  const { translations } = useTicketTranslations({
    ticketId: id ?? '',
    messages,
    language,
  });

  const send = async () => {
    const body = reply.trim();
    if (!id || !ticket || body.length === 0 || sending || ticket.status === 'closed') return;
    setSending(true);
    setActionError(null);
    try {
      await replyToTicket(id, body);
      setReply('');
      await load();
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    } catch (err) {
      setActionError(t(err instanceof DataError ? err.messageKey : 'help.replyFailed'));
    } finally {
      setSending(false);
    }
  };

  const close = () => {
    if (!id || closing) return;
    Alert.alert(t('help.closeTitle'), t('help.closeBody'), [
      { text: t('help.cancel'), style: 'cancel' },
      {
        text: t('help.close'),
        style: 'destructive',
        onPress: () => {
          setClosing(true);
          setActionError(null);
          closeTicket(id)
            .then(() => load())
            .catch((err) => {
              setActionError(t(err instanceof DataError ? err.messageKey : 'help.closeFailed'));
            })
            .finally(() => setClosing(false));
        },
      },
    ]);
  };

  const status = ticket ? SUPPORT_STATUS_META[ticket.status] : null;
  const category = ticket ? SUPPORT_CATEGORY_META[ticket.category] : null;
  const closed = ticket?.status === 'closed';

  return (
    <Screen>
      <BackHeader
        title={t('help.detailTitle')}
        fallbackHref="/help"
        right={status ? <Badge label={t(status.label)} tone={status.tone} /> : null}
      />

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadError || !ticket || !category || !status ? (
        <View style={{ gap: spacing.sm }}>
          <Notice tone="error" message={loadError ?? t('help.loadFailed')} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load(true)} />
        </View>
      ) : (
        <>
          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.full,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={category.icon} size={19} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '600' }}>
                  {ticket.subject}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('help.ticketCreated', { time: formatDateTime(ticket.createdAt) })}
                </AppText>
              </View>
              {!closed ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('help.close')}
                  disabled={closing}
                  onPress={close}
                  hitSlop={8}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 6,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceStrong,
                  }}
                >
                  {closing ? (
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                  ) : (
                    <Ionicons name="close-circle-outline" size={15} color={colors.textSecondary} />
                  )}
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('help.close')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          </Card>

          <ScrollView
            ref={scrollRef}
            style={{ flex: 1, marginTop: spacing.md }}
            contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          >
            {messages.map((message) => {
              const mine = message.authorRole === 'user';
              const deleted = message.deletedForAll;
              const translation = mine || deleted ? null : (translations[message.id] ?? null);
              return (
                <View
                  key={message.id}
                  style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 3 }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                    }}
                  >
                    {!mine ? <Ionicons name="headset-outline" size={12} color={colors.muted} /> : null}
                    <AppText variant="small" color={colors.muted}>
                      {mine ? t('help.you') : t('help.support')}
                    </AppText>
                  </View>
                  <View
                    style={{
                      backgroundColor: mine ? colors.accent : colors.surface,
                      borderRadius: radius.lg,
                      borderBottomRightRadius: mine ? 4 : radius.lg,
                      borderBottomLeftRadius: mine ? radius.lg : 4,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      gap: 4,
                    }}
                  >
                    {deleted ? (
                      <AppText
                        variant="body"
                        color={mine ? colors.onPrimary : colors.muted}
                        style={{ fontStyle: 'italic' }}
                      >
                        {t('messages.deletedForEveryone')}
                      </AppText>
                    ) : (
                      <AppText variant="body" color={mine ? colors.onPrimary : colors.text}>
                        {message.body}
                      </AppText>
                    )}

                    {!deleted && message.attachments.length > 0 ? (
                      <View style={{ gap: 6, marginTop: 2 }}>
                        {message.attachments.map((attachment, index) =>
                          attachment.kind === 'image' ? (
                            <Pressable
                              key={`${message.id}-att-${index}`}
                              accessibilityRole="button"
                              onPress={() => void Linking.openURL(attachment.url)}
                            >
                              <Image
                                source={{ uri: attachment.url }}
                                style={{
                                  width: 176,
                                  height: 124,
                                  borderRadius: radius.md,
                                  backgroundColor: colors.surfaceStrong,
                                }}
                                resizeMode="cover"
                              />
                            </Pressable>
                          ) : (
                            <Pressable
                              key={`${message.id}-att-${index}`}
                              accessibilityRole="button"
                              onPress={() => void Linking.openURL(attachment.url)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 6,
                                maxWidth: 220,
                              }}
                            >
                              <Ionicons
                                name="videocam-outline"
                                size={16}
                                color={mine ? colors.onPrimary : colors.accent}
                              />
                              <AppText
                                variant="small"
                                color={mine ? colors.onPrimary : colors.accent}
                                numberOfLines={1}
                                style={{ textDecorationLine: 'underline' }}
                              >
                                {attachment.fileName ?? attachment.kind}
                              </AppText>
                            </Pressable>
                          )
                        )}
                      </View>
                    ) : null}

                    {translation ? (
                      <View
                        style={{
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                          paddingTop: 4,
                          gap: 2,
                        }}
                      >
                        <View
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                          accessibilityLabel={t('messages.translation')}
                        >
                          <Ionicons name="checkmark-circle" size={11} color={colors.success} />
                          <AppText variant="small" color={colors.success} style={{ fontWeight: '600' }}>
                            {t('messages.translation')}
                          </AppText>
                        </View>
                        <AppText variant="body" color={colors.text}>
                          {translation}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText
                    variant="small"
                    color={colors.muted}
                    style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}
                  >
                    {formatDateTime(message.createdAt)}
                  </AppText>
                </View>
              );
            })}
          </ScrollView>

          {actionError ? (
            <View style={{ paddingBottom: spacing.sm }}>
              <Notice tone="error" message={actionError} />
            </View>
          ) : null}

          {closed ? (
            <Notice tone="info" message={t('help.closedHint')} />
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: spacing.sm,
                paddingTop: spacing.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <View style={{ flex: 1 }}>
                <Input
                  placeholder={t('help.replyPlaceholder')}
                  value={reply}
                  onChangeText={setReply}
                  multiline
                  maxLength={4000}
                  style={{ height: 44, maxHeight: 120, paddingTop: spacing.sm + 2 }}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('help.reply')}
                onPress={() => void send()}
                disabled={sending || reply.trim().length === 0}
                style={({ pressed }) => ({
                  width: 44,
                  height: 44,
                  borderRadius: radius.full,
                  backgroundColor: colors.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: sending || reply.trim().length === 0 ? 0.45 : pressed ? 0.8 : 1,
                })}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Ionicons name="send" size={18} color={colors.onPrimary} />
                )}
              </Pressable>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
