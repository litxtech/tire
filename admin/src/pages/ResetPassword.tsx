import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/icons';
import { Loading } from '../components/ui';
import { supabase } from '../lib/supabase';

export function ResetPassword() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    document.title = 'Sigo Yönetim — Şifre Yenileme';
    supabase.auth
      .getSession()
      .then(({ data }) => setHasSession(Boolean(data.session)))
      .finally(() => setChecking(false));
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Şifre en az 8 karakter olmalıdır.');
      return;
    }
    if (password !== confirm) {
      setError('Şifreler eşleşmiyor.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell single">
      <main className="auth-panel">
        <div className="auth-card">
          <div className="auth-brand inline">
            <span className="brand-mark">Sigo</span>
            <span className="brand-sub">Yönetim Paneli</span>
          </div>

          {checking ? (
            <Loading label="Bağlantı doğrulanıyor…" />
          ) : done ? (
            <>
              <header className="auth-head">
                <h2>Şifreniz güncellendi</h2>
                <p>Yeni şifrenizle oturum açabilirsiniz.</p>
              </header>
              <button className="btn primary full" onClick={() => navigate('/', { replace: true })}>
                Devam et
              </button>
            </>
          ) : !hasSession ? (
            <>
              <header className="auth-head">
                <h2>Bağlantı geçersiz</h2>
                <p>
                  Şifre sıfırlama bağlantısının süresi dolmuş veya bu tarayıcıda açılmamış. Giriş
                  ekranından yeni bir bağlantı isteyin.
                </p>
              </header>
              <Link className="btn primary full" to="/login">
                Giriş ekranına git
              </Link>
            </>
          ) : (
            <>
              <header className="auth-head">
                <h2>Yeni şifre belirleyin</h2>
                <p>En az 8 karakter kullanın. Eski şifreniz geçersiz olacak.</p>
              </header>
              <form onSubmit={handleSubmit} noValidate>
                <label className="field">
                  <span>Yeni şifre</span>
                  <span className="password-wrap">
                    <input
                      type="password"
                      autoComplete="new-password"
                      autoFocus
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </span>
                </label>
                <label className="field">
                  <span>Yeni şifre (tekrar)</span>
                  <span className="password-wrap">
                    <input
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                    />
                  </span>
                </label>
                {error && <div className="alert error">{error}</div>}
                <button className="btn primary full" disabled={busy} type="submit">
                  {busy ? 'Kaydediliyor…' : 'Şifreyi güncelle'}
                </button>
              </form>
            </>
          )}

          <div className="auth-security">
            <Icon name="lock" size={15} />
            <span>Şifre değişikliği tüm diğer oturumları etkilemez; gerekirse oturumları kapatın.</span>
          </div>
        </div>
        <p className="auth-copyright">© Sigo — Yalnızca yetkili personel</p>
      </main>
    </div>
  );
}
