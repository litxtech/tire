import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { colors, radius, spacing } from '@/constants/theme';
import type {
  AdminReportSnapshot,
  AdminReportSnapshotMedia,
  AdminReportSnapshotSubject,
  ReportPerson,
} from '@/features/admin/api';
import { fmtDateTime } from '@/features/admin/format';
import type { Tone } from '@/features/admin/labels';
import { ReportPersonCard } from '@/features/admin/ReportPeople';
import { KeyValueList, SectionCard, StatusBadge } from '@/features/admin/ui';

/**
 * Şikayet anlık görüntüsü (`reports.content_snapshot`) — yönetici, bildirilen
 * içeriği (yayın penceresi, mesaj, hikâye, gönderi, profil) şikayet açıldığı
 * andaki hâliyle görür. İçerik sonradan silinse bile bu blok değişmez.
 */

const TYPE_META: Record<string, { label: string; tone: Tone }> = {
  feed_post: { label: 'Gönderi', tone: 'accent' },
  feed_comment: { label: 'Yorum', tone: 'neutral' },
  private_photo: { label: 'Özel Fotoğraf', tone: 'neutral' },
  story: { label: 'Hikâye', tone: 'accent' },
  message: { label: 'Mesaj', tone: 'accent' },
  room_message: { label: 'Oda Mesajı', tone: 'accent' },
  live_stream: { label: 'Canlı Yayın', tone: 'accent' },
  user: { label: 'Kullanıcı', tone: 'neutral' },
};

const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  visible: { label: 'Yayında', tone: 'success' },
  active: { label: 'Yayında', tone: 'success' },
  live: { label: 'Canlı', tone: 'success' },
  ended: { label: 'Bitti', tone: 'neutral' },
  sold: { label: 'Satıldı', tone: 'success' },
  under_review: { label: 'İncelemede', tone: 'warning' },
  withdrawn: { label: 'Çekildi', tone: 'neutral' },
  removed: { label: 'Gizlendi', tone: 'danger' },
  deleted: { label: 'Silindi', tone: 'neutral' },
};

const SURFACE_LABELS: Record<string, string> = {
  live_stage: 'Canlı yayın ekranı',
  call: 'Arama ekranı',
  chat: 'Sohbet ekranı',
  room: 'Topluluk odası',
  feed: 'Akış',
  story: 'Hikâye',
  private_photo: 'Özel fotoğraf',
  profile: 'Profil',
};

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
};

function textOf(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() ? value : null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

function timeLabel(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(date);
  } catch {
    return value;
  }
}

interface SnapshotGiftRow {
  sender_id?: string | null;
  gift_name?: string | null;
  quantity?: number | null;
  total_coins?: number | null;
  at?: string | null;
}

function snapshotContextRows(snapshot: AdminReportSnapshot): { label: string; value: string }[] {
  const ctx = (snapshot.context ?? {}) as Record<string, unknown>;
  const rows: { label: string; value: string }[] = [];
  const push = (label: string, value: unknown) => {
    const shown = textOf(value);
    if (shown !== null) rows.push({ label, value: shown });
  };
  const pushDate = (label: string, value: unknown) => {
    const shown = textOf(value);
    if (shown !== null) rows.push({ label, value: fmtDateTime(shown) });
  };
  const pushJson = (label: string, value: unknown) => {
    if (value === null || value === undefined) return;
    if (typeof value === 'object') {
      rows.push({ label, value: JSON.stringify(value) });
      return;
    }
    push(label, value);
  };
  switch (snapshot.type) {
    case 'live_stream':
      push('Yayın başlığı', ctx.title);
      push('Yayın açıklaması', ctx.description);
      push('Yayın odası', ctx.room_name);
      pushDate('Başlangıç', ctx.started_at);
      pushDate('Bitiş', ctx.ended_at);
      push('Bitiş nedeni', ctx.end_reason);
      push('İzleyici (o an)', ctx.viewer_count_now);
      push('İzleyici (zirve)', ctx.peak_viewers);
      push('Hediye coin', ctx.gift_coins);
      push('Hediye sayısı', ctx.gift_count);
      if (textOf(ctx.pk_battle_id)) rows.push({ label: 'PK savaşı', value: 'Var' });
      if (textOf(ctx.cobroadcast_id)) rows.push({ label: 'Eş yayın', value: 'Var' });
      break;
    case 'message':
    case 'room_message': {
      const kind = textOf(ctx.conversation_kind);
      push(
        'Sohbet türü',
        kind === 'group'
          ? 'Topluluk grubu'
          : kind === 'agency'
            ? 'Ajans sohbeti'
            : kind === 'direct'
              ? 'Özel sohbet'
              : kind,
      );
      push('Sohbet başlığı', ctx.conversation_title);
      push('Mesaj türü', ctx.message_kind);
      pushDate('Düzenlenme', ctx.edited_at);
      pushJson('Hediye bilgisi', ctx.gift);
      pushJson('Arama bilgisi', ctx.call);
      break;
    }
    case 'story':
      push('Konum', ctx.location_label);
      pushDate('Bitiş', ctx.expires_at);
      push('Rezervasyon (coin)', ctx.reservation_price_coins);
      push('Ülke', ctx.country_code);
      break;
    case 'private_photo':
      push('Fiyat (coin)', ctx.price_coins);
      pushDate('Satın alınma', ctx.sold_at);
      pushDate('Kaldırılma', ctx.removed_at);
      break;
    case 'feed_post':
      push('Ülke', ctx.country_code);
      pushDate('Kaldırılma', ctx.removed_at);
      push('Kaldırma nedeni', ctx.removal_reason);
      break;
    case 'feed_comment':
      push('Gönderi önizleme', ctx.post_preview);
      break;
    case 'user': {
      const subject = snapshot.subject ?? null;
      push('Cinsiyet', ctx.gender);
      push('Dakika ücreti', ctx.price_per_minute);
      if (typeof ctx.discoverable === 'boolean') {
        rows.push({ label: 'Keşfette', value: ctx.discoverable ? 'Açık' : 'Kapalı' });
      }
      const badges = [
        subject?.identity_verified ? 'Kimlik doğrulandı' : null,
        subject?.is_publisher ? 'Yayıncı' : null,
      ].filter(Boolean);
      if (badges.length > 0) rows.push({ label: 'Rozetler', value: badges.join(', ') });
      break;
    }
    default:
      break;
  }
  return rows;
}

function mediaAspect(item: AdminReportSnapshotMedia): number {
  const width = Number(item.width);
  const height = Number(item.height);
  if (width > 0 && height > 0) return Math.min(1.8, Math.max(0.6, width / height));
  return 1.4;
}

function openUrl(url: string | null | undefined): void {
  if (!url) return;
  void Linking.openURL(url).catch(() => undefined);
}

/** Anlık görüntüdeki profil kartını kişi kartına çevirir (avatar + ad + rozetler). */
function subjectToPerson(subject: AdminReportSnapshotSubject | null): ReportPerson | null {
  if (!subject) return null;
  if (!subject.user_id && !subject.username && !subject.display_name) return null;
  return {
    user_id: subject.user_id ?? '',
    username: subject.username ?? null,
    display_name: subject.display_name ?? null,
    avatar_url: subject.avatar_url ?? null,
    avatar_character: null,
    country_code: subject.country_code ?? null,
    account_status: null,
    account_status_label: null,
    deleted: false,
    banned: false,
    identity_verified: Boolean(subject.identity_verified),
    is_publisher: Boolean(subject.is_publisher),
  };
}

export function ReportSnapshotView({
  snapshot,
  onOpenPerson,
}: {
  snapshot: AdminReportSnapshot;
  onOpenPerson?: (userId: string) => void;
}) {
  const [zoom, setZoom] = useState<string | null>(null);
  const type = snapshot.type ?? '';
  const typeInfo = TYPE_META[type] ?? { label: type || '—', tone: 'neutral' as Tone };
  const statusValue = snapshot.status ?? '';
  const statusInfo =
    type === 'user'
      ? null
      : STATUS_META[statusValue] ?? (statusValue ? { label: statusValue, tone: 'neutral' as Tone } : null);
  const subject = snapshot.subject ?? null;
  const subjectPerson = subjectToPerson(subject);
  const evidence = snapshot.evidence ?? {};
  const screenshots = (evidence.screenshots ?? []).filter(
    (item) => item && typeof item.url === 'string' && item.url
  );
  const chat = (evidence.chat ?? []).filter(
    (line) => line && typeof line.body === 'string' && line.body.trim().length > 0
  );
  const media = (snapshot.media ?? []).filter(
    (item) => item && typeof item.url === 'string' && item.url
  );
  const contextRows = snapshotContextRows(snapshot);
  const recentGifts = Array.isArray(snapshot.context?.recent_gifts)
    ? ((snapshot.context?.recent_gifts as SnapshotGiftRow[]).filter(
        (gift) => gift && typeof gift === 'object'
      ))
    : [];
  const evidenceRows: { label: string; value: string }[] = [];
  if (evidence.surface) {
    evidenceRows.push({
      label: 'Yakalandığı ekran',
      value: SURFACE_LABELS[evidence.surface] ?? evidence.surface,
    });
  }
  if (evidence.platform) {
    evidenceRows.push({
      label: 'Platform',
      value: PLATFORM_LABELS[evidence.platform] ?? evidence.platform,
    });
  }
  if (evidence.app_version) evidenceRows.push({ label: 'Uygulama sürümü', value: evidence.app_version });
  if (evidence.note) evidenceRows.push({ label: 'Delil notu', value: evidence.note });

  const headerRows: { label: string; value: ReactNode }[] = [
    { label: 'Tür', value: <StatusBadge label={typeInfo.label} tone={typeInfo.tone} /> },
  ];
  if (statusInfo) {
    headerRows.push({
      label: 'Şikayet anındaki durum',
      value: <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />,
    });
  }
  headerRows.push({ label: 'Kayıt zamanı', value: fmtDateTime(snapshot.captured_at) });
  if (subject?.bio && type !== 'user') headerRows.push({ label: 'Biyografi', value: subject.bio });

  const subjectRole =
    type === 'user' ? 'Şikayet edilen hesap · anlık görüntüdeki hâli' : 'İçeriğin sahibi · anlık görüntüdeki hâli';
  const hasScreenshot = screenshots.length > 0;
  const evidenceSummary = hasScreenshot
    ? `Şikayet formu açılırken ekran görüntüsü alındı ve yüklendi (${screenshots.length}).`
    : 'Ekran görüntüsü yakalanamadı (ekran koruması, web ya da yakalama hatası). İçerik sunucu anlık görüntüsünde saklı.';

  return (
    <SectionCard
      title="Şikayet anındaki içerik"
      subtitle={snapshot.captured_at ? `Kayıt: ${fmtDateTime(snapshot.captured_at)}` : undefined}
    >
      <AppText variant="small" color={colors.textSecondary}>
        Şikayet açıldığı anda kaydedildi; içerik sonradan silinse, değiştirilse ya da yayın bitse bile bu bölüm değişmez.
      </AppText>

      {subjectPerson ? (
        <ReportPersonCard
          person={subjectPerson}
          role={subjectRole}
          onPress={onOpenPerson && subjectPerson.user_id ? onOpenPerson : undefined}
        />
      ) : null}

      <KeyValueList rows={headerRows} />

      {type !== 'user' && snapshot.text?.trim() ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            İçerik metni
          </AppText>
          <AppText variant="body">{snapshot.text}</AppText>
        </View>
      ) : null}

      {media.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            İçerik medyası ({media.length}) — büyütmek için dokunun
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {media.map((item, index) => {
              const url = item.url as string;
              const isVideo = item.kind === 'video' || (item.content_type ?? '').startsWith('video/');
              const isImage =
                !isVideo &&
                (item.kind === 'photo' ||
                  item.kind === 'image' ||
                  (item.content_type ?? '').startsWith('image/') ||
                  !item.kind);
              if (isImage || isVideo) {
                return (
                  <Pressable
                    key={index}
                    accessibilityRole="imagebutton"
                    accessibilityLabel="İçerik medyasını aç"
                    onPress={() => {
                      if (isImage) setZoom(url);
                      else openUrl(url);
                    }}
                  >
                    <Image
                      source={{ uri: item.thumb_url ?? url }}
                      style={{
                        width: 132,
                        aspectRatio: mediaAspect(item),
                        borderRadius: radius.md,
                        backgroundColor: colors.surfaceStrong,
                      }}
                      contentFit="cover"
                      transition={120}
                    />
                    {isVideo ? (
                      <View
                        style={{
                          position: 'absolute',
                          right: 6,
                          bottom: 6,
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: 'rgba(0,0,0,0.55)',
                        }}
                      >
                        <Ionicons name="play" size={13} color="#FFFFFF" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              }
              return (
                <Pressable
                  key={index}
                  accessibilityRole="link"
                  onPress={() => openUrl(url)}
                  style={{
                    paddingVertical: spacing.xs,
                    paddingHorizontal: spacing.sm,
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceStrong,
                  }}
                >
                  <AppText variant="small" color={colors.accent}>
                    {item.file_name ?? item.kind ?? 'Ek'}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {contextRows.length > 0 ? <KeyValueList rows={contextRows} /> : null}

      {recentGifts.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Son hediyeler ({recentGifts.length})
          </AppText>
          {recentGifts.map((gift, index) => (
            <AppText key={index} variant="small" color={colors.textSecondary}>
              {`${timeLabel(gift.at)} · ${gift.gift_name || 'Hediye'}${
                gift.quantity && Number(gift.quantity) > 1 ? ` x${gift.quantity}` : ''
              }${gift.total_coins !== null && gift.total_coins !== undefined ? ` · ${gift.total_coins} coin` : ''}`}
            </AppText>
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing.xs }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Deliller
        </AppText>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: hasScreenshot ? colors.successSoft : colors.warningSoft,
          }}
        >
          <Ionicons
            name={hasScreenshot ? 'camera' : 'camera-outline'}
            size={22}
            color={hasScreenshot ? colors.success : colors.warning}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontWeight: '800' }} color={hasScreenshot ? colors.success : colors.warning}>
              {hasScreenshot ? `Ekran görüntüsü alındı (${screenshots.length})` : 'Ekran görüntüsü yakalanamadı'}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {evidenceSummary}
            </AppText>
          </View>
        </View>
        {evidenceRows.length > 0 ? <KeyValueList rows={evidenceRows} /> : null}
      </View>

      {screenshots.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Ekran görüntüleri ({screenshots.length}) — büyütmek için dokunun
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {screenshots.map((shot, index) => {
              const label = shot.label?.trim() || `Ekran görüntüsü ${index + 1}`;
              return (
                <Pressable
                  key={`${shot.url}-${index}`}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={label}
                  onPress={() => setZoom(shot.url)}
                  style={({ pressed }) => ({ gap: 4, opacity: pressed ? 0.8 : 1 })}
                >
                  <Image
                    source={{ uri: shot.url }}
                    style={{
                      width: 132,
                      height: 220,
                      borderRadius: radius.md,
                      backgroundColor: colors.surfaceStrong,
                    }}
                    contentFit="cover"
                    transition={120}
                  />
                  <AppText
                    variant="caption"
                    color={colors.textSecondary}
                    numberOfLines={2}
                    style={{ maxWidth: 132 }}
                  >
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {chat.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Sohbet dökümü (şikayet anındaki son {chat.length} satır)
          </AppText>
          <View
            style={{
              gap: spacing.xs,
              padding: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: colors.surfaceStrong,
            }}
          >
            {chat.map((line, index) => (
              <View key={index} style={{ gap: 1 }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {`${timeLabel(line.at)} · ${line.sender_name || 'Sigo'}${line.kind === 'gift' ? ' · Hediye' : ''}`}
                </AppText>
                <AppText variant="small">{line.body}</AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <FullscreenImageModal
        visible={zoom !== null}
        uri={zoom}
        onClose={() => setZoom(null)}
      />
    </SectionCard>
  );
}
