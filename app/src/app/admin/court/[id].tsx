import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminErrorMessage,
  adminReportCourt,
  adminReportPeople,
  reportCourtAction,
  type ReportCourtActionKind,
  type ReportCourtView,
  type ReportPerson,
} from '@/features/admin/api';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { reportReason, reportStatus } from '@/features/admin/labels';
import {
  ReportPersonChip,
  fallbackReportPerson,
  personDisplayName,
} from '@/features/admin/ReportPeople';
import {
  SupportBubble,
  SupportComposer,
  SupportThreadHeader,
  type SupportTranslations,
} from '@/features/admin/SupportChat';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  ReasonSheet,
  StatusBadge,
} from '@/features/admin/ui';
import { fetchMessages, sendMessage } from '@/features/messages/api';
import type { ChatMessage } from '@/features/messages/types';
import { newClientId, peerName } from '@/features/messages/utils';
import { useI18n, type TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';

/**
 * Şikayet mahkemesi (20270230993000_report_outcome_and_court.sql).
 *
 * Oda admin + şikayetçi + şikayet edilen arasında açılan normal bir grup
 * odasıdır (`settings.court = true`); mesajlar uygulamanın sohbet hattından
 * (`get_messages` / `send_message`) akar. Bu ekran yönetici tarafını çizer:
 * üstte taraflar ve şikayet özeti, hemen altında işlem düğmeleri (banla,
 * hesabı sil, sohbeti kapat, sohbeti sil), altta canlı sohbet.
 *
 * İşlemler `report_court_action` RPC'sine gider; sunucu ban/silim sonrası
 * odadan çıkarır, sistem notunu şikayetçinin dilinde düşer ve şikayetçiye
 * sonuç bildirimini yazar. Ekran 5 saniyede bir sessizce yenilenir; böylece
 * kararlar diğer yöneticilerin ekranına ve odaya da yansır.
 */

const POLL_MS = 5000;
const PAGE_SIZE = 60;
const BAN_MIN_REASON = 3;
const DELETE_MIN_REASON = 10;
const MODERATION_HREF = '/admin/moderation' as Href;

const BAN_DURATIONS = [
  { value: '24', label: '24 saat' },
  { value: '168', label: '7 gün' },
  { value: '720', label: '30 gün' },
  { value: '', label: 'Kalıcı' },
];

/** Mahkeme balonları çeviri şeridi olmadan çizilir; ortak balon bileşeni boş çeviri ister. */
const NO_TRANSLATION: SupportTranslations = {
  language: 'tr',
  setLanguage: () => undefined,
  auto: true,
  setAuto: () => undefined,
  translations: {},
  hidden: {},
  toggleHidden: () => undefined,
  retranslate: () => undefined,
  translateAll: () => undefined,
  pending: false,
  error: null,
};

function byCreatedAt(a: ChatMessage, b: ChatMessage): number {
  const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  return diff !== 0 ? diff : a.id.localeCompare(b.id);
}

/** Yeni sayfayı mevcut akışla birleştirir; yüklenmiş eski sayfalar ve yeni mesajlar korunur. */
function mergeMessages(current: ChatMessage[], page: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of current) byId.set(message.id, message);
  for (const message of page) byId.set(message.id, message);
  return Array.from(byId.values()).sort(byCreatedAt);
}

/** Sohbet hattı DataError (çeviri anahtarı) atar; yönetici RPC'leri Türkçe mesaj döner. */
function courtErrorText(caught: unknown, translate: (key: TranslationKey) => string): string {
  if (caught instanceof DataError) return translate(caught.messageKey);
  return adminErrorMessage(caught);
}

interface SheetCopy {
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
  reasonLabel: string;
  reasonPlaceholder: string;
}

export default function AdminReportCourtScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const conversationId = typeof params.id === 'string' ? params.id : '';
  if (!conversationId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <SupportThreadHeader name="Şikayet mahkemesi" fallbackHref={MODERATION_HREF} />
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <EmptyBlock
              title="Mahkeme seçilmedi"
              hint="Moderasyon ekranından bir şikayet için “Mahkeme kur” deyin."
            />
          </View>
        </SafeAreaView>
      </View>
    );
  }
  // Oda değişince tüm sohbet durumu sıfırdan kurulsun diye anahtarlı iç bileşen.
  return <CourtRoom key={conversationId} conversationId={conversationId} />;
}

function CourtRoom({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const { me, has } = useAdmin();
  const { t } = useI18n();
  const viewerId = me?.user_id ?? null;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [view, setView] = useState<ReportCourtView | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [people, setPeople] = useState<Record<string, ReportPerson>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const [action, setAction] = useState<ReportCourtActionKind | null>(null);
  const [reason, setReason] = useState('');
  const [banDuration, setBanDuration] = useState('24');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const aliveRef = useRef(true);
  const requestRef = useRef(0);
  const viewRef = useRef<ReportCourtView | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  const scrollToEndRef = useRef(false);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  /**
   * Mahkeme + oda + mesaj + taraf kartlarını tek turda yeniler.
   * - initial: ilk açılış (tam ekran yükleniyor)
   * - refresh: kullanıcı yenilemesi / işlem sonrası (listeyi sunucu gerçeğiyle değiştirir)
   * - silent: 5 sn'lik yoklama (yeni mesajları birleştirir, hata ekranı bozmaz)
   *
   * İlk await'ten önce durum yazılmaz; effect içinden güvenle çağrılır.
   */
  const load = useCallback(
    (mode: 'initial' | 'refresh' | 'silent') => {
      const requestId = ++requestRef.current;
      const isCurrent = () => aliveRef.current && requestRef.current === requestId;
      // Önce mahkeme: yönetici odada değilse sunucu bu çağrıda ekler.
      void adminReportCourt(conversationId)
        .then((nextView) => {
          return fetchMessages(conversationId, null, PAGE_SIZE).then((fetched) => {
            return adminReportPeople([
              nextView.court.reporter_id,
              nextView.court.reported_user_id,
            ])
              .catch((): Record<string, ReportPerson> => ({}))
              .then((nextPeople) => ({ nextView, fetched, nextPeople }));
          });
        })
        .then(({ nextView, fetched, nextPeople }) => {
          if (!isCurrent()) return;
          viewRef.current = nextView;
          setView(nextView);
          setPeople(nextPeople);
          if (mode === 'silent') {
            setMessages((current) => mergeMessages(current, fetched.messages));
          } else {
            setMessages(mergeMessages([], fetched.messages));
            setHasMore(fetched.hasMore);
          }
          setError(null);
          setLoading(false);
        })
        .catch((caught) => {
          if (!isCurrent()) return;
          setLoading(false);
          if (mode !== 'silent') setError(courtErrorText(caught, tRef.current));
        });
    },
    [conversationId]
  );

  // İlk yükleme. (`loading` başlangıçta true; yeniden denerken retry kullanılır.)
  useEffect(() => {
    aliveRef.current = true;
    void load('initial');
    return () => {
      aliveRef.current = false;
    };
  }, [load]);

  // Sessiz yoklama: taraf yazıları ve başka yöneticinin kararı ekrana yansısın.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!aliveRef.current || !viewRef.current) return;
      void load('silent');
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  // En sona yeni mesaj eklendiyse listeyi dibe indir; eski sayfa eklenince yerinde kal.
  useEffect(() => {
    const last = messages.length > 0 ? messages[messages.length - 1].id : null;
    if (last && last !== lastMessageIdRef.current) scrollToEndRef.current = true;
    lastMessageIdRef.current = last;
  }, [messages]);

  const retry = () => {
    setLoading(true);
    setError(null);
    void load('initial');
  };

  const loadOlder = async () => {
    if (loadingOlder || !hasMore || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const oldest = messages[0]?.createdAt ?? null;
      const fetched = await fetchMessages(conversationId, oldest, PAGE_SIZE);
      if (!aliveRef.current) return;
      setMessages((current) => mergeMessages(current, fetched.messages));
      setHasMore(fetched.hasMore);
    } catch (caught) {
      if (aliveRef.current) setError(courtErrorText(caught, t));
    } finally {
      if (aliveRef.current) setLoadingOlder(false);
    }
  };

  const openPerson = useCallback(
    (userId: string) => {
      router.push(`/admin/person/${userId}` as Href);
    },
    [router]
  );

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    setNotice(null);
    try {
      await sendMessage({
        conversationId,
        clientId: newClientId(),
        body: text,
        kind: 'text',
        replyToId: null,
        createdAt: new Date().toISOString(),
        attempts: 0,
      });
      if (!aliveRef.current) return;
      setDraft('');
      load('refresh');
    } catch (caught) {
      if (aliveRef.current) setSendError(courtErrorText(caught, t));
    } finally {
      if (aliveRef.current) setSending(false);
    }
  };

  const openAction = (kind: ReportCourtActionKind) => {
    if (busy) return;
    setReason('');
    setBanDuration('24');
    setActionError(null);
    setAction(kind);
  };

  const closeSheet = () => {
    if (busy) return;
    setAction(null);
    setActionError(null);
  };

  const confirmAction = async () => {
    if (!action || busy) return;
    const text = reason.trim();
    if (action === 'ban' && text.length < BAN_MIN_REASON) {
      setActionError(`Ban gerekçesi en az ${BAN_MIN_REASON} karakter olmalı.`);
      return;
    }
    if (action === 'delete_account' && text.length < DELETE_MIN_REASON) {
      setActionError(`Silme gerekçesi en az ${DELETE_MIN_REASON} karakter olmalı.`);
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const durationHours = action === 'ban' && banDuration ? Number(banDuration) : null;
      const result = await reportCourtAction(conversationId, action, text || null, durationHours);
      if (!aliveRef.current) return;
      setAction(null);
      setReason('');
      if (action === 'delete_chat') {
        router.replace(MODERATION_HREF);
        return;
      }
      if (action === 'ban') {
        setNotice(
          result.permanent
            ? 'Hesap kalıcı olarak yasaklandı ve odadan çıkarıldı; şikayetçiye sonuç bildirimi yazıldı.'
            : 'Hesap askıya alındı ve odadan çıkarıldı; şikayetçiye sonuç bildirimi yazıldı.'
        );
      } else if (action === 'delete_account') {
        setNotice('Hesap silindi ve odadan çıkarıldı; şikayetçiye sonuç bildirimi yazıldı.');
      } else {
        setNotice(
          result.already ? 'Mahkeme zaten kapalıydı.' : 'Mahkeme kapatıldı; oda arşivlendi.'
        );
      }
      load('refresh');
    } catch (caught) {
      if (aliveRef.current) setActionError(courtErrorText(caught, t));
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  const courtOpen = view?.court.status === 'open';
  const reportedBanned = view?.court.reported_banned === true;
  const canBan = courtOpen && !reportedBanned && view?.can.manage_users === true;
  const canDeleteAccount = courtOpen && !reportedBanned && view?.can.delete_users === true;
  const canClose = courtOpen && has('reports.manage');
  const canDeleteChat = view !== null && has('reports.manage');
  const hasActions = canBan || canDeleteAccount || canClose || canDeleteChat;

  const reporter = view
    ? people[view.court.reporter_id] ??
      fallbackReportPerson(view.court.reporter_id, view.report?.reporter_username ?? null)
    : null;
  const reported = view
    ? people[view.court.reported_user_id] ??
      fallbackReportPerson(view.court.reported_user_id, view.report?.reported_username ?? null)
    : null;
  const reportedName = reported ? personDisplayName(reported) : 'Şikayet edilen';
  const reportState = view?.report ? reportStatus(view.report.status) : null;
  const reportCause = view?.report ? reportReason(view.report.reason) : null;

  const banLabel = banDuration
    ? BAN_DURATIONS.find((item) => item.value === banDuration)?.label ?? `${banDuration} saat`
    : 'Kalıcı';

  const sheetCopy: SheetCopy | null =
    action === 'ban'
      ? {
          title: 'Şikayet edileni banla',
          description: `${reportedName} hesabı askıya alınır ve odadan çıkarılır; açık şikayetleri karara bağlanır. Şikayetçiye sonuç bildirimi yazılır.`,
          confirmLabel: banDuration ? `${banLabel} banla` : 'Kalıcı banla',
          danger: true,
          reasonLabel: `Ban gerekçesi (en az ${BAN_MIN_REASON} karakter, zorunlu)`,
          reasonPlaceholder: 'Hangi kural ihlali? Kısaca yazın…',
        }
      : action === 'delete_account'
        ? {
            title: 'Hesabı sil',
            description: `${reportedName} hesabı ve kişisel verileri kalıcı olarak silinir ve odadan çıkarılır; şikayetçiye "hesabı silindi" bildirimi yazılır. Bu işlem geri alınamaz.`,
            confirmLabel: 'Hesabı sil',
            danger: true,
            reasonLabel: `Silme gerekçesi (en az ${DELETE_MIN_REASON} karakter, zorunlu)`,
            reasonPlaceholder: 'Silme kararının gerekçesini yazın…',
          }
        : action === 'close'
          ? {
              title: 'Sohbeti kapat',
              description:
                'Oda arşivlenir; taraflar ve yöneticiler yeni mesaj yazamaz, geçmiş mesajlar okunur.',
              confirmLabel: 'Sohbeti kapat',
              danger: false,
              reasonLabel: 'İşlem nedeni (opsiyonel)',
              reasonPlaceholder: 'Kısaca yazın…',
            }
          : action === 'delete_chat'
            ? {
                title: 'Sohbeti sil',
                description:
                  'Mahkeme odası ve tüm mesajları kalıcı olarak silinir. Taraflar odaya artık erişemez; mahkeme kaydı "silindi" olarak kalır.',
                confirmLabel: 'Sohbeti sil',
                danger: true,
                reasonLabel: 'İşlem nedeni (opsiyonel)',
                reasonPlaceholder: 'Kısaca yazın…',
              }
            : null;

  const confirmDisabled =
    busy ||
    (action === 'ban' && reason.trim().length < BAN_MIN_REASON) ||
    (action === 'delete_account' && reason.trim().length < DELETE_MIN_REASON);

  const renderMessage = (message: ChatMessage) => {
    if (message.kind === 'system') {
      return (
        <View key={message.id} style={{ alignItems: 'center', paddingVertical: 2 }}>
          <View
            style={{
              maxWidth: '94%',
              borderRadius: radius.md,
              backgroundColor: colors.surface,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              paddingHorizontal: spacing.md,
              paddingVertical: 6,
              gap: 2,
            }}
          >
            <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
              {message.body}
            </AppText>
            <AppText
              variant="small"
              color={colors.muted}
              style={{ fontSize: 10, textAlign: 'center' }}
            >
              {fmtDateTime(message.createdAt)}
            </AppText>
          </View>
        </View>
      );
    }
    const mine = viewerId !== null && message.senderId === viewerId;
    const senderName = peerName(message.sender);
    const roleLabel =
      view && message.senderId === view.court.reporter_id
        ? 'Şikayet eden'
        : view && message.senderId === view.court.reported_user_id
          ? 'Şikayet edilen'
          : null;
    const authorLabel = mine
      ? null
      : roleLabel
        ? `${roleLabel} · ${senderName}`
        : `Yönetici · ${senderName}`;
    return (
      <SupportBubble
        key={message.id}
        tr={NO_TRANSLATION}
        data={{
          id: message.id,
          mine,
          body: message.body,
          kind: message.kind,
          createdAt: message.createdAt,
          deletedForAll: message.deletedForAll,
          replyToBody: null,
          attachments: [],
          gift: null,
          isRead: true,
          authorLabel,
        }}
      />
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <SupportThreadHeader
          name="Şikayet mahkemesi"
          statusText={
            view
              ? `${view.court.status === 'open' ? 'Açık mahkeme' : 'Kapatıldı'} · dosya ${shortId(
                  view.court.id
                )} · açılış ${fmtDateTime(view.court.opened_at)}`
              : 'Yükleniyor…'
          }
          fallbackHref={MODERATION_HREF}
          onRefresh={() => void load('refresh')}
        />

        {loading && !view ? (
          <LoadingBlock label="Mahkeme yükleniyor…" />
        ) : error && !view ? (
          <View style={{ padding: spacing.lg }}>
            <ErrorBlock message={error} onRetry={retry} />
          </View>
        ) : view && reporter && reported ? (
          <>
            {/* Dosya şeridi: taraflar, şikayet özeti ve yönetici işlemleri */}
            <View
              style={{
                paddingHorizontal: spacing.md,
                paddingTop: spacing.sm,
                paddingBottom: spacing.xs,
                gap: spacing.xs,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                backgroundColor: colors.background,
              }}
            >
              <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                <ReportPersonChip person={reporter} role="Şikayet eden" onPress={openPerson} />
                <ReportPersonChip
                  person={reported}
                  role="Şikayet edilen"
                  tone="reported"
                  onPress={openPerson}
                />
              </View>

              {view.report && reportState && reportCause ? (
                <View style={{ gap: 3 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.xs,
                      flexWrap: 'wrap',
                    }}
                  >
                    <StatusBadge label={reportState.label} tone={reportState.tone} />
                    <StatusBadge label={reportCause.label} tone={reportCause.tone} />
                    <AppText variant="small" color={colors.textSecondary}>
                      {fmtDateTime(view.report.created_at)}
                    </AppText>
                    {reportedBanned ? (
                      <StatusBadge label="Yaptırım uygulandı" tone="success" />
                    ) : null}
                    {view.court.status === 'closed' ? (
                      <StatusBadge label="Kapatıldı" tone="neutral" />
                    ) : null}
                  </View>
                  {view.report.details ? (
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                      {view.report.details}
                    </AppText>
                  ) : null}
                </View>
              ) : null}

              {hasActions ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {canBan ? (
                    <ActionPill
                      label="Banla"
                      icon="hammer"
                      tone="danger"
                      disabled={busy}
                      onPress={() => openAction('ban')}
                    />
                  ) : null}
                  {canDeleteAccount ? (
                    <ActionPill
                      label="Hesabı sil"
                      icon="trash"
                      tone="danger"
                      disabled={busy}
                      onPress={() => openAction('delete_account')}
                    />
                  ) : null}
                  {canClose ? (
                    <ActionPill
                      label="Sohbeti kapat"
                      icon="lock-closed"
                      tone="neutral"
                      disabled={busy}
                      onPress={() => openAction('close')}
                    />
                  ) : null}
                  {canDeleteChat ? (
                    <ActionPill
                      label="Sohbeti sil"
                      icon="trash"
                      tone="danger"
                      disabled={busy}
                      onPress={() => openAction('delete_chat')}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>

            {notice ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.xs,
                  paddingHorizontal: spacing.md,
                  paddingTop: spacing.xs,
                }}
              >
                <Ionicons name="checkmark-circle" size={15} color={colors.success} />
                <AppText variant="small" color={colors.success} style={{ flex: 1 }}>
                  {notice}
                </AppText>
              </View>
            ) : null}

            {error ? (
              <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.xs }}>
                <InfoBanner tone="danger">{error}</InfoBanner>
              </View>
            ) : null}

            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ flex: 1 }}
            >
              <ScrollView
                ref={scrollRef}
                style={{ flexGrow: 1 }}
                contentContainerStyle={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.md,
                  gap: spacing.sm,
                  flexGrow: 1,
                }}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                onContentSizeChange={() => {
                  if (!scrollToEndRef.current) return;
                  scrollToEndRef.current = false;
                  scrollRef.current?.scrollToEnd({ animated: false });
                }}
              >
                {hasMore ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={loadingOlder}
                    onPress={() => void loadOlder()}
                    style={{
                      alignSelf: 'center',
                      minHeight: 34,
                      justifyContent: 'center',
                      paddingHorizontal: spacing.md,
                      opacity: loadingOlder ? 0.5 : 1,
                    }}
                  >
                    <AppText variant="small" color={colors.accent}>
                      {loadingOlder ? 'Yükleniyor…' : 'Daha eski mesajları yükle'}
                    </AppText>
                  </Pressable>
                ) : null}
                {messages.length === 0 ? (
                  <EmptyBlock
                    title="Henüz mesaj yok"
                    hint="Taraflar yazdıklarında burada görünür; siz de ilk mesajı yazabilirsiniz."
                  />
                ) : (
                  messages.map(renderMessage)
                )}
              </ScrollView>

              {courtOpen ? (
                <SupportComposer
                  value={draft}
                  onChangeText={(value) => {
                    setDraft(value);
                    if (sendError) setSendError(null);
                  }}
                  placeholder="Taraflara yaz…"
                  onSend={() => void submit()}
                  sending={sending}
                  error={sendError}
                  note="Yazdıklarınızı şikayet eden, şikayet edilen ve tüm yöneticiler görür."
                />
              ) : (
                <View style={{ padding: spacing.md }}>
                  <InfoBanner tone="warning">
                    Mahkeme kapatıldı; oda salt okunur durumda. Geçmiş mesajlar okunabilir, yeni
                    mesaj yazılamaz.
                  </InfoBanner>
                </View>
              )}
            </KeyboardAvoidingView>
          </>
        ) : null}
      </SafeAreaView>

      <ReasonSheet
        visible={action !== null && sheetCopy !== null}
        title={sheetCopy?.title ?? ''}
        description={sheetCopy?.description}
        reason={reason}
        onChangeReason={(value) => {
          setReason(value);
          if (actionError) setActionError(null);
        }}
        confirmLabel={sheetCopy?.confirmLabel}
        danger={sheetCopy?.danger}
        busy={busy}
        error={actionError}
        confirmDisabled={confirmDisabled}
        reasonLabel={sheetCopy?.reasonLabel}
        reasonPlaceholder={sheetCopy?.reasonPlaceholder}
        onCancel={closeSheet}
        onConfirm={() => void confirmAction()}
      >
        {action === 'ban' ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Süre
            </AppText>
            <ChipBar
              options={BAN_DURATIONS}
              value={banDuration}
              onChange={(value) => {
                setBanDuration(value);
                if (actionError) setActionError(null);
              }}
              scroll={false}
            />
          </View>
        ) : null}
      </ReasonSheet>
    </View>
  );
}
