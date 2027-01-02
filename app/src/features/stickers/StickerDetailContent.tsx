import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { saveStickerToLibrary } from './save';
import { Checkerboard } from './StickerCropStage';
import { STICKER_INFO_PREVIEW_SIZE, stickerCreatorLabel, type Sticker } from './types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface StickerDetailContentProps {
  sticker: Sticker;
  /** Alt kısma ek eylemler (ör. seçicide "Gönder" düğmesi) eklenir. */
  children?: ReactNode;
  /** Kütüphaneye ekle düğmesinin vurgusu; seçicide gönder öne çıksın diye secondary kullanılır. */
  addVariant?: 'primary' | 'secondary';
}

/**
 * Caps bilgi kartı: üretici, kaç farklı kullanıcının kullandığı, toplam
 * gönderim sayısı ve "Kütüphaneme ekle" düğmesi. Keşfet ve sohbet seçicisi
 * aynı içeriği paylaşır.
 */
export function StickerDetailContent({
  sticker,
  children,
  addVariant = 'primary',
}: StickerDetailContentProps) {
  const { t, formatNumber } = useI18n();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );

  const creator = stickerCreatorLabel(sticker);
  const creatorInitialSource = sticker.creatorName?.trim() || sticker.creatorUsername?.trim() || '';
  const creatorInitial = creatorInitialSource
    ? creatorInitialSource.charAt(0).toLocaleUpperCase()
    : '?';
  const isOwn = Boolean(user?.id && sticker.ownerId === user.id);
  const inLibrary = saved || isOwn;

  async function handleAddToLibrary() {
    if (busy || inLibrary) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveStickerToLibrary(sticker, t('stickers.savedPackTitle'));
      setSaved(true);
      setMessage({
        tone: 'success',
        text: result.alreadySaved
          ? t('stickers.alreadyInLibrary')
          : t('stickers.savedToLibrary'),
      });
    } catch (error) {
      const text =
        error instanceof DataError ? t(error.messageKey) : t('stickers.errors.save');
      setMessage({ tone: 'error', text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <View style={{ alignItems: 'center' }}>
        <View
          style={{
            width: STICKER_INFO_PREVIEW_SIZE,
            height: STICKER_INFO_PREVIEW_SIZE,
            borderRadius: radius.xl,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Checkerboard size={STICKER_INFO_PREVIEW_SIZE} />
          <Image
            source={{ uri: sticker.url }}
            style={{ width: '100%', height: '100%' }}
            contentFit="contain"
            transition={120}
          />
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accentSoft,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <AppText variant="body" color={colors.accent} style={{ fontWeight: '800' }}>
            {creatorInitial}
          </AppText>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
            {creator
              ? t('stickers.stickerOf', { creator })
              : t('stickers.unknownCreator')}
          </AppText>
          {sticker.creatorUsername && sticker.creatorName ? (
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              @{sticker.creatorUsername}
            </AppText>
          ) : null}
        </View>
        {sticker.packTitle ? (
          <View
            style={{
              maxWidth: '45%',
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
            }}
          >
            <AppText
              variant="small"
              color={colors.accent}
              style={{ fontWeight: '700' }}
              numberOfLines={1}
            >
              {sticker.packTitle}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <StatTile
          icon="people-outline"
          value={formatNumber(sticker.userCount ?? 0)}
          label={t('stickers.statUsers')}
        />
        <StatTile
          icon="paper-plane-outline"
          value={formatNumber(sticker.useCount ?? 0)}
          label={t('stickers.statUses')}
        />
      </View>

      {sticker.packTitle || sticker.name ? (
        <View
          style={{
            gap: 2,
            paddingHorizontal: spacing.md,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {sticker.packTitle ? (
            <InfoRow
              icon="albums-outline"
              text={t('stickers.fromPack', { pack: sticker.packTitle })}
            />
          ) : null}
          {sticker.name ? (
            <InfoRow
              icon="pricetag-outline"
              text={t('stickers.stickerName', { name: sticker.name })}
            />
          ) : null}
        </View>
      ) : null}

      {message ? <Notice tone={message.tone} message={message.text} /> : null}

      <Button
        label={
          inLibrary
            ? t('stickers.inLibrary')
            : busy
              ? t('stickers.savingToLibrary')
              : t('stickers.addToLibrary')
        }
        variant={addVariant}
        onPress={() => void handleAddToLibrary()}
        disabled={inLibrary || busy}
        loading={busy}
      />

      {children}
    </View>
  );
}

function StatTile({
  icon,
  value,
  label,
}: {
  icon: IoniconName;
  value: string;
  label: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 4,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: 'transparent',
      }}
    >
      <Ionicons name={icon} size={16} color={colors.accent} />
      <AppText variant="heading" style={{ fontWeight: '800' }}>
        {value}
      </AppText>
      <AppText
        variant="small"
        color={colors.textSecondary}
        numberOfLines={2}
        style={{ textAlign: 'center' }}
      >
        {label}
      </AppText>
    </View>
  );
}

function InfoRow({ icon, text }: { icon: IoniconName; text: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: spacing.sm,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 10,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.accentSoft,
        }}
      >
        <Ionicons name={icon} size={14} color={colors.accent} />
      </View>
      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}
