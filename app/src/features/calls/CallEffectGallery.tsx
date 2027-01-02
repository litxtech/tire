import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { resolveCallEffectLabel, type CallEffectPreset } from './effectCatalog';
import type { CallEffectId } from './videoEffects';

/**
 * Efekt secim galerisi (Ayarlar > Gorusme efektleri). Her kart, efektin renk
 * tonunu temsil eden degrade bir onizleme tasir; secim aninda hesaba gore
 * saklanir ve bir sonraki goruntulu gorusmede otomatik uygulanir. Liste canli
 * katalogdan gelir; yeni yayinlanan efektler "Yeni" rozetiyle gorunur.
 */
interface CallEffectGalleryProps {
  value: CallEffectId;
  onSelect: (id: CallEffectId) => void;
  presets: readonly CallEffectPreset[];
}

const GAP = spacing.sm;

export const CallEffectGallery = memo(function CallEffectGallery({
  value,
  onSelect,
  presets,
}: CallEffectGalleryProps) {
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();

  // Uc sutun: ekran genisliginden ekran dolgusu (2 * xl) ve iki bosluk dusulur.
  const tileWidth = useMemo(
    () => (width - spacing.xl * 2 - GAP * 2) / 3,
    [width]
  );

  return (
    <View style={styles.grid}>
      {presets.map((preset) => {
        const selected = preset.id === value;
        const label = resolveCallEffectLabel(preset, language, t);
        return (
          <Pressable
            key={preset.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            onPress={() => onSelect(preset.id)}
            style={({ pressed }) => [
              styles.tile,
              { width: tileWidth },
              selected ? styles.tileSelected : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <LinearGradient
              colors={[preset.preview[0], preset.preview[1]]}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={styles.preview}
            >
              {preset.id === 'none' ? (
                <View style={styles.noneBadge}>
                  <Ionicons name="ban-outline" size={18} color={colors.lobbyText} />
                </View>
              ) : null}
              {preset.isNew ? (
                <View style={styles.newBadge}>
                  <AppText variant="small" color={colors.onPrimary} style={styles.newBadgeText}>
                    {t('callEffects.new')}
                  </AppText>
                </View>
              ) : null}
              {selected ? (
                <View style={styles.check}>
                  <Ionicons name="checkmark" size={13} color={colors.onPrimary} />
                </View>
              ) : null}
            </LinearGradient>
            <AppText
              variant="small"
              color={selected ? colors.accent : colors.textSecondary}
              style={styles.label}
              numberOfLines={1}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
  },
  tile: {
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: 5,
    gap: 6,
  },
  tileSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
  },
  preview: {
    height: 82,
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  noneBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.lobbyFadeStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  newBadgeText: {
    fontWeight: '700',
  },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
    fontWeight: '600',
    paddingBottom: 2,
  },
});
