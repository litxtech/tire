import { useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Brand } from './Layouts';
import { Icon } from './icons';
import { ThemeToggle } from './ThemeToggle';
import { Alert, Button, Field, TextInput } from './ui';
import { friendlyError } from '../lib/rpc';

function passwordScore(value: string): number {
  if (!value) return 0;
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(4, score);
}

/**
 * İlk giriş şifre değiştirme kapısı. Ajans başvurusunda e-posta ile gönderilen
 * geçici şifreyle giriş yapan kullanıcı, yeni şifresini iki kez yazana kadar
 * panel içeriğine erişemez. Kaydettikten sonra zorunlu değişim bayrağı kalkar
 * ve sonraki girişlerde bu kart bir daha açılmaz.
 */
export function ChangePasswordGate() {
  const { email, changePassword, signOut, refreshMe } = useAuth();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const score = useMemo(() => passwordScore(password), [password]);
  const longEnough = password.length >= 8;
  const hasLetterAndDigit = /[A-Za-z]/.test(password) && /\d/.test(password);
  const matches = repeat.length > 0 && password === repeat;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!longEnough) {
      setError('Yeni şifreniz en az 8 karakter olmalıdır.');
      return;
    }
    if (password !== repeat) {
      setError('Girdiğiniz şifreler birbiriyle eşleşmiyor.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changePassword(password);
      setDone(true);
      void refreshMe();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pw-page">
      <div className="pw-page-top">
        <Brand link={false} />
        <ThemeToggle compact />
      </div>
      <div className="pw-card">
        <div className="pw-glow" aria-hidden="true" />
        <div className="pw-icon">
          <Icon name="shield" size={24} />
        </div>
        <span className="pw-eyebrow">AJANS PANELİ · İLK GİRİŞ</span>
        <h1 className="pw-title">Yeni şifrenizi belirleyin</h1>
        <p className="pw-text">
          Hoş geldiniz{email ? `, ${email}` : ''}. E-posta ile gönderilen geçici şifreyle giriş yaptınız.
          Güvenliğiniz için yeni şifrenizi iki kez yazın; bundan sonraki girişlerde şifre değiştirme kartı bir daha açılmaz.
        </p>

        <form className="pw-form form" onSubmit={submit} noValidate>
          {error && (
            <Alert kind="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}
          {done && <Alert kind="success">Şifreniz kaydedildi. Panele yönlendiriliyorsunuz…</Alert>}

          <Field label="Yeni şifre" required hint="En az 8 karakter, harf ve rakam içermelidir.">
            <TextInput
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              disabled={busy || done}
              autoFocus
              required
            />
          </Field>

          <div className="pw-meter" aria-hidden="true">
            <div className="pw-meter-track">
              <div className={`pw-meter-fill pw-meter-level-${score}`} style={{ width: `${Math.max(8, score * 25)}%` }} />
            </div>
            <div className="pw-rules">
              <span className={longEnough ? 'pw-rule pw-rule-ok' : 'pw-rule'}>
                <Icon name="check" size={13} /> En az 8 karakter
              </span>
              <span className={hasLetterAndDigit ? 'pw-rule pw-rule-ok' : 'pw-rule'}>
                <Icon name="check" size={13} /> Harf ve rakam
              </span>
            </div>
          </div>

          <Field label="Yeni şifre (tekrar)" required>
            <TextInput
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={repeat}
              onChange={(e) => {
                setRepeat(e.target.value);
                setError(null);
              }}
              disabled={busy || done}
              required
            />
          </Field>
          {repeat.length > 0 && (
            <p className={matches ? 'pw-match pw-match-ok' : 'pw-match'}>
              {matches ? 'Şifreler eşleşiyor.' : 'Şifreler henüz eşleşmiyor.'}
            </p>
          )}

          <Button type="submit" loading={busy} className="btn-block" disabled={done}>
            Şifremi kaydet ve devam et
          </Button>
        </form>

        <div className="pw-foot">
          <span>Bu hesap sizin değil mi?</span>
          <button
            type="button"
            className="pw-signout"
            onClick={() => {
              void signOut();
            }}
          >
            Farklı hesapla giriş yap
          </button>
        </div>
      </div>
      <p className="pw-legal">© SigoChat · Ajans Yönetim Portalı</p>
    </div>
  );
}
