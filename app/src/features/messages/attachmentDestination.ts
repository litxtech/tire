/** Sohbete tek parça olarak gönderilen ses/PDF ekini taşıyan hedef. */
export interface ChatAttachmentDestination {
  kind: 'audio' | 'file';
  url: string;
  storageKey: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  durationMs?: number;
}
