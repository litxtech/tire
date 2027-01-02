import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { trackAction } from '@/features/activity/tracker';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import {
  ackCallReturnCard,
  fetchCallReturnCard,
  sendCallReturnNotifications,
  type CallReturnCaller,
} from '../returnCard';

const QUIET_PREFIXES = [
  '/call/',
  '/live/',
  '/rooms/voice/',
  '/story/',
  '/chat/',
  '/admin',
  '/destek',
  '/auth',
  '/(auth)',
  '/onboarding',
  '/settings',
  '/notification-settings',
];

function isQuietPath(pathname: string): boolean {
  return QUIET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Kadın yayıncı uygulamaya döndüğünde son 7 gün içinde kendisini arayıp
 * ulaşamayanları gösteren modern dönüş kartı. Kişiler başlangıçta tümü
 * işaretli gelir; yayıncı istemediğini seçimden çıkarabilir. "Döndüğünü
 * söyle" bildirimi seçilen kişilere gider, bildirimde doğrudan "Ara" düğmesi
 * bulunur. Kart her dönüşte bir kez açılır, Ayarlar'dan gizlenebilir ve
 * yönetici `calls.return_card` anahtarıyla tamamen kapatabilir.
 */
export function MissedCallReturnCard() {
  const { t, isRTL, formatShortDate, formatTime } = useI18n();
  const { user, onboardingCompleted } = useAuth();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const featureOn = useFeature('calls.return_card');
  const userId = user?.id ?? null;

  const [epoch, setEpoch] = useState(0);
  const [visible, setVisible] = useState(false);
  const [callers, setCallers] = useState<CallReturnCaller[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [sending, setSending] = useState(false);
  const [sentCount, setSentCount] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadKeyRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const appStateRef = useRef(AppState.currentState);
  const [slide] = useState(() => new Animated.Value(0));

  const allowed = !isQuietPath(pathname);
  const foregroundKey = userId ? `${userId}:${epoch}` : null;

  // Uygulama arka plandan öne döndüğünde yeni bir dönüş sayılır.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const previous = appStateRef.current;
      appStateRef.current = state;
      if (previous !== 'active' && state === 'active') {
        setEpoch((value) => value + 1);
      }
    });
    return () => subscription.remove();
  }, []);

  const resetAndClose = useCallback(() => {
    setVisible(false);
    setCallers([]);
    setSelected(new Set());
    setSending(false);
    setSentCount(null);
    setErrorMessage(null);
  }, []);

  // Oturum kapanınca, özellik yönetici tarafından kapatılınca veya kart
  // açıkken arama/sohbet gibi başka bir akışa geçilince kart kendiliğinden
  // kapanır; kullanıcıyı bunaltmamak için durum bir sonraki turda sıfırlanır.
  useEffect(() => {
    if (userId && featureOn && allowed) return;
    loadKeyRef.current = null;
    if (
      !visible &&
      callers.length === 0 &&
      selected.size === 0 &&
      !sending &&
      sentCount === null &&
      !errorMessage
    ) {
      return;
    }
    const timer = setTimeout(resetAndClose, 0);
    return () => clearTimeout(timer);
  }, [
    allowed,
    callers.length,
    errorMessage,
    featureOn,
    resetAndClose,
    selected.size,
    sending,
    sentCount,
    userId,
    visible,
  ]);

  useEffect(() => {
    if (!visible) return;
    slide.setValue(0);
    Animated.timing(slide, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [slide, visible]);

  // Ön plana dönüşte cevapsız arayanları getir; kart bir kez gösterilir.
  useEffect(() => {
    if (
      !userId ||
      onboardingCompleted !== true ||
      !featureOn ||
      !allowed ||
      !foregroundKey
    ) {
      return;
    }
    if (loadKeyRef.current === foregroundKey) return;
    loadKeyRef.current = foregroundKey;
    const requestId = ++requestIdRef.current;
    let settled = false;

    fetchCallReturnCard()
      .then((card) => {
        if (requestIdRef.current !== requestId) return;
        settled = true;
        if (!card.featureEnabled || !card.eligible || card.hidden || card.callers.length === 0) {
          return;
        }
        setCallers(card.callers);
        setSelected(new Set(card.callers.map((caller) => caller.userId)));
        setErrorMessage(null);
        setSentCount(null);
        setVisible(true);
        trackAction('call_return_card_shown', { count: card.callers.length });
        // Kart çizildi olarak işaretlenir; uygulama kapatılıp açılsa da aynı
        // aramalar için kart ikinci kez gösterilmez.
        void ackCallReturnCard(card.asOf).catch(() => undefined);
      })
      .catch(() => {
        if (requestIdRef.current !== requestId) return;
        settled = true;
        if (loadKeyRef.current === foregroundKey) loadKeyRef.current = null;
      });

    return () => {
      if (!settled && loadKeyRef.current === foregroundKey) {
        loadKeyRef.current = null;
      }
    };
  }, [allowed, featureOn, foregroundKey, onboardingCompleted, userId]);

  const close = useCallback(() => {
    if (visible) trackAction('call_return_card_dismissed', {});
    resetAndClose();
  }, [resetAndClose, visible]);

  // Başarılı gönderimden sonra kart birkaç saniye içinde kendiliğinden kapanır.
  useEffect(() => {
    if (sentCount === null) return;
    const timer = setTimeout(() => {
      resetAndClose();
    }, 2400);
    return () => clearTimeout(timer);
  }, [resetAndClose, sentCount]);

  const toggleCaller = useCallback((callerId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(callerId)) next.delete(callerId);
      else next.add(callerId);
      return next;
    });
  }, []);

  const selectedCount = useMemo(
    () => callers.reduce((total, caller) => total + (selected.has(caller.userId) ? 1 : 0), 0),
    [callers, selected]
  );

  const send = useCallback(async () => {
    if (sending || sentCount !== null) return;
    const ids = callers
      .filter((caller) => selected.has(caller.userId))
      .map((caller) => caller.userId);
    if (ids.length === 0) return;
    setSending(true);
    setErrorMessage(null);
    try {
      const result = await sendCallReturnNotifications(ids);
      if (result.sent > 0) {
        trackAction('call_return_card_sent', { count: result.sent });
        setSentCount(result.sent);
      } else {
        setErrorMessage(t('calls.returnCard.failed'));
      }
    } catch (error) {
      const key =
        error instanceof DataError ? error.messageKey : 'calls.returnCard.failed';
      setErrorMessage(t(key));
    } finally {
      setSending(false);
    }
  }, [callers, selected, sending, sentCount, t]);

  if (
    !featureOn ||
    !userId ||
    onboardingCompleted !== true ||
    !allowed ||
    !visible ||
    callers.length === 0
  ) {
    return null;
  }

  const timeLabelOf = (iso: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return `${formatShortDate(iso)} ${formatTime(iso)}`.trim();
  };

  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [26, 0] });

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.host,
        { paddingBottom: Math.max(insets.bottom, 12) + 10, direction: isRTL ? 'rtl' : 'ltr' },
      ]}
    >
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          { opacity: slide, transform: [{ translateY }] },
        ]}
      >
        <LinearGradient
          colors={[colors.accent, colors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.headerIcon}>
            <Ionicons name="call" size={20} color={colors.accent} />
          </View>
          <View style={styles.headerCopy}>
            <AppText variant="heading" color={colors.onPrimary} style={styles.title} numberOfLines={1}>
              {t('calls.returnCard.title')}
            </AppText>
            <AppText
              variant="caption"
              color={colors.onPrimary}
              style={styles.subtitle}
              numberOfLines={2}
            >
              {sentCount !== null
                ? t('calls.returnCard.sentTitle')
                : t('calls.returnCard.subtitle')}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={10}
            onPress={close}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={20} color={colors.onPrimary} />
          </Pressable>
        </LinearGradient>

        {sentCount !== null ? (
          <View style={styles.successBody}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={26} color={colors.success} />
            </View>
            <AppText variant="heading" style={styles.successTitle}>
              {t('calls.returnCard.sentTitle')}
            </AppText>
            <AppText variant="body" color={colors.textSecondary} style={styles.successText}>
              {t('calls.returnCard.sentBody', { count: sentCount })}
            </AppText>
          </View>
        ) : (
          <>
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {callers.map((caller, index) => {
                const checked = selected.has(caller.userId);
                const fullName = [caller.firstName, caller.lastName]
                  .map((part) => part?.trim())
                  .filter(Boolean)
                  .join(' ');
                const displayName =
                  fullName || (caller.username ? `@${caller.username}` : t('common.user'));
                const timeLabel = timeLabelOf(caller.lastCallAt);
                return (
                  <Pressable
                    key={caller.userId}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    accessibilityLabel={displayName}
                    onPress={() => toggleCaller(caller.userId)}
                    style={({ pressed }) => [
                      styles.row,
                      index > 0 ? styles.rowBorder : null,
                      checked ? styles.rowSelected : null,
                      pressed ? { opacity: 0.85 } : null,
                    ]}
                  >
                    <Avatar
                      uri={caller.avatarUrl}
                      name={displayName}
                      userId={caller.userId}
                      size={42}
                      storyRing={false}
                    />
                    <View style={styles.rowCopy}>
                      <AppText variant="body" style={styles.rowName} numberOfLines={1}>
                        {displayName}
                      </AppText>
                      <AppText
                        variant="caption"
                        color={colors.textSecondary}
                        style={styles.rowMeta}
                        numberOfLines={2}
                      >
                        {t('calls.returnCard.callCount', { count: caller.callCount })}
                        {timeLabel
                          ? ` · ${t('calls.returnCard.lastCall', { time: timeLabel })}`
                          : ''}
                      </AppText>
                    </View>
                    <Ionicons
                      name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                      size={24}
                      color={checked ? colors.accent : colors.borderStrong}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>

            {errorMessage ? (
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle-outline" size={15} color={colors.danger} />
                <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
                  {errorMessage}
                </AppText>
              </View>
            ) : null}

            <View style={styles.footer}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: selectedCount === 0 || sending }}
                disabled={selectedCount === 0 || sending}
                onPress={() => void send()}
                style={({ pressed }) => [
                  styles.sendButton,
                  selectedCount === 0 || sending ? { opacity: 0.45 } : null,
                  pressed ? { opacity: 0.85 } : null,
                ]}
              >
                <LinearGradient
                  colors={[colors.accent, colors.primary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sendGradient}
                >
                  {sending ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Ionicons name="notifications" size={17} color={colors.onPrimary} />
                  )}
                  <AppText variant="body" color={colors.onPrimary} style={styles.sendLabel}>
                    {sending
                      ? t('calls.returnCard.sending')
                      : selectedCount > 0
                        ? t('calls.returnCard.sendCount', { count: selectedCount })
                        : t('calls.returnCard.send')}
                  </AppText>
                </LinearGradient>
              </Pressable>
            </View>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  host: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    zIndex: 945,
    elevation: 25,
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.26,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
  },
  subtitle: {
    opacity: 0.86,
    lineHeight: 17,
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    maxHeight: 250,
  },
  listContent: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowSelected: {
    backgroundColor: colors.accentSoft,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontWeight: '600',
  },
  rowMeta: {
    lineHeight: 17,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  footer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
  },
  sendButton: {
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  sendGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.lg,
  },
  sendLabel: {
    fontWeight: '700',
  },
  successBody: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.xs,
  },
  successIcon: {
    width: 54,
    height: 54,
    borderRadius: radius.full,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  successTitle: {
    fontWeight: '700',
  },
  successText: {
    textAlign: 'center',
  },
}));
