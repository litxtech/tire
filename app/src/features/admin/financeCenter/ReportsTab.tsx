import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdminQuery } from '@/features/admin/hooks';
import { fcRpc, logFinanceAction, type Rec } from './api';
import { fDate, fText, FieldInput, ListRow, RefreshPill, TonePill, type FinanceTabProps } from './common';
import { archiveReportPdf, generateReportPdf, loadArchivedReportFile, printPdfFile, sharePdfFile } from './media';
import { reportFilename, type MobileReportDoc } from './pdf';
import { archiveKindFor, gatherMobileReport, MOBILE_REPORT_KINDS } from './reportBuilder';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, LoadingBlock, Pager, SectionCard, SectionTitle } from '@/features/admin/ui';

const ARCHIVE_LIMIT = 25;

interface GeneratedResult {
  doc: MobileReportDoc;
  level: string;
  filename: string;
  uri: string;
  base64: string;
  pages: number;
  archiveId: string | null;
  archiveError: string | null;
}

export function ReportsTab({ state, adminName, canExport }: FinanceTabProps & { canExport: boolean }) {
  const [kind, setKind] = useState('overview');
  const [pairA, setPairA] = useState('');
  const [pairB, setPairB] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedResult | null>(null);

  const [archiveKind, setArchiveKind] = useState('');
  const [archiveOffset, setArchiveOffset] = useState(0);
  const archiveKey = JSON.stringify([archiveKind, archiveOffset]);

  const archive = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_list_reports', {
          p_from: null,
          p_to: null,
          p_kind: archiveKind || null,
          p_limit: ARCHIVE_LIMIT,
          p_offset: archiveOffset,
        }),
      [archiveKey],
    ),
  );

  useEffect(() => {
    logFinanceAction('view_report_archive', 'finance_center', null, { section: 'reports' });
  }, []);

  const selectedKind = MOBILE_REPORT_KINDS.find((k) => k.key === kind) ?? MOBILE_REPORT_KINDS[0];

  const generate = async () => {
    if (!canExport) {
      setError('Rapor oluşturmak için finance.center.export yetkisi gerekir.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const doc = await gatherMobileReport({ state, adminName }, kind, pairA.trim(), pairB.trim());
      const pdf = await generateReportPdf(doc);
      const filename = reportFilename(doc);
      const archived = await archiveReportPdf(doc, filename, pdf.base64, {
        hour_from: state.hourFrom || null,
        hour_to: state.hourTo || null,
        filters: {
          search: state.search || null,
          user_id: state.userId || null,
          txn_id: state.txnId || null,
          call_id: state.callId || null,
          txn_type: state.txnType || null,
          currency: state.currency || null,
          country: state.country || null,
          platform: state.platform || null,
          provider: state.provider || null,
          status: state.status || null,
          agency_id: state.agencyId || null,
        },
        pair_a: kind === 'user_pair_calls' ? pairA.trim() : null,
        pair_b: kind === 'user_pair_calls' ? pairB.trim() : null,
        admin_name: adminName,
        source: 'mobile',
      });
      const archiveId = archived.report?.id ? String(archived.report.id) : null;
      setResult({
        doc,
        level: selectedKind.label,
        filename,
        uri: pdf.uri,
        base64: pdf.base64,
        pages: pdf.numberOfPages,
        archiveId,
        archiveError: archived.error,
      });
      logFinanceAction('generate_report', 'finance_reports', archiveId, {
        report_kind: doc.kind,
        archive_kind: archiveKindFor(doc.kind),
        filename,
        pages: pdf.numberOfPages,
        source: 'mobile',
      });
      setMessage(archived.error ? `PDF oluşturuldu ancak arşivlenemedi: ${archived.error}` : 'PDF oluşturuldu ve arşive kaydedildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rapor oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!result) return;
    setActionBusy('share');
    setError(null);
    setMessage(null);
    try {
      await sharePdfFile(result.uri, `${result.level} PDF paylaş`);
      logFinanceAction('share_report', 'finance_reports', result.archiveId, {
        filename: result.filename,
        report_kind: result.doc.kind,
        method: 'native_file_share',
        source: 'mobile',
      });
      setMessage('Gerçek PDF dosyası paylaşım ekranına aktarıldı. WhatsApp yüklüyse seçeneklerde görünür.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF paylaşılamadı.');
    } finally {
      setActionBusy(null);
    }
  };

  const print = async () => {
    if (!result) return;
    setActionBusy('print');
    setError(null);
    setMessage(null);
    try {
      await printPdfFile(result.uri);
      logFinanceAction('print_report', 'finance_reports', result.archiveId, {
        filename: result.filename,
        report_kind: result.doc.kind,
        source: 'mobile',
      });
      setMessage('Yazdırma ekranı açıldı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF yazdırılamadı.');
    } finally {
      setActionBusy(null);
    }
  };

  const archiveAction = async (row: Rec, action: 'share' | 'print') => {
    const id = String(row.id);
    if (!canExport) {
      setError('Arşivden rapor indirmek/paylaşmak için finance.center.export yetkisi gerekir.');
      return;
    }
    setActionBusy(`${id}-${action}`);
    setError(null);
    setMessage(null);
    try {
      if (String(row.format) !== 'pdf') {
        throw new Error('Mobil cihazda yalnızca PDF formatındaki arşiv raporları paylaşılabilir/yazdırılabilir.');
      }
      const filename = fText(row.filename);
      const uri = await loadArchivedReportFile(id, filename);
      if (action === 'print') {
        await printPdfFile(uri);
        logFinanceAction('print_report', 'finance_reports', id, { filename, report_kind: row.report_kind, source: 'archive', method: 'mobile_print' });
        setMessage('Yazdırma ekranı açıldı.');
      } else {
        await sharePdfFile(uri, `${fText(row.title ?? 'SigoChat Finansal Rapor')} paylaş`);
        logFinanceAction('share_report', 'finance_reports', id, { filename, report_kind: row.report_kind, source: 'archive', method: 'native_file_share' });
        setMessage('Arşivdeki gerçek PDF dosyası paylaşım ekranına aktarıldı.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arşiv raporu işlenemedi.');
    } finally {
      setActionBusy(null);
    }
  };

  const archiveRows = (archive.data?.rows ?? []) as Rec[];

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Raporlar gerçek, indirilebilir ve yazdırılabilir PDF belgesi olarak üretilir (logo, başlık, oluşturma tarihi, aralık, saat dilimi, özet kartları, grafikler, detay tabloları, toplamlar, sayfa numaraları ve oluşturan admin adı ile). Paylaşımda bağlantı değil, gerçek PDF dosyası iOS/Android paylaşım ekranına aktarılır; WhatsApp yüklüyse seçeneklerde görünür.
      </InfoBanner>

      {!canExport ? (
        <InfoBanner tone="warning">
          Dışa aktarma yetkisi gerekli: Rapor oluşturmak, indirmek, yazdırmak veya paylaşmak için finance.center.export yetkisi gerekir. Arşiv listesini görüntüleyebilirsiniz.
        </InfoBanner>
      ) : null}

      <SectionTitle>PDF raporu oluştur</SectionTitle>
      <SectionCard
        title="Rapor türü"
        subtitle={`Rapor aralığı: ${state.from} – ${state.to} · Saat dilimi: ${state.timezone} · Oluşturan admin: ${adminName}`}
      >
        <ChipBar options={MOBILE_REPORT_KINDS.map((k) => ({ value: k.key, label: k.label }))} value={kind} onChange={setKind} />
        <AppText variant="small" color={colors.textSecondary}>
          {selectedKind.description}
        </AppText>
        {kind === 'user_pair_calls' ? (
          <>
            <FieldInput label="Kullanıcı A (profil UUID)" value={pairA} onChangeText={setPairA} placeholder="uuid" />
            <FieldInput label="Kullanıcı B (profil UUID)" value={pairB} onChangeText={setPairB} placeholder="uuid" />
            <AppText variant="small" color={colors.muted}>
              İki kullanıcı arasındaki tüm görüşmeler (yalnızca metadata ve finansal hareketler) listelenir; rapor oluşturma denetim kaydına yazılır.
            </AppText>
          </>
        ) : null}
        <Button
          label={busy ? 'PDF oluşturuluyor…' : 'PDF Oluştur'}
          variant="primary"
          loading={busy}
          disabled={busy || !canExport}
          onPress={() => void generate()}
        />
        {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
        {message ? <InfoBanner>{message}</InfoBanner> : null}
      </SectionCard>

      {result ? (
        <SectionCard title="Oluşturulan PDF" subtitle={result.filename}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <TonePill label={result.level} tone="accent" />
            <TonePill label={`${result.pages} sayfa`} tone="neutral" />
            <TonePill
              label={result.archiveId ? 'Arşive kaydedildi' : 'Arşivlenemedi'}
              tone={result.archiveId ? 'success' : 'warning'}
            />
          </View>
          <AppText variant="small" color={colors.textSecondary}>
            Aralık: {result.doc.fromDate} – {result.doc.toDate} · {result.doc.timezone} · Oluşturan: {result.doc.adminName} · Dosya boyutu: {Math.round((result.base64.length * 3) / 4 / 1024)} KB
          </AppText>
          {result.archiveError ? (
            <AppText variant="small" color={colors.warning}>Arşiv uyarısı: {result.archiveError}</AppText>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Button
              label={actionBusy === 'share' ? 'Paylaşım açılıyor…' : 'WhatsApp / Paylaş'}
              variant="primary"
              loading={actionBusy === 'share'}
              disabled={Boolean(actionBusy)}
              onPress={() => void share()}
            />
            <Button
              label={actionBusy === 'print' ? 'Yazdırma açılıyor…' : 'Yazdır'}
              variant="secondary"
              loading={actionBusy === 'print'}
              disabled={Boolean(actionBusy)}
              onPress={() => void print()}
            />
          </View>
        </SectionCard>
      ) : null}

      <SectionTitle>Rapor arşivi</SectionTitle>
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...MOBILE_REPORT_KINDS.map((k) => ({ value: k.archiveKind, label: k.label }))]}
        value={archiveKind}
        onChange={(value) => {
          setArchiveKind(value);
          setArchiveOffset(0);
        }}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={archive.reload} loading={archive.loading} />
      </View>
      {archive.loading && !archive.data ? <LoadingBlock label="Rapor arşivi yükleniyor…" /> : null}
      {archive.error && !archive.data ? <ErrorBlock message={archive.error} onRetry={archive.reload} /> : null}
      {archive.data ? (
        <>
          <SectionCard>
            {archiveRows.length === 0 ? (
              <EmptyBlock title="Arşivde rapor yok" hint="Oluşturulan her PDF raporu burada güvenli biçimde saklanır." />
            ) : null}
            {archiveRows.map((row) => {
              const id = String(row.id);
              const isPdf = String(row.format) === 'pdf';
              return (
                <ListRow
                  key={id}
                  title={fText(row.title)}
                  subtitle={`${fDate(row.created_at)} · ${fText(row.created_by_name)} (${fText(row.created_by_role)}) · ${fText(row.report_kind)} · ${String(row.format ?? '').toUpperCase()} · ${fText(row.from_date)} – ${fText(row.to_date)} · ${fText(row.timezone)}\nDosya: ${fText(row.filename)} · ${row.size_bytes ? `${Math.max(1, Math.round(Number(row.size_bytes) / 1024))} KB` : '—'}`}
                  right={
                    <View style={{ gap: 4 }}>
                      <TonePill label={String(row.format ?? '').toUpperCase()} tone={isPdf ? 'accent' : 'neutral'} />
                      <Button
                        label={actionBusy === `${id}-share` ? '…' : 'Paylaş'}
                        variant="secondary"
                        disabled={Boolean(actionBusy) || !canExport || !isPdf}
                        onPress={() => void archiveAction(row, 'share')}
                      />
                      <Button
                        label={actionBusy === `${id}-print` ? '…' : 'Yazdır'}
                        variant="secondary"
                        disabled={Boolean(actionBusy) || !canExport || !isPdf}
                        onPress={() => void archiveAction(row, 'print')}
                      />
                    </View>
                  }
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(archive.data.total_count ?? 0)} limit={ARCHIVE_LIMIT} offset={archiveOffset} onChange={setArchiveOffset} />
          {archive.data.note ? (
            <AppText variant="small" color={colors.textSecondary}>{fText(archive.data.note)}</AppText>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
