import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type Participant,
  type RemoteParticipant,
  type TrackPublication,
} from 'livekit-client';
import { Icon } from './icons';
import { initials } from '../lib/format';
import { fetchAdminLiveToken, liveCallErrorMessage } from '../lib/liveCalls';
import { useAuth } from '../auth/AuthProvider';
import { friendlyError, rpc } from '../lib/rpc';

/**
 * Yönetici canlı görüşme izleme katmanı (web).
 *
 * Tam ekran açılır; iki tarafın görüntüsü yarı saydam, ince çerçeveli ve
 * yuvarlak köşeli cam pencerelerde yan yana gösterilir. Ekranda yalnızca üç
 * eylem vardır: Çık · Ban · Sil. İzleme başlangıcı sunucuda denetim kaydına
 * yazılır; görüntü veya ses kaydedilmez ve tarafların ekranında herhangi bir
 * uyarı ya da rozet gösterilmez.
 */

const OBSERVER_PREFIX = 'six7_admin_observer_';

type BanMode = 'timed' | 'permanent';
type TargetAction = 'ban' | 'delete';

interface TargetPerson {
  id: string;
  username: string;
  roleLabel: string;
}

const BAN_PRESETS: Array<{ label: string; hours: number }> = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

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
  cameraTrack: Track | null;
  micTrack: Track | null;
  cameraActive: boolean;
  micActive: boolean;
}

type WatchStatus = 'loading' | 'connecting' | 'connected' | 'reconnecting' | 'ended' | 'error';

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

function collectParticipants(room: Room): WatchParticipant[] {
  const list: WatchParticipant[] = [];
  room.remoteParticipants.forEach((participant: RemoteParticipant) => {
    if (participant.identity.startsWith(OBSERVER_PREFIX)) return;
    const cameraPub = participant.getTrackPublication(Track.Source.Camera);
    const micPub = participant.getTrackPublication(Track.Source.Microphone);
    list.push({
      identity: participant.identity,
      cameraTrack: readPublishedTrack(cameraPub),
      micTrack: readPublishedTrack(micPub),
      cameraActive: Boolean(cameraPub && cameraPub.track && !cameraPub.isMuted),
      micActive: Boolean(micPub && micPub.track && !micPub.isMuted),
    });
  });
  return list;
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

function banDurationLabel(hours: number): string {
  if (hours % 24 === 0 && hours >= 24) {
    const days = hours / 24;
    return days === 30 ? '30 gün' : `${days} gün`;
  }
  return `${hours} saat`;
}

function AttachedVideo({ track }: { track: Track }) {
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
    element.style.width = '100%';
    element.style.height = '100%';
    element.style.objectFit = 'cover';
    element.style.display = 'block';
    host.appendChild(element);
    return () => {
      track.detach(element);
      element.remove();
    };
  }, [track]);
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
  const canDelete = me?.role === 'super_admin';
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<WatchStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<WatchParticipant[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [bannedIds, setBannedIds] = useState<Set<string>>(() => new Set());
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [chooser, setChooser] = useState<TargetAction | null>(null);
  const [banTarget, setBanTarget] = useState<TargetPerson | null>(null);
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);
  const [banError, setBanError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TargetPerson | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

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

  const handleClose = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    onClose();
  }, [onClose]);

  // Escape: önce açık pencere, sonra izleme kapanır.
  useEffect(() => {
    if (!call) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (chooser) {
        setChooser(null);
        return;
      }
      if (banTarget) {
        if (!banBusy) setBanTarget(null);
        return;
      }
      if (deleteTarget) {
        if (!deleteBusy) setDeleteTarget(null);
        return;
      }
      handleClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [banBusy, banTarget, call, chooser, deleteBusy, deleteTarget, handleClose]);

  useEffect(() => {
    if (!call) {
      setStatus('loading');
      setError(null);
      setParticipants([]);
      setBannedIds(new Set());
      setDeletedIds(new Set());
      setChooser(null);
      setBanTarget(null);
      setDeleteTarget(null);
      setNotice(null);
      return undefined;
    }
    let alive = true;
    let room: Room | null = null;
    setStatus('loading');
    setError(null);
    setParticipants([]);
    setBannedIds(new Set());
    setDeletedIds(new Set());
    setChooser(null);
    setBanTarget(null);
    setDeleteTarget(null);
    setNotice(null);

    const sync = () => {
      if (!alive || !room) return;
      setParticipants(collectParticipants(room));
    };

    void (async () => {
      try {
        const info = await fetchAdminLiveToken(call.id);
        if (!alive) return;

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
  }, [call]);

  const people: TargetPerson[] = call
    ? [
        { id: call.caller_id, username: call.caller_username, roleLabel: 'Arayan' },
        { id: call.callee_id, username: call.callee_username, roleLabel: 'Cevaplayan' },
      ]
    : [];

  const startAction = (action: TargetAction) => {
    const eligible = people.filter(
      (person) =>
        person.id !== me?.user_id &&
        !bannedIds.has(person.id) &&
        !deletedIds.has(person.id),
    );
    if (eligible.length === 0) {
      setNotice('İşlem yapılabilecek uygun hesap yok.');
      return;
    }
    if (eligible.length === 1) {
      if (action === 'ban') openBan(eligible[0]);
      else openDelete(eligible[0]);
      return;
    }
    setChooser(action);
  };

  const openBan = useCallback((target: TargetPerson) => {
    setChooser(null);
    setBanError(null);
    setBanReason('');
    setBanMode('timed');
    setBanHours(24);
    setBanTarget(target);
  }, []);

  const openDelete = useCallback((target: TargetPerson) => {
    setChooser(null);
    setDeleteError(null);
    setDeleteReason('');
    setDeleteTarget(target);
  }, []);

  const chooseTarget = (action: TargetAction, target: TargetPerson) => {
    if (action === 'ban') openBan(target);
    else openDelete(target);
  };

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
      setNotice(`@${banTarget.username} ${durationText} banlandı.`);
      setBanTarget(null);
    } catch (caught) {
      setBanError(friendlyError(caught));
    } finally {
      setBanBusy(false);
    }
  }, [banHours, banMode, banReason, banTarget, banBusy]);

  const submitDelete = useCallback(async () => {
    if (!deleteTarget || deleteBusy) return;
    const reason = deleteReason.trim();
    if (reason.length < 10) {
      setDeleteError('Kalıcı silme gerekçesi en az 10 karakter olmalı.');
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await rpc('admin_hard_delete_user', {
        p_user_id: deleteTarget.id,
        p_reason: reason,
      });
      setDeletedIds((prev) => new Set(prev).add(deleteTarget.id));
      setNotice(`@${deleteTarget.username} hesabı silindi; kurtarma arşivine taşındı.`);
      setDeleteTarget(null);
    } catch (caught) {
      setDeleteError(friendlyError(caught));
    } finally {
      setDeleteBusy(false);
    }
  }, [deleteBusy, deleteReason, deleteTarget]);

  if (!call) return null;

  const statusText =
    status === 'connected'
      ? 'Canlı'
      : status === 'reconnecting'
        ? 'Yeniden bağlanıyor…'
        : status === 'ended'
          ? 'Görüşme sona erdi'
          : status === 'error'
            ? 'Bağlantı hatası'
            : 'Bağlanıyor…';

  const eligibleForChooser = people.filter(
    (person) =>
      person.id !== me?.user_id &&
      !bannedIds.has(person.id) &&
      !deletedIds.has(person.id),
  );

  return (
    <div
      ref={shellRef}
      className="live-glass-root"
      role="dialog"
      aria-modal="true"
      aria-label="Canlı görüşme izleme"
    >
      <div className="live-glass-top">
        <span className={`live-glass-status ${status === 'connected' ? 'live' : ''}`}>
          <span className="live-dot" />
          {statusText}
        </span>
        <span className="live-glass-elapsed">{formatElapsed(call.answered_at, now)}</span>
      </div>

      <div className="live-glass-windows">
        {people.map((person) => {
          const live = participants.find((item) => item.identity === person.id);
          const isBanned = bannedIds.has(person.id);
          const isDeleted = deletedIds.has(person.id);
          return (
            <div key={person.id} className="live-glass-tile">
              {status === 'connected' && live?.cameraTrack ? (
                <AttachedVideo track={live.cameraTrack} />
              ) : (
                <div className="live-glass-placeholder">
                  <span className="live-glass-avatar">{initials(person.username)}</span>
                  <strong>@{person.username}</strong>
                  <span>
                    {isDeleted
                      ? 'Hesap silindi'
                      : isBanned
                        ? 'Hesap banlandı'
                        : status === 'error'
                          ? error ?? 'Bağlantı kurulamadı.'
                          : status === 'ended'
                            ? 'Görüşme sona erdi.'
                            : status === 'connected'
                              ? live
                                ? 'Kamera kapalı'
                                : 'Katılımcı bekleniyor…'
                              : 'Bağlanıyor…'}
                  </span>
                </div>
              )}
              <div className="live-glass-label">
                <div className="live-glass-identity">
                  <strong>@{person.username}</strong>
                  <span className="live-glass-role">{person.roleLabel}</span>
                </div>
                <span className="live-glass-tracks">
                  Kamera {status === 'connected' && live?.cameraActive ? 'açık' : 'kapalı'} · Mikrofon{' '}
                  {status === 'connected' && live?.micActive ? 'açık' : 'kapalı'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {status === 'error' && error ? (
        <div className="live-glass-error">{error}</div>
      ) : null}

      {notice ? <div className="live-glass-notice">{notice}</div> : null}

      <div className="live-glass-actions">
        <button type="button" className="live-glass-btn" onClick={handleClose}>
          Çık
        </button>
        {canBan ? (
          <button
            type="button"
            className="live-glass-btn warn"
            onClick={() => startAction('ban')}
          >
            Ban
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            className="live-glass-btn danger"
            onClick={() => startAction('delete')}
          >
            Sil
          </button>
        ) : null}
      </div>

      {chooser ? (
        <div
          className="live-ban-dialog-backdrop"
          role="presentation"
          onMouseDown={() => setChooser(null)}
        >
          <div
            className="live-ban-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={chooser === 'ban' ? 'Banlanacak hesabı seç' : 'Silinecek hesabı seç'}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="live-ban-dialog-head">
              <div>
                <h3>{chooser === 'ban' ? 'Kim banlansın?' : 'Hangi hesap silinsin?'}</h3>
                <p className="muted small">Görüşmedeki taraflardan birini seçin.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Kapat"
                onClick={() => setChooser(null)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="live-glass-chooser">
              {eligibleForChooser.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  className="live-glass-chooser-row"
                  onClick={() => chooseTarget(chooser, person)}
                >
                  <span>
                    <strong>@{person.username}</strong>
                    <span className="muted small">{person.roleLabel}</span>
                  </span>
                  <span className="muted small">{chooser === 'ban' ? 'Banla' : 'Sil'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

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

      {deleteTarget && (
        <div
          className="live-ban-dialog-backdrop"
          role="presentation"
          onMouseDown={() => {
            if (!deleteBusy) setDeleteTarget(null);
          }}
        >
          <div
            className="live-ban-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`@${deleteTarget.username} hesabını sil`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="live-ban-dialog-head">
              <div>
                <h3>@{deleteTarget.username} hesabını sil</h3>
                <p className="muted small">{deleteTarget.roleLabel} · Kalıcı hesap silme</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Kapat"
                onClick={() => {
                  if (!deleteBusy) setDeleteTarget(null);
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="alert warn">
              Hesap kalıcı olarak silinir; kurtarma arşivine taşınır ve gerekirse geri yüklenebilir.
              Bu işlem yalnızca Süper Admin tarafından yapılabilir.
            </div>

            <label className="field live-ban-reason">
              <span>
                Gerekçe <em className="req"> *</em> (en az 10 karakter)
              </span>
              <textarea
                rows={3}
                value={deleteReason}
                onChange={(event) => setDeleteReason(event.target.value)}
                placeholder="Silme nedenini yazın…"
                maxLength={500}
                disabled={deleteBusy}
              />
            </label>
            {deleteError && <div className="alert error">{deleteError}</div>}
            <div className="live-ban-dialog-actions">
              <button
                type="button"
                className="btn subtle"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={deleteBusy || deleteReason.trim().length < 10}
                onClick={() => void submitDelete()}
              >
                {deleteBusy ? 'İşleniyor…' : 'Hesabı sil'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
