import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from './icons';
import { ROLE_LABELS } from '../lib/types';
import { initials } from '../lib/format';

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

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const nav: NavItem[] = [
    { to: '/', label: 'Genel Bakış', icon: 'dashboard', visible: hasPermission('dashboard.view') },
    { to: '/ai', label: 'Yapay Zekâ', icon: 'ai', visible: hasPermission('dashboard.view') },
    { to: '/users', label: 'Kullanıcılar', icon: 'users', visible: hasPermission('users.view') },
    {
      to: '/deleted-users',
      label: 'Silinen Kullanıcılar',
      icon: 'trash',
      visible: hasPermission('users.manage') && me?.role === 'super_admin',
    },
    {
      to: '/official',
      label: 'Sigo Hesabı',
      icon: 'official',
      visible: hasPermission('official_messages.view'),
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
      to: '/frames',
      label: 'Avatar Çerçeveleri',
      icon: 'frames',
      visible: hasPermission('frames.view'),
    },
    {
      to: '/invite',
      label: 'SIGO INVITE',
      icon: 'gift',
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
      to: '/policies',
      label: 'Politikalar',
      icon: 'policy',
      visible: hasPermission('legal.view'),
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
    { to: '/finance', label: 'Finans', icon: 'finance', visible: hasPermission('finance.view') },
    {
      to: '/earnings',
      label: 'Kazanç & Çekim',
      icon: 'earnings',
      visible: hasPermission('earnings.view') || hasPermission('withdrawals.view'),
    },
    { to: '/kyc', label: 'KYC', icon: 'kyc', visible: hasPermission('kyc.view') },
    { to: '/calls', label: 'Görüşmeler', icon: 'calls', visible: hasPermission('calls.view') },
    { to: '/reports', label: 'Şikayetler', icon: 'reports', visible: hasPermission('reports.view') },
    { to: '/support', label: 'Destek', icon: 'support', visible: hasPermission('support.view') },
    {
      to: '/localization',
      label: 'Yerelleştirme',
      icon: 'localization',
      visible: hasPermission('localization.view'),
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
            {me.mfa_required ? 'İki adımlı doğrulama zorunlu' : 'MFA isteğe bağlı'} ·{' '}
            {me.email || me.username}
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
          <div className="topbar-right">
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
