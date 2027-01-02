import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useI18n, type TranslationKey } from '@/i18n';
import { AppText, Avatar, BackHeader, Badge, Button, Card, Notice, Screen } from '@/features/agency/shell';
import { ChipRail, ChoiceChip, EmptyState, ErrorBlock, LoadingBlock, SectionHeader } from '@/features/agency/ui';
import { colors, spacing } from '@/features/agency/palette';
import { dateLabel, dateTimeLabel, numberLabel } from '@/features/agency/format';
import { useAgencyResource } from '@/features/agency/hooks';
import { GradeBadge, LiveDot, StatTile, personName } from '@/features/agency/commandBits';
import {
  fetchAgencySuccessionCandidates,
  fetchAgencySuccessionMe,
  respondAgencySuccession,
} from '@/features/agency/command';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { DataError } from '@/services/dataErrors';

/**
 * Ajans liderliği ekranı.
 *
 * 1) Teklifi/adaylığı olan kişi "Ajansı almak ister misin?" kartını burada da
 *    görür ve talip olabilir. 2) Ajansı yönetebilen (owner/admin/manager) kişi
 *    açık vakadaki tüm adayları istatistikleriyle görür: 30 günlük görüşme
 *    dakikası, harcanan coin, kazanılan ödül, aktif gün, tahmini katkı ve
 *    iyi/normal/kötü potansiyel göstergesi. Yeni lideri seçme yetkisi yalnızca
 *    platform yöneticisindedir (admin panelindeki "Devralma" sekmesi).
 */
export default function AgencySuccessionScreen() {
  return (
    <FeatureGuard feature="agency.succession" fallback="/agency">
      <AgencySuccessionScreenInner />
    </FeatureGuard>
  );
}

function AgencySuccessionScreenInner() {
  const { t, locale } = useI18n();
  const loader = useCallback(() => fetchAgencySuccessionMe(), []);
  const mine = useAgencyResource(loader);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const cases = mine.data ?? [];
  const openCases = cases.filter((item) => item.status === 'open');
  const active = openCases.find((item) => item.case_id === selectedCaseId) ?? openCases[0] ?? null;
  const activeAgencyId = active?.agency_id ?? null;
  const canViewCandidates = active?.can_view_candidates ?? false;

  const respond = async (caseId: string, accept: boolean) => {
    if (busy) return;
    setBusy(caseId);
    setNotice(null);
    setFailure(null);
    try {
      await respondAgencySuccession(caseId, accept);
      setNotice(t(accept ? 'agency.command.successionOfferSent' : 'agency.command.successionDeclined'));
      await mine.reload();
    } catch (caught) {
      setFailure(
        t(
          caught instanceof DataError
            ? (caught.messageKey as TranslationKey)
            : 'agency.command.errors.generic'
        )
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen scroll>
      <BackHeader title={t('agency.command.successionTitle')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {failure ? <Notice tone="error" message={failure} /> : null}

        {mine.error ? <ErrorBlock message={t(mine.error)} onRetry={() => void mine.reload()} /> : null}
        {mine.loading && !mine.data ? <LoadingBlock /> : null}
        {mine.data && openCases.length === 0 ? (
          <EmptyState icon="ribbon-outline" title={t('agency.command.successionTitle')} />
        ) : null}

        {openCases.length > 1 ? (
          <ChipRail>
            {openCases.map((item) => (
              <ChoiceChip
                key={item.case_id}
                label={item.agency_name}
                active={active?.case_id === item.case_id}
                onPress={() => setSelectedCaseId(item.case_id)}
              />
            ))}
          </ChipRail>
        ) : null}

        {active ? (
          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Avatar uri={active.agency_logo_url} name={active.agency_name} size={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading" numberOfLines={2}>
                  {active.agency_name}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.command.successionOpen')}
                  {active.opened_at ? ` · ${dateLabel(active.opened_at, locale)}` : ''}
                </AppText>
              </View>
              {active.my_status === 'offered' ? (
                <Badge tone="warning" label={t('agency.command.successionOfferedBadge')} />
              ) : active.my_status === 'candidate' ? (
                <Badge tone="success" label={t('agency.command.successionCandidateBadge')} />
              ) : null}
            </View>

            {active.my_status === 'offered' ? (
              <>
                <AppText variant="caption" color={colors.text} style={{ lineHeight: 19 }}>
                  {t('agency.command.successionOfferBody', { agency: active.agency_name })}
                </AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label={t('agency.command.successionAccept')}
                    onPress={() => void respond(active.case_id, true)}
                    loading={busy === active.case_id}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('agency.command.successionDecline')}
                    variant="secondary"
                    disabled={busy !== null}
                    onPress={() => void respond(active.case_id, false)}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : null}

            {active.my_status === 'candidate' ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                <Ionicons name="hourglass-outline" size={16} color={colors.success} style={{ marginTop: 1 }} />
                <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1, lineHeight: 18 }}>
                  {t('agency.command.successionCandidate')}
                </AppText>
              </View>
            ) : null}
          </Card>
        ) : null}

        {canViewCandidates && activeAgencyId ? <SuccessionCandidates agencyId={activeAgencyId} /> : null}
      </View>
    </Screen>
  );
}

/** Açık vakadaki talipler: yalnızca ajans yöneticileri ve platform yöneticisi görür. */
function SuccessionCandidates({ agencyId }: { agencyId: string }) {
  const { t, locale, language } = useI18n();
  const loader = useCallback(() => fetchAgencySuccessionCandidates(agencyId), [agencyId]);
  const candidates = useAgencyResource(loader);
  const offers = candidates.data?.offers ?? [];

  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader
        icon="people-outline"
        title={t('agency.command.successionCandidatesTitle')}
        subtitle={t('agency.command.successionCandidatesSubtitle')}
      />
      {candidates.error ? (
        <ErrorBlock message={t(candidates.error)} onRetry={() => void candidates.reload()} />
      ) : null}
      {candidates.loading && !candidates.data ? <LoadingBlock /> : null}
      {candidates.data && offers.length === 0 ? (
        <Card>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.command.successionNoCandidates')}
          </AppText>
        </Card>
      ) : null}

      {offers.map((offer) => {
        const name = personName(offer.first_name, offer.last_name, offer.username);
        const country = offer.country_code ? getCountry(offer.country_code) : null;
        const statusLabel =
          offer.status === 'candidate'
            ? t('agency.command.successionCandidateBadge')
            : offer.status === 'offered'
              ? t('agency.command.successionOfferedBadge')
              : offer.status === 'declined'
                ? t('agency.command.successionDeclinedBadge')
                : offer.status;
        const statusTone =
          offer.status === 'candidate'
            ? 'success'
            : offer.status === 'offered'
              ? 'warning'
              : 'neutral';
        return (
          <Card key={offer.offer_id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View>
                <Avatar uri={offer.avatar_url} name={name} userId={offer.user_id} size={46} />
                <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
                  <LiveDot online={offer.is_online} size={12} />
                </View>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                  {name}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                  {offer.username ? (
                    <AppText variant="caption" color={colors.muted}>
                      @{offer.username}
                    </AppText>
                  ) : null}
                  {country ? (
                    <AppText variant="caption" color={colors.muted}>
                      · {flagEmoji(country.code)} {countryName(country, language)}
                    </AppText>
                  ) : null}
                </View>
              </View>
              <Badge tone={statusTone} label={statusLabel} />
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
              <GradeBadge grade={offer.potential_grade} score={offer.potential_score} />
              <AppText variant="small" color={colors.textSecondary}>
                {t('agency.command.inAppSince', { days: numberLabel(offer.tenure_days, locale) })}
              </AppText>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <StatTile
                icon="call-outline"
                label={t('agency.command.minutesTalked')}
                value={numberLabel(offer.minutes_30d, locale)}
                tone="accent"
                hint={`${t('agency.command.statsAll')}: ${numberLabel(offer.minutes_all, locale)}`}
              />
              <StatTile
                icon="wallet-outline"
                label={t('agency.command.coinsSpent')}
                value={numberLabel(offer.coins_spent_30d, locale)}
                tone="coin"
                hint={`${t('agency.command.statsAll')}: ${numberLabel(offer.coins_spent_all, locale)}`}
              />
              <StatTile
                icon="gift-outline"
                label={t('agency.command.earningsCoins')}
                value={numberLabel(offer.earnings_coins_30d, locale)}
                tone="success"
                hint={`${t('agency.command.statsAll')}: ${numberLabel(offer.earnings_coins_all, locale)}`}
              />
              <StatTile
                icon="trending-up-outline"
                label={t('agency.command.contribution')}
                value={numberLabel(offer.contribution_coins_30d, locale)}
                tone="warning"
              />
            </View>

            <AppText variant="small" color={colors.muted}>
              {t('agency.command.messages')}: {numberLabel(offer.messages_30d, locale)} ·{' '}
              {t('agency.command.activeDays')}: {numberLabel(offer.active_days_30d, locale)} ·{' '}
              {t('agency.command.liveMinutes')}: {numberLabel(offer.live_minutes_30d, locale)}
              {offer.responded_at ? ` · ${dateTimeLabel(offer.responded_at, locale)}` : ''}
            </AppText>
          </Card>
        );
      })}

      <AppText variant="small" color={colors.muted} style={{ lineHeight: 16 }}>
        {t('agency.command.successionAdminNote')}
      </AppText>
    </View>
  );
}
