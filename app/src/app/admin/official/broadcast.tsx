import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminErrorMessage,
  adminRpc,
  type OfficialBroadcastAudience,
  type OfficialBroadcastCampaign,
  type OfficialBroadcastCreated,
  type OfficialBroadcastEstimate,
  type OfficialBroadcastRecipient,
  type OfficialBroadcastRun,
  type OfficialBroadcastTarget,
} from '@/features/admin/api';
import { fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  SegmentedControl,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

/**
 * @sigo hesabından toplu mesaj.
 *
 * Kampanya önce tabloya yazılır, sonra parti parti boşaltılır; 600+ kişilik
 * gönderim tek istekte yapılmaz. Kullanıcı yanıt yazarsa sohbet otomatik olarak
 * ortak gelen kutusuna düşer (backend: 20270228680000_official_broadcast.sql).
 */

const RECIPIENT_LIMIT = 25;

const REASON_LABEL: Record<string, string> = {
  inactive_account: 'etkin olmayan hesap',
  admin_role: 'yönetici rolü',
  admin_member: 'yetkili hesabı',
  blocked: 'resmî hesabı engellemiş',
  over_cap: 'limit dışında',
  cancelled: 'iptal edildi',
  not_delivered: 'iletilmedi',
};

const AUDIENCES = [
  { value: 'all', label: 'Tümü' },
  { value: 'segment', label: 'Filtreli' },
  { value: 'selected', label: 'Seçili' },
];

const GENDERS = [
  { value: '', label: 'Cinsiyet fark etmez' },
  { value: 'female', label: 'Kadın' },
  { value: 'male', label: 'Erkek' },
];

const WINDOWS = [
  { value: '', label: 'Tüm zamanlar' },
  { value: '7', label: 'Son 7 gün' },
  { value: '30', label: 'Son 30 gün' },
  { value: '90', label: 'Son 90 gün' },
];

const STATUS_TONE: Record<string, 'neutral' | 'success' | 'warning' | 'danger' | 'accent'> = {
  draft: 'neutral',
  running: 'warning',
  done: 'success',
  cancelled: 'accent',
  failed: 'danger',
  pending: 'warning',
  sent: 'success',
  skipped: 'neutral',
};

function fieldStyle(): object {
  return {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  };
}

function nameOf(row: { first_name: string | null; last_name: string | null; username: string | null }) {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—';
}

function RecipientsSheet({
  campaign,
  onClose,
}: {
  campaign: OfficialBroadcastCampaign;
  onClose: () => void;
}) {
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const rows = useAdminQuery(
    useCallback(
      () =>
        adminRpc<OfficialBroadcastRecipient[]>('admin_official_broadcast_recipients', {
          p_broadcast_id: campaign.id,
          p_status: status || null,
          p_limit: RECIPIENT_LIMIT,
          p_offset: offset,
        }),
      [campaign.id, status, offset]
    )
  );
  const data = rows.data ?? [];

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="heading" style={{ flex: 1 }} numberOfLines={1}>
          {campaign.label || 'Kampanya hedefleri'}
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} hitSlop={10}>
          <Ionicons name="close" size={20} color={colors.text} />
        </Pressable>
      </View>
      <AppText variant="small" color={colors.textSecondary}>
        {fmtNumber(campaign.sent)} gönderildi · {fmtNumber(campaign.skipped)} atlandı ·{' '}
        {fmtNumber(campaign.failed)} hatalı · {fmtNumber(campaign.pending)} bekliyor
      </AppText>
      <ChipBar
        options={[
          { value: '', label: 'Tümü' },
          { value: 'pending', label: 'Bekleyen' },
          { value: 'sent', label: 'Gönderilen' },
          { value: 'skipped', label: 'Atlanan' },
          { value: 'failed', label: 'Hatalı' },
        ]}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      {rows.loading && data.length === 0 ? <LoadingBlock label="Hedefler yükleniyor…" /> : null}
      {rows.error ? <ErrorBlock message={rows.error} onRetry={rows.reload} /> : null}
      {!rows.loading && !rows.error && data.length === 0 ? <EmptyBlock title="Bu görünümde kayıt yok" /> : null}
      {data.map((row, index) => (
        <View
          key={`${row.user_id}-${index}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
        >
          <Avatar uri={row.avatar_url} name={nameOf(row)} userId={row.user_id} size={34} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" numberOfLines={1}>
              {nameOf(row)}
            </AppText>
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              @{row.username ?? '—'}
              {row.reason ? ` · ${REASON_LABEL[row.reason] ?? row.reason}` : ''}
            </AppText>
          </View>
          <StatusBadge label={row.status} tone={STATUS_TONE[row.status] ?? 'neutral'} />
          {row.conversation_id ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sohbeti aç"
              hitSlop={8}
              onPress={() => router.push(`/destek/official?conversation=${row.conversation_id}`)}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.accent} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {data.length > 0 ? (
        <Pager
          total={data[0]?.total ?? 0}
          limit={RECIPIENT_LIMIT}
          offset={offset}
          onChange={setOffset}
        />
      ) : null}
    </View>
  );
}

export default function AdminOfficialBroadcastScreen() {
  const { has } = useAdmin();
  const canSend = has('official_messages.send');

  const [audience, setAudience] = useState<OfficialBroadcastAudience>('all');
  const [country, setCountry] = useState('');
  const [language, setLanguage] = useState('');
  const [gender, setGender] = useState('');
  const [activeDays, setActiveDays] = useState('');
  const [picked, setPicked] = useState<OfficialBroadcastTarget[]>([]);
  const [search, setSearch] = useState('');
  const [max, setMax] = useState('');
  const [label, setLabel] = useState('');
  const [body, setBody] = useState('');

  const [busy, setBusy] = useState(false);
  const [draining, setDraining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [progress, setProgress] = useState<OfficialBroadcastRun | null>(null);
  const [detail, setDetail] = useState<OfficialBroadcastCampaign | null>(null);
  const abortRef = useRef(false);
  const aliveRef = useRef(true);

  const term = useDebouncedValue(search.trim());

  const history = useAdminQuery(
    useCallback(() => adminRpc<OfficialBroadcastCampaign[]>('admin_official_broadcasts', { p_limit: 10 }), [])
  );
  const targets = useAdminQuery(
    useCallback(
      () =>
        term.length >= 2
          ? adminRpc<OfficialBroadcastTarget[]>('admin_official_targets', {
              p_search: term,
              p_limit: 10,
            })
          : Promise.resolve<OfficialBroadcastTarget[]>([]),
      [term]
    ),
    audience === 'selected'
  );

  const filters: Record<string, string | number> = {};
  if (audience === 'segment') {
    if (country.trim()) filters.country_code = country.trim().toLowerCase();
    if (language.trim()) filters.language = language.trim().toLowerCase();
    if (gender) filters.gender = gender;
    if (activeDays) filters.active_days = Number(activeDays);
  }
  const ids = picked.map((item) => item.user_id);
  const estimateReady = audience !== 'selected' || ids.length > 0;
  const filterKey = JSON.stringify(filters);

  const estimate = useAdminQuery(
    useCallback(
      () =>
        adminRpc<OfficialBroadcastEstimate | null>('admin_official_broadcast_estimate', {
          p_audience: audience,
          p_user_ids: audience === 'selected' ? ids : null,
          p_filters: filters,
        }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [audience, filterKey, ids.length]
    ),
    estimateReady
  );

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      abortRef.current = true;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Bu ekrandan çıkınca arka plandaki döngü dursun; kampanya bozulmaz.
      return () => {
        abortRef.current = true;
      };
    }, [])
  );

  const drain = useCallback(
    async (id: string) => {
      abortRef.current = false;
      setActiveId(id);
      setDraining(true);
      setProgress(null);
      try {
        for (;;) {
          const result = await adminRpc<OfficialBroadcastRun>('admin_official_broadcast_run', {
            p_broadcast_id: id,
            p_batch: 25,
          });
          if (!aliveRef.current) break;
          setProgress(result);
          const finished =
            result.pending === 0 ||
            result.status === 'cancelled' ||
            result.status === 'done' ||
            result.processed === 0;
          if (abortRef.current || finished) break;
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (abortRef.current || !aliveRef.current) break;
        }
      } catch (caught) {
        setError(adminErrorMessage(caught));
      } finally {
        setDraining(false);
        abortRef.current = false;
        if (aliveRef.current) {
          history.reload();
          estimate.reload();
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history.reload, estimate.reload]
  );

  const start = async () => {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await adminRpc<OfficialBroadcastCreated>('admin_official_broadcast_create', {
        p_body: text,
        p_audience: audience,
        p_user_ids: audience === 'selected' ? ids : null,
        p_filters: filters,
        p_label: label.trim() || null,
        p_max: max ? Number(max) : null,
      });
      setNotice(
        `Kampanya oluşturuldu: ${fmtNumber(created.pending)} hedef, ${fmtNumber(created.skipped)} atlandı.`
      );
      setBody('');
      setLabel('');
      history.reload();
      await drain(created.broadcast_id);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    setError(null);
    abortRef.current = true;
    try {
      await adminRpc('admin_official_broadcast_cancel', { p_broadcast_id: id });
      setNotice('Kampanya iptal edildi; bekleyen hedeflere mesaj gitmeyecek.');
      setProgress(null);
      history.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    }
  };

  if (!has('official_messages.view')) {
    return (
      <AdminPage>
        <AdminHeader title="Toplu Mesaj" />
        <InfoBanner tone="warning">
          Bu ekran official_messages.view yetkisi gerektirir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const est = estimate.data;
  const cap = max ? Number(max) : 0;
  const planned = est ? (cap > 0 ? Math.min(cap, est.eligible) : est.eligible) : null;
  const reasons = Object.entries(est?.reasons ?? {});
  const running = history.data?.find((item) => item.id === activeId) ?? null;
  const doneCount =
    (running?.sent ?? progress?.sent ?? 0) +
    (running?.skipped ?? progress?.skipped ?? 0) +
    (running?.failed ?? progress?.failed ?? 0);
  const totalCount = Math.max(running?.total ?? 0, doneCount);

  return (
    <AdminPage>
      <AdminHeader
        title="Toplu Mesaj"
        subtitle="@sigo hesabından çok sayıda kullanıcıya"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gelen kutusu"
            hitSlop={8}
            onPress={() => router.push('/destek')}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="mail-unread-outline" size={19} color={colors.text} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        {!canSend ? (
          <InfoBanner tone="warning">
            Gönderim için official_messages.send yetkisi gerekir; ekran salt okunur.
          </InfoBanner>
        ) : null}

        <SectionCard title="Hedef kitle">
          <SegmentedControl
            options={AUDIENCES}
            value={audience}
            onChange={(value) => setAudience(value as OfficialBroadcastAudience)}
          />

          {audience === 'segment' ? (
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <TextInput
                  value={country}
                  onChangeText={(value) => setCountry(value.replace(/[^a-zA-Z]/g, '').slice(0, 2))}
                  placeholder="Ülke (TR)"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="characters"
                  style={[fieldStyle(), { flex: 1 }]}
                />
                <TextInput
                  value={language}
                  onChangeText={(value) => setLanguage(value.replace(/[^a-zA-Z]/g, '').slice(0, 2))}
                  placeholder="Dil (tr)"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  style={[fieldStyle(), { flex: 1 }]}
                />
              </View>
              <ChipBar options={GENDERS} value={gender} onChange={setGender} />
              <ChipBar options={WINDOWS} value={activeDays} onChange={setActiveDays} scroll={false} />
            </View>
          ) : null}

          {audience === 'selected' ? (
            <View style={{ gap: spacing.sm }}>
              <SearchField
                value={search}
                onChangeText={setSearch}
                placeholder="Kullanıcı adı veya ad ara"
              />
              {targets.loading && picked.length === 0 && term.length >= 2 ? (
                <LoadingBlock label="Aranıyor…" />
              ) : null}
              {targets.error ? <ErrorBlock message={targets.error} onRetry={targets.reload} /> : null}
              {(targets.data ?? []).map((target, index) => {
                const added = picked.some((item) => item.user_id === target.user_id);
                return (
                  <Pressable
                    key={`${target.user_id}-${index}`}
                    accessibilityRole="button"
                    disabled={added}
                    onPress={() => {
                      setPicked((current) => [...current, target]);
                      setSearch('');
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      opacity: added ? 0.5 : 1,
                    }}
                  >
                    <Avatar
                      uri={target.avatar_url}
                      name={nameOf(target)}
                      userId={target.user_id}
                      size={34}
                    />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" numberOfLines={1}>
                        {nameOf(target)}
                      </AppText>
                      <AppText variant="small" color={colors.muted} numberOfLines={1}>
                        @{target.username} · {target.status}
                      </AppText>
                    </View>
                    <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
                  </Pressable>
                );
              })}
              {picked.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {picked.map((item, index) => (
                    <Pressable
                      key={`${item.user_id}-${index}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.username} seçimini kaldır`}
                      onPress={() =>
                        setPicked((current) => current.filter((x) => x.user_id !== item.user_id))
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: spacing.md,
                        minHeight: 34,
                        borderRadius: radius.full,
                        backgroundColor: colors.accentSoft,
                      }}
                    >
                      <AppText variant="small" color={colors.accent}>
                        @{item.username}
                      </AppText>
                      <Ionicons name="close" size={13} color={colors.accent} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </SectionCard>

        <SectionCard title="Kime gidecek?">
          {estimate.error ? (
            <ErrorBlock message={estimate.error} onRetry={estimate.reload} />
          ) : estimateReady ? (
            <StatGrid>
              <StatTile label="Havuz" value={fmtNumber(est?.total ?? 0)} hint="aday" />
              <StatTile
                label="Gönderilecek"
                value={fmtNumber(planned ?? 0)}
                tone="accent"
                hint={cap > 0 ? `${fmtNumber(est?.eligible ?? 0)} uygun · limit ${cap}` : 'uygun kullanıcı'}
              />
              <StatTile
                label="Atlanacak"
                value={fmtNumber(est?.skipped ?? 0)}
                tone={est && est.skipped > 0 ? 'danger' : 'default'}
                hint={
                  reasons.length
                    ? reasons.map(([key, value]) => `${REASON_LABEL[key] ?? key} ${value}`).join(' · ')
                    : '—'
                }
              />
              <StatTile
                label="Parti"
                value={planned ? String(Math.max(1, Math.ceil(planned / 25))) : '—'}
                hint="25 mesaj/parti"
              />
            </StatGrid>
          ) : (
            <AppText variant="small" color={colors.muted}>
              Tahmin için en az bir kullanıcı seç.
            </AppText>
          )}
        </SectionCard>

        <SectionCard title="Mesaj">
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <TextInput
              value={max}
              onChangeText={(value) => setMax(value.replace(/[^0-9]/g, ''))}
              placeholder="Sınır (ops.)"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              style={[fieldStyle(), { flex: 1 }]}
            />
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder="Kampanya adı"
              placeholderTextColor={colors.muted}
              maxLength={80}
              autoCapitalize="none"
              style={[fieldStyle(), { flex: 1.4 }]}
            />
          </View>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Kullanıcılara gönderilecek mesaj…"
            placeholderTextColor={colors.muted}
            multiline
            maxLength={4000}
            textAlignVertical="top"
            style={{
              ...fieldStyle(),
              minHeight: 96,
              maxHeight: 220,
              paddingVertical: spacing.md,
            }}
          />
          <AppText variant="small" color={colors.muted}>
            {body.length} / 4000 · Gönderim sınırı son aktif olanlardan aşağıya doğru uygulanır.
          </AppText>
          {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
          {notice ? (
            <AppText variant="small" color={colors.success}>
              {notice}
            </AppText>
          ) : null}
          <Button
            label={draining ? 'Gönderim sürüyor…' : 'Kampanyayı başlat'}
            onPress={() => void start()}
            disabled={!canSend || !body.trim() || busy || draining || planned === 0}
            loading={busy}
          />
        </SectionCard>

        {running ? (
          <SectionCard
            title="Sürmekte olan kampanya"
            subtitle={running.label || (running.body ?? '').slice(0, 60)}
          >
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <StatusBadge label={running.status} tone={STATUS_TONE[running.status] ?? 'neutral'} />
                <AppText variant="small" color={colors.textSecondary}>
                  {fmtNumber(doneCount)} / {fmtNumber(totalCount)} işlendi
                </AppText>
              </View>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.surfaceStrong,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${totalCount > 0 ? Math.min(100, Math.round((doneCount / totalCount) * 100)) : 0}%`,
                    height: '100%',
                    backgroundColor: colors.accent,
                  }}
                />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <StatusBadge label={`${fmtNumber(running.sent)} gönderildi`} tone="success" />
                <StatusBadge label={`${fmtNumber(running.skipped)} atlandı`} tone="neutral" />
                <StatusBadge label={`${fmtNumber(running.failed)} hata`} tone="danger" />
                <StatusBadge label={`${fmtNumber(running.pending)} bekliyor`} tone="warning" />
              </View>
              <AppText variant="small" color={colors.muted}>
                {draining
                  ? 'Uygulamayı ön planda tut; yarıda kesersen “devam et” ile sürer.'
                  : 'Durduruldu. Kalan hedefler için devam edebilirsin.'}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
                {draining ? (
                  <Button
                    label="Durdur"
                    variant="secondary"
                    onPress={() => {
                      abortRef.current = true;
                    }}
                  />
                ) : (
                  <Button
                    label="Devam et"
                    variant="secondary"
                    disabled={!canSend}
                    onPress={() => void drain(running.id)}
                  />
                )}
                <Button
                  label="İptal et"
                  variant="danger"
                  disabled={!canSend || running.pending === 0}
                  onPress={() => void cancel(running.id)}
                />
              </View>
            </View>
          </SectionCard>
        ) : null}

        <SectionCard
          title="Kampanyalar"
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="Yenile" onPress={history.reload} hitSlop={8}>
              <Ionicons name="refresh" size={18} color={colors.text} />
            </Pressable>
          }
        >
          {history.loading && !history.data ? <LoadingBlock label="Geçmiş yükleniyor…" /> : null}
          {history.error ? <ErrorBlock message={history.error} onRetry={history.reload} /> : null}
          {(history.data ?? []).length === 0 && !history.loading && !history.error ? (
            <EmptyBlock title="Henüz kampanya yok" hint="Yukarıdan ilk toplu mesajını oluştur." />
          ) : null}
          {(history.data ?? []).map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              onPress={() => setDetail(row)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.xs,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" numberOfLines={1}>
                  {row.label || '—'}
                </AppText>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {fmtNumber(row.sent)}/{fmtNumber(row.total)} gönderildi ·{' '}
                  {fmtNumber(row.pending)} bekliyor · @{row.creator_username ?? '—'} ·{' '}
                  {fmtRelative(row.created_at)}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  {row.body ?? (row.attachments && row.attachments.length > 0 ? `[${row.attachments.length} ek]` : '—')}
                </AppText>
              </View>
              <StatusBadge label={row.status} tone={STATUS_TONE[row.status] ?? 'neutral'} />
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </SectionCard>

        {detail ? (
          <RecipientsSheet campaign={detail} onClose={() => setDetail(null)} />
        ) : null}

      </ScrollView>
    </AdminPage>
  );
}
