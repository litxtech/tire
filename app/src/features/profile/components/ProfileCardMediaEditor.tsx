import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import {
  addProfileCardMedia,
  CARD_MEDIA_LIMIT,
  removeProfileCardMedia,
  reorderProfileCardMedia,
  type CardMediaItem,
} from '../cardMedia';
import {
  pickCardAssets,
  uploadCardAsset,
  validateCardAsset,
  type CardPickedAsset,
} from '../cardMediaUpload';

const ROW_HEIGHT = 72;
const ROW_GAP = 8;
const ROW_STRIDE = ROW_HEIGHT + ROW_GAP;

interface UploadProgressState {
  index: number;
  total: number;
  ratio: number;
  kind: 'photo' | 'video';
}

interface ProfileCardMediaEditorProps {
  items: CardMediaItem[];
  userId: string;
  onItemsChange: (items: CardMediaItem[]) => void;
  onClose: () => void;
}

interface DraggableRowProps {
  item: CardMediaItem;
  index: number;
  count: number;
  disabled: boolean;
  onDrop: (from: number, to: number) => void;
  onMoveFirst: (id: string) => void;
  onRemove: (id: string) => void;
}

function DraggableMediaRow({
  item,
  index,
  count,
  disabled,
  onDrop,
  onMoveFirst,
  onRemove,
}: DraggableRowProps) {
  const { t } = useI18n();
  const [dragY] = useState(() => new Animated.Value(0));
  const [dragging, setDragging] = useState(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled,
        onMoveShouldSetPanResponder: (_, gesture) =>
          !disabled &&
          Math.abs(gesture.dy) > 3 &&
          Math.abs(gesture.dy) >= Math.abs(gesture.dx),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          setDragging(true);
          dragY.stopAnimation();
          dragY.setValue(0);
        },
        onPanResponderMove: (_, gesture) => {
          dragY.setValue(gesture.dy);
        },
        onPanResponderRelease: (_, gesture) => {
          setDragging(false);
          const rawTarget = index + Math.round(gesture.dy / ROW_STRIDE);
          const target = Math.max(0, Math.min(count - 1, rawTarget));
          Animated.spring(dragY, {
            toValue: 0,
            friction: 9,
            tension: 120,
            useNativeDriver: true,
          }).start();
          if (target !== index) onDrop(index, target);
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          Animated.spring(dragY, {
            toValue: 0,
            friction: 9,
            tension: 120,
            useNativeDriver: true,
          }).start();
        },
      }),
    [count, disabled, dragY, index, onDrop]
  );

  const thumbUri = item.kind === 'video' ? item.thumbUrl ?? null : item.url;
  const isVideo = item.kind === 'video';

  return (
    <Animated.View
      style={[
        styles.row,
        dragging ? styles.rowDragging : null,
        { transform: [{ translateY: dragY }, { scale: dragging ? 1.02 : 1 }] },
      ]}
    >
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={t('profile.cardMediaDragHint')}
        {...panResponder.panHandlers}
        style={styles.dragHandle}
      >
        <Ionicons name="ellipsis-vertical" size={18} color={colors.muted} />
      </View>

      <View style={styles.thumbWrap}>
        {thumbUri ? (
          <Image
            source={{ uri: thumbUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={100}
            recyclingKey={item.id}
          />
        ) : (
          <View style={styles.thumbFallback}>
            <Ionicons
              name={isVideo ? 'videocam-outline' : 'image-outline'}
              size={20}
              color={colors.muted}
            />
          </View>
        )}
        {isVideo ? (
          <View style={styles.videoBadge}>
            <Ionicons name="play" size={10} color="#FFFFFF" />
          </View>
        ) : null}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" style={{ fontWeight: '700' }}>
          {`#${index + 1}`}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {isVideo && item.durationMs
            ? `${t('feed.video')} · ${Math.max(1, Math.round(item.durationMs / 1000))}s`
            : isVideo
              ? t('feed.video')
              : t('messages.previewPhoto')}
        </AppText>
      </View>

      {index > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.cardMediaMoveFirst')}
          disabled={disabled || dragging}
          hitSlop={6}
          onPress={() => onMoveFirst(item.id)}
          style={({ pressed }) => [
            styles.rowAction,
            pressed ? { opacity: 0.7 } : null,
            disabled || dragging ? { opacity: 0.4 } : null,
          ]}
        >
          <Ionicons name="arrow-up" size={16} color={colors.accent} />
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.remove')}
        disabled={disabled || dragging}
        hitSlop={6}
        onPress={() => onRemove(item.id)}
        style={({ pressed }) => [
          styles.rowAction,
          styles.rowRemove,
          pressed ? { opacity: 0.7 } : null,
          disabled || dragging ? { opacity: 0.4 } : null,
        ]}
      >
        <Ionicons name="trash-outline" size={16} color={colors.danger} />
      </Pressable>
    </Animated.View>
  );
}

export function ProfileCardMediaEditor({
  items,
  userId,
  onItemsChange,
  onClose,
}: ProfileCardMediaEditorProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [progress, setProgress] = useState<UploadProgressState | null>(null);
  const mountedRef = useRef(true);
  const latestItemsRef = useRef(items);

  useEffect(() => {
    latestItemsRef.current = items;
  }, [items]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const full = items.length >= CARD_MEDIA_LIMIT;

  const reportError = (caught: unknown) => {
    if (!mountedRef.current) return;
    setErrorKey(
      caught instanceof DataError ? caught.messageKey : 'profile.cardMediaError'
    );
  };

  async function addMedia(kind: 'photo' | 'video', placeFirst: boolean) {
    if (busy) return;
    const remaining = CARD_MEDIA_LIMIT - latestItemsRef.current.length;
    if (remaining <= 0) {
      setErrorKey('profile.cardMediaLimit');
      return;
    }
    setErrorKey(null);
    let picked: CardPickedAsset[] = [];
    try {
      picked = await pickCardAssets(kind, kind === 'photo' ? remaining : 1);
    } catch (caught) {
      reportError(caught);
      return;
    }
    if (picked.length === 0) return;

    setBusy(true);
    let nextItems = latestItemsRef.current;
    try {
      for (let index = 0; index < picked.length; index += 1) {
        const asset = picked[index];
        const validation = validateCardAsset(asset);
        if (validation) throw new DataError(validation);
        setProgress({ index: index + 1, total: picked.length, ratio: 0, kind });
        const media = await uploadCardAsset(asset, userId, (update) => {
          if (mountedRef.current) {
            setProgress({
              index: index + 1,
              total: picked.length,
              ratio: Math.max(0, Math.min(1, update.ratio)),
              kind,
            });
          }
        });
        setProgress({ index: index + 1, total: picked.length, ratio: 1, kind });
        const created = await addProfileCardMedia({
          kind: media.kind,
          url: media.url,
          thumbUrl: media.thumbUrl ?? null,
          width: media.width,
          height: media.height,
          durationMs: media.durationMs,
          sizeBytes: media.sizeBytes,
          placeFirst,
        });
        nextItems = placeFirst ? [created, ...nextItems] : [...nextItems, created];
        if (mountedRef.current) onItemsChange(nextItems);
      }
    } catch (caught) {
      reportError(caught);
    } finally {
      if (mountedRef.current) {
        setBusy(false);
        setProgress(null);
      }
    }
  }

  async function removeItem(id: string) {
    if (busy) return;
    const previous = latestItemsRef.current;
    const next = previous.filter((entry) => entry.id !== id);
    setErrorKey(null);
    setBusy(true);
    onItemsChange(next);
    try {
      await removeProfileCardMedia(id);
    } catch (caught) {
      onItemsChange(previous);
      reportError(caught);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  async function applyReorder(next: CardMediaItem[]) {
    if (busy) return;
    const previous = latestItemsRef.current;
    setErrorKey(null);
    setBusy(true);
    onItemsChange(next);
    try {
      await reorderProfileCardMedia(next.map((entry) => entry.id));
    } catch (caught) {
      onItemsChange(previous);
      reportError(caught);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  function dropRow(from: number, to: number) {
    if (from === to || from < 0 || to < 0) return;
    const previous = latestItemsRef.current;
    const next = [...previous];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
    void applyReorder(next);
  }

  function moveFirst(id: string) {
    const current = latestItemsRef.current;
    const index = current.findIndex((entry) => entry.id === id);
    if (index <= 0) return;
    const next = [current[index], ...current.slice(0, index), ...current.slice(index + 1)];
    void applyReorder(next);
  }

  function handleClose() {
    if (busy) return;
    onClose();
  }

  const progressPercent = progress ? Math.round(progress.ratio * 100) : 0;

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={handleClose}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm }]}>
        <View style={styles.grabber} pointerEvents="none" />
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="heading">{t('profile.cardMediaTitle')}</AppText>
            <AppText variant="small" color={colors.muted}>
              {`${items.length}/${CARD_MEDIA_LIMIT} · ${t('profile.cardMediaDragHint')}`}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            disabled={busy}
            onPress={handleClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed ? { opacity: 0.75 } : null,
              busy ? { opacity: 0.4 } : null,
            ]}
          >
            <Ionicons name="close" size={18} color={colors.text} />
          </Pressable>
        </View>

        <AppText variant="small" color={colors.textSecondary}>
          {t('profile.cardMediaHint')}
        </AppText>

        <View style={{ gap: spacing.sm }}>
          <View style={styles.addRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profile.cardMediaAddPhotos')}
              disabled={busy || full}
              onPress={() => void addMedia('photo', false)}
              style={({ pressed }) => [
                styles.addButton,
                pressed ? { opacity: 0.8 } : null,
                busy || full ? { opacity: 0.45 } : null,
              ]}
            >
              <Ionicons name="images-outline" size={17} color={colors.accent} />
              <AppText variant="caption" style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                {t('profile.cardMediaAddPhotos')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profile.cardMediaAddVideo')}
              disabled={busy || full}
              onPress={() => void addMedia('video', false)}
              style={({ pressed }) => [
                styles.addButton,
                pressed ? { opacity: 0.8 } : null,
                busy || full ? { opacity: 0.45 } : null,
              ]}
            >
              <Ionicons name="film-outline" size={17} color={colors.accent} />
              <AppText variant="caption" style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                {t('profile.cardMediaAddVideo')}
              </AppText>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.cardMediaAddVideoFirst')}
            disabled={busy || full}
            onPress={() => void addMedia('video', true)}
            style={({ pressed }) => [
              styles.addFirstButton,
              pressed ? { opacity: 0.8 } : null,
              busy || full ? { opacity: 0.45 } : null,
            ]}
          >
            <Ionicons name="play-skip-forward-outline" size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('profile.cardMediaAddVideoFirst')}
            </AppText>
          </Pressable>
        </View>

        {progress ? (
          <View style={styles.progressCard}>
            <View style={styles.progressRow}>
              <ActivityIndicator size="small" color={colors.accent} />
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                {t('profile.cardMediaUploading')}
              </AppText>
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
                {`${progress.index}/${progress.total} · %${progressPercent}`}
              </AppText>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.max(2, Math.min(100, progressPercent))}%` },
                ]}
              />
            </View>
          </View>
        ) : null}

        {errorKey ? <Notice tone="error" message={t(errorKey)} /> : null}

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {items.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Ionicons name="images-outline" size={30} color={colors.muted} />
              <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                {t('profile.cardMediaEmpty')}
              </AppText>
            </View>
          ) : (
            items.map((item, index) => (
              <View key={item.id} style={{ marginBottom: ROW_GAP }}>
                <DraggableMediaRow
                  item={item}
                  index={index}
                  count={items.length}
                  disabled={busy}
                  onDrop={dropRow}
                  onMoveFirst={moveFirst}
                  onRemove={(id) => void removeItem(id)}
                />
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      bottom: 0,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.78)',
      zIndex: 30,
    },
    panel: {
      width: '100%',
      maxHeight: '86%',
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      gap: spacing.sm,
      elevation: 18,
    },
    grabber: {
      alignSelf: 'center',
      width: 42,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      marginBottom: 2,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    closeButton: {
      width: 34,
      height: 34,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    addRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    addButton: {
      flex: 1,
      height: 46,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
    },
    addFirstButton: {
      height: 40,
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
    },
    progressCard: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: spacing.sm,
      gap: 6,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    progressTrack: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.surfaceStrong,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 3,
      backgroundColor: colors.accent,
    },
    list: {
      flexGrow: 0,
    },
    listContent: {
      paddingTop: 2,
      paddingBottom: spacing.xs,
    },
    row: {
      height: ROW_HEIGHT,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      zIndex: 1,
    },
    rowDragging: {
      borderColor: colors.accent,
      backgroundColor: colors.surfaceStrong,
      zIndex: 10,
      elevation: 8,
      shadowColor: '#000000',
      shadowOpacity: 0.24,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 5 },
    },
    dragHandle: {
      width: 30,
      height: ROW_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbWrap: {
      width: 50,
      height: 60,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
    },
    thumbFallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    videoBadge: {
      position: 'absolute',
      end: 4,
      bottom: 4,
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.62)',
    },
    rowAction: {
      width: 34,
      height: 34,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    rowRemove: {
      backgroundColor: colors.dangerSoft,
    },
    emptyWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xl,
    },
  })
);
