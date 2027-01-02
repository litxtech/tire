import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, useSegments, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { fetchMyInfoRequests, type MyInfoRequest } from './api';
import { cryptoRequestMeta } from './crypto';

/**
 * Ekran üstü bilgi talebi kartı (kripto ödeme adresi + WhatsApp numarası).
 *
 * Yönetici kripto ödeme adresi veya WhatsApp numarası istediğinde kullanıcının
 * bulunduğu ekranın altına modern bir kart düşer. "Sonra" ile kart o oturumda
 * gizlenir; bildirim silinmez, bildirime dokununca /info-requests ekranı ilgili
 * talebin formunu kendiliğinden açar. Talep yeniden açılır ya da güncellenirse
 * kart tekrar görünür (anahtar revizyon + updated_at içerir).
 *
 * Görüşme, yayın, hikâye, ajans, yönetici ve talep ekranlarında araya girmez.
 */
const BLOCKED_SEGMENTS = new Set(['(auth)', 'call', 'live', 'story', 'agency', 'admin']);

/** Bu oturumda "Sonra" denilen talepler: userId:requestId:revision:updated_at */
const dismissedInSession = new Set<string>();
const REFRESH_INTERVAL_MS = 45000;

function dismissKey(userId: string, request: MyInfoRequest): string {
  return `${userId}:${request.id}:${request.revision ?? 1}:${request.updated_at ?? ''}`;
}

interface CardCandidate {
  request: MyInfoRequest;
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  tintSoft: string;
  title: string;
  headline: string | null;
  body: string;
  cta: string;
}

export function InfoRequestCardHost() {
  const { t, isRTL } = useI18n();
  const { user, onboardingCompleted } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments() as string[];
  const insets = useSafeAreaInsets();
  const userId = user?.id ?? null;

  // Liste hangi kullanıcıya ait olduğuyla birlikte tutulur; hesap değişince
  // önceki kullanıcının talepleri bir an bile görünmez.
  const [data, setData] = useState<{ owner: string | null; list: MyInfoRequest[] }>({
    owner: null,
    list: [],
  });
  const [, setVersion] = useState(0);
  const prevPathRef = useRef(pathname);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const next = await fetchMyInfoRequests();
      setData({ owner: userId, list: next });
    } catch {
      // Kart bilgilendirme amaçlıdır; ağ hatasında sessiz kalır, talep ekranı hata gösterir.
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return undefined;
    // İlk yükleme bir sonraki turda başlar; effect gövdesinde sıralı çizim tetiklenmez.
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [userId, load]);

  useEffect(() => {
    if (!userId) return undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    const timer = setInterval(() => {
      void load();
    }, REFRESH_INTERVAL_MS);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [userId, load]);

  // Talep ekranından gönderip dönünce tamamlanan kart hemen kalksın.
  useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname;
    if (
      userId &&
      prev.startsWith('/info-requests') &&
      !pathname.startsWith('/info-requests')
    ) {
      void load();
    }
  }, [pathname, userId, load]);

  const candidates = useMemo<CardCandidate[]>(() => {
    if (!userId) return [];
    const requests = data.owner === userId ? data.list : [];
    const list: CardCandidate[] = [];
    for (const request of requests) {
      if (request.kind !== 'crypto' && request.kind !== 'whatsapp') continue;
      if (request.status !== 'pending' || request.overdue) continue;
      const key = dismissKey(userId, request);
      if (dismissedInSession.has(key)) continue;
      if (request.kind === 'crypto') {
        const meta = cryptoRequestMeta(request, t);
        if (!meta) continue;
        list.push({
          request,
          key,
          icon: 'logo-bitcoin',
          tint: colors.accent,
          tintSoft: colors.accentSoft,
          title: t('infoRequests.card.title'),
          headline: meta.headline,
          body: t('infoRequests.card.body', {
            asset: meta.assetLabel,
            network: meta.networkLabel,
            standard: meta.standard,
          }),
          cta: t('infoRequests.card.cta'),
        });
        continue;
      }
      list.push({
        request,
        key,
        icon: 'logo-whatsapp',
        tint: colors.success,
        tintSoft: colors.successSoft,
        title: t('infoRequests.card.whatsappTitle'),
        headline: t('infoRequests.whatsappHint'),
        body: t('infoRequests.card.whatsappBody'),
        cta: t('infoRequests.card.whatsappCta'),
      });
    }
    // En eski bekleyen talep önce gösterilir.
    list.sort((a, b) => (a.request.created_at ?? '').localeCompare(b.request.created_at ?? ''));
    return list;
  }, [data, t, userId]);

  const topSegment = segments[0] ?? '';
  const hiddenByRoute =
    BLOCKED_SEGMENTS.has(topSegment) ||
    pathname.startsWith('/info-requests') ||
    pathname.startsWith('/settings/info-details');

  if (!userId || onboardingCompleted !== true || hiddenByRoute) return null;
  const candidate = candidates[0];
  if (!candidate) return null;

  const { request, key, icon, tint, tintSoft, title, headline, body, cta } = candidate;

  const handleOpen = () => {
    router.push(`/info-requests?request=${encodeURIComponent(request.id)}` as Href);
  };

  const handleLater = () => {
    dismissedInSession.add(key);
    setVersion((value) => value + 1);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.host,
        { paddingBottom: Math.max(insets.bottom, 12) + 12, direction: isRTL ? 'rtl' : 'ltr' },
      ]}
    >
      <View style={styles.card} accessibilityLiveRegion="polite">
        <View style={styles.topRow}>
          <View style={[styles.iconWrap, { backgroundColor: tintSoft }]}>
            <Ionicons name={icon} size={22} color={tint} />
          </View>
          <View style={styles.copy}>
            <AppText variant="caption" color={tint} style={styles.badge}>
              {t('infoRequests.card.badge')}
            </AppText>
            <AppText variant="heading" style={styles.title} numberOfLines={2}>
              {title}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={styles.body}>
              {body}
            </AppText>
            {headline ? (
              <AppText variant="caption" color={tint} style={styles.headline}>
                {headline}
              </AppText>
            ) : null}
            {request.message ? (
              <View style={[styles.messageBox, { borderStartColor: tint }]}>
                <AppText variant="caption" color={colors.muted} style={styles.messageLabel}>
                  {t('infoRequests.messageLabel')}
                </AppText>
                <AppText variant="caption" color={colors.text} style={styles.message} numberOfLines={3}>
                  {request.message}
                </AppText>
              </View>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('infoRequests.card.later')}
            onPress={handleLater}
            hitSlop={10}
            style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.6 } : null]}
          >
            <Ionicons name="close" size={18} color={colors.muted} />
          </Pressable>
        </View>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={handleLater}
            style={({ pressed }) => [styles.laterButton, pressed ? { opacity: 0.75 } : null]}
          >
            <AppText variant="caption" color={colors.textSecondary} style={styles.buttonLabel}>
              {t('infoRequests.card.later')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={handleOpen}
            style={({ pressed }) => [styles.ctaButton, { backgroundColor: tint }, pressed ? { opacity: 0.85 } : null]}
          >
            <AppText variant="caption" color={colors.onPrimary} style={styles.buttonLabel}>
              {cta}
            </AppText>
            <Ionicons name="arrow-forward" size={15} color={colors.onPrimary} />
          </Pressable>
        </View>
      </View>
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
    // Duyuru kaplaması (940) ve çağrı kartının (950) altında kalır.
    zIndex: 930,
    elevation: 24,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: spacing.md + 2,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  badge: {
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    fontSize: 11,
  },
  title: {
    fontSize: 16,
    lineHeight: 21,
  },
  headline: {
    fontWeight: '600',
    lineHeight: 17,
  },
  body: {
    lineHeight: 18,
  },
  messageBox: {
    marginTop: 4,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
    borderStartWidth: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    gap: 1,
  },
  messageLabel: {
    fontWeight: '600',
    fontSize: 11,
  },
  message: {
    lineHeight: 17,
  },
  closeButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm + 2,
  },
  laterButton: {
    height: 36,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaButton: {
    height: 36,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonLabel: {
    fontWeight: '700',
  },
}));
