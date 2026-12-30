import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { ReactNode } from 'react';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { useAgencyMe } from './hooks';
import { AGENCY_ROLE_KEYS } from './labels';

/**
 * Profil ekranındaki tek ajans giriş noktası. Kullanıcının başvuru, ekip veya
 * üretici bağlamına göre başlık değişir; ayrıntılar /agency merkezinde.
 * `trailing` ile kimlik geçiş düğmesi gibi ikincil bir aksiyon aynı satırın
 * içine konur: profilde iki ayrı ajans kartı oluşmaz.
 */
export function AgencyShortcut({ trailing }: { trailing?: ReactNode } = {}) {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const { me, loading } = useAgencyMe();
  const agencyOn = useFeature('profile.agency');

  if (!agencyOn) return null;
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

  const arrowColor = dark ? 'rgba(255,255,255,0.66)' : '#6B5BD6';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/agency')}
      style={({ pressed }) => ({
        marginTop: spacing.md,
        opacity: pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <LinearGradient
        colors={dark ? ['#16121F', '#0E0C14'] : ['#FFFFFF', '#F7F5FF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 11,
          paddingVertical: 10,
          borderRadius: radius.lg - 2,
          borderWidth: 1,
          borderColor: dark ? 'rgba(124,92,255,0.3)' : '#E6E0FF',
          overflow: 'hidden',
          shadowColor: '#4F35E0',
          shadowOpacity: dark ? 0 : 0.1,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 2,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            end: -18,
            top: -24,
            width: 76,
            height: 76,
            borderRadius: 38,
            backgroundColor: dark ? 'rgba(124,92,255,0.08)' : 'rgba(124,92,255,0.07)',
          }}
        />
        <LinearGradient
          colors={['#7C5CFF', '#4F35E0']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="people" size={18} color="#FFFFFF" />
        </LinearGradient>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <AppText style={{ fontSize: 14, fontWeight: '800' }} numberOfLines={1}>
            {t('agency.title')}
          </AppText>
          <AppText
            variant="small"
            color={colors.textSecondary}
            numberOfLines={1}
            style={{ fontSize: 11.5, lineHeight: 15 }}
          >
            {subtitle}
          </AppText>
        </View>
        {badgeLabel ? <Badge label={badgeLabel} tone="accent" /> : null}
        {me && me.unread_notifications > 0 ? (
          <Badge label={String(me.unread_notifications)} tone="danger" />
        ) : null}
        {trailing}
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#F0ECFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={isRTL ? 'chevron-back' : 'chevron-forward'}
            size={14}
            color={arrowColor}
          />
        </View>
      </LinearGradient>
    </Pressable>
  );
}
