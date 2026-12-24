import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import {
  bannerImageErrorMessage,
  pickCampaignBannerImage,
  uploadCampaignBannerImage,
} from '@/features/campaigns';
import { SegmentedControl } from '@/features/admin/ui';
import type { MediaDraft } from '../adminApi';
import { isValidMediaUrl } from '../adminApi';
import { Field, RowActions, TextRow } from './fields';

/**
 * 3. adım — medya. Kapak (banner/liste görseli) ile galeri satırları ayrı yerlerde
 * durur: kapak app_announcements.cover_url, galeri app_announcement_media.
 *
 * Yükleme kampanya bannerının R2 hattını kullanır (expo-image-picker +
 * expo-image-manipulator + uploadMedia); yeni bir sunucu yolu açılmadı.
 */

const COVER_KINDS = [
  { value: 'none', label: 'Yok' },
  { value: 'image', label: 'Görsel' },
  { value: 'video', label: 'Video' },
];

const MAX_MEDIA = 10;

export function MediaPanel({
  coverUrl,
  coverKind,
  videoUrl,
  onCover,
  media,
  onMedia,
  busy,
  onSave,
}: {
  coverUrl: string;
  coverKind: string;
  videoUrl: string;
  onCover: (patch: { cover_url?: string | null; cover_kind?: string | null; video_url?: string | null }) => void;
  media: MediaDraft[];
  onMedia: (media: MediaDraft[]) => void;
  busy?: boolean;
  onSave: () => void;
}) {
  const [uploading, setUploading] = useState<'cover' | 'gallery' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const kind = coverKind || 'none';

  const pick = async (target: 'cover' | 'gallery') => {
    setError(null);
    setUploading(target);
    try {
      const file = await pickCampaignBannerImage();
      if (!file) return;
      const url = await uploadCampaignBannerImage(file);
      if (target === 'cover') onCover({ cover_url: url, cover_kind: 'image' });
      else
        onMedia([
          ...media,
          { kind: 'image', url, mime: file.contentType, bytes: null, width: null, height: null },
        ]);
    } catch (caught) {
      setError(bannerImageErrorMessage(caught));
    } finally {
      setUploading(null);
    }
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.md }}>
        <Field label="Kapak türü" hint="Kampanya/etkinlik duyurularında kapak, banner yüksekliğini sabit tutar.">
          <SegmentedControl
            options={COVER_KINDS}
            value={kind}
            onChange={(value) =>
              onCover(
                value === 'none'
                  ? { cover_kind: null, cover_url: null, video_url: null }
                  : { cover_kind: value }
              )
            }
          />
        </Field>

        {kind === 'image' ? (
          <>
            <TextRow
              label="Kapak adresi"
              value={coverUrl}
              onChange={(value) => onCover({ cover_url: value || null })}
              placeholder="https://… veya galeriden yükle"
              autoCapitalize="none"
              hint={
                coverUrl && !isValidMediaUrl(coverUrl)
                  ? 'Adres https:// ile başlamalı, boşluk içermemeli, 12–500 karakter olmalı.'
                  : undefined
              }
            />
            <RowActions>
              <Button
                label={uploading === 'cover' ? 'Yükleniyor…' : 'Galeriden seç ve yükle'}
                variant="secondary"
                loading={uploading === 'cover'}
                onPress={() => void pick('cover')}
              />
              {coverUrl ? <Button label="Kapağı kaldır" variant="ghost" onPress={() => onCover({ cover_url: null })} /> : null}
            </RowActions>
            {coverUrl && isValidMediaUrl(coverUrl) ? (
              <Image
                source={{ uri: coverUrl }}
                style={{ width: '100%', height: 150, borderRadius: radius.md, backgroundColor: colors.surface }}
                contentFit="cover"
                transition={180}
                accessibilityLabel="Kapak önizleme"
              />
            ) : null}
          </>
        ) : null}

        {kind === 'video' ? (
          <>
            <TextRow
              label="Video adresi"
              value={videoUrl}
              onChange={(value) => onCover({ video_url: value || null })}
              placeholder="https://….mp4"
              autoCapitalize="none"
            />
            <TextRow
              label="Kare (poster) adresi"
              value={coverUrl}
              onChange={(value) => onCover({ cover_url: value || null })}
              placeholder="https://…"
              autoCapitalize="none"
              hint="Video açılmadan önce görünen görsel."
            />
            <RowActions>
              <Button
                label={uploading === 'cover' ? 'Yükleniyor…' : 'Poster için galeriden seç'}
                variant="secondary"
                loading={uploading === 'cover'}
                onPress={() => void pick('cover')}
              />
            </RowActions>
            {videoUrl ? (
              <AppText variant="small" color={isValidMediaUrl(videoUrl) ? colors.textSecondary : colors.danger}>
                {isValidMediaUrl(videoUrl)
                  ? 'Video kullanıcı tarafında duyurunun üstünde oynatılır; panelde oynatıcı açılmaz.'
                  : 'Video adresi geçersiz: https:// ile başlamalı, boşluk içermemeli, 12–500 karakter.'}
              </AppText>
            ) : null}
          </>
        ) : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="caption" style={{ fontWeight: '700' }}>
            Galeri ({media.length}/{MAX_MEDIA})
          </AppText>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            onPress={() => onMedia([...media, { kind: 'image', url: '' }])}
            disabled={media.length >= MAX_MEDIA}
            hitSlop={8}
            style={{ opacity: media.length >= MAX_MEDIA ? 0.4 : 1 }}
          >
            <Ionicons name="add-circle-outline" size={22} color={colors.accent} />
          </Pressable>
        </View>
        <AppText variant="small" color={colors.muted}>
          Galerideki görseller duyurunun altında, metinden sonra şerit halinde gösterilir.
          Adresi elle de yazabilirsin; adres zaten R2’de yüklenmişse yükleme gerekmez.
        </AppText>

        {media.map((item, index) => (
          <View
            key={`${item.url}-${index}`}
            style={{
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              padding: spacing.md,
              gap: spacing.sm,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="small" color={colors.textSecondary}>
                #{index + 1}
              </AppText>
              <View style={{ flex: 1 }} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yukarı taşı"
                disabled={index === 0}
                onPress={() => {
                  const copy = media.slice();
                  const [row] = copy.splice(index, 1);
                  copy.splice(index - 1, 0, row);
                  onMedia(copy);
                }}
                hitSlop={8}
                style={{ opacity: index === 0 ? 0.3 : 1 }}
              >
                <Ionicons name="chevron-up" size={17} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aşağı taşı"
                disabled={index === media.length - 1}
                onPress={() => {
                  const copy = media.slice();
                  const [row] = copy.splice(index, 1);
                  copy.splice(index + 1, 0, row);
                  onMedia(copy);
                }}
                hitSlop={8}
                style={{ opacity: index === media.length - 1 ? 0.3 : 1 }}
              >
                <Ionicons name="chevron-down" size={17} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Medya satırını sil"
                onPress={() => onMedia(media.filter((_, i) => i !== index))}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={17} color={colors.danger} />
              </Pressable>
            </View>

            <SegmentedControl
              options={[
                { value: 'image', label: 'Görsel' },
                { value: 'video', label: 'Video' },
              ]}
              value={item.kind}
              onChange={(value) =>
                onMedia(media.map((row, i) => (i === index ? { ...row, kind: value as 'image' | 'video' } : row)))
              }
            />
            <TextRow
              label="Adres"
              value={item.url}
              onChange={(value) => onMedia(media.map((row, i) => (i === index ? { ...row, url: value } : row)))}
              placeholder="https://…"
              autoCapitalize="none"
              hint={item.url && !isValidMediaUrl(item.url) ? 'Geçersiz adres — kaydedilmez.' : undefined}
            />
            {item.kind === 'video' ? (
              <TextRow
                label="Video kare adresi"
                value={item.poster_url ?? ''}
                onChange={(value) =>
                  onMedia(media.map((row, i) => (i === index ? { ...row, poster_url: value || null } : row)))
                }
                placeholder="https://…"
                autoCapitalize="none"
              />
            ) : null}
            <TextRow
              label="Alternatif metin"
              value={item.alt ?? ''}
              onChange={(value) =>
                onMedia(media.map((row, i) => (i === index ? { ...row, alt: value.slice(0, 160) || null } : row)))
              }
              maxLength={160}
            />
            {item.kind === 'image' && isValidMediaUrl(item.url) ? (
              <Image
                source={{ uri: item.url }}
                style={{ width: '100%', height: 110, borderRadius: radius.sm, backgroundColor: colors.surfaceStrong }}
                contentFit="cover"
                transition={180}
              />
            ) : null}
          </View>
        ))}

        <RowActions>
          <Button
            label="Galeriye görsel yükle"
            variant="secondary"
            loading={uploading === 'gallery'}
            disabled={media.length >= MAX_MEDIA}
            onPress={() => void pick('gallery')}
          />
          <Button label="Galeriyi kaydet" onPress={onSave} loading={busy} />
        </RowActions>
      </View>

      {error ? (
        <AppText variant="small" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
