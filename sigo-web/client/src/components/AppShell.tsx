import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Coins, Compass, Crown, LogOut, MessageCircle, Smartphone, UserRound } from 'lucide-react';
import { Avatar, Logo, Spinner, VerifiedBadge } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useUnread } from '@/contexts/UnreadContext';
import { useWallet } from '@/contexts/WalletContext';
import { usePresence } from '@/hooks/usePresence';
import { cn, displayName, formatCoins } from '@/lib/format';

type NavItem = {
  to: string;
  label: string;
  icon: typeof Compass;
  badge?: boolean;
};

const NAV: NavItem[] = [
  { to: '/discover', label: 'Discover', icon: Compass },
  { to: '/messages', label: 'Messages', icon: MessageCircle, badge: true },
  { to: '/vip', label: 'VIP', icon: Crown },
  { to: '/coins', label: 'Coins', icon: Coins },
  { to: '/profile', label: 'Profile', icon: UserRound },
];

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, signOut } = useAuth();
  const { wallet, loading: walletLoading } = useWallet();
  const { unread } = useUnread();
  const [signingOut, setSigningOut] = useState(false);
  const isChatRoute = location.pathname.startsWith('/messages/');
  usePresence();

  // Track the real visible viewport so full-height mobile screens (chat,
  // sheets) stay above the on-screen keyboard and inside safe areas.
  useEffect(() => {
    let lastHeight = 0;
    let lastKeyboard = false;
    const updateViewport = () => {
      const viewport = window.visualViewport;
      const nextHeight = Math.round(viewport?.height ?? window.innerHeight);
      if (nextHeight !== lastHeight) {
        lastHeight = nextHeight;
        document.documentElement.style.setProperty('--app-height', `${nextHeight}px`);
      }
      const nextKeyboard =
        window.innerWidth <= 1024 && window.innerHeight - nextHeight > 140;
      if (nextKeyboard !== lastKeyboard) {
        lastKeyboard = nextKeyboard;
        document.documentElement.classList.toggle('keyboard-open', nextKeyboard);
      }
    };
    updateViewport();
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', updateViewport);
    viewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      viewport?.removeEventListener('resize', updateViewport);
      viewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      document.documentElement.classList.remove('keyboard-open');
      document.documentElement.style.removeProperty('--app-height');
    };
  }, []);

  // Clicking the tab you are already on should bring the page back to the top
  // instead of leaving the user half-way down a long list.
  function scrollToTopIfCurrent(to: string) {
    if (location.pathname === to) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className={cn('app', isChatRoute && 'app--chat')}>
      <aside className="sidebar">
        <div className="sidebar__top">
          <NavLink to="/discover" aria-label="Sigo home" onClick={() => scrollToTopIfCurrent('/discover')}>
            <Logo />
          </NavLink>
        </div>

        <nav className="sidebar__nav" aria-label="Main">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => cn('side-link', isActive && 'is-active')}
                onClick={() => scrollToTopIfCurrent(item.to)}
              >
                <Icon size={20} />
                <span>{item.label}</span>
                {item.badge && unread > 0 ? <span className="side-link__badge">{unread > 99 ? '99+' : unread}</span> : null}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__promo">
          <span className="sidebar__promo-icon">
            <Smartphone size={18} />
          </span>
          <div>
            <strong>Sigo on your phone</strong>
            <p>Video calls work in your browser. Push notifications are best in the app.</p>
            <a href="/#download" className="text-link">
              Get the app
            </a>
          </div>
        </div>

        <div className="sidebar__me">
          <NavLink
            to="/profile"
            className="sidebar__me-link"
            onClick={() => scrollToTopIfCurrent('/profile')}
          >
            <Avatar
              src={profile?.avatarUrl}
              name={profile?.firstName}
              username={profile?.username}
              size={42}
              online
            />
            <span className="sidebar__me-copy">
              <span className="sidebar__me-name">
                {profile ? displayName(profile) : 'Your profile'}
                <VerifiedBadge
                  verified={profile?.identityVerified ?? false}
                  gender={profile?.identityGender}
                  size={14}
                />
              </span>
              <span className="sidebar__me-handle">@{profile?.username ?? 'sigo'}</span>
            </span>
          </NavLink>
          <button
            type="button"
            className="icon-btn"
            title="Sign out"
            aria-label="Sign out"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? <Spinner size={16} /> : <LogOut size={17} />}
          </button>
        </div>
      </aside>

      <div className="app__body">
        <header className="mobile-bar">
          <NavLink to="/discover" aria-label="Sigo home" onClick={() => scrollToTopIfCurrent('/discover')}>
            <Logo />
          </NavLink>
          <div className="mobile-bar__actions">
            <NavLink to="/coins" className="coin-chip" onClick={() => scrollToTopIfCurrent('/coins')}>
              <span className="coin-chip__dot" />
              {walletLoading ? <Spinner size={13} /> : formatCoins(wallet?.totalCoins ?? 0)}
            </NavLink>
            <NavLink to="/profile" aria-label="Profile" onClick={() => scrollToTopIfCurrent('/profile')}>
              <Avatar
                src={profile?.avatarUrl}
                name={profile?.firstName}
                username={profile?.username}
                size={34}
              />
            </NavLink>
          </div>
        </header>

        <main className="app__main">
          <Outlet />
        </main>

        <nav className="tabbar" aria-label="Main">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => cn('tab-link', isActive && 'is-active')}
                onClick={() => scrollToTopIfCurrent(item.to)}
              >
                <span className="tab-link__icon">
                  <Icon size={21} />
                  {item.badge && unread > 0 ? <span className="tab-link__badge">{unread > 9 ? '9+' : unread}</span> : null}
                </span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export function PageHeader({
  kicker,
  title,
  subtitle,
  actions,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {kicker ? <p className="page-kicker">{kicker}</p> : null}
        <h1>{title}</h1>
        {subtitle ? <p className="page-sub">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}
