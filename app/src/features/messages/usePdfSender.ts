import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { uploadFileWithProgress } from '@/features/media/uploadFile';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import type { ChatAttachmentDestination } from './attachmentDestination';

/** Worker PDF sınırıyla aynı (25 MB). */
const MAX_PDF_BYTES = 25 * 1024 * 1024;

function documentPickerAvailable(): boolean {
  try {
    return requireOptionalNativeModule('ExpoDocumentPicker') != null;
  } catch {
    return false;
  }
}

export interface PdfSender {
  busy: boolean;
  progress: number;
  pickAndSend: () => Promise<void>;
}

/**
 * Sohbete PDF belgesi seçip yükleyen ve tek ekli `file` mesajı olarak
 * gönderen akış. Sunucu `send_message` zaten `file` ekini kabul eder; belge
 * seçici eski bir native derlemede yoksa çökmeden uyarı verir.
 */
export function usePdfSender(
  send: (destination: ChatAttachmentDestination) => Promise<void>
): PdfSender {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const mountedRef = useRef(true);
  const sendRef = useRef(send);

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const pickAndSend = useCallback(async () => {
    if (busy) return;
    if (!documentPickerAvailable()) {
      Alert.alert(t('messages.errorTitle'), t('messages.documentPickerUnavailable'));
      return;
    }
    let picker: typeof import('expo-document-picker');
    try {
      picker = await import('expo-document-picker');
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.documentPickerUnavailable'));
      return;
    }

    let asset: import('expo-document-picker').DocumentPickerAsset | null = null;
    try {
      const result = await picker.getDocumentAsync({
        type: ['application/pdf'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      asset = result.assets[0];
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.pdfUploadFailed'));
      return;
    }
    if (!asset) return;

    const looksPdf = /\.pdf$/i.test(asset.name ?? '');
    const isPdf = asset.mimeType
      ? asset.mimeType.toLowerCase() === 'application/pdf'
      : looksPdf;
    if (!isPdf && !looksPdf) {
      Alert.alert(t('messages.errorTitle'), t('messages.pdfOnly'));
      return;
    }
    if (asset.size && asset.size > MAX_PDF_BYTES) {
      Alert.alert(t('messages.errorTitle'), t('messages.pdfTooLarge'));
      return;
    }

    const fileName = looksPdf ? asset.name : `${asset.name}.pdf`;
    setBusy(true);
    setProgress(0);
    try {
      const handle = uploadFileWithProgress(
        {
          uri: asset.uri,
          name: fileName,
          contentType: 'application/pdf',
          sizeBytes: asset.size ?? null,
        },
        'chat',
        (ratio) => {
          if (mountedRef.current) setProgress(ratio);
        }
      );
      const uploaded = await handle.promise;
      if (!mountedRef.current) return;
      await sendRef.current({
        kind: 'file',
        url: uploaded.url,
        storageKey: uploaded.key,
        fileName,
        contentType: 'application/pdf',
        sizeBytes: uploaded.size ?? asset.size ?? null,
      });
    } catch (error) {
      const cancelled = error instanceof DataError && error.messageKey === 'feed.errors.cancelled';
      if (!cancelled && mountedRef.current) {
        // Sunucu/ajan kaynaklı hata (boyut, tür, ağ) kullanıcıya gerçek nedeniyle
        // söylenir; bilinmeyen durumda genel PDF mesajına düşülür.
        const detail =
          error instanceof DataError && error.messageKey !== 'errors.unknown'
            ? t(error.messageKey)
            : null;
        Alert.alert(t('messages.errorTitle'), detail ?? t('messages.pdfUploadFailed'));
      }
    } finally {
      if (mountedRef.current) {
        setBusy(false);
        setProgress(0);
      }
    }
  }, [busy, t]);

  return { busy, progress, pickAndSend };
}
