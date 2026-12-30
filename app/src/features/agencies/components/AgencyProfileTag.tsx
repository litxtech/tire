import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { colors, radius } from '@/constants/theme';
import { useDirection } from '@/features/agency/dir';
import { AGENCY_ROLE_KEYS } from '@/features/agency/labels';
import type { AgencyRole } from '@/features/agency/types';
import type { AgencyPublicProfile } from '@/features/agencies/types';
import { useFeature } from '@/features/featureControls';
import { profileVisuals } from '@/features/profile/profileVisuals';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';

/**
 * Ajans sahibinin veya aktif üyesinin profilindeki modern ajans etiketi.
 *
 * Yalnız RPC bu profili bir ajansta aktif sahip (`isOwnerProfile`) ya da aktif
 * üye/temsilci (`isMemberProfile`) olarak çözdüğünde çizilir; dokunulduğunda
 * ajans vitrin sayfası (özet, ekip, istatistikler) açılır. Etiketin üst satırı
 * profilin ajans içindeki rolünü gösterir (Kurucu, Yönetici, ...). Ajans kimlik
 * hesabı olmayan (agency_user_id null) ajanslar da üyenin profil kimliğiyle
 * açılır; sunucu her iki profili de ajansa çözer.
 */
export function AgencyProfileTag({
  agency,
  profileUserId,
}: {
  agency: AgencyPublicProfile;
  profileUserId: string;
}) {
  const enabled = useFeature('profile.agency_panel');
  const { t } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const dir = useDirection();
  const router = useRouter();

  const related = agency.isOwnerProfile || agency.isMemberProfile;
  const title = agency.name?.trim() || agency.slug?.trim() || agency.username?.trim();
  if (!enabled || !related || !title) return null;
  const verified = agency.verificationStatus === 'verified';
  const roleKey = agency.memberRole
    ? AGENCY_ROLE_KEYS[agency.memberRole as AgencyRole] ?? null
    : null;
  const kicker = roleKey ? t(roleKey) : t('discover.agencyBadge');

  const open = () => {
    const target = agency.username ?? agency.slug ?? agency.ownerUserId ?? profileUserId;
    router.push({
      pathname: '/agencies/[username]',
      params: { username: target, id: profileUserId },
    });
  };

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${kicker}: ${title}`}
      accessibilityHint={t('agencyPage.open')}
      onPress={open}
      hitSlop={4}
      style={({ pressed }) => [
        styles.press,
        pressed ? { opacity: 0.9, transform: [{ scale: 0.98 }] } : null,
      ]}
    >
      <LinearGradient
        colors={visual.brandGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.frame}
      >
        <View style={[styles.inner, { backgroundColor: visual.brandSoft }]}>
          <LinearGradient
            colors={visual.brandGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoRing}
          >
            {agency.logoUrl ? (
              <Image
                source={{ uri: agency.logoUrl }}
                style={styles.logo}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={120}
              />
            ) : (
              <View style={[styles.logo, styles.logoFallback]}>
                <Ionicons name="business" size={12} color="#FFFFFF" />
              </View>
            )}
          </LinearGradient>

          <View style={styles.textCol}>
            <AppText variant="small" color={colors.accent} numberOfLines={1} style={styles.kicker}>
              {kicker}
            </AppText>
            <View style={styles.nameRow}>
              <AppText variant="caption" numberOfLines={1} style={styles.name}>
                {title}
              </AppText>
              {verified ? <VerifiedBadge size={12} /> : null}
            </View>
          </View>

          <Ionicons
            name={dir.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={14}
            color={colors.accent}
          />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: {
    alignSelf: 'center',
    maxWidth: '100%',
  },
  frame: {
    borderRadius: radius.full,
    padding: 1.2,
    shadowColor: '#FF1685',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 5,
    paddingRight: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  logoRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
  },
  logoFallback: {
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    maxWidth: 176,
  },
  kicker: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  name: {
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
});
