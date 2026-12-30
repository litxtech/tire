import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import { Button, CountrySelect, Field, TextInput } from '@/components/ui';
import { SocialAuthButtons } from '@/components/SocialAuthButtons';
import {
  friendlyError,
  isUsernameAvailable,
  signUpWithEmail,
} from '@/lib/api';
import {
  authLandingPath,
  checkoutSearch,
  checkoutTargetFromSearch,
} from '@/lib/checkoutReturn';
import { COUNTRIES } from '@/lib/countries';
import { GENDER_OPTIONS } from '@/lib/genders';
import type { AppLanguage, Gender } from '@/lib/types';
import { LANGUAGES } from '@/lib/types';
import {
  deviceLanguage,
  isAtLeast18,
  isStrongPassword,
  isValidEmail,
  isValidUsername,
  clampBirthDate,
  maxBirthDate,
  minBirthDate,
  normalizeUsername,
} from '@/lib/validation';
import { supabase } from '@/lib/supabase';
import { AuthLayout, FormNotice } from './AuthLayout';

type Availability = 'idle' | 'checking' | 'available' | 'taken';

function detectCountry(): string {
  try {
    const locale = new Intl.Locale(navigator.language);
    const region = locale.region;
    if (region && COUNTRIES.some((item) => item.code === region)) return region;
  } catch {
    // fall through
  }
  const parts = (navigator.language || '').split('-');
  const region = parts.length > 1 ? parts[1].toUpperCase() : '';
  return COUNTRIES.some((item) => item.code === region) ? region : '';
}

function detectLanguage(): AppLanguage {
  const code = deviceLanguage();
  return (LANGUAGES.find((item) => item.code === code)?.code ?? 'en') as AppLanguage;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Adres çubuğundaki coin/VIP niyeti, bu sayfadan çıkılan her adıma (giriş,
  // doğrulama) taşınır; kullanıcı bir bağlantıya tıklayınca niyetini kaybetmesin.
  const nextSearch = checkoutSearch(checkoutTargetFromSearch(params.toString()) ?? '');
  const formId = useId();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [countryCode, setCountryCode] = useState(detectCountry);
  const [language, setLanguage] = useState<AppLanguage>(detectLanguage);
  const [gender, setGender] = useState<Gender | null>(null);
  const [acceptAge, setAcceptAge] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [availability, setAvailability] = useState<Availability>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const usernameHint = useMemo(() => {
    if (!username) return null;
    if (!isValidUsername(username)) return '3–20 characters: letters, numbers or underscore.';
    if (availability === 'checking') return 'Checking availability…';
    if (availability === 'available') {
      return (
        <span className="hint-ok">
          <CheckCircle2 size={13} /> @{normalizeUsername(username)} is available
        </span>
      );
    }
    if (availability === 'taken') return 'That username is already taken.';
    return 'This is how people will find and mention you.';
  }, [username, availability]);

  useEffect(() => {
    if (!isValidUsername(username)) {
      setAvailability('idle');
      return;
    }
    let active = true;
    setAvailability('checking');
    const timer = window.setTimeout(() => {
      isUsernameAvailable(username)
        .then((available) => {
          if (active) setAvailability(available ? 'available' : 'taken');
        })
        .catch(() => {
          if (active) setAvailability('idle');
        });
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [username]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!isValidEmail(email)) next.email = 'Enter a valid email address.';
    if (!isStrongPassword(password)) next.password = 'Use at least 8 characters with a letter and a number.';
    if (password !== confirm) next.confirm = 'Passwords do not match.';
    if (!isValidUsername(username)) next.username = 'Choose a username with 3–20 letters, numbers or underscores.';
    else if (availability === 'taken') next.username = 'That username is already taken.';
    if (!birthDate) next.birthDate = 'Enter your date of birth.';
    else if (!isAtLeast18(birthDate)) next.birthDate = 'You must be at least 18 to use Sigo.';
    if (!countryCode) next.country = 'Select your country.';
    if (!acceptAge) next.age = 'Confirm that you are 18 or older.';
    if (!acceptLegal) next.legal = 'Accept the Terms and Privacy Policy to continue.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const normalized = normalizeUsername(username);
      const available = await isUsernameAvailable(normalized);
      if (!available) {
        setErrors((prev) => ({ ...prev, username: 'That username is already taken.' }));
        setAvailability('taken');
        return;
      }

      const result = await signUpWithEmail({
        email,
        password,
        username: normalized,
        birthDate,
        countryCode,
        gender,
        language,
      });

      if (gender) window.localStorage.setItem(`sigo.pendingGender.${email.trim().toLowerCase()}`, gender);

      if (result.needsVerification) {
        const verifyParams = new URLSearchParams({
          email: email.trim().toLowerCase(),
        });
        const intent = checkoutTargetFromSearch(params.toString());
        if (intent) verifyParams.set('next', intent);
        navigate(`/verify?${verifyParams.toString()}`, { replace: true });
        return;
      }

      if (gender) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('profiles').update({ gender }).eq('id', user.id);
        }
      }
      // Ödeme niyeti varsa kullanıcı doğrudan Coins/VIP ekranına döner.
      navigate(authLandingPath(params.toString()), { replace: true });
    } catch (caught) {
      setFormError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Sign up and your account is ready. You can add the rest from your profile later."
      backTo={`/login${nextSearch}`}
      backLabel="Back to sign in"
    >
      {formError ? <FormNotice>{formError}</FormNotice> : null}

      <SocialAuthButtons disabled={submitting} onError={setFormError} />

      <div className="auth-divider" role="separator">
        <span>or sign up with email</span>
      </div>

      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-grid">
          <Field label="Email" htmlFor={`${formId}-email`} error={errors.email}>
            <TextInput
              id={`${formId}-email`}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
            />
          </Field>

          <Field label="Password" htmlFor={`${formId}-password`} error={errors.password} hint="8+ characters, with a letter and a number.">
            <div className="input-wrap">
              <TextInput
                id={`${formId}-password`}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Create a password"
                autoComplete="new-password"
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

          <Field label="Confirm password" htmlFor={`${formId}-confirm`} error={errors.confirm}>
            <TextInput
              id={`${formId}-confirm`}
              type={showPassword ? 'text' : 'password'}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Repeat your password"
              autoComplete="new-password"
            />
          </Field>

          <Field
            label="Username"
            htmlFor={`${formId}-username`}
            error={errors.username}
            hint={usernameHint}
          >
            <div className="input-prefix">
              <span aria-hidden="true">@</span>
              <TextInput
                id={`${formId}-username`}
                value={username}
                onChange={(event) => setUsername(normalizeUsername(event.target.value))}
                placeholder="yourname"
                autoComplete="username"
                maxLength={20}
              />
            </div>
          </Field>

          <Field label="Date of birth" htmlFor={`${formId}-birth`} error={errors.birthDate} hint="You must be 18 or older.">
            <TextInput
              id={`${formId}-birth`}
              type="date"
              value={birthDate}
              min={minBirthDate()}
              max={maxBirthDate()}
              onChange={(event) => setBirthDate(clampBirthDate(event.target.value))}
            />
          </Field>

          <Field label="Country" htmlFor={`${formId}-country`} error={errors.country}>
            <CountrySelect id={`${formId}-country`} value={countryCode} onChange={setCountryCode} />
          </Field>

          <Field label="Language" htmlFor={`${formId}-language`} hint="Used for your interface and chat translation.">
            <select
              id={`${formId}-language`}
              className="input select"
              value={language}
              onChange={(event) => setLanguage(event.target.value as AppLanguage)}
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="I am" optional>
            <div className="segmented segmented--wrap" role="group" aria-label="Gender">
              {GENDER_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={gender === value ? 'is-active' : ''}
                  aria-pressed={gender === value}
                  onClick={() => setGender(gender === value ? null : value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <div className="checks">
          <label className="check">
            <input type="checkbox" checked={acceptAge} onChange={(event) => setAcceptAge(event.target.checked)} />
            <span>I confirm that I am 18 years of age or older.</span>
          </label>
          {errors.age ? <p className="field__error">{errors.age}</p> : null}
          <label className="check">
            <input type="checkbox" checked={acceptLegal} onChange={(event) => setAcceptLegal(event.target.checked)} />
            <span>
              I agree to the <a href="/legal" target="_blank" rel="noreferrer">Terms</a> and{' '}
              <a href="/legal" target="_blank" rel="noreferrer">Privacy Policy</a>.
            </span>
          </label>
          {errors.legal ? <p className="field__error">{errors.legal}</p> : null}
        </div>

        <Button type="submit" size="lg" block loading={submitting}>
          <UserPlus size={17} /> Create account
        </Button>
      </form>

      <p className="auth__switch">
        Already have an account? <Link to={`/login${nextSearch}`}>Sign in</Link>
      </p>
    </AuthLayout>
  );
}
