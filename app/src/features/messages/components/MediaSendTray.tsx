import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { PendingChatMedia } from '../useChatMediaSend';
import { MediaThumb } from './MediaThumb';

interface MediaSendTrayProps {
  items: PendingChatMedia[];
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  onDismiss: () => void;
}

function phaseLabel(item: PendingChatMedia, t: (key: 'messages.mediaPreparing' | 'messages.mediaSending' | 'messages.mediaSent' | 'messages.mediaFailed') => string): string {
  if (item.phase === 'error') return t('messages.mediaFailed');
  if (item.phase === 'sent') return t('messages.mediaSent');
  if (item.phase === 'sending') return t('messages.mediaSending');
  if (item.phase === 'compressing') return t('messages.mediaPreparing');
  return `${Math.round(item.progress * 100)}%`;
}

/**
 * Sohbet girişinin üstündeki çoklu medya şeridi. Her öğe kendi durumunu ve
 * yüzdesini gösterir; sohbet bu sırada kullanılmaya devam eder.
 */
export function MediaSendTray({ items, onRetry, onCancel, onDismiss }: MediaSendTrayProps) {
  const { t } = useI18n();
  if (items.length === 0) return null;

  const total = items.length;
  const sent = items.filter((item) => item.phase === 'sent').length;
  const failed = items.filter((item) => item.phase === 'error').length;
  const active = items.filter(
    (item) => item.phase === 'compressing' || item.phase === 'uploading' || item.phase === 'sending'
  ).length;
  const overall =
    items.reduce((sum, item) => sum + Math.min(1, Math.max(0, item.progress)), 0) / total;
  const percent = Math.round(overall * 100);
  const headline =
    active > 0
      ? t('messages.mediaSending')
      : failed > 0
        ? t('messages.mediaFailed')
        : t('messages.mediaSent');
  const tone = active > 0 ? colors.accent : failed > 0 ? colors.danger : colors.success;

  return (
    <View
      style={{
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: failed > 0 && active === 0 ? colors.danger : colors.border,
        backgroundColor: colors.surface,
        padding: spacing.sm,
        marginBottom: spacing.sm,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons
          name={active > 0 ? 'cloud-upload-outline' : failed > 0 ? 'alert-circle' : 'checkmark-circle'}
          size={18}
          color={tone}
        />
        <View style={{ flex: 1 }}>
          <AppText variant="small" color={tone} style={{ fontWeight: '700' }}>
            {headline}
          </AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('messages.mediaStatusProgress', { done: sent, total })}
          </AppText>
        </View>
        {active > 0 ? (
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
            {percent}%
          </AppText>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active > 0 ? t('messages.mediaCancelAll') : t('messages.mediaClear')}
          hitSlop={8}
          onPress={onDismiss}
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: active > 0 ? colors.dangerSoft : colors.surfaceStrong,
          }}
        >
          <Ionicons
            name={active > 0 ? 'close' : 'checkmark'}
            size={16}
            color={active > 0 ? colors.danger : colors.muted}
          />
        </Pressable>
      </View>

      <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
        <View
          style={{
            width: `${percent}%`,
            height: 3,
            borderRadius: 2,
            backgroundColor: tone,
          }}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {items.map((item) => {
          const busy =
            item.phase === 'compressing' || item.phase === 'uploading' || item.phase === 'sending';
          const failedItem = item.phase === 'error';
          const sentItem = item.phase === 'sent';
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.fileName} · ${phaseLabel(item, t)}`}
              onPress={failedItem ? () => onRetry(item.id) : undefined}
              style={{ width: 62, gap: 3 }}
            >
              <View
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: radius.md,
                  borderWidth: failedItem ? 2 : 0,
                  borderColor: colors.danger,
                  overflow: 'hidden',
                  backgroundColor: colors.surfaceStrong,
                }}
              >
                <MediaThumb
                  uri={item.previewUri}
                  kind={item.kind}
                  width={62}
                  height={62}
                  durationMs={item.durationMs}
                  showPlay={false}
                />

                {busy ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(0,0,0,0.34)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.phase === 'uploading' ? (
                      <AppText variant="small" color="#fff" style={{ fontWeight: '700', fontSize: 12 }}>
                        {Math.round(item.progress * 100)}%
                      </AppText>
                    ) : (
                      <ActivityIndicator size="small" color="#fff" />
                    )}
                  </View>
                ) : null}

                {sentItem ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      right: 3,
                      bottom: 3,
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: colors.success,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="checkmark" size={12} color="#fff" />
                  </View>
                ) : null}

                {failedItem ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(0,0,0,0.4)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="refresh" size={20} color="#fff" />
                  </View>
                ) : null}

                {busy ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.close')}
                    hitSlop={6}
                    onPress={() => onCancel(item.id)}
                    style={{
                      position: 'absolute',
                      right: 2,
                      top: 2,
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: 'rgba(0,0,0,0.58)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="close" size={12} color="#fff" />
                  </Pressable>
                ) : null}

                {item.phase === 'uploading' || item.phase === 'compressing' ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      bottom: 0,
                      width: `${Math.round(item.progress * 100)}%`,
                      height: 3,
                      backgroundColor: colors.accent,
                    }}
                  />
                ) : null}
              </View>
              <AppText
                variant="small"
                color={failedItem ? colors.danger : sentItem ? colors.success : colors.muted}
                numberOfLines={1}
                style={{ fontSize: 9, textAlign: 'center' }}
              >
                {phaseLabel(item, t)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {failed > 0 && active === 0 ? (
        <AppText variant="caption" color={colors.danger} numberOfLines={1}>
          {t('messages.mediaRetryHint')}
        </AppText>
      ) : null}
    </View>
  );
}
