import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { trackAction } from '@/features/activity/tracker';
import { openExternalContentLink } from '@/features/coins/eclLinkout';
import { fetchWebLinkout, peekWebLinkout, type WebLinkout } from '@/features/coins/webLinkout';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { walletVisuals } from '../walletVisuals';

/**
 * "Web mağazasında daha ucuz" bağlantısı.
 *
 * Görünürlük kararı sunucudan gelir (web_linkout_status): izin listesindeki
 * ülke + mağaza derlemesi dışındaki hiçbir oturum bu kartı görmez. İstemci
 * yalnızca sonucu uygular; RPC yoksa, hata verirse veya show=false ise kart
 * hiç çizilmez.
 *
 * Yalnızca Android'de çizilir: Google Play External Content Links programının
 * zorunlu kıldığı yönlendirme Play Billing API'sidir (bkz. eclLinkout) ve
 * Apple'ın external purchase entitlement'ı bu hesapta yok. Web derlemesinde
 * zaten mağazadayız. Yani sunucu listeye yanlışlıkla `ios` eklerse de kart
 * görünmez — kapı iki taraflı kapalı.
 */
export function WebLinkoutCard() {
  const { t } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const [link, setLink] = useState<WebLinkout | null>(peekWebLinkout);
  const tracked = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      let alive = true;
      void fetchWebLinkout().then((next) => {
        if (alive) setLink(next);
      });
      return () => {
        alive = false;
      };
    }, [])
  );

  const visible = Platform.OS === 'android' && Boolean(link?.show && link.url);

  useEffect(() => {
    if (!visible || tracked.current) return;
    tracked.current = true;
    trackAction('web_linkout_shown', {});
  }, [visible]);

  if (!visible || !link?.url) return null;

  const url = link.url;

  async function openStore() {
    trackAction('web_linkout_tap', {});
    // Play'in external content links API'si: bilgi ekranını Play gösterir,
    // taze external transaction token üretir ve yönlendirmeyi o yapar.
    const result = await openExternalContentLink(url);
    trackAction('web_linkout_ecl', { reason: result.reason });
    if (result.opened) return;
    // Play bağlantıya izin vermediyse kart bu oturum için kapanır; düz
    // tarayıcıyla açmak program ihlali olduğu için yedek yol bilinçli yok.
    setLink({ show: false, url: null, reason: result.reason });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('wallet.webStore.title')}
      onPress={() => void openStore()}
      style={{
        backgroundColor: v.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: v.border,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: radius.full,
            backgroundColor: v.goldSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="globe-outline" size={16} color={SIGO_BRAND.gold} />
        </View>
        <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
          {t('wallet.webStore.title')}
        </AppText>
        <Ionicons name="open-outline" size={16} color={v.muted} />
      </View>
      <AppText variant="small" color={v.inkSecondary}>
        {t('wallet.webStore.body')}
      </AppText>
      <AppText variant="small" color={v.muted}>
        {t('wallet.webStore.note')}
      </AppText>
    </Pressable>
  );
}
