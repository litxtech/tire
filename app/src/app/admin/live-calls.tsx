import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  AudioSession,
  LiveKitRoom,
  useConnectionState,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
  VideoTrack,
} from '@livekit/react-native';
import {
  ConnectionState,
  RoomEvent,
  Track,
  type Participant,
  type RemoteParticipant,
  type RoomOptions,
  type TrackPublication,
} from 'livekit-client';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc, type CallRow, type Paged } from '@/features/admin/api';
import { fmtCoins, fmtDateTime } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
} from '@/features/admin/ui';
import { bytesToUtf8 } from '@/features/gifts/encoding';
import { fetchAdminLiveToken, type LiveKitToken } from '@/features/livekit/api';

const OBSERVER_PREFIX = 'six7_admin_observer_';
const LIVE_LIMIT = 50;
const POLL_MS = 5000;
const MONITOR_ROLES = ['super_admin', 'admin', 'moderator'];
const CALL_CHAT_TOPIC = 'sigo.callchat';
const GIFT_DATA_TOPIC = 'sigo.gift';
const MAX_FEED_EVENTS = 200;

type FeedKind = 'chat' | 'gift' | 'join' | 'leave' | 'camera' | 'mic' | 'admin' | 'system';

interface LiveFeedEvent {
  id: string;
  kind: FeedKind;
  at: string;
  actorName: string | null;
  text: string;
}

type BanMode = 'timed' | 'permanent';

const BAN_PRESETS: { label: string; hours: number }[] = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

let feedSequence = 0;

// RN'de tek-PeerConnection modu uzak kamerayı bağlamaz; gözlemci de aynı
// ayarlarla bağlanır ki karşı tarafın görüntüsü siyah kalmasın.
const watchRoomOptions: RoomOptions = {
  singlePeerConnection: false,
  adaptiveStream: true,
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
  reconnectPolicy: {
    nextRetryDelayInMs: (context) => Math.min(500 * 2 ** context.retryCount, 5000),
  },
};

function feedMeta(kind: FeedKind): { label: string; background: string; text: string } {
  switch (kind) {
    case 'chat':
      return { label: 'SOHBET', background: colors.accentSoft, text: colors.accent };
    case 'gift':
      return { label: 'HEDİYE', background: colors.coinSoft, text: colors.coin };
    case 'join':
      return { label: 'KATILIM', background: colors.successSoft, text: colors.success };
    case 'leave':
      return { label: 'AYRILDI', background: colors.warningSoft, text: colors.warning };
    case 'camera':
      return { label: 'KAMERA', background: colors.surfaceStrong, text: colors.textSecondary };
    case 'mic':
      return { label: 'MİKROFON', background: colors.surfaceStrong, text: colors.textSecondary };
    case 'admin':
      return { label: 'YÖNETİCİ', background: colors.dangerSoft, text: colors.danger };
    default:
      return { label: 'SİSTEM', background: colors.surfaceStrong, text: colors.textSecondary };
  }
}

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function banDurationLabel(hours: number): string {
  if (hours % 24 === 0 && hours >= 24) {
    const days = hours / 24;
    return days === 30 ? '30 gün' : `${days} gün`;
  }
  return `${hours} saat`;
}

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function liveErrorMessage(error: unknown): string {
  if (error instanceof Error && /connect|websocket|signal/i.test(error.message)) {
    return 'Görüşme odasına bağlanılamadı. Görüşme sona ermiş olabilir.';
  }
  return adminErrorMessage(error);
}

export default function AdminLiveCallsScreen() {
  const { me, has } = useAdmin();
  const canMonitor =
    has('calls.view') && Boolean(me && MONITOR_ROLES.includes(me.role));
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CallRow | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const selectedRef = useRef<CallRow | null>(null);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const load = useCallback(
    () =>
      adminRpc<Paged<CallRow>>('admin_list_calls', {
        p_search: null,
        p_status: 'accepted',
        p_user_id: null,
        p_limit: LIVE_LIMIT,
        p_offset: 0,
      }),
    []
  );
  const query = useAdminQuery(load, canMonitor);
  const reloadRef = useRef(query.reload);
  useEffect(() => {
    reloadRef.current = query.reload;
  }, [query.reload]);

  // Yalnızca ekran odaklıyken, uygulama ön plandayken ve izleme penceresi
  // kapalıyken 5 saniyede bir yenilenir.
  useFocusEffect(
    useCallback(() => {
      if (!canMonitor) return undefined;
      const tick = () => {
        if (AppState.currentState !== 'active') return;
        if (selectedRef.current) return;
        reloadRef.current();
      };
      const timer = setInterval(tick, POLL_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (selectedRef.current) return;
        reloadRef.current();
      });
      const secondTimer = setInterval(() => {
        if (AppState.currentState === 'active') setNow(Date.now());
      }, 1000);
      return () => {
        clearInterval(timer);
        clearInterval(secondTimer);
        subscription.remove();
      };
    }, [canMonitor])
  );

  const rows = useMemo(() => {
    const list = query.data?.rows ?? [];
    const needle = search.trim().toLowerCase().replace(/^@/, '');
    if (!needle) return list;
    return list.filter((row) =>
      [row.caller_username, row.callee_username, row.room_name, row.id]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(needle))
    );
  }, [query.data, search]);

  if (!canMonitor) {
    return (
      <AdminPage>
        <AdminHeader title="Görüntülü Görüşenler" subtitle="Canlı görüşme denetimi" />
        <InfoBanner tone="danger">
          Canlı görüşme izleme yalnızca süper yönetici, yönetici ve moderatör rolleri için açıktır.
        </InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminHeader
        title="Görüntülü Görüşenler"
        subtitle="Şu anda görüntülü görüşen kullanıcılar; seçip canlı izleyin"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => query.reload()}
            disabled={query.loading}
            style={styles.refreshButton}
          >
            {query.loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={18} color={colors.accent} />
            )}
          </Pressable>
        }
      />

      <View style={{ gap: spacing.sm }}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Kullanıcı adı, oda veya görüşme ID ara…"
            placeholderTextColor={colors.muted}
            autoCorrect={false}
            autoCapitalize="none"
            style={styles.searchInput}
          />
          {search ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Aramayı temizle"
              onPress={() => setSearch('')}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <InfoBanner tone="warning">
          İzlemeye başladığınızda tarafların ekranında üst butonların yanında robot simgesiyle
          “Denetim” rozeti görünür. İzleme başlangıcı denetim kaydına yazılır; görüntü veya ses kaydı
          alınmaz. Liste yalnızca bu ekran açıkken 5 saniyede bir yenilenir.
        </InfoBanner>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm, paddingTop: spacing.sm }}
      >
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Aktif görüntülü görüşme yok"
            hint={
              search.trim()
                ? 'Aramayla eşleşen görüşme bulunamadı.'
                : 'Kullanıcılar görüntülü görüşmeye başladığında burada listelenir.'
            }
          />
        ) : null}
        {rows.map((row) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`@${row.caller_username} ve @${row.callee_username} görüşmesini izle`}
            onPress={() => setSelected(row)}
          >
            <SectionCard
              title={`@${row.caller_username} → @${row.callee_username}`}
              subtitle={`${fmtDateTime(row.answered_at ?? row.created_at)} · ${formatElapsed(
                row.answered_at,
                now
              )}`}
              right={<Badge label="Canlı" tone="success" />}
            >
              <View style={styles.cardFooter}>
                <AppText variant="small" color={colors.textSecondary}>
                  {fmtCoins(row.price_per_minute)} / dk
                </AppText>
                <View style={{ flex: 1 }} />
                <View style={styles.watchAction}>
                  <Ionicons name="eye-outline" size={15} color={colors.accent} />
                  <AppText variant="caption" color={colors.accent}>
                    İzle
                  </AppText>
                </View>
              </View>
            </SectionCard>
          </Pressable>
        ))}
      </ScrollView>

      {selected ? <LiveWatchSheet call={selected} onClose={() => setSelected(null)} /> : null}
    </AdminPage>
  );
}

interface TokenState {
  key: string;
  token?: LiveKitToken;
  error?: string;
}

interface ConnectionSnapshot {
  key: string;
  error: string | null;
  ended: boolean;
}

function LiveWatchSheet({ call, onClose }: { call: CallRow; onClose: () => void }) {
  const { me, has } = useAdmin();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [expanded, setExpanded] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const requestKey = `${call.id}:${attempt}`;
  const [tokenState, setTokenState] = useState<TokenState | null>(null);
  const [connection, setConnection] = useState<ConnectionSnapshot | null>(null);
  const [events, setEvents] = useState<LiveFeedEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [bannedIds, setBannedIds] = useState<Set<string>>(() => new Set());
  const [banTarget, setBanTarget] = useState<{
    id: string;
    username: string;
    roleLabel: string;
  } | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);
  const [banError, setBanError] = useState<string | null>(null);

  const canBan = has('users.manage') && Boolean(me);
  const wide = width >= 860;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    fetchAdminLiveToken(call.id)
      .then((next) => {
        if (alive) setTokenState({ key: requestKey, token: next });
      })
      .catch((caught) => {
        if (alive) setTokenState({ key: requestKey, error: liveErrorMessage(caught) });
      });
    return () => {
      alive = false;
    };
  }, [call.id, requestKey]);

  const appendEvent = useCallback(
    (kind: FeedKind, actorName: string | null, text: string) => {
      const at = new Date().toISOString();
      setEvents((prev) => {
        const last = prev[0];
        if (
          last &&
          last.kind === kind &&
          last.actorName === actorName &&
          last.text === text &&
          Date.now() - new Date(last.at).getTime() < 1200
        ) {
          return prev;
        }
        const next: LiveFeedEvent = {
          id: `feed-${Date.now()}-${feedSequence++}`,
          kind,
          at,
          actorName,
          text,
        };
        return [next, ...prev].slice(0, MAX_FEED_EVENTS);
      });
    },
    []
  );

  const currentToken = tokenState?.key === requestKey ? tokenState : null;
  const token = currentToken?.token ?? null;
  const loadingToken = currentToken === null;
  const tokenError = currentToken?.error ?? null;
  const connectionError = connection?.key === requestKey ? connection.error : null;
  const ended = connection?.key === requestKey ? connection.ended : false;
  const connected = Boolean(connection?.key === requestKey && !connection.error && !connection.ended);

  const statusText = loadingToken
    ? 'Denetim bağlantısı hazırlanıyor…'
    : tokenError
      ? 'Bağlantı kurulamadı'
      : ended
        ? 'Görüşme sona erdi'
        : connectionError
          ? 'Bağlantı hatası'
          : connected
            ? 'Canlı'
            : 'Bağlanıyor…';

  const openBan = useCallback((target: { id: string; username: string; roleLabel: string }) => {
    setBanError(null);
    setBanReason('');
    setBanMode('timed');
    setBanHours(24);
    setBanTarget(target);
  }, []);

  const submitBan = useCallback(async () => {
    if (!banTarget || banBusy) return;
    const reason = banReason.trim();
    if (reason.length < 3) {
      setBanError('Ban nedeni en az 3 karakter olmalı.');
      return;
    }
    setBanBusy(true);
    setBanError(null);
    try {
      const durationHours = banMode === 'timed' ? banHours : null;
      await adminRpc('admin_ban_user', {
        p_user_id: banTarget.id,
        p_duration_hours: durationHours,
        p_reason: reason,
      });
      setBannedIds((prev) => new Set(prev).add(banTarget.id));
      const durationText =
        banMode === 'timed' ? `${banDurationLabel(banHours)} süreyle` : 'kalıcı olarak';
      appendEvent(
        'admin',
        me?.username ?? 'Yönetici',
        `@${banTarget.username} ${durationText} banlandı. Gerekçe: ${reason}`
      );
      setBanTarget(null);
    } catch (caught) {
      setBanError(adminErrorMessage(caught));
    } finally {
      setBanBusy(false);
    }
  }, [appendEvent, banHours, banMode, banReason, banTarget, banBusy, me]);

  const horizontalPad = spacing.xl;
  const stageWidth =
    wide && expanded ? (width - horizontalPad * 2 - spacing.md) * 0.64 : width - horizontalPad * 2;
  const tileHeight = Math.max(140, Math.round((stageWidth * 9) / 16));
  const participants = [
    { id: call.caller_id, username: call.caller_username, roleLabel: 'Arayan' },
    { id: call.callee_id, username: call.callee_username, roleLabel: 'Cevaplayan' },
  ];

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (expanded) setExpanded(false);
        else onClose();
      }}
    >
      <StatusBar hidden={expanded} style="light" />
      <View style={[styles.watchRoot, expanded ? styles.watchRootFull : styles.watchRootCompact]}>
        {!expanded ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="İzlemeyi kapat"
            onPress={onClose}
          />
        ) : null}
        <View
          style={[
            styles.watchPanel,
            expanded ? styles.watchPanelFull : styles.watchPanelCompact,
            { paddingTop: expanded ? insets.top + spacing.sm : spacing.md },
          ]}
        >
          <View style={styles.watchHeader}>
            <View style={{ flex: 1, minWidth: 120 }}>
              <AppText variant="heading" numberOfLines={1}>
                Canlı Görüşme Denetimi
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                @{call.caller_username} ↔ @{call.callee_username}
              </AppText>
            </View>
            <View style={styles.watchHeaderActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={expanded ? 'Tam ekrandan çık' : 'Tam ekran'}
                onPress={() => setExpanded((value) => !value)}
                style={({ pressed }) => [styles.headerBtn, pressed ? { opacity: 0.7 } : null]}
              >
                <Ionicons
                  name={expanded ? 'contract-outline' : 'expand-outline'}
                  size={15}
                  color={colors.text}
                />
                <AppText variant="small" color={colors.text}>
                  {expanded ? 'Tam ekrandan çık' : 'Tam ekran'}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="İzlemeyi kapat"
                onPress={onClose}
                style={({ pressed }) => [
                  styles.headerBtn,
                  styles.headerCloseBtn,
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons name="close-circle-outline" size={15} color={colors.danger} />
                <AppText variant="small" color={colors.danger}>
                  İzlemeyi kapat
                </AppText>
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={expanded ? { flex: 1 } : { flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{
              paddingBottom: expanded ? insets.bottom + spacing.xl : spacing.xl,
              gap: spacing.md,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.watchMeta}>
              <Badge label="Denetim oturumu kaydedilir" tone="accent" />
              <AppText
                variant="small"
                color={colors.textSecondary}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {call.room_name}
              </AppText>
            </View>
            <View style={styles.watchStatusRow}>
              {connected ? (
                <View style={styles.liveState}>
                  <View style={styles.liveDot} />
                  <AppText variant="small" color={colors.success}>
                    Canlı
                  </AppText>
                </View>
              ) : (
                <View style={styles.liveState}>
                  {!ended && !tokenError && !connectionError ? (
                    <ActivityIndicator size="small" color={colors.muted} />
                  ) : (
                    <Ionicons name="alert-circle-outline" size={15} color={colors.muted} />
                  )}
                  <AppText variant="small" color={colors.textSecondary}>
                    {statusText}
                  </AppText>
                </View>
              )}
              <View style={{ flex: 1 }} />
              <AppText variant="small" color={colors.textSecondary}>
                Süre: {formatElapsed(call.answered_at, now)}
              </AppText>
            </View>

            {loadingToken ? (
              <View style={[styles.watchPlaceholder, { height: tileHeight }]}>
                <ActivityIndicator color={colors.accent} />
                <AppText variant="caption" color={colors.textSecondary}>
                  Denetim bağlantısı hazırlanıyor…
                </AppText>
              </View>
            ) : tokenError ? (
              <ErrorBlock message={tokenError} onRetry={retry} />
            ) : token ? (
              <View style={[styles.watchColumns, wide && expanded ? styles.watchColumnsWide : null]}>
                <View style={[styles.watchMain, wide && expanded ? { flex: 1.6 } : null]}>
                  {ended ? (
                    <View style={[styles.watchPlaceholder, { height: tileHeight }]}>
                      <Ionicons name="call-outline" size={28} color={colors.muted} />
                      <AppText variant="body">Görüşme sona erdi.</AppText>
                      <AppText
                        variant="caption"
                        color={colors.textSecondary}
                        style={{ textAlign: 'center' }}
                      >
                        Bağlantı kapandı; izleme oturumu tamamlandı.
                      </AppText>
                    </View>
                  ) : connectionError ? (
                    <ErrorBlock message={connectionError} onRetry={retry} />
                  ) : (
                    <LiveKitRoom
                      key={requestKey}
                      serverUrl={token.url}
                      token={token.token}
                      connect
                      audio={false}
                      video={false}
                      options={watchRoomOptions}
                      onConnected={() =>
                        setConnection({ key: requestKey, error: null, ended: false })
                      }
                      onDisconnected={() =>
                        setConnection({ key: requestKey, error: null, ended: true })
                      }
                      onError={(error) =>
                        setConnection({
                          key: requestKey,
                          error: liveErrorMessage(error),
                          ended: false,
                        })
                      }
                    >
                      <WatchRoomStage call={call} tileHeight={tileHeight} onEvent={appendEvent} />
                    </LiveKitRoom>
                  )}

                  {canBan ? (
                    <View style={styles.sidePanel}>
                      <View style={styles.sectionHeader}>
                        <AppText variant="heading">Katılımcılar</AppText>
                        <AppText variant="caption" color={colors.textSecondary}>
                          Süreli veya kalıcı ban
                        </AppText>
                      </View>
                      {participants.map((participant) => {
                        const isSelf = participant.id === me?.user_id;
                        const isBanned = bannedIds.has(participant.id);
                        return (
                          <View key={participant.id} style={styles.banRow}>
                            <View style={{ flex: 1 }}>
                              <AppText variant="body" numberOfLines={1}>
                                @{participant.username}
                              </AppText>
                              <AppText variant="caption" color={colors.textSecondary}>
                                {participant.roleLabel}
                              </AppText>
                            </View>
                            {isBanned ? (
                              <Badge label="Banlandı" tone="danger" />
                            ) : isSelf ? (
                              <Badge label="Siz" tone="neutral" />
                            ) : (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`@${participant.username} kullanıcısını banla`}
                                onPress={() => openBan(participant)}
                                style={({ pressed }) => [
                                  styles.banButton,
                                  pressed ? { opacity: 0.7 } : null,
                                ]}
                              >
                                <Ionicons name="ban-outline" size={15} color={colors.danger} />
                                <AppText variant="caption" color={colors.danger}>
                                  Banla
                                </AppText>
                              </Pressable>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  <AppText variant="small" color={colors.muted}>
                    Tarafların ekranında robot simgesiyle “Denetim” rozeti görünür. Görüntü ve ses
                    kaydedilmez; yalnızca canlı izlenir. “İzlemeyi kapat” yalnızca sizin izleme
                    pencerenizi kapatır, görüşmeyi sonlandırmaz.
                  </AppText>
                </View>

                <View style={[styles.watchSide, wide && expanded ? { flex: 1 } : null]}>
                  <View style={styles.sidePanel}>
                    <View style={styles.sectionHeader}>
                      <AppText variant="heading">Canlı Akış</AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {events.length} olay · en yeni üstte
                      </AppText>
                    </View>
                    {events.length === 0 ? (
                      <AppText variant="caption" color={colors.textSecondary}>
                        Henüz sohbet mesajı veya olay yok. Görüşmede yazılanlar, hediyeler, katılım
                        ve kamera/mikrofon değişiklikleri burada anlık görünür.
                      </AppText>
                    ) : (
                      events.map((event) => {
                        const meta = feedMeta(event.kind);
                        return (
                          <View key={event.id} style={styles.feedRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <AppText variant="small" color={colors.muted}>
                                {formatClock(event.at)}
                              </AppText>
                              <View
                                style={[
                                  styles.feedTag,
                                  { backgroundColor: meta.background },
                                ]}
                              >
                                <AppText variant="small" color={meta.text}>
                                  {meta.label}
                                </AppText>
                              </View>
                              {event.actorName ? (
                                <AppText
                                  variant="small"
                                  color={colors.textSecondary}
                                  numberOfLines={1}
                                  style={{ flexShrink: 1 }}
                                >
                                  @{event.actorName}
                                </AppText>
                              ) : null}
                            </View>
                            <AppText variant="caption" color={colors.text}>
                              {event.text}
                            </AppText>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>
              </View>
            ) : null}
          </ScrollView>
        </View>

        {banTarget ? (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.banOverlay}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Ban penceresini kapat"
              onPress={() => {
                if (!banBusy) setBanTarget(null);
              }}
            />
            <View style={styles.banCard}>
              <View style={styles.banCardHead}>
                <View style={{ flex: 1 }}>
                  <AppText variant="heading">@{banTarget.username} için ban</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {banTarget.roleLabel} · Süreli veya kalıcı hesap banı
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  hitSlop={10}
                  onPress={() => {
                    if (!banBusy) setBanTarget(null);
                  }}
                >
                  <Ionicons name="close" size={22} color={colors.muted} />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}
              >
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: banMode === 'timed' }}
                    onPress={() => setBanMode('timed')}
                    style={[
                      styles.modeChip,
                      banMode === 'timed' ? styles.modeChipActive : null,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      color={banMode === 'timed' ? colors.onPrimary : colors.text}
                    >
                      Süreli
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: banMode === 'permanent' }}
                    onPress={() => setBanMode('permanent')}
                    style={[
                      styles.modeChip,
                      banMode === 'permanent' ? styles.modeChipActive : null,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      color={banMode === 'permanent' ? colors.onPrimary : colors.text}
                    >
                      Kalıcı
                    </AppText>
                  </Pressable>
                </View>

                {banMode === 'timed' ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Ban süresi
                    </AppText>
                    <View style={styles.presetRow}>
                      {BAN_PRESETS.map((preset) => {
                        const active = banHours === preset.hours;
                        return (
                          <Pressable
                            key={preset.hours}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setBanHours(preset.hours)}
                            style={[styles.presetChip, active ? styles.presetChipActive : null]}
                          >
                            <AppText
                              variant="small"
                              color={active ? colors.accent : colors.text}
                            >
                              {preset.label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <AppText variant="small" color={colors.muted}>
                      Süre dolunca hesap otomatik olarak yeniden etkinleştirilir.
                    </AppText>
                  </View>
                ) : (
                  <View style={styles.banWarning}>
                    <AppText variant="caption" color={colors.warning}>
                      Kalıcı ban bir yönetici kaldırana kadar sürer.
                    </AppText>
                  </View>
                )}

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Gerekçe (zorunlu)
                  </AppText>
                  <TextInput
                    value={banReason}
                    onChangeText={setBanReason}
                    placeholder="Ban nedenini yazın…"
                    placeholderTextColor={colors.muted}
                    multiline
                    maxLength={500}
                    style={styles.reasonInput}
                    textAlignVertical="top"
                  />
                </View>
                <AppText variant="small" color={colors.muted}>
                  İşlem kullanıcının oturumlarını iptal eder ve denetim kaydına yazılır. Yalnızca
                  hedef kullanıcıyı etkiler; izleme oturumunuz açık kalır.
                </AppText>
                {banError ? (
                  <View style={styles.banError}>
                    <AppText variant="caption" color={colors.danger}>
                      {banError}
                    </AppText>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label="Vazgeç"
                    variant="secondary"
                    disabled={banBusy}
                    onPress={() => setBanTarget(null)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={banMode === 'timed' ? 'Süreli banla' : 'Kalıcı banla'}
                    variant="danger"
                    loading={banBusy}
                    disabled={banReason.trim().length < 3}
                    onPress={() => void submitBan()}
                    style={{ flex: 1 }}
                  />
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        ) : null}
      </View>
    </Modal>
  );
}

function WatchRoomStage({
  call,
  tileHeight,
  onEvent,
}: {
  call: CallRow;
  tileHeight: number;
  onEvent: (kind: FeedKind, actorName: string | null, text: string) => void;
}) {
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const remotes = useRemoteParticipants();
  const cameraTracks = useTracks([Track.Source.Camera]);
  const micTracks = useTracks([Track.Source.Microphone]);
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    AudioSession.startAudioSession().catch(() => undefined);
    return () => {
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, []);

  const startedRef = useRef(false);
  useEffect(() => {
    if (connectionState === ConnectionState.Connected && !startedRef.current) {
      startedRef.current = true;
      onEventRef.current('system', null, 'Canlı denetim bağlantısı kuruldu.');
    }
  }, [connectionState]);

  useEffect(() => {
    if (!room) return undefined;
    const resolveName = (identity: string, fallback?: string) => {
      if (identity === call.caller_id) return call.caller_username;
      if (identity === call.callee_id) return call.callee_username;
      const raw = (fallback || identity || '').replace(/^@/, '');
      return raw;
    };
    const isObserver = (identity: string) => identity.startsWith(OBSERVER_PREFIX);
    const emit = (kind: FeedKind, actorName: string | null, text: string) =>
      onEventRef.current(kind, actorName, text);

    const onData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string
    ) => {
      if (!participant || isObserver(participant.identity)) return;
      if (topic !== CALL_CHAT_TOPIC && topic !== GIFT_DATA_TOPIC) return;
      let parsed: Record<string, unknown>;
      try {
        const value = JSON.parse(bytesToUtf8(payload)) as unknown;
        if (!value || typeof value !== 'object') return;
        parsed = value as Record<string, unknown>;
      } catch {
        return;
      }
      if (parsed.call_id !== call.id) return;
      if (parsed.sender_id !== participant.identity) return;
      const actor = resolveName(participant.identity, participant.name);
      if (topic === CALL_CHAT_TOPIC) {
        const body = typeof parsed.body === 'string' ? parsed.body.trim() : '';
        if (!body) return;
        emit('chat', actor, body.slice(0, 600));
        return;
      }
      const giftNameTr = typeof parsed.gift_name_tr === 'string' ? parsed.gift_name_tr.trim() : '';
      const giftNameEn = typeof parsed.gift_name_en === 'string' ? parsed.gift_name_en.trim() : '';
      const giftName = giftNameTr || giftNameEn || 'Hediye';
      const recipientId = typeof parsed.recipient_id === 'string' ? parsed.recipient_id : '';
      const recipientRaw =
        typeof parsed.recipient_display_name === 'string'
          ? parsed.recipient_display_name.trim().replace(/^@/, '')
          : '';
      const recipientName = recipientRaw || (recipientId ? resolveName(recipientId) : 'alıcı');
      const qtyRaw = parsed.quantity;
      const totalRaw = parsed.total_coins;
      const qty = typeof qtyRaw === 'number' ? qtyRaw : Number(qtyRaw) || 1;
      const total = typeof totalRaw === 'number' ? totalRaw : Number(totalRaw) || 0;
      emit('gift', actor, `→ @${recipientName}: ${giftName} ×${qty} (${total} coin)`);
    };

    const onParticipantConnected = (participant: RemoteParticipant) => {
      if (isObserver(participant.identity)) return;
      emit('join', resolveName(participant.identity, participant.name), 'görüşmeye bağlandı');
    };
    const onParticipantDisconnected = (participant: RemoteParticipant) => {
      if (isObserver(participant.identity)) return;
      emit('leave', resolveName(participant.identity, participant.name), 'görüşmeden ayrıldı');
    };
    const onTrackPublished = (publication: TrackPublication, participant: RemoteParticipant) => {
      if (isObserver(participant.identity)) return;
      const actor = resolveName(participant.identity, participant.name);
      if (publication.source === Track.Source.Camera) emit('camera', actor, 'kamerasını açtı');
      else if (publication.source === Track.Source.Microphone) {
        emit('mic', actor, 'mikrofonunu açtı');
      }
    };
    const onTrackUnpublished = (publication: TrackPublication, participant: RemoteParticipant) => {
      if (isObserver(participant.identity)) return;
      const actor = resolveName(participant.identity, participant.name);
      if (publication.source === Track.Source.Camera) emit('camera', actor, 'kamerasını kapattı');
      else if (publication.source === Track.Source.Microphone) {
        emit('mic', actor, 'mikrofonunu kapattı');
      }
    };
    const onTrackMuted = (publication: TrackPublication, participant: Participant) => {
      if (isObserver(participant.identity)) return;
      const actor = resolveName(participant.identity, participant.name);
      if (publication.source === Track.Source.Camera) emit('camera', actor, 'kamerasını kapattı');
      else if (publication.source === Track.Source.Microphone) {
        emit('mic', actor, 'mikrofonunu kapattı');
      }
    };
    const onTrackUnmuted = (publication: TrackPublication, participant: Participant) => {
      if (isObserver(participant.identity)) return;
      const actor = resolveName(participant.identity, participant.name);
      if (publication.source === Track.Source.Camera) emit('camera', actor, 'kamerasını açtı');
      else if (publication.source === Track.Source.Microphone) {
        emit('mic', actor, 'mikrofonunu açtı');
      }
    };

    room.on(RoomEvent.DataReceived, onData);
    room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.on(RoomEvent.TrackPublished, onTrackPublished);
    room.on(RoomEvent.TrackUnpublished, onTrackUnpublished);
    room.on(RoomEvent.TrackMuted, onTrackMuted);
    room.on(RoomEvent.TrackUnmuted, onTrackUnmuted);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
      room.off(RoomEvent.ParticipantConnected, onParticipantConnected);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
      room.off(RoomEvent.TrackPublished, onTrackPublished);
      room.off(RoomEvent.TrackUnpublished, onTrackUnpublished);
      room.off(RoomEvent.TrackMuted, onTrackMuted);
      room.off(RoomEvent.TrackUnmuted, onTrackUnmuted);
    };
  }, [
    call.callee_id,
    call.callee_username,
    call.caller_id,
    call.caller_username,
    call.id,
    room,
  ]);

  const peers = useMemo(
    () => remotes.filter((participant) => !participant.identity.startsWith(OBSERVER_PREFIX)),
    [remotes]
  );

  const micActiveByIdentity = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const ref of micTracks) {
      map.set(ref.participant.identity, !ref.publication.isMuted);
    }
    return map;
  }, [micTracks]);

  const ordered = useMemo(() => {
    const list = peers.map((participant) => {
      const cameraTrack =
        cameraTracks.find(
          (ref) =>
            ref.participant.identity === participant.identity &&
            ref.participant.identity !== room.localParticipant.identity
        ) ?? null;
      const isCaller = participant.identity === call.caller_id;
      const isCallee = participant.identity === call.callee_id;
      return {
        identity: participant.identity,
        username: isCaller
          ? call.caller_username
          : isCallee
            ? call.callee_username
            : participant.name || participant.identity.slice(0, 8),
        roleLabel: isCaller ? 'Arayan' : isCallee ? 'Cevaplayan' : 'Katılımcı',
        cameraTrack,
        micActive: micActiveByIdentity.get(participant.identity) ?? false,
        order: isCaller ? 0 : isCallee ? 1 : 2,
      };
    });
    return list.sort((a, b) => a.order - b.order);
  }, [
    call.callee_id,
    call.callee_username,
    call.caller_id,
    call.caller_username,
    cameraTracks,
    micActiveByIdentity,
    peers,
    room,
  ]);

  const connected = connectionState === ConnectionState.Connected;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.watchMeta}>
        {connected ? (
          <View style={styles.liveState}>
            <View style={styles.liveDot} />
            <AppText variant="small" color={colors.success}>
              Canlı
            </AppText>
          </View>
        ) : (
          <View style={styles.liveState}>
            <ActivityIndicator size="small" color={colors.muted} />
            <AppText variant="small" color={colors.textSecondary}>
              Bağlanıyor…
            </AppText>
          </View>
        )}
        {ordered.length > 0 ? (
          <AppText variant="small" color={colors.textSecondary}>
            {ordered.length} katılımcı
          </AppText>
        ) : null}
      </View>

      {ordered.length === 0 ? (
        <View style={[styles.watchPlaceholder, { height: tileHeight }]}>
          <Ionicons name="videocam-outline" size={28} color={colors.muted} />
          <AppText variant="body">Görüntü bekleniyor…</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            Taraflar bağlandığında ve kameralarını açtığında görüntü burada belirir.
          </AppText>
        </View>
      ) : (
        ordered.map((peer) => (
          <View key={peer.identity} style={[styles.videoTile, { height: tileHeight }]}>
            {peer.cameraTrack ? (
              <VideoTrack
                trackRef={peer.cameraTrack}
                style={StyleSheet.absoluteFill}
                objectFit="cover"
                mirror={false}
                zOrder={0}
              />
            ) : (
              <View style={styles.tileOff}>
                <Ionicons name="videocam-off-outline" size={24} color="rgba(255,255,255,0.55)" />
                <AppText variant="small" color="rgba(255,255,255,0.65)">
                  Kamera kapalı
                </AppText>
              </View>
            )}
            <View style={styles.tileLabel}>
              <View style={styles.tileIdentity}>
                <AppText
                  variant="small"
                  color="#FFFFFF"
                  numberOfLines={1}
                  style={{ fontWeight: '700', flexShrink: 1 }}
                >
                  @{peer.username}
                </AppText>
                <AppText variant="small" color="rgba(255,255,255,0.82)">
                  {peer.roleLabel}
                </AppText>
              </View>
              <View style={styles.tileStatusRow}>
                <View style={styles.tileStatusItem}>
                  <Ionicons
                    name={peer.cameraTrack ? 'videocam-outline' : 'videocam-off-outline'}
                    size={13}
                    color="rgba(255,255,255,0.82)"
                  />
                  <AppText variant="small" color="rgba(255,255,255,0.82)">
                    {peer.cameraTrack ? 'Kamera açık' : 'Kamera kapalı'}
                  </AppText>
                </View>
                <View style={styles.tileStatusItem}>
                  <Ionicons
                    name={peer.micActive ? 'mic-outline' : 'mic-off-outline'}
                    size={13}
                    color="rgba(255,255,255,0.82)"
                  />
                  <AppText variant="small" color="rgba(255,255,255,0.82)">
                    {peer.micActive ? 'Mikrofon açık' : 'Mikrofon kapalı'}
                  </AppText>
                </View>
              </View>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 0,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  watchAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  watchRoot: {
    flex: 1,
  },
  watchRootFull: {
    backgroundColor: colors.background,
  },
  watchRootCompact: {
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  watchPanel: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
  },
  watchPanelFull: {
    flex: 1,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  watchPanelCompact: {
    maxHeight: '90%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.md,
  },
  watchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  watchHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    flexShrink: 1,
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  headerCloseBtn: {
    backgroundColor: colors.dangerSoft,
  },
  watchMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  watchStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  liveState: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  watchColumns: {
    gap: spacing.md,
  },
  watchColumnsWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  watchMain: {
    gap: spacing.md,
  },
  watchSide: {
    gap: spacing.md,
  },
  sidePanel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  banRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  banButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.dangerSoft,
  },
  feedRow: {
    gap: 3,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  feedTag: {
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  watchPlaceholder: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  videoTile: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#0B0D10',
    position: 'relative',
  },
  tileOff: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tileLabel: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: 'rgba(11,13,16,0.62)',
  },
  tileIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  tileStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tileStatusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  banOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  banCard: {
    backgroundColor: colors.background,
    borderRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  banCardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  modeChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeChipActive: {
    backgroundColor: colors.primary,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetChip: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: colors.accentSoft,
  },
  banWarning: {
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  reasonInput: {
    minHeight: 92,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.text,
  },
  banError: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
});
