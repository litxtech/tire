import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { adminErrorMessage } from '@/features/admin/api';
import {
  moderateRoomVoice,
  type RoomVoiceAdminAction,
  type RoomVoiceAdminResult,
} from './adminModeration';
import { roomVoiceDisplayName, type RoomVoiceParticipant } from './types';

/**
 * Sesli sohbet içi yönetici moderasyon sayfası (alt panel).
 *
 * Yönetici bir katılımcıya basılı tuttuğunda açılır: Sessize al / Sesini aç,
 * Odadan at (10 dk giriş engeli) ve Hesabı banla (süreli/kalıcı + gerekçe).
 * Sunucu yanıtındaki taze katılımcı listesi `onDone` ile hemen mağazaya yazılır.
 */

const BAN_PRESETS: { key: TranslationKey; hours: number }[] = [
  { key: 'roomVoice.adminDuration1h', hours: 1 },
  { key: 'roomVoice.adminDuration6h', hours: 6 },
  { key: 'roomVoice.adminDuration24h', hours: 24 },
  { key: 'roomVoice.adminDuration7d', hours: 168 },
  { key: 'roomVoice.adminDuration30d', hours: 720 },
];

type SheetMode = 'menu' | 'ban';
type BanMode = 'timed' | 'permanent';

interface RoomVoiceAdminSheetProps {
  visible: boolean;
  conversationId: string;
  target: RoomVoiceParticipant | null;
  onClose: () => void;
  onDone: (result: RoomVoiceAdminResult, target: RoomVoiceParticipant) => void;
}

export function RoomVoiceAdminSheet({
  visible,
  conversationId,
  target,
  onClose,
  onDone,
}: RoomVoiceAdminSheetProps) {
  if (!visible || !target) return null;
  return (
    <RoomVoiceAdminSheetContent
      key={target.user_id}
      conversationId={conversationId}
      target={target}
      onClose={onClose}
      onDone={onDone}
    />
  );
}

function RoomVoiceAdminSheetContent({
  conversationId,
  target,
  onClose,
  onDone,
}: Omit<RoomVoiceAdminSheetProps, 'visible' | 'target'> & {
  target: RoomVoiceParticipant;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<SheetMode>('menu');
  const [busyAction, setBusyAction] = useState<RoomVoiceAdminAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [banReason, setBanReason] = useState('');

  const busy = busyAction !== null;
  const name = roomVoiceDisplayName(target);

  const run = async (
    action: RoomVoiceAdminAction,
    options?: { durationHours?: number | null; reason?: string | null }
  ) => {
    if (!target || busy) return;
    setBusyAction(action);
    setError(null);
    try {
      const raw = await moderateRoomVoice({
        conversationId,
        userId: target.user_id,
        action,
        durationHours: options?.durationHours ?? null,
        reason: options?.reason ?? null,
      });
      onDone(raw, target);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusyAction(null);
    }
  };

  const close = () => {
    if (busy) return;
    onClose();
  };

  const submitBan = () => {
    if (!target || busy) return;
    const reason = banReason.trim();
    if (reason.length < 3) {
      setError(t('roomVoice.adminBanReasonRequired'));
      return;
    }
    void run('ban', {
      durationHours: banMode === 'timed' ? banHours : null,
      reason,
    });
  };

  const canAct = Boolean(target);

  const mutesByAdmin = target.muted_by_admin === true;

  return (
    <Modal visible={canAct} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.root}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomVoice.adminClose')}
          onPress={close}
          style={styles.backdrop}
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <AppText variant="heading" color={colors.text} numberOfLines={1}>
                {mode === 'ban' ? t('roomVoice.adminBanTitle', { name }) : t('roomVoice.adminSheetTitle')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                {mode === 'ban'
                  ? t('roomVoice.adminSheetSubtitle', { name })
                  : t('roomVoice.adminSheetSubtitle', { name })}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('roomVoice.adminClose')}
              onPress={close}
              disabled={busy}
              hitSlop={8}
              style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.75 } : null]}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          {mode === 'menu' ? (
            <ScrollView
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ gap: spacing.sm }}
              showsVerticalScrollIndicator={false}
            >
              <ActionRow
                icon={mutesByAdmin ? 'mic-outline' : 'mic-off-outline'}
                title={mutesByAdmin ? t('roomVoice.adminUnmute') : t('roomVoice.adminMute')}
                caption={mutesByAdmin ? t('roomVoice.adminUnmuteCaption') : t('roomVoice.adminMuteCaption')}
                tone="accent"
                busy={busyAction === (mutesByAdmin ? 'unmute' : 'mute')}
                disabled={busy}
                onPress={() => void run(mutesByAdmin ? 'unmute' : 'mute')}
              />
              <ActionRow
                icon="exit-outline"
                title={t('roomVoice.adminKick')}
                caption={t('roomVoice.adminKickCaption')}
                tone="warning"
                busy={busyAction === 'kick'}
                disabled={busy}
                onPress={() => void run('kick')}
              />
              <ActionRow
                icon="ban-outline"
                title={t('roomVoice.adminBan')}
                caption={t('roomVoice.adminBanCaption')}
                tone="danger"
                busy={false}
                disabled={busy}
                onPress={() => {
                  setError(null);
                  setMode('ban');
                }}
              />
              {error ? (
                <View style={styles.errorBox}>
                  <AppText variant="small" color={colors.danger} style={{ textAlign: 'center' }}>
                    {error}
                  </AppText>
                </View>
              ) : null}
            </ScrollView>
          ) : (
            <ScrollView
              style={{ maxHeight: 480 }}
              contentContainerStyle={{ gap: spacing.md }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View>
                <AppText variant="small" color={colors.textSecondary} style={styles.label}>
                  {t('roomVoice.adminBanDuration')}
                </AppText>
                <View style={styles.chipRow}>
                  <ModeChip
                    label={t('roomVoice.adminBanTimed')}
                    active={banMode === 'timed'}
                    disabled={busy}
                    onPress={() => {
                      setBanMode('timed');
                      setError(null);
                    }}
                  />
                  <ModeChip
                    label={t('roomVoice.adminBanPermanent')}
                    active={banMode === 'permanent'}
                    disabled={busy}
                    onPress={() => {
                      setBanMode('permanent');
                      setError(null);
                    }}
                  />
                </View>
              </View>

              {banMode === 'timed' ? (
                <View style={styles.chipRow}>
                  {BAN_PRESETS.map((preset) => (
                    <ModeChip
                      key={preset.hours}
                      label={t(preset.key)}
                      active={banHours === preset.hours}
                      disabled={busy}
                      onPress={() => setBanHours(preset.hours)}
                    />
                  ))}
                </View>
              ) : null}

              <View
                style={[
                  styles.noteBox,
                  banMode === 'permanent' ? styles.noteBoxDanger : styles.noteBoxWarning,
                ]}
              >
                <AppText
                  variant="small"
                  color={banMode === 'permanent' ? colors.danger : colors.warning}
                >
                  {banMode === 'permanent'
                    ? t('roomVoice.adminBanPermanentNote')
                    : t('roomVoice.adminBanTimedNote')}
                </AppText>
              </View>

              <View>
                <AppText variant="small" color={colors.textSecondary} style={styles.label}>
                  {t('roomVoice.adminBanReason')}
                </AppText>
                <TextInput
                  value={banReason}
                  onChangeText={(value) => {
                    setBanReason(value);
                    if (error) setError(null);
                  }}
                  editable={!busy}
                  multiline
                  maxLength={500}
                  placeholder={t('roomVoice.adminBanReasonPlaceholder')}
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  textAlignVertical="top"
                />
              </View>

              <AppText variant="small" color={colors.muted}>
                {t('roomVoice.adminBanNote')}
              </AppText>

              {error ? (
                <View style={styles.errorBox}>
                  <AppText variant="small" color={colors.danger} style={{ textAlign: 'center' }}>
                    {error}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.footerRow}>
                <Button
                  variant="secondary"
                  label={t('roomVoice.adminCancel')}
                  onPress={() => {
                    if (busy) return;
                    setError(null);
                    setMode('menu');
                  }}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
                <Button
                  variant="danger"
                  label={
                    banMode === 'timed'
                      ? t('roomVoice.adminBanSubmitTimed')
                      : t('roomVoice.adminBanSubmitPermanent')
                  }
                  onPress={submitBan}
                  loading={busyAction === 'ban'}
                  disabled={busy}
                  style={{ flex: 1 }}
                />
              </View>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ActionRow({
  icon,
  title,
  caption,
  tone,
  busy,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  caption: string;
  tone: 'accent' | 'warning' | 'danger';
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const toneColor =
    tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.accent;
  const toneSoft =
    tone === 'danger' ? colors.dangerSoft : tone === 'warning' ? colors.warningSoft : colors.accentSoft;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={caption}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        pressed ? { opacity: 0.82 } : null,
        disabled && !busy ? { opacity: 0.55 } : null,
      ]}
    >
      <View style={[styles.actionIcon, { backgroundColor: toneSoft }]}>
        {busy ? (
          <ActivityIndicator size="small" color={toneColor} />
        ) : (
          <Ionicons name={icon} size={20} color={toneColor} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" color={colors.text} style={{ fontWeight: '700' }}>
          {title}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
          {caption}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

function ModeChip({
  label,
  active,
  disabled,
  onPress,
}: {
  label: string;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.chipActive : null,
        pressed ? { opacity: 0.85 } : null,
        disabled ? { opacity: 0.6 } : null,
      ]}
    >
      <AppText
        variant="small"
        color={active ? colors.primary : colors.textSecondary}
        style={{ fontWeight: active ? '700' : '600' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.lobbyFadeStrong,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: colors.border,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      gap: spacing.md,
    },
    handle: {
      alignSelf: 'center',
      width: 42,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    closeButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      fontWeight: '700',
      marginBottom: spacing.xs,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    noteBox: {
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
    },
    noteBoxWarning: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warning,
    },
    noteBoxDanger: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.danger,
    },
    input: {
      minHeight: 88,
      maxHeight: 160,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceStrong,
      color: colors.text,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 14,
    },
    errorBox: {
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.danger,
    },
    footerRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
  })
);
