import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtDateTime, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  fetchInfoContactDirectory,
  fetchInfoRequestDetail,
  infoContactFullName,
  infoCryptoPairLabel,
  infoFieldLabel,
  infoFieldValueText,
  infoKindLabel,
  infoStatusMeta,
  infoWhatsappDigits,
  openInfoWhatsapp,
  type InfoContactRow,
  type InfoRequestDetailData,
} from '@/features/admin/infoRequests';
import {
  ActionPill,
  CopyValue,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  SegmentedControl,
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';

/**
 * Yönetici iletişim rehberi (mobil).
 *
 * `admin_info_contact_directory` RPC'sinden kullanıcı başına tür başına en son
 * gönderilen WhatsApp numarası ve kripto adresini okur. Kartta WhatsApp
 * değerine dokunmak uygulamayı/wa.me'yi açar, kopyala düğmesi değeri panoya
 * yazar. Her çağrı sunucuda denetim kaydına yazılır; ekran yalnızca
 * `users.info_requests.manage` yetkisiyle açılır.
 */

const LIMIT = 20;

function genderLabel(row: InfoContactRow): string | null {
  if (row.gender_group === 'female') return 'Kadın';
  if (row.gender_group === 'male') return 'Erkek';
  return null;
}

function CopyLabel({
  value,
  label,
  tint,
  soft,
}: {
  value: string;
  label: string;
  tint: string;
  soft: string;
}) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} kopyala`}
      onPress={() => {
        void Clipboard.setStringAsync(value)
          .then(() => {
            setDone(true);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => setDone(false), 1400);
          })
          .catch(() => undefined);
      }}
      style={({ pressed }) => ({
        minHeight: 36,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        backgroundColor: done ? soft : colors.surfaceStrong,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons
        name={done ? 'checkmark' : 'copy-outline'}
        size={15}
        color={done ? tint : colors.text}
      />
      <AppText variant="small" color={done ? tint : colors.text} style={{ fontWeight: '600' }}>
        {done ? 'Kopyalandı' : `${label} kopyala`}
      </AppText>
    </Pressable>
  );
}

function ContactCard({
  row,
  focused,
  onOpenDetail,
}: {
  row: InfoContactRow;
  focused: boolean;
  onOpenDetail: (requestId: string) => void;
}) {
  const isWhatsapp = row.kind === 'whatsapp';
  const name = infoContactFullName(row);
  const metaParts = [
    row.username ? `@${row.username}` : null,
    row.country_code,
    genderLabel(row),
  ].filter(Boolean);
  const tint = isWhatsapp ? colors.success : colors.accent;
  const soft = isWhatsapp ? colors.successSoft : colors.accentSoft;
  const status = infoStatusMeta(row.status);

  const openWhatsapp = () => {
    void openInfoWhatsapp(row.value).then((opened) => {
      if (opened) return;
      void Clipboard.setStringAsync(row.value).catch(() => undefined);
      Alert.alert('WhatsApp açılamadı', 'Numara panoya kopyalandı; WhatsApp’a elle yapıştırabilirsin.');
    });
  };

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: focused ? colors.accent : colors.border,
        borderLeftWidth: 4,
        borderLeftColor: tint,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar
          uri={row.avatar_url}
          name={name}
          userId={row.user_id}
          size={42}
          storyRing={false}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
            {name}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {metaParts.length ? metaParts.join(' · ') : '—'}
          </AppText>
        </View>
        <StatusBadge label={isWhatsapp ? 'WhatsApp' : 'Kripto'} tone={isWhatsapp ? 'success' : 'accent'} />
      </View>

      {isWhatsapp ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${row.value} numarasını WhatsApp'ta aç`}
          onPress={openWhatsapp}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.md,
            backgroundColor: soft,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
            }}
          >
            <Ionicons name="logo-whatsapp" size={19} color={colors.success} />
          </View>
          <AppText
            variant="body"
            color={colors.success}
            selectable
            numberOfLines={1}
            style={{ flex: 1, fontWeight: '700' }}
          >
            {row.value}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <AppText variant="small" color={colors.success} style={{ fontWeight: '700' }}>
              Aç
            </AppText>
            <Ionicons name="open-outline" size={14} color={colors.success} />
          </View>
        </Pressable>
      ) : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.md,
            backgroundColor: soft,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
            }}
          >
            <Ionicons name="logo-bitcoin" size={19} color={colors.accent} />
          </View>
          <AppText
            variant="caption"
            color={colors.accent}
            selectable
            numberOfLines={2}
            style={{ flex: 1, fontWeight: '700' }}
          >
            {row.value}
          </AppText>
          <StatusBadge
            label={infoCryptoPairLabel(row.crypto_asset, row.crypto_network)}
            tone="accent"
          />
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs }}>
        <CopyLabel value={row.value} label={isWhatsapp ? 'Numara' : 'Adres'} tint={tint} soft={soft} />
        <ActionPill
          label="Talep detayı"
          icon="document-text-outline"
          tone="neutral"
          onPress={() => onOpenDetail(row.request_id)}
        />
        <StatusBadge label={status.label} tone={status.tone} />
      </View>
      <AppText variant="small" color={colors.muted}>
        {fmtRelative(row.submitted_at)} · rev. {row.revision ?? 1} · {fmtDateTime(row.submitted_at)}
      </AppText>
    </View>
  );
}

function ContactDetailSheet({
  detailId,
  onClose,
}: {
  detailId: string | null;
  onClose: () => void;
}) {
  const [state, setState] = useState<{
    id: string | null;
    data: InfoRequestDetailData | null;
    error: string | null;
  }>({ id: null, data: null, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!detailId) return;
    let alive = true;
    fetchInfoRequestDetail(detailId).then(
      (data) => {
        if (alive) setState({ id: detailId, data, error: null });
      },
      (caught) => {
        if (alive) setState({ id: detailId, data: null, error: adminErrorMessage(caught) });
      }
    );
    return () => {
      alive = false;
    };
  }, [detailId, nonce]);

  const settled = detailId !== null && state.id === detailId;
  const detail = settled ? state.data : null;
  const loading = detailId !== null && !settled;
  const error = settled ? state.error : null;
  const values = detail?.submission?.values ?? {};
  const catalog = detail?.submission?.catalog ?? detail?.request.field_catalog ?? [];
  const labelFor = (key: string) => {
    const field = catalog.find((entry) => entry.key === key);
    return field ? infoFieldLabel(field) : key.replace(/_/g, ' ');
  };
  const entries = Object.entries(values).filter(
    ([, value]) => value !== null && value !== undefined && value !== '' && (!Array.isArray(value) || value.length > 0)
  );
  const rawWhatsapp =
    typeof values.whatsapp_number === 'string' ? values.whatsapp_number : null;
  const whatsappDigits = infoWhatsappDigits(rawWhatsapp);
  const statusMeta = detail ? infoStatusMeta(detail.request.status) : null;

  return (
    <Sheet
      visible={detailId !== null}
      title="Talep detayı"
      subtitle={
        detail
          ? `${infoKindLabel(detail.request.kind)} · ${fmtDateTime(
              detail.submission?.submitted_at ?? detail.request.submitted_at
            )}`
          : undefined
      }
      onClose={onClose}
      footer={
        detail ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {whatsappDigits ? (
              <ActionPill
                label="WhatsApp'ta aç"
                icon="logo-whatsapp"
                onPress={() => {
                  void openInfoWhatsapp(rawWhatsapp).then((opened) => {
                    if (!opened) {
                      Alert.alert('WhatsApp açılamadı', 'Numara kopyalanabilir.');
                    }
                  });
                }}
              />
            ) : null}
            <ActionPill label="Kapat" tone="neutral" onPress={onClose} />
          </View>
        ) : undefined
      }
    >
      {loading ? <LoadingBlock label="Talep yükleniyor…" /> : null}
      {error ? (
        <ErrorBlock
          message={error}
          onRetry={() => {
            setState({ id: null, data: null, error: null });
            setNonce((value) => value + 1);
          }}
        />
      ) : null}
      {detail ? (
        <View style={{ gap: spacing.md }}>
          <InfoBanner tone="warning">
            Bu görüntüleme denetim kaydına yazılır. Değerler kullanıcının beyan ettiği ham hâlidir.
          </InfoBanner>
          <KeyValueList
            rows={[
              {
                label: 'Kullanıcı',
                value: detail.user
                  ? detail.user.display_name ||
                    (detail.user.username ? `@${detail.user.username}` : detail.user.user_id)
                  : '—',
              },
              { label: 'Tür', value: infoKindLabel(detail.request.kind) },
              {
                label: 'Durum',
                value: statusMeta ? (
                  <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                ) : (
                  '—'
                ),
              },
              ...(detail.request.kind === 'crypto'
                ? [
                    {
                      label: 'Varlık / Ağ',
                      value: infoCryptoPairLabel(
                        detail.request.crypto_asset,
                        detail.request.crypto_network
                      ),
                    },
                  ]
                : []),
              { label: 'Revizyon', value: String(detail.submission?.revision ?? detail.request.revision ?? 1) },
              { label: 'Talep notu', value: detail.request.message || '—' },
            ]}
          />
          {entries.length ? (
            <KeyValueList
              rows={entries.map(([key, value]) => ({
                label: labelFor(key),
                value: (
                  <CopyValue
                    value={infoFieldValueText(value)}
                    label={labelFor(key)}
                  />
                ),
              }))}
            />
          ) : (
            <AppText variant="small" color={colors.muted}>
              Bu talebe henüz değer gönderilmemiş.
            </AppText>
          )}
        </View>
      ) : null}
    </Sheet>
  );
}

export function InfoContactsDirectory({
  focusRequestId,
}: {
  /** Bildirimden gelen talep kimliği: kart vurgulanır ve detayı açılır. */
  focusRequestId?: string | null;
}) {
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [offset, setOffset] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const autoOpened = useRef<string | null>(null);

  const load = useCallback(
    () =>
      fetchInfoContactDirectory({
        kind: kind || null,
        search: debouncedSearch.trim() || null,
        limit: LIMIT,
        offset,
      }),
    [kind, debouncedSearch, offset]
  );
  const query = useAdminQuery(load, true);
  const data = query.data;
  const rows = data?.rows ?? [];
  const counts = data?.counts;
  const total = data?.total_count ?? 0;
  const focusedRow = focusRequestId ? rows.find((row) => row.request_id === focusRequestId) : undefined;

  useEffect(() => {
    if (!focusRequestId) {
      autoOpened.current = null;
      return;
    }
    if (autoOpened.current === focusRequestId) return;
    autoOpened.current = focusRequestId;
    setDetailId(focusRequestId);
  }, [focusRequestId]);

  const kindOptions: { value: string; label: string }[] = [
    { value: '', label: counts ? `Tümü (${fmtNumber(counts.all)})` : 'Tümü' },
    { value: 'whatsapp', label: counts ? `WhatsApp (${fmtNumber(counts.whatsapp)})` : 'WhatsApp' },
    { value: 'crypto', label: counts ? `Kripto (${fmtNumber(counts.crypto)})` : 'Kripto' },
  ];

  return (
    <>
      <StatGrid>
        <StatTile
          label="Rehberdeki kişi"
          value={counts ? fmtNumber(counts.all) : query.loading ? '…' : '—'}
          hint="En güncel iletişim kaydı"
        />
        <StatTile
          label="WhatsApp numarası"
          value={counts ? fmtNumber(counts.whatsapp) : query.loading ? '…' : '—'}
          hint="Karta dokun, WhatsApp açılsın"
          tone="success"
        />
        <StatTile
          label="Kripto adresi"
          value={counts ? fmtNumber(counts.crypto) : query.loading ? '…' : '—'}
          hint="Adres tek dokunuşla kopyalanır"
          tone="accent"
        />
      </StatGrid>

      {focusRequestId ? (
        <InfoBanner>
          {focusedRow
            ? `${infoContactFullName(focusedRow)} kaydı vurgulandı; talep detayı açıldı.`
            : 'Bildirimdeki talebin detayı açıldı; kayıt bu sayfada değilse aramayla bulabilirsin.'}
        </InfoBanner>
      ) : null}

      <SectionCard
        title="İletişim rehberi"
        subtitle="Gönderilen WhatsApp numaraları ve kripto adresleri. Karta dokununca WhatsApp açılır; değer kopyalanır."
        right={
          <ActionPill
            label={query.loading ? '…' : 'Yenile'}
            icon="refresh"
            tone="neutral"
            disabled={query.loading}
            onPress={query.reload}
          />
        }
      >
        <SegmentedControl
          options={kindOptions}
          value={kind}
          onChange={(value) => {
            setKind(value);
            setOffset(0);
          }}
        />
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Ad, kullanıcı adı, numara veya adres ara"
        />
        {data ? (
          <AppText variant="small" color={colors.muted}>
            {fmtNumber(total)} kayıt · {fmtNumber(rows.length)} gösteriliyor
          </AppText>
        ) : null}

        {query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.loading && !data ? <LoadingBlock label="Rehber yükleniyor…" /> : null}
        {data && rows.length === 0 ? (
          <EmptyBlock
            title="Rehberde kayıt yok"
            hint={
              search.trim()
                ? 'Aramayla eşleşen gönderilmiş numara veya adres yok.'
                : 'Kullanıcılar WhatsApp numarası ya da kripto adresi gönderdiğinde burada listelenir.'
            }
          />
        ) : null}
        {rows.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            {rows.map((row) => (
              <ContactCard
                key={`${row.user_id}:${row.kind}:${row.request_id}`}
                row={row}
                focused={row.request_id === focusRequestId}
                onOpenDetail={setDetailId}
              />
            ))}
          </View>
        ) : null}
        {data ? (
          <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
      </SectionCard>

      <SectionCard>
        <AppText variant="small" color={colors.textSecondary}>
          Rehberde her kullanıcının yalnızca en güncel gönderildi veya kabul edildi kaydı görünür;
          bekleyen, reddedilen ve iptal edilen talepler listelenmez. WhatsApp numarası ülke koduyla
          saklanır. Ham değerlere erişim users.info_requests.manage yetkisi ister ve her rehber
          çağrısı denetim kaydına yazılır.
        </AppText>
      </SectionCard>

      <ContactDetailSheet
        key={detailId ?? 'closed'}
        detailId={detailId}
        onClose={() => setDetailId(null)}
      />
    </>
  );
}
