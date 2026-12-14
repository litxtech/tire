import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyInviteCandidates } from './api';
import { CREATOR_STATUS_KEYS } from './labels';
import type { AgencyInviteCandidate } from './types';

interface InviteUserSearchProps {
  agencyId: string;
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  error?: string;
  /** Seçilen aday; yalnızca aday görünümünü zenginleştirmek isteyen ekranlar kullanır. */
  onSelect?: (candidate: AgencyInviteCandidate | null) => void;
}

interface CandidateResult {
  key: string;
  items: AgencyInviteCandidate[];
  error: TranslationKey | string | null;
}

function displayName(candidate: AgencyInviteCandidate): string {
  const full = [candidate.first_name, candidate.last_name].filter(Boolean).join(' ').trim();
  return full || `@${candidate.username}`;
}

/**
 * Ajans ekip/içerik üreticisi davetinde kullanıcı adı yazarken harf harf
 * öneri gösterir. Arama sunucuda `agency_invite_candidates` ile yapılır;
 * gizlilik filtreleri (18+, engel, görünürlük) istemcide tekrarlanmaz.
 * Yükleme durumu sonuç anahtarının istek anahtarıyla karşılaştırılmasından
 * türetilir; efekt içinde senkron setState çağrısı yapılmaz.
 */
export function InviteUserSearch({
  agencyId,
  label,
  value,
  onChangeText,
  placeholder,
  error,
  onSelect,
}: InviteUserSearchProps) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<CandidateResult>({ key: '', items: [], error: null });

  const query = value.trim().replace(/^@/, '').toLowerCase();
  const active = query.length >= 2 && query !== selected;
  const requestKey = active ? `${agencyId}|${query}` : '';

  useEffect(() => {
    if (!requestKey) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchAgencyInviteCandidates(agencyId, query, 8)
        .then((rows) => {
          if (!cancelled) setResult({ key: requestKey, items: rows, error: null });
        })
        .catch((err: { messageKey?: TranslationKey }) => {
          if (!cancelled) {
            setResult({
              key: requestKey,
              items: [],
              error: t(err.messageKey ?? 'agency.errors.generic'),
            });
          }
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [requestKey, agencyId, query, t]);

  const loading = Boolean(requestKey) && result.key !== requestKey;
  const items = loading ? [] : result.items;
  const searchError = loading ? null : result.error;

  const handleChange = (next: string) => {
    const normalized = next.trim().replace(/^@/, '').toLowerCase();
    if (normalized !== selected) setSelected(null);
    onChangeText(next);
  };

  const select = (candidate: AgencyInviteCandidate) => {
    setSelected(candidate.username.toLowerCase());
    onChangeText(candidate.username);
    onSelect?.(candidate);
  };

  const showHint = !error && query.length < 2;

  return (
    <View style={{ gap: spacing.xs }}>
      <Input
        label={label}
        value={value}
        onChangeText={handleChange}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={placeholder ?? '@username'}
        error={error}
      />
      {showHint ? (
        <AppText variant="caption" color={colors.muted}>
          {t('agency.invite.hint')}
        </AppText>
      ) : null}

      {active ? (
        <View
          style={{
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            overflow: 'hidden',
          }}
        >
          {loading ? (
            <AppText variant="caption" color={colors.textSecondary} style={{ padding: spacing.md }}>
              {t('agency.invite.searching')}
            </AppText>
          ) : null}
          {searchError ? (
            <AppText variant="caption" color={colors.danger} style={{ padding: spacing.md }}>
              {searchError}
            </AppText>
          ) : null}
          {!loading && !searchError && items.length === 0 ? (
            <AppText variant="caption" color={colors.textSecondary} style={{ padding: spacing.md }}>
              {t('agency.invite.noResults')}
            </AppText>
          ) : null}
          {items.map((candidate, index) => {
            const name = displayName(candidate);
            const statusLabel = candidate.exclusive_elsewhere
              ? t('agency.invite.exclusiveElsewhere')
              : candidate.already_team_member
                ? t('agency.invite.alreadyTeam')
                : candidate.creator_status
                  ? t('agency.invite.creator', {
                      status: t(
                        CREATOR_STATUS_KEYS[candidate.creator_status] ??
                          'agency.creatorStatus.active'
                      ),
                    })
                  : null;
            return (
              <Pressable
                key={candidate.user_id}
                onPress={() => select(candidate)}
                accessibilityRole="button"
                accessibilityLabel={`${name} @${candidate.username}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.border,
                  backgroundColor: pressed ? colors.surfaceStrong : 'transparent',
                })}
              >
                <Avatar uri={candidate.avatar_url} name={name} size={40} userId={candidate.user_id} />
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
                    {name}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    @{candidate.username}
                    {candidate.country_code ? ` · ${candidate.country_code}` : ''}
                  </AppText>
                </View>
                {statusLabel ? (
                  <AppText
                    variant="caption"
                    color={
                      candidate.exclusive_elsewhere
                        ? colors.warning
                        : candidate.already_team_member
                          ? colors.textSecondary
                          : colors.accent
                    }
                    style={{ maxWidth: 110, textAlign: 'right' }}
                    numberOfLines={2}
                  >
                    {statusLabel}
                  </AppText>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
