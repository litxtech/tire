import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { fetchAgencyMembersLive, type AgencyLiveMemberRow } from './command';
import { LiveDot, personName } from './commandBits';
import { numberLabel } from './format';
import { AGENCY, colors, radius, spacing } from './palette';
import { AppText, Avatar } from './shell';
import { useAgencyResource } from './hooks';
import { MemberLiveSheet, type MemberSheetTarget } from './MemberLiveSheet';

function targetOf(row: AgencyLiveMemberRow): MemberSheetTarget {
  return {
    userId: row.user_id,
    name: personName(row.first_name, row.last_name, row.username),
    avatarUrl: row.avatar_url,
    username: row.username,
    isOnline: row.is_online,
  };
}

/**
 * Ajans portalının üst şeridi: ekip üyeleri avatarları, isim-soyadları ve son
 * 30 günün görüşme dakikaları yatay kaydırılan kartlarda dizilir. Çevrimiçi
 * olanlar avatarındaki yeşil noktayla ayrılır; bir karta dokunmak
 * `MemberLiveSheet` ile o kişinin tüm canlı bilgisini yerinde açar.
 *
 * Veri `agency_members_live` RPC'sinden gelir; sunucu her satırda isim, dakika
 * ve çevrimiçi durumunu zaten hesaplayıp döndürür, istemci yeniden türetmez.
 */
export function TeamStrip({ agencyId }: { agencyId: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const membersOn = useFeature('agency.members');
  const loader = useCallback(
    () => (agencyId ? fetchAgencyMembersLive(agencyId) : Promise.resolve<AgencyLiveMemberRow[]>([])),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);
  const [selected, setSelected] = useState<MemberSheetTarget | null>(null);

  const rows = data ?? [];
  const onlineCount = rows.filter((row) => row.is_online).length;

  // Yükleme hatasında şerit ekranı meşgul etmesin: tek satırlık yeniden dene.
  if (error && !data) {
    return (
      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.command.membersTitle')}
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => void reload()} hitSlop={8}>
          <AppText variant="caption" color={colors.accent}>
            {t('common.retry')}
          </AppText>
        </Pressable>
      </View>
    );
  }

  if (!loading && data && rows.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm, marginHorizontal: -spacing.xl }}>
      <View
        style={{
          paddingHorizontal: spacing.xl,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
        }}
      >
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: radius.sm,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="people" size={16} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{t('agency.command.teamTitle')}</AppText>
          <AppText variant="small" color={colors.textSecondary}>
            {t('agency.command.membersSubtitle')}
          </AppText>
        </View>
        {onlineCount > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <LiveDot online size={8} />
            <AppText variant="small" color={colors.success}>
              {numberLabel(onlineCount, locale)}
            </AppText>
          </View>
        ) : null}
        {membersOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            agencyId
              ? router.push({
                  pathname: '/agency/members',
                  params: { agencyId },
                })
              : undefined
          }
          hitSlop={8}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <AppText variant="caption" color={colors.accent}>
            {t('agency.command.allMembers')}
          </AppText>
          <Ionicons name="chevron-forward" size={13} color={colors.accent} />
        </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.sm, paddingVertical: 2 }}
      >
        {loading && rows.length === 0
          ? [0, 1, 2, 3].map((slot) => (
              <View
                key={`skeleton-${slot}`}
                style={{
                  width: 92,
                  height: 132,
                  borderRadius: radius.lg,
                  backgroundColor: AGENCY.glass,
                  borderWidth: 1,
                  borderColor: AGENCY.hairline,
                }}
              />
            ))
          : rows.map((row) => {
              const name = personName(row.first_name, row.last_name, row.username);
              return (
                <Pressable
                  key={row.user_id}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  onPress={() => setSelected(targetOf(row))}
                  style={({ pressed }) => ({
                    width: 92,
                    alignItems: 'center',
                    gap: 6,
                    paddingVertical: spacing.md,
                    paddingHorizontal: spacing.xs,
                    borderRadius: radius.lg,
                    backgroundColor: AGENCY.glass,
                    borderWidth: 1,
                    borderColor: row.is_online ? 'rgba(43,224,138,0.34)' : AGENCY.hairline,
                    opacity: pressed ? 0.78 : 1,
                  })}
                >
                  <View>
                    <Avatar uri={row.avatar_url} name={name} userId={row.user_id} size={48} />
                    <View style={{ position: 'absolute', right: -2, bottom: -2 }}>
                      <LiveDot online={row.is_online} size={12} />
                    </View>
                  </View>
                  <AppText
                    variant="caption"
                    numberOfLines={2}
                    style={{ textAlign: 'center', fontWeight: '600', lineHeight: 16, minHeight: 32 }}
                  >
                    {name}
                  </AppText>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 3,
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      borderRadius: radius.full,
                      backgroundColor: colors.accentSoft,
                    }}
                  >
                    <Ionicons name="call-outline" size={10} color={AGENCY.ink.accent} />
                    <AppText
                      variant="small"
                      color={AGENCY.ink.accent}
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {t('agency.command.minutesShort', { count: numberLabel(row.minutes_30d, locale) })}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
      </ScrollView>

      <MemberLiveSheet agencyId={agencyId} target={selected} onClose={() => setSelected(null)} />
    </View>
  );
}
