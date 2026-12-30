import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from './icons';
import { ThemeToggle } from './ThemeToggle';

export function Brand({ link = true }: { link?: boolean }) {
  const inner = (
    <>
      <span className="brand-mark">S</span>
      <div className="brand-text">
        <span className="brand-name">Sigo Ajans</span>
        <span className="brand-sub">Yönetim Portalı</span>
      </div>
    </>
  );
  return link ? (
    <Link to="/" className="brand brand-link">
      {inner}
    </Link>
  ) : (
    <div className="brand">{inner}</div>
  );
}

/** Giriş / kayıt / doğrulama sayfaları için ortalanmış düzen. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="auth-page">
      <div className="auth-top">
        <Brand />
        <ThemeToggle compact />
      </div>
      <div className="auth-card card">
        <div className="auth-head">
          <h1 className="auth-title">{title}</h1>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
        </div>
        {children}
      </div>
      {footer && <div className="auth-footer">{footer}</div>}
      <div className="auth-legal">
        <a href="https://sigochat.com/legal/agency" target="_blank" rel="noreferrer">
          Ajans programı politikası
        </a>
        <span>·</span>
        <span>© SigoChat</span>
      </div>
    </div>
  );
}

/** Ajans üyeliği olmayan oturum açmış kullanıcılar için sade düzen. */
export function SimpleLayout({ children }: { children: ReactNode }) {
  const { email, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="simple-shell">
      <header className="simple-top">
        <Brand />
        <div className="simple-top-right">
          <ThemeToggle compact />
          <span className="simple-email" title={email ?? ''}>
            {email}
          </span>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
          >
            <Icon name="logout" size={15} /> <span>Çıkış</span>
          </button>
        </div>
      </header>
      <main className="simple-content">{children}</main>
    </div>
  );
}
