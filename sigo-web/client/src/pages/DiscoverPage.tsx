import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  MapPin,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
  UsersRound,
  Video,
  X,
} from 'lucide-react';
import {
  Avatar,
  Button,
  CountrySelect,
  EmptyState,
  Field,
  Modal,
  Skeleton,
  Spinner,
  TextInput,
  VerifiedBadge,
} from '@/components/ui';
import { PageHeader } from '@/components/AppShell';
import { useCall } from '@/contexts/CallContext';
import { useToast } from '@/contexts/ToastContext';
import { startDirectConversation, friendlyError, fetchDiscoverUsers } from '@/lib/api';
import { countryName, flagEmoji } from '@/lib/countries';
import { cn, displayName, formatCoins, formatRelative, memberSince } from '@/lib/format';
import { LANGUAGES, type DiscoverFilters, type DiscoverUser } from '@/lib/types';

const PAGE_SIZE = 20;
const MIN_AGE = 18;
const MAX_AGE = 80;
const MAX_PRICE = 100000;

interface AdvancedFilters {
  minPrice: number;
  maxPrice: number;
  languageCodes: string[];
  minAge: number | null;
  maxAge: number | null;
  videoReady: boolean;
}

const EMPTY_ADVANCED: AdvancedFilters = {
  minPrice: 0,
  maxPrice: MAX_PRICE,
  languageCodes: [],
  minAge: null,
  maxAge: null,
  videoReady: false,
};

export function DiscoverPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { startCall } = useCall();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [countryCode, setCountryCode] = useState('');
  const [advanced, setAdvanced] = useState<AdvancedFilters>(EMPTY_ADVANCED);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [users, setUsers] = useState<DiscoverUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DiscoverUser | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [callingId, setCallingId] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filters = useMemo<DiscoverFilters>(
    () => ({
      countryCodes: countryCode ? [countryCode] : [],
      onlineOnly,
      minPrice: advanced.minPrice,
      maxPrice: advanced.maxPrice,
      search,
      languageCodes: advanced.languageCodes,
      minAge: advanced.minAge,
      maxAge: advanced.maxAge,
      videoReady: advanced.videoReady,
    }),
    [countryCode, onlineOnly, advanced, search],
  );

  useEffect(() => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    fetchDiscoverUsers(filters, PAGE_SIZE, 0)
      .then((rows) => {
        if (requestRef.current !== requestId) return;
        setUsers(rows);
        setHasMore(rows.length === PAGE_SIZE);
      })
      .catch((caught) => {
        if (requestRef.current !== requestId) return;
        setError(friendlyError(caught));
      })
      .finally(() => {
        if (requestRef.current === requestId) setLoading(false);
      });
  }, [filters]);

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const rows = await fetchDiscoverUsers(filters, PAGE_SIZE, users.length);
      setUsers((prev) => {
        const seen = new Set(prev.map((user) => user.id));
        return [...prev, ...rows.filter((user) => !seen.has(user.id))];
      });
      setHasMore(rows.length === PAGE_SIZE);
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setLoadingMore(false);
    }
  }

  async function openChat(user: DiscoverUser) {
    if (startingId) return;
    setStartingId(user.id);
    try {
      const conversationId = await startDirectConversation(user.id);
      setSelected(null);
      navigate(`/messages/${conversationId}`);
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setStartingId(null);
    }
  }

  async function startVideoCall(user: DiscoverUser) {
    if (callingId) return;
    setCallingId(user.id);
    try {
      await startCall(user);
      setSelected(null);
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setCallingId(null);
    }
  }

  function resetFilters() {
    setOnlineOnly(false);
    setCountryCode('');
    setAdvanced(EMPTY_ADVANCED);
    setSearchInput('');
  }

  const advancedCount = useMemo(() => {
    let count = 0;
    if (advanced.minPrice > 0) count += 1;
    if (advanced.maxPrice < MAX_PRICE) count += 1;
    if (advanced.languageCodes.length > 0) count += 1;
    if (advanced.minAge !== null || advanced.maxAge !== null) count += 1;
    if (advanced.videoReady) count += 1;
    return count;
  }, [advanced]);

  const activeFilters = useMemo(() => {
    const labels: string[] = [];
    if (onlineOnly) labels.push('Online now');
    if (countryCode) labels.push(countryName(countryCode));
    if (advanced.minPrice > 0 || advanced.maxPrice < MAX_PRICE) {
      labels.push(`${formatCoins(advanced.minPrice)}–${formatCoins(advanced.maxPrice)} coins/min`);
    }
    if (advanced.languageCodes.length > 0) {
      labels.push(
        advanced.languageCodes.length === 1
          ? LANGUAGES.find((item) => item.code === advanced.languageCodes[0])?.label ??
              advanced.languageCodes[0]
          : `${advanced.languageCodes.length} languages`,
      );
    }
    if (advanced.minAge !== null || advanced.maxAge !== null) {
      labels.push(`Age ${advanced.minAge ?? MIN_AGE}–${advanced.maxAge ?? MAX_AGE}`);
    }
    if (advanced.videoReady) labels.push('Video ready');
    return labels;
  }, [onlineOnly, countryCode, advanced]);

  return (
    <div className="page">
      <PageHeader
        kicker="Discover"
        title="People worth meeting"
        subtitle="Real profiles, private conversations. Say hello when you’re ready."
        actions={
          <div className="discover-count">
            <UsersRound size={16} /> {loading ? 'Finding people…' : `${users.length} profiles`}
          </div>
        }
      />

      <div className="discover-toolbar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by name, username or bio"
            aria-label="Search people"
            enterKeyHint="search"
          />
          {searchInput ? (
            <button type="button" aria-label="Clear search" onClick={() => setSearchInput('')}>
              <X size={16} />
            </button>
          ) : null}
        </label>

        <div className="discover-filters">
          <button
            type="button"
            className={cn('filter-pill', onlineOnly && 'is-active')}
            aria-pressed={onlineOnly}
            onClick={() => setOnlineOnly((next) => !next)}
          >
            <span className="online-dot" /> Online now
          </button>
          <div className="country-filter">
            <span className="country-filter__icon">
              <MapPin size={15} />
            </span>
            <CountrySelect value={countryCode} onChange={setCountryCode} placeholder="All countries" />
            {countryCode ? (
              <button
                type="button"
                className="country-filter__clear"
                aria-label="Clear country"
                onClick={() => setCountryCode('')}
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className={cn('filter-pill', advancedCount > 0 && 'is-active')}
            aria-pressed={advancedCount > 0}
            onClick={() => setFiltersOpen(true)}
          >
            <SlidersHorizontal size={15} />
            Filters
            {advancedCount > 0 ? <span className="filter-pill__count">{advancedCount}</span> : null}
          </button>
        </div>
      </div>

      {activeFilters.length > 0 ? (
        <div className="active-filters">
          {activeFilters.map((label) => (
            <span key={label} className="active-filter">
              {label}
            </span>
          ))}
          <button type="button" className="text-link" onClick={resetFilters}>
            Clear
          </button>
        </div>
      ) : null}

      {error ? (
        <EmptyState
          icon={<Compass size={26} />}
          title="Couldn’t load people"
          body={error}
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Try again
            </Button>
          }
        />
      ) : loading ? (
        <div className="profile-grid">
          {Array.from({ length: 8 }).map((_, index) => (
            <div className="person-card person-card--skeleton" key={index}>
              <Skeleton className="person-card__skeleton-img" />
              <div className="person-card__skeleton-copy">
                <Skeleton className="w-60" />
                <Skeleton className="w-40" />
              </div>
            </div>
          ))}
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Compass size={26} />}
          title="No one matches those filters"
          body="Try turning off online-only or choosing a different country. New people join every day."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="profile-grid">
            {users.map((user) => (
              <PersonCard
                key={user.id}
                user={user}
                onOpen={() => setSelected(user)}
                onMessage={() => void openChat(user)}
                onCall={() => void startVideoCall(user)}
                starting={startingId === user.id}
                calling={callingId === user.id}
              />
            ))}
          </div>
          {hasMore ? (
            <div className="load-more">
              <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                Show more people
              </Button>
            </div>
          ) : (
            <p className="end-note">
              <Sparkles size={14} /> You’re all caught up. Check back soon for new profiles.
            </p>
          )}
        </>
      )}

      <ProfileModal
        user={selected}
        onClose={() => setSelected(null)}
        onMessage={openChat}
        onCall={startVideoCall}
        starting={startingId === selected?.id}
        calling={callingId === selected?.id}
      />

      {filtersOpen ? (
        <FiltersModal
          initial={advanced}
          onClose={() => setFiltersOpen(false)}
          onApply={(next) => {
            setAdvanced(next);
            setFiltersOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function PersonCard({
  user,
  onOpen,
  onMessage,
  onCall,
  starting,
  calling,
}: {
  user: DiscoverUser;
  onOpen: () => void;
  onMessage: () => void;
  onCall: () => void;
  starting: boolean;
  calling: boolean;
}) {
  return (
    <article className="person-card">
      <button type="button" className="person-card__hit" onClick={onOpen} aria-label={`Open ${displayName(user)}’s profile`} />
      <div className="person-card__media">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" loading="lazy" />
        ) : (
          <span className="person-card__fallback">{displayName(user).slice(0, 1).toUpperCase()}</span>
        )}
        <div className="person-card__shade" />
        <div className="person-card__badges">
          {user.isOnline ? (
            <span className="badge badge--online">
              <span className="online-dot" /> Online
            </span>
          ) : user.lastSeenAt ? (
            <span className="badge badge--soft">{formatRelative(user.lastSeenAt)}</span>
          ) : null}
          {user.inCall ? <span className="badge badge--busy">On a call</span> : null}
          {user.isVip ? <span className="badge badge--gold">VIP</span> : null}
        </div>
        <span className={cn('person-card__price', user.pricePerMinute <= 0 && 'is-free')}>
          {user.pricePerMinute > 0 ? (
            <>
              <strong>{formatCoins(user.pricePerMinute)}</strong>
              <small>/min</small>
            </>
          ) : (
            'Free chat'
          )}
        </span>
        <div className="person-card__info">
          <div className="person-card__name">
            {displayName(user)}
            <VerifiedBadge verified={user.identityVerified} gender={user.identityGender} />
          </div>
          <div className="person-card__meta">
            <span>@{user.username}</span>
            {user.countryCode ? (
              <span>
                {flagEmoji(user.countryCode)} {countryName(user.countryCode)}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <div className="person-card__foot">
        <span className="price">
          {user.pricePerMinute > 0 ? (
            <>
              <strong>{formatCoins(user.pricePerMinute)}</strong> coins/min
            </>
          ) : (
            'Free to chat'
          )}
        </span>
        <div className="person-card__actions">
          <Button size="sm" variant="secondary" loading={starting} onClick={onMessage}>
            <MessageCircle size={15} /> Chat
          </Button>
          <Button size="sm" variant="primary" loading={calling} onClick={onCall}>
            <Video size={15} /> Call
          </Button>
        </div>
      </div>
    </article>
  );
}

function ProfileModal({
  user,
  onClose,
  onMessage,
  onCall,
  starting,
  calling,
}: {
  user: DiscoverUser | null;
  onClose: () => void;
  onMessage: (user: DiscoverUser) => void;
  onCall: (user: DiscoverUser) => void;
  starting: boolean;
  calling: boolean;
}) {
  if (!user) return null;
  return (
    <Modal open={Boolean(user)} onClose={onClose} title="Profile" wide>
      <div className="profile-sheet">
        <div className="profile-sheet__media">
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt="" />
          ) : (
            <span className="profile-sheet__fallback">{displayName(user).slice(0, 1).toUpperCase()}</span>
          )}
          <div className="profile-sheet__media-shade" />
          <div className="profile-sheet__badges">
            {user.isOnline ? (
              <span className="badge badge--online">
                <span className="online-dot" /> Online
              </span>
            ) : user.lastSeenAt ? (
              <span className="badge badge--soft">Last seen {formatRelative(user.lastSeenAt).toLowerCase()}</span>
            ) : null}
            {user.isVip ? <span className="badge badge--gold">VIP</span> : null}
          </div>
        </div>

        <div className="profile-sheet__body">
          <div className="profile-sheet__title">
            <h2>
              {displayName(user)}
              <VerifiedBadge verified={user.identityVerified} gender={user.identityGender} size={19} />
            </h2>
            <p>@{user.username}</p>
          </div>

          <div className="profile-sheet__facts">
            {user.countryCode ? (
              <span>
                <MapPin size={15} /> {flagEmoji(user.countryCode)} {countryName(user.countryCode)}
              </span>
            ) : null}
            <span>
              <Compass size={15} /> Joined {memberSince(user.createdAt)}
            </span>
            <span className="price">
              {user.pricePerMinute > 0 ? (
                <>
                  <strong>{formatCoins(user.pricePerMinute)}</strong> coins/min
                </>
              ) : (
                'Free to chat'
              )}
            </span>
          </div>

          {user.bio ? <p className="profile-sheet__bio">{user.bio}</p> : <p className="profile-sheet__bio profile-sheet__bio--empty">No bio yet.</p>}

          <div className="profile-sheet__actions">
            <div className="profile-sheet__call-actions">
              <Button size="lg" block loading={calling} onClick={() => onCall(user)}>
                <Video size={17} /> Video call
              </Button>
              <Button size="lg" block variant="secondary" loading={starting} onClick={() => onMessage(user)}>
                <MessageCircle size={17} /> Send a message
              </Button>
            </div>
            <p className="profile-sheet__note">
              Calls are billed per minute while connected. Your browser will ask for camera and
              microphone access. Messages are private, and you can report or block at any time.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function FiltersModal({
  initial,
  onClose,
  onApply,
}: {
  initial: AdvancedFilters;
  onClose: () => void;
  onApply: (filters: AdvancedFilters) => void;
}) {
  const [draft, setDraft] = useState<AdvancedFilters>(() => ({
    ...initial,
    languageCodes: [...initial.languageCodes],
  }));

  function toggleLanguage(code: string) {
    setDraft((prev) => ({
      ...prev,
      languageCodes: prev.languageCodes.includes(code)
        ? prev.languageCodes.filter((entry) => entry !== code)
        : [...prev.languageCodes, code],
    }));
  }

  function apply() {
    let minPrice = Math.max(0, Math.min(draft.minPrice, draft.maxPrice));
    let maxPrice = Math.min(MAX_PRICE, Math.max(draft.maxPrice, draft.minPrice));
    let minAge = draft.minAge === null ? null : Math.max(MIN_AGE, Math.min(MAX_AGE, draft.minAge));
    let maxAge = draft.maxAge === null ? null : Math.max(MIN_AGE, Math.min(MAX_AGE, draft.maxAge));
    if (minAge !== null && maxAge !== null && minAge > maxAge) {
      [minAge, maxAge] = [maxAge, minAge];
    }
    onApply({ ...draft, minPrice, maxPrice, minAge, maxAge });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Search filters"
      wide
      footer={
        <div className="modal__actions">
          <Button variant="ghost" onClick={() => setDraft(EMPTY_ADVANCED)}>
            Reset
          </Button>
          <Button onClick={apply}>Apply filters</Button>
        </div>
      }
    >
      <div className="filter-form">
        <section className="filter-form__section">
          <div className="filter-form__head">
            <strong>Price per minute</strong>
            <span>Coins charged while a call is connected.</span>
          </div>
          <div className="filter-range">
            <Field label="Minimum" htmlFor="filter-min-price">
              <TextInput
                id="filter-min-price"
                type="number"
                min={0}
                max={MAX_PRICE}
                value={draft.minPrice}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, minPrice: Number(event.target.value) || 0 }))
                }
              />
            </Field>
            <span className="filter-range__dash" aria-hidden="true">
              to
            </span>
            <Field label="Maximum" htmlFor="filter-max-price">
              <TextInput
                id="filter-max-price"
                type="number"
                min={0}
                max={MAX_PRICE}
                value={draft.maxPrice}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, maxPrice: Number(event.target.value) || 0 }))
                }
              />
            </Field>
          </div>
        </section>

        <section className="filter-form__section">
          <div className="filter-form__head">
            <strong>Languages</strong>
            <span>Show people who speak any of the selected languages.</span>
          </div>
          <div className="lang-picker">
            {LANGUAGES.map((item) => {
              const selected = draft.languageCodes.includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  className={cn('lang-chip', selected && 'is-active')}
                  aria-pressed={selected}
                  onClick={() => toggleLanguage(item.code)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="filter-form__section">
          <div className="filter-form__head">
            <strong>Age range</strong>
            <span>Leave a field empty for no limit. Sigo is for adults 18 and over.</span>
          </div>
          <div className="filter-range">
            <Field label="Minimum age" htmlFor="filter-min-age" optional>
              <TextInput
                id="filter-min-age"
                type="number"
                min={MIN_AGE}
                max={MAX_AGE}
                placeholder="18"
                value={draft.minAge ?? ''}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    minAge: event.target.value === '' ? null : Number(event.target.value),
                  }))
                }
              />
            </Field>
            <span className="filter-range__dash" aria-hidden="true">
              to
            </span>
            <Field label="Maximum age" htmlFor="filter-max-age" optional>
              <TextInput
                id="filter-max-age"
                type="number"
                min={MIN_AGE}
                max={MAX_AGE}
                placeholder="80"
                value={draft.maxAge ?? ''}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    maxAge: event.target.value === '' ? null : Number(event.target.value),
                  }))
                }
              />
            </Field>
          </div>
        </section>

        <section className="filter-form__section">
          <label className="filter-check">
            <input
              type="checkbox"
              checked={draft.videoReady}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, videoReady: event.target.checked }))
              }
            />
            <span>
              <strong>Video ready</strong>
              <small>Only show people who can take video calls now.</small>
            </span>
          </label>
        </section>
      </div>
    </Modal>
  );
}
