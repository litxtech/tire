import { useState } from 'react';
import { fetchAgencyInviteCandidates } from '../lib/api';
import { useAsync, useDebounced } from '../lib/hooks';
import { CREATOR_STATUS, lookup } from '../lib/labels';
import type { AgencyInviteCandidate } from '../lib/types';
import { Avatar, Spinner, TextInput } from './ui';

/**
 * Kullanıcı adına göre sunucudan öneri getiren arama kutusu
 * (`agency_invite_candidates`). Seçim yapılınca kullanıcı adı doldurulur.
 */
export function UserSearch({
  agencyId,
  value,
  onChange,
  placeholder = 'Kullanıcı adı ara…',
  excludeUserId,
  ariaLabel,
}: {
  agencyId: string;
  value: string;
  onChange: (username: string) => void;
  placeholder?: string;
  excludeUserId?: string | null;
  ariaLabel?: string;
}) {
  const [focused, setFocused] = useState(false);
  const clean = value.trim().replace(/^@/, '');
  const debounced = useDebounced(clean, 300);
  const enabled = focused && debounced.length >= 2;
  const search = useAsync<AgencyInviteCandidate[]>(
    () => (enabled ? fetchAgencyInviteCandidates(agencyId, debounced, 8) : Promise.resolve([])),
    [agencyId, debounced, enabled],
    { enabled }
  );
  const rows = (search.data ?? []).filter((c) => !excludeUserId || c.user_id !== excludeUserId);
  const open = focused && clean.length >= 2;

  return (
    <div className="user-search">
      <TextInput
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 150)}
      />
      {open && (
        <div className="user-search-pop" role="listbox">
          {search.loading && (
            <div className="user-search-row muted-sm">
              <Spinner size={14} /> Aranıyor…
            </div>
          )}
          {!search.loading && search.error && <div className="user-search-row muted-sm">{search.error}</div>}
          {!search.loading && !search.error && rows.length === 0 && (
            <div className="user-search-row muted-sm">Eşleşen kullanıcı bulunamadı.</div>
          )}
          {rows.map((c) => {
            const fullName = [c.first_name, c.last_name].filter(Boolean).join(' ');
            return (
              <button
                type="button"
                key={c.user_id}
                className="user-search-row user-search-item"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(c.username);
                  setFocused(false);
                }}
              >
                <Avatar src={c.avatar_url} name={fullName || c.username} size={30} />
                <span className="user-search-text">
                  <strong>@{c.username}</strong>
                  <span className="muted-sm">
                    {[fullName, c.country_code].filter(Boolean).join(' · ') || '—'}
                  </span>
                </span>
                <span className="user-search-tags">
                  {c.already_team_member && <span className="tag">Zaten ekipte</span>}
                  {c.exclusive_elsewhere && <span className="tag tag-warn">Başka ajansla özel</span>}
                  {c.creator_status && (
                    <span className="tag">Üretici: {lookup(CREATOR_STATUS, c.creator_status, CREATOR_STATUS.invited).label}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
