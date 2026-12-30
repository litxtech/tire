import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/Layouts';
import { Alert, Button, Field, TextInput } from '../components/ui';
import { friendlyAuthError } from '../lib/rpc';
import { supabase } from '../lib/supabase';

/**
 * Ajans girişi: e-posta + şifre (Supabase Auth). Hesap onaylanmamışsa
 * 6 haneli e-posta kodu doğrulama sayfasına yönlendirilir.
 */
export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, booting } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const from = (location.state as { from?: string } | null)?.from || '/';

  useEffect(() => {
    if (!booting && session) navigate(from, { replace: true });
  }, [booting, session, from, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('E-posta ve şifrenizi girin.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    setBusy(false);
    if (err) {
      const code = (err.code || '').toLowerCase();
      const msg = (err.message || '').toLowerCase();
      if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
        navigate(`/verify?email=${encodeURIComponent(cleanEmail)}&mode=signup`);
        return;
      }
      setError(friendlyAuthError(err));
      return;
    }
    navigate(from, { replace: true });
  };

  return (
    <AuthLayout
      title="Ajans girişi"
      subtitle="Ajans başvurunuzda verdiğiniz e-posta ve adresinize gönderilen geçici şifreyle giriş yapın. İlk girişte yeni şifrenizi belirlemeniz istenir; sonraki girişlerde şifre değiştirme kartı açılmaz."
      footer={
        <p className="auth-switch">
          Henüz ajans hesabınız yok mu? <Link to="/signup">Ajans kaydı oluşturun</Link>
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
        <Field label="Şifre" required>
          <TextInput
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <div className="form-row-between">
          <Link to="/forgot" className="link-sm">
            Şifremi unuttum
          </Link>
        </div>
        <Button type="submit" loading={busy} className="btn-block">
          Giriş yap
        </Button>
      </form>
    </AuthLayout>
  );
}
