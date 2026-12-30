import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { Button, Field, TextInput } from '@/components/ui';
import { SocialAuthButtons } from '@/components/SocialAuthButtons';
import { friendlyError, signInWithEmail } from '@/lib/api';
import {
  authLandingPath,
  checkoutSearch,
  checkoutTargetFromSearch,
} from '@/lib/checkoutReturn';
import { isValidEmail } from '@/lib/validation';
import { AuthLayout, FormNotice } from './AuthLayout';

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Kayıt yerine giriş yapmayı seçen kullanıcı da ödeme niyetini korur.
  const nextSearch = checkoutSearch(checkoutTargetFromSearch(params.toString()) ?? '');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
      // Giriş yapmış kullanıcı ödeme sayfasından gönderildiyse oraya döner.
      navigate(authLandingPath(params.toString()), { replace: true });
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to discover people, pick up your conversations and check your coins."
    >
      {params.get('verified') ? (
        <FormNotice tone="success">Your email is confirmed. Sign in to continue.</FormNotice>
      ) : null}
      {params.get('reset') ? (
        <FormNotice tone="success">Password updated. Sign in with your new password.</FormNotice>
      ) : null}
      {error ? <FormNotice>{error}</FormNotice> : null}

      <SocialAuthButtons disabled={submitting} onError={setError} />

      <div className="auth-divider" role="separator">
        <span>or continue with email</span>
      </div>

      <form className="form" onSubmit={onSubmit} noValidate>
        <Field label="Email" htmlFor="login-email">
          <TextInput
            id="login-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            inputMode="email"
            required
          />
        </Field>

        <Field label="Password" htmlFor="login-password">
          <div className="input-wrap">
            <TextInput
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
              required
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

        <div className="form__row form__row--between">
          <Link className="text-link" to="/forgot">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" size="lg" block loading={submitting}>
          <LogIn size={17} /> Sign in
        </Button>
      </form>

      <p className="auth__switch">
        New to Sigo? <Link to={`/register${nextSearch}`}>Create an account</Link>
      </p>
    </AuthLayout>
  );
}
