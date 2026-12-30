import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MailCheck, Send } from 'lucide-react';
import { Button, Field, TextInput } from '@/components/ui';
import { friendlyError, sendVerificationCode, verifyEmailCode } from '@/lib/api';
import { authLandingPath } from '@/lib/checkoutReturn';
import { supabase } from '@/lib/supabase';
import { isValidEmail } from '@/lib/validation';
import { AuthLayout, FormNotice } from './AuthLayout';

export function VerifyPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!isValidEmail(email)) {
      setError('Enter the email you signed up with.');
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmailCode(email, code);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const normalized = email.trim().toLowerCase();
      const pendingGender = window.localStorage.getItem(`sigo.pendingGender.${normalized}`);
      if (user && pendingGender) {
        await supabase.from('profiles').update({ gender: pendingGender }).eq('id', user.id);
      }
      window.localStorage.removeItem(`sigo.pendingGender.${normalized}`);
      // Doğrulama sonrası kaldığı ödeme sayfasına dönsün.
      navigate(authLandingPath(params.toString()), { replace: true });
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function resend() {
    if (cooldown > 0) return;
    setError(null);
    setNotice(null);
    if (!isValidEmail(email)) {
      setError('Enter your email first.');
      return;
    }
    setResending(true);
    try {
      await sendVerificationCode(email);
      setNotice('A new code is on its way. Check your inbox and spam folder.');
      setCooldown(45);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout
      title="Confirm your email"
      subtitle="We sent a 6-digit code to your inbox. Enter it below to finish creating your account."
      backTo="/register"
      backLabel="Use a different email"
    >
      {error ? <FormNotice>{error}</FormNotice> : null}
      {notice ? <FormNotice tone="success">{notice}</FormNotice> : null}

      <form className="form" onSubmit={onSubmit} noValidate>
        <Field label="Email" htmlFor="verify-email">
          <div className="input-prefix">
            <span aria-hidden="true">
              <MailCheck size={17} />
            </span>
            <TextInput
              id="verify-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
            />
          </div>
        </Field>

        <Field label="6-digit code" htmlFor="verify-code" hint="The code expires after a short time. Check your spam folder if it hasn’t arrived.">
          <TextInput
            id="verify-code"
            className="input input--code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
          />
        </Field>

        <Button type="submit" size="lg" block loading={submitting}>
          Confirm email
        </Button>

        <Button
          type="button"
          variant="ghost"
          block
          loading={resending}
          disabled={cooldown > 0}
          onClick={resend}
        >
          <Send size={16} />
          {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        </Button>
      </form>
    </AuthLayout>
  );
}
