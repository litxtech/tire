/**
 * Sohbet medyası ZIP indirmesinin ekran durumu (yalnızca yönetici arayüzü).
 *
 * Ekran yalnızca ilerleme metnini görür: iş `exportChatMedia` içinde yürür,
 * iptal `cancel()` ile istenir, sonuç ve hata Alert olarak verilir. Bileşen
 * dağıtılırken (sohbet kapatılırken) çalışan indirme kendiliğinden durur.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { fmtBytes, fmtNumber } from '@/features/admin/format';
import { useI18n } from '@/i18n';
import {
  CHAT_MEDIA_MAX_BYTES,
  CHAT_MEDIA_MAX_FILES,
  cancelChatMediaExport,
  chatMediaExportErrorText,
  exportChatMedia,
  type ChatMediaExportProgress,
} from './exportChatMedia';

export interface ChatMediaExportApi {
  /** Arşiv üretimi sürüyor mu (buton "İndirmeyi durdur"a döner). */
  running: boolean;
  /** Aktif aşama metni; boşsa hiçbir şey gösterilmez. */
  label: string;
  /** İndirmeyi başlatır. `kind` verilirse yalnızca o tür arşivlenir. */
  run: (kind?: string | null) => Promise<void>;
  cancel: () => void;
  /** Buton altındaki kısa açıklama (dosya/boyut limiti). */
  hint: string;
}

export function useChatMediaExport(conversationId: string | null): ChatMediaExportApi {
  const { t } = useI18n();
  const [running, setRunning] = useState(false);
  const [label, setLabel] = useState('');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelChatMediaExport();
    };
  }, []);

  const progressText = useCallback(
    (progress: ChatMediaExportProgress): string => {
      if (progress.stage === 'listing') return t('chatExport.listing');
      if (progress.stage === 'packing') {
        return t('chatExport.packing', {
          done: fmtNumber(progress.done),
          total: fmtNumber(progress.total),
        });
      }
      if (progress.stage === 'sharing') return t('chatExport.sharing');
      return t('chatExport.downloading', {
        done: fmtNumber(progress.done),
        total: fmtNumber(progress.total),
        size: fmtBytes(progress.bytes),
      });
    },
    [t]
  );

  const run = useCallback(
    async (kind: string | null = null) => {
      if (!conversationId || running) return;
      setRunning(true);
      setLabel(t('chatExport.listing'));
      try {
        const result = await exportChatMedia({
          conversationId,
          kind,
          onProgress: (progress) => {
            if (alive.current) setLabel(progressText(progress));
          },
        });
        const lines = [
          t('chatExport.result', {
            files: fmtNumber(result.files),
            size: fmtBytes(result.bytes),
          }),
        ];
        if (result.failed) lines.push(t('chatExport.failed', { count: fmtNumber(result.failed) }));
        if (result.truncated) {
          lines.push(t('chatExport.truncated', { limit: fmtNumber(CHAT_MEDIA_MAX_FILES) }));
        }
        if (alive.current) Alert.alert(t('chatExport.doneTitle'), lines.join('\n'));
      } catch (caught) {
        const code = caught instanceof Error ? caught.message : String(caught ?? '');
        // İptal bir hata değil; kullanıcı zaten butonla durdurdu.
        if (alive.current && code !== 'export_cancelled') {
          Alert.alert(t('messages.errorTitle'), chatMediaExportErrorText(caught));
        }
      } finally {
        if (alive.current) {
          setRunning(false);
          setLabel('');
        }
      }
    },
    [conversationId, progressText, running, t]
  );

  const cancel = useCallback(() => cancelChatMediaExport(), []);

  /** Buton altındaki kısa açıklama (limit bilgisi). */
  const hint = t('chatExport.hint', {
    files: fmtNumber(CHAT_MEDIA_MAX_FILES),
    size: fmtBytes(CHAT_MEDIA_MAX_BYTES),
  });

  return { running, label, run, cancel, hint };
}
