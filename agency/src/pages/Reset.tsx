import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/Layouts';
import { Alert, Button, Field, TextInput } from '../components/ui';
import { friendlyAuthError } from '../lib/rpc';
import { supabase } from '../lib/supabase';

/** Yeni şifre belirleme. Oturum, doğrulama koduyla (recovery) kurulmuş olmalıdır. */
export default function Reset() {
  const navigate = useNavigate();
  const { session, booting } = useAuth();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (password !== repeat) {
      setError('Şifreler eşleşmiyor.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err));
      return;
    }
    setDone(true);
    window.setTimeout(() => navigate('/', { replace: true }), 900);
  };

  if (!booting && !session) {
    return (
      <AuthLayout title="Yeni şifre belirle" subtitle="Şifre sıfırlama oturumu bulunamadı.">
        <Alert kind="warning">Kod doğrulaması yapılmadan bu sayfaya gelindi. Lütfen sıfırlama akışını yeniden başlatın.</Alert>
        <div className="auth-actions">
          <Link to="/forgot" className="btn btn-primary btn-block">
            <span>Şifremi unuttum</span>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Yeni şifre belirle" subtitle="Ajans hesabınız için yeni bir şifre girin.">
      <form className="form" onSubmit={submit} noValidate>
        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {done && <Alert kind="success">Şifreniz güncellendi. Yönlendiriliyorsunuz…</Alert>}
        <Field label="Yeni şifre" required hint="En az 6 karakter.">
          <TextInput
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <Field label="Yeni şifre (tekrar)" required>
          <TextInput
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" loading={busy} className="btn-block" disabled={done}>
          Şifreyi güncelle
        </Button>
      </form>
    </AuthLayout>
  );
}
