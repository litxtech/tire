import { Ionicons } from '@expo/vector-icons';
import { VideoTrack } from '@livekit/react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { radius, spacing } from '@/constants/theme';
import { formatDuration } from '@/features/calls/utils';
import { useI18n, type TranslationKey } from '@/i18n';
import type { UseLiveCoHostResult } from './useLiveCoHost';
import type { LiveCoBroadcast, LivePkBattle, LiveRoom } from './types';

/** Sunucudaki davet TTL'i (live_cohost_invite_ttl); geri sayım çubuğu bunu oranlar. */
const CO_INVITE_TTL_SECONDS = 45;

type PanelTrack = ComponentProps<typeof VideoTrack>['trackRef'];

export interface LiveCoPanel {
  /** Yüzün sahibi; pencereyi hangisinin doldurduğunu kimlik belirler. */
  userId: string;
  name: string;
  avatarUrl: string | null;
  /** Pencerenin köşesindeki rol etiketi: yayıncı mı konuk mu. */
  tagKey: TranslationKey;
  /** Bu yüzün ortak yayında topladığı coin. */
  coins: number;
  trackRef: PanelTrack;
  /** Yüz ekranda ama kamerası kapalı: görüntü yerine avatar durur. */
  cameraOff: boolean;
  /** Kendi görüntüsü aynadan gösterilir, karşıdaki gerçek yönünde. */
  mirror: boolean;
}

interface LiveCoSplitProps {
  panels: LiveCoPanel[];
  /** Arka plan dönüşünde yüzeyi yeniden kurmak için kullanılan sayılar. */
  resumeNonce: number;
  videoEpoch: number;
}

/**
 * İki pencere: aynı odada iki yüz, TikTok düzeninde üst üste, ince şeffaf
 * kenarlıkla. Görüntü katmanının yerini alır; tek yüz açıkken çizilmez.
 */
export function LiveCoSplit({ panels, resumeNonce, videoEpoch }: LiveCoSplitProps) {
  const { t, formatNumber } = useI18n();
  return (
    <View style={styles.split} pointerEvents="none">
      {panels.map((panel, index) => (
        <View key={panel.userId} style={[styles.panel, index === 0 ? styles.panelTop : null]}>
          {panel.trackRef && !panel.cameraOff ? (
            <VideoTrack
              trackRef={panel.trackRef}
              key={`${panel.userId}:${panel.trackRef.publication?.trackSid ?? 'face'}:${resumeNonce}:${videoEpoch}`}
              style={StyleSheet.absoluteFill}
              objectFit="cover"
              mirror={panel.mirror}
              zOrder={index}
            />
          ) : (
            <View style={styles.panelFallback}>
              <Avatar
                uri={panel.avatarUrl}
                name={panel.name}
                userId={panel.userId}
                size={62}
              />
              <View style={styles.panelOffRow}>
                <Ionicons name="videocam-off-outline" size={13} color="rgba(255,255,255,0.8)" />
                <AppText variant="small" color="rgba(255,255,255,0.86)">
                  {t(panel.cameraOff ? 'live.hostCameraOff' : 'live.prep.videoWait')}
                </AppText>
              </View>
            </View>
          )}

          {/* Şeffaf kenarlık: görüntünün üstüne çizilir, içeriği bastırmaz. */}
          <View style={styles.panelFrame} pointerEvents="none" />

          <View style={styles.panelTag} pointerEvents="none">
            <AppText variant="small" color="#FFFFFF" numberOfLines={1} style={styles.panelName}>
              {panel.name || t('common.user')}
            </AppText>
            <View style={styles.panelCoinRow}>
              <Ionicons name="gift" size={11} color="#FDE68A" />
              <AppText variant="small" color="#FDE68A" style={styles.panelCoin}>
                {formatNumber(panel.coins)}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.66)" style={styles.panelRole}>
                {t(panel.tagKey)}
              </AppText>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

interface LiveCoLayerProps {
  co: UseLiveCoHostResult;
  isHost: boolean;
  live: LiveRoom;
  meId: string | null;
}

/**
 * Ortak yayın katmanı: konuk için gelen davet kartı, yayıncı için bekleyen
 * davet şeridi ve iki yüz köprüsü. Aday listesi artık izleyici listesinin
 * içindedir; ayrı bir seçici katmanı yoktur. İki yüz ekrandayken köprüdeki
 * düğme yayını bitirir (yayıncı) veya ekrandan çıkar (konuk).
 */
export function LiveCoLayer({ co, isHost, live, meId }: LiveCoLayerProps) {
  const { t, formatNumber } = useI18n();
  const insets = useSafeAreaInsets();
  const active = co.active;
  const incoming = co.incoming;
  const outgoing = co.outgoing;
  const [answering, setAnswering] = useState<'accept' | 'decline' | null>(null);
  const [noticeKey, setNoticeKey] = useState<TranslationKey | null>(null);

  // Hata balonu kendiliğinden düşer; eylemi bloke etmez.
  const errorKey = co.errorKey;
  const clearError = co.clearError;
  useEffect(() => {
    if (!errorKey) return undefined;
    const timer = setTimeout(clearError, 2800);
    return () => clearTimeout(timer);
  }, [clearError, errorKey]);

  // Davet düşerse (süre, ret, iptal) kartın neden düştüğü tek cümleyle söylenir.
  // Yalnızca davet kimliği izlenir: balon açıkken kart tazelenirse mesaj yitmesin.
  const pendingId = outgoing?.cobroadcastId ?? incoming?.cobroadcastId ?? null;
  const wasPendingRef = useRef(false);
  const acceptedRef = useRef(false);
  useEffect(() => {
    acceptedRef.current = !!active;
  }, [active]);
  useEffect(() => {
    if (pendingId) {
      wasPendingRef.current = true;
      return undefined;
    }
    if (!wasPendingRef.current || acceptedRef.current) return undefined;
    wasPendingRef.current = false;
    // Balon zamanlayıcı geri çağrısında açılır ve kapanır; efekt gövdesi durum
    // yazmaz, kabul sonrası iki yüze geçen kartta gereksiz uyarı da bırakmaz.
    const open = setTimeout(() => setNoticeKey('live.coEnded'), 120);
    const close = setTimeout(() => setNoticeKey(null), 2800);
    return () => {
      clearTimeout(open);
      clearTimeout(close);
    };
  }, [pendingId]);

  const inviteProgress = useMemo(() => {
    const seconds = incoming ? co.incomingSecondsLeft : co.secondsLeft;
    if (seconds === null) return 1;
    return Math.max(0, Math.min(1, seconds / CO_INVITE_TTL_SECONDS));
  }, [co.incomingSecondsLeft, co.secondsLeft, incoming]);

  const inviterName = incoming?.hostName || live.host?.displayName || '';

  const handleRespond = useCallback(
    async (accept: boolean) => {
      if (answering) return;
      setAnswering(accept ? 'accept' : 'decline');
      await co.respond(accept);
      setAnswering(null);
    },
    [answering, co]
  );

  /** Yayıncı bitirir, konuk ekrandan çıkar; ikisi de aynı RPC'yi çalıştırır. */
  const closing = active?.guestId === meId;

  return (
    /* Sohbet açma dokunuş katmanının üstünde kalır; ortak yayın kartı ve
       köprü düğmeleri sohbeti açmadan kendi işini yapar. */
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.layer]}>
      {/* Köprü: iki yüzün toplamı izleyiciye, bitir/çık sözü taraflara yazılır. */}
      {active ? (
        isHost || closing ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(closing ? 'live.coLeave' : 'live.coEnd')}
            onPress={() => void co.end()}
            style={({ pressed }) => [styles.bridge, pressed ? { opacity: 0.82 } : null]}
          >
            <Ionicons
              name={closing ? 'close' : 'stop-circle-outline'}
              size={13}
              color="rgba(255,255,255,0.92)"
            />
            <AppText variant="small" color="rgba(255,255,255,0.92)" style={styles.bridgeText}>
              {t(closing ? 'live.coLeave' : 'live.coEnd')}
            </AppText>
          </Pressable>
        ) : (
          <View style={styles.bridge} pointerEvents="none">
            <Ionicons name="gift" size={12} color="#FDE68A" />
            <AppText variant="small" color="#FDE68A" style={styles.bridgeText}>
              {t('live.coSplit', {
                host: active.hostName || t('live.coHost'),
                hostCoins: formatNumber(active.coinsHost),
                guest: active.guestName || t('live.coGuest'),
                guestCoins: formatNumber(active.coinsGuest),
              })}
            </AppText>
          </View>
        )
      ) : null}

      {isHost && outgoing ? (
        <View style={[styles.pendingCard, { bottom: insets.bottom + 150 }]}>
          <LinearGradient
            colors={['rgba(56,189,248,0.34)', 'rgba(14,17,25,0.94)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Avatar
            uri={outgoing.guestAvatar}
            name={outgoing.guestName}
            userId={outgoing.guestId}
            size={34}
          />
          <View style={styles.pendingText}>
            <AppText variant="body" color="#FFFFFF" numberOfLines={1} style={styles.pendingName}>
              {outgoing.guestName || t('common.user')}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.78)">
              {t('live.coPending')}
            </AppText>
          </View>
          {co.secondsLeft !== null ? (
            <View style={styles.pendingCountdown}>
              <Ionicons name="time-outline" size={12} color="#FFFFFF" />
              <AppText variant="small" color="#FFFFFF" style={styles.countdownText}>
                {formatDuration(co.secondsLeft)}
              </AppText>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('live.coCancel')}
            onPress={() => void co.end()}
            style={({ pressed }) => [styles.iconAction, pressed ? { opacity: 0.8 } : null]}
          >
            <Ionicons name="close" size={14} color="rgba(255,255,255,0.92)" />
          </Pressable>
          <View style={styles.pendingTrack} pointerEvents="none">
            <View style={[styles.pendingBar, { width: `${inviteProgress * 100}%` }]} />
          </View>
        </View>
      ) : null}

      {incoming ? (
        <View style={[styles.inviteCard, { bottom: insets.bottom + 150 }]}>
          <LinearGradient
            colors={['rgba(56,189,248,0.4)', 'rgba(168,85,247,0.26)', 'rgba(14,17,25,0.96)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.inviteHead}>
            <View style={styles.inviteTagRow}>
              <Ionicons name="videocam-outline" size={12} color="#BAE6FD" />
              <AppText variant="small" color="#BAE6FD" style={styles.inviteTagText}>
                {t('live.co')}
              </AppText>
            </View>
            <View style={{ flex: 1 }} />
            {co.incomingSecondsLeft !== null ? (
              <View style={styles.pendingCountdown}>
                <Ionicons name="time-outline" size={12} color="#FFFFFF" />
                <AppText variant="small" color="#FFFFFF" style={styles.countdownText}>
                  {formatDuration(co.incomingSecondsLeft)}
                </AppText>
              </View>
            ) : null}
          </View>

          <View style={styles.inviteWho}>
            <Avatar
              uri={incoming.hostAvatar ?? live.host?.avatarUrl ?? null}
              name={inviterName}
              userId={incoming.hostId}
              size={46}
            />
            <View style={styles.inviteWhoText}>
              <AppText variant="heading" color="#FFFFFF" numberOfLines={1} style={styles.inviteName}>
                {t('live.coIncoming', { name: inviterName || t('common.user') })}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.82)" style={styles.inviteSub}>
                {t('live.coIncomingSub')}
              </AppText>
            </View>
          </View>

          {co.incomingSecondsLeft !== null ? (
            <View style={styles.pendingTrack} pointerEvents="none">
              <View style={[styles.pendingBar, { width: `${inviteProgress * 100}%` }]} />
            </View>
          ) : null}

          <View style={styles.inviteActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('live.coDecline')}
              accessibilityState={{ disabled: answering !== null, busy: answering === 'decline' }}
              disabled={answering !== null}
              onPress={() => void handleRespond(false)}
              style={({ pressed }) => [
                styles.inviteDecline,
                pressed ? { opacity: 0.82 } : null,
                answering === 'decline' ? { opacity: 0.6 } : null,
              ]}
            >
              <AppText variant="body" color="#FFFFFF" style={styles.inviteDeclineText}>
                {t('live.coDecline')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('live.coAccept')}
              accessibilityState={{ disabled: answering !== null, busy: answering === 'accept' }}
              disabled={answering !== null}
              onPress={() => void handleRespond(true)}
              style={({ pressed }) => [
                styles.inviteAccept,
                pressed ? { opacity: 0.9 } : null,
                answering === 'accept' ? { opacity: 0.7 } : null,
              ]}
            >
              <LinearGradient
                colors={['#38BDF8', '#A855F7']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {answering === 'accept' ? (
                <PulseDot size={11} color="#FFFFFF" />
              ) : (
                <Ionicons name="videocam" size={17} color="#FFFFFF" />
              )}
              <AppText variant="body" color="#FFFFFF" style={styles.inviteAcceptText}>
                {t('live.coAccept')}
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {errorKey ? (
        <View style={[styles.snackbar, { bottom: insets.bottom + 150 }]}>
          <Ionicons name="alert-circle" size={14} color="#FCA5A5" />
          <AppText variant="small" color="#FEE2E2">
            {t(errorKey)}
          </AppText>
        </View>
      ) : noticeKey ? (
        <View style={[styles.noticeToast, { bottom: insets.bottom + 150 }]}>
          <Ionicons name="checkmark-circle" size={14} color="#86EFAC" />
          <AppText variant="small" color="#DCFCE7">
            {t(noticeKey)}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * İki yüzün pencere verisi: kimlik yayıncı mı konuk mu, görüntü kimde, coin
 * hangi köşede yazılacak. Sahne tek yerden hesabı görsün diye burada durur.
 */
export function buildCoPanels(args: {
  live: LiveRoom;
  co: LiveCoBroadcast | null;
  meId: string | null;
  hostTrack: PanelTrack;
  guestTrack: PanelTrack;
  hostCameraOff: boolean;
  guestCameraOff: boolean;
}): LiveCoPanel[] {
  const { live, co, meId, hostTrack, guestTrack, hostCameraOff, guestCameraOff } = args;
  if (!co) return [];
  const guestId = co.guestId;
  return [
    {
      userId: live.hostId,
      name: co.hostName || live.host?.displayName || '',
      avatarUrl: co.hostAvatar ?? live.host?.avatarUrl ?? null,
      tagKey: 'live.coHost',
      coins: co.coinsHost,
      trackRef: hostTrack,
      cameraOff: hostCameraOff,
      mirror: live.hostId === meId,
    },
    {
      userId: guestId,
      name: co.guestName || live.cohost?.displayName || '',
      avatarUrl: co.guestAvatar ?? live.cohost?.avatarUrl ?? null,
      tagKey: 'live.coGuest',
      coins: co.coinsGuest,
      trackRef: guestTrack,
      cameraOff: guestCameraOff,
      mirror: guestId === meId,
    },
  ];
}

/**
 * PK'nın iki penceresi: kabul edilen maçta ekran iki yüze bölünür. İlk pencere
 * izlenen odanın yayıncısı, ikincisi rakip yayıncıdır; rakip görüntüsü kendi
 * odasına açılan ikinci izleyici bağlantısından gelir (`usePkOpponent`).
 * Skorlar PK paketinden okunur. Maç etkin değilse (bitti, rakip çıktı, davet
 * düştü) boş döner; sahne tek yüz tam ekrana geri döner.
 */
export function buildPkPanels(args: {
  battle: LivePkBattle | null;
  liveId: string;
  meId: string | null;
  localTrack: PanelTrack;
  opponentTrack: PanelTrack;
  localCameraOff: boolean;
  opponentCameraOff: boolean;
}): LiveCoPanel[] {
  const {
    battle,
    liveId,
    meId,
    localTrack,
    opponentTrack,
    localCameraOff,
    opponentCameraOff,
  } = args;
  if (!battle || battle.status !== 'active') return [];
  if (battle.roomA !== liveId && battle.roomB !== liveId) return [];
  const localIsA = battle.roomA === liveId;
  const local = localIsA
    ? {
        hostId: battle.hostA,
        name: battle.hostAName,
        avatar: battle.hostAAvatar,
        coins: battle.scoreA,
      }
    : {
        hostId: battle.hostB,
        name: battle.hostBName,
        avatar: battle.hostBAvatar,
        coins: battle.scoreB,
      };
  const rival = localIsA
    ? {
        hostId: battle.hostB,
        name: battle.hostBName,
        avatar: battle.hostBAvatar,
        coins: battle.scoreB,
      }
    : {
        hostId: battle.hostA,
        name: battle.hostAName,
        avatar: battle.hostAAvatar,
        coins: battle.scoreA,
      };
  if (!local.hostId || !rival.hostId) return [];
  return [
    {
      userId: local.hostId,
      name: local.name || '',
      avatarUrl: local.avatar,
      tagKey: 'live.pk',
      coins: local.coins,
      trackRef: localTrack,
      cameraOff: localCameraOff,
      mirror: local.hostId === meId,
    },
    {
      userId: rival.hostId,
      name: rival.name || '',
      avatarUrl: rival.avatar,
      tagKey: 'live.pk',
      coins: rival.coins,
      trackRef: opponentTrack,
      cameraOff: opponentCameraOff,
      mirror: rival.hostId === meId,
    },
  ];
}

const GLASS = {
  borderRadius: radius.md,
  backgroundColor: 'rgba(20,24,33,0.82)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.12)',
} as const;

/** Panellerin kendi içinde yüzen katmanları (çerçeve, etiket şeridi). */
const FILL = {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
} as const;

const styles = StyleSheet.create({
  layer: {
    zIndex: 6,
  },
  split: {
    ...FILL,
    flexDirection: 'column',
    gap: 8,
    padding: 8,
    paddingTop: 4,
  },
  panel: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: 'rgba(11,13,16,0.6)',
    justifyContent: 'flex-end',
  },
  panelTop: {
    marginTop: 0,
  },
  panelFrame: {
    ...FILL,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.34)',
  },
  panelFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(15,18,26,0.9)',
  },
  panelOffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  panelTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm + 1,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(11,13,16,0.5)',
  },
  panelName: {
    flexShrink: 1,
    fontWeight: '800',
  },
  panelCoinRow: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  panelCoin: {
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  panelRole: {
    marginLeft: 2,
    fontWeight: '700',
  },
  bridge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,13,16,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    zIndex: 12,
    elevation: 12,
  },
  bridgeText: {
    fontWeight: '800',
  },
  pendingCard: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    overflow: 'hidden',
    ...GLASS,
  },
  pendingText: {
    flex: 1,
    gap: 1,
  },
  pendingName: {
    fontWeight: '800',
  },
  pendingCountdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(186,230,253,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(186,230,253,0.34)',
  },
  countdownText: {
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  iconAction: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  pendingTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  pendingBar: {
    height: 3,
    backgroundColor: '#BAE6FD',
  },
  inviteCard: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
    padding: spacing.md,
    overflow: 'hidden',
    ...GLASS,
    borderColor: 'rgba(186,230,253,0.3)',
  },
  inviteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inviteTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inviteTagText: {
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  inviteWho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inviteWhoText: {
    flex: 1,
    gap: 2,
  },
  inviteName: {
    fontWeight: '800',
  },
  inviteSub: {
    fontWeight: '600',
  },
  inviteActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inviteDecline: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  inviteDeclineText: {
    fontWeight: '800',
  },
  inviteAccept: {
    flex: 1.25,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.full,
    overflow: 'hidden',
    shadowColor: '#38BDF8',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  inviteAcceptText: {
    fontWeight: '800',
  },
  noticeToast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '88%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,13,16,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(134,239,172,0.34)',
  },
  snackbar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(69,10,10,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.4)',
  },
});
