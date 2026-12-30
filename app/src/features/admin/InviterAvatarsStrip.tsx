import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  inviterName,
  type InviterAvatarItem,
  type InviterAvatarsReport,
} from '@/features/admin/userInvitesShared';

/**
 * Yönetim Merkezi'ndeki "Davet edenler" avatar şeridi.
 *
 * Davet kodu paylaşıp davetli getiren kullanıcıların avatarını, davetli
 * sayısını ve kaçının hâlâ aktif olduğunu gösterir. Avatara dokununca
 * Kullanıcı Davetleri ekranı o davet edene odaklanmış açılır: kaç davetli
 * getirdiği ve davetlilerin ne yaptığı tek dokunuşla görünür.
 *
 * Veri hafif `admin_inviter_avatars` RPC'sinden gelir; ekran her öne
 * geldiğinde ve açıkken 60 saniyede bir tazelenir (anlık takip).
 */

const MAX_AVATARS = 20;
const REFRESH_MS = 60_000;

function inviterHref(item: InviterAvatarItem): Href {
  return `/admin/user-invites?inviter=${encodeURIComponent(item.inviter_id)}` as Href;
}

export function InviterAvatarsStrip() {
  const router = useRouter();
  const { has } = useAdmin();
  const canView = has('invite.view');

  const load = useCallback(
    () => adminRpc<InviterAvatarsReport>('admin_inviter_avatars', { p_limit: MAX_AVATARS }),
    [],
  );
  const query = useAdminQuery(load, canView);
  const { reload } = query;

  // Ekran ilk açılışta zaten yükler; sonraki odaklanmalarda ve açıkken
  // 60 saniyede bir tazelenir.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
      } else {
        reload();
      }
      const timer = setInterval(() => reload(), REFRESH_MS);
      return () => clearInterval(timer);
    }, [reload]),
  );

  if (!canView) return null;

  const inviters = query.data?.inviters ?? [];
  const totalInviters = query.data?.total_inviters ?? inviters.length;

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 }}>
          <AppText variant="caption" style={{ fontWeight: '800', letterSpacing: 0.2 }} numberOfLines={1}>
            Davet edenler
          </AppText>
          {totalInviters > 0 ? (
            <View style={styles.headerBadge}>
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
                {fmtNumber(totalInviters)}
              </AppText>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tüm davetleri aç"
          hitSlop={8}
          onPress={() => router.push('/admin/user-invites' as Href)}
        >
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
            Tümü
          </AppText>
        </Pressable>
      </View>

      {query.loading && !query.data ? (
        <View style={styles.stateBox}>
          <ActivityIndicator size="small" color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            Davet edenler yükleniyor…
          </AppText>
        </View>
      ) : query.error && !query.data ? (
        <Pressable accessibilityRole="button" onPress={() => query.reload()} style={styles.errorBox}>
          <AppText variant="small" color={colors.danger}>
            Davet edenler alınamadı: {query.error} — dokununca tekrar denenir.
          </AppText>
        </Pressable>
      ) : inviters.length === 0 ? (
        <View style={styles.stateBox}>
          <AppText variant="small" color={colors.muted}>
            Henüz davet koduyla gelen kullanıcı yok. Biri davet kodu paylaşıp davetli getirdiğinde avatarı burada belirir.
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.railContent}
        >
          {inviters.map((item) => {
            const name = inviterName(item);
            const handle = item.username ? `@${item.username}` : null;
            return (
              <Pressable
                key={item.inviter_id}
                accessibilityRole="button"
                accessibilityLabel={`${handle ?? name}: ${fmtNumber(item.invited)} davetli, ${fmtNumber(item.active)} aktif. Davetlilerini gör.`}
                onPress={() => router.push(inviterHref(item))}
                style={({ pressed }) => [styles.card, pressed ? { opacity: 0.78 } : null]}
              >
                <View style={styles.avatarWrap}>
                  <Avatar uri={item.avatar_url} name={name} userId={item.inviter_id} size={54} />
                  <View style={styles.countBadge}>
                    <AppText variant="small" color={colors.onPrimary} style={{ fontSize: 11, fontWeight: '800' }}>
                      {fmtNumber(item.invited)}
                    </AppText>
                  </View>
                </View>
                <AppText variant="small" numberOfLines={1} style={styles.name}>
                  {name}
                </AppText>
                {handle && name !== handle ? (
                  <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.handle}>
                    {handle}
                  </AppText>
                ) : null}
                <View style={styles.metaBox}>
                  <AppText
                    variant="small"
                    color={colors.accent}
                    numberOfLines={1}
                    style={{ fontWeight: '800', textAlign: 'center' }}
                  >
                    {fmtNumber(item.invited)} davetli
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ textAlign: 'center' }}>
                    {item.active > 0 ? `${fmtNumber(item.active)} aktif` : 'Aktif yok'}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingInline: 2,
    gap: spacing.sm,
  },
  headerBadge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateBox: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorBox: {
    borderRadius: radius.lg,
    backgroundColor: colors.dangerSoft,
    padding: spacing.md,
  },
  railContent: {
    gap: spacing.sm,
    paddingInline: 2,
    paddingBottom: 2,
  },
  card: {
    width: 108,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: 3,
    alignItems: 'center',
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 3,
  },
  countBadge: {
    position: 'absolute',
    right: -6,
    bottom: -4,
    minWidth: 24,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontWeight: '700',
    textAlign: 'center',
  },
  handle: {
    textAlign: 'center',
  },
  metaBox: {
    alignSelf: 'stretch',
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 1,
  },
});
