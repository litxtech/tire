import { DataError } from '@/services/dataErrors';

type StartCallHandler = (targetUserId: string) => Promise<void>;

let handler: StartCallHandler | null = null;

/**
 * PushBridge, CallProvider'ın üstünde (kök katmanda) durduğu için useCall()
 * kullanamaz. CallProvider açılışta kendi `startCall` fonksiyonunu buraya
 * kaydeder; bildirimdeki "Ara" eylemi böylece normal arama başlatma akışının
 * tamamını (yer tutucu çağrı ekranı, push, çevrimdışı kartı, yeniden deneme)
 * kullanır.
 */
export function registerStartCallHandler(next: StartCallHandler): () => void {
  handler = next;
  return () => {
    if (handler === next) handler = null;
  };
}

export function startCallFromBridge(targetUserId: string): Promise<void> {
  if (!handler) return Promise.reject(new DataError('calls.error.failed'));
  return handler(targetUserId);
}
