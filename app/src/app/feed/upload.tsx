import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  cancelUploadJob,
  dismissUploadJob,
  useUploadJobs,
  type UploadJob,
} from '@/features/feed/uploadQueue';

function phaseKey(job: UploadJob): TranslationKey {
  switch (job.phase) {
    case 'compressing':
      return 'feed.upload.phase.compressing';
    case 'uploading':
      return 'feed.upload.phase.uploading';
    case 'publishing':
      return 'feed.upload.phase.publishing';
    case 'done':
      return 'feed.upload.phase.done';
    case 'error':
      return 'feed.upload.phase.error';
    case 'cancelled':
      return 'feed.upload.phase.cancelled';
    default:
      return 'feed.upload.phase.queued';
  }
}

function isActive(job: UploadJob): boolean {
  return job.phase === 'queued' || job.phase === 'compressing' || job.phase === 'uploading' || job.phase === 'publishing';
}

function JobCard({ job }: { job: UploadJob }) {
  const { t } = useI18n();
  const router = useRouter();
  const percent = Math.min(100, Math.round(job.progress * 100));
  const active = isActive(job);
  const tone = job.phase === 'error' ? colors.danger : job.phase === 'done' ? colors.success : colors.accent;

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={job.kind === 'video' ? 'videocam' : 'images'}
            size={18}
            color={colors.accent}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" numberOfLines={1}>
            {job.caption.trim() || t('feed.upload.title')}
          </AppText>
          <AppText variant="small" color={colors.textSecondary}>
            {t(phaseKey(job))}
            {job.count > 1 ? ` · ${job.count}` : ''}
          </AppText>
        </View>
        {active ? <ActivityIndicator size="small" color={tone} /> : null}
      </View>

      {active || job.phase === 'done' ? (
        <>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
            <View style={{ width: `${percent}%`, height: '100%', backgroundColor: tone }} />
          </View>
          <AppText variant="small" color={colors.muted} style={{ alignSelf: 'flex-end' }}>
            {percent}%
          </AppText>
        </>
      ) : null}

      {job.phase === 'error' && job.errorKey ? <Notice tone="error" message={t(job.errorKey)} /> : null}
      {job.phase === 'done' && job.underReview ? (
        <Notice tone="info" message={t('feed.publishReviewBody')} />
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
        {active && job.phase !== 'publishing' ? (
          <Action label={t('feed.upload.cancel')} onPress={() => cancelUploadJob(job.id)} />
        ) : null}
        {job.phase === 'done' && job.postId ? (
          <Action
            label={t('feed.upload.viewPost')}
            primary
            onPress={() => router.push({ pathname: '/post/[id]', params: { id: job.postId as string } })}
          />
        ) : null}
        {!active ? (
          <Action label={t('feed.upload.dismiss')} onPress={() => dismissUploadJob(job.id)} />
        ) : null}
      </View>
    </View>
  );
}

function Action({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        borderRadius: radius.md,
        backgroundColor: primary ? colors.accent : colors.surfaceStrong,
      }}
    >
      <AppText variant="caption" color={primary ? '#FFFFFF' : colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

export default function UploadStatusScreen() {
  return (
    <FeatureGuard feature="feed.upload_screen" fallback="/">
      <UploadStatusScreenInner />
    </FeatureGuard>
  );
}

function UploadStatusScreenInner() {
  const { t } = useI18n();
  const jobs = useUploadJobs();

  return (
    <Screen scroll>
      <BackHeader title={t('feed.upload.title')} />
      <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('feed.upload.subtitle')}
      </AppText>
      {jobs.length === 0 ? (
        <Notice tone="info" message={t('feed.upload.empty')} />
      ) : (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.xxl }}>
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </View>
      )}
    </Screen>
  );
}
