import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface CallAffordChipProps {
  /** Karşı tarafın mevcut bakiyesi görüntüleyenin dakikalık ücretine yetiyor mu. */
  affordable: boolean;
  /**
   * Karşı taraf yeni üye ve hoş geldin dakikası hakkı var: ücreti bakiyesi
   * yetmese bile platform karşılar.
   */
  welcomeCall?: boolean;
}

/**
 * "Arayabilir" göstergesi: karşı tarafın coin bakiyesini göstermez; yalnızca
 * mevcut bakiyenin görüntüleyenin dakikalık arama ücretine yetip yetmediğini
 * söyler (evet: yeşil, hayır: soluk). Sunucu yalnızca kadın görüntüleyen →
 * erkek hedef yönünde hesaplar. Hoş geldin dakikası varsa bakiye yetersiz olsa
 * bile arama başlatılabilir; rozet bunu ayrı ve altın renkte anlatır.
 */
export function CallAffordChip({ affordable, welcomeCall = false }: CallAffordChipProps) {
  const { t } = useI18n();
  const label = welcomeCall
    ? t('supporter.welcomeCallChip')
    : t(affordable ? 'supporter.callAffordable' : 'supporter.callNotAffordable');
  const tint = welcomeCall ? colors.coin : affordable ? colors.success : colors.muted;
  const background = welcomeCall
    ? colors.coinSoft
    : affordable
      ? colors.successSoft
      : colors.surface;
  const border = welcomeCall
    ? colors.coinSoft
    : affordable
      ? colors.successSoft
      : colors.border;
  // Hoş geldin kartı çağrısı: altın kart simgesi (pencere rozetleriyle aynı dil).
  const icon = welcomeCall ? 'card' : affordable ? 'call' : 'call-outline';
  return (
    <View
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.full,
        backgroundColor: background,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <Ionicons name={icon} size={12} color={tint} />
      <AppText
        variant="small"
        color={welcomeCall ? colors.coin : affordable ? colors.success : colors.textSecondary}
        style={{ fontWeight: '700' }}
      >
        {label}
      </AppText>
    </View>
  );
}
