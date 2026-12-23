import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Modal, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { supabase } from '@/services/supabase';
import { adminErrorMessage, adminRpc } from '../api';
import { fmtDateTime } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  SectionCard,
  StatusBadge,
} from '../ui';
import { ActionSheet } from './common';
import {
  CHECKLIST_LABEL,
  DOC_KIND,
  DOC_STATUS,
  statusMeta,
  VERIFICATION,
} from './labels';
import type {
  AgencyDocumentRow,
  AgencyVerificationOverview,
  FlatAgencyDocument,
} from './types';

const BUCKET = 'agency-documents';

export function docKindLabel(kind: string): string {
  return DOC_KIND[kind] ?? kind;
}

function docSize(bytes: number | null | undefined): string {
  if (!bytes) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Başvurunun jsonb aynasındaki kayıtlar. Elle doldurulmuş eski başvurular
 * dosya yolu taşımadığı için burada sessizce atlanır; ham değer zaten
 * "Ek alanlar" satırında gösterilir.
 */
export function flattenApplicationDocuments(raw: unknown): FlatAgencyDocument[] {
  const list = (raw as { documents?: unknown } | null)?.documents;
  if (!Array.isArray(list)) return [];
  const out: FlatAgencyDocument[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const path =
      typeof row.path === 'string'
        ? row.path
        : typeof row.storage_path === 'string'
          ? row.storage_path
          : null;
    if (!path) continue;
    out.push({
      id: typeof row.document_id === 'string' ? row.document_id : null,
      kind: typeof row.kind === 'string' ? row.kind : 'other',
      path,
      mime_type: typeof row.mime_type === 'string' ? row.mime_type : null,
      size_bytes: typeof row.size_bytes === 'number' ? row.size_bytes : null,
      status: typeof row.document_status === 'string' ? row.document_status : null,
      note: typeof row.review_note === 'string' ? row.review_note : null,
      created_at: typeof row.created_at === 'string' ? row.created_at : null,
    });
  }
  return out;
}

export function flattenAgencyDocuments(rows: AgencyDocumentRow[] | undefined): FlatAgencyDocument[] {
  return (rows ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    path: row.storage_path,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    status: row.document_status,
    note: row.review_note,
    created_at: row.created_at,
  }));
}

/**
 * Belgeler özel kovadadır; yönetici ancak kısa ömürlü imzalı bağlantıyla
 * görebilir. Bağlantılar tek geçişte üretilir, liste yenilendiğinde
 * yalnızca yeni yollar için istek atılır.
 */
function useDocumentUrls(paths: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const signature = paths.join('|');

  useEffect(() => {
    let cancelled = false;
    const missing = signature ? signature.split('|').filter((path) => path && !urls[path]) : [];
    if (missing.length === 0) return;
    (async () => {
      const pairs = await Promise.all(
        missing.map(async (path) => {
          const { data, error: signError } = await supabase.storage
            .from(BUCKET)
            .createSignedUrl(path, 600);
          if (signError || !data) return null;
          return [path, data.signedUrl] as const;
        })
      );
      if (cancelled) return;
      const next: Record<string, string> = {};
      let failed = 0;
      for (const pair of pairs) {
        if (pair) next[pair[0]] = pair[1];
        else failed += 1;
      }
      setUrls((prev) => ({ ...prev, ...next }));
      setError(failed > 0 ? 'Bazı belge bağlantıları oluşturulamadı.' : null);
    })().catch(() => {
      if (!cancelled) setError('Belge bağlantıları oluşturulamadı.');
    });
    return () => {
      cancelled = true;
    };
    // urls bilinçli olarak bağımlılık dışında: yoksa sonsuz döngü oluşur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return { urls, error };
}

interface DocumentListProps {
  documents: FlatAgencyDocument[];
  emptyHint: string;
  canReview?: boolean;
  busyId?: string | null;
  onReview?: (doc: FlatAgencyDocument, status: 'accepted' | 'rejected') => void;
}

export function DocumentList({ documents, emptyHint, canReview, busyId, onReview }: DocumentListProps) {
  const paths = useMemo(() => documents.map((doc) => doc.path), [documents]);
  const { urls, error } = useDocumentUrls(paths);
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null);

  if (documents.length === 0) {
    return (
      <AppText variant="caption" color={colors.textSecondary}>
        {emptyHint}
      </AppText>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {error ? <InfoBanner tone="warning">{error}</InfoBanner> : null}
      {documents.map((doc, index) => {
        const url = urls[doc.path];
        const label = docKindLabel(doc.kind);
        const isImage = (doc.mime_type ?? '').startsWith('image/');
        const meta = doc.status ? statusMeta(DOC_STATUS, doc.status) : null;
        return (
          <View
            key={doc.id ?? `${doc.path}-${index}`}
            style={{
              backgroundColor: colors.surfaceStrong,
              borderRadius: radius.md,
              padding: spacing.sm,
              gap: spacing.xs,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="caption" style={{ flex: 1, fontWeight: '600' }}>
                {label}
              </AppText>
              {meta ? <StatusBadge label={meta.label} tone={meta.tone} /> : null}
            </View>
            <AppText variant="small" color={colors.muted} numberOfLines={2}>
              {[doc.mime_type, docSize(doc.size_bytes), doc.created_at ? fmtDateTime(doc.created_at) : null]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
            {doc.note ? (
              <AppText variant="small" color={colors.textSecondary}>
                Not: {doc.note}
              </AppText>
            ) : null}
            {isImage ? (
              url ? (
                <Pressable
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`${label} tam ekran`}
                  onPress={() => setPreview({ url, label })}
                >
                  <Image
                    source={{ uri: url }}
                    style={{
                      width: '100%',
                      aspectRatio: 1.5,
                      borderRadius: radius.sm,
                      backgroundColor: colors.surface,
                    }}
                    contentFit="cover"
                    transition={120}
                  />
                </Pressable>
              ) : (
                <View
                  style={{
                    width: '100%',
                    aspectRatio: 1.5,
                    borderRadius: radius.sm,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="small" color={colors.muted}>
                    Bağlantı hazırlanıyor…
                  </AppText>
                </View>
              )
            ) : url ? (
              <ActionPill
                label="Belgeyi aç"
                icon="document-outline"
                tone="neutral"
                onPress={() => void Linking.openURL(url).catch(() => undefined)}
              />
            ) : null}
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {doc.path}
            </AppText>
            {canReview && onReview && doc.id ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {doc.status !== 'accepted' ? (
                  <ActionPill
                    label="Kabul et"
                    icon="checkmark-circle"
                    disabled={busyId === doc.id}
                    onPress={() => onReview(doc, 'accepted')}
                  />
                ) : null}
                {doc.status !== 'rejected' ? (
                  <ActionPill
                    label="Reddet"
                    icon="close-circle"
                    tone="danger"
                    disabled={busyId === doc.id}
                    onPress={() => onReview(doc, 'rejected')}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}

      <Modal visible={preview !== null} transparent animationType="fade" onRequestClose={() => setPreview(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.9)',
            justifyContent: 'center',
            padding: spacing.md,
            gap: spacing.sm,
          }}
        >
          {preview ? (
            <>
              <Image
                source={{ uri: preview.url }}
                style={{ width: '100%', height: '80%', borderRadius: radius.md }}
                contentFit="contain"
                transition={120}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="caption" style={{ color: colors.surface, flex: 1 }}>
                  {preview.label}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  onPress={() => setPreview(null)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: spacing.md,
                    minHeight: 40,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceStrong,
                  }}
                >
                  <Ionicons name="close" size={16} color={colors.text} />
                  <AppText variant="caption">Kapat</AppText>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

/**
 * Ajans doğrulama kartı: eksik belgeler, belge kararları ve ödeme hesabı
 * durumu. Veri kaynağı ajans paneliyle birebir aynı RPC'dir; kabul/ret
 * kararı denetim kaydına yazar ve ajans sahibine bildirilir.
 */
export function AgencyVerificationSection({
  agencyId,
  canReview,
  onChanged,
}: {
  agencyId: string;
  canReview: boolean;
  onChanged: () => void;
}) {
  const load = useMemo(
    () => () => adminRpc<AgencyVerificationOverview>('agency_verification_overview', { p_agency_id: agencyId }),
    [agencyId]
  );
  const query = useAdminQuery(load);
  const [target, setTarget] = useState<{ doc: FlatAgencyDocument; status: 'accepted' | 'rejected' } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const overview = query.data;
  const documents = useMemo(() => flattenAgencyDocuments(overview?.documents), [overview]);

  const decide = async () => {
    if (!target?.doc.id) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_review_agency_document', {
        p_document_id: target.doc.id,
        p_status: target.status,
        p_note: reason.trim() || null,
      });
      setNotice(
        target.status === 'accepted'
          ? 'Belge kabul edildi; ajans sahibine bildirildi.'
          : 'Belge reddedildi; gerekçe ajans sahibine bildirildi.'
      );
      setTarget(null);
      setReason('');
      await query.reload();
      onChanged();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionCard
        title="Doğrulama ve belgeler"
        subtitle="Ajans paneliyle aynı kaynak: agency_verification_overview."
        right={
          overview ? (
            <StatusBadge {...statusMeta(VERIFICATION, overview.verification_status)} />
          ) : null
        }
      >
        {query.loading && !overview ? <LoadingBlock /> : null}
        {query.error && !overview ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {notice ? (
          <AppText variant="small" color={colors.success}>
            {notice}
          </AppText>
        ) : null}
        {overview ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {(overview.checklist ?? []).map((item) => (
                <StatusBadge
                  key={item.key}
                  label={`${item.done ? '✓' : '•'} ${CHECKLIST_LABEL[item.key] ?? item.key}`}
                  tone={item.done ? 'success' : 'warning'}
                />
              ))}
            </View>
            {overview.missing_kinds.length > 0 ? (
              <InfoBanner tone="warning">
                Eksik belge türleri: {overview.missing_kinds.map(docKindLabel).join(', ')}
              </InfoBanner>
            ) : null}
            <DocumentList
              documents={documents}
              emptyHint="Bu ajans için kayıtlı belge yok."
              canReview={canReview}
              busyId={target?.doc.id ?? null}
              onReview={(doc, status) => {
                setError(null);
                setReason('');
                setTarget({ doc, status });
              }}
            />
          </>
        ) : null}
      </SectionCard>

      {overview ? (
        <SectionCard
          title="Ödeme hesapları"
          subtitle="Yalnızca doğrulanmış ve etkin hesap varsayılan yapılabilir; ham IBAN gösterilmez."
        >
          {overview.payout_profiles.length === 0 ? (
            <AppText variant="caption" color={colors.textSecondary}>
              Ajans ödeme hesabı tanımlamamış; ödeme talebi oluşturamaz.
            </AppText>
          ) : (
            <KeyValueList
              rows={overview.payout_profiles.map((profile) => ({
                label: `${profile.payout_method} · ${profile.currency_code}${profile.is_default ? ' · varsayılan' : ''}`,
                value: (
                  <View style={{ gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                      <StatusBadge {...statusMeta(VERIFICATION, profile.verification_status)} />
                      <AppText variant="small" color={colors.muted}>
                        {profile.account_holder_name}
                        {!profile.active ? ' · pasif' : ''}
                      </AppText>
                    </View>
                    <AppText variant="small" color={colors.muted}>
                      {[
                        profile.provider_reference_masked,
                        profile.country_code,
                        profile.review_note,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </AppText>
                  </View>
                ),
              }))}
            />
          )}
        </SectionCard>
      ) : null}

      <ActionSheet
        visible={target !== null}
        title={target?.status === 'accepted' ? 'Belgeyi kabul et' : 'Belgeyi reddet'}
        subtitle={target ? docKindLabel(target.doc.kind) : undefined}
        description="Karar ajans sahibine bildirim olarak iletilir ve dosya kaydı korunur."
        confirmLabel={target?.status === 'accepted' ? 'Kabul et' : 'Reddet'}
        danger={target?.status === 'rejected'}
        busy={busy}
        error={error}
        reasonRequired={target?.status === 'rejected'}
        reason={reason}
        onChangeReason={setReason}
        onCancel={() => {
          if (!busy) setTarget(null);
        }}
        onConfirm={() => void decide()}
      />
    </>
  );
}
