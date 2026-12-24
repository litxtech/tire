import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { adminRpc, type SupportAssignee, type SupportTicketDetail } from '@/features/admin/api';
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

/**
 * Destek talebi sohbeti: balonlar talep geçmişindeki gerçek mesajlardır, yanıt
 * destek hattından gider. Durum/atama/gerekçe başlıktaki ayar panelinde toplar,
 * ekranın tamamı sohbete kalır (20270228710000).
 */
export default function AdminSupportTicketThreadScreen() {
  const params = useLocalSearchParams<{ ticket?: string }>();
  const ticketId = params.ticket ?? '';
  const { has } = useAdmin();
  const canManage = has('support.manage');
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  const [body, setBody] = useState('');
  const [newStatus, setNewStatus] = useState('in_progress');
  const [assignToMe, setAssignToMe] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [peerOpen, setPeerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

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
        .filter((message) => message.author_role !== 'admin' && message.body)
        .map((message) => ({ id: message.id, text: message.body })),
    [messages]
  );
  const tr = useSupportTranslations('ticket', items);

  useEffect(() => {
    if (messages.length === 0) return;
    const handle = requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    return () => cancelAnimationFrame(handle);
  }, [messages.length, tr.translations]);

  const reply = async () => {
    const text = body.trim();
    if (!text || busy || !ticketId) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await adminRpc('admin_reply_support_ticket', {
        p_ticket_id: ticketId,
        p_body: text,
        p_new_status: newStatus,
        p_assign_to_me: assignToMe,
        p_reason: reason.trim() || null,
      });
      setBody('');
      setReason('');
      setNotice('Yanıt gönderildi ve durum güncellendi.');
      setSettingsOpen(false);
      detail.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Yanıt gönderilemedi.');
    } finally {
      setBusy(false);
    }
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

  if (!ticketId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <SupportThreadHeader name="Destek talebi" fallbackHref="/admin/support" />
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
    TICKET_STATUS_OPTIONS.find((option) => option.value === newStatus)?.label ?? newStatus;
  const closed = ticket?.status === 'closed';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <SupportThreadHeader
          name={ticket?.subject ?? 'Destek talebi'}
          statusText={
            ticket
              ? `@${ticket.username ?? '—'} · ${category?.label ?? '—'} · ${
                  ticket.assigned_username ? `@${ticket.assigned_username}` : 'atanmadı'
                }`
              : 'Talep yükleniyor'
          }
          badge={status?.label}
          onRefresh={detail.reload}
          onOpenPeer={ticket?.user_id ? () => setPeerOpen(true) : undefined}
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
              {messages.map((message) => (
                <SupportBubble
                  key={message.id}
                  tr={tr}
                  data={{
                    id: message.id,
                    mine: message.author_role === 'admin',
                    body: message.body,
                    kind: 'text',
                    createdAt: message.created_at,
                    deletedForAll: false,
                    replyToBody: null,
                    attachments: null,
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
              ))}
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
              note={`Yanıttan sonra durum: ${nextStatusLabel}${assignToMe ? ' · bana ata açık' : ''}`}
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
              {(assignees.data ?? []).slice(0, 6).map((person) => {
                const active = ticket?.assigned_to === person.user_id;
                return (
                  <Pressable
                    key={person.user_id}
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
            <ChipBar options={TICKET_STATUS_OPTIONS} value={newStatus} onChange={setNewStatus} />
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
        </View>
      </Sheet>
    </View>
  );
}
