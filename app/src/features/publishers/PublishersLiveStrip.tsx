import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { totalEarningsMinor, usdMinor } from './format';
import type { PublisherGroupMember } from './types';

/**
 * Sigo Yayıncılar başlığının altındaki Telegram tarzı sabitlenmiş özet şeridi:
 * grubun toplam kazancı, bugünkü toplam cirosu, o an çevrimiçi üye ve süren
 * görüşme sayısı. Başlık çizgisinin hemen altında tam genişlikte durur; dar
 * ekranda taşmak yerine yatay kaydırılır. Yalnızca yönetici canlı özeti
 * yüklendiyse çizilir; değerler canlı abonelikle anlık güncellenir.
 */
export function PublishersLiveStrip({
  members,
  onPressTotal,
}: {
  members: Record<string, PublisherGroupMember>;
  /** Toplam alanına dokununca kazanç dağılımı paneli açılır. */
  onPressTotal?: () => void;
}) {
  const { t } = useI18n();
  const list = Object.values(members);
  if (list.length === 0) return null;

  let todayMinor = 0;
  let totalMinor = 0;
  let online = 0;
  let calling = 0;
  for (const member of list) {
    todayMinor += member.today_minor ?? 0;
    totalMinor += totalEarningsMinor(member);
    if (member.online) online += 1;
    if (member.active_call) calling += 1;
  }

  const dot = (
    <View
      style={{
        width: 3,
        height: 3,
        borderRadius: 1.5,
        backgroundColor: colors.muted,
        opacity: 0.6,
      }}
    />
  );

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginHorizontal: spacing.md,
        marginTop: spacing.xs,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.accentSoft,
        }}
      >
        <Ionicons name="megaphone" size={12} color={colors.accent} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={{ alignItems: 'center', gap: 6 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('publishers.earnings.title')}
          hitSlop={6}
          onPress={onPressTotal}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Ionicons name="wallet" size={11} color={colors.coin} />
          <AppText variant="caption" color={colors.coin} style={{ fontWeight: '800', fontSize: 10.5 }}>
            {t('publishers.liveTotal', { amount: usdMinor(totalMinor) })}
          </AppText>
          <Ionicons name="chevron-down" size={10} color={colors.coin} />
        </Pressable>
        {dot}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            paddingHorizontal: 6,
            paddingVertical: 0,
            borderRadius: radius.full,
            backgroundColor: colors.coinSoft,
          }}
        >
          <Ionicons name="trending-up" size={10} color={colors.coin} />
          <AppText variant="small" color={colors.coin} style={{ fontWeight: '700', fontSize: 10 }}>
            {t('publishers.liveEarnings', { amount: usdMinor(todayMinor) })}
          </AppText>
        </View>
        {dot}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: online > 0 ? colors.success : colors.muted,
            }}
          />
          <AppText variant="caption" color={colors.textSecondary} style={{ fontSize: 10.5 }}>
            {t('publishers.liveOnline', { count: online })}
          </AppText>
        </View>
        {calling > 0 ? (
          <>
            {dot}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="call" size={10} color={colors.success} />
              <AppText variant="caption" color={colors.success} style={{ fontWeight: '600', fontSize: 10.5 }}>
                {t('publishers.liveCalls', { count: calling })}
              </AppText>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
