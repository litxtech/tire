// ---------------------------------------------------------------------------
// PLATFORM SAĞLIĞI / KOTA / SALDIRI RİSKİ ÖLÇÜCÜ
//
// Yönetici isteği: "limitler admin panelinde anlık görünsün, kalan %25'in
// altına düşünce kırmızı alarm + mail gitsin, tüm API'lerin bağlantı durumu ve
// saldırı riski (nereden) görünsün; ama yüke bindirmesin."
//
// Bu modül 2026-12-22 disk IO bütçesi çökmesinin dersine göre yazıldı:
//  * YENİ CRON YOK. tire-media-api'nin zaten olan */5 cron'una tek iş eklendi.
//  * YENİ EDGE FUNCTION / SMTP KANALI YOK. Alarm postaları mevcut
//    user_email_outbox -> send-user-email (nodemailer) zincirine yazılır.
//  * Paneller hiçbir şey ölçmez; web ve mobil yalnızca admin_platform_health()
//    ile hazır snapshot'ı okur (tek satır).
//  * Ağır sayımlar veritabanında tek turda koşar: platform_health_measure().
//    Buradan günde 288 ölçüm + 288 yazım geçer (dakikada ~0,2 sorgu).
//
// Dış kaynaklar (yoksa bar "ölçülemiyor" görünür, uydurma değer gösterilmez):
//  * SUPABASE_MANAGEMENT_TOKEN -> /health servis durumları (yalnızca-okut PAT).
//  * CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID -> Worker isteği + R2 kullanımı.
//  * LiveKit: kota/harcalanan dakika API'si Scale planda; mevcut anahtarımızla
//    RoomService.ListRooms 401 dönüyor (2026-12-28 doğrulandı). Bu yüzden
//    dakika ve eşzamanlılık KENDİ veritabanımızdan hesaplanır; LiveKit için
//    yalnızca API erişilebilirliği probe edilir.
// ---------------------------------------------------------------------------

export interface PlatformHealthEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  PUBLIC_BASE_URL?: string;
  /** Worker'ın kendi genel adresi (probeSelf için). PUBLIC_BASE_URL R2 URL'sidir. */
  WORKER_PUBLIC_URL?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
  /** Supabase personal access token (yalnızca okuma). Opsiyonel. */
  SUPABASE_MANAGEMENT_TOKEN?: string;
  /** Cloudflare API token, Analytics:Read + Account Settings:Read. Opsiyonel. */
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
}

interface ServiceRow {
  key: string;
  label: string;
  status: string;
  latency_ms?: number | null;
  detail?: string | null;
}

const FETCH_TIMEOUT_MS = 9000;
let inFlight: Promise<Record<string, unknown>> | null = null;

function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const encode = (obj: unknown) => b64url(encoder.encode(JSON.stringify(obj)));
  const data = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return `${data}.${b64url(new Uint8Array(signature))}`;
}

/** PostgREST üzerinden service_role RPC çağrısı (kısa zaman aşımıyla). */
async function rpc(env: PlatformHealthEnv, fn: string, args: Record<string, unknown>): Promise<any> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("service_key_missing");
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS * 2),
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) throw new Error(`${fn}:${res.status}:${text.slice(0, 160)}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Supabase yönetim API'sinde proje referansı URL'den okunur (extra secret yok). */
function projectRef(env: PlatformHealthEnv): string | null {
  const host = new URL(env.SUPABASE_URL).host.split(".")[0];
  return /^[a-z0-9]{15,25}$/.test(host) ? host : null;
}

const SUPABASE_HEALTH_SERVICES = ["db", "auth", "rest", "storage", "realtime", "pooler"];

/** Supabase /health: servis başına ACTIVE_HEALTHY bilgisi. Token yoksa null. */
async function probeSupabaseManagement(env: PlatformHealthEnv): Promise<{ rows: ServiceRow[]; project: string | null } | null> {
  const token = env.SUPABASE_MANAGEMENT_TOKEN?.trim();
  const ref = projectRef(env);
  if (!token || !ref) return null;
  const qs = SUPABASE_HEALTH_SERVICES.map((s) => `services[]=${s}`).join("&");
  const url = `https://api.supabase.com/v1/projects/${ref}/health?${qs}`;
  const started = Date.now();
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const latency = Date.now() - started;
  if (!res.ok) throw new Error(`supabase_health:${res.status}`);
  const data = (await res.json().catch(() => null)) as Array<{ name?: string; healthy?: boolean; status?: string }> | null;
  const rows: ServiceRow[] = [];
  for (const item of Array.isArray(data) ? data : []) {
    const name = String(item?.name || "").trim();
    if (!name) continue;
    rows.push({
      key: `supabase.${name}`,
      label: `Supabase ${name}`,
      status: item.healthy ? "ok" : "degraded",
      latency_ms: latency,
      detail: item.status || null,
    });
  }
  const project = await fetch(`https://api.supabase.com/v1/projects/${ref}`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: any) => (typeof j?.status === "string" ? j.status : null))
    .catch(() => null);
  return { rows, project };
}

/**
 * Cloudflare GraphQL Analytics (şema 2026-12 Cloudflare dokümanlarına göre):
 *  - Worker istekleri: viewer.accounts(filter).workersInvocationsAdaptive
 *  - R2 depolama:      viewer.accounts(filter).r2StorageAdaptiveGroups (max.payloadSize)
 *  - R2 işlemleri:     viewer.accounts(filter).r2OperationsAdaptiveGroups (sum.requests)
 * Satırlar tek tek toplanır; alan bulunamazsa hata metni panele yazılır
 * (uydurma değer üretilmez).
 */
function cfRows(data: any, node: string): any[] | null {
  const accounts = data?.viewer?.accounts;
  if (!Array.isArray(accounts) || !accounts.length) return null;
  const rows = accounts[0]?.[node];
  return Array.isArray(rows) ? rows : null;
}

function cfNum(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

async function cloudflareGraphql(
  env: PlatformHealthEnv,
  query: string,
  variables: Record<string, string>
): Promise<{ data: any; error: string | null }> {
  if (!env.CLOUDFLARE_API_TOKEN) return { data: null, error: "token yok" };
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const json = (await res.json().catch(() => null)) as any;
  if (!res.ok) return { data: null, error: `http ${res.status}` };
  const apiError = Array.isArray(json?.errors) && json.errors.length ? String(json.errors[0]?.message || "graphql error") : null;
  if (apiError) return { data: null, error: apiError.slice(0, 220) };
  return { data: json?.data ?? null, error: null };
}

async function probeCloudflare(
  env: PlatformHealthEnv
): Promise<{ measurements: Record<string, number>; error: string | null; ok: boolean }> {
  const token = env.CLOUDFLARE_API_TOKEN?.trim();
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (!token || !account) return { measurements: {}, error: null, ok: false };

  const now = new Date();
  const dayStart = `${now.toISOString().slice(0, 10)}T00:00:00Z`;
  const monthStart = `${now.toISOString().slice(0, 7)}-01T00:00:00Z`;
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const nowIso = now.toISOString();
  const errors: string[] = [];
  const measurements: Record<string, number> = {};
  const fail = (e: unknown): { data: null; error: string } => ({
    data: null,
    error: e instanceof Error ? e.message : "fetch_failed",
  });

  // 1) Bugünkü Worker istekleri (UTC 00:00'dan şimdiye).
  const workers = await cloudflareGraphql(
    env,
    `query WorkersToday($accountTag: string!, $start: string!, $end: string!) {
      viewer { accounts(filter: {accountTag: $accountTag}) {
        workersInvocationsAdaptive(limit: 10000, filter: {datetime_geq: $start, datetime_leq: $end}) {
          sum { requests }
        }
      } }
    }`,
    { accountTag: account, start: dayStart, end: nowIso }
  ).catch(fail);
  const workerRows = cfRows(workers.data, "workersInvocationsAdaptive");
  if (workerRows) measurements.cloudflare_requests = workerRows.reduce((acc, r) => acc + cfNum(r?.sum?.requests), 0);
  else errors.push(`worker: ${workers.error || "veri_yok"}`);

  // 2) R2 anlık depolama: son 24 saatin en yeni gruplamasındaki payloadSize toplamı.
  const r2s = await cloudflareGraphql(
    env,
    `query R2Storage($accountTag: string!, $start: Time, $end: Time) {
      viewer { accounts(filter: {accountTag: $accountTag}) {
        r2StorageAdaptiveGroups(limit: 10000, filter: {datetime_geq: $start, datetime_leq: $end}, orderBy: [datetime_DESC]) {
          max { payloadSize objectCount }
          dimensions { datetime }
        }
      } }
    }`,
    { accountTag: account, start: dayAgo, end: nowIso }
  ).catch(fail);
  const storageRows = cfRows(r2s.data, "r2StorageAdaptiveGroups");
  if (storageRows && storageRows.length) {
    const latest = storageRows.reduce((mx: string, r: any) => {
      const dt = String(r?.dimensions?.datetime || "");
      return dt > mx ? dt : mx;
    }, "");
    const bytes = storageRows
      .filter((r: any) => String(r?.dimensions?.datetime || "") === latest)
      .reduce((acc: number, r: any) => acc + cfNum(r?.max?.payloadSize), 0);
    measurements.cloudflare_r2_storage_gb = Math.round((bytes / 1073741824) * 100) / 100;
  } else if (storageRows) {
    measurements.cloudflare_r2_storage_gb = 0;
  } else {
    errors.push(`r2_storage: ${r2s.error || "veri_yok"}`);
  }

  // 3) Ay başından beri R2 işlemleri (Class A + B toplam istek).
  const r2o = await cloudflareGraphql(
    env,
    `query R2Ops($accountTag: string!, $start: Time, $end: Time) {
      viewer { accounts(filter: {accountTag: $accountTag}) {
        r2OperationsAdaptiveGroups(limit: 10000, filter: {datetime_geq: $start, datetime_leq: $end}) {
          sum { requests }
          dimensions { actionType }
        }
      } }
    }`,
    { accountTag: account, start: monthStart, end: nowIso }
  ).catch(fail);
  const opsRows = cfRows(r2o.data, "r2OperationsAdaptiveGroups");
  if (opsRows) measurements.cloudflare_r2_ops_month = opsRows.reduce((acc, r) => acc + cfNum(r?.sum?.requests), 0);
  else errors.push(`r2_ops: ${r2o.error || "veri_yok"}`);

  return { measurements, error: errors.length ? errors.join(" | ").slice(0, 400) : null, ok: Object.keys(measurements).length > 0 };
}

/**
 * LiveKit API erişilebilirliği. RoomService.ListRooms anahtarımıza kapalı
 * (401), oda kapsamlı çağrılar açık; bu yüzden olmayan bir odaya
 * ListParticipants gönderilir: 404 = servis ve kimlik doğrulama çalışıyor.
 */
async function probeLivekit(env: PlatformHealthEnv): Promise<ServiceRow> {
  const base = (env.LIVEKIT_URL || "").replace(/^wss:\/\//, "https://").replace(/^ws:\/\//, "http://").replace(/\/$/, "");
  if (!base || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
    return { key: "livekit.api", label: "LiveKit API", status: "skipped", detail: "anahtar tanımlı değil" };
  }
  const now = Math.floor(Date.now() / 1000);
  const token = await signJwt(
    { iss: env.LIVEKIT_API_KEY, sub: "six7-server", nbf: now - 10, exp: now + 60, video: { roomAdmin: true, room: "sigo-health-probe" } },
    env.LIVEKIT_API_SECRET
  );
  const started = Date.now();
  try {
    const res = await fetch(`${base}/twirp/livekit.RoomService/ListParticipants`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ room: "sigo-health-probe" }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const latency = Date.now() - started;
    if (res.status === 404) return { key: "livekit.api", label: "LiveKit API", status: "ok", latency_ms: latency, detail: "erişilebilir (oda yok yanıtı beklenen)" };
    if (res.ok) return { key: "livekit.api", label: "LiveKit API", status: "ok", latency_ms: latency, detail: "erişilebilir" };
    if (res.status === 401 || res.status === 403)
      return { key: "livekit.api", label: "LiveKit API", status: "limited", latency_ms: latency, detail: `HTTP ${res.status}: anahtar oda listelemeye kapalı (kota panelde elle girilir)` };
    return { key: "livekit.api", label: "LiveKit API", status: "down", latency_ms: latency, detail: `HTTP ${res.status}` };
  } catch (e) {
    return { key: "livekit.api", label: "LiveKit API", status: "down", detail: e instanceof Error ? e.message.slice(0, 120) : "fetch_failed" };
  }
}

/**
 * Kendi medya API'mizin /health ucu: en az supabase kadar kritik bir bağımlılık.
 * DİKKAT: PUBLIC_BASE_URL R2'nin genel URL'sidir (pub-*.r2.dev), Worker'ın
 * kendisi değil. Worker'ın genel adresi WORKER_PUBLIC_URL'dir (wrangler.toml).
 */
async function probeSelf(env: PlatformHealthEnv): Promise<ServiceRow> {
  const base = (env.WORKER_PUBLIC_URL || "https://tire.litxtech.com").replace(/\/$/, "");
  const started = Date.now();
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    const latency = Date.now() - started;
    return {
      key: "media.api",
      label: "Medya API (tire-media-api)",
      status: res.ok ? "ok" : "degraded",
      latency_ms: latency,
      detail: `HTTP ${res.status}`,
    };
  } catch (e) {
    return {
      key: "media.api",
      label: "Medya API (tire-media-api)",
      status: "down",
      detail: e instanceof Error ? e.message.slice(0, 120) : "fetch_failed",
    };
  }
}

/** Kuyruk verisinden çıkarılan servis durumları (dış API çağırmadan). */
function queueServices(m: any): ServiceRow[] {
  const rows: ServiceRow[] = [];
  const lastSent = m?.mail_last_sent_at ? Date.parse(m.mail_last_sent_at) : 0;
  const hoursSinceMail = lastSent ? (Date.now() - lastSent) / 3600000 : 999;
  const mailQueued = Number(m?.mail_queued || 0);
  const mailFailed = Number(m?.mail_failed_24h || 0);
  rows.push({
    key: "mail.smtp",
    label: "E-posta / SMTP kuyruğu",
    status: mailFailed > 5 ? "degraded" : mailQueued > 40 && hoursSinceMail > 6 ? "degraded" : "ok",
    detail: `24s içinde ${m?.mail_sent_24h ?? 0} gönderildi, ${mailQueued} bekliyor, ${mailFailed} hata`,
  });
  rows.push({
    key: "push.relay",
    label: "Push dağıtımı",
    status: Number(m?.push_failed_24h || 0) > 20 ? "degraded" : "ok",
    detail: `24s: ${m?.push_sent_24h ?? 0} gönderildi, ${m?.push_failed_24h ?? 0} başarısız, ${m?.push_queued ?? 0} kuyrukta`,
  });
  const payments = Array.isArray(m?.payments) ? m.payments : [];
  const broken = payments.filter((p: any) => ["error", "failed", "unreachable"].includes(String(p?.status || "").toLowerCase()));
  rows.push({
    key: "payments.gateway",
    label: "Ödeme kuruluşları",
    status: payments.length === 0 ? "skipped" : broken.length ? "degraded" : "ok",
    detail: payments.length
      ? payments.map((p: any) => `${p.code}:${p.status}${p.latency_ms ? ` ${p.latency_ms}ms` : ""}`).join(", ").slice(0, 200)
      : "kayıtlı kuruluş yok",
  });
  return rows;
}

/**
 * Tek giriş noktası: ölç -> topla -> veritabanına yaz. Cron'dan ve paneldeki
 * "Şimdi ölç" düğmesinden çağrılır. Hata fırlatmaz; sonucu nesne olarak döner.
 * Eşzamanlı çağrılar HER ZAMAN tek ölçümü paylaşır (cron + düğme çakışması
 * olmasın; iki record() çağrısı yarışıp çift alarm/mail üretemesin).
 */
export async function probePlatformHealth(env: PlatformHealthEnv): Promise<Record<string, unknown>> {
  if (inFlight) return inFlight;
  const promise = runProbe(env).then(
    (result) => {
      inFlight = null;
      return result;
    },
    (error) => {
      inFlight = null;
      throw error;
    }
  );
  inFlight = promise;
  return promise;
}

async function runProbe(env: PlatformHealthEnv): Promise<Record<string, unknown>> {
  const startedAt = Date.now();
  const sources: Record<string, unknown> = {
    supabase_management: false,
    cloudflare_api: false,
    livekit: "db-derived",
    mail: "queue-derived",
    measured_at: new Date().toISOString(),
  };
  try {
    const measureStarted = Date.now();
    const m = await rpc(env, "platform_health_measure", {});
    if (!m || typeof m !== "object") throw new Error("measure_empty");

    const services: ServiceRow[] = [
      {
        key: "supabase.api",
        label: "Supabase API (REST/SQL)",
        status: "ok",
        latency_ms: Date.now() - measureStarted,
        detail: "platform_health_measure yanıt verdi",
      },
    ];

    // Dış problar paralel koşar: dört ayrı 9 sn zaman aşımı üst üste eklenmesin.
    const [mgmtSettled, cfSettled, livekitService, selfService] = await Promise.all([
      probeSupabaseManagement(env).then(
        (m) => ({ ok: true as const, m }),
        (e: unknown) => ({ ok: false as const, e })
      ),
      probeCloudflare(env).then(
        (c) => ({ ok: true as const, c }),
        (e: unknown) => ({ ok: false as const, e })
      ),
      probeLivekit(env),
      probeSelf(env),
    ]);

    if (mgmtSettled.ok) {
      const mgmt = mgmtSettled.m;
      if (mgmt) {
        sources.supabase_management = true;
        services.push(...mgmt.rows);
        if (mgmt.project)
          services.push({
            key: "supabase.project",
            label: "Supabase proje durumu",
            status: mgmt.project === "ACTIVE_HEALTHY" ? "ok" : "degraded",
            detail: mgmt.project,
          });
      } else if (env.SUPABASE_MANAGEMENT_TOKEN) {
        sources.supabase_management_error = "token alındı ama health isteği başarısız";
      }
    } else {
      sources.supabase_management_error =
        mgmtSettled.e instanceof Error ? mgmtSettled.e.message.slice(0, 160) : "unknown";
    }

    if (cfSettled.ok) {
      const cf = cfSettled.c;
      Object.assign(m, cf.measurements);
      sources.cloudflare_api = cf.ok;
      if (cf.error) sources.cloudflare_error = cf.error;
      services.push({
        key: "cloudflare.api",
        label: "Cloudflare API",
        status: cf.ok ? "ok" : env.CLOUDFLARE_API_TOKEN ? "degraded" : "skipped",
        detail: cf.ok ? "GraphQL Analytics" : cf.error || "CLOUDFLARE_API_TOKEN tanımlı değil",
      });
    } else {
      sources.cloudflare_error = cfSettled.e instanceof Error ? cfSettled.e.message.slice(0, 160) : "unknown";
      services.push({ key: "cloudflare.api", label: "Cloudflare API", status: "down", detail: String(sources.cloudflare_error) });
    }

    services.push(livekitService);
    services.push(selfService);
    services.push(...queueServices(m));

    const summary = await rpc(env, "platform_health_record", {
      p_measurements: m,
      p_services: services,
      p_sources: sources,
    });
    return {
      ok: true,
      elapsed_ms: Date.now() - startedAt,
      summary,
      services: services.map((s) => `${s.key}=${s.status}`).join(" "),
      sources,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "unknown";
    console.error("platform_health_probe_failed", message);
    // Yazım başarısızsa panel eski snapshot'ı "yaşlı" gösterir; bu da bir uyarıdır.
    return { ok: false, elapsed_ms: Date.now() - startedAt, error: message.slice(0, 300), sources };
  }
}
