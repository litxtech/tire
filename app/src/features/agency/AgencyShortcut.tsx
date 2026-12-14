import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { useAgencyMe } from './hooks';
import { AGENCY_ROLE_KEYS } from './labels';

/**
 * Profil ekranındaki ajans giriş noktası. Kullanıcının başvuru, ekip veya
 * üretici bağlamına göre başlık değişir; ayrıntılar /agency merkezinde.
 */
export function AgencyShortcut() {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const { me, loading } = useAgencyMe();

  if (loading && !me) return null;

  const activeMembership = me?.memberships.find((item) => item.member_status === 'active');
  const invitedMembership = me?.memberships.find((item) => item.member_status === 'invited');
  const activeCreator = me?.creator_memberships.find((item) => item.creator_status === 'active');
  const invitedCreator = me?.creator_memberships.find((item) => item.creator_status === 'invited');
  const pendingApplication =
    me?.application &&
    ['submitted', 'under_review'].includes(me.application.application_status);

  let subtitle = t('agency.hub.shortcutJoin');
  let badgeLabel: string | null = null;
  if (activeMembership) {
    subtitle = t('agency.hub.shortcutMember');
    badgeLabel = t(AGENCY_ROLE_KEYS[activeMembership.role]);
  } else if (invitedMembership) {
    subtitle = t('agency.hub.invitedTitle');
  } else if (activeCreator) {
    subtitle = t('agency.hub.shortcutCreator');
  } else if (invitedCreator) {
    subtitle = t('agency.hub.creatorInvitedTitle');
  } else if (pendingApplication) {
    subtitle = t('agency.hub.shortcutPending');
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/agency')}
      style={({ pressed }) => ({
        marginTop: spacing.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="shield-checkmark" size={19} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText style={{ fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
          {t('agency.title')}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
      {badgeLabel ? <Badge label={badgeLabel} tone="accent" /> : null}
      {me && me.unread_notifications > 0 ? (
        <Badge label={String(me.unread_notifications)} tone="danger" />
      ) : null}
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.muted} />
    </Pressable>
  );
}
