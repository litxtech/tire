import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';
import {
  adminErrorMessage,
  adminInboxDeleteMessage,
  adminRpc,
  type SupportAssignee,
  type SupportTicketDetail,
} from '@/features/admin/api';
import { sendSupportMessage, uploadSupportImage, type SupportAttachment } from '@/features/admin/command/api';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { TICKET_STATUS_OPTIONS, ticketCategory, ticketStatus } from '@/features/admin/labels';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';
import {
  SupportBubble,
  SupportComposer,
  SupportPeerSheet,
  SupportThreadHeader,
  SupportTranslationBar,
  useSupportTranslations,
} from '@/features/admin/SupportChat';
import { SuggestionBar } from '@/features/support/components/SuggestionBar';
import { AiReplyAssistant } from '@/features/admin/AiReplyAssistant';
import { supportSuggestions } from '@/features/support/suggestions';

/** Destek yanıtına en fazla 4 ek; sunucu da aynı sınırı doğrular. */
const MAX_ATTACH = 4;

/** Yanıttan sonra seçilebilecek durumlar; 'open' hedef değildir, sunucu kabul etmez. */
const REPLY_STATUS_OPTIONS = TICKET_STATUS_OPTIONS.filter((option) => option.value !== 'open');

/** Sunucu silinen mesajda gövdeyi boşaltır; bayrağa göre "silindi" balonu çizilir. */
function isDeletedMessage(message: {
  deleted_for_all?: boolean | null;
  deleted_at?: string | null;
}): boolean {
  return Boolean(message.deleted_for_all || message.deleted_at);
}

/**
 * Destek talebi sohbeti: balonlar talep geçmişindeki gerçek mesajlardır, yanıt
 * destek hattından gider. Başlıkta "Destek" unvanıyla görünür (kayıtlı destek
 * mesajı). Durum/atama/gerekçe başlıktaki ayar panelinde toplar, ekranın tamamı
 * sohbete kalır (20270228710000).
 *
 * Yanıt resim/video ekleri de taşıyabilir (`admin_support_send_message`).
 */
export default function DestekTicketThreadScreen() {
  return (
    <FeatureGuard feature="support.inbox" fallback="/destek">
      <DestekTicketThreadScreenInner />
    </FeatureGuard>
  );
}

function DestekTicketThreadScreenInner() {
  const params = useLocalSearchParams<{ ticket?: string }>();
  const router = useRouter();
  const ticketId = params.ticket ?? '';
  const { has, me } = useAdmin();
  const canManage = has('support.manage');
  const { confirmAndEnter: confirmImpersonation } = useImpersonationStart();
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const [body, setBody] = useState('');
  const [newStatus, setNewStatus] = useState('in_progress');
  const [assignToMe, setAssignToMe] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteMsgId, setDeleteMsgId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [peerOpen, setPeerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [picks, setPicks] = useState<Array<{ uri: string; name: string; contentType: string; width: number | null; height: number | null }>>([]);

  const detail = useAdminQuery(
    useCallback(
      () =>
        ticketId
          ? adminRpc<SupportTicketDetail>('admin_get_support_ticket', { p_ticket_id: ticketId })
          : Promise.resolve(null),
      [ticketId]
    )
  );
  const assignees = useAdminQuery(
    useCallback(
      () =>
        canManage
          ? adminRpc<SupportAssignee[]>('admin_list_support_assignees')
          : Promise.resolve([] as SupportAssignee[]),
      [canManage]
    )
  );

  const ticket = detail.data?.ticket ?? null;
  const messages = detail.data?.messages ?? [];

  const items = useMemo(
    () =>
      messages
        .filter(
          (message) =>
            message.author_role !== 'admin' && message.body && !isDeletedMessage(message)
        )
        .map((message) => ({ id: message.id, text: message.body ?? '' })),
    [messages]
  );
  const tr = useSupportTranslations('ticket', items);

  const suggestions = useMemo(
    () =>
      supportSuggestions({
        kind: 'ticket',
        category: ticket?.category ?? null,
        subject: ticket?.subject ?? null,
        messages: messages.map((message) => ({
          body: message.body,
          fromUser: message.author_role === 'user',
          deleted: isDeletedMessage(message),
        })),
      }),
    [ticket?.category, ticket?.subject, messages]
  );

  const replyHistory = useMemo(
    () =>
      messages
        .filter((message) => !isDeletedMessage(message) && (message.body ?? '').trim().length > 0)
        .map((message) => ({
          role: message.author_role === 'admin' ? ('admin' as const) : ('user' as const),
          text: (message.body ?? '').trim(),
        })),
    [messages]
  );

  useEffect(() => {
    if (messages.length === 0) return;
    const handle = requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(handle);
  }, [messages.length, tr.translations]);

  /**
   * Yanıt: metin + en fazla 4 ek. Ekler R2'ye kaldırılır, sunucu yalnızca
   * adresleri kaydeder; kullanıcı tarafındaki destek ekleriyle aynı yol kullanılır.
   */
  const reply = async (override?: string) => {
    const text = (override ?? body).trim();
    if (busy || !ticketId || (text.length === 0 && picks.length === 0)) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      let attachments: SupportAttachment[] = [];
      if (picks.length > 0) {
        setNotice('Ekler yükleniyor…');
        attachments = await Promise.all(
          picks.map(async (pick) =>
            uploadSupportImage({
              uri: pick.uri,
              name: pick.name,
              contentType: pick.contentType,
              width: pick.width,
              height: pick.height,
            })
          )
        );
      }
      await sendSupportMessage({
        ticketId,
        body: text,
        status: (newStatus === 'open' ? 'in_progress' : newStatus) as
          | 'in_progress'
          | 'waiting_user'
          | 'resolved'
          | 'closed',
        assignToMe,
        attachments,
        reason: reason.trim() || undefined,
      });
      setBody('');
      setReason('');
      setPicks([]);
      setNotice('Yanıt gönderildi ve durum güncellendi.');
      setSettingsOpen(false);
      detail.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Yanıt gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  /** Galeriden en fazla 4 ek seçilir; seçilenler gönderim anında yüklenir. */
  const pickMedia = async () => {
    if (busy || picks.length >= MAX_ATTACH) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_ATTACH - picks.length,
        quality: 0.8,
        exif: false,
      });
      if (result.canceled || result.assets.length === 0) return;
      const taken = result.assets.slice(0, MAX_ATTACH - picks.length);
      setPicks((current) => [
        ...current,
        ...taken.map((asset) => ({
          uri: asset.uri,
          name: asset.fileName ?? `destek-${Date.now()}.${asset.type === 'video' ? 'mp4' : 'jpg'}`,
          contentType: asset.mimeType ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
          width: asset.width ?? null,
          height: asset.height ?? null,
        })),
      ]);
    } catch {
      setActionError('Galeri açılamadı; cihaz izinlerini kontrol edin.');
    }
  };

  /** Yönetici tek bir destek mesajını herkes için siler (içerik ve ekler gizlenir). */
  const confirmDeleteMessage = (messageId: string) => {
    if (!ticketId || deleteMsgId) return;
    Alert.alert(
      'Mesajı sil',
      'Bu mesaj kullanıcı ve yöneticiler için “silindi” olarak görünecek. Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => {
            setDeleteMsgId(messageId);
            setActionError(null);
            setNotice(null);
            adminInboxDeleteMessage({
              kind: 'ticket',
              targetId: ticketId,
              messageId,
              reason: reason.trim() || null,
            })
              .then((result) => {
                setNotice(result.already_deleted ? 'Mesaj zaten silinmişti.' : 'Mesaj silindi.');
                detail.reload();
              })
              .catch((error) => setActionError(adminErrorMessage(error)))
              .finally(() => setDeleteMsgId(null));
          },
        },
      ]
    );
  };

  const assign = async (userId: string) => {
    if (!userId || busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await adminRpc('admin_assign_support_ticket', {
        p_ticket_id: ticketId,
        p_assigned_to: userId,
        p_reason: reason.trim() || null,
      });
      setReason('');
      setNotice('Talep atandı.');
      setSettingsOpen(false);
      detail.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Talep atanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const removeTicket = () => {
    if (!ticketId || deleting || busy) return;
    Alert.alert(
      'Talebi kaldır',
      'Talep, mesajları ve ekleri kalıcı olarak kaldırılsın mı? Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Kaldır',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            setActionError(null);
            setNotice(null);
            adminRpc('admin_delete_support_ticket', {
              p_ticket_id: ticketId,
              p_reason: reason.trim() || null,
            })
              .then(() => {
                setSettingsOpen(false);
                if (router.canGoBack()) router.back();
                else router.replace('/destek');
              })
              .catch((error) => {
                setActionError(error instanceof Error ? error.message : 'Talep kaldırılamadı.');
              })
              .finally(() => setDeleting(false));
          },
        },
      ]
    );
  };

  if (!ticketId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <SupportThreadHeader kind="ticket" name="Destek" fallbackHref="/destek" />
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <EmptyBlock title="Talep seçilmedi" hint="Destek listesinden bir talep açın." />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const status = ticket ? ticketStatus(ticket.status) : null;
  const category = ticket ? ticketCategory(ticket.category) : null;
  const nextStatusLabel =
    REPLY_STATUS_OPTIONS.find((option) => option.value === newStatus)?.label ?? newStatus;
  const closed = ticket?.status === 'closed';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <SupportThreadHeader
          kind="ticket"
          name={ticket?.subject ?? 'Destek'}
          statusText={
            ticket
              ? `@${ticket.username ?? '—'} · ${category?.label ?? '—'} · ${
                  ticket.assigned_username ? `@${ticket.assigned_username}` : 'atanmadı'
                }`
              : 'Talep yükleniyor'
          }
          badge={status?.label}
          onRefresh={detail.reload}
          onPressAvatar={
            ticket?.user_id
              ? () => router.push(`/admin/person/${ticket.user_id}` as Href)
              : undefined
          }
          onOpenPeer={ticket?.user_id ? () => setPeerOpen(true) : undefined}
          onImpersonate={
            ticket?.user_id && ticket.user_id !== me?.user_id && has('users.impersonate')
              ? () =>
                  confirmImpersonation({
                    adminUserId: me?.user_id ?? '',
                    adminEmail: me?.email ?? null,
                    targetUserId: ticket.user_id,
                    targetUsername: ticket.username,
                  })
              : undefined
          }
          onOpenSettings={canManage ? () => setSettingsOpen(true) : undefined}
        />
        <SupportTranslationBar tr={tr} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={{ flex: 1 }}>
            {detail.loading && !detail.data ? <LoadingBlock label="Talep yükleniyor…" /> : null}
            {detail.error ? (
              <View style={{ padding: spacing.lg }}>
                <ErrorBlock message={detail.error} onRetry={detail.reload} />
              </View>
            ) : null}
            {!detail.loading && !detail.error && messages.length === 0 ? (
              <EmptyBlock title="Bu talepte mesaj yok" hint="İlk yanıtı buradan yazın." />
            ) : null}
            <ScrollView
              ref={scrollRef}
              style={{ flexGrow: 1 }}
              contentContainerStyle={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.sm,
                flexGrow: 1,
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
            >
              {messages.map((message) => {
                const deleted = isDeletedMessage(message);
                return (
                  <SupportBubble
                    key={message.id}
                    tr={tr}
                    deleting={deleteMsgId === message.id}
                    onDelete={
                      canManage && !deleted
                        ? () => confirmDeleteMessage(message.id)
                        : undefined
                    }
                    data={{
                      id: message.id,
                      mine: message.author_role === 'admin',
                      body: deleted ? null : message.body,
                      kind: 'text',
                      createdAt: message.created_at,
                      deletedForAll: deleted,
                      replyToBody: null,
                      attachments: deleted ? [] : message.attachments ?? [],
                      gift: null,
                      isRead: true,
                      authorLabel:
                        message.author_role === 'admin'
                          ? message.author_username
                            ? `Destek · @${message.author_username}`
                            : 'Destek'
                          : null,
                    }}
                  />
                );
              })}
            </ScrollView>
          </View>

          {!canManage ? (
            <View style={{ padding: spacing.md }}>
              <InfoBanner tone="warning">
                Yanıt yazmak veya atamak için support.manage yetkisi gerekir.
              </InfoBanner>
            </View>
          ) : closed ? (
            <View style={{ padding: spacing.md }}>
              <InfoBanner tone="warning">
                Kapalı talebe yanıt yazılamaz. Ayarlar’dan durumu “İşlemde” alıp devam edebilirsiniz.
              </InfoBanner>
            </View>
          ) : (
            <SupportComposer
              value={body}
              onChangeText={(value) => {
                setBody(value);
                if (actionError) setActionError(null);
              }}
              placeholder="Kullanıcıya destek yanıtı yaz…"
              onSend={() => void reply()}
              sending={busy}
              error={actionError}
              success={notice}
              sendEnabled={picks.length > 0}
              note={`Yanıttan sonra durum: ${nextStatusLabel}${assignToMe ? ' · bana ata açık' : ''}`}
              extra={
                <View style={{ gap: 6, paddingBottom: spacing.xs }}>
                  <AiReplyAssistant
                    kind="ticket"
                    enabled={canManage}
                    busy={busy}
                    context={[ticket?.subject, ticket?.category].filter(Boolean).join(' · ')}
                    messages={replyHistory}
                    onUseText={(text) => {
                      setBody(text);
                      setActionError(null);
                    }}
                    onSendText={(text) => void reply(text)}
                  />
                  <SuggestionBar
                    suggestions={suggestions}
                    disabled={busy}
                    onPick={(suggestion) => {
                      setBody((prev) =>
                        prev.trim() ? `${prev.trimEnd()} ${suggestion.text}` : suggestion.text
                      );
                      setActionError(null);
                    }}
                  />
                  {picks.length > 0 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {picks.map((pick, index) => (
                        <Pressable
                          key={`${pick.uri}-${index}`}
                          accessibilityRole="button"
                          accessibilityLabel="Eki kaldır"
                          onPress={() => setPicks((current) => current.filter((_, position) => position !== index))}
                          style={{ width: 66, height: 66, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceStrong }}
                        >
                          <Image
                            source={{ uri: pick.uri }}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                            transition={120}
                          />
                          <View
                            style={{
                              position: 'absolute',
                              top: 3,
                              end: 3,
                              width: 18,
                              height: 18,
                              borderRadius: 9,
                              backgroundColor: 'rgba(0,0,0,0.6)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name="close" size={12} color="#FFFFFF" />
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                    <ActionPill
                      label={picks.length > 0 ? `Ekle ${picks.length}/${MAX_ATTACH}` : 'Resim veya video ekle'}
                      icon="image-outline"
                      tone="neutral"
                      disabled={busy || picks.length >= MAX_ATTACH}
                      onPress={() => void pickMedia()}
                    />
                    {picks.length > 0 ? (
                      <ActionPill label="Temizle" icon="close-circle-outline" tone="neutral" disabled={busy} onPress={() => setPicks([])} />
                    ) : null}
                  </View>
                </View>
              }
            />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {ticket?.user_id ? (
        <SupportPeerSheet
          userId={ticket.user_id}
          visible={peerOpen}
          onClose={() => setPeerOpen(false)}
        />
      ) : null}

      <Sheet
        visible={settingsOpen}
        title="Talep ayarları"
        subtitle={ticket ? `${shortId(ticket.id)} · durum, atama ve denetim` : 'Talep yükleniyor'}
        onClose={() => setSettingsOpen(false)}
        footer={
          (assignees.data ?? []).length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <AppText variant="small" color={colors.muted}>
                Başka bir yöneticiye ata
              </AppText>
              {(assignees.data ?? []).slice(0, 6).map((person, index) => {
                const active = ticket?.assigned_to === person.user_id;
                return (
                  <Pressable
                    key={`${person.user_id}-${index}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    disabled={busy}
                    onPress={() => void assign(person.user_id)}
                    style={{
                      minHeight: 46,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.md,
                      backgroundColor: active ? colors.accentSoft : colors.surface,
                    }}
                  >
                    <AppText variant="caption">{`@${person.username}`}</AppText>
                    <AppText variant="small" color={colors.muted}>
                      {person.role}
                    </AppText>
                  </Pressable>
                );
              })}
              {assignees.error ? (
                <AppText variant="small" color={colors.danger}>
                  {assignees.error}
                </AppText>
              ) : null}
            </View>
          ) : null
        }
      >
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            {status ? <StatusBadge label={status.label} tone={status.tone} /> : null}
            {category ? <StatusBadge label={category.label} tone={category.tone} /> : null}
            {ticket?.is_vip ? <StatusBadge label="VIP" tone="accent" /> : null}
            {ticket?.priority ? <StatusBadge label="öncelikli" tone="warning" /> : null}
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.muted}>
              Yanıttan sonra durum
            </AppText>
            <ChipBar options={REPLY_STATUS_OPTIONS} value={newStatus} onChange={setNewStatus} />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Switch value={assignToMe} onValueChange={setAssignToMe} trackColor={{ true: colors.accent }} />
            <AppText variant="small">Yanıttan bana ata</AppText>
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.muted}>
              Denetim gerekçesi (opsiyonel)
            </AppText>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Durum değişimi ve atama kaydına yazılır"
              placeholderTextColor={colors.muted}
              maxLength={500}
              style={{
                minHeight: 44,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radius.md,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                paddingVertical: 10,
                color: colors.text,
                fontSize: 15,
              }}
            />
          </View>

          {ticket ? (
            <InfoBanner tone="info">
              <AppText variant="small">
                Son mesaj {fmtDateTime(ticket.last_message_at)} · Açılış {fmtDateTime(ticket.created_at)}
                {ticket.closed_at ? ` · Kapandı ${fmtDateTime(ticket.closed_at)}` : ''}
              </AppText>
            </InfoBanner>
          ) : null}

          {canManage && !closed ? (
            <ActionPill
              label={busy ? 'Gönderiliyor…' : 'Bu ayarlarla yanıtla'}
              icon="send"
              tone="accent"
              disabled={!body.trim() || busy}
              onPress={() => void reply()}
            />
          ) : null}

          {canManage ? (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: spacing.md,
                gap: spacing.xs,
              }}
            >
              <ActionPill
                label={deleting ? 'Kaldırılıyor…' : 'Talebi kaldır'}
                icon="trash-outline"
                tone="danger"
                disabled={busy || deleting}
                onPress={removeTicket}
              />
              <AppText variant="small" color={colors.muted}>
                Talep, mesajları ve ekleri kalıcı olarak kaldırılır. Bu işlem geri alınamaz.
              </AppText>
            </View>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}
