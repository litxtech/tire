import { FeatureGuard } from '@/features/featureControls';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';
import {
  adminErrorMessage,
  adminInboxDeleteMessage,
  adminRpc,
  type OfficialReplyResult,
  type OfficialThreadMessage,
} from '@/features/admin/api';
import { fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/features/admin/ui';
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

/**
 * @sigo sohbeti: uygulama sohbetinin kendi düzeni (başlık, balonlar, sabit yazma
 * çubuğu). Başlıkta kanal etiketi yoktur; normal bir sohbet gibi görünür. Künye
 * kartı ekranı işgal etmez, başlıktaki simgeden alt panele açılır.
 * Gelen balonlar yöneticinin diline çevrilir (20270228710000).
 */
export default function DestekOfficialThreadScreen() {
  return (
    <FeatureGuard feature="support.inbox" fallback="/destek">
      <DestekOfficialThreadScreenInner />
    </FeatureGuard>
  );
}

function DestekOfficialThreadScreenInner() {
  const params = useLocalSearchParams<{ conversation?: string }>();
  const conversationId = params.conversation ?? '';
  const { has, me } = useAdmin();
  const canSend = has('official_messages.send');
  const { confirmAndEnter: confirmImpersonation } = useImpersonationStart();
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [peerOpen, setPeerOpen] = useState(false);
  const [deleteMsgId, setDeleteMsgId] = useState<string | null>(null);

  const thread = useAdminQuery(
    useCallback(
      () =>
        conversationId
          ? adminRpc<OfficialThreadMessage[]>('admin_official_thread', {
              p_conversation_id: conversationId,
              p_limit: 200,
            })
          : Promise.resolve([] as OfficialThreadMessage[]),
      [conversationId]
    )
  );

  const rows = thread.data ?? [];
  const peer = rows[rows.length - 1];
  const peerUserId = peer?.peer_user_id ?? null;
  const peerUsername = peer?.peer_username ?? null;

  const items = useMemo(
    () =>
      rows
        .filter((row) => !row.is_from_official && row.body && !row.deleted_for_all)
        .map((row) => ({ id: row.message_id, text: row.body as string })),
    [rows]
  );
  const tr = useSupportTranslations('official', items);

  const suggestions = useMemo(
    () =>
      supportSuggestions({
        kind: 'official',
        messages: rows.map((row) => ({
          body: row.body,
          fromUser: !row.is_from_official,
          deleted: row.deleted_for_all,
        })),
      }),
    [rows]
  );

  const replyHistory = useMemo(
    () =>
      rows
        .filter((row) => !row.deleted_for_all && (row.body ?? '').trim().length > 0)
        .map((row) => ({
          role: row.is_from_official ? ('admin' as const) : ('user' as const),
          text: (row.body ?? '').trim(),
        })),
    [rows]
  );

  // Sohbet açıldığında resmî hesabın okunmamış balonları okundu sayılır.
  useEffect(() => {
    if (!conversationId) return;
    void adminRpc<number>('admin_official_mark_read', { p_conversation_id: conversationId })
      .then((count) => {
        if (count > 0) thread.reload();
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    if (rows.length === 0) return;
    const handle = requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(handle);
  }, [rows.length, tr.translations]);

  const send = async (override?: string) => {
    const text = (override ?? body).trim();
    if (!text || sending || !conversationId) return;
    setSending(true);
    setSendError(null);
    setSentAt(null);
    try {
      await adminRpc<OfficialReplyResult>('admin_official_reply', {
        p_conversation_id: conversationId,
        p_body: text,
      });
      setBody('');
      setSentAt(new Date().toISOString());
      thread.reload();
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'Yanıt gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  const confirmDeleteMessage = (messageId: string) => {
    if (!conversationId || deleteMsgId) return;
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
            setSendError(null);
            setSentAt(null);
            adminInboxDeleteMessage({
              kind: 'official',
              targetId: conversationId,
              messageId,
            })
              .then(() => {
                thread.reload();
              })
              .catch((error) => setSendError(adminErrorMessage(error)))
              .finally(() => setDeleteMsgId(null));
          },
        },
      ]
    );
  };

  if (!conversationId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <SupportThreadHeader name="Sohbet" fallbackHref="/destek" />
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <EmptyBlock title="Sohbet seçilmedi" hint="Destek listesinden bir sohbet açın." />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const name = peer
    ? [peer.peer_first_name, peer.peer_last_name].filter(Boolean).join(' ').trim() ||
      peer.peer_username ||
      'Kullanıcı'
    : 'Sohbet';
  const statusText = peer?.peer_username
    ? peer.peer_is_online
      ? `@${peer.peer_username} · çevrimiçi`
      : peer.peer_last_seen_at
        ? `@${peer.peer_username} · son görülme ${fmtRelative(peer.peer_last_seen_at)}`
        : `@${peer.peer_username}`
    : '@sigo ile yazışma';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <SupportThreadHeader
          name={name}
          statusText={statusText}
          online={Boolean(peer?.peer_is_online)}
          avatarUri={peer?.peer_avatar_url}
          userId={peerUserId ?? undefined}
          onRefresh={thread.reload}
          onPressAvatar={
            peerUserId
              ? () => router.push(`/admin/person/${peerUserId}` as Href)
              : undefined
          }
          onOpenPeer={peerUserId ? () => setPeerOpen(true) : undefined}
          onImpersonate={
            peerUserId && peerUserId !== me?.user_id && has('users.impersonate')
              ? () =>
                  confirmImpersonation({
                    adminUserId: me?.user_id ?? '',
                    adminEmail: me?.email ?? null,
                    targetUserId: peerUserId,
                    targetUsername: peerUsername,
                  })
              : undefined
          }
        />
        <SupportTranslationBar tr={tr} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={{ flex: 1 }}>
            {thread.loading && rows.length === 0 ? <LoadingBlock label="Sohbet yükleniyor…" /> : null}
            {thread.error ? (
              <View style={{ padding: spacing.lg }}>
                <ErrorBlock message={thread.error} onRetry={thread.reload} />
              </View>
            ) : null}
            {!thread.loading && !thread.error && rows.length === 0 ? (
              <EmptyBlock title="Bu sohbette mesaj yok" hint="Kullanıcıya ilk yanıtı buradan yazın." />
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
              {rows.map((row) => (
                <SupportBubble
                  key={row.message_id}
                  tr={tr}
                  deleting={deleteMsgId === row.message_id}
                  onDelete={
                    canSend && !row.deleted_for_all
                      ? () => confirmDeleteMessage(row.message_id)
                      : undefined
                  }
                  data={{
                    id: row.message_id,
                    mine: row.is_from_official,
                    body: row.deleted_for_all ? null : row.body,
                    kind: row.kind,
                    createdAt: row.created_at,
                    deletedForAll: row.deleted_for_all,
                    replyToBody: row.reply_to_body,
                    attachments: row.deleted_for_all ? [] : row.attachments,
                    gift: row.gift,
                    isRead: row.is_read,
                  }}
                />
              ))}
            </ScrollView>
          </View>

          <SupportComposer
            value={body}
            onChangeText={(value) => {
              setBody(value);
              if (sendError) setSendError(null);
            }}
            placeholder={canSend ? '@sigo adına yanıt yaz…' : 'Yanıt gönderme yetkiniz yok'}
            onSend={() => void send()}
            sending={sending}
            disabled={!canSend}
            error={sendError}
            success={sentAt ? 'Yanıt @sigo hesabından gönderildi.' : null}
            extra={
              <View style={{ gap: 6 }}>
                <AiReplyAssistant
                  kind="official"
                  enabled={canSend}
                  busy={sending}
                  context={peerUsername ? `@${peerUsername}` : undefined}
                  messages={replyHistory}
                  onUseText={(text) => {
                    setBody(text);
                    setSendError(null);
                  }}
                  onSendText={(text) => void send(text)}
                />
                <SuggestionBar
                  suggestions={suggestions}
                  disabled={!canSend || sending}
                  onPick={(suggestion) => {
                    setBody((prev) =>
                      prev.trim() ? `${prev.trimEnd()} ${suggestion.text}` : suggestion.text
                    );
                    setSendError(null);
                  }}
                />
              </View>
            }
            note={
              canSend
                ? body.length > 3500
                  ? `${body.length} / 4000`
                  : 'Yanıt, kullanıcıya normal mesaj olarak @sigo hesabından gider.'
                : 'official_messages.send yetkisi olan yöneticiler yanıt yazabilir.'
            }
          />
        </KeyboardAvoidingView>
      </SafeAreaView>

      {peer?.peer_user_id ? (
        <SupportPeerSheet
          userId={peer.peer_user_id}
          visible={peerOpen}
          onClose={() => setPeerOpen(false)}
        />
      ) : null}
    </View>
  );
}
