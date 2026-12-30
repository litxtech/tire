/**
 * ZIP çekirdeğinin (`zipCore.ts`) Expo dosya sistemi bağlantıları.
 *
 * `expo-file-system` v58 `File.open(mode)` ile rastgele erişimli bir `FileHandle`
 * döndürür: ofset ileri/geri alınabilir, `readBytes`/`writeBytes` çağrısı ofseti
 * ilerletir. Bu, yerel başlığın CRC/boyut alanlarını veri yazıldıktan sonra
 * yamalamak (dosyayı iki kez okumamak) için yeterlidir.
 *
 * Yığın (stack) bellek kullanımı tek bir parça kadardır; arşiv diske yazılır.
 */
import { File, FileMode } from 'expo-file-system';
import type { FileHandle } from 'expo-file-system';
import type { ZipSink, ZipSource } from './zipCore';

/** Arşiv dosyası hedefi; `open` ilk yazmada çağrılır, `close` bitince. */
export class FileZipSink implements ZipSink {
  private handle: FileHandle | null = null;
  private readonly file: File;

  constructor(file: File) {
    this.file = file;
  }

  private open(): FileHandle {
    if (!this.handle) {
      if (!this.file.exists) this.file.create({ overwrite: true });
      this.handle = this.file.open(FileMode.ReadWrite);
    }
    return this.handle;
  }

  async writeAt(bytes: Uint8Array, offset: number): Promise<void> {
    const handle = this.open();
    handle.offset = offset;
    await handle.writeBytes(bytes);
  }

  close(): void {
    this.handle?.close();
    this.handle = null;
  }
}

/** İndirilmiş bir medya dosyasının kaynağı; boyut diskten okunur. */
export class FileZipSource implements ZipSource {
  private handle: FileHandle | null = null;
  private readonly file: File;
  readonly size: number;

  constructor(file: File) {
    this.file = file;
    this.size = Number.isFinite(file.size) && file.size > 0 ? file.size : 0;
  }

  private open(): FileHandle {
    if (!this.handle) this.handle = this.file.open(FileMode.ReadOnly);
    return this.handle;
  }

  async readAt(offset: number, length: number): Promise<Uint8Array> {
    const handle = this.open();
    handle.offset = offset;
    return handle.readBytes(length);
  }

  close(): void {
    this.handle?.close();
    this.handle = null;
  }
}
