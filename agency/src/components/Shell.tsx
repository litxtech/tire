import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { fetchAgencyJoinRequests } from '../lib/api';
import { useAsync } from '../lib/hooks';
import {
  AGENCY_STATUS,
  ROLE_LABELS,
  VERIFICATION_STATUS,
  lookup,
  type AgencyCapabilities,
} from '../lib/labels';
import { Icon, type IconName } from './icons';
import { ThemeToggle } from './ThemeToggle';
import { Avatar, Badge } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  visible: (c: AgencyCapabilities) => boolean;
  unread?: boolean;
  /** Bekleyen başvuru sayacı (ajans kapsamında). */
  badge?: 'applications';
}

const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Genel',
    items: [
      { to: '/overview', label: 'Genel Bakış', icon: 'grid', visible: (c) => c.viewDashboard },
      { to: '/live', label: 'Canlı Yayın', icon: 'live', visible: (c) => c.viewDashboard },
      { to: '/performance', label: 'Performans', icon: 'chart', visible: (c) => c.viewDashboard },
    ],
  },
  {
    title: 'Ekip & Büyüme',
    items: [
      { to: '/applications', label: 'Başvurular', icon: 'inbox', visible: (c) => c.manageCreators, badge: 'applications' },
      { to: '/creators', label: 'Üreticiler', icon: 'users', visible: (c) => c.viewDashboard },
      { to: '/team', label: 'Ekip', icon: 'userPlus', visible: (c) => c.viewTeam },
      { to: '/codes', label: 'Davet Kodları', icon: 'key', visible: (c) => c.viewCodes },
      { to: '/campaigns', label: 'Kampanyalar', icon: 'megaphone', visible: (c) => c.viewCampaigns },
    ],
  },
  {
    title: 'Finans',
    items: [
      { to: '/earnings', label: 'Kazançlar', icon: 'card', visible: (c) => c.viewFinance },
      { to: '/wallet', label: 'Cüzdan', icon: 'bank', visible: (c) => c.viewFinance },
      { to: '/payouts', label: 'Ödemeler', icon: 'send', visible: (c) => c.viewFinance },
    ],
  },
  {
    title: 'Yönetim',
    items: [
      { to: '/agreements', label: 'Sözleşmeler', icon: 'file', visible: (c) => c.viewAgreements },
      { to: '/settings', label: 'Ayarlar', icon: 'settings', visible: (c) => c.viewSettings },
      { to: '/notifications', label: 'Bildirimler', icon: 'bell', visible: () => true, unread: true },
      { to: '/contact', label: 'İletişim', icon: 'message', visible: () => true },
    ],
  },
];

export const SUPPORT_EMAIL = 'support@litxtech.com';

export function Shell({ children }: { children?: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    email,
    me,
    activeMemberships,
    activeMembership,
    activeAgencyId,
    setActiveAgencyId,
    capabilities,
    unread,
    signOut,
  } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Bekleyen başvuru sayacı: sahip/yönetici/müdür için menüde görünür.
  // Rota değişiminde tazelenir; karar sonrası sayaç kendiliğinden düşer.
  const pendingApps = useAsync(
    () =>
      activeAgencyId && capabilities.manageCreators
        ? fetchAgencyJoinRequests(activeAgencyId, 'pending', 1, 0)
        : Promise.resolve(null),
    [activeAgencyId, capabilities.manageCreators, location.pathname]
  );
  const pendingApplications = pendingApps.data?.pendingCount ?? 0;

  const role = activeMembership?.role ?? null;
  const verStatus = activeMembership?.verification_status ?? 'unverified';
  const agStatus = activeMembership?.agency_status ?? 'active';
  const verInfo = lookup(VERIFICATION_STATUS, verStatus, VERIFICATION_STATUS.unverified);
  const agInfo = lookup(AGENCY_STATUS, agStatus, AGENCY_STATUS.active);
  const displayName = email ?? me?.user_id ?? '';

  // One click opens a pre-filled mail to the address that already signs every
  // agency e-mail. It carries the agency and account so support does not have to
  // ask who is writing; secrets and bank data are explicitly kept out.
  const supportHref = useMemo(() => {
    const agencyName = activeMembership?.agency_name ?? 'Ajans';
    const lines = [
      'Merhaba Sigo ajans ekibi,',
      '',
      `Ajans: ${agencyName}`,
      `Ajans no: ${activeAgencyId ?? '-'}`,
      `Giriş e-postası: ${email ?? '-'}`,
      `Sayfa: ${location.pathname}`,
      '',
      'Sorun / sorum:',
      '',
      'Not: Şifremi ve banka bilgilerimi bu e-postaya yazmıyorum.',
    ];
    const subject = `Sigo Ajans Paneli - ${agencyName}`;
    return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  }, [activeAgencyId, activeMembership?.agency_name, email, location.pathname]);

  const onSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className={`shell ${menuOpen ? 'shell-menu-open' : ''}`}>
      <aside className="sidebar" aria-label="Ajans menüsü">
        <div className="brand">
          <span className="brand-mark">S</span>
          <div className="brand-text">
            <span className="brand-name">Sigo Ajans</span>
            <span className="brand-sub">Yönetim Portalı</span>
          </div>
        </div>

        <div className="agency-box">
          {activeMemberships.length > 1 ? (
            <select
              className="input select agency-switch"
              value={activeAgencyId ?? ''}
              onChange={(e) => setActiveAgencyId(e.target.value)}
              aria-label="Ajans seç"
            >
              {activeMemberships.map((m) => (
                <option key={m.agency_id} value={m.agency_id}>
                  {m.agency_name}
                </option>
              ))}
            </select>
          ) : (
            <div className="agency-name" title={activeMembership?.agency_name}>
              {activeMembership?.agency_name ?? 'Ajans'}
            </div>
          )}
          <div className="agency-badges">
            <Badge tone={agInfo.tone}>{agInfo.label}</Badge>
            <Badge tone={verInfo.tone}>{verInfo.label}</Badge>
          </div>
        </div>

        <nav className="nav">
          {GROUPS.map((group) => {
            const items = group.items.filter((item) => item.visible(capabilities));
            if (items.length === 0) return null;
            return (
              <div className="nav-group" key={group.title}>
                <div className="nav-group-title">{group.title}</div>
                {items.map((item) => {
                  const count =
                    item.badge === 'applications' ? pendingApplications : item.unread ? unread : 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}
                    >
                      <Icon name={item.icon} size={17} />
                      <span className="nav-label">{item.label}</span>
                      {count > 0 && <span className="nav-count">{count > 99 ? '99+' : count}</span>}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="user-chip">
            <Avatar name={displayName} size={32} />
            <div className="user-chip-text">
              <span className="user-email" title={displayName}>
                {displayName}
              </span>
              <span className="user-role">{role ? ROLE_LABELS[role] ?? role : '—'}</span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm sidebar-signout" onClick={onSignOut}>
            <Icon name="logout" size={15} /> <span>Çıkış yap</span>
          </button>
        </div>
      </aside>

      <button
        type="button"
        className="sidebar-backdrop"
        aria-label="Menüyü kapat"
        onClick={() => setMenuOpen(false)}
      />

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menüyü aç"
          >
            <Icon name={menuOpen ? 'x' : 'menu'} size={20} />
          </button>
          <div className="topbar-agency">{activeMembership?.agency_name ?? ''}</div>
          <div className="topbar-right">
            <a className="icon-btn topbar-support" href={supportHref} title="Destek: support@litxtech.com" aria-label="Destek ekibine e-posta gönder">
              <Icon name="mail" size={18} />
            </a>
            <ThemeToggle compact />
            <NavLink to="/notifications" className="icon-btn topbar-bell" aria-label="Bildirimler">
              <Icon name="bell" size={18} />
              {unread > 0 && <span className="dot" />}
            </NavLink>
            <button type="button" className="btn btn-soft btn-sm topbar-signout" onClick={onSignOut}>
              <Icon name="logout" size={15} /> <span>Çıkış</span>
            </button>
          </div>
        </header>
        <main className="content">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}
