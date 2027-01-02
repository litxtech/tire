import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { MAX_CHAT_MEDIA, type ChatMediaAsset } from '../useChatMediaSend';
import { MediaThumb } from './MediaThumb';

interface ComposerMediaStripProps {
  assets: ChatMediaAsset[];
  onPreview: (index: number) => void;
  onRemove: (index: number) => void;
  onToggleViewOnce: (index: number) => void;
  onPickMore: () => void;
}

const THUMB_SIZE = 88;
const VIEW_ONCE_BUTTON_HEIGHT = 28;
const ITEM_HEIGHT = THUMB_SIZE + 6 + VIEW_ONCE_BUTTON_HEIGHT;

/**
 * Yazma alanının hemen üstünde seçilen fotoğraf/videoların Telegram tarzı
 * yatay şeridi. Büyük, yuvarlatılmış kartlar; kareye dokununca büyük önizleme
 * açılır; sağ üstteki çarpı kaldırır; alttaki "Tek seferlik" düğmesi o öğeyi
 * tek kullanımlık (view once) yapar ve açıklama notunu gösterir.
 */
export function ComposerMediaStrip({
  assets,
  onPreview,
  onRemove,
  onToggleViewOnce,
  onPickMore,
}: ComposerMediaStripProps) {
  const { t } = useI18n();
  if (assets.length === 0) return null;
  const hasViewOnce = assets.some((asset) => asset.viewOnce);

  return (
    <View style={{ marginBottom: spacing.xs }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm,
          paddingBottom: 2,
        }}
      >
        <AppText
          variant="small"
          color={colors.textSecondary}
          style={{ fontWeight: '800', letterSpacing: 0.2 }}
          numberOfLines={1}
        >
          {t('messages.mediaPreviewTitle', { count: assets.length })}
        </AppText>
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {t('messages.mediaPreviewHint')}
        </AppText>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          gap: spacing.sm + 2,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.xs,
          paddingBottom: spacing.sm,
        }}
      >
        {assets.map((asset, index) => {
          const viewOnce = Boolean(asset.viewOnce);
          return (
            <View
              key={`${asset.uri}:${index}`}
              style={{
                width: THUMB_SIZE,
                height: ITEM_HEIGHT,
              }}
            >
              <View
                style={{
                  width: THUMB_SIZE,
                  height: THUMB_SIZE,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surface,
                  shadowColor: colors.text,
                  shadowOpacity: 0.16,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 3 },
                  elevation: 3,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    asset.kind === 'video' ? t('messages.previewVideo') : t('messages.previewPhoto')
                  }
                  onPress={() => onPreview(index)}
                  style={({ pressed }) => ({
                    width: THUMB_SIZE,
                    height: THUMB_SIZE,
                    borderRadius: radius.lg,
                    overflow: 'hidden',
                    opacity: pressed ? 0.86 : 1,
                    borderWidth: viewOnce ? 2.5 : 1,
                    borderColor: viewOnce ? colors.accent : colors.border,
                    backgroundColor: colors.surfaceStrong,
                  })}
                >
                  <MediaThumb
                    uri={asset.uri}
                    kind={asset.kind}
                    width={THUMB_SIZE}
                    height={THUMB_SIZE}
                    borderRadius={radius.lg}
                    durationMs={asset.durationMs}
                    durationPosition="right"
                  />
                  <LinearGradient
                    pointerEvents="none"
                    colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.42)']}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 38,
                    }}
                  />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.mediaRemove')}
                  hitSlop={8}
                  onPress={() => onRemove(index)}
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    width: 27,
                    height: 27,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0,0,0,0.62)',
                    borderWidth: 1.5,
                    borderColor: 'rgba(255,255,255,0.55)',
                  }}
                >
                  <Ionicons name="close" size={15} color="#fff" />
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  viewOnce ? t('messages.viewOnceToggleOff') : t('messages.viewOnceToggle')
                }
                accessibilityState={{ selected: viewOnce }}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                onPress={() => onToggleViewOnce(index)}
                style={({ pressed }) => ({
                  marginTop: 6,
                  width: THUMB_SIZE,
                  height: VIEW_ONCE_BUTTON_HEIGHT,
                  borderRadius: radius.full,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  paddingHorizontal: 6,
                  backgroundColor: viewOnce ? colors.accent : colors.surfaceStrong,
                  borderWidth: 1,
                  borderColor: viewOnce ? colors.accent : colors.border,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Ionicons
                  name={viewOnce ? 'eye-outline' : 'albums-outline'}
                  size={13}
                  color={viewOnce ? colors.onPrimary : colors.textSecondary}
                />
                <AppText
                  variant="small"
                  color={viewOnce ? colors.onPrimary : colors.textSecondary}
                  numberOfLines={1}
                  style={{ fontWeight: '800', fontSize: 10, lineHeight: 13 }}
                >
                  {t(viewOnce ? 'messages.viewOnceShort' : 'messages.mediaPermanent')}
                </AppText>
              </Pressable>
            </View>
          );
        })}

        {assets.length < MAX_CHAT_MEDIA ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('messages.mediaAddMore')}
            onPress={onPickMore}
            style={({ pressed }) => ({
              width: THUMB_SIZE,
              height: ITEM_HEIGHT,
              borderRadius: radius.lg,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: colors.borderStrong,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
              backgroundColor: colors.surface,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.accentSoft,
              }}
            >
              <Ionicons name="add" size={22} color={colors.accent} />
            </View>
            <AppText variant="small" color={colors.textSecondary} style={{ fontSize: 10 }}>
              {t('messages.mediaAddMore')}
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>

      {hasViewOnce ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            marginHorizontal: spacing.md,
            marginBottom: spacing.xs,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: 8,
            borderRadius: radius.lg,
            backgroundColor: colors.accentSoft,
            borderWidth: 1,
            borderColor: colors.accent,
          }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.accent,
            }}
          >
            <AppText
              variant="small"
              color={colors.onPrimary}
              style={{ fontWeight: '900', fontSize: 11, lineHeight: 13 }}
            >
              1
            </AppText>
          </View>
          <AppText
            variant="small"
            color={colors.text}
            style={{ flex: 1, fontWeight: '700', lineHeight: 16 }}
            numberOfLines={2}
          >
            {t('messages.viewOncePreviewNote')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
