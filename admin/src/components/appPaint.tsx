import { type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { Icon } from './icons';
import { elementLabel, type ResolvedElement } from '../lib/layoutCatalog';
import sigoLogo from '../assets/sigo-logo.png';

/**
 * Uygulamanın gerçek çizimi (paylaşımlı katman).
 *
 * Özellik Kontrolündeki "canlı telefon" ile Yerleşim Stüdyosundaki canvas aynı
 * boyayı kullanır: aynı sınıf adları, aynı etiketler, aynı kartlar. Böylece
 * yönetici stüdyoda gördüğü şeyle kullanıcıda gördüğü şey arasında seçim yapmaz
 * — fark yalnızca sürükleme kabuğudur.
 *
 * Çizim, uygulamanın bileşenlerinden okunarak birebir kurulur: marka logosu
 * (36×29 görsel), altın STAR hapı, menekşe coin çipi, 36px yuvarlak hızlı
 * kısayollar, kapakta 38px koyu cam düğmeler ve ETİKETİ OLMAYAN 54px sekme
 * kapsülü. Sekme adları uygulamada yalnızca erişilebilirlik etiketidir; bu
 * yüzden stüdyoda varsayılan olarak gizlidir, "Bölge adları" açılınca yazar.
 */

interface Look {
  /** Uygulamanın ekranda gösterdiği metin (katalog adı değil). */
  label: string;
  icon?: string;
  /** Stil sınıfı seçimi: çip, kart, şerit, ikon düğmesi… */
  tone:
    | 'brand'
    | 'star'
    | 'coin'
    | 'quick'
    | 'banner'
    | 'announce'
    | 'segment'
    | 'rail'
    | 'header'
    | 'card'
    | 'search'
    | 'stories'
    | 'category'
    | 'livechip'
    | 'activity'
    | 'mostsearched'
    | 'callbtn'
    | 'callend'
    | 'callcoin'
    | 'callchat'
    | 'callgift';
}

/** Öğe anahtarı → uygulamadaki görünüm. Yeniden adlandırılabilir öğelerde etiket yerini alabilir. */
const LOOK: Record<string, Look> = {
  // Alt menü: uygulamada simge yoksa madalyonun içi boş kalırdı; glifler Ionicons
  // karşılıklarıyla aynı anlamı taşır (pusula, ızgara, artı, sohbet, kişi).
  'tab.discover': { label: 'Keşfet', icon: 'compass', tone: 'card' },
  'discover.tab_feed': { label: 'Akış', icon: 'feed', tone: 'card' },
  'discover.create_post': { label: 'Paylaş', icon: 'plus', tone: 'card' },
  'tab.messages': { label: 'Mesajlar', icon: 'chat', tone: 'card' },
  'tab.agency': { label: 'Ajans', icon: 'agency', tone: 'card' },
  'tab.profile': { label: 'Profil', icon: 'person', tone: 'card' },

  'discover.brand': { label: 'Sigo', tone: 'brand' },
  'discover.star': { label: 'STAR', icon: 'official', tone: 'star' },
  'discover.support': { label: 'Destek', icon: 'support', tone: 'quick' },
  'discover.whatsapp': { label: 'WhatsApp', icon: 'chat', tone: 'quick' },
  'discover.coin_chip': { label: '1.250', tone: 'coin' },
  'discover.wealth': { label: 'Zenginler', icon: 'trophy', tone: 'quick' },
  'discover.world_clock': { label: 'Dünya saati', icon: 'localization', tone: 'quick' },
  'discover.gifts': { label: 'Hediyeler', icon: 'gift', tone: 'quick' },
  'tab.notifications': { label: 'Bildirimler', icon: 'bell', tone: 'quick' },
  'discover.campaign_banner': { label: 'Davet et, coin kazan', icon: 'cta', tone: 'banner' },
  'discover.platform_oversight': { label: 'Platform sahibi denetimde', icon: 'shield', tone: 'announce' },
  'discover.agency_tab': { label: 'Ajanslarla kazan', icon: 'agency', tone: 'segment' },
  'discover.country_chips': { label: 'Ülkeler', icon: 'filter', tone: 'rail' },
  'discover.most_searched': { label: 'En Sevilenler', icon: 'search', tone: 'mostsearched' },
  'discover.search': { label: 'Kişi, ajans ya da etiket ara…', icon: 'search', tone: 'search' },
  'discover.stories_tray': { label: 'Hikâyeler', tone: 'stories' },
  'discover.category_all': { label: 'Tümü', icon: 'feed', tone: 'category' },
  'discover.live_chip': { label: 'Yayın aç', icon: 'live', tone: 'livechip' },
  'discover.category_video': { label: 'Video', icon: 'video', tone: 'category' },
  'discover.category_photo': { label: 'Fotoğraf', icon: 'image', tone: 'category' },
  'discover.category_popular': { label: 'Popüler', icon: 'flame', tone: 'category' },
  'discover.category_private': { label: 'Özel', icon: 'lock', tone: 'category' },

  'profile.invite': { label: 'Davet et', icon: 'gift', tone: 'header' },
  'profile.support': { label: 'Destek', icon: 'support', tone: 'header' },
  'profile.admin': { label: 'Yönetim', icon: 'shield', tone: 'header' },
  'profile.preview_card': { label: 'Önizle', icon: 'eye', tone: 'header' },
  'profile.settings': { label: 'Ayarlar', icon: 'settings', tone: 'header' },
  'profile.wallet': { label: 'Cüzdan', icon: 'wallet', tone: 'card' },
  'profile.quick_grid': { label: 'Hızlı erişim', icon: 'activity', tone: 'card' },
  'profile.private_photos': { label: 'Özel vitrin', icon: 'lock', tone: 'card' },
  'profile.level_card': { label: 'Seviye', icon: 'frames', tone: 'card' },
  'profile.stats_strip': { label: 'İstatistik', icon: 'activity', tone: 'card' },
  'profile.activity_stats': { label: 'Hareketlerim', icon: 'activity', tone: 'activity' },
  'profile.star_section': { label: 'SIGO STAR', icon: 'official', tone: 'card' },

  // Görüntülü görüşme kontrolleri (canlı call ekranının aynası).
  'call.coin': { label: '1.250 coin', icon: 'wallet', tone: 'callcoin' },
  'call.minimize': { label: 'Küçült', icon: 'chevronDown', tone: 'callbtn' },
  'call.report': { label: 'Bildir', icon: 'reports', tone: 'callbtn' },
  'call.flip': { label: 'Kamera çevir', icon: 'camera', tone: 'callbtn' },
  'call.camera': { label: 'Kamera', icon: 'video', tone: 'callbtn' },
  'call.end': { label: 'Görüşmeyi bitir', icon: 'calls', tone: 'callend' },
  'call.chat_input': { label: 'Mesaj yaz…', icon: 'chat', tone: 'callchat' },
  'call.voice': { label: 'Sesli mesaj', icon: 'recording', tone: 'callbtn' },
  'call.gift': { label: 'Hediye', icon: 'gift', tone: 'callgift' },
};

export const COUNTRY_CHIPS = ['Tümü', 'Türkiye', 'Almanya', 'Hollanda', 'ABD', 'İngiltere', 'Azerbaycan'];
export const QUICK_TILES = [
  { label: 'Coin al', icon: 'wallet' },
  { label: 'Görevler', icon: 'tasks' },
  { label: 'VIP', icon: 'pricing' },
  { label: 'Hediyeler', icon: 'gift' },
];
export const FEED_PEOPLE = [
  { name: 'Ayşe', age: 24, price: 120, online: true, tone: 'a', star: true },
  { name: 'Mehmet', age: 31, price: 80, online: false, tone: 'b', star: false },
  { name: 'Zeynep', age: 27, price: 150, online: true, tone: 'c', star: true },
  { name: 'Can', age: 29, price: 60, online: true, tone: 'd', star: false },
];

export const AVATAR_KEY = 'profile.avatar';

/** Uygulamanın ekranda yazdığı etiket (denetçi başlığı ve ipuçları da bunu kullanır). */
export function appLabel(resolved: ResolvedElement): string {
  const { element, node } = resolved;
  const look = LOOK[element.key];
  const custom = element.renamable ? elementLabel(element, node) : '';
  return custom && node?.labelTr ? custom : (look?.label ?? elementLabel(element, node));
}

export interface AppPaintProps {
  resolved: ResolvedElement;
  /** Seçili öğe halkası. */
  selected?: boolean;
  /** Serbest katman: kutuyu tam doldurur. */
  boxed?: boolean;
  /** Alt menüde hangi sekme aktif çizilsin. */
  activeTab?: string;
  /** Verilirse öğe dokunulabilir olur (Özellik Kontrolü). Verilmezse salt görseldir. */
  onPick?: (elementKey: string) => void;
  /** Dokunma ipucu; verilmezse sürükleme ipucu kullanılır. */
  hint?: string;
  /**
   * Etiket anotasyonu: uygulamada yalnızca erişilebilirlik etiketi olan sekme ve
   * kapak düğmesi adları, stüdyoda küçük yazı olarak görünür.
   */
  labels?: boolean;
}

/** Tek bir yerleşim öğesini, uygulamanın bileşeni gibi çizer. */
export function AppPaint({
  resolved,
  selected = false,
  boxed = false,
  activeTab = 'tab.discover',
  onPick,
  hint,
  labels = false,
}: AppPaintProps) {
  const key = resolved.element.key;
  const look = LOOK[key];
  const label = appLabel(resolved);
  const tone = look?.tone ?? 'card';
  const interactive = Boolean(onPick);
  const state = selected ? ' is-selected' : '';
  const title = hint ?? `${label} — ${interactive ? 'dokun' : 'basılı tut, sürükle'}`;
  const tap = interactive ? { onClick: () => onPick?.(key) } : { tabIndex: -1 };
  const shape = boxed ? ' boxed' : '';
  const named = labels ? ' has-label' : '';

  if (key.startsWith('call.')) {
    const factor = resolved.size === 'sm' ? 0.82 : resolved.size === 'lg' ? 1.2 : 1;
    const callShape =
      resolved.shape && resolved.shape !== 'default' ? ` as-call-shape-${resolved.shape}` : '';
    const callSize = ` as-call-size-${resolved.size ?? 'md'}`;
    const box = (base: number) => {
      if (boxed) return undefined;
      const dim = Math.round(base * factor);
      let borderRadius = Math.round(dim / 2);
      if (resolved.shape === 'circle' || resolved.shape === 'pill') borderRadius = 999;
      else if (resolved.shape === 'compact') borderRadius = 12;
      return { width: dim, height: dim, borderRadius };
    };

    if (key === 'call.coin') {
      const padV = Math.round(8 * factor);
      const padH = Math.round(12 * factor);
      return (
        <button
          type="button"
          className={`as-call-coin${state}${shape}${callShape}${callSize}`}
          {...tap}
          title={title}
          style={
            boxed
              ? undefined
              : {
                  padding: `${padV}px ${padH}px`,
                  gap: Math.round(6 * factor),
                  fontSize: Math.round(13 * factor),
                }
          }
        >
          <span className="as-call-coin-dot" />
          <strong>1.250</strong>
          <em>coin</em>
          <span className="as-call-coin-plus">+</span>
        </button>
      );
    }

    if (key === 'call.chat_input') {
      return (
        <button
          type="button"
          className={`as-call-chat${state}${shape}${callShape}${callSize}`}
          {...tap}
          title={title}
          style={
            boxed
              ? undefined
              : {
                  height: Math.round(44 * factor),
                  paddingLeft: Math.round(14 * factor),
                  paddingRight: Math.round(7 * factor),
                  gap: Math.round(8 * factor),
                  fontSize: Math.round(12.5 * factor),
                }
          }
        >
          <Icon name="chat" size={Math.round(17 * factor)} />
          <span className="as-call-chat-text">Mesaj yaz…</span>
          <span className="as-call-chat-send">
            <Icon name="chevronRight" size={Math.round(13 * factor)} />
          </span>
        </button>
      );
    }

    const base =
      key === 'call.end'
        ? 48
        : key === 'call.voice' || key === 'call.gift'
          ? 48
          : key === 'call.minimize'
            ? 36
            : key === 'call.report'
              ? 32
              : 44;
    const iconBase =
      key === 'call.end'
        ? 20
        : key === 'call.voice' || key === 'call.gift'
          ? 19
          : key === 'call.minimize'
            ? 19
            : key === 'call.report'
              ? 14
              : 18;
    const extras =
      key === 'call.end'
        ? ' as-call-end'
        : key === 'call.gift'
          ? ' as-call-gift'
          : key === 'call.report'
            ? ' as-call-report'
            : key === 'call.minimize'
              ? ' as-call-minimize'
              : key === 'call.voice'
                ? ' as-call-voice'
                : '';
    return (
      <button
        type="button"
        className={`as-call-btn${extras}${state}${shape}${callShape}${callSize}`}
        {...tap}
        title={title}
        style={box(base)}
      >
        <Icon name={look?.icon ?? 'calls'} size={Math.round(iconBase * factor)} />
        {key === 'call.voice' ? <span className="as-call-voice-badge">5</span> : null}
      </button>
    );
  }

  if (tone === 'brand') {
    // Uygulamanın marka satırı yalnız logodur (36×29); yaş mührü yanında durur.
    return (
      <span className={`as-brand${state}`} {...tap} title={title}>
        <img className="as-brand-logo" src={sigoLogo} alt="Sigo" />
        <em>18+</em>
      </span>
    );
  }

  if (tone === 'rail') {
    return (
      <div className={`as-rail-wrap${state}`} onClick={onPick ? () => onPick(key) : undefined} role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : -1} title={title}>
        {COUNTRY_CHIPS.map((chip, position) => (
          <button type="button" key={chip} className={`as-rail-chip${position === 0 ? ' active' : ''}`} tabIndex={-1}>
            {position === 0 ? <Icon name="localization" size={14} /> : null}
            {chip}
          </button>
        ))}
      </div>
    );
  }

  if (tone === 'banner') {
    // CampaignBannerPill: 36px hap — 22px ikon diski, rozet, kayan başlık/altbaşlık,
    // CTA hapı, chevron ve altında 2px ilerleme çizgisi. Kart DEĞİLDİR.
    return (
      <span className={`as-banner${state}${shape}`} {...tap} title={title}>
        <span className="as-banner-icon">
          <Icon name={look?.icon ?? 'cta'} size={13} />
        </span>
        <span className="as-banner-viewport">
          <span className="as-banner-text">
            <b className="as-banner-badge">Fırsat</b>
            <strong>{label}</strong>
            <em>Her davet 80 coin · sınırlı süre</em>
          </span>
        </span>
        <span className="as-banner-cta">İncele</span>
        <Icon name="chevronRight" size={13} />
        <i className="as-banner-progress">
          <i />
        </i>
      </span>
    );
  }

  if (tone === 'announce') {
    // AnnouncementBanner: 52px gradyan kart — 26px ikon diski, kategori rozeti,
    // tek satır başlık, okunmamış sayacı ve chevron.
    return (
      <span className={`as-announce${state}${shape}`} {...tap} title={title}>
        <span className="as-announce-icon">
          <Icon name={look?.icon ?? 'announcement'} size={15} />
        </span>
        <span className="as-announce-tag">Duyuru</span>
        <strong>{label}</strong>
        <span className="as-announce-count">2 yeni</span>
        <Icon name="chevronRight" size={15} />
      </span>
    );
  }

  if (tone === 'segment') {
    // AgencySurfaceToggle: iki segmentli ince track — "Kişiler" / "Ajanslar".
    return (
      <span className={`as-seg${state}${shape}`} {...tap} title={title}>
        <span className="as-seg-item">
          <Icon name="flame" size={13} />
          Kişiler
        </span>
        <span className="as-seg-item active">
          <Icon name="agency" size={13} />
          Ajanslar
        </span>
      </span>
    );
  }

  if (tone === 'search') {
    // Akış görünümünün üstündeki arama satırı.
    return (
      <div
        className={`as-searchbar${state}${shape}`}
        onClick={onPick ? () => onPick(key) : undefined}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : -1}
        title={title}
      >
        <Icon name="search" size={15} />
        <span>{label}</span>
      </div>
    );
  }

  if (tone === 'stories') {
    // Akış görünümünün hikâye avatarları rayı.
    const stories = ['Sen', 'Ayşe', 'Mehmet', 'Zeynep', 'Can'];
    return (
      <div
        className={`as-storytray${state}${shape}`}
        onClick={onPick ? () => onPick(key) : undefined}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : -1}
        title={title}
      >
        {stories.map((name, index) => (
          <span className="as-story-item" key={name}>
            <span className={`as-story-ring${index === 0 ? ' mine' : ''}`}>
              <i>{name[0]}</i>
              {index === 0 ? <b>+</b> : null}
            </span>
            <em>{name}</em>
          </span>
        ))}
      </div>
    );
  }

  if (tone === 'category') {
    // Akış görünümündeki kategori çipleri.
    const active = key === 'discover.category_all';
    return (
      <button
        type="button"
        className={`as-cat-chip${active ? ' active' : ''}${state}${shape}`}
        {...tap}
        title={title}
      >
        <Icon name={look?.icon ?? 'feed'} size={14} />
        <span>{label}</span>
      </button>
    );
  }

  if (tone === 'livechip') {
    // Kategori rayındaki küçük "Yayın aç" düğmesi.
    return (
      <button type="button" className={`as-live-chip${state}${shape}`} {...tap} title={title}>
        <Icon name="live" size={13} />
        <span>{label}</span>
      </button>
    );
  }

  if (tone === 'mostsearched') {
    // Kişiler listesinin üstündeki "En Sevilenler" rayı: başlık + küçük pencere karoları.
    const people = [
      { rank: 1, searches: '128', name: 'Ayşe' },
      { rank: 2, searches: '96', name: 'Zeynep' },
      { rank: 3, searches: '74', name: 'Mehmet' },
      { rank: 4, searches: '51', name: 'Can' },
    ];
    return (
      <div
        className={`as-msearch${state}${shape}`}
        onClick={onPick ? () => onPick(key) : undefined}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : -1}
        title={title}
      >
        <div className="as-msearch-head">
          <span className="as-msearch-icon">
            <Icon name="search" size={13} />
          </span>
          <strong>{label}</strong>
          <em>4 kişi</em>
        </div>
        <div className="as-msearch-rail">
          {people.map((person) => (
            <span className="as-msearch-tile" key={person.name}>
              <b>{person.rank}</b>
              <i>{person.searches}</i>
              <em>{person.name}</em>
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (tone === 'activity') {
    // Profildeki Hareketlerim kartı: üç metrik + tüm zamanlar çipleri.
    return (
      <div
        className={`as-activity${state}${shape}`}
        onClick={onPick ? () => onPick(key) : undefined}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : -1}
        title={title}
      >
        <div className="as-activity-head">
          <span className="as-activity-icon">
            <Icon name="activity" size={13} />
          </span>
          <strong>{label}</strong>
          <em>30 gün</em>
        </div>
        <div className="as-activity-tiles">
          <span>
            <b>1.240</b>
            <em>dakika</em>
          </span>
          <span>
            <b>18</b>
            <em>hikâye</em>
          </span>
          <span>
            <b>320</b>
            <em>dakika</em>
          </span>
        </div>
        <div className="as-activity-all">
          <em>TÜM ZAMANLAR</em>
          <span>1 sa 30 dk arama</span>
          <span>42 hikâye</span>
          <span>6 sa canlı</span>
        </div>
      </div>
    );
  }

  if (tone === 'header') {
    // Kapaktaki HeaderGlassButton: 38px koyu cam daire, beyaz simge, okunmamış noktası.
    return (
      <span className={`as-glassbtn${state}${shape}${named}`} {...tap} title={title}>
        <Icon name={look?.icon ?? 'settings'} size={18} />
        {key === 'profile.support' ? <b className="as-unread" /> : null}
        <i className="as-cap">{label}</i>
      </span>
    );
  }

  if (key === 'profile.wallet') {
    return (
      <button type="button" className={`as-card wallet${state}${shape}`} {...tap} title={title}>
        <span className="as-card-icon">
          <Icon name="wallet" size={17} />
        </span>
        <span className="as-card-text">
          <strong>Cüzdan</strong>
          <em>1.250 coin · 320 bonus</em>
        </span>
        <span className="as-card-cta">Coin al</span>
      </button>
    );
  }

  if (key === 'profile.quick_grid') {
    return (
      <div className={`as-grid${state}${shape}`} onClick={onPick ? () => onPick(key) : undefined} role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : -1} title={title}>
        {QUICK_TILES.map((tile) => (
          <span className="as-tile" key={tile.label}>
            <Icon name={tile.icon} size={17} />
            <em>{tile.label}</em>
          </span>
        ))}
      </div>
    );
  }

  if (key === 'profile.level_card') {
    return (
      <button type="button" className={`as-card level${state}${shape}`} {...tap} title={title}>
        <span className="as-card-text">
          <strong>Seviye 4 · Kaşif</strong>
          <em>1.240 / 2.000 XP</em>
        </span>
        <span className="as-progress">
          <i style={{ width: '62%' }} />
        </span>
      </button>
    );
  }

  if (key === 'profile.stats_strip') {
    return (
      <div className={`as-stats${state}${shape}`} onClick={onPick ? () => onPick(key) : undefined} role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : -1} title={title}>
        <span>
          <strong>1.234</strong>
          <em>takipçi</em>
        </span>
        <span>
          <strong>89</strong>
          <em>arkadaş</em>
        </span>
        <span>
          <strong>1.420</strong>
          <em>beğeni</em>
        </span>
        <span>
          <strong>36</strong>
          <em>gönderi</em>
        </span>
      </div>
    );
  }

  if (key === 'profile.private_photos') {
    return (
      <button type="button" className={`as-card photos${state}${shape}`} {...tap} title={title}>
        <span className="as-card-text">
          <strong>Özel vitrin</strong>
          <em>12 fotoğraf · görüşmeyle açılır</em>
        </span>
        <span className="as-photo-thumbs">
          <i />
          <i />
          <i />
        </span>
      </button>
    );
  }

  if (key === 'profile.star_section') {
    return (
      <button type="button" className={`as-card star${state}${shape}`} {...tap} title={title}>
        <span className="as-card-icon gold">
          <Icon name="official" size={17} />
        </span>
        <span className="as-card-text">
          <strong>SIGO STAR</strong>
          <em>Bu hafta 12. sıra · 340 parıltı</em>
        </span>
        <span className="as-card-cta gold">Yükselt</span>
      </button>
    );
  }

  if (tone === 'star') {
    // StarEntryButton: altın gradyan hap, iki satırlık "SIGO / STAR" yazısı.
    return (
      <button type="button" className={`as-star${state}${shape}`} {...tap} title={title}>
        <span className="as-star-mark-icon">
          <Icon name={look?.icon ?? 'official'} size={15} />
        </span>
        <span className="as-star-text">
          <em>Sigo</em>
          <strong>{label}</strong>
        </span>
      </button>
    );
  }

  if (tone === 'coin') {
    // CoinBalanceChip: menekşe hap, altın coin diski, bakiye, nabız atan "+".
    return (
      <button type="button" className={`as-coin${state}${shape}`} {...tap} title={title}>
        <span className="as-coin-disc">S</span>
        <span>{label}</span>
        <span className="as-coin-plus">+</span>
      </button>
    );
  }

  if (tone === 'quick') {
    // iconButtonQuiet: 36×36 yuvarlak, simge yalnız; ad erişilebilirlik etiketi.
    return (
      <span className={`as-quickbtn${state}${shape}${named}`} {...tap} title={title}>
        <Icon name={look?.icon ?? 'gift'} size={18} />
        {key === 'tab.notifications' ? <b className="as-badge">3</b> : null}
        {key === 'discover.world_clock' ? <b className="as-badge green">+2</b> : null}
        <i className="as-cap">{label}</i>
      </span>
    );
  }

  if (resolved.screen === 'tabs') {
    // AppTabBar: kapsülde yazı YOKTUR. Seçili sekme 24px gradyan madalyon,
    // "Paylaş" dolu gradyan artı, profil ise halkalı avatar taşır.
    const focused = key === activeTab;
    const action = key === 'discover.create_post';
    const isProfile = key === 'tab.profile';
    return (
      <span className={`as-tab${focused ? ' active' : ''}${action ? ' action' : ''}${state}${named}`} {...tap} title={title}>
        {isProfile ? (
          <span className="as-tab-avatar">
            <b>SI</b>
          </span>
        ) : focused || action ? (
          <span className="as-tab-medal">
            <Icon name={action ? 'plus' : (look?.icon ?? 'compass')} size={action ? 15 : 13} />
          </span>
        ) : (
          <Icon name={look?.icon ?? 'compass'} size={21} />
        )}
        {key === 'tab.messages' ? <b className="as-badge sm">4</b> : null}
        <i className="as-cap">{label}</i>
      </span>
    );
  }

  return (
    <button type="button" className={`as-pill${shape}${state}`} {...tap} title={title}>
      {look?.icon ? <Icon name={look.icon} size={15} /> : null}
      <span>{label}</span>
    </button>
  );
}

/** iOS durum çubuğu: saat, sinyal, wifi, pil. */
export function AppStatusBar() {
  return (
    <div className="as-status">
      <span className="as-status-time">09:41</span>
      <span className="as-status-right">
        <span className="as-signal" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <svg className="as-wifi" viewBox="0 0 16 12" width="15" height="11" aria-hidden="true">
          <path d="M1.7 5.1C4.1 2.9 11.9 2.9 14.3 5.1" />
          <path d="M4.2 7.9C5.9 6.4 10.1 6.4 11.8 7.9" />
          <circle cx="8" cy="10.3" r="1.1" />
        </svg>
        <span className="as-battery" aria-label="Pil yüzde 100">
          <i />
        </span>
      </span>
    </div>
  );
}

/** Akış karo ızgarası: uygulamanın keşfet gridinin birebir karşılığı. */
export function AppFeed() {
  return (
    <div className="as-feed">
      {FEED_PEOPLE.map((person) => (
        <div className={`as-card-photo tone-${person.tone}`} key={person.name}>
          <span className="as-photo-avatar">
            {person.name[0]}
            {person.online ? <b className="as-presence" /> : null}
          </span>
          {person.online ? <span className="as-live">CANLI</span> : null}
          <div className="as-photo-meta">
            <strong>
              {person.name}, {person.age}
              {person.star ? <em className="as-star-mark">★</em> : null}
            </strong>
            <span className="as-price">{person.price} coin/dk</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Titanyum çerçeveli cihaz gövdesi: yan tuşlar, adacık, ana ekran çubuğu. */
export function AppDevice({
  className = '',
  screenClassName = '',
  hostRef,
  phoneProps,
  screenProps,
  children,
}: {
  className?: string;
  screenClassName?: string;
  hostRef?: RefObject<HTMLDivElement | null>;
  /** Gövdeye (çerçeve dahil) yazılan olaylar/öznitelikler. */
  phoneProps?: HTMLAttributes<HTMLDivElement>;
  /** Ekran yüzeyine yazılan olaylar/öznitelikler. */
  screenProps?: HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div className={`as-phone ${className}`.trim()} ref={hostRef} {...phoneProps}>
      <div className="as-device">
        <span className="as-side as-side-power" />
        <span className="as-side as-side-vol up" />
        <span className="as-side as-side-vol down" />
        <div className={`as-screen ${screenClassName}`.trim()} {...screenProps}>
          {children}
        </div>
      </div>
      <div className="as-home" />
    </div>
  );
}
