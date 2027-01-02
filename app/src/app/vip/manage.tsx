import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { VipBadge } from '@/components/ui/VipBadge';
import { VipMemberChip } from '@/components/ui/VipMemberChip';
import { radius, spacing } from '@/constants/theme';
import { refreshVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import {
  VIP_BACKGROUND_GRADIENT,
  VIP_COLORS,
  VIP_GOLD_GRADIENT,
  VIP_HEADER_GLOW,
} from '@/features/vip/vipTheme';
import type { VipStatus } from '@/features/vip/types';
import { formatCurrencyMinor } from '@/i18n/formatting';
import { useI18n, type TranslationKey } from '@/i18n';

const STATUS_KEYS: Record<VipStatus, TranslationKey> = {
  none: 'vip.status.none',
  trialing: 'vip.status.trialing',
  active: 'vip.status.active',
  grace_period: 'vip.status.grace_period',
  billing_retry: 'vip.status.billing_retry',
  cancelled: 'vip.status.cancelled',
  expired: 'vip.status.expired',
  refunded: 'vip.status.refunded',
  revoked: 'vip.status.revoked',
};

const EVENT_KEYS: Record<string, TranslationKey> = {
  started: 'vip.event.started',
  renewed: 'vip.event.renewed',
  payment_failed: 'vip.event.payment_failed',
  expiring: 'vip.event.expiring',
  expired: 'vip.event.expired',
  reactivated: 'vip.event.reactivated',
  cancelled: 'vip.event.cancelled',
  refunded: 'vip.event.refunded',
  revoked: 'vip.event.revoked',
  replaced: 'vip.event.replaced',
};

const ENTITLEMENT_KEYS: Record<string, TranslationKey> = {
  vip_badge: 'vip.benefit.badge',
  vip_frames: 'vip.benefit.frames',
  vip_filters: 'vip.benefit.filters',
  vip_visibility: 'vip.benefit.visibility',
  vip_themes: 'vip.benefit.themes',
  vip_support_priority: 'vip.benefit.support',
};

function statusTone(status: VipStatus): string {
  switch (status) {
    case 'active':
    case 'trialing':
      return VIP_COLORS.success;
    case 'grace_period':
    case 'billing_retry':
      return VIP_COLORS.warning;
    case 'cancelled':
      return VIP_COLORS.gold;
    case 'refunded':
    case 'revoked':
      return VIP_COLORS.danger;
    default:
      return VIP_COLORS.textMuted;
  }
}

function storeSubscriptionsUrl(): string {
  return Platform.OS === 'android'
    ? 'https://play.google.com/store/account/subscriptions'
    : 'https://apps.apple.com/account/subscriptions';
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
      <AppText variant="caption" color={VIP_COLORS.textMuted}>
        {label}
      </AppText>
      <AppText variant="caption" color={color ?? VIP_COLORS.text} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </AppText>
    </View>
  );
}

export default function VipManageScreen() {
  return (
    <FeatureGuard feature="vip.manage">
      <VipManageScreenInner />
    </FeatureGuard>
  );
}

function VipManageScreenInner() {
  const router = useRouter();
  const { t, locale, isRTL, formatLongDate, formatDateTime } = useI18n();
  const { snapshot, loading, error } = useVipStatusState();

  useFocusEffect(
    useCallback(() => {
      void refreshVipStatus();
    }, [])
  );

  const subscription = snapshot?.subscription ?? null;
  const status = snapshot?.status ?? 'none';
  const active = Boolean(snapshot?.isVip);
  const graceUntil = snapshot?.graceUntil ?? subscription?.graceUntil ?? null;
  const entitlements = snapshot?.entitlements ?? [];
  const history = snapshot?.history ?? [];

  const priceLabel = useMemo(() => {
    if (!subscription?.priceMinor || !subscription.currency) return null;
    return formatCurrencyMinor(subscription.priceMinor, subscription.currency, locale);
  }, [subscription?.priceMinor, subscription?.currency, locale]);

  const platformLabel = subscription
    ? t(
        subscription.platform === 'apple'
          ? 'vip.platform.apple'
          : subscription.platform === 'google'
            ? 'vip.platform.google'
            : 'vip.platform.web'
      )
    : null;

  const openStore = () => {
    void Linking.openURL(storeSubscriptionsUrl()).catch(() => undefined);
  };

  return (
    <LinearGradient colors={[...VIP_BACKGROUND_GRADIENT]} style={{ flex: 1 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: -160, left: -80, right: -80, height: 400 }}>
        <LinearGradient
          colors={[...VIP_HEADER_GLOW]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{ flex: 1 }}
        />
      </View>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.sm,
            gap: spacing.md,
            direction: isRTL ? 'rtl' : 'ltr',
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={10}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/vip'))}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: VIP_COLORS.surface,
              borderWidth: 1,
              borderColor: VIP_COLORS.borderSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={VIP_COLORS.text} />
          </Pressable>
          <AppText variant="title" color={VIP_COLORS.text} style={{ flex: 1 }}>
            {t('vip.manage.title')}
          </AppText>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void refreshVipStatus()}>
            <Ionicons name="refresh-outline" size={20} color={VIP_COLORS.gold} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.xxl,
            gap: spacing.lg,
            direction: isRTL ? 'rtl' : 'ltr',
          }}
        >
          {loading && !snapshot ? (
            <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
              <ActivityIndicator color={VIP_COLORS.gold} />
            </View>
          ) : null}

          {error && !snapshot ? (
            <View
              style={{
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: 'rgba(248,113,113,0.35)',
                backgroundColor: 'rgba(248,113,113,0.10)',
                padding: spacing.md,
              }}
            >
              <AppText variant="caption" color={VIP_COLORS.danger}>
                {t('vip.error.load')}
              </AppText>
            </View>
          ) : null}

          {snapshot && !subscription ? (
            <View
              style={{
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: VIP_COLORS.borderSoft,
                backgroundColor: VIP_COLORS.surface,
                padding: spacing.lg,
                gap: spacing.sm,
                alignItems: 'center',
              }}
            >
              <MaterialCommunityIcons name="crown-outline" size={36} color={VIP_COLORS.gold} />
              <AppText variant="heading" color={VIP_COLORS.text} style={{ textAlign: 'center' }}>
                {t('vip.manage.none')}
              </AppText>
              <AppText variant="caption" color={VIP_COLORS.textMuted} style={{ textAlign: 'center' }}>
                {t('vip.manage.noneBody')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace('/vip')}
                style={{ marginTop: spacing.sm, width: '100%' }}
              >
                <LinearGradient
                  colors={[...VIP_GOLD_GRADIENT]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }}
                >
                  <AppText style={{ fontWeight: '800', color: VIP_COLORS.goldInk }}>{t('vip.manage.seePlans')}</AppText>
                </LinearGradient>
              </Pressable>
            </View>
          ) : null}

          {subscription ? (
            <>
              <View
                style={{
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: active ? VIP_COLORS.border : VIP_COLORS.borderSoft,
                  backgroundColor: active ? 'rgba(245,196,81,0.08)' : VIP_COLORS.surface,
                  padding: spacing.lg,
                  gap: spacing.sm,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <VipBadge size="md" />
                  <View style={{ flex: 1 }} />
                  <View
                    style={{
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 3,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: statusTone(status),
                      backgroundColor: VIP_COLORS.surfaceStrong,
                    }}
                  >
                    <AppText variant="small" color={statusTone(status)}>
                      {t(STATUS_KEYS[status])}
                    </AppText>
                  </View>
                </View>
                <AppText variant="title" color={VIP_COLORS.text}>
                  {subscription.productName}
                </AppText>
                {active && snapshot?.memberLevel ? (
                  <VipMemberChip level={snapshot.memberLevel} months={snapshot.memberMonths} />
                ) : null}
                <Row
                  label={t('vip.manage.currentPlan')}
                  value={`${platformLabel ?? ''} · ${
                    subscription.billingPeriod === 'year' ? t('vip.yearly') : t('vip.monthly')
                  }`}
                />
                {priceLabel ? <Row label={t('vip.manage.paymentMethod')} value={priceLabel} /> : null}
                <Row label={t('vip.manage.startedOn')} value={formatLongDate(subscription.startedAt)} />
                <Row
                  label={t('vip.manage.expiresOn')}
                  value={formatLongDate(subscription.expiresAt)}
                  color={active ? VIP_COLORS.text : VIP_COLORS.warning}
                />
                {status === 'grace_period' && graceUntil ? (
                  <Row
                    label={t('vip.manage.graceUntil')}
                    value={formatDateTime(graceUntil)}
                    color={VIP_COLORS.warning}
                  />
                ) : null}
                <Row
                  label={t('vip.manage.autoRenew')}
                  value={subscription.autoRenew ? t('vip.manage.autoRenewOn') : t('vip.manage.autoRenewOff')}
                  color={subscription.autoRenew ? VIP_COLORS.success : VIP_COLORS.textMuted}
                />
                {subscription.cancelledAt ? (
                  <Row
                    label={t('vip.manage.cancelledAt')}
                    value={formatDateTime(subscription.cancelledAt)}
                    color={VIP_COLORS.textMuted}
                  />
                ) : null}
              </View>

              {status === 'grace_period' ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: 'rgba(251,191,36,0.40)',
                    backgroundColor: 'rgba(251,191,36,0.10)',
                    padding: spacing.md,
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: spacing.sm,
                  }}
                >
                  <Ionicons name="alert-circle-outline" size={18} color={VIP_COLORS.warning} />
                  <AppText variant="caption" color={VIP_COLORS.warning} style={{ flex: 1 }}>
                    {t('vip.manage.graceNote')}
                  </AppText>
                </View>
              ) : null}

              {active && entitlements.length > 0 ? (
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="heading" color={VIP_COLORS.text}>
                    {t('vip.manage.entitlements')}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    {entitlements.map((code) => (
                      <View
                        key={code}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: 6,
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: VIP_COLORS.borderSoft,
                          backgroundColor: VIP_COLORS.surface,
                        }}
                      >
                        <Ionicons name="checkmark-circle" size={14} color={VIP_COLORS.success} />
                        <AppText variant="small" color={VIP_COLORS.textSecondary}>
                          {ENTITLEMENT_KEYS[code] ? t(ENTITLEMENT_KEYS[code]) : code}
                        </AppText>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}

          {subscription ? (
            <View
              style={{
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: VIP_COLORS.borderSoft,
                backgroundColor: VIP_COLORS.surface,
                padding: spacing.md,
                gap: spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons name="card-outline" size={18} color={VIP_COLORS.gold} />
                <AppText variant="caption" color={VIP_COLORS.text} style={{ fontWeight: '700', flex: 1 }}>
                  {t('vip.manage.paymentMethod')}
                </AppText>
                <AppText variant="small" color={VIP_COLORS.textSecondary}>
                  {t('vip.manage.paymentMethodValue')}
                </AppText>
              </View>
              <AppText variant="small" color={VIP_COLORS.textMuted}>
                {t('vip.manage.paymentMethodDesc')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={openStore}
                style={{
                  height: 42,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: VIP_COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: spacing.xs,
                }}
              >
                <Ionicons name="open-outline" size={15} color={VIP_COLORS.gold} />
                <AppText variant="caption" color={VIP_COLORS.gold}>
                  {t('vip.manage.openStore')}
                </AppText>
              </Pressable>
            </View>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            <AppText variant="heading" color={VIP_COLORS.text}>
              {t('vip.manage.history')}
            </AppText>
            {history.length === 0 ? (
              <AppText variant="caption" color={VIP_COLORS.textMuted}>
                {t('vip.manage.historyEmpty')}
              </AppText>
            ) : (
              <View
                style={{
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: VIP_COLORS.borderSoft,
                  backgroundColor: VIP_COLORS.surface,
                  overflow: 'hidden',
                }}
              >
                {history.map((event, index) => (
                  <View
                    key={`${event.eventType}-${event.createdAt}-${index}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: VIP_COLORS.borderSoft,
                    }}
                  >
                    <Ionicons name="time-outline" size={15} color={VIP_COLORS.textMuted} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" color={VIP_COLORS.text}>
                        {EVENT_KEYS[event.eventType] ? t(EVENT_KEYS[event.eventType]) : t('vip.event.unknown')}
                      </AppText>
                      <AppText variant="small" color={VIP_COLORS.textMuted}>
                        {formatDateTime(event.createdAt)}
                        {event.productCode ? ` · ${event.productCode}` : ''}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          <AppText variant="small" color={VIP_COLORS.textMuted} style={{ textAlign: 'center' }}>
            {t('vip.manage.footer')}
          </AppText>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}
