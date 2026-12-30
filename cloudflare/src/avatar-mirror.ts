/**
 * OAuth avatar aynası.
 *
 * Google ile giriş yapan hesaplarda sağlayıcının verdiği profil fotoğrafı
 * `auth.users.raw_user_meta_data.picture` içinde durur, `profiles.avatar_url`
 * boş kalırdı; keşfet/akış bu yüzden kabuk profil gösteriyordu. Bu modül
 * fotoğrafı kendi R2 kovamıza indirir ve `avatar_url` + `avatar_key`'i doldurur.
 *
 * Neden Worker içinde: buluttan (Cloudflare REST) toplu R2 yazımı 401/429 ile
 * sınırlanıyor; Worker ise R2 binding'i üzerinden yazıyor. Aynı kod hem geçmiş
 * hesapları (iç uç nokta) hem yeni kayıtları (cron) besler.
 *
 * Kurallar:
 *  - Yalnızca avatarı boş (NULL veya '') olan satırlara yazar, mevcut avatarı
 *    asla ezmez.
 *  - Kullanıcı opt-out: `user_metadata.avatar_mirror_optout = true`.
 *  - Anahtar düzeni uygulama ile aynı: avatars/<uid>/<yyyymmdd>-<8hex>-avatar.<ext>
 *    (bkz. index.ts buildKey), böylece hesap silme akışı ön eki bulup temizler.
 *  - Apple girişinde fotoğraf yoktur; o hesaplar aday listesinde hiç belirmez.
 */

interface MirrorEnv {
  BUCKET?: R2Bucket;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

type PictureSource = { user_id: string; picture: string };

export interface MirrorResult {
  ok: boolean;
  users?: number;
  candidates?: number;
  tried?: number;
  mirrored?: string[];
  skipped?: number;
  failed?: { user_id: string; error: string }[];
  error?: string;
}

const PICTURE_HOSTS = /^(https:\/\/)?(lh[0-9]\.googleusercontent\.com|googleusercontent\.com|platform-lookaside\.fbsbx\.com|secure\.gravatar\.com|avatars\.(noreply\.)?githubusercontent\.com|cdn\.discordapp\.com)\//i;
const MAX_BYTES = 3_000_000;
/**
 * Google'un harf/siluet placeholder'ları 512px'de 2–12 KB, gerçek fotoğraflar
 * 40 KB+ (40 örneklik canlı ölçüm). Uygulama avatar yokken kendi baş harf
 * kutusunu çizdiği için placeholder'ı kopyalamanın değeri yok — eşik altında
 * kalanlar atlanır ve 14 gün sonra yeniden denenir.
 */
const MIN_REAL_BYTES = 20_000;
const SKIP_KEY = "_system/avatar-mirror-skip.json";
const SKIP_RETRY_MS = 14 * 24 * 60 * 60 * 1000;
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function baseUrl(env: MirrorEnv): string | null {
  return env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY ? env.SUPABASE_URL : null;
}

async function restJson(env: MirrorEnv, path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY ?? "",
      authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`,
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text().catch(() => "");
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** Resmin kendi sitemizden servis edileceği herkese açık URL (bkz. /media/*). */
function mediaUrl(key: string): string {
  return `https://tire.litxtech.com/media/${key.split("/").map(encodeURIComponent).join("/")}`;
}

function dayStamp(): string {
  const now = new Date();
  return (
    now.getUTCFullYear().toString() +
    String(now.getUTCMonth() + 1).padStart(2, "0") +
    String(now.getUTCDate()).padStart(2, "0")
  );
}

/** Google boyut sonekini (~s96-c) büyütür; diğer kaynaklarda URL olduğu gibi kalır. */
function sizeVariants(picture: string): string[] {
  const out: string[] = [];
  if (/googleusercontent\.com/i.test(picture)) {
    const base = picture.replace(/=[sq]\d+(-c)?$/, "");
    out.push(`${base}=s512-c`, picture, `${base}=s256-c`);
  }
  if (/[?&]sz=\d+/i.test(picture)) out.push(picture.replace(/([?&]sz=)\d+/i, "$1512"));
  out.push(picture);
  return [...new Set(out.filter(Boolean))];
}

async function download(picture: string): Promise<{ bytes: ArrayBuffer; type: string } | { error: string }> {
  let last = "in-dirilemedi";
  for (const url of sizeVariants(picture)) {
    try {
      const res = await fetch(url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0" } });
      if (!res.ok) {
        last = `http_${res.status}`;
        continue;
      }
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_TYPES[type]) {
        last = `tip_${type || "yok"}`;
        continue;
      }
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength < MIN_REAL_BYTES) {
        last = "placeholder";
        continue;
      }
      if (bytes.byteLength > MAX_BYTES) {
        last = "cok_buyuk";
        continue;
      }
      return { bytes, type };
    } catch (error) {
      last = `ag_${String((error as Error)?.message ?? error).slice(0, 40)}`;
    }
  }
  return { error: last };
}

/** Fotoğrafı metadata'sında taşıyan tüm kullanıcılar (opt-out'lar hariç). */
async function pictureSources(env: MirrorEnv): Promise<PictureSource[] | { error: string }> {
  const out: PictureSource[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const res = await fetch(
      `${env.SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=500`,
      {
        headers: {
          apikey: env.SUPABASE_SERVICE_ROLE_KEY ?? "",
          authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`,
        },
      }
    );
    if (!res.ok) return { error: `admin_users_${res.status}` };
    const body = (await res.json().catch(() => null)) as { users?: any[] } | null;
    const users = Array.isArray(body?.users) ? body.users : [];
    for (const user of users) {
      const meta = user?.user_metadata ?? {};
      if (meta.avatar_mirror_optout === true) continue;
      const picture = String(meta.picture ?? meta.avatar_url ?? "").trim();
      if (picture.startsWith("http") && PICTURE_HOSTS.test(picture) && user?.id) {
        out.push({ user_id: String(user.id), picture });
      }
    }
    if (users.length < 500) break;
  }
  return out;
}

async function avatarlessIds(env: MirrorEnv, ids: string[]): Promise<Set<string>> {
  const empty = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const path =
      `profiles?select=id,avatar_url&or=(avatar_url.is.null,avatar_url.eq.)` +
      `&id=in.(${chunk.map((id) => `"${id}"`).join(",")})&limit=200`;
    const res = await restJson(env, path);
    if (res.status >= 400) continue;
    for (const row of Array.isArray(res.body) ? res.body : []) {
      if (row?.id) empty.add(String(row.id));
    }
  }
  return empty;
}

/** Placeholder bulunan kullanıcılar: R2'de küçük bir kayıt defteri (herkese açık
 *  /media yolundan servis edilmez, bkz. isPrivateMediaKey dışı ama _system bloğu). */
async function loadSkipLedger(env: MirrorEnv): Promise<Record<string, number>> {
  try {
    const obj = await env.BUCKET!.get(SKIP_KEY);
    if (!obj) return {};
    const parsed = JSON.parse(await obj.text()) as Record<string, number>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function saveSkipLedger(env: MirrorEnv, ledger: Record<string, number>): Promise<void> {
  const now = Date.now();
  const fresh: Record<string, number> = {};
  for (const [uid, at] of Object.entries(ledger)) {
    if (typeof at === "number" && now - at < SKIP_RETRY_MS * 2) fresh[uid] = at;
  }
  await env.BUCKET!.put(SKIP_KEY, JSON.stringify(fresh), {
    httpMetadata: { contentType: "application/json", cacheControl: "private, no-store" },
  });
}

async function mirrorOne(
  env: MirrorEnv,
  source: PictureSource
): Promise<{ status: "mirrored"; key: string } | { status: "placeholder" } | { status: "failed"; error: string }> {
  const got = await download(source.picture);
  if ("error" in got) {
    return got.error === "placeholder"
      ? { status: "placeholder" }
      : { status: "failed", error: got.error };
  }
  const hash = crypto.randomUUID().slice(0, 8);
  const key = `avatars/${source.user_id}/${dayStamp()}-${hash}-avatar.${ALLOWED_TYPES[got.type]}`;
  const put = await env.BUCKET!.put(key, got.bytes, {
    httpMetadata: { contentType: got.type, cacheControl: "public, max-age=31536000, immutable" },
  });
  if (!put) return { status: "failed", error: "r2_put" };
  // Yarış penceresi: kullanıcı bu sırada kendi avatarını yüklediyse yazmayız.
  const patch = await restJson(
    env,
    `profiles?id=eq.${encodeURIComponent(source.user_id)}&or=(avatar_url.is.null,avatar_url.eq.)`,
    { method: "PATCH", body: JSON.stringify({ avatar_url: mediaUrl(key), avatar_key: key }) }
  );
  return patch.status < 400 ? { status: "mirrored", key } : { status: "failed", error: `patch_${patch.status}` };
}

export async function mirrorMissingAvatars(
  env: MirrorEnv,
  opts: { limit?: number } = {}
): Promise<MirrorResult> {
  if (!baseUrl(env) || !env.BUCKET) return { ok: false, error: "mirror_unconfigured" };
  // Ücretsiz planda istek başına 50 alt istek hakkı var: bir kullanıcı 3 indirme + 1
  // PATCH harcıyor, bu yüzden parti küçük tutulur (bkz. "Too many subrequests").
  const limit = Math.max(1, Math.min(Number(opts.limit ?? 8) || 8, 12));

  const sources = await pictureSources(env);
  if (!Array.isArray(sources)) return { ok: false, error: sources.error };

  const empty = await avatarlessIds(env, sources.map((s) => s.user_id));
  const ledger = await loadSkipLedger(env);
  const now = Date.now();
  const queue = sources.filter(
    (s) => empty.has(s.user_id) && !(typeof ledger[s.user_id] === "number" && now - ledger[s.user_id] < SKIP_RETRY_MS)
  );
  const batch = queue.slice(0, limit);

  const mirrored: string[] = [];
  const failed: { user_id: string; error: string }[] = [];
  let skipped = 0;
  for (const source of batch) {
    try {
      const result = await mirrorOne(env, source);
      if (result.status === "mirrored") mirrored.push(result.key);
      else if (result.status === "placeholder") {
        skipped += 1;
        ledger[source.user_id] = now;
      } else failed.push({ user_id: source.user_id, error: result.error });
    } catch (error) {
      failed.push({ user_id: source.user_id, error: String((error as Error)?.message ?? error).slice(0, 120) });
    }
  }
  if (skipped) await saveSkipLedger(env, ledger);

  return {
    ok: true,
    users: sources.length,
    candidates: queue.length,
    tried: batch.length,
    mirrored,
    skipped,
    failed: failed.slice(0, 10),
  };
}
