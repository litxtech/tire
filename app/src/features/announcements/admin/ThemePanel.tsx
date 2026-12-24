import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { AnnouncementMotionPreview } from '../AnnouncementBanner';
import { resolveBannerMotion } from '../animations';
import {
  BANNER_ICON_CHOICES,
  BANNER_PALETTES,
  normalizeHex,
  resolveBannerSkin,
  type AnnouncementBannerTheme,
} from '../bannerTheme';
import type { AnnouncementPresentation } from '../types';
import { Field, TextRow } from './fields';

/**
 * Banner tasarım paneli (FAZ 6): palet + serbest HEX vurgu + şerit rozeti.
 *
 * Aynı bileşen iki yerde durur:
 *   * duyuru sihirbazının 1. adımı  → duyuru bazındaki override (boş = devral)
 *   * platform ayarları            → küresel varsayılan (override gerektirmez)
 *
 * Önizleme gerçek şeridin kendisidir (AnnouncementMotionPreview + aynı
 * resolveBannerMotion çıktısı), dolayısıyla panelde görünen renk Keşfet
 * ekranındaki renktir. Metin rengi burada SEÇİLMEZ: paletin iki ucunun ortalaması
 * kontrast eşiğinin altındaysa koyu mürekkebe geçer (bannerTheme.ts).
 */

export interface BannerThemeValue {
  /** null = “karar vermedim”, küresel varsayılanı devral. */
  theme: string | null;
  accent: string | null;
  icon: string | null;
}

export function ThemePanel({
  value,
  onChange,
  presentation,
  allowDefault = true,
  showPreview = true,
  sampleText,
}: {
  value: BannerThemeValue;
  onChange: (next: BannerThemeValue) => void;
  /** Küresel ayar satırı: devralma ve hareket parametreleri buradan gelir. */
  presentation: AnnouncementPresentation | null;
  /** Duyuru adımında “küresel varsayılan” seçeneği açık, ayar panelinde kapalı. */
  allowDefault?: boolean;
  showPreview?: boolean;
  /** Önizleme satırında görünecek başlık; boşsa jenerik metin çizilir. */
  sampleText?: string | null;
}) {
  const resolved = value.theme ?? presentation?.banner_theme ?? 'brand';
  const skin = useMemo(
    () => resolveBannerSkin(resolved, value.accent ?? presentation?.banner_accent ?? null),
    [resolved, value.accent, presentation?.banner_accent]
  );
  const motion = useMemo(
    () =>
      resolveBannerMotion(presentation, {
        banner_theme: resolved,
        banner_accent: value.accent ?? presentation?.banner_accent ?? null,
      }),
    [presentation, resolved, value.accent]
  );

  const accentText = value.accent ?? '';
  const accentInvalid = accentText.trim() !== '' && !normalizeHex(accentText);
  const iconKnown = !value.icon || value.icon in Ionicons.glyphMap;

  return (
    <View style={{ gap: spacing.md }}>
      {showPreview ? (
        <AnnouncementMotionPreview
          key={`${motion.style}-${motion.theme}`}
          motion={motion}
          icon={value.icon}
        >
          <View
            style={{
              borderRadius: radius.full,
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderWidth: 1,
              borderColor: skin.hairline,
            }}
          >
            <AppText variant="small" color={skin.ink} numberOfLines={1}>
              YENİ
            </AppText>
          </View>
          <AppText variant="body" color={skin.ink} numberOfLines={1} style={{ flex: 1, fontWeight: '600' }}>
            {sampleText?.trim() || 'Şerit bu renkle çizilir'}
          </AppText>
        </AnnouncementMotionPreview>
      ) : null}

      <Field
        label="Şerit paleti"
        hint={
          allowDefault
            ? '“Küresel varsayılan” seçiliyken bu duyuru platform ayarındaki rengi kullanır.'
            : 'Bu seçim, kendi paletini seçmemiş tüm duyuruların rengi olur.'
        }
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {allowDefault ? (
            <ThemeChoice
              label="Küresel varsayılan"
              selected={value.theme === null}
              onPress={() => onChange({ ...value, theme: null })}
              swatch={<View style={{ width: 34, height: 20, borderRadius: 6, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface }} />}
            />
          ) : null}
          {BANNER_PALETTES.map((palette) => (
            <ThemeChoice
              key={palette.id}
              label={palette.label}
              hint={palette.hint}
              selected={value.theme === palette.id}
              onPress={() => onChange({ ...value, theme: palette.id as AnnouncementBannerTheme })}
              swatch={
                <View style={{ flexDirection: 'row', gap: 2 }}>
                  {[palette.from, palette.mid, palette.to].map((hex, index) => (
                    <View
                      key={`${palette.id}-${index}`}
                      style={{ width: 11, height: 20, borderRadius: 3, backgroundColor: hex }}
                    />
                  ))}
                </View>
              }
            />
          ))}
        </View>
      </Field>

      <TextRow
        label="Vurgu rengi (opsiyonel HEX)"
        value={accentText}
        onChange={(accent) => onChange({ ...value, accent: accent.slice(0, 7) })}
        placeholder="#ff8a3d"
        autoCapitalize="none"
        maxLength={7}
        hint={
          accentInvalid
            ? 'Biçim: # + 6 hane (örn. #ff8a3d). Kaydederken sunucu da denetler.'
            : 'Paletin başlangıç rengini değiştirir; boş bırakırsan palet kendi rengini kullanır.'
        }
        right={
          accentText ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange({ ...value, accent: null })}
              hitSlop={6}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ionicons name="close-circle-outline" size={16} color={colors.muted} />
              <AppText variant="small" color={colors.muted}>
                temizle
              </AppText>
            </Pressable>
          ) : null
        }
      />

      <Field
        label="Şerit rozeti"
        hint="Baştaki yuvarlak simge. Listede yoksa aşağıya Ionicons adını yazabilirsin (küçük harf)."
      >
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <IconChoice active={!value.icon} label="Yok" onPress={() => onChange({ ...value, icon: null })} />
            {BANNER_ICON_CHOICES.map((name) => (
              <IconChoice
                key={name}
                active={value.icon === name}
                onPress={() => onChange({ ...value, icon: name })}
                glyph={name as keyof typeof Ionicons.glyphMap}
              />
            ))}
          </View>
          <TextRow
            label="Serbest simge adı"
            value={value.icon ?? ''}
            onChange={(icon) => onChange({ ...value, icon: icon.slice(0, 40) || null })}
            placeholder="megaphone"
            autoCapitalize="none"
            maxLength={40}
            hint={
              value.icon && !iconKnown
                ? 'Bu ad pakette yok: şerit simgesiz çizilir. Yukarıdaki listeden seçebilirsin.'
                : 'Yazdığın ad listeye uyarsa rozet seçili görünür.'
            }
          />
        </View>
      </Field>
    </View>
  );
}

function ThemeChoice({
  label,
  hint,
  selected,
  onPress,
  swatch,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  swatch: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        width: 122,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: selected ? colors.accent : colors.border,
        backgroundColor: selected ? colors.accentSoft : colors.surface,
        padding: spacing.sm,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        {swatch}
        <AppText variant="small" style={{ flex: 1, fontWeight: selected ? '700' : '500' }} numberOfLines={1}>
          {label}
        </AppText>
        {selected ? <Ionicons name="checkmark-circle" size={16} color={colors.accent} /> : null}
      </View>
      {hint ? (
        <AppText variant="small" color={colors.muted} numberOfLines={2}>
          {hint}
        </AppText>
      ) : null}
    </Pressable>
  );
}

function IconChoice({
  active,
  label,
  glyph,
  onPress,
}: {
  active: boolean;
  label?: string;
  glyph?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label ?? String(glyph)}
      onPress={onPress}
      hitSlop={2}
      style={{
        minWidth: 44,
        height: 40,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: active ? colors.accent : colors.border,
        backgroundColor: active ? colors.accentSoft : colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {glyph ? <Ionicons name={glyph} size={18} color={active ? colors.accent : colors.textSecondary} /> : null}
      {label ? (
        <AppText variant="small" color={active ? colors.accent : colors.textSecondary}>
          {label}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/**
 * HEX geçersizse kaydetmeyi BEKLETEN ön kontrol: sunucu zaten reddeder ama
 * yönetici hatayı yastığa başını koyunca değil, yazarken görür.
 */
export function accentProblem(value: string | null): string | null {
  if (!value) return null;
  return normalizeHex(value) ? null : 'Vurgu rengi #rrggbb biçiminde olmalı.';
}
