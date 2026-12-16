import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { useCallStage } from '@/features/calls/CallStage';
import { isActiveCall, type CallRecord } from '@/features/calls/types';
import { callResultKey, formatDuration, resolvedDuration } from '@/features/calls/utils';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { displayName } from '@/features/profile/utils';
import type { PublicProfile } from '@/features/profile/types';
import { useScreenProtection } from '@/features/security/useScreenProtection';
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
  const router = useRouter();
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
    ensureCall,
    dismiss,
  } = useCall();
  // iOS'ta ekran-karartma koruması SecureWindowCanvas ile çalışır ve canlı görüşme
  // sırasında native video yüzeylerini karartır; bu yüzden arama rotasında kilit
  // iOS'ta kapalı tutulur (Android FLAG_SECURE etkilenmez, açık kalır). Bağlam
  // yine de kaydedilir; iOS canlı görüşmede ekran görüntüsü denemeleri raporlanır.
  useScreenProtection(`call:${id ?? 'unknown'}`, Platform.OS !== 'ios', {
    surface: 'call',
    entityType: 'call',
    entityId: call?.id ?? id ?? null,
    targetUserId: peer?.id ?? null,
    targetUsername: peer?.username ?? null,
  });
  const { liveReady, tokenError, retryToken, fatalError } = useCallStage();

  const [missing, setMissing] = useState<{ callId: string | null }>({ callId: null });
  const missingCall = missing.callId === id;

  useEffect(() => {
    if (!id) return;
    let active = true;
    ensureCall(id).then((found) => {
      if (!active) return;
      if (!found) {
        setMissing({ callId: id });
        return;
      }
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
  }, [dismiss, ensureCall, id, router]);

  const blockingBack = phase !== 'idle' && phase !== 'ended' && !liveReady;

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
      router.replace('/calls');
    }
  }, [dismiss, router]);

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
          failure={fatalError ?? failure}
          onClose={handleClose}
        />
      ) : liveReady ? (
        <View style={{ flex: 1, backgroundColor: DARK_BACKGROUND }} />
      ) : (
        <ConnectingStage
          call={call}
          peer={peer}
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
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={132} />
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
        {call.pricePerMinute > 0 ? (
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('calls.billingNote', { price: call.pricePerMinute })}
        </AppText>
        ) : null}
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
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={132} />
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
        {call.pricePerMinute > 0 ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('calls.billingNote', { price: call.pricePerMinute })}
          </AppText>
        ) : null}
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
          {call.pricePerMinute > 0 ? <PricePill price={call.pricePerMinute} /> : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarRing}>
            <Avatar uri={peer?.avatarUrl ?? null} name={peer ? displayName(peer) : null} userId={peer?.id} size={132} />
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
        {call.pricePerMinute > 0 ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('calls.billingNote', { price: call.pricePerMinute })}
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
}: StageProps & { failure: TranslationKey | null; onClose: () => void }) {
  const { t, locale, formatNumber } = useI18n();
  const { user } = useAuth();
  const duration = resolvedDuration(call);
  const resultKey = callResultKey(call, user?.id ?? '', failure);
  const isCaller = call.callerId === user?.id;

  // Görüşme bittikten sonra ekran kullanıcıyı bekletmez: kopma/engelleme
  // durumlarında kısa açıklama biraz daha uzun görünür, normal Bitir
  // kapanışında özet kısa süre gösterilip çağrı ekranından çıkılır.
  const autoDismissMs =
    call.status !== 'ended'
      ? 0
      : call.endReason === 'connection_lost' || call.endReason === 'blocked'
        ? 4500
        : 2200;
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

        <View style={{ gap: spacing.sm }}>
          <Button label={t('calls.close')} onPress={onClose} />
          {autoDismiss ? (
            <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
              {t('calls.autoClosing')}
            </AppText>
          ) : null}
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
  })
);
