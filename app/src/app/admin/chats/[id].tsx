import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminErrorMessage,
  adminGetChatConversation,
  type AdminChatAttachment,
  type AdminChatMessage,
  type AdminChatParticipant,
} from '@/features/admin/api';
import {
  CHAT_KIND_LABELS,
  chatMemberRoleLabel,
  chatMessagePreview,
  chatMessageSender,
  chatPersonHandle,
  chatPersonName,
  chatRoomTitle,
} from '@/features/admin/chatAudit';
import { fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
} from '@/features/admin/ui';
import { newClientId } from '@/features/messages/utils';
import { adminChatSendMessage } from '@/features/publishers/api';

/**
 * Tek sohbetin denetim ekranı; yönetici buradan sohbete mesaj da yazabilir.
 *
 * Sunucu `admin_get_chat_conversation` RPC'si son 60 mesajı döner; "Daha eski
 * mesajlar" `p_before` imleciyle önceki sayfayı ekler. `focus` parametresi
 * şikâyet ekranından gelindiyse o tarafın mesajlarını sağa yaslar ve
 * "şikâyet tarafı" olarak işaretler. Gönderilen her metin `admin_chat_send_message`
 * ile yöneticinin kendi hesabından gider ve denetim kaydına yazılır.
 */

const PAGE_SIZE = 60;

const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  active: 'Aktif',
  suspended: 'Askıda',
  restricted: 'Kısıtlı',
  banned: 'Yasaklı',
  deleted: 'Silinmiş',
};

function openLink(url: string) {
  void Linking.openURL(url).catch(() => undefined);
}

export default function AdminChatThreadScreen() {
  const params = useLocalSearchParams<{ id?: string; focus?: string }>();
  const conversationId = typeof params.id === 'string' ? params.id : '';
  const focusUserId = typeof params.focus === 'string' ? params.focus : '';
  const { has } = useAdmin();
  const canView = has('chats.view');
  const backHref = (focusUserId
    ? `/admin/chats?user=${encodeURIComponent(focusUserId)}`
    : '/admin') as Href;

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Sohbet kaydı" fallbackHref={backHref} />
        <InfoBanner tone="warning">
          Sohbet kaydını görmek için “Sohbet denetimi” (chats.view) yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }
  if (!conversationId) {
    return (
      <AdminPage>
        <AdminHeader title="Sohbet kaydı" fallbackHref={backHref} />
        <InfoBanner>Sohbet seçilmedi.</InfoBanner>
      </AdminPage>
    );
  }
  return (
    <ChatThread
      key={conversationId}
      conversationId={conversationId}
      focusUserId={focusUserId}
      backHref={backHref}
    />
  );
}

function ChatThread({
  conversationId,
  focusUserId,
  backHref,
}: {
  conversationId: string;
  focusUserId: string;
  backHref: Href;
}) {
  const load = useCallback(
    () => adminGetChatConversation(conversationId, { limit: PAGE_SIZE }),
    [conversationId]
  );
  const router = useRouter();
  const query = useAdminQuery(load);
  const detail = query.data;
  // "Daha eski mesajlar" ile çekilen sayfalar ilk sayfanın önüne eklenir.
  const [older, setOlder] = useState<{
    messages: AdminChatMessage[];
    hasMore: boolean;
    nextBefore: string | null;
    nextBeforeId: string | null;
  } | null>(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  // Yönetici mesaj yazma alanı: gönderim sırasında kilitlenir, hata/başarı satırı
  // giriş kutusunun hemen üstünde görünür.
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const messages = older
    ? [...older.messages, ...(detail?.messages ?? [])]
    : detail?.messages ?? [];
  const hasMore = older ? older.hasMore : Boolean(detail?.has_more);
  const nextBefore = older ? older.nextBefore : detail?.next_before ?? null;
  const nextBeforeId = older ? older.nextBeforeId : detail?.next_before_id ?? null;

  const loadOlder = async () => {
    if (!detail || !hasMore || !nextBefore || olderLoading) return;
    setOlderLoading(true);
    setOlderError(null);
    try {
      const olderPage = await adminGetChatConversation(conversationId, {
        before: nextBefore,
        beforeId: nextBeforeId,
        limit: PAGE_SIZE,
      });
      setOlder((prev) => ({
        messages: [...olderPage.messages, ...(prev?.messages ?? [])],
        hasMore: olderPage.has_more,
        nextBefore: olderPage.next_before,
        nextBeforeId: olderPage.next_before_id,
      }));
    } catch (caught) {
      setOlderError(caught instanceof Error ? caught.message : 'Eski mesajlar yüklenemedi.');
    } finally {
      setOlderLoading(false);
    }
  };

  const retry = () => {
    setOlder(null);
    setOlderError(null);
    query.reload();
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    if (body.length > 4000) {
      setSendError('Mesaj en fazla 4000 karakter olabilir.');
      return;
    }
    setSending(true);
    setSendError(null);
    setSentNotice(null);
    try {
      await adminChatSendMessage(conversationId, newClientId(), body);
      setDraft('');
      setSentNotice('Mesaj gönderildi; denetim kaydına yazıldı.');
      query.reload();
    } catch (caught) {
      setSendError(adminErrorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  const conv = detail?.conversation ?? null;
  const participants = detail?.participants ?? [];
  const title = conv
    ? chatRoomTitle({ kind: conv.kind, title: conv.title, participants }, focusUserId)
    : 'Sohbet kaydı';
  const riskTerms = conv?.risk_terms ?? [];
  const focusParticipant = focusUserId
    ? participants.find((person) => person.id === focusUserId) ?? null
    : null;
  const focusName = focusParticipant ? chatPersonName(focusParticipant) : '';

  return (
    <AdminPage>
      <AdminHeader
        title={title}
        subtitle={focusName ? `Şikâyet tarafı: ${focusName}` : 'Sohbet denetimi · yazılabilir'}
        fallbackHref={backHref}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: spacing.lg, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        <InfoBanner>
          Bu ekrandan mesaj yazabilirsiniz; her açılış ve gönderim denetim kaydına yazılır.
          Gönderilen mesajlar yönetici hesabınızdan gider ve sohbet katılımcılarına iletilir.
        </InfoBanner>
        {query.loading && !detail ? <LoadingBlock label="Sohbet yükleniyor…" /> : null}
        {query.error && !detail ? <ErrorBlock message={query.error} onRetry={retry} /> : null}
        {detail && conv ? (
          <>
            {conv.risk_hits > 0 ? (
              <InfoBanner tone="danger">
                {fmtNumber(conv.risk_hits)} riskli kelime eşleşmesi (en yüksek derece {conv.risk_max}/4)
                {riskTerms.length > 0 ? `: ${riskTerms.map((item) => item.term).join(', ')}` : ''}
              </InfoBanner>
            ) : null}
            <SectionCard title="Sohbet bilgisi">
              <KeyValueList
                rows={[
                  { label: 'Tür', value: CHAT_KIND_LABELS[conv.kind] ?? conv.kind },
                  { label: 'Mesaj', value: fmtNumber(detail.total_messages) },
                  {
                    label: 'Medya',
                    value: `${fmtNumber(conv.media_counts.image)} görsel · ${fmtNumber(
                      conv.media_counts.video
                    )} video · ${fmtNumber(conv.media_counts.audio + conv.media_counts.file)} diğer`,
                  },
                  { label: 'Başlangıç', value: fmtDateTime(conv.created_at) },
                  { label: 'Son mesaj', value: fmtDateTime(conv.last_message_at) },
                ]}
              />
            </SectionCard>
            <SectionCard
              title="Taraflar"
              subtitle={focusName ? `Vurgulanan taraf: ${focusName}` : 'Sohbet katılımcıları'}
            >
              {participants.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Katılımcı bulunamadı.
                </AppText>
              ) : null}
              {participants.map((person, index) => (
                <ParticipantRow
                  key={person.id}
                  person={person}
                  focus={Boolean(focusUserId) && person.id === focusUserId}
                  first={index === 0}
                  onPress={() =>
                    router.push(
                      `/admin/chats?user=${encodeURIComponent(person.id)}&name=${encodeURIComponent(
                        chatPersonName(person)
                      )}` as Href
                    )
                  }
                />
              ))}
            </SectionCard>
            <SectionCard
              title="Mesajlar"
              subtitle={hasMore ? 'En yeni mesajlar gösteriliyor' : 'Tüm mesajlar yüklendi'}
            >
              {hasMore ? (
                <View style={{ gap: spacing.xs }}>
                  {olderError ? <InfoBanner tone="warning">{olderError}</InfoBanner> : null}
                  <Button
                    label="Daha eski mesajlar"
                    variant="secondary"
                    onPress={() => void loadOlder()}
                    disabled={olderLoading}
                    loading={olderLoading}
                  />
                </View>
              ) : null}
              {messages.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Bu sohbette mesaj yok.
                </AppText>
              ) : null}
              <View style={{ gap: spacing.sm }}>
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    mine={Boolean(focusUserId) && message.sender_id === focusUserId}
                    onOpenImage={setImageUri}
                  />
                ))}
              </View>
            </SectionCard>
          </>
        ) : null}
      </ScrollView>
      {detail ? (
        <View
          style={{
            paddingTop: spacing.sm,
            paddingBottom: spacing.md,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
            gap: spacing.xs,
          }}
        >
          {sendError ? <InfoBanner tone="warning">{sendError}</InfoBanner> : null}
          {sentNotice ? (
            <AppText variant="small" color={colors.success}>
              {sentNotice}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Yönetici olarak mesaj yaz…"
              placeholderTextColor={colors.muted}
              editable={!sending}
              multiline
              maxLength={4000}
              style={{
                flex: 1,
                minHeight: 42,
                maxHeight: 110,
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                color: colors.text,
                fontSize: 15,
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mesajı gönder"
              disabled={!draft.trim() || sending}
              onPress={() => void send()}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.accent,
                opacity: !draft.trim() || sending ? 0.5 : 1,
              }}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Ionicons name="send" size={18} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>
          <AppText variant="small" color={colors.muted}>
            Mesaj yönetici hesabınızdan gider; gönderim denetim kaydına yazılır.
          </AppText>
        </View>
      ) : null}
      </KeyboardAvoidingView>
      <FullscreenImageModal
        visible={imageUri !== null}
        uri={imageUri}
        onClose={() => setImageUri(null)}
      />
    </AdminPage>
  );
}

function ParticipantRow({
  person,
  focus,
  first,
  onPress,
}: {
  person: AdminChatParticipant;
  focus: boolean;
  first: boolean;
  onPress: () => void;
}) {
  const roleLabel = chatMemberRoleLabel(person.role);
  const statusLabel =
    person.status && person.status !== 'active'
      ? ACCOUNT_STATUS_LABELS[person.status] ?? person.status
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${chatPersonName(person)} kullanıcısının tüm sohbetlerini göster`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" numberOfLines={1}>
          {chatPersonName(person)}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {chatPersonHandle(person) || '—'}
        </AppText>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'flex-end',
          gap: 4,
          flexShrink: 1,
        }}
      >
        {focus ? <Badge label="Şikâyet tarafı" tone="accent" /> : null}
        {roleLabel ? <Badge label={roleLabel} tone="neutral" /> : null}
        {statusLabel ? <Badge label={statusLabel} tone="warning" /> : null}
        {person.banned_at ? <Badge label="Banlı" tone="danger" /> : null}
      </View>
      <Ionicons name="chevron-forward" size={14} color={colors.muted} />
    </Pressable>
  );
}

function MessageBubble({
  message,
  mine,
  onOpenImage,
}: {
  message: AdminChatMessage;
  mine: boolean;
  onOpenImage: (uri: string) => void;
}) {
  const preview = chatMessagePreview(message);
  const riskTerms = message.risk_terms ?? [];
  const deleted = message.deleted_for_all || Boolean(message.deleted_at);
  const sender = chatMessageSender(message);
  const handle = chatPersonHandle({ username: message.sender_username });
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <View
        style={{
          maxWidth: '88%',
          backgroundColor: mine ? colors.accentSoft : colors.surfaceStrong,
          borderRadius: radius.md,
          borderWidth: riskTerms.length > 0 ? 1 : 0,
          borderColor: colors.danger,
          padding: spacing.sm,
          gap: 4,
        }}
      >
        {message.reply_to_body ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
            {message.reply_to_sender_username ? `@${message.reply_to_sender_username}: ` : ''}
            {message.reply_to_body}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <AppText variant="small" style={{ fontWeight: '600' }} numberOfLines={1}>
            {sender}
          </AppText>
          {handle ? (
            <AppText variant="small" color={colors.textSecondary}>
              {handle}
            </AppText>
          ) : null}
          {message.forwarded_from ? <Badge label="iletildi" tone="neutral" /> : null}
          {message.sent_as_agency ? <Badge label="ajans adına" tone="accent" /> : null}
          {message.deleted_by_moderator ? <Badge label="moderatör kaldırdı" tone="warning" /> : null}
        </View>
        <AppText variant="body" color={preview.isPlaceholder ? colors.muted : colors.text}>
          {preview.main}
        </AppText>
        {message.body && message.kind !== 'text' && !deleted ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {message.body}
          </AppText>
        ) : null}
        <MessageAttachments items={message.attachments ?? []} onOpenImage={onOpenImage} />
        {riskTerms.length > 0 ? (
          <AppText variant="small" color={colors.danger} numberOfLines={2}>
            Riskli kelime: {riskTerms.map((item) => item.term).join(', ')}
          </AppText>
        ) : null}
        <AppText variant="small" color={colors.muted}>
          {fmtDateTime(message.created_at)}
          {message.edited_at ? ` · düzenlendi ${fmtDateTime(message.edited_at)}` : ''}
        </AppText>
      </View>
    </View>
  );
}

function MessageAttachments({
  items,
  onOpenImage,
}: {
  items: AdminChatAttachment[];
  onOpenImage: (uri: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
      {items.map((item) => {
        if (item.kind === 'image') {
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel="Görseli büyüt"
              onPress={() => onOpenImage(item.url)}
            >
              <Image
                source={{ uri: item.url }}
                style={{
                  width: 200,
                  height: 200,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surface,
                }}
                contentFit="cover"
              />
            </Pressable>
          );
        }
        const icon: keyof typeof Ionicons.glyphMap =
          item.kind === 'video'
            ? 'videocam-outline'
            : item.kind === 'audio'
              ? 'mic-outline'
              : 'document-attach-outline';
        const label =
          item.kind === 'video'
            ? 'Videoyu aç'
            : item.kind === 'audio'
              ? 'Sesli mesajı aç'
              : item.file_name || 'Dosyayı aç';
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => openLink(item.url)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              alignSelf: 'flex-start',
              maxWidth: '100%',
              paddingHorizontal: spacing.sm,
              paddingVertical: 6,
              borderRadius: radius.sm,
              backgroundColor: colors.surface,
            }}
          >
            <Ionicons name={icon} size={14} color={colors.text} />
            <AppText variant="small" numberOfLines={1} style={{ flexShrink: 1 }}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
