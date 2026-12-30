// Yönetici hesap takası (impersonation) uçları:
//   POST /admin/impersonate/start -> hedef kullanıcı hesabı için AYRI Supabase oturumu üretir
//   POST /admin/impersonate/end   -> takas oturumunun kapanışını denetim kaydına yazar
//
// Güvenlik modeli: yetki/aktör/hedef kararı VERİTABANINDAKİ SECURITY DEFINER
// RPC'lerde (admin_impersonate_begin / admin_impersonate_end); Worker yalnızca
// service_role ile onları çağırır, denetim satırını RPC düşer ve GoTrue Admin
// API üzerinden hedef için taze oturum üretir. İstemciye hedefin e-postası
// döndürülmez.
//
// Kullanıcının kendi cihazındaki oturumu etkilenmez: projede
// sessions_single_per_user kapalıdır ve generate_link + verify her çağrıda
// yeni bir oturum ailesi (refresh token family) açar. Çıkışta istemci yalnızca
// takas oturumunu scope=local ile kapatır; global çıkış ASLA yapılmaz.

interface ImpersonateEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OUTCOME_PATTERN = /^[a-z_]{1,40}$/;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

/** RPC çağırır; PL/pgSQL raise mesajını (token) `errorToken` olarak taşır. */
async function rpc(
  env: ImpersonateEnv,
  fn: string,
  args: Record<string, unknown>
): Promise<{ ok: true; data: any } | { ok: false; status: number; errorToken: string }> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { ok: false, status: 503, errorToken: "service_key_missing" };
  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(args),
    });
  } catch {
    return { ok: false, status: 502, errorToken: "database_unreachable" };
  }
  const text = await res.text().catch(() => "");
  if (!res.ok) {
    let token = "rpc_failed";
    try {
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      token = (parsed.message || parsed.error || token).trim().slice(0, 120);
    } catch {
      // gövde JSON değilse token varsayılır
    }
    const status =
      token === "forbidden" || token === "target_is_admin" || res.status === 403 || res.status === 401
        ? 403
        : token === "target_not_found" ? 404
        : /rate_limited/.test(token) ? 429
        : 400;
    return { ok: false, status, errorToken: token };
  }
  try {
    return { ok: true, data: text ? JSON.parse(text) : null };
  } catch {
    return { ok: false, status: 502, errorToken: "rpc_bad_response" };
  }
}

function requestUserAgent(req: Request): string | null {
  const raw = req.headers.get("user-agent");
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, 400) : null;
}

/** Başlatma sonrası oturum üretilemezse denetim kaydını kapatır (en iyi çaba). */
async function closeOrphanStart(
  env: ImpersonateEnv,
  actorId: string,
  targetId: string,
  outcome: string,
  ip: string | null,
  userAgent: string | null
): Promise<void> {
  await rpc(env, "admin_impersonate_end", {
    p_actor_id: actorId,
    p_target_user_id: targetId,
    p_outcome: outcome,
    p_ip: ip,
    p_user_agent: userAgent,
  }).catch(() => null);
}

export async function handleAdminImpersonateStart(
  req: Request,
  env: ImpersonateEnv,
  actorId: string,
  ip: string | null
): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { user_id?: unknown } | null;
  const targetId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
  if (!UUID_PATTERN.test(targetId)) return json({ error: "invalid_user_id" }, 400);

  const userAgent = requestUserAgent(req);
  const started = await rpc(env, "admin_impersonate_begin", {
    p_actor_id: actorId,
    p_target_user_id: targetId,
    p_ip: ip,
    p_user_agent: userAgent,
  });
  if (!started.ok) return json({ error: started.errorToken }, started.status);

  const targetUserId = String(started.data?.target_user_id ?? "");
  const targetEmail = typeof started.data?.target_email === "string" ? started.data.target_email : "";
  const targetUsername =
    typeof started.data?.target_username === "string" ? started.data.target_username : null;
  if (targetUserId !== targetId || !targetEmail) {
    await closeOrphanStart(env, actorId, targetId, "payload_invalid", ip, userAgent);
    return json({ error: "impersonate_payload_invalid" }, 502);
  }

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    await closeOrphanStart(env, actorId, targetId, "service_key_missing", ip, userAgent);
    return json({ error: "service_key_missing" }, 503);
  }

  const linkRes = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "magiclink", email: targetEmail }),
  }).catch(() => null);
  const link = (await linkRes?.json().catch(() => null)) as { hashed_token?: string } | null;
  const hashed = link?.hashed_token ?? null;
  if (!linkRes?.ok || !hashed) {
    await closeOrphanStart(env, actorId, targetId, "link_failed", ip, userAgent);
    return json({ error: "impersonate_session_unavailable" }, 503);
  }

  const verifyRes = await fetch(`${env.SUPABASE_URL}/auth/v1/verify`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "magiclink", token_hash: hashed }),
  }).catch(() => null);
  const session = (await verifyRes?.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    user?: { id?: string };
  } | null;
  if (!verifyRes?.ok || !session?.access_token || !session.refresh_token) {
    await closeOrphanStart(env, actorId, targetId, "verify_failed", ip, userAgent);
    return json({ error: "impersonate_session_unavailable" }, 503);
  }
  if (session.user?.id !== targetId) {
    await closeOrphanStart(env, actorId, targetId, "identity_mismatch", ip, userAgent);
    return json({ error: "impersonate_identity_mismatch" }, 502);
  }

  return json({
    session: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      user_id: targetId,
    },
    target: { user_id: targetId, username: targetUsername },
  });
}

export async function handleAdminImpersonateEnd(
  req: Request,
  env: ImpersonateEnv,
  actorId: string,
  ip: string | null
): Promise<Response> {
  const body = (await req.json().catch(() => null)) as
    | { target_user_id?: unknown; outcome?: unknown }
    | null;
  const targetId = typeof body?.target_user_id === "string" ? body.target_user_id.trim() : "";
  if (!UUID_PATTERN.test(targetId)) return json({ error: "invalid_user_id" }, 400);

  const rawOutcome = typeof body?.outcome === "string" ? body.outcome.trim() : "";
  const outcome = OUTCOME_PATTERN.test(rawOutcome) ? rawOutcome : "completed";

  const ended = await rpc(env, "admin_impersonate_end", {
    p_actor_id: actorId,
    p_target_user_id: targetId,
    p_outcome: outcome,
    p_ip: ip,
    p_user_agent: requestUserAgent(req),
  });
  if (!ended.ok) return json({ error: ended.errorToken }, ended.status);
  return json({ ok: true });
}
