/**
 * Bağımlılıksız ZIP yazarı (yalnızca "stored" = sıkıştırmasız).
 *
 * Sohbet medyası JPEG/MP4/WebP gibi zaten sıkıştırılmış biçimlerde gelir; deflate
 * eklemek saniyelerce CPU yakar ve boyutu neredeyse hiç küçültmez. Bu yüzden
 * girdiler ham olarak paketlenir, yalnızca ZIP çerçevesi (yerel başlık + merkez
 * dizin + EOCD) üretilir.
 *
 * UTF-8 dosya adları 11. bit (0x0800) işaretlenerek yazılır; Türkçe karakterli
 * adlar Windows ve Android arşivlerinde bozulmadan açılır.
 *
 * Sınırlar: ZIP32 başlık alanları 32 bittir — 4 GB toplam arşiv ve 65535 girdi
 * üst sınırına çıkılırsa hata verilir (sohbet dışa aktarımı daha önce kendi
 * limitlerinde duruyor).
 */

export interface ZipInputFile {
  /** Arşiv içindeki yol; "/" ile ayrılır. */
  name: string;
  /** Dosya içeriği. Blob referansı kopyalanmadan arşive eklenir. */
  blob: Blob;
  /** Arşiv zaman damgası (varsayılan: şimdi). */
  modified?: Date;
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

/** CRC32 yürüten durum güncellemesi; blob parça parça beslenebilir. */
function crcUpdate(state: number, bytes: Uint8Array): number {
  let c = state;
  for (let i = 0; i < bytes.length; i += 1) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return c;
}

/**
 * Blob'un CRC32'sini tamamını belleğe almadan hesaplar. `stream` yoksa (eski
 * Safari) tek parça okumaya düşer.
 */
async function blobCrc32(blob: Blob): Promise<number> {
  if (typeof blob.stream !== 'function') {
    return (crcUpdate(0xffffffff, new Uint8Array(await blob.arrayBuffer())) ^ 0xffffffff) >>> 0;
  }
  const reader = blob.stream().getReader();
  let state = 0xffffffff;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) state = crcUpdate(state, value);
  }
  reader.releaseLock();
  return (state ^ 0xffffffff) >>> 0;
}

function dosTime(date: Date): { time: number; date: number } {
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

const FLAG_UTF8 = 0x0800;
const MAX_TOTAL_BYTES = 0xffffffff;

/** ZIP girdilerini sırayla arşive yazar ve tek bir Blob döndürür. */
export async function buildStoredZip(files: ZipInputFile[]): Promise<Blob> {
  if (files.length > 65535) throw new Error('zip_too_many_files');
  const encoder = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new Uint8Array(encoder.encode(file.name));
    if (nameBytes.length > 512) throw new Error('zip_name_too_long');
    const size = file.blob.size;
    if (size > MAX_TOTAL_BYTES) throw new Error('zip_too_large');
    if (offset + size > MAX_TOTAL_BYTES) throw new Error('zip_too_large');
    const crc = await blobCrc32(file.blob);
    const stamp = dosTime(file.modified ?? new Date());

    const header = new Uint8Array(30); // Uint8Array<ArrayBuffer>: BlobPart olarak doğrudan kullanılabilir
    header.set(u32(0x04034b50), 0);
    header.set(u16(20), 4);
    header.set(u16(FLAG_UTF8), 6);
    header.set(u16(0), 8); // method: stored
    header.set(u16(stamp.time), 10);
    header.set(u16(stamp.date), 12);
    header.set(u32(crc), 14);
    header.set(u32(size), 18);
    header.set(u32(size), 22);
    header.set(u16(nameBytes.length), 26);
    header.set(u16(0), 28);

    parts.push(header, nameBytes, file.blob);

    const record = new Uint8Array(46);
    record.set(u32(0x02014b50), 0);
    record.set(u16(20), 4);
    record.set(u16(20), 6);
    record.set(u16(FLAG_UTF8), 8);
    record.set(u16(0), 10);
    record.set(u16(stamp.time), 12);
    record.set(u16(stamp.date), 14);
    record.set(u32(crc), 16);
    record.set(u32(size), 20);
    record.set(u32(size), 24);
    record.set(u16(nameBytes.length), 28);
    record.set(u16(0), 30);
    record.set(u16(0), 32);
    record.set(u16(0), 34);
    record.set(u16(0), 36);
    record.set(u32(0), 38);
    record.set(u32(offset), 42);
    central.push(record, nameBytes);

    offset += header.length + nameBytes.length + size;
  }

  const centralBytes = central.reduce((sum, chunk) => sum + chunk.length, 0);
  for (const chunk of central) parts.push(chunk);

  const end = new Uint8Array(22);
  end.set(u32(0x06054b50), 0);
  end.set(u16(0), 4);
  end.set(u16(0), 6);
  end.set(u16(files.length), 8);
  end.set(u16(files.length), 10);
  end.set(u32(centralBytes), 12);
  end.set(u32(offset), 16);
  end.set(u16(0), 20);
  parts.push(end);

  return new Blob(parts, { type: 'application/zip' });
}

/** Tarayıcıda indirme başlatır; nesne URL'si hemen serbest bırakılır. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
