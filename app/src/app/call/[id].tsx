import { Ionicons } from '@expo/vector-icons';
import {
  AudioSession,
  LiveKitRoom,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
  VideoTrack,
} from '@livekit/react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ConnectionQuality,
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type RoomOptions,
} from 'livekit-client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/features/calls/CallContext';
import type { CallBilling } from '@/features/calls/api';
import type { CallRecord } from '@/features/calls/types';
import { callResultKey, formatDuration, resolvedDuration } from '@/features/calls/utils';
import { useCallBilling } from '@/features/calls/useCallBilling';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { fetchLivekitToken, type LiveKitToken } from '@/features/livekit/api';
import { displayName } from '@/features/profile/utils';
import type { PublicProfile } from '@/features/profile/types';
import { blockUser } from '@/features/safety/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const DARK_BACKGROUND = '#0B0D10';

function formatLiveDuration(startedAt: string | null, locale: string): string {
  if (!startedAt) return '00:00';
  const elapsed = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
  return formatDuration(Number.isFinite(elapsed) ? elapsed : 0, locale);
}

function useLiveDuration(startedAt: string | null, active: boolean, locale: string): string {
  const [label, setLabel] = useState(() => formatLiveDuration(startedAt, locale));

  useEffect(() => {
    if (!active) return;
    const tick = () => setLabel(formatLiveDuration(startedAt, locale));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [active, startedAt, locale]);

  return label;
}

export default function CallScreen() {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    call,
    peer,
    phase,
    failure,
    busy,
    accept,
    reject,
    cancel,
    hangUp,
    markConnected,
    markReconnecting,
    markDisconnected,
    ensureCall,
    dismiss,
  } = useCall();

  const [session, setSession] = useState<
    | { callId: string; attempt: number; token: LiveKitToken; error?: undefined }
    | { callId: string; attempt: number; token?: undefined; error: TranslationKey }
    | null
  >(null);
  const [audioToken, setAudioToken] = useState<LiveKitToken | null>(null);
  const [tokenAttempt, setTokenAttempt] = useState(0);
  const [localFailure, setLocalFailure] = useState<{
    callId: string | null;
    error: TranslationKey | null;
  }>({ callId: null, error: null });
  const [missing, setMissing] = useState<{ callId: string | null }>({ callId: null });
  const missingCall = missing.callId === id;

  const currentSession =
    session && session.callId === id && session.attempt === tokenAttempt ? session : null;
  const token = currentSession?.token ?? null;
  const tokenError = currentSession?.error ?? null;
  const localError = localFailure.callId === id ? localFailure.error : null;
  const liveToken = call?.id === id && call.status === 'accepted' ? token : null;
  const audioReady = liveToken != null && audioToken === liveToken;

  useEffect(() => {
    if (!id) return;
    let active = true;
    ensureCall(id).then((found) => {
      if (active && !found) setMissing({ callId: id });
    });
    return () => {
      active = false;
    };
  }, [ensureCall, id]);

  useEffect(() => {
    if (!id || call?.id !== id || call.status !== 'accepted') return;
    let active = true;
    fetchLivekitToken(id)
      .then((next) => {
        if (active) setSession({ callId: id, attempt: tokenAttempt, token: next });
      })
      .catch(() => {
        if (active) setSession({ callId: id, attempt: tokenAttempt, error: 'calls.error.token' });
      });
    return () => {
      active = false;
    };
  }, [call?.id, call?.status, id, tokenAttempt]);

  useEffect(() => {
    if (!liveToken) return;
    let active = true;
    AudioSession.startAudioSession()
      .catch(() => {
        // Ses oturumu başlatılamazsa LiveKit varsayılanlarıyla devam edilir.
      })
      .finally(() => {
        if (active) setAudioToken(liveToken);
      });
    return () => {
      active = false;
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, [liveToken]);

  const blockingBack = phase !== 'idle' && phase !== 'ended';
  useEffect(() => {
    if (!blockingBack) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      void hangUp();
      return true;
    });
    return () => subscription.remove();
  }, [blockingBack, hangUp]);

  const handleClose = useCallback(() => {
    dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/calls');
    }
  }, [dismiss, router]);

  const handleFatal = useCallback(
    (key: TranslationKey) => {
      if (localError) return;
      setLocalFailure({ callId: id, error: key });
      void hangUp('connection_lost');
    },
    [hangUp, id, localError]
  );

  const handleBalanceExhausted = useCallback(() => {
    if (localError) return;
    setLocalFailure({ callId: id, error: 'calls.result.insufficientBalance' });
    void hangUp('completed');
  }, [hangUp, id, localError]);

  const billing = useCallBilling({
    callId: id ?? null,
    enabled:
      call?.id === id &&
      call.status === 'accepted' &&
      (phase === 'connected' || phase === 'reconnecting'),
    isCaller: call?.callerId === user?.id,
    onFatal: handleFatal,
    onExhausted: handleBalanceExhausted,
  });

  if (!call || call.id !== id) {
    return (
      <SafeAreaView
        style={[styles.preScreen, { direction: isRTL ? 'rtl' : 'ltr' }]}
        edges={['top', 'bottom']}
      >
        <StatusBar style="dark" />
        <View style={styles.loadingBox}>
          {missingCall ? (
            <View style={{ width: '100%', paddingHorizontal: spacing.xl, gap: spacing.md }}>
              <Notice tone="error" message={t('calls.error.invalid')} />
              <Button label={t('calls.close')} variant="secondary" onPress={handleClose} />
            </View>
          ) : (
            <>
              <ActivityIndicator color={colors.accent} />
              <AppText variant="caption" color={colors.muted}>
                {t('common.loading')}
              </AppText>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const isLive = phase === 'connected' || phase === 'reconnecting';

  return (
    <View style={{ flex: 1, direction: isRTL ? 'rtl' : 'ltr' }}>
      <StatusBar style={isLive ? 'light' : 'dark'} />

      {phase === 'incoming' ? (
        <IncomingStage
          call={call}
          peer={peer}
          busy={busy}
          failure={failure}
          onAccept={() => void accept()}
          onReject={() => void reject()}
        />
      ) : phase === 'outgoing' ? (
        <OutgoingStage call={call} peer={peer} busy={busy} onCancel={() => void cancel()} />
      ) : phase === 'ended' ? (
        <EndedStage
          call={call}
          peer={peer}
          failure={localError ?? failure}
          onClose={handleClose}
        />
      ) : token && audioReady ? (
        <LiveCallStage
          call={call}
          peer={peer}
          token={token}
          billing={billing}
          onConnected={markConnected}
          onReconnecting={markReconnecting}
          onDisconnected={() => void markDisconnected()}
          onEnd={() => void hangUp()}
          onFatal={handleFatal}
          routerReport={() => {
            if (!peer) return;
            void hangUp().then(() => {
              router.replace({ pathname: '/report/[userId]', params: { userId: peer.id } });
            });
          }}
          onBlock={() => {
            if (!peer) return;
            void (async () => {
              await hangUp();
              try {
                await blockUser(peer.id);
                Alert.alert(t('safety.blockSuccess'));
              } catch {
                Alert.alert(t('common.error'), t('errors.unknown'));
              }
            })();
          }}
        />
      ) : (
        <ConnectingStage
          call={call}
          peer={peer}
          error={tokenError}
          busy={busy}
          onCancel={() => void hangUp()}
          onRetry={() => setTokenAttempt((value) => value + 1)}
        />
      )}
    </View>
  );
}

interface StageProps {
  call: CallRecord;
  peer: PublicProfile | null;
}

function PricePill({ price, dark = false }: { price: number; dark?: boolean }) {
  const { t } = useI18n();
  return (
    <View
      style={[
        styles.pricePill,
        { backgroundColor: dark ? 'rgba(255,255,255,0.16)' : colors.coinSoft },
      ]}
    >
      <Ionicons name="logo-bitcoin" size={13} color={dark ? '#F4D58A' : colors.coin} />
      <AppText variant="small" color={dark ? '#F4D58A' : colors.coin}>
        {t('discover.pricePerMinute', { price })}
      </AppText>
    </View>
  );
}

function PeerIdentity({ peer, dark = false }: { peer: PublicProfile | null; dark?: boolean }) {
  const { t, language } = useI18n();
  const country = getCountry(peer?.countryCode);
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <AppText variant={dark ? 'heading' : 'title'} color={dark ? '#FFFFFF' : colors.text}>
        {peer ? displayName(peer) : t('common.user')}
      </AppText>
      {peer ? (
        <AppText variant="caption" color={dark ? 'rgba(255,255,255,0.68)' : colors.textSecondary}>
          @{peer.username}
        </AppText>
      ) : null}
      {country ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <AppText style={{ fontSize: 14 }}>{flagEmoji(country.code)}</AppText>
          <AppText variant="caption" color={dark ? 'rgba(255,255,255,0.68)' : colors.textSecondary}>
            {countryName(country, language)}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function RoundAction({
  icon,
  label,
  tone,
  loading = false,
  onPress,
  dark = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  tone: 'accept' | 'danger' | 'neutral';
  loading?: boolean;
  onPress: () => void;
  dark?: boolean;
}) {
  const background =
    tone === 'accept' ? colors.success : tone === 'danger' ? colors.danger : dark ? 'rgba(255,255,255,0.14)' : colors.surfaceStrong;
  const iconColor = tone === 'neutral' && !dark ? colors.text : '#FFFFFF';

  return (
    <View style={{ alignItems: 'center', gap: 6, minWidth: 76 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={loading}
        style={({ pressed }) => [
          styles.roundAction,
          { backgroundColor: background },
          pressed ? { opacity: 0.8 } : null,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={iconColor} />
        ) : (
          <Ionicons name={icon} size={26} color={iconColor} />
        )}
      </Pressable>
      <AppText variant="small" color={dark ? 'rgba(255,255,255,0.78)' : colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

function IncomingStage({
  call,
  peer,
  busy,
  failure,
  onAccept,
  onReject,
}: StageProps & {
  busy: boolean;
  failure: TranslationKey | null;
  onAccept: () => void;
  onReject: () => void;
}) {
  const { t } = useI18n();
  return (
    <SafeAreaView style={styles.preScreen} edges={['top', 'bottom']}>
      <View style={styles.preContent}>
        <View style={styles.preHeader}>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <AppText variant="small" color={colors.danger}>
              {t('calls.incomingTitle')}
            </AppText>
          </View>
          <PricePill price={call.pricePerMinute} />
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={132} />
          </View>
          <PeerIdentity peer={peer} />
          <AppText variant="caption" color={colors.muted} style={{ marginTop: spacing.sm }}>
            {t('calls.incomingBody')}
          </AppText>
          {failure ? (
            <View style={{ alignSelf: 'stretch', marginTop: spacing.md }}>
              <Notice tone="error" message={t(failure)} />
            </View>
          ) : null}
        </View>

        <View style={styles.preActions}>
          <RoundAction icon="close" label={t('calls.decline')} tone="danger" onPress={onReject} />
          <RoundAction
            icon="videocam"
            label={t('calls.answer')}
            tone="accept"
            loading={busy}
            onPress={onAccept}
          />
        </View>
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('calls.billingNote', { price: call.pricePerMinute })}
        </AppText>
      </View>
    </SafeAreaView>
  );
}

function OutgoingStage({
  call,
  peer,
  busy,
  onCancel,
}: StageProps & { busy: boolean; onCancel: () => void }) {
  const { t } = useI18n();
  return (
    <SafeAreaView style={styles.preScreen} edges={['top', 'bottom']}>
      <View style={styles.preContent}>
        <View style={styles.preHeader}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('calls.outgoingTitle')}
          </AppText>
          <PricePill price={call.pricePerMinute} />
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={132} />
          </View>
          <PeerIdentity peer={peer} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md }}>
            <ActivityIndicator color={colors.accent} size="small" />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('calls.ringing')}
            </AppText>
          </View>
          <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.xs }}>
            {t('calls.ringingHint')}
          </AppText>
        </View>

        <View style={styles.preActions}>
          <RoundAction
            icon="close"
            label={t('calls.cancel')}
            tone="danger"
            loading={busy}
            onPress={onCancel}
          />
        </View>
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('calls.billingNote', { price: call.pricePerMinute })}
        </AppText>
      </View>
    </SafeAreaView>
  );
}

function ConnectingStage({
  call,
  peer,
  error,
  busy,
  onCancel,
  onRetry,
}: StageProps & {
  error: TranslationKey | null;
  busy: boolean;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <SafeAreaView style={styles.preScreen} edges={['top', 'bottom']}>
      <View style={styles.preContent}>
        <View style={styles.preHeader}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('calls.connectingTitle')}
          </AppText>
          <PricePill price={call.pricePerMinute} />
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={132} />
          </View>
          <PeerIdentity peer={peer} />
          {error ? (
            <View style={{ alignSelf: 'stretch', marginTop: spacing.lg, gap: spacing.md }}>
              <Notice tone="error" message={t(error)} />
              <Button label={t('common.retry')} onPress={onRetry} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg }}>
              <ActivityIndicator color={colors.accent} />
              <AppText variant="caption" color={colors.textSecondary}>
                {t('calls.connectingBody')}
              </AppText>
            </View>
          )}
        </View>

        <View style={styles.preActions}>
          <RoundAction
            icon="close"
            label={t('calls.end')}
            tone="danger"
            loading={busy}
            onPress={onCancel}
          />
        </View>
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('calls.billingNote', { price: call.pricePerMinute })}
        </AppText>
      </View>
    </SafeAreaView>
  );
}

function EndedStage({
  call,
  peer,
  failure,
  onClose,
}: StageProps & { failure: TranslationKey | null; onClose: () => void }) {
  const { t, locale, formatNumber } = useI18n();
  const { user } = useAuth();
  const duration = resolvedDuration(call);
  const resultKey = callResultKey(call, user?.id ?? '', failure);
  const isCaller = call.callerId === user?.id;

  return (
    <SafeAreaView style={styles.preScreen} edges={['top', 'bottom']}>
      <View style={styles.preContent}>
        <View style={styles.preHeader}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('calls.endedTitle')}
          </AppText>
          <PricePill price={call.pricePerMinute} />
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={112} />
          </View>
          <PeerIdentity peer={peer} />
          <AppText variant="body" color={colors.textSecondary} style={{ marginTop: spacing.md, textAlign: 'center' }}>
            {t(resultKey)}
          </AppText>
          {duration > 0 ? (
            <View style={styles.durationPill}>
              <Ionicons name="time-outline" size={14} color={colors.textSecondary} />
              <AppText variant="caption" color={colors.textSecondary}>
                {t('calls.durationValue', { duration: formatDuration(duration, locale) })}
              </AppText>
            </View>
          ) : null}
          {call.billingStatus === 'settled' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm }}>
              {isCaller ? (
                <View style={[styles.durationPill, { backgroundColor: colors.coinSoft }]}>
                  <Ionicons name="logo-bitcoin" size={14} color={colors.coin} />
                  <AppText variant="caption" color={colors.coin}>
                    {t('calls.chargedValue', { coins: formatNumber(call.chargedCoins) })}
                  </AppText>
                </View>
              ) : null}
              <View style={styles.durationPill}>
                <Ionicons name="stopwatch-outline" size={14} color={colors.textSecondary} />
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('calls.billedDuration', { duration: formatDuration(call.billedSeconds, locale) })}
                </AppText>
              </View>
            </View>
          ) : call.billingStatus === 'unbilled' ? (
            <AppText variant="small" color={colors.muted}>
              {t('calls.noCharge')}
            </AppText>
          ) : null}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Button label={t('calls.close')} onPress={onClose} />
          {call.billingStatus !== 'unbilled' ? (
            <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
              {t('calls.billingNote', { price: call.pricePerMinute })}
            </AppText>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const roomOptions: RoomOptions = {
  adaptiveStream: true,
  videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
};

function LiveCallStage({
  call,
  peer,
  token,
  billing,
  onConnected,
  onReconnecting,
  onDisconnected,
  onEnd,
  onFatal,
  routerReport,
  onBlock,
}: StageProps & {
  token: LiveKitToken;
  billing: CallBilling | null;
  onConnected: () => void;
  onReconnecting: () => void;
  onDisconnected: () => void;
  onEnd: () => void;
  onFatal: (key: TranslationKey) => void;
  routerReport: () => void;
  onBlock: () => void;
}) {
  const fatalRef = useRef(false);

  return (
    <View style={{ flex: 1, backgroundColor: DARK_BACKGROUND }}>
      <LiveKitRoom
        serverUrl={token.url}
        token={token.token}
        connect
        audio
        video
        options={roomOptions}
        onConnected={onConnected}
        onDisconnected={() => {
          onDisconnected();
        }}
        onError={() => {
          if (fatalRef.current) return;
          fatalRef.current = true;
          onFatal('calls.error.connection');
        }}
        onMediaDeviceFailure={() => {
          if (fatalRef.current) return;
          fatalRef.current = true;
          onFatal('calls.error.permission');
        }}
      >
        <ConnectedCallView
          call={call}
          peer={peer}
          billing={billing}
          onReconnecting={onReconnecting}
          onConnected={onConnected}
          onDisconnected={onDisconnected}
          onEnd={onEnd}
          routerReport={routerReport}
          onBlock={onBlock}
        />
      </LiveKitRoom>
    </View>
  );
}

function usePeerQuality(peerIdentity: string | undefined): ConnectionQuality {
  const room = useRoomContext();
  const subscribe = useCallback(
    (onChange: () => void) => {
      room.on(RoomEvent.ConnectionQualityChanged, onChange);
      return () => {
        room.off(RoomEvent.ConnectionQualityChanged, onChange);
      };
    },
    [room]
  );
  const getSnapshot = useCallback(() => {
    if (!peerIdentity) return ConnectionQuality.Unknown;
    return room.remoteParticipants.get(peerIdentity)?.connectionQuality ?? ConnectionQuality.Unknown;
  }, [peerIdentity, room]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function ConnectedCallView({
  call,
  peer,
  billing,
  onReconnecting,
  onConnected,
  onDisconnected,
  onEnd,
  routerReport,
  onBlock,
}: StageProps & {
  billing: CallBilling | null;
  onReconnecting: () => void;
  onConnected: () => void;
  onDisconnected: () => void;
  onEnd: () => void;
  routerReport: () => void;
  onBlock: () => void;
}) {
  const { t, locale, formatNumber } = useI18n();
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const remotes = useRemoteParticipants();
  const tracks = useTracks([Track.Source.Camera]);

  const remote = remotes[0];
  const remoteTrack = tracks.find((ref) => ref.participant.identity !== localParticipant.identity);
  const localTrack = tracks.find((ref) => ref.participant.identity === localParticipant.identity);
  const quality = usePeerQuality(remote?.identity);
  const duration = useLiveDuration(call.answeredAt, true, locale);
  const wasConnected = useRef(false);
  const [flipping, setFlipping] = useState(false);

  useEffect(() => {
    if (connectionState === ConnectionState.Connected) {
      wasConnected.current = true;
      onConnected();
    } else if (
      connectionState === ConnectionState.Reconnecting ||
      connectionState === ConnectionState.SignalReconnecting
    ) {
      onReconnecting();
    } else if (connectionState === ConnectionState.Disconnected && wasConnected.current) {
      onDisconnected();
    }
  }, [connectionState, onConnected, onDisconnected, onReconnecting]);

  const reconnecting =
    connectionState === ConnectionState.Reconnecting ||
    connectionState === ConnectionState.SignalReconnecting;
  const statusLabel = reconnecting
    ? t('calls.status.reconnecting')
    : connectionState !== ConnectionState.Connected
      ? t('calls.status.connecting')
      : quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost
        ? t('calls.status.weak')
        : t('calls.status.connected');
  const statusColor =
    reconnecting ||
    connectionState !== ConnectionState.Connected ||
    quality === ConnectionQuality.Poor ||
    quality === ConnectionQuality.Lost
      ? colors.warning
      : colors.success;

  async function toggleMicrophone() {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch {
      // Donanım/izin hatası LiveKit durumuna yansır; ek kontrol gerekmez.
    }
  }

  async function toggleCamera() {
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch {
      // Kamera izni yoksa kullanıcıya kontrollerden geri bildirim verilir.
    }
  }

  async function flipCamera() {
    if (flipping) return;
    setFlipping(true);
    try {
      const devices = await Room.getLocalDevices('videoinput');
      if (devices.length > 1) {
        const currentId = room.getActiveDevice('videoinput');
        const currentIndex = devices.findIndex((device) => device.deviceId === currentId);
        const next = devices[(currentIndex + 1) % devices.length];
        await room.switchActiveDevice('videoinput', next.deviceId);
      }
    } catch {
      // Tek kamera veya desteklenmeyen cihazlarda sessizce yoksay.
    } finally {
      setFlipping(false);
    }
  }

  function openSafetyMenu() {
    if (!peer) return;
    Alert.alert(t('calls.safetyTitle'), undefined, [
      {
        text: t('safety.block'),
        style: 'destructive',
        onPress: onBlock,
      },
      {
        text: t('safety.report'),
        onPress: routerReport,
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }

  const remoteCameraOn = remoteTrack && remote?.isCameraEnabled !== false;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      {remoteCameraOn ? (
        <VideoTrack
          trackRef={remoteTrack}
          style={styles.remoteVideo}
          objectFit="cover"
          mirror={false}
          zOrder={0}
        />
      ) : (
        <View style={styles.remoteFallback}>
          <Avatar
            uri={peer?.avatarUrl ?? null}
            name={peer ? displayName(peer) : null}
            size={112}
          />
        </View>
      )}

      <View style={styles.callHeader}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} size={38} />
          <View style={{ flex: 1 }}>
            <AppText variant="heading" color="#FFFFFF" numberOfLines={1}>
              {peer ? displayName(peer) : t('common.user')}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
              <AppText variant="small" color="rgba(255,255,255,0.76)">
                {statusLabel}
              </AppText>
              {remote && !remote.isMicrophoneEnabled ? (
                <>
                  <Ionicons name="mic-off" size={12} color="rgba(255,255,255,0.76)" />
                  <AppText variant="small" color="rgba(255,255,255,0.76)">
                    {t('calls.muted')}
                  </AppText>
                </>
              ) : null}
            </View>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 5 }}>
          <View style={styles.darkChip}>
            <Ionicons name="time-outline" size={13} color="#FFFFFF" />
            <AppText variant="small" color="#FFFFFF">
              {duration}
            </AppText>
          </View>
          <PricePill price={call.pricePerMinute} dark />
        </View>
      </View>

      {billing?.isCaller ? (
        <View style={styles.billingBar}>
          <View style={{ flex: 1 }}>
            <AppText variant="small" color="rgba(255,255,255,0.62)">
              {t('calls.remaining')}
            </AppText>
            <AppText variant="heading" color={billing.lowBalance ? '#F4D58A' : '#FFFFFF'}>
              {billing.remainingSeconds !== null ? formatDuration(billing.remainingSeconds, locale) : '—'}
            </AppText>
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="small" color="rgba(255,255,255,0.62)">
              {t('calls.balance')}
            </AppText>
            <AppText variant="heading" color="#FFFFFF">
              {billing.balanceTotal !== null ? formatNumber(billing.balanceTotal) : '—'}
            </AppText>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <AppText variant="small" color="rgba(255,255,255,0.62)">
              {t('calls.charged')}
            </AppText>
            <AppText variant="heading" color="#FFFFFF">
              {formatNumber(billing.estimatedCharge)}
            </AppText>
          </View>
        </View>
      ) : null}

      {billing?.isCaller && billing.lowBalance && billing.remainingSeconds !== null ? (
        <View style={styles.lowBalanceBanner}>
          <Ionicons name="alert-circle" size={16} color={colors.warning} />
          <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
            {t('calls.lowBalanceBody', { duration: formatDuration(billing.remainingSeconds, locale) })}
          </AppText>
        </View>
      ) : null}

      <View style={{ flex: 1 }} />

      <View style={styles.localPreview}>
        {localTrack && isCameraEnabled ? (
          <VideoTrack
            trackRef={localTrack}
            style={{ flex: 1 }}
            objectFit="cover"
            mirror={false}
            zOrder={1}
          />
        ) : (
          <View style={styles.localOff}>
            <Ionicons name="videocam-off" size={18} color="rgba(255,255,255,0.72)" />
          </View>
        )}
      </View>

      <View style={styles.controls}>
        <ControlButton
          icon={isMicrophoneEnabled ? 'mic' : 'mic-off'}
          label={isMicrophoneEnabled ? t('calls.mic') : t('calls.micOff')}
          onPress={() => void toggleMicrophone()}
        />
        <ControlButton
          icon={isCameraEnabled ? 'videocam' : 'videocam-off'}
          label={isCameraEnabled ? t('calls.camera') : t('calls.cameraOff')}
          onPress={() => void toggleCamera()}
        />
        <ControlButton
          icon="camera-reverse-outline"
          label={t('calls.flip')}
          loading={flipping}
          onPress={() => void flipCamera()}
        />
        <ControlButton icon="shield-outline" label={t('calls.safety')} onPress={openSafetyMenu} />
        <View style={{ alignItems: 'center', gap: 6, flex: 1 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('calls.end')}
            onPress={onEnd}
            style={({ pressed }) => [styles.endButton, pressed ? { opacity: 0.82 } : null]}
          >
            <Ionicons name="call" size={26} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
          </Pressable>
          <AppText variant="small" color="rgba(255,255,255,0.78)">
            {t('calls.end')}
          </AppText>
        </View>
      </View>
    </SafeAreaView>
  );
}

function ControlButton({
  icon,
  label,
  loading = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  loading?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={loading}
        style={({ pressed }) => [styles.controlButton, pressed ? { opacity: 0.78 } : null]}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Ionicons name={icon} size={24} color="#FFFFFF" />
        )}
      </Pressable>
      <AppText variant="small" color="rgba(255,255,255,0.78)" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  preScreen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  preContent: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  preHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  pricePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  avatarRing: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 6,
    backgroundColor: colors.background,
  },
  preActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingBottom: spacing.lg,
  },
  roundAction: {
    width: 68,
    height: 68,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    marginTop: spacing.sm,
  },
  remoteVideo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  remoteFallback: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DARK_BACKGROUND,
  },
  callHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: 'rgba(11,13,16,0.46)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  billingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(11,13,16,0.62)',
  },
  lowBalanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  darkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  localPreview: {
    position: 'absolute',
    end: spacing.lg,
    bottom: 168,
    width: 96,
    height: 134,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  localOff: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    backgroundColor: 'rgba(11,13,16,0.72)',
  },
  controlButton: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  endButton: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
