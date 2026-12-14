import { Ionicons } from '@expo/vector-icons';
import { useCallback, type ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type DashboardData } from '@/features/admin/api';
import { AdminAlertsStrip } from '@/features/admin/AdminAlertsStrip';
import { fmtMoney, fmtNumber, isoDaysAgo } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { adminRole } from '@/features/admin/labels';
import { AdminPage, StatGrid, StatTile } from '@/features/admin/ui';
import { useRouter } from 'expo-router';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface AdminModule {
  key: string;
  title: string;
  description: string;
  icon: IconName;
  href: string;
  permissions: string[];
}

const MODULES: readonly AdminModule[] = [
  {
    key: 'dashboard',
    title: 'Genel Bakış',
    description: 'Canlı kullanım ve finans özeti',
    icon: 'speedometer-outline',
    href: '/admin/dashboard',
    permissions: ['dashboard.view'],
  },
  {
    key: 'users',
    title: 'Kullanıcılar',
    description: 'Hesap arama, detay ve işlemler',
    icon: 'people-outline',
    href: '/admin/users',
    permissions: ['users.view'],
  },
  {
    key: 'agencies',
    title: 'Ajans Programı',
    description: 'Başvurular, komisyonlar ve ödemeler',
    icon: 'briefcase-outline',
    href: '/admin/agencies',
    permissions: ['agencies.view'],
  },
  {
    key: 'kyc',
    title: 'Kimlik Doğrulama',
    description: 'KYC kuyruğu, belgeler ve kararlar',
    icon: 'id-card-outline',
    href: '/admin/kyc',
    permissions: ['kyc.view'],
  },
  {
    key: 'finance',
    title: 'Finans ve Kazançlar',
    description: 'Satış, çekim ve komisyon',
    icon: 'trending-up-outline',
    href: '/admin/finance',
    permissions: ['finance.view'],
  },
  {
    key: 'coins',
    title: 'Coin ve Cüzdan',
    description: 'Paketler ve coin hareketleri',
    icon: 'cash-outline',
    href: '/admin/coins',
    permissions: ['coin_packages.view', 'finance.view'],
  },
  {
    key: 'levels',
    title: 'Seviyeler ve Çerçeveler',
    description: 'Eşikler, dağılım ve çerçeve mağazası',
    icon: 'diamond-outline',
    href: '/admin/levels',
    permissions: ['frames.view'],
  },
  {
    key: 'vip',
    title: 'VIP Yönetimi',
    description: 'Abonelikler, ürünler ve ayrıcalıklar',
    icon: 'sparkles-outline',
    href: '/admin/vip',
    permissions: ['vip.view', 'vip.manage'],
  },
  {
    key: 'calls',
    title: 'Canlı Görüşmeler',
    description: 'Görüşme, süre ve faturalama',
    icon: 'videocam-outline',
    href: '/admin/calls',
    permissions: ['calls.view'],
  },
  {
    key: 'feed',
    title: 'Keşfet ve Gönderiler',
    description: 'Gönderi moderasyonu ve limitler',
    icon: 'images-outline',
    href: '/admin/feed',
    permissions: ['feed.view'],
  },
  {
    key: 'star',
    title: 'SIGO STAR',
    description: 'Haftalık yarışma, ödül ve bütünlük',
    icon: 'star-outline',
    href: '/admin/star',
    permissions: ['star.view'],
  },
  {
    key: 'friends',
    title: 'Arkadaşlık Yönetimi',
    description: 'İstekler ve arkadaşlık kayıtları',
    icon: 'people-circle-outline',
    href: '/admin/friends',
    permissions: ['friends.view'],
  },
  {
    key: 'moderation',
    title: 'Moderasyon',
    description: 'Şikâyet kuyruğu ve içerik kararları',
    icon: 'shield-outline',
    href: '/admin/moderation',
    permissions: ['reports.view', 'feed.view'],
  },
  {
    key: 'tasks',
    title: 'Görevler ve Ödüller',
    description: 'Görev istatistikleri ve şüpheli ödüller',
    icon: 'ribbon-outline',
    href: '/admin/tasks',
    permissions: ['tasks.view'],
  },
  {
    key: 'invite',
    title: 'SIGO INVITE',
    description: 'Davet kampanyası, ödüller ve risk',
    icon: 'gift-outline',
    href: '/admin/invite',
    permissions: ['invite.view'],
  },
  {
    key: 'leaderboard',
    title: 'Haftalık Liderlik',
    description: 'Zenginler tablosu ve hafta arşivi',
    icon: 'trophy-outline',
    href: '/admin/leaderboard',
    permissions: ['wealth.view'],
  },
  {
    key: 'notifications',
    title: 'Bildirim Yönetimi',
    description: 'Push cihazları ve gönderim kuyruğu',
    icon: 'notifications-outline',
    href: '/admin/notifications',
    permissions: ['notifications.view'],
  },
  {
    key: 'reports',
    title: 'Raporlar',
    description: 'Dönemsel platform raporu',
    icon: 'stats-chart-outline',
    href: '/admin/reports',
    permissions: ['dashboard.view'],
  },
  {
    key: 'permissions',
    title: 'Admin Yetkileri',
    description: 'Yönetici rolleri ve izinler',
    icon: 'key-outline',
    href: '/admin/permissions',
    permissions: ['admins.manage'],
  },
  {
    key: 'audit',
    title: 'İşlem Geçmişi',
    description: 'Denetim kaydı ve finans işlemleri',
    icon: 'receipt-outline',
    href: '/admin/audit',
    permissions: ['audit.view'],
  },
  {
    key: 'settings',
    title: 'Sistem Ayarları',
    description: 'Platform, finans ve limitler',
    icon: 'settings-outline',
    href: '/admin/settings',
    permissions: ['settings.view'],
  },
];

function QuickStats() {
  const load = useCallback(
    () => adminRpc<DashboardData>('admin_dashboard', { p_from: isoDaysAgo(6), p_to: isoDaysAgo(0, true) }),
    []
  );
  const { data } = useAdminQuery(load);

  if (!data) return null;

  return (
    <View style={{ gap: spacing.sm }}>
      <StatGrid>
        <StatTile label="Toplam kullanıcı" value={fmtNumber(data.users.total)} hint={`${fmtNumber(data.users.online_now)} çevrimiçi`} />
        <StatTile
          label="Bugünkü satış"
          value={fmtMoney(data.coins.paid_sales_minor)}
          hint="Son 7 gün"
          tone="success"
        />
        <StatTile
          label="Bekleyen çekim"
          value={fmtNumber(data.queues.pending_withdrawals)}
          hint={fmtMoney(data.queues.pending_withdrawal_minor)}
          tone={data.queues.pending_withdrawals > 0 ? 'danger' : 'default'}
        />
        <StatTile
          label="Açık şikayet"
          value={fmtNumber(data.queues.open_reports)}
          hint={`${fmtNumber(data.queues.pending_kyc)} KYC bekliyor`}
          tone={data.queues.open_reports > 0 ? 'accent' : 'default'}
        />
      </StatGrid>
    </View>
  );
}

export default function AdminHomeScreen() {
  const { me, has } = useAdmin();
  const router = useRouter();

  const visibleModules = MODULES.filter((module) => module.permissions.some((permission) => has(permission)));
  const role = adminRole(me?.role);

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <PageHeader title="Yönetim Merkezi" subtitle="Sigo platformunu tek ekrandan yönetin." />

        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.lg,
            padding: spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <Avatar uri={me?.avatar_url} name={me?.username} userId={me?.user_id} size={44} />
          <View style={{ flex: 1 }}>
            <AppText variant="heading" numberOfLines={1}>
              @{me?.username ?? '—'}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {me?.email ?? me?.display_name ?? me?.user_id}
            </AppText>
          </View>
          <Badge label={role.label} tone={role.tone} />
        </View>

        {me?.mfa_required ? (
          <View style={{ marginTop: spacing.sm }}>
            <AppText variant="small" color={colors.warning}>
              Bu hesap için iki adımlı doğrulama zorunlu. Yönetim işlemleri MFA oturumu olmadan reddedilir.
            </AppText>
          </View>
        ) : null}

        <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <AdminAlertsStrip />
          {has('dashboard.view') ? <QuickStats /> : null}
        </View>

        <View style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
          <AppText variant="heading">Modüller</AppText>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {visibleModules.map((module) => (
            <Pressable
              key={module.key}
              accessibilityRole="button"
              onPress={() => router.push(module.href)}
              style={({ pressed }) => [
                {
                  flexGrow: 1,
                  flexBasis: '45%',
                  minHeight: 132,
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  padding: spacing.lg,
                  gap: spacing.sm,
                },
                pressed ? { opacity: 0.8 } : null,
              ]}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: radius.sm,
                  backgroundColor: colors.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={module.icon} size={20} color={colors.accent} />
              </View>
              <AppText variant="heading" numberOfLines={2}>
                {module.title}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {module.description}
              </AppText>
            </Pressable>
          ))}
        </View>

        {visibleModules.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.lg }}>
            Rolünüze atanmış bir yönetim modülü yok.
          </AppText>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
