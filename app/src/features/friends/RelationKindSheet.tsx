import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  cancelFriendKind,
  fetchFriendState,
  removeFriend,
  respondFriendKind,
  setFriendKind,
} from './api';
import { RELATION_ICON, RELATION_ICON_OUTLINE } from './relationMeta';
import { invalidateProfileRelations } from './relationsCache';
import { RELATION_KINDS, type FriendStateResult, type RelationKind } from './types';

export interface RelationKindSheetTarget {
  userId: string;
  kind: RelationKind;
  /** Sheet her açılışta sıfırdan durum çeksin diye oturum anahtarı. */
  session: number;
}

interface RelationKindSheetProps {
  visible: boolean;
  target: RelationKindSheetTarget | null;
  onClose: () => void;
  /** İşlem başarılı olunca sayfada gösterilecek bildirim anahtarı. */
  onNotice?: (messageKey: TranslationKey) => void;
}

/**
 * Dostlar sayfasından ilişki türünü değiştirme paneli: arkadaş / dost / sevgili
 * seçenekleri gösterilir. Tür düşürmeler (sevgili → dost/arkadaş, dost →
 * arkadaş) seçildiği anda uygulanır; yükseltmeler karşı tarafın onayına gider.
 * Karşı taraftan gelen bekleyen tür isteği varsa burada kabul ya da ret
 * edilebilir, kendi gönderdiğin istek seçeneğe tekrar dokununca geri çekilir.
 */
export function RelationKindSheet({ visible, target, onClose, onNotice }: RelationKindSheetProps) {
  const { t } = useI18n();
  return (
    <BottomSheet visible={visible} title={t('relations.changeTitle')} onClose={onClose}>
      {target ? (
        <RelationKindSheetBody
          key={`${target.userId}:${target.session}`}
          target={target}
          onClose={onClose}
          onNotice={onNotice}
        />
      ) : null}
    </BottomSheet>
  );
}

function RelationKindSheetBody({
  target,
  onClose,
  onNotice,
}: {
  target: RelationKindSheetTarget;
  onClose: () => void;
  onNotice?: (messageKey: TranslationKey) => void;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<FriendStateResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Panel her açılışta güncel bekleyen tür bilgisini taze çeker.
  useEffect(() => {
    let active = true;
    fetchFriendState(target.userId)
      .then((result) => {
        if (!active) return;
        setState(result);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target.userId]);

  const activeKind = state?.kind ?? target.kind;
  const incomingKind = state?.pendingDirection === 'incoming' ? state.pendingKind : null;
  const outgoingKind = state?.pendingDirection === 'outgoing' ? state.pendingKind : null;

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      onClose();
    } catch (caught) {
      Alert.alert(
        t('friends.title'),
        t(caught instanceof DataError ? caught.messageKey : 'friends.errors.generic')
      );
    } finally {
      setBusy(false);
    }
  }

  function choose(option: RelationKind) {
    if (busy) return;
    // Mevcut tür seçildi: değişiklik yok.
    if (option === activeKind) {
      onClose();
      return;
    }
    // Kendi gönderdiğin bekleyen isteğin türüne tekrar dokunmak isteği geri çeker.
    if (outgoingKind === option) {
      confirmCancelKind();
      return;
    }
    void run(async () => {
      const result = await setFriendKind(target.userId, option);
      invalidateProfileRelations();
      if (result.kind === option && !result.pendingKind) {
        // Düşürme anında uygulandı (sevgili → dost/arkadaş): yeni tür onaylandı.
        onNotice?.(`relations.friends.${option}` as TranslationKey);
      } else {
        onNotice?.(`relations.kindOutgoing.${option}` as TranslationKey);
      }
    });
  }

  function confirmCancelKind() {
    Alert.alert(t('relations.kindCancelTitle'), t('relations.kindCancelBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('relations.kindCancelConfirm'),
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            await cancelFriendKind(target.userId);
            onNotice?.('friends.requestCancelled');
          }),
      },
    ]);
  }

  function respond(accept: boolean) {
    if (busy) return;
    void run(async () => {
      const result = await respondFriendKind(target.userId, accept);
      invalidateProfileRelations();
      if (accept) {
        onNotice?.(`relations.friends.${result.kind ?? activeKind}` as TranslationKey);
      } else {
        onNotice?.('friends.declined');
      }
    });
  }

  /**
   * İlişkiyi tek taraflı ve anında sonlandırır: sevgili, dost ya da arkadaş
   * fark etmeksizin bağ kopar, kapaktaki ikili karakter kalkar ve tür istekleri
   * temizlenir. Karşı tarafın onayı gerekmez.
   */
  function confirmEnd() {
    if (busy) return;
    Alert.alert(t('relations.endTitle'), t('relations.endBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('relations.endShort'),
        style: 'destructive',
        onPress: () =>
          void run(async () => {
            await removeFriend(target.userId);
            invalidateProfileRelations();
            onNotice?.('relations.ended');
          }),
      },
    ]);
  }

  return (
    <View>
      <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.xs }}>
        {t('relations.changeBody')}
      </AppText>
      {loading ? (
        <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : incomingKind ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="small" color={colors.textSecondary}>
            {t(`relations.kindIncoming.${incomingKind}` as TranslationKey)}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
            <Button
              label={t('friends.accept')}
              loading={busy}
              onPress={() => respond(true)}
              style={{ flex: 1 }}
            />
            <Button
              label={t('friends.decline')}
              variant="secondary"
              disabled={busy}
              onPress={() => respond(false)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : (
        <>
          {outgoingKind ? (
            <AppText
              variant="small"
              color={colors.textSecondary}
              style={{ marginBottom: spacing.xs }}
            >
              {t(`relations.kindOutgoing.${outgoingKind}` as TranslationKey)}
            </AppText>
          ) : null}
          {RELATION_KINDS.map((option) => {
            const selected = option === activeKind;
            return (
              <SheetAction
                key={option}
                icon={selected ? RELATION_ICON[option] : RELATION_ICON_OUTLINE[option]}
                label={`${t(`relations.add.${option}` as TranslationKey)}${selected ? ' ✓' : ''}`}
                tone={selected ? 'accent' : 'default'}
                onPress={() => choose(option)}
              />
            );
          })}
        </>
      )}
      {!loading ? (
        <View style={{ marginTop: spacing.xs }}>
          <SheetAction
            icon="person-remove-outline"
            label={t('relations.end')}
            tone="danger"
            onPress={confirmEnd}
          />
        </View>
      ) : null}
    </View>
  );
}
