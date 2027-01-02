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
import {
  AGENCY_ADMIN_EVENT_LABELS,
  agencyAdminLink,
} from '@/features/notifications/agencyAdmin';
import { normalizeAdminDeepLink } from '@/features/notifications/adminLinks';
import { adminSignupUpdateStatus } from '@/features/notifications/adminSignup';

const EVENT_LABELS: Record<string, string> = {
  ...AGENCY_ADMIN_EVENT_LABELS,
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
  publisher_application: 'Yayıncı',
  call_pattern_auto_ban: 'Arama banı',
  device_multi_account_auto_ban: 'Cihaz banı',
  info_request_identity_submitted: 'Kimlik bilgisi geldi',
  info_request_bank_submitted: 'Banka bilgisi geldi',
  info_request_crypto_submitted: 'Ödeme adresi geldi',
  info_request_whatsapp_submitted: 'WhatsApp numarası geldi',
};

function dataString(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Bildirimin bağlantısını yönetici alanı için doğrular: yalnızca `/admin` ve
 * uygulama içi destek kutusu `/destek` altındaki hedefler kabul edilir, eski
 * ara yönlendirme adresleri doğrudan hedefe çevrilir. Ana ekranın kendisine
 * (`/admin`) giden bağlantılar görünür bir değişiklik yaratmadığından boş sayılır.
 */
function normalizeAlertLink(link: string | null): string | null {
  if (!link) return null;
  const trimmed = normalizeAdminDeepLink(link);
  if (
    !trimmed.startsWith('/admin') &&
    !trimmed.startsWith('/destek') &&
    !trimmed.startsWith('/fastcoin/')
  ) {
    return null;
  }
  const pathEnd = trimmed.search(/[?#]/);
  const pathname = pathEnd < 0 ? trimmed : trimmed.slice(0, pathEnd);
  if (pathname === '/admin' || pathname === '/admin/') return null;
  return trimmed;
}

/**
 * Bağlantısı taşınmayan veya bozuk gelen bildirimler için olay türüne göre
 * makul hedef ekran. Hiçbiri uymazsa bildirim merkezine gidilir; böylece
 * avatar dokunuşu sessiz kalmaz.
 */
function fallbackAlertLink(alert: AdminAlert): string {
  const userId = alert.userId ? encodeURIComponent(alert.userId) : null;
  switch (alert.event) {
    case 'registered':
      return userId ? `/admin/users/${userId}` : '/admin/users';
    case 'report_created':
      return '/admin/moderation';
    case 'coin_purchase_paid':
      return '/admin/finance-center?section=purchases';
    case 'deleted':
      return '/admin/dashboard';
    case 'kyc_pending':
      return '/admin/kyc';
    case 'withdrawal_requested':
      return '/admin/finance?tab=withdrawals';
    case 'task_submission':
    case 'task_submission_resubmitted':
    case 'task_appeal':
      return '/admin/task-earn';
    case 'publisher_application':
      return '/admin/publishers';
    case 'call_pattern_auto_ban':
      return '/admin/auto-bans?tab=call';
    case 'device_multi_account_auto_ban':
      return '/admin/auto-bans?tab=device';
    case 'official_inbox_message':
    case 'official_inbox_reply':
      return '/destek';
    case 'info_request_crypto_submitted':
    case 'info_request_whatsapp_submitted':
      return '/admin/info-requests?tab=directory';
    case 'info_request_identity_submitted':
    case 'info_request_bank_submitted':
      return '/admin/info-requests';
    case 'application_submitted':
    case 'payout_requested':
    case 'payout_profile_review':
    case 'agency_document_uploaded':
    case 'agency_verification_review':
    case 'agency_verification_completed':
    case 'agency_contact_request':
      return '/admin/agencies';
    default:
      return userId ? `/admin/users/${userId}` : '/notifications';
  }
}

/** Dokunuşta açılacak adres: önce bildirimin bağlantısı, yoksa olay yedeği. */
function alertTarget(alert: AdminAlert): Href {
  return (normalizeAlertLink(alert.deepLink) ?? fallbackAlertLink(alert)) as Href;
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
              item.kind === 'system' &&
              (item.data.source === 'admin_alert' || agencyAdminLink(item.data) !== null)
          )
          .slice(0, 14)
          .map((item) => ({
            id: item.id,
            event:
              dataString(item.data, 'event') ??
              dataString(item.data, 'agency_kind') ??
              'update',
            title: dataString(item.data, 'title'),
            body: dataString(item.data, 'body'),
            deepLink:
              dataString(item.data, 'deep_link') ?? agencyAdminLink(item.data),
            readAt: item.readAt,
            createdAt: item.createdAt,
            userId: item.actor?.id ?? dataString(item.data, 'user_id'),
            avatarUrl: item.actor?.avatarUrl ?? null,
            username: item.actor?.username ?? null,
            updated: adminSignupUpdateStatus(item.data) === 'updated',
            pending: adminSignupUpdateStatus(item.data) === 'pending',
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
    try {
      router.push(alertTarget(alert));
    } catch {
      // Yönlendirme başarısız olursa dokunuş sessiz kalmasın: bildirim merkezi açılır.
      router.push('/notifications' as Href);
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
            const isUpdated = alert.updated === true;
            return (
              <Pressable
                key={alert.id}
                accessibilityRole="button"
                accessibilityLabel={alert.title ?? EVENT_LABELS[alert.event] ?? 'Yönetim bildirimi'}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                onPress={() => open(alert)}
                style={({ pressed }) => [
                  {
                    width: 70,
                    alignItems: 'center',
                    gap: 4,
                    opacity: isUnread || isUpdated ? 1 : 0.55,
                  },
                  pressed ? { opacity: 0.7, transform: [{ scale: 0.94 }] } : null,
                ]}
              >
                <View
                  style={{
                    padding: 2,
                    borderRadius: radius.full,
                    borderWidth: 2,
                    borderColor: isUpdated
                      ? colors.success
                      : isUnread
                        ? colors.accent
                        : 'transparent',
                    backgroundColor: isUpdated ? colors.successSoft : 'transparent',
                  }}
                >
                  <Avatar
                    uri={alert.avatarUrl}
                    name={alert.username ?? alert.title ?? '?'}
                    userId={alert.userId}
                    size={46}
                  />
                </View>
                <AppText
                  variant="small"
                  color={isUpdated ? colors.success : colors.textSecondary}
                  numberOfLines={1}
                  style={{ fontSize: 10, textAlign: 'center', fontWeight: isUpdated ? '700' : '400' }}
                >
                  {isUpdated ? 'Güncellendi' : EVENT_LABELS[alert.event] ?? 'Yönetim'}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
