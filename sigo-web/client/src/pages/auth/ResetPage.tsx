import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { Button, Field, TextInput } from '@/components/ui';
import { friendlyError, updatePassword, verifyRecoveryCode } from '@/lib/api';
import { isStrongPassword, isValidEmail } from '@/lib/validation';
import { AuthLayout, FormNotice } from './AuthLayout';

export function ResetPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter your account email.');
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    if (!isStrongPassword(password)) {
      setError('Use at least 8 characters with a letter and a number.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await verifyRecoveryCode(email, code);
      await updatePassword(password);
      navigate('/discover', { replace: true });
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter the code from your email and set a new password for your account."
      backTo="/forgot"
      backLabel="Send a new code"
    >
      {error ? <FormNotice>{error}</FormNotice> : null}

      <form className="form" onSubmit={onSubmit} noValidate>
        <Field label="Email" htmlFor="reset-email">
          <TextInput
            id="reset-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
          />
        </Field>

        <Field label="6-digit code" htmlFor="reset-code">
          <TextInput
            id="reset-code"
            className="input input--code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
        </Field>

        <Field label="New password" htmlFor="reset-password">
          <div className="input-wrap">
            <TextInput
              id="reset-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="New password"
            />
            <button
              type="button"
              className="input-wrap__action"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((next) => !next)}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </Field>

        <Field label="Confirm new password" htmlFor="reset-confirm">
          <TextInput
            id="reset-confirm"
            type={showPassword ? 'text' : 'password'}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            placeholder="Repeat new password"
          />
        </Field>

        <Button type="submit" size="lg" block loading={submitting}>
          <KeyRound size={17} /> Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
