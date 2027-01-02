import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from './AppText';
import type { VipLevel } from '@/features/vip/types';
import { useI18n, type TranslationKey } from '@/i18n';

interface VipMemberChipProps {
  level: VipLevel;
  /** Tamamlanan VIP ay sayısı; 1'den küçükse kidem metni çizilmez. */
  months?: number;
  /** Yalnızca seviye adı (dar alanlar için). */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

const LEVEL_META: Record<
  VipLevel,
  { labelKey: TranslationKey; icon: IconName; accent: string; background: string; border: string }
> = {
  member: {
    labelKey: 'vip.level.member',
    icon: 'crown-outline',
    accent: '#F5C451',
    background: 'rgba(245,196,81,0.16)',
    border: 'rgba(245,196,81,0.45)',
  },
  silver: {
    labelKey: 'vip.level.silver',
    icon: 'crown',
    accent: '#E2E8F0',
    background: 'rgba(148,163,184,0.24)',
    border: 'rgba(226,232,240,0.55)',
  },
  gold: {
    labelKey: 'vip.level.gold',
    icon: 'crown',
    accent: '#F7D67A',
    background: 'rgba(247,214,122,0.20)',
    border: 'rgba(247,214,122,0.60)',
  },
  elite: {
    labelKey: 'vip.level.elite',
    icon: 'diamond-stone',
    accent: '#F9A8D4',
    background: 'rgba(244,114,182,0.20)',
    border: 'rgba(249,168,212,0.65)',
  },
};

/**
 * VIP üyelik seviyesi çipi: rozet yalnızca "VIP" derken seviye ve kidem
 * (kaç aydır VIP) kullanıcının itibarını görünür kılar. Koyu yarı saydam
 * zemin sayesinde hem kapak fotoğrafı üstünde hem içerik kartlarında okunur.
 */
export function VipMemberChip({ level, months = 0, compact = false, style }: VipMemberChipProps) {
  const { t } = useI18n();
  const meta = LEVEL_META[level];
  const showTenure = !compact && months >= 1;
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 4,
          height: 26,
          paddingHorizontal: 9,
          borderRadius: 999,
          backgroundColor: 'rgba(12,8,22,0.78)',
          borderWidth: 1,
          borderColor: meta.border,
        },
        style,
      ]}
    >
      <MaterialCommunityIcons name={meta.icon} size={12} color={meta.accent} />
      <AppText style={{ fontSize: 11, fontWeight: '800', color: meta.accent, letterSpacing: 0.2 }}>
        {t(meta.labelKey)}
      </AppText>
      {showTenure ? (
        <AppText style={{ fontSize: 10.5, fontWeight: '600', color: 'rgba(255,255,255,0.72)' }}>
          · {t('vip.tenure.months', { count: months })}
        </AppText>
      ) : null}
    </View>
  );
}

export { LEVEL_META as VIP_LEVEL_META };
