import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { InfoContactsDirectory } from '@/features/admin/InfoContactsDirectory';
import { InfoFieldCatalogSheet } from '@/features/admin/InfoFieldCatalogSheet';
import {
  INFO_CRYPTO_ASSET_OPTIONS,
  INFO_CRYPTO_NETWORK_OPTIONS,
  INFO_REQUEST_KIND_LABELS,
  createInfoRequestBulk,
  fetchInfoRequestAudience,
  fetchInfoRequestCatalog,
  infoCryptoAssetLabel,
  infoCryptoNetworkLabel,
  infoFieldLabel,
  infoGroupLabel,
  searchInfoRequestTargets,
  type InfoAudienceChoice,
  type InfoBulkCreateResult,
  type InfoCryptoAsset,
  type InfoCryptoNetwork,
  type InfoFieldDef,
  type InfoTargetUser,
} from '@/features/admin/infoRequests';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SearchField,
  SectionCard,
  SegmentedControl,
  Sheet,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';

/**
 * KRİPTO / WHATSAPP / TOPLU BİLGİ TALEBİ + İLETİŞİM REHBERİ
 *
 * Yönetici kripto ödeme adresi (USDT/USDC, ağ seçimli), WhatsApp numarası,
 * kimlik veya banka bilgisi talebini kadınlara, erkeklere, tüm uygun hesaplara
 * ya da tek tek seçtiği kullanıcılara gönderir. Talep açılır açılmaz hedef
 * kullanıcının ekranına kart düşer ve bildirim gider. Gönderilen WhatsApp
 * numaraları ve kripto adresleri ikinci sekmedeki Rehber'de toplanır; karta
 * dokununca WhatsApp açılır, değer tek dokunuşla kopyalanır.
 */
type InfoKind = 'crypto' | 'whatsapp' | 'identity' | 'bank';
type ScreenView = 'composer' | 'directory';

const MAX_MESSAGE = 600;

const KIND_OPTIONS: { value: InfoKind; label: string }[] = [
  { value: 'crypto', label: 'Kripto ödeme adresi' },
  { value: 'whatsapp', label: 'WhatsApp numarası' },
  { value: 'identity', label: KIND_LABELS_FALLBACK('identity') },
  { value: 'bank', label: KIND_LABELS_FALLBACK('bank') },
];

function isForcedKind(kind: InfoKind): boolean {
  return kind === 'crypto' || kind === 'whatsapp';
}

function KIND_LABELS_FALLBACK(kind: string): string {
  return INFO_REQUEST_KIND_LABELS[kind] ?? kind;
}

const ASSET_OPTIONS = INFO_CRYPTO_ASSET_OPTIONS.map((option) => ({
  value: option.key,
  label: option.label,
}));

const NETWORK_OPTIONS = INFO_CRYPTO_NETWORK_OPTIONS.map((option) => ({
  value: option.key,
  label: `${option.label} (${option.standard})`,
}));

const DUE_OPTIONS = [
  { value: '3', label: '3 gün' },
  { value: '7', label: '7 gün' },
  { value: '14', label: '14 gün' },
  { value: '30', label: '30 gün' },
  { value: '', label: 'Süre yok' },
];

const QUICK_FIELDS: Record<Exclude<InfoKind, 'crypto' | 'whatsapp'>, string[]> = {
  identity: ['full_name', 'national_id'],
  bank: ['account_holder', 'bank_name', 'iban', 'bank_country', 'swift_bic'],
};

function genderText(row: InfoTargetUser): string {
  if (row.gender_group === 'female') return 'Kadın';
  if (row.gender_group === 'male') return 'Erkek';
  return 'Cinsiyet belirtilmedi';
}

function displayNameOf(row: InfoTargetUser): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  return full || row.username || row.user_id;
}

function bulkErrorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('no_recipients')) return 'Seçilen hedefte talep gönderilebilecek uygun hesap yok.';
  if (raw.includes('message_too_long')) return 'Kullanıcıya not en fazla 600 karakter olabilir.';
  if (raw.includes('invalid_gender') || raw.includes('invalid_audience')) {
    return 'Hedef kitle seçimi geçersiz. Hedefi yeniden seçip tekrar dene.';
  }
  if (raw.includes('invalid_crypto_asset') || raw.includes('invalid_crypto_network')) {
    return 'Kripto varlık veya ağ seçimi geçersiz.';
  }
  if (raw.includes('no_fields_selected') || raw.includes('invalid_request_fields')) {
    return 'Gönderilecek alan seçilmedi veya alan listesi geçersiz.';
  }
  return adminErrorMessage(error);
}

export default function AdminInfoRequestsComposerScreen() {
  const { has } = useAdmin();
  const canManage = has('users.info_requests.manage');
  const canFields = has('users.info_requests.fields');
  const params = useLocalSearchParams<{ tab?: string; request?: string }>();
  const [view, setView] = useState<ScreenView>(
    params.tab === 'directory' ? 'directory' : 'composer'
  );
  const [focusRequestId, setFocusRequestId] = useState<string | null>(
    params.request ?? null
  );
  const [syncedTab, setSyncedTab] = useState(params.tab);
  const [syncedRequest, setSyncedRequest] = useState(params.request);

  if (syncedTab !== params.tab) {
    setSyncedTab(params.tab);
    if (params.tab === 'directory') setView('directory');
  }
  if (syncedRequest !== params.request) {
    setSyncedRequest(params.request);
    if (params.request) {
      setFocusRequestId(params.request);
      setView('directory');
    }
  }

  const [kind, setKind] = useState<InfoKind>('crypto');
  const [cryptoAsset, setCryptoAsset] = useState<InfoCryptoAsset>('usdt');
  const [cryptoNetwork, setCryptoNetwork] = useState<InfoCryptoNetwork>('tron');
  const [fieldOverrides, setFieldOverrides] = useState<Record<string, boolean>>({});
  const [audience, setAudience] = useState<InfoAudienceChoice>('all');
  const [search, setSearch] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<InfoTargetUser[]>([]);
  const [message, setMessage] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [requireDocs, setRequireDocs] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    summary: InfoBulkCreateResult;
    kind: InfoKind;
    asset: InfoCryptoAsset;
    network: InfoCryptoNetwork;
    targetLabel: string;
  } | null>(null);

  const loadCounts = useCallback(() => fetchInfoRequestAudience(), []);
  const counts = useAdminQuery(loadCounts, canManage);

  const loadCatalog = useCallback(() => fetchInfoRequestCatalog(), []);
  const catalog = useAdminQuery(loadCatalog, canManage && !isForcedKind(kind));

  const debouncedSearch = useDebouncedValue(search, 300);
  const queryText = debouncedSearch.trim();
  const loadTargets = useCallback(
    () =>
      queryText.length >= 2
        ? searchInfoRequestTargets(queryText, 10, kind)
        : Promise.resolve([] as InfoTargetUser[]),
    [queryText, kind]
  );
  const targets = useAdminQuery(
    loadTargets,
    canManage && audience === 'selected' && queryText.length >= 2
  );

  const catalogFields = useMemo<InfoFieldDef[]>(
    () => (isForcedKind(kind) ? [] : catalog.data?.[kind] ?? []),
    [catalog.data, kind]
  );

  const effectiveFields = useMemo(() => {
    if (kind === 'crypto') return ['crypto_address'];
    if (kind === 'whatsapp') return ['whatsapp_number'];
    const wanted = new Set<string>([
      ...QUICK_FIELDS[kind],
      ...catalogFields.filter((field) => field.required).map((field) => field.key),
    ]);
    for (const [key, value] of Object.entries(fieldOverrides)) {
      if (value) wanted.add(key);
      else wanted.delete(key);
    }
    for (const field of catalogFields) {
      if (field.required) wanted.add(field.key);
    }
    return catalogFields.filter((field) => wanted.has(field.key)).map((field) => field.key);
  }, [catalogFields, fieldOverrides, kind]);

  const selectedIds = useMemo(
    () => new Set(selectedUsers.map((user) => user.user_id)),
    [selectedUsers]
  );

  function countFor(choice: InfoAudienceChoice): number | null {
    if (choice === 'selected') return selectedUsers.length;
    if (!counts.data) return null;
    if (choice === 'all') return counts.data.total;
    return counts.data[choice];
  }

  function audienceLabel(choice: InfoAudienceChoice): string {
    switch (choice) {
      case 'female':
        return 'Kadınlar';
      case 'male':
        return 'Erkekler';
      case 'selected':
        return 'Seçilen kullanıcılar';
      default:
        return 'Tüm uygun hesaplar';
    }
  }

  function targetLabel(choice: InfoAudienceChoice = audience): string {
    const total = countFor(choice);
    return `${audienceLabel(choice)}${total === null ? '' : ` (${fmtNumber(total)} kişi)`}`;
  }

  const audienceOptions = [
    { value: 'all', label: `Tümü${counts.data ? ` (${fmtNumber(counts.data.total)})` : ''}` },
    { value: 'female', label: `Kadınlar${counts.data ? ` (${fmtNumber(counts.data.female)})` : ''}` },
    { value: 'male', label: `Erkekler${counts.data ? ` (${fmtNumber(counts.data.male)})` : ''}` },
    {
      value: 'selected',
      label: `Tek tek${selectedUsers.length ? ` (${fmtNumber(selectedUsers.length)})` : ''}`,
    },
  ];

  const targetCount = countFor(audience);
  const fieldsReady = isForcedKind(kind) || (Boolean(catalog.data) && effectiveFields.length > 0);
  const targetsReady =
    audience === 'selected' ? selectedUsers.length > 0 : targetCount === null || targetCount > 0;
  const canSubmit = !busy && fieldsReady && targetsReady;

  function toggleField(field: InfoFieldDef) {
    if (field.required) return;
    const active = effectiveFields.includes(field.key);
    setFieldOverrides((prev) => ({ ...prev, [field.key]: !active }));
    setError(null);
  }

  function addTarget(row: InfoTargetUser) {
    if (row.pending || selectedIds.has(row.user_id)) return;
    setSelectedUsers((prev) => [...prev, row]);
    setError(null);
  }

  function removeTarget(userId: string) {
    setSelectedUsers((prev) => prev.filter((user) => user.user_id !== userId));
  }

  function requestConfirm() {
    if (busy) return;
    if (!fieldsReady) {
      setError('Göndermek için en az bir alan seçmelisin.');
      return;
    }
    if (!targetsReady) {
      setError(
        audience === 'selected'
          ? 'Tek tek gönderim için en az bir kullanıcı seçmelisin.'
          : 'Bu grupta talep gönderilebilecek uygun hesap yok.'
      );
      return;
    }
    setError(null);
    setConfirmOpen(true);
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const captured = targetLabel();
    const capturedKind = kind;
    const capturedAsset = cryptoAsset;
    const capturedNetwork = cryptoNetwork;
    try {
      const summary = await createInfoRequestBulk({
        kind: capturedKind,
        fields:
          capturedKind === 'crypto'
            ? ['crypto_address']
            : capturedKind === 'whatsapp'
              ? ['whatsapp_number']
              : effectiveFields,
        message: message.trim() || null,
        dueDays: dueDays ? Number(dueDays) : null,
        requireDocuments: capturedKind === 'identity' ? requireDocs : false,
        cryptoAsset: capturedKind === 'crypto' ? capturedAsset : null,
        cryptoNetwork: capturedKind === 'crypto' ? capturedNetwork : null,
        audience: audience === 'selected' ? 'selected' : 'all',
        gender: audience === 'female' || audience === 'male' ? audience : 'all',
        userIds: audience === 'selected' ? selectedUsers.map((user) => user.user_id) : undefined,
      });
      setResult({
        summary,
        kind: capturedKind,
        asset: capturedAsset,
        network: capturedNetwork,
        targetLabel: captured,
      });
      setConfirmOpen(false);
      setSelectedUsers([]);
      setMessage('');
      counts.reload();
    } catch (caught) {
      setConfirmOpen(false);
      setError(bulkErrorText(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!canManage) {
    return (
      <AdminPage>
        <AdminHeader title="Kripto / WhatsApp Talepleri" />
        <InfoBanner tone="warning">
          Toplu bilgi talebi göndermek ve iletişim rehberini görmek için
          users.info_requests.manage yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const groups = new Map<string, InfoFieldDef[]>();
  for (const field of catalogFields) {
    const list = groups.get(field.group) ?? [];
    list.push(field);
    groups.set(field.group, list);
  }

  const messagePlaceholder =
    kind === 'crypto'
      ? 'Örn: Ödemeni gönderebilmemiz için USDT TRON adresini iletmen gerekiyor.'
      : kind === 'whatsapp'
        ? 'Örn: Görüşme planlaması için WhatsApp numaranı iletmen gerekiyor.'
        : 'Örn: Ödeme bilgilerin için senden kısa bir bilgi istiyoruz.';

  return (
    <AdminPage>
      <AdminHeader
        title="Kripto / WhatsApp Talepleri"
        subtitle={
          view === 'directory'
            ? 'Gelen WhatsApp numaraları ve kripto adresleri; karta dokun, WhatsApp açılsın'
            : 'Kadınlara, erkeklere, tüm hesaplara veya tek tek kullanıcılara talep gönder'
        }
        right={
          canFields && view === 'composer' && !isForcedKind(kind) ? (
            <ActionPill
              label="Alanlar"
              icon="options-outline"
              tone="neutral"
              onPress={() => setCatalogOpen(true)}
            />
          ) : undefined
        }
      />
      <View style={{ paddingBottom: spacing.sm }}>
        <SegmentedControl
          options={[
            { value: 'composer', label: 'Talep gönder' },
            { value: 'directory', label: 'Rehber' },
          ]}
          value={view}
          onChange={(next) => {
            const target: ScreenView = next === 'directory' ? 'directory' : 'composer';
            setView(target);
            if (target === 'composer') setFocusRequestId(null);
          }}
        />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        {view === 'directory' ? (
          <InfoContactsDirectory focusRequestId={focusRequestId} />
        ) : (
          <>
        {result ? (
          <SectionCard
            title={
              result.summary.created > 0 ? 'Talepler oluşturuldu' : 'Yeni talep oluşturulmadı'
            }
            subtitle={result.targetLabel}
          >
            <InfoBanner tone={result.summary.created > 0 ? 'info' : 'warning'}>
              {result.summary.created > 0
                ? `${fmtNumber(result.summary.created)} kullanıcıya talep gönderildi. Uygulama içi kart ve bildirim anında düşer.`
                : 'Hedef kitledeki kullanıcılarda bu tür için bekleyen talep zaten var. Yeni talep açılmadı.'}
            </InfoBanner>
            <KeyValueList
              rows={[
                { label: 'Talep türü', value: KIND_LABELS_FALLBACK(result.kind) },
                ...(result.kind === 'crypto'
                  ? [
                      {
                        label: 'Varlık / Ağ',
                        value: `${infoCryptoAssetLabel(result.asset)} · ${infoCryptoNetworkLabel(result.network)}`,
                      },
                    ]
                  : []),
                { label: 'Yeni talep', value: fmtNumber(result.summary.created) },
                { label: 'Zaten bekleyen', value: fmtNumber(result.summary.skipped_pending) },
                { label: 'Hesap bulunamadı', value: fmtNumber(result.summary.skipped_missing) },
                { label: 'Ulaşılan kayıt', value: fmtNumber(result.summary.total) },
              ]}
            />
            {result.summary.skipped_pending > 0 ? (
              <AppText variant="small" color={colors.muted}>
                Bekleyen talebi olan kullanıcılar atlandı. Onlara yeni talep açmak için önce mevcut
                talebi iptal et.
              </AppText>
            ) : null}
            <ActionPill
              label="Yeni gönderim"
              icon="add"
              onPress={() => {
                setResult(null);
                setError(null);
              }}
            />
          </SectionCard>
        ) : null}

        <StatGrid>
          <StatTile
            label="Uygun hesap"
            value={counts.data ? fmtNumber(counts.data.total) : counts.loading ? '…' : '—'}
            hint="Aktif, satıcı/resmî olmayan"
          />
          <StatTile
            label="Kadınlar"
            value={counts.data ? fmtNumber(counts.data.female) : counts.loading ? '…' : '—'}
          />
          <StatTile
            label="Erkekler"
            value={counts.data ? fmtNumber(counts.data.male) : counts.loading ? '…' : '—'}
          />
        </StatGrid>
        {counts.error ? (
          <ErrorBlock message={counts.error} onRetry={counts.reload} />
        ) : null}

        <SectionCard
          title="1. Talep türü"
          subtitle="Kripto adresi ve WhatsApp numarasında istenecek alan otomatik belirlenir."
        >
          <ChipBar
            options={KIND_OPTIONS}
            value={kind}
            onChange={(value) => {
              const next: InfoKind =
                value === 'whatsapp'
                  ? 'whatsapp'
                  : value === 'identity'
                    ? 'identity'
                    : value === 'bank'
                      ? 'bank'
                      : 'crypto';
              setKind(next);
              setFieldOverrides({});
              setRequireDocs(false);
              setError(null);
            }}
            scroll={false}
          />

          {kind === 'crypto' ? (
            <>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Kripto varlık
                </AppText>
                <ChipBar
                  options={ASSET_OPTIONS}
                  value={cryptoAsset}
                  onChange={(value) => setCryptoAsset(value === 'usdc' ? 'usdc' : 'usdt')}
                  scroll={false}
                />
              </View>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Ağ
                </AppText>
                <ChipBar
                  options={NETWORK_OPTIONS}
                  value={cryptoNetwork}
                  onChange={(value) =>
                    setCryptoNetwork(
                      value === 'ethereum' ? 'ethereum' : value === 'polygon' ? 'polygon' : 'tron'
                    )
                  }
                  scroll={false}
                />
              </View>
              <InfoBanner>
                Hedef kullanıcıların ekranına{' '}
                <AppText variant="caption" color={colors.text}>
                  {infoCryptoAssetLabel(cryptoAsset)} · {infoCryptoNetworkLabel(cryptoNetwork)}
                </AppText>{' '}
                ödeme adresi kartı düşer ve bildirim gider. Kullanıcı “Sonra” derse bildirime tekrar
                dokunduğunda form kendiliğinden açılır. Farklı ağdaki adres reddedilir.
              </InfoBanner>
            </>
          ) : kind === 'whatsapp' ? (
            <InfoBanner>
              Hedef kullanıcıların ekranına WhatsApp numarası isteme kartı düşer ve bildirim gider.
              Kullanıcı “Sonra” derse bildirime tekrar dokunduğunda form kendiliğinden açılır.
              Gönderilen numaralar Rehber sekmesinde toplanır; karta dokununca WhatsApp açılır ve
              numara tek dokunuşla kopyalanır.
            </InfoBanner>
          ) : (
            <>
              {catalog.loading && !catalog.data ? (
                <LoadingBlock label="Alan kataloğu yükleniyor…" />
              ) : null}
              {catalog.error ? (
                <ErrorBlock message={catalog.error} onRetry={catalog.reload} />
              ) : null}
              {catalog.data ? (
                <View style={{ gap: spacing.md }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    İstenecek bilgiler (*) zorunlu alanlardır
                  </AppText>
                  {Array.from(groups.entries()).map(([group, list]) => (
                    <View key={group} style={{ gap: spacing.xs }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {infoGroupLabel(group)}
                      </AppText>
                      {list.map((field) => {
                        const checked = effectiveFields.includes(field.key);
                        return (
                          <Pressable
                            key={field.key}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked }}
                            onPress={() => toggleField(field)}
                            style={({ pressed }) => [
                              {
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.sm,
                                paddingVertical: spacing.sm,
                                borderBottomWidth: 1,
                                borderBottomColor: colors.border,
                              },
                              pressed ? { opacity: 0.7 } : null,
                            ]}
                          >
                            <Ionicons
                              name={checked ? 'checkbox' : 'square-outline'}
                              size={20}
                              color={checked ? colors.accent : colors.muted}
                            />
                            <AppText variant="body" style={{ flex: 1 }}>
                              {infoFieldLabel(field)}
                              {field.required ? ' *' : ''}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                  {catalogFields.length === 0 ? (
                    <AppText variant="small" color={colors.muted}>
                      Bu tür için tanımlı alan yok.
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              {kind === 'identity' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Switch
                    value={requireDocs}
                    onValueChange={setRequireDocs}
                    trackColor={{ true: colors.accent }}
                  />
                  <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                    KYC belgesi de yükleme zorunluluğu getir
                  </AppText>
                </View>
              ) : null}
            </>
          )}
        </SectionCard>

        <SectionCard
          title="2. Kime gönderilsin?"
          subtitle="Aktif, satıcı veya resmî hesap olmayan uygun hesaplar sayılır."
        >
          <ChipBar
            options={audienceOptions}
            value={audience}
            onChange={(value) => {
              setAudience(
                value === 'female'
                  ? 'female'
                  : value === 'male'
                    ? 'male'
                    : value === 'selected'
                      ? 'selected'
                      : 'all'
              );
              setError(null);
            }}
            scroll={false}
          />

          {audience !== 'selected' && targetCount === 0 ? (
            <InfoBanner tone="warning">
              Bu grupta şu an uygun hesap yok. Farklı bir hedef seç veya tek tek kullanıcı ara.
            </InfoBanner>
          ) : null}

          {audience === 'selected' ? (
            <>
              <SearchField
                value={search}
                onChangeText={setSearch}
                placeholder="Kullanıcı adı, ad veya soyad ara"
              />
              {queryText.length < 2 ? (
                <AppText variant="small" color={colors.muted}>
                  Seçmek istediğin kişiyi bulmak için en az 2 karakter yaz.
                </AppText>
              ) : null}
              {targets.loading && !targets.data ? (
                <LoadingBlock label="Kullanıcılar aranıyor…" />
              ) : null}
              {targets.error ? <ErrorBlock message={targets.error} onRetry={targets.reload} /> : null}
              {queryText.length >= 2 && targets.data && targets.data.length === 0 && !targets.loading ? (
                <AppText variant="small" color={colors.muted}>
                  Eşleşen uygun kullanıcı yok. Satıcı, resmî ve pasif hesaplar listelenmez.
                </AppText>
              ) : null}
              {queryText.length >= 2 && targets.data
                ? targets.data.map((row) => {
                    const added = selectedIds.has(row.user_id);
                    const blocked = row.pending || added;
                    return (
                      <Pressable
                        key={row.user_id}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: blocked }}
                        disabled={blocked}
                        onPress={() => addTarget(row)}
                        style={({ pressed }) => [
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingVertical: spacing.sm,
                            paddingHorizontal: spacing.sm,
                            borderRadius: radius.md,
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                            opacity: blocked ? 0.65 : 1,
                          },
                          pressed ? { borderColor: colors.accent } : null,
                        ]}
                      >
                        <Avatar
                          uri={row.avatar_url}
                          name={displayNameOf(row)}
                          size={36}
                          storyRing={false}
                        />
                        <View style={{ flex: 1, gap: 1 }}>
                          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                            @{row.username ?? '—'}
                          </AppText>
                          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                            {displayNameOf(row)} · {row.country_code ?? '—'} · {genderText(row)}
                          </AppText>
                        </View>
                        {row.pending ? (
                          <AppText variant="small" color={colors.warning}>
                            Bekleyen talep
                          </AppText>
                        ) : added ? (
                          <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
                        ) : (
                          <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
                        )}
                      </Pressable>
                    );
                  })
                : null}

              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Seçilen kullanıcılar ({fmtNumber(selectedUsers.length)})
                </AppText>
                {selectedUsers.length === 0 ? (
                  <InfoBanner tone="warning">
                    Tek tek gönderim için en az bir kullanıcı seçmelisin.
                  </InfoBanner>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {selectedUsers.map((user) => (
                      <Pressable
                        key={user.user_id}
                        accessibilityRole="button"
                        accessibilityLabel={`@${user.username ?? ''} kaldır`}
                        onPress={() => removeTarget(user.user_id)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingVertical: 6,
                          paddingHorizontal: spacing.sm,
                          borderRadius: radius.full,
                          backgroundColor: colors.accentSoft,
                        }}
                      >
                        <AppText variant="caption" color={colors.accent}>
                          @{user.username ?? '—'}
                        </AppText>
                        <Ionicons name="close" size={14} color={colors.accent} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </>
          ) : null}
        </SectionCard>

        <SectionCard title="3. Not ve süre" subtitle="Not kartta ve bildirimde görünür.">
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Kullanıcıya not (opsiyonel, en fazla {MAX_MESSAGE} karakter)
            </AppText>
            <TextInput
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={MAX_MESSAGE}
              placeholder={messagePlaceholder}
              placeholderTextColor={colors.muted}
              style={{
                minHeight: 84,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                padding: spacing.md,
                fontSize: 15,
                color: colors.text,
                textAlignVertical: 'top',
              }}
            />
            <AppText variant="small" color={colors.muted}>
              {fmtNumber(message.length)}/{MAX_MESSAGE}
            </AppText>
          </View>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Yanıt için süre
            </AppText>
            <ChipBar options={DUE_OPTIONS} value={dueDays} onChange={setDueDays} scroll={false} />
          </View>
        </SectionCard>

        {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}

        <View style={{ gap: spacing.sm }}>
          <AppText variant="small" color={colors.textSecondary}>
            Hedef: {targetLabel()}
            {kind === 'crypto'
              ? ` · ${infoCryptoAssetLabel(cryptoAsset)} · ${infoCryptoNetworkLabel(cryptoNetwork)}`
              : kind === 'whatsapp'
                ? ' · WhatsApp numarası'
                : ''}
          </AppText>
          <ActionPill
            label={busy ? 'Gönderiliyor…' : 'Talepleri gönder'}
            icon="send"
            disabled={!canSubmit}
            onPress={requestConfirm}
          />
        </View>
          </>
        )}
      </ScrollView>

      <Sheet
        visible={confirmOpen}
        title="Talebi gönder"
        subtitle={targetLabel()}
        onClose={() => {
          if (!busy) setConfirmOpen(false);
        }}
        footer={
          <View style={{ gap: spacing.sm }}>
            {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label={busy ? 'Gönderiliyor…' : 'Evet, gönder'}
                icon="send"
                disabled={busy || !canSubmit}
                onPress={() => void submit()}
              />
              <ActionPill
                label="Vazgeç"
                tone="neutral"
                disabled={busy}
                onPress={() => setConfirmOpen(false)}
              />
            </View>
          </View>
        }
      >
        <KeyValueList
          rows={[
            { label: 'Talep türü', value: KIND_LABELS_FALLBACK(kind) },
            ...(kind === 'crypto'
              ? [
                  {
                    label: 'Varlık / Ağ',
                    value: `${infoCryptoAssetLabel(cryptoAsset)} · ${infoCryptoNetworkLabel(cryptoNetwork)}`,
                  },
                ]
              : []),
            { label: 'Hedef kitle', value: targetLabel() },
            { label: 'Son gün', value: dueDays ? `${dueDays} gün` : 'Süre yok' },
            { label: 'Not', value: message.trim() || '—' },
          ]}
        />
        <InfoBanner>
          Aynı türde bekleyen talebi olan kullanıcılar atlanır. Gönderim denetim kaydına yazılır;
          kullanıcıların ekranına kart düşer ve bildirim gider.
        </InfoBanner>
      </Sheet>

      {canFields ? (
        <InfoFieldCatalogSheet visible={catalogOpen} onClose={() => setCatalogOpen(false)} />
      ) : null}
    </AdminPage>
  );
}
