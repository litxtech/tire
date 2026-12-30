import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import type { LayoutNodeMap } from './LayoutParts';
import type { LayoutScreen } from './schema';

/**
 * Taşınabilir öğeler.
 *
 * Yerleşim Stüdyosunun "butonu başka sekmeden başka sekmeye taşı" isteğini
 * karşılayan tek mekanizma budur: bir öğe ancak hedef ekranın haritasında
 * kayıtlıysa orada çizilebilir. Ana ekranındaki gerçek çizim, o ekranın
 * yerel durumuna (bakiye, okunmamış sayıları, açılış hazır önbelleği) bağlı
 * olduğu için hedef ekranda birebir aynı bileşen üretilemez; bunun yerine
 * aynı işlevi aynı hedefe götüren, başlığı yöneticinin yazdığı sade bir
 * sürümü çizilir.
 *
 * Bu kayıt YALNIZCA yabancı ekranlarda devreye girer: öğe doğduğu ekrandayken
 * kendi ekranındaki gerçek çizimi kullanır, buradaki girdi `home` bekçisi
 * yüzünden çizilmez. Yani dokunulmamış bir uygulama bugünkü görünümünü
 * piksel piksel korur.
 */

type IconName = ComponentProps<typeof Ionicons>['name'];

export interface PortableSpec {
  /** Öğenin asıl bulunduğu ekran ve bölge. */
  home: LayoutScreen;
  homeZone: string;
  /** Yabancı ekranda varsayılan olarak düşeceği bölge. */
  targetZone: string;
  /** Taşınmasına izin verilen ekranlar (uygulama burada çizebilir). */
  into: LayoutScreen[];
  icon: IconName;
  href: string;
  params?: Record<string, string>;
  featureKey: string;
  /** Hedef ekrandaki çizim biçimi. */
  as: 'icon' | 'chip' | 'card';
  labelTr: string;
  labelEn: string;
  /** Rozgesayısı gibi canlı değer gereken öğelerde: rozet kaynak anahtarı. */
  accent?: 'gold' | 'brand' | 'neutral';
}

export const PORTABLE_ELEMENTS: Record<string, PortableSpec> = {
  'discover.coin_chip': {
    home: 'discover',
    homeZone: 'top_actions',
    targetZone: 'header',
    into: ['profile'],
    icon: 'wallet-outline',
    href: '/wallet',
    featureKey: 'discover.coin_chip',
    as: 'chip',
    labelTr: 'Bakiye',
    labelEn: 'Balance',
    accent: 'gold',
  },
  'discover.star': {
    home: 'discover',
    homeZone: 'top_actions',
    targetZone: 'header',
    into: ['profile'],
    icon: 'star',
    href: '/star',
    featureKey: 'discover.star',
    as: 'icon',
    labelTr: 'SIGO STAR',
    labelEn: 'SIGO STAR',
    accent: 'gold',
  },
  'discover.support': {
    home: 'discover',
    homeZone: 'top_actions',
    targetZone: 'header',
    into: ['profile'],
    icon: 'headset',
    href: '/help/report',
    featureKey: 'support.quick',
    as: 'icon',
    labelTr: 'Destek',
    labelEn: 'Support',
  },
  'discover.wealth': {
    home: 'discover',
    homeZone: 'rail',
    targetZone: 'header',
    into: ['profile'],
    icon: 'trophy-outline',
    href: '/wealth',
    featureKey: 'discover.wealth',
    as: 'icon',
    labelTr: 'Zenginler',
    labelEn: 'Wealth',
  },
  'discover.gifts': {
    home: 'discover',
    homeZone: 'rail',
    targetZone: 'header',
    into: ['profile'],
    icon: 'gift-outline',
    href: '/wealth',
    params: { tab: 'gifts' },
    featureKey: 'discover.gifts',
    as: 'icon',
    labelTr: 'Hediyeler',
    labelEn: 'Gifts',
  },
  'discover.world_clock': {
    home: 'discover',
    homeZone: 'rail',
    targetZone: 'header',
    into: ['profile'],
    icon: 'earth-outline',
    href: '/world-clock',
    featureKey: 'discover.world_clock',
    as: 'icon',
    labelTr: 'Dünya saati',
    labelEn: 'World clock',
  },
  'tab.notifications': {
    home: 'discover',
    homeZone: 'quick',
    targetZone: 'header',
    into: ['profile'],
    icon: 'notifications-outline',
    href: '/notifications',
    featureKey: 'tab.notifications',
    as: 'icon',
    labelTr: 'Bildirimler',
    labelEn: 'Notifications',
  },
  'profile.wallet': {
    home: 'profile',
    homeZone: 'sections',
    targetZone: 'strip',
    into: ['discover'],
    icon: 'card-outline',
    href: '/wallet',
    featureKey: 'profile.wallet',
    as: 'card',
    labelTr: 'Cüzdan',
    labelEn: 'Wallet',
  },
  'profile.invite': {
    home: 'profile',
    homeZone: 'header',
    targetZone: 'top_actions',
    into: ['discover'],
    icon: 'gift-outline',
    href: '/invite',
    featureKey: 'profile.invite',
    as: 'icon',
    labelTr: 'Davet et',
    labelEn: 'Invite',
  },
  'profile.support': {
    home: 'profile',
    homeZone: 'header',
    targetZone: 'top_actions',
    into: ['discover'],
    icon: 'chatbubbles-outline',
    href: '/help',
    featureKey: 'profile.support',
    as: 'icon',
    labelTr: 'Destek',
    labelEn: 'Support',
  },
  'profile.settings': {
    home: 'profile',
    homeZone: 'header',
    targetZone: 'top_actions',
    into: ['discover'],
    icon: 'settings-outline',
    href: '/settings',
    featureKey: 'profile.settings',
    as: 'icon',
    labelTr: 'Ayarlar',
    labelEn: 'Settings',
  },
  'profile.level_card': {
    home: 'profile',
    homeZone: 'sections',
    targetZone: 'top_actions',
    into: ['discover'],
    icon: 'ribbon-outline',
    href: '/frames',
    featureKey: 'profile.level_card',
    as: 'icon',
    labelTr: 'Seviye',
    labelEn: 'Level',
    accent: 'brand',
  },
  'profile.private_photos': {
    home: 'profile',
    homeZone: 'sections',
    targetZone: 'strip',
    into: ['discover'],
    icon: 'lock-closed-outline',
    href: '/private-photos',
    featureKey: 'profile.private_photos',
    as: 'card',
    labelTr: 'Özel fotoğraf vitrini',
    labelEn: 'Private photo showcase',
  },
  'profile.star_section': {
    home: 'profile',
    homeZone: 'sections',
    targetZone: 'strip',
    into: ['discover'],
    icon: 'star-outline',
    href: '/star',
    featureKey: 'profile.star_section',
    as: 'card',
    labelTr: 'SIGO STAR',
    labelEn: 'SIGO STAR',
    accent: 'gold',
  },
};

function open(spec: PortableSpec) {
  if (spec.params) {
    router.push({ pathname: spec.href as never, params: spec.params as never });
    return;
  }
  router.push(spec.href as never);
}

/**
 * Yabancı ekranda çizilen sade sürüm. `resolveLayoutLabel` çağrısı bu
 * bileşende yapılmaz: çağıran harita girdisi etiketi zaten çözüp getirir,
 * böylece belge aboneliği LayoutZone'da tek yerde kalır.
 */
export function PortableElement({
  nodeKey,
  label,
}: {
  nodeKey: string;
  label: string;
}) {
  const spec = PORTABLE_ELEMENTS[nodeKey];
  const enabled = useFeature(spec?.featureKey ?? nodeKey);
  if (!spec || !enabled) return null;

  if (spec.as === 'icon') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={8}
        onPress={() => open(spec)}
        style={({ pressed }) => [styles.icon, pressed ? { opacity: 0.7 } : null]}
      >
        <Ionicons
          name={spec.icon}
          size={18}
          color={spec.accent === 'gold' ? colors.coin : colors.text}
        />
      </Pressable>
    );
  }

  if (spec.as === 'chip') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={8}
        onPress={() => open(spec)}
        style={({ pressed }) => [styles.chip, pressed ? { opacity: 0.75 } : null]}
      >
        <Ionicons name={spec.icon} size={14} color={colors.text} />
        <AppText style={styles.chipText} numberOfLines={1}>
          {label}
        </AppText>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => open(spec)}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.8 } : null]}
    >
      <View style={styles.cardIcon}>
        <Ionicons name={spec.icon} size={18} color={colors.accent} />
      </View>
      <AppText style={styles.cardText} numberOfLines={1}>
        {label}
      </AppText>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

/**
 * Verilen ekranın haritasına eklenecek yabancı öğe girdileri. `home` alanı
 * dolu geldiği için ArrangeZone bunları yalnızca yönetici öğeyi bu ekrana
 * taşıdığında çizer.
 */
export function portableNodes(
  screen: LayoutScreen,
  resolveLabel: (key: string, fallback: string, language: string) => string,
  language: string
): LayoutNodeMap {
  const out: LayoutNodeMap = {};
  for (const [key, spec] of Object.entries(PORTABLE_ELEMENTS)) {
    if (spec.home === screen || !spec.into.includes(screen)) continue;
    out[key] = {
      zone: spec.targetZone,
      home: spec.home,
      grow: spec.as === 'card',
      render: () => (
        <PortableElement
          nodeKey={key}
          label={resolveLabel(key, language === 'tr' ? spec.labelTr : spec.labelEn, language)}
        />
      ),
    };
  }
  return out;
}

const styles = StyleSheet.create({
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(130,130,150,0.16)',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(130,130,150,0.16)',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(130,130,150,0.12)',
  },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(130,130,150,0.18)',
  },
  cardText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
});
