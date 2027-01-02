import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FeatureGuard } from '@/features/featureControls';
import { CommissionIntroCards } from '@/features/guide/CommissionIntroCards';
import { markGuideIntroSeen, usePlatformGuide } from '@/features/guide/store';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

/**
 * Komisyon tanıtım kartlarını Ayarlar'dan yeniden görüntüleme ekranı.
 *
 * Kartlar yalnızca bir kez otomatik açılır; bu ekran kullanıcı istediğinde
 * güncel oranlarla yeniden gösterir ve otomatik gösterimi etkilemez.
 */
export default function GuideCardsScreen() {
  return (
    <FeatureGuard feature="guide.cards">
      <GuideCardsInner />
    </FeatureGuard>
  );
}

function GuideCardsInner() {
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { guide, loading, failed, refresh } = usePlatformGuide();

  useFocusEffect(
    useCallback(() => {
      void refresh(true);
    }, [refresh])
  );

  const close = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  }, [router]);

  const complete = useCallback(() => {
    if (guide && !guide.introSeen) {
      void markGuideIntroSeen();
    }
    close();
  }, [close, guide]);

  if (guide) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.lobbyBackground }}>
        <CommissionIntroCards
          guide={guide}
          mode="review"
          onClose={close}
          onComplete={complete}
        />
      </View>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.lobbyBackground,
        paddingTop: Math.max(insets.top, 16) + 12,
        paddingBottom: Math.max(insets.bottom, 16),
        paddingHorizontal: spacing.xl,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.lg,
      }}
    >
      {loading || !failed ? (
        <>
          <ActivityIndicator color="#FFFFFF" />
          <AppText variant="caption" color={colors.lobbyTextSecondary}>
            {t('guide.loading')}
          </AppText>
        </>
      ) : (
        <>
          <View
            style={{
              padding: spacing.lg,
              borderRadius: radius.xl,
              backgroundColor: 'rgba(255,255,255,0.08)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.14)',
              gap: spacing.md,
              alignSelf: 'stretch',
            }}
          >
            <AppText variant="heading" color={colors.lobbyText} style={{ textAlign: 'center' }}>
              {t('guide.error')}
            </AppText>
            <Button label={t('guide.retry')} onPress={() => void refresh(true)} />
          </View>
          <Button label={t('guide.cards.close')} variant="ghost" labelColor="#FFFFFF" onPress={close} />
        </>
      )}
    </View>
  );
}
