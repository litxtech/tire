import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { useAccountMode } from '@/features/identitySwitch/mode';
import type { AgencyMe } from './types';

/**
 * Profil akışındaki ajans başvurusu düğmesi.
 *
 * Yalnızca kişisel hesapta, ajansı/aktif başvurusu olmayan (ya da taslağı,
 * reddi, geri çekilmiş başvurusu olan) kullanıcıya görünür. Doğrudan başvuru
 * formunu açar; ajans sahibi, ekip üyesi veya incelemedeki başvuru sahibi bu
 * kartı görmez.
 */
export function AgencyApplyCard({ me }: { me: AgencyMe | null }) {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const agencyOn = useFeature('profile.agency');
  const { mode: accountMode, ready } = useAccountMode();

  if (!agencyOn || !ready || accountMode !== 'person' || !me) return null;

  const hasTeamLink =
    me.memberships.some((item) => item.member_status === 'active' || item.member_status === 'invited')
    || me.representative_roles.some((role) => role.status === 'active')
    || me.creator_memberships.some(
      (item) => item.creator_status === 'active'
        || item.creator_status === 'invited'
        || item.creator_status === 'pending_acceptance'
    );
  if (hasTeamLink) return null;

  const status = me.application?.application_status ?? null;
  if (status === 'approved' || status === 'submitted' || status === 'under_review') return null;

  const drafting = status === 'draft';
  const ink = dark ? '#8FB2FF' : '#2F5FD6';
  const iconBg = dark ? 'rgba(92,140,255,0.22)' : '#E7F0FF';
  const border = dark ? 'rgba(120,160,255,0.30)' : '#D6E3FF';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(drafting ? 'agency.hub.continueApplication' : 'agency.apply.cta')}
      onPress={() => router.push('/agency/apply')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: colors.surface,
        opacity: pressed ? 0.86 : 1,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: iconBg,
        }}
      >
        <Ionicons name="briefcase-outline" size={22} color={ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AppText style={{ fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
          {t(drafting ? 'agency.hub.continueApplication' : 'agency.apply.cta')}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
          {t('agency.hub.shortcutJoin')}
        </AppText>
      </View>
      <Ionicons
        name={isRTL ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={colors.muted}
      />
    </Pressable>
  );
}
