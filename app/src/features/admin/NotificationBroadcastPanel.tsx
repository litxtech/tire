import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtDateTime, fmtNumber, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  Sheet,
  StatGrid,
  StatTile,
} from '@/features/admin/ui';
import {
  bannerImageErrorMessage,
  pickCampaignBannerImage,
  uploadCampaignBannerImage,
} from '@/features/campaigns/bannerImage';

/**
 * Sigo Hesabı > Bildirimler > Toplu Bildirim (mobil yönetim paneli).
 *
 * Web panelle aynı RPC'leri kullanır: admin_notification_broadcast_audiences,
 * admin_notification_broadcast_send, admin_notification_broadcasts,
 * admin_notification_broadcast_readers. Görsel, kampanya bannerı yükleyicisiyle
 * (R2) yüklenir; adres https olduğu için sunucu doğrulamasından geçer.
 */

type Audience = 'all' | 'female' | 'male';

interface AudienceCounts {
  all: number;
  female: number;
  male: number;
}

interface BroadcastRow {
  id: string;
  title: string;
  body: string;
  link: string | null;
  image_url: string | null;
  audience: Audience;
  recipient_count: number;
  push_count: number;
  created_at: string;
  created_by: string | null;
  created_by_username: string | null;
  total_recipients: number;
  read_count: number;
}

interface BroadcastList {
  total: number;
  limit: number;
  offset: number;
  rows: BroadcastRow[];
}

interface SendResult {
  id: string;
  audience: Audience;
  sent: number;
  pushed: number;
  targets: number;
}

interface ReaderRow {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  read_at: string | null;
  created_at: string;
}

interface ReadersResponse {
  total: number;
  read_count: number;
  unread_count: number;
  limit: number;
  offset: number;
  rows: ReaderRow[];
}

const AUDIENCE_LABEL: Record<Audience, string> = {
  all: 'Tümü',
  female: 'Kadın',
  male: 'Erkek',
};

const GENDER_LABEL: Record<string, string> = {
  female: 'Kadın',
  male: 'Erkek',
  other: 'Diğer',
  prefer_not_to_say: 'Belirtmek istemiyor',
  bisexual: 'Biseksüel',
  lesbian: 'Lezbiyen',
  gay: 'Gay',
  trans_woman: 'Trans kadın',
  trans_man: 'Trans erkek',
};

const HISTORY_PAGE = 10;
const READER_PAGE = 25;

function personName(row: {
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}): string {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—';
}

function validLink(value: string): boolean {
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  return /^https?:\/\/\S+$/i.test(value);
}

function AvatarDot({ uri, name, size = 36 }: { uri?: string | null; name: string; size?: number }) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceStrong }}
        contentFit="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.surfaceStrong,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText style={{ fontWeight: '700' }} color={colors.textSecondary}>
        {name.slice(0, 1).toUpperCase()}
      </AppText>
    </View>
  );
}

function ReadersSheet({
  broadcast,
  onClose,
}: {
  broadcast: BroadcastRow;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search.trim());

  const readers = useAdminQuery(
    useCallback(
      () =>
        adminRpc<ReadersResponse>('admin_notification_broadcast_readers', {
          p_broadcast_id: broadcast.id,
          p_filter: filter,
          p_search: debounced || null,
          p_limit: READER_PAGE,
          p_offset: offset,
        }),
      [broadcast.id, filter, debounced, offset]
    )
  );

  const data = readers.data;
  const rows = data?.rows ?? [];

  return (
    <Sheet
      visible
      title={broadcast.title}
      subtitle={
        data
          ? `${fmtNumber(data.read_count)} okudu · ${fmtNumber(data.unread_count)} okunmadı`
          : 'Alıcılar yükleniyor…'
      }
      onClose={onClose}
      footer={<Button label="Kapat" variant="secondary" onPress={onClose} />}
    >
      <View
        style={{
          flexDirection: 'row',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        {broadcast.image_url ? (
          <Image
            source={{ uri: broadcast.image_url }}
            style={{ width: 48, height: 62, borderRadius: radius.sm, backgroundColor: colors.surfaceStrong }}
            contentFit="cover"
          />
        ) : null}
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="small" color={colors.textSecondary} style={{ lineHeight: 18 }}>
            {broadcast.body}
          </AppText>
          {broadcast.link ? (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              Bağlantı: {broadcast.link}
            </AppText>
          ) : null}
        </View>
      </View>

      <ChipBar
        options={[
          { value: 'all', label: `Tümü (${fmtNumber(broadcast.total_recipients)})` },
          { value: 'read', label: `Okuyanlar (${fmtNumber(data?.read_count ?? 0)})` },
          { value: 'unread', label: `Okumayanlar (${fmtNumber(data?.unread_count ?? 0)})` },
        ]}
        value={filter}
        onChange={(value) => {
          setFilter(value);
          setOffset(0);
        }}
      />
      <SearchField
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setOffset(0);
        }}
        placeholder="Kullanıcı adı, ad veya soyad ara"
      />

      {readers.loading && !data ? <LoadingBlock label="Alıcılar yükleniyor…" /> : null}
      {readers.error && !data ? <ErrorBlock message={readers.error} onRetry={readers.reload} /> : null}
      {data && rows.length === 0 ? (
        <EmptyBlock
          title={
            filter === 'read'
              ? 'Bu bildirimi henüz okuyan yok'
              : filter === 'unread'
                ? 'Okumayan kalmadı'
                : 'Kayıt bulunamadı'
          }
        />
      ) : null}
      {rows.map((row) => {
        const name = personName(row);
        return (
          <View
            key={row.user_id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingVertical: spacing.sm,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <AvatarDot uri={row.avatar_url} name={name} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                {name}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                @{row.username ?? '—'}
                {row.gender ? ` · ${GENDER_LABEL[row.gender] ?? row.gender}` : ''}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                Gönderim: {fmtDateTime(row.created_at)}
              </AppText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              {row.read_at ? (
                <>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 3,
                      borderRadius: radius.full,
                      backgroundColor: colors.successSoft,
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={12} color={colors.success} />
                    <AppText variant="small" color={colors.success} style={{ fontWeight: '700' }}>
                      Okudu
                    </AppText>
                  </View>
                  <AppText variant="small" color={colors.muted}>
                    {fmtRelative(row.read_at)}
                  </AppText>
                </>
              ) : (
                <View
                  style={{
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 3,
                    borderRadius: radius.full,
                    backgroundColor: colors.warningSoft,
                  }}
                >
                  <AppText variant="small" color={colors.warning} style={{ fontWeight: '700' }}>
                    Okunmadı
                  </AppText>
                </View>
              )}
            </View>
          </View>
        );
      })}
      {data ? <Pager total={data.total} limit={READER_PAGE} offset={offset} onChange={setOffset} /> : null}
    </Sheet>
  );
}

export function NotificationBroadcastPanel() {
  const { has } = useAdmin();
  const canView = has('official_messages.view') || has('notifications.view');
  const canSend = has('official_messages.send') || has('notifications.manage');

  const audiences = useAdminQuery(
    useCallback(() => adminRpc<AudienceCounts>('admin_notification_broadcast_audiences'), []),
    canView
  );

  const [audience, setAudience] = useState<Audience>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [readerTarget, setReaderTarget] = useState<BroadcastRow | null>(null);

  const history = useAdminQuery(
    useCallback(
      () =>
        adminRpc<BroadcastList>('admin_notification_broadcasts', {
          p_limit: HISTORY_PAGE,
          p_offset: offset,
        }),
      [offset]
    ),
    canView
  );

  if (!canView) return <InfoBanner>Toplu bildirim için yetki gerekir.</InfoBanner>;

  const counts = audiences.data;
  const titleTrimmed = title.trim();
  const bodyTrimmed = body.trim();
  const linkTrimmed = link.trim();
  const linkValid = !linkTrimmed || validLink(linkTrimmed);
  const targetCount = counts ? counts[audience] : 0;
  const valid = titleTrimmed.length >= 1 && bodyTrimmed.length >= 1 && linkValid;

  const chooseImage = async () => {
    setFormError(null);
    setImageBusy(true);
    try {
      const file = await pickCampaignBannerImage();
      if (!file) {
        setImageBusy(false);
        return;
      }
      const url = await uploadCampaignBannerImage(file);
      setImageUrl(url);
      setImageBusy(false);
    } catch (caught) {
      setImageBusy(false);
      setFormError(bannerImageErrorMessage(caught));
    }
  };

  const performSend = async () => {
    setSending(true);
    setFormError(null);
    try {
      const result = await adminRpc<SendResult>('admin_notification_broadcast_send', {
        p_title: titleTrimmed,
        p_body: bodyTrimmed,
        p_audience: audience,
        p_link: linkTrimmed || null,
        p_image_url: imageUrl,
      });
      Alert.alert(
        'Bildirim gönderildi',
        `${fmtNumber(result.sent)} kişiye bildirim düştü, ${fmtNumber(result.pushed)} cihaza push kuyruğa eklendi.`
      );
      setTitle('');
      setBody('');
      setLink('');
      setImageUrl(null);
      if (offset === 0) history.reload();
      else setOffset(0);
      audiences.reload();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : 'Bildirim gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  const confirmSend = () => {
    if (!valid || sending || !canSend || targetCount === 0) return;
    Alert.alert(
      'Toplu bildirim',
      `"${titleTrimmed}" bildirimi ${AUDIENCE_LABEL[audience]} kitlesine (${fmtNumber(targetCount)} kişi) gönderilecek. Gönderim geri alınamaz. Emin misin?`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Gönder', style: 'destructive', onPress: () => void performSend() },
      ]
    );
  };

  return (
    <>
      <StatGrid>
        <StatTile
          label="Tüm kullanıcılar"
          value={counts ? fmtNumber(counts.all) : '…'}
          hint="Etkin, yönetici olmayan"
        />
        <StatTile label="Kadın" value={counts ? fmtNumber(counts.female) : '…'} />
        <StatTile label="Erkek" value={counts ? fmtNumber(counts.male) : '…'} />
      </StatGrid>
      {audiences.error && !counts ? <ErrorBlock message={audiences.error} onRetry={audiences.reload} /> : null}

      {canSend ? (
        <SectionCard
          title="Yeni toplu bildirim"
          subtitle="@sigo hesabının bildirim kutusundan gönderilir; cihazlara push gider"
        >
          <ChipBar
            options={[
              { value: 'all', label: `Tümü${counts ? ` (${fmtNumber(counts.all)})` : ''}` },
              { value: 'female', label: `Kadın${counts ? ` (${fmtNumber(counts.female)})` : ''}` },
              { value: 'male', label: `Erkek${counts ? ` (${fmtNumber(counts.male)})` : ''}` },
            ]}
            value={audience}
            onChange={(value) => setAudience(value as Audience)}
          />
          <Input
            label="Başlık"
            value={title}
            onChangeText={setTitle}
            maxLength={100}
            placeholder="Örn. Yılbaşı etkinliği başladı"
          />
          <Input
            label="Açıklama"
            value={body}
            onChangeText={setBody}
            maxLength={1000}
            multiline
            placeholder="Kullanıcının bildirim kutusunda ve push bildiriminde görünecek metin"
            style={{ height: 110, paddingTop: spacing.md, textAlignVertical: 'top' }}
          />
          <Input
            label="Bağlantı (isteğe bağlı)"
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={500}
            placeholder="/wallet veya https://sigochat.com/…"
          />
          {!linkValid ? (
            <AppText variant="small" color={colors.danger}>
              Bağlantı “/” ile uygulama içi yol ya da http(s):// ile tam adres olmalı.
            </AppText>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
            <ActionPill
              label={imageBusy ? 'Görsel yükleniyor…' : imageUrl ? 'Görseli değiştir' : 'Görsel ekle'}
              icon="image-outline"
              tone="accent"
              disabled={imageBusy}
              onPress={() => void chooseImage()}
            />
            {imageUrl ? (
              <ActionPill label="Görseli kaldır" icon="close-circle-outline" tone="neutral" onPress={() => setImageUrl(null)} />
            ) : null}
          </View>
          <AppText variant="small" color={colors.muted}>
            Görsel bildirimde küçük bir kutu olarak görünür; kullanıcı dokununca tam ekran açılır.
          </AppText>

          {/* Küçük bildirim önizlemesi */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText style={{ fontWeight: '800', fontSize: 18 }} color="#FFFFFF">
                S
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                {titleTrimmed || 'Bildirim başlığı'}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={3}>
                {bodyTrimmed || 'Bildirim açıklaması burada görünür.'}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                @sigo · şimdi
              </AppText>
            </View>
            {imageUrl ? (
              <Image
                source={{ uri: imageUrl }}
                style={{ width: 44, height: 56, borderRadius: radius.sm, backgroundColor: colors.surfaceStrong }}
                contentFit="cover"
              />
            ) : null}
          </View>

          <AppText variant="small" color={colors.textSecondary}>
            {title.length}/100 başlık · {body.length}/1000 açıklama · {AUDIENCE_LABEL[audience]} kitlesi{' '}
            {counts ? `${fmtNumber(targetCount)} kişi` : ''}
          </AppText>
          {formError ? (
            <AppText variant="small" color={colors.danger}>
              {formError}
            </AppText>
          ) : null}
          <Button
            label="Bildirimi gönder"
            disabled={!valid || targetCount === 0 || imageBusy}
            loading={sending}
            onPress={confirmSend}
          />
        </SectionCard>
      ) : (
        <InfoBanner>Göndermek için official_messages.send veya notifications.manage yetkisi gerekir.</InfoBanner>
      )}

      <SectionCard
        title="Gönderilen bildirimler"
        subtitle="Okuyan ve okumayan hesapları görebilirsin"
        right={
          <ActionPill label="Yenile" icon="refresh-outline" tone="neutral" onPress={history.reload} />
        }
      >
        {history.loading && !history.data ? <LoadingBlock label="Geçmiş yükleniyor…" /> : null}
        {history.error && !history.data ? <ErrorBlock message={history.error} onRetry={history.reload} /> : null}
        {history.data && history.data.rows.length === 0 ? (
          <EmptyBlock title="Henüz toplu bildirim yok" hint="Yukarıdan ilk bildirimini yazıp gönder." />
        ) : null}
        {history.data?.rows.map((row) => {
          const total = row.total_recipients || row.recipient_count;
          const pct = total > 0 ? Math.round((row.read_count / total) * 100) : 0;
          return (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`${row.title} okuyanları`}
              onPress={() => setReaderTarget(row)}
              style={({ pressed }) => ({
                gap: spacing.xs,
                padding: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
                {row.image_url ? (
                  <Image
                    source={{ uri: row.image_url }}
                    style={{ width: 40, height: 52, borderRadius: radius.sm, backgroundColor: colors.surfaceStrong }}
                    contentFit="cover"
                  />
                ) : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption" style={{ fontWeight: '700' }}>
                    {row.title}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                    {row.body}
                  </AppText>
                  <AppText variant="small" color={colors.muted} numberOfLines={1}>
                    {AUDIENCE_LABEL[row.audience] ?? row.audience} · {fmtNumber(row.recipient_count)} kişi ·{' '}
                    {fmtNumber(row.push_count)} push
                  </AppText>
                  {row.link ? (
                    <AppText variant="small" color={colors.muted} numberOfLines={1}>
                      Bağlantı: {row.link}
                    </AppText>
                  ) : null}
                </View>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                }}
              >
                <AppText variant="small" color={colors.muted}>
                  @{row.created_by_username ?? '—'} · {fmtRelative(row.created_at)}
                </AppText>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 4,
                    borderRadius: radius.full,
                    backgroundColor: colors.accentSoft,
                  }}
                >
                  <Ionicons name="eye-outline" size={12} color={colors.accent} />
                  <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
                    {fmtNumber(row.read_count)} okudu · %{pct}
                  </AppText>
                </View>
              </View>
            </Pressable>
          );
        })}
        {history.data ? (
          <Pager
            total={history.data.total}
            limit={HISTORY_PAGE}
            offset={offset}
            onChange={setOffset}
          />
        ) : null}
      </SectionCard>

      {readerTarget ? (
        <ReadersSheet broadcast={readerTarget} onClose={() => setReaderTarget(null)} />
      ) : null}
    </>
  );
}
