import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { MAX_CHAT_MEDIA, type ChatMediaAsset } from '../useChatMediaSend';
import { MediaThumb } from './MediaThumb';

interface MediaComposerModalProps {
  visible: boolean;
  assets: ChatMediaAsset[];
  onClose: () => void;
  onSend: (assets: ChatMediaAsset[]) => void;
  onPickMore: () => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
}

const GRID_GAP = 4;
const GRID_PADDING = spacing.md;

/**
 * Göndermeden önceki medya önizlemesi: 20'ye kadar fotoğraf/video, kaldırma ve
 * sürüklemeden daha kesin çalışan dokun-seç + ok düğmeleriyle sıralama.
 */
export function MediaComposerModal({
  visible,
  assets,
  onClose,
  onSend,
  onPickMore,
  onRemove,
  onMove,
}: MediaComposerModalProps) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<number | null>(null);
  // Seçim, liste kısalınca kendiliğinden geçerli aralığa çekilir; böylece
  // effect içinde setState çağırmadan aynı davranış korunur.
  const active = selected === null || assets.length === 0
    ? null
    : Math.min(selected, assets.length - 1);

  const tile = Math.floor((width - GRID_PADDING * 2 - GRID_GAP * 2) / 3);

  // Native Modal yerine ekranın üstüne anında binen katman: picker kapandıktan
  // hemen sonra kart gecikmesiz görünür, UIKit sunum sırası beklemez.
  useEffect(() => {
    if (!visible) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelected(null);
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  function move(from: number, direction: -1 | 1) {
    const to = from + direction;
    if (to < 0 || to >= assets.length) return;
    onMove(from, to);
    setSelected(to);
  }

  function remove(index: number) {
    onRemove(index);
    setSelected(null);
  }

  function close() {
    setSelected(null);
    onClose();
  }

  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        elevation: 100,
        backgroundColor: colors.background,
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            onPress={close}
            style={styles.headerButton}
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>
              {t('messages.mediaSelectedCount', { count: assets.length })}
            </AppText>
            {assets.length > 1 ? (
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {t('messages.mediaReorderHint')}
              </AppText>
            ) : null}
          </View>
          {assets.length < MAX_CHAT_MEDIA ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.addMedia')}
              onPress={onPickMore}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: spacing.sm,
                paddingVertical: 7,
                borderRadius: radius.full,
                backgroundColor: colors.accentSoft,
              }}
            >
              <Ionicons name="add" size={16} color={colors.accent} />
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                {t('messages.addMedia')}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            padding: GRID_PADDING,
            paddingBottom: spacing.lg,
          }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>
            {assets.map((asset, index) => {
              const isSelected = active === index;
              return (
                <Pressable
                  key={`${asset.uri}:${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${asset.kind === 'video' ? t('messages.previewVideo') : t('messages.previewPhoto')} ${index + 1}`}
                  onPress={() => setSelected(isSelected ? null : index)}
                  style={{
                    width: tile,
                    height: tile,
                    borderRadius: radius.md,
                    borderWidth: 2,
                    borderColor: isSelected ? colors.accent : 'transparent',
                  }}
                >
                  <MediaThumb
                    uri={asset.uri}
                    kind={asset.kind}
                    width={tile - 4}
                    height={tile - 4}
                    borderRadius={radius.md - 2}
                    durationMs={asset.durationMs}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 7,
                      top: 7,
                      minWidth: 20,
                      height: 20,
                      paddingHorizontal: 5,
                      borderRadius: 10,
                      backgroundColor: 'rgba(0,0,0,0.55)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText variant="small" color="#fff" style={{ fontSize: 10, fontWeight: '700' }}>
                      {index + 1}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('messages.mediaRemove')}
                    hitSlop={6}
                    onPress={() => remove(index)}
                    style={{
                      position: 'absolute',
                      right: 5,
                      top: 5,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: 'rgba(0,0,0,0.58)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="close" size={15} color="#fff" />
                  </Pressable>
                  {asset.kind === 'video' ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        right: 6,
                        bottom: 6,
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        backgroundColor: 'rgba(0,0,0,0.45)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="videocam" size={11} color="#fff" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}

            {assets.length < MAX_CHAT_MEDIA ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('messages.addMedia')}
                onPress={onPickMore}
                style={{
                  width: tile,
                  height: tile,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  backgroundColor: colors.surface,
                }}
              >
                <Ionicons name="add" size={28} color={colors.accent} />
                <AppText variant="small" color={colors.muted}>
                  {assets.length}/{MAX_CHAT_MEDIA}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>

        {active !== null && assets.length > 1 ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.mediaMoveBack')}
              disabled={active === 0}
              onPress={() => move(active, -1)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: spacing.sm,
                paddingVertical: 8,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                opacity: active === 0 ? 0.35 : 1,
              }}
            >
              <Ionicons name="arrow-back" size={16} color={colors.text} />
              <AppText variant="small">{t('messages.mediaMoveBack')}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.mediaMoveForward')}
              disabled={active === assets.length - 1}
              onPress={() => move(active, 1)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: spacing.sm,
                paddingVertical: 8,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                opacity: active === assets.length - 1 ? 0.35 : 1,
              }}
            >
              <AppText variant="small">{t('messages.mediaMoveForward')}</AppText>
              <Ionicons name="arrow-forward" size={16} color={colors.text} />
            </Pressable>
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.mediaRemove')}
              onPress={() => remove(active)}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.dangerSoft,
              }}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Pressable>
          </View>
        ) : null}

        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingTop: spacing.sm,
            paddingBottom: spacing.xs,
          }}
        >
          <Pressable
            accessibilityRole="button"
            disabled={assets.length === 0}
            onPress={() => {
              if (assets.length > 0) {
                setSelected(null);
                onSend(assets);
              }
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
              height: 50,
              borderRadius: radius.full,
              backgroundColor: assets.length > 0 ? colors.accent : colors.surfaceStrong,
            }}
          >
            <Ionicons
              name="send"
              size={18}
              color={assets.length > 0 ? colors.onPrimary : colors.muted}
            />
            <AppText
              variant="body"
              color={assets.length > 0 ? colors.onPrimary : colors.muted}
              style={{ fontWeight: '700' }}
            >
              {t('messages.mediaSendCount', { count: assets.length })}
            </AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
