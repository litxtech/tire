import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { fetchMyInfoRequests, type MyInfoRequest } from './api';

/**
 * Kullanıcı tarafı bilgi talebi yönlendiricileri.
 *
 * Talebi yönetici açar (admin_create_info_request) ve kullanıcıya bildirim
 * düşer; ancak bildirim okunup silindiğinde ekrana başka bir yoldan
 * ulaşılamıyordu. Bu modül cüzdan ve ayarlarda kalıcı bir giriş noktası verir.
 * Sonuç kısacık önbellekte tutulur; beyan gönderildikten sonra temizlenir.
 */

const cache = new Map<string, MyInfoRequest[]>();

export function invalidateMyInfoRequests(userId?: string | null): void {
  if (!userId) {
    cache.clear();
    return;
  }
  cache.delete(userId);
}

interface PendingSummary {
  pending: number;
  overdue: number;
  ready: boolean;
}

function summarize(list: MyInfoRequest[]): PendingSummary {
  const open = list.filter((request) => request.status === 'pending');
  return {
    pending: open.length,
    overdue: open.filter((request) => request.overdue).length,
    ready: true,
  };
}

/** Odaklanıldığında kullanıcının bekleyen bilgi taleplerini sayar. */
export function usePendingInfoRequests(): PendingSummary {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [list, setList] = useState<MyInfoRequest[]>(() => (userId ? cache.get(userId) ?? [] : []));

  const load = useCallback(async () => {
    if (!userId) {
      setList([]);
      return;
    }
    try {
      const next = await fetchMyInfoRequests();
      cache.set(userId, next);
      setList(next);
    } catch {
      // Yönlendirici dekoratiftir; ağ hatasında sessiz kalır, ekranın kendisi zaten hata gösterir.
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return useMemo(() => summarize(userId ? list : []), [list, userId]);
}

/** Bekleyen talep varsa cüzdan/ayar ekranının üstünde beliren ince şerit. */
export function InfoRequestBanner() {
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const { pending, overdue } = usePendingInfoRequests();

  if (pending === 0) return null;

  const accent = overdue > 0 ? colors.warning : colors.accent;
  const background = overdue > 0 ? colors.warningSoft : colors.accentSoft;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('infoRequests.title')}
      onPress={() => router.push('/info-requests')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: background,
        borderRadius: radius.md,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: accent,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons
        name={overdue > 0 ? 'alarm-outline' : 'mail-unread-outline'}
        size={18}
        color={accent}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color={accent} style={{ fontWeight: '700' }}>
          {t('infoRequests.banner.title')}
        </AppText>
        <AppText variant="small" color={colors.textSecondary}>
          {t('infoRequests.banner.body', { count: formatNumber(pending) })}
        </AppText>
      </View>
      <AppText variant="small" color={accent} style={{ fontWeight: '700' }}>
        {t('infoRequests.banner.cta')}
      </AppText>
    </Pressable>
  );
}
