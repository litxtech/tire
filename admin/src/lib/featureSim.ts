import { ALL_FEATURES } from './featureCatalog';
import {
  LAYOUT_ELEMENTS,
  elementLabel,
  indexDoc,
  resolveElement,
  setVisibility,
  type LayoutDoc,
  type LayoutScreen,
} from './layoutCatalog';

/**
 * Özellik Kontrolündeki canlı simülasyon, Yerleşim Stüdyosunun yayınladığı
 * belgeyi çizer; burada yalnızca eşleme tutulur: hangi öğeyi hangi özellik
 * söndürüyor ve adı farklı olan istisnalar.
 *
 * Uygulama tarafı davranışın kaynağı app/src/features/features ve
 * app/src/features/appLayout; buradaki liste onların kopyası değildir, sadece
 * admin önizlemesinin hangi öğeyi gizleyeceğini söyler.
 */

/** Öğenin kendi anahtarı ile onu denetleyen özellik anahtarı farklıysa burada yazılır. */
const ELEMENT_FEATURE_ALIAS: Record<string, string> = {
  'discover.agency_tab': 'agency.screen',
  'discover.support': 'support.quick',
  'discover.whatsapp': 'support.whatsapp',
  'call.coin': 'call.coin_shop',
  'call.chat_input': 'call.chat',
  'call.voice': 'call.mic',
};

const FEATURE_KEYS = new Set(ALL_FEATURES.map((feature) => feature.key));

/**
 * Ana (master) özellik kapalıyken uygulamada görünmeyen yerleşim öğeleri.
 * Uygulama tarafındaki bileşen korumalarının simülasyon karşılığıdır.
 */
const MASTER_FEATURE_ELEMENTS: Record<string, string[]> = {
  'discover.feed_categories': [
    'discover.category_all',
    'discover.category_video',
    'discover.category_photo',
    'discover.category_popular',
    'discover.category_private',
  ],
  'stories.enabled': ['discover.stories_tray'],
};

/** Öğeyi denetleyen özellik anahtarı; katalogda öyle bir özellik yoksa null. */
export function featureKeyForElement(elementKey: string): string | null {
  const key = ELEMENT_FEATURE_ALIAS[elementKey] ?? elementKey;
  return FEATURE_KEYS.has(key) ? key : null;
}

/** Bu anahtar bir yerleşim öğesini denetliyor mu (alt menü sekmeleri dahil)? */
export function isSimFeature(featureKey: string): boolean {
  return LAYOUT_ELEMENTS.some((element) => featureKeyForElement(element.key) === featureKey);
}

export interface SimElement {
  elementKey: string;
  featureKey: string;
  label: string;
  screen: LayoutScreen;
  /** Özellik açık mı? Kapalıysa öğe simülasyonda çizilmez. */
  enabled: boolean;
  /** Özellik açık olsa bile yerleşim stüdyosunda gizlenmiş mi? */
  hiddenInLayout: boolean;
}

/** Yayınlanmış düzenden, kapalı özellikleri düşürmüş bir simülasyon belgesi üret. */
export function buildSimDoc(live: LayoutDoc, isEnabled: (key: string) => boolean): LayoutDoc {
  const index = indexDoc(live);
  let doc = live;
  for (const element of LAYOUT_ELEMENTS) {
    const featureKey = featureKeyForElement(element.key);
    const hiddenByMaster = Object.entries(MASTER_FEATURE_ELEMENTS).some(
      ([masterKey, keys]) => keys.includes(element.key) && !isEnabled(masterKey)
    );
    if (!hiddenByMaster && (!featureKey || isEnabled(featureKey))) continue;
    if (!resolveElement(element, index).visible) continue;
    doc = setVisibility(doc, element.key, false);
  }
  return doc;
}

/** Simülasyonda temsil edilen öğeler ve bugünkü durumları. */
export function simElements(live: LayoutDoc, isEnabled: (key: string) => boolean): SimElement[] {
  const index = indexDoc(live);
  const rows: SimElement[] = [];
  for (const element of LAYOUT_ELEMENTS) {
    const featureKey = featureKeyForElement(element.key);
    if (!featureKey) continue;
    const resolved = resolveElement(element, index);
    rows.push({
      elementKey: element.key,
      featureKey,
      label: elementLabel(element, resolved.node),
      screen: resolved.screen,
      enabled: isEnabled(featureKey),
      hiddenInLayout: !resolved.visible,
    });
  }
  return rows;
}

/** Özellik grubunun sekmesi → simülasyon ekranı. Mesaj/bildirim grupları alt menüyü gösterir. */
export function screenForFeatureTab(tab: string): LayoutScreen {
  if (tab === 'discover') return 'discover';
  if (tab === 'profile') return 'profile';
  return 'tabs';
}
