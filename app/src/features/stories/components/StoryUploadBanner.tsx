import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  latestProblemJob,
  latestUnfinishedJob,
  useUploadJobs,
} from '@/features/feed/uploadQueue';
import {
  cancelStoryUpload,
  dismissStoryUpload,
  storyUploadBannerJob,
  useStoryUploadJobs,
  type StoryUploadJob,
} from '../uploadQueue';

/**
 * Hikâye paylaşımının küresel şeridi.
 *
 * Düzenleyici, parçalar kuyruğa geçtikten hemen sonra kapanıyor; kullanıcı
 * videonun bitmesini beklemeden uygulamada geziniyor. Durumun tek yeri şerit
 * avatarı değil — avatar yalnızca Keşfet ekranında duruyor — o yüzden süren ya
 * da başarısız olan iş her ekranda bu ince şeritle görünür. Dokunuş durum
 * sayfasına gider.
 *
 * Besleme akışının şeridiyle aynı dili kullanır, çünkü ikisi aynı işi anlatır.
 * İkisi birden aktifse hikâye şeridi üstebiner; alt alta dururlar.
 */

function phaseLabel(job: StoryUploadJob): TranslationKey {
  switch (job.phase) {
    case 'compressing':
      return 'story.upload.phase.compressing';
    case 'uploading':
      return 'story.upload.phase.uploading';
    case 'publishing':
      return 'story.upload.phase.publishing';
    case 'error':
      return 'story.upload.phase.error';
    case 'cancelled':
      return 'story.upload.phase.cancelled';
    case 'done':
      return 'story.upload.phase.done';
    default:
      return 'story.upload.phase.queued';
  }
}

/** Şeridin üstünde besleme yüklemesi de varsa hikâye satırı bir kademe yükselir. */
const ROW = 58;

export function StoryUploadBanner() {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const storyJobs = useStoryUploadJobs();
  const feedJobs = useUploadJobs();

  const job = storyUploadBannerJob(storyJobs);
  // `done` kendi kendine yeter: hikâye zaten avatarın içinde görünür.
  if (!job || job.phase === 'done' || job.phase === 'cancelled') return null;
  if (pathname.startsWith('/story/upload') || pathname.startsWith('/story/composer')) return null;

  const running = job.phase === 'queued' || job.phase === 'compressing' || job.phase === 'uploading';
  const failed = job.phase === 'error';
  const percent = Math.min(100, Math.round(job.progress * 100));
  const feedJobBusy = Boolean(latestUnfinishedJob(feedJobs) ?? latestProblemJob(feedJobs));

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.md,
        right: spacing.md,
        bottom: insets.bottom + 72 + (feedJobBusy ? ROW : 0),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('story.upload.bannerAria')}
        onPress={() => router.push('/story/upload')}
        style={{
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: failed ? colors.danger : colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: 6,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {running ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Ionicons name="alert-circle" size={18} color={failed ? colors.danger : colors.muted} />
          )}
          <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
            {job.count > 1
              ? `${t(phaseLabel(job))} · ${job.count}`
              : t(phaseLabel(job))}
          </AppText>
          {running ? (
            <AppText variant="caption" color={colors.accent}>
              {percent}%
            </AppText>
          ) : null}
          {/* Yayın isteği gittikten sonra şeritten vazgeçilmez: hikâyeyi yarıda
              bırakırdı. Besleme şeridi de aynı kuralı uyguluyor. */}
          {running || failed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={running ? t('story.composer.cancel') : t('story.upload.dismiss')}
              hitSlop={10}
              onPress={() => {
                if (running) cancelStoryUpload(job.id);
                else dismissStoryUpload(job.id);
              }}
            >
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </View>
        {running ? (
          <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
            <View style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.accent }} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
