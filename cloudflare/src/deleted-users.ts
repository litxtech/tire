/**
 * Silinen kullanıcı medyasının özel arşive taşınması.
 *
 * Canlı R2 (avatars/, chat/) ve Supabase Storage (kyc-documents) nesneleri
 * özel ARŞİV kovasına kopyalanır, canlı kopyalar silinir. Geri yüklemede tersi
 * yapılır; kalıcı temizlikte arşiv öneki silinir. İşler DB kuyruğundan
 * service-role ile alınır ve sonucu yine DB'ye yazılır.
 *
 * İkinci görev (archiveDeletedUserAvatars): silinen hesabın PROFİL FOTOĞRAFINI
 * veritabanındaki küçük bir yedeğe indirmek. Yönetici paneli silinmiş hesabın
 * kimliğini gösterirken fotoğrafı oradan çizer; R2 hem canlı kovada hem arşivde
 * temizlenebildiği için tek kalıcı yer `deleted_user_media.image` olmalıdır.
 */

interface DeletedMediaEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  BUCKET: R2Bucket;
  ARCHIVE?: R2Bucket;
}

interface DeletedMediaJob {
  id: number;
  archive_id: string;
  user_id: string;
  direction: "archive" | "restore" | "purge";
  attempts: number;
}

const KYC_BUCKET = "kyc-documents";
const PAGE_LIMIT = 500;
const JOB_BATCH = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function rpc(env: DeletedMediaEnv, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_key_missing");
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`rpc_${fn}_failed:${res.status}:${text.slice(0, 180)}`);
  }
  return res.json().catch(() => null);
}

function assertIds(job: DeletedMediaJob): void {
  if (!UUID_RE.test(job.archive_id) || !UUID_RE.test(job.user_id)) {
    throw new Error("invalid_ids");
  }
}

function liveR2Prefixes(userId: string): string[] {
  return [`avatars/${userId}/`, `chat/${userId}/`];
}

function archiveRoot(archiveId: string): string {
  return `deleted/${archiveId}/`;
}

function archiveKycPrefix(archiveId: string): string {
  return `${archiveRoot(archiveId)}kyc/`;
}

function encodeStoragePath(path: string): string {
  return path
    .split("/")
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
}

async function listR2Keys(bucket: R2Bucket, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ prefix, cursor, limit: PAGE_LIMIT });
    for (const object of list.objects) keys.push(object.key);
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return keys;
}

async function copyR2Prefix(
  src: R2Bucket,
  dst: R2Bucket,
  srcPrefix: string,
  dstPrefix: string,
  stripPrefix?: string
): Promise<number> {
  const keys = await listR2Keys(src, srcPrefix);
  let copied = 0;
  for (const key of keys) {
    const object = await src.get(key);
    if (!object) continue;
    const dstKey =
      stripPrefix && key.startsWith(stripPrefix)
        ? key.slice(stripPrefix.length)
        : `${dstPrefix}${key}`;
    if (!dstKey) continue;
    await dst.put(dstKey, object.body, {
      httpMetadata: object.httpMetadata,
      customMetadata: object.customMetadata,
    });
    copied += 1;
  }
  return copied;
}

async function deleteR2Prefix(bucket: R2Bucket, prefix: string): Promise<number> {
  let deleted = 0;
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ prefix, cursor, limit: PAGE_LIMIT });
    if (list.objects.length > 0) {
      await bucket.delete(list.objects.map((object) => object.key));
      deleted += list.objects.length;
    }
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return deleted;
}

async function listStorageNames(env: DeletedMediaEnv, prefix: string): Promise<string[]> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_key_missing");
  const names: string[] = [];

  for (let offset = 0; offset < 5000; offset += 100) {
    const res = await fetch(`${env.SUPABASE_URL}/storage/v1/object/list/${KYC_BUCKET}`, {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        search: "",
        prefix,
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`storage_list_failed:${res.status}:${text.slice(0, 180)}`);
    }
    const rows = (await res.json().catch(() => [])) as Array<{ name?: string }>;
    const batch = rows
      .map((row) => (typeof row?.name === "string" ? row.name : ""))
      .filter(Boolean);
    names.push(...batch);
    if (batch.length < 100) break;
  }

  return names;
}

async function downloadStorageObject(
  env: DeletedMediaEnv,
  path: string
): Promise<{ body: ArrayBuffer; contentType: string | null }> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_key_missing");
  const res = await fetch(
    `${env.SUPABASE_URL}/storage/v1/object/${KYC_BUCKET}/${encodeStoragePath(path)}`,
    { headers: { apikey: key, authorization: `Bearer ${key}` } }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`storage_download_failed:${res.status}:${text.slice(0, 180)}`);
  }
  return {
    body: await res.arrayBuffer(),
    contentType: res.headers.get("content-type"),
  };
}

async function deleteStorageObject(env: DeletedMediaEnv, path: string): Promise<void> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_key_missing");
  const res = await fetch(
    `${env.SUPABASE_URL}/storage/v1/object/${KYC_BUCKET}/${encodeStoragePath(path)}`,
    { method: "DELETE", headers: { apikey: key, authorization: `Bearer ${key}` } }
  );
  if (!res.ok && res.status !== 404) {
    const text = await res.text().catch(() => "");
    throw new Error(`storage_delete_failed:${res.status}:${text.slice(0, 180)}`);
  }
}

async function uploadStorageObject(
  env: DeletedMediaEnv,
  path: string,
  body: ArrayBuffer,
  contentType: string | null
): Promise<void> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_key_missing");
  const res = await fetch(
    `${env.SUPABASE_URL}/storage/v1/object/${KYC_BUCKET}/${encodeStoragePath(path)}`,
    {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "x-upsert": "true",
        "content-type": contentType || "application/octet-stream",
      },
      body,
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`storage_upload_failed:${res.status}:${text.slice(0, 180)}`);
  }
}

async function archiveUserMedia(env: DeletedMediaEnv, job: DeletedMediaJob): Promise<number> {
  if (!env.ARCHIVE) throw new Error("archive_bucket_missing");
  let moved = 0;
  const root = archiveRoot(job.archive_id);

  for (const prefix of liveR2Prefixes(job.user_id)) {
    moved += await copyR2Prefix(env.BUCKET, env.ARCHIVE, prefix, root);
    await deleteR2Prefix(env.BUCKET, prefix);
  }

  // Özel fotoğraf orijinalleri zaten özel ARCHIVE kovasında `private/<uid>/`
  // altında durur; arşiv köküne taşınır.
  const privatePrefix = `private/${job.user_id}/`;
  moved += await copyR2Prefix(env.ARCHIVE, env.ARCHIVE, privatePrefix, root);
  await deleteR2Prefix(env.ARCHIVE, privatePrefix);

  const kycPrefix = `${job.user_id}/`;
  const names = await listStorageNames(env, kycPrefix);
  for (const name of names) {
    const sourcePath = `${kycPrefix}${name}`;
    const file = await downloadStorageObject(env, sourcePath);
    await env.ARCHIVE.put(
      `${archiveKycPrefix(job.archive_id)}${sourcePath}`,
      file.body,
      file.contentType ? { httpMetadata: { contentType: file.contentType } } : undefined
    );
    await deleteStorageObject(env, sourcePath);
    moved += 1;
  }

  return moved;
}

async function restoreUserMedia(env: DeletedMediaEnv, job: DeletedMediaJob): Promise<number> {
  if (!env.ARCHIVE) throw new Error("archive_bucket_missing");
  let moved = 0;
  const root = archiveRoot(job.archive_id);

  for (const prefix of liveR2Prefixes(job.user_id)) {
    const archivePrefix = `${root}${prefix}`;
    moved += await copyR2Prefix(env.ARCHIVE, env.BUCKET, archivePrefix, "", root);
    await deleteR2Prefix(env.ARCHIVE, archivePrefix);
  }

  // Arşivdeki özel fotoğraf orijinalleri canlı özel öneke geri taşınır.
  const archivedPrivatePrefix = `${root}private/${job.user_id}/`;
  moved += await copyR2Prefix(env.ARCHIVE, env.ARCHIVE, archivedPrivatePrefix, "", root);
  await deleteR2Prefix(env.ARCHIVE, archivedPrivatePrefix);

  const kycPrefix = archiveKycPrefix(job.archive_id);
  for (const key of await listR2Keys(env.ARCHIVE, kycPrefix)) {
    const relative = key.slice(kycPrefix.length);
    if (!relative || relative.includes("..")) continue;
    const object = await env.ARCHIVE.get(key);
    if (!object) continue;
    const body = await object.arrayBuffer();
    await uploadStorageObject(
      env,
      relative,
      body,
      object.httpMetadata?.contentType ?? null
    );
    await env.ARCHIVE.delete(key);
    moved += 1;
  }

  return moved;
}

async function purgeUserMedia(env: DeletedMediaEnv, job: DeletedMediaJob): Promise<number> {
  if (!env.ARCHIVE) throw new Error("archive_bucket_missing");
  return deleteR2Prefix(env.ARCHIVE, archiveRoot(job.archive_id));
}

export async function drainDeletedUserMedia(
  env: DeletedMediaEnv
): Promise<Record<string, unknown>> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: "service_key_missing" };
  if (!env.ARCHIVE) return { skipped: "archive_bucket_missing" };

  const claimed = (await rpc(env, "admin_claim_media_jobs", {
    p_limit: JOB_BATCH,
  })) as DeletedMediaJob[] | null;

  const jobs = Array.isArray(claimed) ? claimed : [];
  const results: Array<Record<string, unknown>> = [];

  for (const job of jobs) {
    if (!job || typeof job.id !== "number") continue;

    try {
      assertIds(job);
      let moved = 0;
      if (job.direction === "archive") {
        moved = await archiveUserMedia(env, job);
      } else if (job.direction === "restore") {
        moved = await restoreUserMedia(env, job);
      } else if (job.direction === "purge") {
        moved = await purgeUserMedia(env, job);
      } else {
        throw new Error("invalid_direction");
      }

      await rpc(env, "admin_report_media_job", {
        p_id: job.id,
        p_ok: true,
        p_error: null,
      });
      results.push({ id: job.id, direction: job.direction, ok: true, moved });
    } catch (err) {
      const message = err instanceof Error ? err.message : "media_job_failed";
      await rpc(env, "admin_report_media_job", {
        p_id: job.id,
        p_ok: false,
        p_error: message.slice(0, 300),
      }).catch(() => null);
      results.push({
        id: job.id,
        direction: job.direction,
        ok: false,
        error: message.slice(0, 200),
      });
    }
  }

  return { claimed: jobs.length, results };
}

// -----------------------------------------------------------------------------
// Silinmiş hesabın profil fotoğrafını veritabanına indirme
// -----------------------------------------------------------------------------
// Kaynak sırası: (1) canlı R2 avatar anahtarı, (2) ARŞİV kovanınadaki
// `deleted/<archive_id>/avatars/<uid>/…` kopyası, (3) fotoğrafın kendi URL'i
// (hâlâ yayındaysa — OAuth sağlayıcı bağlantısı veya /media/ adresi).
// Hiçbiri bulunursa satır 'missing' olur; panel o hesapta fotoğraf yerine
// "arşivde yok" yazar.

interface AvatarJob {
  user_id: string;
  origin: string;
  url: string | null;
  key: string | null;
  archive_id: string | null;
}

interface ArchivedImage {
  bytes: ArrayBuffer;
  type: string;
  key: string | null;
}

const AVATAR_BATCH = 4;
const AVATAR_MAX_BYTES = 1_048_576;
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/png": "image/png",
  "image/webp": "image/webp",
};

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function safeAvatarKey(key: string | null): string | null {
  if (!key) return null;
  const clean = key.replace(/^\/+/, "");
  if (!clean.startsWith("avatars/") || clean.includes("..")) return null;
  return clean;
}

/**
 * R2 nesneleri content-type olmadan yüklenmiş olabilir; baytlara bakarak
 * türü kendimiz çözemesek geçmiş fotoğraflar haksız yere "not_an_image" olur.
 */
function sniffImageType(buffer: ArrayBuffer): string | null {
  const b = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 16));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

/** content-type başlığı güvenilmezse baytlardaki imza esas alınır. */
function resolveImageType(declared: string, buffer: ArrayBuffer): string | null {
  return IMAGE_TYPES[(declared ?? "").toLowerCase()] ?? sniffImageType(buffer);
}

/** (1) Canlı public kovada fotoğraf hâlâ duruyor mu? */
async function fromLiveBucket(env: DeletedMediaEnv, key: string): Promise<ArchivedImage | null> {
  const object = await env.BUCKET.get(key);
  if (!object) return null;
  return {
    bytes: await object.arrayBuffer(),
    type: object.httpMetadata?.contentType ?? "",
    key,
  };
}

/** (2) Yönetici sert silmesinde medya ARŞİV kovasına taşınmış olur. */
async function fromArchiveBucket(
  env: DeletedMediaEnv,
  job: AvatarJob,
  wantedKey: string | null
): Promise<ArchivedImage | null> {
  if (!env.ARCHIVE || !job.archive_id || !UUID_RE.test(job.archive_id)) return null;

  const root = `${archiveRoot(job.archive_id)}avatars/${job.user_id}/`;
  const keys = await listR2Keys(env.ARCHIVE, root);
  if (keys.length === 0) return null;

  const wantedName = wantedKey ? wantedKey.split("/").pop() : null;
  const pick =
    keys.find((key) => wantedName && key.endsWith(`/${wantedName}`)) ?? keys[keys.length - 1];
  const object = await env.ARCHIVE.get(pick);
  if (!object) return null;

  // Arşiv anahtarı canlı düzenle aynı son ada sahiptir; panelde gösterilebilir
  // tutmak için avatars/… biçimini geri çeviriyoruz.
  return {
    bytes: await object.arrayBuffer(),
    type: object.httpMetadata?.contentType ?? "",
    key: wantedKey ?? pick.slice(archiveRoot(job.archive_id).length),
  };
}

/** (3) Son çare: fotoğrafın kendi adresi (dış sağlayıcı veya /media/ URL'i). */
async function fromUrl(url: string | null): Promise<ArchivedImage | null> {
  if (!url || !/^https:\/\//i.test(url)) return null;
  const res = await fetch(url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(res.status === 404 ? "object_missing" : `fetch_${res.status}`);
  return {
    bytes: await res.arrayBuffer(),
    type: (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(),
    key: null,
  };
}

async function resolveAvatar(env: DeletedMediaEnv, job: AvatarJob): Promise<ArchivedImage> {
  const key = safeAvatarKey(job.key);
  if (job.key && !key) throw new Error("invalid_key");

  let liveMiss = false;
  if (key) {
    const live = await fromLiveBucket(env, key);
    if (live) return live;
    liveMiss = true;
  }

  const archived = await fromArchiveBucket(env, job, key);
  if (archived) return archived;

  const remote = await fromUrl(job.url);
  if (remote) return remote;

  throw new Error(liveMiss || job.archive_id ? "object_missing" : "no_source");
}

// `report_deleted_avatar_result` alt parametreli ve hiçbirinin DEFAULT'u yok.
// PostgREST, adla çağrıda parametre seti birebir eşleşmezse fonksiyonu bulamaz
// (404 PGRST202) ve satır 'processing' için kilitli kalır. Bu yüzden her çağrıda
// altısı da gönderilir; eksik olanlar açıkça null.
interface AvatarReport {
  user_id: string;
  ok: boolean;
  contentType?: string | null;
  dataBase64?: string | null;
  resolvedKey?: string | null;
  error?: string | null;
}

function reportAvatar(env: DeletedMediaEnv, report: AvatarReport): Promise<unknown> {
  return rpc(env, "report_deleted_avatar_result", {
    p_user_id: report.user_id,
    p_ok: report.ok,
    p_content_type: report.contentType ?? null,
    p_data_base64: report.dataBase64 ?? null,
    p_resolved_key: report.resolvedKey ?? null,
    p_error: report.error ?? null,
  });
}

async function archiveOneAvatar(env: DeletedMediaEnv, job: AvatarJob): Promise<string> {
  let image: ArchivedImage;
  try {
    image = await resolveAvatar(env, job);
  } catch (err) {
    await reportAvatar(env, {
      user_id: job.user_id,
      ok: false,
      error: err instanceof Error ? err.message : "fetch_failed",
    });
    return "missing";
  }

  const type = resolveImageType(image.type, image.bytes);
  if (!type) {
    await reportAvatar(env, { user_id: job.user_id, ok: false, error: "not_an_image" });
    return "skipped";
  }
  if (image.bytes.byteLength > AVATAR_MAX_BYTES) {
    await reportAvatar(env, { user_id: job.user_id, ok: false, error: "too_large" });
    return "skipped";
  }

  await reportAvatar(env, {
    user_id: job.user_id,
    ok: true,
    contentType: type,
    dataBase64: base64(image.bytes),
    resolvedKey: image.key,
  });
  return "done";
}

export async function archiveDeletedUserAvatars(
  env: DeletedMediaEnv,
  opts: { limit?: number } = {}
): Promise<Record<string, unknown>> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: "service_key_missing" };

  // Ücretsiz planda istek başına 50 alt istek hakkı var; bir iş en fazla
  // 1 get + 1 list + 1 get + 1 fetch + 2 rpc harcıyor.
  const limit = Math.max(1, Math.min(Number(opts.limit ?? AVATAR_BATCH) || AVATAR_BATCH, 8));

  const claimed = (await rpc(env, "claim_deleted_avatar_jobs", { p_limit: limit })) as
    | AvatarJob[]
    | null;
  const jobs = Array.isArray(claimed) ? claimed : [];

  const results: Array<{ user_id: string; state: string; error?: string }> = [];
  for (const job of jobs) {
    if (!job || typeof job.user_id !== "string" || !UUID_RE.test(job.user_id)) continue;
    try {
      results.push({ user_id: job.user_id, state: await archiveOneAvatar(env, job) });
    } catch (err) {
      results.push({
        user_id: job.user_id,
        state: "failed",
        error: (err instanceof Error ? err.message : "avatar_job_failed").slice(0, 160),
      });
    }
  }

  return { claimed: jobs.length, results };
}
