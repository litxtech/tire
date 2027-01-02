import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import {
  fetchMySales,
  toPrivatePhotoError,
  withdrawPrivatePhoto,
} from '@/features/privatePhotos/api';
import type {
  PrivatePhotoSaleItem,
  PrivatePhotoSalesSummary,
} from '@/features/privatePhotos/types';
import {
  PRIVATE_GOLD_INK,
  PRIVATE_GOLD_PILL,
  PRIVATE_GRADIENT,
  PRIVATE_INK,
  PRIVATE_INK_SOFT,
  PRIVATE_PINK,
  PRIVATE_PINK_BORDER,
  PRIVATE_PINK_SOFT,
} from '@/features/privatePhotos/tokens';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useTheme } from '@/features/theme/ThemeProvider';
import { formatDate } from '@/features/profile/utils';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type Segment = 'active' | 'sold' | 'other';

const EMPTY_SUMMARY: PrivatePhotoSalesSummary = {
  activeCount: 0,
  soldCount: 0,
  withdrawnCount: 0,
  removedCount: 0,
  totalGrossCoins: 0,
  totalSellerCoins: 0,
  totalCommissionCoins: 0,
  pendingCoins: 0,
  availableCoins: 0,
};

export default function PrivateSalesScreen() {
  return (
    <FeatureGuard feature="private_photos.sales">
      <PrivateSalesScreenInner />
    </FeatureGuard>
  );
}

function PrivateSalesScreenInner() {
  const { t, locale, formatNumber, isRTL } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const { segment: segmentParam } = useLocalSearchParams<{ segment?: string }>();
  const [items, setItems] = useState<PrivatePhotoSaleItem[]>([]);
  const [summary, setSummary] = useState<PrivatePhotoSalesSummary>(EMPTY_SUMMARY);
  // Profil karosu "Gizli Albüm" olarak satıştan çekilen/kaldırılan kayıtlara getirir.
  const [segment, setSegment] = useState<Segment>(
    segmentParam === 'sold' || segmentParam === 'other' ? segmentParam : 'active'
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);

  // Satıcının kendi özel fotoğrafları listelenirken ekran görüntüsü/kayıt engellenir.
  useScreenProtection('private-photo-sales', true, {
    surface: 'private_photo_collection',
  });

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      const next = await fetchMySales();
      setItems(next.items);
      setSummary(next.summary);
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof DataError ? caught.messageKey : toPrivatePhotoError(caught).messageKey
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  function confirmWithdraw(item: PrivatePhotoSaleItem) {
    Alert.alert(t('privatePhotos.withdraw.confirmTitle'), t('privatePhotos.withdraw.confirmBody'), [
      { text: t('privatePhotos.purchase.cancel'), style: 'cancel' },
      {
        text: t('privatePhotos.withdraw.confirm'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setWithdrawingId(item.id);
            setError(null);
            try {
              await withdrawPrivatePhoto(item.id);
              markFeedDirty();
              await load(false);
            } catch (caught) {
              setError(
                caught instanceof DataError
                  ? caught.messageKey
                  : toPrivatePhotoError(caught, 'privatePhotos.errors.withdraw').messageKey
              );
            } finally {
              setWithdrawingId(null);
            }
          })();
        },
      },
    ]);
  }

  const visible = items.filter((item) => {
    if (segment === 'active') return item.status === 'active';
    if (segment === 'sold') return item.status === 'sold';
    return item.status !== 'active' && item.status !== 'sold';
  });

  const cardBg = dark ? colors.surface : '#FFFFFF';
  const cardBorder = dark ? colors.border : PRIVATE_PINK_BORDER;
  const ink = dark ? colors.text : PRIVATE_INK;
  const inkSoft = dark ? colors.textSecondary : PRIVATE_INK_SOFT;
  const soft = dark ? 'rgba(255,22,133,0.16)' : PRIVATE_PINK_SOFT;
  const softBorder = dark ? 'rgba(255,22,133,0.32)' : PRIVATE_PINK_BORDER;
  const pinkInk = dark ? '#FF6CA8' : PRIVATE_PINK;
  const successTone = dark ? colors.success : '#12A150';

  const tabs: { key: Segment; label: string; count: number; icon: 'radio-button-on' | 'checkmark-done' | 'archive-outline' }[] = [
    { key: 'active', label: t('privatePhotos.sales.tabActive'), count: summary.activeCount, icon: 'radio-button-on' },
    { key: 'sold', label: t('privatePhotos.sales.tabSold'), count: summary.soldCount, icon: 'checkmark-done' },
    {
      key: 'other',
      label: t('privatePhotos.sales.tabOther'),
      count: summary.withdrawnCount,
      icon: 'archive-outline',
    },
  ];

  function statusKey(status: PrivatePhotoSaleItem['status']): TranslationKey {
    if (status === 'active') return 'privatePhotos.status.active';
    if (status === 'sold') return 'privatePhotos.status.sold';
    if (status === 'withdrawn') return 'privatePhotos.status.withdrawn';
    return 'privatePhotos.status.removed';
  }

  return (
    <Screen padded={false} edges={['top']}>
      <View style={{ paddingHorizontal: spacing.xl }}>
        <BackHeader
          title={t('privatePhotos.sales.title')}
          fallbackHref="/(tabs)/profile"
          right={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('privatePhotos.sell.short')}
              onPress={() => router.push('/private-photos/new')}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 12,
                height: 34,
                borderRadius: 999,
                backgroundColor: soft,
                borderWidth: 1,
                borderColor: softBorder,
              }}
            >
              <Ionicons name="add" size={15} color={pinkInk} />
              <AppText style={{ fontSize: 12, fontWeight: '800', color: pinkInk }}>
                {t('privatePhotos.sell.short')}
              </AppText>
            </Pressable>
          }
        />
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: spacing.xl,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
            <View
              style={{
                borderRadius: radius.xl,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: softBorder,
              }}
            >
              <LinearGradient
                colors={dark ? ['#3A1024', '#240A16'] : ['#FFF0F7', '#FFE3F0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ padding: spacing.lg, gap: spacing.md }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: PRIVATE_PINK,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MaterialCommunityIcons name="hand-coin" size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText style={{ fontSize: 12.5, fontWeight: '700', color: inkSoft }}>
                      {t('privatePhotos.sales.totalEarningsLabel')}
                    </AppText>
                    <AppText style={{ fontSize: 22, fontWeight: '800', color: ink }}>
                      {t('privatePhotos.coins', { count: formatNumber(summary.totalSellerCoins) })}
                    </AppText>
                  </View>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      height: 26,
                      borderRadius: 999,
                      backgroundColor: dark ? 'rgba(255,255,255,0.1)' : '#FFFFFF',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText style={{ fontSize: 11.5, fontWeight: '800', color: pinkInk }}>
                      {`%60 · %40`}
                    </AppText>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <SummaryTile
                    label={t('privatePhotos.sales.summaryActive')}
                    value={formatNumber(summary.activeCount)}
                    tone={pinkInk}
                    labelColor={inkSoft}
                    backgroundColor={dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)'}
                  />
                  <SummaryTile
                    label={t('privatePhotos.sales.summarySold')}
                    value={formatNumber(summary.soldCount)}
                    tone={successTone}
                    labelColor={inkSoft}
                    backgroundColor={dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)'}
                  />
                </View>

                <View
                  style={{
                    borderRadius: radius.lg,
                    backgroundColor: dark ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.75)',
                    padding: spacing.md,
                    gap: 7,
                  }}
                >
                  <SummaryRow
                    label={t('privatePhotos.sales.summaryGross')}
                    value={formatNumber(summary.totalGrossCoins)}
                    labelColor={inkSoft}
                    valueColor={ink}
                  />
                  <SummaryRow
                    label={t('privatePhotos.sales.summarySeller')}
                    value={formatNumber(summary.totalSellerCoins)}
                    labelColor={inkSoft}
                    valueColor={successTone}
                  />
                  <SummaryRow
                    label={t('privatePhotos.sales.summaryCommission')}
                    value={formatNumber(summary.totalCommissionCoins)}
                    labelColor={inkSoft}
                    valueColor={pinkInk}
                  />
                  <View style={{ height: 1, backgroundColor: dark ? colors.border : PRIVATE_PINK_BORDER }} />
                  <SummaryRow
                    label={t('privatePhotos.sales.summaryAvailable')}
                    value={formatNumber(summary.availableCoins)}
                    labelColor={inkSoft}
                    valueColor={ink}
                  />
                  <SummaryRow
                    label={t('privatePhotos.sales.summaryPending')}
                    value={formatNumber(summary.pendingCoins)}
                    labelColor={inkSoft}
                    valueColor={ink}
                  />
                </View>

                <AppText variant="small" color={inkSoft}>
                  {t('privatePhotos.sales.commissionNote')}
                </AppText>
              </LinearGradient>
            </View>

            {error ? <Notice tone="error" message={t(error)} /> : null}

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {tabs.map((tab) => {
                const active = segment === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityRole="button"
                    onPress={() => setSegment(tab.key)}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 40,
                      borderRadius: 999,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      backgroundColor: active ? PRIVATE_PINK : dark ? colors.surface : '#FFFFFF',
                      borderWidth: 1,
                      borderColor: active ? PRIVATE_PINK : cardBorder,
                      opacity: pressed ? 0.85 : 1,
                    })}
                  >
                    <Ionicons name={tab.icon} size={13} color={active ? '#FFFFFF' : inkSoft} />
                    <AppText
                      style={{ fontSize: 12.5, fontWeight: '800', color: active ? '#FFFFFF' : ink }}
                      numberOfLines={1}
                    >
                      {tab.label}
                    </AppText>
                    <View
                      style={{
                        minWidth: 18,
                        height: 18,
                        paddingHorizontal: 5,
                        borderRadius: 9,
                        backgroundColor: active ? PRIVATE_PINK : dark ? 'rgba(255,22,133,0.24)' : PRIVATE_PINK_SOFT,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText
                        style={{
                          fontSize: 10.5,
                          fontWeight: '800',
                          color: active ? '#FFFFFF' : pinkInk,
                        }}
                      >
                        {formatNumber(tab.count)}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={{ paddingVertical: 56, alignItems: 'center' }}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : (
            <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: 48 }}>
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                  backgroundColor: soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={segment === 'sold' ? 'checkmark-done-outline' : 'lock-closed-outline'}
                  size={28}
                  color={pinkInk}
                />
              </View>
              <AppText variant="heading" style={{ textAlign: 'center', fontSize: 16 }}>
                {segment === 'active'
                  ? t('privatePhotos.sales.emptyActiveTitle')
                  : segment === 'sold'
                    ? t('privatePhotos.sales.emptySoldTitle')
                    : t('privatePhotos.sales.emptyOtherTitle')}
              </AppText>
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ textAlign: 'center', maxWidth: 280 }}
              >
                {segment === 'active'
                  ? t('privatePhotos.sales.emptyActiveBody')
                  : segment === 'sold'
                    ? t('privatePhotos.sales.emptySoldBody')
                    : t('privatePhotos.sales.emptyOtherBody')}
              </AppText>
              {segment === 'active' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/private-photos/new')}
                  style={({ pressed }) => ({ marginTop: spacing.sm, opacity: pressed ? 0.88 : 1 })}
                >
                  <LinearGradient
                    colors={PRIVATE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      height: 42,
                      paddingHorizontal: 20,
                      borderRadius: 999,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="add" size={16} color="#FFFFFF" />
                    <AppText style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>
                      {t('privatePhotos.sales.cta')}
                    </AppText>
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          const busy = withdrawingId === item.id;
          const sellerShare = Math.floor((item.priceCoins * 60) / 100);
          const platformShare = item.priceCoins - sellerShare;
          return (
            <View
              style={{
                flexDirection: 'row',
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: cardBg,
                borderWidth: 1,
                borderColor: cardBorder,
              }}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/private-photos/${item.id}`)}
                style={{
                  width: 64,
                  height: 80,
                  borderRadius: radius.md,
                  overflow: 'hidden',
                  backgroundColor: '#2A0F1E',
                }}
              >
                {item.previewUrl ? (
                  <Image
                    source={{ uri: item.previewUrl }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    blurRadius={12}
                  />
                ) : null}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,6,14,0.45)' }]} />
                <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons
                    name={item.status === 'sold' ? 'checkmark-circle' : 'lock-closed'}
                    size={20}
                    color="#FFFFFF"
                  />
                </View>
              </Pressable>

              <View style={{ flex: 1, gap: 5 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <AppText style={{ flex: 1, fontSize: 14, fontWeight: '800', color: ink }} numberOfLines={1}>
                    {item.caption?.trim() ? item.caption : t('privatePhotos.card.title')}
                  </AppText>
                  <View
                    style={{
                      height: 22,
                      paddingHorizontal: 8,
                      borderRadius: 999,
                      backgroundColor:
                        item.status === 'active'
                          ? soft
                          : item.status === 'sold'
                            ? dark
                              ? 'rgba(46,204,113,0.16)'
                              : 'rgba(18,161,80,0.12)'
                            : colors.surfaceStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText
                      style={{
                        fontSize: 10.5,
                        fontWeight: '800',
                        color:
                          item.status === 'active'
                            ? pinkInk
                            : item.status === 'sold'
                              ? successTone
                              : inkSoft,
                      }}
                    >
                      {t(statusKey(item.status))}
                    </AppText>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <AppText style={{ fontSize: 11.5, color: inkSoft }}>
                    {t('privatePhotos.sales.publishedOn', {
                      date: formatDate(item.createdAt, locale),
                    })}
                  </AppText>
                </View>

                {item.status === 'sold' ? (
                  <>
                    {item.buyer ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="person-outline" size={11} color={inkSoft} />
                        <AppText style={{ fontSize: 11.5, fontWeight: '600', color: inkSoft }} numberOfLines={1}>
                          {t('privatePhotos.sales.buyerLabel', { username: item.buyer.username })}
                        </AppText>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <View
                        style={{
                          height: 24,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          paddingHorizontal: 8,
                          borderRadius: 999,
                          overflow: 'hidden',
                        }}
                      >
                        <LinearGradient
                          colors={PRIVATE_GOLD_PILL}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={StyleSheet.absoluteFill}
                          pointerEvents="none"
                        />
                        <Ionicons name="logo-bitcoin" size={10} color={PRIVATE_GOLD_INK} />
                        <AppText style={{ fontSize: 11.5, fontWeight: '800', color: PRIVATE_GOLD_INK }}>
                          {formatNumber(item.priceCoins)}
                        </AppText>
                      </View>
                      <AppText style={{ fontSize: 11, fontWeight: '700', color: successTone }}>
                        {t('privatePhotos.sales.sellerEarned', { count: formatNumber(item.sellerCoins ?? 0) })}
                      </AppText>
                      <AppText style={{ fontSize: 11, fontWeight: '700', color: pinkInk }}>
                        {t('privatePhotos.sales.commissionEarned', { count: formatNumber(item.commissionCoins ?? 0) })}
                      </AppText>
                    </View>
                    {item.soldAt ? (
                      <AppText style={{ fontSize: 10.5, color: colors.muted }}>
                        {t('privatePhotos.sales.soldOn', { date: formatDate(item.soldAt, locale) })}
                      </AppText>
                    ) : null}
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <View
                      style={{
                        height: 24,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        paddingHorizontal: 8,
                        borderRadius: 999,
                        overflow: 'hidden',
                      }}
                    >
                      <LinearGradient
                        colors={PRIVATE_GOLD_PILL}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                      />
                      <Ionicons name="logo-bitcoin" size={10} color={PRIVATE_GOLD_INK} />
                      <AppText style={{ fontSize: 11.5, fontWeight: '800', color: PRIVATE_GOLD_INK }}>
                        {formatNumber(item.priceCoins)}
                      </AppText>
                    </View>
                    <View style={{ flex: 1, minWidth: 130, gap: 1 }}>
                      <AppText style={{ fontSize: 11, fontWeight: '700', color: successTone }}>
                        {t('privatePhotos.sales.youEarnShort', {
                          count: formatNumber(sellerShare),
                        })}
                      </AppText>
                      <AppText style={{ fontSize: 11, fontWeight: '600', color: pinkInk }}>
                        {t('privatePhotos.sales.commissionEarned', {
                          count: formatNumber(platformShare),
                        })}
                      </AppText>
                    </View>
                  </View>
                )}

                {item.status === 'active' ? (
                  <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 2 }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push(`/private-photos/${item.id}`)}
                      style={({ pressed }) => ({
                        height: 32,
                        paddingHorizontal: 12,
                        borderRadius: 999,
                        backgroundColor: soft,
                        borderWidth: 1,
                        borderColor: softBorder,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.8 : 1,
                      })}
                    >
                      <AppText style={{ fontSize: 11.5, fontWeight: '800', color: pinkInk }}>
                        {t('privatePhotos.sales.viewListing')}
                      </AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => confirmWithdraw(item)}
                      style={({ pressed }) => ({
                        height: 32,
                        paddingHorizontal: 12,
                        borderRadius: 999,
                        backgroundColor: 'rgba(229,37,53,0.1)',
                        borderWidth: 1,
                        borderColor: 'rgba(229,37,53,0.3)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: busy ? 0.6 : pressed ? 0.8 : 1,
                      })}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.danger} />
                      ) : (
                        <AppText style={{ fontSize: 11.5, fontWeight: '800', color: colors.danger }}>
                          {t('privatePhotos.withdraw.action')}
                        </AppText>
                      )}
                    </Pressable>
                  </View>
                ) : item.status === 'sold' ? (
                  <View style={{ marginTop: 2, flexDirection: 'row' }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push(`/private-photos/${item.id}`)}
                      style={({ pressed }) => ({
                        height: 30,
                        paddingHorizontal: 12,
                        borderRadius: 999,
                        backgroundColor: soft,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.8 : 1,
                      })}
                    >
                      <AppText style={{ fontSize: 11.5, fontWeight: '800', color: pinkInk }}>
                        {t('privatePhotos.sales.viewListing')}
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          items.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/private-photos/new')}
              style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1, marginTop: spacing.xs })}
            >
              <LinearGradient
                colors={PRIVATE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  height: 50,
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <MaterialCommunityIcons name="crown" size={17} color="#FFFFFF" />
                <AppText style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' }}>
                  {t('privatePhotos.sales.cta')}
                </AppText>
                <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color="rgba(255,255,255,0.9)" />
              </LinearGradient>
            </Pressable>
          ) : undefined
        }
      />
    </Screen>
  );
}

function SummaryTile({
  label,
  value,
  tone,
  labelColor,
  backgroundColor,
}: {
  label: string;
  value: string;
  tone: string;
  labelColor: string;
  backgroundColor: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        borderRadius: radius.lg,
        backgroundColor,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        gap: 1,
      }}
    >
      <AppText style={{ fontSize: 11.5, fontWeight: '700', color: labelColor }} numberOfLines={1}>
        {label}
      </AppText>
      <AppText style={{ fontSize: 18, fontWeight: '800', color: tone }}>{value}</AppText>
    </View>
  );
}

function SummaryRow({
  label,
  value,
  labelColor,
  valueColor,
}: {
  label: string;
  value: string;
  labelColor: string;
  valueColor: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText style={{ fontSize: 12.5, fontWeight: '600', color: labelColor, flex: 1 }} numberOfLines={1}>
        {label}
      </AppText>
      <AppText style={{ fontSize: 13.5, fontWeight: '800', color: valueColor }}>{value}</AppText>
    </View>
  );
}
