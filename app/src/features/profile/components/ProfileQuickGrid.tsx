import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';

const SIZE = 56;

type TileIcon = { kind: 'ion'; name: keyof typeof Ionicons.glyphMap } | { kind: 'mci'; name: string };

/**
 * Karo tonu: yumuşak zemin (iki duraklı hafif ton geçişi), ince kenar, ikon
 * rengi ve tonlu gölge. Doygun gradyan + parlama lekesi + dev motif kaldırıldı;
 * yüzey artık sakin ve modern bir "yumuşak squircle" olarak duruyor.
 */
interface Tone {
  icon: string;
  iconDark: string;
  surface: readonly [string, string];
  surfaceDark: readonly [string, string];
  border: string;
  borderDark: string;
  shadow: string;
}

const TONES: Record<'tasks' | 'vip' | 'calls', Tone> = {
  tasks: {
    icon: '#D61E73',
    iconDark: '#FF86BC',
    surface: ['#FFEAF4', '#FFD6E9'],
    surfaceDark: ['rgba(255,64,150,0.26)', 'rgba(255,64,150,0.10)'],
    border: '#FFC9E1',
    borderDark: 'rgba(255,22,133,0.32)',
    shadow: '#FF2E86',
  },
  vip: {
    icon: '#7A2BB8',
    iconDark: '#D0A2FF',
    surface: ['#F4E9FF', '#E7D4FF'],
    surfaceDark: ['rgba(170,90,240,0.28)', 'rgba(170,90,240,0.10)'],
    border: '#E3CEFF',
    borderDark: 'rgba(200,140,255,0.32)',
    shadow: '#A63BD9',
  },
  calls: {
    icon: '#128A55',
    iconDark: '#63E6A6',
    surface: ['#E4F9EE', '#D0F3E1'],
    surfaceDark: ['rgba(45,210,130,0.24)', 'rgba(45,210,130,0.10)'],
    border: '#C4EDD8',
    borderDark: 'rgba(62,220,129,0.30)',
    shadow: '#1FC97B',
  },
};

/**
 * Yumuşak tonlu hızlı erişim düğmesi.
 *
 * Zemin hedefin renginin açık tonudur; ikon aynı rengin koyusuyla (koyu temada
 * açığıyla) çizilir. Aktif durum (ör. ajans sahibi olmak, VIP olmak) etikete "✓"
 * eklemek yerine köşedeki küçük onay rozetiyle gösterilir; böylece etiketler
 * temiz kalır.
 */
function SoftTile({
  label,
  icon,
  tone,
  active = false,
  onPress,
}: {
  label: string;
  icon: TileIcon;
  tone: Tone;
  active?: boolean;
  onPress: () => void;
}) {
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const ink = dark ? tone.iconDark : tone.icon;

  const glyph =
    icon.kind === 'ion' ? (
      <Ionicons name={icon.name as never} size={24} color={ink} />
    ) : (
      <MaterialCommunityIcons name={icon.name as never} size={24} color={ink} />
    );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active ? { selected: true } : undefined}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: 7,
        transform: [{ scale: pressed ? 0.96 : 1 }],
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View style={{ width: SIZE, height: SIZE }}>
        <LinearGradient
          colors={dark ? [...tone.surfaceDark] : [...tone.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            flex: 1,
            borderRadius: 19,
            borderWidth: 1,
            borderColor: dark ? tone.borderDark : tone.border,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: tone.shadow,
            shadowOpacity: dark ? 0.3 : 0.2,
            shadowRadius: 9,
            shadowOffset: { width: 0, height: 5 },
            elevation: 3,
          }}
        >
          {/* Üst kenarda ince ışık: yüzeyi düz karton gibi değil, hafif kabarık gösterir. */}
          <LinearGradient
            colors={[
              dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.72)',
              'rgba(255,255,255,0)',
            ]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '58%',
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
            }}
          />
          {glyph}
        </LinearGradient>
        {active ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -4,
              end: -4,
              width: 20,
              height: 20,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: dark ? tone.iconDark : tone.shadow,
              borderWidth: 2,
              borderColor: colors.background,
            }}
          >
            <Ionicons name="checkmark" size={11} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <AppText
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={{ fontSize: 11.5, lineHeight: 14, fontWeight: '700', textAlign: 'center' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

export function ProfileQuickGrid({
  isVip,
  onTasks,
  onVip,
  onCalls,
}: {
  isVip: boolean;
  onTasks: () => void;
  onVip: () => void;
  onCalls: () => void;
}) {
  const { t } = useI18n();

  const tasksOn = useFeature('profile.tasks');
  const vipOn = useFeature('profile.vip');

  // Yalnızca hedef ekranlara giden kısayollar burada: Görevler, VIP,
  // Görüşmeler. Coin yükleme cüzdan kartındaki "Yükle" ile aynı işi iki kez
  // gösteriyordu; satın almanın tek girişi kart olarak bırakıldı. Ajans
  // kısayolu profilden alt menüdeki Ajans sekmesine taşındı.
  const tiles: ReactNode[] = [];

  if (tasksOn) {
    tiles.push(
      <SoftTile
        key="tasks"
        label={t('tabs.tasks')}
        icon={{ kind: 'ion', name: 'trophy' }}
        tone={TONES.tasks}
        onPress={onTasks}
      />
    );
  }
  if (vipOn) {
    tiles.push(
      <SoftTile
        key="vip"
        label={t('vip.entry.title')}
        icon={{ kind: 'mci', name: 'crown' }}
        tone={TONES.vip}
        active={isVip}
        onPress={onVip}
      />
    );
  }
  // Görüşmeler sekmesi çekirdek bir yüzey; onun için ayrı feature-flag yok.
  tiles.push(
    <SoftTile
      key="calls"
      label={t('tabs.calls')}
      icon={{ kind: 'ion', name: 'call' }}
      tone={TONES.calls}
      onPress={onCalls}
    />
  );

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginTop: 2 }}>
      {tiles}
    </View>
  );
}
