import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { useFeature } from '@/features/featureControls';
import { useI18n, type TranslationKey } from '@/i18n';
import { AGENCY, colors, radius, spacing } from './palette';
import { useDirection } from './dir';
import { AppText } from './text';

/**
 * Ajans portalının ekran bileşenleri: üst bilgi, kimlik bandı, doğrulama bandı,
 * metrik karoları ve hızlı işlem ızgarası. Hepsi palette.ts'teki koyu royal
 * yüzeyleri kullanır; ölçüler ekran görüntüsündeki ritme göre kurulur.
 */

/** Üst bilgi: geri, ajans adı + doğrulama tiki, "Ajans Paneli" alt satırı, bildirim ve ayar. */
export function AgencyTopBar({
  title,
  subtitle,
  verified,
  unread,
}: {
  title: string;
  subtitle: string;
  verified?: boolean;
  unread?: number;
}) {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const notificationsOn = useFeature('agency.notifications');
  const settingsOn = useFeature('agency.settings');
  const dir = useDirection();

  const square = (icon: keyof typeof Ionicons.glyphMap, label: TranslationKey, onPress: () => void, dot?: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: radius.sm,
        backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Ionicons name={icon} size={19} color={colors.text} />
      {dot ? (
        <View
          style={{
            position: 'absolute',
            top: 8,
            ...dir.end(9),
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: colors.accent,
            borderWidth: 1.5,
            borderColor: AGENCY.canvas,
          }}
        />
      ) : null}
    </Pressable>
  );

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={10}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/agency'))}
        style={({ pressed }) => ({
          width: 38,
          height: 38,
          borderRadius: radius.sm,
          backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
          borderWidth: 1,
          borderColor: AGENCY.hairline,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={19} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1, fontWeight: '800' }}>
            {title}
          </AppText>
          {verified ? (
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={colors.accent}
              accessibilityLabel={t('profile.identityVerified')}
            />
          ) : null}
        </View>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
      {notificationsOn
        ? square('notifications-outline', 'agency.dashboard.notifications', () => router.push('/agency/notifications'), Boolean(unread))
        : null}
      {settingsOn
        ? square('settings-outline', 'agency.dashboard.settings', () => router.push('/agency/settings'))
        : null}
    </View>
  );
}

/**
 * Kimlik bandı: logo halkası, kısa tanım, rol çipi ve akışın sonunda taç.
 * Taç, ikon glifi + metin gölgesiyle çizilir; ek görsel varlık gerektirmez.
 */
export function AgencyHero({
  logoUrl,
  name,
  tagline,
  roleLabel,
  level,
}: {
  logoUrl: string | null;
  name: string;
  tagline: string;
  roleLabel: string;
  level?: number;
}) {
  const dir = useDirection();
  return (
    <LinearGradient
      colors={[AGENCY.heroTop, AGENCY.heroMid, AGENCY.heroBottom]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        padding: spacing.lg,
        minHeight: 118,
        overflow: 'hidden',
      }}
    >
      {/* Akışın üst köşesindeki mor parlama: bandı düz renkten ayırır. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -46,
          ...dir.end(-30),
          width: 190,
          height: 190,
          borderRadius: 95,
          backgroundColor: 'rgba(255,45,159,0.16)',
        }}
      />
      <View pointerEvents="none" style={{ position: 'absolute', top: 10, ...dir.end(6), alignItems: 'center' }}>
        <MaterialCommunityIcons
          name="crown"
          size={62}
          color={AGENCY.crown}
          style={{
            transform: [{ rotate: '8deg' }],
            textShadowColor: AGENCY.lineGlow,
            textShadowRadius: 20,
            textShadowOffset: { width: 0, height: 0 },
            opacity: 0.95,
          }}
        />
        {level && level > 1 ? (
          <AppText variant="small" color={AGENCY.ink.accent} style={{ fontWeight: '800', marginTop: -2 }}>
            Lv{level}
          </AppText>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <LinearGradient
          colors={['#FF3DA6', '#7B1FA2']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ padding: 2.5, borderRadius: radius.full, width: 62, height: 62 }}
        >
          <View
            style={{
              flex: 1,
              borderRadius: radius.full,
              backgroundColor: AGENCY.heroMid,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {logoUrl ? (
              <Image
                source={{ uri: logoUrl }}
                style={{ width: 57, height: 57, borderRadius: radius.full }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={120}
              />
            ) : (
              <AppText variant="title" style={{ fontWeight: '800' }}>
                {name.slice(0, 2).toUpperCase()}
              </AppText>
            )}
          </View>
        </LinearGradient>

        <View style={{ flex: 1, gap: spacing.sm, ...dir.paddingEnd(66) }}>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {tagline}
          </AppText>
          <View
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: '#FFFFFF',
              borderRadius: radius.full,
              paddingHorizontal: spacing.sm,
              paddingVertical: 3,
            }}
          >
            <MaterialCommunityIcons name="crown" size={12} color={colors.primary} />
            <AppText variant="small" color={colors.primary} style={{ fontWeight: '800' }}>
              {roleLabel}
            </AppText>
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

/** Doğrulama bandı: kurum belgeleri yüklenmediği sürece panelin en üstünde durur. */
export function AgencyVerifyBanner({
  title,
  body,
  actionLabel,
  onPress,
  tone = 'accent',
  icon = 'shield-checkmark-outline',
}: {
  title: string;
  body: string;
  actionLabel: string;
  onPress: () => void;
  tone?: 'accent' | 'warning' | 'success' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { isRTL } = useI18n();
  const palette =
    tone === 'warning'
      ? { from: '#FF8A2B', to: '#B3510A', ink: '#5C2600' }
      : tone === 'success'
        ? { from: '#20C477', to: '#0B7A4A', ink: '#04301D' }
        : tone === 'danger'
          ? { from: '#FF5A72', to: '#A81834', ink: '#4A0515' }
          : { from: AGENCY.bannerFrom, to: AGENCY.bannerTo, ink: '#5C0036' };

  return (
    <LinearGradient
      colors={[palette.from, palette.to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        borderRadius: radius.lg,
        padding: spacing.md,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: radius.sm,
          backgroundColor: 'rgba(255,255,255,0.22)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={18} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '800', fontSize: 14.5 }}>
          {title}
        </AppText>
        <AppText variant="small" color="rgba(255,255,255,0.86)" numberOfLines={2}>
          {body}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
          backgroundColor: '#FFFFFF',
          borderRadius: radius.full,
          paddingHorizontal: spacing.md,
          height: 32,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <AppText variant="small" color={palette.ink} style={{ fontWeight: '800' }}>
          {actionLabel}
        </AppText>
        <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={13} color={palette.ink} />
      </Pressable>
    </LinearGradient>
  );
}

type TileTone = 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'coin';

function tileInk(tone: TileTone): string {
  switch (tone) {
    case 'accent':
      return colors.accent;
    case 'success':
      return colors.success;
    case 'warning':
      return colors.warning;
    case 'danger':
      return colors.danger;
    case 'coin':
      return colors.coin;
    case 'default':
      return colors.text;
  }
}

/**
 * Metrik karo: üstte renkli ikon, ortada etiket, altta değer.
 * Dört sütun; dar ekranlarda etiket iki satıra iner.
 */
export function AgencyMetricTile({
  icon,
  label,
  value,
  tone = 'default',
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  tone?: TileTone;
  onPress?: () => void;
}) {
  const ink = tileInk(tone);
  const body = (
    <>
      <Ionicons name={icon} size={17} color={ink} />
      <AppText
        variant="small"
        color={colors.textSecondary}
        numberOfLines={2}
        style={{ fontSize: 10.5, fontWeight: '600', minHeight: 26, lineHeight: 13 }}
      >
        {label}
      </AppText>
      <AppText
        variant="heading"
        color={ink}
        numberOfLines={1}
        style={{ fontVariant: ['tabular-nums'], fontSize: 16, fontWeight: '800' }}
      >
        {value}
      </AppText>
    </>
  );
  const shell = {
    flexGrow: 1,
    flexBasis: '21%',
    minWidth: 70,
    gap: 3,
    padding: spacing.sm,
    paddingBottom: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: AGENCY.hairline,
    backgroundColor: AGENCY.glass,
  } as const;

  if (!onPress) return <View style={shell}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [shell, pressed ? { opacity: 0.7 } : null]}>
      {body}
    </Pressable>
  );
}

export function AgencyTileGrid({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>
  );
}

/**
 * Hızlı işlem karo: ikon kabarcığı solda, etiket ortada, ince ok sağda.
 * Üç sütunlu ızgarada kullanılır.
 */
export function AgencyActionTile({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const { isRTL } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: '29%',
        minWidth: 96,
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        padding: 9,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
      })}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 8,
          backgroundColor: colors.accentSoft,
          borderWidth: 1,
          borderColor: 'rgba(255,79,168,0.28)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={13} color={colors.accent} />
      </View>
      <AppText
        variant="small"
        color={colors.text}
        numberOfLines={2}
        style={{ flex: 1, fontSize: 10.5, fontWeight: '600', lineHeight: 13 }}
      >
        {label}
      </AppText>
      {badge && badge > 0 ? (
        <View
          style={{
            minWidth: 16,
            height: 16,
            borderRadius: 8,
            paddingHorizontal: 4,
            backgroundColor: colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText color="#FFFFFF" style={{ fontSize: 9, fontWeight: '800', lineHeight: 11 }}>
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      ) : (
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={11} color={colors.muted} />
      )}
    </Pressable>
  );
}

export function AgencyActionGrid({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>
  );
}

/** Bölüm başlığı: küçük ikon kabarcığı + başlık + sağda isteğe bağlı aksiyon. */
export function AgencySectionTitle({
  icon,
  title,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { isRTL } = useI18n();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Ionicons name={icon} size={16} color={colors.accent} />
      <AppText variant="caption" style={{ flex: 1, fontWeight: '800', fontSize: 15 }}>
        {title}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={onAction}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
            {actionLabel}
          </AppText>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={12} color={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}
