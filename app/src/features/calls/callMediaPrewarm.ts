import { AudioSession } from '@livekit/react-native';
import { Platform } from 'react-native';
import {
  createLocalTracks,
  Track,
  VideoPresets,
  type LocalTrack,
} from 'livekit-client';

/**
 * Görüntülü aramada kamera/mikrofon ön-hazırlığı.
 *
 * Eskiden yerel kamera ve mikrofon parçaları, çağrı kabul edilip LiveKit
 * odası bağlandıktan SONRA oluşturuluyordu; Android'de kameranın açılması
 * tek başına ~1 saniye sürdüğü için karşı taraf görüntüyü geç görüyordu.
 * Burada parçalar çağrı daha çalarken (arayan tarafta) ya da kullanıcı
 * "Yanıtla"ya dokunduğu anda (aranan tarafta) önceden oluşturulur: kamera
 * donanımı zaten açık olduğu için oda bağlanır bağlanmaz parçalar yayınlanır
 * ve görüntü beklemeden akar.
 *
 * Sahiplik devri: `takePrewarmedTracks` parçaları odaya teslim eder ve
 * kaydı siler; `discardPrewarmedCallMedia` ise çağrı kabul edilmeden
 * biterse/iptal edilirse parçaları durdurup kamerayı serbest bırakır.
 */
interface PrewarmedMedia {
  callId: string;
  tracks: LocalTrack[];
  cancelled: boolean;
  promise: Promise<LocalTrack[]>;
}

const pending = new Map<string, PrewarmedMedia>();

/** Aynı çağrı için ikinci kez çağrılırsa mevcut hazırlık korunur. */
export function prewarmCallMedia(callId: string): void {
  if (!callId || pending.has(callId)) return;
  // Android'de ses oturumu burada başlatılmaz: çalma sırasındaki zil/geri arama
  // sesi expo-audio ile Android ses modunu MODE_NORMAL'e çeker; LiveKit'in
  // AudioSwitch'i önceden kurulursa kabul anındaki `startAudioSession` etkisiz
  // kalır ve görüşme sesi bozulur. Oturum, kabul anında çağrı sesleri
  // durdurulduktan sonra CallStage içinde bir kez açılır. iOS'ta mevcut
  // erken hazırlık davranışı korunur.
  if (Platform.OS === 'ios') {
    void AudioSession.startAudioSession().catch(() => undefined);
  }
  const entry: PrewarmedMedia = {
    callId,
    tracks: [],
    cancelled: false,
    promise: Promise.resolve([]),
  };
  entry.promise = createLocalTracks({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: { resolution: VideoPresets.h720.resolution, facingMode: 'user' },
  })
    .then((tracks) => {
      // Hazırlık sırasında çağrı iptal edildiyse parçaları hemen durdur.
      if (entry.cancelled) {
        tracks.forEach((track) => track.stop());
        return [];
      }
      entry.tracks = tracks;
      return tracks;
    })
    .catch(async () => {
      // Birleşik oluşturma tek bir hata nedeniyle düşebilir (ör. iOS'ta ses
      // oturumu geçişleri mikrofon yakalamasını kesebilir). Ses ve video
      // ayrı ayrı denenir: birinin hatası diğerini yanında götürmez; kamera
      // ön-hazırlığı ayakta kalırsa görüntü kabul sonrası yine anında akar.
      if (entry.cancelled) return [];
      const [video, audio] = await Promise.all([
        createLocalTracks({
          video: { resolution: VideoPresets.h720.resolution, facingMode: 'user' },
        }).catch(() => [] as LocalTrack[]),
        createLocalTracks({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        }).catch(() => [] as LocalTrack[]),
      ]);
      const tracks = [...video, ...audio];
      if (entry.cancelled) {
        tracks.forEach((track) => track.stop());
        return [];
      }
      entry.tracks = tracks;
      return tracks;
    });
  pending.set(callId, entry);
}

/**
 * Ön-hazırlanan parçaları odaya devretmek için alır ve kaydı siler.
 * Hazırlık yoksa/başarısızsa boş dizi döner; çağıran taraf normal
 * kamera/mikrofon açma akışına düşer.
 */
export function takePrewarmedTracks(callId: string): Promise<LocalTrack[]> {
  const entry = pending.get(callId);
  if (!entry) return Promise.resolve([]);
  pending.delete(callId);
  return entry.promise;
}

/** Kabul edilmeden biten/iptal edilen çağrının parçalarını durdurur. */
export function discardPrewarmedCallMedia(callId: string): void {
  const entry = pending.get(callId);
  if (!entry) return;
  pending.delete(callId);
  entry.cancelled = true;
  void entry.promise.then((tracks) => {
    tracks.forEach((track) => track.stop());
  });
  // Yalnızca iOS'ta ön-hazırlıkla açılmış ortak ses oturumunu kapat. Android'de
  // prewarm oturum açmadığı için burada durdurmak, aynı ses oturumunu paylaşan
  // sesli oda gibi başka bir akışı sessize bırakabilir.
  if (Platform.OS === 'ios') {
    void AudioSession.stopAudioSession().catch(() => undefined);
  }
}

/** Parçalar arasında kamera/mikrofon ayrımı için yardımcı. */
export function isVideoTrack(track: LocalTrack): boolean {
  return track.kind === Track.Kind.Video;
}