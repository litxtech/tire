import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { quotedSummary, quoteThumb } from '../messageSummary';
import type { ChatMessage, MessageKind } from '../types';

/**
 * Bestecinin üstündeki yanıt şeridi. WhatsApp'ın alıntı çubuğu örnek alındı:
 * ön kenarda ince renkli çubuk, üstte alıntılanan kişinin adı, altta tek
 * satıra kesilen içerik; fotoğraf varsa adın solunda küçük kare önizleme,
 * yoksa türün simgesi. Sağdaki çarpı yanıtı iptal eder, yazılan metne dokunmaz.
 *
 * Şerit iki durumda kullanılır: yanıt verirken ve mesaj düzenlerken. İkinci
 * durumda ad satırı yerine "Mesajı düzenle" yazar, çünkü alıntılanan mesaj
 * kişinin kendisinindir.
 *
 * stiller bileşenin içinde kurulur: palet `colors` nesnesinin üstüne yazılarak
 * değiştiği için modül seviyesine kaçırılan renk, tema değişince bayat kalır.
 * Kenar boşlukları `start`/`end` ile verilir; sağdan soldan yazılan dillerde
 * çubuk ve önizleme akışın doğru tarafına geçer.
 */

const QUOTE_ICON: Partial<Record<MessageKind, keyof typeof Ionicons.glyphMap>> = {
  video: 'videocam',
  audio: 'mic',
  file: 'document-text-outline',
  location: 'location-outline',
  gift: 'gift',
  call: 'videocam',
  system: 'information-circle-outline',
  image: 'image-outline',
};

interface ReplyQuoteBarProps {
  message: ChatMessage;
  viewerId: string | null;
  mode?: 'reply' | 'edit';
  onCancel: () => void;
}

export function ReplyQuoteBar({ message, viewerId, mode = 'reply', onCancel }: ReplyQuoteBarProps) {
  const { t } = useI18n();
  const thumb = quoteThumb(message);
  const icon = QUOTE_ICON[message.kind] ?? 'chatbubble-ellipses-outline';
  const topText =
    mode === 'edit'
      ? t('messages.edit')
      : message.senderId === viewerId
        ? t('messages.you')
        : message.sender.firstName || message.sender.username;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingTop: spacing.sm,
        paddingBottom: spacing.xs,
      }}
    >
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          borderStartWidth: 3,
          borderStartColor: colors.accent,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          paddingVertical: 7,
          paddingStart: spacing.sm,
          paddingEnd: spacing.md,
          overflow: 'hidden',
        }}
      >
        {thumb ? (
          <Image
            source={{ uri: thumb }}
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              backgroundColor: colors.surfaceStrong,
            }}
            contentFit="cover"
            transition={120}
          />
        ) : (
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accentSoft,
            }}
          >
            <Ionicons name={mode === 'edit' ? 'pencil' : icon} size={14} color={colors.accent} />
          </View>
        )}
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }} numberOfLines={1}>
            {topText}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {quotedSummary(message, t)}
          </AppText>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        hitSlop={10}
        onPress={onCancel}
        style={({ pressed }) => ({
          width: 30,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Ionicons name="close" size={18} color={colors.muted} />
      </Pressable>
    </View>
  );
}
