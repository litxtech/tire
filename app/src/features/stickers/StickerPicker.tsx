import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { DataError } from '@/services/dataErrors';
import { useI18n } from '@/i18n';
import {
  fetchDiscoverStickerPacks,
  fetchMyStickerPacks,
  fetchRecentStickers,
} from './api';
import { StickerDetailContent } from './StickerDetailContent';
import {
  STICKER_TILE_SIZE,
  stickerCreatorLabel,
  type Sticker,
  type StickerPack,
} from './types';

type PickerTab = 'mine' | 'discover';

interface StickerPickerProps {
  visible: boolean;
  onClose: () => void;
  /** Seçilen çıkartmayı hemen gönderir (iyimser balon sohbet ekranında düşer). */
  onSend: (sticker: Sticker) => void;
  /** Ayarlar > Caps ekranını açar. */
  onOpenManage: () => void;
  /** Tam sayfa Caps Keşfet ekranını açar. */
  onOpenDiscover: () => void;
}

/**
 * WhatsApp kopyası çıkartma (caps) seçicisi:
 *   - Üstte "Kütüphanem / Keşfet" sekmeleri ve "Yönet" kısayolu.
 *   - Kütüphanem'de en üstte "Son kullanılanlar" çipi bulunur; kullanıcının
 *     son gönderdiği caps'ler ilk sırada listelenir.
 *   - Keşfet'te paylaşıma açık paketler aranabilir.
 *   - Çıkartmaya dokunmak hemen gönderir; uzun basmak üretici/paket bilgi
 *     kartını açar ("kimin cap'i?"). HeDIYE (gift) sekmesi/alanı yoktur.
 */
export function StickerPicker({
  visible,
  onClose,
  onSend,
  onOpenManage,
  onOpenDiscover,
}: StickerPickerProps) {
  const { t } = useI18n();
  const { height: windowHeight } = useWindowDimensions();
  const [tab, setTab] = useState<PickerTab>('mine');
  const [packs, setPacks] = useState<StickerPack[]>([]);
  const [recents, setRecents] = useState<Sticker[]>([]);
  const [discoverPacks, setDiscoverPacks] = useState<StickerPack[]>([]);
  const [loading, setLoading] = useState(false);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mineKey, setMineKey] = useState<string>('recent');
  const [discoverKey, setDiscoverKey] = useState<string>('all');
  const [infoSticker, setInfoSticker] = useState<Sticker | null>(null);
  const [discoverTick, setDiscoverTick] = useState(0);
  const skipPressRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const messageFor = useCallback(
    (err: unknown, fallback: Parameters<typeof t>[0]): string =>
      err instanceof DataError ? t(err.messageKey) : t(fallback),
    [t]
  );

  const loadMine = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextPacks, nextRecents] = await Promise.all([
        fetchMyStickerPacks(),
        fetchRecentStickers(48),
      ]);
      if (!mountedRef.current) return;
      setPacks(nextPacks);
      setRecents(nextRecents);
      setMineKey(
        nextRecents.length > 0 ? 'recent' : nextPacks.length > 0 ? nextPacks[0].id : 'recent'
      );
    } catch (err) {
      if (mountedRef.current) setError(messageFor(err, 'stickers.errors.load'));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [messageFor]);

  const resetPicker = useCallback(() => {
    setInfoSticker(null);
    setQuery('');
    setTab('mine');
    setError(null);
    setDiscoverLoading(false);
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = setTimeout(() => {
      void loadMine();
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, loadMine]);

  useEffect(() => {
    if (!visible || tab !== 'discover') return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setDiscoverLoading(true);
      setError(null);
      fetchDiscoverStickerPacks(query)
        .then((list) => {
          if (cancelled) return;
          setDiscoverPacks(list);
          setDiscoverKey((prev) =>
            prev === 'all' || list.some((pack) => pack.id === prev) ? prev : 'all'
          );
        })
        .catch((err) => {
          if (!cancelled) setError(messageFor(err, 'stickers.errors.load'));
        })
        .finally(() => {
          if (!cancelled) setDiscoverLoading(false);
        });
    }, query.trim() ? 320 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, tab, query, discoverTick, messageFor]);

  const sortedMinePacks = useMemo(() => {
    const lastUsedByPack = new Map<string, number>();
    for (const sticker of recents) {
      if (!sticker.usedAt) continue;
      const stamp = new Date(sticker.usedAt).getTime();
      if (!Number.isFinite(stamp)) continue;
      const prev = lastUsedByPack.get(sticker.packId) ?? 0;
      if (stamp > prev) lastUsedByPack.set(sticker.packId, stamp);
    }
    return [...packs].sort((a, b) => {
      const diff = (lastUsedByPack.get(b.id) ?? 0) - (lastUsedByPack.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [packs, recents]);

  const activeMinePack = useMemo(
    () => packs.find((pack) => pack.id === mineKey) ?? null,
    [packs, mineKey]
  );
  const activeDiscoverPack = useMemo(
    () => discoverPacks.find((pack) => pack.id === discoverKey) ?? null,
    [discoverPacks, discoverKey]
  );

  const activeStickers = useMemo(() => {
    if (tab === 'mine') {
      if (mineKey === 'recent') return recents;
      return activeMinePack?.stickers ?? [];
    }
    if (discoverKey === 'all') {
      const seen = new Set<string>();
      const list: Sticker[] = [];
      for (const pack of discoverPacks) {
        for (const sticker of pack.stickers) {
          if (seen.has(sticker.id)) continue;
          seen.add(sticker.id);
          list.push(sticker);
        }
      }
      return list.slice(0, 120);
    }
    return activeDiscoverPack?.stickers ?? [];
  }, [tab, mineKey, recents, activeMinePack, discoverKey, discoverPacks, activeDiscoverPack]);

  function rememberRecent(sticker: Sticker) {
    setRecents((prev) => [
      { ...sticker, usedAt: new Date().toISOString() },
      ...prev.filter((item) => item.id !== sticker.id),
    ].slice(0, 48));
  }

  function sendSticker(sticker: Sticker) {
    rememberRecent(sticker);
    onSend(sticker);
    // Gönderdikten sonra kart açık kalır; kullanıcı üst üste caps gönderebilir.
  }

  const gridHeight = Math.max(220, Math.min(430, windowHeight * 0.52));

  if (infoSticker) {
    return (
      <BottomSheet
        visible={visible}
        title={t('stickers.infoTitle')}
        onClose={onClose}
        onDismiss={resetPicker}
        dismissKeyboardOnHide={false}
        keyboardAware={false}
        scrollable
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => setInfoSticker(null)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <Ionicons name="chevron-back" size={18} color={colors.accent} />
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('common.back')}
            </AppText>
          </Pressable>
          <StickerDetailContent sticker={infoSticker} addVariant="secondary">
            <Button label={t('stickers.send')} onPress={() => sendSticker(infoSticker)} />
          </StickerDetailContent>
        </View>
      </BottomSheet>
    );
  }

  const emptyMessage =
    tab === 'mine'
      ? packs.length === 0
        ? t('stickers.emptyMine')
        : mineKey === 'recent'
          ? t('stickers.emptyRecent')
          : t('stickers.emptyPack')
      : query.trim()
        ? t('stickers.emptySearch')
        : t('stickers.emptyDiscover');

  return (
    <BottomSheet
      visible={visible}
      title={t('stickers.title')}
      onClose={onClose}
      onDismiss={resetPicker}
      dismissKeyboardOnHide={false}
      keyboardAware={false}
    >
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              backgroundColor: colors.surface,
              borderRadius: radius.full,
              padding: 3,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            {(['mine', 'discover'] as PickerTab[]).map((key) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setTab(key);
                    setInfoSticker(null);
                    setError(null);
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 7,
                    borderRadius: radius.full,
                    alignItems: 'center',
                    backgroundColor: active ? colors.primary : 'transparent',
                  }}
                >
                  <AppText
                    variant="caption"
                    color={active ? colors.onPrimary : colors.textSecondary}
                    style={{ fontWeight: '700' }}
                  >
                    {t(key === 'mine' ? 'stickers.tabMine' : 'stickers.tabDiscover')}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('stickers.manage')}
            onPress={() => {
              onClose();
              onOpenManage();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 8,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Ionicons name="settings-outline" size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('stickers.manage')}
            </AppText>
          </Pressable>
        </View>

        {tab === 'discover' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: spacing.md,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                height: 40,
              }}
            >
              <Ionicons name="search-outline" size={16} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('stickers.searchPlaceholder')}
                placeholderTextColor={colors.muted}
                style={{ flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('stickers.discoverTitle')}
              onPress={() => {
                onClose();
                onOpenDiscover();
              }}
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.full,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Ionicons name="compass-outline" size={18} color={colors.accent} />
            </Pressable>
          </View>
        ) : null}

        {error ? (
          <View style={{ gap: spacing.xs, alignItems: 'center', paddingVertical: spacing.sm }}>
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
            <Button
              label={t('common.retry')}
              variant="secondary"
              onPress={() => {
                if (tab === 'mine') void loadMine();
                else setDiscoverTick((prev) => prev + 1);
              }}
            />
          </View>
        ) : loading && tab === 'mine' ? (
          <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
            >
              {tab === 'mine' ? (
                <>
                  <Chip
                    label={t('stickers.recent')}
                    active={mineKey === 'recent'}
                    onPress={() => setMineKey('recent')}
                  />
                  {sortedMinePacks.map((pack) => (
                    <Chip
                      key={pack.id}
                      label={pack.title}
                      active={mineKey === pack.id}
                      onPress={() => setMineKey(pack.id)}
                    />
                  ))}
                </>
              ) : (
                <>
                  <Chip
                    label={t('stickers.all')}
                    active={discoverKey === 'all'}
                    onPress={() => setDiscoverKey('all')}
                  />
                  {discoverPacks.map((pack) => (
                    <Chip
                      key={pack.id}
                      label={pack.title}
                      active={discoverKey === pack.id}
                      onPress={() => setDiscoverKey(pack.id)}
                    />
                  ))}
                </>
              )}
            </ScrollView>

            <ScrollView
              style={{ maxHeight: gridHeight }}
              contentContainerStyle={{ paddingVertical: spacing.xs }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {tab === 'discover' && discoverLoading ? (
                <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
                  <ActivityIndicator color={colors.accent} />
                </View>
              ) : activeStickers.length === 0 ? (
                <View
                  style={{
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: spacing.xxl,
                    gap: spacing.md,
                  }}
                >
                  <View
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 29,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Ionicons name="happy-outline" size={26} color={colors.accent} />
                  </View>
                  <AppText
                    variant="caption"
                    color={colors.textSecondary}
                    style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}
                  >
                    {emptyMessage}
                  </AppText>
                  {tab === 'mine' ? (
                    <Button
                      label={t('stickers.create')}
                      variant="secondary"
                      onPress={() => {
                        onClose();
                        onOpenManage();
                      }}
                    />
                  ) : null}
                </View>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {activeStickers.map((sticker) => (
                    <Pressable
                      key={sticker.id}
                      accessibilityRole="button"
                      accessibilityLabel={
                        stickerCreatorLabel(sticker)
                          ? t('stickers.stickerOf', { creator: stickerCreatorLabel(sticker) })
                          : t('stickers.title')
                      }
                      accessibilityHint={t('stickers.tapToSend')}
                      onPressIn={() => {
                        skipPressRef.current = false;
                      }}
                      onLongPress={() => {
                        skipPressRef.current = true;
                        setInfoSticker(sticker);
                      }}
                      delayLongPress={260}
                      onPress={() => {
                        if (skipPressRef.current) {
                          skipPressRef.current = false;
                          return;
                        }
                        sendSticker(sticker);
                      }}
                      style={({ pressed }) => ({
                        width: STICKER_TILE_SIZE,
                        height: STICKER_TILE_SIZE,
                        borderRadius: radius.md,
                        backgroundColor: 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 4,
                        opacity: pressed ? 0.7 : 1,
                        transform: [{ scale: pressed ? 0.95 : 1 }],
                      })}
                    >
                      <Image
                        source={{ uri: sticker.url }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="contain"
                        transition={100}
                      />
                    </Pressable>
                  ))}
                </View>
              )}
            </ScrollView>
          </>
        )}
      </View>
    </BottomSheet>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.full,
        backgroundColor: active ? colors.primary : colors.surface,
        borderWidth: active ? 0 : 1,
        borderColor: colors.border,
      }}
    >
      <AppText
        variant="caption"
        color={active ? colors.onPrimary : colors.textSecondary}
        style={{ fontWeight: active ? '700' : '500' }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
