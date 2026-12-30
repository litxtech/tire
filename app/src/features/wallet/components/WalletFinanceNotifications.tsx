import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { FinanceNotification } from '@/features/earnings/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { formatDateTimeValue } from '@/i18n/formatting';
import { FINANCE_NOTIFY_KEYS } from '../ui';
import { walletVisuals } from '../walletVisuals';
import { WalletPill } from './WalletUi';

/** Cüzdan ana sayfasındaki kompakt finans bildirimleri bloğu. */
export function WalletFinanceNotifications({
  notifications,
  unread,
  markingRead,
  onMarkRead,
  onOpenDocumentNotification,
}: {
  notifications: FinanceNotification[];
  unread: number;
  markingRead: boolean;
  onMarkRead: () => void;
  onOpenDocumentNotification: (notification: FinanceNotification) => void;
}) {
  const { t, locale, isRTL } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const rows = notifications.slice(0, 3);
  if (rows.length === 0) return null;

  return (
    <View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          marginBottom: spacing.sm,
        }}
      >
        <Ionicons name="notifications-outline" size={16} color={v.inkSecondary} />
        <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
          {t('earnings.notifications.title')}
        </AppText>
        {unread > 0 ? (
          <WalletPill label={t('earnings.notifications.unread', { count: unread })} />
        ) : null}
        {unread > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={onMarkRead}
            disabled={markingRead}
            hitSlop={8}
          >
            <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
              {t('earnings.notifications.markRead')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: v.border,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.xs,
        }}
      >
        {rows.map((notification, index) => {
          const notificationDocumentId =
            notification.payload && typeof notification.payload.document_id === 'string'
              ? notification.payload.document_id
              : null;
          // Belge bildirimleri ve ödeme gönderildi bildirimi (belge ekliyse)
          // cüzdanın Belgeler sekmesindeki ilgili belgeyi açar.
          const openable =
            notification.kind === 'wallet_document' ||
            (notification.kind === 'withdrawal_completed' &&
              Boolean(notificationDocumentId));
          const documentTitle =
            openable &&
            notification.payload &&
            typeof notification.payload.title === 'string' &&
            notification.payload.title.trim()
              ? notification.payload.title.trim()
              : null;
          const rowStyle = {
            flexDirection: 'row' as const,
            alignItems: 'flex-start' as const,
            gap: spacing.sm,
            paddingVertical: spacing.sm,
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: v.border,
          };
          const rowBody = (
            <>
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  marginTop: 6,
                  backgroundColor: notification.readAt ? v.border : SIGO_BRAND.primary,
                }}
              />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="caption" color={v.ink}>
                  {FINANCE_NOTIFY_KEYS[notification.kind]
                    ? t(FINANCE_NOTIFY_KEYS[notification.kind])
                    : notification.kind}
                </AppText>
                {documentTitle ? (
                  <AppText variant="small" color={v.inkSecondary} numberOfLines={1}>
                    {documentTitle}
                  </AppText>
                ) : null}
                <AppText variant="small" color={v.muted}>
                  {formatDateTimeValue(notification.createdAt, locale)}
                </AppText>
              </View>
              {openable ? (
                <Ionicons
                  name={isRTL ? 'chevron-back' : 'chevron-forward'}
                  size={14}
                  color={v.muted}
                  style={{ marginTop: 2 }}
                />
              ) : null}
            </>
          );
          return openable ? (
            <Pressable
              key={notification.id}
              accessibilityRole="button"
              accessibilityLabel={t('wallet.documents.openNotification')}
              onPress={() => onOpenDocumentNotification(notification)}
              style={({ pressed }) => [rowStyle, pressed ? { opacity: 0.7 } : null]}
            >
              {rowBody}
            </Pressable>
          ) : (
            <View key={notification.id} style={rowStyle}>
              {rowBody}
            </View>
          );
        })}
      </View>
    </View>
  );
}
