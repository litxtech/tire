import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { dismissRiskCase, loadPersonView, reviewProblemAccount } from '@/features/admin/command/api';
import { PersonActions } from '@/features/admin/command/PersonActions';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import type { PersonView } from '@/features/admin/command/types';
import { fmtCoins, fmtDate, fmtDateTime, fmtDuration, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';
import { auditActionLabel } from '@/features/admin/auditLabels';
import { useImpersonationStart } from '@/features/impersonation/useImpersonationStart';

/**
 * TEK KİŞİ EKRANI
 *
 * "Bu kişi kim, kime ne harcamış, ne paylaşmış, neden şikâyet edilmiş, hangi
 * cihazdan gelmiş" sorularının cevabı tek sayfada, üstten alta önem sırasıyla.
 * Etiketlerin tamamını sunucu Türkçe üretir (`admin_person_view`); ekranda ham
 * kod, hash veya enum adı yazmaz.
 */

/** Sunucu 100'erlik minor birim verirse bölerek, düz sayı verirse olduğu gibi yazar. */
function usdText(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${Number(value).toFixed(2)} $`;
}

function Chip({ text }: { text: string }) {
  return (
    <View style={{ borderRadius: radius.full, backgroundColor: colors.surfaceStrong, paddingHorizontal: 10, paddingVertical: 5 }}>
      <AppText variant="small">{text}</AppText>
    </View>
  );
}

/** Avatar + iki satır + sağda değer; dokununca o kişinin dosyasına gider. */
function PersonRow({
  avatar,
  name,
  sub,
  right,
  danger,
  onPress,
}: {
  avatar?: string | null;
  name: string;
  sub?: string | null;
  right?: string | null;
  danger?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={name}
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
      <Avatar uri={avatar} name={name} size={38} />
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>
          {name}
        </AppText>
        {sub ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
            {sub}
          </AppText>
        ) : null}
      </View>
      {right ? (
        <AppText variant="caption" color={danger ? colors.danger : colors.text} style={{ fontWeight: '700' }}>
          {right}
        </AppText>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : null}
    </Pressable>
  );
}

/** Alıntı kutusu: şikâyet içeriği, destek mesajı, açıklama. */
function Quote({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'danger' }) {
  return (
    <View
      style={{
        borderRadius: radius.md,
        backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.background,
        borderLeftWidth: 3,
        borderLeftColor: tone === 'danger' ? colors.danger : colors.borderStrong,
        padding: spacing.sm,
      }}
    >
      <AppText variant="small">{text}</AppText>
    </View>
  );
}

/** Küçük karar butonları; yıkıcı değil, yalnızca izleme/temizleme. */
function DecisionPill({
  label,
  tone,
  disabled,
  onPress,
}: {
  label: string;
  tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  disabled?: boolean;
  onPress: () => void;
}) {
  const background =
    tone === 'success'
      ? colors.successSoft
      : tone === 'warning'
        ? colors.warningSoft
        : tone === 'danger'
          ? colors.dangerSoft
          : tone === 'accent'
            ? colors.accentSoft
            : colors.surfaceStrong;
  const text =
    tone === 'success'
      ? colors.success
      : tone === 'warning'
        ? colors.warning
        : tone === 'danger'
          ? colors.danger
          : tone === 'accent'
            ? colors.accent
            : colors.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { borderRadius: radius.full, backgroundColor: background, paddingHorizontal: 12, paddingVertical: 8 },
        pressed || disabled ? { opacity: 0.6 } : null,
      ]}
    >
      <AppText variant="small" color={text} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function MediaGrid({
  items,
  onOpen,
}: {
  items: Array<{ url: string | null; full?: string | null; tag?: string | null }>;
  onOpen: (uri: string) => void;
}) {
  const usable = items.filter((item) => item.url);
  if (usable.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {usable.map((item, index) => (
        <Pressable
          key={`${item.url}-${index}`}
          accessibilityRole="button"
          accessibilityLabel="Görseli büyüt"
          onPress={() => onOpen(item.full ?? (item.url as string))}
          style={{ width: '31%', aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceStrong }}
        >
          <Image source={{ uri: item.url ?? undefined }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={120} />
          {item.tag ? (
            <View
              style={{
                position: 'absolute',
                bottom: 4,
                insetInlineStart: 4,
                borderRadius: radius.full,
                backgroundColor: 'rgba(0,0,0,0.55)',
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}
            >
              <AppText variant="small" color="#FFFFFF">
                {item.tag}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Odak parametresine göre bölüm sırası; eşleşme yoksa doğal akış korunur. */
const SECTION_ORDER = ['risk', 'tickets', 'reports', 'money', 'partners', 'calls', 'content', 'devices', 'screenshots'];

function rankOf(key: string, focus: string | null): number {
  const wanted =
    focus === 'ticket' ? 'tickets' : focus === 'report' ? 'reports' : focus === 'money' ? 'money' : focus === 'archive' ? 'content' : null;
  if (wanted && key === wanted) return -1;
  const index = SECTION_ORDER.indexOf(key);
  return index === -1 ? SECTION_ORDER.length : index;
}

export default function AdminPersonScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; focus?: string; ticket?: string; report?: string }>();
  const userId = (params.id ?? '').trim();
  const focus = params.focus ?? null;
  const { has, me } = useAdmin();
  const { confirmAndEnter: confirmImpersonation } = useImpersonationStart();
  const loader = useCallback(() => loadPersonView(userId), [userId]);
  const { data: person, loading, error, reload } = useAdminQuery<PersonView>(loader, Boolean(userId));
  const [fullImage, setFullImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const openPerson = useCallback(
    (target?: string | null) => {
      if (target && target !== userId) router.push(`/admin/person/${target}` as Href);
    },
    [router, userId]
  );

  const decide = useCallback(
    async (action: 'clear' | 'watch') => {
      setBusy(true);
      setNotice(null);
      try {
        await reviewProblemAccount(
          userId,
          action,
          action === 'clear' ? 'Yönetici dosyayı inceledi, sorun görmedi' : 'Yönetici dosyayı izlemeye aldı'
        );
        setNotice(action === 'clear' ? 'Kayıt temizlandı, sorunlu listelerinden çıkarıldı.' : 'İzlemeye alındı; otomatik işlem yapılmaz.');
        reload();
      } catch {
        setNotice('Karar kaydedilemedi, tekrar deneyin.');
      } finally {
        setBusy(false);
      }
    },
    [userId, reload]
  );

  const sections = useMemo<Array<{ key: string; node: ReactNode }>>(() => {
    if (!person) return [];
    const list: Array<{ key: string; node: ReactNode }> = [];

    // 1 — Neden izleniyor? -----------------------------------------------------
    const risk = person.risk;
    if (risk && ((risk.cases?.length ?? 0) > 0 || (risk.reasons?.length ?? 0) > 0 || (risk.score ?? 0) > 0)) {
      list.push({
        key: 'risk',
        node: (
          <SectionCard title="Neden izleniyor?">
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: (risk.score ?? 0) >= 60 ? colors.dangerSoft : colors.warningSoft,
                  }}
                >
                  <AppText variant="heading" color={(risk.score ?? 0) >= 60 ? colors.danger : colors.warning}>
                    {risk.score ?? 0}
                  </AppText>
                </View>
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                  Risk puanı 0–100 arasıdır ve tek başına yasak sebebi değildir. 60 ve üzeri hesaplar elle incelenir.
                </AppText>
              </View>

              {(risk.reasons ?? []).length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(risk.reasons ?? []).map((reason) => (
                    <Chip key={reason} text={reason} />
                  ))}
                </View>
              ) : null}

              {(risk.cases ?? []).map((row) => (
                <View key={row.case_id} style={{ borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.md, gap: 6 }}>
                  <AppText variant="caption" style={{ fontWeight: '700' }}>
                    {row.title ?? 'Şüpheli küme'}
                  </AppText>
                  {row.advice ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      {row.advice}
                    </AppText>
                  ) : null}
                  <AppText variant="small" color={colors.muted}>
                    {[
                      row.accounts ? `Kümede ${row.accounts} hesap` : null,
                      row.last_seen_at ? `Son hareket ${fmtRelative(row.last_seen_at)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <DecisionPill label="Sorun değil" tone="success" disabled={busy} onPress={() => void decide('clear')} />
                    <DecisionPill label="İzlemeye al" tone="warning" disabled={busy} onPress={() => void decide('watch')} />
                    <DecisionPill
                      label="Kümeyi kapat"
                      tone="neutral"
                      disabled={busy}
                      onPress={() => void dismissRiskCase(row.case_id, 'Yönetici dosyayı tek tek inceledi').then(reload)}
                    />
                  </View>
                </View>
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 2 — Destek talepleri ------------------------------------------------------
    if ((person.tickets ?? []).length > 0) {
      list.push({
        key: 'tickets',
        node: (
          <SectionCard title="Destek talepleri" subtitle="Ne istiyor? Dokununca konuşmaya geçersiniz.">
            <View style={{ gap: spacing.sm }}>
              {person.tickets.map((row) => (
                <Pressable
                  key={row.ticket_id}
                  accessibilityRole="button"
                  onPress={() => router.push(`/destek/ticket?ticket=${row.ticket_id}` as Href)}
                  style={({ pressed }) => [
                    { borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.md, gap: 6 },
                    pressed ? { opacity: 0.75 } : null,
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                    <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={2}>
                      {row.subject ?? row.category ?? 'Destek talebi'}
                    </AppText>
                    <Badge
                      label={row.status_label ?? (row.status === 'open' ? 'Yanıt bekliyor' : 'Kapalı')}
                      tone={row.status === 'open' ? 'warning' : 'success'}
                    />
                  </View>
                  {row.first_message ? <Quote text={row.first_message} /> : null}
                  <AppText variant="small" color={colors.muted}>
                    {`${fmtRelative(row.created_at)} açıldı · son mesaj ${fmtRelative(row.last_message ?? row.created_at)}`}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 3 — Hakkındaki şikâyetler --------------------------------------------------
    if ((person.reports_about ?? []).length > 0) {
      list.push({
        key: 'reports',
        node: (
          <SectionCard title="Hakkında şikâyetler" subtitle="Şikâyet edene dokunun, onun dosyasını açın.">
            <View style={{ gap: spacing.sm }}>
              {person.reports_about.map((row) => (
                <View key={row.report_id} style={{ borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.md, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                    <AppText variant="caption" color={colors.danger} style={{ fontWeight: '700' }}>
                      {row.reason ?? 'Şikâyet'}
                    </AppText>
                    <Badge
                      label={row.status === 'open' ? 'Bekliyor' : row.status === 'resolved' ? 'Sonuçlandı' : 'Kapatıldı'}
                      tone={row.status === 'open' ? 'danger' : 'neutral'}
                    />
                  </View>
                  {row.details ? (
                    <Quote text={row.details} tone="danger" />
                  ) : (
                    <AppText variant="small" color={colors.muted}>
                      Şikâyet eden açıklama bırakmamış.
                    </AppText>
                  )}
                  <PersonRow
                    name={row.reporter ?? 'Bilinmeyen hesap'}
                    sub={`Şikâyeti açan · ${fmtRelative(row.created_at)}`}
                    onPress={row.reporter_id ? () => openPerson(row.reporter_id) : undefined}
                  />
                </View>
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 4 — Para ------------------------------------------------------------------
    const money = person.money;
    if (money) {
      const wallet = money.wallet;
      const earnings = money.earnings;
      list.push({
        key: 'money',
        node: (
          <SectionCard title="Cüzdan ve kazanç" subtitle="Sunucudaki güncel bakiyeler.">
            <StatGrid>
              <StatTile
                label="Cüzdanda"
                value={fmtCoins(wallet?.total)}
                hint={`Satın alma ${fmtNumber(wallet?.purchased)} · bonus ${fmtNumber(wallet?.bonus)}`}
              />
              <StatTile label="Şimdiye dek harcadı" value={fmtCoins(wallet?.lifetime_spent)} />
              <StatTile
                label="Çekilebilir"
                value={usdText(earnings?.available_usd)}
                hint={`Bekleyen ${usdText(earnings?.pending_usd)}`}
                tone="accent"
              />
              <StatTile
                label="Toplam kazanç"
                value={fmtCoins(earnings?.lifetime_coins)}
                hint={`Çekilen ${usdText(earnings?.withdrawn_usd)}`}
              />
            </StatGrid>

            {(money.spend_by_kind ?? []).length > 0 ? (
              <View style={{ gap: 4, marginTop: spacing.sm }}>
                <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                  Neye harcadı?
                </AppText>
                {(money.spend_by_kind ?? []).map((row, index) => (
                  <View key={`${row.type}-${index}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
                    <AppText variant="small" color={colors.textSecondary}>
                      {`${row.type ?? 'Diğer'} · ${row.deals ?? 0} işlem`}
                    </AppText>
                    <AppText variant="small" style={{ fontWeight: '700' }}>
                      {`${fmtCoins(row.coins)}${row.usd ? ` · ${usdText(row.usd)}` : ''}`}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : null}

            {(money.purchases ?? []).length > 0 ? (
              <View style={{ gap: 4, marginTop: spacing.sm }}>
                <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                  Satın aldığı coin paketleri
                </AppText>
                {(money.purchases ?? []).slice(0, 8).map((row, index) => (
                  <View key={`${row.ts}-${index}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                      {`${fmtDate(row.ts)} · ${row.status === 'paid' ? 'Ödendi' : (row.status ?? '—')}`}
                    </AppText>
                    <AppText variant="small" style={{ fontWeight: '700' }}>
                      {`${fmtCoins(row.coins)} / ${usdText(row.amount_usd ?? row.usd)}`}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : null}

            {(money.moves ?? []).length > 0 ? (
              <View style={{ gap: 4, marginTop: spacing.sm }}>
                <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                  Son coin hareketleri
                </AppText>
                {(money.moves ?? []).slice(0, 12).map((row, index) => (
                  <View key={`${row.ts}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Ionicons
                      name={Number(row.delta) >= 0 ? 'arrow-down-circle' : 'arrow-up-circle'}
                      size={16}
                      color={Number(row.delta) >= 0 ? colors.success : colors.danger}
                    />
                    <AppText variant="small" style={{ flex: 1 }} numberOfLines={1}>
                      {row.type ?? 'Hareket'}
                    </AppText>
                    <AppText variant="small" color={colors.muted}>
                      {fmtRelative(row.ts)}
                    </AppText>
                    <AppText
                      variant="small"
                      style={{ fontWeight: '700' }}
                      color={Number(row.delta) >= 0 ? colors.success : colors.danger}
                    >
                      {`${Number(row.delta) > 0 ? '+' : ''}${fmtNumber(row.delta)}`}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : null}
          </SectionCard>
        ),
      });
    }

    // 5 — Görüşme yaptığı kişiler --------------------------------------------------
    if ((person.partners ?? []).length > 0) {
      list.push({
        key: 'partners',
        node: (
          <SectionCard title="Görüşme yaptığı kişiler" subtitle={`${person.partners.length} kişi · en çok harcama yapan önce`}>
            <View style={{ gap: 6 }}>
              {person.partners.slice(0, 40).map((row, index) => (
                <PersonRow
                  key={`${row.user_id}-${index}`}
                  avatar={row.avatar}
                  name={row.name ?? row.username ?? 'Adsız hesap'}
                  sub={[
                    `${row.calls ?? 0} görüşme · ${row.minutes ?? 0} dk${row.messages ? ` · ${row.messages} mesaj` : ''}`,
                    row.gifts_sent || row.gifts_received ? `Hediye ${row.gifts_sent ?? 0} gönderdi, ${row.gifts_received ?? 0} aldı` : null,
                    row.last_call_at ? `Son görüşme ${fmtRelative(row.last_call_at)}` : null,
                    row.friends ? 'Arkadaş' : null,
                    row.deleted ? 'Karşı taraf hesabı silmiş' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  right={row.spent_coins ? fmtCoins(row.spent_coins) : null}
                  onPress={() => openPerson(row.user_id)}
                />
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 6 — Görüşme kayıtları ---------------------------------------------------------
    if ((person.calls ?? []).length > 0) {
      list.push({
        key: 'calls',
        node: (
          <SectionCard title="Görüşme kayıtları" subtitle="Kimle, ne zaman, ne kadar ödendi.">
            <View style={{ gap: 6 }}>
              {(person.calls ?? []).slice(0, 40).map((row, index) => {
                const statusText =
                  row.status === 'ended'
                    ? null
                    : row.status === 'cancelled'
                      ? 'Cevapsız'
                      : row.status === 'rejected'
                        ? 'Reddedildi'
                        : row.status === 'missed'
                          ? 'Kaçırıldı'
                          : null;
                return (
                  <PersonRow
                    key={`${row.ts}-${index}`}
                    name={row.with ?? 'Adsız hesap'}
                    sub={[
                      row.direction === 'incoming' ? 'Aradı' : row.direction === 'outgoing' ? 'Aradı (bu hesap başlattı)' : null,
                      fmtDateTime(row.ts),
                      fmtDuration(row.seconds),
                      statusText,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    right={row.charged_coins ? fmtCoins(row.charged_coins) : null}
                    onPress={row.with_id ? () => openPerson(row.with_id) : undefined}
                  />
                );
              })}
            </View>
          </SectionCard>
        ),
      });
    }

    // 7 — Paylaşımları ---------------------------------------------------------------
    const content = person.content;
    const media = content?.media ?? [];
    const archived = content?.archived ?? [];
    const captions = content?.captions ?? [];
    const counts = content?.counts;
    if (media.length > 0 || archived.length > 0 || captions.length > 0) {
      list.push({
        key: 'content',
        node: (
          <SectionCard
            title="Paylaştığı görseller"
            subtitle={person.deleted ? 'Hesap silinmeden önce arşivlenen kareler.' : 'Gönderi, hikâye ve profil kartlarından son kareler.'}
          >
            <View style={{ gap: spacing.sm }}>
              {(counts?.posts ?? counts?.stories ?? 0) > 0 || (counts?.removed_posts ?? 0) > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {counts?.posts ? <Chip text={`${counts.posts} gönderi`} /> : null}
                  {counts?.stories ? <Chip text={`${counts.stories} hikâye`} /> : null}
                  {counts?.private_photos ? <Chip text={`${counts.private_photos} özel fotoğraf`} /> : null}
                  {counts?.photos_sold ? <Chip text={`${counts.photos_sold} satılan fotoğraf`} /> : null}
                  {counts?.removed_posts ? <Chip text={`${counts.removed_posts} kaldırılan`} /> : null}
                </View>
              ) : null}

              {media.length > 0 ? (
                <MediaGrid
                  items={media.map((row) => ({ url: row.thumb ?? row.url, full: row.url, tag: row.kind ?? null }))}
                  onOpen={setFullImage}
                />
              ) : null}

              {archived.length > 0 ? (
                <MediaGrid
                  items={archived.map((row) => ({ url: row.data_url, full: row.data_url, tag: row.origin ?? null }))}
                  onOpen={setFullImage}
                />
              ) : null}

              {captions.length > 0 ? (
                <View style={{ gap: 4 }}>
                  <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                    Yazdıkları
                  </AppText>
                  {captions.slice(0, 8).map((row, index) =>
                    row.text ? <Quote key={`${row.ts}-${index}`} text={row.text} /> : null
                  )}
                </View>
              ) : null}
            </View>
          </SectionCard>
        ),
      });
    }

    // 8 — Kimlik ---------------------------------------------------------------------
    list.push({
      key: 'identity',
      node: (
        <SectionCard title="Kimlik bilgileri" subtitle={person.deleted ? 'Silinmiş hesap: arşiv kaydından okunur.' : undefined}>
          {(person.identity ?? []).length > 0 ? (
            <KeyValueList rows={(person.identity ?? []).map((row) => ({ label: row.label, value: row.value || '—' }))} />
          ) : (
            <AppText variant="small" color={colors.muted}>
              Kayıtlı kimlik bilgisi yok.
            </AppText>
          )}
        </SectionCard>
      ),
    });

    // 9 — Cihazlar ---------------------------------------------------------------------
    const stable = person.stable_devices ?? [];
    const legacy = person.devices ?? [];
    if (stable.length > 0 || legacy.length > 0) {
      list.push({
        key: 'devices',
        node: (
          <SectionCard
            title="Girdiği cihazlar"
            subtitle="Aynı kalıcı imzada çok hesap görünürse çiftlik şüphesi yükselir."
          >
            <View style={{ gap: spacing.sm }}>
              {stable.map((row, index) => (
                <View key={`${row.label}-${index}`} style={{ borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.md, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                    <Ionicons
                      name={row.is_emulator ? 'laptop-outline' : 'phone-portrait-outline'}
                      size={15}
                      color={row.is_emulator ? colors.danger : colors.textSecondary}
                    />
                    <AppText variant="caption" style={{ fontWeight: '700' }}>
                      {row.label ?? 'Bilinmeyen cihaz'}
                    </AppText>
                  </View>
                  <AppText variant="small" color={colors.textSecondary}>
                    {[
                      (row.accounts ?? 0) > 1 ? `Bu imzada ${row.accounts} hesap açılmış` : 'Bu imzada tek hesap',
                      row.signup_city ? `Kayıt yeri: ${row.signup_city}` : null,
                      row.signup_ip ? `Kayıt adresi: ${String(row.signup_ip).replace(/\/(32|128)$/, '')}` : null,
                      row.last_seen_at ? `Son görülme ${fmtRelative(row.last_seen_at)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                  {(row.account_names ?? []).length > 1 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {(row.account_names ?? []).map((account, subIndex) => (
                        <Pressable
                          key={`${account.user_id}-${subIndex}`}
                          accessibilityRole="button"
                          onPress={() => openPerson(account.user_id)}
                          style={{ borderRadius: radius.full, backgroundColor: colors.surfaceStrong, paddingHorizontal: 10, paddingVertical: 5 }}
                        >
                          <AppText variant="small">{account.name ?? 'Adsız'}</AppText>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}

              {legacy.map((row, index) => {
                const others = (row.other_usernames ?? []).map((other) => other.name ?? other.username).filter(Boolean);
                return (
                  <View key={`${row.device_hash}-${index}`} style={{ borderTopWidth: 0.5, borderTopColor: colors.border, paddingTop: spacing.sm, gap: 2 }}>
                    <AppText variant="small" color={colors.textSecondary}>
                      {`${row.label ?? 'Cihaz kaydı'} · ${(row.accounts ?? 0) > 1 ? `${row.accounts} hesap` : 'tek hesap'}${row.last_seen_at ? ` · son ${fmtRelative(row.last_seen_at)}` : ''}`}
                    </AppText>
                    {others.length > 0 ? (
                      <AppText variant="small" color={colors.muted}>
                        {`Aynı cihazda görünen diğer hesaplar: ${others.join(', ')}`}
                      </AppText>
                    ) : null}
                  </View>
                );
              })}
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/admin/device-accounts?user=${person.user_id}` as Href)}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderRadius: radius.full,
                    backgroundColor: colors.accentSoft,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons name="people-outline" size={15} color={colors.accent} />
                <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                  Bu cihazlardaki tüm hesapların aktivitesi
                </AppText>
              </Pressable>
            </View>
          </SectionCard>
        ),
      });
    }

    // 10 — Ekran görüntüsü denemeleri ----------------------------------------------------
    if ((person.screenshots ?? []).length > 0) {
      list.push({
        key: 'screenshots',
        node: (
          <SectionCard title="Ekran görüntüsü denemeleri" subtitle="Kimin ekranını kaydetmeye çalışmış?">
            <View style={{ gap: 6 }}>
              {(person.screenshots ?? []).slice(0, 20).map((row, index) => (
                <PersonRow
                  key={`${row.ts}-${index}`}
                  name={row.target ?? (row.live_call ? 'Görüntülü görüşme ekranı' : 'Kendi ekranı')}
                  sub={`${row.where ?? 'uygulama'} · ${fmtDateTime(row.ts)}`}
                  danger
                  onPress={row.target_id ? () => openPerson(row.target_id) : undefined}
                />
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 11 — Onun şikâyetleri ---------------------------------------------------------------
    if ((person.reports_made ?? []).length > 0) {
      list.push({
        key: 'reports_made',
        node: (
          <SectionCard title="Onun şikâyetleri" subtitle="Kimleri raporlamış?">
            <View style={{ gap: 6 }}>
              {(person.reports_made ?? []).map((row) => (
                <PersonRow
                  key={row.report_id}
                  name={row.target ?? 'Bilinmeyen hesap'}
                  sub={`${row.reason ?? 'Şikâyet'} · ${fmtRelative(row.created_at)}`}
                  onPress={row.target_id ? () => openPerson(row.target_id) : undefined}
                />
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 12 — Ajans ---------------------------------------------------------------------------
    if ((person.agency ?? []).length > 0) {
      list.push({
        key: 'agency',
        node: (
          <SectionCard title="Ajans bağlantısı">
            <View style={{ gap: 6 }}>
              {(person.agency ?? []).map((row, index) => (
                <PersonRow
                  key={`${row.agency_id}-${index}`}
                  name={row.name ?? 'Ajans'}
                  sub={[
                    row.role === 'owner' ? 'Kurucu' : row.role === 'manager' ? 'Yönetici' : 'Üye',
                    row.status === 'active' ? 'Aktif' : row.status,
                    row.since ? `${fmtDate(row.since)}'ten beri` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    // 13 — Yönetici işlemleri -----------------------------------------------------------------
    if ((person.actions ?? []).length > 0) {
      list.push({
        key: 'actions',
        node: (
          <SectionCard title="Bu hesaba yapılan yönetici işlemleri">
            <View style={{ gap: 6 }}>
              {(person.actions ?? []).slice(0, 20).map((row, index) => (
                <View key={`${row.ts}-${index}`} style={{ borderRadius: radius.md, backgroundColor: colors.background, padding: spacing.sm, gap: 2 }}>
                  <AppText variant="small" style={{ fontWeight: '700' }}>
                    {auditActionLabel(row.what)}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    {[row.admin ?? 'Yönetici', fmtDateTime(row.ts), row.reason].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
              ))}
            </View>
          </SectionCard>
        ),
      });
    }

    return list;
  }, [person, router, openPerson, busy, decide, reload]);

  if (!userId) {
    return (
      <AdminPage>
        <AdminHeader title="Kişi dosyası" />
        <EmptyBlock title="Kişi seçilmedi" hint="Komuta Merkezinden bir avatara dokunun." />
      </AdminPage>
    );
  }

  if (loading && !person) {
    return (
      <AdminPage>
        <AdminHeader title="Kişi dosyası" subtitle="Yükleniyor…" />
        <LoadingBlock />
      </AdminPage>
    );
  }

  if (error && !person) {
    return (
      <AdminPage>
        <AdminHeader title="Kişi dosyası" />
        <ErrorBlock message={error} onRetry={reload} />
      </AdminPage>
    );
  }

  if (!person) {
    return (
      <AdminPage>
        <AdminHeader title="Kişi dosyası" />
        <EmptyBlock title="Kayıt bulunamadı" hint="Hesap taşınmış olabilir veya kimlik hatalı." />
      </AdminPage>
    );
  }

  const ordered = focus
    ? [...sections].sort((a, b) => rankOf(a.key, focus) - rankOf(b.key, focus))
    : sections;
  const statusTone = person.deleted ? 'danger' : (person.status_label ?? '').toLowerCase().includes('normal') ? 'success' : 'warning';

  return (
    <AdminPage>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <AdminHeader title={person.name ?? person.username ?? 'Kişi'} subtitle={person.username ? `@${person.username}` : undefined} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar uri={person.avatar} name={person.name ?? person.username} userId={person.user_id} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="title" numberOfLines={1}>
              {person.name ?? person.username ?? 'Adsız hesap'}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Badge label={person.status_label ?? 'Normal'} tone={statusTone} />
              {person.vip ? <Badge label="VIP" tone="accent" /> : null}
              {person.deleted ? <Badge label="Hesabını silmiş" tone="neutral" /> : null}
              {person.origin ? <Chip text={person.origin} /> : null}
            </View>
          </View>
        </View>

        <View style={{ marginTop: spacing.md }}>
          <PersonActions
            person={person}
            canManage={has('users.manage')}
            canAdjust={has('finance.adjust')}
            canPublishers={has('publishers.manage')}
            onDone={reload}
            onVisitProfile={
              !person.deleted && person.username
                ? () => {
                    prefetchPublicProfile({ id: person.user_id, username: person.username });
                    router.push({
                      pathname: '/u/[username]',
                      params: { username: person.username as string, id: person.user_id },
                    });
                  }
                : undefined
            }
            onImpersonate={
              has('users.impersonate') && !person.deleted && person.user_id !== me?.user_id
                ? () =>
                    confirmImpersonation({
                      adminUserId: me?.user_id ?? '',
                      adminEmail: me?.email ?? null,
                      targetUserId: person.user_id,
                      targetUsername: person.username,
                    })
                : undefined
            }
          />
        </View>

        {notice ? (
          <View style={{ marginTop: spacing.sm }}>
            <InfoBanner tone="info">{notice}</InfoBanner>
          </View>
        ) : null}

        {person.deleted ? (
          <View style={{ marginTop: spacing.sm }}>
            <InfoBanner tone="warning">
              Hesap silinmiş. Aşağıdaki bilgiler kayıt arşivinden okunur; kullanıcı adı ve e-posta boşta kaldığı için yeni
              kayıtlarda yeniden kullanılabilir.
            </InfoBanner>
          </View>
        ) : null}

        <View style={{ marginTop: spacing.md, gap: spacing.md }}>
          {ordered.map((section) => (
            <View key={section.key}>{section.node}</View>
          ))}
        </View>
      </ScrollView>

      <FullscreenImageModal visible={Boolean(fullImage)} uri={fullImage ?? ''} onClose={() => setFullImage(null)} />
    </AdminPage>
  );
}
