import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import {
  deleteSticker,
  deleteStickerPack,
  fetchMyStickerPacks,
  renameSticker,
  renameStickerPack,
  setStickerPackShared,
} from './api';
import { CapsAddTile, CapsStickerTile, CAPS_TILE_GAP, useCapsTileSize } from './CapsTile';
import { Checkerboard } from './StickerCropStage';
import { StickerStudio } from './StickerStudio';
import {
  STICKER_INFO_PREVIEW_SIZE,
  type Sticker,
  type StickerPack,
} from './types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Caps ekranının "Kitaplığım" sekmesi: paket oluşturma, yeniden adlandırma,
 * paylaşım anahtarı, cap ekleme, cap adını düzenleme ve silme/kaldırma.
 * Paket sayısında sınır yoktur; üstteki yatay paket çipleriyle seçim yapılır.
 */
export function StickerLibrary() {
  const { t } = useI18n();
  const [packs, setPacks] = useState<StickerPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioPackId, setStudioPackId] = useState<string | null>(null);

  const [editPack, setEditPack] = useState<StickerPack | null>(null);
  const [editPackOpen, setEditPackOpen] = useState(false);
  const [editPackTitle, setEditPackTitle] = useState('');
  const [savingPack, setSavingPack] = useState(false);

  const [editSticker, setEditSticker] = useState<Sticker | null>(null);
  const [editStickerOpen, setEditStickerOpen] = useState(false);
  const [editStickerName, setEditStickerName] = useState('');
  const [savingSticker, setSavingSticker] = useState(false);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const messageFor = useCallback(
    (err: unknown, fallback: Parameters<typeof t>[0]): string =>
      err instanceof DataError ? t(err.messageKey) : t(fallback),
    [t]
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setLoadError(null);
      try {
        const next = await fetchMyStickerPacks();
        if (!mountedRef.current) return;
        setPacks(next);
        setSelectedId((prev) =>
          prev && next.some((pack) => pack.id === prev) ? prev : (next[0]?.id ?? null)
        );
      } catch (err) {
        if (mountedRef.current) setLoadError(messageFor(err, 'stickers.errors.load'));
      } finally {
        if (mountedRef.current && !silent) setLoading(false);
      }
    },
    [messageFor]
  );

  useEffect(() => {
    let active = true;
    fetchMyStickerPacks()
      .then((next) => {
        if (!active) return;
        setPacks(next);
        setSelectedId(next[0]?.id ?? null);
      })
      .catch((err) => {
        if (active) setLoadError(messageFor(err, 'stickers.errors.load'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [messageFor]);

  function clearMessages() {
    setError(null);
    setNotice(null);
  }

  function openStudio(packId: string | null = null) {
    clearMessages();
    setStudioPackId(packId);
    setStudioOpen(true);
  }

  function handleStudioClose() {
    setStudioOpen(false);
    void load(true);
  }

  const handleStudioChanged = useCallback(
    (packId?: string | null) => {
      if (packId) setSelectedId(packId);
      void load(true);
    },
    [load]
  );

  function openEditPack(pack: StickerPack) {
    setEditPackTitle(pack.title);
    setEditPack(pack);
    clearMessages();
    setEditPackOpen(true);
  }

  function openEditSticker(sticker: Sticker) {
    setEditStickerName(sticker.name ?? '');
    setEditSticker(sticker);
    clearMessages();
    setEditStickerOpen(true);
  }

  async function handleRenamePack() {
    if (!editPack || savingPack) return;
    const title = editPackTitle.trim();
    setError(null);
    setNotice(null);
    if (!title) {
      setError(t('stickers.errors.invalidTitle'));
      return;
    }
    setSavingPack(true);
    try {
      await renameStickerPack(editPack.id, title);
      if (!mountedRef.current) return;
      setPacks((prev) =>
        prev.map((item) => (item.id === editPack.id ? { ...item, title } : item))
      );
      setEditPackOpen(false);
      setNotice(t('stickers.updated'));
    } catch (err) {
      if (mountedRef.current) setError(messageFor(err, 'stickers.errors.save'));
    } finally {
      if (mountedRef.current) setSavingPack(false);
    }
  }

  async function handleRenameSticker() {
    if (!editSticker || savingSticker) return;
    const name = editStickerName.trim();
    setError(null);
    setNotice(null);
    setSavingSticker(true);
    try {
      const updated = await renameSticker(editSticker.id, name || null);
      if (!mountedRef.current) return;
      setPacks((prev) =>
        prev.map((pack) =>
          pack.id === editSticker.packId
            ? {
                ...pack,
                stickers: pack.stickers.map((item) =>
                  item.id === updated.id ? updated : item
                ),
              }
            : pack
        )
      );
      setEditStickerOpen(false);
      setNotice(t('stickers.updated'));
    } catch (err) {
      if (mountedRef.current) setError(messageFor(err, 'stickers.errors.save'));
    } finally {
      if (mountedRef.current) setSavingSticker(false);
    }
  }

  async function handleToggleShare(pack: StickerPack, shared: boolean) {
    if (sharingId) return;
    setSharingId(pack.id);
    setError(null);
    setNotice(null);
    try {
      await setStickerPackShared(pack.id, shared);
      if (!mountedRef.current) return;
      setPacks((prev) =>
        prev.map((item) => (item.id === pack.id ? { ...item, isShared: shared } : item))
      );
    } catch (err) {
      if (mountedRef.current) setError(messageFor(err, 'stickers.errors.save'));
    } finally {
      if (mountedRef.current) setSharingId(null);
    }
  }

  function confirmDeletePack(pack: StickerPack) {
    if (deletingId) return;
    Alert.alert(
      t('stickers.deletePackConfirmTitle'),
      t('stickers.deletePackConfirmBody', { title: pack.title }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            setDeletingId(pack.id);
            setError(null);
            setNotice(null);
            deleteStickerPack(pack.id)
              .then(async () => {
                if (!mountedRef.current) return;
                setSelectedId((prev) => (prev === pack.id ? null : prev));
                await load(true);
                if (mountedRef.current) setNotice(t('stickers.deleted'));
              })
              .catch((err) => {
                if (mountedRef.current) setError(messageFor(err, 'stickers.errors.delete'));
              })
              .finally(() => {
                if (mountedRef.current) setDeletingId(null);
              });
          },
        },
      ]
    );
  }

  function confirmDeleteSticker(stickerId: string) {
    if (deletingId) return;
    Alert.alert(
      t('stickers.deleteStickerConfirmTitle'),
      t('stickers.deleteStickerConfirmBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            setDeletingId(stickerId);
            setError(null);
            setNotice(null);
            deleteSticker(stickerId)
              .then(async () => {
                await load(true);
                if (mountedRef.current) setNotice(t('stickers.deleted'));
              })
              .catch((err) => {
                if (mountedRef.current) setError(messageFor(err, 'stickers.errors.delete'));
              })
              .finally(() => {
                if (mountedRef.current) setDeletingId(null);
              });
          },
        },
      ]
    );
  }

  function handleDeleteStickerFromSheet() {
    if (!editSticker) return;
    const targetId = editSticker.id;
    setEditStickerOpen(false);
    confirmDeleteSticker(targetId);
  }

  const activePack =
    packs.find((pack) => pack.id === selectedId) ?? packs[0] ?? null;
  const tileSize = useCapsTileSize();

  return (
    <View style={{ gap: spacing.lg }}>
      <LinearGradient
        colors={[colors.accentSoft, colors.surface]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Ionicons name="sparkles" size={17} color={colors.accent} />
        </View>
        <AppText
          variant="small"
          color={colors.textSecondary}
          style={{ flex: 1, lineHeight: 17 }}
        >
          {t('stickers.limitsHint')}
        </AppText>
      </LinearGradient>

      {notice ? <Notice tone="success" message={notice} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}

      {loading ? (
        <View
          style={{
            borderRadius: radius.xl,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.lg,
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 15,
                backgroundColor: colors.surfaceStrong,
              }}
            />
            <View style={{ flex: 1, gap: 6 }}>
              <View
                style={{
                  width: '48%',
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: colors.surfaceStrong,
                }}
              />
              <View
                style={{
                  width: '30%',
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: colors.surfaceStrong,
                }}
              />
            </View>
          </View>
          <View
            style={{
              height: 58,
              borderRadius: radius.lg,
              backgroundColor: colors.surfaceStrong,
            }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: CAPS_TILE_GAP }}>
            {[0, 1, 2].map((item) => (
              <View
                key={item}
                style={{
                  width: tileSize,
                  height: tileSize,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surfaceStrong,
                }}
              />
            ))}
          </View>
        </View>
      ) : loadError ? (
        <View
          style={{
            gap: spacing.md,
            padding: spacing.lg,
            borderRadius: radius.xl,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Notice tone="error" message={loadError} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load()} />
        </View>
      ) : packs.length === 0 ? (
        <LinearGradient
          colors={[colors.surface, colors.accentSoft]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            alignItems: 'center',
            gap: spacing.md,
            paddingVertical: spacing.xl,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <View
            style={{
              width: 68,
              height: 68,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              shadowColor: colors.accent,
              shadowOpacity: 0.16,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: 3,
            }}
          >
            <View
              style={{
                position: 'absolute',
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: colors.accentSoft,
              }}
            />
            <Ionicons name="happy-outline" size={28} color={colors.accent} />
          </View>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={{ textAlign: 'center', paddingHorizontal: spacing.md }}
          >
            {t('stickers.noPacks')}
          </AppText>
          <Button label={t('stickers.create')} onPress={() => openStudio(null)} />
        </LinearGradient>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingEnd: 4 }}
          >
            {packs.map((pack) => (
              <PackChip
                key={pack.id}
                label={pack.title}
                count={pack.stickerCount}
                active={activePack?.id === pack.id}
                onPress={() => {
                  clearMessages();
                  setSelectedId(pack.id);
                }}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('stickers.newPack')}
              onPress={() => openStudio(null)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: radius.full,
                backgroundColor: colors.accentSoft,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.background,
                }}
              >
                <Ionicons name="add" size={14} color={colors.accent} />
              </View>
              <AppText
                variant="caption"
                color={colors.accent}
                style={{ fontWeight: '700' }}
                numberOfLines={1}
              >
                {t('stickers.newPack')}
              </AppText>
            </Pressable>
          </ScrollView>

          {activePack ? (
            <View
              style={{
                borderRadius: radius.xl,
                backgroundColor: colors.surface,
                shadowColor: colors.accent,
                shadowOpacity: 0.12,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 8 },
                elevation: 4,
              }}
            >
              <View
                style={{
                  borderRadius: radius.xl,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  overflow: 'hidden',
                }}
              >
              <LinearGradient
                colors={[colors.accentSoft, colors.surface]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ padding: spacing.lg, gap: spacing.md }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 15,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.background,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Ionicons name="albums" size={20} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <AppText
                      variant="heading"
                      numberOfLines={1}
                      style={{ fontWeight: '800' }}
                    >
                      {activePack.title}
                    </AppText>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        flexWrap: 'wrap',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="images-outline" size={12} color={colors.muted} />
                        <AppText
                          variant="small"
                          color={colors.textSecondary}
                          style={{ fontWeight: '600' }}
                        >
                          {t('stickers.packCount', { count: activePack.stickerCount })}
                        </AppText>
                      </View>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: radius.full,
                          backgroundColor: colors.background,
                          borderWidth: 1,
                          borderColor: colors.border,
                        }}
                      >
                        <Ionicons
                          name={activePack.isShared ? 'globe-outline' : 'lock-closed-outline'}
                          size={10}
                          color={activePack.isShared ? colors.accent : colors.muted}
                        />
                        <AppText
                          variant="small"
                          color={activePack.isShared ? colors.accent : colors.muted}
                          style={{ fontWeight: '700', fontSize: 10 }}
                        >
                          {activePack.isShared
                            ? t('stickers.packShared')
                            : t('stickers.packPrivate')}
                        </AppText>
                      </View>
                    </View>
                  </View>
                  <IconButton
                    icon="pencil-outline"
                    label={t('stickers.editPack')}
                    disabled={deletingId !== null}
                    onPress={() => openEditPack(activePack)}
                  />
                  <IconButton
                    icon="trash-outline"
                    label={t('stickers.deletePack')}
                    danger
                    busy={deletingId === activePack.id}
                    disabled={deletingId !== null}
                    onPress={() => confirmDeletePack(activePack)}
                  />
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    backgroundColor: colors.background,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.accentSoft,
                    }}
                  >
                    <Ionicons name="globe-outline" size={17} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="caption" style={{ fontWeight: '700' }}>
                      {t('stickers.shareLibrary')}
                    </AppText>
                    <AppText variant="small" color={colors.muted} style={{ lineHeight: 14 }}>
                      {t('stickers.shareHint')}
                    </AppText>
                  </View>
                  {sharingId === activePack.id ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Switch
                      accessibilityLabel={t('stickers.shareLibrary')}
                      value={activePack.isShared}
                      disabled={sharingId !== null}
                      onValueChange={(value) => void handleToggleShare(activePack, value)}
                      trackColor={{ false: colors.border, true: colors.accent }}
                      thumbColor={colors.background}
                    />
                  )}
                </View>
              </LinearGradient>

              <View style={{ padding: spacing.lg, paddingTop: spacing.md, gap: spacing.md }}>
                {activePack.stickers.length === 0 ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.md,
                      backgroundColor: colors.background,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Ionicons name="images-outline" size={16} color={colors.muted} />
                    <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
                      {t('stickers.packEmpty')}
                    </AppText>
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: CAPS_TILE_GAP }}>
                  {activePack.stickers.map((sticker) => {
                    const stickerBusy = deletingId === sticker.id;
                    return (
                      <CapsStickerTile
                        key={sticker.id}
                        sticker={sticker}
                        size={tileSize}
                        accessibilityLabel={
                          sticker.name
                            ? t('stickers.stickerName', { name: sticker.name })
                            : t('stickers.editSticker')
                        }
                        accessibilityHint={t('stickers.tapToEdit')}
                        disabled={deletingId !== null}
                        showEditBadge
                        busy={stickerBusy}
                        onPress={() => openEditSticker(sticker)}
                      />
                    );
                  })}
                  <CapsAddTile
                    size={tileSize}
                    label={t('stickers.addSticker')}
                    disabled={deletingId !== null}
                    onPress={() => openStudio(activePack.id)}
                  />
                </View>

              </View>
              </View>
            </View>
          ) : null}
        </>
      )}

      <BottomSheet
        visible={editPackOpen && editPack !== null}
        title={t('stickers.editPack')}
        onClose={() => setEditPackOpen(false)}
        onDismiss={() => {
          setEditPack(null);
          setEditPackTitle('');
        }}
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('stickers.packTitleLabel')}
          </AppText>
          <Input
            placeholder={t('stickers.newPackPlaceholder')}
            value={editPackTitle}
            onChangeText={(value) => {
              setEditPackTitle(value);
              clearMessages();
            }}
            maxLength={40}
            editable={!savingPack}
            returnKeyType="done"
            onSubmitEditing={() => void handleRenamePack()}
          />
          <Button
            label={t('common.save')}
            onPress={() => void handleRenamePack()}
            disabled={savingPack || !editPackTitle.trim()}
            loading={savingPack}
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={editStickerOpen && editSticker !== null}
        title={t('stickers.editSticker')}
        onClose={() => setEditStickerOpen(false)}
        onDismiss={() => {
          setEditSticker(null);
          setEditStickerName('');
        }}
      >
        {editSticker ? (
          <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            <View style={{ alignItems: 'center', paddingVertical: spacing.md }}>
              <View
                style={{
                  width: STICKER_INFO_PREVIEW_SIZE,
                  height: STICKER_INFO_PREVIEW_SIZE,
                  borderRadius: radius.xl,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Checkerboard size={STICKER_INFO_PREVIEW_SIZE} />
                <Image
                  source={{ uri: editSticker.url }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="contain"
                  transition={120}
                />
              </View>
            </View>
            <View style={{ gap: 2 }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('stickers.capNameLabel')}
              </AppText>
              <Input
                placeholder={t('stickers.capNamePlaceholder')}
                value={editStickerName}
                onChangeText={(value) => {
                  setEditStickerName(value);
                  clearMessages();
                }}
                maxLength={40}
                editable={!savingSticker}
                returnKeyType="done"
                onSubmitEditing={() => void handleRenameSticker()}
              />
              <AppText variant="small" color={colors.muted}>
                {t('stickers.nameHint')}
              </AppText>
            </View>
            <Button
              label={t('common.save')}
              onPress={() => void handleRenameSticker()}
              disabled={savingSticker}
              loading={savingSticker}
            />
            <Button
              label={t('stickers.deleteSticker')}
              variant="danger"
              onPress={handleDeleteStickerFromSheet}
              disabled={savingSticker || deletingId !== null}
            />
          </View>
        ) : null}
      </BottomSheet>

      <StickerStudio
        visible={studioOpen}
        onClose={handleStudioClose}
        initialPackId={studioPackId}
        onChanged={handleStudioChanged}
      />
    </View>
  );
}

function PackChip({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        maxWidth: 196,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radius.full,
        backgroundColor: active ? colors.primary : colors.surface,
        borderWidth: 1,
        borderColor: active ? colors.primary : colors.border,
        shadowColor: colors.primary,
        shadowOpacity: active ? 0.24 : 0,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: active ? 3 : 0,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <AppText
        variant="caption"
        color={active ? colors.onPrimary : colors.textSecondary}
        style={{ fontWeight: active ? '700' : '600', flexShrink: 1 }}
        numberOfLines={1}
      >
        {label}
      </AppText>
      {count > 0 ? (
        <View
          style={{
            minWidth: 20,
            height: 20,
            paddingHorizontal: 5,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: active ? colors.background : colors.surfaceStrong,
          }}
        >
          <AppText
            variant="small"
            color={active ? colors.accent : colors.textSecondary}
            style={{ fontWeight: '800', fontSize: 10 }}
          >
            {count}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
  busy = false,
  danger = false,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
}) {
  const tint = danger ? colors.danger : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: danger ? colors.dangerSoft : colors.background,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: disabled && !busy ? 0.45 : pressed ? 0.75 : 1,
        transform: [{ scale: pressed && !disabled ? 0.96 : 1 }],
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={tint} />
      ) : (
        <Ionicons name={icon} size={17} color={tint} />
      )}
    </Pressable>
  );
}
