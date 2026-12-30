import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge, KeyValue } from '../components/ui';
import { formatDateTime, formatTime, shortId } from '../lib/format';

/**
 * Şikayet anlık görüntüsü (`reports.content_snapshot`) — yönetici, bildirilen
 * içeriği (yayın penceresi, mesaj, hikâye, gönderi, profil) şikayet açıldığı
 * andaki hâliyle görür. İçerik sonradan silinse bile bu blok değişmez.
 */

export interface SnapshotSubject {
  user_id?: string | null;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  country_code?: string | null;
  bio?: string | null;
  identity_verified?: boolean;
  is_publisher?: boolean;
  public_id?: number | string | null;
  created_at?: string | null;
}

export interface SnapshotMedia {
  kind?: string | null;
  url?: string | null;
  thumb_url?: string | null;
  file_name?: string | null;
  content_type?: string | null;
  width?: number | null;
  height?: number | null;
  duration_ms?: number | null;
  overlays?: unknown;
}

export interface SnapshotScreenshot {
  url: string;
  width?: number | null;
  height?: number | null;
  label?: string | null;
}

export interface SnapshotChatLine {
  sender_id?: string | null;
  sender_name?: string | null;
  body?: string;
  at?: string | null;
  kind?: string | null;
}

export interface SnapshotEvidence {
  surface?: string | null;
  platform?: string | null;
  app_version?: string | null;
  note?: string | null;
  screenshots?: SnapshotScreenshot[];
  chat?: SnapshotChatLine[];
}

export interface SnapshotGift {
  sender_id?: string | null;
  gift_name?: string | null;
  quantity?: number | null;
  total_coins?: number | null;
  at?: string | null;
}

export interface ReportSnapshot {
  version?: number;
  type?: string;
  captured_at?: string | null;
  preview?: string | null;
  subject?: SnapshotSubject | null;
  evidence?: SnapshotEvidence | null;
  text?: string | null;
  status?: string | null;
  created_at?: string | null;
  media?: SnapshotMedia[] | null;
  context?: Record<string, unknown> | null;
}

export const CONTENT_TYPE_META: Record<string, { label: string; tone: 'blue' | 'violet' | 'slate' }> = {
  feed_post: { label: 'Gönderi', tone: 'blue' },
  feed_comment: { label: 'Yorum', tone: 'violet' },
  private_photo: { label: 'Özel Fotoğraf', tone: 'violet' },
  story: { label: 'Hikâye', tone: 'blue' },
  message: { label: 'Mesaj', tone: 'violet' },
  room_message: { label: 'Oda Mesajı', tone: 'violet' },
  live_stream: { label: 'Canlı Yayın', tone: 'blue' },
  user: { label: 'Kullanıcı', tone: 'slate' },
};

export const CONTENT_STATUS_META: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'gray' }> = {
  visible: { label: 'Yayında', tone: 'green' },
  active: { label: 'Yayında', tone: 'green' },
  live: { label: 'Canlı', tone: 'green' },
  ended: { label: 'Bitti', tone: 'gray' },
  sold: { label: 'Satıldı', tone: 'green' },
  under_review: { label: 'İncelemede', tone: 'amber' },
  withdrawn: { label: 'Çekildi', tone: 'gray' },
  removed: { label: 'Gizlendi', tone: 'red' },
  deleted: { label: 'Silindi', tone: 'gray' },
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

export function typeMeta(type: string | null | undefined): { label: string; tone: 'blue' | 'violet' | 'slate' } {
  if (!type) return { label: '—', tone: 'slate' };
  return CONTENT_TYPE_META[type] ?? { label: type, tone: 'slate' };
}

export function statusMeta(
  status: string | null | undefined,
): { label: string; tone: 'green' | 'amber' | 'red' | 'gray' } | null {
  if (!status) return null;
  return CONTENT_STATUS_META[status] ?? { label: status, tone: 'gray' };
}

function snapshotContextRows(snapshot: ReportSnapshot, subject: SnapshotSubject | null): [string, ReactNode][] {
  const ctx = (snapshot.context ?? {}) as Record<string, unknown>;
  const rows: [string, ReactNode][] = [];
  const text = (value: unknown): string | null => {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') return value.trim() ? value : null;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return null;
  };
  const push = (label: string, value: unknown) => {
    const shown = text(value);
    if (shown !== null) rows.push([label, shown]);
  };
  const pushDate = (label: string, value: unknown) => {
    const shown = text(value);
    if (shown !== null) rows.push([label, formatDateTime(shown)]);
  };
  const pushJson = (label: string, value: unknown) => {
    if (value === null || value === undefined) return;
    if (typeof value === 'object') {
      rows.push([label, <span className="pre-wrap">{JSON.stringify(value)}</span>]);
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
      if (text(ctx.pk_battle_id)) rows.push(['PK savaşı', 'Var']);
      if (text(ctx.cobroadcast_id)) rows.push(['Eş yayın', 'Var']);
      break;
    case 'message':
    case 'room_message': {
      const kind = text(ctx.conversation_kind);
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
      push('Cinsiyet', ctx.gender);
      push('Dakika ücreti', ctx.price_per_minute);
      if (typeof ctx.discoverable === 'boolean') {
        rows.push(['Keşfette', ctx.discoverable ? 'Açık' : 'Kapalı']);
      }
      const badges = [
        subject?.identity_verified ? 'Kimlik doğrulandı' : null,
        subject?.is_publisher ? 'Yayıncı' : null,
      ].filter(Boolean);
      if (badges.length > 0) rows.push(['Rozetler', badges.join(', ')]);
      break;
    }
    default:
      break;
  }
  return rows;
}

export function SnapshotPanel({
  snapshot,
  reportedUserId,
  reportedUsername,
  onClose,
}: {
  snapshot: ReportSnapshot;
  reportedUserId: string;
  reportedUsername: string;
  onClose: () => void;
}) {
  const type = snapshot.type ?? '';
  const meta = typeMeta(type);
  const status = type === 'user' ? null : statusMeta(snapshot.status);
  const subject = snapshot.subject ?? null;
  const subjectId = subject?.user_id ?? reportedUserId;
  const subjectUsername = subject?.username ?? reportedUsername;
  const evidence = snapshot.evidence ?? {};
  const screenshots = (evidence.screenshots ?? []).filter((item) => item && typeof item.url === 'string' && item.url);
  const chat = (evidence.chat ?? []).filter((line) => line && typeof line.body === 'string' && line.body.trim().length > 0);
  const media = (snapshot.media ?? []).filter((item) => item && typeof item.url === 'string' && item.url);
  const contextRows = snapshotContextRows(snapshot, subject);
  const recentGifts = Array.isArray(snapshot.context?.recent_gifts)
    ? ((snapshot.context?.recent_gifts as SnapshotGift[]).filter((gift) => gift && typeof gift === 'object'))
    : [];
  const evidenceRows: [string, ReactNode][] = [];
  if (evidence.surface) {
    evidenceRows.push(['Yakalandığı ekran', SURFACE_LABELS[evidence.surface] ?? evidence.surface]);
  }
  if (evidence.platform) {
    evidenceRows.push(['Platform', PLATFORM_LABELS[evidence.platform] ?? evidence.platform]);
  }
  if (evidence.app_version) evidenceRows.push(['Uygulama sürümü', evidence.app_version]);

  const headerRows: [string, ReactNode][] = [
    ['Tür', <Badge tone={meta.tone}>{meta.label}</Badge>],
  ];
  if (status) {
    headerRows.push(['Şikayet anındaki durum', <Badge tone={status.tone}>{status.label}</Badge>]);
  }
  headerRows.push(['Kayıt zamanı', formatDateTime(snapshot.captured_at)]);
  headerRows.push([
    'Hakkında',
    <Link to={`/users/${subjectId}`} onClick={onClose}>
      @{subjectUsername}
    </Link>,
  ]);
  if (subject?.display_name) headerRows.push(['Görünen ad', subject.display_name]);
  if (subject?.country_code) headerRows.push(['Ülke', subject.country_code]);
  if (subject?.created_at) headerRows.push(['Hesap açılışı', formatDateTime(subject.created_at)]);
  if (subject?.bio && type !== 'user') {
    headerRows.push(['Biyografi', <span className="pre-wrap">{subject.bio}</span>]);
  }

  return (
    <div className="sub-block bordered">
      <h3>Şikâyet anındaki içerik (anlık görüntü)</h3>
      <p className="muted small">
        Şikayet açıldığı anda kaydedildi; içerik sonradan silinse, değiştirilse ya da yayın bitse bile bu bölüm değişmez.
      </p>
      <KeyValue rows={headerRows} />

      {type !== 'user' && snapshot.text?.trim() ? (
        <>
          <div className="muted small" style={{ marginTop: 10 }}>
            İçerik metni
          </div>
          <p className="pre-wrap">{snapshot.text}</p>
        </>
      ) : null}

      {media.length > 0 ? (
        <div className="media-grid">
          {media.map((item, index) => {
            const url = item.url as string;
            const isVideo = item.kind === 'video' || (item.content_type ?? '').startsWith('video/');
            const isImage =
              !isVideo &&
              (item.kind === 'photo' ||
                item.kind === 'image' ||
                (item.content_type ?? '').startsWith('image/') ||
                !item.kind);
            if (isVideo) {
              return <video key={index} controls src={url} poster={item.thumb_url ?? undefined} />;
            }
            if (isImage) {
              return (
                <a key={index} href={url} target="_blank" rel="noreferrer">
                  <img src={item.thumb_url ?? url} alt="" />
                </a>
              );
            }
            return (
              <a key={index} href={url} target="_blank" rel="noreferrer" className="btn tiny">
                {item.file_name ?? item.kind ?? 'Ek'}
              </a>
            );
          })}
        </div>
      ) : null}

      {contextRows.length > 0 ? (
        <>
          <div className="muted small" style={{ marginTop: 10, marginBottom: 4 }}>
            İçerik bağlamı
          </div>
          <KeyValue rows={contextRows} />
        </>
      ) : null}

      {recentGifts.length > 0 ? (
        <>
          <div className="muted small" style={{ marginTop: 10, marginBottom: 4 }}>
            Son hediyeler ({recentGifts.length})
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Gönderen</th>
                  <th>Hediye</th>
                  <th>Adet</th>
                  <th>Coin</th>
                </tr>
              </thead>
              <tbody>
                {recentGifts.map((gift, index) => (
                  <tr key={index}>
                    <td>{formatDateTime(gift.at)}</td>
                    <td className="mono">{gift.sender_id ? shortId(gift.sender_id) : '—'}</td>
                    <td>{gift.gift_name || '—'}</td>
                    <td>{gift.quantity ?? '—'}</td>
                    <td>{gift.total_coins ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {evidenceRows.length > 0 ? (
        <>
          <div className="muted small" style={{ marginTop: 10, marginBottom: 4 }}>
            Şikayet delili
          </div>
          <KeyValue rows={evidenceRows} />
        </>
      ) : null}

      {evidence.note ? (
        <>
          <div className="muted small" style={{ marginTop: 10 }}>
            Delil notu
          </div>
          <p className="pre-wrap">{evidence.note}</p>
        </>
      ) : null}

      <div className="muted small" style={{ marginTop: 10, marginBottom: 4 }}>
        Ekran görüntüleri ({screenshots.length})
      </div>
      {screenshots.length > 0 ? (
        <div className="media-grid">
          {screenshots.map((shot, index) => (
            <a key={index} href={shot.url} target="_blank" rel="noreferrer">
              <img src={shot.url} alt={shot.label ?? 'Şikayet ekran görüntüsü'} />
              {shot.label ? <div className="muted small">{shot.label}</div> : null}
            </a>
          ))}
        </div>
      ) : (
        <p className="muted small">
          Bu şikayet için ekran görüntüsü yakalanamadı ya da ekran korumalı ekranda alındı; içerik yukarıdaki sunucu
          anlık görüntüsünde saklıdır.
        </p>
      )}

      {chat.length > 0 ? (
        <>
          <div className="muted small" style={{ marginTop: 10, marginBottom: 4 }}>
            Sohbet dökümü (şikayet anındaki son {chat.length} satır)
          </div>
          <div
            style={{
              maxHeight: 320,
              overflowY: 'auto',
              border: '1px solid var(--line)',
              borderRadius: 10,
              padding: '6px 10px',
            }}
          >
            {chat.map((line, index) => (
              <div
                key={index}
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'baseline',
                  padding: '4px 0',
                  borderBottom: '1px solid var(--line)',
                }}
              >
                <span className="muted small" style={{ whiteSpace: 'nowrap', minWidth: 46 }}>
                  {formatTime(line.at)}
                </span>
                <strong className="small" style={{ whiteSpace: 'nowrap' }}>
                  {line.sender_name || 'Sigo'}
                </strong>
                {line.kind === 'gift' ? <Badge tone="amber">Hediye</Badge> : null}
                <span className="small" style={{ flex: 1, whiteSpace: 'pre-wrap' }}>
                  {line.body}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
