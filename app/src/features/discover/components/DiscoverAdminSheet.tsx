import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import { InfoBanner, Sheet } from '@/features/admin/ui';
import type { FeedAdminAccess } from '@/features/feed/adminAccess';
import { countryName, getCountry } from '@/features/countries/helpers';
import { useI18n } from '@/i18n';
import type { HiddenDiscoverUser } from '../adminHiddenUsers';
import type { DiscoverUser } from '../types';

type SheetStep = 'menu' | 'global';

const GLOBAL_STEP_META = {
  title: 'Profili herkesten gizle',
  description:
    'Profil tüm kullanıcıların keşfet listelerinden kaldırılır. Hesap kısıtlanmaz; gerekçe zorunludur ve denetim kaydına yazılır.',
  confirm: 'Herkesten gizle',
};

interface DiscoverAdminSheetProps {
  visible: boolean;
  target: DiscoverUser | null;
  access: FeedAdminAccess;
  currentUserId: string | null;
  hiddenCount?: number;
  onClose: () => void;
  onLocalHide: (user: DiscoverUser) => void;
  onGlobalHidden: (userId: string) => void;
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
        <AppText
          variant="body"
          color={danger ? colors.danger : colors.text}
          style={{ fontWeight: '600' }}
        >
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

export function DiscoverAdminSheet(props: DiscoverAdminSheetProps) {
  if (!props.visible || !props.target) return null;
  return <DiscoverAdminSheetInner key={props.target.id} {...props} target={props.target} />;
}

function DiscoverAdminSheetInner({
  target,
  access,
  currentUserId,
  hiddenCount = 0,
  onClose,
  onLocalHide,
  onGlobalHidden,
  onOpenHidden,
}: DiscoverAdminSheetProps & { target: DiscoverUser }) {
  const { language } = useI18n();
  const [step, setStep] = useState<SheetStep>('menu');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const displayName = target.firstName?.trim() || `@${target.username}`;
  const country = getCountry(target.countryCode);
  const canGloballyHide = access.canBan && target.id !== currentUserId;

  const close = () => {
    if (!busy) onClose();
  };

  const openGlobal = () => {
    setError(null);
    setReason('');
    setStep('global');
  };

  const submitGlobal = async () => {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_user_discoverable', {
        p_user_id: target.id,
        p_discoverable: false,
        p_reason: trimmed,
      });
      onGlobalHidden(target.id);
      onClose();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  return (
    <Sheet
      visible
      title={step === 'global' ? GLOBAL_STEP_META.title : 'Yönetici işlemleri'}
      subtitle={
        step === 'global'
          ? `@${target.username} · ${GLOBAL_STEP_META.description}`
          : `@${target.username} · Yönetici yetkisiyle keşfet listesinden doğrudan işlem yap`
      }
      onClose={close}
      footer={
        step === 'global' ? (
          <View style={{ gap: spacing.sm }}>
            {error ? (
              <AppText variant="caption" color={colors.danger}>
                {error}
              </AppText>
            ) : null}
            <Button
              label={busy ? 'İşleniyor…' : GLOBAL_STEP_META.confirm}
              variant="danger"
              loading={busy}
              disabled={reason.trim().length < 3}
              onPress={() => void submitGlobal()}
            />
            <Button
              label="Vazgeç"
              variant="secondary"
              disabled={busy}
              onPress={() => setStep('menu')}
            />
          </View>
        ) : undefined
      }
    >
      {step === 'menu' ? (
        <View style={{ gap: spacing.sm }}>
          <View style={styles.profileCard}>
            {target.avatarUrl ? (
              <Image source={{ uri: target.avatarUrl }} style={styles.avatar} contentFit="cover" />
            ) : (
              <View style={[styles.avatar, styles.avatarEmpty]}>
                <Ionicons name="person-outline" size={20} color={colors.muted} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                {displayName}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                @{target.username}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {country ? countryName(country, language) : '—'}
              </AppText>
            </View>
          </View>

          <SectionLabel>GİZLENEN İÇERİK</SectionLabel>
          <ActionRow
            icon="eye-off-outline"
            label="Sadece benden gizle"
            hint="Yalnızca senin keşfet listenden kaldırır; diğer kullanıcılar görmeye devam eder"
            onPress={() => {
              onLocalHide(target);
              onClose();
            }}
          />
          {canGloballyHide ? (
            <ActionRow
              icon="earth-outline"
              tone="danger"
              label="Herkesten gizle"
              hint="Profil tüm kullanıcıların keşfet listesinden kaldırılır; gerekçe zorunlu"
              onPress={openGlobal}
            />
          ) : null}
          {hiddenCount > 0 && onOpenHidden ? (
            <ActionRow
              icon="albums-outline"
              label={`Gizlenen profiller (${hiddenCount})`}
              hint="Sadece benden gizlediğin profilleri geri göster"
              onPress={() => {
                onClose();
                onOpenHidden();
              }}
            />
          ) : null}
        </View>
      ) : null}

      {step === 'global' ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            İşlem nedeni (zorunlu)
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
          <InfoBanner>
            Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır. Profili keşfette
            yeniden göstermek için kullanıcı yönetiminden geri açabilirsin.
          </InfoBanner>
        </View>
      ) : null}
    </Sheet>
  );
}

interface HiddenDiscoverUsersSheetProps {
  visible: boolean;
  entries: HiddenDiscoverUser[];
  onClose: () => void;
  onRestore: (userId: string) => void;
  onRestoreAll: () => void;
}

export function HiddenDiscoverUsersSheet({
  visible,
  entries,
  onClose,
  onRestore,
  onRestoreAll,
}: HiddenDiscoverUsersSheetProps) {
  if (!visible) return null;
  return (
    <Sheet
      visible
      title="Gizlenen profiller"
      subtitle="Sadece benden gizlediğin keşfet profilleri. Geri gösterdiğinde listende yeniden görünürler."
      onClose={onClose}
      footer={
        entries.length > 0 ? (
          <Button label="Tümünü geri göster" variant="secondary" onPress={onRestoreAll} />
        ) : undefined
      }
    >
      {entries.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Gizlenen profil yok.
        </AppText>
      ) : (
        entries.map((entry) => (
          <View key={entry.id} style={styles.hiddenRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                {entry.displayName || `@${entry.username || 'kullanıcı'}`}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                @{entry.username || 'kullanici'}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Profili geri göster"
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
  profileCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceStrong,
  },
  avatarEmpty: {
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
