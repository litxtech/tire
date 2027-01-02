import { useCallback } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type Paged } from '@/features/admin/api';
import { AdminAlertsStrip } from '@/features/admin/AdminAlertsStrip';
import { AdminDirectory } from '@/features/admin/AdminDirectory';
import { AdminMapPreview } from '@/features/admin/AdminMapPreview';
import { InviterAvatarsStrip } from '@/features/admin/InviterAvatarsStrip';
import { CommandCenter } from '@/features/admin/command/CommandCenter';
import { useAdminQuery } from '@/features/admin/hooks';
import { adminRole } from '@/features/admin/labels';
import { AdminQuickPanel } from '@/features/admin/quick/AdminQuickPanel';
import { visibleAdminModules } from '@/features/admin/modules';
import { AdminPage } from '@/features/admin/ui';
import { ActiveVisitorsPill } from '@/features/admin/liveVisitors/ActiveVisitorsPill';
import { useFastcoinSellers, useFastcoinTotals } from '@/features/sellers/useFastcoinTeam';

/**
 * Yönetim merkezinin ana ekranı.
 *
 * En üstte AdminQuickPanel var: tek arama kutusu (kişi + sayfa + sekme) ve
 * onun hemen altında coin gönderme kartı. Altında canlı operasyon şeritleri
 * (Komuta Merkezi, davet edenler, yeni hareketler) ve en sonda tüm yönetim
 * ekranlarının gruplu dizini (`AdminDirectory`). Dizin, eskiden burada duran
 * büyük modül kartlarının yerini alır; ekran kataloğu `features/admin/modules.ts`
 * içinde yaşar, böylece arama ile dizin aynı listeyi okur.
 */

export default function AdminHomeScreen() {
  const { me, has } = useAdmin();

  const visibleModules = visibleAdminModules(has, me?.role);
  const role = adminRole(me?.role);
  const pendingTaskLoad = useCallback(
    () =>
      adminRpc<Paged<{ id: string }>>('admin_list_task_earn_submissions', {
        p_status: 'pending',
        p_limit: 1,
        p_offset: 0,
      }),
    []
  );
  const pendingTasks = useAdminQuery(pendingTaskLoad, has('tasks.view'));
  const pendingTaskCount = pendingTasks.data?.total ?? 0;

  // Fastcoin gelen kutusu rozeti: mesaj geldiğinde ana ekrandaki Fastcoin
  // düğmesi ve grubu, destek ekranındaki sekme sayacıyla aynı sayıyı gösterir.
  const seeFastcoin =
    has('sellers.view') ||
    has('sellers.reply') ||
    has('sellers.orders') ||
    has('sellers.manage');
  const fastcoinAccess = useFastcoinSellers(seeFastcoin);
  const fastcoinTotals = useFastcoinTotals(fastcoinAccess.sellers, seeFastcoin);

  return (
    <AdminPage>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <AdminMapPreview />

        <PageHeader
          title="Yönetim Merkezi"
          subtitle="Sigo platformunu tek ekrandan yönetin."
          right={<ActiveVisitorsPill />}
        />

        <AdminQuickPanel />

        <View
          style={{
            marginTop: spacing.lg,
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <Avatar uri={me?.avatar_url} name={me?.username} userId={me?.user_id} size={36} />
          <View style={{ flex: 1 }}>
            <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
              @{me?.username ?? '—'}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {me?.email ?? me?.display_name ?? me?.user_id}
            </AppText>
          </View>
          <Badge label={role.label} tone={role.tone} />
        </View>

        <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
          {has('users.view') ? <CommandCenter /> : null}
          {has('invite.view') ? <InviterAvatarsStrip /> : null}
          <AdminAlertsStrip />
        </View>

        <AdminDirectory
          modules={visibleModules}
          badges={{ 'task-earn': pendingTaskCount, 'fastcoin-inbox': fastcoinTotals.unread }}
        />

        {visibleModules.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.lg }}>
            Rolünüze atanmış bir yönetim ekranı yok.
          </AppText>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
