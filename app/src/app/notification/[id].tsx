import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { gateLink } from '@/features/appUpdate/config';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { FeatureGuard } from '@/features/featureControls';
import {
  listNotifications,
  markNotificationsRead,
} from '@/features/notifications/api';
import {
  recallNotificationEntry,
  rememberNotificationEntry,
} from '@/features/notifications/detailCache';
import { ImageLightbox } from '@/features/notifications/components/ImageLightbox';
import {
  describeNotification,
  NOTIFICATION_BADGES,
  notificationTarget,
  systemActionLink,
  systemExternalLink,
} from '@/features/notifications/describe';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import type { NotificationEntry } from '@/features/notifications/types';
import { actorName, dataString, groupNotifications } from '@/features/notifications/utils';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useI18n } from '@/i18n';

export default function NotificationDetailScreen() {
  return (
    <FeatureGuard feature="tab.notifications">
      <FeatureGuard feature="notifications.detail_screen" fallback="/notifications">
        <NotificationDetailInner />
      </FeatureGuard>
    </FeatureGuard>
  );
}

function NotificationDetailInner() {
  const params = useLocalSearchParams<{ id?: string }>();
  const notificationId = typeof params.id === 'string' && params.id ? params.id : null;
  const router = useRouter();
  const { t, locale, formatNumber, formatDateTime } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const { setUnread } = useNotifications();
  const { startCall } = useCall();
  const [entry, setEntry] = useState<NotificationEntry | null>(() =>
    notificationId ? recallNotificationEntry(notificationId) : null
  );
  const [loading, setLoading] = useState(!entry && Boolean(notificationId));
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [startingCall, setStartingCall] = useState(false);

  // Yönetici hesaplar bildirim kanıtı alabilsin diye bu ekranda kilit yok.
  const isAdminAccount = useAdminAccount(user?.id ?? null);
  useScreenProtection(
    `notification:${notificationId ?? 'unknown'}`,
    Boolean(user) && !authLoading && !isAdminAccount,
    {
      surface: 'notifications',
    }
  );

  // Derin bağlantı ya da soğuk açılışta bellekte kayıt yoksa bildirim listeden bulunur.
  useEffect(() => {
    if (entry || !notificationId || !user) return;
    let active = true;
    listNotifications(null, 100)
      .then(({ items }) => {
        if (!active) return;
        const found =
          groupNotifications(items).find((candidate) =>
            candidate.items.some((item) => item.id === notificationId)
          ) ?? null;
        if (found) rememberNotificationEntry(found);
        setEntry(found);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [entry, notificationId, user]);

  // Detay açıldığında bildirim okundu sayılır; satır rozeti ve sayaç güncellenir.
  useEffect(() => {
    if (!entry) return;
    const unreadIds = entry.items
      .filter((item) => !item.readAt)
      .map((item) => item.id);
    if (unreadIds.length === 0) return;
    void markNotificationsRead(unreadIds)
      .then((remaining) => setUnread(remaining))
      .catch(() => undefined);
  }, [entry, setUnread]);

  const description = useMemo(
    () => (entry ? describeNotification(entry, t, locale, formatNumber) : null),
    [entry, formatNumber, locale, t]
  );

  // Sürüm kapısı: bildirim yeni bir yapıma işaret ediyorsa hedef ekran yerine
  // güncelleme karşılama ekranı açılır. Karar kurulu yapıma ve sunucudan gelen
  // canlı ayara bağlı olduğundan burada memoizasyon tutulmaz.
  const systemLink = entry ? systemActionLink(entry) : null;
  const action: Href | null = entry
    ? systemLink
      ? gateLink(systemLink as Href, entry.data)
      : gateLink(notificationTarget(entry), entry.data)
    : null;
  // Toplu bildirimde https:// bağlantı verildiyse uygulama içi tarayıcıda açılır.
  const externalLink = entry ? systemExternalLink(entry) : null;
  const imageUrl = entry ? entry.previewUrl ?? dataString(entry.data, 'image_url') : null;
  // "Geri döndüm" bildirimi: bildirimi gönderen yayıncıyı doğrudan ara.
  const returnCallTarget =
    entry?.kind === 'call_return'
      ? dataString(entry.data, 'callee_id') ?? entry.actor?.id ?? null
      : null;

  const callReturnCaller = () => {
    if (!returnCallTarget || startingCall) return;
    setStartingCall(true);
    void startCall(returnCallTarget)
      .catch((error) => {
        Alert.alert(t('calls.errorTitle'), t(callErrorMessage(error)));
      })
      .finally(() => setStartingCall(false));
  };

  const badge = entry ? NOTIFICATION_BADGES[entry.kind] ?? NOTIFICATION_BADGES.system : NOTIFICATION_BADGES.system;
  const actor = entry?.actor ?? null;
  const actorDisplay = actor ? actorName(actor, t('common.user')) : null;
  const vipSource = dataString(entry?.data, 'source') === 'vip';
  const heading = description
    ? description.title ?? [actorDisplay, description.rest].filter(Boolean).join(' ').trim()
    : '';
  const detail = description?.detail ?? null;
  const isLoading =
    !entry && Boolean(notificationId) && (authLoading || (Boolean(user) && loading));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={t('notifications.detailTitle')}
          fallbackHref="/notifications"
        />
      </View>

      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : !entry || !description ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xxl,
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="notifications-off-outline" size={30} color={colors.muted} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('notifications.detailMissingTitle')}
          </AppText>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={{ textAlign: 'center', maxWidth: 280 }}
          >
            {t('notifications.detailMissingBody')}
          </AppText>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xxl,
            gap: spacing.lg,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.xl,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              {actor ? (
                <Avatar
                  uri={actor.avatarUrl}
                  name={actorDisplay}
                  userId={actor.id}
                  size={48}
                />
              ) : (
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={badge.icon} size={22} color={colors.accent} />
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                {actorDisplay ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {actorDisplay}
                  </AppText>
                ) : null}
                <AppText variant="small" color={colors.muted}>
                  {Number.isNaN(new Date(entry.createdAt).getTime())
                    ? ''
                    : formatDateTime(entry.createdAt)}
                </AppText>
              </View>
              {vipSource ? <VipBadge size="xs" /> : null}
            </View>

            <View style={{ gap: spacing.sm }}>
              <AppText variant="heading" style={{ fontWeight: '700' }}>
                {heading}
              </AppText>
              {detail ? (
                <AppText variant="body" color={colors.textSecondary}>
                  {detail}
                </AppText>
              ) : null}
            </View>

            {imageUrl ? (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel={heading || t('notifications.title')}
                onPress={() => setLightboxUrl(imageUrl)}
                style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.85 : 1 })}
              >
                <Image
                  source={{ uri: imageUrl }}
                  style={{
                    width: 112,
                    height: 140,
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceStrong,
                  }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={120}
                />
                <View
                  style={{
                    position: 'absolute',
                    bottom: 6,
                    end: 6,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="expand-outline" size={13} color="#FFFFFF" />
                </View>
              </Pressable>
            ) : null}
          </View>

          {returnCallTarget ? (
            <Button
              label={t('calls.returnCard.actionCall')}
              onPress={callReturnCaller}
              loading={startingCall}
            />
          ) : null}
          {action ? (
            <Button
              label={t('notifications.detailOpen')}
              variant={returnCallTarget ? 'secondary' : 'primary'}
              onPress={() => router.push(action)}
            />
          ) : externalLink ? (
            <Button
              label={t('notifications.detailOpen')}
              variant={returnCallTarget ? 'secondary' : 'primary'}
              onPress={() => void WebBrowser.openBrowserAsync(externalLink)}
            />
          ) : null}
        </ScrollView>
      )}

      <ImageLightbox uri={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </SafeAreaView>
  );
}
