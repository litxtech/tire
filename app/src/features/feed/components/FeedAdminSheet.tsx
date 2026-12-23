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
import type { FeedAdminAccess, HiddenFeedWindow } from '../adminAccess';
import { markFeedDirty } from '../refreshFlag';
import type { FeedPost } from '../types';

type SheetStep = 'menu' | 'remove' | 'delete' | 'review' | 'restore' | 'feed_hide' | 'feed_show' | 'ban';

const BAN_PRESETS: { label: string; hours: number | null }[] = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
  { label: 'Kalıcı', hours: null },
];

const STEP_META: Record<Exclude<SheetStep, 'menu'>, { title: string; description: string; confirm: string; reasonRequired: boolean }> = {
  remove: {
    title: 'Gönderiyi herkesten gizle',
    description:
      'Gönderi tüm kullanıcıların akışlarından ve listelerinden gizlenir; kullanıcıya bildirim gönderilmez. Gerekçe zorunludur ve denetim kaydına yazılır.',
    confirm: 'Herkesten gizle',
    reasonRequired: true,
  },
  delete: {
    title: 'Gönderiyi sil',
    description: 'Gönderi kalıcı olarak silinir; bu işlem geri alınamaz. Gerekçe zorunludur.',
    confirm: 'Sil',
    reasonRequired: true,
  },
  review: {
    title: 'İncelemeye al',
    description: 'Gönderi inceleme durumuna alınır; yayından kalkar ve moderasyon kuyruğunda görünür.',
    confirm: 'İncelemeye al',
    reasonRequired: false,
  },
  restore: {
    title: 'Gönderiyi geri yükle',
    description: 'Gönderi yeniden yayına alınır.',
    confirm: 'Geri yükle',
    reasonRequired: false,
  },
  feed_hide: {
    title: 'Gönderiyi akış ve listeden gizle',
    description:
      'Gönderi akıştan ve tüm listelerden gizlenir; kullanıcıya bildirim gitmez, gönderi profilden kalkmaz ve profil kartında görünmeye devam eder. Gerekçe zorunludur.',
    confirm: 'Akış ve listeden gizle',
    reasonRequired: true,
  },
  feed_show: {
    title: 'Gönderiyi akışta göster',
    description:
      'Gönderi akışta ve listelerde yeniden görünür; kullanıcıya bildirim gitmez. Gerekçe zorunludur.',
    confirm: 'Akışta göster',
    reasonRequired: true,
  },
  ban: {
    title: 'Kullanıcıyı banla',
    description: 'Hesap süreli veya kalıcı olarak askıya alınır; oturumlar kapatılır. Gerekçe zorunludur.',
    confirm: 'Banla',
    reasonRequired: true,
  },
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
  const [step, setStep] = useState<SheetStep>('menu');
  const [reason, setReason] = useState('');
  const [banHours, setBanHours] = useState<number | null>(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminFeedHidden, setAdminFeedHidden] = useState<boolean | null>(null);
  const media = post.media[0];
  const thumb = media ? media.thumbUrl ?? (media.kind === 'photo' ? media.url : null) : null;
  const statusMeta = feedPostStatus(post.status);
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
      setError('Gerekçe en az 3 karakter olmalı.');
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
      title={meta ? (step === 'ban' ? `@${post.username} için ban` : meta.title) : 'Yönetici işlemleri'}
      subtitle={
        meta
          ? `@${post.username} · ${meta.description}`
          : `@${post.username} · Yönetici yetkisiyle akıştan doğrudan işlem yap`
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
              label={busy ? 'İşleniyor…' : meta.confirm}
              variant="danger"
              loading={busy}
              disabled={meta.reasonRequired && reason.trim().length < 3}
              onPress={() => void submit()}
            />
            <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={() => setStep('menu')} />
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
                <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
              </View>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {post.caption || 'Açıklamasız gönderi'}
              </AppText>
            </View>
          </View>

          {access.canModerate ? (
            <>
              <SectionLabel>GÖNDERİ MODERASYONU</SectionLabel>
              {post.status !== 'deleted' && post.status !== 'removed' ? (
                <ActionRow
                  icon="earth-outline"
                  tone="danger"
                  label="Herkesten gizle"
                  hint="Tüm kullanıcıların akışlarından ve listelerinden gizlenir; kullanıcıya bildirim gönderilmez"
                  onPress={() => openStep('remove')}
                />
              ) : null}
              {post.status === 'removed' ? (
                <ActionRow
                  icon="refresh-outline"
                  label="Gönderiyi geri yükle"
                  hint="Gönderi herkese yeniden görünür olur"
                  onPress={() => openStep('restore')}
                />
              ) : null}
              {post.status !== 'deleted' && adminFeedHidden === false ? (
                <ActionRow
                  icon="eye-off-outline"
                  label="Akış ve listeden gizle"
                  hint="Akış ve listelerden düşer; kullanıcıya bildirim gitmez, profilden kalkmaz"
                  onPress={() => openStep('feed_hide')}
                />
              ) : null}
              {post.status !== 'deleted' && adminFeedHidden === true ? (
                <ActionRow
                  icon="eye-outline"
                  label="Akışta göster"
                  hint="Gönderi akışta ve listelerde yeniden görünür"
                  onPress={() => openStep('feed_show')}
                />
              ) : null}
              {post.status !== 'deleted' && post.status !== 'under_review' && post.status !== 'removed' ? (
                <ActionRow
                  icon="time-outline"
                  label="İncelemeye al"
                  hint="Yayından alıp moderasyon kuyruğuna taşır"
                  onPress={() => openStep('review')}
                />
              ) : null}
              {post.status !== 'deleted' ? (
                <ActionRow
                  icon="close-circle-outline"
                  tone="danger"
                  label="Gönderiyi sil"
                  hint="Kalıcı olarak silinir; geri alınamaz"
                  onPress={() => openStep('delete')}
                />
              ) : null}
            </>
          ) : null}

          <SectionLabel>GİZLENEN İÇERİK (SADECE BEN)</SectionLabel>
          <ActionRow
            icon="eye-off-outline"
            label="Sadece benden gizle"
            hint="Yalnızca senin akışından kaldırır; gönderi herkese görünür kalır"
            onPress={() => {
              onHideWindow(post);
              onClose();
            }}
          />
          {onHideUserWindows ? (
            <ActionRow
              icon="layers-outline"
              label="Kullanıcının pencerelerini sadece benden gizle"
              hint={`@${post.username} gönderilerini yalnızca kendi akışından gizle`}
              onPress={() => {
                onHideUserWindows(post);
                onClose();
              }}
            />
          ) : null}
          {hiddenCount > 0 && onOpenHidden ? (
            <ActionRow
              icon="albums-outline"
              label={`Gizlenen içerikler (${hiddenCount})`}
              hint="Sadece benden gizlediğin pencereleri geri göster"
              onPress={() => {
                onClose();
                onOpenHidden();
              }}
            />
          ) : null}

          {canBanTarget ? (
            <>
              <SectionLabel>KULLANICI</SectionLabel>
              <ActionRow
                icon="ban-outline"
                tone="danger"
                label="Kullanıcıyı banla"
                hint={`@${post.username} hesabını süreli veya kalıcı askıya al`}
                onPress={() => openStep('ban')}
              />
            </>
          ) : null}
        </View>
      ) : null}

      {step === 'ban' ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Ban süresi
          </AppText>
          <View style={styles.chipRow}>
            {BAN_PRESETS.map((preset) => {
              const selected = banHours === preset.hours;
              return (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={busy}
                  onPress={() => setBanHours(preset.hours)}
                  style={[styles.chip, selected ? styles.chipActive : null]}
                >
                  <AppText variant="caption" color={selected ? colors.onPrimary : colors.text}>
                    {preset.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {hiddenReasonInput(STEP_META.ban, reason, setReason, busy)}
          <InfoBanner>Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır.</InfoBanner>
        </View>
      ) : null}

      {step !== 'menu' && step !== 'ban' && meta ? (
        <View style={{ gap: spacing.sm }}>
          {hiddenReasonInput(meta, reason, setReason, busy)}
          <InfoBanner>Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır.</InfoBanner>
        </View>
      ) : null}
    </Sheet>
  );
}

function hiddenReasonInput(
  meta: { reasonRequired: boolean },
  reason: string,
  setReason: (value: string) => void,
  busy: boolean
) {
  return (
    <>
      <AppText variant="caption" color={colors.textSecondary}>
        {meta.reasonRequired ? 'İşlem nedeni (zorunlu)' : 'İşlem nedeni (isteğe bağlı)'}
      </AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        editable={!busy}
        placeholder="Nedenini kısaca yazın…"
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
  if (!visible) return null;
  return (
    <Sheet
      visible
      title="Sizden gizlenen içerikler"
      subtitle="Sadece benden gizle dediğin gönderiler bu cihazdaki hesabında tutulur. Geri gösterdiğinde akışında yeniden görünürler."
      onClose={onClose}
      footer={
        entries.length > 0 ? (
          <Button label="Tümünü geri göster" variant="secondary" onPress={onRestoreAll} />
        ) : undefined
      }
    >
      {entries.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Gizlenen pencere yok.
        </AppText>
      ) : (
        entries.map((entry) => (
          <View key={entry.id} style={styles.hiddenRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                @{entry.username || 'kullanıcı'}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {entry.caption || 'Açıklamasız gönderi'}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pencereyi geri göster"
              onPress={() => onRestore(entry.id)}
              style={({ pressed }) => [styles.restoreButton, pressed ? { opacity: 0.75 } : null]}
            >
              <Ionicons name="eye-outline" size={15} color={colors.accent} />
              <AppText variant="caption" color={colors.accent}>
                Geri göster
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
