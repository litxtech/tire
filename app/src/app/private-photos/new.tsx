import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useContentConsent } from '@/features/legal/useContentConsent';
import { createPrivatePhoto, toPrivatePhotoError } from '@/features/privatePhotos/api';
import { uploadPrivatePhoto, pickPrivatePhoto, type PickedPrivatePhoto } from '@/features/privatePhotos/media';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import {
  PRIVATE_BADGE_GRADIENT,
  PRIVATE_GRADIENT,
  PRIVATE_INK,
  PRIVATE_PINK,
  PRIVATE_PINK_BORDER,
  PRIVATE_PINK_SOFT,
} from '@/features/privatePhotos/tokens';
import { useTheme } from '@/features/theme/ThemeProvider';
import { markFeedDirty } from '@/features/feed/refreshFlag';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const MIN_PRICE = 10;
const MAX_PRICE = 1_000_000;
const MAX_CAPTION = 500;

export default function NewPrivatePhotoScreen() {
  return (
    <FeatureGuard feature="private_photos.new">
      <NewPrivatePhotoScreenInner />
    </FeatureGuard>
  );
}

function NewPrivatePhotoScreenInner() {
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const soft = dark ? 'rgba(255,22,133,0.16)' : PRIVATE_PINK_SOFT;
  const softBorder = dark ? 'rgba(255,22,133,0.32)' : PRIVATE_PINK_BORDER;
  const pinkInk = dark ? '#FF6CA8' : PRIVATE_PINK;
  const softInk = dark ? '#FFD1E4' : '#7D4159';
  const mediaInk = dark ? colors.text : PRIVATE_INK;
  const [picked, setPicked] = useState<PickedPrivatePhoto | null>(null);
  const [caption, setCaption] = useState('');
  const [priceText, setPriceText] = useState('');
  const [accepted, setAccepted] = useState(false);
  const consent = useContentConsent(user?.id ?? null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState<'pick' | 'upload' | null>(null);
  const [progress, setProgress] = useState(0);

  const price = Number(priceText.replace(/[^\d]/g, ''));
  const validPrice = Number.isFinite(price) && price >= MIN_PRICE && price <= MAX_PRICE;
  const sellerShare = validPrice ? Math.floor((price * 60) / 100) : 0;
  const commission = validPrice ? price - sellerShare : 0;

  // Seçilen özel fotoğraf önizlemesi ekranda açıkken yakalama engellenir.
  useScreenProtection('private-photo-new', Boolean(picked), {
    surface: 'private_photo_detail',
  });

  async function choose(source: 'library' | 'camera') {
    setError(null);
    setBusy('pick');
    try {
      const result = await pickPrivatePhoto(source);
      if (result) setPicked(result);
    } catch (caught) {
      setError(caught instanceof DataError ? caught.messageKey : 'feed.errors.permission');
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    setError(null);
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!picked) {
      setError('privatePhotos.errors.mediaRequired');
      return;
    }
    if (caption.trim().length > MAX_CAPTION) {
      setError('privatePhotos.errors.captionTooLong');
      return;
    }
    if (!validPrice) {
      setError('privatePhotos.errors.invalidPrice');
      return;
    }
    if (!accepted) {
      setError('privatePhotos.errors.termsRequired');
      return;
    }
    if (!consent.accepted) {
      setError('legal.contentConsentError');
      return;
    }
    setBusy('upload');
    setProgress(0);
    try {
      try {
        await consent.save();
      } catch {
        setError('legal.contentConsentSaveError');
        setBusy(null);
        return;
      }
      const uploaded = await uploadPrivatePhoto(user.id, picked, (ratio) => setProgress(ratio)).promise;
      await createPrivatePhoto({
        caption: caption.trim() || null,
        priceCoins: price,
        previewUrl: uploaded.previewUrl,
        originalKey: uploaded.originalKey,
      });
      markFeedDirty();
      router.replace('/private-photos/sales');
    } catch (caught) {
      setError(
        caught instanceof DataError
          ? caught.messageKey
          : toPrivatePhotoError(caught, 'privatePhotos.errors.publish').messageKey
      );
    } finally {
      setBusy(null);
    }
  }

  const uploadPercent = Math.min(100, Math.round(progress * 100));

  return (
    <Screen scroll>
      <BackHeader title={t('privatePhotos.sell.title')} fallbackHref="/private-photos/sales" />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: soft,
          borderWidth: 1,
          borderColor: softBorder,
          marginBottom: spacing.lg,
        }}
      >
        <MaterialCommunityIcons name="shield-lock-outline" size={20} color={pinkInk} />
        <AppText variant="small" color={softInk} style={{ flex: 1 }}>
          {t('privatePhotos.sell.privacyHint')}
        </AppText>
      </View>

      {error ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('privatePhotos.sell.pick')}
        onPress={() => void choose('library')}
        disabled={busy !== null}
        style={({ pressed }) => ({
          borderRadius: radius.xl,
          overflow: 'hidden',
          borderWidth: picked ? 0 : 1.5,
          borderStyle: picked ? 'solid' : 'dashed',
          borderColor: colors.borderStrong,
          backgroundColor: picked ? '#1B0A14' : colors.surface,
          height: 320,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        {picked ? (
          <>
            <Image source={{ uri: picked.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,6,14,0.52)' }]} />
            <View style={styles.previewCenter}>
              <View style={styles.lockCircle}>
                <Ionicons name="lock-closed" size={26} color="#FFFFFF" />
              </View>
              <AppText style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>
                {t('privatePhotos.card.title')}
              </AppText>
              <LinearGradient
                colors={PRIVATE_BADGE_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 24, borderRadius: 999 }}
              >
                <MaterialCommunityIcons name="crown" size={12} color="#FFFFFF" />
                <AppText style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' }}>
                  {t('privatePhotos.badge.exclusive')}
                </AppText>
              </LinearGradient>
              <AppText style={{ color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '600', textAlign: 'center', paddingHorizontal: spacing.lg }}>
                {t('privatePhotos.sell.previewHint')}
              </AppText>
            </View>
            <View style={styles.changePill}>
              <Ionicons name="camera-outline" size={13} color="#FFFFFF" />
              <AppText style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                {t('privatePhotos.sell.change')}
              </AppText>
            </View>
          </>
        ) : (
          <View style={styles.previewCenter}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="images-outline" size={28} color={PRIVATE_PINK} />
            </View>
            <AppText variant="heading" style={{ fontSize: 15, textAlign: 'center' }}>
              {t('privatePhotos.sell.pick')}
            </AppText>
            <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}>
              {t('privatePhotos.sell.pickHint')}
            </AppText>
          </View>
        )}
      </Pressable>

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityRole="button"
            disabled={busy !== null}
            onPress={() => void choose('library')}
            style={({ pressed }) => [
              styles.mediaButton,
              { backgroundColor: soft, borderColor: softBorder },
              pressed ? { opacity: 0.8 } : null,
            ]}
          >
            {busy === 'pick' ? (
              <ActivityIndicator size="small" color={pinkInk} />
            ) : (
              <Ionicons name="images-outline" size={17} color={pinkInk} />
            )}
            <AppText style={{ fontSize: 13, fontWeight: '700', color: mediaInk }}>
              {t('privatePhotos.sell.gallery')}
            </AppText>
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityRole="button"
            disabled={busy !== null}
            onPress={() => void choose('camera')}
            style={({ pressed }) => [
              styles.mediaButton,
              { backgroundColor: soft, borderColor: softBorder },
              pressed ? { opacity: 0.8 } : null,
            ]}
          >
            <Ionicons name="camera-outline" size={17} color={pinkInk} />
            <AppText style={{ fontSize: 13, fontWeight: '700', color: mediaInk }}>
              {t('privatePhotos.sell.camera')}
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={{ marginTop: spacing.xl, gap: spacing.lg }}>
        <Input
          label={t('privatePhotos.sell.captionLabel')}
          placeholder={t('privatePhotos.sell.captionPlaceholder')}
          value={caption}
          onChangeText={(value) => setCaption(value.slice(0, MAX_CAPTION))}
          maxLength={MAX_CAPTION}
          multiline
          style={{ height: 92, paddingTop: spacing.md, textAlignVertical: 'top' }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
          <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
            {t('privatePhotos.sell.captionHint')}
          </AppText>
        </View>

        <View>
          <Input
            label={t('privatePhotos.sell.priceLabel')}
            placeholder="250"
            value={priceText}
            onChangeText={(value) => setPriceText(value.replace(/[^\d]/g, '').slice(0, 7))}
            keyboardType="number-pad"
            style={{ fontWeight: '800', fontSize: 18 }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm }}>
            {[250, 400, 500, 1000].map((quick) => {
              const active = price === quick;
              return (
                <Pressable
                  key={quick}
                  accessibilityRole="button"
                  onPress={() => setPriceText(String(quick))}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 12,
                    height: 30,
                    borderRadius: 999,
                    backgroundColor: active ? PRIVATE_PINK : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? PRIVATE_PINK : colors.borderStrong,
                  }}
                >
                  <Ionicons name="logo-bitcoin" size={11} color={active ? '#FFFFFF' : colors.coin} />
                  <AppText style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : colors.text }}>
                    {quick}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: dark ? colors.borderStrong : colors.border,
            backgroundColor: colors.surface,
            padding: spacing.md,
            gap: spacing.sm,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="crown" size={14} color={pinkInk} />
            <AppText style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
              {t('privatePhotos.sell.breakdownTitle')}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('privatePhotos.sell.buyerPays')}
            </AppText>
            <AppText style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
              {validPrice ? t('privatePhotos.coins', { count: formatNumber(price) }) : '—'}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('privatePhotos.sell.youEarn')}
            </AppText>
            <AppText style={{ fontSize: 14, fontWeight: '800', color: colors.success }}>
              {validPrice ? t('privatePhotos.coins', { count: formatNumber(sellerShare) }) : '—'}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('privatePhotos.sell.sigoShare')}
            </AppText>
            <AppText style={{ fontSize: 14, fontWeight: '800', color: pinkInk }}>
              {validPrice ? t('privatePhotos.coins', { count: formatNumber(commission) }) : '—'}
            </AppText>
          </View>
          <AppText variant="small" color={colors.muted}>
            {t('privatePhotos.sell.range', { min: formatNumber(MIN_PRICE), max: formatNumber(MAX_PRICE) })}
          </AppText>
        </View>

        <Checkbox
          checked={accepted}
          onToggle={() => setAccepted((value) => !value)}
          label={
            <View style={{ gap: 2 }}>
              <AppText variant="caption" color={colors.text} style={{ fontWeight: '600' }}>
                {t('privatePhotos.sell.termsTitle')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('privatePhotos.sell.termsBody')}
              </AppText>
            </View>
          }
        />

        {/* Rıza beyanı hesap başına bir kez; sunucuda kayıtlıysa sorulmaz. */}
        {consent.needsPrompt ? (
          <>
            <Checkbox
              checked={consent.accepted}
              disabled={busy !== null}
              onToggle={consent.toggle}
              label={
                <View style={{ gap: 2 }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('legal.contentConsentLabel')}
                  </AppText>
                </View>
              }
            />
            <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/legal/image-consent' as never)}>
              <AppText variant="caption" color={PRIVATE_PINK} style={{ fontWeight: '600', textDecorationLine: 'underline' }}>
                {t('legal.imageConsentTitle')}
              </AppText>
            </Pressable>
          </>
        ) : null}

        {busy === 'upload' ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('privatePhotos.sell.uploading')}
              </AppText>
              <AppText variant="caption" color={PRIVATE_PINK} style={{ fontWeight: '800' }}>
                {uploadPercent}%
              </AppText>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
              <View style={{ width: `${uploadPercent}%`, height: '100%', borderRadius: 3, backgroundColor: PRIVATE_PINK }} />
            </View>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={busy !== null}
          onPress={() => void publish()}
          style={({ pressed }) => ({
            marginTop: spacing.xs,
            opacity: busy !== null ? 0.7 : pressed ? 0.9 : 1,
          })}
        >
          <LinearGradient
            colors={PRIVATE_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{
              height: 54,
              borderRadius: radius.full,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              shadowColor: PRIVATE_PINK,
              shadowOpacity: 0.32,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: 4,
            }}
          >
            {busy === 'upload' ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Ionicons name="rocket-outline" size={19} color="#FFFFFF" />
            )}
            <AppText style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
              {busy === 'upload' ? t('privatePhotos.sell.uploading') : t('privatePhotos.sell.submit')}
            </AppText>
          </LinearGradient>
        </Pressable>

        <View
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: softBorder,
            backgroundColor: soft,
            padding: spacing.md,
            gap: 6,
          }}
        >
          {[
            'privatePhotos.sell.info1',
            'privatePhotos.sell.info2',
            'privatePhotos.sell.info3',
          ].map((key) => (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <Ionicons name="checkmark-circle" size={15} color={pinkInk} style={{ marginTop: 1 }} />
              <AppText variant="small" color={softInk} style={{ flex: 1 }}>
                {t(key as TranslationKey)}
              </AppText>
            </View>
          ))}
        </View>
      </View>
      <View style={{ height: spacing.xl }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  previewCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  lockCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  changePill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  mediaButton: {
    height: 44,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PRIVATE_PINK_SOFT,
    borderWidth: 1,
    borderColor: PRIVATE_PINK_BORDER,
  },
});
