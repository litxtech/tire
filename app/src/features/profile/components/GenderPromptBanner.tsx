import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { fetchProfileGender } from '../api';

const DISMISS_KEY_PREFIX = 'sigo.gender.prompt.dismissed.v1.';

/**
 * Cinsiyeti henüz seçilmemiş kullanıcılara Keşfet ve Akış üstünde gösterilen
 * nazik hatırlatma bandı. "Belirtmek istemiyorum" seçen kullanıcılara gösterilmez.
 */
export function GenderPromptBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [visible, setVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!userId) {
        setVisible(false);
        return undefined;
      }
      const key = `${DISMISS_KEY_PREFIX}${userId}`;
      void (async () => {
        try {
          const [dismissed, gender] = await Promise.all([
            AsyncStorage.getItem(key),
            fetchProfileGender(userId),
          ]);
          if (active) setVisible(dismissed !== '1' && gender === null);
        } catch {
          if (active) setVisible(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [userId])
  );

  if (!visible || !userId) return null;

  const openEditor = () => router.push('/profile/edit');
  const dismiss = () => {
    setVisible(false);
    void AsyncStorage.setItem(`${DISMISS_KEY_PREFIX}${userId}`, '1').catch(() => undefined);
  };

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.accent + '33',
          backgroundColor: colors.accentSoft,
        },
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('gender.bannerTitle')}. ${t('gender.bannerCta')}`}
        onPress={openEditor}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
          }}
        >
          <Ionicons name="sparkles" size={18} color={colors.onPrimary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>
            {t('gender.bannerTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('gender.bannerBody')}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 }}>
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('gender.bannerCta')}
            </AppText>
            <Ionicons name="chevron-forward" size={13} color={colors.accent} />
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('gender.bannerDismiss')}
        hitSlop={10}
        onPress={dismiss}
        style={{ padding: 2 }}
      >
        <Ionicons name="close" size={18} color={colors.muted} />
      </Pressable>
    </View>
  );
}
