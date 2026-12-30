import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/Layouts';
import { Alert, Button, Field, SelectInput, TextInput } from '../components/ui';
import { COUNTRIES } from '../lib/countries';
import { useDebounced } from '../lib/hooks';
import { friendlyAuthError } from '../lib/rpc';
import { supabase } from '../lib/supabase';

const LANGUAGES: { code: string; label: string }[] = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'ar', label: 'العربية' },
  { code: 'ru', label: 'Русский' },
];

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

function isAdult(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age >= 18;
}

type NameState = 'idle' | 'checking' | 'ok' | 'taken' | 'error';

/**
 * Ajans hesabı kaydı: e-posta + şifre, kullanıcı adı, doğum tarihi (18+),
 * ülke ve dil. Supabase Auth kullanıcıyı oluşturur; 6 haneli e-posta kodu
 * `/verify` sayfasında doğrulanır.
 */
export default function Signup() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [countryCode, setCountryCode] = useState('TR');
  const [language, setLanguage] = useState('tr');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameState, setNameState] = useState<NameState>('idle');

  const cleanUsername = username.trim().toLowerCase();
  const debouncedUsername = useDebounced(cleanUsername, 350);

  const countryOptions = useMemo(
    () =>
      COUNTRIES.filter((c) => c.active)
        .slice()
        .sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    []
  );

  useEffect(() => {
    let cancelled = false;
    if (!debouncedUsername) {
      setNameState('idle');
      return;
    }
    if (!USERNAME_RE.test(debouncedUsername)) {
      setNameState('idle');
      return;
    }
    setNameState('checking');
    void Promise.resolve(
      supabase.rpc('is_username_available', { p_username: debouncedUsername })
    )
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) {
          setNameState('error');
          return;
        }
        setNameState(data === true ? 'ok' : 'taken');
      })
      .catch(() => {
        if (!cancelled) setNameState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedUsername]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Geçerli bir e-posta adresi girin.');
      return;
    }
    if (!USERNAME_RE.test(cleanUsername)) {
      setError('Kullanıcı adı 3-20 karakter; küçük harf, rakam ve alt çizgi olmalıdır.');
      return;
    }
    if (nameState === 'taken') {
      setError('Bu kullanıcı adı alınmış. Başka bir ad deneyin.');
      return;
    }
    if (password.length < 6) {
      setError('Şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (!isAdult(birthDate)) {
      setError('Bu hizmet için 18 yaşından büyük olmalısınız.');
      return;
    }
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          username: cleanUsername,
          birth_date: birthDate,
          country_code: countryCode,
          language,
        },
      },
    });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err));
      return;
    }
    if (data.session) {
      navigate('/', { replace: true });
      return;
    }
    navigate(`/verify?email=${encodeURIComponent(cleanEmail)}&mode=signup`);
  };

  return (
    <AuthLayout
      title="Ajans hesabı oluştur"
      subtitle="E-posta adresinize 6 haneli doğrulama kodu gönderilecek."
      footer={
        <p className="auth-switch">
          Zaten hesabınız var mı? <Link to="/login">Giriş yapın</Link>
        </p>
      }
    >
      <form className="form" onSubmit={submit} noValidate>
        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        <Field label="E-posta" required>
          <TextInput
            type="email"
            autoComplete="email"
            placeholder="ornek@sirket.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field
          label="Kullanıcı adı"
          required
          hint="3-20 karakter; küçük harf, rakam ve alt çizgi."
          error={
            nameState === 'taken'
              ? 'Bu kullanıcı adı alınmış.'
              : nameState === 'error'
                ? 'Uygunluk kontrol edilemedi; yine de deneyebilirsiniz.'
                : undefined
          }
        >
          <TextInput
            autoComplete="username"
            placeholder="ajans_ekibi"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
            maxLength={20}
            required
          />
          {nameState === 'ok' && <span className="field-ok">Bu kullanıcı adı uygun.</span>}
          {nameState === 'checking' && <span className="field-hint">Kontrol ediliyor…</span>}
        </Field>
        <Field label="Şifre" required hint="En az 6 karakter.">
          <TextInput
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <div className="form-grid-2">
          <Field label="Doğum tarihi" required hint="18 yaşından büyük olmalısınız.">
            <TextInput
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              max={new Date().toISOString().slice(0, 10)}
              required
            />
          </Field>
          <Field label="Ülke" required>
            <SelectInput value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.nameTr} ({c.code})
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <Field label="Uygulama dili">
          <SelectInput value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </SelectInput>
        </Field>
        <p className="form-note">
          Kaydolarak <a href="https://sigochat.com/legal/agency" target="_blank" rel="noreferrer">Ajans Programı Politikası</a>’nı
          okuduğunuzu kabul etmiş olursunuz. Ajans başvurunuzu doğrulama sonrasında tamamlayacaksınız.
        </p>
        <Button type="submit" loading={busy} className="btn-block">
          Kayıt ol ve kodu gönder
        </Button>
      </form>
    </AuthLayout>
  );
}
