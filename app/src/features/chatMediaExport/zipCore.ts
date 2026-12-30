/**
 * Disk tabanlı, bağımlılıksız ZIP yazarı (yalnızca "stored" = sıkıştırmasız).
 *
 * Sohbet medyası JPEG/MP4/WebP gibi zaten sıkıştırılmış biçimlerde gelir; deflate
 * telefonda saniyelerce CPU yakar ve boyutu neredeyse hiç küçültmez. Bu yüzden
 * girdiler ham yazılır, yalnızca ZIP çerçevesi (yerel başlık + merkez dizin +
 * EOCD) üretilir.
 *
 * Web panelindeki `admin/src/lib/zip.ts` aynı çerçeveyi bellekteki Blob'lardan
 * kurar; mobil sürüm kaynakları 512 KB'lık parçalarla okuyup hedefe yazar, böylece
 * yüz MB'lık arşivde bellek kullanımı tek bir parça kadar kalır. Bu dosya Expo'ya
 * bağımlı DEĞİLDİR (arayüzler üzerinden çalışır), bu yüzden Node'da test edilebilir.
 *
 * Yerel başlıktaki CRC ve boyut alanları veri akıtıldıktan sonra aynı konuma geri
 * yazılır (rastgele erişim); böylece her dosya bir kez okunur.
 *
 * Sınırlar: ZIP32 başlık alanları 32 bittir → 4 GB arşiv ve 65535 girdi üst
 * sınırında hata verilir. Dosya adları UTF-8 (11. bit, 0x0800) ile yazılır;
 * Türkçe karakterli adlar Windows/macOS/Android arşivlerinde bozulmaz.
 */

import { utf8ToBytes } from '@/features/gifts/encoding';

/** Kaynaktan bir seferde okunan bayt sayısı. */
export const ZIP_CHUNK = 512 * 1024;

const FLAG_UTF8 = 0x0800;
const MAX_UINT32 = 0xffffffff;
const MAX_ENTRIES = 65535;
const MAX_NAME_BYTES = 512;

/** ZIP'e yazılacak bir girdinin içeriği; parça parça okunabilir. */
export interface ZipSource {
  /** Arşive girecek ham bayt sayısı. */
  readonly size: number;
  /** `offset`ten en fazla `length` bayt. Dosya sonuna yaklaşıldığında kısa dönebilir. */
  readAt(offset: number, length: number): Promise<Uint8Array>;
}

/** Arşiv dosyası; istenen bayt konumuna yazabilir (üstüne yazma + sondan ekleme). */
export interface ZipSink {
  writeAt(bytes: Uint8Array, offset: number): Promise<void>;
}

export interface ZipEntryInput {
  /** Arşiv içindeki yol; "/" ile ayrılır. */
  name: string;
  source: ZipSource;
  /** Arşiv zaman damgası (varsayılan: şimdi). */
  modified?: Date;
}

export interface ZipEntryResult {
  name: string;
  bytes: number;
  crc: number;
  offset: number;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

/** CRC32 yürüten durum güncellemesi; `state` 0xffffffff ile başlar. */
export function crcUpdate(state: number, bytes: Uint8Array): number {
  let c = state;
  for (let i = 0; i < bytes.length; i += 1) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return c;
}

/** DOS zaman damgası (ZIP yerel/merkez başlıklarının 16+16 bayt alanı). */
export function dosTime(date: Date): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function u16(value: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(2);
  out[0] = value & 0xff;
  out[1] = (value >>> 8) & 0xff;
  return out;
}

function u32(value: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(4);
  out[0] = value & 0xff;
  out[1] = (value >>> 8) & 0xff;
  out[2] = (value >>> 16) & 0xff;
  out[3] = (value >>> 24) & 0xff;
  return out;
}

/** Küçük metinleri (manifest) kaynak olarak arşive eklemek için bellek kaynağı. */
export function memorySource(bytes: Uint8Array): ZipSource {
  return {
    size: bytes.length,
    async readAt(offset, length) {
      return bytes.subarray(offset, Math.min(offset + length, bytes.length));
    },
  };
}

/** UTF-8 metni arşiv kaynağına çevirir. */
export function textSource(text: string): ZipSource {
  return memorySource(utf8ToBytes(text));
}

/**
 * Testlerde ve çok küçük arşivlerde kullanılan bellek hedefi. Üretilen baytlar
 * `bytes()` ile okunur.
 */
export function createMemorySink(capacity = 64 * 1024): { sink: ZipSink; bytes: () => Uint8Array } {
  let buffer = new Uint8Array(capacity);
  let used = 0;
  const ensure = (end: number) => {
    if (end <= buffer.length) return;
    let size = buffer.length;
    while (size < end) size *= 2;
    const next = new Uint8Array(size);
    next.set(buffer.subarray(0, used));
    buffer = next;
  };
  return {
    sink: {
      async writeAt(bytes, offset) {
        ensure(offset + bytes.length);
        buffer.set(bytes, offset);
        if (offset + bytes.length > used) used = offset + bytes.length;
      },
    },
    bytes: () => buffer.subarray(0, used),
  };
}

/**
 * Girdileri sırayla tek bir arşive yazar. `add` her çağrıldığında hedefe
 * yerel başlık + veri eklenir ve boyutlar sonradan geri yazılır; `finish`
 * merkez dizini ve EOCD'yi yazar, toplam arşiv boyutunu döndürür.
 */
export class StoredZipWriter {
  private readonly sink: ZipSink;
  private position = 0;
  private entries = 0;
  private readonly central: Uint8Array[] = [];
  private centralBytes = 0;

  constructor(sink: ZipSink) {
    this.sink = sink;
  }

  /** Şu ana kadar yazılan bayt sayısı. */
  get written(): number {
    return this.position;
  }

  /** İşlenen girdi sayısı. */
  get count(): number {
    return this.entries;
  }

  async add(entry: ZipEntryInput): Promise<ZipEntryResult> {
    if (this.entries >= MAX_ENTRIES) throw new Error('zip_too_many_files');
    const nameBytes = utf8ToBytes(entry.name);
    if (nameBytes.length > MAX_NAME_BYTES) throw new Error('zip_name_too_long');
    const declared = entry.source.size;
    if (!Number.isFinite(declared) || declared < 0) throw new Error('zip_bad_source');

    const headerStart = this.position;
    if (headerStart + 30 + nameBytes.length + declared > MAX_UINT32) throw new Error('zip_too_large');

    const header = new Uint8Array(30);
    header.set(u32(0x04034b50), 0);
    header.set(u16(20), 4);
    header.set(u16(FLAG_UTF8), 6);
    header.set(u16(0), 8); // method: stored
    const stamp = dosTime(entry.modified ?? new Date());
    header.set(u16(stamp.time), 10);
    header.set(u16(stamp.date), 12);
    // 14: crc, 18: sıkıştırılmış boyut, 22: ham boyut → veri akıtıldıktan sonra yazılır.
    header.set(u16(nameBytes.length), 26);
    header.set(u16(0), 28);
    await this.write(header);
    await this.write(nameBytes);

    let crc = 0xffffffff;
    let written = 0;
    while (written < declared) {
      const want = Math.min(ZIP_CHUNK, declared - written);
      const chunk = await entry.source.readAt(written, want);
      if (!chunk || chunk.length === 0) break;
      const piece = chunk.length > want ? chunk.subarray(0, want) : chunk;
      crc = crcUpdate(crc, piece);
      await this.write(piece);
      written += piece.length;
    }
    if (written !== declared) throw new Error('zip_size_mismatch');
    crc = (crc ^ 0xffffffff) >>> 0;

    const patch = new Uint8Array(12);
    patch.set(u32(crc), 0);
    patch.set(u32(written), 4);
    patch.set(u32(written), 8);
    await this.sink.writeAt(patch, headerStart + 14);

    const record = new Uint8Array(46);
    record.set(u32(0x02014b50), 0);
    record.set(u16(20), 4);
    record.set(u16(20), 6);
    record.set(u16(FLAG_UTF8), 8);
    record.set(u16(0), 10);
    record.set(u16(stamp.time), 12);
    record.set(u16(stamp.date), 14);
    record.set(u32(crc), 16);
    record.set(u32(written), 20);
    record.set(u32(written), 24);
    record.set(u16(nameBytes.length), 28);
    record.set(u16(0), 30);
    record.set(u16(0), 32);
    record.set(u16(0), 34);
    record.set(u16(0), 36);
    record.set(u32(0), 38);
    record.set(u32(headerStart), 42);
    this.central.push(record, nameBytes);
    this.centralBytes += record.length + nameBytes.length;
    this.entries += 1;

    return { name: entry.name, bytes: written, crc, offset: headerStart };
  }

  /** Merkez dizin + EOCD yazar; arşivin toplam bayt sayısını döndürür. */
  async finish(): Promise<number> {
    if (this.position + this.centralBytes + 22 > MAX_UINT32) throw new Error('zip_too_large');
    const centralStart = this.position;
    for (const chunk of this.central) await this.write(chunk);
    this.central.length = 0;

    const end = new Uint8Array(22);
    end.set(u32(0x06054b50), 0);
    end.set(u16(0), 4);
    end.set(u16(0), 6);
    end.set(u16(this.entries), 8);
    end.set(u16(this.entries), 10);
    end.set(u32(this.position - centralStart), 12);
    end.set(u32(centralStart), 16);
    end.set(u16(0), 20);
    await this.write(end);
    return this.position;
  }

  private async write(bytes: Uint8Array): Promise<void> {
    if (!bytes.length) return;
    await this.sink.writeAt(bytes, this.position);
    this.position += bytes.length;
  }
}
