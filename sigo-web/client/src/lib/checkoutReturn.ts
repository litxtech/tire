/**
 * Ödeme sayfasından koparılan ziyaretçiyi geri götürmek için niyet taşınması.
 *
 * /coins veya /vip adresine gelen kullanıcı oturumu yoksa kayıt ekranına düşüyor.
 * Kayıt e-posta doğrulaması ya da sosyal giriş turu gerektirdiğinden adres çubuğu
 * değişiyor ve kullanıcı Coins sayfasını kendisi yeniden bulmak zorunda kalıyordu.
 *
 * İki kanal kullanılır, çünkü ikisinin de tek başına yetmediği an var:
 *  - `?next=` sorgu parametresi: kayıt → doğrulama → ödeme zincirini taşır ve
 *    `PublicOnly` gibi render sırasında çalışan yönlendirmelerle yarışmaz.
 *  - sessionStorage işareti: Supabase'in OAuth `redirectTo` adresi sabit olduğu için
 *    sosyal giriş turunda sorgu parametresi taşınmaz; tek istemlik işaret sekmeyle
 *    birlikte düşer.
 *
 * Yalnızca ödeme sayfaları hedef olarak kabul edilir; böylece işaret rastgele bir
 * yola yönlendirme aracı olmaz.
 */

const RETURN_KEY = 'sigo:checkoutReturnPath';
export const PENDING_PAYMENT_KEY = 'sigo:pendingCoinPayment';

export function paymentReturnId(search: URLSearchParams): string | null {
  const id = search.get('payment_id');
  return id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ? id : null;
}

export function isPaymentReturn(search: URLSearchParams): boolean {
  return ['success', 'cancelled'].includes(search.get('checkout') ?? '');
}
/** CoinsPage'in ödeme sonrası uygulamaya dönüş köprüsü için kullandığı işaret. */
const CAME_FROM_APP_KEY = 'sigo:coinsCameFromApp';

/** Profil tamamlama duvarının dışında tutulan, doğrudan paraya giden yollar. */
export const CHECKOUT_PATHS: readonly string[] = ['/coins', '/vip'];

export function isCheckoutPath(path: string): boolean {
  return CHECKOUT_PATHS.includes(path);
}

/**
 * Adres çubuğundaki `?next=` değerini okur. Liste dışı/herhangi bir değer
 * yok sayılır; böylece parametre açık yönlendirme (open redirect) malzemesi olmaz.
 */
export function checkoutTargetFromSearch(search: string): string | null {
  const raw = new URLSearchParams(search).get('next');
  return raw && isCheckoutPath(raw) ? raw : null;
}

/** `?next=` bağlamı: ödeme yolu için taşınır, diğerlerinde boş döner. */
export function checkoutSearch(path: string): string {
  return isCheckoutPath(path) ? `?next=${encodeURIComponent(path)}` : '';
}

/**
 * OAuth turu için niyeti sekme ömrü boyunca sakla; ödeme yolu değilse dokunma.
 *
 * `?from=app` tek istemlik bir sorgu parametresi ve sayfa yeniden açıldığında
 * kayboluyor: uygulamadan gelip oturumu olmayan kullanıcı ödeme sonrası dönüş
 * köprüsünü göremiyordu, bu yüzden işareti de buraya aktarıyoruz.
 */
export function rememberCheckoutReturn(path: string, search = ''): void {
  if (!isCheckoutPath(path)) return;
  try {
    window.sessionStorage.setItem(RETURN_KEY, path);
    const params = new URLSearchParams(search);
    const paymentId = paymentReturnId(params);
    if (path === '/coins' && isPaymentReturn(params) && paymentId) {
      window.sessionStorage.setItem(PENDING_PAYMENT_KEY, paymentId);
    }
    if (params.get('from') === 'app' || params.has('seller_order')) {
      window.sessionStorage.setItem(CAME_FROM_APP_KEY, '1');
    }
  } catch {
    // Depolama kapalıysa kullanıcı ödeme sayfasını elle bulur; akış bozulmaz.
  }
}

/** Saklanan ödeme yolu varsa döndürür ve tüketir (bir kez kullanılır). */
export function takeCheckoutReturn(): string | null {
  try {
    const value = window.sessionStorage.getItem(RETURN_KEY);
    if (!value) return null;
    window.sessionStorage.removeItem(RETURN_KEY);
    return isCheckoutPath(value) ? value : null;
  } catch {
    return null;
  }
}

/** Sekme işaretini tüketmeden sil; ödeme sayfasına ulaşıldığında kullanılır. */
export function clearCheckoutReturn(): void {
  try {
    window.sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Depolama kapalıysa zaten saklanan bir şey yok demektir.
  }
}

/**
 * Kayıt/giriş/doğrulama sayfalarının ortak varış adresi: önce URL'deki niyet,
 * sonra OAuth turundan kalan sekme işareti, o da yoksa Discover.
 */
export function authLandingPath(search: string): string {
  return checkoutTargetFromSearch(search) ?? takeCheckoutReturn() ?? '/discover';
}
