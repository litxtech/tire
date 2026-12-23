import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import {
  clearAccountNotice,
  describeAccountNotice,
  loadAccountNotice,
  type AccountNotice,
} from '../notice';

/**
 * Yönetici işlemi (ban / askı / kapatma / silme) sonrası cihazda saklanan bildirimi
 * lobi kartında gösterir. Oturum sunucuda kapatıldığı ve hesap silindiğinde bildirim
 * merkezi okunamadığı için tek kalıcı kanal budur: kullanıcı lobiye döndüğünde
 * yöneticinin girdiği süre ve gerekçe burada görünür.
 */
export function AccountNoticeBanner() {
  const { t, formatDateTime, isRTL } = useI18n();
  const [notice, setNotice] = useState<AccountNotice | null>(null);

  useEffect(() => {
    let active = true;
    loadAccountNotice()
      .then((stored) => {
        if (active) setNotice(stored);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const dismiss = useCallback(() => {
    setNotice(null);
    void clearAccountNotice();
  }, []);

  if (!notice) return null;

  const text = describeAccountNotice(notice, t, formatDateTime);

  return (
    <View
      accessibilityRole="alert"
      style={{
        gap: spacing.sm,
        backgroundColor: 'rgba(248,113,113,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(248,113,113,0.32)',
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'flex-start',
          gap: spacing.sm,
        }}
      >
        <Ionicons name="alert-circle" size={20} color="#FCA5A5" style={{ marginTop: 1 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText color="#FCA5A5" style={{ fontSize: 15, fontWeight: '800' }}>
            {text.title}
          </AppText>
          <AppText
            variant="caption"
            color="rgba(255,255,255,0.82)"
            style={isRTL ? { textAlign: 'right', writingDirection: 'rtl' } : null}
          >
            {text.body}
          </AppText>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('sessionGuard.noticeDismiss')}
        hitSlop={8}
        onPress={dismiss}
        style={({ pressed }) => [
          { alignSelf: isRTL ? 'flex-start' : 'flex-end', opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <AppText variant="caption" color="#67E8F9" style={{ fontWeight: '700' }}>
          {t('sessionGuard.noticeDismiss')}
        </AppText>
      </Pressable>
    </View>
  );
}
