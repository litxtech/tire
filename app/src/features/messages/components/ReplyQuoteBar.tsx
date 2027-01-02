import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { quotedSummary, quoteThumb } from '../messageSummary';
import type { ChatMessage, MessageKind } from '../types';

/**
 * Bestecinin üstündeki yanıt/düzenleme şeridi. Modern kart görünümü:
 * solda kompakt vurgu çubuğu, medya önizlemesi veya gönderen avatarı; üstte
 * "Yanıtlanan: {isim}" satırı ile kime yanıt verildiği açıkça yazar, altta
 * iki satıra kadar alıntı özeti görünür. Sağdaki yuvarlak çarpı iptal eder.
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
  const senderName =
    message.senderId === viewerId
      ? t('messages.you')
      : message.sender.firstName || message.sender.username || t('common.user');
  const avatar = message.sender.avatarUrl;
  const initial = senderName.trim().charAt(0).toLocaleUpperCase();
  const title =
    mode === 'edit' ? t('messages.edit') : t('messages.replyToName', { name: senderName });

  return (
    <View style={{ paddingTop: spacing.xs + 2, paddingBottom: 2 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          paddingVertical: 6,
          paddingStart: spacing.sm,
          paddingEnd: spacing.sm,
          shadowColor: colors.text,
          shadowOpacity: 0.08,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        }}
      >
        <View
          style={{
            width: 3,
            alignSelf: 'stretch',
            borderRadius: radius.full,
            backgroundColor: colors.accent,
          }}
        />

        {thumb ? (
          <Image
            source={{ uri: thumb }}
            style={{
              width: 42,
              height: 42,
              borderRadius: radius.sm,
              backgroundColor: colors.surfaceStrong,
            }}
            contentFit="cover"
            transition={120}
          />
        ) : mode === 'edit' ? (
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accentSoft,
            }}
          >
            <Ionicons name="pencil" size={17} color={colors.accent} />
          </View>
        ) : avatar ? (
          <Image
            source={{ uri: avatar }}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: colors.surfaceStrong,
            }}
            contentFit="cover"
            transition={120}
          />
        ) : (
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accentSoft,
            }}
          >
            {initial ? (
              <AppText variant="body" color={colors.accent} style={{ fontWeight: '800' }}>
                {initial}
              </AppText>
            ) : (
              <Ionicons name={icon} size={17} color={colors.accent} />
            )}
          </View>
        )}

        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons
              name={mode === 'edit' ? 'pencil-outline' : 'return-up-back'}
              size={12}
              color={colors.accent}
            />
            <AppText
              variant="small"
              color={colors.accent}
              style={{ fontWeight: '800', fontSize: 11, lineHeight: 14, flexShrink: 1 }}
              numberOfLines={1}
            >
              {title}
            </AppText>
          </View>
          <AppText
            variant="body"
            color={colors.text}
            style={{ fontSize: 13, lineHeight: 17 }}
            numberOfLines={2}
          >
            {quotedSummary(message, t)}
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={10}
          onPress={onCancel}
          style={({ pressed }) => ({
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceStrong,
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Ionicons name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}
