import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n, type TranslationKey } from '@/i18n';
import { openStory } from '@/features/stories/routes';
import {
  cancelStoryUpload,
  dismissStoryUpload,
  retryStoryUpload,
  storyUserJobs,
  useStoryUploadJobs,
  type StoryUploadJob,
} from '@/features/stories/uploadQueue';

/**
 * Hikâye paylaşımının durum sayfası.
 *
 * Düzenleyici yüklemeyi bekletmiyor: kullanıcı "Paylaş" dedikten sonra
 * uygulamada gezinmeye devam ediyor, iş kuyrukta kendi başına yaşıyor. Bu
 * sayfa o işin toplandığı yerdir — şeritteki avatar ya da uyarı şeridi buraya
 * düşer. Dil olarak besleme akışının durum sayfasını takip eder, çünkü
 * kullanıcı için ikisi aynı şeyi anlatır: bir şey yükleniyor, isterse
 * vazgeçebilir, istemezse bekler.
 */

function phaseKey(job: StoryUploadJob): TranslationKey {
  switch (job.phase) {
    case 'compressing':
      return 'story.upload.phase.compressing';
    case 'uploading':
      return 'story.upload.phase.uploading';
    case 'publishing':
      return 'story.upload.phase.publishing';
    case 'done':
      return 'story.upload.phase.done';
    case 'error':
      return 'story.upload.phase.error';
    case 'cancelled':
      return 'story.upload.phase.cancelled';
    default:
      return 'story.upload.phase.queued';
  }
}

function isActive(job: StoryUploadJob): boolean {
  return (
    job.phase === 'queued' ||
    job.phase === 'compressing' ||
    job.phase === 'uploading' ||
    job.phase === 'publishing'
  );
}

function JobRow({ job }: { job: StoryUploadJob }) {
  const { t } = useI18n();
  const percent = Math.min(100, Math.round(job.progress * 100));
  const active = isActive(job);
  const tone =
    job.phase === 'error' ? colors.danger : job.phase === 'done' ? colors.success : colors.accent;

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: job.phase === 'error' ? colors.danger : colors.border,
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
          <Ionicons name={job.kind === 'video' ? 'videocam' : 'images'} size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" numberOfLines={1}>
            {job.caption.trim() || t('story.upload.storyLabel')}
          </AppText>
          <AppText variant="small" color={job.phase === 'error' ? colors.danger : colors.textSecondary}>
            {t(phaseKey(job))}
            {job.count > 1 ? ` · ${job.count}` : ''}
          </AppText>
        </View>
        {active ? <ActivityIndicator size="small" color={tone} /> : null}
      </View>

      {active || job.phase === 'done' ? (
        <>
          <View
            style={{
              height: 5,
              borderRadius: 3,
              backgroundColor: colors.surfaceStrong,
              overflow: 'hidden',
            }}
          >
            <View style={{ width: `${percent}%`, height: '100%', backgroundColor: tone }} />
          </View>
          <AppText variant="small" color={colors.muted} style={{ alignSelf: 'flex-end' }}>
            {percent}%
          </AppText>
        </>
      ) : null}

      {job.phase === 'error' && job.errorKey ? <Notice tone="error" message={t(job.errorKey)} /> : null}
      {job.phase === 'done' && job.underReview ? (
        <Notice tone="info" message={t('story.upload.review')} />
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
        {active && job.phase !== 'publishing' ? (
          <Action label={t('story.upload.cancel')} onPress={() => cancelStoryUpload(job.id)} />
        ) : null}
        {job.phase === 'error' ? (
          <Action label={t('story.upload.retry')} primary onPress={() => retryStoryUpload(job.id)} />
        ) : null}
        {job.phase === 'done' && job.storyId ? (
          <Action
            label={t('story.upload.viewStory')}
            primary
            onPress={() => openStory(job.storyId as string, job.userId)}
          />
        ) : null}
        {!active ? (
          <Action label={t('story.upload.dismiss')} onPress={() => dismissStoryUpload(job.id)} />
        ) : null}
      </View>
    </View>
  );
}

function Action({
  label,
  onPress,
  primary,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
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
      <AppText variant="caption" color={primary ? colors.onPrimary : colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

export default function StoryUploadScreen() {
  return (
    <FeatureGuard feature="stories.enabled" fallback="/">
    <FeatureGuard feature="stories.upload_screen" fallback="/">
      <StoryUploadScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function StoryUploadScreenInner() {
  const { t } = useI18n();
  const { user } = useAuth();
  const jobs = useStoryUploadJobs();
  const own = user ? storyUserJobs(jobs, user.id) : [];

  return (
    <Screen scroll>
      <BackHeader title={t('story.upload.title')} fallbackHref="/(tabs)" />
      <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('story.upload.subtitle')}
      </AppText>
      {own.length === 0 ? (
        <Notice tone="info" message={t('story.upload.empty')} />
      ) : (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.xxl }}>
          {own.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </View>
      )}
    </Screen>
  );
}
