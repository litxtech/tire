import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type DashboardData, type Paged } from '@/features/admin/api';
import { AdminAlertsStrip } from '@/features/admin/AdminAlertsStrip';
import { fmtMoney, fmtNumber, isoDaysAgo } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { adminRole } from '@/features/admin/labels';
import { rankAdminSearch, type AdminSearchSource } from '@/features/admin/search';
import { AdminPage, SearchField, StatGrid, StatTile } from '@/features/admin/ui';
import { useRouter, type Href } from 'expo-router';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface AdminModule {
  key: string;
  title: string;
  description: string;
  icon: IconName;
  href: string;
  permissions: string[];
  roles?: string[];
  keywords: string;
}

interface AdminSearchItem extends AdminSearchSource {
  icon: IconName;
  href: Href;
}

/** Mobil Finansal Kontrol Merkezi'nin `?section=` ile açılabilen sekmeleri. */
const FINANCE_SECTION_SUGGESTIONS: readonly {
  key: string;
  label: string;
  keywords: string;
}[] = [
  { key: 'overview', label: 'Genel Bakış', keywords: 'özet overview dashboard' },
  { key: 'live', label: 'Canlı İşlemler', keywords: 'canlı live akış' },
  { key: 'income', label: 'Gelir Analizi', keywords: 'gelir income analiz' },
  { key: 'users', label: 'Kullanıcı Finansları', keywords: 'kullanıcı users finans bakiye' },
  { key: 'calls', label: 'Görüşme İşlemleri', keywords: 'görüşme arama calls' },
  { key: 'purchases', label: 'Coin Satışları', keywords: 'coin satış purchases satın alma' },
  { key: 'spending', label: 'Coin Harcamaları', keywords: 'harcama spending gider' },
  { key: 'agencies', label: 'Ajans Gelirleri', keywords: 'ajans agencies gelir' },
  { key: 'payments', label: 'Ödeme ve İadeler', keywords: 'ödeme iade payments refunds mahsup' },
  { key: 'ledger', label: 'Finansal İşlem Defteri', keywords: 'defter ledger işlem' },
  { key: 'reports', label: 'PDF Raporları', keywords: 'pdf rapor reports export dışa aktar' },
  { key: 'audit', label: 'Denetim Kayıtları', keywords: 'denetim audit log' },
];

const MODULES: readonly AdminModule[] = [
  {
    key: 'today',
    title: 'Bugün',
    description: 'Bugün kim hangi paketi aldı? Canlı satın alım listesi',
    icon: 'today-outline',
    href: '/admin/finance-center?section=purchases&preset=today',
    permissions: ['finance.center.view'],
    keywords: 'today günlük bugünkü satış satın alma canlı liste',
  },
  {
    key: 'dashboard',
    title: 'Genel Bakış',
    description: 'Canlı kullanım ve finans özeti',
    icon: 'speedometer-outline',
    href: '/admin/dashboard',
    permissions: ['dashboard.view'],
    keywords: 'dashboard panel ana sayfa istatistik özet kpi rapor',
  },
  {
    key: 'purchases',
    title: 'Satın Alımlar',
    description: 'Ödeme yapan kullanıcılar, yeni coin satışları ve temiz PDF',
    icon: 'cart-outline',
    href: '/admin/finance-center?section=purchases',
    permissions: ['finance.center.view'],
    keywords: 'purchases satın alım satış ödeme payment coin paketi pdf fatura işlem',
  },
  {
    key: 'users',
    title: 'Kullanıcılar',
    description: 'Hesap arama, detay ve işlemler',
    icon: 'people-outline',
    href: '/admin/users',
    permissions: ['users.view'],
    keywords: 'users kullanıcı üye hesap profil arama kullanıcı detayı raporu coin raporu',
  },
  {
    key: 'user-mails',
    title: "Kullanıcı Mail'leri",
    description: 'E-posta ve telefon rehberi, tekli veya toplu mail gönderimi',
    icon: 'mail-outline',
    href: '/admin/user-mails',
    permissions: ['users.email.view'],
    keywords: 'kullanıcı mail mailler email e-posta telefon rehber toplu tekli gönder gönderim giriş sayısı son giriş',
  },
  {
    key: 'activity-leaders',
    title: 'Aktivite Liderleri',
    description: 'En çok mesaj atan, arama yapan ve paylaşan hesaplar',
    icon: 'stats-chart-outline',
    href: '/admin/activity-leaders',
    permissions: ['users.view'],
    keywords: 'aktivite liderleri sıralama en çok mesaj arama gönderi kısıtlama kota leaderboard',
  },
  {
    key: 'screenshot-attempts',
    title: 'Ekran Görüntüsü Denemeleri',
    description: 'Kim, ne zaman, kimin ekranını görüntülemeye çalıştı?',
    icon: 'camera-outline',
    href: '/admin/screenshot-attempts',
    permissions: ['users.view'],
    keywords: 'screenshot ekran görüntüsü capture ss deneme attempts',
  },
  {
    key: 'agencies',
    title: 'Ajans Programı',
    description: 'Başvurular, komisyonlar ve ödemeler',
    icon: 'briefcase-outline',
    href: '/admin/agencies',
    permissions: ['agencies.view'],
    keywords: 'ajans agencies başvuru komisyon plan ödeme payout partner',
  },
  {
    key: 'kyc',
    title: 'Kimlik Doğrulama',
    description: 'KYC kuyruğu, belgeler ve kararlar',
    icon: 'id-card-outline',
    href: '/admin/kyc',
    permissions: ['kyc.view'],
    keywords: 'kyc kimlik doğrulama identity belge verification onay',
  },
  {
    key: 'finance',
    title: 'Finans ve Kazançlar',
    description: 'Satış, çekim ve komisyon',
    icon: 'trending-up-outline',
    href: '/admin/finance',
    permissions: ['finance.view'],
    keywords: 'finans finance satış ödemeler coin hareketleri iade gelir komisyon',
  },
  {
    key: 'earnings',
    title: 'Yaratıcı Kazançları',
    description: 'Canlı çekilebilir bakiye ve $50 eşiği',
    icon: 'wallet-outline',
    href: '/admin/earnings',
    permissions: ['withdrawals.view'],
    keywords: 'kazanç kazançlar çekim çekimler earnings withdrawals bakiye yaratıcı para çekme',
  },
  {
    key: 'finance-center',
    title: 'Finansal Kontrol Merkezi',
    description: 'Merkezi finansal raporlama, PDF ve denetim',
    icon: 'pie-chart-outline',
    href: '/admin/finance-center',
    permissions: ['finance.center.view'],
    keywords: 'finansal kontrol merkezi finance center muhasebe gelir gider defter ledger rapor pdf',
  },
  {
    key: 'coins',
    title: 'Coin ve Cüzdan',
    description: 'Paketler ve coin hareketleri',
    icon: 'cash-outline',
    href: '/admin/coins',
    permissions: ['coin_packages.view', 'finance.view'],
    keywords: 'coin paketleri cüzdan coin hareketleri ledger promo kampanya',
  },
  {
    key: 'banners',
    title: 'Kampanya Bannerları',
    description: 'Keşfet başlığında dönen parıltılı reklam panoları',
    icon: 'megaphone-outline',
    href: '/admin/banners',
    permissions: ['campaigns.view', 'campaigns.manage'],
    keywords: 'banner bannerlar kampanya reklam pano promotion campaign discover keşfet',
  },
  {
    key: 'announcements',
    title: 'Duyuru Yönetimi',
    description: 'Ana ekran bannerı, duyuru merkezi, çeviriler ve metin içi butonlar',
    icon: 'megaphone-outline',
    href: '/admin/announcements',
    permissions: ['app_announcements.view', 'app_announcements.manage'],
    keywords:
      'duyuru duyurular announcements banner merkez çeviri bildirim push yayın arşiv hedef kitle buton chip onboarding',
  },
  {
    key: 'levels',
    title: 'Seviyeler ve Çerçeveler',
    description: 'Eşikler, dağılım ve çerçeve mağazası',
    icon: 'diamond-outline',
    href: '/admin/levels',
    permissions: ['frames.view'],
    keywords: 'seviye seviyeler çerçeve çerçeveler frames levels eşik katalog',
  },
  {
    key: 'vip',
    title: 'VIP Yönetimi',
    description: 'Abonelikler, ürünler ve ayrıcalıklar',
    icon: 'sparkles-outline',
    href: '/admin/vip',
    permissions: ['vip.view', 'vip.manage'],
    keywords: 'vip abonelik ürünler ayrıcalıklar premium üyelik',
  },
  {
    key: 'calls',
    title: 'Görüşme Kayıtları',
    description: 'Arama, süre ve faturalama kayıtları',
    icon: 'videocam-outline',
    href: '/admin/calls',
    permissions: ['calls.view'],
    keywords: 'calls görüşme görüşmeler arama çağrı call süre faturalama',
  },
  {
    key: 'live-calls',
    title: 'Görüntülü Görüşenler',
    description: 'Anlık görüntülü görüşmeleri izle ve denetle',
    icon: 'eye-outline',
    href: '/admin/live-calls',
    permissions: ['calls.view'],
    roles: ['super_admin', 'admin', 'moderator'],
    keywords: 'live calls canlı görüntülü izleme monitor yayın',
  },
  {
    key: 'feed',
    title: 'Keşfet ve Gönderiler',
    description: 'Gönderi moderasyonu ve limitler',
    icon: 'images-outline',
    href: '/admin/feed',
    permissions: ['feed.view'],
    keywords: 'feed keşfet gönderi gönderiler post akış moderasyon içerik',
  },
  {
    key: 'star',
    title: 'SIGO STAR',
    description: 'Haftalık yarışma, ödül ve bütünlük',
    icon: 'star-outline',
    href: '/admin/star',
    permissions: ['star.view'],
    keywords: 'star yıldız puanlama puan yarışma contests öne çıkanlar bütünlük rozet',
  },
  {
    key: 'friends',
    title: 'Arkadaşlık Yönetimi',
    description: 'İstekler ve arkadaşlık kayıtları',
    icon: 'people-circle-outline',
    href: '/admin/friends',
    permissions: ['friends.view'],
    keywords: 'friends arkadaşlık istekler arkadaş kayıtları',
  },
  {
    key: 'moderation',
    title: 'Moderasyon',
    description: 'Şikâyet kuyruğu ve içerik kararları',
    icon: 'shield-outline',
    href: '/admin/moderation',
    permissions: ['reports.view', 'feed.view'],
    keywords: 'moderasyon şikayet şikâyet bildirim reports içerik karar',
  },
  {
    key: 'private-photos',
    title: 'Özel Fotoğraflar',
    description: 'Özel Koleksiyon ilanlarını ve içeriğini denetle',
    icon: 'image-outline',
    href: '/admin/private-photos',
    permissions: ['reports.view'],
    keywords: 'özel fotoğraf private collection ilan koleksiyon denetim içerik orijinal',
  },
  {
    key: 'task-earn',
    title: 'Görev Onayları',
    description: 'Bekleyen görev kanıtlarını incele ve coin yükle',
    icon: 'checkmark-done-outline',
    href: '/admin/task-earn',
    permissions: ['tasks.view'],
    keywords: 'task earn görev kazan kanıt inceleme onay itiraz risk rapor',
  },
  {
    key: 'tasks',
    title: 'Görevler ve Ödüller',
    description: 'Görev istatistikleri ve şüpheli ödüller',
    icon: 'ribbon-outline',
    href: '/admin/tasks',
    permissions: ['tasks.view'],
    keywords: 'tasks görev görevler ödül reward şüpheli davet tamamlama',
  },
  {
    key: 'invite',
    title: 'SIGO INVITE',
    description: 'Davet kampanyası, ödüller ve risk',
    icon: 'gift-outline',
    href: '/admin/invite',
    permissions: ['invite.view'],
    keywords: 'invite davet referans referral kampanya ödül risk',
  },
  {
    key: 'leaderboard',
    title: 'Haftalık Liderlik',
    description: 'Zenginler tablosu ve hafta arşivi',
    icon: 'trophy-outline',
    href: '/admin/leaderboard',
    permissions: ['wealth.view'],
    keywords: 'wealth zenginler liderlik sıralama leaderboard haftalık top arşiv',
  },
  {
    key: 'wallet-coins',
    title: 'Güncel Cüzdan Coin',
    description: 'Anlık bakiye sıralaması; kullanıcı bazında coin kaynağı ve PDF raporu',
    icon: 'wallet-outline',
    href: '/admin/wallet-coins',
    permissions: ['users.view', 'finance.view'],
    keywords: 'cüzdan coin bakiye anlık sıralama güncel kaynak provenance pdf hareket ledger balance wallet',
  },
  {
    key: 'support-inbox',
    title: 'Destek',
    description: '@sigo sohbetleri ve destek talepleri tek gelen kutusunda; balon olarak yanıtla',
    icon: 'help-buoy-outline',
    href: '/admin/support',
    permissions: ['support.view', 'official_messages.view'],
    keywords: 'destek support sigo resmi hesap mesaj yazisma dm talep ticket inbox gelen kutusu cevaplama ceviri chat sohbet',
  },
  {
    key: 'official-broadcast',
    title: 'Sigo Toplu Mesaj',
    description: '@sigo hesabından tüm, filtreli veya seçili kullanıcılara gönderim',
    icon: 'megaphone-outline',
    href: '/admin/official/broadcast',
    permissions: ['official_messages.view'],
    keywords: 'sigo toplu mesaj broadcast kampanya kitlenine resmi hesap duyuru gönderim',
  },
  {
    key: 'notifications',
    title: 'Bildirim Yönetimi',
    description: 'Push cihazları ve gönderim kuyruğu',
    icon: 'notifications-outline',
    href: '/admin/notifications',
    permissions: ['notifications.view'],
    keywords: 'bildirim bildirimler notifications push cihaz gönderim kuyruğu',
  },
  {
    key: 'reports',
    title: 'Raporlar',
    description: 'Dönemsel platform raporu',
    icon: 'stats-chart-outline',
    href: '/admin/reports',
    permissions: ['dashboard.view'],
    keywords: 'rapor raporlar reports dönemsel platform istatistik',
  },
  {
    key: 'permissions',
    title: 'Admin Yetkileri',
    description: 'Yönetici rolleri ve izinler',
    icon: 'key-outline',
    href: '/admin/permissions',
    permissions: ['admins.manage'],
    keywords: 'admin yetkileri permissions yönetici roller izinler izin yetki',
  },
  {
    key: 'audit',
    title: 'İşlem Geçmişi',
    description: 'Denetim kaydı ve finans işlemleri',
    icon: 'receipt-outline',
    href: '/admin/audit',
    permissions: ['audit.view'],
    keywords: 'denetim denetim kayıtları audit log işlem geçmişi kayıt',
  },
  {
    key: 'features',
    title: 'Özellik Kontrolü',
    description: 'Uygulama özelliklerini canlı aç/kapat',
    icon: 'options-outline',
    href: '/admin/features',
    permissions: ['settings.view'],
    keywords: 'özellik özellikler features toggle feature flags aç kapat',
  },
  {
    key: 'settings',
    title: 'Sistem Ayarları',
    description: 'Platform, finans ve limitler',
    icon: 'settings-outline',
    href: '/admin/settings',
    permissions: ['settings.view'],
    keywords: 'ayarlar sistem ayarları settings platform finans limit fiyat',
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

function SearchResultRow({ item, onPress }: { item: AdminSearchItem; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          padding: spacing.md,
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
        <Ionicons name={item.icon} size={20} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="heading" numberOfLines={1}>
          {item.title}
        </AppText>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {item.description}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

export default function AdminHomeScreen() {
  const { me, has } = useAdmin();
  const router = useRouter();
  const [query, setQuery] = useState('');

  const visibleModules = MODULES.filter(
    (module) =>
      module.permissions.some((permission) => has(permission)) &&
      (!module.roles || module.roles.includes(me?.role ?? ''))
  );
  const canViewFinanceCenter = has('finance.center.view');
  const searchItems: AdminSearchItem[] = [
    ...visibleModules.map((module) => ({
      id: `page-${module.key}`,
      kind: 'page' as const,
      title: module.title,
      description: module.description,
      keywords: module.keywords,
      icon: module.icon,
      href: module.href as Href,
    })),
    ...(canViewFinanceCenter
      ? FINANCE_SECTION_SUGGESTIONS.map((section) => ({
          id: `tab-finance-center-${section.key}`,
          kind: 'tab' as const,
          title: section.label,
          description: 'Finansal Kontrol Merkezi',
          keywords: section.keywords,
          icon: 'pie-chart-outline' as IconName,
          href: `/admin/finance-center?section=${section.key}` as Href,
        }))
      : []),
  ];
  const trimmedQuery = query.trim();
  const searching = trimmedQuery.length > 0;
  const ranked = searching ? rankAdminSearch(searchItems, trimmedQuery) : [];
  const pageResults = ranked.filter((item) => item.kind === 'page');
  const tabResults = ranked.filter((item) => item.kind === 'tab');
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

  return (
    <AdminPage>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <PageHeader title="Yönetim Merkezi" subtitle="Sigo platformunu tek ekrandan yönetin." />

        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Sayfa veya sekme ara…"
        />

        {searching ? (
          <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
            {ranked.length === 0 ? (
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  padding: spacing.lg,
                  alignItems: 'center',
                  gap: spacing.xs,
                }}
              >
                <Ionicons name="search-outline" size={22} color={colors.muted} />
                <AppText variant="heading">Sonuç bulunamadı</AppText>
                <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  “{trimmedQuery}” ile eşleşen sayfa veya sekme yok.
                </AppText>
              </View>
            ) : (
              <>
                <AppText variant="small" color={colors.textSecondary}>
                  {ranked.length} sonuç · {pageResults.length} sayfa · {tabResults.length} sekme
                </AppText>
                {pageResults.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                      SAYFALAR
                    </AppText>
                    {pageResults.map((item) => (
                      <SearchResultRow
                        key={item.id}
                        item={item}
                        onPress={() => router.push(item.href)}
                      />
                    ))}
                  </View>
                ) : null}
                {tabResults.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                      SEKMELER
                    </AppText>
                    {tabResults.map((item) => (
                      <SearchResultRow
                        key={item.id}
                        item={item}
                        onPress={() => router.push(item.href)}
                      />
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : (
          <>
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
                      position: 'relative',
                    },
                    pressed ? { opacity: 0.8 } : null,
                  ]}
                >
                  {module.key === 'task-earn' && pendingTaskCount > 0 ? (
                    <View
                      style={{
                        position: 'absolute',
                        top: spacing.md,
                        end: spacing.md,
                        minWidth: 22,
                        height: 22,
                        paddingHorizontal: 6,
                        borderRadius: 11,
                        backgroundColor: colors.danger,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="small" color={colors.onPrimary} style={{ fontSize: 11, fontWeight: '700' }}>
                        {pendingTaskCount > 99 ? '99+' : pendingTaskCount}
                      </AppText>
                    </View>
                  ) : null}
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
          </>
        )}
      </ScrollView>
    </AdminPage>
  );
}
