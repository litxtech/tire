import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/features/calls/CallContext';
import { CallerDeviceBadge } from '@/features/calls/CallerDeviceBadge';
import { fetchWelcomeCallBonusText } from '@/features/calls/api';
import { silenceCallTone } from '@/features/calls/callToneEngine';
import { fetchProfilePresence } from '@/features/discover/api';
import type { ProfilePresence } from '@/features/discover/types';
import { useCallStage } from '@/features/calls/CallStage';
import { isActiveCall, type CallRecord } from '@/features/calls/types';
import { callResultKey, formatDuration, resolvedDuration } from '@/features/calls/utils';
import { startDirectConversation } from '@/features/messages/api';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { displayName } from '@/features/profile/utils';
import type { PublicProfile } from '@/features/profile/types';
import { RatingControls } from '@/features/reputation/components/RatingControls';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { scheduleStoreReviewPrompt } from '@/features/storeReview/prompt';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const DARK_BACKGROUND = '#0B0D10';


export default function CallScreen() {
  return (
    <FeatureGuard feature="call.screen">
      <CallScreenInner />
    </FeatureGuard>
  );
}

function CallScreenInner() {
  const { t, isRTL } = useI18n();
  const { user, loading: authLoading } = useAuth();
  // Yönetici hesaplarda görüşme ekranında ekran görüntüsü serbesttir.
  const isAdminAccount = useAdminAccount(user?.id ?? null);
  const router = useRouter();
  const { id, action } = useLocalSearchParams<{ id: string; action?: string }>();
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
    ensureCall,
    dismiss,
  } = useCall();
  // iOS'ta ekran-karartma koruması SecureWindowCanvas ile çalışır ve canlı görüşme
  // sırasında native video yüzeylerini karartır; bu yüzden arama rotasında kilit
  // iOS'ta kapalı tutulur (Android FLAG_SECURE etkilenmez, açık kalır). Bağlam
  // yine de kaydedilir; iOS canlı görüşmede ekran görüntüsü denemeleri raporlanır.
  // Yönetici hesaplarda kilit Android'de de uygulanmaz (ekran görüntüsü serbest).
  useScreenProtection(`call:${id ?? 'unknown'}`, Platform.OS !== 'ios' && !isAdminAccount, {
    surface: 'call',
    entityType: 'call',
    entityId: call?.id ?? id ?? null,
    targetUserId: peer?.id ?? null,
    targetUsername: peer?.username ?? null,
  });
  const { liveReady, tokenError, retryToken, fatalError } = useCallStage();
  // handleClose, ekran kapanma anında güncel görüşme kaydını okumalı. Ref
  // yazımı render gövdesinde değil effect içinde yapılır (react-hooks/refs).
  const callRef = useRef<CallRecord | null>(call);
  useEffect(() => {
    callRef.current = call;
  }, [call]);
  const reviewPromptEnabled = useFeature('app.store_review_prompt');

  const [missing, setMissing] = useState<{ callId: string | null }>({ callId: null });
  const [openingChat, setOpeningChat] = useState(false);
  const missingCall = missing.callId === id;

  const peerUserId =
    peer?.id ?? (call ? (call.callerId === user?.id ? call.calleeId : call.callerId) : null);
  const [presenceState, setPresenceState] = useState<{
    userId: string;
    value: ProfilePresence;
  } | null>(null);
  useEffect(() => {
    if (!peerUserId) return undefined;
    let active = true;
    const load = () => {
      fetchProfilePresence(peerUserId)
        .then((next) => {
          if (!active || !next) return;
          setPresenceState((prev) =>
            prev &&
            prev.userId === peerUserId &&
            prev.value.isOnline === next.isOnline &&
            prev.value.lastSeenAt === next.lastSeenAt
              ? prev
              : { userId: peerUserId, value: next }
          );
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 15_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [peerUserId]);
  const peerPresence =
    peerUserId && presenceState?.userId === peerUserId ? presenceState.value : null;

  useEffect(() => {
    // Soğuk açılışta (bildirimdeki "Cevapla"/"Reddet" ya da tam ekran kartı)
    // oturum henüz geri yüklenmeden fetchCall çağrılırsa RLS boş döner ve bir an
    // "geçersiz arama" kartı görünürdü. Oturum hazır olana kadar bekle.
    if (!id || authLoading) return;
    let active = true;
    ensureCall(id).then((found) => {
      if (!active) return;
      if (!found) {
        setMissing({ callId: id });
        return;
      }
      setMissing({ callId: null });
      if (!isActiveCall(found)) {
        // Eski bir bildirim/bağlantı sonlanmış çağrıya gidiyorsa sonuç kartı
        // göstermeden çağrı ekranından çık.
        dismiss();
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/calls');
        }
      }
    });
    return () => {
      active = false;
    };
  }, [authLoading, dismiss, ensureCall, id, router]);

  const blockingBack = phase !== 'idle' && phase !== 'ended' && !liveReady;

  useEffect(() => {
    if (!blockingBack) return;
    // Çağrı ekranında geri kaydırma/tuşu kaydırmayla çıkışı engelle: kullanıcı
    // yalnızca ekrandaki reddet/iptal/bitir düğmesiyle çıkabilir.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [blockingBack]);

  const handleClose = useCallback(() => {
    const finished = callRef.current;
    dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/calls');
    }
    // Değerlendirme isteği görüşme akışının DIŞINDA ve sonra gelir: Play/Apple
    //In-App Review iş akışını bölemez, ödülle ilişkilendirilemez. Zaman
    // eşikleri ve yönetici anahtarı featureControls ile sürülür.
    if (reviewPromptEnabled) {
      scheduleStoreReviewPrompt(finished);
    }
  }, [dismiss, reviewPromptEnabled, router]);

  // Bildirim eylemiyle gelindiyse ("Cevapla"/"Reddet" butonu ya da
  // sigo://call/<id>?action=...) çağrı yüklenip gelen arama aşamasına gelince
  // eylem bir kez uygulanır. Reddet, çağrıyı reddedip ekranı kapatır.
  const handledCallActionRef = useRef<string | null>(null);
  const actionParam = Array.isArray(action) ? action[0] : action;
  // Bildirim butonuyla gelindiyse çağrı yüklenmesini beklemeden zili sustur:
  // ekran açılırken zilin bir tur daha çalması kullanıcıyı yanıltmasın.
  useEffect(() => {
    if (!id) return;
    if (actionParam !== 'accept' && actionParam !== 'decline') return;
    silenceCallTone(id);
  }, [actionParam, id]);
  useEffect(() => {
    if (!id || !actionParam) return;
    if (actionParam !== 'accept' && actionParam !== 'decline') return;
    if (!call || call.id !== id || phase !== 'incoming') return;
    const key = `${id}:${actionParam}`;
    if (handledCallActionRef.current === key) return;
    handledCallActionRef.current = key;
    if (actionParam === 'accept') {
      void accept();
      return;
    }
    void reject().then(() => {
      handleClose();
    });
  }, [accept, actionParam, call, handleClose, id, phase, reject]);

  // Görüşme biter bitmez sohbeti açar ve giriş kutusuna odaklanır. Sohbet
  // odası yoksa sunucu aynı çift için oluşturur; arama kaydı da odada hazırdır.
  const handleMessage = useCallback(async () => {
    const finished = callRef.current;
    if (!finished || !user?.id) {
      handleClose();
      return;
    }
    const peerId = finished.callerId === user.id ? finished.calleeId : finished.callerId;
    setOpeningChat(true);
    try {
      const conversationId = await startDirectConversation(peerId);
      dismiss();
      router.replace({
        pathname: '/chat/[id]',
        params: { id: conversationId, focus: '1' },
      });
      if (reviewPromptEnabled) {
        scheduleStoreReviewPrompt(finished);
      }
    } catch {
      // Ağ/engel nedeniyle sohbet açılamazsa sonuç ekranı kapanmaz; kullanıcı
      // tekrar deneyebilir veya kapatabilir.
      setOpeningChat(false);
    }
  }, [dismiss, handleClose, reviewPromptEnabled, router, user]);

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
      <StatusBar style={isLive || liveReady ? 'light' : 'dark'} />

      {phase === 'incoming' ? (
        <IncomingStage
          call={call}
          peer={peer}
          presence={peerPresence}
          busy={busy}
          failure={failure}
          onAccept={() => void accept()}
          onReject={() => void reject()}
        />
      ) : phase === 'outgoing' ? (
        <OutgoingStage
          call={call}
          peer={peer}
          presence={peerPresence}
          busy={busy}
          onCancel={() => void cancel()}
        />
      ) : phase === 'ended' ? (
        <EndedStage
          call={call}
          peer={peer}
          failure={fatalError ?? failure}
          onClose={handleClose}
          onMessage={() => void handleMessage()}
          messageBusy={openingChat}
        />
      ) : liveReady ? (
        <View style={{ flex: 1, backgroundColor: DARK_BACKGROUND }} />
      ) : (
        <ConnectingStage
          call={call}
          peer={peer}
          presence={peerPresence}
          error={tokenError}
          busy={busy}
          onCancel={() => void hangUp()}
          onRetry={retryToken}
        />
      )}
    </View>
  );
}

interface StageProps {
  call: CallRecord;
  peer: PublicProfile | null;
  presence?: ProfilePresence | null;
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

/**
 * Hoş geldin araması rozeti. Arayan yeni üyeyse ilk dakikaların bedelini
 * platform karşılar; aranan kişi bu bilgiyi görür ve cevapladığında ayrıca
 * cevap hediyesi kazanır.
 */
function WelcomeNote({ minutes, callee }: { minutes: number; callee: boolean }) {
  const { t } = useI18n();
  const [bonus, setBonus] = useState<string | null>(null);
  const askGift = callee && minutes > 0;

  useEffect(() => {
    if (!askGift) return;
    let active = true;
    void fetchWelcomeCallBonusText().then((value) => {
      if (active && value) setBonus(value);
    });
    return () => {
      active = false;
    };
  }, [askGift]);

  if (minutes <= 0) return null;
  const label = callee
    ? t('calls.welcomeForCallee', { minutes })
    : t('calls.welcomeFree', { minutes });
  const giftLabel = bonus ? t('calls.welcomeGiftForCallee', { amount: bonus }) : null;
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <View style={styles.welcomeNote} accessibilityLabel={label}>
        <Ionicons name="card" size={13} color={colors.coin} />
        <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
          {label}
        </AppText>
      </View>
      {giftLabel ? (
        <View style={styles.welcomeNote} accessibilityLabel={giftLabel}>
          <Ionicons name="gift-outline" size={13} color={colors.coin} />
          <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
            {giftLabel}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function PeerIdentity({
  peer,
  dark = false,
  presence = null,
}: {
  peer: PublicProfile | null;
  dark?: boolean;
  presence?: ProfilePresence | null;
}) {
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
      {presence ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: presence.isOnline ? colors.success : colors.muted,
            }}
          />
          <AppText
            variant="small"
            color={
              presence.isOnline
                ? colors.success
                : dark
                  ? 'rgba(255,255,255,0.62)'
                  : colors.muted
            }
            style={{ fontWeight: '600' }}
          >
            {t(presence.isOnline ? 'discover.online' : 'discover.offline')}
          </AppText>
        </View>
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
  presence,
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
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={132} />
          </View>
          <PeerIdentity peer={peer} presence={presence} />
          <CallerDeviceBadge call={call} />
          <WelcomeNote minutes={call.welcomeMinutes} callee />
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
        {call.pricePerMinute > 0 ? (
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {call.welcomeMinutes > 0
              ? t('calls.billingNoteWelcome', {
                  price: call.pricePerMinute,
                  minutes: call.welcomeMinutes,
                })
              : t('calls.billingNote', { price: call.pricePerMinute })}
        </AppText>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function OutgoingStage({
  call,
  peer,
  presence,
  busy,
  onCancel,
}: StageProps & { busy: boolean; onCancel: () => void }) {
  const { t } = useI18n();
  const { waitingOffline, offlineNotice } = useCall();
  const offlineKey: TranslationKey | null = waitingOffline
    ? offlineNotice?.notified === false
      ? 'calls.offline.failed'
      : offlineNotice?.notified === true
        ? 'calls.offline.sent'
        : 'calls.offline.sending'
    : null;
  return (
    <SafeAreaView style={styles.preScreen} edges={['top', 'bottom']}>
      <View style={styles.preContent}>
        <View style={styles.preHeader}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('calls.outgoingTitle')}
          </AppText>
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={132} />
          </View>
          <PeerIdentity peer={peer} presence={presence} />
          <WelcomeNote minutes={call.welcomeMinutes} callee={false} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md }}>
            <ActivityIndicator color={colors.accent} size="small" />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('calls.ringing')}
            </AppText>
          </View>
          {offlineKey ? (
            <View style={styles.offlineHint}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="notifications-outline" size={15} color={colors.accent} />
                <AppText variant="small" color={colors.text} style={{ fontWeight: '600' }}>
                  {t('calls.offline.title')}
                </AppText>
              </View>
              <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                {t(offlineKey)}
              </AppText>
            </View>
          ) : (
            <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.xs }}>
              {t('calls.ringingHint')}
            </AppText>
          )}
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
        {call.pricePerMinute > 0 ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {call.welcomeMinutes > 0
              ? t('calls.billingNoteWelcome', {
                  price: call.pricePerMinute,
                  minutes: call.welcomeMinutes,
                })
              : t('calls.billingNote', { price: call.pricePerMinute })}
          </AppText>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function ConnectingStage({
  call,
  peer,
  presence,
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
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={132} />
          </View>
          <PeerIdentity peer={peer} presence={presence} />
          <CallerDeviceBadge call={call} />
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
        {call.pricePerMinute > 0 ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {call.welcomeMinutes > 0
              ? t('calls.billingNoteWelcome', {
                  price: call.pricePerMinute,
                  minutes: call.welcomeMinutes,
                })
              : t('calls.billingNote', { price: call.pricePerMinute })}
          </AppText>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function EndedStage({
  call,
  peer,
  failure,
  onClose,
  onMessage,
  messageBusy,
}: StageProps & {
  failure: TranslationKey | null;
  onClose: () => void;
  onMessage: () => void;
  messageBusy: boolean;
}) {
  const { t, locale, formatNumber } = useI18n();
  const { user } = useAuth();
  const duration = resolvedDuration(call);
  const resultKey = callResultKey(call, user?.id ?? '', failure);
  const isCaller = call.callerId === user?.id;

  /**
   * Görüşme sonu puanlama daveti. Yalnız cevaplanıp bitmiş ve en az 1 dakika
   * (60 saniye) sürmüş görüşmelerde gösterilir; engel nedeniyle kapanan
   * görüşmede gösterilmez. Kullanıcı puanlamaya dokununca otomatik kapanma
   * durur.
   */
  const canRate =
    call.status === 'ended' &&
    Boolean(peer) &&
    call.endReason !== 'blocked' &&
    (call.durationSeconds ?? 0) >= 60;
  const [ratingPinned, setRatingPinned] = useState(false);

  // Görüşme bittikten sonra ekran kullanıcıyı bekletmez; ancak "Mesaj gönder"
  // düğmesine ve puanlamaya fırsat kalması için kapanış süresi uzatılır.
  const autoDismissMs =
    call.status !== 'ended'
      ? 0
      : ratingPinned
        ? 0
        : call.endReason === 'connection_lost' || call.endReason === 'blocked'
          ? 8000
          : canRate
            ? 10000
            : 6000;
  const autoDismiss = autoDismissMs > 0;
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!autoDismissMs) return undefined;
    const timer = setTimeout(() => closeRef.current(), autoDismissMs);
    return () => clearTimeout(timer);
  }, [autoDismissMs]);

  return (
    <SafeAreaView style={styles.preScreen} edges={['top', 'bottom']}>
      <View style={styles.preContent}>
        <View style={styles.preHeader}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('calls.endedTitle')}
          </AppText>
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={112} />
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

        {canRate && peer ? (
          <View style={styles.ratingBox}>
            <RatingControls
              rateeId={peer.id}
              tone="light"
              title={t('reputation.rateCall')}
              onEngage={() => setRatingPinned(true)}
            />
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <Button
            label={t('messages.startChat')}
            onPress={onMessage}
            loading={messageBusy}
          />
          <Button label={t('calls.close')} variant="secondary" onPress={onClose} />
          {autoDismiss ? (
            <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
              {t('calls.autoClosing')}
            </AppText>
          ) : null}
          {call.billingStatus !== 'unbilled' ? (
            <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
              {call.welcomeMinutes > 0
              ? t('calls.billingNoteWelcome', {
                  price: call.pricePerMinute,
                  minutes: call.welcomeMinutes,
                })
              : t('calls.billingNote', { price: call.pricePerMinute })}
            </AppText>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}


const styles = themedStyles(() =>
  StyleSheet.create({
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
  welcomeNote: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    backgroundColor: colors.coinSoft,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  ratingBox: {
    marginBottom: spacing.md,
  },
  avatarRing: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 6,
    backgroundColor: colors.background,
  },
  offlineHint: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.md,
    paddingHorizontal: spacing.sm,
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
  })
);
