import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFeature } from '@/features/featureControls';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { fetchProfileGender } from '@/features/profile/api';
import { readMyProfileCache } from '@/features/profile/myProfileCache';
import { readPublicProfileCache } from '@/features/profile/publicProfileCache';

/**
 * Sunucudaki `calls.women_only_callees` feature_controls anahtarı.
 * Açıkken (varsayılan) yalnızca kadın, trans ve gay profiller aranabilir;
 * kapatılınca herkes eskisi gibi aranabilir. Sunucu tarafı da bu anahtarı
 * okur.
 */
export const WOMEN_ONLY_CALLEES_FEATURE = 'calls.women_only_callees';

/**
 * "Aranabilir" tanımı sunucuyla aynı: kadın, trans ve gay (female,
 * trans_woman, trans_man, gay). Erkekler, lezbiyen/biseksüel, non-binary,
 * diğer, belirtmek istemeyen ve cinsiyeti boş profiller aranamaz.
 */
export function isCallableGender(gender: string | null | undefined): boolean {
  const normalized = (gender ?? '').trim().toLowerCase();
  return (
    normalized === 'female' ||
    normalized === 'trans_woman' ||
    normalized === 'trans_man' ||
    normalized === 'gay'
  );
}

/**
 * Sunucudaki `public.discovery_gender` eşlemesiyle birebir aynı ikili cinsiyet:
 * female/trans_woman → 'female', male/trans_man → 'male'; diğer tüm değerler
 * (gay, lezbiyen, biseksüel, non-binary, diğer, belirtmek istemeyen, boş) null.
 */
export function binaryGenderOf(gender: string | null | undefined): 'female' | 'male' | null {
  const normalized = (gender ?? '').trim().toLowerCase();
  if (normalized === 'female' || normalized === 'trans_woman') return 'female';
  if (normalized === 'male' || normalized === 'trans_man') return 'male';
  return null;
}

/**
 * Aynı cinsiyet yasağı: kadın kadını, erkek erkeği arayamaz. Cinsiyetlerden
 * biri bilinmiyorsa (undefined/null veya ikili eşlemede olmayan bir değer)
 * kural uygulanmaz; son kararı sunucu verir.
 */
export function isSameBinaryGender(
  callerGender: string | null | undefined,
  calleeGender: string | null | undefined
): boolean {
  const caller = binaryGenderOf(callerGender);
  const callee = binaryGenderOf(calleeGender);
  return caller !== null && callee !== null && caller === callee;
}

/**
 * "Bu aranan kişiyi arayabilir miyim?" — sunucudaki kuralların aynısı:
 *  1) Aynı cinsiyet yasağı (her zaman açık): kadın kadını (female/trans_woman),
 *     erkek erkeği (male/trans_man) arayamaz.
 *  2) `calls.women_only_callees` açıkken yalnızca kadın, trans ve gay profiller
 *     aranabilir.
 * `calleeGender === undefined` cinsiyetin henüz bilinmediği anlamına gelir;
 * o durumda düğme gizlenmez, son kararı sunucu verir. `null` ise profilde
 * cinsiyet belirtilmemiş demektir ve aranamaz.
 */
export function canCallGender(
  callerGender: string | null | undefined,
  calleeGender: string | null | undefined,
  womenOnly: boolean,
  callerIsAdmin = false
): boolean {
  if (callerIsAdmin) return true;
  if (isSameBinaryGender(callerGender, calleeGender)) return false;
  if (!womenOnly) return true;
  if (calleeGender === undefined) return true;
  return isCallableGender(calleeGender);
}

/* ------------------------------------------------------------------------- *
 * Cinsiyet önbelleği: kullanıcı kimliğinden cinsiyete tek, paylaşımlı kaynak.
 * Önce oturum içi profil anlık görüntüleri (kendi profilim, ziyaret edilen
 * herkese açık profiller), yoksa tek seferlik küçük bir sorgu. Liste
 * ekranlarında aynı kişi için tekrar tekrar istek atılmaz.
 * ------------------------------------------------------------------------- */

/** Profilde belirtilmemişse null; henüz bilinmiyorsa undefined. */
type GenderLookup = string | null | undefined;

const genderStore = new Map<string, string | null>();
const genderFailedAt = new Map<string, number>();
const genderInflight = new Map<string, Promise<void>>();
const genderListeners = new Set<() => void>();
const GENDER_RETRY_MS = 60_000;

function notifyGender(): void {
  genderListeners.forEach((listener) => listener());
}

function subscribeGender(listener: () => void): () => void {
  genderListeners.add(listener);
  return () => {
    genderListeners.delete(listener);
  };
}

function lookupGender(userId: string): GenderLookup {
  const mine = readMyProfileCache(userId);
  if (mine?.profile) return mine.profile.gender;
  if (genderStore.has(userId)) return genderStore.get(userId);
  const pub = readPublicProfileCache(userId);
  if (pub) return pub.profile.gender;
  return undefined;
}

function ensureGenderFetch(userId: string): void {
  if (genderInflight.has(userId)) return;
  if (lookupGender(userId) !== undefined) return;
  const failedAt = genderFailedAt.get(userId);
  if (failedAt !== undefined && Date.now() - failedAt < GENDER_RETRY_MS) return;
  const request = fetchProfileGender(userId)
    .then((gender) => {
      genderStore.set(userId, gender ?? null);
      genderFailedAt.delete(userId);
    })
    .catch(() => {
      // Ağ hatasında cinsiyet bilinmez kalır (düğme gizlenmez, sunucu karar verir).
      genderFailedAt.set(userId, Date.now());
    })
    .finally(() => {
      if (genderInflight.get(userId) === request) genderInflight.delete(userId);
      notifyGender();
    });
  genderInflight.set(userId, request);
}

/**
 * Verilen kullanıcının profil cinsiyeti: önbellekten anında, yoksa tek
 * seferlik sorguyla. `undefined` = henüz bilinmiyor, `null` = belirtilmemiş.
 */
export function useProfileGender(userId: string | null | undefined): GenderLookup {
  const id = userId ?? null;
  useEffect(() => {
    if (id) ensureGenderFetch(id);
  }, [id]);
  return useSyncExternalStore(
    subscribeGender,
    () => (id ? lookupGender(id) : undefined),
    () => undefined
  );
}

/** Oturumdaki kullanıcının kendi cinsiyeti; aynı paylaşımlı kaynaktan. */
function useMyGender(): GenderLookup {
  const { user } = useAuth();
  return useProfileGender(user?.id ?? null);
}

/**
 * "Bu aranan kişiyi arayabilir miyim?" — arayanın kendi cinsiyetini de hesaba
 * katar (aynı cinsiyet yasağı) ve `calls.women_only_callees` anahtarını okur.
 * Arayanın cinsiyeti henüz bilinmiyorsa aynı cinsiyet yasağı düğmeyi gizlemez;
 * kural sunucudaki create_call içinde de her zaman denetlenir.
 */
export function useCallableCallee(): (gender: string | null | undefined) => boolean {
  const { user } = useAuth();
  const womenOnly = useFeature(WOMEN_ONLY_CALLEES_FEATURE);
  const myGender = useMyGender();
  const isAdmin = useAdminAccount(user?.id ?? null);
  return useCallback(
    (gender: string | null | undefined) => canCallGender(myGender, gender, womenOnly, isAdmin),
    [myGender, womenOnly, isAdmin]
  );
}
