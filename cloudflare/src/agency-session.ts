// Ajans kimliği profil geçişi (Faz 2, §4). Üç uç:
//   POST /agency/session/request  -> 6 haneli kod üretir + transactional e-posta kuyruğa alır
//   POST /agency/session/verify   -> kodu doğrular, ajansın oturumunu (şifresiz) döner
//   POST /agency/session/revoke   -> geçiş kaydını kapatır (audit)
//
// Güvenlik modeli: yetki/üyelik/hız kararları VERİTABANINDAKİ SECURITY DEFINER
// RPC'lerde (agency_identity_*); Worker yalnızca service_role ile onları çağırır ve
// GoTrue Admin API üzerinden oturum üretir. İstemciye asla kodun kendisi dönmez.
//
// Not: `verify` ucu GoTrue'un generate_link + token_hash akışını kullanır. Bu akışın
// bizim Supabase sürümümüzde kesin davranışı CANARY ile doğrulanmadı (üretim auth
// yazması olduğu için kullanıcı onayı bekleniyor). Canary dönene kadar hata
// `switch_session_unavailable` döner ve istemci §4 B planına (ajans parolası) düşer.

interface AgencySessionEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface SwitchRow {
  target_email: string | null;
  from_user_id: string | null;
  to_user_id: string | null;
  status: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  env: AgencySessionEnv,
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
      res.status === 403 || res.status === 401 ? 403
        : /rate_limited/.test(token) ? 429
        : /not_found|unavailable|not_provisioned/.test(token) ? 409
        : 400;
    return { ok: false, status, errorToken: token };
  }
  try {
    return { ok: true, data: text ? JSON.parse(text) : null };
  } catch {
    return { ok: false, status: 502, errorToken: "rpc_bad_response" };
  }
}

async function selectOne<T>(env: AgencySessionEnv, table: string, query: string): Promise<T | null> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${query}`, {
      headers: { apikey: key, authorization: `Bearer ${key}`, accept: "application/json" },
    });
    if (!res.ok) return null;
    const rows = (await res.json().catch(() => null)) as T[] | null;
    return rows?.[0] ?? null;
  } catch {
    return null;
  }
}

/** Kod e-postası: mevcut user_email_outbox + send-user-email hattı yeniden kullanılır. */
async function queueCodeEmail(
  env: AgencySessionEnv,
  args: {
    personId: string;
    recipient: string;
    recipientName: string | null;
    agencyName: string;
    code: string;
    lang: string;
  }
): Promise<boolean> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  const tr = args.lang.toLowerCase().startsWith("tr");
  const subject = tr
    ? `Sigo ajans erişim kodu: ${args.code}`
    : `Your Sigo agency access code: ${args.code}`;
  const bodyText = tr
    ? [
        `${args.agencyName} ajansına geçiş için doğrulama kodunuz:`,
        "",
        `    ${args.code}`,
        "",
        "Kod 3 dakika içinde sona erer ve tek kullanımlıktır.",
        "Bu isteği siz yapmadıysanız hiçbir şey yapmanıza gerek yok, kodu kimse kullanamaz.",
        "",
        "Sigo",
      ].join("\n")
    : [
        `Use this code to switch to the ${args.agencyName} agency profile:`,
        "",
        `    ${args.code}`,
        "",
        "The code expires in 3 minutes and can be used once.",
        "If you did not request this, no action is needed: nobody else can use it.",
        "",
        "Sigo",
      ].join("\n");

  const ins = await fetch(`${env.SUPABASE_URL}/rest/v1/user_email_outbox`, {
    method: "POST",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      prefer: "return=minimal",
    },
    body: JSON.stringify({
      user_id: args.personId,
      recipient_email: args.recipient,
      recipient_name: args.recipientName,
      subject,
      body_text: bodyText,
      body_html: null,
      kind: "agency_switch_code",
    }),
  });
  if (!ins.ok) return false;

  // Bekleyen kuyruğu hemen boşalt (pg_cron 1 dakikalık yedek). Best-effort:
  // başarısızsa kod yine de bir sonraki cron tetiğinde gider.
  await fetch(`${env.SUPABASE_URL}/functions/v1/send-user-email`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ action: "flush" }),
  }).catch(() => undefined);
  return true;
}

export async function handleAgencySwitchRequest(
  req: Request,
  env: AgencySessionEnv,
  personId: string,
  ip: string | null
): Promise<Response> {
  let body: { agency_id?: unknown; lang?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const agencyId = String(body.agency_id ?? "");
  if (!UUID.test(agencyId)) return json({ error: "invalid_agency_id" }, 400);
  const lang = String(body.lang ?? "").slice(0, 5) || "en";

  const issued = await rpc(env, "agency_identity_issue_switch", {
    p_agency_id: agencyId,
    p_from_user_id: personId,
    p_ip: ip,
    p_user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
  });
  if (!issued.ok) return json({ error: issued.errorToken }, issued.status);

  const data = issued.data as {
    switch_id?: string;
    code?: string;
    target_email_masked?: string;
    expires_at?: string;
  } | null;
  const switchId = String(data?.switch_id ?? "");
  const code = String(data?.code ?? "");
  if (!UUID.test(switchId) || !/^[0-9]{6}$/.test(code)) {
    return json({ error: "switch_issue_failed" }, 502);
  }

  // Gerçek hedef adres ve ajans adı service_role ile okunur (RPC yalnız maskeler).
  const row = await selectOne<SwitchRow>(
    env,
    "agency_context_switches",
    `select=target_email,from_user_id,to_user_id,status&id=eq.${encodeURIComponent(switchId)}&limit=1`
  );
  const recipient = row?.target_email ?? null;
  if (!recipient) return json({ error: "switch_target_missing" }, 502);

  const agency = await selectOne<{ name: string | null; slug: string | null }>(
    env,
    "agencies",
    `select=name,slug&id=eq.${encodeURIComponent(agencyId)}&limit=1`
  );
  const person = await selectOne<{ first_name: string | null; email: string | null }>(
    env,
    "profiles",
    `select=first_name,email&id=eq.${encodeURIComponent(personId)}&limit=1`
  );

  const sent = await queueCodeEmail(env, {
    personId,
    recipient,
    recipientName: person?.first_name ?? null,
    agencyName: agency?.name ?? agency?.slug ?? "agency",
    code,
    lang,
  });
  if (!sent) return json({ error: "switch_email_queuing_failed" }, 502);

  return json({
    switch_id: switchId,
    expires_at: data?.expires_at ?? null,
    target_email: data?.target_email_masked ?? null,
  });
}

export async function handleAgencySwitchVerify(
  req: Request,
  env: AgencySessionEnv,
  personId: string
): Promise<Response> {
  let body: { switch_id?: unknown; code?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const switchId = String(body.switch_id ?? "");
  const code = String(body.code ?? "").replace(/\D/g, "");
  if (!UUID.test(switchId)) return json({ error: "invalid_switch_id" }, 400);
  if (!/^[0-9]{6}$/.test(code)) return json({ error: "switch_code_invalid" }, 400);

  const consumed = await rpc(env, "agency_identity_consume_switch", {
    p_switch_id: switchId,
    p_code: code,
  });
  if (!consumed.ok) return json({ error: consumed.errorToken }, consumed.status);

  const data = consumed.data as {
    error?: string;
    agency_user_id?: string;
    agency_email?: string;
    from_user_id?: string;
    attempts?: number;
  } | null;

  // Sayaç yazan reddedilmeler HTTP 200 + {"error": token} olarak döner (§4.1).
  if (data?.error) {
    const status = data.error === "switch_rate_limited" || data.error === "switch_attempts_exceeded" ? 429 : 400;
    return json({ error: data.error, attempts: data.attempts ?? null }, status);
  }
  const agencyUserId = String(data?.agency_user_id ?? "");
  const agencyEmail = String(data?.agency_email ?? "");
  if (!UUID.test(agencyUserId) || !agencyEmail) return json({ error: "switch_payload_invalid" }, 502);
  // Kodu isteyen kişiyle doğrulayan kişi aynı olmalı (RPC from_user_id'yi döner).
  if (data?.from_user_id && data.from_user_id !== personId) {
    return json({ error: "switch_requester_mismatch" }, 403);
  }

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return json({ error: "service_key_missing" }, 503);

  const linkRes = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "magiclink", email: agencyEmail }),
  }).catch(() => null);
  const link = (await linkRes?.json().catch(() => null)) as { hashed_token?: string } | null;
  const hashed = link?.hashed_token ?? null;
  if (!linkRes?.ok || !hashed) {
    return json({ error: "switch_session_unavailable" }, 503);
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
    return json({ error: "switch_session_unavailable" }, 503);
  }
  if (session.user?.id && session.user.id !== agencyUserId) {
    return json({ error: "switch_session_identity_mismatch" }, 502);
  }

  return json({
    session: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      user_id: session.user?.id ?? agencyUserId,
    },
    agency: { user_id: agencyUserId },
  });
}

export async function handleAgencySwitchRevoke(
  req: Request,
  env: AgencySessionEnv,
  personId: string
): Promise<Response> {
  let body: { switch_id?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const switchId = String(body.switch_id ?? "");
  if (!UUID.test(switchId)) return json({ error: "invalid_switch_id" }, 400);
  const revoked = await rpc(env, "agency_identity_revoke_switch", {
    p_switch_id: switchId,
    p_from_user_id: personId,
  });
  if (!revoked.ok) return json({ error: revoked.errorToken }, revoked.status);
  return json({ ok: true });
}
