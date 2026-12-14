// Ajans bakım işleri: bekleyen komisyonların otomatik serbest bırakılması ve
// üretici performans özetlerinin tazelenmesi. Cron her 2 dakikada çalışır;
// bu fonksiyon service_role ile RPC çağırır ve hataları diğer işleri
// etkilemeden loglar.

interface AgencyEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

async function rpc(env: AgencyEnv, fn: string, body: unknown): Promise<unknown> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("service_role_not_configured");
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) {
    throw new Error(`${fn}_failed:${res.status}:${(await res.text()).slice(0, 300)}`);
  }
  return res.json().catch(() => null);
}

export async function runAgencyMaintenance(env: AgencyEnv): Promise<void> {
  const results = await Promise.allSettled([
    rpc(env, "agency_release_matured_commissions", { p_limit: 500 }),
    rpc(env, "agency_refresh_creator_performance", { p_days: 30, p_agency_id: null }),
  ]);
  for (const [index, result] of results.entries()) {
    if (result.status === "rejected") {
      console.error("agency_job_failed", index, String(result.reason));
    } else {
      console.log("agency_job", index, JSON.stringify(result.value));
    }
  }
}
