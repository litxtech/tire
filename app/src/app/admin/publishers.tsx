import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { setPublisherStatus } from '@/features/admin/command/api';
import type { SuggestRow } from '@/features/admin/command/types';
import { personSubtitle, usePersonSearch } from '@/features/admin/quick/usePersonSearch';
import { InfoRequestQuickActions } from '@/features/admin/InfoRequestQuickActions';
import {
  adminRpc,
  adminErrorMessage,
  newIdempotencyKey,
  type Paged,
} from '@/features/admin/api';
import {
  fmtDateTime,
  fmtMoney,
  fmtNumber,
  shortId,
} from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  accountStatus,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  kycStatus,
  publisherPayoutStatus,
  publisherStatus,
  PUBLISHER_PAYOUT_STATUS_OPTIONS,
} from '@/features/admin/labels';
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
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';
import {
  fetchInfoRequests,
  infoKindLabel,
  infoStatusMeta,
} from '@/features/admin/infoRequests';
import { supabase } from '@/services/supabase';

const LIMIT = 25;
const PHOTO_BUCKET = 'publisher-photos';

interface PublisherRow {
  application_id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  status: string;
  country_code: string | null;
  contact_email: string | null;
  payout_asset: string | null;
  payout_network: string | null;
  payout_address_masked: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
  photo_count: number;
  available_minor: number;
  pending_minor: number;
  withdrawn_minor: number;
  awaiting_confirm: number;
  disputed: number;
  lifetime_paid_minor: number;
}

interface PublisherPayout {
  id: string;
  user_id?: string;
  username?: string | null;
  display_name?: string | null;
  amount_minor: number;
  currency: string | null;
  asset?: string | null;
  network?: string | null;
  address_masked?: string | null;
  payout_asset?: string | null;
  payout_network?: string | null;
  payout_address_masked?: string | null;
  reference: string | null;
  status: string;
  note: string | null;
  sent_at: string | null;
  acknowledged_at: string | null;
  disputed_at: string | null;
  dispute_reason: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  withdrawal_id: string | null;
}

interface PublisherPhoto {
  id: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  ordinal: number;
  review_status: string;
  review_note: string | null;
}

interface PublisherDetail {
  user_id: string;
  profile: Record<string, unknown> | null;
  account: {
    status: string | null;
    role: string | null;
    language: string | null;
    created_at: string | null;
  } | null;
  kyc: { status: string | null; reviewed_at: string | null } | null;
  agencies: { agency_id: string; agency_name: string; creator_status: string }[];
  wallet: {
    currency?: string;
    pending_minor?: number;
    available_minor?: number;
    withdrawn_minor?: number;
    updated_at?: string;
  } | null;
  stats: {
    minutes_30d?: number;
    calls_30d?: number;
    coins_30d?: number;
    answered_30d?: number;
    answer_rate_30d?: number;
  } | null;
  application: {
    id: string;
    status: string;
    country_code: string | null;
    contact_email: string | null;
    payout_asset: string | null;
    payout_network: string | null;
    payout_address: string | null;
    payout_address_masked: string | null;
    about: string | null;
    condition_version: string | null;
    accepted_conditions: string[] | null;
    submitted_at: string | null;
    reviewed_at: string | null;
    decision_note: string | null;
  };
  conditions: { code: string; text_tr: string | null; text_en: string | null; required: boolean }[];
  photos: PublisherPhoto[];
  payouts: PublisherPayout[];
}

type ReviewAction = 'under_review' | 'approve' | 'reject' | 'revoke';

const QUEUE_GROUPS = [
  { value: '', label: 'Tümü' },
  { value: 'submitted', label: 'Gönderildi' },
  { value: 'under_review', label: 'İnceleniyor' },
  { value: 'approved', label: 'Yayıncı' },
  { value: 'rejected', label: 'Reddedildi' },
  { value: 'draft', label: 'Taslak' },
  { value: 'withdrawn', label: 'Geri çekildi' },
];

const PAYOUT_GROUPS = [{ value: '', label: 'Tümü' }, ...PUBLISHER_PAYOUT_STATUS_OPTIONS];

const REVIEW_TITLE: Record<ReviewAction, string> = {
  under_review: 'İncelemeye al',
  approve: 'Yayıncıyı onayla',
  reject: 'Başvuruyu reddet',
  revoke: 'Yayıncılığı sonlandır',
};

/** Sunucudan düz jsonb gelen profil kayıtlarında güvenli metin okuma. */
function text(record: Record<string, unknown> | null, key: string): string | null {
  const value = record?.[key];
  if (value === null || value === undefined || value === '') return null;
  return String(value);
}

export default function AdminPublishersScreen() {
  const params = useLocalSearchParams<{ user_id?: string }>();
  const initial = typeof params.user_id === 'string' ? params.user_id : null;
  const [tab, setTab] = useState<'queue' | 'payouts'>('queue');
  const [selectedManual, setSelectedManual] = useState<string | null>(null);
  const [closedLink, setClosedLink] = useState<string | null>(null);
  const linked = initial && initial !== closedLink ? initial : null;
  const selected = selectedManual ?? linked;

  return (
    <AdminPage>
      <AdminHeader
        title="Sigo Yayıncıları"
        subtitle="Başvurular, fotoğraflar, onay, bilgi talebi ve kripto ödemeleri"
      />
      <View style={{ flex: 1, gap: spacing.sm }}>
        <InfoBanner>
          Yayıncı fotoğrafları ve cüzdan adresleri özel kovada tutulur; fotoğraflar yalnızca 60 saniyelik
          imzalı bağlantıyla açılır. Onaylanan kullanıcıya “Yayıncı” unvanı otomatik verilir ve
          bildirim gönderilir.
        </InfoBanner>
        <PublishersRoomCard />
        <TabsBar
          tabs={[
            { key: 'queue', label: 'Başvurular' },
            { key: 'payouts', label: 'Ödeme Makbuzları' },
          ]}
          value={tab}
          onChange={(next) => setTab(next === 'payouts' ? 'payouts' : 'queue')}
        />
        {tab === 'queue' ? (
          <PublisherQueue onOpen={setSelectedManual} />
        ) : (
          <PayoutLedger onOpen={setSelectedManual} />
        )}
      </View>
      {selected ? (
        <PublisherDetailSheet
          userId={selected}
          onClose={() => {
            if (selectedManual) {
              setSelectedManual(null);
              return;
            }
            setClosedLink(selected);
          }}
          onChanged={() => undefined}
        />
      ) : null}
    </AdminPage>
  );
}

/* ------------------------------------------------------- yayıncı grubu */

interface PublishersRoom {
  conversation_id: string | null;
  title: string | null;
  avatar_url: string | null;
  member_count: number;
  admin_count: number;
  publisher_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  joined: boolean;
}

/**
 * "Sigo Yayıncılar" grubunun yönetici özeti. Oda sunucuda tek seferde kurulur ve
 * her yayıncılık kararında kendisini onarır; kart yalnız durumu gösterir ve
 * grubu normal sohbet ekranında açar (yönetici yazabilir, medya atabilir).
 */
function PublishersRoomCard() {
  const router = useRouter();
  const { has } = useAdmin();
  const canManage = has('publishers.manage');
  const load = useCallback(
    () => adminRpc<PublishersRoom>('admin_publishers_room', {}),
    []
  );
  const query = useAdminQuery(load);
  const room = query.data;
  const reload = query.reload;
  const skipFirstFocus = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!skipFirstFocus.current) {
        skipFirstFocus.current = true;
        return;
      }
      reload();
    }, [reload])
  );

  if (query.loading && !room) return <LoadingBlock />;
  if (!room?.conversation_id) {
    return (
      <InfoBanner>
        Yayıncı grubu henüz kurulmamış; ilk yayıncı onayında “Sigo Yayıncılar” odası otomatik oluşur.
      </InfoBanner>
    );
  }

  return (
    <SectionCard
      title={room.title ?? 'Sigo Yayıncılar'}
      subtitle="Onaylı her yayıncı otomatik eklenir. Oda kullanıcının mesaj listesinde üstte sabit durur ve bildirimleri sessiz kanaldan, kısa bir çalmayla gelir."
    >
      <KeyValueList
        rows={[
          { label: 'Üye', value: `${fmtNumber(room.member_count)} kişi` },
          { label: 'Yönetici/lider', value: `${fmtNumber(room.admin_count)} kişi` },
          { label: 'Yayıncı bayraklı hesap', value: `${fmtNumber(room.publisher_count)} hesap` },
          {
            label: 'Son mesaj',
            value: room.last_message_at
              ? `${fmtDateTime(room.last_message_at)} · ${room.last_message_preview ?? ''}`.slice(0, 90)
              : 'Henüz mesaj yok',
          },
          { label: 'Üyelik', value: room.joined ? 'Bu gruptasın' : 'Yönetici kadrosuna ekleneceksin' },
        ]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm }}>
        <ActionPill
          label="Grubu aç"
          icon="chatbubbles-outline"
          onPress={() =>
            router.push({ pathname: '/rooms/[id]', params: { id: room.conversation_id ?? '' } })
          }
        />
        {canManage ? (
          <ActionPill
            label="Yetkili moderatör ekle"
            icon="person-add-outline"
            onPress={() => router.push('/admin/publishers/moderator' as Href)}
          />
        ) : null}
        <ActionPill
          label="Yenile"
          icon="refresh-outline"
          tone="neutral"
          onPress={() => query.reload()}
        />
      </View>
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ kuyruk */

function PublisherQueue({ onOpen }: { onOpen: (userId: string) => void }) {
  const { has } = useAdmin();
  const router = useRouter();
  const canPublishers = has('publishers.manage');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<SuggestRow | null>(null);
  const [revoking, setRevoking] = useState<PublisherRow | null>(null);
  const [revokeNote, setRevokeNote] = useState('');
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // Arama kutusu yalnız başvuru kayıtlarına bakmıyor: başvurusu olmayan bir
  // hesap da bulunabilsin diye aynı yazıyla geniş kullanıcı araması yapılır
  // (admin_user_suggest: ad, kullanıcı adı, e-posta, hesap no / UUID).
  const people = usePersonSearch(search, {
    limit: 8,
    enabled: has('users.view') && search.trim().length >= 2,
  });

  const load = useCallback(
    () =>
      adminRpc<Paged<PublisherRow>>('admin_publishers', {
        p_status: status || null,
        p_search: debounced || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, debounced, offset]
  );
  const query = useAdminQuery(load);

  const runRevoke = async () => {
    if (!revoking) return;
    if (revokeNote.trim().length < 3) {
      setRevokeError('Gerekçe en az 3 karakter olmalı.');
      return;
    }
    setRevokeBusy(true);
    setRevokeError(null);
    try {
      await setPublisherStatus(revoking.user_id, false, revokeNote.trim());
      setRevokeBusy(false);
      setNotice(
        `@${revoking.username} yayıncılıktan çıkarıldı; unvanı kaldırıldı, “Sigo Yayıncılar” grubundan ayrıldı ve gerekçe bildirildi.`
      );
      setRevoking(null);
      setRevokeNote('');
      query.reload();
    } catch (caught) {
      setRevokeBusy(false);
      setRevokeError(adminErrorMessage(caught));
    }
  };

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setOffset(0);
        }}
        placeholder="Kullanıcı adı, ad, kullanıcı ID veya e-posta"
      />
      <ChipBar
        options={QUEUE_GROUPS}
        value={status}
        style={{ flexGrow: 0 }}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {people.active ? (
          <SectionCard
            title="Kullanıcılar"
            subtitle="Yayıncı doğrulaması: başvurusu olmayan bir hesabı da buradan doğrudan yayıncı yapabilir ya da yayıncılıktan çıkarabilirsin."
          >
            {people.loading && people.rows.length === 0 ? (
              <LoadingBlock label="Kullanıcılar aranıyor…" />
            ) : null}
            {people.error ? <InfoBanner tone="danger">{people.error}</InfoBanner> : null}
            {!people.loading && !people.error && people.rows.length === 0 ? (
              <AppText variant="small" color={colors.textSecondary}>
                Eşleşen kullanıcı bulunamadı.
              </AppText>
            ) : null}
            {people.rows.map((person) => (
              <View
                key={person.user_id}
                style={{
                  gap: spacing.xs,
                  paddingVertical: spacing.sm,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Avatar
                    uri={person.avatar}
                    name={person.name ?? person.username}
                    userId={person.user_id}
                    size={40}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                      {person.name ?? person.username ?? 'Adsız hesap'}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                      {personSubtitle(person)}
                    </AppText>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {canPublishers && !person.deleted ? (
                    <ActionPill
                      label="Yayıncı doğrula / geri al"
                      icon="ribbon-outline"
                      onPress={() => setVerifyTarget(person)}
                    />
                  ) : null}
                  <ActionPill
                    label="Kişi dosyası"
                    icon="person-circle-outline"
                    tone="neutral"
                    onPress={() =>
                      router.push({
                        pathname: '/admin/person/[id]',
                        params: { id: person.user_id },
                      })
                    }
                  />
                </View>
              </View>
            ))}
          </SectionCard>
        ) : null}
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data &&
        query.data.rows.length === 0 &&
        !(people.active && people.rows.length > 0) ? (
          <EmptyBlock
            title="Başvuru yok"
            hint="Seçilen durumda yayıncı başvurusu bulunamadı. Filtreyi değiştirip tekrar deneyin."
          />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = publisherStatus(row.status);
          return (
            <SectionCard key={row.application_id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Avatar
                  uri={row.avatar_url}
                  name={row.display_name ?? row.username}
                  userId={row.user_id}
                  size={44}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    @{row.username}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {row.display_name ?? '—'} · {row.country_code ?? '—'} · {shortId(row.user_id)}
                  </AppText>
                </View>
                <StatusBadge label={meta.label} tone={meta.tone} />
              </View>

              <KeyValueList
                rows={[
                  {
                    label: 'Fotoğraf',
                    value: `${fmtNumber(row.photo_count)} fotoğraf`,
                  },
                  {
                    label: 'Çekilebilir',
                    value: `${fmtMoney(row.available_minor)} · toplam ${fmtMoney(row.lifetime_paid_minor)}`,
                  },
                  {
                    label: 'Cüzdan',
                    value: `${cryptoAssetLabel(row.payout_asset)} · ${cryptoNetworkLabel(row.payout_network)}${
                      row.payout_address_masked ? ` · ${row.payout_address_masked}` : ''
                    }`,
                  },
                  {
                    label: 'Gönderim',
                    value: fmtDateTime(row.submitted_at),
                  },
                ]}
              />
              {row.awaiting_confirm > 0 || row.disputed > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {row.awaiting_confirm > 0 ? (
                    <StatusBadge
                      label={`${row.awaiting_confirm} onay bekliyor`}
                      tone="warning"
                    />
                  ) : null}
                  {row.disputed > 0 ? (
                    <StatusBadge label={`${row.disputed} itiraz`} tone="danger" />
                  ) : null}
                </View>
              ) : null}
              {row.decision_note ? (
                <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                  {row.decision_note}
                </AppText>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Başvuruyu incele"
                  icon="eye-outline"
                  onPress={() => onOpen(row.user_id)}
                />
                {canPublishers && row.status === 'approved' ? (
                  <ActionPill
                    label="Yayıncılıktan at"
                    icon="ban-outline"
                    tone="danger"
                    onPress={() => {
                      setRevokeError(null);
                      setRevokeNote('');
                      setRevoking(row);
                    }}
                  />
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

      <ReasonSheet
        visible={revoking !== null}
        title="Yayıncılıktan at"
        description="“Yayıncı” unvanı, rozeti ve “Sigo Yayıncılar” grubu üyeliği kaldırılır; gerekçe kullanıcıya bildirilir. Cüzdan ve kazanç bakiyeleri etkilenmez."
        reason={revokeNote}
        onChangeReason={setRevokeNote}
        confirmLabel="Yayıncılıktan at"
        danger
        busy={revokeBusy}
        error={revokeError}
        confirmDisabled={revokeBusy || revokeNote.trim().length < 3}
        reasonLabel="Gerekçe (zorunlu, en az 3 karakter)"
        reasonPlaceholder="Ör. Yayıncılık kuralları ihlal edildi."
        onCancel={() => {
          if (!revokeBusy) {
            setRevoking(null);
            setRevokeNote('');
            setRevokeError(null);
          }
        }}
        onConfirm={() => void runRevoke()}
      />

      {verifyTarget ? (
        <PublisherVerifySheet
          target={verifyTarget}
          onClose={() => setVerifyTarget(null)}
          onDone={(message) => {
            setVerifyTarget(null);
            setNotice(message);
            query.reload();
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Arama sonucundan bulunan hesap için hızlı yayıncılık kararı. Başvurusu
 * olmayan hesaplar `admin_publisher_detail` sayfasına giremez; karar yine tek
 * çağrıda `admin_set_publisher` ile verilir (unvan + rozet + grup + bildirim).
 */
function PublisherVerifySheet({
  target,
  onClose,
  onDone,
}: {
  target: SuggestRow;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [mode, setMode] = useState<'grant' | 'revoke' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!mode) return;
    if (mode === 'revoke' && note.trim().length < 3) {
      setError('Geri almak için en az 3 karakterlik gerekçe yazın.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await setPublisherStatus(target.user_id, mode === 'grant', note.trim() || null);
      onDone(
        mode === 'grant'
          ? result?.room === 'gender_blocked'
            ? 'Yayıncı unvanı verildi; erkek hesap olduğu için “Sigo Yayıncılar” grubuna eklenmedi ve bilgilendirildi.'
            : 'Yayıncı unvanı verildi; kişi “Sigo Yayıncılar” grubuna eklendi ve bilgilendirildi.'
          : 'Yayıncı unvanı geri alındı; kişi “Sigo Yayıncılar” grubundan çıkarıldı.'
      );
    } catch (caught) {
      setError(adminErrorMessage(caught));
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      title="Yayıncı doğrulaması"
      subtitle={`@${target.username ?? shortId(target.user_id)} · ${target.name ?? 'Adsız hesap'}`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar
          uri={target.avatar}
          name={target.name ?? target.username}
          userId={target.user_id}
          size={44}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
            {target.name ?? target.username ?? 'Adsız hesap'}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {personSubtitle(target)}
          </AppText>
        </View>
      </View>
      {error ? <InfoBanner tone="danger">{error}</InfoBanner> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        <ActionPill
          label="Yayıncı olarak ata"
          icon="ribbon-outline"
          tone={mode === 'grant' ? 'accent' : 'neutral'}
          onPress={() => {
            setError(null);
            setMode('grant');
          }}
        />
        <ActionPill
          label="Unvanı geri al"
          icon="ban-outline"
          tone={mode === 'revoke' ? 'danger' : 'neutral'}
          onPress={() => {
            setError(null);
            setMode('revoke');
          }}
        />
      </View>
      {mode ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {mode === 'grant'
              ? 'Not (istersen boş bırak; admin işlem geçmişine yazılır)'
              : 'Gerekçe (zorunlu, en az 3 karakter)'}
          </AppText>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={
              mode === 'grant'
                ? 'Ör. Davetli içerik üreticisi'
                : 'Ör. Yayıncılık kuralları ihlal edildi'
            }
            placeholderTextColor={colors.muted}
            multiline
            maxLength={500}
            style={{
              minHeight: 62,
              textAlignVertical: 'top',
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              fontSize: 15,
              color: colors.text,
            }}
          />
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <ActionPill
              label={
                busy
                  ? 'Uygulanıyor…'
                  : mode === 'grant'
                    ? 'Onayla ve ata'
                    : 'Onayla ve geri al'
              }
              icon={mode === 'grant' ? 'checkmark-circle-outline' : 'warning-outline'}
              tone={mode === 'grant' ? 'accent' : 'danger'}
              disabled={busy}
              onPress={() => void run()}
            />
            <ActionPill
              label="Vazgeç"
              tone="neutral"
              disabled={busy}
              onPress={() => {
                if (busy) return;
                setMode(null);
                setNote('');
                setError(null);
              }}
            />
          </View>
        </View>
      ) : null}
      <AppText variant="small" color={colors.muted}>
        Yayıncı olmak için başvuru şart değil: “Yayıncı” unvanı, rozeti, “Sigo Yayıncılar”
        grubuna katılım ve kullanıcı bildirimi tek kararla gelir. Erkek hesaplar unvanı ve rozeti
        alır ama gruba eklenmez. Geri alma, onaylı başvuruyu da gerekçesiyle reddeder.
      </AppText>
    </Sheet>
  );
}

/* ----------------------------------------------------------- ödeme makbuzları */

interface PayoutLedgerRow extends PublisherPayout {
  user_id: string;
}

function PayoutLedger({ onOpen }: { onOpen: (userId: string) => void }) {
  const { has } = useAdmin();
  const canFinance = has('publishers.finance');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [resolving, setResolving] = useState<PayoutLedgerRow | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<Paged<PayoutLedgerRow>>('admin_publisher_payouts', {
        p_status: status || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset]
  );
  const query = useAdminQuery(load);

  const runResolve = async () => {
    if (!resolving) return;
    if (note.trim().length < 3) {
      setError('Sonuç notu en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_resolve_publisher_payout', {
        p_payout_id: resolving.id,
        p_action: 'resolved',
        p_note: note.trim(),
      });
      setBusy(false);
      setResolving(null);
      setNote('');
      setNotice('İtiraz sonuçlandırıldı; makbuz kapatıldı ve kullanıcıya bildirim gönderildi.');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <ChipBar
        options={PAYOUT_GROUPS}
        value={status}
        style={{ flexGrow: 0 }}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock
            title="Makbuz yok"
            hint="Onaylı bir yayıncıya ödeme yaptığında burada makbuz olarak listelenir."
          />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = publisherPayoutStatus(row.status);
          const asset = row.asset ?? row.payout_asset;
          const network = row.network ?? row.payout_network;
          const address = row.address_masked ?? row.payout_address_masked;
          return (
            <SectionCard
              key={row.id}
              title={`@${row.username ?? shortId(row.user_id)}`}
              subtitle={`${row.display_name ?? '—'} · ${fmtDateTime(row.sent_at)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
            >
              <KeyValueList
                rows={[
                  {
                    label: 'Tutar',
                    value: fmtMoney(row.amount_minor, row.currency ?? 'USD'),
                  },
                  {
                    label: 'Varlık / Ağ',
                    value: `${cryptoAssetLabel(asset)} · ${cryptoNetworkLabel(network)}`,
                  },
                  { label: 'Adres', value: address ?? '—' },
                  { label: 'Referans', value: row.reference ?? '—' },
                  {
                    label: 'Kullanıcı onayı',
                    value: row.acknowledged_at
                      ? fmtDateTime(row.acknowledged_at)
                      : row.disputed_at
                        ? `İtiraz · ${fmtDateTime(row.disputed_at)}`
                        : 'Bekleniyor',
                  },
                ]}
              />
              {row.dispute_reason ? (
                <AppText variant="small" color={colors.textSecondary}>
                  İtiraz nedeni: {row.dispute_reason}
                </AppText>
              ) : null}
              {row.resolution_note ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Sonuç: {row.resolution_note}
                </AppText>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Yayıncıyı aç"
                  icon="person-outline"
                  onPress={() => onOpen(row.user_id)}
                />
                {canFinance && row.status === 'disputed' ? (
                  <ActionPill
                    label="İtirazı sonuçlandır"
                    icon="shield-checkmark-outline"
                    tone="danger"
                    onPress={() => {
                      setError(null);
                      setNote('');
                      setResolving(row);
                    }}
                  />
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

      <ReasonSheet
        visible={resolving !== null}
        title="İtirazı sonuçlandır"
        description="Makbuz kapatılır ve kullanıcıya sonucun bildirimi gider. Tutar iade edilmez; cüzdan hareketi finans ekranından izlenir."
        reason={note}
        onChangeReason={setNote}
        confirmLabel="Sonuçlandır"
        danger
        busy={busy}
        error={error}
        confirmDisabled={note.trim().length < 3}
        reasonLabel="Sonuç notu (zorunlu)"
        reasonPlaceholder="Örneğin: transfer sağlayıcı kaydına göre ulaşmış, kullanıcı adresi yanlış hatırlıyor."
        onCancel={() => {
          if (!busy) {
            setResolving(null);
            setNote('');
          }
        }}
        onConfirm={runResolve}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ detay */

function PublisherDetailSheet({
  userId,
  onClose,
  onChanged,
}: {
  userId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { has } = useAdmin();
  const canManage = has('publishers.manage');
  const canFinance = has('publishers.finance');
  const canMessage = canManage || has('official_messages.send');
  const canManageInfo = has('users.info_requests.manage');
  const canViewInfo = has('users.info_requests.view');

  const load = useCallback(
    () => adminRpc<PublisherDetail>('admin_publisher_detail', { p_user_id: userId }),
    [userId]
  );
  const query = useAdminQuery(load);

  const loadInfo = useCallback(
    () =>
      canViewInfo
        ? fetchInfoRequests({ userId, limit: 8, offset: 0 })
        : Promise.resolve(null),
    [canViewInfo, userId]
  );
  const infoQuery = useAdminQuery(loadInfo, canViewInfo);

  const photos = useMemo<PublisherPhoto[]>(() => query.data?.photos ?? [], [query.data]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [photoTick, setPhotoTick] = useState(0);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null);

  const [target, setTarget] = useState<ReviewAction | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [messageBody, setMessageBody] = useState('');
  const [messageBusy, setMessageBusy] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [messageNotice, setMessageNotice] = useState<string | null>(null);

  const [amountUsd, setAmountUsd] = useState('');
  const [fullBalance, setFullBalance] = useState(true);
  const [reference, setReference] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [idempotency] = useState(() => newIdempotencyKey());
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payNotice, setPayNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (photos.length === 0) return;
    (async () => {
      const pairs = await Promise.all(
        photos.map(async (photo) => {
          const { data, error: signError } = await supabase.storage
            .from(PHOTO_BUCKET)
            .createSignedUrl(photo.storage_path, 60);
          if (signError || !data) return null;
          return [photo.storage_path, data.signedUrl] as const;
        })
      );
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) next[pair[0]] = pair[1];
      }
      setPhotoUrls(next);
      setPhotoError(
        Object.keys(next).length < photos.length
          ? 'Bazı fotoğraf bağlantıları oluşturulamadı; yeniden denemek için fotoğrafa dokunun.'
          : null
      );
    })().catch(() => {
      if (!cancelled) setPhotoError('Fotoğraf bağlantıları oluşturulamadı.');
    });
    return () => {
      cancelled = true;
    };
  }, [photos, photoTick]);

  const openPhoto = async (photo: PublisherPhoto) => {
    setPhotoError(null);
    const { data, error: signError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(photo.storage_path, 60);
    if (signError || !data) {
      setPhotoError('Fotoğraf bağlantısı oluşturulamadı; tekrar deneyin.');
      return;
    }
    setPhotoUrls((prev) => ({ ...prev, [photo.storage_path]: data.signedUrl }));
    setPreview({ url: data.signedUrl, label: `${photo.ordinal}. yayıncı fotoğrafı` });
  };

  const runReview = async () => {
    if (!target) return;
    if ((target === 'reject' || target === 'revoke') && reason.trim().length < 3) {
      setError('Bu işlem için en az 3 karakterlik bir gerekçe yazın.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_review_publisher', {
        p_user_id: userId,
        p_action: target,
        p_note: reason.trim() || null,
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      setNotice(
        target === 'approve'
          ? 'Yayıncı onaylandı; kullanıcı “Yayıncı” unvanını otomatik aldı ve bildirim gönderildi.'
          : target === 'reject'
            ? 'Başvuru reddedildi; kullanıcıya bildirim gönderildi.'
            : target === 'revoke'
              ? 'Yayıncılık sonlandırıldı; “Yayıncı” unvanı kaldırıldı ve kullanıcıya bildirim gönderildi.'
              : 'Başvuru incelemeye alındı; kullanıcıya bildirim gönderildi.'
      );
      query.reload();
      onChanged();
    } catch (caught) {
      setBusy(false);
      setError(adminErrorMessage(caught));
    }
  };

  const sendMessage = async () => {
    const body = messageBody.trim();
    if (!body) return;
    setMessageBusy(true);
    setMessageError(null);
    setMessageNotice(null);
    try {
      await adminRpc('admin_publisher_message', { p_user_id: userId, p_body: body });
      setMessageBody('');
      setMessageNotice(
        'Mesaj @sigo resmî hesabından yayıncıya gönderildi. Yayıncının yanıtı Destek gelen kutusuna düşer.'
      );
    } catch (caught) {
      setMessageError(adminErrorMessage(caught));
    } finally {
      setMessageBusy(false);
    }
  };

  const available = query.data?.wallet?.available_minor ?? 0;

  const pay = async () => {
    const minor = fullBalance ? null : Math.round(Number(amountUsd.replace(',', '.')) * 100);
    if (!fullBalance && (minor === null || !Number.isFinite(Number(minor)) || Number(minor) <= 0)) {
      setPayError('Tutar girin veya "tüm bakiyeyi öde" seçeneğini bırakın.');
      return;
    }
    if (minor !== null && Number(minor) > available) {
      setPayError('Girilen tutar çekilebilir bakiyeden büyük.');
      return;
    }
    if (reference.trim().length < 3) {
      setPayError('Sağlayıcı işlem referansı zorunludur (en az 3 karakter).');
      return;
    }
    setPayBusy(true);
    setPayError(null);
    setPayNotice(null);
    try {
      const result = await adminRpc<{ payout_id?: string; deduplicated?: boolean }>(
        'admin_publisher_pay',
        {
          p_user_id: userId,
          p_amount_minor: minor,
          p_reference: reference.trim(),
          p_note: payoutNote.trim() || null,
          p_idempotency_key: idempotency,
        }
      );
      setPayNotice(
        result?.deduplicated
          ? 'Bu istek anahtarıyla daha önce ödeme gönderilmiş; yeni makbuz oluşturulmadı.'
          : 'Ödeme gönderildi, çekilebilir bakiye sıfırlandı ve kullanıcıya onay bildirimi gitti.'
      );
      setReference('');
      setPayoutNote('');
      setAmountUsd('');
      setFullBalance(true);
      query.reload();
      onChanged();
    } catch (caught) {
      setPayError(adminErrorMessage(caught));
    } finally {
      setPayBusy(false);
    }
  };

  const data = query.data;
  const profile = data?.profile ?? null;
  const username = text(profile, 'username');
  const displayName = [text(profile, 'first_name'), text(profile, 'last_name')]
    .filter(Boolean)
    .join(' ');
  const accepted = new Set(data?.application.accepted_conditions ?? []);
  const decidable =
    data?.application.status === 'submitted' || data?.application.status === 'under_review';
  const totalPaid = (data?.payouts ?? []).reduce(
    (sum, payout) => sum + Number(payout.amount_minor ?? 0),
    0
  );

  return (
    <Sheet
      visible
      title={data ? `Yayıncı · @${username ?? shortId(userId)}` : 'Yayıncı başvurusu'}
      subtitle="Başvuru, şart onayları, fotoğraflar, bilgi talepleri, cüzdan ve ödeme makbuzları."
      onClose={() => {
        if (preview !== null) setPreview(null);
        else onClose();
      }}
    >
      {query.loading && !data ? <LoadingBlock /> : null}
      {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {notice ? <InfoBanner>{notice}</InfoBanner> : null}
      {data ? (
        <>
          {data.profile ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Avatar
                uri={text(profile, 'avatar_url')}
                name={displayName || username || 'Yayıncı'}
                userId={userId}
                size={54}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="heading" numberOfLines={1}>
                  {displayName || username || 'Yayıncı'}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                  @{username ?? shortId(userId)} · {text(profile, 'country_code') ?? '—'}
                </AppText>
              </View>
              <StatusBadge
                label={publisherStatus(data.application.status).label}
                tone={publisherStatus(data.application.status).tone}
              />
            </View>
          ) : null}

          <StatGrid>
            <StatTile
              label="Çekilebilir"
              value={fmtMoney(available)}
              tone="accent"
              hint="Ödeme yapıldığında sıfırlanır."
            />
            <StatTile
              label="Bekleyen kazanç"
              value={fmtMoney(data.wallet?.pending_minor)}
              hint="Henüz çekilebilir olmayan tutar."
            />
            <StatTile
              label="30 günde dakika"
              value={fmtNumber(data.stats?.minutes_30d ?? 0)}
              hint={`${data.stats?.answered_30d ?? 0} yanıtlanan çağrı · %${data.stats?.answer_rate_30d ?? 0} yanıt`}
            />
            <StatTile
              label="Toplam ödenen"
              value={fmtMoney(totalPaid)}
              hint={`${data.payouts.length} makbuz`}
            />
          </StatGrid>

          <SectionCard title="Başvuru">
            <KeyValueList
              rows={[
                {
                  label: 'Durum',
                  value: (
                    <StatusBadge
                      label={publisherStatus(data.application.status).label}
                      tone={publisherStatus(data.application.status).tone}
                    />
                  ),
                },
                {
                  label: 'Hesap durumu',
                  value: (
                    <StatusBadge
                      label={accountStatus(data.account?.status).label}
                      tone={accountStatus(data.account?.status).tone}
                    />
                  ),
                },
                { label: 'Rol', value: data.account?.role ?? '—' },
                { label: 'Dil', value: data.account?.language ?? '—' },
                {
                  label: 'KYC',
                  value: data.kyc ? (
                    <StatusBadge
                      label={kycStatus(data.kyc.status).label}
                      tone={kycStatus(data.kyc.status).tone}
                    />
                  ) : (
                    'Kayıt yok'
                  ),
                },
                { label: 'Kayıt', value: fmtDateTime(data.account?.created_at) },
                { label: 'Ülke', value: data.application.country_code ?? '—' },
                { label: 'İletişim e-postası', value: data.application.contact_email ?? '—' },
                { label: 'Biyografi', value: text(profile, 'bio') ?? '—' },
                {
                  label: 'Ajans üyelikleri',
                  value: data.agencies.length
                    ? data.agencies
                        .map((row) => `${row.agency_name} (${row.creator_status})`)
                        .join(', ')
                    : 'Yok',
                },
                { label: 'Varlık', value: cryptoAssetLabel(data.application.payout_asset) },
                { label: 'Ağ', value: cryptoNetworkLabel(data.application.payout_network) },
                {
                  label: 'Cüzdan adresi',
                  value: data.application.payout_address ?? data.application.payout_address_masked ?? '—',
                },
                { label: 'Şart sürümü', value: data.application.condition_version ?? '—' },
                { label: 'Gönderim', value: fmtDateTime(data.application.submitted_at) },
                { label: 'İnceleme', value: fmtDateTime(data.application.reviewed_at) },
                { label: 'Karar notu', value: data.application.decision_note ?? '—' },
                { label: 'Kendinden bahset', value: data.application.about ?? '—' },
              ]}
            />
          </SectionCard>

          <SectionCard title={`Kabul edilen şartlar (${data.conditions.length})`}>
            {data.conditions.length === 0 ? (
              <AppText variant="small" color={colors.textSecondary}>
                Bu sürüm için şart kaydı bulunamadı.
              </AppText>
            ) : (
              data.conditions.map((condition) => {
                const isAccepted = accepted.has(condition.code);
                return (
                  <View
                    key={condition.code}
                    style={{
                      gap: 4,
                      paddingVertical: spacing.sm,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                      <StatusBadge
                        label={isAccepted ? 'Kabul edildi' : condition.required ? 'Eksik' : 'İsteğe bağlı'}
                        tone={isAccepted ? 'success' : condition.required ? 'danger' : 'neutral'}
                      />
                      {condition.required ? (
                        <AppText variant="small" color={colors.muted}>
                          zorunlu
                        </AppText>
                      ) : null}
                    </View>
                    <AppText variant="small">{condition.text_tr ?? condition.text_en ?? condition.code}</AppText>
                  </View>
                );
              })
            )}
          </SectionCard>

          <SectionCard title={`Fotoğraflar (${data.photos.length})`}>
            {photoError ? <InfoBanner tone="warning">{photoError}</InfoBanner> : null}
            {data.photos.length === 0 ? (
              <AppText variant="small" color={colors.textSecondary}>
                Yayıncı henüz fotoğraf yüklememiş.
              </AppText>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {data.photos.map((photo) => {
                  const url = photoUrls[photo.storage_path];
                  return (
                    <Pressable
                      key={photo.id}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`${photo.ordinal}. yayıncı fotoğrafı tam ekran`}
                      onPress={() => void openPhoto(photo)}
                      style={{
                        width: 96,
                        height: 96,
                        borderRadius: radius.md,
                        overflow: 'hidden',
                        backgroundColor: colors.surfaceStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {url ? (
                        <Image
                          source={{ uri: url }}
                          style={{ width: '100%', height: '100%' }}
                          contentFit="cover"
                          transition={120}
                        />
                      ) : (
                        <AppText variant="heading" color={colors.muted}>
                          {photo.ordinal}
                        </AppText>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
            {data.photos.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Fotoğraf bağlantılarını yenile"
                  icon="refresh-outline"
                  tone="neutral"
                  onPress={() => setPhotoTick((value) => value + 1)}
                />
              </View>
            ) : null}
            <AppText variant="small" color={colors.muted}>
              Fotoğrafa dokununca 60 saniyelik imzalı bağlantıyla tam ekran açılır; herkese açık adres
              üretilmez. İmzalı bağlantılar 60 saniye sonra dolar; gerekirse yenileyin.
            </AppText>
          </SectionCard>

          <SectionCard title="Ödeme makbuzları">
            {data.payouts.length === 0 ? (
              <AppText variant="small" color={colors.textSecondary}>
                Henüz ödeme gönderilmemiş.
              </AppText>
            ) : (
              data.payouts.map((payout) => {
                const meta = publisherPayoutStatus(payout.status);
                return (
                  <View
                    key={payout.id}
                    style={{
                      gap: 4,
                      paddingVertical: spacing.sm,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: spacing.sm,
                      }}
                    >
                      <AppText variant="caption" style={{ fontWeight: '600' }}>
                        {fmtMoney(payout.amount_minor, payout.currency ?? 'USD')}
                      </AppText>
                      <StatusBadge label={meta.label} tone={meta.tone} />
                    </View>
                    <AppText variant="small" color={colors.textSecondary}>
                      {fmtDateTime(payout.sent_at)} · {payout.reference ?? '—'}
                    </AppText>
                    {payout.dispute_reason ? (
                      <AppText variant="small" color={colors.textSecondary}>
                        İtiraz: {payout.dispute_reason}
                      </AppText>
                    ) : null}
                    {payout.resolution_note ? (
                      <AppText variant="small" color={colors.textSecondary}>
                        Sonuç: {payout.resolution_note}
                      </AppText>
                    ) : null}
                  </View>
                );
              })
            )}
          </SectionCard>

          {canManage ? (
            <SectionCard
              title="Başvuru kararı"
              subtitle="Onay cüzdan adresini ödeme kanalına işler, kullanıcıya bildirim gönderir ve “Yayıncı” unvanını otomatik verir. Ret ve sonlandırma için gerekçe zorunludur."
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {decidable ? (
                  <>
                    <ActionPill
                      label="İncelemeye al"
                      icon="eye-outline"
                      tone="neutral"
                      onPress={() => {
                        setError(null);
                        setReason('');
                        setTarget('under_review');
                      }}
                    />
                    <ActionPill
                      label="Onayla"
                      icon="checkmark-circle-outline"
                      onPress={() => {
                        setError(null);
                        setReason('');
                        setTarget('approve');
                      }}
                    />
                    <ActionPill
                      label="Reddet"
                      icon="close-circle-outline"
                      tone="danger"
                      onPress={() => {
                        setError(null);
                        setReason('');
                        setTarget('reject');
                      }}
                    />
                  </>
                ) : null}
                {data.application.status === 'approved' ? (
                  <ActionPill
                    label="Yayıncılığı sonlandır"
                    icon="ban-outline"
                    tone="danger"
                    onPress={() => {
                      setError(null);
                      setReason('');
                      setTarget('revoke');
                    }}
                  />
                ) : null}
              </View>
              {data.application.status === 'draft' ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Kullanıcı henüz başvurusunu göndermedi; kararı gönderdiğinde verebilirsin.
                </AppText>
              ) : null}
              {data.application.status === 'rejected' ||
              data.application.status === 'withdrawn' ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Bu başvuru sonuçlanmış; kullanıcı yeniden başvurabilir.
                </AppText>
              ) : null}
            </SectionCard>
          ) : (
            <InfoBanner>Başvuru kararı için yayıncı yönetme yetkisi gerekir.</InfoBanner>
          )}

          {canManageInfo || canViewInfo ? (
            <SectionCard
              title="Bilgi talebi"
              subtitle="Onaydan önce veya onaylandıktan sonra kullanıcıdan banka hesabı / kimlik bilgisi isteyebilirsiniz. Talep uygulamadaki Bilgi Talepleri ekranına düşer ve kullanıcıya bildirim gider."
            >
              {canViewInfo ? (
                infoQuery.loading && !infoQuery.data ? (
                  <LoadingBlock label="Bilgi talepleri yükleniyor…" />
                ) : infoQuery.error && !infoQuery.data ? (
                  <ErrorBlock message={infoQuery.error} onRetry={infoQuery.reload} />
                ) : infoQuery.data && infoQuery.data.rows.length === 0 ? (
                  <AppText variant="small" color={colors.textSecondary}>
                    Bu kullanıcıya henüz bilgi talebi gönderilmemiş.
                  </AppText>
                ) : (
                  infoQuery.data?.rows.map((request) => {
                    const meta = infoStatusMeta(request.status);
                    return (
                      <View
                        key={request.id}
                        style={{
                          gap: 4,
                          paddingVertical: spacing.sm,
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: spacing.sm,
                          }}
                        >
                          <AppText variant="caption" style={{ fontWeight: '600' }}>
                            {infoKindLabel(request.kind)}
                          </AppText>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </View>
                        <AppText variant="small" color={colors.textSecondary}>
                          {fmtDateTime(request.created_at)}
                          {request.due_at ? ` · son gün ${fmtDateTime(request.due_at)}` : ''}
                          {request.overdue ? ' · GECİKMİŞ' : ''}
                        </AppText>
                        {request.message ? (
                          <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                            {request.message}
                          </AppText>
                        ) : null}
                      </View>
                    );
                  })
                )
              ) : null}
              <InfoRequestQuickActions
                userId={userId}
                username={username ?? undefined}
                onCreated={(message) => {
                  setNotice(message);
                  infoQuery.reload();
                }}
              />
              {!canManageInfo ? (
                <AppText variant="small" color={colors.muted}>
                  Yeni bilgi talebi göndermek için bilgi talebi yönetme yetkisi gerekir.
                </AppText>
              ) : null}
            </SectionCard>
          ) : null}

          {data.application.status === 'approved' && canMessage ? (
            <SectionCard
              title="Yayıncıya özel mesaj"
              subtitle="Mesaj @sigo resmî hesabından normal sohbet balonu olarak gider; yayıncının yanıtı Destek gelen kutusuna düşer."
            >
              {messageNotice ? <InfoBanner>{messageNotice}</InfoBanner> : null}
              {messageError ? <InfoBanner tone="danger">{messageError}</InfoBanner> : null}
              <AppText variant="caption" color={colors.textSecondary}>
                Mesaj (1–4000 karakter)
              </AppText>
              <TextInput
                value={messageBody}
                onChangeText={setMessageBody}
                placeholder="Yayıncıya gönderilecek özel mesajı yazın…"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={4000}
                style={{
                  minHeight: 80,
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
              <ActionPill
                label={messageBusy ? 'Gönderiliyor…' : 'Mesajı gönder'}
                icon="send-outline"
                disabled={messageBusy || messageBody.trim().length === 0}
                onPress={() => void sendMessage()}
              />
            </SectionCard>
          ) : null}

          {canFinance ? (
            <SectionCard title="Ödeme gönder">
              {data.application.status !== 'approved' ? (
                <InfoBanner tone="warning">
                  Yalnızca onaylı yayıncıya ödeme gönderilebilir. Başvuru durumu:{' '}
                  {publisherStatus(data.application.status).label}.
                </InfoBanner>
              ) : available <= 0 ? (
                <InfoBanner>
                  Çekilebilir bakiye yok; kazançlar bekleyen hesapta olduğunda ödeme yapabilirsin.
                </InfoBanner>
              ) : (
                <>
                  {payNotice ? <InfoBanner>{payNotice}</InfoBanner> : null}
                  {payError ? <InfoBanner tone="danger">{payError}</InfoBanner> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption">Tüm çekilebilir bakiyeyi öde</AppText>
                      <AppText variant="small" color={colors.textSecondary}>
                        {fmtMoney(available)} — hesap sıfırlansın
                      </AppText>
                    </View>
                    <Switch value={fullBalance} onValueChange={setFullBalance} />
                  </View>
                  {!fullBalance ? (
                    <>
                      <AppText variant="caption" color={colors.textSecondary}>
                        Tutar (USD)
                      </AppText>
                      <TextInput
                        value={amountUsd}
                        onChangeText={setAmountUsd}
                        placeholder={fmtMoney(available)}
                        placeholderTextColor={colors.muted}
                        keyboardType="decimal-pad"
                        style={{
                          height: 46,
                          borderRadius: radius.md,
                          borderWidth: 1,
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                          paddingHorizontal: spacing.md,
                          fontSize: 15,
                          color: colors.text,
                        }}
                      />
                    </>
                  ) : null}
                  <AppText variant="caption" color={colors.textSecondary}>
                    Sağlayıcı referansı (zorunlu)
                  </AppText>
                  <TextInput
                    value={reference}
                    onChangeText={setReference}
                    placeholder="TX hash veya havale no"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="characters"
                    style={{
                      height: 46,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                      paddingHorizontal: spacing.md,
                      fontSize: 15,
                      color: colors.text,
                    }}
                  />
                  <AppText variant="caption" color={colors.textSecondary}>
                    Makbuz notu (isteğe bağlı)
                  </AppText>
                  <TextInput
                    value={payoutNote}
                    onChangeText={setPayoutNote}
                    placeholder="Örneğin: aralık dönemi kazanç ödemesi."
                    placeholderTextColor={colors.muted}
                    multiline
                    style={{
                      minHeight: 64,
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
                    İstek anahtarı {idempotency}
                  </AppText>
                  <ActionPill
                    label={payBusy ? 'Gönderiliyor…' : 'Ödemeyi gönder'}
                    icon="cash-outline"
                    disabled={payBusy}
                    onPress={() => void pay()}
                  />
                </>
              )}
            </SectionCard>
          ) : null}
        </>
      ) : null}

      <ReasonSheet
        visible={target !== null}
        title={target ? REVIEW_TITLE[target] : ''}
        description={
          target === 'approve'
            ? 'Onay kullanıcıya “Yayıncı” unvanını otomatik verir, cüzdan adresini ödeme kanalına işler ve bildirim gönderir. Karar notu isteğe bağlıdır.'
            : target === 'under_review'
              ? 'Kullanıcıya incelemenin başladığı bildirilir. Karar notu isteğe bağlıdır.'
              : 'Gerekçe kullanıcıya gösterilir ve denetim kaydına yazılır.'
        }
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={target ? REVIEW_TITLE[target] : 'Kaydet'}
        danger={target === 'reject' || target === 'revoke'}
        busy={busy}
        error={error}
        confirmDisabled={
          busy || ((target === 'reject' || target === 'revoke') && reason.trim().length < 3)
        }
        reasonLabel={
          target === 'reject' || target === 'revoke'
            ? 'Gerekçe (zorunlu, en az 3 karakter)'
            : 'Karar notu (isteğe bağlı)'
        }
        reasonPlaceholder={
          target === 'approve'
            ? 'Örneğin: fotoğraf kalitesi uygun, yayına başladın.'
            : target === 'reject'
              ? 'Örneğin: yüklenen fotoğraflar başvuru şartlarına uygun değil.'
              : target === 'revoke'
                ? 'Örneğin: yayıncılık kuralları ihlal edildi.'
                : 'Örneğin: başvuru ayrıntılı inceleniyor.'
        }
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
            setError(null);
          }
        }}
        onConfirm={() => void runReview()}
      />

      <Modal
        visible={preview !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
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
            <View
              style={{
                flex: 1,
                justifyContent: 'center',
                padding: spacing.lg,
                gap: spacing.md,
              }}
            >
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
