import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import {
  listNotifications,
  markNotificationsRead,
} from '@/features/notifications/api';
import type { AdminAlert } from './api';

const EVENT_LABELS: Record<string, string> = {
  registered: 'Kayıt',
  deleted: 'Hesap silindi',
  kyc_pending: 'KYC',
  report_created: 'Şikâyet',
  withdrawal_requested: 'Çekim',
  task_submission: 'Görev onayı',
  task_submission_resubmitted: 'Görev kanıtı',
  task_appeal: 'Görev itirazı',
  coin_purchase_paid: 'Satın alma',
  official_inbox_message: 'Sigo mesajı',
  official_inbox_reply: 'Sigo yanıtı',
};

function dataString(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Yönetim ana sayfasının üstündeki "yeni veri" şeridi. Yalnızca yönetici
 * hesaplarına yazılan admin_alert bildirimleri gösterilir; normal kullanıcı
 * bildirimleri bu şeride düşmez. Okunmamışlar halka ile işaretlenir.
 */
export function AdminAlertsStrip() {
  const router = useRouter();
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);

  const load = useCallback(() => {
    listNotifications(null, 40)
      .then(({ items }) => {
        const mapped: AdminAlert[] = items
          .filter(
            (item) =>
              item.data.source === 'admin_alert' && item.kind === 'system'
          )
          .slice(0, 14)
          .map((item) => ({
            id: item.id,
            event: dataString(item.data, 'event') ?? 'update',
            title: dataString(item.data, 'title'),
            body: dataString(item.data, 'body'),
            deepLink: dataString(item.data, 'deep_link'),
            readAt: item.readAt,
            createdAt: item.createdAt,
            userId: item.actor?.id ?? dataString(item.data, 'user_id'),
            avatarUrl: item.actor?.avatarUrl ?? null,
            username: item.actor?.username ?? null,
          }));
        setAlerts(mapped);
      })
      .catch(() => {
        // Şerit yardımcı bir alandır; hata ana ekranı engellemez.
        setAlerts([]);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (alerts.length === 0) return null;

  const unread = alerts.filter((alert) => !alert.readAt).length;

  const open = (alert: AdminAlert) => {
    if (!alert.readAt) {
      void markNotificationsRead([alert.id]).catch(() => undefined);
      setAlerts((prev) =>
        prev.map((row) =>
          row.id === alert.id ? { ...row, readAt: new Date().toISOString() } : row
        )
      );
    }
    const link = alert.deepLink;
    if (link && link.startsWith('/admin')) {
      router.push(link as Href);
    }
  };

  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText variant="heading">Yeni hareketler</AppText>
          {unread > 0 ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="small" color={colors.background} style={{ fontSize: 11 }}>
                {unread}
              </AppText>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/notifications' as Href)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
        >
          <AppText variant="small" color={colors.accent}>
            Tümü
          </AppText>
          <Ionicons name="chevron-forward" size={14} color={colors.accent} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: 2 }}>
          {alerts.map((alert) => {
            const isUnread = !alert.readAt;
            return (
              <Pressable
                key={alert.id}
                accessibilityRole="button"
                accessibilityLabel={alert.title ?? alert.event}
                onPress={() => open(alert)}
                style={{ width: 66, alignItems: 'center', gap: 4, opacity: isUnread ? 1 : 0.55 }}
              >
                <View
                  style={{
                    padding: 2,
                    borderRadius: radius.full,
                    borderWidth: 2,
                    borderColor: isUnread ? colors.accent : 'transparent',
                  }}
                >
                  <Avatar
                    uri={alert.avatarUrl}
                    name={alert.username ?? alert.title ?? '?'}
                    userId={alert.userId}
                    size={46}
                  />
                </View>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ fontSize: 10 }}>
                  {EVENT_LABELS[alert.event] ?? 'Yönetim'}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
