import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PulseDot } from '@/components/ui/PulseDot';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useDirection } from '@/features/agency/dir';
import { AGENCY_ROLE_KEYS } from '@/features/agency/labels';
import type { AgencyRole } from '@/features/agency/types';
import { compactCount } from '@/features/agencies/format';
import {
  AGENCY_CONDITION_KEYS,
  AGENCY_POWER_COMPONENT_KEYS,
  type AgencyConditionKey,
  type AgencyLifetime,
  type AgencyOwner,
  type AgencyPowerBreakdown,
  type AgencyPowerComponentKey,
  type AgencyStaffMember,
} from '@/features/agencies/types';
import { profileVisuals, type ProfileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';

/**
 * Ajans vitrin sayfasının yeni bölümleri: sahip kartı, sıralama şartları
 * kontrol listesi, ekip üyeleri (agency_members) ve tüm zamanlar hacmi.
 * Gizlilik kapıları sunucuda uygulanır; burada yalnızca null gelen alanlar
 * çizilmez (fiyat -> show_rates, istatistik -> show_volume).
 */

function useVisual(): ProfileVisuals {
  const { mode } = useTheme();
  return profileVisuals(mode);
}

type StatTone = 'accent' | 'success' | 'warning' | 'coin';

function statInk(tone: StatTone): { fg: string; bg: string } {
  switch (tone) {
    case 'accent':
      return { fg: colors.accent, bg: colors.accentSoft };
    case 'success':
      return { fg: colors.success, bg: colors.successSoft };
    case 'warning':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'coin':
      return { fg: colors.coin, bg: colors.coinSoft };
  }
}

function PanelSection({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: ReactNode;
}) {
  const visual = useVisual();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <LinearGradient
          colors={visual.brandGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.sectionIcon}
        >
          <Ionicons name={icon} size={12} color="#FFFFFF" />
        </LinearGradient>
        <AppText variant="caption" style={styles.sectionTitle}>
          {title}
        </AppText>
        <View style={styles.sectionRule} />
      </View>
      {children}
    </View>
  );
}

function StatPill({
  icon,
  text,
  tone,
}: {
  icon: 'time-outline' | 'call-outline' | 'logo-bitcoin';
  text: string;
  tone: StatTone;
}) {
  const ink = statInk(tone);
  return (
    <View style={[styles.pill, { backgroundColor: ink.bg }]}>
      <Ionicons name={icon} size={10} color={ink.fg} />
      <AppText variant="small" numberOfLines={1} style={[styles.pillText, { color: ink.fg }]}>
        {text}
      </AppText>
    </View>
  );
}

function PriceChip({ price, label }: { price: number; label: string }) {
  return (
    <LinearGradient
      colors={['#FFEBAF', '#F2B84B']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.priceChip}
    >
      <Ionicons name="logo-bitcoin" size={10} color="#4A2C00" />
      <AppText variant="small" style={styles.priceChipText}>
        {price} {label}
      </AppText>
    </LinearGradient>
  );
}

/* -------------------------------------------------------------------------- */
/* Ajans sahibi                                                               */
/* -------------------------------------------------------------------------- */

export function AgencyOwnerSection({
  owner,
  showRates,
  showVolume,
  onOpen,
}: {
  owner: AgencyOwner;
  showRates: boolean;
  showVolume: boolean;
  onOpen: (username: string) => void;
}) {
  const { t } = useI18n();
  const visual = useVisual();
  const dir = useDirection();
  const name = owner.displayName?.trim() || (owner.username ? `@${owner.username}` : t('agencyPage.ownerBadge'));
  const openable = Boolean(owner.username);
  const rate = showRates ? owner.pricePerMinute : null;
  const minutesAll = showVolume ? owner.minutesAll : null;
  const coinsAll = showVolume ? owner.coinsAll : null;

  return (
    <PanelSection icon="shield-checkmark-outline" title={t('agencyPage.ownerTitle')}>
      <Pressable
        accessibilityRole={openable ? 'button' : undefined}
        accessibilityLabel={name}
        disabled={!openable}
        onPress={() => {
          if (owner.username) onOpen(owner.username);
        }}
        style={({ pressed }) => [styles.ownerCard, pressed ? { opacity: 0.86 } : null]}
      >
        <View style={styles.avatarWrap}>
          <View
            style={[
              styles.avatarRing,
              { borderColor: owner.isOnline ? colors.success : visual.brandBorder },
            ]}
          >
            {owner.avatarUrl ? (
              <Image
                source={{ uri: owner.avatarUrl }}
                style={styles.avatar}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={120}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Ionicons name="person-outline" size={18} color={colors.muted} />
              </View>
            )}
          </View>
          <View style={[styles.dotWrap, dir.end(-2)]}>
            {owner.isOnline ? (
              <PulseDot size={7} color={colors.success} />
            ) : (
              <View style={styles.dotIdle} />
            )}
          </View>
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.ownerNameRow}>
            <AppText variant="caption" numberOfLines={1} style={styles.ownerName}>
              {name}
            </AppText>
            <View style={styles.badge}>
              <Ionicons name="star" size={9} color={colors.coin} />
              <AppText variant="small" style={styles.badgeText}>
                {t('agencyPage.ownerBadge')}
              </AppText>
            </View>
          </View>
          <AppText
            variant="small"
            color={owner.isOnline ? colors.success : colors.muted}
            numberOfLines={1}
          >
            {owner.isOnline
              ? owner.username
                ? `@${owner.username} · ${t('agencyJoin.online')}`
                : t('agencyJoin.online')
              : owner.username
                ? `@${owner.username}`
                : ''}
          </AppText>
        </View>

        {openable ? (
          <Ionicons
            name={dir.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={15}
            color={colors.muted}
          />
        ) : null}
      </Pressable>

      {rate !== null || minutesAll !== null || coinsAll !== null ? (
        <View style={styles.pillRow}>
          {rate !== null ? (
            <PriceChip price={rate} label={t('agencyJoin.coinsPerMinute')} />
          ) : null}
          {minutesAll !== null ? (
            <StatPill
              icon="time-outline"
              tone="accent"
              text={`${compactCount(minutesAll)} ${t('agencyJoin.minutes')}`}
            />
          ) : null}
          {coinsAll !== null ? (
            <StatPill
              icon="logo-bitcoin"
              tone="coin"
              text={`${compactCount(coinsAll)} ${t('agencyJoin.coins')}`}
            />
          ) : null}
        </View>
      ) : null}
    </PanelSection>
  );
}

/* -------------------------------------------------------------------------- */
/* Sıralama şartları                                                          */
/* -------------------------------------------------------------------------- */

const CONDITION_META: Record<
  AgencyConditionKey,
  { icon: keyof typeof Ionicons.glyphMap; key: TranslationKey }
> = {
  verified: { icon: 'shield-checkmark-outline', key: 'agencyPage.cond.verified' },
  applications_open: { icon: 'paper-plane-outline', key: 'agencyPage.cond.applications_open' },
  team: { icon: 'briefcase-outline', key: 'agencyPage.cond.team' },
  minutes: { icon: 'time-outline', key: 'agencyPage.cond.minutes' },
  coins: { icon: 'logo-bitcoin', key: 'agencyPage.cond.coins' },
  recent: { icon: 'pulse-outline', key: 'agencyPage.cond.recent' },
};

export function AgencyConditionsSection({
  conditions,
  conditionsMet,
  conditionsTotal,
}: {
  conditions: AgencyConditionKey[];
  conditionsMet: number;
  conditionsTotal: number;
}) {
  const { t } = useI18n();
  if (conditionsTotal <= 0) return null;
  const met = new Set(conditions);
  const ratio = Math.max(0, Math.min(1, conditionsMet / conditionsTotal));

  return (
    <PanelSection icon="trophy-outline" title={t('agencyPage.conditionsTitle')}>
      <View style={styles.condHead}>
        <AppText variant="caption" style={styles.condScore}>
          {t('agencyPage.conditionsScore', { met: conditionsMet, total: conditionsTotal })}
        </AppText>
        <View style={styles.condTrack}>
          {ratio > 0 ? <View style={[styles.condFill, { flex: ratio }]} /> : null}
          {ratio < 1 ? <View style={{ flex: 1 - ratio }} /> : null}
        </View>
      </View>
      <View style={{ gap: 7 }}>
        {AGENCY_CONDITION_KEYS.map((key) => {
          const on = met.has(key);
          const meta = CONDITION_META[key];
          return (
            <View key={key} style={styles.condRow}>
              <Ionicons
                name={on ? 'checkmark-circle' : 'ellipse-outline'}
                size={16}
                color={on ? colors.success : colors.muted}
              />
              <Ionicons name={meta.icon} size={13} color={on ? colors.textSecondary : colors.muted} />
              <AppText
                variant="small"
                color={on ? colors.text : colors.muted}
                numberOfLines={2}
                style={styles.condLabel}
              >
                {t(meta.key)}
              </AppText>
            </View>
          );
        })}
      </View>
      <AppText variant="small" color={colors.muted} style={styles.hint}>
        {t('agencyPage.conditionsHint')}
      </AppText>
    </PanelSection>
  );
}

/* -------------------------------------------------------------------------- */
/* Ekip üyeleri (agency_members)                                              */
/* -------------------------------------------------------------------------- */

export function AgencyStaffSection({
  staff,
  showRates,
  showVolume,
  onOpen,
}: {
  staff: AgencyStaffMember[];
  showRates: boolean;
  showVolume: boolean;
  onOpen: (username: string) => void;
}) {
  const { t } = useI18n();
  if (staff.length === 0) return null;
  return (
    <PanelSection icon="shield-outline" title={t('agencyPage.staffTitle')}>
      <View style={{ gap: spacing.sm }}>
        {staff.map((member) => (
          <StaffCard
            key={member.userId}
            member={member}
            showRates={showRates}
            showVolume={showVolume}
            onOpen={onOpen}
          />
        ))}
      </View>
    </PanelSection>
  );
}

function StaffCard({
  member,
  showRates,
  showVolume,
  onOpen,
}: {
  member: AgencyStaffMember;
  showRates: boolean;
  showVolume: boolean;
  onOpen: (username: string) => void;
}) {
  const { t } = useI18n();
  const visual = useVisual();
  const dir = useDirection();
  const roleKey = AGENCY_ROLE_KEYS[member.role as AgencyRole];
  const roleLabel = roleKey ? t(roleKey) : member.role;
  const isOwner = member.role === 'owner';
  const name = member.displayName?.trim() || member.username;
  const rate = showRates ? member.pricePerMinute : null;
  const minutesAll = showVolume ? member.minutesAll : null;
  const callsAll = showVolume ? member.callsAll : null;
  const coinsAll = showVolume ? member.coinsAll : null;
  const hasAll = minutesAll !== null || callsAll !== null || coinsAll !== null;
  const has30d =
    showVolume &&
    (member.minutes30d !== null || member.calls30d !== null || member.coins30d !== null);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={() => onOpen(member.username)}
      style={({ pressed }) => [styles.staffCard, pressed ? { opacity: 0.86 } : null]}
    >
      <View style={styles.staffTop}>
        <View style={styles.avatarWrap}>
          <View
            style={[
              styles.avatarRing,
              { borderColor: member.isOnline ? colors.success : visual.brandBorder },
            ]}
          >
            {member.avatarUrl ? (
              <Image
                source={{ uri: member.avatarUrl }}
                style={styles.avatar}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={120}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Ionicons name="person-outline" size={18} color={colors.muted} />
              </View>
            )}
          </View>
          <View style={[styles.dotWrap, dir.end(-2)]}>
            {member.isOnline ? (
              <PulseDot size={7} color={colors.success} />
            ) : (
              <View style={styles.dotIdle} />
            )}
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.ownerNameRow}>
            <AppText variant="caption" numberOfLines={1} style={styles.ownerName}>
              {name}
            </AppText>
            <View style={[styles.roleChip, isOwner ? styles.roleChipOwner : null]}>
              <AppText
                variant="small"
                style={[styles.roleChipText, isOwner ? { color: colors.coin } : null]}
              >
                {roleLabel}
              </AppText>
            </View>
          </View>
          <AppText
            variant="small"
            color={member.isOnline ? colors.success : colors.muted}
            numberOfLines={1}
          >
            {member.isOnline ? `@${member.username} · ${t('agencyJoin.online')}` : `@${member.username}`}
          </AppText>
        </View>
        <Ionicons
          name={dir.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={15}
          color={colors.muted}
        />
      </View>

      {rate !== null || hasAll ? (
        <View style={styles.pillRow}>
          {rate !== null ? (
            <PriceChip price={rate} label={t('agencyJoin.coinsPerMinute')} />
          ) : null}
          {minutesAll !== null ? (
            <StatPill
              icon="time-outline"
              tone="accent"
              text={`${compactCount(minutesAll)} ${t('agencyJoin.minutes')}`}
            />
          ) : null}
          {callsAll !== null ? (
            <StatPill
              icon="call-outline"
              tone="warning"
              text={`${compactCount(callsAll)} ${t('agencyJoin.calls')}`}
            />
          ) : null}
          {coinsAll !== null ? (
            <StatPill
              icon="logo-bitcoin"
              tone="coin"
              text={`${compactCount(coinsAll)} ${t('agencyJoin.coins')}`}
            />
          ) : null}
        </View>
      ) : null}

      {has30d ? (
        <AppText variant="small" color={colors.muted} style={styles.staff30d} numberOfLines={2}>
          {`${t('agencyJoin.volumeTitle')}: ${compactCount(member.minutes30d ?? 0)} ${t('agencyJoin.minutes')} · ${compactCount(member.calls30d ?? 0)} ${t('agencyJoin.calls')} · ${compactCount(member.coins30d ?? 0)} ${t('agencyJoin.coins')}`}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Tüm zamanlar hacmi                                                         */
/* -------------------------------------------------------------------------- */

export function AgencyLifetimeSection({ lifetime }: { lifetime: AgencyLifetime }) {
  const { t } = useI18n();
  return (
    <PanelSection icon="stats-chart-outline" title={t('agencyPage.lifetimeTitle')}>
      <View style={styles.lifeRow}>
        <LifeCell
          icon="time-outline"
          value={compactCount(lifetime.minutesAll)}
          label={t('agencyJoin.minutes')}
        />
        <View style={styles.lifeDivider} />
        <LifeCell
          icon="call-outline"
          value={compactCount(lifetime.callsAll)}
          label={t('agencyJoin.calls')}
        />
        <View style={styles.lifeDivider} />
        <LifeCell
          icon="logo-bitcoin"
          value={compactCount(lifetime.coinsAll)}
          label={t('agencyJoin.coins')}
          coin
        />
      </View>
      <AppText variant="small" color={colors.muted} style={styles.hint}>
        {t('agencyPage.lifetimeHint')}
      </AppText>
    </PanelSection>
  );
}

function LifeCell({
  icon,
  value,
  label,
  coin,
}: {
  icon: 'time-outline' | 'call-outline' | 'logo-bitcoin';
  value: string;
  label: string;
  coin?: boolean;
}) {
  return (
    <View style={styles.life}>
      <View style={[styles.lifeIcon, coin ? { backgroundColor: colors.coinSoft } : null]}>
        <Ionicons name={icon} size={13} color={coin ? colors.coin : colors.accent} />
      </View>
      <AppText variant="heading" numberOfLines={1} style={styles.lifeValue}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Güç puanı (agency_power_breakdown)                                         */
/* -------------------------------------------------------------------------- */

const POWER_META: Record<
  AgencyPowerComponentKey,
  { icon: keyof typeof Ionicons.glyphMap; key: TranslationKey }
> = {
  live: { icon: 'radio-outline', key: 'agencyPage.power.live' },
  package_sales: { icon: 'pricetag-outline', key: 'agencyPage.power.package_sales' },
  team: { icon: 'briefcase-outline', key: 'agencyPage.power.team' },
  creators: { icon: 'people-outline', key: 'agencyPage.power.creators' },
  minutes: { icon: 'time-outline', key: 'agencyPage.power.minutes' },
  coins: { icon: 'logo-bitcoin', key: 'agencyPage.power.coins' },
  tasks: { icon: 'checkmark-done-outline', key: 'agencyPage.power.tasks' },
};

function powerDetail(
  key: AgencyPowerComponentKey,
  power: AgencyPowerBreakdown,
  t: ReturnType<typeof useI18n>['t']
): string {
  const c = power.components;
  switch (key) {
    case 'live':
      return t('agencyPage.powerDetail.minutes', { value: compactCount(c.live.live_minutes_30d) });
    case 'package_sales':
      return t('agencyPage.powerDetail.sales', {
        count: c.package_sales.sales_30d,
        coins: compactCount(c.package_sales.coins_30d),
      });
    case 'team':
      return t('agencyPage.powerDetail.members', { count: c.team.team_size });
    case 'creators':
      return t('agencyPage.powerDetail.creators', { count: c.creators.active_creators });
    case 'minutes':
      return t('agencyPage.powerDetail.minutes', { value: compactCount(c.minutes.minutes_30d) });
    case 'coins':
      return t('agencyPage.powerDetail.coins', { value: compactCount(c.coins.coins_30d) });
    case 'tasks':
      return t('agencyPage.powerDetail.tasks', {
        count: c.tasks.active_tasks,
        percent: c.tasks.avg_compliance_percent,
      });
  }
}

/**
 * Güç puanı (0-100, son 30 gün): yayın süresi, paket satışı, ekip, aktif
 * yaratıcı, görüşme dakikası, coin ciro ve görev uyumu. Sıralamanın varsayılan
 * ölçütü budur; kırılım tüm alanlarıyla sunucudan gelir (agency_power_breakdown).
 */
export function AgencyPowerSection({ power }: { power: AgencyPowerBreakdown }) {
  const { t } = useI18n();
  const max = power.max > 0 ? power.max : 100;
  const ratio = Math.max(0, Math.min(1, power.score / max));
  return (
    <PanelSection icon="flash-outline" title={t('agencyPage.powerTitle')}>
      <View style={styles.condHead}>
        <View style={styles.powerHeadRow}>
          <View style={styles.powerScorePill}>
            <Ionicons name="flash" size={11} color={colors.warning} />
            <AppText variant="small" style={styles.powerScoreText}>
              {t('agencyPage.powerScore', { score: power.score, max })}
            </AppText>
          </View>
        </View>
        <View style={styles.condTrack}>
          {ratio > 0 ? <View style={[styles.powerFill, { flex: ratio }]} /> : null}
          {ratio < 1 ? <View style={{ flex: 1 - ratio }} /> : null}
        </View>
      </View>
      <View style={{ gap: 7 }}>
        {AGENCY_POWER_COMPONENT_KEYS.map((key) => {
          const meta = POWER_META[key];
          const part = power.components[key];
          const share = part.max > 0 ? Math.max(0, Math.min(1, part.points / part.max)) : 0;
          return (
            <View key={key} style={styles.powerRow}>
              <Ionicons name={meta.icon} size={14} color={part.points > 0 ? colors.warning : colors.muted} />
              <View style={styles.powerBody}>
                <View style={styles.powerLabelRow}>
                  <AppText variant="small" color={colors.text} numberOfLines={1} style={styles.powerLabel}>
                    {t(meta.key)}
                  </AppText>
                  <AppText variant="small" style={styles.powerPoints}>
                    {`${part.points}/${part.max}`}
                  </AppText>
                </View>
                <View style={styles.powerTrack}>
                  {share > 0 ? <View style={[styles.powerFill, { flex: share }]} /> : null}
                  {share < 1 ? <View style={{ flex: 1 - share }} /> : null}
                </View>
                <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.powerDetail}>
                  {powerDetail(key, power, t)}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>
      <AppText variant="small" color={colors.muted} style={styles.hint}>
        {t('agencyPage.powerHint')}
      </AppText>
    </PanelSection>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    section: {
      gap: spacing.sm,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionIcon: {
      width: 22,
      height: 22,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: { fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
    sectionRule: { flex: 1, height: 1, backgroundColor: colors.border, marginHorizontal: spacing.xs },
    hint: { lineHeight: 17 },
    /* --- rozetler --- */
    pillRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: radius.full,
    },
    pillText: { fontSize: 10.5, fontWeight: '700' },
    priceChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.full,
    },
    priceChipText: { fontSize: 10, fontWeight: '800', color: '#4A2C00' },
    /* --- avatar --- */
    avatarWrap: { width: 46, height: 46 },
    avatarRing: {
      width: 46,
      height: 46,
      borderRadius: 23,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surfaceStrong },
    avatarFallback: { alignItems: 'center', justifyContent: 'center' },
    dotWrap: {
      position: 'absolute',
      bottom: -1,
      width: 12,
      height: 12,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dotIdle: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted },
    /* --- sahip --- */
    ownerCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    ownerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    ownerName: { fontWeight: '800', flexShrink: 1 },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: radius.full,
      backgroundColor: colors.coinSoft,
    },
    badgeText: { fontSize: 9.5, fontWeight: '800', color: colors.coin },
    /* --- şartlar --- */
    condHead: { gap: 5 },
    condScore: { fontWeight: '800' },
    condTrack: {
      flexDirection: 'row',
      height: 7,
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
    },
    condFill: { backgroundColor: colors.success, borderRadius: radius.full },
    condRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    condLabel: { flex: 1, fontSize: 12, lineHeight: 16, fontWeight: '600' },
    /* --- güç puanı --- */
    powerHeadRow: { flexDirection: 'row', alignItems: 'center' },
    powerScorePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: colors.warningSoft,
    },
    powerScoreText: { fontWeight: '800', color: colors.warning },
    powerFill: { backgroundColor: colors.warning, borderRadius: radius.full },
    powerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
    powerBody: { flex: 1, gap: 3 },
    powerLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    powerLabel: { flex: 1, fontSize: 12, lineHeight: 16, fontWeight: '700' },
    powerPoints: { fontSize: 11, lineHeight: 15, fontWeight: '800', color: colors.textSecondary, fontVariant: ['tabular-nums'] },
    powerTrack: {
      flexDirection: 'row',
      height: 4,
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
    },
    powerDetail: { fontSize: 10.5, lineHeight: 14 },
    /* --- ekip --- */
    staffCard: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    staffTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    roleChip: {
      paddingHorizontal: 7,
      paddingVertical: 1.5,
      borderRadius: radius.full,
      backgroundColor: colors.accentSoft,
    },
    roleChipOwner: { backgroundColor: colors.coinSoft },
    roleChipText: { fontSize: 9.5, fontWeight: '800', color: colors.accent },
    staff30d: { lineHeight: 15 },
    /* --- tüm zamanlar --- */
    lifeRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
    lifeDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    life: {
      flex: 1,
      alignItems: 'center',
      gap: 1,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
    },
    lifeIcon: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      marginBottom: 2,
    },
    lifeValue: { fontWeight: '800' },
  })
);
