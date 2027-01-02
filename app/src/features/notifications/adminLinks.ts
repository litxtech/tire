/**
 * Yönetici bildirimlerindeki web paneline özel bağlantıları mobilde karşılığı
 * olan ekranlara çevirir. Sunucudaki tetikleyiciler bazı bildirimlerin
 * `deep_link` alanını yalnızca web yönetim panelinde bulunan rotalara yazar;
 * bu rotalar mobilde olmadığı için dokunuş "Unmatched Route" (güncelleme
 * ekranı) kapısına düşüyordu. Burada tek adımda uygulama içi hedefe çevrilir:
 *  - `/admin/official?conversation=…`, `/admin/support*` → `/destek*`
 *    (destek kutusu uygulama içi Mesajlar > Destek ekranına taşındı)
 *  - `/admin/device-accounts?tab=call-banned…` / `?tab=auto-banned…` →
 *    `/admin/auto-bans?tab=call|device` (otomatik ban ekranı; `case` korunur)
 *  - `/admin/device-accounts` (diğer sekmeler) → `/admin/problems?tab=all`
 *  - `/admin/problem-accounts` → `/admin/problems`
 *  - `/admin/sellers?seller=…&conversation=…` → `/fastcoin/<satıcı>/<sohbet>`
 *    (satıcı ya da sohbet eksikse `/destek?channel=fastcoin`)
 */

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function queryValue(link: string, key: string): string | null {
  const queryStart = link.indexOf('?');
  if (queryStart < 0) return null;
  const hashStart = link.indexOf('#', queryStart);
  const query = link.slice(queryStart + 1, hashStart < 0 ? undefined : hashStart);
  for (const part of query.split('&')) {
    const [rawKey, ...rest] = part.split('=');
    if (!rawKey || safeDecode(rawKey) !== key) continue;
    const value = rest.join('=');
    return value ? safeDecode(value) : null;
  }
  return null;
}

export function normalizeAdminDeepLink(link: string): string {
  const trimmed = link.trim();
  const pathEnd = trimmed.search(/[?#]/);
  const pathname = (pathEnd < 0 ? trimmed : trimmed.slice(0, pathEnd)).replace(/\/+$/, '');
  const query = pathEnd < 0 ? '' : trimmed.slice(pathEnd);
  if (pathname === '/admin/official' || pathname === '/admin/official/thread') {
    const conversation = queryValue(trimmed, 'conversation');
    return conversation
      ? `/destek/official?conversation=${encodeURIComponent(conversation)}`
      : '/destek';
  }
  if (pathname === '/admin/support') {
    return `/destek${query}`;
  }
  if (pathname === '/admin/support/official') {
    const conversation = queryValue(trimmed, 'conversation');
    return conversation
      ? `/destek/official?conversation=${encodeURIComponent(conversation)}`
      : '/destek/official';
  }
  if (pathname === '/admin/support/ticket') {
    const ticket = queryValue(trimmed, 'ticket');
    return ticket ? `/destek/ticket?ticket=${encodeURIComponent(ticket)}` : '/destek/ticket';
  }
  if (pathname === '/admin/device-accounts') {
    // Web'deki "Aynı Cihazdaki Hesaplar" ekranı; otomatik ban sekmeleri mobildeki
    // Otomatik Banlananlar ekranına, diğer sekmeler Sorunlu hesaplar listesine düşer.
    const tab = queryValue(trimmed, 'tab');
    const caseId = queryValue(trimmed, 'case');
    if (tab === 'call-banned' || tab === 'auto-banned') {
      const mobileTab = tab === 'auto-banned' ? 'device' : 'call';
      const query = `tab=${mobileTab}${
        caseId ? `&case=${encodeURIComponent(caseId)}` : ''
      }`;
      return `/admin/auto-bans?${query}`;
    }
    return '/admin/problems?tab=all';
  }
  if (pathname === '/admin/problem-accounts') {
    return '/admin/problems';
  }
  if (pathname === '/admin/sellers') {
    const sellerId = queryValue(trimmed, 'seller');
    const conversationId = queryValue(trimmed, 'conversation');
    if (sellerId && conversationId) {
      return `/fastcoin/${encodeURIComponent(sellerId)}/${encodeURIComponent(conversationId)}`;
    }
    return '/destek?channel=fastcoin';
  }
  if (pathname === '/admin/info-requests') {
    // Kripto / WhatsApp gönderim bildirimleri doğrudan rehber sekmesine
    // (`?tab=directory&request=<id>`) gider; mobil ekran da aynı adı taşır.
    const tab = queryValue(trimmed, 'tab');
    const requestId = queryValue(trimmed, 'request');
    if (tab !== 'directory') return '/admin/info-requests';
    return requestId
      ? `/admin/info-requests?tab=directory&request=${encodeURIComponent(requestId)}`
      : '/admin/info-requests?tab=directory';
  }
  return trimmed;
}
