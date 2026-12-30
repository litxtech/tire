import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { loadCountryUsers } from '@/features/admin/command/api';
import type { CountryUsers } from '@/features/admin/command/types';
import { fmtCoins, fmtDate, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  SectionCard,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';

/**
 * ÜLKE EKRANI
 *
 * Komuta Merkezindeki ülke kartına dokununca açılır: o ülkede kaç hesap var,
 * bugün kaç kişi kayıt oldu, şu an kaç kişi aktif, ne kadarı geçici e-posta
 * kullanmış ve bu kişiler kimler. Kişiye dokununca tek kişi dosyası açılır.
 */

const PAGE = 60;

export default function AdminCountryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = (params.code ?? '').trim().toUpperCase();
  const [offset, setOffset] = useState(0);

  const loader = useCallback(() => loadCountryUsers(code, PAGE, offset), [code, offset]);
  const { data, loading, error, reload } = useAdminQuery<CountryUsers>(loader, Boolean(code));
  const [loadingMore, setLoadingMore] = useState(false);

  if (!code) {
    return (
      <AdminPage>
        <AdminHeader title="Ülke" />
        <EmptyBlock title="Ülke seçilmedi" hint="Komuta Merkezindeki ülke kartlarından birine dokunun." />
      </AdminPage>
    );
  }

  const country = data?.country ?? null;
  const rows = data?.rows ?? [];
  const title = country?.name ?? code;

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <AdminHeader
          title={title}
          subtitle={
            country
              ? `${fmtNumber(country.users)} hesap · ${fmtNumber(country.active)} şu an aktif`
              : `${fmtNumber(data?.total ?? 0)} hesap`
          }
        />

        {loading && !data ? <LoadingBlock /> : null}
        {error && !data ? <ErrorBlock message={error} onRetry={reload} /> : null}

        <StatGrid>
          <StatTile label="Toplam hesap" value={fmtNumber(country?.users ?? data?.total)} hint="Bu ülkede kayıtlı" />
          <StatTile label="Bugün kayıt" value={fmtNumber(country?.today)} tone="accent" hint="Son 24 saat" />
          <StatTile label="Şu an aktif" value={fmtNumber(country?.active)} tone="success" hint="Uygulamada görünen" />
          <StatTile
            label="Geçici e-posta"
            value={fmtNumber(country?.disposable)}
            tone={(country?.disposable ?? 0) > 0 ? 'danger' : 'default'}
            hint="Spam sinyali"
          />
        </StatGrid>

        <SectionCard title={`${title} kullanıcıları`} subtitle="Dokununca kişinin tüm dosyası açılır.">
          {rows.length === 0 && !loading ? (
            <AppText variant="small" color={colors.muted}>
              Bu ülkede gösterilecek hesap yok.
            </AppText>
          ) : (
            <View style={{ gap: 6 }}>
              {rows.map((row, index) => {
                const name = row.name ?? row.username ?? 'Adsız hesap';
                const risk = Number(row.risk ?? 0);
                return (
                  <Pressable
                    key={`${row.user_id}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    onPress={() => router.push(`/admin/person/${row.user_id}` as Href)}
                    style={({ pressed }) => [
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                        borderRadius: radius.md,
                        backgroundColor: colors.background,
                        padding: spacing.sm,
                      },
                      pressed ? { opacity: 0.75 } : null,
                    ]}
                  >
                    <Avatar uri={row.avatar} name={name} userId={row.user_id} size={40} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
                        {name}
                      </AppText>
                      <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                        {[
                          row.username ? `@${row.username}` : null,
                          row.label,
                          row.registered_at ? `Kayıt ${fmtDate(row.registered_at)}` : null,
                          row.sub,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      {row.coins ? (
                        <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                          {fmtCoins(row.coins)}
                        </AppText>
                      ) : null}
                      {row.earned_coins ? (
                        <AppText variant="small" color={colors.textSecondary}>
                          {`Kazanç ${fmtCoins(row.earned_coins)}`}
                        </AppText>
                      ) : null}
                      {risk > 0 ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Ionicons name="alert-circle" size={13} color={colors.danger} />
                          <AppText variant="small" color={colors.danger} style={{ fontWeight: '700' }}>
                            {risk}
                          </AppText>
                        </View>
                      ) : null}
                      {row.account_status && row.account_status !== 'active' ? (
                        <Badge label={row.status_label ?? row.account_status} tone="warning" />
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                );
              })}

              {(data?.total ?? 0) > rows.length ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={loadingMore}
                  onPress={() => {
                    setLoadingMore(true);
                    const next = offset + PAGE;
                    setOffset(next);
                    setLoadingMore(false);
                  }}
                  style={{
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceStrong,
                    paddingVertical: spacing.md,
                    alignItems: 'center',
                    marginTop: spacing.xs,
                  }}
                >
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
                    {`Daha fazla göster (${fmtNumber((data?.total ?? 0) - rows.length)} kaldı)`}
                  </AppText>
                </Pressable>
              ) : (
                <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingTop: spacing.xs }}>
                  {`${fmtNumber(rows.length)} / ${fmtNumber(data?.total ?? rows.length)} hesap listelendi`}
                </AppText>
              )}
            </View>
          )}
        </SectionCard>

        {rows.length > 0 ? (
          <AppText variant="small" color={colors.muted}>
            {`Son hareket ${fmtRelative(rows[0].ts)} · liste risk puanı yüksek olanlar önce olacak şekilde gelir.`}
          </AppText>
        ) : null}
      </ScrollView>
    </AdminPage>
  );
}
