import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import {
  installedVersion,
  storeName,
  storeUrl,
  updateNote,
  useUpdateGateConfig,
  usesExternalAndroidDownload,
} from './config';

/**
 * Eski yapımdaki kullanıcı için modern karşılama ekranı.
 *
 * Aynı görünüm iki yerden açılır:
 *  - `/update-required` (bildirim `data.min_version` istiyor ya da yönetici
 *    güncelleme ekranını doğrudan açtı)
 *  - `+not-found` (kullanıcının yapımla olmayan bir derin bağlantısı
 *    çözülemedi; expo-router'un kuru "Unmatched Route" sayfası yerine bu çıkar)
 *
 * Metin hesap diline göre çözülür; yönetici panelindeki canlı not varsa yerleşik
 * karşılama mesajının yerine geçer. CTA düğmesi işletim sistemine göre Google
 * Play veya App Store bağlantısını açar, geri düğmesi her zaman çalışır.
 */
export function UpdateGateView({
  from,
  reason,
  title,
  onLater,
}: {
  from?: string | null;
  /** launch: uygulama soğuk açılışta eski sürüm olduğu için tam ekran gösterir. */
  reason: 'version' | 'route' | 'launch';
  /** Üst başlık; +not-found kendi başlığını verebilir. */
  title?: string;
  /** Açılış katmanında "Şimdi değil" navigasyon yerine katmanı kapatır. */
  onLater?: () => void;
}) {
  const router = useRouter();
  const { t, language, isRTL } = useI18n();
  const config = useUpdateGateConfig();
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const version = installedVersion();
  const note = updateNote(config, language);
  const required = config.minSupportedVersion;
  const icon =
    Platform.OS === 'android'
      ? usesExternalAndroidDownload()
        ? 'download-outline'
        : 'logo-google'
      : 'logo-apple';

  const openStore = () => {
    setFailed(false);
    Linking.openURL(storeUrl()).catch(() => setFailed(true));
  };

  const copyAddress = async () => {
    try {
      await Clipboard.setStringAsync(storeUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFailed(true);
    }
  };

  const leave = () => {
    if (onLater) {
      onLater();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const launch = reason === 'launch';
  const heading = launch ? t('update.launchHeading') : t('update.heading');
  const body = launch
    ? t('update.launchBody')
    : reason === 'route'
      ? t('update.routeBody')
      : t('update.body');
  const hint = launch ? t('update.launchHint') : t('update.storeHint');

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <BackHeader
        title={title ?? t('update.title')}
        fallbackHref="/"
        hideBack={launch}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('update.later')}
            hitSlop={10}
            onPress={leave}
            style={{
              height: 36,
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="small" color={colors.textSecondary}>
              {t('update.later')}
            </AppText>
          </Pressable>
        }
      />

      <LinearGradient
        colors={[colors.accentSoft, colors.background]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={{
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.xl,
          gap: spacing.md,
        }}
      >
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary,
          }}
        >
          <LinearGradient
            colors={['#3B82F6', '#8B5CF6', '#D946EF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 36 }}
          />
          <Ionicons name={icon} size={30} color="#FFFFFF" />
        </View>

        <AppText variant="display">{heading}</AppText>
        <AppText variant="body" color={colors.textSecondary} style={{ lineHeight: 22 }}>
          {body}
        </AppText>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          <VersionChip label={t('update.yourVersion')} value={version} tone="neutral" />
          <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={colors.muted} />
          <VersionChip label={t('update.requiredVersion')} value={required} tone="accent" />
        </View>
      </LinearGradient>

      {note ? (
        <View
          style={{
            marginTop: spacing.md,
            gap: spacing.xs,
            padding: spacing.md,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.accent,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Ionicons name="megaphone-outline" size={15} color={colors.accent} />
            <AppText variant="small" color={colors.textSecondary}>
              {t('update.noteLabel')}
            </AppText>
          </View>
          <AppText variant="body" style={{ lineHeight: 21 }}>
            {note}
          </AppText>
        </View>
      ) : null}

      {from ? (
        <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
          <AppText variant="small" color={colors.muted}>
            {t('update.linkLabel')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} selectable>
            {from}
          </AppText>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={openStore}
        style={({ pressed }) => [{ marginTop: spacing.lg, opacity: pressed ? 0.92 : 1 }]}
      >
        <LinearGradient
          colors={['#3B82F6', '#8B5CF6', '#D946EF']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            height: 52,
            borderRadius: radius.md,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: spacing.sm,
          }}
        >
          <Ionicons name={icon} size={20} color="#FFFFFF" />
          <AppText color="#FFFFFF" style={{ fontSize: 16, fontWeight: '800' }}>
            {t('update.storeAction', { store: storeName() })}
          </AppText>
        </LinearGradient>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => void copyAddress()}
        style={({ pressed }) => [
          {
            marginTop: spacing.sm,
            height: 44,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: spacing.xs,
            backgroundColor: pressed ? colors.surfaceStrong : colors.surface,
          },
        ]}
      >
        <Ionicons
          name={copied ? 'checkmark' : 'copy-outline'}
          size={16}
          color={copied ? colors.success : colors.accent}
        />
        <AppText variant="body" color={copied ? colors.success : colors.accent}>
          {copied ? t('update.copied') : t('update.copyAddress')}
        </AppText>
      </Pressable>

      {failed ? (
        <AppText variant="caption" color={colors.danger} style={{ marginTop: spacing.sm }}>
          {t('update.openFailed')}
        </AppText>
      ) : null}

      <AppText variant="caption" color={colors.muted} style={{ marginTop: spacing.md, lineHeight: 19 }}>
        {hint}
      </AppText>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}

function VersionChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'neutral' | 'accent';
}) {
  return (
    <View
      style={{
        gap: 2,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: tone === 'accent' ? colors.accent : colors.border,
        backgroundColor: tone === 'accent' ? colors.surface : colors.surfaceStrong,
      }}
    >
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
      <AppText variant="heading" color={tone === 'accent' ? colors.accent : colors.text}>
        {value}
      </AppText>
    </View>
  );
}
