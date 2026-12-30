import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  cancelFriendKind,
  cancelFriendRequest,
  fetchFriendState,
  removeFriend,
  respondFriendKind,
  respondFriendRequest,
  sendFriendRequestKind,
  setFriendKind,
  subscribeFriendships,
} from './api';
import { RELATION_COLOR, RELATION_ICON, RELATION_ICON_OUTLINE } from './relationMeta';
import { invalidateProfileRelations } from './relationsCache';
import {
  RELATION_KINDS,
  type FriendKindPendingDirection,
  type FriendState,
  type FriendStateResult,
  type RelationKind,
} from './types';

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
  const [kind, setKind] = useState<RelationKind | null>(null);
  const [pendingKind, setPendingKind] = useState<RelationKind | null>(null);
  const [pendingDirection, setPendingDirection] = useState<FriendKindPendingDirection | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'add' | 'change' | null>(null);

  // Kabul edilmiş ilişkilerde tür her zaman bir değer taşır; eksikse arkadaş say.
  const activeKind: RelationKind = kind ?? 'friend';
  const kindColor = RELATION_COLOR[activeKind];
  const incomingKind = state === 'friends' && pendingDirection === 'incoming' ? pendingKind : null;
  const outgoingKind = state === 'friends' && pendingDirection === 'outgoing' ? pendingKind : null;

  function applyResult(result: FriendStateResult) {
    setState(result.state);
    setRequestId(result.requestId);
    if (result.kind) setKind(result.kind);
    setPendingKind(result.pendingKind);
    setPendingDirection(result.pendingDirection);
    onChange?.(result.state);
  }

  useEffect(() => {
    let active = true;
    fetchFriendState(targetUserId)
      .then((result) => {
        if (!active) return;
        setState(result.state);
        setRequestId(result.requestId);
        setKind(result.kind);
        setPendingKind(result.pendingKind);
        setPendingDirection(result.pendingDirection);
        onChange?.(result.state);
      })
      .catch(() => active && setState('none'));
    const unsubscribe = subscribeFriendships(() => {
      fetchFriendState(targetUserId)
        .then((result) => {
          if (!active) return;
          setState(result.state);
          setRequestId(result.requestId);
          setKind(result.kind);
          setPendingKind(result.pendingKind);
          setPendingDirection(result.pendingDirection);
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

  /** İstek gönderilirken tür seçimi (arkadaş / dost / sevgili). */
  function handleAdd() {
    if (busy) return;
    setSheet('add');
  }

  async function handleSendKind(selected: RelationKind) {
    setSheet(null);
    await run(async () => {
      const result = await sendFriendRequestKind(targetUserId, selected);
      applyResult(result);
    });
  }

  async function handleAccept(accept: boolean) {
    if (!requestId) return;
    await run(async () => {
      const result = await respondFriendRequest(requestId, accept);
      applyResult(result);
    });
  }

  /** Karşı tarafın gönderdiği ilişki türü isteğini yanıtlar (dost / sevgili). */
  async function handleRespondKind(accept: boolean) {
    await run(async () => {
      const result = await respondFriendKind(targetUserId, accept);
      applyResult(result);
      invalidateProfileRelations();
    });
  }

  async function handleChangeKind(selected: RelationKind) {
    setSheet(null);
    if (selected === activeKind) return;
    // Bekleyen kendi tür isteğinin aynı seçeneği tıklanırsa istek geri çekilir.
    if (pendingDirection === 'outgoing' && pendingKind === selected) {
      confirmCancelKind();
      return;
    }
    await run(async () => {
      const result = await setFriendKind(targetUserId, selected);
      applyResult(result);
      invalidateProfileRelations();
    });
  }

  function confirmCancelKind() {
    setSheet(null);
    Alert.alert(t('relations.kindCancelTitle'), t('relations.kindCancelBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('relations.kindCancelConfirm'),
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            const result = await cancelFriendKind(targetUserId);
            applyResult(result);
          }),
      },
    ]);
  }

  function confirmRemove() {
    setSheet(null);
    const friends = state === 'friends';
    Alert.alert(
      t(friends ? 'relations.endTitle' : 'friends.cancelTitle'),
      t(friends ? 'relations.endBody' : 'friends.cancelBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t(friends ? 'relations.endShort' : 'friends.cancelRequest'),
          style: 'destructive',
          onPress: () =>
            void run(async () => {
              if (friends) {
                await removeFriend(targetUserId);
                invalidateProfileRelations();
              } else {
                await cancelFriendRequest(targetUserId);
              }
              setState('none');
              setRequestId(null);
              setKind(null);
              setPendingKind(null);
              setPendingDirection(null);
              onChange?.('none');
            }),
        },
      ]
    );
  }

  function handleRemoveOrCancel() {
    confirmRemove();
  }

  function openChangeSheet() {
    if (busy) return;
    setSheet('change');
  }

  /** Tür seçim sayfası: istek gönderirken ya da kabul edilmiş ilişkide tür değiştirirken. */
  const kindSheet = (
    <BottomSheet
      visible={sheet !== null}
      title={t(sheet === 'change' ? 'relations.changeTitle' : 'relations.addAs')}
      onClose={() => setSheet(null)}
    >
      {sheet === 'change' ? (
        <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.xs }}>
          {t('relations.changeBody')}
        </AppText>
      ) : null}
      {sheet === 'change' && outgoingKind ? (
        <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>
          {t(`relations.kindOutgoing.${outgoingKind}` as TranslationKey)}
        </AppText>
      ) : null}
      {RELATION_KINDS.map((option) => {
        const selected = sheet === 'change' && option === activeKind;
        return (
          <SheetAction
            key={option}
            icon={selected ? RELATION_ICON[option] : RELATION_ICON_OUTLINE[option]}
            label={`${t(`relations.add.${option}` as TranslationKey)}${selected ? ' ✓' : ''}`}
            tone={selected ? 'accent' : 'default'}
            onPress={() =>
              sheet === 'change' ? void handleChangeKind(option) : void handleSendKind(option)
            }
          />
        );
      })}
      {sheet === 'change' && state === 'friends' ? (
        <SheetAction icon="person-remove-outline" label={t('relations.end')} tone="danger" onPress={confirmRemove} />
      ) : null}
    </BottomSheet>
  );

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
      state === 'friends'
        ? incomingKind
          ? 'person-add'
          : outgoingKind
            ? 'time-outline'
            : RELATION_ICON[activeKind]
        : state === 'outgoing'
          ? 'time-outline'
          : state === 'incoming'
            ? 'person-add'
            : 'person-add-outline';
    const onPress =
      state === 'none'
        ? handleAdd
        : state === 'incoming'
          ? () => void handleAccept(true)
          : state === 'outgoing'
            ? handleRemoveOrCancel
            : incomingKind
              ? () => void handleRespondKind(true)
              : outgoingKind
                ? confirmCancelKind
                : openChangeSheet;
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(
            state === 'friends'
              ? incomingKind
                ? (`relations.kindIncoming.${incomingKind}` as TranslationKey)
                : outgoingKind
                  ? (`relations.kindOutgoing.${outgoingKind}` as TranslationKey)
                  : (`relations.kind.${activeKind}` as TranslationKey)
              : 'friends.add'
          )}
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
            <Ionicons
              name={icon}
              size={22}
              color={state === 'friends' ? (activeKind === 'friend' ? colors.lobbyLive : '#FF7AB8') : '#FFFFFF'}
            />
          )}
        </Pressable>
        {kindSheet}
      </>
    );
  }

  if (state === 'incoming') {
    const incomingText = t(`relations.incoming.${activeKind}` as TranslationKey);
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
          {incomingText}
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
    if (incomingKind) {
      const incomingKindText = t(`relations.kindIncoming.${incomingKind}` as TranslationKey);
      if (compact) {
        return (
          <View style={[{ flexDirection: 'row', gap: 8 }, containerStyle]}>
            <Button
              label={t('friends.accept')}
              loading={busy}
              onPress={() => void handleRespondKind(true)}
              style={{ flex: 1, ...PILL_BUTTON_STYLE }}
            />
            <Button
              label={t('friends.decline')}
              variant="secondary"
              disabled={busy}
              onPress={() => void handleRespondKind(false)}
              style={{ flex: 1, ...PILL_BUTTON_STYLE }}
            />
          </View>
        );
      }
      return (
        <View style={[{ gap: 6 }, containerStyle]}>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {incomingKindText}
          </AppText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              label={t('friends.accept')}
              loading={busy}
              onPress={() => void handleRespondKind(true)}
              style={{ flex: 1, ...PILL_BUTTON_STYLE }}
            />
            <Button
              label={t('friends.decline')}
              variant="secondary"
              disabled={busy}
              onPress={() => void handleRespondKind(false)}
              style={{ flex: 1, ...PILL_BUTTON_STYLE }}
            />
          </View>
        </View>
      );
    }
    return (
      <View style={[{ flexDirection: 'row', gap: 8 }, containerStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('relations.changeTitle')}
          accessibilityHint={t('relations.changeBody')}
          disabled={busy}
          onPress={openChangeSheet}
          style={({ pressed }) => ({
            flex: 1,
            height: 50,
            borderRadius: 25,
            backgroundColor: kindColor.bg,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 6,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          {busy ? (
            <ActivityIndicator size="small" color={kindColor.fg} />
          ) : outgoingKind ? (
            <>
              <Ionicons name="time-outline" size={17} color={kindColor.fg} />
              <AppText variant="caption" color={kindColor.fg}>
                {t(`relations.kindOutgoing.${outgoingKind}` as TranslationKey)}
              </AppText>
            </>
          ) : (
            <>
              <Ionicons name={RELATION_ICON[activeKind]} size={17} color={kindColor.fg} />
              <AppText variant="caption" color={kindColor.fg}>
                {t(`relations.kind.${activeKind}` as TranslationKey)}
              </AppText>
              <Ionicons name="chevron-down" size={13} color={kindColor.fg} />
            </>
          )}
        </Pressable>
        <Button
          label={t('relations.endShort')}
          variant="secondary"
          disabled={busy}
          onPress={handleRemoveOrCancel}
          style={{ flex: 1, ...PILL_BUTTON_STYLE }}
        />
        {kindSheet}
      </View>
    );
  }

  if (state === 'outgoing') {
    return (
      <View style={containerStyle}>
        <Button
          label={t(`relations.outgoing.${activeKind}` as TranslationKey)}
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
      <Button label={t('friends.add')} loading={busy} onPress={handleAdd} style={PILL_BUTTON_STYLE} />
      {kindSheet}
    </View>
  );
}
