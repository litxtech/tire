import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Image, Pressable, Switch, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtDateTime, fmtNumber } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import { kycStatus } from '@/features/admin/labels';
import {
  INFO_CRYPTO_ASSET_OPTIONS,
  INFO_CRYPTO_NETWORK_OPTIONS,
  adminInfoDocUrls,
  cancelInfoRequest,
  createInfoRequest,
  fetchInfoRequestCatalog,
  fetchInfoRequestDetail,
  fetchInfoRequests,
  infoCryptoPairLabel,
  infoFieldLabel,
  infoFieldValueText,
  infoGroupLabel,
  infoKindLabel,
  infoStatusMeta,
  reopenInfoRequest,
  reviewInfoRequest,
  type InfoCryptoAsset,
  type InfoCryptoNetwork,
  type InfoFieldDef,
  type InfoRequestCatalog,
  type InfoRequestDetailData,
  type InfoRequestRow,
} from '@/features/admin/infoRequests';
import { InfoFieldCatalogSheet } from '@/features/admin/InfoFieldCatalogSheet';
import { createInfoRequestPdf, shareInfoRequestPdf } from '@/features/admin/infoRequestsPdf';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

const LIMIT = 20;
const MAX_MESSAGE = 600;
const MAX_REOPEN_NOTE = 600;

const KIND_OPTIONS = [
  { value: 'identity', label: 'Kimlik Bilgileri' },
  { value: 'bank', label: 'Banka Hesabı' },
  { value: 'crypto', label: 'Kripto Ödeme Adresi' },
  { value: 'whatsapp', label: 'WhatsApp Numarası' },
];

const CRYPTO_ASSET_OPTIONS = INFO_CRYPTO_ASSET_OPTIONS.map((option) => ({
  value: option.key,
  label: option.label,
}));

const CRYPTO_NETWORK_OPTIONS = INFO_CRYPTO_NETWORK_OPTIONS.map((option) => ({
  value: option.key,
  label: `${option.label} (${option.standard})`,
}));

const LIST_KIND_OPTIONS = [{ value: '', label: 'Tüm türler' }, ...KIND_OPTIONS];

const STATUS_OPTIONS = [
  { value: '', label: 'Tümü' },
  { value: 'pending', label: 'Bekliyor' },
  { value: 'submitted', label: 'Gönderildi' },
  { value: 'accepted', label: 'Kabul' },
  { value: 'rejected', label: 'Red' },
  { value: 'cancelled', label: 'İptal' },
];

type ActionKind = 'accept' | 'reject' | 'cancel' | null;

/** Beyan/revizyon/talep görsellerinin storage yolları (info-request-docs kovası). */
function collectDocPaths(detail: InfoRequestDetailData): string[] {
  const paths = new Set<string>();
  for (const doc of detail.documents ?? []) {
    if (doc.storage_path) paths.add(doc.storage_path);
  }
  const payloads: (Record<string, string | string[] | null> | undefined)[] = [
    detail.submission?.values,
    ...(detail.revisions ?? []).map((revision) => revision.values),
  ];
  for (const values of payloads) {
    if (!values) continue;
    for (const value of Object.values(values)) {
      if (!Array.isArray(value)) continue;
      for (const entry of value) if (typeof entry === 'string' && entry) paths.add(entry);
    }
  }
  return Array.from(paths);
}

export function InfoRequestsPanel({ userId, canManage }: { userId: string; canManage: boolean }) {
  const { has } = useAdmin();
  const canView = has('users.info_requests.view');
  const canFields = has('users.info_requests.fields');
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createKind, setCreateKind] = useState('identity');
  const [selectedFields, setSelectedFields] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');
  const [dueDays, setDueDays] = useState('');
  const [requireDocs, setRequireDocs] = useState(false);
  const [cryptoAsset, setCryptoAsset] = useState<InfoCryptoAsset>('usdt');
  const [cryptoNetwork, setCryptoNetwork] = useState<InfoCryptoNetwork>('tron');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [rawTarget, setRawTarget] = useState<InfoRequestRow | null>(null);
  const [rawDetail, setRawDetail] = useState<InfoRequestDetailData | null>(null);
  const [rawBusy, setRawBusy] = useState(false);
  const [rawError, setRawError] = useState<string | null>(null);
  const [rawUrls, setRawUrls] = useState<Record<string, string>>({});
  const [pdfBusy, setPdfBusy] = useState(false);
  const [reopenTarget, setReopenTarget] = useState<InfoRequestRow | null>(null);

  const [action, setAction] = useState<ActionKind>(null);
  const [actionTarget, setActionTarget] = useState<InfoRequestRow | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetchInfoRequests({
        userId,
        kind,
        status,
        limit: LIMIT,
        offset,
      }),
    [userId, kind, status, offset],
  );
  const query = useAdminQuery(load, canView);
  const catalogQuery = useAdminQuery(useCallback(() => fetchInfoRequestCatalog(), []), canView && canManage && createOpen);

  if (!canView) {
    return (
      <InfoBanner tone="warning">
        Bilgi taleplerini görüntüleme yetkiniz yok (users.info_requests.view gerekir).
      </InfoBanner>
    );
  }

  const data = query.data;
  const selectedKeys = Object.keys(selectedFields).filter((key) => selectedFields[key]);

  const resetCreateForm = () => {
    setCreateOpen(false);
    setCreateKind('identity');
    setSelectedFields({});
    setMessage('');
    setDueDays('');
    setRequireDocs(false);
    setCryptoAsset('usdt');
    setCryptoNetwork('tron');
    setCreateError(null);
  };

  const submitCreate = async () => {
    const isCrypto = createKind === 'crypto';
    const isWhatsapp = createKind === 'whatsapp';
    const isForced = isCrypto || isWhatsapp;
    if (!isForced && selectedKeys.length === 0) {
      setCreateError('En az bir alan seçmelisiniz.');
      return;
    }
    const parsedDays = dueDays.trim() ? Number(dueDays.trim()) : null;
    if (parsedDays !== null && (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365)) {
      setCreateError('Son tarih gün sayısı 1-365 arasında tam sayı olmalıdır.');
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    try {
      await createInfoRequest({
        userId,
        kind: createKind,
        fields: isCrypto ? ['crypto_address'] : isWhatsapp ? ['whatsapp_number'] : selectedKeys,
        message: message.trim() || null,
        dueDays: parsedDays,
        requireDocuments: createKind === 'identity' ? requireDocs : false,
        cryptoAsset: isCrypto ? cryptoAsset : null,
        cryptoNetwork: isCrypto ? cryptoNetwork : null,
      });
      resetCreateForm();
      setNotice('Bilgi talebi oluşturuldu; kullanıcıya bildirim gönderildi.');
      query.reload();
    } catch (error) {
      setCreateError(adminErrorMessage(error));
    } finally {
      setCreateBusy(false);
    }
  };

  const openRaw = async (row: InfoRequestRow) => {
    setRawTarget(row);
    setRawDetail(null);
    setRawUrls({});
    setRawError(null);
    setRawBusy(true);
    try {
      const detail = await fetchInfoRequestDetail(row.id);
      setRawDetail(detail);
      // Görseller özel kovasta; imzalı bağlantı kısa süreli, yalnız bu pencere için.
      setRawUrls(await adminInfoDocUrls(collectDocPaths(detail)));
    } catch (error) {
      setRawError(adminErrorMessage(error));
    } finally {
      setRawBusy(false);
    }
  };

  const closeRaw = () => {
    setRawTarget(null);
    setRawDetail(null);
    setRawUrls({});
    setRawError(null);
  };

  const exportRawPdf = async () => {
    if (!rawDetail || pdfBusy) return;
    setPdfBusy(true);
    setRawError(null);
    try {
      const pdf = await createInfoRequestPdf(rawDetail, rawTarget?.requested_by_username);
      await shareInfoRequestPdf(pdf.uri, 'Bilgi talebi raporu');
    } catch (error) {
      setRawError(adminErrorMessage(error));
    } finally {
      setPdfBusy(false);
    }
  };

  const openAction = (row: InfoRequestRow, next: Exclude<ActionKind, null>) => {
    setActionTarget(row);
    setAction(next);
    setActionNote('');
    setActionError(null);
  };

  const runAction = async () => {
    if (!actionTarget || !action) return;
    const note = actionNote.trim();
    setActionBusy(true);
    setActionError(null);
    try {
      if (action === 'cancel') {
        await cancelInfoRequest(actionTarget.id, note || null);
      } else {
        await reviewInfoRequest(actionTarget.id, action === 'accept' ? 'accepted' : 'rejected', note || null);
      }
      const label = action === 'accept' ? 'Talep kabul edildi.' : action === 'reject' ? 'Talep reddedildi.' : 'Talep iptal edildi.';
      setAction(null);
      setActionTarget(null);
      setNotice(label);
      query.reload();
    } catch (error) {
      setActionError(adminErrorMessage(error));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <ChipBar
          options={LIST_KIND_OPTIONS}
          value={kind}
          onChange={(value) => {
            setKind(value);
            setOffset(0);
          }}
        />
        <ChipBar
          options={STATUS_OPTIONS}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
          scroll
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Toplam {fmtNumber(data?.total_count ?? 0)} · Bekleyen {fmtNumber(data?.pending_count ?? 0)}
          </AppText>
          {canManage || canFields ? (
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              {canFields ? (
                <ActionPill
                  label="Alan kataloğu"
                  icon="options-outline"
                  tone="neutral"
                  onPress={() => setCatalogOpen(true)}
                />
              ) : null}
              {canManage ? (
                <ActionPill label="Yeni talep" icon="add" tone="accent" onPress={() => setCreateOpen(true)} />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}

      {data && data.rows.length === 0 ? (
        <EmptyBlock title="Bu kullanıcı için bilgi talebi yok" hint="Yeni bir kimlik, banka, kripto ödeme adresi veya WhatsApp numarası talebi oluşturabilirsiniz." />
      ) : null}

      {data?.rows.map((row) => {
        const meta = infoStatusMeta(row.status);
        const labels = (row.requested_fields ?? [])
          .map((key) => {
            const field = (row.field_catalog ?? []).find((entry) => entry.key === key);
            return field ? infoFieldLabel(field) : key;
          })
          .slice(0, 4);
        return (
          <SectionCard
            key={row.id}
            title={infoKindLabel(row.kind)}
            subtitle={`${fmtDateTime(row.created_at)}${row.kind === 'crypto' ? ` · ${infoCryptoPairLabel(row.crypto_asset, row.crypto_network)}` : ''}${row.requested_by_username ? ` · Talep eden @${row.requested_by_username}` : ''}`}
            right={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <StatusBadge label={meta.label} tone={meta.tone} />
                {row.overdue ? <StatusBadge label="Süresi geçti" tone="danger" /> : null}
                {(row.submission_count ?? 0) > 1 ? (
                  <StatusBadge label={`Rev. ${row.revision ?? row.submission_count}`} tone="accent" />
                ) : null}
              </View>
            }
          >
            <AppText variant="small" color={colors.textSecondary}>
              {fmtNumber((row.requested_fields ?? []).length)} alan{labels.length ? `: ${labels.join(', ')}` : ''}
              {(row.requested_fields ?? []).length > 4 ? '…' : ''}
            </AppText>
            {row.message ? (
              <AppText variant="small">
                Mesaj: {row.message}
              </AppText>
            ) : null}
            <AppText variant="small" color={colors.textSecondary}>
              Son tarih: {row.due_at ? fmtDateTime(row.due_at) : 'Yok'} · Belgeli: {row.require_documents ? 'Evet' : 'Hayır'}
            </AppText>
            {(row.submission_count ?? 0) > 0 || (row.document_count ?? 0) > 0 ? (
              <AppText variant="small" color={colors.textSecondary}>
                Gönderim: {fmtNumber(row.submission_count ?? 0)} · Son revizyon: {fmtNumber(row.revision ?? 1)}
                {row.last_reopened_at ? ` · Yeniden açılma: ${fmtDateTime(row.last_reopened_at)}` : ''}
                {(row.document_count ?? 0) > 0 ? ` · Kayıtlı görsel: ${fmtNumber(row.document_count ?? 0)}` : ''}
              </AppText>
            ) : null}
            {row.submission ? (
              <View style={{ gap: spacing.xs }}>
                <AppText variant="small" style={{ fontWeight: '600' }}>
                  Beyan edilen değerler (maskeli) · {fmtDateTime(row.submission.submitted_at)}
                </AppText>
                {Object.entries(row.submission.values ?? {}).map(([key, value]) => {
                  const field = (row.field_catalog ?? []).find((entry) => entry.key === key);
                  return (
                    <AppText key={key} variant="small" color={colors.textSecondary}>
                      {field ? infoFieldLabel(field) : key}: {infoFieldValueText(value)}
                    </AppText>
                  );
                })}
              </View>
            ) : null}
            {row.review_note ? (
              <AppText variant="small" color={colors.success}>
                İnceleme notu: {row.review_note}
              </AppText>
            ) : null}
            {row.cancel_reason ? (
              <AppText variant="small" color={colors.danger}>
                İptal gerekçesi: {row.cancel_reason}
              </AppText>
            ) : null}
            {canManage ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {row.submission ? (
                  <ActionPill label="Ham gör" icon="eye-outline" tone="neutral" onPress={() => openRaw(row)} />
                ) : null}
                {row.status === 'submitted' ? (
                  <>
                    <ActionPill label="Kabul et" icon="checkmark-circle" onPress={() => openAction(row, 'accept')} />
                    <ActionPill label="Reddet" icon="close-circle" tone="danger" onPress={() => openAction(row, 'reject')} />
                  </>
                ) : null}
                {row.status !== 'cancelled' ? (
                  <ActionPill
                    label="Eksik bilgi iste"
                    icon="refresh"
                    tone="accent"
                    onPress={() => setReopenTarget(row)}
                  />
                ) : null}
                {row.status === 'pending' || row.status === 'submitted' ? (
                  <ActionPill label="İptal et" icon="stop-circle" tone="neutral" onPress={() => openAction(row, 'cancel')} />
                ) : null}
              </View>
            ) : (
              <AppText variant="small" color={colors.muted}>
                Ham değerleri görüntülemek ve işlem yapmak için users.info_requests.manage yetkisi gerekir.
              </AppText>
            )}
          </SectionCard>
        );
      })}

      {data ? (
        <Pager total={data.total_count} limit={data.limit} offset={data.offset} onChange={setOffset} />
      ) : null}

      <Sheet
        visible={createOpen}
        title="Yeni bilgi talebi"
        subtitle="Kullanıcıya bildirim gider; kullanıcı onay verirse alanlar beyan edilir."
        onClose={resetCreateForm}
        footer={
          <View style={{ gap: spacing.sm }}>
            {createError ? <InfoBanner tone="danger">{createError}</InfoBanner> : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill
                label="Gönder"
                icon="send"
                disabled={
                  createBusy ||
                  (createKind !== 'crypto' &&
                    createKind !== 'whatsapp' &&
                    selectedKeys.length === 0)
                }
                onPress={submitCreate}
              />
              <ActionPill label="Vazgeç" tone="neutral" disabled={createBusy} onPress={resetCreateForm} />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <ChipBar
            options={KIND_OPTIONS}
            value={createKind}
            onChange={(value) => {
              setCreateKind(value);
              setSelectedFields({});
            }}
          />
          {createKind === 'crypto' ? (
            <>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Kripto varlık
                </AppText>
                <ChipBar
                  options={CRYPTO_ASSET_OPTIONS}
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
                  options={CRYPTO_NETWORK_OPTIONS}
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
                Yalnızca ödeme adresi istenir. Kullanıcının ekranına kart düşer; farklı ağdaki adres
                kullanıcı tarafında ve sunucuda reddedilir.
              </InfoBanner>
            </>
          ) : createKind === 'whatsapp' ? (
            <InfoBanner>
              Kullanıcıdan ülke koduyla geçerli bir WhatsApp numarası istenir (8–15 rakam).
              Numara bu talebin beyanında saklanır, bilgi defterine kaydedilmez; gönderildiğinde
              yöneticilere bildirim gider ve Rehber sekmesinde toplanır.
            </InfoBanner>
          ) : (
            <>
              {catalogQuery.loading && !catalogQuery.data ? <LoadingBlock /> : null}
              {catalogQuery.error ? <InfoBanner tone="danger">{catalogQuery.error}</InfoBanner> : null}
              {renderFieldGroups(
                catalogQuery.data?.[createKind as Exclude<keyof InfoRequestCatalog, 'crypto'>] ?? [],
                selectedFields,
                (key) => setSelectedFields((prev) => ({ ...prev, [key]: !prev[key] })),
              )}
            </>
          )}
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Kullanıcıya mesaj (opsiyonel, en fazla {MAX_MESSAGE} karakter)
            </AppText>
            <TextInput
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={MAX_MESSAGE}
              placeholder="Bu bilgiler neden isteniyor? Kullanıcı bu metni talep bildiriminde görür."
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
          <Input
            label="Son tarih (gün, 1-365, opsiyonel)"
            value={dueDays}
            onChangeText={setDueDays}
            keyboardType="number-pad"
            maxLength={3}
            placeholder="14"
          />
          {createKind === 'identity' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Switch value={requireDocs} onValueChange={setRequireDocs} trackColor={{ true: colors.accent }} />
              <AppText variant="caption" color={colors.textSecondary}>
                KYC belgesi de iste (yalnızca kimlik taleplerinde)
              </AppText>
            </View>
          ) : null}
        </View>
      </Sheet>

      <Sheet
        visible={rawTarget !== null}
        title="Ham beyan değerleri"
        subtitle={rawTarget ? `${infoKindLabel(rawTarget.kind)} · ${fmtDateTime(rawTarget.submitted_at)}` : undefined}
        onClose={closeRaw}
        footer={
          rawDetail ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ActionPill label={pdfBusy ? 'PDF…' : 'PDF indir'} icon="document-text-outline" disabled={pdfBusy} onPress={exportRawPdf} />
              <ActionPill label="Kapat" tone="neutral" onPress={closeRaw} />
            </View>
          ) : undefined
        }
      >
        {rawBusy ? <LoadingBlock /> : null}
        {rawError ? <InfoBanner tone="danger">{rawError}</InfoBanner> : null}
        {rawDetail ? (
          <View style={{ gap: spacing.md }}>
            <InfoBanner tone="warning">
              Bu görüntüleme denetim kaydına yazılır. Değerler maskesiz hâliyle kullanıcı tarafından beyan edilmiştir.
            </InfoBanner>
            <SectionCard title="Talep">
              <KeyValueList
                rows={[
                  { label: 'Tür', value: infoKindLabel(rawDetail.request.kind) },
                  { label: 'Durum', value: infoStatusMeta(rawDetail.request.status).label },
                  { label: 'Oluşturma', value: fmtDateTime(rawDetail.request.created_at) },
                  { label: 'Son tarih', value: fmtDateTime(rawDetail.request.due_at) },
                  { label: 'Gönderim', value: fmtDateTime(rawDetail.request.submitted_at ?? rawDetail.submission?.submitted_at) },
                  { label: 'Belge isteniyor', value: rawDetail.request.require_documents ? 'Evet' : 'Hayır' },
                  {
                    label: 'Gönderim',
                    value: `${fmtNumber(rawDetail.request.submission_count ?? 0)} gönderim · rev. ${fmtNumber(
                      rawDetail.request.revision ?? 1,
                    )}${rawDetail.request.last_reopened_at ? ` · yeniden açıldı ${fmtDateTime(rawDetail.request.last_reopened_at)}` : ''}`,
                  },
                  { label: 'Mesaj', value: rawDetail.request.message || '—' },
                ]}
              />
            </SectionCard>
            <SectionCard title="Ham değerler">
              <KeyValueList
                rows={Object.entries(rawDetail.submission?.values ?? {}).map(([key, value]) => {
                  const field =
                    (rawDetail.submission?.catalog ?? []).find((entry) => entry.key === key) ??
                    rawDetail.request.field_catalog.find((entry) => entry.key === key);
                  const isArray = Array.isArray(value);
                  return {
                    label: field ? infoFieldLabel(field) : key,
                    value: isArray ? (
                      <DocThumbs paths={(value as string[]) ?? []} urls={rawUrls} />
                    ) : (
                      infoFieldValueText(value)
                    ),
                  };
                })}
              />
              {rawDetail.submission?.document_kinds?.length ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Eklenen belge türleri: {rawDetail.submission.document_kinds.join(', ')}
                </AppText>
              ) : null}
            </SectionCard>
            {rawDetail.documents?.length ? (
              <SectionCard title={`Talebe yüklenen görseller (${fmtNumber(rawDetail.documents.length)})`}>
                <View style={{ gap: spacing.sm }}>
                  {rawDetail.documents.map((doc) => (
                    <View key={doc.id} style={{ gap: 4 }}>
                      <AppText variant="small" color={colors.textSecondary}>
                        {doc.field_key} · rev. {fmtNumber(doc.revision ?? 0)} ·{' '}
                        {fmtDateTime(doc.registered_at)}
                      </AppText>
                      <DocThumbs paths={[doc.storage_path]} urls={rawUrls} />
                    </View>
                  ))}
                </View>
                {Object.keys(rawUrls).length < rawDetail.documents.length ? (
                  <AppText variant="small" color={colors.muted}>
                    Bazı görseller için bağlantı üretilemedi (kovasına erişim veya dosya kaldırılmış
                    olabilir).
                  </AppText>
                ) : null}
              </SectionCard>
            ) : null}
            {rawDetail.revisions?.length ? (
              <SectionCard title={`Gönderim geçmişi (${fmtNumber(rawDetail.revisions.length)})`}>
                <View style={{ gap: spacing.md }}>
                  {rawDetail.revisions.map((revision) => (
                    <View key={revision.id} style={{ gap: spacing.xs }}>
                      <AppText variant="small" style={{ fontWeight: '600' }}>
                        Revizyon {fmtNumber(revision.revision)} · {fmtDateTime(revision.submitted_at)} ·{' '}
                        {fmtNumber(revision.field_count)} alan
                      </AppText>
                      <KeyValueList
                        rows={Object.entries(revision.values ?? {}).map(([key, value]) => {
                          const field = rawDetail.request.field_catalog.find((entry) => entry.key === key);
                          return {
                            label: field ? infoFieldLabel(field) : key,
                            value: Array.isArray(value)
                              ? infoFieldValueText(value)
                              : (value ?? '—'),
                          };
                        })}
                      />
                    </View>
                  ))}
                  <AppText variant="small" color={colors.muted}>
                    Her gönderim ayrı satırda saklanır; önceki beyanlar silinmez, eksik bilgi
                    istendiğinde aynı talep yeniden açılır.
                  </AppText>
                </View>
              </SectionCard>
            ) : null}
            <SectionCard title="KYC">
              <KeyValueList
                rows={[
                  {
                    label: 'Durum',
                    value: (
                      <StatusBadge
                        label={`${kycStatus(rawDetail.kyc.status).label} · ${fmtNumber((rawDetail.kyc.documents ?? []).length)} belge`}
                        tone={kycStatus(rawDetail.kyc.status).tone}
                      />
                    ),
                  },
                  { label: 'KYC gönderim', value: fmtDateTime(rawDetail.kyc.submitted_at) },
                  { label: 'KYC inceleme', value: fmtDateTime(rawDetail.kyc.reviewed_at) },
                  ...rawDetail.kyc.documents.map((doc, index) => ({
                    label: `Belge ${index + 1}`,
                    value: `${doc.kind}${doc.mime_type ? ` · ${doc.mime_type}` : ''}${doc.uploaded_at ? ` · ${fmtDateTime(doc.uploaded_at)}` : ''}`,
                  })),
                ]}
              />
            </SectionCard>
            <SectionTitle>Admin geçmişi</SectionTitle>
            {rawDetail.admin_note_history.length === 0 ? (
              <AppText variant="small" color={colors.muted}>
                Kayıt yok.
              </AppText>
            ) : (
              rawDetail.admin_note_history.map((entry, index) => (
                <AppText key={`${entry.created_at}-${index}`} variant="small" color={colors.textSecondary}>
                  {fmtDateTime(entry.created_at)} · {entry.actor_username ? `@${entry.actor_username}` : 'sistem'} ·{' '}
                  {entry.action ?? '—'}
                  {entry.note ? ` · ${entry.note}` : ''}
                </AppText>
              ))
            )}
          </View>
        ) : null}
      </Sheet>

      <ReasonSheet
        visible={action !== null}
        title={action === 'accept' ? 'Talebi kabul et' : action === 'reject' ? 'Talebi reddet' : 'Talebi iptal et'}
        description={
          action === 'cancel'
            ? 'Kullanıcı yanıt vermedi; talep iptal edilir. İsteğe bağlı bir gerekçe yazılabilir.'
            : 'Karar kullanıcıya bildirilir. Kabul/ret notu en az 3 karakter olmalıdır (boş bırakılabilir).'
        }
        reason={actionNote}
        onChangeReason={setActionNote}
        confirmLabel={action === 'accept' ? 'Kabul et' : action === 'reject' ? 'Reddet' : 'İptal et'}
        danger={action === 'reject' || action === 'cancel'}
        busy={actionBusy}
        error={actionError}
        reasonLabel="Not / gerekçe (opsiyonel)"
        onCancel={() => {
          if (actionBusy) return;
          setAction(null);
          setActionTarget(null);
          setActionError(null);
        }}
        onConfirm={runAction}
      />
      <InfoFieldCatalogSheet visible={catalogOpen} onClose={() => setCatalogOpen(false)} />

      {reopenTarget ? (
        <ReopenSheet
          row={reopenTarget}
          onClose={() => {
            if (actionBusy) return;
            setReopenTarget(null);
          }}
          onDone={(message) => {
            setReopenTarget(null);
            setNotice(message);
            query.reload();
          }}
        />
      ) : null}
    </View>
  );
}

/** Görsel yollarını imzalı bağlantıyla küçük kare olarak basar. */
function DocThumbs({ paths, urls }: { paths: string[]; urls: Record<string, string> }) {
  if (paths.length === 0) {
    return (
      <AppText variant="small" color={colors.muted}>
        Görsel yok
      </AppText>
    );
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
      {paths.map((path) => (
        <View
          key={path}
          style={{
            width: 92,
            height: 92,
            borderRadius: radius.md,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          }}
        >
          {urls[path] ? (
            <Image source={{ uri: urls[path] }} style={{ width: 92, height: 92 }} resizeMode="cover" />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4, gap: 2 }}>
              <Ionicons name="image-outline" size={20} color={colors.muted} />
              <AppText variant="small" color={colors.muted} style={{ fontSize: 9, textAlign: 'center' }}>
                bağlantı yok
              </AppText>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * Eksik bilgi akışı: talebi iptal etmeden pending'e çevirir. Kullanıcının
 * gönderdiği değerler sunucuda durduğu için form dolu açılır; yönetici yalnız
 * eksik alanı işaretler, yeni alan ekler veya alan düşürür.
 */
function ReopenSheet({
  row,
  onClose,
  onDone,
}: {
  row: InfoRequestRow;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const loadCatalog = useCallback(() => fetchInfoRequestCatalog(), []);
  const catalog = useAdminQuery(loadCatalog, true);
  const [note, setNote] = useState('');
  const [dueDays, setDueDays] = useState('7');
  const [removed, setRemoved] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = row.field_catalog ?? [];
  const keepMap: Record<string, boolean> = {};
  for (const field of current) keepMap[field.key] = !removed[field.key];
  const currentKeys = new Set(current.map((field) => field.key.toLowerCase()));
  const pool = (catalog.data?.[row.kind as keyof InfoRequestCatalog] ?? []).filter(
    (field) => !currentKeys.has(field.key.toLowerCase()),
  );
  const addFields = Object.keys(added).filter((key) => added[key]);
  const removeFields = Object.keys(removed).filter((key) => removed[key]);
  const nextCount = current.length - removeFields.length + addFields.length;
  const locked = (field: InfoFieldDef) => field.required;

  const submit = async () => {
    if (note.trim().length < 3) {
      setError('Kullanıcıya yazacağın açıklama en az 3 karakter olmalı.');
      return;
    }
    if (nextCount === 0) {
      setError('Talepte en az bir alan kalmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reopenInfoRequest({
        requestId: row.id,
        note,
        addFields,
        removeFields,
        dueDays: dueDays ? Number(dueDays) : null,
      });
      onDone(
        addFields.length
          ? `Talep yeniden açıldı: ${fmtNumber(addFields.length)} yeni alan eklendi, ${fmtNumber(removeFields.length)} alan düşürüldü. Kullanıcıya bildirim gitti; gönderdiği değerler formda duruyor.`
          : 'Talep yeniden açıldı; kullanıcıya bildirim gitti ve gönderdiği değerler formda korundu.',
      );
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      title="Eksik bilgi iste (talebi yeniden aç)"
      subtitle={`${infoKindLabel(row.kind)} · ${fmtDateTime(row.submitted_at ?? row.created_at)} gönderimi`}
      onClose={busy ? () => undefined : onClose}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <ActionPill
              label={busy ? 'Gönderiliyor…' : 'Kullanıcıdan yeniden iste'}
              icon="refresh"
              disabled={busy}
              onPress={() => void submit()}
            />
            <ActionPill label="Vazgeç" tone="neutral" disabled={busy} onPress={onClose} />
          </View>
        </View>
      }
    >
      <View style={{ gap: spacing.md }}>
        <InfoBanner tone="info">
          Bu işlem talebi reddetmez: beyan edilen değerler korunur, kullanıcı formu dolu ve
          düzenlenebilir açar. Sadece işaretlediğin eksik/yeni alanlar istenir ve kullanıcıya
          “eksik bilgi” bildirimi gider.
        </InfoBanner>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Kullanıcıya not (zorunlu, en fazla {MAX_REOPEN_NOTE} karakter)
          </AppText>
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={MAX_REOPEN_NOTE}
            placeholder="Örn: IBAN okunmuyor, adres eksik. Lütfen adresi tam yaz ve IBAN'ı tekrar gönder."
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
            {fmtNumber(note.length)}/{MAX_REOPEN_NOTE}
          </AppText>
        </View>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Yeni yanıt süresi
          </AppText>
          <ChipBar options={DUE_OPTIONS} value={dueDays} onChange={setDueDays} scroll={false} />
        </View>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Düşürmek istemediğin alanı işaretle (* zorunlu alanlar kaldırılamaz)
          </AppText>
          <ToggleList
            fields={current}
            isOn={(key) => keepMap[key]}
            lockKeys={locked}
            onToggle={(key) => setRemoved((prev) => ({ ...prev, [key]: !prev[key] }))}
          />
        </View>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Kataloğun geri kalanından yeni alan ekle
          </AppText>
          {catalog.loading && !catalog.data ? <LoadingBlock label="Katalog yükleniyor…" /> : null}
          {catalog.error ? <InfoBanner tone="danger">{catalog.error}</InfoBanner> : null}
          {pool.length === 0 && catalog.data ? (
            <AppText variant="small" color={colors.muted}>
              Katalogda bu talepte olmayan alan yok. Alan kataloğundan yeni alan ekleyip tekrar
              dene.
            </AppText>
          ) : null}
          <ToggleList
            fields={pool}
            isOn={(key) => Boolean(added[key])}
            onToggle={(key) => setAdded((prev) => ({ ...prev, [key]: !prev[key] }))}
          />
        </View>
        <AppText variant="small" color={colors.muted}>
          {fmtNumber(current.length)} alan · {fmtNumber(addFields.length)} yeni ·{' '}
          {fmtNumber(removeFields.length)} düşürülecek · talep {fmtNumber(nextCount)} alanla açılır
          (en fazla 24).
        </AppText>
      </View>
    </Sheet>
  );
}

const DUE_OPTIONS = [
  { value: '7', label: '7 gün' },
  { value: '14', label: '14 gün' },
  { value: '30', label: '30 gün' },
  { value: '', label: 'Süre yok' },
];

function renderFieldGroups(
  fields: InfoFieldDef[],
  selected: Record<string, boolean>,
  onToggle: (key: string) => void,
) {
  return <ToggleList fields={fields} isOn={(key) => Boolean(selected[key])} onToggle={onToggle} />;
}

/** Bölümlenmiş alan işaretleme listesi (talep açma, yeniden açma ve katalog). */
function ToggleList({
  fields,
  isOn,
  onToggle,
  lockKeys,
  trailing,
}: {
  fields: InfoFieldDef[];
  isOn: (key: string) => boolean;
  onToggle: (key: string) => void;
  lockKeys?: (field: InfoFieldDef) => boolean;
  trailing?: (field: InfoFieldDef) => string | null;
}) {
  const groups = new Map<string, InfoFieldDef[]>();
  for (const field of fields) {
    const list = groups.get(field.group) ?? [];
    list.push(field);
    groups.set(field.group, list);
  }
  return (
    <>
      {Array.from(groups.entries()).map(([group, list]) => (
        <View key={group} style={{ gap: spacing.xs, marginBottom: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {infoGroupLabel(group)}
          </AppText>
          {list.map((field) => {
            const checked = isOn(field.key);
            const locked = Boolean(lockKeys?.(field));
            const hint = trailing?.(field) ?? null;
            return (
              <Pressable
                key={field.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled: locked }}
                disabled={locked}
                onPress={() => onToggle(field.key)}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingVertical: spacing.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                    opacity: locked ? 0.55 : 1,
                  },
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={checked ? colors.accent : colors.muted}
                />
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body">
                    {infoFieldLabel(field)}
                    {field.required ? ' *' : ''}
                  </AppText>
                  {hint ? (
                    <AppText variant="small" color={colors.muted}>
                      {hint}
                    </AppText>
                  ) : null}
                </View>
                <AppText variant="small" color={colors.muted}>
                  {field.key}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
    </>
  );
}
