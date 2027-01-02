import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useI18n, type TranslationKey } from '@/i18n';
import { AGENCY_PAGE_SIZE, fetchAgencyLeaderboard } from '@/features/agencies/api';
import { compactCount } from '@/features/agencies/format';
import type { AgencyJoinPendingRow, AgencyRankRow } from '@/features/agencies/types';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { dateLabel } from './format';
import { errorKey } from './hooks';
import {
  APPLICATION_STATUS_KEYS,
  APPLICATION_STATUS_TONES,
} from './labels';
import { AGENCY, colors, radius, spacing } from './palette';
import { AppText, Badge, Button, Card } from './shell';
import { NumText } from './text';
import { EmptyState, ErrorBlock, LoadingBlock, PillButton, SectionHeader, StatusBadge } from './ui';
import type { AgencyApplication } from './types';

/**
 * Ajansı olmayan kullanıcının Ajans sekmesinde gördüğü keşif ekranı.
 *
 * Üç durumu tek akışta birleştirir:
 *  - Kendi ajans başvurusu incelemedeyse: "Ajans başvurun devam ediyor" kartı
 *    ve "İptal etmek istersen tıkla" düğmesi. İptal edilince başvuru geri
 *    çekilir (sunucu: agency_withdraw_application) ve ajans listesi açılır.
 *  - Taslak başvuru: devam et ya da iptal et.
 *  - Diğer her durumda: tanıtım bandı ("Ajansını kur"), bekleyen katılma
 *    başvuruları ve güç puanına göre sıralı ajans listesi. Bir karta dokunmak
 *    ajansın açık sayfasına gider; başvuru oradaki "Ajansa katıl" akışıyla yapılır.
 */

interface AgencyDiscoveryProps {
  application: AgencyApplication | null;
  applyOn: boolean;
  withdrawing: boolean;
  onWithdraw: () => void;
  onOpenApplication?: () => void;
  onApply: () => void;
  pendingJoins: AgencyJoinPendingRow[];
  cancellingJoinId: string | null;
  onCancelJoin: (requestId: string) => void;
}

const MEDALS: Record<number, { colors: [string, string]; ink: string }> = {
  1: { colors: ['#FFE7A3', '#E0A93C'], ink: '#4A2C00' },
  2: { colors: ['#EEF1F5', '#B3BBC6'], ink: '#2A313B' },
  3: { colors: ['#F6D3B3', '#C98655'], ink: '#4A2410' },
};

export function AgencyDiscovery({
  application,
  applyOn,
  withdrawing,
  onWithdraw,
  onOpenApplication,
  onApply,
  pendingJoins,
  cancellingJoinId,
  onCancelJoin,
}: AgencyDiscoveryProps) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const status = application?.application_status ?? null;
  const pendingReview = status === 'submitted' || status === 'under_review';
  const draft = status === 'draft';
  const lastDecided =
    application && (status === 'rejected' || status === 'withdrawn') ? application : null;

  const [rows, setRows] = useState<AgencyRankRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<TranslationKey | null>(null);

  const loadFirst = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const page = await fetchAgencyLeaderboard({
        sort: 'score',
        limit: AGENCY_PAGE_SIZE,
        offset: 0,
      });
      setRows(page.rows);
      setTotal(page.total);
    } catch (err) {
      setListError(errorKey(err, 'discover.agencies.failed'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Başvuru incelenirken liste gizli olduğundan istek de atılmaz; iptal
  // edilip pendingReview düşünce odak callback'i değişir ve liste yüklenir.
  useFocusEffect(
    useCallback(() => {
      if (pendingReview) return;
      void loadFirst();
    }, [loadFirst, pendingReview])
  );

  const loadMore = async () => {
    if (loading || loadingMore) return;
    setLoadingMore(true);
    setListError(null);
    try {
      const page = await fetchAgencyLeaderboard({
        sort: 'score',
        limit: AGENCY_PAGE_SIZE,
        offset: rows.length,
      });
      setRows((prev) => {
        const seen = new Set(prev.map((row) => row.agencyId));
        return [...prev, ...page.rows.filter((row) => !seen.has(row.agencyId))];
      });
      setTotal(page.total);
    } catch (err) {
      setListError(errorKey(err, 'discover.agencies.failed'));
    } finally {
      setLoadingMore(false);
    }
  };

  const openAgency = (row: AgencyRankRow) => {
    if (!row.username) return;
    router.push({
      pathname: '/agencies/[username]',
      params: { username: row.username, id: row.userId },
    });
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {pendingReview && application ? (
        <PendingApplicationCard
          application={application}
          dueLabel={dateLabel(application.submitted_at ?? application.created_at, locale)}
          withdrawing={withdrawing}
          onOpen={onOpenApplication}
          onWithdraw={onWithdraw}
        />
      ) : null}

      {draft && application ? (
        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={styles.iconCircle}>
              <Ionicons name="create-outline" size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" numberOfLines={2}>
                {t('agencyDiscovery.draftTitle')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                {application.requested_agency_name}
              </AppText>
            </View>
            <StatusBadge
              status={application.application_status}
              keys={APPLICATION_STATUS_KEYS}
              tones={APPLICATION_STATUS_TONES}
            />
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agencyDiscovery.draftBody')}
          </AppText>
          {onOpenApplication ? (
            <Button label={t('agency.hub.continueApplication')} onPress={onOpenApplication} />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: withdrawing, busy: withdrawing }}
            disabled={withdrawing}
            onPress={onWithdraw}
            style={({ pressed }) => [
              styles.cancelButton,
              { opacity: withdrawing ? 0.6 : pressed ? 0.8 : 1 },
            ]}
          >
            {withdrawing ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <Ionicons name="close-circle-outline" size={19} color={colors.danger} />
            )}
            <AppText variant="body" color={colors.danger} style={{ fontWeight: '700' }}>
              {t('agencyDiscovery.cancelTap')}
            </AppText>
          </Pressable>
        </Card>
      ) : null}

      {lastDecided ? (
        <Card onPress={onOpenApplication ?? (() => undefined)} style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="document-text-outline" size={18} color={colors.accent} />
            <AppText variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
              {t('agencyDiscovery.lastTitle')}
            </AppText>
            <StatusBadge
              status={lastDecided.application_status}
              keys={APPLICATION_STATUS_KEYS}
              tones={APPLICATION_STATUS_TONES}
            />
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </View>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {lastDecided.requested_agency_name}
          </AppText>
        </Card>
      ) : null}

      {!pendingReview ? (
        <View style={styles.hero}>
          <LinearGradient
            colors={[AGENCY.heroTop, AGENCY.heroMid, AGENCY.heroBottom]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ padding: spacing.lg, gap: spacing.md }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={styles.heroIcon}>
                <Ionicons name="sparkles" size={20} color={colors.accent} />
              </View>
              <AppText variant="caption" color={AGENCY.ink.accent} style={{ fontWeight: '700', flex: 1 }}>
                {t('agencyDiscovery.heroBadge')}
              </AppText>
            </View>
            <AppText variant="title" style={{ fontSize: 21, lineHeight: 27 }}>
              {t('agencyDiscovery.heroTitle')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agencyDiscovery.heroBody')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <FeatureChip
                icon="flash-outline"
                label={t('agencyDiscovery.featPower')}
                ink={AGENCY.ink.warning}
                bg={colors.warningSoft}
              />
              <FeatureChip
                icon="checkmark-done-outline"
                label={t('agencyDiscovery.featTasks')}
                ink={AGENCY.ink.success}
                bg={colors.successSoft}
              />
              <FeatureChip
                icon="wallet-outline"
                label={t('agencyDiscovery.featShare')}
                ink={AGENCY.ink.coin}
                bg={colors.coinSoft}
              />
            </View>
            {applyOn ? <Button label={t('agencyDiscovery.create')} onPress={onApply} /> : null}
          </LinearGradient>
        </View>
      ) : null}

      {pendingJoins.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader
            icon="paper-plane-outline"
            title={t('agencyDiscovery.joinsTitle')}
            subtitle={t('agencyDiscovery.joinsSubtitle')}
          />
          {pendingJoins.map((row) => (
            <Card key={row.requestId} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                    {row.agencyName}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
                    <Badge label={t('agencyJoin.pending')} tone="warning" />
                    {row.createdAt ? (
                      <AppText variant="small" color={colors.muted}>
                        {dateLabel(row.createdAt, locale)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
                <PillButton
                  label={t('agencyDiscovery.cancelJoin')}
                  icon="close-circle-outline"
                  tone="danger"
                  loading={cancellingJoinId === row.requestId}
                  disabled={cancellingJoinId !== null && cancellingJoinId !== row.requestId}
                  onPress={() => onCancelJoin(row.requestId)}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      {!pendingReview ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader
            icon="business-outline"
            title={t('agencyDiscovery.listTitle')}
            subtitle={t('agencyDiscovery.listSubtitle')}
          />
          {loading && rows.length === 0 ? (
            <LoadingBlock />
          ) : listError && rows.length === 0 ? (
            <ErrorBlock message={t(listError)} onRetry={() => void loadFirst()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon="business-outline"
              title={t('agencyDiscovery.listEmpty')}
              body={t('agencyDiscovery.listEmptyBody')}
              actionLabel={applyOn ? t('agencyDiscovery.create') : undefined}
              onAction={applyOn ? onApply : undefined}
            />
          ) : (
            <>
              {rows.map((row) => (
                <DiscoveryAgencyCard
                  key={row.agencyId}
                  row={row}
                  onPress={row.username ? () => openAgency(row) : undefined}
                />
              ))}
              {listError ? (
                <ErrorBlock message={t(listError)} onRetry={() => void loadMore()} />
              ) : null}
              {rows.length < total ? (
                <Button
                  label={t('agencyDiscovery.loadMore')}
                  variant="secondary"
                  loading={loadingMore}
                  onPress={() => void loadMore()}
                />
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Kendi ajans başvurusu: inceleniyor kartı                                    */
/* -------------------------------------------------------------------------- */

function PendingApplicationCard({
  application,
  dueLabel,
  withdrawing,
  onOpen,
  onWithdraw,
}: {
  application: AgencyApplication;
  dueLabel: string;
  withdrawing: boolean;
  onOpen?: () => void;
  onWithdraw: () => void;
}) {
  const { t } = useI18n();
  const steps: { key: TranslationKey; icon: keyof typeof Ionicons.glyphMap; state: 'done' | 'active' | 'next' }[] = [
    { key: 'agencyDiscovery.stepSent', icon: 'checkmark', state: 'done' },
    { key: 'agencyDiscovery.stepReview', icon: 'hourglass-outline', state: 'active' },
    { key: 'agencyDiscovery.stepResult', icon: 'flag-outline', state: 'next' },
  ];

  return (
    <View style={styles.pendingCard}>
      <LinearGradient
        colors={[AGENCY.heroTop, AGENCY.heroMid, AGENCY.heroBottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ padding: spacing.lg, gap: spacing.md }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={styles.pendingIcon}>
            <Ionicons name="hourglass-outline" size={22} color={AGENCY.ink.warning} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" color={AGENCY.ink.warning} style={{ fontWeight: '700' }}>
              {t('agencyDiscovery.heroBadge')}
            </AppText>
            <AppText variant="heading" numberOfLines={2}>
              {t('agencyDiscovery.pendingTitle')}
            </AppText>
          </View>
          <StatusBadge
            status={application.application_status}
            keys={APPLICATION_STATUS_KEYS}
            tones={APPLICATION_STATUS_TONES}
          />
        </View>

        <AppText variant="caption" color={colors.textSecondary}>
          {t('agencyDiscovery.pendingBody')}
        </AppText>

        <View style={styles.agencyBox}>
          <Ionicons name="business-outline" size={17} color={colors.accent} />
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
              {application.requested_agency_name}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {`${t('agency.status.submittedAt')}: ${dueLabel}`}
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {steps.map((step, index) => {
            const active = step.state === 'active';
            const done = step.state === 'done';
            return (
              <Fragment key={step.key}>
                {index > 0 ? (
                  <View
                    style={{
                      flex: 1,
                      height: 2,
                      marginTop: 11,
                      borderRadius: 1,
                      backgroundColor: done || active ? colors.accent : AGENCY.hairlineStrong,
                      opacity: active ? 0.5 : 1,
                    }}
                  />
                ) : null}
                <View style={{ alignItems: 'center', gap: 4, width: 84 }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: done
                        ? colors.accent
                        : active
                          ? colors.accentSoft
                          : AGENCY.glassStrong,
                      borderWidth: 1,
                      borderColor: done
                        ? colors.accent
                        : active
                          ? colors.accent
                          : AGENCY.hairlineStrong,
                    }}
                  >
                    <Ionicons
                      name={step.icon}
                      size={13}
                      color={done ? colors.onPrimary : active ? AGENCY.ink.accent : colors.muted}
                    />
                  </View>
                  <AppText
                    variant="small"
                    color={done || active ? colors.text : colors.muted}
                    style={{ textAlign: 'center', fontWeight: '600' }}
                    numberOfLines={2}
                  >
                    {t(step.key)}
                  </AppText>
                </View>
              </Fragment>
            );
          })}
        </View>

        {onOpen ? (
          <Button label={t('agency.hub.openApplication')} variant="secondary" onPress={onOpen} />
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: withdrawing, busy: withdrawing }}
          disabled={withdrawing}
          onPress={onWithdraw}
          style={({ pressed }) => [
            styles.cancelButton,
            { opacity: withdrawing ? 0.6 : pressed ? 0.8 : 1 },
          ]}
        >
          {withdrawing ? (
            <ActivityIndicator size="small" color={colors.danger} />
          ) : (
            <Ionicons name="close-circle-outline" size={19} color={colors.danger} />
          )}
          <AppText variant="body" color={colors.danger} style={{ fontWeight: '700' }}>
            {t('agencyDiscovery.cancelTap')}
          </AppText>
        </Pressable>
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('agencyDiscovery.pendingNote')}
        </AppText>
      </LinearGradient>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Ajans kartı                                                                 */
/* -------------------------------------------------------------------------- */

function FeatureChip({
  icon,
  label,
  ink,
  bg,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  ink: string;
  bg: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
        borderRadius: radius.full,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
      }}
    >
      <Ionicons name={icon} size={13} color={ink} />
      <AppText variant="small" color={ink} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

type TileTone = 'accent' | 'coin' | 'neutral';

function tileInk(tone: TileTone): { fg: string; bg: string } {
  if (tone === 'accent') return { fg: colors.accent, bg: colors.accentSoft };
  if (tone === 'coin') return { fg: AGENCY.ink.coin, bg: colors.coinSoft };
  return { fg: colors.text, bg: AGENCY.glassStrong };
}

function StatTile({
  icon,
  value,
  label,
  tone,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
  tone: TileTone;
}) {
  const ink = tileInk(tone);
  return (
    <View style={[styles.statTile, { backgroundColor: ink.bg }]}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={14} color={ink.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <NumText
          value={value}
          color={ink.fg}
          numberOfLines={1}
          style={styles.statValue}
        />
        <AppText
          variant="small"
          color={colors.textSecondary}
          numberOfLines={1}
          style={{ fontSize: 10.5, lineHeight: 13.5, fontWeight: '600' }}
        >
          {label}
        </AppText>
      </View>
    </View>
  );
}

function DiscoveryAgencyCard({
  row,
  onPress,
}: {
  row: AgencyRankRow;
  onPress?: () => void;
}) {
  const { t, language, isRTL } = useI18n();
  const country = getCountry(row.countryCode);
  const countryLabel = country ? countryName(country, language) : '';
  const title = row.name?.trim() || (row.username ? `@${row.username}` : row.slug);
  const verified = row.verificationStatus === 'verified';
  const ownerLabel = row.ownerName?.trim() || (row.ownerUsername ? `@${row.ownerUsername}` : null);
  const medal = row.rank >= 1 && row.rank <= 3 ? MEDALS[row.rank] : null;
  const meta = [countryLabel, row.username ? `@${row.username}` : ''].filter(Boolean).join(' · ') || '—';

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={title}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.agencyCard,
        pressed && onPress ? { opacity: 0.88, transform: [{ scale: 0.995 }] } : null,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {medal ? (
          <LinearGradient
            colors={medal.colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.rankBadge}
          >
            <AppText variant="caption" numberOfLines={1} style={[styles.rank, { color: medal.ink }]}>
              {row.rank}
            </AppText>
          </LinearGradient>
        ) : (
          <View style={[styles.rankBadge, { backgroundColor: AGENCY.glassStrong }]}>
            <AppText variant="caption" numberOfLines={1} style={[styles.rank, { color: colors.textSecondary }]}>
              {row.rank}
            </AppText>
          </View>
        )}

        {row.logoUrl ? (
          <Image
            source={{ uri: row.logoUrl }}
            style={styles.logo}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
          />
        ) : (
          <View style={[styles.logo, styles.logoFallback]}>
            <Ionicons name="business-outline" size={22} color={colors.muted} />
          </View>
        )}

        <View style={{ flex: 1, flexShrink: 1, gap: 2, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AppText variant="body" numberOfLines={1} style={{ flexShrink: 1, fontWeight: '800' }}>
              {title}
            </AppText>
            {verified ? <Ionicons name="checkmark-circle" size={15} color={colors.accent} /> : null}
          </View>
          {ownerLabel ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="person-outline" size={11} color={colors.muted} />
              <AppText
                variant="small"
                color={colors.textSecondary}
                numberOfLines={1}
                style={{ flexShrink: 1 }}
              >
                {`${t('discover.agencies.owner')} · ${ownerLabel}`}
              </AppText>
              {row.ownerIsOnline ? <View style={styles.onlineDot} /> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {country ? <AppText variant="small">{flagEmoji(country.code)}</AppText> : null}
            <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
              {meta}
            </AppText>
          </View>
        </View>

        <View style={{ alignItems: 'center', gap: 6 }}>
          <View style={styles.powerPill}>
            <Ionicons name="flash" size={12} color={AGENCY.ink.warning} />
            <NumText
              value={row.powerScore}
              variant="caption"
              color={AGENCY.ink.warning}
              style={{ fontWeight: '800' }}
            />
            <AppText variant="small" color={AGENCY.ink.warning} style={{ fontWeight: '600' }}>
              {t('discover.agencies.powerShort')}
            </AppText>
          </View>
          {onPress ? (
            <Ionicons
              name={isRTL ? 'chevron-back' : 'chevron-forward'}
              size={16}
              color={colors.muted}
            />
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <StatTile
          icon="time-outline"
          value={compactCount(row.minutesAll)}
          label={t('agencyJoin.minutes')}
          tone="accent"
        />
        <StatTile
          icon="logo-bitcoin"
          value={compactCount(row.coinsAll)}
          label={t('agencyJoin.coins')}
          tone="coin"
        />
        <StatTile
          icon="people-outline"
          value={compactCount(row.activeCreators)}
          label={t('discover.agencies.creators')}
          tone="neutral"
        />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <Badge
          label={t(row.applicationsOpen ? 'agencyDiscovery.applyOpen' : 'agencyDiscovery.applyClosed')}
          tone={row.applicationsOpen ? 'success' : 'neutral'}
        />
        {row.onlineCreators > 0 ? (
          <View style={[styles.metric, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="radio-outline" size={11} color={AGENCY.ink.success} />
            <AppText variant="small" color={AGENCY.ink.success} style={{ fontWeight: '600' }}>
              {`${row.onlineCreators} ${t('agencyJoin.online')}`}
            </AppText>
          </View>
        ) : null}
        {row.teamSize > 0 ? (
          <View style={styles.metric}>
            <Ionicons name="briefcase-outline" size={11} color={colors.muted} />
            <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
              {`${row.teamSize} ${t('discover.agencies.team')}`}
            </AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: AGENCY.hairlineStrong,
    backgroundColor: AGENCY.glass,
  },
  heroIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: 'rgba(255,79,168,0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,162,58,0.32)',
    backgroundColor: AGENCY.glass,
  },
  pendingIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: 'rgba(255,162,58,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agencyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: AGENCY.glassStrong,
    borderWidth: 1,
    borderColor: AGENCY.hairline,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  cancelButton: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,107,126,0.4)',
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  agencyCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: AGENCY.hairline,
    backgroundColor: AGENCY.glass,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rank: {
    fontSize: 13.5,
    lineHeight: 17,
    fontWeight: '800',
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: AGENCY.glassStrong,
    borderWidth: 1,
    borderColor: AGENCY.hairline,
  },
  logoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.success,
  },
  powerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: 'rgba(255,162,58,0.32)',
  },
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: AGENCY.glassStrong,
  },
  statTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: AGENCY.hairline,
  },
  statIcon: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  statValue: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
