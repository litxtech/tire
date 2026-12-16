import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type Participant,
  type RemoteParticipant,
  type TrackPublication,
} from 'livekit-client';
import { Badge, ErrorBox, Loading, Spinner } from './ui';
import { Icon } from './icons';
import { fetchAdminLiveToken, liveCallErrorMessage } from '../lib/liveCalls';
import { useAuth } from '../auth/AuthProvider';
import { friendlyError, rpc } from '../lib/rpc';

const OBSERVER_PREFIX = 'six7_admin_observer_';
const CALL_CHAT_TOPIC = 'sigo.callchat';
const GIFT_DATA_TOPIC = 'sigo.gift';
const MAX_FEED_EVENTS = 200;

type FeedKind = 'chat' | 'gift' | 'join' | 'leave' | 'camera' | 'mic' | 'admin' | 'system';
type BanMode = 'timed' | 'permanent';

const BAN_PRESETS: Array<{ label: string; hours: number }> = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

interface WatchEvent {
  id: string;
  kind: FeedKind;
  at: number;
  actorName: string | null;
  text: string;
}

type FeedTone = 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate';

function feedMeta(kind: FeedKind): { label: string; tone: FeedTone } {
  switch (kind) {
    case 'chat':
      return { label: 'SOHBET', tone: 'blue' };
    case 'gift':
      return { label: 'HEDİYE', tone: 'amber' };
    case 'join':
      return { label: 'KATILIM', tone: 'green' };
    case 'leave':
      return { label: 'AYRILDI', tone: 'amber' };
    case 'camera':
      return { label: 'KAMERA', tone: 'gray' };
    case 'mic':
      return { label: 'MİKROFON', tone: 'gray' };
    case 'admin':
      return { label: 'YÖNETİCİ', tone: 'red' };
    default:
      return { label: 'SİSTEM', tone: 'slate' };
  }
}

export interface LiveCallTarget {
  id: string;
  room_name: string;
  caller_id: string;
  caller_username: string;
  callee_id: string;
  callee_username: string;
  answered_at: string | null;
}

interface WatchParticipant {
  identity: string;
  username: string;
  roleLabel: string;
  roleTone: 'blue' | 'violet' | 'gray';
  cameraTrack: Track | null;
  micTrack: Track | null;
  cameraActive: boolean;
  micActive: boolean;
}

type WatchStatus = 'loading' | 'connecting' | 'connected' | 'reconnecting' | 'ended' | 'error';

function participantLabel(participant: Pick<RemoteParticipant, 'metadata' | 'name' | 'identity'>) {
  const meta = participant.metadata ? safeJson(participant.metadata) : null;
  const name = typeof meta?.username === 'string' ? meta.username : participant.name || participant.identity;
  return name.startsWith('@') ? name.slice(1) : name;
}

function safeJson(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readPublishedTrack(publication: TrackPublication | undefined): Track | null {
  if (!publication || publication.isMuted) return null;
  return publication.track ?? null;
}

function collectParticipants(room: Room, call: LiveCallTarget): WatchParticipant[] {
  const list: WatchParticipant[] = [];
  room.remoteParticipants.forEach((participant) => {
    if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
    const cameraPub = participant.getTrackPublication(Track.Source.Camera);
    const micPub = participant.getTrackPublication(Track.Source.Microphone);
    const cameraTrack = readPublishedTrack(cameraPub);
    const micTrack = readPublishedTrack(micPub);
    const isCaller = participant.identity === call.caller_id;
    const isCallee = participant.identity === call.callee_id;
    list.push({
      identity: participant.identity,
      username: isCaller
        ? call.caller_username
        : isCallee
          ? call.callee_username
          : participantLabel(participant),
      roleLabel: isCaller ? 'Arayan' : isCallee ? 'Cevaplayan' : 'Katılımcı',
      roleTone: isCaller ? 'blue' : isCallee ? 'violet' : 'gray',
      cameraTrack,
      micTrack,
      cameraActive: Boolean(cameraPub && cameraPub.track && !cameraPub.isMuted),
      micActive: Boolean(micPub && micPub.track && !micPub.isMuted),
    });
  });
  const order = (item: WatchParticipant) =>
    item.identity === call.caller_id ? 0 : item.identity === call.callee_id ? 1 : 2;
  return list.sort((a, b) => order(a) - order(b));
}

function formatElapsed(answeredAt: string | null, now: number): string {
  if (!answeredAt) return '—';
  const start = new Date(answeredAt).getTime();
  if (Number.isNaN(start)) return '—';
  const total = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function formatClock(at: number): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function banDurationLabel(hours: number): string {
  if (hours % 24 === 0 && hours >= 24) {
    const days = hours / 24;
    return days === 30 ? '30 gün' : `${days} gün`;
  }
  return `${hours} saat`;
}

function AttachedTrack({
  track,
  kind,
  muted,
}: {
  track: Track;
  kind: 'video' | 'audio';
  muted?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const element = track.attach();
    element.autoplay = true;
    if (element instanceof HTMLVideoElement) {
      element.playsInline = true;
      element.muted = true;
      element.controls = false;
    }
    if (element instanceof HTMLAudioElement) {
      element.muted = Boolean(muted);
    }
    element.style.width = kind === 'video' ? '100%' : '0';
    element.style.height = kind === 'video' ? '100%' : '0';
    element.style.objectFit = 'cover';
    element.style.display = kind === 'video' ? 'block' : 'none';
    host.appendChild(element);
    return () => {
      track.detach(element);
      element.remove();
    };
  }, [track, kind]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const elements = host.querySelectorAll('audio');
    elements.forEach((element) => {
      element.muted = Boolean(muted);
    });
  }, [muted, track]);

  if (kind === 'audio') return <div ref={hostRef} className="live-audio-host" aria-hidden="true" />;
  return <div ref={hostRef} className="live-video-host" />;
}

export function LiveCallWatchModal({
  call,
  onClose,
}: {
  call: LiveCallTarget | null;
  onClose: () => void;
}) {
  const { me, hasPermission } = useAuth();
  const canBan = Boolean(me) && hasPermission('users.manage');
  const [fullscreen, setFullscreen] = useState(true);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<WatchStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<WatchParticipant[]>([]);
  const [audioOn, setAudioOn] = useState(false);
  const [roomName, setRoomName] = useState<string | null>(null);
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [bannedIds, setBannedIds] = useState<Set<string>>(() => new Set());
  const [banTarget, setBanTarget] = useState<{
    id: string;
    username: string;
    roleLabel: string;
  } | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);
  const [banError, setBanError] = useState<string | null>(null);
  const feedSeq = useRef(0);

  const appendEvent = useCallback(
    (kind: FeedKind, actorName: string | null, text: string) => {
      const at = Date.now();
      setEvents((prev) => {
        const last = prev[0];
        if (
          last &&
          last.kind === kind &&
          last.actorName === actorName &&
          last.text === text &&
          at - last.at < 1200
        ) {
          return prev;
        }
        const next: WatchEvent = {
          id: `feed-${at}-${feedSeq.current++}`,
          kind,
          at,
          actorName,
          text,
        };
        return [next, ...prev].slice(0, MAX_FEED_EVENTS);
      });
    },
    []
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const leaveFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setFullscreen(false);
  }, []);

  const enterFullscreen = useCallback(() => {
    setFullscreen(true);
    const el = shellRef.current;
    if (el && el.requestFullscreen && !document.fullscreenElement) {
      void el.requestFullscreen().catch(() => undefined);
    }
  }, []);

  // İzleme penceresi açıldığında tarayıcı tam ekranı da denenir; izin
  // verilmezse kaplama yine tüm görünümü kaplar.
  useEffect(() => {
    if (!call) return undefined;
    const el = shellRef.current;
    if (el && el.requestFullscreen && !document.fullscreenElement) {
      try {
        void el.requestFullscreen().catch(() => undefined);
      } catch {
        // Tarayıcı tam ekranı reddetti; CSS tam ekran kaplaması yeterli.
      }
    }
    return () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, [call]);

  // Escape: önce ban penceresi, sonra tam ekran, en son izleme kapanır.
  useEffect(() => {
    if (!call) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (banTarget) {
        if (!banBusy) setBanTarget(null);
        return;
      }
      if (fullscreen) leaveFullscreen();
      else onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [banBusy, banTarget, call, fullscreen, leaveFullscreen, onClose]);

  useEffect(() => {
    if (!call) {
      setStatus('loading');
      setError(null);
      setParticipants([]);
      setAudioOn(false);
      setRoomName(null);
      setEvents([]);
      setBannedIds(new Set());
      setBanTarget(null);
      return undefined;
    }
    let alive = true;
    let room: Room | null = null;
    setStatus('loading');
    setError(null);
    setParticipants([]);
    setAudioOn(false);
    setRoomName(null);
    setEvents([]);
    setBannedIds(new Set());
    setBanTarget(null);

    const sync = () => {
      if (!alive || !room) return;
      setParticipants(collectParticipants(room, call));
    };

    const displayNameFor = (identity: string, participant?: Participant) => {
      if (identity === call.caller_id) return call.caller_username;
      if (identity === call.callee_id) return call.callee_username;
      if (participant) return participantLabel(participant);
      return identity.replace(/^@/, '');
    };

    const onData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string
    ) => {
      if (!participant || participant.identity.startsWith(OBSERVER_PREFIX)) return;
      if (topic !== CALL_CHAT_TOPIC && topic !== GIFT_DATA_TOPIC) return;
      let parsed: Record<string, unknown>;
      try {
        const value = JSON.parse(new TextDecoder().decode(payload)) as unknown;
        if (!value || typeof value !== 'object') return;
        parsed = value as Record<string, unknown>;
      } catch {
        return;
      }
      if (parsed.call_id !== call.id) return;
      if (parsed.sender_id !== participant.identity) return;
      const actor = displayNameFor(participant.identity, participant);
      if (topic === CALL_CHAT_TOPIC) {
        const body = typeof parsed.body === 'string' ? parsed.body.trim() : '';
        if (!body) return;
        appendEvent('chat', actor, body.slice(0, 600));
        return;
      }
      const giftNameTr = typeof parsed.gift_name_tr === 'string' ? parsed.gift_name_tr.trim() : '';
      const giftNameEn = typeof parsed.gift_name_en === 'string' ? parsed.gift_name_en.trim() : '';
      const giftName = giftNameTr || giftNameEn || 'Hediye';
      const recipientId = typeof parsed.recipient_id === 'string' ? parsed.recipient_id : '';
      const recipientRaw =
        typeof parsed.recipient_display_name === 'string'
          ? parsed.recipient_display_name.trim().replace(/^@/, '')
          : '';
      const recipientName = recipientRaw || (recipientId ? displayNameFor(recipientId) : 'alıcı');
      const qtyRaw = parsed.quantity;
      const totalRaw = parsed.total_coins;
      const qty = typeof qtyRaw === 'number' ? qtyRaw : Number(qtyRaw) || 1;
      const total = typeof totalRaw === 'number' ? totalRaw : Number(totalRaw) || 0;
      appendEvent('gift', actor, `→ @${recipientName}: ${giftName} ×${qty} (${total} coin)`);
    };

    const onJoined = (participant: RemoteParticipant) => {
      if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
      appendEvent('join', displayNameFor(participant.identity, participant), 'görüşmeye bağlandı');
    };
    const onLeft = (participant: RemoteParticipant) => {
      if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
      appendEvent('leave', displayNameFor(participant.identity, participant), 'görüşmeden ayrıldı');
    };
    const onPublished = (publication: TrackPublication, participant: RemoteParticipant) => {
      if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
      const actor = displayNameFor(participant.identity, participant);
      if (publication.source === Track.Source.Camera) appendEvent('camera', actor, 'kamerasını açtı');
      else if (publication.source === Track.Source.Microphone) appendEvent('mic', actor, 'mikrofonunu açtı');
    };
    const onUnpublished = (publication: TrackPublication, participant: RemoteParticipant) => {
      if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
      const actor = displayNameFor(participant.identity, participant);
      if (publication.source === Track.Source.Camera) appendEvent('camera', actor, 'kamerasını kapattı');
      else if (publication.source === Track.Source.Microphone) appendEvent('mic', actor, 'mikrofonunu kapattı');
    };
    const onMuted = (publication: TrackPublication, participant: Participant) => {
      if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
      const actor = displayNameFor(participant.identity, participant);
      if (publication.source === Track.Source.Camera) appendEvent('camera', actor, 'kamerasını kapattı');
      else if (publication.source === Track.Source.Microphone) appendEvent('mic', actor, 'mikrofonunu kapattı');
    };
    const onUnmuted = (publication: TrackPublication, participant: Participant) => {
      if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
      const actor = displayNameFor(participant.identity, participant);
      if (publication.source === Track.Source.Camera) appendEvent('camera', actor, 'kamerasını açtı');
      else if (publication.source === Track.Source.Microphone) appendEvent('mic', actor, 'mikrofonunu açtı');
    };

    void (async () => {
      try {
        const info = await fetchAdminLiveToken(call.id);
        if (!alive) return;
        setRoomName(info.room);

        const r = new Room({
          adaptiveStream: true,
          dynacast: false,
        });
        room = r;
        const watchEvents: RoomEvent[] = [
          RoomEvent.ParticipantConnected,
          RoomEvent.ParticipantDisconnected,
          RoomEvent.TrackSubscribed,
          RoomEvent.TrackUnsubscribed,
          RoomEvent.TrackPublished,
          RoomEvent.TrackUnpublished,
          RoomEvent.TrackMuted,
          RoomEvent.TrackUnmuted,
        ];
        for (const event of watchEvents) r.on(event, sync);
        r.on(RoomEvent.ParticipantConnected, onJoined);
        r.on(RoomEvent.ParticipantDisconnected, onLeft);
        r.on(RoomEvent.TrackPublished, onPublished);
        r.on(RoomEvent.TrackUnpublished, onUnpublished);
        r.on(RoomEvent.TrackMuted, onMuted);
        r.on(RoomEvent.TrackUnmuted, onUnmuted);
        r.on(RoomEvent.DataReceived, onData);
        r.on(RoomEvent.Reconnecting, () => {
          if (alive) setStatus('reconnecting');
        });
        r.on(RoomEvent.Reconnected, () => {
          if (alive) {
            setStatus('connected');
            sync();
          }
        });
        r.on(RoomEvent.Disconnected, () => {
          if (alive) setStatus('ended');
        });

        setStatus('connecting');
        await r.connect(info.url, info.token, { autoSubscribe: true });
        if (!alive) return;
        setStatus('connected');
        appendEvent('system', null, 'Canlı denetim bağlantısı kuruldu.');
        sync();
      } catch (caught) {
        if (!alive) return;
        setStatus('error');
        setError(liveCallErrorMessage(caught));
      }
    })();

    return () => {
      alive = false;
      if (room) {
        const r = room;
        room = null;
        try {
          void r.disconnect();
        } catch {
          // Bağlantı zaten kapanmış olabilir.
        }
      }
    };
  }, [appendEvent, call]);

  const openBan = useCallback((target: { id: string; username: string; roleLabel: string }) => {
    setBanError(null);
    setBanReason('');
    setBanMode('timed');
    setBanHours(24);
    setBanTarget(target);
  }, []);

  const submitBan = useCallback(async () => {
    if (!banTarget || banBusy) return;
    const reason = banReason.trim();
    if (reason.length < 3) {
      setBanError('Ban nedeni en az 3 karakter olmalı.');
      return;
    }
    setBanBusy(true);
    setBanError(null);
    try {
      const durationHours = banMode === 'timed' ? banHours : null;
      await rpc('admin_ban_user', {
        p_user_id: banTarget.id,
        p_duration_hours: durationHours,
        p_reason: reason,
      });
      setBannedIds((prev) => new Set(prev).add(banTarget.id));
      const durationText =
        banMode === 'timed' ? `${banDurationLabel(banHours)} süreyle` : 'kalıcı olarak';
      appendEvent(
        'admin',
        me?.username ?? 'Yönetici',
        `@${banTarget.username} ${durationText} banlandı. Gerekçe: ${reason}`
      );
      setBanTarget(null);
    } catch (caught) {
      setBanError(friendlyError(caught));
    } finally {
      setBanBusy(false);
    }
  }, [appendEvent, banHours, banMode, banReason, banTarget, banBusy, me?.username]);

  if (!call) return null;

  const statusLabel =
    status === 'connected'
      ? 'Canlı'
      : status === 'reconnecting'
        ? 'Yeniden bağlanıyor…'
        : status === 'ended'
          ? 'Görüşme sona erdi'
          : status === 'error'
            ? 'Bağlantı hatası'
            : 'Bağlanıyor…';

  return (
    <div
      className={`live-watch-overlay ${fullscreen ? 'is-full' : 'is-compact'}`}
      role="dialog"
      aria-modal="true"
      aria-label="Canlı görüşme denetimi"
    >
      {!fullscreen && <div className="live-watch-backdrop" onMouseDown={onClose} />}
      <div ref={shellRef} className={`live-watch-shell ${fullscreen ? 'is-full' : 'is-compact'}`}>
        <header className="live-watch-head">
          <div className="live-watch-title">
            <div>
              <h2>Canlı Görüşme Denetimi</h2>
              <p>
                @{call.caller_username} ↔ @{call.callee_username}
                {roomName ? ` · ${roomName}` : ''}
              </p>
            </div>
            <div className="live-watch-actions">
              <button
                type="button"
                className="btn small"
                onClick={fullscreen ? leaveFullscreen : enterFullscreen}
              >
                {fullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              </button>
              <button type="button" className="btn small danger" onClick={onClose}>
                İzlemeyi kapat
              </button>
            </div>
          </div>
        </header>

        <div className="live-watch-body">
          <div className="live-watch-meta">
            <Badge tone="violet">Denetim oturumu kaydedilir</Badge>
            {status === 'connected' && (
              <span className="live-watch-state">
                <span className="live-dot" /> Canlı
              </span>
            )}
            {(status === 'connecting' || status === 'loading' || status === 'reconnecting') && (
              <span className="live-watch-state muted">
                <Spinner /> {status === 'reconnecting' ? 'Yeniden bağlanıyor…' : 'Bağlanıyor…'}
              </span>
            )}
            {status === 'ended' && (
              <span className="live-watch-state muted">{statusLabel}</span>
            )}
            <span className="live-watch-elapsed">
              Süre: {formatElapsed(call.answered_at, now)}
            </span>
            <span className="live-watch-elapsed">{participants.length} katılımcı</span>
          </div>

          {error ? (
            <ErrorBox error={new Error(error)} />
          ) : status === 'ended' ? (
            <div className="live-empty">
              <strong>Görüşme sona erdi.</strong>
              <span>Bağlantı kapandı; izleme oturumu tamamlandı.</span>
            </div>
          ) : status === 'loading' || status === 'connecting' ? (
            <Loading label="Denetim bağlantısı hazırlanıyor…" />
          ) : (
            <div className="live-watch-columns">
              <div className="live-watch-main">
                {participants.length === 0 ? (
                  <div className="live-empty">
                    <strong>Görüntü bekleniyor…</strong>
                    <span>Taraflardan biri kamerasını açtığında görüntü burada belirir.</span>
                  </div>
                ) : (
                  <div className="live-watch-grid">
                    {participants.map((participant) => (
                      <div key={participant.identity} className="live-tile">
                        {participant.cameraTrack ? (
                          <AttachedTrack track={participant.cameraTrack} kind="video" />
                        ) : (
                          <div className="live-tile-off">
                            <span>Kamera kapalı</span>
                          </div>
                        )}
                        <div className="live-tile-label">
                          <div className="live-tile-identity">
                            <strong>@{participant.username}</strong>
                            <Badge tone={participant.roleTone}>{participant.roleLabel}</Badge>
                          </div>
                          <div className="live-tile-status">
                            <span>
                              Kamera {participant.cameraActive ? 'açık' : 'kapalı'} · Mikrofon{' '}
                              {participant.micActive ? 'açık' : 'kapalı'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {participants.some((participant) => participant.micTrack) && (
                      <div className="live-audio-all" aria-hidden="true">
                        {participants.map((participant) =>
                          participant.micTrack ? (
                            <AttachedTrack
                              key={`audio-${participant.identity}`}
                              track={participant.micTrack}
                              kind="audio"
                              muted={!audioOn}
                            />
                          ) : null,
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="live-watch-controls">
                  <label className="live-audio-toggle">
                    <input
                      type="checkbox"
                      checked={audioOn}
                      onChange={(event) => setAudioOn(event.target.checked)}
                      disabled={status !== 'connected' && status !== 'reconnecting'}
                    />
                    <span>Sesi dinle</span>
                  </label>
                  <span className="muted small">
                    Görüntü ve ses kaydedilmez; yalnızca canlı izlenir.
                  </span>
                </div>

                {canBan && (
                  <div className="live-side-panel">
                    <div className="live-side-head">
                      <h3>Katılımcılar</h3>
                      <span className="muted small">Süreli veya kalıcı ban</span>
                    </div>
                    {[
                      {
                        id: call.caller_id,
                        username: call.caller_username,
                        roleLabel: 'Arayan',
                      },
                      {
                        id: call.callee_id,
                        username: call.callee_username,
                        roleLabel: 'Cevaplayan',
                      },
                    ].map((participant) => {
                      const isSelf = participant.id === me?.user_id;
                      const isBanned = bannedIds.has(participant.id);
                      return (
                        <div key={participant.id} className="live-ban-row">
                          <div>
                            <strong>@{participant.username}</strong>
                            <span className="muted small">{participant.roleLabel}</span>
                          </div>
                          {isBanned ? (
                            <Badge tone="red">Banlandı</Badge>
                          ) : isSelf ? (
                            <Badge tone="gray">Siz</Badge>
                          ) : (
                            <button
                              type="button"
                              className="btn small danger"
                              onClick={() => openBan(participant)}
                            >
                              Banla
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="live-watch-note">
                  Görüşme taraflarının ekranında robot simgesiyle “Denetim” rozeti görünür. “İzlemeyi
                  kapat” yalnızca sizin izleme pencerenizi kapatır, görüşmeyi sonlandırmaz.
                </p>
              </div>

              <aside className="live-watch-side">
                <div className="live-side-panel live-feed-panel">
                  <div className="live-side-head">
                    <h3>Canlı Akış</h3>
                    <span className="muted small">{events.length} olay · en yeni üstte</span>
                  </div>
                  {events.length === 0 ? (
                    <p className="muted small">
                      Henüz sohbet mesajı veya olay yok. Görüşmede yazılanlar, hediyeler, katılım ve
                      kamera/mikrofon değişiklikleri burada anlık görünür.
                    </p>
                  ) : (
                    <ul className="live-feed-list">
                      {events.map((event) => {
                        const meta = feedMeta(event.kind);
                        return (
                          <li key={event.id} className="live-feed-item">
                            <div className="live-feed-head">
                              <span className="live-feed-time">{formatClock(event.at)}</span>
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                              {event.actorName && (
                                <span className="live-feed-actor">@{event.actorName}</span>
                              )}
                            </div>
                            <p>{event.text}</p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>

      {banTarget && (
        <div
          className="live-ban-dialog-backdrop"
          role="presentation"
          onMouseDown={() => {
            if (!banBusy) setBanTarget(null);
          }}
        >
          <div
            className="live-ban-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`@${banTarget.username} için ban`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="live-ban-dialog-head">
              <div>
                <h3>@{banTarget.username} için ban</h3>
                <p className="muted small">{banTarget.roleLabel} · Süreli veya kalıcı hesap banı</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Kapat"
                onClick={() => {
                  if (!banBusy) setBanTarget(null);
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="live-ban-modes">
              <button
                type="button"
                className={`live-ban-mode ${banMode === 'timed' ? 'active' : ''}`}
                onClick={() => setBanMode('timed')}
              >
                Süreli
              </button>
              <button
                type="button"
                className={`live-ban-mode ${banMode === 'permanent' ? 'active' : ''}`}
                onClick={() => setBanMode('permanent')}
              >
                Kalıcı
              </button>
            </div>

            {banMode === 'timed' ? (
              <div className="live-ban-section">
                <span className="live-ban-label">Ban süresi</span>
                <div className="live-ban-presets">
                  {BAN_PRESETS.map((preset) => (
                    <button
                      key={preset.hours}
                      type="button"
                      className={`live-ban-preset ${banHours === preset.hours ? 'active' : ''}`}
                      onClick={() => setBanHours(preset.hours)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="muted small">Süre dolunca hesap otomatik olarak yeniden etkinleştirilir.</p>
              </div>
            ) : (
              <div className="alert warn">Kalıcı ban bir yönetici kaldırana kadar sürer.</div>
            )}

            <label className="field live-ban-reason">
              <span>
                Gerekçe <em className="req"> *</em>
              </span>
              <textarea
                rows={3}
                value={banReason}
                onChange={(event) => setBanReason(event.target.value)}
                placeholder="Ban nedenini yazın…"
                maxLength={500}
                disabled={banBusy}
              />
            </label>
            <p className="muted small">
              İşlem kullanıcının oturumlarını iptal eder ve denetim kaydına yazılır. Yalnızca hedef
              kullanıcıyı etkiler; izleme oturumunuz açık kalır.
            </p>
            {banError && <div className="alert error">{banError}</div>}
            <div className="live-ban-dialog-actions">
              <button
                type="button"
                className="btn subtle"
                disabled={banBusy}
                onClick={() => setBanTarget(null)}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={banBusy || banReason.trim().length < 3}
                onClick={() => void submitBan()}
              >
                {banBusy ? 'İşleniyor…' : banMode === 'timed' ? 'Süreli banla' : 'Kalıcı banla'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
