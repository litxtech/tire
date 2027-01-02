import { Room, Track, type LocalParticipant, type LocalVideoTrack } from 'livekit-client';

/** RN köprüsünün enumerateDevices sonucuna eklediği `facing` alanı. */
type CameraDevice = MediaDeviceInfo & { facing?: string };
type CameraFacing = 'front' | 'back';

const FRONT_FACING_KEYS = new Set(['front', 'user']);
const BACK_FACING_KEYS = new Set(['back', 'environment']);

function facingOfDevice(device: CameraDevice | undefined): CameraFacing | undefined {
  if (!device?.facing) return undefined;
  const facing = device.facing.toLowerCase();
  if (FRONT_FACING_KEYS.has(facing)) return 'front';
  if (BACK_FACING_KEYS.has(facing)) return 'back';
  return undefined;
}

function facingOfSettings(settings: MediaTrackSettings): CameraFacing | undefined {
  if (settings.facingMode === 'user') return 'front';
  if (settings.facingMode === 'environment') return 'back';
  return undefined;
}

/**
 * Canlı parçanın o an hangi kamerada olduğunu cihaz kimliğiyle bulur.
 * Kimlik cihaz listesinde yoksa parçanın kendi `facingMode` ayarına düşer;
 * oda API'sinin son bilinen cihaz kimliği de yedek olarak kullanılır.
 */
function currentFacing(
  track: LocalVideoTrack,
  devices: CameraDevice[],
  activeDeviceId?: string
): CameraFacing {
  const settings = track.mediaStreamTrack.getSettings();
  for (const id of [settings.deviceId, activeDeviceId]) {
    if (!id) continue;
    const facing = facingOfDevice(devices.find((device) => device.deviceId === id));
    if (facing) return facing;
  }
  return facingOfSettings(settings) ?? 'front';
}

/** Parçanın gerçekten hedef kameraya geçtiğini doğrular. */
function isOnTarget(track: LocalVideoTrack, deviceId: string, facing: CameraFacing): boolean {
  const settings = track.mediaStreamTrack.getSettings();
  if (settings.deviceId) return settings.deviceId === deviceId;
  return facingOfSettings(settings) === facing;
}

/**
 * Ön/arka kamera arasında geçiş yapar; kamera hedef kameraya geçtiyse true
 * döner.
 *
 * Hedef cihaz, cihaz listesindeki sıraya göre değil `facing` bilgisine göre
 * seçilir. Eskiden listenin sırası döndürülüyordu; iPhone'larda arka yüz tek
 * kamera değil birden fazla lens (geniş, ultra geniş, tele) olarak
 * listelendiğinden "öne geç" isteği bir başka arka kameraya düşüyor ve
 * kamera arka tarafta kalıyordu. Birden fazla arka kamera kimliği olan
 * Android cihazlarda da aynı sonuç yaşanıyordu.
 */
export async function flipLocalCamera(
  room: Room,
  localParticipant: LocalParticipant
): Promise<boolean> {
  try {
    const track = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
    if (!track) return false;

    const devices = (await Room.getLocalDevices('videoinput')) as CameraDevice[];
    if (devices.length < 2) return false;

    const targetFacing: CameraFacing =
      currentFacing(track, devices, room.getActiveDevice('videoinput')) === 'front' ? 'back' : 'front';
    const target = devices.find(
      (device) => !!device.deviceId && facingOfDevice(device) === targetFacing
    );
    if (!target?.deviceId) return false;
    if (target.deviceId === track.mediaStreamTrack.getSettings().deviceId) return false;

    const switched = await room
      .switchActiveDevice('videoinput', target.deviceId)
      .catch(() => false);
    if (switched && isOnTarget(track, target.deviceId, targetFacing)) return true;
    // Kamera kapalıyken (parça sessizken) cihaz değişimi bir sonraki açılışa
    // ertelenir; burada parçayı zorla yeniden başlatmak kamerayı açardı.
    if (track.isMuted) return switched;

    // Oda API'si hedefe geçirmediyse parçayı doğrudan hedef cihazla yeniden başlat.
    await track.restartTrack({
      deviceId: target.deviceId,
      facingMode: targetFacing === 'front' ? 'user' : 'environment',
    });
    return isOnTarget(track, target.deviceId, targetFacing);
  } catch {
    // Tek kamera veya desteklenmeyen cihazlarda sessizce yoksay.
    return false;
  }
}
