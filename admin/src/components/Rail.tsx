import { Link } from 'react-router-dom';
import type { Rail, RailItem } from '../lib/command';
import { formatNumber, relativeTime } from '../lib/format';

/**
 * Yana kaydırmalı avatar rayı.
 *
 * Yöneticinin "tıkla ve karar ver" akışı: her kartta gerçek avatar, isim ve tek
 * cümlelik sebep yazar. Kartın kendisi kişi dosyasına gider; ray başlığındaki
 * sayı yüklenen kart adedini gösterir.
 */

function metricText(item: RailItem): string | null {
  if (item.metric === null || item.metric === undefined) return null;
  switch (item.metric_kind) {
    case 'coins':
      return `${formatNumber(item.metric)} coin`;
    case 'usd':
      return `${formatNumber(item.metric)} $`;
    case 'minutes':
      return `${item.metric} dk`;
    case 'count':
      return formatNumber(item.metric);
    default:
      return item.metric ? formatNumber(item.metric) : null;
  }
}

function Avatar({ item, size = 44 }: { item: RailItem; size?: number }) {
  if (item.avatar) {
    return (
      <img
        src={item.avatar}
        alt=""
        loading="lazy"
        className="rail-avatar"
        style={{ width: size, height: size }}
      />
    );
  }
  const initial = (item.name ?? item.username ?? '?').trim().slice(0, 1).toUpperCase();
  return (
    <span className={`rail-avatar placeholder ${item.deleted ? 'deleted' : ''}`} style={{ width: size, height: size }}>
      {initial}
    </span>
  );
}

/**
 * Kartın gideceği sayfa. Raydaki her avatar, yöneticinin o karar için zaten
 * kullandığı uzman sayfaya gider: şikâyet → ilgili şikâyet, ülke → o ülkenin
 * kullanıcıları. Destek kutusu panelden kaldırıldığı için destek rayı kişi
 * dosyasına düşer. Liste sayfası olmayan her şey kişi dosyasına
 * (`/users/:id`) düşer; dosya silinmiş hesaplarda arşiv kimliğini de gösterir.
 */
function personTarget(rail: Rail, item: RailItem): string | null {
  if (rail.key === 'complaints' && item.report_id) return `/reports?report=${item.report_id}`;
  /**
   * Silinen hesap kartı doğrudan silinme kaydına gider: orijinal e-posta, kayıt
   * tarihi ve görsel yedekleri yalnızca arşivde durur. Yönetici silmesiyle kendi
   * silmesi ayrı ekranlarda tutulur.
   */
  if (rail.key === 'deleted' && item.user_id) {
    return item.origin === 'admin'
      ? `/deleted-users?u=${item.user_id}`
      : `/self-deleted-users?u=${item.user_id}`;
  }
  if (!item.user_id) return null;
  return `/users/${item.user_id}`;
}

function RailCard({ item, rail }: { item: RailItem; rail: Rail }) {
  const title = item.name?.trim() || item.username?.trim() || 'Adsız hesap';
  const metric = metricText(item);
  const isCountry = Boolean(item.country_code && !item.user_id);
  const stacked = (item.avatars ?? []).slice(0, 3);

  if (isCountry) {
    return (
      <Link to={`/users?country=${item.country_code}`} className="rail-card country">
        <span className="rail-stack">
          {stacked.length > 0 ? (
            stacked.map((entry, index) =>
              entry.avatar ? (
                <img
                  key={entry.user_id ?? index}
                  src={entry.avatar}
                  alt=""
                  loading="lazy"
                  className="rail-avatar stacked"
                  style={{ width: 34, height: 34, marginLeft: index === 0 ? 0 : -14 }}
                />
              ) : (
                <span
                  key={entry.user_id ?? index}
                  className="rail-avatar placeholder stacked"
                  style={{ width: 34, height: 34, marginLeft: index === 0 ? 0 : -14 }}
                >
                  {(entry.username ?? '?').slice(0, 1).toUpperCase()}
                </span>
              )
            )
          ) : (
            <span className="rail-flag">{item.flag ?? '🌍'}</span>
          )}
        </span>
        <strong className="rail-title">{`${item.flag ?? ''} ${title}`.trim()}</strong>
        <span className="rail-label">{item.label ?? `${formatNumber(item.metric ?? 0)} kullanıcı`}</span>
        <span className="rail-sub">{item.sub ?? ''}</span>
      </Link>
    );
  }

  const target = personTarget(rail, item) ?? '#';

  return (
    <Link to={target} className="rail-card" tabIndex={target === '#' ? -1 : 0}>
      <span className="rail-avatar-wrap">
        <Avatar item={item} />
        {item.deleted ? <span className="rail-badge danger" title="Hesap silinmiş">✕</span> : null}
        {item.risk && Number(item.risk) >= 60 ? <span className="rail-badge risk">{item.risk}</span> : null}
      </span>
      <strong className="rail-title">{title}</strong>
      {item.label ? <span className="rail-label">{item.label}</span> : null}
      {item.body ? <span className="rail-body">{item.body}</span> : null}
      <span className="rail-foot">
        {metric ? <b className="rail-metric">{metric}</b> : null}
        {!metric && item.ts ? <span className="rail-time">{relativeTime(item.ts)}</span> : null}
      </span>
      {item.sub ? <span className="rail-sub">{item.sub}</span> : null}
    </Link>
  );
}

export function RailStrip({
  rail,
  loading = false,
  emptyText = 'Şu anda bu listede kimse yok.',
  seeAllTo,
  seeAllLabel = 'Tümü',
}: {
  rail: Rail;
  loading?: boolean;
  emptyText?: string;
  seeAllTo?: string | null;
  seeAllLabel?: string;
}) {
  const items = rail.items ?? [];
  return (
    <section className="rail-strip">
      <header className="rail-head">
        <h2>
          {rail.title}
          {items.length > 0 ? <span className="rail-count">{items.length}</span> : null}
        </h2>
        {rail.hint ? <p className="rail-hint">{rail.hint}</p> : null}
        {seeAllTo && items.length > 0 ? (
          <Link className="rail-see-all" to={seeAllTo}>
            {seeAllLabel}
          </Link>
        ) : null}
      </header>
      {loading && items.length === 0 ? (
        <div className="rail-scroll">
          {[0, 1, 2, 3, 4].map((key) => (
            <div key={key} className="rail-card skeleton" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rail-empty">{emptyText}</div>
      ) : (
        <div className="rail-scroll">
          {items.map((item, index) => (
            <RailCard key={`${item.user_id ?? item.country_code ?? item.case_id ?? index}`} item={item} rail={rail} />
          ))}
        </div>
      )}
    </section>
  );
}
