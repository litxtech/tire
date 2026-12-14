import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Button, CountrySelect, Field, TextInput, Logo } from '@/components/ui';
import { completeOnboarding, friendlyError, isUsernameAvailable } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import type { AppLanguage } from '@/lib/types';
import { LANGUAGES } from '@/lib/types';
import {
  deviceLanguage,
  isAtLeast18,
  isValidUsername,
  maxBirthDate,
  minBirthDate,
  normalizeUsername,
} from '@/lib/validation';

export function CompleteProfilePage() {
  const navigate = useNavigate();
  const { user, refreshProfile } = useAuth();
  const toast = useToast();
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [language, setLanguage] = useState<AppLanguage>(() => {
    const code = deviceLanguage();
    return (LANGUAGES.find((item) => item.code === code)?.code ?? 'en') as AppLanguage;
  });
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [acceptAge, setAcceptAge] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isValidUsername(username)) {
      setAvailability('idle');
      return;
    }
    let active = true;
    setAvailability('checking');
    const timer = window.setTimeout(() => {
      isUsernameAvailable(username)
        .then((available) => active && setAvailability(available ? 'available' : 'taken'))
        .catch(() => active && setAvailability('idle'));
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [username]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!user) return;
    if (!isValidUsername(username)) {
      setError('Choose a username with 3–20 letters, numbers or underscores.');
      return;
    }
    if (availability === 'taken') {
      setError('That username is already taken.');
      return;
    }
    if (!birthDate || !isAtLeast18(birthDate)) {
      setError('You must be at least 18 to use Sigo.');
      return;
    }
    if (!countryCode) {
      setError('Select your country.');
      return;
    }
    if (!acceptAge || !acceptLegal) {
      setError('Confirm you are 18+ and accept the Terms and Privacy Policy.');
      return;
    }
    setSubmitting(true);
    try {
      await completeOnboarding({
        userId: user.id,
        username: normalizeUsername(username),
        birthDate,
        countryCode,
        language,
        gender: null,
      });
      await refreshProfile();
      toast.show('Your profile is ready.', 'success');
      navigate('/discover', { replace: true });
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth auth--simple">
      <main className="auth__main auth__main--wide">
        <div className="auth__card auth__card--wide">
          <Logo />
          <h2>Finish your profile</h2>
          <p className="auth__subtitle">
            Choose how you appear in Sigo. You can change these details later from your profile.
          </p>
          {error ? <div className="form-notice form-notice--error">{error}</div> : null}
          <form className="form" onSubmit={onSubmit} noValidate>
            <div className="form-grid">
              <Field
                label="Username"
                htmlFor="complete-username"
                hint={
                  availability === 'available' ? (
                    <span className="hint-ok">
                      <CheckCircle2 size={13} /> Available
                    </span>
                  ) : availability === 'checking' ? (
                    'Checking availability…'
                  ) : availability === 'taken' ? (
                    'That username is already taken.'
                  ) : (
                    '3–20 letters, numbers or underscores.'
                  )
                }
              >
                <TextInput
                  id="complete-username"
                  value={username}
                  onChange={(event) => setUsername(normalizeUsername(event.target.value))}
                  placeholder="yourname"
                  autoComplete="username"
                  maxLength={20}
                />
              </Field>
              <Field label="Date of birth" htmlFor="complete-birth" hint="You must be 18 or older.">
                <TextInput
                  id="complete-birth"
                  type="date"
                  value={birthDate}
                  min={minBirthDate()}
                  max={maxBirthDate()}
                  onChange={(event) => setBirthDate(event.target.value)}
                />
              </Field>
              <Field label="Country" htmlFor="complete-country">
                <CountrySelect id="complete-country" value={countryCode} onChange={setCountryCode} />
              </Field>
              <Field label="Language" htmlFor="complete-language">
                <select
                  id="complete-language"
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
            </div>
            <div className="checks">
              <label className="check">
                <input type="checkbox" checked={acceptAge} onChange={(event) => setAcceptAge(event.target.checked)} />
                <span>I confirm that I am 18 years of age or older.</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={acceptLegal} onChange={(event) => setAcceptLegal(event.target.checked)} />
                <span>
                  I agree to the <a href="/legal" target="_blank" rel="noreferrer">Terms</a> and{' '}
                  <a href="/legal" target="_blank" rel="noreferrer">Privacy Policy</a>.
                </span>
              </label>
            </div>
            <Button type="submit" size="lg" block loading={submitting}>
              Continue to Sigo
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
