import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { ChatMediaAsset } from '../useChatMediaSend';

interface ComposerMediaPreviewModalProps {
  visible: boolean;
  assets: ChatMediaAsset[];
  initialIndex: number;
  onClose: () => void;
  /** Önizlemeden tek kullanımlık (view once) işaretini aç/kapat. */
  onToggleViewOnce?: (index: number) => void;
  /** Önizlemeden doğrudan gönder: kalıcı ya da tek seferlik seçimiyle yollar. */
  onSend?: () => void;
}

const CHIP_DIM = 'rgba(255,255,255,0.78)';
const GLASS_LINE = 'rgba(255,255,255,0.16)';

function LocalVideoPreview({ uri, width, height }: { uri: string; width: number; height: number }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
  });
  return (
    <VideoView
      player={player}
      style={{ width, height, backgroundColor: '#000' }}
      contentFit="contain"
      nativeControls
    />
  );
}

function PreviewContent({
  assets,
  initialIndex,
  onClose,
  onToggleViewOnce,
  onSend,
}: Omit<ComposerMediaPreviewModalProps, 'visible'>) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const startIndex = Math.min(Math.max(0, initialIndex), Math.max(0, assets.length - 1));
  const [index, setIndex] = useState(startIndex);
  const current = assets[index];
  const viewOnce = Boolean(current?.viewOnce);

  function chooseViewOnce(next: boolean) {
    if (!current || !onToggleViewOnce) return;
    if (Boolean(current.viewOnce) === next) return;
    onToggleViewOnce(index);
  }

  const sendLabel =
    assets.length > 1 ? t('messages.mediaSendCount', { count: assets.length }) : t('messages.send');

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View
        style={[
          styles.topBar,
          { top: insets.top + spacing.xs },
        ]}
      >
        <View style={styles.counterPill}>
          <AppText variant="small" color="#fff" style={styles.counterText}>
            {index + 1} / {assets.length}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={10}
          onPress={onClose}
          style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.78 } : null]}
        >
          <Ionicons name="close" size={20} color="#fff" />
        </Pressable>
      </View>

      <FlatList
        data={assets}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        keyExtractor={(item, itemIndex) => `${item.uri}:${itemIndex}`}
        initialScrollIndex={startIndex}
        getItemLayout={(_, itemIndex) => ({
          length: width,
          offset: width * itemIndex,
          index: itemIndex,
        })}
        onScrollToIndexFailed={() => undefined}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / width);
          setIndex(Math.min(Math.max(0, next), assets.length - 1));
        }}
        renderItem={({ item }) =>
          item.kind === 'video' ? (
            <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
              <LocalVideoPreview uri={item.uri} width={width} height={height} />
            </View>
          ) : (
            <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
              <Image
                source={{ uri: item.uri }}
                style={{ width, height }}
                contentFit="contain"
                transition={100}
              />
            </View>
          )
        }
      />

      <View
        pointerEvents="box-none"
        style={[
          styles.bottomPanel,
          { bottom: insets.bottom + spacing.md },
        ]}
      >
        {viewOnce ? (
          <View pointerEvents="none" style={styles.viewOnceNote}>
            <View style={styles.noteIcon}>
              <Ionicons name="eye-outline" size={14} color={colors.onPrimary} />
            </View>
            <AppText variant="small" color="#fff" style={styles.noteText}>
              {t('messages.viewOncePreviewNote')}
            </AppText>
          </View>
        ) : null}

        <View style={styles.actionRow}>
          {onToggleViewOnce && current ? (
            <View style={styles.segmentTrack}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('messages.mediaPermanent')}
                accessibilityState={{ selected: !viewOnce }}
                onPress={() => chooseViewOnce(false)}
                style={({ pressed }) => [
                  styles.segmentOption,
                  !viewOnce ? styles.segmentOptionActive : null,
                  pressed ? { opacity: 0.82 } : null,
                ]}
              >
                <Ionicons
                  name="albums-outline"
                  size={15}
                  color={!viewOnce ? colors.onPrimary : CHIP_DIM}
                />
                <AppText
                  variant="small"
                  color={!viewOnce ? colors.onPrimary : CHIP_DIM}
                  numberOfLines={1}
                  style={styles.segmentLabel}
                >
                  {t('messages.mediaPermanent')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('messages.viewOnceShort')}
                accessibilityState={{ selected: viewOnce }}
                onPress={() => chooseViewOnce(true)}
                style={({ pressed }) => [
                  styles.segmentOption,
                  viewOnce ? styles.segmentOptionActive : null,
                  pressed ? { opacity: 0.82 } : null,
                ]}
              >
                <Ionicons
                  name="eye-outline"
                  size={15}
                  color={viewOnce ? colors.onPrimary : CHIP_DIM}
                />
                <AppText
                  variant="small"
                  color={viewOnce ? colors.onPrimary : CHIP_DIM}
                  numberOfLines={1}
                  style={styles.segmentLabel}
                >
                  {t('messages.viewOnceShort')}
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {onSend ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sendLabel}
              hitSlop={6}
              onPress={onSend}
              style={({ pressed }) => [styles.sendButton, pressed ? { opacity: 0.86 } : null]}
            >
              <Ionicons name="send" size={20} color={colors.onPrimary} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

/** Yazma alanı üstündeki şeritten seçilen yerel medyanın büyük önizlemesi. */
export function ComposerMediaPreviewModal({
  visible,
  assets,
  initialIndex,
  onClose,
  onToggleViewOnce,
  onSend,
}: ComposerMediaPreviewModalProps) {
  if (!visible || assets.length === 0) return null;
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <PreviewContent
        key={`${initialIndex}:${assets.length}`}
        assets={assets}
        initialIndex={initialIndex}
        onClose={onClose}
        onToggleViewOnce={onToggleViewOnce}
        onSend={onSend}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  topBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counterPill: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.48)',
    borderWidth: 1,
    borderColor: GLASS_LINE,
  },
  counterText: { fontWeight: '700' },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: GLASS_LINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomPanel: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  viewOnceNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.62)',
    borderWidth: 1,
    borderColor: GLASS_LINE,
  },
  noteIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  noteText: { flexShrink: 1, fontWeight: '700', lineHeight: 16 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  segmentTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    height: 50,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: GLASS_LINE,
  },
  segmentOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    paddingHorizontal: 4,
    borderRadius: radius.full,
  },
  segmentOptionActive: { backgroundColor: colors.accent },
  segmentLabel: { fontWeight: '800', fontSize: 12, lineHeight: 15 },
  sendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    shadowColor: '#000',
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
});
