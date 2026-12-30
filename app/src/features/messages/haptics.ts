import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * Titreşimsel geri bildirim tek yerden istenir: balona çift dokunuş, kaydırarak
 * yanıt ve uzun basma aynı inceliği üretmeli, her ekran kendi tonunu uydurmamalı.
 *
 * Yükleme sırası kritik: `expo-haptics` paketi gövdesinde yerel modülü
 * `requireNativeModule` ile çözer, Metro ise modül başlarken fırlayan hatayı
 * dışarıdaki `try/catch`e ulaştırmadan fatal hataya çevirir. Eski geliştirme
 * build'lerinde yerel taraf yok; bu yüzden önce modülün varlığı fırlatmadan
 * sorgulanır, yalnızca varsa paket istenir. Sonuç bellekte tutulur, her jestte
 * yeniden aranmaz. Yerel taraf yoksa fonksiyon sessizce hiçbir şey yapmaz.
 */

type HapticsModule = typeof import('expo-haptics');

let cachedModule: HapticsModule | null | undefined;

function hapticsModule(): HapticsModule | null {
  if (cachedModule !== undefined) return cachedModule;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    cachedModule = null;
    return cachedModule;
  }
  try {
    if (requireOptionalNativeModule('ExpoHaptics') == null) {
      cachedModule = null;
      return cachedModule;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require('expo-haptics') as HapticsModule;
    cachedModule = typeof loaded.selectionAsync === 'function' ? loaded : null;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

/** Bu derlemede titreşim motoruna erişilebiliyor mu? */
export function hapticsAvailable(): boolean {
  return hapticsModule() != null;
}

/** İnce seçim tikı: yanıt şeridi bağlandığında ve eşik geçildiğinde çalınır. */
export function replyTick() {
  const loaded = hapticsModule();
  if (!loaded) return;
  const task =
    Platform.OS === 'android'
      ? loaded.performAndroidHapticsAsync(loaded.AndroidHaptics.Context_Click)
      : loaded.selectionAsync();
  void Promise.resolve(task).catch(() => undefined);
}
