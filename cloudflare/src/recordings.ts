/**
 * Seçili kullanıcıların görüşme kayıtları (LiveKit Egress + özel R2).
 *
 * Akış:
 *  1. Tarayıcı/admin paneli `call_recording_targets` tablosunda kullanıcı seçer.
 *  2. Görüşme kabul edilip odaya katılımcı gelince `/billing/heartbeat`
 *     `maybeStartCallRecording` çağırır; LiveKit Egress oda kaydını başlatır.
 *  3. Egress, MP4 parçalarını `tire-recordings` kovasına Worker'ın küçük
 *     S3 uyumlu ucundan (`/tire-recordings/...`) yükler; R2 kimlik bilgisi
 *     sunucuda türetilir, dışarıya S3 anahtarı verilmez.
 *  4. Oda kapanırken Egress durdurulur; cron `/5` (veya panelden bağlantı
 *     istenirken) tamamlanan kayıt `ready` olarak işaretlenir.
 *  5. Admin paneli yalnız `calls.recordings.manage` izniyle kısa ömürlü imzalı
 *     bağlantı alır; dosya Worker üzerinden aralık (Range) destekli akıtılır.
 */

const RECORDING_BUCKET = "tire-recordings";
const RECORDING_PATH_PREFIX = "/tire-recordings/";
const RECORDING_KEY_PREFIX = "recordings/";
const ADMIN_ETAG_PREFIX = "sigo-";
const MAX_RECORDING_PART_BYTES = 64 * 1024 * 1024;
const MAX_RECORDING_OBJECT_BYTES = 48 * 1024 * 1024;
const RECORDING_LINK_TTL_SECONDS = 600;
const RECONCILE_BATCH_LIMIT = 20;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RecordingEnv {
  RECORDINGS?: R2Bucket;
  LIVEKIT_URL: string;
  LIVEKIT_API_KEY: string;
  LIVEKIT_API_SECRET: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  WORKER_PUBLIC_URL?: string;
}

export interface RecordingCallRow {
  id: string;
  room_name: string;
  caller_id: string;
  callee_id: string;
  status: string;
}

export interface RecordingAdmin {
  user_id: string;
  role: string;
}

interface RecordingRow {
  id: string;
  call_id: string;
  room_name: string;
  egress_id: string | null;
  status: "starting" | "recording" | "processing" | "ready" | "failed";
  storage_key: string | null;
  file_size_bytes: number | null;
  duration_seconds: number | null;
  error_message?: string | null;
  created_at: string;
  updated_at?: string;
  started_at?: string | null;
  ended_at?: string | null;
}

type UnknownRecord = Record<string, unknown>;

/* ------------------------------------------------------------------ */
/* Küçük yardımcılar                                                   */
/* ------------------------------------------------------------------ */

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    },
  });
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? "unknown");
}

function base64urlEncodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlDecodeToString(value: string): string {
  const pad = "=".repeat((4 - (value.length % 4)) % 4);
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSignBase64Url(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return base64urlEncodeBytes(new Uint8Array(signature));
}

async function signLivekitJwt(
  payload: Record<string, unknown>,
  secret: string
): Promise<string> {
  const encoder = new TextEncoder();
  const encode = (obj: unknown) => base64urlEncodeBytes(encoder.encode(JSON.stringify(obj)));
  const data = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  return `${data}.${await hmacSignBase64Url(secret, data)}`;
}

function workerOrigin(env: RecordingEnv): string {
  return (env.WORKER_PUBLIC_URL || "https://tire.litxtech.com").trim().replace(/\/+$/, "");
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// XML varlık çözümü: adlandırılmış (&quot; &amp; ...) ve sayısal karakter
// referansları (&#34; &#39; &#x22;). Go'nun encoding/xml paketi (LiveKit Egress
// S3 istemcisi) ETag tırnaklarını &#34; olarak yazar; bunlar çözülmezse
// CompleteMultipartUpload'te yanlış ETag gider ve R2 10025 ile reddeder.
function xmlUnescape(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|quot|apos|amp);/g,
    (whole, entity: string) => {
      if (entity[0] === "#") {
        const hex = entity[1] === "x" || entity[1] === "X";
        const code = hex ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return whole;
        try {
          return String.fromCodePoint(code);
        } catch {
          return whole;
        }
      }
      switch (entity) {
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
          return "'";
        case "amp":
          return "&";
        default:
          return whole;
      }
    }
  );
}

function quotedEtag(etag: string): string {
  const trimmed = etag.trim();
  return trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed : `"${trimmed.replace(/"/g, "")}"`;
}

/* ------------------------------------------------------------------ */
/* S3 kimlik bilgileri: LIVEKIT_API_SECRET'ten türetilir               */
/* ------------------------------------------------------------------ */

async function recordingS3Credentials(
  env: RecordingEnv
): Promise<{ accessKey: string; secretKey: string }> {
  const seed = `sigo-call-recording-s3:v1:${env.LIVEKIT_API_SECRET}`;
  const accessKey = `sigo${(await sha256Hex(`${seed}:access`)).slice(0, 20)}`;
  const secretKey = await sha256Hex(`${seed}:secret`);
  return { accessKey, secretKey };
}

function s3AuthMatches(authorization: string | null, accessKey: string): boolean {
  if (!authorization) return false;
  const match = /Credential=([^/\s,]+)\//i.exec(authorization);
  if (!match) return false;
  return timingSafeEqual(match[1], accessKey);
}

function s3KeyFromPath(path: string): string | null {
  if (!path.startsWith(RECORDING_PATH_PREFIX)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(path.slice(RECORDING_PATH_PREFIX.length));
  } catch {
    return null;
  }
  if (!decoded.startsWith(RECORDING_KEY_PREFIX)) return null;
  if (decoded.length > 512 || decoded.includes("\\")) return null;
  const segments = decoded.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return null;
  }
  return decoded;
}

function s3Error(code: string, message: string, status: number, headOnly = false): Response {
  if (headOnly) {
    return new Response(null, { status, headers: { "content-type": "application/xml; charset=utf-8" } });
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${xmlEscape(code)}</Code><Message>${xmlEscape(message)}</Message></Error>`;
  return new Response(body, {
    status,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function s3ContentTypeFor(key: string, req: Request): string {
  const header = req.headers.get("content-type")?.split(";")[0]?.trim();
  if (header && header !== "application/octet-stream" && header !== "binary/octet-stream") {
    return header;
  }
  return /\.mp4$/i.test(key) ? "video/mp4" : "application/octet-stream";
}

function encodePartEtagValue(rawEtag: string): string {
  return `${ADMIN_ETAG_PREFIX}${base64urlEncodeBytes(new TextEncoder().encode(rawEtag))}`;
}

function decodePartEtag(value: string): string {
  const cleaned = value.trim().replace(/^"|"$/g, "");
  if (!cleaned.startsWith(ADMIN_ETAG_PREFIX)) return cleaned;
  try {
    return base64urlDecodeToString(cleaned.slice(ADMIN_ETAG_PREFIX.length));
  } catch {
    return cleaned;
  }
}

function parseCompleteMultipartXml(xml: string): Array<{ partNumber: number; etag: string }> {
  const parts: Array<{ partNumber: number; etag: string }> = [];
  const partRe = /<Part\b[^>]*>([\s\S]*?)<\/Part>/gi;
  let match: RegExpExecArray | null;
  while ((match = partRe.exec(xml)) !== null) {
    const block = match[1];
    const numberMatch = /<PartNumber>\s*(\d+)\s*<\/PartNumber>/i.exec(block);
    const etagMatch = /<ETag>\s*([\s\S]*?)\s*<\/ETag>/i.exec(block);
    if (!numberMatch || !etagMatch) continue;
    const partNumber = Number(numberMatch[1]);
    if (!Number.isInteger(partNumber) || partNumber < 1) continue;
    const etag = decodePartEtag(xmlUnescape(etagMatch[1]));
    parts.push({ partNumber, etag });
  }
  return parts.sort((a, b) => a.partNumber - b.partNumber);
}

/* ------------------------------------------------------------------ */
/* Worker içi S3 uç noktası: /tire-recordings/<key>                    */
/* LiveKit Egress S3 yükleyicisiyle uyumlu minimal S3 alt kümesi.       */
/* ------------------------------------------------------------------ */

// Her S3 isteğinin özeti (kimlik bilgisi yazılmaz): Egress'in gönderdiği
// başlık ve gövde biçimini teşhis için loglanır.
function s3RequestSummary(
  req: Request,
  method: string,
  key: string | null,
  url: URL
): string {
  const h = req.headers;
  const sha = h.get("x-amz-content-sha256") ?? "";
  const parts = [
    method,
    key ?? url.pathname,
    `uploads=${url.searchParams.has("uploads") ? 1 : 0}`,
    `uploadId=${url.searchParams.get("uploadId") ? 1 : 0}`,
    `partNumber=${url.searchParams.get("partNumber") ?? "-"}`,
    `cl=${h.get("content-length") ?? "-"}`,
    `te=${h.get("transfer-encoding") ?? "-"}`,
    `ce=${h.get("content-encoding") ?? "-"}`,
    `decoded=${h.get("x-amz-decoded-content-length") ?? "-"}`,
    `sha=${sha.slice(0, 24)}`,
    `trailer=${h.get("x-amz-trailer") ?? "-"}`,
    `ct=${h.get("content-type") ?? "-"}`,
    `md5=${h.get("content-md5") ? 1 : 0}`,
  ];
  return parts.join(" ");
}

export async function handleRecordingS3Proxy(
  req: Request,
  env: RecordingEnv,
  path: string
): Promise<Response> {
  const bucket = env.RECORDINGS;
  if (!bucket) return s3Error("ServiceUnavailable", "recordings_not_configured", 503);

  const creds = await recordingS3Credentials(env);
  const key = s3KeyFromPath(path);
  const authorized = s3AuthMatches(req.headers.get("authorization"), creds.accessKey);
  if (!authorized) {
    return s3Error("AccessDenied", "access_denied", 403, req.method === "HEAD");
  }

  const url = new URL(req.url);
  const method = req.method.toUpperCase();
  console.log("recording_s3_req", s3RequestSummary(req, method, key, url));

  // Kova kökü/listeleme gerekmez; Egress yalnız nesne işlemleri yapar.
  if (!key) return s3Error("NoSuchKey", "invalid_key", 404, method === "HEAD");

  if (method === "HEAD") {
    try {
      const head = await bucket.head(key);
      if (!head) return new Response(null, { status: 404 });
      return new Response(null, {
        status: 200,
        headers: {
          "content-type": head.httpMetadata?.contentType ?? "application/octet-stream",
          "content-length": String(head.size),
          etag: head.httpEtag,
          "accept-ranges": "bytes",
        },
      });
    } catch (err) {
      console.error("recording_s3_head_failed", key, errorText(err));
      return s3Error("InternalError", errorText(err), 500, true);
    }
  }

  if (method === "DELETE") {
    const uploadId = url.searchParams.get("uploadId");
    try {
      if (uploadId) {
        await bucket.resumeMultipartUpload(key, uploadId).abort();
        return new Response(null, { status: 204 });
      }
      await bucket.delete(key);
      return new Response(null, { status: 204 });
    } catch (err) {
      console.error("recording_s3_delete_failed", key, errorText(err));
      return s3Error("InternalError", errorText(err), 500);
    }
  }

  if (method === "PUT") {
    const uploadId = url.searchParams.get("uploadId");
    const partNumberRaw = url.searchParams.get("partNumber");

    if (uploadId && partNumberRaw) {
      const partNumber = Number(partNumberRaw);
      if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
        return s3Error("InvalidArgument", "invalid_part_number", 400);
      }
      const declared = Number(req.headers.get("content-length") ?? "0");
      if (Number.isFinite(declared) && declared > MAX_RECORDING_PART_BYTES) {
        return s3Error("EntityTooLarge", "part_too_large", 413);
      }
      try {
        const bytes = await req.arrayBuffer();
        if (bytes.byteLength > MAX_RECORDING_PART_BYTES) {
          return s3Error("EntityTooLarge", "part_too_large", 413);
        }
        const uploaded = await bucket
          .resumeMultipartUpload(key, uploadId)
          .uploadPart(partNumber, bytes);
        return new Response(null, {
          status: 200,
          headers: { etag: quotedEtag(encodePartEtagValue(uploaded.etag)) },
        });
      } catch (err) {
        console.error("recording_s3_upload_part_failed", key, partNumber, uploadId, errorText(err));
        return s3Error("InternalError", errorText(err), 500);
      }
    }

    // Tek parça PutObject (küçük dosyalar).
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_RECORDING_OBJECT_BYTES) {
      return s3Error("EntityTooLarge", "object_too_large", 413);
    }
    try {
      const bytes = await req.arrayBuffer();
      if (bytes.byteLength > MAX_RECORDING_OBJECT_BYTES) {
        return s3Error("EntityTooLarge", "object_too_large", 413);
      }
      const contentType = s3ContentTypeFor(key, req);
      const object = await bucket.put(key, bytes, {
        httpMetadata: {
          contentType,
          cacheControl: "private, no-store",
        },
      });
      if (!object) return s3Error("InternalError", "put_failed", 500);
      return new Response(null, {
        status: 200,
        headers: { etag: quotedEtag(object.httpEtag ?? object.etag) },
      });
    } catch (err) {
      console.error("recording_s3_put_failed", key, errorText(err));
      return s3Error("InternalError", errorText(err), 500);
    }
  }

  if (method === "POST") {
    const uploadId = url.searchParams.get("uploadId");
    if (uploadId) {
      try {
        const xml = await req.text();
        const parts = parseCompleteMultipartXml(xml);
        console.log(
          "recording_s3_complete_parsed",
          key,
          `parts=${parts.length}`,
          parts.map((p) => `${p.partNumber}:${p.etag.length}`).join(","),
        );
        if (!parts.length) return s3Error("MalformedXML", "no_parts", 400);
        const object = await bucket.resumeMultipartUpload(key, uploadId).complete(parts);
        const encodedKey = key.split("/").map(encodeURIComponent).join("/");
        const location = `${workerOrigin(env)}${RECORDING_PATH_PREFIX}${encodedKey}`;
        const bodyXml =
          `<?xml version="1.0" encoding="UTF-8"?>` +
          `<CompleteMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">` +
          `<Location>${xmlEscape(location)}</Location>` +
          `<Bucket>${xmlEscape(RECORDING_BUCKET)}</Bucket>` +
          `<Key>${xmlEscape(key)}</Key>` +
          `<ETag>${xmlEscape(quotedEtag(object?.httpEtag ?? object?.etag ?? ""))}</ETag>` +
          `</CompleteMultipartUploadResult>`;
        return new Response(bodyXml, {
          status: 200,
          headers: { "content-type": "application/xml; charset=utf-8" },
        });
      } catch (err) {
        console.error("recording_s3_complete_failed", key, uploadId, errorText(err));
        return s3Error("InternalError", errorText(err), 500);
      }
    }

    if (url.searchParams.has("uploads")) {
      try {
        const contentType = s3ContentTypeFor(key, req);
        const upload = await bucket.createMultipartUpload(key, {
          httpMetadata: { contentType, cacheControl: "private, no-store" },
        });
        const bodyXml =
          `<?xml version="1.0" encoding="UTF-8"?>` +
          `<InitiateMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">` +
          `<Bucket>${xmlEscape(RECORDING_BUCKET)}</Bucket>` +
          `<Key>${xmlEscape(key)}</Key>` +
          `<UploadId>${xmlEscape(upload.uploadId)}</UploadId>` +
          `</InitiateMultipartUploadResult>`;
        return new Response(bodyXml, {
          status: 200,
          headers: { "content-type": "application/xml; charset=utf-8" },
        });
      } catch (err) {
        console.error("recording_s3_create_multipart_failed", key, errorText(err));
        return s3Error("InternalError", errorText(err), 500);
      }
    }

    return s3Error("NotImplemented", "unsupported_operation", 501);
  }

  if (method === "GET") {
    // Egress yüklemesi GET kullanmaz; yine de teşhis için basit okuma.
    const object = await bucket.get(key);
    if (!object) return s3Error("NoSuchKey", "not_found", 404);
    return new Response(object.body, {
      status: 200,
      headers: {
        "content-type": object.httpMetadata?.contentType ?? "video/mp4",
        "content-length": String(object.size),
        etag: object.httpEtag,
        "cache-control": "private, no-store",
      },
    });
  }

  return s3Error("MethodNotAllowed", "method_not_allowed", 405);
}

/* ------------------------------------------------------------------ */
/* Supabase servis erişimi                                            */
/* ------------------------------------------------------------------ */

function serviceHeaders(serviceKey: string, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: serviceKey,
    authorization: `Bearer ${serviceKey}`,
    "content-type": "application/json",
    ...extra,
  };
}

async function selectRows<T>(env: RecordingEnv, path: string): Promise<T[]> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return [];
  try {
    const res = await fetch(`${env.SUPABASE_URL}${path}`, {
      headers: serviceHeaders(serviceKey),
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => null)) as unknown;
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

async function patchRecording(
  env: RecordingEnv,
  id: string,
  updates: Record<string, unknown>
): Promise<boolean> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return false;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/call_recordings?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: serviceHeaders(serviceKey, { prefer: "return=minimal" }),
        body: JSON.stringify(updates),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchRecordingById(env: RecordingEnv, id: string): Promise<RecordingRow | null> {
  const rows = await selectRows<RecordingRow>(
    env,
    `/rest/v1/call_recordings?id=eq.${encodeURIComponent(id)}&select=*&limit=1`
  );
  return rows[0] ?? null;
}

/* ------------------------------------------------------------------ */
/* LiveKit Egress çağrıları                                           */
/* ------------------------------------------------------------------ */

function livekitHttpBase(env: RecordingEnv): string {
  return env.LIVEKIT_URL.replace(/^wss:\/\//, "https://")
    .replace(/^ws:\/\//, "http://")
    .replace(/\/+$/, "");
}

async function livekitEgressToken(env: RecordingEnv, room: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signLivekitJwt(
    {
      iss: env.LIVEKIT_API_KEY,
      sub: "six7-server",
      nbf: now - 10,
      exp: now + 60,
      video: { roomRecord: true, roomAdmin: true, room, egress: true },
    },
    env.LIVEKIT_API_SECRET
  );
}

interface TwirpResult {
  ok: boolean;
  status: number;
  data: UnknownRecord | null;
  errorText: string;
}

async function egressTwirp(
  env: RecordingEnv,
  method: string,
  body: Record<string, unknown>,
  room: string
): Promise<TwirpResult> {
  const token = await livekitEgressToken(env, room);
  try {
    const res = await fetch(`${livekitHttpBase(env)}/twirp/livekit.Egress/${method}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const raw = await res.text().catch(() => "");
    let data: UnknownRecord | null = null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          data = parsed as UnknownRecord;
        }
      } catch {
        // aşağıda ham metin hata olarak kullanılır
      }
    }
    const failed = !res.ok;
    return {
      ok: res.ok,
      status: res.status,
      data: failed ? null : data,
      errorText: failed
        ? String(pickField(data, "msg", "message", "error") ?? raw ?? `egress_http_${res.status}`).slice(0, 400)
        : "",
    };
  } catch (err) {
    return { ok: false, status: 0, data: null, errorText: errorText(err) };
  }
}

function pickField(obj: UnknownRecord | null | undefined, ...names: string[]): unknown {
  if (!obj) return undefined;
  for (const name of names) {
    if (obj[name] !== undefined && obj[name] !== null) return obj[name];
  }
  return undefined;
}

function pickString(obj: UnknownRecord | null | undefined, ...names: string[]): string {
  const value = pickField(obj, ...names);
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function pickNumber(obj: UnknownRecord | null | undefined, ...names: string[]): number | null {
  const value = pickField(obj, ...names);
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/** LiveKit zaman damgaları UnixNano (bazen ms/sn) döner; ISO'ya çevirir. */
function toIsoTime(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  const ms = num > 1e15 ? Math.floor(num / 1e6) : num > 1e11 ? Math.floor(num) : Math.floor(num * 1000);
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toDurationSeconds(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  // FileInfo.duration genellikle nanosaniye; küçük değerler zaten saniyedir.
  if (num > 1e8) return Math.max(1, Math.round(num / 1e9));
  if (num > 1e5) return Math.max(1, Math.round(num / 1000));
  return Math.max(1, Math.round(num));
}

type EgressPhase = "starting" | "active" | "ending" | "complete" | "failed" | "unknown";

function parseEgressStatus(value: unknown): EgressPhase {
  if (typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value.trim()))) {
    const num = Number(value);
    if (num === 0) return "starting";
    if (num === 1) return "active";
    if (num === 2) return "ending";
    if (num === 3) return "complete";
    if (num === 4 || num === 5 || num === 6) return "failed";
    return "unknown";
  }
  if (typeof value !== "string") return "unknown";
  const upper = value.toUpperCase();
  if (upper.includes("COMPLETE")) return "complete";
  if (upper.includes("FAILED") || upper.includes("ABORTED") || upper.includes("LIMIT_REACHED")) {
    return "failed";
  }
  if (upper.includes("ACTIVE")) return "active";
  if (upper.includes("ENDING")) return "ending";
  if (upper.includes("STARTING")) return "starting";
  return "unknown";
}

function egressErrorText(info: UnknownRecord | null | undefined): string {
  if (!info) return "";
  const primary = pickString(info, "error", "details", "error_code", "errorCode");
  return primary.trim();
}

/* ------------------------------------------------------------------ */
/* Kayıt başlatma                                                      */
/* ------------------------------------------------------------------ */

export async function maybeStartCallRecording(
  env: RecordingEnv,
  call: RecordingCallRow,
  presentIdentities?: Set<string>
): Promise<void> {
  if (!env.RECORDINGS || !env.SUPABASE_SERVICE_ROLE_KEY) return;
  if (call.status !== "accepted" || !call.room_name.startsWith("six7_")) return;

  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  let targets: Array<{ user_id?: string }>;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/call_recording_targets?user_id=in.(${encodeURIComponent(call.caller_id)},${encodeURIComponent(call.callee_id)})&enabled=eq.true&select=user_id`,
      { headers: serviceHeaders(serviceKey) }
    );
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as unknown;
    targets = Array.isArray(data) ? (data as Array<{ user_id?: string }>) : [];
  } catch {
    return;
  }
  if (!targets.length) return;

  const selectedUserIds = [
    ...new Set(
      targets
        .map((row) => row.user_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    ),
  ];
  if (!selectedUserIds.length) return;
  // Seçili kullanıcı gerçekten odadaysa kayıt başlat: karşı tarafın odada
  // olup seçili kullanıcının henüz katılmadığı anlarda kayıt açılmaz.
  if (presentIdentities && !selectedUserIds.some((id) => presentIdentities.has(id))) {
    return;
  }

  // Aynı görüşme için ikinci kayıt açılmaz (call_id unique + ignore duplicates).
  let inserted: RecordingRow | null = null;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/call_recordings?on_conflict=call_id`, {
      method: "POST",
      headers: serviceHeaders(serviceKey, {
        prefer: "resolution=ignore-duplicates,return=representation",
      }),
      body: JSON.stringify({
        call_id: call.id,
        room_name: call.room_name,
        status: "starting",
        selected_user_ids: selectedUserIds,
      }),
    });
    if (!res.ok) {
      console.warn("call_recording_insert_failed", res.status);
      return;
    }
    const rows = (await res.json().catch(() => null)) as unknown;
    inserted = Array.isArray(rows) && rows[0] ? (rows[0] as RecordingRow) : null;
  } catch (err) {
    console.warn("call_recording_insert_error", errorText(err));
    return;
  }
  if (!inserted) return; // bu görüşme için kayıt satırı zaten var

  const creds = await recordingS3Credentials(env);
  const endpoint = workerOrigin(env);
  if (!/^https?:\/\//i.test(endpoint)) {
    await patchRecording(env, inserted.id, {
      status: "failed",
      error_message: "worker_origin_not_configured",
    });
    return;
  }

  const requestBody = {
    room_name: call.room_name,
    layout: "grid",
    audio_only: false,
    video_only: false,
    file_outputs: [
      {
        file_type: "MP4",
        filepath: `${RECORDING_KEY_PREFIX}{room_name}/{time}.mp4`,
        disable_manifest: true,
        s3: {
          access_key: creds.accessKey,
          secret: creds.secretKey,
          region: "auto",
          endpoint,
          bucket: RECORDING_BUCKET,
          force_path_style: true,
          content_disposition: "inline",
        },
      },
    ],
  };

  try {
    const res = await egressTwirp(env, "StartRoomCompositeEgress", requestBody, call.room_name);
    if (!res.ok || !res.data) {
      throw new Error(res.errorText || `egress_start_failed_${res.status}`);
    }
    const egressId = pickString(res.data, "egress_id", "egressId");
    if (!egressId) throw new Error("egress_id_missing");
    const phase = parseEgressStatus(pickField(res.data, "status"));
    const status: RecordingRow["status"] =
      phase === "active" ? "recording" : phase === "ending" ? "processing" : "starting";
    const startedAt = toIsoTime(pickField(res.data, "started_at", "startedAt"));
    const updates: Record<string, unknown> = { egress_id: egressId, status };
    if (startedAt) updates.started_at = startedAt;
    await patchRecording(env, inserted.id, updates);
  } catch (err) {
    console.warn("call_recording_start_failed", call.id, errorText(err));
    await patchRecording(env, inserted.id, {
      status: "failed",
      error_message: `start_failed: ${errorText(err)}`.slice(0, 500),
    });
  }
}

/* ------------------------------------------------------------------ */
/* Kaydı durdurma (oda kapatılmadan önce)                              */
/* ------------------------------------------------------------------ */

export async function stopCallRecordingsForRoom(
  env: RecordingEnv,
  room: string
): Promise<void> {
  if (!env.RECORDINGS || !env.SUPABASE_SERVICE_ROLE_KEY) return;
  let rows: Array<Pick<RecordingRow, "id" | "egress_id" | "status">>;
  try {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/call_recordings?room_name=eq.${encodeURIComponent(room)}&status=in.(starting,recording,processing)&select=id,egress_id,status`,
      { headers: serviceHeaders(env.SUPABASE_SERVICE_ROLE_KEY) }
    );
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as unknown;
    rows = Array.isArray(data)
      ? (data as Array<Pick<RecordingRow, "id" | "egress_id" | "status">>)
      : [];
  } catch {
    return;
  }

  for (const row of rows) {
    if (!row.egress_id) {
      await patchRecording(env, row.id, {
        status: "failed",
        error_message: "room_closed_before_start",
      });
      continue;
    }
    try {
      const res = await egressTwirp(env, "StopEgress", { egress_id: row.egress_id }, room);
      const endedAt = new Date().toISOString();
      if (res.ok) {
        const phase = parseEgressStatus(pickField(res.data, "status"));
        // EgressInfo.complete döndüyse dosya sonraki turda işlenir.
        await patchRecording(env, row.id, {
          status: phase === "complete" ? "processing" : "processing",
          ended_at: endedAt,
        });
      } else if (res.status === 404 || /not\s*found|already/i.test(res.errorText)) {
        await patchRecording(env, row.id, { status: "processing", ended_at: endedAt });
      } else {
        console.warn("call_recording_stop_failed", row.id, res.status, res.errorText);
        // Oda kapanıyor; Egress'in kendisi de biter. Yine de takip için
        // processing bırakılır, cron sonucu çözer.
        await patchRecording(env, row.id, { status: "processing", ended_at: endedAt });
      }
    } catch (err) {
      console.warn("call_recording_stop_error", row.id, errorText(err));
    }
  }
}

/* ------------------------------------------------------------------ */
/* Kayıt dosyası yolu ve tamamlama                                     */
/* ------------------------------------------------------------------ */

function sanitizeRecordingKey(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;
  const prefixIdx = value.indexOf(RECORDING_KEY_PREFIX);
  if (prefixIdx >= 0) value = value.slice(prefixIdx);
  value = value.replace(/^\/+/, "");
  if (value.startsWith(`${RECORDING_BUCKET}/`)) {
    value = value.slice(RECORDING_BUCKET.length + 1);
  }
  if (!value.startsWith(RECORDING_KEY_PREFIX) || value.length > 512 || value.includes("\\")) {
    return null;
  }
  const segments = value.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return null;
  }
  return value;
}

function keyFromFileValue(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  try {
    if (/^https?:\/\//i.test(raw)) {
      const u = new URL(raw);
      let pathname = u.pathname;
      try {
        pathname = decodeURIComponent(pathname);
      } catch {
        // ham yol kullanılır
      }
      const bucketMarker = `/${RECORDING_BUCKET}/`;
      const markerIdx = pathname.indexOf(bucketMarker);
      if (markerIdx >= 0) {
        return sanitizeRecordingKey(pathname.slice(markerIdx + bucketMarker.length));
      }
      return sanitizeRecordingKey(pathname);
    }
    if (/^s3:\/\//i.test(raw)) {
      const rest = raw.replace(/^s3:\/\//i, "");
      const slash = rest.indexOf("/");
      if (slash < 0) return null;
      return sanitizeRecordingKey(rest.slice(slash + 1));
    }
    // Yerel geçici dosya yolu olabilir: içinde /recordings/... ararız.
    const idx = raw.indexOf(RECORDING_KEY_PREFIX);
    if (idx >= 0) return sanitizeRecordingKey(raw.slice(idx));
    return sanitizeRecordingKey(raw.replace(/^\/+/, ""));
  } catch {
    return null;
  }
}

async function applyReady(
  env: RecordingEnv,
  row: RecordingRow,
  storageKey: string,
  fileInfo: UnknownRecord | null,
  egressInfo: UnknownRecord | null
): Promise<boolean> {
  const bucket = env.RECORDINGS;
  if (!bucket) return false;
  const head = await bucket.head(storageKey);
  if (!head) return false;

  const startedAt =
    toIsoTime(pickField(fileInfo, "started_at", "startedAt")) ??
    toIsoTime(pickField(egressInfo, "started_at", "startedAt")) ??
    row.started_at ??
    null;
  const endedAt =
    toIsoTime(pickField(fileInfo, "ended_at", "endedAt")) ??
    toIsoTime(pickField(egressInfo, "ended_at", "endedAt")) ??
    row.ended_at ??
    null;
  let duration = toDurationSeconds(pickField(fileInfo, "duration"));
  if ((duration == null || duration <= 0) && startedAt && endedAt) {
    const diff = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000);
    if (Number.isFinite(diff) && diff > 0) duration = diff;
  }

  await patchRecording(env, row.id, {
    status: "ready",
    storage_key: storageKey,
    file_size_bytes: head.size,
    duration_seconds: duration ?? null,
    started_at: startedAt,
    ended_at: endedAt,
    ready_at: new Date().toISOString(),
    error_message: null,
  });
  return true;
}

async function finalizeFromInfo(
  env: RecordingEnv,
  row: RecordingRow,
  info: UnknownRecord
): Promise<boolean> {
  const filesRaw = pickField(info, "file_results", "fileResults");
  const files = Array.isArray(filesRaw) ? (filesRaw as unknown[]) : [];
  for (const candidate of files) {
    if (!candidate || typeof candidate !== "object") continue;
    const file = candidate as UnknownRecord;
    const location = pickString(file, "location");
    const filename = pickString(file, "filename");
    for (const value of [location, filename]) {
      if (!value) continue;
      const key = keyFromFileValue(value);
      if (key && (await applyReady(env, row, key, file, info))) return true;
    }
  }
  return false;
}

async function finalizeFromBucket(
  env: RecordingEnv,
  row: RecordingRow,
  info: UnknownRecord | null
): Promise<boolean> {
  const bucket = env.RECORDINGS;
  if (!bucket) return false;
  const prefix = `${RECORDING_KEY_PREFIX}${row.room_name}/`;
  try {
    const listed = await bucket.list({ prefix, limit: 20 });
    const candidates = listed.objects
      .filter((obj) => /\.mp4$/i.test(obj.key) && !/manifest/i.test(obj.key))
      .sort((a, b) => {
        const aTime = new Date(a.uploaded).getTime();
        const bTime = new Date(b.uploaded).getTime();
        if (aTime !== bTime) return bTime - aTime;
        return b.size - a.size;
      });
    if (!candidates.length) return false;
    return await applyReady(env, row, candidates[0].key, null, info);
  } catch {
    return false;
  }
}

async function reconcileRecordingRow(env: RecordingEnv, row: RecordingRow): Promise<void> {
  if (!env.RECORDINGS || !env.SUPABASE_SERVICE_ROLE_KEY) return;
  const createdAtMs = Date.parse(row.created_at);
  const ageMs = Number.isFinite(createdAtMs) ? Date.now() - createdAtMs : 0;

  if (!row.egress_id) {
    if (ageMs > 2 * 60_000) {
      await patchRecording(env, row.id, {
        status: "failed",
        error_message: "egress_not_started",
      });
    }
    return;
  }

  const res = await egressTwirp(env, "ListEgress", { egress_id: row.egress_id }, row.room_name);
  let info: UnknownRecord | null = null;
  if (res.ok && res.data) {
    const itemsRaw = pickField(res.data, "items");
    const items = Array.isArray(itemsRaw) ? (itemsRaw as unknown[]) : [];
    const records = items.filter(
      (item): item is UnknownRecord => Boolean(item) && typeof item === "object"
    );
    info =
      records.find(
        (item) => pickString(item, "egress_id", "egressId") === row.egress_id
      ) ?? records[0] ?? null;
  }

  if (!info) {
    // Egress bilgisi bulunamadı (tamamlandıktan sonra listeden düşmüş olabilir):
    // kovada dosya varsa hazır say; yoksa eski satırı başarısız işaretle.
    if (await finalizeFromBucket(env, row, null)) return;
    if (res.ok) {
      if (ageMs > 10 * 60_000 || row.status === "processing") {
        await patchRecording(env, row.id, {
          status: "failed",
          error_message: "egress_not_found",
        });
      }
    } else if (ageMs > 30 * 60_000) {
      await patchRecording(env, row.id, {
        status: "failed",
        error_message: `egress_lookup_failed: ${res.errorText}`.slice(0, 500),
      });
    }
    return;
  }

  const phase = parseEgressStatus(pickField(info, "status"));
  const startedAt = toIsoTime(pickField(info, "started_at", "startedAt")) ?? row.started_at ?? null;
  const endedAt = toIsoTime(pickField(info, "ended_at", "endedAt")) ?? row.ended_at ?? null;

  if (phase === "failed") {
    const detail = egressErrorText(info) || "egress_failed";
    await patchRecording(env, row.id, {
      status: "failed",
      error_message: detail.slice(0, 500),
      started_at: startedAt,
      ended_at: endedAt,
    });
    return;
  }

  if (phase === "complete") {
    if (await finalizeFromInfo(env, row, info)) return;
    if (await finalizeFromBucket(env, row, info)) return;
    const endedAge = endedAt ? Date.now() - Date.parse(endedAt) : ageMs;
    if (row.status === "processing" && ageMs > 15 * 60_000) {
      await patchRecording(env, row.id, {
        status: "failed",
        error_message: "recording_file_missing",
        started_at: startedAt,
        ended_at: endedAt,
      });
    } else if (Number.isFinite(endedAge) && endedAge > 15 * 60_000) {
      await patchRecording(env, row.id, {
        status: "failed",
        error_message: "recording_file_missing",
        started_at: startedAt,
        ended_at: endedAt,
      });
    } else {
      const updates: Record<string, unknown> = {};
      if (row.status !== "processing") updates.status = "processing";
      if (startedAt && startedAt !== row.started_at) updates.started_at = startedAt;
      if (endedAt && endedAt !== row.ended_at) updates.ended_at = endedAt;
      if (Object.keys(updates).length) await patchRecording(env, row.id, updates);
    }
    return;
  }

  const nextStatus: RecordingRow["status"] | null =
    phase === "active"
      ? "recording"
      : phase === "ending"
        ? "processing"
        : phase === "starting"
          ? row.status === "starting"
            ? "starting"
            : null
          : null;

  const updates: Record<string, unknown> = {};
  if (nextStatus && nextStatus !== row.status) {
    // Geriye düşürmeyiz (recording -> starting gibi).
    if (!(row.status === "recording" && nextStatus === "starting")) {
      updates.status = nextStatus;
    }
  }
  if (startedAt && startedAt !== row.started_at) updates.started_at = startedAt;
  if (endedAt && endedAt !== row.ended_at) updates.ended_at = endedAt;
  if (Object.keys(updates).length) await patchRecording(env, row.id, updates);
}

export async function reconcileCallRecordings(env: RecordingEnv): Promise<void> {
  if (!env.RECORDINGS || !env.SUPABASE_SERVICE_ROLE_KEY) return;
  const cutoff = new Date(Date.now() - 12 * 60 * 60_000).toISOString();
  const rows = await selectRows<RecordingRow>(
    env,
    `/rest/v1/call_recordings?select=*&status=in.(starting,recording,processing)&created_at=gte.${encodeURIComponent(cutoff)}&order=updated_at.asc&limit=${RECONCILE_BATCH_LIMIT}`
  );
  for (const row of rows) {
    try {
      await reconcileRecordingRow(env, row);
    } catch (err) {
      console.warn("call_recording_reconcile_error", row.id, errorText(err));
    }
  }
}

/* ------------------------------------------------------------------ */
/* İmzalı admin bağlantısı ve dosya akışı                              */
/* ------------------------------------------------------------------ */

async function recordingLinkSignature(
  env: RecordingEnv,
  id: string,
  exp: number,
  download: boolean
): Promise<string> {
  const secret = `sigo-call-recording-link:v1:${env.LIVEKIT_API_SECRET}`;
  return hmacSignBase64Url(secret, `${id}:${exp}:${download ? "1" : "0"}`);
}

export async function handleAdminRecordingLink(
  req: Request,
  env: RecordingEnv,
  user: { id: string },
  admin: RecordingAdmin
): Promise<Response> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || !env.RECORDINGS) {
    return json({ error: "recordings_not_configured" }, 503);
  }
  const body = (await req.json().catch(() => null)) as
    | { recordingId?: string; download?: boolean }
    | null;
  const recordingId = typeof body?.recordingId === "string" ? body.recordingId.trim() : "";
  if (!UUID_RE.test(recordingId)) {
    return json({ error: "invalid_recording_id" }, 400);
  }
  const download = body?.download === true;

  let row = await fetchRecordingById(env, recordingId);
  if (!row) return json({ error: "recording_not_found" }, 404);

  if (row.status !== "ready" && row.status !== "failed") {
    try {
      await reconcileRecordingRow(env, row);
    } catch (err) {
      console.warn("call_recording_refresh_error", recordingId, errorText(err));
    }
    row = (await fetchRecordingById(env, recordingId)) ?? row;
  }

  if (row.status !== "ready" || !row.storage_key) {
    return json({ error: "recording_not_ready" }, 409);
  }

  const head = await env.RECORDINGS.head(row.storage_key);
  if (!head) return json({ error: "recording_file_missing" }, 404);

  const exp = Math.floor(Date.now() / 1000) + RECORDING_LINK_TTL_SECONDS;
  const sig = await recordingLinkSignature(env, recordingId, exp, download);
  const origin = env.WORKER_PUBLIC_URL?.trim().replace(/\/+$/, "") || new URL(req.url).origin;
  const url = `${origin}/admin/call-recordings/file/${recordingId}?exp=${exp}&sig=${encodeURIComponent(sig)}${download ? "&download=1" : ""}`;

  // Görüntüleme/indirme denetim kaydı olmadan bağlantı verilmez.
  try {
    const auditRes = await fetch(`${env.SUPABASE_URL}/rest/v1/admin_audit_log`, {
      method: "POST",
      headers: serviceHeaders(serviceKey, { prefer: "return=minimal" }),
      body: JSON.stringify({
        actor_id: admin.user_id || user.id,
        actor_role: admin.role || null,
        action: download ? "call.recording.download" : "call.recording.view",
        entity: "call_recordings",
        entity_id: recordingId,
        after_data: { call_id: row.call_id, download },
        user_agent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
      }),
    });
    if (!auditRes.ok) return json({ error: "audit_log_failed" }, 502);
  } catch {
    return json({ error: "audit_log_failed" }, 502);
  }

  const fileName = `sigo-gorusme-${String(row.call_id).slice(0, 8)}.mp4`;
  return json({
    url,
    expiresAt: new Date(exp * 1000).toISOString(),
    fileName,
  });
}

export async function handleSignedRecordingFile(
  req: Request,
  env: RecordingEnv,
  rawId: string,
  url: URL
): Promise<Response> {
  let id: string;
  try {
    id = decodeURIComponent(rawId).replace(/\/+$/, "");
  } catch {
    return json({ error: "invalid_recording_id" }, 400);
  }
  if (!UUID_RE.test(id)) return json({ error: "invalid_recording_id" }, 400);

  const exp = Number(url.searchParams.get("exp") ?? "");
  const sig = url.searchParams.get("sig") ?? "";
  const download = url.searchParams.get("download") === "1";
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(exp) || !sig) return json({ error: "invalid_signature" }, 403);
  if (exp < now) return json({ error: "link_expired" }, 403);
  if (exp > now + RECORDING_LINK_TTL_SECONDS + 120) {
    return json({ error: "invalid_signature" }, 403);
  }
  const expected = await recordingLinkSignature(env, id, exp, download);
  if (!timingSafeEqual(sig, expected)) return json({ error: "invalid_signature" }, 403);

  const bucket = env.RECORDINGS;
  if (!bucket) return json({ error: "recordings_not_configured" }, 503);

  const row = await fetchRecordingById(env, id);
  if (!row) return json({ error: "recording_not_found" }, 404);
  if (row.status !== "ready" || !row.storage_key) {
    return json({ error: "recording_not_ready" }, 409);
  }

  const key = row.storage_key;
  const fileName = `sigo-gorusme-${String(row.call_id).slice(0, 8)}.mp4`;
  const baseHeaders = new Headers();
  baseHeaders.set("content-type", "video/mp4");
  baseHeaders.set("accept-ranges", "bytes");
  baseHeaders.set("cache-control", "private, no-store");
  baseHeaders.set("x-content-type-options", "nosniff");
  baseHeaders.set(
    "content-disposition",
    `${download ? "attachment" : "inline"}; filename="${fileName}"`
  );
  baseHeaders.set("access-control-allow-origin", "*");
  baseHeaders.set(
    "access-control-expose-headers",
    "Content-Range, Content-Length, Content-Disposition, Accept-Ranges, ETag"
  );

  const meta = await bucket.head(key);
  if (!meta) return json({ error: "recording_file_missing" }, 404);
  const total = meta.size;
  baseHeaders.set("etag", meta.httpEtag);

  const rangeHeader = req.method === "HEAD" ? null : req.headers.get("range");
  const match = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;
  const wantsRange = Boolean(match && (match[1] !== "" || match[2] !== ""));

  if (wantsRange && match) {
    let offset: number;
    let length: number;
    if (match[1] === "") {
      const suffix = Number(match[2]);
      offset = Math.max(0, total - suffix);
      length = total - offset;
    } else {
      offset = Number(match[1]);
      const end = match[2] === "" ? total - 1 : Math.min(Number(match[2]), total - 1);
      if (offset >= total || offset > end) {
        baseHeaders.set("content-range", `bytes */${total}`);
        return new Response(null, { status: 416, headers: baseHeaders });
      }
      length = end - offset + 1;
    }
    const object = await bucket.get(key, { range: { offset, length } });
    if (!object) return json({ error: "recording_file_missing" }, 404);
    baseHeaders.set("content-range", `bytes ${offset}-${offset + length - 1}/${total}`);
    baseHeaders.set("content-length", String(length));
    return new Response(object.body, { status: 206, headers: baseHeaders });
  }

  baseHeaders.set("content-length", String(total));
  if (req.method === "HEAD") {
    return new Response(null, { status: 200, headers: baseHeaders });
  }
  const object = await bucket.get(key);
  if (!object) return json({ error: "recording_file_missing" }, 404);
  return new Response(object.body, { status: 200, headers: baseHeaders });
}

/* ------------------------------------------------------------------ */
/* Tanılama (yalnızca calls.recordings.manage yetkili yönetici)        */
/* ------------------------------------------------------------------ */

export async function handleRecordingDiag(req: Request, env: RecordingEnv): Promise<Response> {
  const bucket = env.RECORDINGS;
  const body = (await req.json().catch(() => null)) as
    | {
        action?: string;
        prefix?: string;
        ids?: string[];
        key?: string;
      }
    | null;
  const action = typeof body?.action === "string" ? body.action : "list";

  if (action === "list") {
    if (!bucket) return json({ error: "recordings_not_configured" }, 503);
    const prefix =
      typeof body?.prefix === "string" && body.prefix && body.prefix.startsWith(RECORDING_KEY_PREFIX)
        ? body.prefix
        : RECORDING_KEY_PREFIX;
    const listed = await bucket.list({ prefix, limit: 1000 });
    return json({
      prefix,
      truncated: listed.truncated,
      count: listed.objects.length,
      objects: listed.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded })),
    });
  }

  if (action === "egress") {
    const ids = Array.isArray(body?.ids)
      ? body.ids.filter((value): value is string => typeof value === "string").slice(0, 10)
      : [];
    const out: Record<string, unknown> = {};
    for (const id of ids) {
      const res = await egressTwirp(env, "ListEgress", { egress_id: id }, "");
      out[id] = { ok: res.ok, status: res.status, error: res.errorText, data: res.data };
    }
    return json(out);
  }

  // Mevcut nesnelerin ilk/son baytlarını gösterir: dosya gerçek MP4 mü,
  // yoksa S3 kovuk (aws-chunked) çerçevelemesiyle mi yazılmış?
  if (action === "inspect") {
    if (!bucket) return json({ error: "recordings_not_configured" }, 503);
    const raw = body as { key?: string; prefix?: string } | null;
    const keys: string[] = [];
    if (typeof raw?.key === "string" && raw.key.startsWith(RECORDING_KEY_PREFIX)) keys.push(raw.key);
    else {
      const listed = await bucket.list({ prefix: raw?.prefix || RECORDING_KEY_PREFIX, limit: 50 });
      for (const o of listed.objects) keys.push(o.key);
    }
    const hex = (bytes: Uint8Array) =>
      Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    const out: Array<Record<string, unknown>> = [];
    for (const key of keys.slice(0, 20)) {
      const meta = await bucket.head(key);
      if (!meta) continue;
      const head = await bucket.get(key, { range: { offset: 0, length: 64 } });
      const tailOffset = Math.max(0, meta.size - 64);
      const tail = await bucket.get(key, { range: { offset: tailOffset, length: 64 } });
      const headBytes = head ? new Uint8Array(await head.arrayBuffer()) : new Uint8Array();
      const tailBytes = tail ? new Uint8Array(await tail.arrayBuffer()) : new Uint8Array();
      const ascii = (b: Uint8Array) => Array.from(b).map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : ".")).join("");
      out.push({
        key,
        size: meta.size,
        headHex: hex(headBytes),
        headAscii: ascii(headBytes),
        tailAscii: ascii(tailBytes),
      });
    }
    return json({ count: out.length, objects: out });
  }

  return json({ error: "unknown_action" }, 400);
}
