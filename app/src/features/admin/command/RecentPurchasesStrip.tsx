import { useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtDateTime, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  CopyValue,
  InfoBanner,
  KeyValueList,
  SectionCard,
  Sheet,
} from '@/features/admin/ui';
import { fMin, fNum, fText } from '../financeCenter/common';
import { fullNameOf, loadPersonIdentity, peekPersonIdentity, type PersonIdentity } from './personIdentity';

/**
 * Yönetim Merkezi'nde canlı görüşme şeridinin altındaki "Yeni harcama
 * yapanlar" şeridi.
 *
 * Son 7 günün başarılı coin satın almalarını (finance.center.view) kullanıcı
 * başına en yeni işlemle özetler: avatar, alınan paket önizlemesi, tutar,
 * işletim sistemi ve zaman. Karta dokununca satın alma detayı (ne zaman, hangi
 * işletim sistemi/sağlayıcı, paket/coin/tutar/iade) açılır; pencere kişinin
 * avatarı ve adıyla başlar, kimlik/ödeme alanlarının yanında kopyala düğmesi
 * bulunur.
 */

const WINDOW_DAYS = 6;
const MAX_CARDS = 12;
const PULL_LIMIT = 60;

type PurchaseRow = Record<string, unknown>;

interface PurchaseListResponse {
  rows: PurchaseRow[];
  total_count: number;
}

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
};

const PROVIDER_LABELS: Record<string, string> = {
  apple_app_store: 'App Store',
  apple: 'App Store',
  google_play: 'Google Play',
  google: 'Google Play',
  stripe: 'Kart (Stripe)',
  paytr: 'PayTR',
  web: 'Web',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Ödendi',
  pending: 'Bekliyor',
  requires_action: 'Doğrulama bekliyor',
  failed: 'Başarısız',
  cancelled: 'İptal edildi',
  canceled: 'İptal edildi',
  refunded: 'İade edildi',
};

function platformLabel(value: unknown): string {
  const raw = fText(value).toLowerCase();
  if (raw === '—') return '—';
  return PLATFORM_LABELS[raw] ?? fText(value);
}

function providerLabel(value: unknown): string {
  const raw = fText(value).toLowerCase();
  if (raw === '—') return '—';
  return PROVIDER_LABELS[raw] ?? fText(value);
}

function statusLabel(value: unknown): string {
  const raw = fText(value).toLowerCase();
  return PAYMENT_STATUS_LABELS[raw] ?? fText(value);
}

/** İstanbul saatine göre YYYY-MM-DD (finans RPC'leri tarih aralığını gün bazında alır). */
function dateInIstanbul(offsetDays: number): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

function rowTime(row: PurchaseRow): number {
  const raw = row.paid_at ?? row.created_at;
  if (typeof raw !== 'string') return 0;
  const value = new Date(raw).getTime();
  return Number.isFinite(value) ? value : 0;
}

export function RecentPurchasesStrip() {
  const router = useRouter();
  const { has } = useAdmin();
  const canView = has('finance.center.view');
  const canViewUsers = has('users.view');
  const [detail, setDetail] = useState<PurchaseRow | null>(null);
  const [identity, setIdentity] = useState<PersonIdentity | null>(null);
  const detailUserId = String(detail?.user_id ?? '');
  // Geç kalan bir yanıt, sonradan açılan başka kişinin penceresine yazılmasın.
  const detailIdentity = identity && identity.user_id === detailUserId ? identity : null;

  // Şerit satırında ad soyad yok; pencere açılırken kişinin kimliği tek RPC ile
  // tamamlanır. Aynı kişi için ikinci açılış ağa çıkmaz, modül önbelleği yeter.
  const openDetail = useCallback(
    (row: PurchaseRow) => {
      const userId = String(row.user_id ?? '');
      const cached = peekPersonIdentity(userId);
      setDetail(row);
      setIdentity(cached);
      if (!userId || !canViewUsers || cached) return;
      void loadPersonIdentity(userId).then((value) => setIdentity(value));
    },
    [canViewUsers]
  );

  const load = useCallback(async (): Promise<PurchaseListResponse> => {
    const res = await adminRpc<PurchaseListResponse>('finance_coin_purchases', {
      p_from: dateInIstanbul(-WINDOW_DAYS),
      p_to: dateInIstanbul(0),
      p_timezone: 'Europe/Istanbul',
      p_hour_from: null,
      p_hour_to: null,
      p_filters: { status: 'paid' },
      p_limit: PULL_LIMIT,
      p_offset: 0,
    });
    const rows = (res.rows ?? [])
      .filter((row) => String(row.payment_status ?? '') === 'paid')
      .sort((a, b) => rowTime(b) - rowTime(a));
    return { rows, total_count: res.total_count ?? rows.length };
  }, []);
  const query = useAdminQuery(load, canView);

  const recent = useMemo(() => {
    const seen = new Set<string>();
    const list: PurchaseRow[] = [];
    for (const row of query.data?.rows ?? []) {
      const userId = String(row.user_id ?? '');
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      list.push(row);
      if (list.length >= MAX_CARDS) break;
    }
    return list;
  }, [query.data]);

  if (!canView) return null;

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingInline: 2,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 }}>
          <AppText variant="caption" style={{ fontWeight: '800', letterSpacing: 0.2 }} numberOfLines={1}>
            Yeni harcama yapanlar
          </AppText>
          {recent.length > 0 ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }}>
                {recent.length}
              </AppText>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tüm satın almaları aç"
          hitSlop={8}
          onPress={() => router.push('/admin/finance-center?section=purchases' as Href)}
        >
          <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
            Tümü
          </AppText>
        </Pressable>
      </View>

      {query.loading && !query.data ? (
        <View
          style={{
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            padding: spacing.md,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
          }}
        >
          <ActivityIndicator size="small" color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            Son satın almalar yükleniyor…
          </AppText>
        </View>
      ) : query.error && !query.data ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => query.reload()}
          style={{ borderRadius: radius.lg, backgroundColor: colors.dangerSoft, padding: spacing.md }}
        >
          <AppText variant="small" color={colors.danger}>
            Satın almalar alınamadı: {query.error} — dokununca tekrar denenir.
          </AppText>
        </Pressable>
      ) : recent.length === 0 ? (
        <View style={{ borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.md }}>
          <AppText variant="small" color={colors.muted}>
            Son 7 günde satın alma yok. Biri paket aldığında avatarı ve paket önizlemesi burada belirir.
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingInline: 2, paddingBottom: 2 }}
        >
          {recent.map((row) => {
            const currency = fText(row.currency ?? 'USD');
            const when = fmtRelative(String(row.paid_at ?? row.created_at ?? ''));
            return (
              <Pressable
                key={String(row.payment_id ?? `${row.user_id}-${row.created_at}`)}
                accessibilityRole="button"
                accessibilityLabel={`@${fText(row.username)} satın alımı: ${fText(row.package_name ?? row.package_code)}`}
                onPress={() => openDetail(row)}
                style={({ pressed }) => [
                  {
                    width: 158,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    padding: spacing.sm,
                    gap: 5,
                  },
                  pressed ? { opacity: 0.78 } : null,
                ]}
              >
                <View style={{ alignItems: 'center' }}>
                  <Avatar
                    uri={row.avatar_url ? String(row.avatar_url) : null}
                    name={String(row.username ?? '')}
                    userId={String(row.user_id ?? '')}
                    size={46}
                  />
                </View>
                <AppText variant="small" numberOfLines={1} style={{ textAlign: 'center', fontWeight: '700' }}>
                  @{fText(row.username)}
                </AppText>
                <View
                  style={{
                    borderRadius: radius.sm,
                    backgroundColor: colors.background,
                    paddingHorizontal: 6,
                    paddingVertical: 5,
                    minHeight: 42,
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="small" numberOfLines={2} style={{ textAlign: 'center', lineHeight: 14 }}>
                    {fText(row.package_name ?? row.package_code)}
                  </AppText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <AppText variant="small" color={colors.accent} style={{ fontWeight: '800' }} numberOfLines={1}>
                    {fMin(row.amount_minor, currency)}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    · {fNum(row.total_coins)} coin
                  </AppText>
                </View>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ textAlign: 'center' }}>
                  {platformLabel(row.platform)} · {when || '—'}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Sheet
        visible={detail !== null}
        title="Satın alma detayı"
        subtitle={
          detail
            ? (() => {
                const name = fullNameOf(detailIdentity);
                const handle = `@${fText(detail.username)}`;
                return name ? `${name} · ${handle}` : handle;
              })()
            : undefined
        }
        lead={
          detail ? (
            <Avatar
              uri={detailIdentity?.avatar_url ?? (detail.avatar_url ? String(detail.avatar_url) : null)}
              name={fullNameOf(detailIdentity) || String(detail.username ?? '')}
              userId={String(detail.user_id ?? '')}
              size={44}
            />
          ) : null
        }
        onClose={() => setDetail(null)}
      >
        {detail
          ? (() => {
              const currency = fText(detail.currency ?? 'USD');
              const refunds = Number(detail.refunds_minor ?? 0);
              const status = String(detail.payment_status ?? '');
              const paidAt = fText(detail.paid_at ?? detail.created_at);
              const createdAt = fText(detail.created_at);
              const userId = String(detail.user_id ?? '');
              const handle = fText(detail.username);
              return (
                <>
                  {status !== 'paid' ? (
                    <InfoBanner tone="warning">
                      Bu işlemin durumu: {statusLabel(status)}. Yalnızca ödenmiş işlemler harcama sayılır.
                    </InfoBanner>
                  ) : null}
                  <SectionCard title="Kullanıcı">
                    <KeyValueList
                      rows={[
                        {
                          label: 'Kullanıcı',
                          value: (
                            <CopyValue
                              value={`@${handle}`}
                              copy={handle === '—' ? '' : handle}
                              label="Kullanıcı adı"
                            />
                          ),
                        },
                        {
                          label: 'Kimlik',
                          value: <CopyValue value={fText(detail.public_id)} label="Kimlik numarası" />,
                        },
                        { label: 'Ülke', value: fText(detail.country_code) },
                        { label: 'Kullanıcı ID', value: <CopyValue value={userId} label="Kullanıcı ID" /> },
                      ]}
                    />
                  </SectionCard>
                  <SectionCard title="Paket ve ödeme">
                    <KeyValueList
                      rows={[
                        {
                          label: 'Paket',
                          value: `${fText(detail.package_name ?? detail.package_code)} (${fText(
                            detail.package_code
                          )})`,
                        },
                        {
                          label: 'Coin',
                          value: `${fNum(detail.base_coins)} temel + ${fNum(
                            detail.bonus_coins
                          )} bonus = ${fNum(detail.total_coins)}`,
                        },
                        { label: 'Yüklenen coin', value: fNum(detail.coin_credited_coins) },
                        { label: 'Tutar', value: fMin(detail.amount_minor, currency) },
                        { label: 'Durum', value: statusLabel(status) },
                        {
                          label: 'İade',
                          value:
                            refunds > 0 || status === 'refunded'
                              ? `${fMin(refunds, currency)} · ${fText(detail.refund_status)}`
                              : 'Yok',
                        },
                      ]}
                    />
                  </SectionCard>
                  <SectionCard title="Zaman ve kaynak">
                    <KeyValueList
                      rows={[
                        { label: 'Satın alma zamanı', value: fmtDateTime(paidAt) },
                        { label: 'İşlem oluşturma', value: fmtDateTime(createdAt) },
                        { label: 'İşletim sistemi', value: platformLabel(detail.platform) },
                        { label: 'Sağlayıcı', value: providerLabel(detail.provider) },
                        { label: 'Ödeme ID', value: <CopyValue value={fText(detail.payment_id)} label="Ödeme ID" /> },
                        {
                          label: 'Sağlayıcı işlem kimliği',
                          value: (
                            <CopyValue
                              value={fText(detail.provider_payment_id)}
                              label="Sağlayıcı işlem kimliği"
                            />
                          ),
                        },
                      ]}
                    />
                  </SectionCard>
                  {userId ? (
                    <ActionPill
                      label="Kişi dosyasını aç"
                      icon="person-outline"
                      tone="accent"
                      onPress={() => {
                        setDetail(null);
                        router.push(`/admin/person/${userId}?focus=money` as Href);
                      }}
                    />
                  ) : null}
                </>
              );
            })()
          : null}
      </Sheet>
    </View>
  );
}
