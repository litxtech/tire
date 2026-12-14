import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Mail } from 'lucide-react';
import { Button, Field, TextInput } from '@/components/ui';
import { friendlyError, sendPasswordReset } from '@/lib/api';
import { isValidEmail } from '@/lib/validation';
import { AuthLayout, FormNotice } from './AuthLayout';

export function ForgotPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter the email on your account.');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      navigate(`/reset?email=${encodeURIComponent(email.trim().toLowerCase())}`, { replace: true });
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your account email. We’ll send a 6-digit code you can use to set a new password."
      backTo="/login"
      backLabel="Back to sign in"
    >
      {error ? <FormNotice>{error}</FormNotice> : null}

      <form className="form" onSubmit={onSubmit} noValidate>
        <Field label="Email" htmlFor="forgot-email">
          <div className="input-prefix">
            <span aria-hidden="true">
              <Mail size={17} />
            </span>
            <TextInput
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              autoFocus
            />
          </div>
        </Field>

        <Button type="submit" size="lg" block loading={submitting}>
          <KeyRound size={17} /> Send reset code
        </Button>
      </form>

      <p className="auth__switch">
        Remembered it? <a href="/app/login">Sign in</a>
      </p>
    </AuthLayout>
  );
}
