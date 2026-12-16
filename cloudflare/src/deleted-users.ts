/**
 * Silinen kullanıcı medyasının özel arşive taşınması.
 *
 * Canlı R2 (avatars/, chat/) ve Supabase Storage (kyc-documents) nesneleri
 * özel ARŞİV kovasına kopyalanır, canlı kopyalar silinir. Geri yüklemede tersi
 * yapılır; kalıcı temizlikte arşiv öneki silinir. İşler DB kuyruğundan
 * service-role ile alınır ve sonucu yine DB'ye yazılır.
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
