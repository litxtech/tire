import type { PropsWithChildren } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Globe2, Lock, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/ui';

export function AuthLayout({
  children,
  title,
  subtitle,
  backTo,
  backLabel,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
}>) {
  return (
    <div className="auth">
      <aside className="auth__visual">
        <div className="auth__visual-inner">
          <Logo />
          <div className="auth__pitch">
            <p className="eyebrow">
              <span className="dot" /> 18+ social discovery
            </p>
            <h1>
              Meet people nearby,
              <br />
              <span className="accent">on your terms.</span>
            </h1>
            <p>
              Discover real profiles, start a private conversation, and move to a video call only
              when you both want to.
            </p>
            <ul className="auth__points">
              <li>
                <ShieldCheck size={17} /> Report and block built in
              </li>
              <li>
                <Globe2 size={17} /> Translate chats across languages
              </li>
              <li>
                <Lock size={17} /> No public feed, no popularity contest
              </li>
            </ul>
          </div>
          <div className="auth__phones" aria-hidden="true">
            <img className="auth__phone auth__phone--back" src="/assets/phone-chat.webp" alt="" />
            <img className="auth__phone" src="/assets/phone-discover.webp" alt="" />
          </div>
          <p className="auth__fine">
            <Check size={14} /> Free to join · Adults 18+ · Private by design
          </p>
        </div>
      </aside>

      <main className="auth__main">
        <div className="auth__mobile-brand">
          <Logo />
        </div>
        <div className="auth__card">
          {backTo ? (
            <Link className="auth__back" to={backTo}>
              <ArrowLeft size={15} /> {backLabel ?? 'Back'}
            </Link>
          ) : null}
          <h2>{title}</h2>
          {subtitle ? <p className="auth__subtitle">{subtitle}</p> : null}
          {children}
        </div>
        <p className="auth__legal">
          By using Sigo you agree to our <a href="/legal">Terms</a> and{' '}
          <a href="/legal">Privacy Policy</a>. Sigo is for adults 18 and over.
        </p>
      </main>
    </div>
  );
}

export function FormNotice({
  tone = 'error',
  children,
}: PropsWithChildren<{ tone?: 'error' | 'info' | 'success' }>) {
  return (
    <div className={`form-notice form-notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
