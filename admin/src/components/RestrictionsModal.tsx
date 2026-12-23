import { useEffect, useState } from 'react';
import { Field, Modal } from './ui';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime } from '../lib/format';

export interface UserRestrictionsState {
  user_id: string;
  account_status: string;
  message_daily_limit: number | null;
  post_daily_limit: number | null;
  posts_blocked: boolean;
  restrictions_updated_at: string | null;
  messages_today: number;
  posts_today: number;
  day_start: string;
}

type PostMode = 'none' | 'blocked' | 'quota';

export function restrictionSummary(state: UserRestrictionsState | null): {
  message: string;
  post: string;
} {
  if (!state) return { message: '—', post: '—' };
  return {
    message:
      state.message_daily_limit == null
        ? 'Sınırsız'
        : `Günde ${state.message_daily_limit} mesaj (bugün ${state.messages_today})`,
    post: state.posts_blocked
      ? 'Kapalı'
      : state.post_daily_limit == null
        ? 'Sınırsız'
        : `Günde ${state.post_daily_limit} gönderi (bugün ${state.posts_today})`,
  };
}

export function RestrictionsModal({
  open,
  userId,
  username,
  onClose,
  onSaved,
}: {
  open: boolean;
  userId: string;
  username: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [state, setState] = useState<UserRestrictionsState | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [messageEnabled, setMessageEnabled] = useState(false);
  const [messageLimit, setMessageLimit] = useState('10');
  const [postMode, setPostMode] = useState<PostMode>('none');
  const [postLimit, setPostLimit] = useState('1');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setLoadError(null);
    setError(null);
    setReason('');
    rpc<UserRestrictionsState>('admin_get_user_restrictions', { p_user_id: userId })
      .then((result) => {
        if (!alive) return;
        setState(result);
        setMessageEnabled(result.message_daily_limit != null);
        setMessageLimit(String(result.message_daily_limit ?? 10));
        setPostMode(result.posts_blocked ? 'blocked' : result.post_daily_limit != null ? 'quota' : 'none');
        setPostLimit(String(result.post_daily_limit ?? 1));
      })
      .catch((caught) => {
        if (alive) setLoadError(friendlyError(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, userId]);

  const parsedMessage = messageEnabled ? Number(messageLimit) : null;
  const parsedPost = postMode === 'quota' ? Number(postLimit) : null;
  const messageInvalid =
    messageEnabled &&
    (messageLimit.trim() === '' ||
      !Number.isInteger(parsedMessage) ||
      (parsedMessage as number) < 0 ||
      (parsedMessage as number) > 10000);
  const postInvalid =
    postMode === 'quota' &&
    (postLimit.trim() === '' ||
      !Number.isInteger(parsedPost) ||
      (parsedPost as number) < 0 ||
      (parsedPost as number) > 1000);
  const active = messageEnabled || postMode !== 'none';
  const reasonTooShort = active && reason.trim().length < 3;

  async function save() {
    if (messageInvalid || postInvalid) {
      setError('Kota değerlerini kontrol edin.');
      return;
    }
    if (reasonTooShort) {
      setError('Kısıtlama uygulanırken gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc('admin_set_user_restrictions', {
        p_user_id: userId,
        p_message_daily_limit: messageEnabled ? parsedMessage : null,
        p_post_daily_limit: postMode === 'quota' ? parsedPost : null,
        p_posts_blocked: postMode === 'blocked',
        p_reason: reason.trim() || null,
      });
      onSaved();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Mesaj ve gönderi kısıtlaması"
      subtitle={`@${username} · Kısıtlar Europe/Istanbul gününe göre sıfırlanır.`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button
            className={`btn ${active ? 'danger' : 'primary'}`}
            onClick={() => void save()}
            disabled={busy || loading || !!loadError || messageInvalid || postInvalid || reasonTooShort}
          >
            {busy ? 'Kaydediliyor…' : 'Kısıtlamayı uygula'}
          </button>
        </div>
      }
    >
      {loading ? (
        <p className="muted">Mevcut kısıtlamalar yükleniyor…</p>
      ) : loadError ? (
        <div className="alert error">{loadError}</div>
      ) : (
        <>
          {state && (
            <div className="info-banner">
              <div>
                Bugün kullanım: <strong>{state.messages_today}</strong> mesaj,{' '}
                <strong>{state.posts_today}</strong> gönderi.
                {state.restrictions_updated_at
                  ? ` Son kısıt güncellemesi: ${formatDateTime(state.restrictions_updated_at)}.`
                  : ' Henüz kısıt uygulanmamış.'}
              </div>
            </div>
          )}

          <div className="sub-block">
            <h3>Günlük mesaj kotası</h3>
            <label className="row gap" style={{ alignItems: 'center', marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={messageEnabled}
                onChange={(event) => setMessageEnabled(event.target.checked)}
              />
              <span>Mesaj kotası uygula (kapalıysa sınırsız)</span>
            </label>
            {messageEnabled && (
              <Field
                label="Günde en fazla mesaj"
                hint="0 girilirse kullanıcı hiç mesaj gönderemez. Kota dolunca yeni mesaj reddedilir."
              >
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={1}
                  value={messageLimit}
                  onChange={(event) => setMessageLimit(event.target.value)}
                />
              </Field>
            )}
          </div>

          <div className="sub-block">
            <h3>Gönderi kısıtı</h3>
            <Field label="Gönderi paylaşımı">
              <select
                value={postMode}
                onChange={(event) => setPostMode(event.target.value as PostMode)}
              >
                <option value="none">Kısıt yok (sınırsız)</option>
                <option value="blocked">Gönderi paylaşımı tamamen kapalı</option>
                <option value="quota">Günlük gönderi kotası</option>
              </select>
            </Field>
            {postMode === 'quota' && (
              <Field
                label="Günde en fazla gönderi"
                hint="0 girilirse kullanıcı hiç gönderi paylaşamaz."
              >
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step={1}
                  value={postLimit}
                  onChange={(event) => setPostLimit(event.target.value)}
                />
              </Field>
            )}
          </div>

          <Field
            label={active ? 'Gerekçe (zorunlu)' : 'Gerekçe (kısıt kaldırma için isteğe bağlı)'}
            required={active}
          >
            <textarea
              rows={3}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Örn. yüksek hacimli istenmeyen mesaj gönderimi…"
            />
          </Field>

          {error && <div className="alert error">{error}</div>}
          <p className="muted small">
            Tüm değişiklikler gerekçesiyle birlikte yönetici denetim kaydına yazılır. Sıfır değeri
            ilgili eylemi tamamen engeller.
          </p>
        </>
      )}
    </Modal>
  );
}
