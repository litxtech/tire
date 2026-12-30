import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { mediaCompressionAvailable } from '@/features/media/compress';
import { useI18n } from '@/i18n';
import {
  MAX_CHAT_MEDIA,
  useChatMediaSend,
  type ChatMediaAsset,
  type ChatMediaGroupDestination,
} from './useChatMediaSend';

/**
 * Sohbet medya seçici akışının tek kaynağı.
 *
 * DM (`app/chat/[id].tsx`) ve oda (`app/rooms/[id].tsx`) ekranları aynı “+”
 * davranışını kullanmak zorunda: galeri/kamera seçimi, 20 öğeye kadar küme,
 * composer modalı, şerit ilerlemesi ve iOS sunum çakışması korunması. İki
 * ekranda kopya tutmak yerine seçim katmanı burada; gönderim ise ekrana bırakılır
 * çünkü DM `useChat.send`, oda ise kendi kuyruk/identity yolunu kullanır
 * (ajans odasında medya kişinin kendi kimliğiyle paylaşılır).
 */

const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];
const EXTENSION_CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  webm: 'video/webm',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
};

/** Worker yalnızca bu MIME'ları kabul eder; uzantıdan güvenli bir tür türet. */
export function resolveMediaContentType(
  kind: 'image' | 'video',
  mimeType: string | null | undefined,
  fileName: string
): string {
  const allowed = kind === 'video' ? VIDEO_CONTENT_TYPES : IMAGE_CONTENT_TYPES;
  if (mimeType && allowed.includes(mimeType)) return mimeType;
  const extension = fileName.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_CONTENT_TYPES[extension] ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
}

export function useChatMediaComposer(
  sendGroup: (destination: ChatMediaGroupDestination) => Promise<void>
) {
  const { t } = useI18n();
  const mediaSend = useChatMediaSend(sendGroup);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerAssets, setComposerAssets] = useState<ChatMediaAsset[]>([]);
  const pendingMediaActionRef = useRef<(() => void) | null>(null);

  function assetsFromPicker(picked: ImagePicker.ImagePickerAsset[]): ChatMediaAsset[] {
    return picked.flatMap((asset) => {
      // Canlı fotoğraf görsel sayılır; türü belirsiz öğeler atlanır.
      const kind: 'image' | 'video' | null =
        asset.type === 'video'
          ? 'video'
          : asset.type === 'image' || asset.type === 'livePhoto'
            ? 'image'
            : null;
      if (!kind) return [];
      const rawName = asset.fileName ?? `chat-${Date.now()}.${kind === 'video' ? 'mp4' : 'jpg'}`;
      const contentType = resolveMediaContentType(kind, asset.mimeType, rawName);
      const fileName =
        contentType === 'image/jpeg' && /\.(heic|heif)$/i.test(rawName)
          ? rawName.replace(/\.(heic|heif)$/i, '.jpg')
          : rawName;
      // Boyut sınırı yok: büyük dosyalar sıkıştırılıp parçalı yüklenir.
      return [
        {
          kind,
          uri: asset.uri,
          fileName,
          contentType,
          // iOS video süresi ondalıklı milisaniye dönebilir; veritabanı integer
          // beklediği için seçim anında en yakın tam sayıya yuvarlanır.
          sizeBytes:
            asset.fileSize != null && Number.isFinite(asset.fileSize)
              ? Math.round(asset.fileSize)
              : null,
          durationMs:
            kind === 'video' && asset.duration != null && Number.isFinite(asset.duration)
              ? Math.round(asset.duration)
              : undefined,
          width: asset.width ? Math.round(asset.width) : undefined,
          height: asset.height ? Math.round(asset.height) : undefined,
        },
      ];
    });
  }

  function appendComposerAssets(assets: ChatMediaAsset[]) {
    if (assets.length === 0) return;
    const room = MAX_CHAT_MEDIA - composerAssets.length;
    if (room <= 0) {
      Alert.alert(t('messages.errorTitle'), t('messages.mediaTooMany'));
      return;
    }
    if (assets.length > room) {
      Alert.alert(t('messages.errorTitle'), t('messages.mediaTooMany'));
    }
    setComposerAssets([...composerAssets, ...assets.slice(0, room)]);
    setComposerOpen(true);
  }

  /**
   * Seçim sayfası (BottomSheet) kapanırken picker'ı hemen sunmak iOS'ta sunum
   * çakışmasına yol açıyor. Sabit bir gecikme yerine modalın kapanış
   * animasyonunun bitişini (onDismiss) bekleriz; Android'de bekleme gereksiz.
   */
  function runMediaAction(action: () => Promise<void>) {
    if (Platform.OS === 'ios') {
      pendingMediaActionRef.current = () => void action();
      setMediaOpen(false);
      return;
    }
    setMediaOpen(false);
    void action();
  }

  function handleMediaSheetDismiss() {
    const action = pendingMediaActionRef.current;
    pendingMediaActionRef.current = null;
    if (action) action();
  }

  /** “+” düğmesi: eylemi sonraya bırakmadan seçim sayfasını açar. */
  function openMediaSheet() {
    pendingMediaActionRef.current = null;
    setMediaOpen(true);
  }

  async function openMediaLibrary() {
    // Android 13+ sistem fotoğraf seçicisini kullanır ve çalışma zamanı izni
    // gerektirmez. Android 14'te "Seçili fotoğraflar" (limited) modunda izin
    // yanıtı granted=false dönebildiği için burada izin istemiyoruz; aksi
    // halde kullanıcı medya seçemeden hata görüyordu.
    if (Platform.OS === 'ios') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.accessPrivileges !== 'limited') {
        Alert.alert(t('messages.photoPermissionTitle'), t('messages.photoPermissionBody'));
        return;
      }
    }

    try {
      // Cihazda sıkıştırma varsa picker orijinal dosyayı anında döndürür
      // (quality 1 + Current); JPEG/H.264 dönüşümü gönderim sırasında tek
      // geçişte yapılır. Eski derlemede sıkıştırıcı yoksa picker içinde uyumlu
      // temsile (JPEG) çevrilir.
      const fastLibrary = mediaCompressionAvailable();
      const result = await ImagePicker.launchImageLibraryAsync({
        // Tek seferde karışık fotoğraf + video seçimi.
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: Math.max(1, MAX_CHAT_MEDIA - composerAssets.length),
        quality: fastLibrary ? 1 : 0.8,
        ...(Platform.OS === 'ios'
          ? {
              preferredAssetRepresentationMode: fastLibrary
                ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current
                : ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
            }
          : {}),
      });
      if (result.canceled) return;
      appendComposerAssets(assetsFromPicker(result.assets));
    } catch (error) {
      const detail = __DEV__ && error instanceof Error ? `\n${error.message}` : '';
      Alert.alert(t('messages.errorTitle'), `${t('messages.mediaUploadFailed')}${detail}`);
    }
  }

  async function openCamera(kind: 'image' | 'video') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('messages.cameraPermissionTitle'), t('messages.cameraPermissionBody'));
      return;
    }
    try {
      const fastCapture = mediaCompressionAvailable();
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: [kind === 'video' ? 'videos' : 'images'],
        // iPhone kamera videoları .MOV/HEVC olabilir; H.264 MP4'e çevrim
        // seçim anında değil gönderim sırasında (ilerleme göstergesiyle) yapılır.
        quality: fastCapture ? 1 : 0.8,
      });
      if (result.canceled) return;
      appendComposerAssets(assetsFromPicker(result.assets));
    } catch (error) {
      const detail = __DEV__ && error instanceof Error ? `\n${error.message}` : '';
      Alert.alert(t('messages.errorTitle'), `${t('messages.mediaUploadFailed')}${detail}`);
    }
  }

  function handleComposerSend(assets: ChatMediaAsset[]) {
    if (assets.length === 0) return;
    mediaSend.start(assets);
    setComposerAssets([]);
    setComposerOpen(false);
  }

  function closeComposer() {
    setComposerOpen(false);
    setComposerAssets([]);
  }

  function removeComposerAsset(index: number) {
    setComposerAssets((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
  }

  function moveComposerAsset(from: number, to: number) {
    setComposerAssets((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      if (item) next.splice(to, 0, item);
      return next;
    });
  }

  function handleDismissMedia() {
    if (mediaSend.busy) {
      Alert.alert(t('messages.mediaCancelTitle'), t('messages.mediaCancelBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('messages.mediaCancelAll'),
          style: 'destructive',
          onPress: mediaSend.dismissAll,
        },
      ]);
      return;
    }
    mediaSend.dismissAll();
  }

  return {
    mediaSend,
    mediaOpen,
    setMediaOpen,
    openMediaSheet,
    composerOpen,
    composerAssets,
    closeComposer,
    removeComposerAsset,
    moveComposerAsset,
    runMediaAction,
    handleMediaSheetDismiss,
    openMediaLibrary,
    openCamera,
    handleComposerSend,
    handleDismissMedia,
  };
}
