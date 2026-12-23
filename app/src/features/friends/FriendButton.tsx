import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  cancelFriendRequest,
  fetchFriendState,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendships,
} from './api';
import type { FriendState } from './types';

interface FriendButtonProps {
  targetUserId: string;
  /** Görüntüleyici kenar çubuğu için yalnızca simge. */
  variant?: 'full' | 'icon';
  onChange?: (state: FriendState) => void;
  /** Özel konteyner stili (örn. profil önizleme kartı). */
  containerStyle?: object;
  /** Önizleme kartı gibi sabit yükseklik gereken yerlerde gelen isteği
   * açıklama satırı olmadan iki butonla tek satırda gösterir. */
  compact?: boolean;
}

const PILL_BUTTON_STYLE = {
  height: 50,
  borderRadius: 25,
};

export function FriendButton({
  targetUserId,
  variant = 'full',
  onChange,
  containerStyle,
  compact = false,
}: FriendButtonProps) {
  const { t } = useI18n();
  const [state, setState] = useState<FriendState | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchFriendState(targetUserId)
      .then((result) => {
        if (!active) return;
        setState(result.state);
        setRequestId(result.requestId);
        onChange?.(result.state);
      })
      .catch(() => active && setState('none'));
    const unsubscribe = subscribeFriendships(() => {
      fetchFriendState(targetUserId)
        .then((result) => {
          if (!active) return;
          setState(result.state);
          setRequestId(result.requestId);
          onChange?.(result.state);
        })
        .catch(() => undefined);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [targetUserId, onChange]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const message =
        error instanceof Error && error.message.startsWith('friends.')
          ? t(error.message as TranslationKey)
          : t('friends.errors.generic');
      Alert.alert(t('friends.title'), message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd() {
    await run(async () => {
      const result = await sendFriendRequest(targetUserId);
      setState(result.state);
      setRequestId(result.requestId);
      onChange?.(result.state);
    });
  }

  async function handleAccept(accept: boolean) {
    if (!requestId) return;
    await run(async () => {
      const result = await respondFriendRequest(requestId, accept);
      setState(result.state);
      onChange?.(result.state);
    });
  }

  function handleRemoveOrCancel() {
    const friends = state === 'friends';
    Alert.alert(
      t(friends ? 'friends.removeTitle' : 'friends.cancelTitle'),
      t(friends ? 'friends.removeBody' : 'friends.cancelBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t(friends ? 'friends.remove' : 'friends.cancelRequest'),
          style: 'destructive',
          onPress: () =>
            void run(async () => {
              if (friends) await removeFriend(targetUserId);
              else await cancelFriendRequest(targetUserId);
              setState('none');
              setRequestId(null);
              onChange?.('none');
            }),
        },
      ]
    );
  }

  if (state === null) {
    return variant === 'icon' ? (
      <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="small" color={colors.muted} />
      </View>
    ) : (
      <View style={containerStyle}>
        <Button label={t('common.loading')} loading disabled style={PILL_BUTTON_STYLE} />
      </View>
    );
  }

  if (state === 'self' || state === 'blocked') return null;

  if (variant === 'icon') {
    const icon =
      state === 'friends' ? 'people' : state === 'outgoing' ? 'time-outline' : state === 'incoming' ? 'person-add' : 'person-add-outline';
    const onPress =
      state === 'none'
        ? handleAdd
        : state === 'incoming'
          ? () => handleAccept(true)
          : handleRemoveOrCancel;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(state === 'friends' ? 'friends.friends' : 'friends.add')}
        disabled={busy}
        onPress={onPress}
        style={{
          width: 44,
          height: 44,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0,0,0,0.45)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.16)',
        }}
      >
        {busy ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons name={icon} size={22} color={state === 'friends' ? colors.lobbyLive : '#FFFFFF'} />
        )}
      </Pressable>
    );
  }

  if (state === 'incoming') {
    if (compact) {
      return (
        <View style={[{ flexDirection: 'row', gap: 8 }, containerStyle]}>
          <Button
            label={t('friends.accept')}
            loading={busy}
            onPress={() => void handleAccept(true)}
            style={{ flex: 1, ...PILL_BUTTON_STYLE }}
          />
          <Button
            label={t('friends.decline')}
            variant="secondary"
            disabled={busy}
            onPress={() => void handleAccept(false)}
            style={{ flex: 1, ...PILL_BUTTON_STYLE }}
          />
        </View>
      );
    }
    return (
      <View style={[{ gap: 6 }, containerStyle]}>
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {t('friends.wantsToAddYou')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            label={t('friends.accept')}
            loading={busy}
            onPress={() => void handleAccept(true)}
            style={{ flex: 1, ...PILL_BUTTON_STYLE }}
          />
          <Button
            label={t('friends.decline')}
            variant="secondary"
            disabled={busy}
            onPress={() => void handleAccept(false)}
            style={{ flex: 1, ...PILL_BUTTON_STYLE }}
          />
        </View>
      </View>
    );
  }

  if (state === 'friends') {
    return (
      <View style={[{ flexDirection: 'row', gap: 8 }, containerStyle]}>
        <View
          style={{
            flex: 1,
            height: 50,
            borderRadius: 25,
            backgroundColor: colors.successSoft,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 6,
          }}
        >
          <Ionicons name="checkmark-circle" size={18} color={colors.success} />
          <AppText variant="caption" color={colors.success}>
            {t('friends.friends')}
          </AppText>
        </View>
        <Button
          label={t('friends.remove')}
          variant="secondary"
          disabled={busy}
          onPress={handleRemoveOrCancel}
          style={{ flex: 1, ...PILL_BUTTON_STYLE }}
        />
      </View>
    );
  }

  if (state === 'outgoing') {
    return (
      <View style={containerStyle}>
        <Button
          label={t('friends.requestSent')}
          variant="secondary"
          loading={busy}
          onPress={handleRemoveOrCancel}
          style={PILL_BUTTON_STYLE}
        />
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      <Button label={t('friends.add')} loading={busy} onPress={() => void handleAdd()} style={PILL_BUTTON_STYLE} />
    </View>
  );
}
