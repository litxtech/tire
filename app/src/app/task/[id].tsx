import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, View, type ScrollViewInstance } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import {
  addTaskEarnEvidence,
  claimTaskEarn,
  fetchTaskEarnTask,
  requestTaskEarnAppeal,
  submitTaskEarn,
  taskEarnDeviceHash,
} from '@/features/taskEarn/api';
import {
  earnCategoryMeta,
  earnStatusLabelKey,
} from '@/features/taskEarn/components';
import {
  earnLocalized,
  earnLocalizedSteps,
  earnStatusTone,
  type EarnDetail,
  type EarnEvidenceInput,
  type EarnSubmission,
} from '@/features/taskEarn/types';
import {
  pickTaskEvidenceImage,
  pickTaskEvidenceVideo,
  removeTaskEvidenceObject,
  uploadTaskEvidence,
  type PickedEvidence,
} from '@/features/taskEarn/upload';
import { fetchReferralDashboard } from '@/features/referrals/api';
import { DataError } from '@/services/dataErrors';

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  maxLength,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
}) {
  return (
    <Input
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      multiline={multiline}
      maxLength={maxLength}
      style={multiline ? { height: 110, paddingTop: spacing.md, textAlignVertical: 'top' } : undefined}
    />
  );
}

function RatingPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {t('tasks.earn.feedback.rating')}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            accessibilityRole="button"
            accessibilityLabel={t('tasks.earn.feedback.ratingStar', { value: star })}
            accessibilityState={{ selected: value >= star }}
            onPress={() => onChange(star)}
            hitSlop={6}
          >
            <Ionicons
              name={value >= star ? 'star' : 'star-outline'}
              size={30}
              color={value >= star ? colors.coin : colors.borderStrong}
            />
          </Pressable>
        ))}
        <AppText variant="caption" color={colors.muted}>
          {value}/5
        </AppText>
      </View>
    </View>
  );
}

function SeverityPicker({ value, onChange }: { value: 'low' | 'medium' | 'high'; onChange: (value: 'low' | 'medium' | 'high') => void }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {t('tasks.earn.bug.severity')}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {(['low', 'medium', 'high'] as const).map((level) => {
          const active = value === level;
          return (
            <Pressable
              key={level}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(level)}
              style={{
                flex: 1,
                paddingVertical: 9,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: active ? colors.accentSoft : colors.surface,
                alignItems: 'center',
              }}
            >
              <AppText variant="small" color={active ? colors.accent : colors.textSecondary} style={{ fontWeight: active ? '600' : '400' }}>
                {t(`tasks.earn.bug.severity.${level}` as TranslationKey)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function StatusCard({
  submission,
  holdHours,
  allowAppeal,
  onAppeal,
  appealing,
}: {
  submission: EarnSubmission;
  holdHours: number;
  allowAppeal: boolean;
  onAppeal: (reason: string) => Promise<void>;
  appealing: boolean;
}) {
  const { t, locale } = useI18n();
  const [reason, setReason] = useState('');
  const rejected = submission.status === 'rejected';
  const canAppeal = rejected && allowAppeal && !submission.appeal;
  const pending = ['pending', 'in_review', 'evidence_needed', 'appealed'].includes(submission.status);

  const tone =
    submission.status === 'rewarded' || submission.status === 'approved'
      ? 'success'
      : rejected
        ? 'danger'
        : submission.status === 'evidence_needed'
          ? 'accent'
          : 'warning';

  return (
    <Card style={{ gap: spacing.md, borderWidth: 1, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: radius.sm,
            backgroundColor:
              tone === 'success' ? colors.successSoft : tone === 'danger' ? colors.dangerSoft : tone === 'accent' ? colors.accentSoft : colors.warningSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={
              tone === 'success'
                ? 'checkmark-circle'
                : tone === 'danger'
                  ? 'close-circle'
                  : submission.status === 'evidence_needed'
                    ? 'camera-outline'
                    : 'time-outline'
            }
            size={18}
            color={tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : tone === 'accent' ? colors.accent : colors.warning}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading">{t('tasks.earn.submissionTitle', { attempt: submission.attemptNo })}</AppText>
          <AppText variant="small" color={colors.muted}>
            {t(`tasks.earn.submissionStatus.${submission.status}` as TranslationKey)}
            {' · '}
            {new Date(submission.submittedAt).toLocaleString(locale)}
          </AppText>
        </View>
        {submission.coinsAwarded > 0 ? (
          <Badge label={`+${formatNumberValue(submission.coinsAwarded, locale)}`} tone="success" />
        ) : null}
      </View>

      {pending && submission.reviewEligibleAt ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          <Ionicons name="hourglass-outline" size={15} color={colors.warning} style={{ marginTop: 1 }} />
          <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
            {t('tasks.earn.reviewEligibleAt', {
              date: new Date(submission.reviewEligibleAt).toLocaleString(locale),
              hours: holdHours,
            })}
          </AppText>
        </View>
      ) : null}

      {submission.decisionReason ? (
        <View style={{ gap: 3 }}>
          <AppText variant="small" color={colors.textSecondary}>
            {t('tasks.earn.decisionReason')}
          </AppText>
          <AppText variant="caption">{submission.decisionReason}</AppText>
        </View>
      ) : null}

      {submission.suspicious ? <Notice tone="info" message={t('tasks.earn.suspiciousInfo')} /> : null}

      {submission.appeal ? (
        <View style={{ gap: 3, backgroundColor: colors.surfaceStrong, borderRadius: radius.md, padding: spacing.md }}>
          <AppText variant="small" color={colors.textSecondary}>
            {t(`tasks.earn.appealStatus.${submission.appeal.status}` as TranslationKey)}
          </AppText>
          {submission.appeal.resolution ? <AppText variant="caption">{submission.appeal.resolution}</AppText> : null}
        </View>
      ) : null}

      {canAppeal ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {submission.appealDeadline
              ? t('tasks.earn.appealDeadline', { date: new Date(submission.appealDeadline).toLocaleDateString(locale) })
              : t('tasks.earn.appealHint')}
          </AppText>
          <Input
            value={reason}
            onChangeText={setReason}
            placeholder={t('tasks.earn.appealPlaceholder')}
            multiline
            style={{ height: 92, paddingTop: spacing.md, textAlignVertical: 'top' }}
          />
          <Button
            label={t('tasks.earn.appealSubmit')}
            variant="secondary"
            loading={appealing}
            disabled={reason.trim().length < 10}
            onPress={() => void onAppeal(reason.trim())}
          />
        </View>
      ) : null}
    </Card>
  );
}

export default function TaskEarnDetailScreen() {
  return (
    <FeatureGuard feature="tasks.earn">
      <FeatureGuard feature="tasks.detail_screen" fallback="/tasks">
        <TaskEarnDetailScreenInner />
      </FeatureGuard>
    </FeatureGuard>
  );
}

function TaskEarnDetailScreenInner() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const taskId = Array.isArray(id) ? id[0] : id;
  const { t, language, locale } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [detail, setDetail] = useState<EarnDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; message: TranslationKey; params?: Record<string, string | number> } | null>(null);
  const [picked, setPicked] = useState<PickedEvidence[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [appealing, setAppealing] = useState(false);
  const [invite, setInvite] = useState<{ code: string | null; link: string | null } | null>(null);

  const [favorite, setFavorite] = useState('');
  const [improve, setImprove] = useState('');
  const [issues, setIssues] = useState('');
  const [ideas, setIdeas] = useState('');
  const [rating, setRating] = useState(5);

  const [bugTitle, setBugTitle] = useState('');
  const [bugDescription, setBugDescription] = useState('');
  const [bugScreen, setBugScreen] = useState('');
  const [bugDevice, setBugDevice] = useState('');
  const [bugSeverity, setBugSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [note, setNote] = useState('');

  const requestRef = useRef(0);
  const detailRef = useRef<EarnDetail | null>(null);
  const scrollRef = useRef<ScrollViewInstance | null>(null);

  useEffect(() => {
    detailRef.current = detail;
  }, [detail]);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet') => {
      if (!taskId) return;
      const requestId = ++requestRef.current;
      if (mode === 'initial') setLoading(true);
      if (mode !== 'quiet') setError(null);
      try {
        const next = await fetchTaskEarnTask(taskId);
        if (requestId !== requestRef.current) return;
        setDetail(next);
      } catch (caught) {
        if (requestId !== requestRef.current) return;
        if (mode !== 'quiet' || !detailRef.current) {
          setError(caught instanceof DataError ? caught.messageKey : 'errors.loadFailed');
        }
      } finally {
        if (requestId === requestRef.current && mode !== 'quiet') setLoading(false);
      }
    },
    [taskId]
  );

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        setDetail(null);
        setLoading(false);
        return;
      }
      void load(detailRef.current ? 'quiet' : 'initial');
    }, [authLoading, user, load])
  );

  useEffect(() => {
    if (!detail) return;
    if (detail.task.category !== 'referral' && detail.task.code !== 'earn_instagram_story') return;
    let active = true;
    fetchReferralDashboard('all', 1, 0)
      .then((dashboard) => {
        if (active) setInvite({ code: dashboard.code, link: dashboard.link });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [detail]);

  const task = detail?.task;
  const latest = detail?.submissions[0] ?? null;
  const evidenceNeeded = latest?.status === 'evidence_needed' ? latest : null;
  const activePending = latest && ['pending', 'in_review', 'appealed'].includes(latest.status);
  const allowAppeal = Boolean(task?.limits.allowAppeal);
  const claimed = task?.action === 'claim' && (detail?.counts.lifetimeCoins ?? 0) > 0;
  const appLink = invite?.link ?? task?.shareUrl ?? 'https://sigochat.com';
  const shareText = task ? earnLocalized(task.shareText, language, earnLocalized(task.description, language, '')) : '';
  const fullShareText = [shareText, appLink].filter(Boolean).join('\n');
  const steps = task ? earnLocalizedSteps(task.instructions, language) : [];
  const meta = task ? earnCategoryMeta(task.category) : null;
  const categoryKey: TranslationKey = meta ? meta.key : 'tasks.earn.category.onboarding';
  const existingEvidence = evidenceNeeded?.evidence.length ?? 0;
  const maxEvidence = task?.limits.maxEvidenceCount ?? 0;
  const remainingEvidence = Math.max(0, maxEvidence - existingEvidence);

  function clearForm() {
    setPicked([]);
    setFavorite('');
    setImprove('');
    setIssues('');
    setIdeas('');
    setRating(5);
    setBugTitle('');
    setBugDescription('');
    setBugScreen('');
    setBugDevice('');
    setBugSeverity('medium');
    setNote('');
  }

  function clearErrorNotice() {
    setNotice((current) => (current?.tone === 'error' ? null : current));
  }

  async function copy(value: string) {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    setNotice({ tone: 'success', message: 'tasks.earn.copied' });
  }

  async function share() {
    if (!fullShareText) return;
    try {
      await Share.share({ message: fullShareText });
    } catch {
      // paylaşım iptal edildi
    }
  }

  async function savePromoImage() {
    const url = task?.imageUrl;
    if (!url) return;
    setNotice(null);
    if (Platform.OS === 'web') {
      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'sigo-instagram-story.jpg';
        anchor.target = '_blank';
        anchor.rel = 'noopener';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setNotice({ tone: 'success', message: 'tasks.earn.instagram.imageSaved' });
      } catch {
        setNotice({ tone: 'error', message: 'tasks.earn.instagram.imageSaveFailed' });
      }
      return;
    }
    try {
      const FileSystem = await import('expo-file-system/legacy');
      const Sharing = await import('expo-sharing');
      const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
      const target = `${directory}sigo-instagram-story.jpg`;
      const downloaded = await FileSystem.downloadAsync(url, target);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloaded.uri, {
          mimeType: 'image/jpeg',
          dialogTitle: t('tasks.earn.instagram.saveImage'),
          UTI: 'public.jpeg',
        });
        setNotice({ tone: 'success', message: 'tasks.earn.instagram.imageReady' });
      } else {
        await Share.share({ url: downloaded.uri, message: fullShareText });
      }
    } catch {
      try {
        await Share.share({ url, message: fullShareText });
      } catch {
        setNotice({ tone: 'error', message: 'tasks.earn.instagram.imageSaveFailed' });
      }
    }
  }

  async function addEvidence(source: 'camera' | 'library' | 'video') {
    if (!task) return;
    setNotice(null);
    try {
      if (source === 'video') {
        const next = await pickTaskEvidenceVideo();
        if (next) setPicked((current) => [...current, next].slice(0, remainingEvidence));
      } else {
        const next = await pickTaskEvidenceImage(source);
        if (next) setPicked((current) => [...current, next].slice(0, remainingEvidence));
      }
    } catch (caught) {
      setNotice({
        tone: 'error',
        message: caught instanceof DataError ? caught.messageKey : 'tasks.earn.error.uploadFailed',
      });
    }
  }

  function removePicked(index: number) {
    setPicked((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function buildPayload() {
    if (!task) {
      return { title: null as string | null, body: null as string | null, form: {} as Record<string, unknown> };
    }
    if (task.code === 'earn_feedback') {
      return {
        title: null,
        body: null,
        form: {
          favorite_feature: favorite.trim(),
          improve: improve.trim(),
          issues: issues.trim(),
          ideas: ideas.trim(),
          rating,
        },
      };
    }
    if (task.code === 'earn_bug_report' || task.code === 'earn_bug_critical') {
      return {
        title: bugTitle.trim(),
        body: bugDescription.trim(),
        form: {
          screen: bugScreen.trim(),
          device: bugDevice.trim() || `${Platform.OS} ${String(Platform.Version)}`,
          severity: bugSeverity,
        },
      };
    }
    return {
      title: null,
      body: note.trim() || null,
      form: task.code === 'earn_instagram_story' ? { platform: 'instagram' } : {},
    };
  }

  function payloadTextLength(payload: ReturnType<typeof buildPayload>): number {
    let total = (payload.body ?? '').trim().length;
    for (const value of Object.values(payload.form)) {
      if (value === null || value === undefined) continue;
      total += String(value).trim().length;
    }
    return total;
  }

  function validateForm(): TranslationKey | null {
    if (!task || !detail) return 'errors.loadFailed';
    if (
      (task.limits.dailySubmissionLimit > 0 && detail.counts.dailySubmitted >= task.limits.dailySubmissionLimit) ||
      (task.limits.monthlySubmissionLimit > 0 && detail.counts.monthlySubmitted >= task.limits.monthlySubmissionLimit) ||
      (task.limits.lifetimeSubmissionLimit > 0 && detail.counts.lifetimeSubmitted >= task.limits.lifetimeSubmissionLimit)
    ) {
      return 'tasks.earn.error.limit';
    }
    if (task.code === 'earn_feedback') {
      if (!favorite.trim() || !improve.trim() || !issues.trim() || !ideas.trim()) {
        return 'tasks.earn.error.formIncomplete';
      }
      if (rating < 1 || rating > 5) return 'tasks.earn.error.ratingRequired';
    }
    if (task.code === 'earn_bug_report' || task.code === 'earn_bug_critical') {
      if (!bugScreen.trim()) return 'tasks.earn.error.formIncomplete';
      if (bugTitle.trim().length < 10) return 'tasks.earn.error.titleRequired';
      if (!bugDescription.trim()) return 'tasks.earn.error.formIncomplete';
    }
    if (task.mode === 'evidence' && !evidenceNeeded) {
      const payload = buildPayload();
      const length = payloadTextLength(payload);
      if (task.limits.minTextLength > 0 && length < task.limits.minTextLength) {
        return 'tasks.earn.error.textShort';
      }
      if (task.limits.maxTextLength > 0 && length > task.limits.maxTextLength) {
        return 'tasks.earn.error.textLong';
      }
    }
    if (task.mode === 'evidence' && !evidenceNeeded && task.requiresEvidence && picked.length === 0) {
      return 'tasks.earn.error.evidenceRequired';
    }
    if (evidenceNeeded && picked.length === 0) {
      return 'tasks.earn.error.evidenceRequired';
    }
    return null;
  }

  async function submit() {
    if (!task || submitting) return;
    const validation = validateForm();
    if (validation) {
      setNotice({ tone: 'error', message: validation });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    const submissionId = evidenceNeeded?.id ?? Crypto.randomUUID();
    const payload = buildPayload();
    const uploaded: EarnEvidenceInput[] = [];
    try {
      for (const item of picked) {
        uploaded.push(await uploadTaskEvidence(submissionId, item));
      }
      if (evidenceNeeded) {
        await addTaskEarnEvidence(submissionId, uploaded);
        setNotice({ tone: 'success', message: 'tasks.earn.evidenceResubmitted' });
      } else {
        const result = await submitTaskEarn({
          taskId: task.id,
          submissionId,
          title: payload.title,
          body: payload.body,
          form: payload.form,
          sharePlatform: task.code === 'earn_instagram_story' ? 'instagram' : null,
          deviceHash: await taskEarnDeviceHash(),
          evidence: uploaded,
        });
        if (result.reward?.credited) {
          setNotice({
            tone: 'success',
            message: 'tasks.earn.rewardCredited',
            params: { coins: result.reward.coins ?? task.rewardCoins },
          });
        } else if (result.reward?.held) {
          setNotice({ tone: 'info', message: 'tasks.earn.rewardHeld' });
        } else {
          setNotice({ tone: 'success', message: 'tasks.earn.submitted' });
        }
      }
      clearForm();
      await load('quiet');
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } catch (caught) {
      await Promise.all(uploaded.map((item) => removeTaskEvidenceObject(item.storagePath)));
      setNotice({
        tone: 'error',
        message: caught instanceof DataError ? caught.messageKey : 'tasks.earn.error.submitFailed',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function claim() {
    if (!task || claiming) return;
    setClaiming(true);
    setNotice(null);
    try {
      const result = await claimTaskEarn(task.id);
      if (result.credited) {
        setNotice({ tone: 'success', message: 'tasks.earn.claimSuccess', params: { coins: result.coins } });
      } else if (result.held) {
        setNotice({ tone: 'info', message: 'tasks.earn.rewardHeld' });
      } else if (result.alreadyClaimed) {
        setNotice({ tone: 'info', message: 'tasks.earn.alreadyClaimed' });
      }
      await load('quiet');
    } catch (caught) {
      setNotice({
        tone: 'error',
        message: caught instanceof DataError ? caught.messageKey : 'tasks.error.claimFailed',
      });
    } finally {
      setClaiming(false);
    }
  }

  async function appeal(submission: EarnSubmission, reason: string) {
    if (appealing) return;
    setAppealing(true);
    setNotice(null);
    try {
      await requestTaskEarnAppeal(submission.id, reason);
      setNotice({ tone: 'success', message: 'tasks.earn.appealSent' });
      await load('quiet');
    } catch (caught) {
      setNotice({
        tone: 'error',
        message: caught instanceof DataError ? caught.messageKey : 'tasks.earn.error.appealFailed',
      });
    } finally {
      setAppealing(false);
    }
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen scroll>
        <BackHeader title={t('tasks.earn.detail.title')} />
        <View style={{ alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxl }}>
          <Ionicons name="lock-closed-outline" size={30} color={colors.coin} />
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('wallet.signInTitle')}
          </AppText>
          <Button label={t('wallet.signIn')} onPress={() => router.push('/login')} />
        </View>
      </Screen>
    );
  }

  if (loading && !detail) {
    return (
      <Screen scroll>
        <BackHeader title={t('tasks.earn.detail.title')} />
        <View style={{ gap: spacing.md }}>
          <View style={{ height: 132, borderRadius: radius.xl, backgroundColor: colors.surface }} />
          <View style={{ height: 180, borderRadius: radius.lg, backgroundColor: colors.surface }} />
          <View style={{ height: 120, borderRadius: radius.lg, backgroundColor: colors.surface }} />
        </View>
      </Screen>
    );
  }

  if (error || !detail || !task) {
    return (
      <Screen scroll>
        <BackHeader title={t('tasks.earn.detail.title')} />
        <View style={{ gap: spacing.md }}>
          <Notice tone="error" message={t(error ?? 'errors.loadFailed')} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load('initial')} />
        </View>
      </Screen>
    );
  }

  const title = earnLocalized(task.title, language, task.code);
  const description = earnLocalized(task.description, language, '');
  const tone = earnStatusTone(
    latest
      ? latest.status === 'rewarded'
        ? 'rewarded'
        : latest.status === 'rejected'
          ? 'rejected'
          : latest.status === 'evidence_needed'
            ? 'evidence_needed'
            : 'under_review'
      : claimed
        ? 'rewarded'
        : task.action === 'claim' && detail.conditionComplete
          ? 'in_progress'
          : 'not_started'
  );
  const statusKey: TranslationKey = latest
    ? latest.status === 'rewarded'
      ? 'tasks.earn.status.rewarded'
      : latest.status === 'rejected'
        ? 'tasks.earn.status.rejected'
        : latest.status === 'evidence_needed'
          ? 'tasks.earn.status.evidenceNeeded'
          : latest.status === 'approved'
            ? 'tasks.earn.status.approved'
            : 'tasks.earn.status.underReview'
    : claimed
      ? 'tasks.earn.status.rewarded'
      : task.action === 'claim' && detail.conditionComplete
        ? 'tasks.earn.status.inProgress'
        : earnStatusLabelKey('not_started');
  const limitReached =
    (task.limits.dailySubmissionLimit > 0 && detail.counts.dailySubmitted >= task.limits.dailySubmissionLimit) ||
    (task.limits.monthlySubmissionLimit > 0 && detail.counts.monthlySubmitted >= task.limits.monthlySubmissionLimit) ||
    (task.limits.lifetimeSubmissionLimit > 0 && detail.counts.lifetimeSubmitted >= task.limits.lifetimeSubmissionLimit);
  const canSubmitNow = task.mode === 'evidence' && !activePending && latest?.status !== 'rewarded';
  const showForm = task.mode === 'evidence' && (evidenceNeeded || (canSubmitNow && !limitReached));
  const cta = task.ctaRoute;
  const submittedRewarded = latest?.status === 'rewarded' || claimed;

  return (
    <Screen scroll scrollRef={scrollRef}>
      <BackHeader title={t('tasks.earn.detail.title')} fallbackHref="/tasks" />

      {notice ? (
        <View style={{ marginBottom: spacing.md }}>
          <Notice
            tone={notice.tone === 'error' ? 'error' : notice.tone === 'info' ? 'info' : 'success'}
            message={t(notice.message, notice.params)}
          />
        </View>
      ) : null}

      <LinearGradient
        colors={[colors.primary, '#3B2F1E']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md, overflow: 'hidden' }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', end: -46, top: -46, width: 150, height: 150, borderRadius: radius.full, backgroundColor: 'rgba(184,134,11,0.22)' }} />
        {task.imageUrl ? (
          <Image source={{ uri: task.imageUrl }} style={{ width: '100%', height: 150, borderRadius: radius.lg }} contentFit="cover" />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 42, height: 42, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={meta?.icon ?? 'sparkles-outline'} size={21} color={meta?.tone ?? colors.coin} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="heading" color={colors.onPrimary} numberOfLines={3}>
              {title}
            </AppText>
            <AppText variant="small" color="rgba(255,255,255,0.65)">
              {t(categoryKey)}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="logo-bitcoin" size={15} color={colors.coin} />
              <AppText variant="title" color={colors.coin}>
                +{formatNumberValue(task.rewardCoins, locale)}
              </AppText>
            </View>
            <Badge label={t(statusKey)} tone={tone} />
          </View>
        </View>
        {description ? (
          <AppText variant="caption" color="rgba(255,255,255,0.8)">
            {description}
          </AppText>
        ) : null}
        {task.endsAt ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="calendar-outline" size={13} color="rgba(255,255,255,0.6)" />
            <AppText variant="small" color="rgba(255,255,255,0.65)">
              {t('tasks.earn.endsAt', { date: new Date(task.endsAt).toLocaleDateString(locale) })}
            </AppText>
          </View>
        ) : null}
      </LinearGradient>

      {steps.length > 0 ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="list-outline" size={17} color={colors.accent} />
            <AppText variant="heading">{t('tasks.earn.detail.howItWorks')}</AppText>
          </View>
          {steps.map((step, index) => (
            <View key={`${index}-${step.slice(0, 12)}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <AppText variant="small" color={colors.accent} style={{ fontWeight: '600' }}>
                  {index + 1}
                </AppText>
              </View>
              <AppText variant="caption" style={{ flex: 1, lineHeight: 20 }}>
                {step}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="speedometer-outline" size={17} color={colors.textSecondary} />
          <AppText variant="heading">{t('tasks.earn.detail.limits')}</AppText>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {task.limits.dailySubmissionLimit > 0 ? (
            <Badge label={t('tasks.earn.detail.dailyLimit', { count: task.limits.dailySubmissionLimit })} tone="neutral" />
          ) : null}
          {task.limits.monthlySubmissionLimit > 0 ? (
            <Badge label={t('tasks.earn.detail.monthlyLimit', { count: task.limits.monthlySubmissionLimit })} tone="neutral" />
          ) : null}
          {task.limits.lifetimeSubmissionLimit > 0 ? (
            <Badge label={t('tasks.earn.detail.lifetimeLimit', { count: task.limits.lifetimeSubmissionLimit })} tone="neutral" />
          ) : null}
          {task.limits.holdHours > 0 ? (
            <Badge label={t('tasks.earn.detail.hold', { hours: task.limits.holdHours })} tone="warning" />
          ) : null}
          {task.requiresEvidence ? <Badge label={t('tasks.earn.detail.evidenceRequired')} tone="accent" /> : null}
          {task.limits.maxEvidenceCount > 0 ? (
            <Badge label={t('tasks.earn.detail.maxEvidence', { count: task.limits.maxEvidenceCount })} tone="neutral" />
          ) : null}
        </View>
        {detail.counts.lifetimeSubmitted > 0 ? (
          <AppText variant="small" color={colors.muted}>
            {t('tasks.earn.detail.submittedCount', { count: detail.counts.lifetimeSubmitted })}
          </AppText>
        ) : null}
        {limitReached ? <Notice tone="info" message={t('tasks.earn.limitReachedInfo')} /> : null}
      </Card>

      {task.code === 'earn_instagram_story' ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="logo-instagram" size={18} color="#E1306C" />
            <AppText variant="heading">{t('tasks.earn.instagram.promoTitle')}</AppText>
          </View>

          <LinearGradient
            colors={['#1E1B4B', '#0B1020']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: radius.lg, padding: spacing.xl, alignItems: 'center', gap: spacing.sm, overflow: 'hidden' }}
          >
            <Image
              source={require('../../../assets/images/sigo-logo.png')}
              style={{ width: 88, height: 88, borderRadius: 24 }}
              contentFit="contain"
            />
            <AppText variant="heading" color="#FFFFFF" style={{ fontSize: 24, fontWeight: '700' }}>
              SigoChat
            </AppText>
            <AppText variant="caption" color="rgba(255,255,255,0.75)" style={{ textAlign: 'center' }}>
              {t('tasks.earn.instagram.promoBody')}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs }}>
              <Ionicons name="sparkles" size={14} color={colors.coin} />
              <AppText variant="small" color={colors.coin}>
                {t('tasks.earn.instagram.promoTagline')}
              </AppText>
            </View>
          </LinearGradient>

          <AppText variant="small" color={colors.textSecondary}>
            {t('tasks.earn.instagram.assetHint')}
          </AppText>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label={t('tasks.earn.instagram.copyText')} variant="secondary" onPress={() => void copy(fullShareText)} style={{ flex: 1, height: 40 }} />
            <Button label={t('tasks.earn.instagram.share')} onPress={() => void share()} style={{ flex: 1, height: 40 }} />
          </View>

          {task.imageUrl ? (
            <Button
              label={t('tasks.earn.instagram.saveImage')}
              variant="secondary"
              onPress={() => void savePromoImage()}
              style={{ height: 40 }}
            />
          ) : null}

          <View style={{ backgroundColor: colors.surfaceStrong, borderRadius: radius.md, padding: spacing.md, gap: 4 }}>
            <AppText variant="small" color={colors.textSecondary}>
              {t('tasks.earn.instagram.campaignText')}
            </AppText>
            <AppText variant="caption">{shareText}</AppText>
            <AppText variant="small" color={colors.accent}>
              {appLink}
            </AppText>
          </View>

          <View style={{ gap: 6 }}>
            <AppText variant="small" color={colors.warning}>
              {t('tasks.earn.instagram.story24')}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {t('tasks.earn.instagram.viewsNote')}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {t('tasks.earn.instagram.duplicateNote')}
            </AppText>
          </View>
        </Card>
      ) : null}

      {task.category === 'referral' ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="people-outline" size={18} color={colors.success} />
            <AppText variant="heading">{t('tasks.earn.referral.title')}</AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('tasks.earn.referral.body')}
          </AppText>
          {invite?.code ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surfaceStrong, borderRadius: radius.md, padding: spacing.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="small" color={colors.muted}>
                  {t('tasks.earn.referral.code')}
                </AppText>
                <AppText variant="heading">{invite.code}</AppText>
              </View>
              <Pressable accessibilityRole="button" onPress={() => void copy(invite.code ?? '')} hitSlop={8}>
                <Ionicons name="copy-outline" size={20} color={colors.accent} />
              </Pressable>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label={t('tasks.earn.referral.copyLink')} variant="secondary" onPress={() => void copy(appLink)} style={{ flex: 1, height: 40 }} />
            <Button label={t('tasks.earn.referral.share')} onPress={() => void share()} style={{ flex: 1, height: 40 }} />
          </View>
          <Button label={t('tasks.earn.referral.open')} variant="secondary" onPress={() => router.push('/invite')} />
          <AppText variant="small" color={colors.muted}>
            {t('tasks.earn.referral.rules')}
          </AppText>
        </Card>
      ) : null}

      {task.code === 'earn_feedback' && showForm ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.warning} />
            <AppText variant="heading">{t('tasks.earn.feedback.title')}</AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.md }}>
            <Ionicons name="information-circle" size={16} color={colors.accent} style={{ marginTop: 1 }} />
            <AppText variant="small" color={colors.accent} style={{ flex: 1 }}>
              {t('tasks.earn.feedback.storeNote')}
            </AppText>
          </View>
          <Field label={t('tasks.earn.feedback.favorite')} value={favorite} onChangeText={setFavorite} placeholder={t('tasks.earn.feedback.favoritePlaceholder')} multiline maxLength={500} />
          <Field label={t('tasks.earn.feedback.improve')} value={improve} onChangeText={setImprove} placeholder={t('tasks.earn.feedback.improvePlaceholder')} multiline maxLength={500} />
          <Field label={t('tasks.earn.feedback.issues')} value={issues} onChangeText={setIssues} placeholder={t('tasks.earn.feedback.issuesPlaceholder')} multiline maxLength={500} />
          <Field label={t('tasks.earn.feedback.ideas')} value={ideas} onChangeText={setIdeas} placeholder={t('tasks.earn.feedback.ideasPlaceholder')} multiline maxLength={500} />
          <RatingPicker value={rating} onChange={setRating} />
        </Card>
      ) : null}

      {(task.code === 'earn_bug_report' || task.code === 'earn_bug_critical') && showForm ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="bug-outline" size={18} color={colors.danger} />
            <AppText variant="heading">{t('tasks.earn.bug.title')}</AppText>
          </View>
          <Field label={t('tasks.earn.bug.titleLabel')} value={bugTitle} onChangeText={(value) => { setBugTitle(value); clearErrorNotice(); }} placeholder={t('tasks.earn.bug.titlePlaceholder')} maxLength={120} />
          <Field label={t('tasks.earn.bug.description')} value={bugDescription} onChangeText={(value) => { setBugDescription(value); clearErrorNotice(); }} placeholder={t('tasks.earn.bug.descriptionPlaceholder')} multiline maxLength={3000} />
          <Field label={t('tasks.earn.bug.screen')} value={bugScreen} onChangeText={(value) => { setBugScreen(value); clearErrorNotice(); }} placeholder={t('tasks.earn.bug.screenPlaceholder')} maxLength={120} />
          <Field label={t('tasks.earn.bug.device')} value={bugDevice} onChangeText={(value) => { setBugDevice(value); clearErrorNotice(); }} placeholder={Device.modelName ?? `${Platform.OS} ${String(Platform.Version)}`} maxLength={120} />
          <SeverityPicker value={bugSeverity} onChange={setBugSeverity} />
          <AppText variant="small" color={colors.muted}>
            {t('tasks.earn.bug.duplicateNote')}
          </AppText>
        </Card>
      ) : null}

      {showForm ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="attach-outline" size={18} color={colors.accent} />
            <AppText variant="heading">{t('tasks.earn.detail.evidenceTitle')}</AppText>
            {maxEvidence > 0 ? <Badge label={`${existingEvidence + picked.length}/${maxEvidence}`} tone="neutral" /> : null}
          </View>

          {evidenceNeeded ? <Notice tone="info" message={t('tasks.earn.detail.evidenceNeededInfo')} /> : null}

          <AppText variant="small" color={colors.textSecondary}>
            {t('tasks.earn.detail.evidenceHint')}
          </AppText>

          {picked.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              {picked.map((item, index) => (
                <View key={`${item.uri}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surfaceStrong, borderRadius: radius.md, padding: spacing.sm }}>
                  {item.kind === 'image' ? (
                    <Image source={{ uri: item.uri }} style={{ width: 52, height: 52, borderRadius: radius.sm }} contentFit="cover" />
                  ) : (
                    <View style={{ width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="videocam-outline" size={22} color={colors.accent} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="small" style={{ fontWeight: '600' }}>
                      {item.kind === 'image' ? t('tasks.earn.detail.evidenceImage') : t('tasks.earn.detail.evidenceVideo')}
                    </AppText>
                    <AppText variant="small" color={colors.muted}>
                      {t('tasks.earn.detail.evidenceSize', { size: (item.sizeBytes / (1024 * 1024)).toFixed(1) })}
                    </AppText>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => removePicked(index)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={19} color={colors.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {task.evidenceKinds.includes('image') ? (
              <>
                <Button label={t('tasks.earn.detail.takePhoto')} variant="secondary" onPress={() => void addEvidence('camera')} style={{ flex: 1, height: 42 }} disabled={picked.length >= remainingEvidence} />
                <Button label={t('tasks.earn.detail.chooseImage')} variant="secondary" onPress={() => void addEvidence('library')} style={{ flex: 1, height: 42 }} disabled={picked.length >= remainingEvidence} />
              </>
            ) : null}
            {task.evidenceKinds.includes('video') ? (
              <Button label={t('tasks.earn.detail.chooseVideo')} variant="secondary" onPress={() => void addEvidence('video')} style={{ flex: 1, height: 42 }} disabled={picked.length >= remainingEvidence} />
            ) : null}
          </View>

          {picked.length >= remainingEvidence && maxEvidence > 0 ? (
            <AppText variant="small" color={colors.muted}>
              {t('tasks.earn.detail.evidenceLimitReached')}
            </AppText>
          ) : null}

          {task.code !== 'earn_feedback' && task.code !== 'earn_bug_report' && task.code !== 'earn_bug_critical' ? (
            <Field
              label={t('tasks.earn.detail.note')}
              value={note}
              onChangeText={(value) => { setNote(value); clearErrorNotice(); }}
              placeholder={t('tasks.earn.detail.notePlaceholder')}
              multiline
              maxLength={1000}
            />
          ) : null}

          {notice?.tone === 'error' ? (
            <Notice tone="error" message={t(notice.message, notice.params)} />
          ) : null}

          <Button label={evidenceNeeded ? t('tasks.earn.detail.addEvidence') : t('tasks.earn.detail.submit')} loading={submitting} onPress={() => void submit()} />
        </Card>
      ) : null}

      {task.action === 'claim' && !submittedRewarded ? (
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name={detail.conditionComplete ? 'checkmark-circle-outline' : 'ellipse-outline'} size={18} color={detail.conditionComplete ? colors.success : colors.muted} />
            <AppText variant="heading">{t('tasks.earn.detail.conditionTitle')}</AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {detail.conditionComplete ? t('tasks.earn.detail.conditionComplete') : t('tasks.earn.detail.conditionIncomplete')}
          </AppText>
          {cta ? (
            <Button label={earnLocalized(task.ctaLabel, language, t('common.continue'))} variant="secondary" onPress={() => router.push(cta as Href)} />
          ) : null}
          <Button
            label={t('tasks.earn.claim')}
            loading={claiming}
            disabled={!detail.conditionComplete}
            onPress={() => void claim()}
          />
        </Card>
      ) : null}

      {latest ? (
        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="document-text-outline" size={17} color={colors.muted} />
            <AppText variant="title">{t('tasks.earn.detail.latestSubmission')}</AppText>
          </View>
          <StatusCard
            submission={latest}
            holdHours={task.limits.holdHours}
            allowAppeal={allowAppeal}
            onAppeal={(reason) => appeal(latest, reason)}
            appealing={appealing}
          />
        </View>
      ) : null}

      {detail.submissions.length > 1 ? (
        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <AppText variant="title">{t('tasks.earn.detail.pastSubmissions')}</AppText>
          {detail.submissions.slice(1).map((submission) => (
            <View key={submission.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md }}>
              <Ionicons name="document-outline" size={16} color={colors.muted} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="small" style={{ fontWeight: '600' }}>
                  {t('tasks.earn.submissionTitle', { attempt: submission.attemptNo })}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {t(`tasks.earn.submissionStatus.${submission.status}` as TranslationKey)} ·{' '}
                  {new Date(submission.submittedAt).toLocaleDateString(locale)}
                  {submission.decisionReason ? ` · ${submission.decisionReason}` : ''}
                </AppText>
              </View>
              {submission.coinsAwarded > 0 ? <Badge label={`+${submission.coinsAwarded}`} tone="success" /> : null}
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: spacing.lg }}>
        <EarnPolicyNoticeInline />
      </View>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}

function EarnPolicyNoticeInline() {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: spacing.md }}>
      <Ionicons name="shield-checkmark-outline" size={17} color={colors.warning} style={{ marginTop: 1 }} />
      <AppText variant="small" color={colors.warning} style={{ flex: 1 }}>
        {t('tasks.earn.fraudWarning')}
      </AppText>
    </View>
  );
}
