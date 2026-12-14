import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchFeedSettings } from '@/features/feed/api';
import { mediaCompressionAvailable } from '@/features/media/compress';
import type { FeedSettings } from '@/features/feed/types';
import {
  cancelUploadJob,
  enqueueFeedPost,
  latestUnfinishedJob,
  useUploadJobs,
  type QueueAsset,
} from '@/features/feed/uploadQueue';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

interface DraftAsset {
  id: string;
  uri: string;
  kind: 'photo' | 'video';
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string;
  contentType: string;
  rawFile?: unknown;
}

const FALLBACK_LIMITS: FeedSettings = {
  enabled: true,
  maxPhotos: 10,
  maxImageBytes: 5 * 1024 * 1024,
  maxVideoBytes: 50 * 1024 * 1024,
  maxVideoSeconds: 180,
  maxCaptionLength: 2200,
  maxCommentLength: 1000,
  previewSeconds: 3,
};

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];

function extensionOf(nameOrUri: string): string {
  const clean = nameOrUri.split('?')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function resolveContentType(kind: 'photo' | 'video', declared: string | undefined, name: string): string {
  if (declared && (IMAGE_TYPES.includes(declared) || VIDEO_TYPES.includes(declared))) return declared;
  const ext = extensionOf(name);
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/x-m4v',
    '3gp': 'video/3gpp',
  };
  return map[ext] ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
}

function webFileSize(raw: unknown): number | null {
  const file = raw as { size?: number } | undefined;
  return typeof file?.size === 'number' ? file.size : null;
}

async function assetFromPicker(asset: ImagePicker.ImagePickerAsset, index: number): Promise<DraftAsset> {
  const kind = asset.type === 'video' ? 'video' : 'photo';
  const name =
    asset.fileName ??
    `feed-${Date.now()}-${index}.${kind === 'video' ? 'mp4' : 'jpg'}`;
  return {
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    uri: asset.uri,
    kind,
    width: asset.width || null,
    height: asset.height || null,
    durationMs: kind === 'video' ? (asset.duration ?? null) : null,
    sizeBytes: asset.fileSize ?? webFileSize(asset.file) ?? null,
    fileName: name,
    contentType: resolveContentType(kind, asset.mimeType, name),
    rawFile: asset.file,
  };
}

function DraftVideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = true;
  });
  useEffect(() => {
    player.play();
    return () => player.pause();
  }, [player]);
  return <VideoView player={player} style={{ width: '100%', height: 280 }} contentFit="contain" nativeControls />;
}

export default function NewPostScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const [settings, setSettings] = useState<FeedSettings | null>(null);
  const [assets, setAssets] = useState<DraftAsset[]>([]);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const jobs = useUploadJobs();
  const activeJob = latestUnfinishedJob(jobs);

  useEffect(() => {
    fetchFeedSettings()
      .then(setSettings)
      .catch(() => setSettings(FALLBACK_LIMITS));
  }, []);

  const limits = settings ?? FALLBACK_LIMITS;
  const videoDraft = assets.find((asset) => asset.kind === 'video') ?? null;
  const hasVideo = Boolean(videoDraft);

  const addPicked = useCallback((picked: ImagePicker.ImagePickerAsset[], mode: 'photo' | 'video') => {
    if (picked.length === 0) return;
    void Promise.all(picked.map(assetFromPicker)).then((next) => {
      setError(null);
      setAssets((prev) => {
        if (mode === 'video') return next.slice(0, 1);
        const photos = prev.filter((asset) => asset.kind === 'photo');
        return [...photos, ...next.filter((asset) => asset.kind === 'photo')].slice(0, limits.maxPhotos);
      });
    });
  }, [limits.maxPhotos]);

  async function pickFromLibrary(mode: 'photo' | 'video') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('feed.errors.permission');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: [mode === 'photo' ? 'images' : 'videos'],
      allowsMultipleSelection: mode === 'photo',
      selectionLimit: mode === 'photo' ? limits.maxPhotos : 1,
      quality: 0.85,
      preferredAssetRepresentationMode:
        Platform.OS === 'ios'
          ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible
          : undefined,
      // iPhone videoları HEVC (10-bit HDR) olabiliyor; bu format her yerde
      // oynatılamıyor. Passthrough yerine H.264 720p dışa aktarımı seçerek
      // yüklenecek videonun cihazlar arası oynatılabilir olmasını garantiler.
      ...(Platform.OS === 'ios' && mode === 'video'
        ? { videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720 }
        : null),
    });
    if (!result.canceled) addPicked(result.assets, mode);
  }

  async function captureWithCamera(mode: 'photo' | 'video') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('feed.errors.permission');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: [mode === 'photo' ? 'images' : 'videos'],
      quality: 0.85,
      // Kameradan gelen videoyu da H.264 720p'ye çevir: HEVC/HDR kayıtlar
      // sunucuya ulaştığında diğer cihazlarda açılmayabiliyor.
      ...(Platform.OS === 'ios' && mode === 'video'
        ? { videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720 }
        : null),
    });
    if (!result.canceled && result.assets[0]) addPicked([result.assets[0]], mode);
  }

  function removeAsset(id: string) {
    setAssets((prev) => prev.filter((asset) => asset.id !== id));
  }

  function validate(): TranslationKey | null {
    if (!limits.enabled) return 'feed.errors.disabled';
    if (assets.length === 0) return 'feed.errors.mediaRequired';
    if (caption.length > limits.maxCaptionLength) return 'feed.errors.captionTooLong';
    if (assets.some((asset) => asset.kind === 'photo') && hasVideo) return 'feed.errors.mix';
    if (assets.filter((asset) => asset.kind === 'photo').length > limits.maxPhotos) return 'feed.errors.tooMany';
    for (const asset of assets) {
      if (asset.kind === 'photo') {
        if (!IMAGE_TYPES.includes(asset.contentType)) return 'feed.errors.unsupportedType';
        if (asset.sizeBytes && asset.sizeBytes > limits.maxImageBytes) return 'feed.errors.imageTooLarge';
      } else {
        if (!VIDEO_TYPES.includes(asset.contentType)) return 'feed.errors.unsupportedType';
        if (!asset.durationMs) return 'feed.errors.videoDuration';
      }
    }
    return null;
  }

  function publish() {
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    if (!user) {
      router.push('/login');
      return;
    }
    const queueAssets: QueueAsset[] = assets.map((asset) => ({ ...asset }));
    enqueueFeedPost({ userId: user.id, caption: caption.trim() || '', assets: queueAssets });
    setError(null);
    setAssets([]);
    setCaption('');
    router.back();
  }

  function phaseLabel(): TranslationKey {
    switch (activeJob?.phase) {
      case 'compressing':
        return 'feed.upload.phase.compressing';
      case 'uploading':
        return 'feed.upload.phase.uploading';
      case 'publishing':
        return 'feed.upload.phase.publishing';
      default:
        return 'feed.upload.phase.queued';
    }
  }

  const activePercent = activeJob ? Math.min(100, Math.round(activeJob.progress * 100)) : 0;

  return (
    <Screen scroll>
      <BackHeader title={t('feed.create')} />

      {activeJob ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            padding: spacing.md,
            gap: spacing.sm,
            marginBottom: spacing.md,
          }}
        >
          <AppText variant="body">{t('feed.upload.inProgress')}</AppText>
          <AppText variant="small" color={colors.textSecondary}>
            {t(phaseLabel())} · {activePercent}%
          </AppText>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surfaceStrong, overflow: 'hidden' }}>
            <View style={{ width: `${activePercent}%`, height: '100%', backgroundColor: colors.accent }} />
          </View>
          <AppText variant="small" color={colors.muted}>
            {t('feed.upload.returnHint')}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' }}>
            {activeJob.phase !== 'publishing' ? (
              <SmallAction label={t('feed.upload.cancel')} onPress={() => cancelUploadJob(activeJob.id)} />
            ) : null}
            <SmallAction label={t('feed.upload.open')} primary onPress={() => router.push('/feed/upload')} />
          </View>
        </View>
      ) : null}

      {!limits.enabled ? <Notice tone="info" message={t('feed.disabled')} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('feed.pickHint')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <PickButton icon="camera-outline" label={t('feed.cameraPhoto')} onPress={() => void captureWithCamera('photo')} />
          <PickButton icon="images-outline" label={t('feed.galleryPhotos')} onPress={() => void pickFromLibrary('photo')} />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <PickButton icon="videocam-outline" label={t('feed.recordVideo')} onPress={() => void captureWithCamera('video')} />
          <PickButton icon="film-outline" label={t('feed.pickVideo')} onPress={() => void pickFromLibrary('video')} />
        </View>
        <AppText variant="small" color={colors.muted}>
          {mediaCompressionAvailable()
            ? t('feed.limits', { photos: limits.maxPhotos })
            : t('feed.limitsNoCompress', { photos: limits.maxPhotos })}
        </AppText>
      </View>

      {hasVideo && videoDraft ? (
        <View style={{ marginTop: spacing.md, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000' }}>
          <DraftVideoPreview key={videoDraft.uri} uri={videoDraft.uri} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.remove')}
            onPress={() => removeAsset(videoDraft.id)}
            style={{
              position: 'absolute',
              top: 8,
              end: 8,
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: 'rgba(0,0,0,0.6)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}

      {!hasVideo && assets.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: spacing.md }}>
          {assets.map((asset) => (
            <View key={asset.id} style={{ width: '32.5%', aspectRatio: 1, borderRadius: radius.sm, overflow: 'hidden' }}>
              <Image source={{ uri: asset.uri }} style={{ flex: 1 }} contentFit="cover" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.remove')}
                onPress={() => removeAsset(asset.id)}
                style={{
                  position: 'absolute',
                  top: 4,
                  end: 4,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: 'rgba(0,0,0,0.6)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="close" size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: spacing.md }}>
        <Input
          value={caption}
          onChangeText={(value) => setCaption(value.slice(0, limits.maxCaptionLength))}
          placeholder={t('feed.captionPlaceholder')}
          multiline
          maxLength={limits.maxCaptionLength}
          style={{ height: 110, textAlignVertical: 'top', paddingTop: 12 }}
        />
        <AppText variant="small" color={colors.muted} style={{ alignSelf: 'flex-end', marginTop: 4 }}>
          {caption.length}/{limits.maxCaptionLength}
        </AppText>
      </View>

      <View style={{ gap: spacing.sm, marginTop: spacing.md, paddingBottom: spacing.xxl }}>
        <Button
          label={t('feed.publish')}
          disabled={assets.length === 0 || !limits.enabled}
          onPress={publish}
        />
        {assets.length > 0 ? (
          <Button label={t('common.cancel')} variant="secondary" onPress={() => router.back()} />
        ) : null}
      </View>
    </Screen>
  );
}

function SmallAction({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        borderRadius: radius.md,
        backgroundColor: primary ? colors.accent : colors.surfaceStrong,
      }}
    >
      <AppText variant="caption" color={primary ? '#FFFFFF' : colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

function PickButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 92,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        padding: spacing.sm,
      }}
    >
      <Ionicons name={icon} size={24} color={colors.accent} />
      <AppText variant="caption" style={{ textAlign: 'center' }}>
        {label}
      </AppText>
    </Pressable>
  );
}
