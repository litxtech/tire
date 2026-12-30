/**
 * Kullanıcı aktivite istatistiklerinin ortak biçimi.
 *
 * Sunucu üç yüzeyde de aynı alan adlarını döner (`my_activity_stats`,
 * `agency_join_requests.rows[]`, `agency_creator_memberships_list[]`), bu
 * yüzden tek ara-çeviri yeter: ekranda görünen dakika/sayı, ajans sahibinin
 * başvuruda gördüğü sayıyla aynı kaynaktan gelir.
 */
export interface ActivityStats {
  /** Son 30 günde gelen (üretici tarafı) görüşme sayısı. */
  calls30d: number;
  /** Son 30 günde gelen görüşmelerin dakikası (tam sayı). */
  minutes30d: number;
  callsAll: number;
  minutesAll: number;
  /** Kişinin aradığı görüşmeler: harcama tarafı, yalnızca kendi profilinde. */
  callsMade30d: number;
  minutesMade30d: number;
  stories30d: number;
  /** Silinmemiş, yani gerçekten paylaşılmış hikâyelerin toplamı. */
  storiesAll: number;
  /** Şu an tray'de duran (süresi geçmemiş) hikâyeler. */
  storiesActive: number;
  lives30d: number;
  liveMinutes30d: number;
  livesAll: number;
  liveMinutesAll: number;
  /** Tek bir yayında ulaşılan en yüksek eşzamanlı izleyici. */
  livePeakViewers: number;
  /**
   * Sunucu bu satırda istatistik alanlarını gerçekten gönderdi mi?
   *
   * Migration canlıya alınmadan önce ajans ekranları eski biçimi okur ve her
   * alan eksik kalır; `available` yoksa "0 dakika" gibi okunur, bu yüzden
   * bölüm hiç çizilmez.
   */
  available: boolean;
}

/** Sunucu boş alan dönebilir; null/undefined/numeric-string hepsi sıfıra döner. */
function num(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/** Tablo satırında snapshot alanlarının taşıyıcısı olan iki alan var mı? */
export function hasActivityStats(row: Record<string, unknown> | null | undefined): boolean {
  const source = row ?? {};
  return source.stories_all !== undefined && source.live_minutes_all !== undefined;
}

/** Ham satırı (jsonb veya tablo satırı) ekran biçimine çevirir. */
export function mapActivityStats(row: Record<string, unknown> | null | undefined): ActivityStats {
  const source = row ?? {};
  return {
    calls30d: num(source.calls_30d),
    minutes30d: num(source.minutes_30d),
    callsAll: num(source.calls_all),
    minutesAll: num(source.minutes_all),
    callsMade30d: num(source.calls_made_30d),
    minutesMade30d: num(source.minutes_made_30d),
    stories30d: num(source.stories_30d),
    storiesAll: num(source.stories_all),
    storiesActive: num(source.stories_active),
    lives30d: num(source.lives_30d),
    liveMinutes30d: num(source.live_minutes_30d),
    livesAll: num(source.lives_all),
    liveMinutesAll: num(source.live_minutes_all),
    livePeakViewers: num(source.live_peak_viewers),
    available: hasActivityStats(source),
  };
}
