/**
 * Sunucu tarafı güvenlik işleri: engelleme kontrolü, hesap silme takvimi ve
 * medya temizleme kuyruğu. Hepsi service-role ile çalışır; istemci JWT'sindeki
 * iddiaya güvenilmez.
 */

interface SecurityEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  BUCKET: R2Bucket;
  ARCHIVE?: R2Bucket;
}

export type PairBlock = "none" | "a_blocks_b" | "b_blocks_a" | "both" | "unknown";

const KYC_BUCKET = "kyc-documents";
const R2_PAGE_LIMIT = 1000;
const PURGE_BATCH = 20;

async function rpc(env: SecurityEnv, fn: string, args: Record<string, unknown>): Promise<unknown> {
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

/**
 * Çiftin engelleme durumu. Hata durumunda 'unknown' döner; çağıranlar
 * fail-closed davranır (şüphe varsa erişim yok).
 */
export async function pairBlockState(
  env: SecurityEnv,
  a: string | null | undefined,
  b: string | null | undefined
): Promise<PairBlock> {
  if (!a || !b || a === b) return "none";
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return "unknown";
  try {
    const out = await rpc(env, "pair_block_state", { p_a: a, p_b: b });
    const value = Array.isArray(out) ? out[0] : out;
    if (value === "none" || value === "a_blocks_b" || value === "b_blocks_a" || value === "both") {
      return value;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

export async function isBlockedPair(
  env: SecurityEnv,
  a: string | null | undefined,
  b: string | null | undefined
): Promise<boolean> {
  return (await pairBlockState(env, a, b)) !== "none";
}

/** R2 öneki altındaki tüm nesneleri siler ve sayıyı döner. */
async function deleteR2Prefix(
  env: SecurityEnv,
  prefix: string,
  bucket: R2Bucket = env.BUCKET
): Promise<number> {
  let deleted = 0;
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ prefix, cursor, limit: R2_PAGE_LIMIT });
    if (list.objects.length > 0) {
      await bucket.delete(list.objects.map((o) => o.key));
      deleted += list.objects.length;
    }
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return deleted;
}

/**
 * Supabase Storage (kyc-documents) önekini boşaltır. Liste uç noktası yalnızca
 * doğrudan çocukları döndürdüğü için nesne yolu önek + ad olarak kurulur.
 */
async function deleteStoragePrefix(env: SecurityEnv, prefix: string): Promise<number> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_key_missing");
  let deleted = 0;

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
    const names = rows.map((r) => (typeof r?.name === "string" ? r.name : "")).filter(Boolean);
    if (names.length === 0) break;

    for (const name of names) {
      const path = `${prefix}${name}`
        .split("/")
        .filter(Boolean)
        .map(encodeURIComponent)
        .join("/");
      const del = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${KYC_BUCKET}/${path}`, {
        method: "DELETE",
        headers: { apikey: key, authorization: `Bearer ${key}` },
      });
      // 404: zaten gitmiş (yeniden deneme), başarılı sayılır.
      if (!del.ok && del.status !== 404) {
        const text = await del.text().catch(() => "");
        throw new Error(`storage_delete_failed:${del.status}:${text.slice(0, 180)}`);
      }
      deleted += 1;
    }
    if (names.length < 100) break;
  }
  return deleted;
}

/**
 * Kuyruktan iş alır ve nesneleri siler. Cron her tikte bir parti tüketir;
 * 8 denemeyi aşan satırlar DB tarafında 'failed' kalır.
 */
export async function drainMediaPurgeQueue(env: SecurityEnv): Promise<Record<string, unknown>> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: "service_key_missing" };

  const claimed = (await rpc(env, "claim_media_purge_batch", { p_limit: PURGE_BATCH })) as
    | Array<{ id: number; scope: string; prefix: string }>
    | null;
  const jobs = Array.isArray(claimed) ? claimed : [];
  const results: Array<Record<string, unknown>> = [];

  for (const job of jobs) {
    if (!job || typeof job.id !== "number" || typeof job.prefix !== "string") continue;
    // Savunma: kuyruk satırı elle bozulmuş olsa bile önek dışına çıkılmasın.
    const prefix = job.prefix.replace(/^\/+/, "");
    if (!prefix || prefix.includes("..")) {
      results.push({ id: job.id, ok: false, error: "invalid_prefix" });
      await rpc(env, "report_media_purge_result", {
        p_id: job.id,
        p_ok: false,
        p_deleted: 0,
        p_error: "invalid_prefix",
      }).catch(() => null);
      continue;
    }

    try {
      let deleted: number;
      if (job.scope === "storage-kyc") {
        deleted = await deleteStoragePrefix(env, prefix);
      } else if (job.scope === "r2-private") {
        // Özel fotoğraf orijinalleri ARCHIVE kovasında tutulur.
        if (!env.ARCHIVE) throw new Error("archive_bucket_missing");
        deleted = await deleteR2Prefix(env, prefix, env.ARCHIVE);
      } else {
        deleted = await deleteR2Prefix(env, prefix);
      }
      await rpc(env, "report_media_purge_result", {
        p_id: job.id,
        p_ok: true,
        p_deleted: deleted,
        p_error: null,
      });
      results.push({ id: job.id, scope: job.scope, ok: true, deleted });
    } catch (err) {
      const message = err instanceof Error ? err.message : "purge_failed";
      await rpc(env, "report_media_purge_result", {
        p_id: job.id,
        p_ok: false,
        p_deleted: 0,
        p_error: message.slice(0, 200),
      }).catch(() => null);
      results.push({ id: job.id, scope: job.scope, ok: false, error: message.slice(0, 200) });
    }
  }

  return { claimed: jobs.length, results };
}

/** 30 günlük itiraz süresi dolan hesapların mali silimini tamamlar. */
export async function finalizeAccountErasures(env: SecurityEnv): Promise<Record<string, unknown>> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: "service_key_missing" };
  const out = await rpc(env, "finalize_due_account_deletions", {}).catch((err) => ({
    error: err instanceof Error ? err.message.slice(0, 200) : "finalize_failed",
  }));
  return (out ?? {}) as Record<string, unknown>;
}

/**
 * Engelleme sonrası hâlâ ayakta kalan oda kalmış mı diye tarar. Blok anındaki
 * tetikleyici çoğu durumu zaten koparır; bu tur yalnızca yarış pencereleri ve
 * tetikleyiciyi atlatan eski satırlar için bir emniyet ağıdır.
 */
export async function severBlockedCalls(
  env: SecurityEnv,
  deleteRoom: (room: string) => Promise<boolean>,
  limit = 50
): Promise<Record<string, unknown>> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { skipped: "service_key_missing" };

  const since = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
  const query = new URLSearchParams({
    select: "id,room_name,caller_id,callee_id",
    status: "in.(ringing,accepted)",
    created_at: `gt.${since}`,
    limit: String(limit),
  });
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/calls?${query.toString()}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  });
  if (!res.ok) return { error: `calls_list_failed:${res.status}` };

  const rows = (await res.json().catch(() => [])) as Array<{
    id: string;
    room_name: string;
    caller_id: string;
    callee_id: string;
  }>;
  const severed: Array<{ id: string; room: string }> = [];

  for (const row of rows ?? []) {
    if (!row?.room_name || !row.caller_id || !row.callee_id) continue;
    if (await isBlockedPair(env, row.caller_id, row.callee_id)) {
      if (await deleteRoom(row.room_name)) {
        severed.push({ id: row.id, room: row.room_name });
      }
    }
  }

  return { checked: rows?.length ?? 0, severed };
}
