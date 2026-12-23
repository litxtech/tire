import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { supabase } from '../lib/supabase';

function loginError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (lower.includes('email not confirmed')) return 'E-posta adresi doğrulanmamış.';
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyin.';
  }
  return message;
}

export function Login() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forgotMode, setForgotMode] = useState(false);

  useEffect(() => {
    document.title = 'Sigo Yönetim — Giriş';
  }, []);

  useEffect(() => {
    if (session && !forgotMode) navigate('/', { replace: true });
  }, [session, forgotMode, navigate]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (forgotMode) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setNotice(
          'Bu adres yönetim hesabına aitse şifre sıfırlama bağlantısı gönderildi. Gelen kutunuzu kontrol edin.',
        );
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      }
    } catch (caught) {
      setError(loginError(caught instanceof Error ? caught.message : String(caught)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div className="auth-brand">
          <span className="brand-mark">Sigo</span>
          <span className="brand-sub">Yönetim Paneli</span>
        </div>
        <div className="auth-hero-copy">
          <h1>Platformu tek merkezden yönetin.</h1>
          <p>
            Kullanıcılar, finans, çağrılar, KYC ve destek süreçleri; rol bazlı yetkilendirme ve
            değiştirilemez denetim kayıtlarıyla.
          </p>
          <ul className="hero-points">
            <li>
              <Icon name="shield" size={18} />
              Yetkiler sunucuda doğrulanır, arayüzde yalnızca görünürlük değişir.
            </li>
            <li>
              <Icon name="audit" size={18} />
              Kritik işlemler gerekçesiyle birlikte denetim kaydına yazılır.
            </li>
            <li>
              <Icon name="lock" size={18} />
              Kimlik belgeleri yalnızca süreli bağlantı ile görüntülenir.
            </li>
          </ul>
        </div>
        <p className="auth-hero-foot">
          Bu alan yalnızca yetkili yöneticiler içindir. Tüm oturumlar kayıt altına alınır.
        </p>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <header className="auth-head">
            <h2>{forgotMode ? 'Şifre sıfırlama' : 'Yönetici girişi'}</h2>
            <p>
              {forgotMode
                ? 'Yönetim hesabınızın e-posta adresini girin.'
                : 'Devam etmek için yönetici hesabınızla oturum açın.'}
            </p>
          </header>

          <form onSubmit={handleSubmit} noValidate>
            <label className="field">
              <span>E-posta</span>
              <input
                type="email"
                autoComplete="username"
                autoFocus
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="yonetici@ornek.com"
              />
            </label>

            {!forgotMode && (
              <label className="field">
                <span>Şifre</span>
                <span className="password-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                  </button>
                </span>
              </label>
            )}

            {error && <div className="alert error">{error}</div>}
            {notice && <div className="alert success">{notice}</div>}

            <button
              type="submit"
              className="btn primary full"
              disabled={busy || !email.trim() || (!forgotMode && !password)}
            >
              {busy ? 'Lütfen bekleyin…' : forgotMode ? 'Sıfırlama bağlantısı gönder' : 'Giriş yap'}
            </button>
          </form>

          <div className="auth-links">
            {forgotMode ? (
              <button className="link-button" onClick={() => setForgotMode(false)} type="button">
                Giriş ekranına dön
              </button>
            ) : (
              <button className="link-button" onClick={() => setForgotMode(true)} type="button">
                Şifremi unuttum
              </button>
            )}
          </div>

          <div className="auth-security">
            <Icon name="lock" size={15} />
            <span>
              Giriş sonrası 6 haneli kapı kodu istenir. Oturum kapatılana kadar tekrar
              doğrulama gerekmez. 30 dakika işlem yapılmayan oturumlar otomatik kapatılır.
            </span>
          </div>
        </div>
        <p className="auth-copyright">© Sigo — Yalnızca yetkili personel</p>
      </main>
    </div>
  );
}
