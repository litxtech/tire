import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/Layouts';
import { Alert, Button, Field, TextInput } from '../components/ui';
import { friendlyAuthError } from '../lib/rpc';
import { supabase } from '../lib/supabase';

const RESEND_SECONDS = 60;

/**
 * E-posta OTP doğrulama: kayıt (`mode=signup`) veya şifre sıfırlama
 * (`mode=recovery`) için 6 haneli kod. Kod 6 haneye ulaşınca otomatik gönderilir.
 */
export default function VerifyOtp() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const email = (params.get('email') || '').trim().toLowerCase();
  const mode = params.get('mode') === 'recovery' ? 'recovery' : 'signup';

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const lastTried = useRef('');

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const verify = useCallback(
    async (token: string) => {
      if (!email || token.length !== 6 || busy) return;
      lastTried.current = token;
      setBusy(true);
      setError(null);
      const { error: err } = await supabase.auth.verifyOtp({ type: mode, email, token });
      setBusy(false);
      if (err) {
        setError(friendlyAuthError(err));
        return;
      }
      if (mode === 'recovery') {
        navigate('/reset', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    },
    [email, mode, busy, navigate]
  );

  // Kod 6 haneye ulaşınca bir kez otomatik doğrula.
  useEffect(() => {
    if (code.length === 6 && code !== lastTried.current) {
      void verify(code);
    }
  }, [code, verify]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) {
      setError('6 haneli doğrulama kodunu girin.');
      return;
    }
    if (code === lastTried.current) lastTried.current = '';
    void verify(code);
  };

  const resend = async () => {
    if (resendIn > 0 || busy || !email) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    const result =
      mode === 'recovery'
        ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset` })
        : await supabase.auth.resend({ type: 'signup', email });
    setBusy(false);
    if (result.error) {
      setError(friendlyAuthError(result.error));
      return;
    }
    setInfo('Yeni kod e-posta adresinize gönderildi.');
    setResendIn(RESEND_SECONDS);
  };

  if (!email) {
    return (
      <AuthLayout title="E-posta doğrulama" subtitle="Doğrulama yapılacak e-posta adresi bulunamadı.">
        <Alert kind="warning">Bağlantı eksik görünüyor. Giriş sayfasından tekrar deneyin.</Alert>
        <div className="auth-actions">
          <Link to="/login" className="btn btn-primary btn-block">
            <span>Giriş sayfasına dön</span>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={mode === 'recovery' ? 'Şifre sıfırlama kodu' : 'E-posta doğrulama'}
      subtitle={
        <>
          <strong>{email}</strong> adresine gönderilen 6 haneli kodu girin.
        </>
      }
      footer={
        <p className="auth-switch">
          Yanlış e-posta mı? <Link to="/login">Girişe dön</Link>
        </p>
      }
    >
      <form className="form" onSubmit={onSubmit} noValidate>
        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {info && (
          <Alert kind="success" onClose={() => setInfo(null)}>
            {info}
          </Alert>
        )}
        <Field label="Doğrulama kodu" required>
          <TextInput
            className="otp-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            placeholder="000000"
            maxLength={6}
            value={code}
            onChange={(e) => {
              const next = e.target.value.replace(/\D/g, '').slice(0, 6);
              setError(null);
              setCode(next);
            }}
            required
          />
        </Field>
        <Button type="submit" loading={busy} className="btn-block">
          Kodu doğrula
        </Button>
        <div className="form-row-between">
          <span className="muted-sm">Kod gelmedi mi? Spam klasörünü kontrol edin.</span>
          <button
            type="button"
            className="link-btn"
            onClick={resend}
            disabled={resendIn > 0 || busy}
          >
            {resendIn > 0 ? `Tekrar gönder (${resendIn})` : 'Tekrar gönder'}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
