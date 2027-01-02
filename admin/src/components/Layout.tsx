import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from './icons';
import { AdminAlertBell } from './AdminAlertBell';
import { ActiveUsersWidget } from './ActiveUsersWidget';
import { GlobalSearch } from './GlobalSearch';
import { ROLE_LABELS } from '../lib/types';
import { initials } from '../lib/format';
import { rpc } from '../lib/rpc';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  visible: boolean;
}

export function Layout() {
  const { me, signOut, hasPermission } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [pendingTaskEarn, setPendingTaskEarn] = useState(0);
  const [pendingInfoRequests, setPendingInfoRequests] = useState(0);
  const [pendingPublishers, setPendingPublishers] = useState(0);
  const [pendingSellerMessages, setPendingSellerMessages] = useState(0);
  const canViewTaskEarn = hasPermission('tasks.view');
  const canViewInfoRequests = hasPermission('users.info_requests.view');
  const canViewPublishers = hasPermission('publishers.view');
  const canViewSellers =
    hasPermission('sellers.view') ||
    hasPermission('sellers.reply') ||
    hasPermission('sellers.orders') ||
    hasPermission('sellers.manage');

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (!canViewTaskEarn) {
      setPendingTaskEarn(0);
      return;
    }
    let active = true;
    rpc<{ total: number }>('admin_list_task_earn_submissions', {
      p_status: 'pending',
      p_limit: 1,
      p_offset: 0,
    })
      .then((result) => {
        if (active) setPendingTaskEarn(Number(result.total) || 0);
      })
      .catch(() => {
        if (active) setPendingTaskEarn(0);
      });
    return () => {
      active = false;
    };
  }, [location.pathname, canViewTaskEarn, me?.user_id]);

  useEffect(() => {
    if (!canViewInfoRequests) {
      setPendingInfoRequests(0);
      return;
    }
    let active = true;
    rpc<{ pending_count: number }>('admin_list_info_requests', {
      p_user_id: null,
      p_kind: null,
      p_status: 'pending',
      p_search: null,
      p_limit: 1,
      p_offset: 0,
    })
      .then((result) => {
        if (active) setPendingInfoRequests(Number(result.pending_count) || 0);
      })
      .catch(() => {
        if (active) setPendingInfoRequests(0);
      });
    return () => {
      active = false;
    };
  }, [location.pathname, canViewInfoRequests, me?.user_id]);

  useEffect(() => {
    if (!canViewPublishers) {
      setPendingPublishers(0);
      return;
    }
    let active = true;
    rpc<{ pending?: number }>('admin_publisher_counts')
      .then((result) => {
        if (active) setPendingPublishers(Number(result?.pending) || 0);
      })
      .catch(() => {
        if (active) setPendingPublishers(0);
      });
    return () => {
      active = false;
    };
  }, [location.pathname, canViewPublishers, me?.user_id]);

  // Fastcoin gelen kutusu: yetkili satıcılara gelen okunmamış mesaj toplamı.
  // Menüdeki düğmenin rozetine yazılır; satıcı listesi ve sayaç RPC'leri
  // yetkiyi sunucuda zaten doğrular. Panel açıkken dakikada bir tazelenir.
  useEffect(() => {
    if (!canViewSellers) {
      setPendingSellerMessages(0);
      return;
    }
    let active = true;
    const load = () => {
      rpc<{ id: string }[]>('admin_list_sellers')
        .then((sellers) =>
          Promise.all(
            (sellers ?? []).map((seller) =>
              rpc<{ unread_total?: number } | null>('admin_seller_inbox_stats', {
                p_seller_id: seller.id,
              }).catch(() => null),
            ),
          ),
        )
        .then((rows) => {
          if (!active) return;
          setPendingSellerMessages(
            rows.reduce((sum, row) => sum + (Number(row?.unread_total) || 0), 0),
          );
        })
        .catch(() => {
          if (active) setPendingSellerMessages(0);
        });
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [location.pathname, canViewSellers, me?.user_id]);

  const nav: NavItem[] = [
    {
      to: '/command',
      label: 'Komuta Merkezi',
      icon: 'compass',
      visible: hasPermission('users.view'),
    },
    { to: '/', label: 'Genel Bakış', icon: 'dashboard', visible: hasPermission('dashboard.view') },
    {
      to: '/platform-health',
      label: 'Platform Sağlığı',
      icon: 'shield',
      visible: hasPermission('platform.health'),
    },
    {
      to: '/today',
      label: 'Bugün',
      icon: 'today',
      visible: hasPermission('finance.center.view'),
    },
    {
      to: '/purchases',
      label: 'Satın Alımlar',
      icon: 'cart',
      visible: hasPermission('finance.center.view'),
    },
    { to: '/ai', label: 'Yapay Zekâ', icon: 'ai', visible: hasPermission('dashboard.view') },
    {
      to: '/traffic',
      label: 'Trafik Kaynağı',
      icon: 'external',
      visible: hasPermission('activity.view'),
    },
    {
      to: '/activity',
      label: 'Ziyaretçiler',
      icon: 'activity',
      visible: hasPermission('activity.view'),
    },
    { to: '/users', label: 'Kullanıcılar', icon: 'users', visible: hasPermission('users.view') },
    {
      to: '/problem-accounts',
      label: 'Sorunlu Hesaplar',
      icon: 'shield',
      visible: hasPermission('users.view'),
    },
    {
      to: '/device-accounts',
      label: 'Aynı Cihazdaki Hesaplar',
      icon: 'device',
      visible: hasPermission('users.view'),
    },
    {
      to: '/bans',
      label: 'Ban Merkezi',
      icon: 'policy',
      visible: hasPermission('users.view'),
    },
    {
      to: '/user-mails',
      label: "Kullanıcı Mail'leri",
      icon: 'mail',
      visible: hasPermission('users.email.view'),
    },
    {
      to: '/leaders',
      label: 'Aktivite Liderleri',
      icon: 'trophy',
      visible: hasPermission('users.view'),
    },
    {
      to: '/wallet-coins',
      label: 'Güncel Cüzdan Coin',
      icon: 'wallet',
      visible: hasPermission('users.view') && hasPermission('finance.view'),
    },
    {
      to: '/info-requests',
      label: 'Kimlik / Banka / İletişim Talepleri',
      icon: 'kyc',
      visible: hasPermission('users.info_requests.view'),
    },
    {
      to: '/character-notices',
      label: 'Karakter Bildirimleri',
      icon: 'bell',
      visible: hasPermission('users.view'),
    },
    {
      to: '/screenshot-attempts',
      label: 'Ekran Görüntüsü Denemeleri',
      icon: 'camera',
      visible: hasPermission('users.view'),
    },
    {
      to: '/deleted-users',
      label: 'Silinen Kullanıcılar',
      icon: 'trash',
      visible: hasPermission('users.manage') && me?.role === 'super_admin',
    },
    {
      to: '/self-deleted-users',
      label: 'Hesabını Kendi Silenler',
      icon: 'logout',
      visible: hasPermission('self_deleted.view'),
    },
    {
      to: '/official',
      label: 'Sigo Hesabı',
      icon: 'official',
      visible: hasPermission('official_messages.view'),
    },
    {
      to: '/sellers',
      label: 'Yetkili Satıcılar',
      icon: 'pricing',
      visible:
        hasPermission('sellers.view') ||
        hasPermission('sellers.reply') ||
        hasPermission('sellers.orders') ||
        hasPermission('sellers.manage'),
    },
    {
      to: '/tasks',
      label: 'Görev Yönetimi',
      icon: 'tasks',
      visible: hasPermission('tasks.view'),
    },
    {
      to: '/task-earn',
      label: 'Görev & Kazan',
      icon: 'tasks',
      visible: hasPermission('tasks.view'),
    },
    {
      to: '/packages',
      label: 'Coin Paketleri',
      icon: 'package',
      visible: hasPermission('coin_packages.view'),
    },
    {
      to: '/campaigns',
      label: 'Kampanyalar',
      icon: 'gift',
      visible: hasPermission('campaigns.view'),
    },
    {
      to: '/payment-providers',
      label: 'Ödeme Kuruluşları',
      icon: 'cart',
      visible: hasPermission('payment_providers.view') || hasPermission('finance.view'),
    },
    {
      to: '/frames',
      label: 'Avatar Çerçeveleri',
      icon: 'frames',
      visible: hasPermission('frames.view'),
    },
    {
      to: '/avatar-wardrobe',
      label: 'Karakter Gardırobu',
      icon: 'shirt',
      visible: hasPermission('wardrobe.view'),
    },
    {
      to: '/name-badges',
      label: 'Unvan ve Tikler',
      icon: 'official',
      visible: hasPermission('name_badges.view'),
    },
    {
      to: '/invite',
      label: 'SIGO INVITE',
      icon: 'gift',
      visible: hasPermission('invite.view'),
    },
    {
      to: '/user-invites',
      label: 'Kullanıcı Davetleri',
      icon: 'users',
      visible: hasPermission('invite.view'),
    },
    {
      to: '/wealth',
      label: 'Haftalık Zenginler',
      icon: 'trophy',
      visible: hasPermission('wealth.view'),
    },
    {
      to: '/feed',
      label: 'Keşfet',
      icon: 'feed',
      visible: hasPermission('feed.view'),
    },
    {
      to: '/private-photos',
      label: 'Özel Fotoğraflar',
      icon: 'camera',
      visible: hasPermission('reports.view'),
    },
    {
      to: '/stories',
      label: 'Hikâyeler',
      icon: 'story',
      visible: hasPermission('story.view'),
    },
    {
      to: '/star',
      label: 'SIGO STAR',
      icon: 'trophy',
      visible: hasPermission('star.view'),
    },
    {
      to: '/agencies',
      label: 'Ajans Programı',
      icon: 'shield',
      visible: hasPermission('agencies.view'),
    },
    {
      to: '/publishers',
      label: 'Sigo Yayıncıları',
      icon: 'video',
      visible: hasPermission('publishers.view'),
    },
    {
      to: '/policies',
      label: 'Politikalar',
      icon: 'policy',
      visible: hasPermission('legal.view'),
    },
    {
      to: '/announcements',
      label: 'Web Duyuruları',
      icon: 'announcement',
      visible: hasPermission('announcements.view'),
    },
    {
      to: '/feature-intros',
      label: 'Özellik Tanıtımı',
      icon: 'feature',
      visible: hasPermission('feature_intros.view'),
    },
    {
      to: '/oversight',
      label: 'Platform Sahibi Denetimi',
      icon: 'shield',
      visible: hasPermission('platform_oversight.view'),
    },
    {
      to: '/pricing',
      label: 'Fiyat Limitleri',
      icon: 'pricing',
      visible: hasPermission('settings.view'),
    },
    {
      to: '/commission',
      label: 'Komisyon',
      icon: 'commission',
      visible: hasPermission('finance.view'),
    },
    {
      to: '/finance-center',
      label: 'Finansal Kontrol Merkezi',
      icon: 'finance',
      visible: hasPermission('finance.center.view'),
    },
    { to: '/finance', label: 'Finans', icon: 'finance', visible: hasPermission('finance.view') },
    {
      to: '/earnings',
      label: 'Kazanç & Çekim',
      icon: 'earnings',
      visible: hasPermission('earnings.view') || hasPermission('withdrawals.view'),
    },
    { to: '/kyc', label: 'KYC', icon: 'kyc', visible: hasPermission('kyc.view') },
    { to: '/calls', label: 'Görüşmeler', icon: 'calls', visible: hasPermission('calls.view') },
    {
      to: '/call-recordings',
      label: 'Görüşme Kayıtları',
      icon: 'recording',
      visible: hasPermission('calls.recordings.manage'),
    },
    {
      to: '/call-package-sales',
      label: 'Görüşme İçi Satışlar',
      icon: 'cart',
      visible: hasPermission('call_sales.view'),
    },
    {
      to: '/chats',
      label: 'Sohbet Denetimi',
      icon: 'chat',
      visible: hasPermission('chats.view'),
    },
    {
      to: '/platform-invites',
      label: 'Platform Yönlendirmesi',
      icon: 'shield',
      visible: hasPermission('chats.view'),
    },
    {
      to: '/live-calls',
      label: 'Görüntülü Görüşenler',
      icon: 'live',
      visible:
        hasPermission('calls.view') &&
        ['super_admin', 'admin', 'moderator'].includes(me?.role ?? ''),
    },
    { to: '/reports', label: 'Şikayetler', icon: 'reports', visible: hasPermission('reports.view') },
    {
      to: '/takedowns',
      label: 'Kaldırma Talepleri',
      icon: 'reports',
      visible: hasPermission('reports.view'),
    },
    {
      to: '/localization',
      label: 'Yerelleştirme',
      icon: 'localization',
      visible: hasPermission('localization.view'),
    },
    {
      to: '/features',
      label: 'Özellik Kontrolü',
      icon: 'toggle',
      visible: hasPermission('settings.view'),
    },
    {
      to: '/designer',
      label: 'Yerleşim Stüdyosu',
      icon: 'drag',
      visible: hasPermission('layout.view'),
    },
    {
      to: '/system-center',
      label: 'Sistem Merkezi',
      icon: 'feature',
      visible:
        hasPermission('settings.view') ||
        hasPermission('localization.view') ||
        hasPermission('invite.view') ||
        hasPermission('agencies.view') ||
        hasPermission('finance.view'),
    },
    { to: '/settings', label: 'Ayarlar', icon: 'settings', visible: hasPermission('settings.view') },
    { to: '/audit', label: 'Denetim Kaydı', icon: 'audit', visible: hasPermission('audit.view') },
  ];

  const visible = nav.filter((item) => item.visible);
  const current =
    [...visible]
      .sort((a, b) => b.to.length - a.to.length)
      .find((item) =>
        item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
      ) ?? visible[0];

  if (!me) return null;

  return (
    <div className={`app-shell ${open ? 'sidebar-open' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">Sigo</span>
          <div>
            <span className="brand-title">Yönetim</span>
            <span className="brand-caption">Operasyon Merkezi</span>
          </div>
        </div>

        <nav className="nav">
          {visible.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={19} />
              </span>
              <span>{item.label}</span>
              {item.to === '/task-earn' && pendingTaskEarn > 0 ? (
                <span className="nav-badge">{pendingTaskEarn > 99 ? '99+' : pendingTaskEarn}</span>
              ) : null}
              {item.to === '/info-requests' && pendingInfoRequests > 0 ? (
                <span className="nav-badge">
                  {pendingInfoRequests > 99 ? '99+' : pendingInfoRequests}
                </span>
              ) : null}
              {item.to === '/publishers' && pendingPublishers > 0 ? (
                <span className="nav-badge">
                  {pendingPublishers > 99 ? '99+' : pendingPublishers}
                </span>
              ) : null}
              {item.to === '/sellers' && pendingSellerMessages > 0 ? (
                <span className="nav-badge">
                  {pendingSellerMessages > 99 ? '99+' : pendingSellerMessages}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar">{initials(me.username)}</div>
            <div className="user-meta">
              <strong>{me.display_name || me.username}</strong>
              <span>{ROLE_LABELS[me.role]}</span>
            </div>
            <button
              className="icon-btn"
              title="Çıkış yap"
              aria-label="Çıkış yap"
              onClick={() => void signOut()}
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
          <p className="sidebar-note">
            Kapı koruması aktif · {me.email || me.username}
          </p>
        </div>
      </aside>

      <button className="sidebar-overlay" aria-label="Menüyü kapat" onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Menü" onClick={() => setOpen(true)}>
            <Icon name="menu" size={20} />
          </button>
          <div className="topbar-title">
            <span>{current?.label ?? 'Yönetim'}</span>
            <small>
              {new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(new Date())}
            </small>
          </div>
          <GlobalSearch />
          <div className="topbar-right">
            <ActiveUsersWidget />
            <AdminAlertBell />
            <span className="role-pill">{ROLE_LABELS[me.role]}</span>
            <div className="avatar small">{initials(me.username)}</div>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
