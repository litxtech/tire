import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useDirection } from '@/features/agency/dir';
import { clearAgencyProfileCache, fetchAgencyPublicProfile } from '@/features/agencies/api';
import type { AgencyPublicProfile } from '@/features/agencies/types';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { useFeature } from '@/features/featureControls';
import { profileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';

interface AgencyProfileSectionProps {
  /** Ajans kimliğinin profil id'si (auth.users.id ile aynı). */
  userId: string;
  /**
   * Üst ekran (profil sayfası) veriyi zaten yüklediyse buradan geçer; böylece
   * kapak resmi ile panel aynı nesneyi paylaşır. `undefined` = kendi başına yükle.
   */
  agency?: AgencyPublicProfile | null;
  /** Başvuru gönderildi/geri çekildiğinde üst ekranın önbelleğini tazeleme çağrısı. */
  onChanged?: () => void;
}

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}K`;
  return String(value);
}

/**
 * Kişisel profil sayfasındaki ajans vitrini.
 *
 * Ajansın rakamları, ekibi ve başvuru akışı ayrı bir ekrana (`/agencies/[username]`)
 * taşındı; profil sayfasında yalnızca "burada bir ajans var, içeriği şu" diyen
 * kısa bir kart kalır. Kartın tamamı dokunulabilir: tek dokunuşla ajans sayfası
 * açılır, yol boyunca ajans verisi de ön yüklenir (aynı modül önbelleği).
 *
 * Sunucu kapıları değişmedi: ajans yayımlanmamış veya engel varsa
 * agency_public_profile null döner ve hiçbir şey çizilmez.
 */
export function AgencyProfileSection({ userId, agency, onChanged }: AgencyProfileSectionProps) {
  const enabled = useFeature('profile.agency_panel');
  const { t, language } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const dir = useDirection();
  const router = useRouter();
  const supplied = agency !== undefined;
  // Kendi yüklediği kayıt hangi kullanıcı için üretildiğiyle birlikte durur:
  // profil ekranı id değiştirdiğinde eski vitrin yeniden kullanılmaz, böylece
  // efektte "temizleme" yazımına gerek kalmaz (gereksiz çift çizim yerine tek taze).
  const [own, setOwn] = useState<{ userId: string; value: AgencyPublicProfile | null } | null>(
    null
  );
  const leftToAgencyPage = useRef(false);

  useEffect(() => {
    if (!enabled || supplied || !userId) return;
    let alive = true;
    fetchAgencyPublicProfile(userId).then((value) => {
      if (alive) setOwn({ userId, value });
    });
    return () => {
      alive = false;
    };
  }, [enabled, supplied, userId]);

  // Başvuru/geri çekme ajans sayfasından yapılır. Profil ekranına dönüldüğünde
  // vitrin tek bir tur tazelenir; her odakta ağ çalışılmaz.
  useFocusEffect(
    useCallback(() => {
      if (!leftToAgencyPage.current) return;
      leftToAgencyPage.current = false;
      if (supplied) {
        onChanged?.();
        return;
      }
      clearAgencyProfileCache(userId);
      fetchAgencyPublicProfile(userId, { force: true }).then((value) => setOwn({ userId, value }));
    }, [onChanged, supplied, userId])
  );

  if (!enabled) return null;
  const data = supplied
    ? agency ?? null
    : own && own.userId === userId
      ? own.value
      : null;
  if (!data) return null;

  const country = getCountry(data.countryCode);
  const title = data.name?.trim() || (data.username ? `@${data.username}` : data.slug);
  // Sunucu aynı profil kimliğini (kimlik hesabı ya da sahip profili) ajansa
  // çözer; ajans sayfasını bu profilin id'siyle açmak önbelleği de paylaşır.
  const openId = userId || data.agencyUserId || data.ownerUserId;
  const canOpen = Boolean(openId);
  const verified = data.verificationStatus === 'verified';
  // Vitrinin rakamları: ekip büyüklüğü, son 30 günün hareketi ve hacim.
  // Hacim ajans tarafından gizlendiyse üçüncü kutu hiç kurulmaz.
  const figures: {
    icon: 'people-outline' | 'pulse-outline' | 'time-outline';
    value: string;
    label: string;
    tone?: 'coin';
  }[] = [
    {
      icon: 'people-outline',
      value: String(data.metrics.teamSize),
      label: t('discover.agencies.team'),
    },
    {
      icon: 'pulse-outline',
      value: String(data.metrics.recentCreators),
      label: t('discover.agencies.recent'),
    },
  ];
  if (data.volume) {
    figures.push({
      icon: 'time-outline',
      value: compact(data.volume.minutes30d),
      label: t('agencyJoin.minutes'),
    });
  }

  const status = data.viewer.hasPendingRequest
    ? { icon: 'hourglass-outline' as const, tone: 'accent' as const, text: t('agencyJoin.pending') }
    : data.viewer.isMember
      ? { icon: 'people-circle-outline' as const, tone: 'success' as const, text: t('agencyJoin.member') }
      : !data.applicationsOpen
        ? { icon: 'lock-closed-outline' as const, tone: 'muted' as const, text: t('agencyJoin.closed') }
        : null;
  // Renk paletten anlık okunur; tema değişince kart eski tonu taşımaz.
  const tone = status ? statusTone(status.tone) : null;

  const open = () => {
    if (!openId) return;
    // Dokunuşta ağ turunu başlat: ajans sayfası aynı modül önbelleğini okur,
    // taze kayıt varsa ekran ağ beklemeden çizilir.
    void fetchAgencyPublicProfile(openId);
    leftToAgencyPage.current = true;
    router.push({
      pathname: '/agencies/[username]',
      params: {
        username: data.username ?? data.slug ?? data.ownerUserId ?? openId,
        id: openId,
      },
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={open}
      disabled={!canOpen}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.94 } : null]}
    >
      {/* Kartın üst kenarındaki ince marka şeridi: ajans vitrini, profilin
          diğer satır kartlarından böyle ayrılır. Simetrik, yönle taşınmaz. */}
      <LinearGradient
        colors={visual.brandGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        pointerEvents="none"
        style={styles.cardRule}
      />

      <View style={styles.headRow}>
        <LinearGradient
          colors={visual.ringGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.logoRing}
        >
          {data.logoUrl ? (
            <Image
              source={{ uri: data.logoUrl }}
              style={styles.logo}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : (
            <View style={[styles.logo, styles.logoFallback]}>
              <Ionicons name="business-outline" size={18} color={colors.muted} />
            </View>
          )}
        </LinearGradient>

        <View style={styles.headBody}>
          <View style={styles.titleRow}>
            <View style={styles.kicker}>
              <Ionicons name="business-outline" size={10} color={colors.accent} />
              <AppText variant="small" color={colors.accent} style={styles.kickerText}>
                {t('discover.agencyBadge')}
              </AppText>
            </View>
            {verified ? <VerifiedBadge size={12} /> : null}
            {data.agencyLevel && data.agencyLevel !== 'bronze' ? (
              <LinearGradient
                colors={['#FFEBAF', '#E9B44C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.levelChip}
              >
                <Ionicons name="ribbon" size={10} color="#4A2C00" />
                <AppText variant="small" color="#4A2C00" style={styles.levelText}>
                  {t('agencyPage.level', { level: data.agencyLevel })}
                </AppText>
              </LinearGradient>
            ) : null}
          </View>
          <AppText variant="body" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          {country ? (
            <View style={styles.countryRow}>
              <AppText variant="small" style={styles.flag}>
                {flagEmoji(country.code)}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {countryName(country, language)}
              </AppText>
            </View>
          ) : null}
        </View>
        {canOpen ? (
          <Ionicons
            name={dir.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={17}
            color={colors.muted}
          />
        ) : null}
      </View>

      {data.publicBio ? (
        <AppText variant="small" color={colors.textSecondary} numberOfLines={2} style={styles.bio}>
          {data.publicBio}
        </AppText>
      ) : null}

      <View style={styles.figureRow}>
        {figures.map((figure) => (
          <View key={figure.label} style={styles.figure}>
            <View style={styles.figureIcon}>
              <Ionicons name={figure.icon} size={12} color={colors.accent} />
            </View>
            <AppText variant="caption" numberOfLines={1} style={styles.figureValue}>
              {figure.value}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {figure.label}
            </AppText>
          </View>
        ))}
      </View>

      {status && tone ? (
        <View style={[styles.statusRow, { backgroundColor: tone.bg }]}>
          <Ionicons name={status.icon} size={13} color={tone.ink} />
          <AppText variant="small" color={tone.ink} numberOfLines={1} style={{ fontWeight: '700' }}>
            {status.text}
          </AppText>
        </View>
      ) : null}

      {canOpen ? (
        <View style={styles.ctaRow}>
          <AppText variant="caption" color={colors.accent} style={styles.ctaText}>
            {t('agencyPage.open')}
          </AppText>
          <Ionicons
            name={dir.isRTL ? 'arrow-back' : 'arrow-forward'}
            size={13}
            color={colors.accent}
            style={dir.mirror()}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Durum satırının tonu: başvuru bekliyor / üyesin / başvurular kapalı. */
function statusTone(tone: 'accent' | 'success' | 'muted'): { ink: string; bg: string } {
  switch (tone) {
    case 'accent':
      return { ink: colors.accent, bg: colors.accentSoft };
    case 'success':
      return { ink: colors.success, bg: colors.successSoft };
    case 'muted':
      return { ink: colors.muted, bg: colors.surfaceStrong };
  }
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginTop: spacing.md,
      padding: spacing.lg,
      gap: spacing.sm,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    cardRule: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    logoRing: {
      width: 52,
      height: 52,
      borderRadius: radius.md + 2,
      padding: 3,
      backgroundColor: colors.surfaceStrong,
    },
    logo: { width: 46, height: 46, borderRadius: radius.sm, backgroundColor: colors.surfaceStrong },
    logoFallback: { alignItems: 'center', justifyContent: 'center' },
    headBody: { flex: 1, flexShrink: 1, gap: 2 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    kicker: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: radius.full,
      backgroundColor: colors.accentSoft,
    },
    kickerText: { fontSize: 10, lineHeight: 13, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
    title: { fontWeight: '800', letterSpacing: -0.2 },
    levelChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: radius.full,
    },
    levelText: { fontSize: 10, lineHeight: 13, fontWeight: '800' },
    countryRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    flag: { fontSize: 11, lineHeight: 14 },
    bio: { lineHeight: 19 },
    figureRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
    figure: {
      flexGrow: 1,
      flexBasis: '28%',
      alignItems: 'center',
      gap: 1,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
    },
    figureIcon: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      marginBottom: 2,
    },
    figureValue: { fontWeight: '800', letterSpacing: -0.2 },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      padding: spacing.sm,
      borderRadius: radius.md,
    },
    ctaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    ctaText: { fontWeight: '800', letterSpacing: 0.2 },
  })
);
