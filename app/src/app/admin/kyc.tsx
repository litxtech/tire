import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  adminErrorMessage,
  type KycDetail,
  type KycDocumentRow,
  type KycRow,
  type Paged,
  type UserRow,
} from '@/features/admin/api';
import { fmtDateTime, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { kycStatus } from '@/features/admin/labels';
import { ManualKycSheet } from '@/features/admin/ManualKycSheet';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';
import { supabase } from '@/services/supabase';

const LIMIT = 25;
const FETCH_LIMIT = 100;

const GROUPS = [
  { value: 'pending', label: 'Bekleyenler' },
  { value: 'verified', label: 'Doğrulananlar' },
  { value: 'unverified', label: 'Doğrulanmayanlar' },
  { value: 'all', label: 'Tümü' },
];

/** "Doğrulanmayanlar" üç ayrı durumu kapsar; sunucu tek durum süzgeci alır. */
const GROUP_STATUSES: Record<string, string[]> = {
  pending: ['pending'],
  verified: ['verified'],
  unverified: ['required', 'rejected', 'resubmission_required'],
  all: [],
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Bekliyor',
  verified: 'Doğrulandı',
  rejected: 'Reddedildi',
  resubmission_required: 'Yeniden gönderim',
  required: 'Gerekli',
};

const DOC_LABEL: Record<string, string> = {
  id_front: 'Kimlik / pasaport – ön yüz',
  id_back: 'Kimlik / pasaport – arka yüz',
  selfie: 'Selfie',
  address_proof: 'Adres belgesi',
  other: 'Diğer belge',
};

function genderLabel(value: string | null | undefined): string {
  if (value === 'female') return 'Kadın';
  if (value === 'male') return 'Erkek';
  return '—';
}

function sortRows(rows: KycRow[]): KycRow[] {
  return [...rows].sort((a, b) => {
    const left = a.submitted_at ? Date.parse(a.submitted_at) : 0;
    const right = b.submitted_at ? Date.parse(b.submitted_at) : 0;
    return right - left;
  });
}

export default function AdminKycScreen() {
  const { has } = useAdmin();
  const params = useLocalSearchParams<{ user_id?: string }>();
  const initial = typeof params.user_id === 'string' ? params.user_id : null;
  const [group, setGroup] = useState('pending');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(initial);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualUser, setManualUser] = useState<UserRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const term = debounced.trim();
  const canSearchUsers = has('users.view');
  const openManual = (user: UserRow | null = null) => {
    setNotice(null);
    setManualUser(user);
    setManualOpen(true);
  };

  const userSearch = useAdminQuery(
    useCallback(
      () =>
        term.length < 2 || !canSearchUsers
          ? Promise.resolve({
              rows: [] as UserRow[],
              total: 0,
              limit: 8,
              offset: 0,
            })
          : adminRpc<Paged<UserRow>>('admin_list_users', {
              p_search: term,
              p_limit: 8,
              p_offset: 0,
            }),
      [term, canSearchUsers]
    ),
    canSearchUsers
  );

  const load = useCallback(
    async (): Promise<Paged<KycRow>> => {
      const statuses = GROUP_STATUSES[group] ?? [];
      const requests = statuses.length
        ? statuses.map((status) =>
            adminRpc<Paged<KycRow>>('admin_list_kyc', {
              p_status: status,
              p_search: debounced || null,
              p_limit: FETCH_LIMIT,
              p_offset: 0,
            })
          )
        : [
            adminRpc<Paged<KycRow>>('admin_list_kyc', {
              p_status: null,
              p_search: debounced || null,
              p_limit: FETCH_LIMIT,
              p_offset: 0,
            }),
          ];
      const pages = await Promise.all(requests);
      const rows = sortRows(pages.flatMap((page) => page.rows ?? []));
      return {
        total: rows.length,
        limit: LIMIT,
        offset,
        rows: rows.slice(offset, offset + LIMIT),
      };
    },
    [group, debounced, offset]
  );
  const query = useAdminQuery(load);

  return (
    <AdminPage>
      <AdminHeader
        title="Kimlik Doğrulama"
        subtitle="KYC kuyruğu, belgeler ve kararlar tek ekranda"
      />
      <View style={{ flex: 1, gap: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı adı, ad, e-posta, hesap no veya ID ara"
        />
        <ChipBar
          options={GROUPS}
          value={group}
          style={{ flexGrow: 0 }}
          onChange={(value) => {
            setGroup(value);
            setOffset(0);
          }}
        />

        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
          {notice ? <InfoBanner>{notice}</InfoBanner> : null}
          {term.length >= 2 && canSearchUsers ? (
            <SectionCard
              title="Kullanıcı arama"
              subtitle={`“${term}” için eşleşen hesaplar`}
            >
              {userSearch.loading && !userSearch.data ? (
                <LoadingBlock label="Kullanıcılar aranıyor…" />
              ) : null}
              {userSearch.error ? (
                <ErrorBlock message={userSearch.error} onRetry={userSearch.reload} />
              ) : null}
              {userSearch.data?.rows.length === 0 && !userSearch.loading ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  Kullanıcı bulunamadı.
                </AppText>
              ) : null}
              {userSearch.data?.rows.map((row) => {
                const meta = kycStatus(row.kyc_status);
                return (
                  <View key={row.id} style={{ gap: spacing.xs, paddingVertical: spacing.xs }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: spacing.xs,
                      }}
                    >
                      <AppText variant="body" style={{ fontWeight: '600' }}>
                        @{row.username}
                      </AppText>
                      {row.full_name ? (
                        <AppText variant="small" color={colors.textSecondary}>
                          {row.full_name}
                        </AppText>
                      ) : null}
                    </View>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                      {[
                        row.public_id ? `Hesap no ${row.public_id}` : shortId(row.id),
                        row.email ?? 'E-posta gizli',
                      ].join(' · ')}
                    </AppText>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: spacing.xs,
                      }}
                    >
                      {row.kyc_status ? (
                        <StatusBadge label={meta.label} tone={meta.tone} />
                      ) : null}
                      {row.kyc_status === 'verified' ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons
                            name="shield-checkmark"
                            size={16}
                            color={colors.success}
                          />
                          <AppText variant="caption" color={colors.success}>
                            Kimlik doğrulandı
                          </AppText>
                        </View>
                      ) : (
                        <>
                          {row.kyc_status && has('kyc.view') ? (
                            <ActionPill
                              label="Belgeleri incele"
                              icon="documents-outline"
                              tone="neutral"
                              onPress={() => setSelected(row.id)}
                            />
                          ) : null}
                          {has('kyc.review') ? (
                            <ActionPill
                              label="Manuel doğrula"
                              icon="shield-checkmark-outline"
                              onPress={() => openManual(row)}
                            />
                          ) : null}
                        </>
                      )}
                    </View>
                  </View>
                );
              })}
            </SectionCard>
          ) : null}
          {has('kyc.review') && has('users.view') ? (
            <SectionCard
              title="Manuel kimlik doğrulama"
              subtitle="Belge veya kullanıcı bilgisi olmadan kullanıcıyı doğrula."
            >
              <ActionPill
                label="Kullanıcı seç ve doğrula"
                icon="shield-checkmark-outline"
                onPress={() => openManual()}
              />
            </SectionCard>
          ) : null}
          {query.loading && !query.data ? <LoadingBlock /> : null}
          {query.error && !query.data ? (
            <ErrorBlock message={query.error} onRetry={query.reload} />
          ) : null}
          {query.data && query.data.rows.length === 0 ? (
            <EmptyBlock
              title="Kayıt bulunamadı"
              hint="Seçilen grupta kimlik doğrulama kaydı yok."
            />
          ) : null}
          {query.data?.rows.map((row, index) => {
            const meta = kycStatus(row.status);
            const gender = row.gender ?? row.profile_gender;
            return (
              <SectionCard
                // Gruplu görünüm birden çok durumu birleştirir; aynı kullanıcı
                // iki kayıtla gelebilir, sıra numarası anahtarı tekilleştirir.
                key={`${row.user_id}-${index}`}
                title={`@${row.username}`}
                subtitle={`${row.country_code ?? '—'} · ${genderLabel(gender)} · ${fmtNumber(row.document_count)} belge · ${fmtDateTime(row.submitted_at)}`}
                right={<StatusBadge label={meta.label} tone={meta.tone} />}
              >
                {row.decision_reason ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    {row.decision_reason}
                  </AppText>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <ActionPill
                    label="Belgeleri incele"
                    icon="documents-outline"
                    onPress={() => setSelected(row.user_id)}
                  />
                  {row.identity_verified ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: spacing.md,
                        minHeight: 44,
                      }}
                    >
                      <Ionicons name="shield-checkmark" size={16} color={colors.success} />
                      <AppText variant="small" color={colors.success}>
                        Profil tiki aktif
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </SectionCard>
            );
          })}
          {query.data ? (
            <Pager
              total={query.data.total}
              limit={query.data.limit}
              offset={query.data.offset}
              onChange={setOffset}
            />
          ) : null}
        </ScrollView>
      </View>
      {selected ? (
        <KycDetailSheet
          userId={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            query.reload();
            userSearch.reload();
          }}
        />
      ) : null}
      {manualOpen ? (
        <ManualKycSheet
          key={manualUser?.id ?? 'manual'}
          visible
          initialUser={manualUser}
          onClose={() => {
            setManualOpen(false);
            setManualUser(null);
          }}
          onDone={(message) => {
            setNotice(message);
            query.reload();
            userSearch.reload();
          }}
        />
      ) : null}
    </AdminPage>
  );
}

function KycDetailSheet({
  userId,
  onClose,
  onChanged,
}: {
  userId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { has } = useAdmin();
  const load = useCallback(
    () => adminRpc<KycDetail>('admin_get_kyc', { p_user_id: userId }),
    [userId]
  );
  const query = useAdminQuery(load);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [urlError, setUrlError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const documents = useMemo<KycDocumentRow[]>(
    () => query.data?.documents ?? [],
    [query.data]
  );

  useEffect(() => {
    let cancelled = false;
    if (documents.length === 0) return;
    (async () => {
      const pairs = await Promise.all(
        documents.map(async (doc) => {
          const { data, error: signError } = await supabase.storage
            .from('kyc-documents')
            .createSignedUrl(doc.storage_path, 600);
          if (signError || !data) return null;
          return [doc.storage_path, data.signedUrl] as const;
        })
      );
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) next[pair[0]] = pair[1];
      }
      setUrls((prev) => ({ ...prev, ...next }));
      setUrlError(
        Object.keys(next).length < documents.length
          ? 'Bazı belge bağlantıları oluşturulamadı.'
          : null
      );
    })().catch(() => {
      if (!cancelled) setUrlError('Belge bağlantıları oluşturulamadı.');
    });
    return () => {
      cancelled = true;
    };
  }, [documents]);

  const report = query.data?.review;

  const run = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_review_kyc_verification', {
        p_user_id: userId,
        p_status: target,
        p_reason: reason.trim(),
        p_provider_reference: providerRef.trim() || null,
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      setProviderRef('');
      setNotice('KYC kararı kaydedildi ve kullanıcıya yansıtıldı.');
      query.reload();
      onChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  return (
    <Sheet
      visible
      title={report ? `KYC · @${report.username}` : 'KYC incelemesi'}
      subtitle="Belgeler yalnızca yetkili yöneticiler tarafından görüntülenebilir."
      onClose={onClose}
    >
      {query.loading && !report ? <LoadingBlock /> : null}
      {query.error && !report ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {notice ? (
        <View
          style={{
            backgroundColor: colors.successSoft,
            borderRadius: radius.md,
            padding: spacing.md,
          }}
        >
          <AppText variant="small" color={colors.success}>
            {notice}
          </AppText>
        </View>
      ) : null}
      {report ? (
        <>
          <SectionCard title="Başvuru bilgileri">
            <KeyValueList
              rows={[
                { label: 'Kullanıcı', value: `@${report.username}` },
                {
                  label: 'Durum',
                  value: (
                    <StatusBadge
                      label={STATUS_LABEL[report.status ?? ''] ?? report.status ?? '—'}
                      tone={kycStatus(report.status).tone}
                    />
                  ),
                },
                { label: 'Ülke', value: report.country_code ?? '—' },
                { label: 'Cinsiyet (KYC)', value: genderLabel(report.gender) },
                { label: 'Profil cinsiyeti', value: genderLabel(report.profile_gender) },
                {
                  label: 'Profil tiki',
                  value: report.identity_verified ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name="shield-checkmark" size={16} color={colors.success} />
                      <AppText variant="caption" color={colors.success}>
                        Aktif
                      </AppText>
                    </View>
                  ) : (
                    'Yok'
                  ),
                },
                { label: 'Hesap oluşturma', value: fmtDateTime(report.created_at) },
                { label: 'Gönderim', value: fmtDateTime(report.submitted_at) },
                { label: 'İnceleme', value: fmtDateTime(report.reviewed_at) },
                { label: 'Sağlayıcı', value: report.provider ?? '—' },
                { label: 'Sağlayıcı referansı', value: report.provider_reference ?? '—' },
                { label: 'Karar notu', value: report.decision_reason ?? '—' },
                { label: 'E-posta', value: report.email ?? 'Yetki yok' },
              ]}
            />
          </SectionCard>

          <AppText variant="heading">Belgeler</AppText>
          {urlError ? <InfoBanner tone="warning">{urlError}</InfoBanner> : null}
          {documents.length === 0 ? (
            <InfoBanner>Yüklenmiş belge yok.</InfoBanner>
          ) : (
            documents.map((doc) => {
              const url = urls[doc.storage_path];
              const label = DOC_LABEL[doc.kind] ?? doc.kind;
              return (
                <View
                  key={doc.id}
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: radius.lg,
                    padding: spacing.sm,
                    gap: spacing.sm,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <AppText variant="caption">{label}</AppText>
                    <AppText variant="small" color={colors.muted}>
                      {fmtDateTime(doc.uploaded_at)}
                    </AppText>
                  </View>
                  {url ? (
                    <Pressable
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`${label} tam ekran`}
                      onPress={() => setPreview({ url, label })}
                    >
                      <Image
                        source={{ uri: url }}
                        style={{
                          width: '100%',
                          aspectRatio: doc.kind === 'selfie' ? 1 : 1.6,
                          borderRadius: radius.md,
                          backgroundColor: colors.surfaceStrong,
                        }}
                        contentFit="cover"
                        transition={120}
                      />
                    </Pressable>
                  ) : (
                    <View
                      style={{
                        width: '100%',
                        aspectRatio: 1.6,
                        borderRadius: radius.md,
                        backgroundColor: colors.surfaceStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="small" color={colors.muted}>
                        Bağlantı hazırlanıyor…
                      </AppText>
                    </View>
                  )}
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    {doc.mime_type} · {(doc.size_bytes / 1024).toFixed(0)} KB · {doc.storage_path}
                  </AppText>
                </View>
              );
            })
          )}

          {has('kyc.review') ? (
            <SectionCard title="Karar" subtitle="Karar gerekçesiyle birlikte denetim kaydına yazılır.">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Onayla"
                  icon="checkmark-circle"
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setProviderRef('');
                    setTarget('verified');
                  }}
                />
                <ActionPill
                  label="Reddet"
                  icon="close-circle"
                  tone="danger"
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setProviderRef('');
                    setTarget('rejected');
                  }}
                />
                <ActionPill
                  label="Yeniden gönderim"
                  icon="refresh"
                  tone="neutral"
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setProviderRef('');
                    setTarget('resubmission_required');
                  }}
                />
              </View>
            </SectionCard>
          ) : (
            <InfoBanner>KYC kararı verme yetkiniz yok.</InfoBanner>
          )}
        </>
      ) : null}

      <ReasonSheet
        visible={target !== null}
        title={target ? `KYC: ${STATUS_LABEL[target] ?? target}` : ''}
        description="Karar kullanıcıya bildirilir ve denetim günlüğüne yazılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kararı kaydet"
        danger={target === 'rejected'}
        reasonLabel={
          target === 'verified' ? 'Karar notu (isteğe bağlı)' : 'İşlem nedeni (zorunlu)'
        }
        busy={busy}
        error={error}
        confirmDisabled={target !== 'verified' && reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
          }
        }}
        onConfirm={run}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Sağlayıcı referansı (isteğe bağlı)
        </AppText>
        <View
          style={{
            height: 46,
            justifyContent: 'center',
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            paddingHorizontal: spacing.md,
          }}
        >
          <TextInput
            value={providerRef}
            onChangeText={setProviderRef}
            placeholder="Örn. KYC-123456"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            style={{ fontSize: 15, color: colors.text, paddingVertical: 0 }}
          />
        </View>
      </ReasonSheet>

      <Modal visible={preview !== null} transparent animationType="fade" onRequestClose={() => setPreview(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kapat"
            onPress={() => setPreview(null)}
            style={{ position: 'absolute', top: 48, right: 20, zIndex: 2 }}
          >
            <Ionicons name="close" size={30} color="#fff" />
          </Pressable>
          {preview ? (
            <View style={{ flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md }}>
              <Image
                source={{ uri: preview.url }}
                style={{ width: '100%', height: '80%' }}
                contentFit="contain"
              />
              <AppText variant="caption" color="#fff" style={{ textAlign: 'center' }}>
                {preview.label}
              </AppText>
            </View>
          ) : null}
        </View>
      </Modal>
    </Sheet>
  );
}
