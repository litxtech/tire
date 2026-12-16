import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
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
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'accent' | 'positive' | 'warning' | 'danger';
}) {
  return (
    <div className={`stat ${tone}`}>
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
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="tabs" role="tablist">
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
            <button
              key={preset.label}
              className={`btn tiny ${active ? 'primary' : ''}`}
              onClick={() => {
                onFrom(range.from);
                onTo(range.to);
              }}
            >
              {preset.label}
            </button>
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

export function CopyText({ value }: { value: string | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="muted">—</span>;
  return (
    <span className="copy-text">
      <code>{value}</code>
      <button
        className="link-button"
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          });
        }}
      >
        {copied ? 'Kopyalandı' : 'Kopyala'}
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
