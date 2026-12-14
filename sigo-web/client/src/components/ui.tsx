import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { COUNTRIES, countryName, flagEmoji } from '@/lib/countries';
import { cn, initials } from '@/lib/format';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cn('logo', compact && 'logo--compact')} aria-label="Sigo">
      <span className="logo__mark">S</span>
      {!compact ? (
        <span className="logo__word">
          Sigo <span className="logo__18">18+</span>
        </span>
      ) : null}
    </span>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <Loader2 className="spin" size={size} aria-hidden="true" />;
}

export function Avatar({
  src,
  name,
  username,
  size = 44,
  online,
  className,
}: {
  src: string | null | undefined;
  name?: string | null;
  username?: string | null;
  size?: number;
  online?: boolean;
  className?: string;
}) {
  const label = initials({ firstName: name, username });
  return (
    <span
      className={cn('avatar', className)}
      style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}
    >
      {src ? (
        <img src={src} alt="" loading="lazy" />
      ) : (
        <span className="avatar__fallback" aria-hidden="true">
          {label}
        </span>
      )}
      {online ? <span className="avatar__online" title="Online" /> : null}
    </span>
  );
}

export function VerifiedBadge({
  verified,
  gender,
  size = 15,
}: {
  verified: boolean;
  gender?: 'male' | 'female' | null;
  size?: number;
}) {
  if (!verified) return null;
  const tone = gender === 'female' ? 'female' : gender === 'male' ? 'male' : 'neutral';
  return (
    <span className={`verified verified--${tone}`} title="Identity verified">
      <BadgeCheck size={size} aria-hidden="true" />
      <span className="sr-only">Identity verified</span>
    </span>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  block = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn('btn', `btn--${variant}`, `btn--${size}`, block && 'btn--block', className)}
    >
      {loading ? <Spinner size={16} /> : null}
      <span className={cn(loading && 'btn__label--loading')}>{children}</span>
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  optional,
}: PropsWithChildren<{
  label: string;
  hint?: ReactNode;
  error?: string | null;
  htmlFor?: string;
  optional?: boolean;
}>) {
  return (
    <div className={cn('field', error && 'field--error')}>
      <label className="field__label" htmlFor={htmlFor}>
        {label}
        {optional ? <span className="field__optional">optional</span> : null}
      </label>
      {children}
      {error ? <p className="field__error">{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn('input', className)} />;
}

export function CountrySelect({
  value,
  onChange,
  id,
  placeholder = 'Select a country',
}: {
  value: string;
  onChange: (code: string) => void;
  id?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [open]);

  const filtered = COUNTRIES.filter((country) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      country.name.toLowerCase().includes(q) ||
      country.code.toLowerCase() === q ||
      countryName(country.code).toLowerCase().includes(q)
    );
  }).slice(0, 80);

  return (
    <div className="country" ref={wrapRef}>
      <button
        type="button"
        id={id}
        className={cn('input', 'country__trigger', open && 'is-open')}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((next) => !next);
          setQuery('');
          window.setTimeout(() => inputRef.current?.focus(), 0);
        }}
      >
        <span className={cn('country__value', !value && 'country__value--empty')}>
          {value ? (
            <>
              <span className="country__flag">{flagEmoji(value)}</span>
              {countryName(value)}
            </>
          ) : (
            placeholder
          )}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>

      {open ? (
        <div className="country__menu" role="listbox" aria-label="Countries">
          <div className="country__search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search countries"
              aria-label="Search countries"
            />
            {query ? (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={14} />
              </button>
            ) : null}
          </div>
          <div className="country__list">
            {filtered.length === 0 ? <p className="country__empty">No country found.</p> : null}
            {filtered.map((country) => (
              <button
                key={country.code}
                type="button"
                role="option"
                aria-selected={country.code === value}
                className={cn('country__option', country.code === value && 'is-selected')}
                onClick={() => {
                  onChange(country.code);
                  setOpen(false);
                }}
              >
                <span className="country__flag">{flagEmoji(country.code)}</span>
                <span>{countryName(country.code)}</span>
                <span className="country__code">{country.code}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
}: PropsWithChildren<{
  open: boolean;
  onClose: () => void;
  title: string;
  footer?: ReactNode;
  wide?: boolean;
}>) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="modal__backdrop" aria-label="Close" onClick={onClose} />
      <div className={cn('modal__panel', wide && 'modal__panel--wide')}>
        <div className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty__icon">{icon}</div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('skeleton', className)} aria-hidden="true" />;
}
