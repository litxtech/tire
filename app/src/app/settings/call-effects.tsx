import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { CallEffectCameraPreview } from '@/features/calls/CallEffectCameraPreview';
import { CallEffectGallery } from '@/features/calls/CallEffectGallery';
import {
  refreshCallEffectCatalog,
  useCallEffectCatalog,
} from '@/features/calls/callEffectCatalogStore';
import {
  BUILTIN_CALL_EFFECTS,
  CALL_EFFECT_CATEGORY_FILTERS,
  resolveCallEffectLabel,
  type CallEffectCategoryFilter,
} from '@/features/calls/effectCatalog';
import {
  loadStoredCallEffect,
  storeCallEffect,
  type CallEffectId,
} from '@/features/calls/videoEffects';
import { useI18n, type TranslationKey } from '@/i18n';

const CATEGORY_POLL_MS = 60_000;

const CATEGORY_ICONS: Record<
  CallEffectCategoryFilter,
  ComponentProps<typeof Ionicons>['name']
> = {
  all: 'apps-outline',
  warm: 'sunny-outline',
  cool: 'snow-outline',
  vivid: 'color-palette-outline',
  mono: 'contrast-outline',
  retro: 'film-outline',
  creative: 'sparkles-outline',
};

function categoryLabelKey(category: CallEffectCategoryFilter): TranslationKey {
  return (category === 'all'
    ? 'callEffects.all'
    : `callEffects.category.${category}`) as TranslationKey;
}

/**
 * Ayarlar > Görüşme efektleri: kullanıcının görüntülü görüşmelerde kamera
 * akışına uygulamak istediği stili seçtiği ekran. Seçim hesap bazlı saklanır;
 * görüşme açıldığında CallEffectsLayer aynısını yükler ve karşı taraf
 * kullanıcıyı seçilen efektle görür. Üstteki gerçek kamera önizlemesi seçili
 * efekti anında test etmeyi sağlar; liste canlı katalogdan beslenir.
 */
export default function CallEffectsScreen() {
  const { t, language, isRTL } = useI18n();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const catalog = useCallEffectCatalog({ pollMs: CATEGORY_POLL_MS });
  const { presets, version, remoteChecked } = catalog;

  const [effect, setEffect] = useState<CallEffectId>('none');
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CallEffectCategoryFilter>('all');

  useFocusEffect(
    useCallback(() => {
      void refreshCallEffectCatalog(true);
    }, [])
  );

  useEffect(() => {
    let cancelled = false;
    void loadStoredCallEffect(userId)
      .then((stored) => {
        if (cancelled) return;
        if (stored) setEffect(stored);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadedFor(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const loaded = loadedFor !== undefined && loadedFor === userId;
  // Canli katalog ilk kez kontrol edildikten sonra saklanan efekt yayinda yoksa
  // (ornegin yayindan kaldirildiysa) gecerli secim 'none' olur.
  const effectAvailable =
    effect === 'none' || presets.some((preset) => preset.id === effect);
  const effectiveEffect: CallEffectId =
    loaded && remoteChecked && !effectAvailable ? 'none' : effect;

  useEffect(() => {
    if (!loaded || !remoteChecked) return;
    if (effect === 'none') return;
    if (presets.some((preset) => preset.id === effect)) return;
    storeCallEffect(userId, 'none');
  }, [effect, loaded, presets, remoteChecked, userId]);

  const handleSelect = useCallback(
    (id: CallEffectId) => {
      setEffect(id);
      storeCallEffect(userId, id);
    },
    [userId]
  );

  const selectedPreset = useMemo(
    () =>
      presets.find((preset) => preset.id === effectiveEffect) ??
      presets.find((preset) => preset.id === 'none') ??
      BUILTIN_CALL_EFFECTS[0],
    [effectiveEffect, presets]
  );

  const filteredPresets = useMemo(() => {
    const locale = language === 'tr' ? 'tr-TR' : language;
    const query = search.trim().toLocaleLowerCase(locale);
    return presets.filter((preset) => {
      if (category !== 'all' && preset.category !== category) return false;
      if (!query) return true;
      if (preset.id.toLocaleLowerCase(locale).includes(query)) return true;
      return resolveCallEffectLabel(preset, language, t)
        .toLocaleLowerCase(locale)
        .includes(query);
    });
  }, [category, language, presets, search, t]);

  const clearFilters = useCallback(() => {
    setSearch('');
    setCategory('all');
  }, []);

  return (
    <Screen scroll>
      <BackHeader title={t('callEffects.title')} subtitle={t('callEffects.subtitle')} />

      <CallEffectCameraPreview effect={selectedPreset} catalogVersion={version} />

      <AppText variant="small" color={colors.textSecondary} style={styles.desc}>
        {t('callEffects.desc')}
      </AppText>

      <View style={styles.searchWrap}>
        <Ionicons
          name="search-outline"
          size={18}
          color={colors.muted}
          style={[styles.searchIcon, isRTL ? styles.searchIconRtl : null]}
          pointerEvents="none"
        />
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder={t('callEffects.searchPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={styles.searchInput}
        />
        {search.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('callEffects.clearSearch')}
            onPress={() => setSearch('')}
            hitSlop={8}
            style={[styles.clearButton, isRTL ? styles.clearButtonRtl : null]}
          >
            <Ionicons name="close-circle" size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}
      >
        {CALL_EFFECT_CATEGORY_FILTERS.map((item) => {
          const active = item === category;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setCategory(item)}
              style={({ pressed }) => [
                styles.chip,
                active ? styles.chipActive : null,
                pressed ? styles.pressed : null,
              ]}
            >
              <Ionicons
                name={CATEGORY_ICONS[item]}
                size={14}
                color={active ? colors.onPrimary : colors.textSecondary}
              />
              <AppText
                variant="caption"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={styles.chipText}
              >
                {t(categoryLabelKey(item))}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.sectionRow}>
        <AppText variant="heading">{t('callEffects.effectsTitle')}</AppText>
        <View style={styles.countPill}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('callEffects.count', { count: filteredPresets.length })}
          </AppText>
        </View>
      </View>

      {filteredPresets.length > 0 ? (
        <CallEffectGallery value={effectiveEffect} onSelect={handleSelect} presets={filteredPresets} />
      ) : (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="search-outline" size={26} color={colors.muted} />
          </View>
          <AppText variant="small" color={colors.textSecondary} style={styles.emptyText}>
            {t('callEffects.empty')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={clearFilters}
            style={({ pressed }) => [styles.emptyButton, pressed ? styles.pressed : null]}
          >
            <AppText variant="caption" color={colors.accent} style={styles.emptyButtonText}>
              {t('callEffects.clearSearch')}
            </AppText>
          </Pressable>
        </View>
      )}

      <View style={styles.liveNote}>
        <Ionicons name="cloud-done-outline" size={17} color={colors.accent} />
        <AppText variant="caption" color={colors.textSecondary} style={styles.flexText}>
          {t('callEffects.livePublish')}
        </AppText>
      </View>

      <View style={styles.hintCard}>
        <View style={styles.hintIcon}>
          <Ionicons name="swap-horizontal" size={17} color={colors.accent} />
        </View>
        <AppText variant="small" color={colors.textSecondary} style={styles.flexText}>
          {t('calls.fx.hint')}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  desc: {
    marginBottom: spacing.lg,
    lineHeight: 19,
  },
  searchWrap: {
    position: 'relative',
  },
  searchIcon: {
    position: 'absolute',
    left: spacing.lg,
    top: 15,
    zIndex: 2,
  },
  searchIconRtl: {
    left: undefined,
    right: spacing.lg,
  },
  searchInput: {
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    paddingLeft: 42,
    paddingRight: 42,
  },
  clearButton: {
    position: 'absolute',
    right: spacing.md,
    top: 14,
    zIndex: 2,
  },
  clearButtonRtl: {
    right: undefined,
    left: spacing.md,
  },
  chipScroll: {
    marginTop: spacing.md,
    marginHorizontal: -spacing.xl,
  },
  chipRow: {
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  countPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceStrong,
  },
  emptyText: {
    textAlign: 'center',
  },
  emptyButton: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  emptyButtonText: {
    fontWeight: '700',
  },
  liveNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.xl,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
  },
  hintCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.xl,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hintIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  flexText: {
    flex: 1,
    lineHeight: 18,
  },
});
