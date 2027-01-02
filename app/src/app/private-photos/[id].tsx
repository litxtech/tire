import { FeatureGuard } from '@/features/featureControls';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Notice } from '@/components/ui/Notice';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { trackAction } from '@/features/activity/tracker';
import { fetchCoinWallet } from '@/features/coins/api';
import { publishCoinWallet } from '@/features/coins/walletStore';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import {
  fetchPrivatePhoto,
  purchasePrivatePhoto,
  reportPrivatePhoto,
  toPrivatePhotoError,
  withdrawPrivatePhoto,
} from '@/features/privatePhotos/api';
import { REPORT_REASON_KEYS } from '@/features/safety/api';
import {
  PRIVATE_BADGE_GRADIENT,
  PRIVATE_GOLD_INK,
  PRIVATE_GOLD_PILL,
  PRIVATE_GRADIENT,
  PRIVATE_INK,
  PRIVATE_INK_SOFT,
  PRIVATE_PINK,
  PRIVATE_PINK_BORDER,
  PRIVATE_PINK_SOFT,
} from '@/features/privatePhotos/tokens';
import type { PrivatePhoto } from '@/features/privatePhotos/types';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useTheme } from '@/features/theme/ThemeProvider';
import { formatDate } from '@/features/profile/utils';
import type { ReportReason } from '@/features/profile/types';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

function timeAgo(
  iso: string,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string
): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const diffSeconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (diffSeconds < 60) return t('privatePhotos.time.justNow');
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return t('privatePhotos.time.minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('privatePhotos.time.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  return t('privatePhotos.time.daysAgo', { count: days });
}

function newIdempotencyKey(photoId: string): string {
  return `pp-${photoId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function PrivatePhotoDetailScreen() {
  return (
    <FeatureGuard feature="profile.private_photos" fallback="/profile">
    <FeatureGuard feature="private_photos.detail" fallback="/profile">
      <PrivatePhotoDetailScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function PrivatePhotoDetailScreenInner() {
  const { t, locale, formatNumber } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const { id, report } = useLocalSearchParams<{ id: string; report?: string }>();
  const photoId = typeof id === 'string' ? id : '';

  const [photo, setPhoto] = useState<PrivatePhoto | null>(null);

  // Özel fotoğraf ekranlarında ekran görüntüsü ve ekran kaydı engellenir.
  useScreenProtection(`private-photo-detail:${photoId || 'unknown'}`, Boolean(photoId), {
    surface: 'private_photo_detail',
    entityType: 'private_photo',
    entityId: photoId || null,
    targetUserId: photo?.sellerId ?? photo?.seller.id ?? null,
    targetUsername: photo?.seller.username ?? null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reportOpen, setReportOpen] = useState(report === '1');
  const [reportReason, setReportReason] = useState<ReportReason | null>(null);
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!photoId) {
        setError('privatePhotos.errors.notFound');
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const next = await fetchPrivatePhoto(photoId);
        setPhoto(next);
        setError(null);
      } catch (caught) {
        if (!silent) setPhoto(null);
        setError(
          caught instanceof DataError ? caught.messageKey : toPrivatePhotoError(caught).messageKey
        );
      } finally {
        setLoading(false);
      }
    },
    [photoId]
  );

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  async function refreshWallet() {
    try {
      const wallet = await fetchCoinWallet();
      publishCoinWallet(wallet);
    } catch {
      // Cüzdan bir sonraki odaklanmada zaten tazelenir.
    }
  }

  async function doPurchase() {
    if (!photo || purchasing) return;
    setPurchasing(true);
    setError(null);
    try {
      const receipt = await purchasePrivatePhoto(photo.id, newIdempotencyKey(photo.id));
      setPhoto((current) =>
        current
          ? {
              ...current,
              ...(receipt.photo ?? {}),
              status: 'sold',
              purchasedByMe: true,
              pricePaid: receipt.priceCoins,
              purchasedAt: receipt.purchasedAt,
            }
          : current
      );
      void refreshWallet();
      markFeedDirty();
      Alert.alert(
        t('privatePhotos.purchase.successTitle'),
        t('privatePhotos.purchase.successBody', { price: formatNumber(receipt.priceCoins) }),
        [
          { text: t('common.close'), style: 'cancel' },
          {
            text: t('privatePhotos.purchase.openCollection'),
            onPress: () => router.replace(`/private-photos/collection/${photo.id}`),
          },
        ]
      );
    } catch (caught) {
      const mapped =
        caught instanceof DataError ? caught : toPrivatePhotoError(caught, 'privatePhotos.errors.purchase');
      if (mapped.messageKey === 'privatePhotos.errors.insufficientBalance') {
        Alert.alert(t('privatePhotos.errors.insufficientTitle'), t('privatePhotos.errors.insufficientBody'), [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('privatePhotos.purchase.buyCoins'),
            onPress: () => {
              trackAction('topup_cta_tapped', {
                surface: 'private_photos',
                need: photo.priceCoins,
              });
              router.push({
                pathname: '/wallet',
                params: { tab: 'packages', need: String(photo.priceCoins) },
              });
            },
          },
        ]);
      } else if (mapped.messageKey === 'privatePhotos.errors.alreadySold') {
        Alert.alert(t('privatePhotos.errors.alreadySoldTitle'), t('privatePhotos.errors.alreadySoldBody'));
        void load(true);
      } else {
        setError(mapped.messageKey);
      }
    } finally {
      setPurchasing(false);
    }
  }

  function confirmPurchase() {
    if (!photo) return;
    Alert.alert(
      t('privatePhotos.purchase.confirmTitle'),
      t('privatePhotos.purchase.confirmBody', { price: formatNumber(photo.priceCoins) }),
      [
        { text: t('privatePhotos.purchase.cancel'), style: 'cancel' },
        {
          text: t('privatePhotos.purchase.confirm'),
          onPress: () => void doPurchase(),
        },
      ]
    );
  }

  function confirmWithdraw() {
    if (!photo) return;
    Alert.alert(t('privatePhotos.withdraw.confirmTitle'), t('privatePhotos.withdraw.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('privatePhotos.withdraw.confirm'),
        style: 'destructive',
        onPress: () => {
          setWithdrawing(true);
          setError(null);
          void withdrawPrivatePhoto(photo.id)
            .then(() => {
              setPhoto((current) => (current ? { ...current, status: 'withdrawn' } : current));
              markFeedDirty();
              void refreshWallet();
            })
            .catch((caught) => {
              setError(
                caught instanceof DataError
                  ? caught.messageKey
                  : toPrivatePhotoError(caught, 'privatePhotos.errors.withdraw').messageKey
              );
              void load(true);
            })
            .finally(() => setWithdrawing(false));
        },
      },
    ]);
  }

  async function submitReport() {
    if (!photo || reporting) return;
    if (!reportReason) {
      setError('validation.required');
      return;
    }
    setReporting(true);
    try {
      await reportPrivatePhoto(photo.id, reportReason, reportDetails);
      setReportDone(true);
    } catch (caught) {
      setReportOpen(false);
      setError(
        caught instanceof DataError
          ? caught.messageKey
          : toPrivatePhotoError(caught, 'privatePhotos.errors.report').messageKey
      );
    } finally {
      setReporting(false);
    }
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  if (loading && !photo) {
    return (
      <View style={{ flex: 1, backgroundColor: '#150812', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  if (!photo) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
        <View style={{ padding: spacing.xl, flex: 1 }}>
          <TopBar onBack={goBack} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
            <Ionicons name="lock-closed-outline" size={36} color={colors.muted} />
            <AppText variant="caption" color={colors.textSecondary}>
              {error ? t(error) : t('privatePhotos.errors.notFound')}
            </AppText>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const unavailable =
    photo.status === 'removed' ||
    (!photo.isOwner &&
      !photo.purchasedByMe &&
      photo.status !== 'active');

  const isOwnedAccess = photo.purchasedByMe && photo.status === 'sold';

  return (
    <View style={{ flex: 1, backgroundColor: '#150812' }}>
      {photo.previewUrl ? (
        <Image
          source={{ uri: photo.previewUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={30}
          transition={200}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#3A1528' }]} />
      )}
      <LinearGradient
        colors={['rgba(12,4,10,0.62)', 'rgba(20,6,16,0.48)', 'rgba(12,4,10,0.82)']}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,22,133,0.10)' }]} pointerEvents="none" />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <TopBar onBack={goBack} onMore={() => setReportOpen(true)} />

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.hero}>
            <View style={styles.lockCircle}>
              <Ionicons name="lock-closed" size={34} color="#FFFFFF" />
            </View>
            <AppText style={styles.heroTitle}>{t('privatePhotos.card.title')}</AppText>
            {unavailable ? (
              <AppText style={styles.heroSubtitle}>
                {t('privatePhotos.detail.unavailable')}
              </AppText>
            ) : (
              <AppText style={styles.heroSubtitle}>
                {t('privatePhotos.detail.lockedLine1')}
                {'\n'}
                {t('privatePhotos.detail.lockedLine2')}
              </AppText>
            )}
            <LinearGradient
              colors={PRIVATE_BADGE_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroBadge}
            >
              <MaterialCommunityIcons name="crown" size={14} color="#FFFFFF" />
              <AppText style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>
                {t('privatePhotos.badge.exclusive')}
              </AppText>
            </LinearGradient>
            {photo.caption ? (
              <AppText style={styles.heroCaption} numberOfLines={3}>
                “{photo.caption}”
              </AppText>
            ) : null}
          </View>

          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sellerRow}>
              <View style={styles.sellerAvatarRing}>
                <Avatar
                  uri={photo.seller.avatarUrl}
                  name={photo.seller.username}
                  size={46}
                  userId={photo.seller.id}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <AppText style={{ fontSize: 16, fontWeight: '800', color: PRIVATE_INK }} numberOfLines={1}>
                    @{photo.seller.username}
                  </AppText>
                  {photo.seller.verified ? (
                    <VerifiedBadge
                      size={15}
                      gender={photo.seller.gender ?? photo.seller.identityGender}
                    />
                  ) : null}
                </View>
                <AppText style={{ fontSize: 12, color: PRIVATE_INK_SOFT, fontWeight: '500' }}>
                  {timeAgo(photo.createdAt, t)}
                </AppText>
              </View>
              <View style={styles.sheetPricePill}>
                <LinearGradient
                  colors={PRIVATE_GOLD_PILL}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <Ionicons name="logo-bitcoin" size={14} color={PRIVATE_GOLD_INK} />
                <AppText style={{ fontSize: 16, fontWeight: '800', color: PRIVATE_GOLD_INK }}>
                  {formatNumber(photo.priceCoins)}
                </AppText>
              </View>
            </View>

            {error ? (
              <View style={{ marginTop: spacing.md }}>
                <Notice tone="error" message={t(error)} />
              </View>
            ) : null}

            {photo.myReport && !photo.isOwner ? (
              <View style={{ marginTop: spacing.md }}>
                <Notice tone="info" message={t('privatePhotos.report.alreadyReported')} />
              </View>
            ) : null}

            {photo.isOwner ? (
              <OwnerActions
                photo={photo}
                withdrawing={withdrawing}
                onWithdraw={confirmWithdraw}
                onSales={() => router.push('/private-photos/sales')}
              />
            ) : isOwnedAccess ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(`/private-photos/collection/${photo.id}`)}
                  style={({ pressed }) => ({ marginTop: spacing.lg, opacity: pressed ? 0.9 : 1 })}
                >
                  <LinearGradient
                    colors={PRIVATE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cta}
                  >
                    <Ionicons name="images" size={18} color="#FFFFFF" />
                    <AppText style={styles.ctaText}>{t('privatePhotos.purchase.openCollection')}</AppText>
                  </LinearGradient>
                </Pressable>
                {photo.purchasedAt ? (
                  <AppText
                    style={{
                      marginTop: spacing.md,
                      textAlign: 'center',
                      fontSize: 12,
                      color: PRIVATE_INK_SOFT,
                      fontWeight: '600',
                    }}
                  >
                    {t('privatePhotos.detail.purchasedAt', {
                      date: formatDate(photo.purchasedAt, locale),
                    })}
                  </AppText>
                ) : null}
              </>
            ) : unavailable ? (
              <View style={{ marginTop: spacing.lg }}>
                <Notice tone="info" message={t('privatePhotos.detail.unavailable')} />
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={purchasing}
                onPress={confirmPurchase}
                style={({ pressed }) => ({
                  marginTop: spacing.lg,
                  opacity: purchasing ? 0.75 : pressed ? 0.9 : 1,
                })}
              >
                <LinearGradient
                  colors={PRIVATE_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.cta}
                >
                  {purchasing ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Ionicons name="logo-bitcoin" size={19} color="#FFE08A" />
                  )}
                  <AppText style={styles.ctaText}>
                    {t('privatePhotos.purchase.cta', { price: formatNumber(photo.priceCoins) })}
                  </AppText>
                </LinearGradient>
              </Pressable>
            )}

            <View style={styles.infoRow}>
              <InfoTile icon="crown" text={t('privatePhotos.detail.info1')} />
              <View style={styles.infoDivider} />
              <InfoTile
                icon="download"
                material
                text={t('privatePhotos.detail.info2')}
              />
              <View style={styles.infoDivider} />
              <InfoTile icon="coins" material text={t('privatePhotos.detail.info3')} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>

      <Modal
        visible={reportOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReportOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setReportOpen(false)} />
          <View style={[styles.modalSheet, { backgroundColor: colors.background }]}>
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: dark ? colors.borderStrong : '#E8D6DF' },
              ]}
            />
            {reportDone ? (
              <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
                <View
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 29,
                    backgroundColor: colors.successSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="checkmark" size={30} color={colors.success} />
                </View>
                <AppText variant="heading" color={colors.text} style={{ textAlign: 'center' }}>
                  {t('privatePhotos.report.thanksTitle')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  {t('privatePhotos.report.thanksBody')}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setReportOpen(false);
                    setReportDone(false);
                    setReportReason(null);
                    setReportDetails('');
                  }}
                  style={styles.modalButton}
                >
                  <AppText style={{ color: '#FFFFFF', fontWeight: '800' }}>
                    {t('common.close')}
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <>
                <AppText variant="heading" color={colors.text}>
                  {t('privatePhotos.report.title')}
                </AppText>
                <ScrollView style={{ maxHeight: 300, marginTop: spacing.md }} showsVerticalScrollIndicator={false}>
                  {REPORT_REASON_KEYS.map((item) => {
                    const selected = reportReason === item.value;
                    return (
                      <Pressable
                        key={item.value}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => setReportReason(item.value)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.sm,
                          paddingVertical: 11,
                          paddingHorizontal: spacing.md,
                          borderRadius: radius.md,
                          marginBottom: 6,
                          backgroundColor: selected
                            ? dark
                              ? 'rgba(255,22,133,0.22)'
                              : PRIVATE_PINK_SOFT
                            : colors.surface,
                          borderWidth: 1,
                          borderColor: selected ? PRIVATE_PINK : dark ? colors.border : 'transparent',
                        }}
                      >
                        <Ionicons
                          name={selected ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={selected ? PRIVATE_PINK : colors.muted}
                        />
                        <AppText
                          style={{
                            fontSize: 14,
                            fontWeight: selected ? '700' : '500',
                            color: selected && !dark ? PRIVATE_INK : colors.text,
                          }}
                        >
                          {t(item.labelKey)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {photo.myReport?.status === 'open' ? (
                  <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.sm }}>
                    {t('privatePhotos.report.alreadyReported')}
                  </AppText>
                ) : null}
                <TextInput
                  placeholder={t('privatePhotos.report.detailsPlaceholder')}
                  placeholderTextColor={colors.muted}
                  value={reportDetails}
                  onChangeText={setReportDetails}
                  maxLength={1000}
                  multiline
                  style={{
                    marginTop: spacing.sm,
                    minHeight: 70,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    padding: spacing.md,
                    color: colors.text,
                    textAlignVertical: 'top',
                  }}
                />
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setReportOpen(false)}
                    style={[
                      styles.modalButton,
                      {
                        backgroundColor: colors.surfaceStrong,
                        borderWidth: 1,
                        borderColor: dark ? colors.borderStrong : colors.border,
                      },
                    ]}
                  >
                    <AppText color={colors.text} style={{ fontWeight: '700' }}>
                      {t('common.cancel')}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={reporting || !reportReason}
                    onPress={() => void submitReport()}
                    style={[
                      styles.modalButton,
                      {
                        flex: 1,
                        backgroundColor:
                          reporting || !reportReason
                            ? colors.surfaceStrong
                            : PRIVATE_PINK,
                        borderWidth: 1,
                        borderColor:
                          reporting || !reportReason
                            ? dark
                              ? colors.borderStrong
                              : colors.border
                            : PRIVATE_PINK,
                      },
                    ]}
                  >
                    <AppText
                      color={reporting || !reportReason ? colors.muted : '#FFFFFF'}
                      style={{ fontWeight: '800' }}
                    >
                      {reporting ? t('privatePhotos.report.sending') : t('privatePhotos.report.submit')}
                    </AppText>
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setReportOpen(false);
                    router.push(`/report/${photo.sellerId}`);
                  }}
                  style={{ paddingVertical: spacing.md, alignItems: 'center' }}
                >
                  <AppText
                    variant="caption"
                    color={dark ? '#FF8CC1' : PRIVATE_INK_SOFT}
                    style={{ fontWeight: '700' }}
                  >
                    {t('privatePhotos.report.reportUser')}
                  </AppText>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function TopBar({
  onBack,
  onMore,
}: {
  onBack: () => void;
  onMore?: () => void;
}) {
  const { t, isRTL } = useI18n();
  return (
    <View style={styles.topBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={8}
        onPress={onBack}
        style={styles.topBarCircle}
      >
        <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={21} color="#FFFFFF" />
      </Pressable>
      <View style={{ flex: 1 }} />
      {onMore ? (
        <View style={styles.topBarPill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('privatePhotos.actions.more')}
            hitSlop={8}
            onPress={onMore}
            style={styles.topBarAction}
          >
            <Ionicons name="ellipsis-horizontal" size={19} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function OwnerActions({
  photo,
  withdrawing,
  onWithdraw,
  onSales,
}: {
  photo: PrivatePhoto;
  withdrawing: boolean;
  onWithdraw: () => void;
  onSales: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const sellerShare = Math.floor((photo.priceCoins * 60) / 100);
  const commissionShare = photo.priceCoins - sellerShare;
  const statusKey: TranslationKey =
    photo.status === 'active'
      ? 'privatePhotos.status.active'
      : photo.status === 'sold'
        ? 'privatePhotos.status.sold'
        : photo.status === 'withdrawn'
          ? 'privatePhotos.status.withdrawn'
          : 'privatePhotos.status.removed';

  return (
    <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: PRIVATE_PINK_SOFT,
          borderWidth: 1,
          borderColor: PRIVATE_PINK_BORDER,
        }}
      >
        <Ionicons name="eye-outline" size={16} color={PRIVATE_PINK} />
        <AppText style={{ flex: 1, fontSize: 13, fontWeight: '700', color: PRIVATE_INK_SOFT }}>
          {t('privatePhotos.owner.banner', {
            status: t(statusKey),
            price: formatNumber(photo.priceCoins),
          })}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View
          style={{
            flex: 1,
            padding: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: PRIVATE_PINK_SOFT,
            borderWidth: 1,
            borderColor: PRIVATE_PINK_BORDER,
            gap: 2,
          }}
        >
          <AppText style={{ fontSize: 11.5, fontWeight: '700', color: PRIVATE_INK_SOFT }} numberOfLines={1}>
            {t('privatePhotos.sales.summarySeller')}
          </AppText>
          <AppText style={{ fontSize: 15, fontWeight: '800', color: PRIVATE_INK }} numberOfLines={1}>
            {t('privatePhotos.coins', { count: formatNumber(sellerShare) })}
          </AppText>
        </View>
        <View
          style={{
            flex: 1,
            padding: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: PRIVATE_PINK_SOFT,
            borderWidth: 1,
            borderColor: PRIVATE_PINK_BORDER,
            gap: 2,
          }}
        >
          <AppText style={{ fontSize: 11.5, fontWeight: '700', color: PRIVATE_INK_SOFT }} numberOfLines={1}>
            {t('privatePhotos.sales.summaryCommission')}
          </AppText>
          <AppText style={{ fontSize: 15, fontWeight: '800', color: PRIVATE_PINK }} numberOfLines={1}>
            {t('privatePhotos.coins', { count: formatNumber(commissionShare) })}
          </AppText>
        </View>
      </View>
      {photo.status === 'active' ? (
        <Pressable
          accessibilityRole="button"
          disabled={withdrawing}
          onPress={onWithdraw}
          style={({ pressed }) => [
            styles.secondaryAction,
            { opacity: withdrawing ? 0.6 : pressed ? 0.85 : 1 },
          ]}
        >
          {withdrawing ? (
            <ActivityIndicator size="small" color={colors.danger} />
          ) : (
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
          )}
          <AppText style={{ fontSize: 14, fontWeight: '700', color: colors.danger }}>
            {t('privatePhotos.withdraw.action')}
          </AppText>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={onSales}
        style={({ pressed }) => ({
          marginTop: 2,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <LinearGradient
          colors={PRIVATE_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.cta}
        >
          <Ionicons name="stats-chart" size={17} color="#FFFFFF" />
          <AppText style={styles.ctaText}>{t('privatePhotos.owner.openSales')}</AppText>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

function InfoTile({
  icon,
  text,
  material,
}: {
  icon: string;
  text: string;
  material?: boolean;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 6 }}>
      {material ? (
        <MaterialCommunityIcons
          name={icon as React.ComponentProps<typeof MaterialCommunityIcons>['name']}
          size={19}
          color={PRIVATE_PINK}
        />
      ) : (
        <Ionicons
          name={icon as React.ComponentProps<typeof Ionicons>['name']}
          size={19}
          color={PRIVATE_PINK}
        />
      )}
      <AppText
        style={{
          fontSize: 10.5,
          lineHeight: 14,
          fontWeight: '700',
          color: PRIVATE_INK_SOFT,
          textAlign: 'center',
        }}
      >
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: 10,
  },
  topBarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,8,12,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  topBarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15,8,12,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  topBarAction: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: 10,
    flex: 1,
  },
  lockCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 1 },
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 30,
    borderRadius: 999,
    shadowColor: PRIVATE_PINK,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  heroCaption: {
    marginTop: 4,
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12.5,
    fontStyle: 'italic',
    textAlign: 'center',
    lineHeight: 18,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E8D6DF',
    marginBottom: spacing.md,
  },
  sellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sellerAvatarRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: PRIVATE_PINK_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sheetPricePill: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
    overflow: 'hidden',
    shadowColor: '#FFB300',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cta: {
    height: 54,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: PRIVATE_PINK,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  secondaryAction: {
    height: 46,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(217,45,32,0.25)',
  },
  infoRow: {
    marginTop: spacing.lg,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 16,
    backgroundColor: '#FFF7FB',
    borderWidth: 1,
    borderColor: PRIVATE_PINK_BORDER,
    paddingVertical: spacing.md,
    paddingHorizontal: 4,
  },
  infoDivider: {
    width: 1,
    backgroundColor: PRIVATE_PINK_BORDER,
    marginVertical: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,6,10,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  modalButton: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIVATE_PINK,
  },
});
