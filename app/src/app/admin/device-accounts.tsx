import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { loadDeviceSiblings } from '@/features/admin/command/api';
import type { DeviceSiblingAccount, DeviceSiblingGroup } from '@/features/admin/command/types';
import { fmtDate, fmtMoney, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';

/**
 * AYNI CİHAZDAKİ HESAPLAR
 *
 * "Sorunlu hesaplar" listesindeki "Bu cihaz imzasında N hesap açılmış" etiketi
 * yalnızca bir sayı veriyordu. Bu ekran o sayının arkasını gösterir: aynı kalıcı
 * cihaz imzasını (veya kurulum cihazını) paylaşan tüm hesaplar ve her birinin
 * ne yaptığı — arama sayısı/dakikası, harcadığı ve kazandığı coin, mesaj,
 * satın alma, ekran görüntüsü alma, hesap durumu.
 *
 * Cihaz ülkesi ile profilin bildirdiği ülke yan yana yazılır; ikisi farklıysa
 * hesap konumunu elle değiştirmiş demektir.
 */

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'warning' }) {
  return (
    <View
      style={{
        borderRadius: radius.sm,
        backgroundColor: colors.surface,
        paddingHorizontal: 8,
        paddingVertical: 5,
      }}
    >
      <AppText variant="small" color={tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.textSecondary}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
    </View>
  );
}

function SiblingRow({
  account,
  onOpen,
}: {
  account: DeviceSiblingAccount;
  onOpen: (userId: string) => void;
}) {
  const name = account.display_name ?? account.username ?? 'Adsız hesap';
  const deviceCountry = account.device_country ?? null;
  const profileCountry = account.profile_country ?? null;
  const mismatch = Boolean(deviceCountry && profileCountry && deviceCountry !== profileCountry);
  const minutes = Math.round((account.out_seconds ?? 0) / 60);
  const restricted =
    Boolean(account.banned_until) ||
    (account.account_status ? account.account_status !== 'active' : false);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(account.user_id)}
      style={({ pressed }) => [
        {
          borderRadius: radius.md,
          backgroundColor: colors.background,
          borderWidth: account.is_self ? 1 : 0,
          borderColor: colors.accent,
          padding: spacing.sm,
          gap: 4,
        },
        pressed ? { opacity: 0.78 } : null,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar uri={account.avatar_url} name={name} userId={account.user_id} size={36} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
            {name}
            {account.username ? `  @${account.username}` : ''}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={2}>
            {[
              mismatch
                ? `cihaz ${deviceCountry} · profil ${profileCountry}`
                : deviceCountry ?? profileCountry,
              account.city,
              account.registered_at ? `Kayıt ${fmtDate(account.registered_at)}` : null,
              account.device_last_seen_at ? `Son ${fmtRelative(account.device_last_seen_at)}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          {account.risk_score ? (
            <AppText variant="small" color={colors.danger} style={{ fontWeight: '800' }}>
              {account.risk_score}
            </AppText>
          ) : null}
          <Ionicons name="chevron-forward" size={14} color={colors.muted} />
        </View>
      </View>

      {account.is_self || account.is_official || account.is_admin || restricted || account.is_emulator ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
          {account.is_self ? <Badge label="Bu hesap" tone="accent" /> : null}
          {account.is_official ? <Badge label={`Resmi${account.official_kind ? ` · ${account.official_kind}` : ''}`} tone="success" /> : null}
          {account.is_admin ? <Badge label="Yönetici" tone="warning" /> : null}
          {account.is_emulator ? <Badge label="Sahte cihaz" tone="danger" /> : null}
          {restricted ? (
            <Badge
              label={account.account_status_label ?? 'Engelli'}
              tone="danger"
            />
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
        <Metric label="arama" value={`${fmtNumber(account.out_calls)} · ${fmtNumber(minutes)} dk`} />
        <Metric label="aramada harcadı" value={`${fmtNumber(account.out_coins)} coin`} tone={account.out_coins ? 'warning' : undefined} />
        <Metric label="gelen arama" value={fmtNumber(account.in_calls)} />
        <Metric label="kazandığı" value={`${fmtNumber(account.in_coins)} coin`} />
        <Metric label="mesaj" value={fmtNumber(account.messages)} />
        <Metric label="bakiye" value={`${fmtNumber(account.coins_balance)} coin`} />
        <Metric label="satın aldı" value={`${fmtNumber(account.coins_purchased)} coin`} tone={account.coins_purchased ? 'danger' : undefined} />
        <Metric label="toplam harcadı" value={`${fmtNumber(account.coins_spent)} coin`} />
        <Metric label="görev kazancı" value={`${fmtNumber(account.task_coins)} coin`} />
        <Metric label="çekilebilir" value={fmtMoney(account.earnings_usd_minor ?? 0)} />
        <Metric label="ekran görüntüsü" value={fmtNumber(account.screenshots)} tone={account.screenshots ? 'warning' : undefined} />
        <Metric label="gönderi" value={fmtNumber(account.posts)} />
      </View>
    </Pressable>
  );
}

function GroupCard({
  group,
  onOpen,
}: {
  group: DeviceSiblingGroup;
  onOpen: (userId: string) => void;
}) {
  const deviceLine = [
    group.device_model,
    group.os_name ? `${group.os_name} ${group.os_version ?? ''}`.trim() : null,
    group.hash_short ? `imza ${group.hash_short}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <SectionCard
      title={`${group.kind_label ?? 'Cihaz'} — ${fmtNumber(group.account_count)} hesap`}
      subtitle={[
        deviceLine,
        group.distinct_countries ? `${group.distinct_countries} farklı ülke bildirimi` : null,
        group.last_seen_at ? `Son kullanım ${fmtRelative(group.last_seen_at)}` : null,
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      <View style={{ gap: spacing.xs }}>
        {(group.accounts ?? []).map((account, index) => (
          <SiblingRow key={`${account.user_id}-${index}`} account={account} onOpen={onOpen} />
        ))}
      </View>
    </SectionCard>
  );
}

export default function AdminDeviceAccountsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ user?: string }>();
  const userId = (params.user ?? '').trim();

  const loader = useCallback(() => loadDeviceSiblings(userId), [userId]);
  const { data, loading, error, reload } = useAdminQuery<
    Awaited<ReturnType<typeof loadDeviceSiblings>>
  >(loader, Boolean(userId));

  const openPerson = useCallback(
    (id: string) => router.push(`/admin/person/${id}` as Href),
    [router]
  );

  if (!userId) {
    return (
      <AdminPage>
        <AdminHeader title="Aynı cihazdaki hesaplar" />
        <EmptyBlock
          title="Hesap seçilmedi"
          hint="Sorunlu hesaplar listesindeki bir hesap kartından açın."
        />
      </AdminPage>
    );
  }

  const groups = data?.groups ?? [];
  const summary = data?.summary;

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <AdminHeader
          title="Aynı cihazdaki hesaplar"
          subtitle={
            data
              ? `${data.account?.display_name ?? ''}${data.account?.username ? ` @${data.account.username}` : ''} · ${fmtNumber(summary?.total_accounts)} hesap`
              : 'Bu hesabın kullandığı cihazlarda açılmış diğer hesaplar.'
          }
        />

        {loading && !data ? <LoadingBlock /> : null}
        {error && !data ? <ErrorBlock message={error} onRetry={reload} /> : null}
        {data && groups.length === 0 ? (
          <EmptyBlock
            title="Cihaz kaydı yok"
            hint="Bu hesabın kalıcı cihaz imzası ya da kurulum cihazı kaydı bulunamadı. Eski sürüm kayıtlarında cihaz izi tutulmamış olabilir."
          />
        ) : null}

        {groups.length > 0 ? (
          <View style={{ gap: spacing.md }}>
            <StatGrid>
              <StatTile
                label="Kalıcı imza"
                value={fmtNumber(summary?.stable_groups)}
                hint={`${fmtNumber(groups.find((group) => group.kind === 'stable')?.account_count)} hesap`}
              />
              <StatTile
                label="Kurulum cihazı"
                value={fmtNumber(summary?.install_groups)}
                hint="uygulama yeniden kurulunca değişir"
              />
              <StatTile
                label="Toplam hesap"
                value={fmtNumber(summary?.total_accounts)}
                hint="bu cihazlarda görülen"
                tone="danger"
              />
            </StatGrid>

            <InfoBanner tone="info">
              Kalıcı cihaz imzası donanım bilgilerinden üretilir; aynı model ve ayarlardaki iki
              telefon aynı imzayı verebilir. Ülke farkı, cihazın değil profilin bildirdiği konumu
              gösterir.
            </InfoBanner>

            {groups.map((group, index) => (
              <GroupCard key={`${group.kind}-${group.hash}-${index}`} group={group} onOpen={openPerson} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
