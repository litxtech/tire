import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { fetchDiscoverStickerPacks } from './api';
import { CapsStickerTile, CAPS_TILE_GAP, useCapsTileSize } from './CapsTile';
import { StickerDetailContent } from './StickerDetailContent';
import { stickerCreatorLabel, type Sticker, type StickerPack } from './types';

const PAGE_SIZE = 30;

/**
 * Caps ekranının "Keşfet" sekmesi: paylaşıma açık paketler aranır, sayfa
 * sayfa yüklenir. Caps'ler saydam pencereler gibi (kart, zemin, gölge
 * olmadan) doğrudan sayfa üzerinde durur; bir cap'e dokununca üreticisi,
 * kaç farklı kullanıcının kullandığı ve kütüphaneye ekleme kartı açılır.
 */
export function StickerDiscover() {
  const { t, formatNumber } = useI18n();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [packs, setPacks] = useState<StickerPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [infoSticker, setInfoSticker] = useState<Sticker | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const mountedRef = useRef(true);
  const tileSize = useCapsTileSize(4);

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

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 320);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
      fetchDiscoverStickerPacks(debounced, PAGE_SIZE, 0)
        .then((list) => {
          if (cancelled) return;
          setPacks(list);
          setHasMore(list.length >= PAGE_SIZE);
        })
        .catch((err) => {
          if (!cancelled) setError(messageFor(err, 'stickers.errors.load'));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [debounced, retryTick, messageFor]);

  async function loadMore() {
    if (loadingMore || loading) return;
    setLoadingMore(true);
    setError(null);
    try {
      const next = await fetchDiscoverStickerPacks(debounced, PAGE_SIZE, packs.length);
      if (!mountedRef.current) return;
      setPacks((prev) => {
        const seen = new Set(prev.map((pack) => pack.id));
        return [...prev, ...next.filter((pack) => !seen.has(pack.id))];
      });
      setHasMore(next.length >= PAGE_SIZE);
    } catch (err) {
      if (mountedRef.current) setError(messageFor(err, 'stickers.errors.load'));
    } finally {
      if (mountedRef.current) setLoadingMore(false);
    }
  }

  function openInfo(sticker: Sticker) {
    setInfoSticker(sticker);
    setInfoOpen(true);
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 18 }}>
        {t('stickers.discoverSubtitle')}
      </AppText>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.sm,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          height: 46,
        }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accentSoft,
          }}
        >
          <Ionicons name="search" size={14} color={colors.accent} />
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('stickers.searchPlaceholder')}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={{ flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 }}
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={() => setQuery('')}
            hitSlop={8}
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surfaceStrong,
            }}
          >
            <Ionicons name="close" size={15} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={{ gap: spacing.xl }}>
          {[0, 1].map((section) => (
            <View key={section} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: colors.surfaceStrong,
                  }}
                />
                <View style={{ flex: 1, gap: 6 }}>
                  <View
                    style={{
                      width: '42%',
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: colors.surfaceStrong,
                    }}
                  />
                  <View
                    style={{
                      width: '30%',
                      height: 9,
                      borderRadius: 5,
                      backgroundColor: colors.surfaceStrong,
                    }}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: CAPS_TILE_GAP }}>
                {[0, 1, 2, 3].map((tile) => (
                  <View
                    key={tile}
                    style={{
                      width: tileSize,
                      height: tileSize,
                      borderRadius: radius.lg,
                      backgroundColor: colors.surfaceStrong,
                      opacity: 0.6,
                    }}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : error ? (
        <View style={{ gap: spacing.md }}>
          <Notice tone="error" message={error} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => setRetryTick((prev) => prev + 1)}
          />
        </View>
      ) : packs.length === 0 ? (
        <View
          style={{
            alignItems: 'center',
            gap: spacing.md,
            paddingVertical: spacing.xxl,
            paddingHorizontal: spacing.lg,
          }}
        >
          <View
            style={{
              width: 62,
              height: 62,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accentSoft,
            }}
          >
            <Ionicons name="compass-outline" size={27} color={colors.accent} />
          </View>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {debounced ? t('stickers.emptySearch') : t('stickers.emptyDiscover')}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.xl }}>
          {packs.map((pack, index) => {
            const creator = stickerCreatorLabel({
              creatorUsername: pack.creatorUsername ?? null,
              creatorName: pack.creatorName ?? null,
            });
            const creatorInitialSource =
              pack.creatorName?.trim() || pack.creatorUsername?.trim() || '';
            const creatorInitial = creatorInitialSource
              ? creatorInitialSource.charAt(0).toLocaleUpperCase()
              : '?';
            return (
              <View key={pack.id} style={{ gap: spacing.sm }}>
                {index > 0 ? (
                  <View
                    style={{
                      height: 1,
                      backgroundColor: colors.border,
                      marginBottom: spacing.md,
                      opacity: 0.7,
                    }}
                  />
                ) : null}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingHorizontal: 2,
                  }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.accentSoft,
                    }}
                  >
                    <AppText
                      variant="small"
                      color={colors.accent}
                      style={{ fontWeight: '800' }}
                    >
                      {creatorInitial}
                    </AppText>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <AppText
                        variant="caption"
                        numberOfLines={1}
                        style={{ fontWeight: '800', flexShrink: 1 }}
                      >
                        {pack.title}
                      </AppText>
                      {pack.isMine ? (
                        <Ionicons name="checkmark-circle" size={13} color={colors.accent} />
                      ) : null}
                    </View>
                    <AppText
                      variant="small"
                      color={colors.muted}
                      numberOfLines={1}
                      style={{ flex: 1 }}
                    >
                      {creator
                        ? t('stickers.stickerOf', { creator })
                        : t('stickers.unknownCreator')}
                      {pack.creatorUsername && pack.creatorName
                        ? ` · @${pack.creatorUsername}`
                        : ''}
                      {' · '}
                      {t('stickers.packMeta', {
                        count: formatNumber(pack.stickerCount),
                        uses: formatNumber(pack.useCount ?? 0),
                      })}
                    </AppText>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: CAPS_TILE_GAP }}>
                  {pack.stickers.map((sticker) => {
                    const stickerCreator = stickerCreatorLabel(sticker);
                    return (
                      <CapsStickerTile
                        key={sticker.id}
                        sticker={sticker}
                        size={tileSize}
                        accessibilityLabel={
                          stickerCreator
                            ? t('stickers.stickerOf', { creator: stickerCreator })
                            : t('stickers.title')
                        }
                        accessibilityHint={t('stickers.tapForInfo')}
                        bare
                        onPress={() => openInfo(sticker)}
                      />
                    );
                  })}
                </View>
              </View>
            );
          })}

          {hasMore ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={loadingMore ? t('stickers.loadingMore') : t('stickers.loadMore')}
              disabled={loadingMore}
              onPress={() => void loadMore()}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                height: 44,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: loadingMore ? 0.72 : pressed ? 0.85 : 1,
              })}
            >
              {loadingMore ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name="chevron-down" size={16} color={colors.accent} />
              )}
              <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                {loadingMore ? t('stickers.loadingMore') : t('stickers.loadMore')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      )}

      <BottomSheet
        visible={infoOpen && infoSticker !== null}
        title={t('stickers.infoTitle')}
        onClose={() => setInfoOpen(false)}
        onDismiss={() => setInfoSticker(null)}
        dismissKeyboardOnHide={false}
        keyboardAware={false}
        scrollable
      >
        {infoSticker ? (
          <StickerDetailContent sticker={infoSticker}>
            <Button
              label={t('common.close')}
              variant="secondary"
              onPress={() => setInfoOpen(false)}
            />
          </StickerDetailContent>
        ) : null}
      </BottomSheet>
    </View>
  );
}
