import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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

/**
 * @sigo sohbeti: uygulama sohbetinin kendi düzeni (başlık, balonlar, sabit yazma
 * çubuğu). Başlıkta kanal etiketi yoktur; normal bir sohbet gibi görünür. Künye
 * kartı ekranı işgal etmez, başlıktaki simgeden alt panele açılır.
 * Gelen balonlar yöneticinin diline çevrilir (20270228710000).
 */
export default function DestekOfficialThreadScreen() {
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

  const send = async () => {
    const text = body.trim();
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
                  data={{
                    id: row.message_id,
                    mine: row.is_from_official,
                    body: row.body,
                    kind: row.kind,
                    createdAt: row.created_at,
                    deletedForAll: row.deleted_for_all,
                    replyToBody: row.reply_to_body,
                    attachments: row.attachments,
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
