import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import { feedPostStatus } from '@/features/admin/labels';
import { InfoBanner, Sheet, StatusBadge } from '@/features/admin/ui';
import { useI18n, type TranslationKey } from '@/i18n';
import type { FeedAdminAccess, HiddenFeedWindow } from '../adminAccess';
import { markFeedDirty } from '../refreshFlag';
import type { FeedPost } from '../types';

type SheetStep = 'menu' | 'remove' | 'delete' | 'review' | 'restore' | 'feed_hide' | 'feed_show' | 'ban';

const BAN_PRESETS: { labelKey: TranslationKey; hours: number | null }[] = [
  { labelKey: 'feedAdmin.ban1Hour', hours: 1 },
  { labelKey: 'feedAdmin.ban6Hours', hours: 6 },
  { labelKey: 'feedAdmin.ban24Hours', hours: 24 },
  { labelKey: 'feedAdmin.ban7Days', hours: 168 },
  { labelKey: 'feedAdmin.ban30Days', hours: 720 },
  { labelKey: 'feedAdmin.banPermanent', hours: null },
];

const STEP_META: Record<
  Exclude<SheetStep, 'menu'>,
  { title: TranslationKey; description: TranslationKey; confirm: TranslationKey; reasonRequired: boolean }
> = {
  remove: {
    title: 'feedAdmin.step.remove.title',
    description: 'feedAdmin.step.remove.description',
    confirm: 'feedAdmin.step.remove.confirm',
    reasonRequired: true,
  },
  delete: {
    title: 'feedAdmin.step.delete.title',
    description: 'feedAdmin.step.delete.description',
    confirm: 'feedAdmin.step.delete.confirm',
    reasonRequired: true,
  },
  review: {
    title: 'feedAdmin.step.review.title',
    description: 'feedAdmin.step.review.description',
    confirm: 'feedAdmin.step.review.confirm',
    reasonRequired: false,
  },
  restore: {
    title: 'feedAdmin.step.restore.title',
    description: 'feedAdmin.step.restore.description',
    confirm: 'feedAdmin.step.restore.confirm',
    reasonRequired: false,
  },
  feed_hide: {
    title: 'feedAdmin.step.feedHide.title',
    description: 'feedAdmin.step.feedHide.description',
    confirm: 'feedAdmin.step.feedHide.confirm',
    reasonRequired: true,
  },
  feed_show: {
    title: 'feedAdmin.step.feedShow.title',
    description: 'feedAdmin.step.feedShow.description',
    confirm: 'feedAdmin.step.feedShow.confirm',
    reasonRequired: true,
  },
  ban: {
    title: 'feedAdmin.step.ban.title',
    description: 'feedAdmin.step.ban.description',
    confirm: 'feedAdmin.step.ban.confirm',
    reasonRequired: true,
  },
};

const STATUS_KEYS: Record<string, TranslationKey> = {
  visible: 'feedAdmin.status.visible',
  under_review: 'feedAdmin.status.underReview',
  removed: 'feedAdmin.status.removed',
  feed_hidden: 'feedAdmin.status.feedHidden',
  deleted: 'feedAdmin.status.deleted',
};

interface FeedAdminSheetProps {
  visible: boolean;
  post: FeedPost | null;
  access: FeedAdminAccess;
  currentUserId: string | null;
  hiddenCount?: number;
  onClose: () => void;
  onPostPatched: (postId: string, patch: Partial<FeedPost>) => void;
  onPostRemoved: (postId: string) => void;
  onPostFeedHidden?: (postId: string) => void;
  onUserBanned: (userId: string) => void;
  onHideWindow: (post: FeedPost) => void;
  onHideUserWindows?: (post: FeedPost) => void;
  onOpenHidden?: () => void;
}

function ActionRow({
  icon,
  label,
  hint,
  tone = 'default',
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  hint?: string;
  tone?: 'default' | 'danger';
  onPress: () => void;
}) {
  const danger = tone === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.actionRow, pressed ? { opacity: 0.75 } : null]}
    >
      <View style={[styles.actionIcon, danger ? { backgroundColor: colors.dangerSoft } : null]}>
        <Ionicons name={icon} size={18} color={danger ? colors.danger : colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" color={danger ? colors.danger : colors.text} style={{ fontWeight: '600' }}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="small" color={colors.textSecondary}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <AppText variant="small" color={colors.muted} style={{ fontWeight: '700', marginTop: spacing.xs }}>
      {children}
    </AppText>
  );
}

export function FeedAdminSheet(props: FeedAdminSheetProps) {
  if (!props.visible || !props.post) return null;
  return <FeedAdminSheetInner key={props.post.id} {...props} post={props.post} />;
}

function FeedAdminSheetInner({
  post,
  access,
  currentUserId,
  hiddenCount = 0,
  onClose,
  onPostPatched,
  onPostRemoved,
  onPostFeedHidden,
  onUserBanned,
  onHideWindow,
  onHideUserWindows,
  onOpenHidden,
}: FeedAdminSheetProps & { post: FeedPost }) {
  const { t } = useI18n();
  const [step, setStep] = useState<SheetStep>('menu');
  const [reason, setReason] = useState('');
  const [banHours, setBanHours] = useState<number | null>(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminFeedHidden, setAdminFeedHidden] = useState<boolean | null>(null);
  const media = post.media[0];
  const thumb = media ? media.thumbUrl ?? (media.kind === 'photo' ? media.url : null) : null;
  const statusMeta = feedPostStatus(post.status);
  const statusKey = STATUS_KEYS[post.status];
  const statusLabel = statusKey ? t(statusKey) : statusMeta.label;
  const canBanTarget = access.canBan && post.userId !== currentUserId;
  const meta = step === 'menu' ? null : STEP_META[step];

  useEffect(() => {
    if (!access.canModerate) return;
    let alive = true;
    adminRpc<{ feed_hidden?: boolean }>('admin_feed_post_detail', { p_post_id: post.id })
      .then((detail) => {
        if (alive) setAdminFeedHidden(Boolean(detail.feed_hidden));
      })
      .catch(() => {
        if (alive) setAdminFeedHidden(false);
      });
    return () => {
      alive = false;
    };
  }, [post.id, access.canModerate]);

  const close = () => {
    if (!busy) onClose();
  };

  const openStep = (next: Exclude<SheetStep, 'menu'>) => {
    setError(null);
    setReason('');
    setStep(next);
  };

  const submit = async () => {
    if (!meta || busy) return;
    const trimmed = reason.trim();
    if (meta.reasonRequired && trimmed.length < 3) {
      setError(t('adminActions.reasonMin'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (step === 'ban') {
        await adminRpc('admin_ban_user', {
          p_user_id: post.userId,
          p_duration_hours: banHours,
          p_reason: trimmed,
        });
        markFeedDirty();
        onUserBanned(post.userId);
        onClose();
        return;
      }
      if (step === 'feed_hide' || step === 'feed_show') {
        await adminRpc('admin_set_feed_post_feed_hidden', {
          p_post_id: post.id,
          p_hidden: step === 'feed_hide',
          p_reason: trimmed || null,
        });
        markFeedDirty();
        if (step === 'feed_hide' && onPostFeedHidden) onPostFeedHidden(post.id);
        onClose();
        return;
      }
      const action = step;
      await adminRpc('admin_set_feed_post_status', {
        p_post_id: post.id,
        p_action: action,
        p_reason: trimmed || null,
      });
      markFeedDirty();
      if (action === 'remove' || action === 'delete') {
        onPostRemoved(post.id);
      } else {
        onPostPatched(post.id, { status: action === 'restore' ? 'visible' : 'under_review' });
      }
      onClose();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  return (
    <Sheet
      visible
      title={
        meta
          ? step === 'ban'
            ? t('feedAdmin.banSheetTitle', { username: post.username })
            : t(meta.title)
          : t('adminActions.title')
      }
      subtitle={
        meta
          ? `@${post.username} · ${t(meta.description)}`
          : `@${post.username} · ${t('adminActions.feedSubtitle')}`
      }
      onClose={close}
      footer={
        meta ? (
          <View style={{ gap: spacing.sm }}>
            {error ? (
              <AppText variant="caption" color={colors.danger}>
                {error}
              </AppText>
            ) : null}
            <Button
              label={busy ? t('adminActions.processing') : t(meta.confirm)}
              variant="danger"
              loading={busy}
              disabled={meta.reasonRequired && reason.trim().length < 3}
              onPress={() => void submit()}
            />
            <Button label={t('common.cancel')} variant="secondary" disabled={busy} onPress={() => setStep('menu')} />
          </View>
        ) : undefined
      }
    >
      {step === 'menu' ? (
        <View style={{ gap: spacing.sm }}>
          <View style={styles.postCard}>
            {thumb ? (
              <Image source={{ uri: thumb }} style={styles.postThumb} contentFit="cover" />
            ) : (
              <View style={[styles.postThumb, styles.postThumbEmpty]}>
                <Ionicons name="image-outline" size={20} color={colors.muted} />
              </View>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppText variant="caption" style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                  @{post.username}
                </AppText>
                <StatusBadge label={statusLabel} tone={statusMeta.tone} />
              </View>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {post.caption || t('feedAdmin.noCaption')}
              </AppText>
            </View>
          </View>

          {access.canModerate ? (
            <>
              <SectionLabel>{t('feedAdmin.sectionModeration')}</SectionLabel>
              {post.status !== 'deleted' && post.status !== 'removed' ? (
                <ActionRow
                  icon="earth-outline"
                  tone="danger"
                  label={t('discoverAdmin.hideGlobalConfirm')}
                  hint={t('feedAdmin.hideGlobalHint')}
                  onPress={() => openStep('remove')}
                />
              ) : null}
              {post.status === 'removed' ? (
                <ActionRow
                  icon="refresh-outline"
                  label={t('feedAdmin.step.restore.title')}
                  hint={t('feedAdmin.restoreHint')}
                  onPress={() => openStep('restore')}
                />
              ) : null}
              {post.status !== 'deleted' && adminFeedHidden === false ? (
                <ActionRow
                  icon="eye-off-outline"
                  label={t('feedAdmin.step.feedHide.confirm')}
                  hint={t('feedAdmin.feedHideHint')}
                  onPress={() => openStep('feed_hide')}
                />
              ) : null}
              {post.status !== 'deleted' && adminFeedHidden === true ? (
                <ActionRow
                  icon="eye-outline"
                  label={t('feedAdmin.step.feedShow.confirm')}
                  hint={t('feedAdmin.feedShowHint')}
                  onPress={() => openStep('feed_show')}
                />
              ) : null}
              {post.status !== 'deleted' && post.status !== 'under_review' && post.status !== 'removed' ? (
                <ActionRow
                  icon="time-outline"
                  label={t('feedAdmin.step.review.confirm')}
                  hint={t('feedAdmin.reviewHint')}
                  onPress={() => openStep('review')}
                />
              ) : null}
              {post.status !== 'deleted' ? (
                <ActionRow
                  icon="close-circle-outline"
                  tone="danger"
                  label={t('feedAdmin.step.delete.title')}
                  hint={t('feedAdmin.deleteHint')}
                  onPress={() => openStep('delete')}
                />
              ) : null}
            </>
          ) : null}

          <SectionLabel>{t('feedAdmin.sectionHidden')}</SectionLabel>
          <ActionRow
            icon="eye-off-outline"
            label={t('feedAdmin.hideSelf')}
            hint={t('feedAdmin.hideSelfHint')}
            onPress={() => {
              onHideWindow(post);
              onClose();
            }}
          />
          {onHideUserWindows ? (
            <ActionRow
              icon="layers-outline"
              label={t('feedAdmin.hideUserWindows')}
              hint={t('feedAdmin.hideUserWindowsHint', { username: post.username })}
              onPress={() => {
                onHideUserWindows(post);
                onClose();
              }}
            />
          ) : null}
          {hiddenCount > 0 && onOpenHidden ? (
            <ActionRow
              icon="albums-outline"
              label={t('feedAdmin.hiddenContentLabel', { count: hiddenCount })}
              hint={t('feedAdmin.hiddenContentHint')}
              onPress={() => {
                onClose();
                onOpenHidden();
              }}
            />
          ) : null}

          {canBanTarget ? (
            <>
              <SectionLabel>{t('feedAdmin.sectionUser')}</SectionLabel>
              <ActionRow
                icon="ban-outline"
                tone="danger"
                label={t('feedAdmin.step.ban.title')}
                hint={t('feedAdmin.banUserHint', { username: post.username })}
                onPress={() => openStep('ban')}
              />
            </>
          ) : null}
        </View>
      ) : null}

      {step === 'ban' ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('feedAdmin.banDuration')}
          </AppText>
          <View style={styles.chipRow}>
            {BAN_PRESETS.map((preset) => {
              const selected = banHours === preset.hours;
              return (
                <Pressable
                  key={preset.labelKey}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={busy}
                  onPress={() => setBanHours(preset.hours)}
                  style={[styles.chip, selected ? styles.chipActive : null]}
                >
                  <AppText variant="caption" color={selected ? colors.onPrimary : colors.text}>
                    {t(preset.labelKey)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {hiddenReasonInput(STEP_META.ban, reason, setReason, busy, t)}
          <InfoBanner>{t('adminActions.auditNote')}</InfoBanner>
        </View>
      ) : null}

      {step !== 'menu' && step !== 'ban' && meta ? (
        <View style={{ gap: spacing.sm }}>
          {hiddenReasonInput(meta, reason, setReason, busy, t)}
          <InfoBanner>{t('adminActions.auditNote')}</InfoBanner>
        </View>
      ) : null}
    </Sheet>
  );
}

function hiddenReasonInput(
  meta: { reasonRequired: boolean },
  reason: string,
  setReason: (value: string) => void,
  busy: boolean,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string
) {
  return (
    <>
      <AppText variant="caption" color={colors.textSecondary}>
        {t(meta.reasonRequired ? 'adminActions.reasonRequired' : 'adminActions.reasonOptional')}
      </AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        editable={!busy}
        placeholder={t('adminActions.reasonPlaceholder')}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={500}
        style={styles.reasonInput}
      />
    </>
  );
}

interface HiddenWindowsSheetProps {
  visible: boolean;
  entries: HiddenFeedWindow[];
  onClose: () => void;
  onRestore: (postId: string) => void;
  onRestoreAll: () => void;
}

export function HiddenWindowsSheet({
  visible,
  entries,
  onClose,
  onRestore,
  onRestoreAll,
}: HiddenWindowsSheetProps) {
  const { t, locale } = useI18n();
  if (!visible) return null;
  const unknownUser = t('common.user').toLocaleLowerCase(locale);
  return (
    <Sheet
      visible
      title={t('feedAdmin.hiddenSheetTitle')}
      subtitle={t('feedAdmin.hiddenSheetSubtitle')}
      onClose={onClose}
      footer={
        entries.length > 0 ? (
          <Button label={t('feedAdmin.restoreAll')} variant="secondary" onPress={onRestoreAll} />
        ) : undefined
      }
    >
      {entries.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {t('feedAdmin.hiddenEmpty')}
        </AppText>
      ) : (
        entries.map((entry) => (
          <View key={entry.id} style={styles.hiddenRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                @{entry.username || unknownUser}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {entry.caption || t('feedAdmin.noCaption')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('feedAdmin.restoreWindowA11y')}
              onPress={() => onRestore(entry.id)}
              style={({ pressed }) => [styles.restoreButton, pressed ? { opacity: 0.75 } : null]}
            >
              <Ionicons name="eye-outline" size={15} color={colors.accent} />
              <AppText variant="caption" color={colors.accent}>
                {t('feedAdmin.restore')}
              </AppText>
            </Pressable>
          </View>
        ))
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  postCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  postThumb: {
    width: 52,
    height: 66,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceStrong,
  },
  postThumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  reasonInput: {
    minHeight: 84,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
  },
  hiddenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  restoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
});
