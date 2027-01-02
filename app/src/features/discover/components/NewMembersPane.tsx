import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { WelcomeCardBadge } from '@/features/calls/components/WelcomeCardBadge';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { useWelcomeCardHolder } from '@/features/calls/welcomeCardHolders';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { LevelBadge } from '@/features/frames/components/LevelBadge';
import {
  isFemaleBroadcasterGender,
  useBroadcasterLevel,
} from '@/features/broadcasterLevels/cache';
import { BroadcasterLevelBadge } from '@/features/broadcasterLevels/BroadcasterLevelCard';
import { BroadcasterWindowFrame } from '@/features/broadcasterLevels/BroadcasterWindowFrame';
import { subscribeTabReset } from '@/features/tabs/tabReset';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  loadNewMembers,
  markNewMembersSeen,
  updateNewMembersVisibility,
  useNewMembersFeed,
  type NewMember,
  type NewMemberGender,
} from '../newMembers';

type IconName = ComponentProps<typeof Ionicons>['name'];
type GenderFilter = 'all' | NewMemberGender;

interface NewMembersPaneProps {
  currentUserId: string;
  /** Yapışkan Keşfet çubuğunun yüksekliği; liste onun altından başlar. */
  topInset?: number;
  /** Yüzen alt menünün yüksekliği kadar alt boşluk. */
  bottomInset?: number;
  /** Yüzey görünür mü; gizliyken yeni üye bildirimi okunmuş sayılmaz. */
  active?: boolean;
  onOpen: (member: NewMember) => void;
  onMessage: (member: NewMember) => void;
  onCall: (member: NewMember) => void;
}

function joinedLabel(
  createdAt: string,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string
): string {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return t('discover.new.joinedNow');
  const diff = Date.now() - created;
  if (diff < 60_000) return t('discover.new.joinedNow');
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return t('discover.new.joinedMinutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('discover.new.joinedHours', { count: hours });
  const days = Math.floor(hours / 24);
  return t('discover.new.joinedDays', { count: days });
}

/**
 * "Yeni" yüzeyi: bugün katılanların sayacı, kadın/erkek filtreleri, son kayıt
 * olanlar ve kullanıcının kendini listeden gizleme anahtarı. Liste sunucudan
 * (list_new_members) gelir; hesabını silenler kaynakta zaten yoktur.
 */
export function NewMembersPane({
  currentUserId,
  topInset = 0,
  bottomInset = spacing.xl,
  active = true,
  onOpen,
  onMessage,
  onCall,
}: NewMembersPaneProps) {
  const { t, formatNumber } = useI18n();
  // Yüzey ilk açıldıktan sonra ağaçta gizli kalır; yoklama yalnızca Keşfet
  // sekmesi odaktayken sürer (gizliyken 30 sn'lik istek tekrarı olmaz).
  const focused = useIsFocused();
  const state = useNewMembersFeed(focused);
  const [gender, setGender] = useState<GenderFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [visibilityNotice, setVisibilityNotice] = useState<TranslationKey | null>(null);
  const [visibilityFailed, setVisibilityFailed] = useState(false);

  // Yüzey açıkken gelen yeni üyeler doğrudan listenin başında görünür;
  // uyarı sayacı burada birikmez.
  useEffect(() => {
    if (active && state.unseen > 0) markNewMembersSeen();
  }, [state.unseen, active]);

  // Keşfet sekmesinden başka sekmeye geçilince cinsiyet filtresi varsayılana döner.
  useEffect(() => subscribeTabReset('discover', () => setGender('all')), []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void loadNewMembers({ force: true }).finally(() => setRefreshing(false));
  }, []);

  const handleRetry = useCallback(() => {
    void loadNewMembers({ force: true });
  }, []);

  const handleToggleVisible = useCallback(
    (next: boolean) => {
      if (visibilityBusy) return;
      setVisibilityBusy(true);
      setVisibilityFailed(false);
      setVisibilityNotice(null);
      updateNewMembersVisibility(currentUserId, next)
        .then(() =>
          setVisibilityNotice(
            next ? 'discover.new.visibleOnToast' : 'discover.new.visibleOffToast'
          )
        )
        .catch(() => setVisibilityFailed(true))
        .finally(() => setVisibilityBusy(false));
    },
    [currentUserId, visibilityBusy]
  );

  const items = state.items;
  const femaleCount = useMemo(
    () => items.filter((item) => item.gender === 'female').length,
    [items]
  );
  const maleCount = useMemo(
    () => items.filter((item) => item.gender === 'male').length,
    [items]
  );
  const visible = useMemo(
    () => (gender === 'all' ? items : items.filter((item) => item.gender === gender)),
    [gender, items]
  );

  const renderItem = useCallback(
    ({ item }: { item: NewMember }) => (
      <NewMemberCard member={item} onOpen={onOpen} onMessage={onMessage} onCall={onCall} />
    ),
    [onCall, onMessage, onOpen]
  );

  const filters: { key: GenderFilter; label: string; count: number; icon: IconName; tint: string }[] = [
    {
      key: 'all',
      label: t('discover.new.genderAll'),
      count: items.length,
      icon: 'people-outline',
      tint: colors.accent,
    },
    {
      key: 'female',
      label: t('discover.new.genderWomen'),
      count: femaleCount,
      icon: 'female',
      tint: '#F472B6',
    },
    {
      key: 'male',
      label: t('discover.new.genderMen'),
      count: maleCount,
      icon: 'male',
      tint: '#60A5FA',
    },
  ];

  const loading = (state.status === 'loading' || state.status === 'idle') && items.length === 0;
  const failed = state.status === 'error' && items.length === 0;

  const header = (
    <View style={styles.header}>
      <LinearGradient
        colors={['#2A1B4C', '#15131F']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroTop}>
          <View style={styles.heroIcon}>
            <Ionicons name="sparkles" size={18} color="#FDE68A" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="heading" color="#FFFFFF" numberOfLines={1}>
              {t('discover.new.title')}
            </AppText>
            <View style={styles.heroLine}>
              <PulseDot size={7} color="#F472B6" />
              <AppText
                variant="small"
                color="rgba(255,255,255,0.74)"
                numberOfLines={2}
                style={{ flex: 1 }}
              >
                {t('discover.new.todayCount', { count: formatNumber(state.todayCount) })}
              </AppText>
            </View>
          </View>
        </View>
        <View style={styles.statsRow}>
          <StatCell
            icon="people"
            tint="#FDE68A"
            value={formatNumber(state.todayCount)}
            label={t('discover.new.statToday')}
          />
          <StatCell
            icon="female"
            tint="#F472B6"
            value={formatNumber(state.todayFemale)}
            label={t('discover.new.statWomen')}
          />
          <StatCell
            icon="male"
            tint="#60A5FA"
            value={formatNumber(state.todayMale)}
            label={t('discover.new.statMen')}
          />
        </View>
      </LinearGradient>

      {state.selfNewToday ? (
        <>
          <View style={styles.visibilityCard}>
            <View style={styles.visibilityIcon}>
              <Ionicons
                name={state.selfVisible ? 'eye-outline' : 'eye-off-outline'}
                size={16}
                color={state.selfVisible ? colors.accent : colors.muted}
              />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                {t('discover.new.visibleTitle')}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {t('discover.new.visibleHint')}
              </AppText>
            </View>
            <Switch
              value={state.selfVisible}
              onValueChange={handleToggleVisible}
              disabled={visibilityBusy || state.status !== 'ready'}
              trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.surfaceStrong}
            />
          </View>
          {visibilityNotice ? (
            <AppText variant="caption" color={colors.success} style={styles.visibilityNote}>
              {t(visibilityNotice)}
            </AppText>
          ) : visibilityFailed ? (
            <AppText variant="caption" color={colors.danger} style={styles.visibilityNote}>
              {t('errors.saveFailed')}
            </AppText>
          ) : null}
        </>
      ) : null}

      <View style={styles.filterRow}>
        {filters.map((filter) => {
          const active = gender === filter.key;
          return (
            <Pressable
              key={filter.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setGender(filter.key)}
              style={({ pressed }) => [
                styles.filterChip,
                active ? styles.filterChipActive : null,
                pressed ? { opacity: 0.86 } : null,
              ]}
            >
              <Ionicons
                name={filter.icon}
                size={12}
                color={active ? colors.onPrimary : filter.tint}
              />
              <AppText
                variant="small"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={active ? { fontWeight: '700' } : { fontWeight: '600' }}
              >
                {filter.label}
              </AppText>
              <View style={[styles.filterCount, active ? styles.filterCountActive : null]}>
                <AppText
                  style={[
                    styles.filterCountText,
                    { color: active ? colors.accent : colors.muted },
                  ]}
                >
                  {filter.count > 99 ? '99+' : filter.count}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.sectionRow}>
        <View style={styles.sectionDot} />
        <AppText variant="small" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('discover.new.listTitle')}
        </AppText>
        <AppText variant="caption" color={colors.muted}>
          {formatNumber(items.length)}
        </AppText>
      </View>
    </View>
  );

  const empty = loading ? (
    <NewMembersSkeleton />
  ) : failed ? (
    <View style={styles.stateBox}>
      <Ionicons name="cloud-offline-outline" size={26} color={colors.muted} />
      <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {t('discover.new.failed')}
      </AppText>
      <Pressable
        accessibilityRole="button"
        onPress={handleRetry}
        style={({ pressed }) => [styles.retryButton, pressed ? { opacity: 0.86 } : null]}
      >
        <Ionicons name="refresh" size={14} color={colors.onPrimary} />
        <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '700' }}>
          {t('common.retry')}
        </AppText>
      </Pressable>
    </View>
  ) : (
    <View style={styles.stateBox}>
      <Ionicons name="people-outline" size={26} color={colors.muted} />
      <AppText variant="body" color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {gender === 'all' || items.length === 0
          ? t('discover.new.empty')
          : t('discover.new.emptyFilter')}
      </AppText>
      <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
        {t('discover.new.emptyHint')}
      </AppText>
    </View>
  );

  return (
    <FlatList
      data={loading || failed ? [] : visible}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={5}
      updateCellsBatchingPeriod={40}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.listContent,
        { paddingTop: topInset + spacing.sm, paddingBottom: bottomInset + spacing.xl },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.accent}
          colors={[colors.accent]}
        />
      }
    />
  );
}

function keyExtractor(member: NewMember): string {
  return member.id;
}

function StatCell({
  icon,
  tint,
  value,
  label,
}: {
  icon: IconName;
  tint: string;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.statCell}>
      <View style={styles.statValueRow}>
        <Ionicons name={icon} size={12} color={tint} />
        <AppText color={tint} numberOfLines={1} style={styles.statValue}>
          {value}
        </AppText>
      </View>
      <AppText variant="small" color="rgba(255,255,255,0.6)" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const NewMemberCard = memo(function NewMemberCard({
  member,
  onOpen,
  onMessage,
  onCall,
}: {
  member: NewMember;
  onOpen: (member: NewMember) => void;
  onMessage: (member: NewMember) => void;
  onCall: (member: NewMember) => void;
}) {
  const { t } = useI18n();
  const first = member.firstName?.trim() ?? '';
  const last = member.lastName?.trim() ?? '';
  const fullName = [first, last].filter(Boolean).join(' ');
  const hasName = fullName.length > 0;
  const title = hasName ? fullName : `@${member.username}`;
  const level = member.level
    ? {
        code: member.level.code,
        name: member.level.name,
        minTotalCoins: member.level.minTotalCoins,
        sortOrder: member.level.sortOrder,
      }
    : null;
  const isOfficialAccount = isOfficialSigoAccount(member.id);
  const genderLabel = isOfficialAccount
    ? null
    : member.gender === 'female'
      ? t('discover.new.genderWomen')
      : member.gender === 'male'
        ? t('discover.new.genderMen')
        : null;
  const genderTint = member.gender === 'female' ? '#F472B6' : '#60A5FA';
  const genderIcon: IconName = member.gender === 'female' ? 'female' : 'male';
  const welcomeCard = useWelcomeCardHolder(member.id);
  // Yalnızca kadınlar aranabilir (calls.women_only_callees): kadın olmayan
  // üyelerde arama düğmesi çizilmez; kural sunucudaki create_call'da da var.
  const canCallCallee = useCallableCallee();
  // Kadın yayıncılarda eski coin seviyesi çipi yerine yeni yayıncı seviyesi
  // çipi ve seviyeye göre modern kart çerçevesi kullanılır.
  const broadcasterHint = isFemaleBroadcasterGender(member.gender);
  const broadcasterLevel = useBroadcasterLevel(member.id, broadcasterHint);
  const broadcasterFrameLevel =
    broadcasterHint && broadcasterLevel?.isBroadcaster && broadcasterLevel.level
      ? broadcasterLevel.level.code
      : null;

  const card = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        welcomeCard ? `${title} · ${t('calls.welcomeCardBadge')}` : title
      }
      onPress={() => onOpen(member)}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.94 } : null]}
    >
      <Avatar
        uri={member.avatarUrl}
        name={hasName ? fullName : member.username}
        userId={member.id}
        size={54}
      />
      <View style={styles.cardBody}>
        <View style={styles.nameRow}>
          <AppText variant="body" numberOfLines={1} style={styles.name} color={colors.text}>
            {title}
          </AppText>
          {member.verified ? <VerifiedBadge size={14} /> : null}
          {welcomeCard ? <WelcomeCardBadge size={11} tone="surface" /> : null}
          {member.isOnline ? <View style={styles.onlineDot} /> : null}
        </View>
        {hasName ? (
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            @{member.username}
          </AppText>
        ) : null}

        <View style={styles.metaRow}>
          {isOfficialAccount ? null : broadcasterHint ? (
            <BroadcasterLevelBadge info={broadcasterLevel} compact />
          ) : level ? (
            <LevelBadge level={level} />
          ) : (
            <View style={styles.noLevelChip}>
              <Ionicons name="ribbon-outline" size={12} color={colors.muted} />
              <AppText variant="small" color={colors.muted} style={{ fontWeight: '600' }}>
                {t('frames.noLevelYet')}
              </AppText>
            </View>
          )}
          {isOfficialAccount ? null : (
            <View style={styles.priceChip}>
              <Ionicons name="logo-bitcoin" size={11} color={colors.coin} />
              <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
                {t('discover.priceShort', { price: member.pricePerMinute })}
              </AppText>
            </View>
          )}
          {genderLabel ? (
            <View style={styles.genderChip}>
              <Ionicons name={genderIcon} size={11} color={genderTint} />
              <AppText variant="small" color={genderTint} style={{ fontWeight: '700' }}>
                {genderLabel}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.cardFooter}>
          <AppText variant="caption" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
            {joinedLabel(member.createdAt, t)}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('discover.new.message')} · ${title}`}
            hitSlop={6}
            onPress={() => onMessage(member)}
            style={({ pressed }) => [styles.actionGhost, pressed ? { opacity: 0.8 } : null]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.text} />
            <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }}>
              {t('discover.new.message')}
            </AppText>
          </Pressable>
          {canCallCallee(member.gender) && !isOfficialAccount ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('discover.new.call')} · ${title}`}
              hitSlop={6}
              onPress={() => onCall(member)}
              style={({ pressed }) => [styles.actionPrimary, pressed ? { opacity: 0.86 } : null]}
            >
              <Ionicons name="call" size={13} color={colors.onPrimary} />
              <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '800' }}>
                {t('discover.new.call')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );

  if (broadcasterFrameLevel) {
    return (
      <BroadcasterWindowFrame level={broadcasterFrameLevel} radius={radius.lg}>
        {card}
      </BroadcasterWindowFrame>
    );
  }
  return card;
});

function NewMembersSkeleton() {
  return (
    <View style={{ gap: spacing.sm }}>
      {[0, 1, 2, 3].map((row) => (
        <View key={row} style={styles.skeletonCard}>
          <View style={styles.skeletonAvatar} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[styles.skeletonLine, { width: '55%' }]} />
            <View style={[styles.skeletonLine, { width: '35%' }]} />
            <View style={[styles.skeletonLine, { width: '75%' }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    listContent: {
      paddingHorizontal: spacing.md,
      flexGrow: 1,
    },
    header: {
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    hero: {
      borderRadius: radius.xl,
      padding: spacing.md,
      gap: spacing.md,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.1)',
      overflow: 'hidden',
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    heroIcon: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(253,230,138,0.14)',
      borderWidth: 1,
      borderColor: 'rgba(253,230,138,0.3)',
    },
    heroLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statCell: {
      flex: 1,
      gap: 2,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: radius.md,
      backgroundColor: 'rgba(255,255,255,0.07)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.08)',
    },
    statValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    statValue: {
      fontSize: 17,
      lineHeight: 21,
      fontWeight: '800',
    },
    visibilityCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.sm + 2,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    visibilityIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    visibilityNote: {
      paddingHorizontal: 2,
      fontWeight: '600',
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      flexWrap: 'wrap',
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    filterChipActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    filterCount: {
      minWidth: 17,
      height: 17,
      paddingHorizontal: 4,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    filterCountActive: {
      backgroundColor: '#FFFFFF',
    },
    filterCountText: {
      fontSize: 9,
      lineHeight: 12,
      fontWeight: '800',
    },
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 2,
      marginTop: 2,
    },
    sectionDot: {
      width: 4,
      height: 12,
      borderRadius: 2,
      backgroundColor: colors.accent,
    },
    sectionTitle: {
      fontWeight: '700',
      flex: 1,
    },
    card: {
      flexDirection: 'row',
      gap: spacing.sm + 2,
      padding: spacing.sm + 2,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    cardBody: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    name: {
      fontWeight: '800',
      flexShrink: 1,
    },
    onlineDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.success,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 5,
      marginTop: 1,
    },
    noLevelChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    priceChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.coinSoft,
    },
    genderChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 4,
    },
    actionGhost: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    actionPrimary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    stateBox: {
      minHeight: 180,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    retryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      marginTop: 2,
    },
    skeletonCard: {
      flexDirection: 'row',
      gap: spacing.sm,
      padding: spacing.sm + 2,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    skeletonAvatar: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: colors.surfaceStrong,
    },
    skeletonLine: {
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.surfaceStrong,
    },
  })
);
