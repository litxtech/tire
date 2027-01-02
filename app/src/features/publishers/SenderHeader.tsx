import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { totalEarningsMinor, usdMinor } from './format';
import type { PublisherGroupMember } from './types';

interface SenderHeaderProps {
  name: string;
  /** Yönetici için canlı üye özeti; normal üyede undefined gelir. */
  stats?: PublisherGroupMember | null;
  showStats: boolean;
  onPress?: () => void;
}

/**
 * Grup balonunun üstündeki Telegram tarzı gönderen başlığı.
 *
 * Herkes için gönderenin adı ve unvanı görünür (oda sahibi/moderatör/misafir,
 * yayıncı veya onaylı üye); yöneticide ek olarak adın altında canlı özet
 * şeridi gelir: toplam kazanç, bugünkü kazanç (günlük ciro), bugünkü dakika,
 * itibar ve varsa süren çağrı ("Ayşe ile görüşüyor"). Değerler `usePublishers`
 * canlı aboneliğiyle anlık güncellenir. Başlığa dokununca kişi kartı açılır.
 */
export function SenderHeader({ name, stats, showStats, onPress }: SenderHeaderProps) {
  const { t } = useI18n();
  const today = stats ? usdMinor(stats.today_minor) : '';
  const total = stats ? usdMinor(totalEarningsMinor(stats)) : '';
  const activeCall = stats?.active_call ?? null;
  const showActiveCall = Boolean(activeCall && activeCall.status === 'accepted');
  const showRinging = Boolean(activeCall && activeCall.status === 'ringing');
  const hasRep = Boolean(stats && stats.reputation.ratings_count > 0);
  const online = Boolean(stats?.online);

  const role = stats?.role ?? null;
  const title =
    role === 'owner'
      ? t('rooms.roleOwner')
      : role === 'admin'
        ? t('rooms.roleAdmin')
        : role === 'guest'
          ? t('rooms.roleGuest')
          : stats?.is_publisher
            ? t('publishers.rolePublisher')
            : stats?.identity_verified
              ? t('publishers.roleVerified')
              : null;

  const content = (
    <View style={{ gap: 3 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <AppText
          variant="caption"
          color={colors.accent}
          style={{ fontWeight: '800', flexShrink: 1, fontSize: 12.5 }}
          numberOfLines={1}
        >
          {name}
        </AppText>
        {title ? (
          <View
            style={{
              paddingHorizontal: 6,
              paddingVertical: 1,
              borderRadius: radius.full,
              backgroundColor:
                role === 'owner' || role === 'admin'
                  ? colors.accent
                  : colors.accentSoft,
            }}
          >
            <AppText
              variant="small"
              color={
                role === 'owner' || role === 'admin' ? colors.onPrimary : colors.accent
              }
              style={{ fontWeight: '700', fontSize: 9.5, letterSpacing: 0.2 }}
              numberOfLines={1}
            >
              {title}
            </AppText>
          </View>
        ) : null}
        {stats?.is_publisher ? (
          <Ionicons name="megaphone" size={11} color={colors.accent} />
        ) : null}
        {stats?.identity_verified ? (
          <Ionicons name="checkmark-circle" size={12} color={colors.accent} />
        ) : null}
        {online ? (
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: colors.success,
            }}
          />
        ) : null}
      </View>

      {showStats && stats ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              paddingHorizontal: 6,
              paddingVertical: 1,
              borderRadius: radius.full,
              backgroundColor: colors.coinSoft,
            }}
          >
            <Ionicons name="wallet" size={10} color={colors.coin} />
            <AppText variant="small" color={colors.coin} style={{ fontWeight: '800' }}>
              {t('publishers.totalEarnings', { amount: total })}
            </AppText>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              paddingHorizontal: 6,
              paddingVertical: 1,
              borderRadius: radius.full,
              backgroundColor: colors.coinSoft,
            }}
          >
            <Ionicons name="trending-up" size={10} color={colors.coin} />
            <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
              {`${t('publishers.today')} ${today}`}
            </AppText>
          </View>
          {stats.today_minutes > 0 ? (
            <AppText variant="small" color={colors.textSecondary}>
              {t('publishers.minutes', { count: Math.round(stats.today_minutes) })}
            </AppText>
          ) : null}
          {hasRep ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Ionicons name="star" size={10} color={colors.warning} />
              <AppText variant="small" color={colors.warning}>
                {`%${Math.round((stats.reputation.score ?? 0) * 100)}`}
              </AppText>
            </View>
          ) : null}
          {showActiveCall && activeCall ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: radius.full,
                backgroundColor: colors.successSoft,
              }}
            >
              <Ionicons name="call" size={10} color={colors.success} />
              <AppText variant="small" color={colors.success} numberOfLines={1}>
                {t('publishers.activeCall', { name: activeCall.peer_name })}
              </AppText>
            </View>
          ) : null}
          {showRinging && activeCall ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: radius.full,
                backgroundColor: colors.warningSoft,
              }}
            >
              <Ionicons name="call-outline" size={10} color={colors.warning} />
              <AppText variant="small" color={colors.warning} numberOfLines={1}>
                {t('publishers.ringingCall', { name: activeCall.peer_name })}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('publishers.openProfile', { name })}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        maxWidth: '100%',
        marginBottom: spacing.xs,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      {content}
    </Pressable>
  );
}
