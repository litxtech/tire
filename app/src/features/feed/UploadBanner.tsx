import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  cancelUploadJob,
  dismissUploadJob,
  latestProblemJob,
  latestUnfinishedJob,
  useUploadJobs,
  type UploadJob,
} from './uploadQueue';

function phaseLabel(job: UploadJob): TranslationKey {
  switch (job.phase) {
    case 'compressing':
      return 'feed.upload.phase.compressing';
    case 'uploading':
      return 'feed.upload.phase.uploading';
    case 'publishing':
      return 'feed.upload.phase.publishing';
    case 'error':
      return 'feed.upload.phase.error';
    case 'cancelled':
      return 'feed.upload.phase.cancelled';
    case 'done':
      return 'feed.upload.phase.done';
    default:
      return 'feed.upload.phase.queued';
  }
}

export function UploadBanner() {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const jobs = useUploadJobs();
  const active = latestUnfinishedJob(jobs);
  const job = active ?? latestProblemJob(jobs);

  if (!job) return null;
  if (pathname.startsWith('/feed/upload') || pathname.startsWith('/feed/new')) return null;

  const running = job === active;
  const percent = Math.min(100, Math.round(job.progress * 100));
  const failed = job.phase === 'error';

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.md,
        right: spacing.md,
        bottom: insets.bottom + 72,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/feed/upload')}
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
            <Ionicons name={failed ? 'alert-circle' : 'close-circle'} size={18} color={failed ? colors.danger : colors.muted} />
          )}
          <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
            {job.count > 1 ? `${t(phaseLabel(job))} · ${job.count}` : t(phaseLabel(job))}
          </AppText>
          {running ? (
            <AppText variant="caption" color={colors.accent}>
              {percent}%
            </AppText>
          ) : null}
          {running && job.phase === 'publishing' ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={running ? t('feed.upload.cancel') : t('feed.upload.dismiss')}
              hitSlop={10}
              onPress={() => (running ? cancelUploadJob(job.id) : dismissUploadJob(job.id))}
            >
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          )}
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
