import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * Yerel dosyayı baytlara okur.
 *
 * Android'de XMLHttpRequest yalnız http(s) adreslerini okuyabilir; `file://`
 * için OkHttp şemayı reddeder (RN NetworkingModule yerel dosya işleyicisini
 * yalnız `responseType = 'blob'` iken kullanır) ve istek hiç çıkmadan hata
 * verir. Yerel dosyalar bu yüzden expo-file-system'in native okuyucusuyla
 * alınır; yalnız web'de XHR kullanılır.
 */
export async function readLocalFileBytes(uri: string): Promise<Uint8Array> {
  if (Platform.OS !== 'web') {
    const bytes = await new File(uri).bytes();
    return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', uri);
    xhr.responseType = 'arraybuffer';
    xhr.timeout = 60000;
    xhr.onload = () => {
      if (xhr.response) resolve(new Uint8Array(xhr.response as ArrayBuffer));
      else reject(new Error('empty_file'));
    };
    xhr.onerror = () => reject(new Error('read_failed'));
    xhr.ontimeout = () => reject(new Error('read_timeout'));
    xhr.onabort = () => reject(new Error('read_aborted'));
    xhr.send();
  });
}
