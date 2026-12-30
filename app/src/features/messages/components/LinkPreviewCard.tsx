import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { MessageLink } from '../links';
import { useLinkPreview } from '../linkPreviews';
import { openMessageLink } from '../openMessageLink';

interface LinkPreviewCardProps {
  link: MessageLink;
  /** Balonun genişliğiyle uyum; medya balonlarıyla aynı çizgiyi tutar. */
  width?: number;
}

const IMAGE_HEIGHT = 128;

/**
 * Bağlantının önizleme kartı: görsel, alan adı, başlık ve açıklama.
 *
 * Kartın tamamı tıklanabilir ve dokunuş `openMessageLink` üzerinden
 * UYGULAMA İÇİNDEki sayfada açılır — harici tarayıcı sekmesine geçilmez.
 * Metadata henüz gelmediyse ya da site hiçbir özet vermediyse kart hiç
 * çizilmez; balondaki bağlantı yazısı zaten tıklanabilirdir.
 */
export function LinkPreviewCard({ link, width = 252 }: LinkPreviewCardProps) {
  const { t } = useI18n();
  const preview = useLinkPreview(link.href);

  if (!preview) return null;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${t('messages.linkPreview')}: ${preview.title ?? link.host}`}
      accessibilityHint={t('messages.linkInAppHint')}
      onPress={() => openMessageLink(link)}
      style={({ pressed }) => ({
        width,
        borderRadius: radius.sm,
        overflow: 'hidden',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.86 : 1,
      })}
    >
      {preview.image ? (
        <Image
          source={{ uri: preview.image }}
          style={{ width: '100%', height: IMAGE_HEIGHT, backgroundColor: colors.surfaceStrong }}
          contentFit="cover"
          transition={140}
          accessibilityLabel={preview.title ?? link.host}
        />
      ) : null}

      <View style={{ padding: spacing.sm, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {preview.favicon ? (
            <Image
              source={{ uri: preview.favicon }}
              style={{ width: 13, height: 13, borderRadius: 3 }}
              contentFit="cover"
              importantForAccessibility="no"
            />
          ) : (
            <Ionicons name="globe-outline" size={13} color={colors.muted} />
          )}
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {preview.siteName ?? link.host}
          </AppText>
        </View>

        {preview.title ? (
          <AppText variant="body" color={colors.text} numberOfLines={2} style={{ fontWeight: '600' }}>
            {preview.title}
          </AppText>
        ) : null}

        {preview.description ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={3}>
            {preview.description}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
