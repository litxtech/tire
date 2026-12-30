import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { trackAction } from '@/features/activity/tracker';
import { fetchCoinWallet } from '@/features/coins/api';
import {
  claimFreeAvatarFrame,
  equipAvatarFrame,
  fetchAvatarFrameStore,
  getFrameStoreRevision,
  purchaseAvatarFrame,
  unequipAvatarFrame,
} from '@/features/frames/api';
import { setEquippedFrame } from '@/features/frames/equippedCache';
import { levelVisual } from '@/features/frames/components/LevelBadge';
import { markAllFramesSeen, markFrameSeen, useFramesLiveState } from '@/features/frames/live';
import type {
  AvatarFrameInfo,
  AvatarFrameStore,
  FrameCategory,
  FrameSource,
  LocalizedText,
} from '@/features/frames/types';
import { fetchMyProfile } from '@/features/profile/api';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { formatNumberValue } from '@/i18n/formatting';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const CATEGORIES: FrameCategory[] = ['all', 'owned', 'locked', 'level', 'purchasable', 'collections', 'vip'];

const SOURCE_KEYS: Record<FrameSource, TranslationKey> = {
  level: 'frames.source.level',
  purchase: 'frames.source.purchase',
  free: 'frames.source.free',
  grant: 'frames.source.grant',
  campaign: 'frames.source.campaign',
  vip: 'frames.source.vip',
};

type NoticeState = { tone: 'error' | 'success'; text: string } | null;

const FRAMES_REVALIDATE_MS = 30_000;

interface FramesSnapshot {
  store: AvatarFrameStore;
  balance: number | null;
  myAvatar: string | null;
  loadedAt: number;
  revision: number;
}

const framesCache = new Map<string, FramesSnapshot>();

function writeFramesCache(userId: string, snapshot: FramesSnapshot): void {
  framesCache.delete(userId);
  framesCache.set(userId, snapshot);
  while (framesCache.size > 4) {
    const oldest = framesCache.keys().next().value;
    if (!oldest) break;
    framesCache.delete(oldest);
  }
}

function localized(text: LocalizedText, language: string): string {
  return text[language] ?? text.en ?? text.tr ?? '';
}

function filterFrames(frames: AvatarFrameInfo[], category: FrameCategory): AvatarFrameInfo[] {
  switch (category) {
    case 'owned':
      return frames.filter((frame) => frame.owned);
    case 'locked':
      return frames.filter((frame) => !frame.owned);
    case 'level':
      return frames.filter((frame) => frame.levelCode !== null);
    case 'purchasable':
      return frames.filter((frame) => frame.priceCoins !== null && frame.priceCoins > 0);
    case 'collections':
      return frames.filter((frame) => frame.collection !== null);
    case 'vip':
      return frames.filter((frame) => frame.vipOnly);
    case 'all':
    default:
      return frames;
  }
}

export default function FramesScreen() {
  return (
    <FeatureGuard feature="frames.screen">
      <FramesScreenInner />
    </FeatureGuard>
  );
}

function FramesScreenInner() {
  const { t, language, locale, isRTL } = useI18n();
  const { user } = useAuth();
  const router = useRouter();

  const userId = user?.id ?? null;
  const live = useFramesLiveState(userId);
  const initialCache = userId ? framesCache.get(userId) ?? null : null;
  const [storeState, setStoreState] = useState<AvatarFrameStore | null>(initialCache?.store ?? null);
  const store = live.store ?? storeState;
  const newFrameSet = useMemo(() => new Set(live.newFrameIds), [live.newFrameIds]);
  const [balance, setBalance] = useState<number | null>(initialCache?.balance ?? null);
  const [myAvatar, setMyAvatar] = useState<string | null>(initialCache?.myAvatar ?? null);
  const [loading, setLoading] = useState(Boolean(userId) && !initialCache);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState<FrameCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  const lastLoadedAtRef = useRef(initialCache?.loadedAt ?? 0);
  const requestRef = useRef(0);

  // Hesap değişince önceki hesabın vitrini gösterilmez; önbellek varsa anında çizilir.
  const [cacheUserId, setCacheUserId] = useState<string | null>(userId);
  if (cacheUserId !== userId) {
    const next = userId ? framesCache.get(userId) ?? null : null;
    setCacheUserId(userId);
    setStoreState(next?.store ?? null);
    setBalance(next?.balance ?? null);
    setMyAvatar(next?.myAvatar ?? null);
    setLoading(Boolean(userId) && !next);
    setLoadError(null);
    setSelectedId(null);
    setNotice(null);
  }

  useEffect(() => {
    const cachedNow = userId ? framesCache.get(userId) ?? null : null;
    lastLoadedAtRef.current = cachedNow?.loadedAt ?? 0;
    requestRef.current += 1;
  }, [userId]);

  // Vitrin açıkken "Yeni" etiketleri görünür kalır; ekrandan ayrılınca
  // görülmüş sayılır ve sekme rozeti temizlenir.
  useEffect(() => {
    if (!userId) return;
    return () => markAllFramesSeen(userId);
  }, [userId]);

  // Ekran yığında açık kalsa bile odaktan çıkınca (geri tuşu, sekme geçişi)
  // "yeni çerçeve" uyarısı temizlenir.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      return () => markAllFramesSeen(userId);
    }, [userId])
  );

  useEffect(() => {
    if (!userId || !store || lastLoadedAtRef.current <= 0) return;
    writeFramesCache(userId, {
      store,
      balance,
      myAvatar,
      loadedAt: lastLoadedAtRef.current,
      revision: getFrameStoreRevision(),
    });
  }, [balance, myAvatar, store, userId]);

  const load = useCallback(
    async (mode: 'initial' | 'quiet' = 'initial') => {
      if (!userId) return;
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      setLoadError(null);
      try {
        // Vitrin ana içerik; bakiye ve avatar ikincil istek olarak arkadan yüklenir.
        const nextStore = await fetchAvatarFrameStore();
        if (requestRef.current !== requestId) return;
        lastLoadedAtRef.current = Date.now();
        setStoreState(nextStore);
        setLoading(false);
        void Promise.all([
          fetchCoinWallet().catch(() => null),
          fetchMyProfile(userId).catch(() => null),
        ])
          .then(([wallet, profile]) => {
            if (requestRef.current !== requestId) return;
            if (wallet) setBalance(wallet.totalCoins);
            if (profile) setMyAvatar(profile.avatarUrl ?? null);
          })
          .catch(() => undefined);
      } catch (error) {
        if (requestRef.current !== requestId) return;
        if (mode !== 'quiet') {
          const key = (error as { message?: TranslationKey })?.message;
          setLoadError(key ? t(key) : t('frames.error.generic'));
        }
        setLoading(false);
      }
    },
    [t, userId]
  );

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const cachedNow = framesCache.get(userId) ?? null;
      if (!cachedNow) {
        void load('initial');
        return;
      }
      // Önbellekteki vitrin anında görünür; bayatsa spinner olmadan tazelenir.
      // VIP satın alma/bitişi mağaza önbelleğini geçersiz kıldıysa sürüm uyuşmaz.
      if (
        cachedNow.revision !== getFrameStoreRevision() ||
        Date.now() - cachedNow.loadedAt > FRAMES_REVALIDATE_MS
      ) {
        void load('quiet');
      }
    }, [load, userId])
  );

  const levelNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const level of store?.levels ?? []) map.set(level.code, localized(level.name, language));
    return map;
  }, [store, language]);

  const visibleFrames = useMemo(
    () => (store ? filterFrames(store.frames, category) : []),
    [store, category]
  );

  const selected = useMemo(
    () => store?.frames.find((frame) => frame.id === selectedId) ?? null,
    [store, selectedId]
  );

  const levelProgress = useMemo(() => {
    const levels = store?.levels ?? [];
    const total = store?.totalPurchasedCoins ?? 0;
    if (levels.length === 0) return null;
    const current = [...levels].reverse().find((level) => total >= level.minTotalCoins) ?? null;
    const next = levels.find((level) => level.minTotalCoins > total) ?? null;
    const base = current?.minTotalCoins ?? 0;
    const ratio = next ? Math.min(1, Math.max(0, (total - base) / (next.minTotalCoins - base))) : 1;
    const remaining = next ? Math.max(0, next.minTotalCoins - total) : 0;
    return { current, next, total, ratio, remaining };
  }, [store]);

  const sortedLevels = useMemo(
    () => [...(store?.levels ?? [])].sort((a, b) => a.minTotalCoins - b.minTotalCoins),
    [store]
  );

  const levelMinByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const level of store?.levels ?? []) map.set(level.code, level.minTotalCoins);
    return map;
  }, [store]);

  const levelFrameByCode = useMemo(() => {
    const map = new Map<string, AvatarFrameInfo>();
    for (const frame of store?.frames ?? []) {
      if (frame.levelCode) map.set(frame.levelCode, frame);
    }
    return map;
  }, [store]);

  const selectedLevelMin = selected?.levelCode ? levelMinByCode.get(selected.levelCode) ?? null : null;
  const selectedLevelRemaining =
    selectedLevelMin !== null ? Math.max(0, selectedLevelMin - (store?.totalPurchasedCoins ?? 0)) : 0;

  const nextLevelFrame = useMemo(() => {
    if (!levelProgress?.next || !store) return null;
    return store.frames.find((frame) => frame.levelCode === levelProgress.next?.code) ?? null;
  }, [levelProgress, store]);

  const formatCoins = (value: number) => formatNumberValue(value, locale);

  function openFrame(frame: AvatarFrameInfo) {
    setNotice(null);
    setSelectedId(frame.id);
    if (userId) markFrameSeen(userId, frame.id);
  }

  function closePreview() {
    if (busy) return;
    setSelectedId(null);
    setNotice(null);
  }

  async function refreshAfterAction() {
    // Profil sekmesi çerçeve vitrinini önbellekten değil sunucudan tazeler.
    markProfileDirty();
    try {
      const [nextStore, wallet] = await Promise.all([fetchAvatarFrameStore(), fetchCoinWallet().catch(() => null)]);
      lastLoadedAtRef.current = Date.now();
      setStoreState(nextStore);
      if (wallet) setBalance(wallet.totalCoins);
    } catch {
      // store refetch is best-effort; the next screen focus will retry
    }
  }

  function fail(error: unknown) {
    const key = (error as { message?: TranslationKey })?.message;
    setNotice({ tone: 'error', text: key ? t(key) : t('frames.error.generic') });
  }

  async function equip(frame: AvatarFrameInfo) {
    if (!user) return;
    setBusy(true);
    try {
      await equipAvatarFrame(frame.id);
      setEquippedFrame(user.id, { id: frame.id, design: frame.design, imageUrl: frame.imageUrl });
      setNotice({ tone: 'success', text: t('frames.equipSuccess') });
      await refreshAfterAction();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  async function unequip() {
    if (!user) return;
    setBusy(true);
    try {
      await unequipAvatarFrame();
      setEquippedFrame(user.id, null);
      setNotice({ tone: 'success', text: t('frames.unequipSuccess') });
      await refreshAfterAction();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  async function claim(frame: AvatarFrameInfo) {
    setBusy(true);
    try {
      await claimFreeAvatarFrame(frame.id);
      setNotice({ tone: 'success', text: t('frames.claimSuccess') });
      await refreshAfterAction();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  async function buy(frame: AvatarFrameInfo) {
    if (!frame.priceCoins) return;
    if (balance !== null && balance < frame.priceCoins) {
      setNotice({ tone: 'error', text: t('frames.error.insufficient') });
      return;
    }
    setBusy(true);
    try {
      await purchaseAvatarFrame(frame.id);
      setNotice({ tone: 'success', text: t('frames.buySuccess') });
      await refreshAfterAction();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  function confirmBuy(frame: AvatarFrameInfo) {
    if (!frame.priceCoins) return;
    const name = localized(frame.name, language);
    Alert.alert(
      t('frames.buyConfirmTitle'),
      t('frames.buyConfirmBody', { name, price: formatCoins(frame.priceCoins) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('frames.buy', { price: formatCoins(frame.priceCoins) }), onPress: () => void buy(frame) },
      ]
    );
  }

  return (
    <Screen scroll>
      <BackHeader
        title={t('frames.title')}
        right={
          balance !== null ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors.coinSoft,
                borderRadius: radius.full,
                paddingHorizontal: spacing.md,
                paddingVertical: 6,
              }}
            >
              <Ionicons name="logo-bitcoin" size={14} color={colors.coin} />
              <AppText variant="small" color={colors.coin} style={{ fontWeight: '600' }}>
                {formatCoins(balance)}
              </AppText>
            </View>
          ) : null
        }
      />

      {loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadError ? (
        <View style={{ gap: spacing.md }}>
          <Notice tone="error" message={loadError} />
          <TextButton label={t('common.retry')} onPress={() => void load('initial')} />
        </View>
      ) : store ? (
        <>
          {!myAvatar ? (
            <Card style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: colors.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="camera-outline" size={17} color={colors.accent} />
                </View>
                <AppText variant="body" style={{ flex: 1 }}>
                  {t('frames.avatarHint')}
                </AppText>
              </View>
              <Button
                label={t('frames.avatarCta')}
                onPress={() => router.push('/profile/edit')}
                style={{ height: 40 }}
              />
            </Card>
          ) : null}
          <LinearGradient
            colors={[colors.accentSoft, colors.background]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: radius.xl,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
              gap: spacing.sm,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="small" color={colors.textSecondary} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
                  {t('frames.subtitle')}
                </AppText>
                <AppText variant="title" numberOfLines={1}>
                  {levelProgress?.current
                    ? levelNames.get(levelProgress.current.code) ?? levelProgress.current.code
                    : t('frames.noLevelYet')}
                </AppText>
              </View>
              {levelProgress?.current ? (
                <Ionicons name="ribbon-outline" size={34} color={colors.accent} />
              ) : (
                <Ionicons name="sparkles-outline" size={34} color={colors.accent} />
              )}
            </View>

            <View style={{ marginTop: spacing.xs, gap: 6 }}>
              <View style={{ height: 6, borderRadius: radius.full, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
                <View
                  style={{
                    height: 6,
                    width: `${Math.round((levelProgress?.ratio ?? 0) * 100)}%`,
                    borderRadius: radius.full,
                    backgroundColor: colors.accent,
                  }}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                <AppText variant="small" color={colors.textSecondary}>
                  {levelProgress?.next
                    ? t('frames.levelProgress', {
                        current: formatCoins(levelProgress.total),
                        next: formatCoins(levelProgress.next.minTotalCoins),
                      })
                    : t('frames.highestLevel')}
                </AppText>
                {levelProgress?.next ? (
                  <AppText variant="small" color={colors.accent} numberOfLines={1} style={{ flexShrink: 1, textAlign: isRTL ? 'left' : 'right' }}>
                    {t('frames.coinsToLevel', {
                      coins: formatCoins(levelProgress.remaining),
                      level: levelNames.get(levelProgress.next.code) ?? levelProgress.next.code,
                    })}
                  </AppText>
                ) : null}
              </View>
              {nextLevelFrame && levelProgress?.next ? (
                <AppText variant="small" color={colors.muted}>
                  {t('frames.rewardAtCoins', {
                    name: localized(nextLevelFrame.name, language),
                    coins: formatCoins(levelProgress.next.minTotalCoins),
                  })}
                </AppText>
              ) : null}
            </View>
          </LinearGradient>

          {sortedLevels.length > 0 ? (
            <>
              <AppText
                variant="small"
                color={colors.muted}
                style={{ letterSpacing: 0.8, textTransform: 'uppercase', marginTop: spacing.lg }}
              >
                {t('frames.ladderTitle')}
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm, paddingRight: spacing.sm }}
              >
                {sortedLevels.map((level) => {
                  const total = levelProgress?.total ?? 0;
                  const reached = total >= level.minTotalCoins;
                  const isNext = levelProgress?.next?.code === level.code;
                  const visual = levelVisual(level.code);
                  const frame = levelFrameByCode.get(level.code) ?? null;
                  const left = Math.max(0, level.minTotalCoins - total);
                  return (
                    <Pressable
                      key={level.code}
                      accessibilityRole="button"
                      onPress={frame ? () => openFrame(frame) : undefined}
                      style={({ pressed }) => ({
                        width: 138,
                        padding: spacing.md,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: reached ? visual.accent : isNext ? colors.accent : colors.border,
                        backgroundColor: reached ? colors.surfaceStrong : colors.background,
                        gap: 3,
                        opacity: pressed && frame ? 0.8 : 1,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Ionicons name={visual.icon} size={14} color={visual.accent} />
                        <AppText variant="small" style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
                          {levelNames.get(level.code) ?? level.code}
                        </AppText>
                        {reached ? <Ionicons name="checkmark-circle" size={13} color={colors.success} /> : null}
                      </View>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                        {formatCoins(level.minTotalCoins)} {t('wallet.coinUnit')}
                      </AppText>
                      <AppText variant="small" color={reached ? colors.text : colors.muted} numberOfLines={1}>
                        {frame ? localized(frame.name, language) : '—'}
                      </AppText>
                      <AppText variant="small" color={isNext ? visual.accent : colors.muted} numberOfLines={1}>
                        {reached
                          ? t('frames.unlocked')
                          : t('frames.coinsToNext', { coins: formatCoins(left) })}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.lg }}
          >
            {CATEGORIES.map((item) => {
              const active = item === category;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setCategory(item)}
                  style={({ pressed }) => ({
                    paddingHorizontal: spacing.md,
                    paddingVertical: 7,
                    borderRadius: radius.full,
                    borderWidth: 1,
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primary : colors.background,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <AppText variant="caption" color={active ? colors.onPrimary : colors.textSecondary} style={{ fontWeight: '500' }}>
                    {t(`frames.category.${item}` as TranslationKey)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>

          {visibleFrames.length === 0 ? (
            <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="aperture-outline" size={30} color={colors.muted} />
              <AppText variant="caption" color={colors.textSecondary}>
                {t('frames.empty')}
              </AppText>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              {visibleFrames.map((frame) => (
                <FrameCard
                  key={frame.id}
                  frame={frame}
                  avatarUri={myAvatar}
                  size={64}
                  language={language}
                  locale={locale}
                  equipped={store.equippedFrameId === frame.id}
                  levelCoins={frame.levelCode ? levelMinByCode.get(frame.levelCode) ?? null : null}
                  isNew={newFrameSet.has(frame.id)}
                  onPress={() => openFrame(frame)}
                />
              ))}
            </View>
          )}

          <View style={{ marginTop: spacing.xl }}>
            <Button variant="ghost" label={t('frames.close')} onPress={() => router.back()} />
          </View>
        </>
      ) : null}

      <Modal visible={selected !== null} transparent animationType="slide" onRequestClose={closePreview}>
        <View style={{ flex: 1, backgroundColor: 'rgba(8,10,20,0.45)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={closePreview} accessibilityRole="button" />
          {selected ? (
            <View
              style={{
                backgroundColor: colors.background,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                padding: spacing.xl,
                paddingBottom: spacing.xxl,
                gap: spacing.lg,
                maxHeight: '88%',
              }}
            >
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="heading">{t('frames.preview')}</AppText>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('frames.close')} hitSlop={10} onPress={closePreview}>
                    <Ionicons name="close" size={22} color={colors.muted} />
                  </Pressable>
                </View>

                <View
                  style={{
                    alignItems: 'center',
                    paddingVertical: spacing.xl,
                    borderRadius: radius.xl,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Avatar
                    uri={myAvatar}
                    name={user?.email ?? ''}
                    size={132}
                    frame={{ design: selected.design, imageUrl: selected.imageUrl }}
                  />
                  <View style={{ marginTop: spacing.lg, alignItems: 'center', gap: 4 }}>
                    <AppText variant="title" numberOfLines={1} style={{ textAlign: 'center' }}>
                      {localized(selected.name, language)}
                    </AppText>
                    <AppText
                      variant="caption"
                      color={colors.textSecondary}
                      numberOfLines={3}
                      style={{ textAlign: 'center' }}
                    >
                      {localized(selected.description, language)}
                    </AppText>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' }}>
                  <Badge label={t(`frames.rarity.${selected.rarity}` as TranslationKey)} tone={selected.rarity === 'common' ? 'neutral' : 'accent'} />
                  {selected.vipOnly ? <VipBadge size="xs" /> : null}
                  {selected.collection ? (
                    <Badge label={t(`frames.collection.${selected.collection}` as TranslationKey)} tone="neutral" />
                  ) : null}
                  {selected.owned && selected.source ? (
                    <Badge label={t(SOURCE_KEYS[selected.source])} tone="success" />
                  ) : null}
                  {selected.priceCoins !== null && selected.priceCoins > 0 ? (
                    <Badge
                      label={t('frames.buy', { price: formatCoins(selected.priceCoins) })}
                      tone={(balance ?? 0) >= selected.priceCoins ? 'accent' : 'danger'}
                    />
                  ) : null}
                </View>

                {selected.levelCode ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      backgroundColor: colors.surface,
                      borderRadius: radius.md,
                      padding: spacing.md,
                    }}
                  >
                    <Ionicons name="ribbon-outline" size={18} color={colors.accent} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('frames.requiresLevelCoins', {
                          level: levelNames.get(selected.levelCode) ?? selected.levelCode,
                          coins: formatCoins(selectedLevelMin ?? 0),
                        })}
                      </AppText>
                      {!selected.owned && selectedLevelRemaining > 0 ? (
                        <AppText variant="small" color={colors.accent}>
                          {t('frames.coinsToNext', { coins: formatCoins(selectedLevelRemaining) })}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {selected.vipOnly && !selected.owned ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      backgroundColor: colors.surface,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: VIP_COLORS.goldDeep,
                      padding: spacing.md,
                    }}
                  >
                    <VipBadge size="xs" />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('vip.locked.body')}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                {notice ? <Notice tone={notice.tone} message={notice.text} /> : null}

                {selected.id === store?.equippedFrameId ? (
                  <Button
                    label={busy ? t('common.loading') : t('frames.unequip')}
                    variant="secondary"
                    loading={busy}
                    onPress={() => void unequip()}
                  />
                ) : selected.owned ? (
                  <Button
                    label={busy ? t('common.loading') : t('frames.equip')}
                    loading={busy}
                    onPress={() => void equip(selected)}
                  />
                ) : selected.vipOnly ? (
                  <Button
                    label={t('vip.filters.unlock')}
                    onPress={() => {
                      closePreview();
                      router.push('/vip');
                    }}
                  />
                ) : selected.priceCoins === 0 ? (
                  <Button
                    label={busy ? t('common.loading') : t('frames.claimFree')}
                    loading={busy}
                    onPress={() => void claim(selected)}
                  />
                ) : selected.priceCoins !== null ? (
                  <>
                    <Button
                      label={busy ? t('common.loading') : t('frames.buy', { price: formatCoins(selected.priceCoins) })}
                      loading={busy}
                      disabled={balance !== null && balance < selected.priceCoins}
                      onPress={() => confirmBuy(selected)}
                    />
                    {balance !== null && balance < selected.priceCoins ? (
                      <>
                        <AppText variant="caption" color={colors.danger} style={{ textAlign: 'center' }}>
                          {t('frames.insufficient')}
                        </AppText>
                        {/* Bakiye yetmediğinde tek çıkış yolu: mevcut paketlere yönlendir. */}
                        <Button
                          label={t('wallet.buyCoins')}
                          variant="secondary"
                          onPress={() => {
                            trackAction('topup_cta_tapped', {
                              surface: 'frames',
                              need: selected.priceCoins,
                            });
                            closePreview();
                            router.push({
                              pathname: '/wallet',
                              params: { tab: 'packages', need: String(selected.priceCoins) },
                            });
                          }}
                        />
                      </>
                    ) : null}
                  </>
                ) : (
                  <Button
                    label={t('frames.locked')}
                    variant="secondary"
                    disabled
                    onPress={undefined}
                  />
                )}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </Screen>
  );
}

interface FrameCardProps {
  frame: AvatarFrameInfo;
  avatarUri: string | null;
  size: number;
  language: string;
  locale: string;
  equipped: boolean;
  levelCoins: number | null;
  isNew?: boolean;
  onPress: () => void;
}

function FrameCard({ frame, avatarUri, size, language, locale, equipped, levelCoins, isNew = false, onPress }: FrameCardProps) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={localized(frame.name, language)}
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: equipped
          ? colors.accent
          : isNew
            ? colors.accent
            : frame.vipOnly
              ? VIP_COLORS.goldDeep
              : colors.border,
        backgroundColor: colors.background,
        padding: spacing.md,
        alignItems: 'center',
        gap: 6,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      <Avatar uri={avatarUri} name={null} size={size} frame={{ design: frame.design, imageUrl: frame.imageUrl }} />
      <AppText variant="caption" style={{ fontWeight: '600', textAlign: 'center' }} numberOfLines={1}>
        {localized(frame.name, language)}
      </AppText>
      <AppText variant="small" color={frame.vipOnly ? colors.textSecondary : colors.muted} numberOfLines={1}>
        {frame.vipOnly
          ? t('frames.source.vip')
          : frame.priceCoins !== null && frame.priceCoins > 0
          ? `${formatNumberValue(frame.priceCoins, locale)} coin`
          : frame.levelCode
            ? levelCoins !== null
              ? t('frames.levelFrameCoins', { coins: formatNumberValue(levelCoins, locale) })
              : t('frames.levelReward')
            : frame.owned
              ? t(SOURCE_KEYS[frame.source ?? 'free'])
              : t('frames.source.free')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        {isNew ? <Badge label={t('frames.newBadge')} tone="accent" /> : null}
        {equipped ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Ionicons name="checkmark-circle" size={12} color={colors.accent} />
            <AppText variant="small" color={colors.accent}>
              {t('frames.equipped')}
            </AppText>
          </View>
        ) : frame.owned ? (
          <Badge label={t('frames.owned')} tone="success" />
        ) : frame.levelCode ? (
          <Badge label={t(`frames.rarity.${frame.rarity}` as TranslationKey)} tone="neutral" />
        ) : (
          <Badge label={t(`frames.rarity.${frame.rarity}` as TranslationKey)} tone="accent" />
        )}
      </View>
      {frame.vipOnly ? <VipBadge size="xs" /> : null}
    </Pressable>
  );
}
