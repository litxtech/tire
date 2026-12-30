/**
 * Otomatik sohbet odası eşleştirmesi (DeepSeek destekli).
 *
 * Zamanlanmış görev `auto_match_start_run` RPC'sinden en aktif uygun kadın ve
 * erkek aday havuzunu alır. DeepSeek yapılandırılmışsa en uygun çiftleri,
 * kısa gerekçeyi ve iki dilli açılış mesajını modelden ister; model yoksa
 * ya da geçerli çift üretemezse yerel uyumluluk puanıyla yedek çiftler
 * seçilir. Her çift `auto_match_commit_pair` ile DM odasına, sistem
 * mesajına ve iki taraflı bildirime dönüştürülür.
 *
 * Model yalnızca öneri üretir; uygunluk, engel, sohbet tekrarı ve günlük
 * limit kontrollerinin son sözü veritabanındaki RPC'dedir.
 */

interface AutoMatchEnv {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export interface AutoMatchAiConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  source: "panel" | "server";
}

type AutoMatchAiMessage = { role: "system" | "user" | "assistant"; content: string };

export interface AutoMatchAi {
  resolveConfig: () => Promise<AutoMatchAiConfig | null>;
  callJson: (
    config: AutoMatchAiConfig,
    messages: AutoMatchAiMessage[],
    options?: { maxTokens?: number; temperature?: number; signalMs?: number }
  ) => Promise<string>;
  parseObject: (raw: string) => Record<string, unknown> | null;
}

interface CandidateStats {
  messages_30d?: number;
  calls_30d?: number;
  posts_30d?: number;
  stories_30d?: number;
  lives_30d?: number;
  active_days_14d?: number;
}

interface Candidate {
  id: string;
  username: string;
  first_name: string | null;
  bio: string;
  country_code: string | null;
  language: string | null;
  age: number | null;
  identity_verified: boolean;
  activity_score: number;
  is_online: boolean;
  last_seen_bucket: string | null;
  stats: CandidateStats;
}

interface PlannedPair {
  manId: string;
  womanId: string;
  score: number;
  reason: string | null;
  openingTr: string | null;
  openingEn: string | null;
  source: "ai" | "fallback";
}

interface StartRunResult {
  ok?: boolean;
  reason?: string;
  settings?: {
    pairs_per_run?: number;
    pool_size?: number;
    active_window_hours?: number;
    user_cooldown_hours?: number;
    pair_cooldown_days?: number;
    max_rooms_per_day?: number;
    interval_minutes?: number;
  };
  rooms_24h?: number;
  men?: unknown;
  women?: unknown;
  skip_pairs?: unknown;
  next_at?: string;
}

interface SkipPairIndex {
  keys: Set<string>;
  entries: Array<{ man_id: string; woman_id: string }>;
}

function pairKey(manId: string, womanId: string): string {
  return `${manId}:${womanId}`;
}

/**
 * Havuz içindeki mevcut sohbetli/engelli çiftler. Model bunları bilmediği
 * için hem prompt'a eklenir hem de gelen önerilerde ve yedek eşleştirmede
 * atlanır; böylece boşuna "existing_conversation" reddi yaşanmaz.
 */
function parseSkipPairs(value: unknown): SkipPairIndex {
  const keys = new Set<string>();
  const entries: Array<{ man_id: string; woman_id: string }> = [];
  if (!Array.isArray(value)) return { keys, entries };
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    const manId = typeof row.man_id === "string" ? row.man_id.trim() : "";
    const womanId = typeof row.woman_id === "string" ? row.woman_id.trim() : "";
    const key = pairKey(manId, womanId);
    if (!manId || !womanId || keys.has(key)) continue;
    keys.add(key);
    entries.push({ man_id: manId, woman_id: womanId });
  }
  return { keys, entries };
}

const AI_MAX_TOKENS = 900;
const AI_TEMPERATURE = 0.4;
const AI_SIGNAL_MS = 45_000;
/** Prompt'u sınırlı tutmak için AI'ya gönderilecek en fazla aday (her cinsiyet). */
const AI_PROMPT_POOL_CAP = 30;
const OPENING_MIN_LEN = 12;
const OPENING_MAX_LEN = 320;
const DEFAULT_FALLBACK_REASON = "Aktivite ve uyum skoruna göre otomatik eşleşme";

async function rpc(
  env: AutoMatchEnv,
  fn: string,
  args: Record<string, unknown>
): Promise<unknown> {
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

function toFiniteNumber(value: unknown, fallback = 0): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function parseCandidates(value: unknown): Candidate[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const list: Candidate[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const statsRow =
      row.stats && typeof row.stats === "object" && !Array.isArray(row.stats)
        ? (row.stats as Record<string, unknown>)
        : {};
    const rawAge = row.age === null || row.age === undefined ? null : toFiniteNumber(row.age, NaN);
    list.push({
      id,
      username: typeof row.username === "string" ? row.username : "",
      first_name: typeof row.first_name === "string" ? row.first_name : null,
      bio: cleanText(row.bio, 280),
      country_code: typeof row.country_code === "string" ? row.country_code : null,
      language: typeof row.language === "string" ? row.language : null,
      age: rawAge !== null && Number.isFinite(rawAge) ? rawAge : null,
      identity_verified: row.identity_verified === true,
      activity_score: toFiniteNumber(row.activity_score, 0),
      is_online: row.is_online === true,
      last_seen_bucket: typeof row.last_seen_bucket === "string" ? row.last_seen_bucket : null,
      stats: {
        messages_30d: toFiniteNumber(statsRow.messages_30d, 0),
        calls_30d: toFiniteNumber(statsRow.calls_30d, 0),
        posts_30d: toFiniteNumber(statsRow.posts_30d, 0),
        stories_30d: toFiniteNumber(statsRow.stories_30d, 0),
        lives_30d: toFiniteNumber(statsRow.lives_30d, 0),
        active_days_14d: toFiniteNumber(statsRow.active_days_14d, 0),
      },
    });
  }
  return list;
}

function candidateForPrompt(candidate: Candidate): Record<string, unknown> {
  return {
    id: candidate.id,
    username: candidate.username,
    first_name: candidate.first_name,
    bio: candidate.bio,
    country_code: candidate.country_code,
    language: candidate.language,
    age: candidate.age,
    identity_verified: candidate.identity_verified,
    activity_score: candidate.activity_score,
    is_online: candidate.is_online,
    last_seen_bucket: candidate.last_seen_bucket,
    stats: candidate.stats,
  };
}

function buildAiMessages(
  men: Candidate[],
  women: Candidate[],
  maxPairs: number,
  skipPairs: SkipPairIndex
): AutoMatchAiMessage[] {
  const system = [
    "Sen Sigo adlı sohbet uygulamasının eşleştirme asistanısın.",
    "Görevin: verilen erkek ve kadın adaylar arasından birbirine en uygun çiftleri seçmek.",
    "Kurallar:",
    "- Her çift tam olarak 1 erkek + 1 kadındır; aynı aday yalnızca bir çiftte kullanılabilir.",
    "- 'skip_pairs' listesindeki çiftler zaten sohbet ediyor ya da engelli; bu çiftleri ASLA önerme.",
    `- En fazla ${maxPairs} çift üret. Yeterli uygun eşleşme yoksa daha az çift döndür.`,
    "- Yüksek aktivite puanı, güncel/çevrimiçi olma, ortak dil ve ülke, benzer yaş aralığı ve uyumlu biyolar önceliklidir.",
    "- 10 yıldan büyük yaş farkından kaçın (alternatif yoksa düşük puanla ver).",
    "- 'reason' alanına seçimin kısa Türkçe gerekçesini yaz (en fazla 160 karakter).",
    "- 'opening_tr': yeni açılan sohbet odasına sistemin bırakacağı açılış mesajı; Türkçe, sıcak ve saygılı, 1-2 cümle, en fazla 220 karakter. Mutlaka 'en uygun çiftsiniz' ve 'tanışın, birbirinizle görüşün' anlamını taşısın.",
    "- 'opening_en': aynı mesajın İngilizce karşılığı, en fazla 220 karakter.",
    "- Açılış mesajlarında müstehcen içerik, para/hediye vaadi, baskı veya kişisel veri ifşası olmasın; iki kişinin adı geçmeden genel hitap kullan.",
    "- Cinsiyet, din, etnik köken, sağlık veya engel durumuna dair ayrımcı veya aşağılayıcı ifade kullanma.",
    "Yalnızca geçerli JSON döndür, açıklama ekleme:",
    '{"pairs":[{"man_id":"uuid","woman_id":"uuid","score":0-100,"reason":"...","opening_tr":"...","opening_en":"..."}]}',
  ].join("\n");

  const user = JSON.stringify({
    max_pairs: maxPairs,
    men: men.slice(0, AI_PROMPT_POOL_CAP).map(candidateForPrompt),
    women: women.slice(0, AI_PROMPT_POOL_CAP).map(candidateForPrompt),
    skip_pairs: skipPairs.entries,
  });

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function normalizeOpening(value: unknown): string | null {
  const text = cleanText(value, OPENING_MAX_LEN + 80);
  if (text.length < OPENING_MIN_LEN || text.length > OPENING_MAX_LEN) return null;
  return text;
}

function parseAiPairs(
  parsed: Record<string, unknown> | null,
  men: Candidate[],
  women: Candidate[],
  maxPairs: number,
  skipPairs: SkipPairIndex
): PlannedPair[] {
  if (!parsed || !Array.isArray(parsed.pairs)) return [];
  const menIds = new Set(men.map((item) => item.id));
  const womenIds = new Set(women.map((item) => item.id));
  const usedMen = new Set<string>();
  const usedWomen = new Set<string>();
  const out: PlannedPair[] = [];

  for (const raw of parsed.pairs) {
    if (out.length >= maxPairs) break;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    const manId = typeof row.man_id === "string" ? row.man_id.trim() : "";
    const womanId = typeof row.woman_id === "string" ? row.woman_id.trim() : "";
    if (!menIds.has(manId) || !womenIds.has(womanId)) continue;
    if (skipPairs.keys.has(pairKey(manId, womanId))) continue;
    if (usedMen.has(manId) || usedWomen.has(womanId)) continue;
    usedMen.add(manId);
    usedWomen.add(womanId);

    const scoreRaw = toFiniteNumber(row.score, 60);
    const score = Math.round(Math.min(100, Math.max(0, scoreRaw)) * 100) / 100;
    const reason = cleanText(row.reason, 240) || null;
    out.push({
      manId,
      womanId,
      score,
      reason,
      openingTr: normalizeOpening(row.opening_tr),
      openingEn: normalizeOpening(row.opening_en),
      source: "ai",
    });
  }
  return out;
}

function normalizeLanguage(value: string | null): string {
  return (value ?? "").trim().toLowerCase().split(/[-_]/)[0] ?? "";
}

/** Model yoksa/başarısızsa kullanılan deterministik uyumluluk puanı. */
function compatibilityScore(man: Candidate, woman: Candidate): number {
  let score = 40;

  if (man.age !== null && woman.age !== null) {
    const gap = Math.abs(man.age - woman.age);
    if (gap <= 3) score += 15;
    else if (gap <= 6) score += 10;
    else if (gap <= 10) score += 4;
    else if (gap > 15) score -= 10;
  }

  const manLang = normalizeLanguage(man.language);
  const womanLang = normalizeLanguage(woman.language);
  if (manLang && womanLang && manLang === womanLang) score += 12;

  const manCountry = (man.country_code ?? "").trim().toUpperCase();
  const womanCountry = (woman.country_code ?? "").trim().toUpperCase();
  if (manCountry && womanCountry && manCountry === womanCountry) score += 10;

  score += Math.max(0, 20 - Math.min(20, Math.abs(man.activity_score - woman.activity_score) / 10));

  if (man.is_online && woman.is_online) score += 8;
  if (man.last_seen_bucket && man.last_seen_bucket === woman.last_seen_bucket) score += 4;
  if (man.identity_verified && woman.identity_verified) score += 2;

  return Math.round(Math.min(100, Math.max(0, score)) * 100) / 100;
}

function buildFallbackPairs(
  men: Candidate[],
  women: Candidate[],
  maxPairs: number,
  skipPairs: SkipPairIndex
): PlannedPair[] {
  const candidates: Array<{ man: Candidate; woman: Candidate; score: number }> = [];
  for (const man of men) {
    for (const woman of women) {
      if (skipPairs.keys.has(pairKey(man.id, woman.id))) continue;
      candidates.push({ man, woman, score: compatibilityScore(man, woman) });
    }
  }
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const activityDiff =
      b.man.activity_score + b.woman.activity_score -
      (a.man.activity_score + a.woman.activity_score);
    if (activityDiff !== 0) return activityDiff;
    return `${a.man.id}:${a.woman.id}`.localeCompare(`${b.man.id}:${b.woman.id}`);
  });

  const usedMen = new Set<string>();
  const usedWomen = new Set<string>();
  const out: PlannedPair[] = [];
  for (const item of candidates) {
    if (out.length >= maxPairs) break;
    if (usedMen.has(item.man.id) || usedWomen.has(item.woman.id)) continue;
    usedMen.add(item.man.id);
    usedWomen.add(item.woman.id);
    out.push({
      manId: item.man.id,
      womanId: item.woman.id,
      score: item.score,
      reason: DEFAULT_FALLBACK_REASON,
      openingTr: null,
      openingEn: null,
      source: "fallback",
    });
  }
  return out;
}

async function requestAiPairs(
  ai: AutoMatchAi,
  men: Candidate[],
  women: Candidate[],
  maxPairs: number,
  skipPairs: SkipPairIndex
): Promise<{ configured: boolean; pairs: PlannedPair[] }> {
  let config: AutoMatchAiConfig | null = null;
  try {
    config = await ai.resolveConfig();
  } catch (error) {
    console.warn(
      "auto_match_ai_config_failed",
      error instanceof Error ? error.message : "unknown"
    );
    return { configured: false, pairs: [] };
  }
  if (!config) return { configured: false, pairs: [] };

  try {
    const raw = await ai.callJson(config, buildAiMessages(men, women, maxPairs, skipPairs), {
      maxTokens: AI_MAX_TOKENS,
      temperature: AI_TEMPERATURE,
      signalMs: AI_SIGNAL_MS,
    });
    const parsed = ai.parseObject(raw);
    const pairs = parseAiPairs(parsed, men, women, maxPairs, skipPairs);
    return { configured: true, pairs };
  } catch (error) {
    console.warn("auto_match_ai_failed", error instanceof Error ? error.message : "unknown");
    return { configured: true, pairs: [] };
  }
}

export async function runAutoMatchJob(
  env: AutoMatchEnv,
  ai: AutoMatchAi,
  options: { force?: boolean } = {}
): Promise<Record<string, unknown>> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: "service_key_missing" };

  let started: StartRunResult | null = null;
  try {
    started = (await rpc(env, "auto_match_start_run", {
      p_force: options.force === true,
    })) as StartRunResult | null;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("auto_match_start_failed", message);
    return { skipped: "rpc_error", error: message };
  }

  if (!started || started.ok !== true) {
    return {
      skipped: started?.reason ?? "not_started",
      next_at: started?.next_at ?? null,
      rooms_24h: started?.rooms_24h ?? null,
    };
  }

  const men = parseCandidates(started.men);
  const women = parseCandidates(started.women);
  const maxPairs = Math.max(
    1,
    Math.min(5, Math.floor(toFiniteNumber(started.settings?.pairs_per_run, 2)))
  );

  if (men.length === 0 || women.length === 0) {
    return { skipped: "insufficient_pool", men: men.length, women: women.length };
  }

  const skipPairs = parseSkipPairs(started.skip_pairs);
  const aiResult = await requestAiPairs(ai, men, women, maxPairs, skipPairs);
  // Önce modelin seçtiği çiftler denenir. Model seçtiği çiftlerden biri bile
  // mevcut sohbet/engel nedeniyle reddedilirse (DB'deki pair_key kontrolü)
  // kontenjan boş kalmasın diye yedek uyumluluk sıralaması devreye girer;
  // başarıyla odaya dönen çift sayısı `maxPairs`e ulaşınca döngü durur.
  const fallbackLimit = Math.min(men.length, women.length, Math.max(maxPairs * 4, 8));
  const planned: PlannedPair[] = [
    ...aiResult.pairs,
    ...buildFallbackPairs(men, women, fallbackLimit, skipPairs),
  ];

  // Çok sayıda "mevcut sohbet" isabeti olsa bile koşu sonsuz RPC çağrısına
  // dönmesin; yedek adaylar zaten uyumluluk sırasına göre geliyor.
  const MAX_COMMIT_ATTEMPTS = 12;
  const attempted = new Set<string>();
  const matchedUsers = new Set<string>();
  const results: Array<Record<string, unknown>> = [];
  let created = 0;
  let aiPairsAccepted = 0;
  let fallbackPairsAccepted = 0;

  for (const pair of planned) {
    if (created >= maxPairs || results.length >= MAX_COMMIT_ATTEMPTS) break;
    const key = pairKey(pair.manId, pair.womanId);
    if (attempted.has(key)) continue;
    attempted.add(key);
    if (matchedUsers.has(pair.manId) || matchedUsers.has(pair.womanId)) continue;

    try {
      const outcome = (await rpc(env, "auto_match_commit_pair", {
        p_man: pair.manId,
        p_woman: pair.womanId,
        p_score: pair.score,
        p_reason: pair.reason,
        p_opening_tr: pair.openingTr,
        p_opening_en: pair.openingEn,
        p_source: pair.source,
      })) as Record<string, unknown> | null;
      const ok = outcome?.ok === true;
      if (ok) {
        created += 1;
        matchedUsers.add(pair.manId);
        matchedUsers.add(pair.womanId);
        if (pair.source === "ai") aiPairsAccepted += 1;
        else fallbackPairsAccepted += 1;
      }
      results.push({
        man_id: pair.manId,
        woman_id: pair.womanId,
        source: pair.source,
        ok,
        pair_id: outcome?.pair_id ?? null,
        conversation_id: outcome?.conversation_id ?? null,
        reason: ok ? null : (outcome?.reason ?? "unknown"),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown";
      console.warn("auto_match_commit_failed", pair.source, message);
      results.push({
        man_id: pair.manId,
        woman_id: pair.womanId,
        source: pair.source,
        ok: false,
        reason: "rpc_error",
      });
    }
  }

  console.log(
    "auto_match_job",
    JSON.stringify({
      ai_configured: aiResult.configured,
      ai_planned: aiResult.pairs.length,
      planned: planned.length,
      created,
      ai_pairs: aiPairsAccepted,
      fallback_pairs: fallbackPairsAccepted,
      rooms_24h_before: started.rooms_24h ?? null,
    })
  );

  return {
    ok: true,
    ai_configured: aiResult.configured,
    ai_planned: aiResult.pairs.length,
    created,
    ai_pairs: aiPairsAccepted,
    fallback_pairs: fallbackPairsAccepted,
    rooms_24h_before: started.rooms_24h ?? null,
    results,
  };
}
