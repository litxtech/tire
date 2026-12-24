import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { PrivatePhoto } from '@/features/privatePhotos/types';
import { adminSetPrivatePhotoFeedHidden } from './privatePhotos';
import { ActionPill, Sheet, StatusBadge } from './ui';

/**
 * Keşfet ızgarasındaki özel fotoğraf kartı için akış görünürlüğü kararı.
 * Yönetici paneliyle aynı tek yazma ucunu kullanır: admin_set_private_photo_feed_hidden
 * (feed.moderate ister, gerekçe zorunludur, satıcıya bildirim gitmez).
 *
 * Bilinçli olarak tek pencere açılır: onay formu ikinci bir Modal'da değil,
 * bu Sheet'in içinde satır içi yaşar. Üst üste iki Modal Android'de
 * güvenilir görünmediği için buton "tıklanmıyor" gibi davranırdı.
 */

interface Props {
  photo: PrivatePhoto;
  onClose: () => void;
  onApplied: (hidden: boolean) => void;
}

export function AdminPrivatePhotoVisibilitySheet({ photo, onClose, onApplied }: Props) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = !photo.feedHidden;

  const trimmed = reason.trim();
  const canApply = trimmed.length >= 3 && !busy;

  const apply = async () => {
    if (!canApply) return;
    setBusy(true);
    setError(null);
    try {
      await adminSetPrivatePhotoFeedHidden(photo.id, target, trimmed);
      setBusy(false);
      onApplied(target);
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <Sheet
      visible
      title="Akış görünürlüğü"
      subtitle={`@${photo.seller.username || photo.sellerId.slice(0, 8)} · ${photo.priceCoins} coin`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm }}>
            <ActionPill label="Vazgeç" tone="neutral" disabled={busy} onPress={onClose} />
            <ActionPill
              label={busy ? 'Uygulanıyor…' : target ? 'Akıştan gizle' : 'Akışta göster'}
              icon={target ? 'eye-off' : 'eye'}
              tone={target ? 'danger' : 'accent'}
              disabled={!canApply}
              onPress={() => void apply()}
            />
          </View>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <StatusBadge
          label={photo.feedHidden ? 'Şu anda gizli' : 'Şu anda akışta'}
          tone={photo.feedHidden ? 'warning' : 'success'}
        />
        <AppText variant="small" color={colors.textSecondary}>
          {photo.feedHidden ? 'Yalnızca sen görüyorsun' : 'Herkes kilitli kart olarak görüyor'}
        </AppText>
      </View>

      <AppText variant="small" color={colors.textSecondary}>
        {target
          ? 'İlan diğer kullanıcıların Keşfet akışından ve özel fotoğraf listesinden düşer; tıklayıp satın alamazlar. Satıcıya bildirim gitmez, ilan satıcının kendi ekranlarında görünmeye devam eder ve dosyası arşivde kalır.'
          : 'İlan Keşfet akışında kilitli önizleme kartı olarak yeniden görünür; kullanıcı karta dokunup satın alabilir. Satıcıya bildirim gitmez.'}
      </AppText>

      <AppText variant="caption" color={colors.textSecondary}>
        İşlem nedeni (zorunlu, en az 3 karakter)
      </AppText>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="Nedenini kısaca yazın…"
        placeholderTextColor={colors.muted}
        multiline
        maxLength={500}
        style={{
          minHeight: 68,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.md,
          fontSize: 15,
          color: colors.text,
          textAlignVertical: 'top',
        }}
      />
    </Sheet>
  );
}
