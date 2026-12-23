// Web duyuruları için özgün SEO puanlama motoru.
// Her kontrol ağırlıklıdır ve toplam ağırlık 100'dür; puan tarayıcıda,
// kaynak dil içeriğinden deterministik olarak hesaplanır. Uyarılar Türkçedir
// ve her biri nasıl düzeltileceğini söyler.

import type { AnnouncementBlock } from './announcements';

export type SeoCheckStatus = 'pass' | 'warn' | 'fail';

export interface SeoCheck {
  id: string;
  label: string;
  weight: number;
  earned: number;
  status: SeoCheckStatus;
  message: string;
  tip: string;
}

export interface SeoStats {
  words: number;
  characters: number;
  headings: number;
  paragraphs: number;
  images: number;
  imagesMissingAlt: number;
  internalLinks: number;
  externalLinks: number;
  lists: number;
  quotes: number;
  ctas: number;
  videos: number;
  sentences: number;
  avgSentenceWords: number;
  keywordDensity: number;
}

export interface SeoResult {
  score: number;
  level: { key: 'great' | 'good' | 'ok' | 'weak'; label: string };
  checks: SeoCheck[];
  stats: SeoStats;
}

export interface SeoInput {
  slug: string;
  title: string;
  excerpt: string;
  metaTitle: string;
  metaDescription: string;
  coverImageUrl: string;
  coverImageAlt: string;
  blocks: AnnouncementBlock[];
  focusKeyword?: string;
}

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g;
const SENTENCE_SPLIT = /[.!?\u2026\u3002\uff01\uff1f\u061f\u0964]+/;
const URL_PATTERN = /https?:\/\/[^\s<>"')]+/gi;

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // CJK dillerinde boşluk yoktur; her karakter yaklaşık bir kelime sayılır.
  const cjk = (trimmed.match(CJK) || []).length;
  const tokens = trimmed
    .replace(CJK, ' ')
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
  return tokens + cjk;
}

export function blockPlainText(blocks: AnnouncementBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    switch (block.type) {
      case 'paragraph':
      case 'heading':
      case 'quote':
        parts.push(String(block.text || ''));
        break;
      case 'list':
        for (const item of block.items || []) parts.push(String(item || ''));
        break;
      case 'cta':
        parts.push(String(block.title || ''), String(block.text || ''), String(block.button_label || ''));
        break;
      case 'image':
        parts.push(String(block.alt || ''), String(block.caption || ''));
        break;
      case 'video':
        parts.push(String(block.title || ''), String(block.caption || ''));
        break;
      default:
        break;
    }
  }
  return parts.filter(Boolean).join('\n').trim();
}

/** İçerikteki ilk anlamlı metin (ilk paragraf) — odak kelime kontrolünde kullanılır. */
function firstBodyText(blocks: AnnouncementBlock[]): string {
  for (const block of blocks) {
    if (block && block.type === 'paragraph' && String(block.text || '').trim()) {
      return String(block.text);
    }
  }
  return blockPlainText(blocks);
}

export function gatherSeoStats(blocks: AnnouncementBlock[]): Omit<SeoStats, 'avgSentenceWords' | 'keywordDensity' | 'sentences'> & { text: string } {
  let characters = 0;
  let words = 0;
  let headings = 0;
  let paragraphs = 0;
  let images = 0;
  let imagesMissingAlt = 0;
  let lists = 0;
  let quotes = 0;
  let ctas = 0;
  let videos = 0;
  const linkCandidates: string[] = [];

  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    switch (block.type) {
      case 'paragraph': {
        paragraphs += 1;
        const text = String(block.text || '');
        characters += text.length;
        words += countWords(text);
        linkCandidates.push(...(text.match(URL_PATTERN) || []));
        break;
      }
      case 'heading':
        headings += 1;
        characters += String(block.text || '').length;
        words += countWords(String(block.text || ''));
        break;
      case 'image':
        images += 1;
        if (String(block.alt || '').trim().length < 4) imagesMissingAlt += 1;
        break;
      case 'video':
        videos += 1;
        break;
      case 'list':
        lists += 1;
        for (const item of block.items || []) {
          const text = String(item || '');
          characters += text.length;
          words += countWords(text);
        }
        break;
      case 'quote':
        quotes += 1;
        characters += String(block.text || '').length;
        words += countWords(String(block.text || ''));
        break;
      case 'cta': {
        ctas += 1;
        const url = String(block.button_url || '').trim();
        if (url) linkCandidates.push(url);
        const text = `${block.title || ''} ${block.text || ''} ${block.button_label || ''}`;
        characters += text.length;
        words += countWords(text);
        break;
      }
      default:
        break;
    }
  }

  let internalLinks = 0;
  let externalLinks = 0;
  const seen = new Set<string>();
  for (const raw of linkCandidates) {
    const href = raw.trim();
    if (!href || seen.has(href)) continue;
    seen.add(href);
    if (href.startsWith('/') || /^https?:\/\/(www\.)?sigochat\.com(\/|$)/i.test(href)) internalLinks += 1;
    else externalLinks += 1;
  }

  const text = blockPlainText(blocks);
  return {
    text,
    words,
    characters,
    headings,
    paragraphs,
    images,
    imagesMissingAlt,
    internalLinks,
    externalLinks,
    lists,
    quotes,
    ctas,
    videos,
  };
}

function statusOf(earned: number, weight: number): SeoCheckStatus {
  if (earned >= weight * 0.8) return 'pass';
  if (earned > 0) return 'warn';
  return 'fail';
}

function bandCheck(
  id: string,
  label: string,
  weight: number,
  value: number,
  ideal: [number, number],
  fallback: [number, number],
  messages: { empty: string; short: string; long: string; ok: string },
  tips: { empty: string; length: string },
): SeoCheck {
  let earned: number;
  let message: string;
  if (value <= 0) {
    earned = 0;
    message = messages.empty;
  } else if (value >= ideal[0] && value <= ideal[1]) {
    earned = weight;
    message = `${messages.ok} (${value} karakter)`;
  } else if (value >= fallback[0] && value <= fallback[1]) {
    earned = Math.round(weight * 0.6);
    message = `${value < ideal[0] ? messages.short : messages.long} (${value} karakter; ideal ${ideal[0]}–${ideal[1]}).`;
  } else {
    earned = value < fallback[0] ? Math.round(weight * 0.2) : Math.round(weight * 0.25);
    message = `${value < ideal[0] ? messages.short : messages.long} (${value} karakter; ideal ${ideal[0]}–${ideal[1]}).`;
  }
  return {
    id,
    label,
    weight,
    earned,
    status: statusOf(earned, weight),
    message,
    tip: value <= 0 ? tips.empty : earned === weight ? '' : tips.length,
  };
}

export function scoreAnnouncement(input: SeoInput): SeoResult {
  const checks: SeoCheck[] = [];
  const title = String(input.title || '').trim();
  const metaTitle = String(input.metaTitle || '').trim();
  const metaDescription = String(input.metaDescription || '').trim();
  const excerpt = String(input.excerpt || '').trim();
  const slug = String(input.slug || '').trim();
  const coverUrl = String(input.coverImageUrl || '').trim();
  const coverAlt = String(input.coverImageAlt || '').trim();
  const blocks = Array.isArray(input.blocks) ? input.blocks : [];
  const keyword = String(input.focusKeyword || '').trim().toLowerCase();
  const stats = gatherSeoStats(blocks);
  const bodyText = stats.text;

  // 1) Başlık (10)
  checks.push(
    bandCheck('title', 'Başlık uzunluğu', 10, title.length, [30, 60], [20, 70], {
      empty: 'Başlık boş.',
      short: 'Başlık idealden kısa; arama sonuçlarında zayıf görünür.',
      long: 'Başlık idealden uzun; Google sonunu kesebilir.',
      ok: 'Başlık uzunluğu ideal.',
    }, {
      empty: '2–200 karakter arası, konuyu net anlatan bir başlık yazın.',
      length: 'Başlığı 30–60 karakter aralığına getirin (yaklaşık 6–10 kelime).',
    }),
  );

  // 2) Meta başlık (8) — boşsa sayfada başlık + " — Sigo" kullanılır.
  const effectiveMetaTitle = metaTitle || (title ? `${title} — Sigo` : '');
  const metaTitleCheck = bandCheck('metaTitle', 'Meta başlık (sekme/arama başlığı)', 8, effectiveMetaTitle.length, [30, 60], [20, 70], {
    empty: 'Meta başlık ve başlık boş.',
    short: 'Meta başlık idealden kısa.',
    long: 'Meta başlık idealden uzun.',
    ok: metaTitle ? 'Meta başlık uzunluğu ideal.' : 'Meta başlık boş; başlıktan otomatik üretildi ve uzunluğu ideal.',
  }, {
    empty: '30–60 karakterlik bir meta başlık girin.',
    length: 'Meta başlığı 30–60 karakter aralığına getirin.',
  });
  if (!metaTitle && effectiveMetaTitle.length > 0 && metaTitleCheck.earned === metaTitleCheck.weight) {
    metaTitleCheck.message += ' Özel meta başlık girmeniz önerilir.';
    metaTitleCheck.earned = Math.round(metaTitleCheck.weight * 0.75);
    metaTitleCheck.status = 'warn';
    metaTitleCheck.tip = 'Arama sonuçlarında görünecek 30–60 karakterlik özel bir meta başlık yazın.';
  }
  checks.push(metaTitleCheck);

  // 3) Meta açıklama (10)
  checks.push(
    bandCheck('metaDescription', 'Meta açıklama', 10, metaDescription.length, [70, 160], [50, 180], {
      empty: 'Meta açıklama boş; Google sayfadan rastgele bir alıntı gösterebilir.',
      short: 'Meta açıklama idealden kısa.',
      long: 'Meta açıklama idealden uzun; sonu kesilebilir.',
      ok: 'Meta açıklama uzunluğu ideal.',
    }, {
      empty: 'Sayfanın ne anlattığını özetleyen, harekete geçirici 70–160 karakterlik bir açıklama yazın.',
      length: 'Meta açıklamayı 70–160 karakter aralığına getirin.',
    }),
  );

  // 4) Kısa açıklama / excerpt (6)
  checks.push(
    bandCheck('excerpt', 'Kısa açıklama (liste kartı)', 6, excerpt.length, [60, 300], [30, 400], {
      empty: 'Kısa açıklama boş; liste kartlarında sadece başlık görünür.',
      short: 'Kısa açıklama çok kısa.',
      long: 'Kısa açıklama çok uzun; kartlarda kesilir.',
      ok: 'Kısa açıklama uzunluğu ideal.',
    }, {
      empty: 'Duyuru listesinde ve paylaşımlarda görünecek 1–2 cümlelik bir özet yazın.',
      length: 'Özeti 60–300 karakter aralığında tutun.',
    }),
  );

  // 5) URL adresi (6)
  {
    const weight = 6;
    const valid = /^[a-z0-9][a-z0-9-]{1,79}$/.test(slug);
    const words = slug ? slug.split('-').filter(Boolean).length : 0;
    let earned = 0;
    let message: string;
    let tip = '';
    if (!slug) {
      message = 'URL adresi boş.';
      tip = 'Küçük harf, rakam ve tire kullanan kısa bir adres girin (ör. yeni-surum-duyurusu).';
    } else if (!valid) {
      message = 'URL adresi geçersiz: yalnızca küçük harf, rakam ve tire kullanın.';
      tip = 'Adresi yalnızca a-z, 0-9 ve - karakterleriyle yeniden yazın.';
    } else if (slug.length <= 60 && words <= 6) {
      earned = weight;
      message = `URL adresi uygun (${slug.length} karakter, ${words} kelime).`;
    } else if (slug.length <= 80) {
      earned = Math.round(weight * 0.5);
      message = 'URL adresi biraz uzun; kısaltmak tıklanabilirliği artırır.';
      tip = '60 karakteri geçmeyen, 2–6 kelimelik bir adres tercih edin.';
    } else {
      earned = Math.round(weight * 0.3);
      message = 'URL adresi çok uzun.';
      tip = 'Adresi 60 karakter altına indirin.';
    }
    checks.push({ id: 'slug', label: 'URL adresi (slug)', weight, earned, status: statusOf(earned, weight), message, tip });
  }

  // 6) İçerik uzunluğu (12)
  {
    const weight = 12;
    const w = stats.words;
    let earned = 0;
    let message: string;
    let tip = '';
    let status: SeoCheckStatus = 'fail';
    if (w >= 600) {
      earned = weight;
      message = `İçerik kapsamlı: ${w} kelime.`;
      status = 'pass';
    } else if (w >= 300) {
      earned = Math.round(weight * 0.7);
      message = `İçerik orta uzunlukta: ${w} kelime.`;
      tip = '600+ kelimeye çıkarırsanız konuyu daha derin kapsar ve daha fazla uzun kuyruk aramada çıkarsınız.';
      status = 'warn';
    } else if (w >= 150) {
      earned = Math.round(weight * 0.4);
      message = `İçerik kısa: ${w} kelime.`;
      tip = 'En az 300, ideali 600+ kelimeye çıkarın; örnekler, SSS veya adımlarla destekleyin.';
      status = 'warn';
    } else {
      message = w > 0 ? `İçerik çok kısa: ${w} kelime.` : 'İçerik gövdesi boş.';
      tip = 'En az 300 kelimelik özgün bir metin yazın; kısa duyurularda bağlam ve faydayı açıklayın.';
    }
    checks.push({ id: 'length', label: 'İçerik uzunluğu', weight, earned, status, message, tip });
  }

  // 7) Başlık yapısı (8)
  {
    const weight = 8;
    const headings = blocks.filter((b) => b && b.type === 'heading');
    const longHeading = headings.find((b) => b && b.type === 'heading' && String(b.text || '').trim().length > 80);
    let earned = 0;
    let message: string;
    let tip = '';
    if (headings.length === 0) {
      message = 'İçerikte alt başlık (H2/H3) yok.';
      tip = 'Uzun metni 2–4 alt başlıkla bölün; hem okuyucu hem arama motoru taranabilirliği artar.';
    } else if (longHeading) {
      earned = Math.round(weight * 0.55);
      message = `${headings.length} alt başlık var; biri 80 karakteri aşıyor.`;
      tip = 'Alt başlıkları 80 karakterin altında, kısa ve konu odaklı tutun.';
    } else {
      earned = weight;
      message = `${headings.length} alt başlık içerik yapısını güçlendiriyor.`;
    }
    checks.push({ id: 'headings', label: 'Alt başlık yapısı (H2/H3)', weight, earned, status: statusOf(earned, weight), message, tip });
  }

  // 8) Okunabilirlik (6)
  const sentenceCandidates = bodyText
    .split(SENTENCE_SPLIT)
    .map((part) => part.trim())
    .filter((part) => countWords(part) > 0);
  const sentences = sentenceCandidates.length;
  const totalSentenceWords = sentenceCandidates.reduce((sum, part) => sum + countWords(part), 0);
  const avgSentenceWords = sentences > 0 ? totalSentenceWords / sentences : 0;
  {
    const weight = 6;
    let earned = 0;
    let message: string;
    let tip = '';
    if (sentences === 0) {
      message = 'Ölçülecek cümle yok.';
      tip = 'İçerik metni ekleyin.';
    } else if (avgSentenceWords <= 22) {
      earned = weight;
      message = `Cümleler akıcı: ortalama ${Math.round(avgSentenceWords)} kelime.`;
    } else if (avgSentenceWords <= 30) {
      earned = Math.round(weight * 0.6);
      message = `Cümleler biraz uzun: ortalama ${Math.round(avgSentenceWords)} kelime.`;
      tip = 'Ortalama cümle uzunluğunu 22 kelimenin altına indirin; uzun cümleleri bölün.';
    } else {
      earned = Math.round(weight * 0.2);
      message = `Cümleler çok uzun: ortalama ${Math.round(avgSentenceWords)} kelime.`;
      tip = 'Uzun cümleleri 2–3 kısa cümleye bölün; okuyucu mobilde tarayarak okur.';
    }
    checks.push({ id: 'readability', label: 'Okunabilirlik (cümle uzunluğu)', weight, earned, status: statusOf(earned, weight), message, tip });
  }

  // 9) Kapak görseli (8)
  {
    const weight = 8;
    let earned = 0;
    let message: string;
    let tip = '';
    let status: SeoCheckStatus = 'fail';
    if (!coverUrl) {
      message = 'Kapak görseli yok; yayın için zorunludur.';
      tip = '16:9 yatay bir kapak görseli yükleyin (ideal 1600×900, 10 MB altı). Kapak; sosyal paylaşım kartında ve duyuru listesinde görünür.';
    } else if (coverAlt.length >= 10) {
      earned = weight;
      status = 'pass';
      message = 'Kapak görseli ve açıklayıcı alt metni hazır.';
    } else if (coverAlt.length > 0) {
      earned = Math.round(weight * 0.6);
      message = 'Kapak görseli var; alt metin çok kısa.';
      tip = 'Görselin ne gösterdiğini anlatan en az 10 karakterlik bir alt metin yazın.';
      status = 'warn';
    } else {
      earned = Math.round(weight * 0.5);
      message = 'Kapak görseli var; alt metin boş.';
      tip = 'Kapak için açıklayıcı bir alt metin girin (ör. "Sigo yeni sürüm ekran görüntüsü").';
      status = 'warn';
    }
    checks.push({ id: 'cover', label: 'Kapak görseli ve alt metni', weight, earned, status, message, tip });
  }

  // 10) İçerik görselleri (6)
  {
    const weight = 6;
    let earned = 0;
    let message: string;
    let tip = '';
    let status: SeoCheckStatus = 'warn';
    if (stats.images === 0) {
      earned = Math.round(weight * 0.5);
      message = 'İçerikte ek görsel kullanılmamış.';
      tip = 'Metnin uygun yerine 1–2 destekleyici görsel ekleyin (sürükle-bırak ile istediğiniz konuma taşıyabilirsiniz); her birine alt metni yazın.';
    } else if (stats.imagesMissingAlt === 0) {
      earned = weight;
      message = `${stats.images} içerik görselinin tamamında alt metin var.`;
      status = 'pass';
    } else {
      earned = Math.round(weight * 0.2);
      message = `${stats.images} görselden ${stats.imagesMissingAlt} tanesinin alt metni eksik.`;
      tip = 'Alt metni olmayan görsellere görselin içeriğini anlatan kısa bir açıklama ekleyin.';
    }
    checks.push({ id: 'imageAlt', label: 'İçerik görselleri ve alt metinleri', weight, earned, status, message, tip });
  }

  // 11) Bağlantılar (6)
  {
    const weight = 6;
    let earned = 0;
    let message: string;
    let tip = '';
    let status: SeoCheckStatus = 'warn';
    if (stats.internalLinks >= 1) {
      earned = weight;
      message = `${stats.internalLinks} site içi bağlantı var.`;
      status = 'pass';
    } else if (stats.externalLinks >= 1) {
      earned = Math.round(weight * 0.5);
      message = 'Yalnızca site dışı bağlantı var.';
      tip = 'Bir CTA bloğuyla indirme, özellikler veya duyurular sayfası gibi site içi bir sayfaya bağlantı ekleyin.';
    } else {
      message = 'İçerikte bağlantı yok.';
      tip = 'CTA bloğu ekleyip /tr/indir/ gibi site içi bir sayfaya veya ilgili duyuruya bağlantı verin.';
    }
    checks.push({ id: 'links', label: 'Bağlantılar (site içi öncelikli)', weight, earned, status, message, tip });
  }

  // 12) Odak kelime (8)
  let keywordDensity = 0;
  {
    const weight = 8;
    let earned = 0;
    let message: string;
    let tip = '';
    let status: SeoCheckStatus = 'warn';
    if (!keyword) {
      message = 'Odak kelime girilmedi; anahtar kelime analizi yapılamıyor.';
      tip = 'Duyurunuzun hedeflendiği 1–3 kelimelik arama terimini yazın (ör. "görüntülü sohbet").';
    } else {
      const occurrences = keyword ? bodyText.toLowerCase().split(keyword).length - 1 : 0;
      keywordDensity = stats.words > 0 ? (occurrences * countWords(keyword) * 100) / stats.words : 0;
      const inTitle = title.toLowerCase().includes(keyword);
      const inMeta = metaDescription.toLowerCase().includes(keyword);
      const inFirst = firstBodyText(blocks).toLowerCase().slice(0, 600).includes(keyword);
      const inHeading = blocks.some(
        (b) => b && b.type === 'heading' && String(b.text || '').toLowerCase().includes(keyword),
      );
      const inSlug = slug.toLowerCase().includes(keyword.replace(/\s+/g, '-'));
      const densityOk = keywordDensity >= 0.4 && keywordDensity <= 2.8;
      if (inTitle) earned += 2;
      if (inMeta) earned += 2;
      if (inFirst) earned += 1;
      if (inHeading) earned += 1;
      if (inSlug) earned += 1;
      if (densityOk) earned += 1;
      const missing: string[] = [];
      if (!inTitle) missing.push('başlık');
      if (!inMeta) missing.push('meta açıklama');
      if (!inFirst) missing.push('ilk paragraf');
      if (!inHeading) missing.push('alt başlık');
      if (!inSlug) missing.push('URL');
      if (!densityOk) missing.push(`yoğunluk (%${keywordDensity.toFixed(1)})`);
      if (missing.length === 0) {
        message = `"${keyword}" başlık, meta, ilk paragraf, alt başlık, URL ve yoğunlukta uygun.`;
        status = 'pass';
      } else {
        message = `"${keyword}" şu alanlarda eksik: ${missing.join(', ')}.`;
        tip = 'Odak kelimeyi başlıkta, meta açıklamada ve ilk paragrafta doğal biçimde kullanın; %0,4–2,8 yoğunluk hedefleyin.';
        status = earned >= weight * 0.75 ? 'pass' : earned > 0 ? 'warn' : 'fail';
        if (status === 'pass') tip = '';
      }
    }
    checks.push({ id: 'keyword', label: 'Odak kelime kullanımı', weight, earned, status, message, tip });
  }

  // 13) İçerik zenginliği (6)
  {
    const weight = 6;
    let earned = 0;
    if (stats.lists >= 1) earned += 2;
    if (stats.quotes >= 1) earned += 1;
    if (stats.ctas >= 1) earned += 1;
    if (stats.videos >= 1) earned += 1;
    if (stats.paragraphs >= 3) earned += 1;
    const missing: string[] = [];
    if (stats.lists < 1) missing.push('madde listesi');
    if (stats.quotes < 1) missing.push('alıntı');
    if (stats.ctas < 1) missing.push('CTA butonu');
    if (stats.videos < 1) missing.push('video');
    if (stats.paragraphs < 3) missing.push('en az 3 paragraf');
    const message =
      missing.length === 0
        ? 'İçerik liste, alıntı, CTA ve medya ile zenginleştirilmiş.'
        : `Zenginleştirme önerileri: ${missing.join(', ')}.`;
    checks.push({
      id: 'richness',
      label: 'İçerik zenginliği',
      weight,
      earned,
      status: statusOf(earned, weight),
      message,
      tip: missing.length ? 'İçeriğe madde listesi, alıntı veya buton (CTA) blokları ekleyerek okunabilirliği ve etkileşimi artırın.' : '',
    });
  }

  const totalWeight = checks.reduce((sum, check) => sum + check.weight, 0);
  const earnedTotal = checks.reduce((sum, check) => sum + check.earned, 0);
  const score = Math.max(0, Math.min(100, Math.round((earnedTotal / Math.max(1, totalWeight)) * 100)));
  const level: SeoResult['level'] =
    score >= 80
      ? { key: 'great', label: 'Mükemmel' }
      : score >= 60
        ? { key: 'good', label: 'İyi' }
        : score >= 40
          ? { key: 'ok', label: 'Geliştirilmeli' }
          : { key: 'weak', label: 'Zayıf' };

  return {
    score,
    level,
    checks,
    stats: {
      words: stats.words,
      characters: stats.characters,
      headings: stats.headings,
      paragraphs: stats.paragraphs,
      images: stats.images,
      imagesMissingAlt: stats.imagesMissingAlt,
      internalLinks: stats.internalLinks,
      externalLinks: stats.externalLinks,
      lists: stats.lists,
      quotes: stats.quotes,
      ctas: stats.ctas,
      videos: stats.videos,
      sentences,
      avgSentenceWords,
      keywordDensity,
    },
  };
}
