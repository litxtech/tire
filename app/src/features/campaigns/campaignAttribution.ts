import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'sigo.campaign-attribution.v1';
/** Son kampanya tıklamasından sonra satın alımın atfedileceği süre. */
const ATTRIBUTION_TTL_MS = 45 * 60_000;
const CAMPAIGN_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,63}$/;

interface StoredAttribution {
  code: string;
  slot: string | null;
  at: number;
}

let memory: { code: string; slot: string | null; expiresAt: number } | null = null;
let revision = 0;

export function normalizeCampaignCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  return clean.length >= 3 && clean.length <= 64 && CAMPAIGN_CODE_PATTERN.test(clean)
    ? clean
    : null;
}

/**
 * Coin kampanyası penceresine dokunulduğunda çağrılır. Kod bellekte anında
 * hazırdır; uygulama kapanıp açılsa bile 45 dakika içinde yapılan satın alma
 * aynı kampanyaya bağlanır.
 */
export function setCampaignAttribution(code: string, slot?: string | null): void {
  const clean = normalizeCampaignCode(code);
  if (!clean) return;
  revision += 1;
  const at = Date.now();
  memory = { code: clean, slot: slot ?? null, expiresAt: at + ATTRIBUTION_TTL_MS };
  const stored: StoredAttribution = { code: clean, slot: slot ?? null, at };
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored)).catch(() => undefined);
}

export function getCampaignAttributionCode(): string | null {
  if (!memory) return null;
  if (memory.expiresAt <= Date.now()) {
    memory = null;
    revision += 1;
    void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
    return null;
  }
  return memory.code;
}

/** Uygulama açılışında/ekran odaklanmasında kalıcı atfı belleğe yükler. */
export async function hydrateCampaignAttribution(): Promise<string | null> {
  if (memory && memory.expiresAt > Date.now()) return memory.code;
  const startRevision = revision;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (revision !== startRevision) return getCampaignAttributionCode();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAttribution> | null;
    const code = normalizeCampaignCode(parsed?.code);
    const at = typeof parsed?.at === 'number' && Number.isFinite(parsed.at) ? parsed.at : 0;
    if (!code || !at || at + ATTRIBUTION_TTL_MS <= Date.now()) {
      await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
      return null;
    }
    memory = {
      code,
      slot: typeof parsed?.slot === 'string' ? parsed.slot : null,
      expiresAt: at + ATTRIBUTION_TTL_MS,
    };
    return code;
  } catch {
    return null;
  }
}

/**
 * Satın alma tamamlandığında atfı temizler. Beklenen kod verilirse yalnızca
 * hâlâ aynı kampanya geçerliyse silinir; doğrulama sırasında yeni bir kampanya
 * penceresine dokunulduysa o yeni atıf korunur.
 */
export function clearCampaignAttribution(expectedCode?: string | null): void {
  if (expectedCode) {
    const expected = normalizeCampaignCode(expectedCode);
    if (expected && getCampaignAttributionCode() !== expected) return;
  }
  revision += 1;
  memory = null;
  void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}
