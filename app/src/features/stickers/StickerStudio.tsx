import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import type { ImageRef } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { uploadFileWithProgress } from '@/features/media/uploadFile';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import {
  addSticker,
  createStickerPack,
  deleteStickerFiles,
  fetchMyStickerPacks,
} from './api';
import type { PreparedSticker } from './compress';
import {
  DEFAULT_STICKER_CROP,
  loadStickerSource,
  normalizeStickerCrop,
  renderStickerCrop,
  type StickerCrop,
} from './crop';
import { Checkerboard, StickerCropStage } from './StickerCropStage';
import type { StickerPack } from './types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];
type StudioStep = 'pack' | 'image' | 'details' | 'done';

interface StickerStudioProps {
  visible: boolean;
  onClose: () => void;
  /** Belirli bir paketle doğrudan görsel adımından başlanır. */
  initialPackId?: string | null;
  /** Paket veya cap listesi değişti; kitaplık arka planda tazelenir. */
  onChanged: (packId?: string | null) => void;
}

interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
  /** PNG/WebP kaynak: saydam zemin korunur. */
  preserveAlpha: boolean;
}

const STEP_ORDER: StudioStep[] = ['pack', 'image', 'details'];
const ZOOM_PRESETS = [1, 2, 3, 4];

/**
 * Modern caps oluşturma akışı: tek sayfada üç adım —
 *   1) Paket seç ya da yeni paket oluştur,
 *   2) Galeriden görsel seç ve özel kırpma sahnesinde hizala,
 *   3) Ad ver, önizlemeyi onayla ve yükle.
 * Kırpma sistem `allowsEditing` ekranına bırakılmaz; iki parmakla büyütme,
 * sürükleme, kılavuz çizgileri ve saydamlık satrancı burada çalışır.
 */
export function StickerStudio(props: StickerStudioProps) {
  if (!props.visible) return null;
  // Modal her açılışta yeniden kurulur; adım/paket/görsel durumu temiz başlar.
  return (
    <StickerStudioModal
      key={props.initialPackId ?? 'new'}
      onClose={props.onClose}
      initialPackId={props.initialPackId ?? null}
      onChanged={props.onChanged}
    />
  );
}

function StickerStudioModal({
  onClose,
  initialPackId = null,
  onChanged,
}: Omit<StickerStudioProps, 'visible'>) {
  const { t, formatNumber } = useI18n();
  const { width: windowWidth } = useWindowDimensions();
  const stageSize = Math.min(360, Math.max(220, windowWidth - 40));

  const [packs, setPacks] = useState<StickerPack[]>([]);
  const [packsLoading, setPacksLoading] = useState(true);
  const [step, setStep] = useState<StudioStep>(initialPackId ? 'image' : 'pack');
  const [packId, setPackId] = useState<string | null>(initialPackId);
  const [newPackTitle, setNewPackTitle] = useState('');
  const [creatingPack, setCreatingPack] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [crop, setCrop] = useState<StickerCrop>(DEFAULT_STICKER_CROP);
  const [loadingImage, setLoadingImage] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [prepared, setPrepared] = useState<PreparedSticker | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const originalRef = useRef<ImageRef | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchMyStickerPacks()
      .then((list) => {
        if (!active) return;
        setPacks(list);
        if (initialPackId && !list.some((pack) => pack.id === initialPackId)) {
          setPackId(null);
          setStep('pack');
        }
      })
      .catch((error) => {
        if (!active) return;
        setStepError(
          error instanceof DataError ? t(error.messageKey) : t('stickers.errors.load')
        );
      })
      .finally(() => {
        if (active) setPacksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialPackId, t]);

  const activePack = packs.find((pack) => pack.id === packId) ?? null;

  const resetForNextCap = useCallback(() => {
    setPhoto(null);
    originalRef.current = null;
    setCrop(DEFAULT_STICKER_CROP);
    setPreparing(false);
    setPrepared(null);
    setName('');
    setProgress(null);
    setSaveError(null);
    setStepError(null);
    setStep('image');
  }, []);

  function handleBack() {
    if (saving || preparing || loadingImage) return;
    setStepError(null);
    if (step === 'details') {
      setPrepared(null);
      setStep('image');
      return;
    }
    if (step === 'image') {
      setStep('pack');
      return;
    }
    if (step === 'done') {
      onClose();
      return;
    }
    onClose();
  }

  function selectPack(pack: StickerPack) {
    setPackId(pack.id);
    setStepError(null);
    setStep(prepared ? 'details' : 'image');
  }

  async function handleCreatePack() {
    if (creatingPack) return;
    const title = newPackTitle.trim();
    setStepError(null);
    if (!title) {
      setStepError(t('stickers.errors.invalidTitle'));
      return;
    }
    setCreatingPack(true);
    try {
      const created = await createStickerPack(title);
      if (!mountedRef.current) return;
      setPacks((prev) => [created, ...prev]);
      setPackId(created.id);
      setNewPackTitle('');
      onChanged(created.id);
      setStep('image');
    } catch (error) {
      if (mountedRef.current) {
        setStepError(
          error instanceof DataError ? t(error.messageKey) : t('stickers.errors.save')
        );
      }
    } finally {
      if (mountedRef.current) setCreatingPack(false);
    }
  }

  async function pickImage() {
    if (loadingImage || preparing || saving) return;
    setStepError(null);
    try {
      // Android 13+ sistem seçicisi izin gerektirmez; iOS'ta kitaplık izni istenir.
      if (Platform.OS !== 'android') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          Alert.alert(t('stickers.photoPermissionTitle'), t('stickers.photoPermissionBody'));
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // Sistem kırpması kapalı: kırpma özel sahnede yapılır.
        allowsEditing: false,
        quality: 1,
        ...(Platform.OS === 'ios'
          ? {
              preferredAssetRepresentationMode:
                ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
            }
          : {}),
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      setLoadingImage(true);
      const ref = await loadStickerSource(asset.uri);
      if (ref.width <= 0 || ref.height <= 0) {
        throw new DataError('stickers.errors.invalidDimensions');
      }
      if (!mountedRef.current) return;
      originalRef.current = ref;
      const kindHint = `${asset.mimeType ?? ''} ${asset.fileName ?? ''} ${asset.uri ?? ''}`.toLowerCase();
      const preserveAlpha = kindHint.includes('png') || kindHint.includes('webp');
      setPhoto({ uri: asset.uri, width: ref.width, height: ref.height, preserveAlpha });
      setCrop(DEFAULT_STICKER_CROP);
      setPrepared(null);
    } catch (error) {
      if (mountedRef.current) {
        setStepError(
          error instanceof DataError ? t(error.messageKey) : t('stickers.cropFailed')
        );
      }
    } finally {
      if (mountedRef.current) setLoadingImage(false);
    }
  }

  function changeZoom(zoom: number) {
    if (!photo) return;
    const aspect = photo.width / photo.height;
    setCrop((prev) => normalizeStickerCrop({ ...prev, zoom }, aspect));
  }

  async function handleCropNext() {
    const ref = originalRef.current;
    if (!ref || preparing || !photo) return;
    setPreparing(true);
    setStepError(null);
    try {
      const next = await renderStickerCrop(ref, crop, {
        preserveAlpha: photo.preserveAlpha,
      });
      if (!mountedRef.current) return;
      setPrepared(next);
      setSaveError(null);
      setStep('details');
    } catch (error) {
      if (mountedRef.current) {
        setStepError(
          error instanceof DataError ? t(error.messageKey) : t('stickers.cropFailed')
        );
      }
    } finally {
      if (mountedRef.current) setPreparing(false);
    }
  }

  async function handleSave() {
    if (saving || !prepared || !packId) return;
    setSaving(true);
    setProgress(0);
    setSaveError(null);
    let uploadedKey = '';
    try {
      const uploaded = await uploadFileWithProgress(
        {
          uri: prepared.uri,
          name: prepared.fileName,
          contentType: prepared.contentType,
          sizeBytes: prepared.sizeBytes,
        },
        'stickers',
        (ratio) => {
          if (mountedRef.current) setProgress(ratio);
        }
      ).promise;
      uploadedKey = uploaded.key;
      const trimmedName = name.trim();
      const created = await addSticker({
        packId,
        name: trimmedName ? trimmedName.slice(0, 40) : null,
        url: uploaded.url,
        storageKey: uploaded.key,
        contentType: uploaded.contentType || prepared.contentType,
        sizeBytes: uploaded.size || prepared.sizeBytes,
        width: prepared.width,
        height: prepared.height,
      });
      uploadedKey = '';
      if (!mountedRef.current) return;
      setPacks((prev) =>
        prev.map((pack) =>
          pack.id === packId
            ? {
                ...pack,
                stickerCount: pack.stickerCount + 1,
                stickers: [created, ...pack.stickers],
              }
            : pack
        )
      );
      onChanged(packId);
      setStep('done');
    } catch (error) {
      if (uploadedKey) await deleteStickerFiles([uploadedKey]);
      if (mountedRef.current) {
        setSaveError(
          error instanceof DataError ? t(error.messageKey) : t('stickers.errors.save')
        );
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
        setProgress(null);
      }
    }
  }

  const stepIndex = STEP_ORDER.indexOf(step);
  const chevronBack: IoniconName = 'chevron-back';

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleBack}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.sm,
              paddingBottom: spacing.md,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={step === 'pack' || step === 'done' ? t('common.close') : t('common.back')}
              disabled={saving || preparing || loadingImage}
              onPress={handleBack}
              hitSlop={8}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Ionicons
                name={step === 'pack' || step === 'done' ? 'close' : chevronBack}
                size={20}
                color={colors.text}
              />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="heading" style={{ fontWeight: '800' }} numberOfLines={1}>
                {t('stickers.studioTitle')}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {step === 'pack'
                  ? t('stickers.stepPack')
                  : step === 'image'
                    ? t('stickers.stepImage')
                    : step === 'details'
                      ? t('stickers.stepDetails')
                      : t('stickers.savedDoneTitle')}
              </AppText>
            </View>
            {activePack && step !== 'done' ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  maxWidth: 140,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: radius.full,
                  backgroundColor: colors.accentSoft,
                }}
              >
                <Ionicons name="albums-outline" size={13} color={colors.accent} />
                <AppText
                  variant="small"
                  color={colors.accent}
                  numberOfLines={1}
                  style={{ fontWeight: '700' }}
                >
                  {activePack.title}
                </AppText>
              </View>
            ) : null}
          </View>

          {step !== 'done' ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: spacing.lg,
                paddingBottom: spacing.md,
              }}
            >
              {STEP_ORDER.map((key, index) => {
                const active = index === stepIndex;
                const done = index < stepIndex;
                return (
                  <View
                    key={key}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingVertical: 7,
                      paddingHorizontal: 10,
                      borderRadius: radius.full,
                      backgroundColor: active
                        ? colors.primary
                        : done
                          ? colors.accentSoft
                          : colors.surface,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: active
                          ? colors.background
                          : done
                            ? colors.accent
                            : colors.background,
                      }}
                    >
                      {done ? (
                        <Ionicons name="checkmark" size={13} color={colors.onPrimary} />
                      ) : (
                        <AppText
                          variant="small"
                          color={active ? colors.primary : colors.muted}
                          style={{ fontWeight: '800', fontSize: 10 }}
                        >
                          {index + 1}
                        </AppText>
                      )}
                    </View>
                    <AppText
                      variant="small"
                      color={
                        active
                          ? colors.onPrimary
                          : done
                            ? colors.accent
                            : colors.textSecondary
                      }
                      numberOfLines={1}
                      style={{ fontWeight: '700' }}
                    >
                      {key === 'pack'
                        ? t('stickers.stepPack')
                        : key === 'image'
                          ? t('stickers.stepImage')
                          : t('stickers.stepDetails')}
                    </AppText>
                  </View>
                );
              })}
            </View>
          ) : null}

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.xs,
              paddingBottom: spacing.xxl,
              gap: spacing.lg,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {stepError ? <Notice tone="error" message={stepError} /> : null}

            {step === 'pack' ? (
              <>
                <View style={{ gap: 4 }}>
                  <AppText variant="heading" style={{ fontWeight: '800' }}>
                    {t('stickers.pickPackTitle')}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('stickers.pickPackSubtitle')}
                  </AppText>
                </View>

                {packsLoading ? (
                  <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
                    <ActivityIndicator color={colors.accent} />
                  </View>
                ) : packs.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    {packs.map((pack) => {
                      const selected = pack.id === packId;
                      const cover = pack.stickers[0] ?? null;
                      return (
                        <Pressable
                          key={pack.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => selectPack(pack)}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                            padding: spacing.md,
                            borderRadius: radius.lg,
                            backgroundColor: selected ? colors.accentSoft : 'transparent',
                            borderWidth: 1,
                            borderColor: selected ? colors.accent : colors.border,
                            opacity: pressed ? 0.8 : 1,
                          })}
                        >
                          <View
                            style={{
                              width: 52,
                              height: 52,
                              borderRadius: radius.md,
                              overflow: 'hidden',
                              borderWidth: 1,
                              borderColor: colors.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {cover ? (
                              <>
                                <Checkerboard size={52} />
                                <Image
                                  source={{ uri: cover.url }}
                                  style={{ width: '100%', height: '100%' }}
                                  contentFit="contain"
                                  transition={100}
                                />
                              </>
                            ) : (
                              <Ionicons name="albums-outline" size={22} color={colors.accent} />
                            )}
                          </View>
                          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                            <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                              {pack.title}
                            </AppText>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <AppText variant="small" color={colors.textSecondary}>
                                {t('stickers.packCount', { count: pack.stickerCount })}
                              </AppText>
                              <Ionicons
                                name={pack.isShared ? 'globe-outline' : 'lock-closed-outline'}
                                size={12}
                                color={pack.isShared ? colors.accent : colors.muted}
                              />
                            </View>
                          </View>
                          {selected ? (
                            <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                          ) : (
                            <Ionicons
                              name="chevron-forward"
                              size={18}
                              color={colors.muted}
                            />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <View
                    style={{
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingVertical: spacing.lg,
                    }}
                  >
                    <View
                      style={{
                        width: 62,
                        height: 62,
                        borderRadius: 22,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.accentSoft,
                      }}
                    >
                      <Ionicons name="sparkles-outline" size={28} color={colors.accent} />
                    </View>
                    <AppText
                      variant="caption"
                      color={colors.textSecondary}
                      style={{ textAlign: 'center' }}
                    >
                      {t('stickers.noPacksStudio')}
                    </AppText>
                  </View>
                )}

                <View
                  style={{
                    gap: spacing.md,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: 'transparent',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.accentSoft,
                      }}
                    >
                      <Ionicons name="add" size={18} color={colors.accent} />
                    </View>
                    <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                      {t('stickers.newPack')}
                    </AppText>
                  </View>
                  <Input
                    placeholder={t('stickers.newPackPlaceholder')}
                    value={newPackTitle}
                    onChangeText={(value) => {
                      setNewPackTitle(value);
                      setStepError(null);
                    }}
                    maxLength={40}
                    editable={!creatingPack}
                    returnKeyType="done"
                    onSubmitEditing={() => void handleCreatePack()}
                  />
                  <Button
                    label={creatingPack ? t('stickers.creating') : t('stickers.createAndContinue')}
                    variant="secondary"
                    onPress={() => void handleCreatePack()}
                    disabled={creatingPack || !newPackTitle.trim()}
                    loading={creatingPack}
                  />
                </View>
              </>
            ) : null}

            {step === 'image' ? (
              <>
                {!photo ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('stickers.pickImageButton')}
                      disabled={loadingImage}
                      onPress={() => void pickImage()}
                      style={({ pressed }) => ({
                        alignItems: 'center',
                        gap: spacing.md,
                        paddingVertical: spacing.xxl,
                        paddingHorizontal: spacing.lg,
                        borderRadius: radius.xl,
                        borderWidth: 1.5,
                        borderStyle: 'dashed',
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.accentSoft,
                        opacity: pressed ? 0.85 : 1,
                      })}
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
                        }}
                      >
                        {loadingImage ? (
                          <ActivityIndicator color={colors.accent} />
                        ) : (
                          <Ionicons name="images-outline" size={30} color={colors.accent} />
                        )}
                      </View>
                      <AppText variant="heading" style={{ fontWeight: '800', textAlign: 'center' }}>
                        {t('stickers.pickImageTitle')}
                      </AppText>
                      <AppText
                        variant="caption"
                        color={colors.textSecondary}
                        style={{ textAlign: 'center' }}
                      >
                        {loadingImage ? t('stickers.loadingImage') : t('stickers.pickImageHint')}
                      </AppText>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 16,
                          paddingVertical: 10,
                          borderRadius: radius.full,
                          backgroundColor: colors.primary,
                        }}
                      >
                        <Ionicons name="image-outline" size={15} color={colors.onPrimary} />
                        <AppText
                          variant="caption"
                          color={colors.onPrimary}
                          style={{ fontWeight: '700' }}
                        >
                          {t('stickers.pickImageButton')}
                        </AppText>
                      </View>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <View style={{ alignItems: 'center', gap: spacing.sm }}>
                      <StickerCropStage
                        uri={photo.uri}
                        sourceWidth={photo.width}
                        sourceHeight={photo.height}
                        crop={crop}
                        size={stageSize}
                        onCommit={setCrop}
                      />
                      <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
                        {t('stickers.cropHint')}
                      </AppText>
                    </View>

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      {ZOOM_PRESETS.map((zoom) => {
                        const active = Math.abs(crop.zoom - zoom) < 0.05;
                        return (
                          <Pressable
                            key={zoom}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => changeZoom(zoom)}
                            style={({ pressed }) => ({
                              paddingHorizontal: 14,
                              paddingVertical: 7,
                              borderRadius: radius.full,
                              backgroundColor: active ? colors.primary : 'transparent',
                              borderWidth: 1,
                              borderColor: active ? colors.primary : colors.border,
                              opacity: pressed ? 0.8 : 1,
                            })}
                          >
                            <AppText
                              variant="caption"
                              color={active ? colors.onPrimary : colors.textSecondary}
                              style={{ fontWeight: '700' }}
                            >
                              {zoom}×
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <Button
                        label={t('stickers.cropReset')}
                        variant="secondary"
                        style={{ flex: 1 }}
                        onPress={() => setCrop(DEFAULT_STICKER_CROP)}
                        disabled={preparing}
                      />
                      <Button
                        label={t('stickers.replaceImage')}
                        variant="secondary"
                        style={{ flex: 1 }}
                        onPress={() => void pickImage()}
                        disabled={preparing || loadingImage}
                        loading={loadingImage}
                      />
                    </View>

                    <Button
                      label={preparing ? t('stickers.cropPreparing') : t('stickers.cropNext')}
                      onPress={() => void handleCropNext()}
                      loading={preparing}
                      disabled={preparing || loadingImage}
                    />
                  </>
                )}
              </>
            ) : null}

            {step === 'details' && prepared ? (
              <>
                <View style={{ alignItems: 'center', gap: spacing.sm }}>
                  <View
                    style={{
                      width: Math.min(stageSize, 260),
                      height: Math.min(stageSize, 260),
                      borderRadius: radius.xl,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Checkerboard size={Math.min(stageSize, 260)} />
                    <Image
                      source={{ uri: prepared.uri }}
                      style={{ width: '100%', height: '100%' }}
                      contentFit="contain"
                      transition={120}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <AppText variant="small" color={colors.muted}>
                      {prepared.width}×{prepared.height} ·{' '}
                      {formatNumber(Math.max(1, Math.round(prepared.sizeBytes / 1024)))} KB
                    </AppText>
                    {prepared.contentType === 'image/png' ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: radius.full,
                          backgroundColor: colors.successSoft,
                        }}
                      >
                        <Ionicons name="checkmark-circle" size={11} color={colors.success} />
                        <AppText
                          variant="small"
                          color={colors.success}
                          style={{ fontWeight: '700', fontSize: 10 }}
                        >
                          {t('stickers.alphaKept')}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>

                {activePack ? (
                  <View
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
                        width: 34,
                        height: 34,
                        borderRadius: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.accentSoft,
                      }}
                    >
                      <Ionicons name="albums-outline" size={17} color={colors.accent} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="small" color={colors.muted}>
                        {t('stickers.targetPack')}
                      </AppText>
                      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
                        {activePack.title}
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        if (saving) return;
                        setStepError(null);
                        setStep('pack');
                      }}
                      disabled={saving}
                      hitSlop={6}
                      style={({ pressed }) => ({
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: radius.full,
                        backgroundColor: colors.accentSoft,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                        {t('stickers.changePack')}
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}

                <View style={{ gap: 4 }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('stickers.capNameLabel')}
                  </AppText>
                  <Input
                    placeholder={t('stickers.capNamePlaceholder')}
                    value={name}
                    onChangeText={(value) => {
                      setName(value);
                      setSaveError(null);
                    }}
                    maxLength={40}
                    editable={!saving}
                    returnKeyType="done"
                  />
                  <AppText variant="small" color={colors.muted}>
                    {t('stickers.nameHint')}
                  </AppText>
                </View>

                {saveError ? <Notice tone="error" message={saveError} /> : null}

                {saving ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      alignSelf: 'center',
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.full,
                      backgroundColor: colors.accentSoft,
                    }}
                  >
                    <ActivityIndicator size="small" color={colors.accent} />
                    <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                      {`${t('stickers.uploadProgress')} ${Math.round((progress ?? 0) * 100)}%`}
                    </AppText>
                  </View>
                ) : null}

                <Button
                  label={saving ? t('stickers.uploadProgress') : t('stickers.saveSticker')}
                  onPress={() => void handleSave()}
                  loading={saving}
                  disabled={saving || !packId}
                />
                <Button
                  label={t('common.back')}
                  variant="ghost"
                  onPress={handleBack}
                  disabled={saving}
                />
              </>
            ) : null}

            {step === 'done' ? (
              <>
                <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg }}>
                  {prepared ? (
                    <View
                      style={{
                        width: 150,
                        height: 150,
                        borderRadius: radius.xl,
                        overflow: 'hidden',
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <Checkerboard size={150} />
                      <Image
                        source={{ uri: prepared.uri }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="contain"
                        transition={120}
                      />
                    </View>
                  ) : null}
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 28,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.successSoft,
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={34} color={colors.success} />
                  </View>
                  <AppText variant="heading" style={{ fontWeight: '800', textAlign: 'center' }}>
                    {t('stickers.savedDoneTitle')}
                  </AppText>
                  <AppText
                    variant="caption"
                    color={colors.textSecondary}
                    style={{ textAlign: 'center' }}
                  >
                    {t('stickers.savedDoneBody', { pack: activePack?.title ?? '' })}
                  </AppText>
                </View>
                <Button
                  label={t('stickers.addAnother')}
                  onPress={resetForNextCap}
                />
                <Button
                  label={t('common.close')}
                  variant="secondary"
                  onPress={onClose}
                />
              </>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
