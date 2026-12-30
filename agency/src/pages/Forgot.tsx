import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/Layouts';
import { Alert, Button, Field, TextInput } from '../components/ui';
import { friendlyAuthError } from '../lib/rpc';
import { supabase } from '../lib/supabase';

/** Şifre sıfırlama: e-posta adresine 6 haneli kod gönderilir. */
export default function Forgot() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Geçerli bir e-posta adresi girin.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/reset`,
    });
    setBusy(false);
    if (err) {
      setError(friendlyAuthError(err));
      return;
    }
    navigate(`/verify?email=${encodeURIComponent(cleanEmail)}&mode=recovery`);
  };

  return (
    <AuthLayout
      title="Şifre sıfırlama"
      subtitle="Kayıtlı e-posta adresinize 6 haneli sıfırlama kodu göndereceğiz."
      footer={
        <p className="auth-switch">
          <Link to="/login">Giriş sayfasına dön</Link>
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
        <Button type="submit" loading={busy} className="btn-block">
          Sıfırlama kodu gönder
        </Button>
      </form>
    </AuthLayout>
  );
}
