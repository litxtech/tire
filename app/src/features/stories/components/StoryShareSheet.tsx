import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Share,
  View,
} from 'react-native';
import { useEffect, useState } from 'react';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { REPORT_REASON_KEYS } from '@/features/safety/api';
import type { ReportReason } from '@/features/profile/types';
import { DataError } from '@/services/dataErrors';
import { deleteStory, reportStory } from '../api';
import { storyShareUrl } from '../routes';
import type { Story } from '../types';

/**
 * Hikâye eylem sayfası: bağlantı paylaşma/kopyalama, izleyenleri görme, silme
 * ve şikâyet. Ayrı ekran değil, izleyicinin içinde alttan gelen bir katmandır;
 * kaydırma akışı bozulmasın diye yeni bir rota açılmaz.
 *
 * Yalnızca açıkken ekrana gelir: her açılışta baştan kurulduğu için durumunu
 * sıfırlayan bir efekte gerek kalmaz, başlangıç değerleri doğaldır.
 */

interface StoryShareSheetProps {
  story: Story;
  currentUserId: string;
  onClose: () => void;
  onOpenViewers: (storyId: string) => void;
  onDeleted: (storyId: string) => void;
}

/** Sayfanın kapalıyken kaydığı mesafe; içeriği kesmeyecek kadar geniş tutulur. */
const SLIDE_DISTANCE = 340;

export function StoryShareSheet({
  story,
  currentUserId,
  onClose,
  onOpenViewers,
  onDeleted,
}: StoryShareSheetProps) {
  const { t } = useI18n();
  const [slide] = useState(() => new Animated.Value(0));
  const [page, setPage] = useState<'menu' | 'report'>('menu');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Kuruluş karesinde yukarı kayar; efekt yalnızca Animated sürer, durum yazmaz.
  useEffect(() => {
    Animated.timing(slide, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [slide]);

  const isOwner = story.userId === currentUserId || story.isOwner;
  const link = storyShareUrl(story.id);
  // Kapanışta null olmayacağı garanti olan değerler: asenkron fonksiyonların
  // içinde daraltma kaybolduğu için doğrudan `story` kullanılamaz.
  const storyId = story.id;
  const authorName = story.username;

  async function shareStory() {
    try {
      await Share.share({
        url: link,
        message: `${t('story.player.shareTitle', { username: authorName })}\n${link}`,
      });
      onClose();
    } catch {
      setNotice(t('story.errors.load'));
    }
  }

  async function copyLink() {
    try {
      await Clipboard.setStringAsync(link);
      setNotice(t('story.player.copied'));
    } catch {
      setNotice(t('story.errors.load'));
    }
  }

  async function runDelete() {
    setBusy(true);
    try {
      await deleteStory(storyId);
      // Yerelden çıkar işi izleyiciye ait: orada sıra hesabı yapılır. İzleme
      // kuyruğu hikâyenin durumuna bakmadığı için tek başına durumu
      // işaretlemek parçayı ekrandan kaldırmıyordu.
      onDeleted(storyId);
      onClose();
    } catch (caught) {
      setNotice(caught instanceof DataError ? t(caught.messageKey) : t('story.errors.delete'));
      setBusy(false);
    }
  }

  function confirmDelete() {
    Alert.alert(t('story.player.deleteTitle'), t('story.player.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('story.player.deleteConfirm'), style: 'destructive', onPress: () => void runDelete() },
    ]);
  }

  async function submitReport(reason: ReportReason) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const outcome = await reportStory(storyId, reason, null);
      setNotice(outcome === 'duplicate' ? t('story.player.reportDuplicate') : t('story.player.reported'));
      setPage('menu');
    } catch (caught) {
      setNotice(caught instanceof DataError ? t(caught.messageKey) : t('story.errors.report'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.host} pointerEvents="box-none">
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.backdrop} />
      <Animated.View
        style={[
          styles.sheet,
          {
            transform: [
              {
                translateY: slide.interpolate({
                  inputRange: [0, 1],
                  outputRange: [SLIDE_DISTANCE, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.grabber} />
        {notice ? (
          <AppText variant="small" color={colors.textSecondary} style={styles.notice}>
            {notice}
          </AppText>
        ) : null}

        {page === 'menu' ? (
          <View style={styles.group}>
            <Row icon="paper-plane-outline" label={t('story.player.shareAria')} onPress={() => void shareStory()} />
            <Row icon="copy-outline" label={t('story.player.copyLink')} onPress={() => void copyLink()} />
            {isOwner ? (
              <Row
                icon="eye-outline"
                label={t('story.player.viewers', { count: story.viewCount })}
                onPress={() => {
                  onOpenViewers(story.id);
                  onClose();
                }}
              />
            ) : null}
            {isOwner ? (
              <Row icon="trash-outline" label={t('story.player.delete')} danger onPress={confirmDelete} />
            ) : (
              <Row icon="flag-outline" label={t('story.player.report')} danger onPress={() => setPage('report')} />
            )}
            <Row icon="close-circle-outline" label={t('common.cancel')} muted onPress={onClose} />
            {busy ? <ActivityIndicator size="small" color={colors.accent} style={styles.busy} /> : null}
          </View>
        ) : (
          <View style={styles.group}>
            <View style={styles.reportHead}>
              <Pressable accessibilityRole="button" onPress={() => setPage('menu')} hitSlop={10}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </Pressable>
              <AppText variant="heading" color={colors.text}>
                {t('story.player.reportTitle')}
              </AppText>
            </View>
            <ScrollView style={styles.reasons} keyboardShouldPersistTaps="handled">
              {REPORT_REASON_KEYS.map((entry) => (
                <Row
                  key={entry.value}
                  icon="alert-circle-outline"
                  label={t(entry.labelKey)}
                  onPress={() => void submitReport(entry.value)}
                />
              ))}
            </ScrollView>
            {busy ? <ActivityIndicator size="small" color={colors.accent} style={styles.busy} /> : null}
          </View>
        )}
      </Animated.View>
    </View>
  );
}

function Row({
  icon,
  label,
  onPress,
  danger,
  muted,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  muted?: boolean;
}) {
  const tint = danger ? colors.danger : muted ? colors.textSecondary : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? { opacity: 0.72 } : null]}
    >
      <Ionicons name={icon} size={20} color={tint} />
      <AppText color={tint}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    zIndex: 20,
  },
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
    marginBottom: spacing.sm,
  },
  group: { gap: 2 },
  notice: { marginBottom: spacing.xs, paddingHorizontal: spacing.sm },
  busy: { marginTop: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 50,
    paddingHorizontal: spacing.sm,
  },
  reportHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  reasons: { maxHeight: 288 },
});
