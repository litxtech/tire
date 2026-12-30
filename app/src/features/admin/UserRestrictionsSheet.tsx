import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage, adminRpc } from './api';
import { fmtDateTime } from './format';
import { ChipBar, InfoBanner, Sheet } from './ui';

export interface UserRestrictionsState {
  user_id: string;
  account_status: string;
  message_daily_limit: number | null;
  post_daily_limit: number | null;
  posts_blocked: boolean;
  restrictions_updated_at: string | null;
  messages_today: number;
  posts_today: number;
  day_start: string;
}

type PostMode = 'none' | 'blocked' | 'quota';

export function restrictionSummary(state: UserRestrictionsState | null): {
  message: string;
  post: string;
} {
  if (!state) return { message: '—', post: '—' };
  return {
    message:
      state.message_daily_limit == null
        ? 'Sınırsız'
        : `Günde ${state.message_daily_limit} mesaj (bugün ${state.messages_today})`,
    post: state.posts_blocked
      ? 'Kapalı'
      : state.post_daily_limit == null
        ? 'Sınırsız'
        : `Günde ${state.post_daily_limit} gönderi (bugün ${state.posts_today})`,
  };
}

function Field({ label, hint, children }: PropsWithChildren<{ label: string; hint?: string }>) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      {children}
      {hint ? (
        <AppText variant="small" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

function NumberBox({
  value,
  onChangeText,
  placeholder,
  editable = true,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  editable?: boolean;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      keyboardType="number-pad"
      editable={editable}
      style={{
        height: 46,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        fontSize: 15,
        color: colors.text,
      }}
    />
  );
}

/**
 * Mesaj ve gönderi kısıtlamalarını (günlük kota / gönderi engeli) yükler,
 * düzenlemeye izin verir ve `admin_set_user_restrictions` RPC'siyle kaydeder.
 * Hem kullanıcı detayında hem de aktivite liderleri listesinde kullanılır.
 */
export function UserRestrictionsSheet({
  visible,
  userId,
  username,
  onClose,
  onSaved,
  inline = false,
}: {
  visible: boolean;
  userId: string;
  username: string;
  onClose: () => void;
  onSaved: (message: string) => void;
  inline?: boolean;
}) {
  const [state, setState] = useState<UserRestrictionsState | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [messageEnabled, setMessageEnabled] = useState(false);
  const [messageLimit, setMessageLimit] = useState('10');
  const [postMode, setPostMode] = useState<PostMode>('none');
  const [postLimit, setPostLimit] = useState('1');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const load = async () => {
      await Promise.resolve();
      if (!alive) return;
      setLoading(true);
      setLoadError(null);
      setError(null);
      setReason('');
      setState(null);
      try {
        const result = await adminRpc<UserRestrictionsState>('admin_get_user_restrictions', {
          p_user_id: userId,
        });
        if (!alive) return;
        setState(result);
        setMessageEnabled(result.message_daily_limit != null);
        setMessageLimit(String(result.message_daily_limit ?? 10));
        setPostMode(
          result.posts_blocked ? 'blocked' : result.post_daily_limit != null ? 'quota' : 'none'
        );
        setPostLimit(String(result.post_daily_limit ?? 1));
      } catch (caught) {
        if (alive) setLoadError(adminErrorMessage(caught));
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [visible, userId]);

  const parsedMessage = messageEnabled ? Number(messageLimit) : NaN;
  const parsedPost = postMode === 'quota' ? Number(postLimit) : NaN;
  const messageInvalid =
    messageEnabled &&
    (messageLimit.trim() === '' ||
      !Number.isInteger(parsedMessage) ||
      parsedMessage < 0 ||
      parsedMessage > 10000);
  const postInvalid =
    postMode === 'quota' &&
    (postLimit.trim() === '' ||
      !Number.isInteger(parsedPost) ||
      parsedPost < 0 ||
      parsedPost > 1000);
  const active = messageEnabled || postMode !== 'none';
  const reasonTooShort = active && reason.trim().length < 3;
  const invalid = messageInvalid || postInvalid;

  const close = () => {
    if (!busy) onClose();
  };

  const save = async () => {
    if (busy || loading || loadError) return;
    if (invalid) {
      setError('Kota değerlerini kontrol edin: mesaj 0–10000, gönderi 0–1000 arası tam sayı olmalı.');
      return;
    }
    if (reasonTooShort) {
      setError('Kısıtlama uygulanırken gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_user_restrictions', {
        p_user_id: userId,
        p_message_daily_limit: messageEnabled ? parsedMessage : null,
        p_post_daily_limit: postMode === 'quota' ? parsedPost : null,
        p_posts_blocked: postMode === 'blocked',
        p_reason: reason.trim() || null,
      });
      setBusy(false);
      onSaved('Kısıtlamalar güncellendi ve denetim kaydına yazıldı.');
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  return (
    <Sheet
      visible={visible}
      inline={inline}
      title="Mesaj ve gönderi kısıtı"
      subtitle={`@${username} · Kısıtlar Europe/Istanbul gününe göre sıfırlanır.`}
      onClose={close}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <Button
            label={busy ? 'Kaydediliyor…' : 'Kısıtlamayı uygula'}
            variant={active ? 'danger' : 'primary'}
            loading={busy}
            disabled={busy || loading || Boolean(loadError) || invalid || reasonTooShort}
            onPress={() => void save()}
          />
          <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={close} />
        </View>
      }
    >
      {loading ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="small" color={colors.textSecondary}>
            Mevcut kısıtlamalar yükleniyor…
          </AppText>
        </View>
      ) : loadError ? (
        <InfoBanner tone="danger">{loadError}</InfoBanner>
      ) : (
        <>
          {state ? (
            <InfoBanner>
              {`Bugün kullanım: ${state.messages_today} mesaj, ${state.posts_today} gönderi. ${
                state.restrictions_updated_at
                  ? `Son kısıt güncellemesi: ${fmtDateTime(state.restrictions_updated_at)}.`
                  : 'Henüz kısıt uygulanmamış.'
              }`}
            </InfoBanner>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            <AppText variant="heading">Günlük mesaj kotası</AppText>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: messageEnabled }}
              onPress={() => setMessageEnabled((value) => !value)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 }}
            >
              <Ionicons
                name={messageEnabled ? 'checkbox' : 'square-outline'}
                size={22}
                color={messageEnabled ? colors.accent : colors.muted}
              />
              <AppText variant="small">Mesaj kotası uygula (kapalıysa sınırsız)</AppText>
            </Pressable>
            {messageEnabled ? (
              <Field
                label="Günde en fazla mesaj"
                hint="0 girilirse kullanıcı hiç mesaj gönderemez. Kota dolunca yeni mesaj reddedilir."
              >
                <NumberBox value={messageLimit} onChangeText={setMessageLimit} placeholder="10" />
              </Field>
            ) : null}
          </View>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="heading">Gönderi kısıtı</AppText>
            <ChipBar
              options={[
                { value: 'none', label: 'Kısıt yok' },
                { value: 'blocked', label: 'Gönderi kapalı' },
                { value: 'quota', label: 'Günlük kota' },
              ]}
              value={postMode}
              onChange={(value) =>
                setPostMode(value === 'blocked' ? 'blocked' : value === 'quota' ? 'quota' : 'none')
              }
              scroll={false}
            />
            {postMode === 'blocked' ? (
              <AppText variant="small" color={colors.warning}>
                Kullanıcı hiç gönderi paylaşamaz.
              </AppText>
            ) : null}
            {postMode === 'quota' ? (
              <Field
                label="Günde en fazla gönderi"
                hint="0 girilirse kullanıcı hiç gönderi paylaşamaz."
              >
                <NumberBox value={postLimit} onChangeText={setPostLimit} placeholder="1" />
              </Field>
            ) : null}
          </View>

          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {active ? 'Gerekçe (zorunlu)' : 'Gerekçe (kısıt kaldırma için isteğe bağlı)'}
            </AppText>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Örn. yüksek hacimli istenmeyen mesaj gönderimi…"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={500}
              style={{
                minHeight: 84,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
                fontSize: 15,
                color: colors.text,
                textAlignVertical: 'top',
              }}
            />
          </View>

          <AppText variant="small" color={colors.muted}>
            Tüm değişiklikler gerekçesiyle birlikte yönetici denetim kaydına yazılır. Sıfır değeri
            ilgili eylemi tamamen engeller.
          </AppText>
        </>
      )}
    </Sheet>
  );
}
