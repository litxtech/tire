import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { supabase } from '@/services/supabase';
import {
  buildLayoutIndex,
  EMPTY_LAYOUT_DOC,
  normalizeLayoutDoc,
  type LayoutDoc,
  type LayoutNode,
} from './schema';

/**
 * Yerleşim deposu — Özellik Kontrolü ile aynı kalıp: önbellekten anında çiz,
 * ağdan tazele, Realtime ile yayını anında gör.
 *
 * Maliyet profili: açılışta tek bir tek-satır SELECT, uygulama öne geçince bir
 * tazeleme ve yalnızca YAYINLAMA anında gelen bir Realtime olayı. Akışta hiçbir
 * sorgu, herhangibir render'da hiçbir ağ çağrısı yoktur; belge değişmediği
 * sürece abone olan hiçbir bileşen yeniden çizmez (getSnapshot aynı nesneyi
 * döndürür).
 */

const STORAGE_KEY = 'sigo.app-layout.v1';
const REFRESH_COOLDOWN_MS = 60_000;

let doc: LayoutDoc = EMPTY_LAYOUT_DOC;
let index: Map<string, LayoutNode> = buildLayoutIndex(doc);
let version = 0;
let lastFetchAt = 0;
let fetching: Promise<void> | null = null;
let started = false;

/** Açılışta Realtime kanalının bağlanma ertelemesi (ms); önbellek + taze senkron beklemiyor. */
const STARTUP_CHANNEL_DELAY_MS = 900;

const listeners = new Set<() => void>();

function publish(next: LayoutDoc, nextVersion: number) {
  doc = next;
  index = buildLayoutIndex(next);
  version = nextVersion;
  for (const listener of listeners) listener();
}

/** Abonelik: belge yalnızca yayında değişir, bu yüzden yeniden çizim nadirdir. */
export function subscribeAppLayout(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAppLayoutSnapshot(): LayoutDoc {
  return doc;
}

export function getAppLayoutVersion(): number {
  return version;
}

/** Bağlam gerektirmeyen senkron okuma (olay tabanlı kod, navigasyon yardımcıları). */
export function getLayoutNodeSync(key: string): LayoutNode | undefined {
  return index.get(key);
}

/** Yalnızca "bu öğeyi gizle" sorusu için: kayıt yoksa görünürdür. */
export function isLayoutHiddenSync(key: string): boolean {
  const node = index.get(key);
  return node ? !node.visible : false;
}

/**
 * Kancanın kullanılamadığı yerler (alt sekme çubuğu dizisi gibi veri üretimi)
 * için görünür ad çözümlemesi. Çağıran belgeye zaten abone değilse kendi
 * abone olmalıdır; aksi halde yayın sonrası taze etiket okunmaz.
 */
export function resolveLayoutLabel(
  key: string,
  fallback: string,
  language: string
): string {
  const node = index.get(key);
  if (!node) return fallback;
  const preferred = language === 'tr' ? node.labelTr : node.labelEn;
  return preferred || node.labelTr || node.labelEn || fallback;
}

async function persist(next: LayoutDoc, nextVersion: number) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ v: nextVersion, doc: next }));
  } catch {
    // önbellek yazılamazsa sorun değildir; bir sonraki açılış ağdan alır
  }
}

/** Yayınlanmış belge yoksa eski önbellek cihazda kalıcı olarak uygulanmasın. */
function clearStaleLayout() {
  const hadLayout = doc.nodes.length > 0 || version > 0;
  if (hadLayout) publish(EMPTY_LAYOUT_DOC, version + 1);
  void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}

async function readCache(): Promise<{ doc: LayoutDoc; v: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v?: unknown; doc?: unknown };
    return {
      doc: normalizeLayoutDoc(parsed.doc),
      v: typeof parsed.v === 'number' ? parsed.v : 0,
    };
  } catch {
    return null;
  }
}

export async function refreshAppLayout(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastFetchAt < REFRESH_COOLDOWN_MS) return;
  if (fetching) return fetching;

  fetching = (async () => {
    lastFetchAt = Date.now();
    try {
      const { data, error } = await supabase
        .from('app_layout_live')
        .select('doc, version')
        .eq('id', 1)
        .maybeSingle();
      if (error) return;
      if (!data) {
        // Canlı tablo boşsa (hiç yayınlanmadıysa veya yayın kaldırıldıysa)
        // önceki oturumdan kalan yerleşim önbelleği profil kartlarını
        // gizlemeye devam etmesin; kod varsayılanlarına dönülür.
        clearStaleLayout();
        return;
      }
      const row = data as { doc?: unknown; version?: number };
      const next = normalizeLayoutDoc(row.doc);
      const nextVersion = typeof row.version === 'number' ? row.version : version + 1;
      if (nextVersion === version) return;
      publish(next, nextVersion);
      void persist(next, nextVersion);
    } catch {
      // ağ yoksa önbellekteki yerleşim kullanılmaya devam eder
    } finally {
      fetching = null;
    }
  })();

  return fetching;
}

/** Uygulama kökünde bir kez çağrılır. */
export function startAppLayout(): void {
  if (started) return;
  started = true;

  // Önce önbellek, ardından ağ: önbellek gecikirse canlı belgeyi (veya canlı
  // belge yoksa temizlenmiş durumu) eski kopyayla ezmesin.
  void (async () => {
    const cached = await readCache();
    if (cached) publish(cached.doc, cached.v);
    await refreshAppLayout(true);
  })();

  // Realtime kanalı kısa bir ertelemeyle bağlanır: açılışta WebSocket kurulumu
  // ilk ekranın çizilme işini yavaşlatmasın. Yayın gelmezse yerleşim zaten
  // önbellek + taze senkron ve uygulama öne geçme telafisiyle güncel kalır.
  setTimeout(() => {
    try {
      // Benzersiz konu adı: paylaşılan kanal yeniden kullanımı çakışmasını önler.
      const topic = `app-layout-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      supabase
        .channel(topic)
        .on(
          'postgres_changes',
          // '*' dinlenir: canlı tablo boş doğar ve İLK yayın bir INSERT'tir.
          // Yalnız UPDATE izleyen istemci ilk yayını kaçırırdı.
          { event: '*', schema: 'public', table: 'app_layout_live' },
          (payload) => {
            if (payload.eventType === 'DELETE') {
              clearStaleLayout();
              return;
            }
            const record = payload.new as { doc?: unknown; version?: number } | null;
            if (!record) return;
            const next = normalizeLayoutDoc(record.doc);
            const nextVersion = typeof record.version === 'number' ? record.version : version + 1;
            if (nextVersion === version) return;
            publish(next, nextVersion);
            void persist(next, nextVersion);
          }
        )
        .subscribe();
    } catch {
      // Realtime yoksa tazeleme, uygulama öne geçince yapılır.
    }
  }, STARTUP_CHANNEL_DELAY_MS);

  AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshAppLayout();
  });
}

/** Belgenin kendisi: kimlik kararlı olduğu sürece gereksiz çizim tetiklemez. */
export function useAppLayout(): LayoutDoc {
  return useSyncExternalStore(subscribeAppLayout, getAppLayoutSnapshot, getAppLayoutSnapshot);
}

/**
 * Tek bir öğenin yerleşim kaydı. `index` yalnızca yayında yeniden kurulur, bu
 * yüzden getSnapshot yayınlar arasında aynı nesneyi döndürür ve bileşen
 * gereksiz yere çizmez. Kayıt yoksa undefined (varsayılan davranış).
 */
export function useLayoutNode(key: string): LayoutNode | undefined {
  return useSyncExternalStore(
    subscribeAppLayout,
    () => index.get(key),
    () => index.get(key)
  );
}

/** Bölge/yer kararı için belgeyi doğrudan kullan: index modül düzeyinde zaten hazır. */
export function getLayoutIndex(): Map<string, LayoutNode> {
  return index;
}

export { buildLayoutIndex };
