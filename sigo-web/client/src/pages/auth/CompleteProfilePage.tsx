import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, Sparkles } from 'lucide-react';
import { Avatar, Button, CountrySelect, Field, Logo, TextInput } from '@/components/ui';
import {
  completeOnboarding,
  friendlyError,
  isUsernameAvailable,
  updateAvatar,
  uploadFile,
} from '@/lib/api';
import { GENDER_OPTIONS } from '@/lib/genders';
import { takeCheckoutReturn } from '@/lib/checkoutReturn';
import { providerNameParts } from '@/lib/providerName';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import type { AppLanguage, Gender } from '@/lib/types';
import { LANGUAGES } from '@/lib/types';
import {
  deviceLanguage,
  isAtLeast18,
  isValidUsername,
  clampBirthDate,
  maxBirthDate,
  minBirthDate,
  normalizeUsername,
} from '@/lib/validation';

export function CompleteProfilePage() {
  const navigate = useNavigate();
  const { user, refreshProfile } = useAuth();
  const toast = useToast();
  // Sağlayıcının gönderdiği ad/soyad, kullanıcı elle yazmadığı sürece ön dolu gelir.
  const [firstEdit, setFirstEdit] = useState<string | null>(null);
  const [lastEdit, setLastEdit] = useState<string | null>(null);
  const namePrefill = providerNameParts(user?.user_metadata);
  const firstName = firstEdit ?? namePrefill.first;
  const lastName = lastEdit ?? namePrefill.last;
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [language, setLanguage] = useState<AppLanguage>(() => {
    const code = deviceLanguage();
    return (LANGUAGES.find((item) => item.code === code)?.code ?? 'en') as AppLanguage;
  });
  // Cinsiyet isteğe bağlıdır: hiçbir seçim yapılmadan da kayıt tamamlanabilir.
  const [gender, setGender] = useState<Gender | null>(null);
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [acceptAge, setAcceptAge] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Avatar isteğe bağlıdır: seçilen fotoğraf anında yüklenir ve kaydedilir,
  // başarısız olursa kaydı durdurmaz (küçük bir satırda sadece bilgi verilir).
  const fileRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarNote, setAvatarNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function onAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user || avatarBusy) return;
    setAvatarNote(null);
    if (!file.type.startsWith('image/')) {
      setAvatarNote({ tone: 'error', text: 'Choose a JPG, PNG or WebP image.' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setAvatarNote({ tone: 'error', text: 'Profile photos must be under 8 MB.' });
      return;
    }
    setAvatarBusy(true);
    try {
      const uploaded = await uploadFile(file, `avatars/${user.id}`);
      await updateAvatar(user.id, uploaded.url, uploaded.key);
      setAvatarUrl(uploaded.url);
      setAvatarNote({ tone: 'ok', text: 'Profile photo updated.' });
    } catch (caught) {
      setAvatarNote({ tone: 'error', text: friendlyError(caught) });
    } finally {
      setAvatarBusy(false);
    }
  }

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
    if (!firstName.trim()) {
      setError('Add your first name.');
      return;
    }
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
      // Kayıt her zaman tamamlanır; cinsiyet isteğe bağlı olduğu için sonrasında,
      // en iyi çaba ile yazılır ve hiçbir durumda kaydı engellemez.
      await completeOnboarding({
        userId: user.id,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: normalizeUsername(username),
        birthDate,
        countryCode,
        language,
        gender: null,
      });
      let genderSaved = true;
      if (gender) {
        const { error: genderError } = await supabase
          .from('profiles')
          .update({ gender })
          .eq('id', user.id);
        genderSaved = !genderError;
      }
      await refreshProfile();
      toast.show(
        genderSaved
          ? 'Your profile is ready.'
          : 'Your profile is ready. You can add your gender later in your profile.',
        'success'
      );
      // Profil duvarına takılıp ödeme sayfasını kaybeden kullanıcı geri döner.
      navigate(takeCheckoutReturn() ?? '/discover', { replace: true });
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
            <div className="avatar-edit">
              <Avatar src={avatarUrl} name={firstName} username={username} size={84} />
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={onAvatar}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={avatarBusy}
                  onClick={() => fileRef.current?.click()}
                >
                  <Camera size={15} /> {avatarUrl ? 'Change photo' : 'Add photo'} · optional
                </Button>
                <p
                  style={
                    avatarNote
                      ? { color: avatarNote.tone === 'error' ? '#ff9ca5' : 'var(--green)' }
                      : undefined
                  }
                >
                  {avatarNote
                    ? avatarNote.text
                    : avatarBusy
                      ? 'Uploading your photo…'
                      : 'Shown on your profile and in Discover. JPG, PNG or WebP, up to 8 MB.'}
                </p>
              </div>
            </div>
            <div className="form-grid">
              <Field
                label="First name"
                htmlFor="complete-first"
                hint="Shown on your profile next to your username."
              >
                <TextInput
                  id="complete-first"
                  value={firstName}
                  onChange={(event) => setFirstEdit(event.target.value)}
                  placeholder="Alex"
                  autoComplete="given-name"
                  maxLength={50}
                />
              </Field>
              <Field label="Last name" htmlFor="complete-last" optional>
                <TextInput
                  id="complete-last"
                  value={lastName}
                  onChange={(event) => setLastEdit(event.target.value)}
                  placeholder="Rivera"
                  autoComplete="family-name"
                  maxLength={50}
                />
              </Field>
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
                  onChange={(event) => setBirthDate(clampBirthDate(event.target.value))}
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
            <Field
              label="I am"
              optional
              hint="Optional — skip it if you prefer, and change it anytime in your profile."
            >
              {gender ? null : (
                <div className="gender-nudge" role="note">
                  <Sparkles size={16} aria-hidden="true" />
                  <div>
                    <strong>Choose your gender to meet the right people</strong>
                    <p>Discover adapts to your choice. Leave it empty and you simply see everyone.</p>
                  </div>
                </div>
              )}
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
