import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import type { Sticker } from './types';

export const CAPS_TILE_GAP = 10;

/**
 * Caps ızgarasının kare ölçüsü: dar ekranlarda 3 sütun, geniş ekranlarda
 * kutular büyümeden 104 px'te sınırlanır. Kart ve ekran iç boşlukları
 * düşüldükten sonra kalan genişlik sütun sayısına bölünür. Keşfet 4 sütun
 * kullanır; 4 sütunda kutular 5 sütuna göre belirgin biçimde büyür.
 */
export function useCapsTileSize(columns = 3): number {
  const { width } = useWindowDimensions();
  const available = width - 48 - 32 - CAPS_TILE_GAP * (columns - 1);
  const size = Math.floor(available / columns);
  let minSize = 68;
  if (columns >= 5) minSize = 44;
  else if (columns === 4) minSize = 56;
  return Math.max(minSize, Math.min(104, size));
}

interface CapsStickerTileProps {
  sticker: Sticker;
  size: number;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  disabled?: boolean;
  showEditBadge?: boolean;
  busy?: boolean;
  /** Kenarlık, zemin ve gölge olmadan yalnızca cap görselini gösterir. */
  bare?: boolean;
}

/** Kitaplık ve Keşfet'te ortak kullanılan modern caps kutusu. */
export function CapsStickerTile({
  sticker,
  size,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  disabled = false,
  showEditBadge = false,
  busy = false,
  bare = false,
}: CapsStickerTileProps) {
  const padding = Math.max(8, Math.round(size * 0.12));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) =>
        bare
          ? {
              width: size,
              height: size,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'transparent',
              opacity: disabled ? 0.55 : pressed ? 0.78 : 1,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            }
          : {
              width: size,
              height: size,
              borderRadius: radius.lg,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              padding,
              shadowColor: colors.accent,
              shadowOpacity: 0.09,
              shadowRadius: 9,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
              opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            }
      }
    >
      <Image
        source={{ uri: sticker.url }}
        style={{ width: '100%', height: '100%' }}
        contentFit="contain"
        transition={120}
      />
      {showEditBadge ? (
        <View
          style={{
            position: 'absolute',
            top: -6,
            end: -6,
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary,
            borderWidth: 2,
            borderColor: colors.surface,
          }}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Ionicons name="pencil" size={11} color={colors.onPrimary} />
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

interface CapsAddTileProps {
  size: number;
  label: string;
  busy?: boolean;
  /** null: görsel hazırlanıyor, 0..1: yükleme oranı. */
  progress?: number | null;
  disabled?: boolean;
  onPress: () => void;
}

/** Paket ızgarasının sonundaki kesikli "Cap ekle" kutusu. */
export function CapsAddTile({
  size,
  label,
  busy = false,
  progress = null,
  disabled = false,
  onPress,
}: CapsAddTileProps) {
  const percent = typeof progress === 'number' ? Math.round(progress * 100) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: radius.lg,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: colors.borderStrong,
        backgroundColor: colors.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        padding: 8,
        opacity: (disabled && !busy) || (pressed && !busy) ? 0.72 : 1,
      })}
    >
      {busy ? (
        <>
          <ActivityIndicator size="small" color={colors.accent} />
          {percent !== null ? (
            <AppText
              variant="small"
              color={colors.accent}
              style={{ fontWeight: '800', fontSize: 11 }}
            >
              {percent}%
            </AppText>
          ) : null}
          <View
            style={{
              width: '78%',
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.background,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                height: '100%',
                width: `${Math.max(10, percent ?? 14)}%`,
                borderRadius: 2,
                backgroundColor: colors.accent,
              }}
            />
          </View>
        </>
      ) : (
        <>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Ionicons name="add" size={21} color={colors.accent} />
          </View>
          <AppText
            variant="small"
            color={colors.accent}
            style={{ fontWeight: '800', textAlign: 'center' }}
            numberOfLines={2}
          >
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}
