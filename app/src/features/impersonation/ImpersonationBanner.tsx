import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { exitImpersonation, useImpersonationMark } from './store';

/**
 * Hesap takası şeridi: yönetici bir kullanıcı hesabındayken ekranın üstünde
 * durur ve "Yönetici hesabına dön" düğmesiyle çıkışı sağlar. Yalnızca aktif
 * oturum takas kaydındaki hedef hesapla eşleşiyorsa görünür; böylece bayat
 * kayıt yanlış ekranda şerit göstermez.
 */
export function ImpersonationBanner() {
  const { user } = useAuth();
  const mark = useImpersonationMark();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  if (!mark || user?.id !== mark.targetUserId) return null;

  const handleLabel = mark.targetUsername ? `@${mark.targetUsername}` : t('impersonation.unknownUser');

  const handleExit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exitImpersonation();
      if (result.ok) {
        // Yönetici oturumu geri geldi; kullanıcı dosyasına dön.
        router.replace(`/admin/users/${mark.targetUserId}`);
      } else if (result.needsLogin) {
        router.replace('/login');
      } else {
        Alert.alert(t('impersonation.exitFailed'), t('impersonation.exitFailedBody'));
      }
    } catch {
      Alert.alert(t('impersonation.exitFailed'), t('impersonation.exitFailedBody'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.md,
        right: spacing.md,
        top: insets.top + 6,
        zIndex: 60,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.accent,
          backgroundColor: colors.surface,
          paddingLeft: spacing.md,
          paddingRight: spacing.xs,
          paddingVertical: 6,
        }}
      >
        <Ionicons name="shield-checkmark" size={18} color={colors.accent} />
        <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
          {t('impersonation.bannerText', { handle: handleLabel })}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('impersonation.returnToAdmin')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void handleExit()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderRadius: radius.full,
            backgroundColor: colors.accent,
            paddingHorizontal: spacing.sm,
            paddingVertical: 7,
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Ionicons name="return-up-back" size={14} color={colors.onPrimary} />
          )}
          <AppText variant="caption" color={colors.onPrimary}>
            {t('impersonation.returnToAdmin')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
