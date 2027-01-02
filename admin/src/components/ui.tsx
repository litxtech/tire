import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { Icon } from './icons';
import { dateInputValue, localInputDate } from '../lib/format';

export type BadgeTone = 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate';

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = '',
  padded = true,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="card-sub">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'card-body' : 'card-body flush'}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = 'default',
  compact = false,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'accent' | 'positive' | 'warning' | 'danger';
  compact?: boolean;
}) {
  return (
    <div className={`stat ${tone} ${compact ? 'compact' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export function Spinner({ large = false }: { large?: boolean }) {
  return <div className={`spinner ${large ? 'large' : ''}`} />;
}

export function Loading({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <div className="loading-block">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div className="alert error">
      <div>
        <strong>İşlem tamamlanamadı.</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button className="btn small" onClick={onRetry}>
          Tekrar dene
        </button>
      )}
    </div>
  );
}

export function Empty({
  title = 'Kayıt bulunamadı',
  hint = 'Bu filtrelerle eşleşen veri yok.',
}: {
  title?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-mark">∅</div>
      <strong>{title}</strong>
      <span>{hint}</span>
    </div>
  );
}

export function InfoBanner({
  children,
  title,
  tone = 'info',
}: {
  children: ReactNode;
  title?: string;
  tone?: 'info' | 'warning' | 'danger';
}) {
  return (
    <div className={`info-banner ${tone}`}>
      {title && <strong>{title}</strong>}
      <div>{children}</div>
    </div>
  );
}

export function Pager({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.floor(offset / limit) + 1;
  return (
    <div className="pager">
      <span className="muted">
        {total === 0
          ? '0 kayıt'
          : `${offset + 1}–${Math.min(offset + limit, total)} / ${total} kayıt`}
      </span>
      <div className="pager-buttons">
        <button
          className="btn small"
          disabled={offset <= 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
          aria-label="Önceki sayfa"
        >
          <Icon name="chevronLeft" size={16} />
        </button>
        <span className="pager-page">
          {page} / {pages}
        </span>
        <button
          className="btn small"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
          aria-label="Sonraki sayfa"
        >
          <Icon name="chevronRight" size={16} />
        </button>
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onMouseDown={onClose}>
      <div
        className={`modal ${wide ? 'wide' : ''}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="card-sub">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  required = false,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <em className="req"> *</em>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  className = '',
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div className={`tabs ${className}`.trim()} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={active === tab.id}
          className={`tab ${active === tab.id ? 'active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function DateRange({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  const now = new Date();
  const presets: { label: string; range: () => { from: string; to: string } }[] = [
    {
      label: 'Bugün',
      range: () => {
        const today = dateInputValue(0);
        return { from: today, to: today };
      },
    },
    {
      label: 'Dün',
      range: () => {
        const yesterday = dateInputValue(1);
        return { from: yesterday, to: yesterday };
      },
    },
    { label: '7 gün', range: () => ({ from: dateInputValue(6), to: dateInputValue(0) }) },
    { label: '30 gün', range: () => ({ from: dateInputValue(29), to: dateInputValue(0) }) },
    { label: '90 gün', range: () => ({ from: dateInputValue(89), to: dateInputValue(0) }) },
    {
      label: 'Bu ay',
      range: () => ({
        from: localInputDate(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: dateInputValue(0),
      }),
    },
    {
      label: 'Geçen ay',
      range: () => ({
        from: localInputDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: localInputDate(new Date(now.getFullYear(), now.getMonth(), 0)),
      }),
    },
  ];

  return (
    <div className="date-range">
      <label className="inline-field">
        <span>Başlangıç</span>
        <input type="date" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} />
      </label>
      <label className="inline-field">
        <span>Bitiş</span>
        <input type="date" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} />
      </label>
      <div className="preset-row">
        {presets.map((preset) => {
          const range = preset.range();
          const active = range.from === from && range.to === to;
          return (
            <Chip
              key={preset.label}
              active={active}
              onClick={() => {
                onFrom(range.from);
                onTo(range.to);
              }}
            >
              {preset.label}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}

export function ReasonModal({
  open,
  title,
  description,
  confirmLabel = 'Onayla',
  danger = false,
  reasonRequired = true,
  minReasonLength = 3,
  busy = false,
  error = null,
  reasonLabel = 'Gerekçe',
  reasonPlaceholder = 'İşlemin nedenini yazın…',
  onCancel,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  reasonRequired?: boolean;
  minReasonLength?: number;
  busy?: boolean;
  error?: string | null;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const disabled =
    busy || (reasonRequired && reason.trim().length < minReasonLength);

  return (
    <Modal
      open={open}
      title={title}
      subtitle={description}
      onClose={() => {
        if (!busy) onCancel();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onCancel} disabled={busy}>
            Vazgeç
          </button>
          <button
            className={`btn ${danger ? 'danger' : 'primary'}`}
            disabled={disabled}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? 'İşleniyor…' : confirmLabel}
          </button>
        </div>
      }
    >
      {children}
      <Field
        label={reasonLabel}
        required={reasonRequired}
        hint={
          reasonRequired
            ? `Denetim kaydına yazılır; en az ${minReasonLength} karakter.`
            : 'İsteğe bağlı.'
        }
      >
        <textarea
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={reasonPlaceholder}
        />
      </Field>
      {error && <div className="alert error">{error}</div>}
    </Modal>
  );
}

export function JsonBlock({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="muted">—</span>;
  let text: string;
  try {
    text = JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  return <pre className="json">{text}</pre>;
}

export function copyToClipboard(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(value)
      .then(() => true)
      .catch(() => legacyCopy(value));
  }
  return Promise.resolve(legacyCopy(value));
}

function legacyCopy(value: string): boolean {
  if (typeof document === 'undefined') return false;
  const area = document.createElement('textarea');
  area.value = value;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

export function CopyText({
  value,
  copy,
  label,
  mono = true,
}: {
  value: string | null | undefined;
  /** Ekranda gösterilenden başka bir metin kopyalanacaksa (örn. @ önsüz kullanıcı adı). */
  copy?: string | null;
  label?: string;
  mono?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  if (!value) return <span className="muted">—</span>;

  const payload = copy ?? value;
  const flash = (next: 'done' | 'fail') => {
    setState(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1400);
  };

  return (
    <span className={`copy-text ${state === 'done' ? 'copied' : ''}`}>
      {mono ? <code>{value}</code> : <span className="copy-value">{value}</span>}
      <button
        type="button"
        className="copy-btn"
        title={state === 'done' ? 'Kopyalandı' : state === 'fail' ? 'Kopyalanamadı' : 'Kopyala'}
        aria-label={`${label ?? 'Değer'} kopyala`}
        onClick={() => {
          void copyToClipboard(payload).then((ok) => flash(ok ? 'done' : 'fail'));
        }}
      >
        <Icon name={state === 'done' ? 'check' : 'copy'} size={13} />
        <span className="copy-label">
          {state === 'done' ? 'Kopyalandı' : state === 'fail' ? 'Kopyalanamadı' : 'Kopyala'}
        </span>
      </button>
    </span>
  );
}

export function KeyValue({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv">
      {rows.map(([key, value], index) => (
        <div key={index}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------- compact controls (finance) */

export function IconButton({
  icon,
  label,
  onClick,
  tone = 'default',
  size = 'md',
  disabled = false,
  className = '',
}: {
  icon: string;
  label: string;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  tone?: 'default' | 'outline' | 'danger' | 'primary';
  size?: 'md' | 'sm' | 'xs';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`icon-btn ${size !== 'md' ? size : ''} ${tone !== 'default' ? tone : ''} ${className}`.trim()}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <Icon name={icon} size={size === 'xs' ? 14 : size === 'sm' ? 15 : 18} />
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { id: T; label: string; count?: number; disabled?: boolean }[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={`seg-item ${value === option.id ? 'active' : ''}`}
          aria-pressed={value === option.id}
          disabled={option.disabled}
          onClick={() => onChange(option.id)}
        >
          {option.label}
          {option.count !== undefined && <span className="seg-count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Chip({
  active = false,
  children,
  onClick,
  count,
  title,
  icon,
  disabled = false,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  count?: ReactNode;
  title?: string;
  icon?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`chip ${active ? 'active' : ''}`}
      onClick={onClick}
      title={title}
      disabled={disabled}
      aria-pressed={active}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
      {count !== undefined && <span className="chip-count">{count}</span>}
    </button>
  );
}

export interface MenuItem {
  id?: string;
  label: string;
  hint?: string;
  icon?: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

export function ActionMenu({
  label = 'Dışa aktar',
  items,
  disabled = false,
  icon = 'download',
  align = 'right',
}: {
  label?: string;
  items: MenuItem[];
  disabled?: boolean;
  icon?: string;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: globalThis.MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="btn xs"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={icon} size={14} />
        {label}
        <Icon name="chevronDown" size={13} />
      </button>
      {open && (
        <div className={`menu-panel ${align === 'left' ? 'left' : ''}`} role="menu">
          {items.map((item, index) => (
            <button
              key={item.id ?? index}
              type="button"
              role="menuitem"
              className={`menu-item ${item.danger ? 'danger' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon && <Icon name={item.icon} size={15} />}
              <span className="menu-label">{item.label}</span>
              {item.hint && <span className="menu-hint">{item.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Note({
  children,
  tone = 'info',
  icon = 'info',
  title,
}: {
  children: ReactNode;
  tone?: 'info' | 'warning' | 'danger';
  icon?: string;
  title?: string;
}) {
  return (
    <div className={`note ${tone}`}>
      <Icon name={icon} size={15} />
      <div>
        {title && <strong>{title}</strong>}
        {children}
      </div>
    </div>
  );
}
