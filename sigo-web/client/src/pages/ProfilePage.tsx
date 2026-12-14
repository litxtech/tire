import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AtSign,
  Camera,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe2,
  LogOut,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import {
  Avatar,
  Button,
  CountrySelect,
  Field,
  Modal,
  Skeleton,
  Spinner,
  TextInput,
  VerifiedBadge,
} from '@/components/ui';
import { PageHeader } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  friendlyError,
  isUsernameAvailable,
  updateAvatar,
  updateDiscoverable,
  updateLanguage,
  updateMyProfile,
  updatePrivacy,
  uploadFile,
} from '@/lib/api';
import { countryName, flagEmoji } from '@/lib/countries';
import { supabase } from '@/lib/supabase';
import {
  displayName,
  formatCoins,
  memberSince,
} from '@/lib/format';
import type { AppLanguage, Gender } from '@/lib/types';
import { LANGUAGES } from '@/lib/types';
import { isStrongPassword, isValidUsername, normalizeUsername } from '@/lib/validation';

export function ProfilePage() {
  const { user, profile, loading, profileError, refreshProfile, signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (loading) {
    return (
      <div className="page">
        <div className="profile-hero profile-hero--skeleton">
          <Skeleton className="profile-hero__avatar" />
          <div>
            <Skeleton className="w-40 h-22" />
            <Skeleton className="w-60" />
            <Skeleton className="w-80" />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="page">
        <div className="panel panel--notice">
          <h2>We couldn’t load your profile</h2>
          <p>{profileError ?? 'Please refresh and try again.'}</p>
          <Button onClick={() => void refreshProfile()}>Retry</Button>
        </div>
      </div>
    );
  }

  async function toggleLastSeen(next: boolean) {
    if (!user) return;
    setSavingPrivacy(true);
    try {
      await updatePrivacy(user.id, next);
      await refreshProfile();
      toast.show(next ? 'Last seen is visible.' : 'Last seen is hidden.', 'success');
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function toggleDiscoverable(next: boolean) {
    if (!user) return;
    setSavingPrivacy(true);
    try {
      await updateDiscoverable(user.id, next);
      await refreshProfile();
      toast.show(next ? 'You’re visible in Discover.' : 'You’re hidden from Discover.', 'success');
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function changeLanguage(next: AppLanguage) {
    if (!user) return;
    try {
      await updateLanguage(user.id, next);
      await refreshProfile();
      toast.show('Language updated.', 'success');
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    }
  }

  async function copyProfileLink() {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(`https://sigochat.com/u/${profile.username}`);
      toast.show('Profile link copied.', 'success');
    } catch {
      toast.show(`sigochat.com/u/${profile.username}`, 'info');
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        kicker="Profile"
        title="How you show up"
        subtitle="Keep your profile fresh. Your exact location and email are never shown."
        actions={
          <>
            <Button variant="secondary" onClick={() => void copyProfileLink()}>
              <Copy size={16} /> Copy link
            </Button>
            <Button onClick={() => setEditOpen(true)}>
              <Pencil size={16} /> Edit profile
            </Button>
          </>
        }
      />

      <section className="profile-hero">
        <div className="profile-hero__bg" aria-hidden="true" />
        <div className="profile-hero__top">
          <Avatar
            src={profile.avatarUrl}
            name={profile.firstName}
            username={profile.username}
            size={112}
            className="profile-hero__avatar"
          />
          <div className="profile-hero__copy">
            <h2>
              {displayName(profile)}
              <VerifiedBadge verified={profile.identityVerified} gender={profile.identityGender} size={20} />
            </h2>
            <p className="profile-hero__handle">@{profile.username}</p>
            <div className="profile-hero__facts">
              {profile.countryCode ? (
                <span>
                  <MapPin size={15} /> {flagEmoji(profile.countryCode)} {countryName(profile.countryCode)}
                </span>
              ) : null}
              <span>
                <Sparkles size={15} /> Joined {memberSince(profile.createdAt)}
              </span>
              {profile.identityVerified ? (
                <span className="is-ok">
                  <ShieldCheck size={15} /> Identity verified
                </span>
              ) : (
                <span>
                  <ShieldCheck size={15} /> Verification: {profile.verificationStatus}
                </span>
              )}
            </div>
          </div>
          <div className="profile-hero__price">
            <span>Your rate</span>
            <strong>{formatCoins(profile.pricePerMinute)}</strong>
            <small>coins / min</small>
          </div>
        </div>
        <p className="profile-hero__bio">
          {profile.bio || 'No bio yet. Add a sentence about yourself so people know how to say hello.'}
        </p>
        <div className="profile-hero__stats">
          <div>
            <span>Account</span>
            <strong>{profile.role === 'user' ? 'Member' : profile.role}</strong>
          </div>
          <div>
            <span>Discovery</span>
            <strong className={profile.discoverable ? 'is-ok' : ''}>
              {profile.discoverable ? 'Visible' : 'Hidden'}
            </strong>
          </div>
          <div>
            <span>Last seen</span>
            <strong>{profile.showLastSeen ? 'Visible' : 'Hidden'}</strong>
          </div>
          <div>
            <span>Email</span>
            <strong>{user?.email}</strong>
          </div>
        </div>
      </section>

      <div className="profile-grid-2">
        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="page-kicker">Privacy</p>
              <h2>Who can find you</h2>
            </div>
            <Globe2 size={19} />
          </div>

          <ToggleRow
            title="Show me in Discover"
            body="When off, new people won’t see your profile. Existing chats stay available."
            checked={profile.discoverable}
            disabled={savingPrivacy}
            onChange={(next) => void toggleDiscoverable(next)}
          />
          <ToggleRow
            title="Show last seen"
            body="Let people see when you were last active. Exact location is never shared."
            checked={profile.showLastSeen}
            disabled={savingPrivacy}
            onChange={(next) => void toggleLastSeen(next)}
          />

          <div className="setting-row">
            <div>
              <strong>Chat translation language</strong>
              <p>Incoming messages can be translated into this language.</p>
            </div>
            <select
              className="input select select--compact"
              value={profile.language}
              onChange={(event) => void changeLanguage(event.target.value as AppLanguage)}
              aria-label="Translation language"
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <div>
              <p className="page-kicker">Account</p>
              <h2>Security & help</h2>
            </div>
            <UserRound size={19} />
          </div>
          <div className="link-list">
            <Link to="/forgot" className="link-row">
              <span>
                <strong>Change password</strong>
                <small>We’ll email you a 6-digit code.</small>
              </span>
              <span aria-hidden="true">→</span>
            </Link>
            <a href="/legal" className="link-row">
              <span>
                <strong>Terms & Privacy</strong>
                <small>Read the rules and how data is handled.</small>
              </span>
              <span aria-hidden="true">→</span>
            </a>
            <a href="/refunds" className="link-row">
              <span>
                <strong>Refund policy</strong>
                <small>How coin purchases and refunds work.</small>
              </span>
              <span aria-hidden="true">→</span>
            </a>
            <a href="/contact" className="link-row">
              <span>
                <strong>Contact support</strong>
                <small>Report a problem or ask a question.</small>
              </span>
              <span aria-hidden="true">→</span>
            </a>
          </div>
          <Button variant="danger" block loading={signingOut} onClick={handleSignOut}>
            <LogOut size={16} /> Sign out
          </Button>
        </section>
      </div>

      {user ? (
        <EditProfileModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          userId={user.id}
          initial={profile}
          onSaved={refreshProfile}
        />
      ) : null}
    </div>
  );
}

function ToggleRow({
  title,
  body,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  body: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <div>
        <strong>{title}</strong>
        <p>{body}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        className={`switch${checked ? ' is-on' : ''}`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function EditProfileModal({
  open,
  onClose,
  userId,
  initial,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  initial: {
    username: string;
    firstName: string | null;
    lastName: string | null;
    bio: string | null;
    countryCode: string | null;
    gender: Gender | null;
    pricePerMinute: number;
    discoverable: boolean;
    avatarUrl: string | null;
  };
  onSaved: () => Promise<void>;
}) {
  const toast = useToast();
  const [username, setUsername] = useState(initial.username);
  const [firstName, setFirstName] = useState(initial.firstName ?? '');
  const [lastName, setLastName] = useState(initial.lastName ?? '');
  const [bio, setBio] = useState(initial.bio ?? '');
  const [countryCode, setCountryCode] = useState(initial.countryCode ?? '');
  const [gender, setGender] = useState<Gender | null>(initial.gender);
  const [price, setPrice] = useState(String(initial.pricePerMinute));
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setUsername(initial.username);
    setFirstName(initial.firstName ?? '');
    setLastName(initial.lastName ?? '');
    setBio(initial.bio ?? '');
    setCountryCode(initial.countryCode ?? '');
    setGender(initial.gender);
    setPrice(String(initial.pricePerMinute));
    setAvatarUrl(initial.avatarUrl);
    setPassword('');
    setError(null);
    setAvailability('idle');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!normalized || normalized === initial.username) {
      setAvailability('idle');
      return;
    }
    if (!isValidUsername(normalized)) {
      setAvailability('idle');
      return;
    }
    let active = true;
    setAvailability('checking');
    const timer = window.setTimeout(() => {
      isUsernameAvailable(normalized)
        .then((available) => active && setAvailability(available ? 'available' : 'taken'))
        .catch(() => active && setAvailability('idle'));
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [initial.username, username]);

  async function onAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Profile photos must be under 8 MB.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFile(file, `avatars/${userId}`);
      await updateAvatar(userId, uploaded.url, uploaded.key);
      setAvatarUrl(uploaded.url);
      await onSaved();
      toast.show('Profile photo updated.', 'success');
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const normalized = normalizeUsername(username);
    if (!isValidUsername(normalized)) {
      setError('Choose a username with 3–20 letters, numbers or underscores.');
      return;
    }
    if (availability === 'taken') {
      setError('That username is already taken.');
      return;
    }
    if (!countryCode) {
      setError('Select your country.');
      return;
    }
    if (password && !isStrongPassword(password)) {
      setError('For a new password, use at least 8 characters with a letter and a number.');
      return;
    }
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || numericPrice > 100000) {
      setError('Enter a valid per-minute rate.');
      return;
    }
    setSaving(true);
    try {
      if (normalized !== initial.username) {
        const available = await isUsernameAvailable(normalized);
        if (!available) {
          setError('That username is already taken.');
          setAvailability('taken');
          return;
        }
      }
      await updateMyProfile(userId, {
        username: normalized,
        firstName,
        lastName,
        bio,
        countryCode,
        gender,
        pricePerMinute: Math.round(numericPrice),
        discoverable: initial.discoverable,
      });
      if (password) {
        const { error: passwordError } = await supabase.auth.updateUser({ password });
        if (passwordError) throw passwordError;
      }
      await onSaved();
      toast.show('Profile saved.', 'success');
      onClose();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit profile"
      wide
      footer={
        <div className="modal__actions">
          <Button variant="ghost" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button type="submit" form="edit-profile-form" loading={saving}>
            Save changes
          </Button>
        </div>
      }
    >
      {error ? <div className="form-notice form-notice--error">{error}</div> : null}
      <form id="edit-profile-form" className="form" onSubmit={onSubmit}>
        <div className="avatar-edit">
          <Avatar src={avatarUrl} name={firstName} username={username} size={92} />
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
              loading={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <Camera size={15} /> Change photo
            </Button>
            <p>JPG, PNG or WebP. Up to 8 MB.</p>
          </div>
        </div>

        <div className="form-grid">
          <Field
            label="Username"
            htmlFor="edit-username"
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
            <div className="input-prefix">
              <span aria-hidden="true">@</span>
              <TextInput
                id="edit-username"
                value={username}
                onChange={(event) => setUsername(normalizeUsername(event.target.value))}
                maxLength={20}
              />
            </div>
          </Field>

          <Field label="Per-minute rate" htmlFor="edit-price" hint="0 makes chats free.">
            <div className="input-suffix">
              <TextInput
                id="edit-price"
                type="number"
                min={0}
                max={100000}
                step={1}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
              <span>coins/min</span>
            </div>
          </Field>

          <Field label="First name" htmlFor="edit-first" optional>
            <TextInput
              id="edit-first"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              maxLength={40}
              placeholder="How people see you"
            />
          </Field>

          <Field label="Last name" htmlFor="edit-last" optional>
            <TextInput
              id="edit-last"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              maxLength={40}
              placeholder="Optional"
            />
          </Field>

          <Field label="Country" htmlFor="edit-country">
            <CountrySelect id="edit-country" value={countryCode} onChange={setCountryCode} />
          </Field>

          <Field label="Gender" optional>
            <div className="segmented" role="group" aria-label="Gender">
              {(
                [
                  ['female', 'Female'],
                  ['male', 'Male'],
                  ['other', 'Other'],
                ] as const
              ).map(([value, label]) => (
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

        <Field label="Bio" htmlFor="edit-bio" hint={`${bio.length}/300`}>
          <textarea
            id="edit-bio"
            className="input textarea"
            value={bio}
            onChange={(event) => setBio(event.target.value.slice(0, 300))}
            rows={3}
            placeholder="A sentence or two about you."
          />
        </Field>

        <Field label="New password" htmlFor="edit-password" optional hint="Leave blank to keep your current password.">
          <TextInput
            id="edit-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            placeholder="New password"
          />
        </Field>
      </form>
    </Modal>
  );
}
