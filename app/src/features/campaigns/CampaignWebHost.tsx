import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { closeCampaignWebSheet, useCampaignWebSheet, type CampaignWebSheetState } from './webSheet';

type WebViewInstance = InstanceType<typeof RNWebView>;
/** SDK tip sürümlerinde ref tipi uyuşmuyor; mevcut video oynatıcıdaki kalıp kullanılır. */
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

/** Yalnızca http(s) bağlantıları sayfa içinde açılır; diğer schema'lar engellenir. */
function isWebAddress(url: string | undefined): boolean {
  return Boolean(url && /^https?:\/\//i.test(url));
}

/**
 * Kampanya bannerının web hedefi: adres HARİCİ tarayıcı sekmesinde değil,
 * uygulama içinde alttan yükselen sayfada açılır. Banner dokunuşu yalnızca
 * `openCampaignWebSheet` çağırır; bu ev kökte durur ve her ekrandan çalışır.
 *
 * Yükleme durumu `token` ile anahtarlanmış iç bileşende durur: yeni bir banner
 * açıldığında bileşen baştan kurulur, böylece eski sayfanın ilerleme çubuğu ya
 * da hata ekranı yeni adrese taşınmaz.
 */
export function CampaignWebHost() {
  const sheet = useCampaignWebSheet();
  if (!sheet) return null;
  return (
    <Modal visible animationType="slide" transparent onRequestClose={closeCampaignWebSheet}>
      <CampaignWebStage key={sheet.token} sheet={sheet} onClose={closeCampaignWebSheet} />
    </Modal>
  );
}

/**
 * Sayfanın gövdesi; sunum biçimi dışarıdan gelir. Kök ev bunu `<Modal>` içinde
 * kullanır. Hikâye izleyicisi gibi kendi başına sunulu bir ekranın içinden
 * ikinci bir `<Modal>` sunulamıyor (iOS açık bir sunumun üstüne sunumu
 * reddediyor), o yüzden orada `inline` ile aynı ağacın en üstüne çizilir.
 */
export function CampaignWebStage({
  sheet,
  onClose,
  inline,
}: {
  sheet: CampaignWebSheetState;
  onClose: () => void;
  inline?: boolean;
}) {
  const { t } = useI18n();
  const { height } = useWindowDimensions();
  const webRef = useRef<WebViewInstance | null>(null);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const sheetHeight = Math.round(Math.max(360, height * 0.9));

  return (
    <View style={inline ? [styles.backdrop, styles.inline] : styles.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={styles.backdropTap}
      />
      <View style={[styles.sheet, { height: sheetHeight }]}>
        <SafeAreaView edges={['top']} style={styles.header}>
          <View style={styles.grabber} />
          <View style={styles.headerRow}>
            <View style={styles.titleChip}>
              <Ionicons name="megaphone-outline" size={13} color={colors.accent} />
              <AppText variant="small" style={styles.kindText} numberOfLines={1}>
                {t('campaign.tag')}
              </AppText>
            </View>
            <AppText variant="caption" style={styles.title} numberOfLines={1}>
              {sheet.title || t('campaign.webTitle')}
            </AppText>
            <View style={styles.headerActions}>
              {canGoBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.back')}
                  hitSlop={8}
                  onPress={() => webRef.current?.goBack()}
                  style={({ pressed }) => [styles.iconButton, pressed ? { opacity: 0.75 } : null]}
                >
                  <Ionicons name="chevron-back" size={19} color={colors.text} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.retry')}
                hitSlop={8}
                onPress={() => {
                  setFailed(false);
                  setProgress(0);
                  setReloadKey((value) => value + 1);
                }}
                style={({ pressed }) => [styles.iconButton, pressed ? { opacity: 0.75 } : null]}
              >
                <Ionicons name="refresh" size={17} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                hitSlop={8}
                onPress={onClose}
                style={({ pressed }) => [styles.iconButton, pressed ? { opacity: 0.75 } : null]}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>
          </View>
          {progress < 1 && !failed ? (
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
          ) : null}
        </SafeAreaView>

        {failed ? (
          <View style={styles.errorBox}>
            <Ionicons name="cloud-offline-outline" size={34} color={colors.muted} />
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('campaignWeb.errorTitle')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 300 }}>
              {t('campaignWeb.errorBody')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFailed(false);
                setProgress(0);
                setReloadKey((value) => value + 1);
              }}
              style={({ pressed }) => [styles.errorCta, pressed ? { opacity: 0.85 } : null]}
            >
              <AppText variant="body" color="#FFFFFF">
                {t('common.retry')}
              </AppText>
            </Pressable>
          </View>
        ) : (
          <WebView
            key={`${sheet.token}-${reloadKey}`}
            ref={(instance) => {
              webRef.current = instance;
            }}
            source={{ uri: sheet.url }}
            originWhitelist={['https://*', 'http://*']}
            javaScriptEnabled
            sharedCookiesEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures
            pullToRefreshEnabled
            onShouldStartLoadWithRequest={(request) => isWebAddress(request.url)}
            onNavigationStateChange={(state) => setCanGoBack(Boolean(state.canGoBack))}
            onLoadProgress={(event) => setProgress(event.nativeEvent.progress)}
            onError={() => setFailed(true)}
            onHttpError={() => setFailed(true)}
            style={{ flex: 1, backgroundColor: colors.surface }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  inline: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 30 },
  backdropTap: { ...StyleSheet.absoluteFill },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginTop: 6,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 34,
  },
  titleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  kindText: {
    fontWeight: '800',
    color: colors.accent,
  },
  title: {
    flex: 1,
    fontWeight: '800',
    color: colors.text,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
  },
  errorBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  errorCta: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
});
