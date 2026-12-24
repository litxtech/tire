import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Coins,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import {
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import { Avatar, Spinner } from '@/components/ui';
import { CallChat } from '@/components/CallChat';
import { useAuth } from '@/contexts/AuthContext';
import { useWallet } from '@/contexts/WalletContext';
import { useCallChat } from '@/hooks/useCallChat';
import {
  fetchCallBilling,
  fetchLivekitToken,
  requestBillingHeartbeat,
  type CallBilling,
  type ClientCallEndReason,
  type LivekitToken,
} from '@/lib/calls';
import { cn, formatCoins } from '@/lib/format';

export interface CallRoomProps {
  callId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  pricePerMinute: number;
  answeredAt: string | null;
  onHangUp: (reason?: ClientCallEndReason) => void;
}

export function CallRoom({
  callId,
  name,
  username,
  avatarUrl,
  pricePerMinute,
  answeredAt,
  onHangUp,
}: CallRoomProps) {
  const { user, profile } = useAuth();
  const { wallet } = useWallet();
  const [token, setToken] = useState<LivekitToken | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [peerVideo, setPeerVideo] = useState(false);
  const [peerJoined, setPeerJoined] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [flipping, setFlipping] = useState(false);
  const [needsSound, setNeedsSound] = useState(false);
  const [billing, setBilling] = useState<CallBilling | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [room, setRoom] = useState<Room | null>(null);
  const roomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const closingRef = useRef(false);
  const peerTimerRef = useRef<number | null>(null);

  const hangUp = (reason: ClientCallEndReason = 'completed') => {
    if (closingRef.current) return;
    closingRef.current = true;
    onHangUp(reason);
  };

  useEffect(() => {
    let active = true;
    fetchLivekitToken(callId)
      .then((next) => {
        if (active) setToken(next);
      })
      .catch((caught) => {
        if (active) {
          setTokenError(caught instanceof Error ? caught.message : 'Could not join the call.');
          setConnecting(false);
        }
      });
    return () => {
      active = false;
    };
  }, [callId]);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: false,
      videoCaptureDefaults: { resolution: VideoPresets.h720.resolution, facingMode: 'user' },
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      publishDefaults: { dtx: true, red: true, simulcast: false },
    });
    roomRef.current = room;
    setRoom(room);

    const sync = () => {
      if (cancelled) return;
      const localPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
      const localTrack = localPub?.track;
      if (localVideoRef.current && localTrack) {
        localTrack.attach(localVideoRef.current);
      }
      setCamOn(Boolean(localTrack && !localPub?.isMuted));
      setMicOn(room.localParticipant.isMicrophoneEnabled);

      const remotes = Array.from(room.remoteParticipants.values());
      setPeerJoined(remotes.length > 0);

      let videoTrack: RemoteTrack | null = null;
      let audioTrack: RemoteTrack | null = null;
      for (const participant of remotes) {
        for (const publication of participant.videoTrackPublications.values()) {
          const pub = publication as RemoteTrackPublication;
          if (pub.source === Track.Source.Camera && pub.track && !pub.isMuted) {
            videoTrack = pub.track;
          }
        }
        for (const publication of participant.audioTrackPublications.values()) {
          const pub = publication as RemoteTrackPublication;
          if (pub.track && !pub.isMuted) audioTrack = pub.track;
        }
      }

      if (remoteVideoRef.current) {
        if (videoTrack) videoTrack.attach(remoteVideoRef.current);
        else {
          for (const participant of remotes) {
            for (const publication of participant.videoTrackPublications.values()) {
              (publication.track as RemoteTrack | undefined)?.detach(remoteVideoRef.current);
            }
          }
        }
      }
      setPeerVideo(Boolean(videoTrack));

      if (audioRef.current && audioTrack) {
        audioTrack.attach(audioRef.current);
        void audioRef.current.play().then(
          () => setNeedsSound(false),
          () => setNeedsSound(true),
        );
      }
    };

    const onSubscribed = () => sync();
    const onUnsubscribed = () => sync();
    const onLocalPublished = () => sync();
    const onMuteChanged = () => sync();
    const onParticipantChanged = () => {
      sync();
      if (peerTimerRef.current) window.clearTimeout(peerTimerRef.current);
      if (room.remoteParticipants.size === 0) {
        peerTimerRef.current = window.setTimeout(() => {
          if (!cancelled && room.remoteParticipants.size === 0) hangUp('connection_lost');
        }, 12_000);
      }
    };
    const onReconnecting = () => setReconnecting(true);
    const onReconnected = () => {
      setReconnecting(false);
      sync();
    };
    const onDisconnected = () => {
      if (cancelled || closingRef.current) return;
      setConnected(false);
      setMediaError('The call connection was lost.');
      hangUp('connection_lost');
    };

    room.on(RoomEvent.TrackSubscribed, onSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, onUnsubscribed);
    room.on(RoomEvent.LocalTrackPublished, onLocalPublished);
    room.on(RoomEvent.LocalTrackUnpublished, onLocalPublished);
    room.on(RoomEvent.TrackMuted, onMuteChanged);
    room.on(RoomEvent.TrackUnmuted, onMuteChanged);
    room.on(RoomEvent.ParticipantConnected, onParticipantChanged);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantChanged);
    room.on(RoomEvent.Reconnecting, onReconnecting);
    room.on(RoomEvent.SignalReconnecting, onReconnecting);
    room.on(RoomEvent.Reconnected, onReconnected);
    room.on(RoomEvent.Disconnected, onDisconnected);

    void (async () => {
      try {
        await room.connect(token.url, token.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        setConnected(true);
        setConnecting(false);
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
        } catch {
          setMicOn(false);
          setMediaError('Microphone access is blocked. Allow it in your browser settings and try again.');
        }
        try {
          await room.localParticipant.setCameraEnabled(true);
        } catch {
          setCamOn(false);
          setMediaError((previous) =>
            previous ?? 'Camera access is blocked. You can continue with audio only.',
          );
        }
        sync();
        window.setTimeout(sync, 400);
      } catch (caught) {
        if (cancelled) return;
        setConnecting(false);
        setMediaError(connectionError(caught));
      }
    })();

    return () => {
      cancelled = true;
      if (peerTimerRef.current) window.clearTimeout(peerTimerRef.current);
      room.off(RoomEvent.TrackSubscribed, onSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, onUnsubscribed);
      room.off(RoomEvent.LocalTrackPublished, onLocalPublished);
      room.off(RoomEvent.LocalTrackUnpublished, onLocalPublished);
      room.off(RoomEvent.TrackMuted, onMuteChanged);
      room.off(RoomEvent.TrackUnmuted, onMuteChanged);
      room.off(RoomEvent.ParticipantConnected, onParticipantChanged);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantChanged);
      room.off(RoomEvent.Reconnecting, onReconnecting);
      room.off(RoomEvent.SignalReconnecting, onReconnecting);
      room.off(RoomEvent.Reconnected, onReconnected);
      room.off(RoomEvent.Disconnected, onDisconnected);
      roomRef.current = null;
      setRoom(null);
      void room.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Billing can only start after the media server sees both participants.
  useEffect(() => {
    if (!connected) return undefined;
    let active = true;
    let failures = 0;
    let warned = false;
    let exhausted = false;

    const tick = async () => {
      try {
        await requestBillingHeartbeat(callId);
        const next = await fetchCallBilling(callId);
        if (!active) return;
        failures = 0;
        setBilling(next);
        // Prepaid minutes: remainingSeconds stays full until the paid minute
        // ends, so a top-up is only "recovered" when the next minute is
        // payable again.
        if (next.remainingSeconds !== null && next.remainingSeconds > 15 && next.nextMinutePayable) {
          exhausted = false;
        }
        if (next.isCaller && !warned && next.insufficient) {
          warned = true;
          setMediaError('Not enough coins for the next minute. Add coins to keep calling.');
        } else if (next.isCaller && warned && !next.insufficient) {
          warned = false;
          setMediaError(null);
        }
        // The call stops when the paid minute runs out, not when the balance
        // first falls short — otherwise the user loses a minute they paid for.
        if (
          next.isCaller &&
          !exhausted &&
          next.remainingSeconds !== null &&
          next.remainingSeconds <= 0
        ) {
          exhausted = true;
          setMediaError('Your coin balance ran out. Add coins to keep calling.');
          hangUp('insufficient_balance');
        }
      } catch {
        failures += 1;
        if (active && failures >= 6) {
          setMediaError('Call billing could not be verified, so the call was ended.');
          hangUp('connection_lost');
        }
      }
    };

    void tick();
    const timer = window.setInterval(() => void tick(), 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, connected]);

  useEffect(() => {
    const startedAt = billing?.billingStartedAt ?? answeredAt;
    if (!startedAt) return undefined;
    const update = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
      setSeconds(Number.isFinite(elapsed) ? elapsed : 0);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [answeredAt, billing?.billingStartedAt]);

  // Mobile browsers often overlay the keyboard instead of resizing the page.
  // Lift the chat composer by the visible viewport inset when that happens.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const update = () => {
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      setKeyboardInset(inset > 80 ? Math.round(inset) : 0);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  const {
    messages,
    unread,
    peerLanguage,
    translatingIds,
    send,
    retry,
    markRead,
  } = useCallChat({
    callId,
    room,
    viewerId: user?.id ?? null,
    language: profile?.language ?? 'en',
    open: chatOpen,
    enabled: connected,
  });

  async function toggleMic() {
    const current = roomRef.current;
    if (!current) return;
    const next = !micOn;
    setMicOn(next);
    try {
      await current.localParticipant.setMicrophoneEnabled(next);
    } catch {
      setMicOn(!next);
      setMediaError('Microphone access is blocked. Allow it in your browser settings.');
    }
  }

  async function toggleCamera() {
    const current = roomRef.current;
    if (!current) return;
    const next = !camOn;
    setCamOn(next);
    try {
      await current.localParticipant.setCameraEnabled(next);
    } catch {
      setCamOn(!next);
      setMediaError('Camera access is blocked. Allow it in your browser settings.');
    }
  }

  async function flipCamera() {
    const current = roomRef.current;
    if (!current || flipping) return;
    setFlipping(true);
    try {
      const devices = await Room.getLocalDevices('videoinput');
      if (devices.length > 1) {
        const activeId = current.getActiveDevice('videoinput');
        const index = devices.findIndex((device) => device.deviceId === activeId);
        await current.switchActiveDevice('videoinput', devices[(index + 1) % devices.length].deviceId);
      }
    } catch {
      // A device without a second camera keeps the current one.
    } finally {
      setFlipping(false);
    }
  }

  async function unlockSound() {
    try {
      await audioRef.current?.play();
      setNeedsSound(false);
    } catch {
      setNeedsSound(true);
    }
  }

  function openChat() {
    markRead();
    setChatOpen(true);
  }

  function closeChat() {
    markRead();
    setChatOpen(false);
  }

  const cost = useMemo(() => {
    if (billing) return billing.estimatedCharge;
    return Math.ceil((seconds * pricePerMinute) / 60);
  }, [billing, pricePerMinute, seconds]);

  const liveBalance = useMemo(() => {
    // Coin artık sunucuda dakika dakika (ilk dakika aramanın başında) düşüldüğü
    // için balanceTotal gerçek kalan bakiyedir; estimatedCharge bir kez daha
    // düşülmez.
    if (billing && billing.balanceTotal !== null) return billing.balanceTotal;
    return wallet?.totalCoins ?? null;
  }, [billing, wallet?.totalCoins]);

  const statusLabel = reconnecting
    ? 'Reconnecting…'
    : connecting
      ? 'Connecting…'
      : peerJoined
        ? 'Connected'
        : 'Waiting for peer';
  const statusTone = reconnecting || connecting || !peerJoined ? 'waiting' : 'online';

  return (
    <div
      className={cn('call-stage call-stage--live', chatOpen && 'is-chatting')}
      style={{ '--call-kb': `${keyboardInset}px` } as CSSProperties}
    >
      <video
        ref={remoteVideoRef}
        className={cn('call-video call-video--remote', !peerVideo && 'is-hidden')}
        autoPlay
        playsInline
      />
      {!peerVideo ? (
        <div className="call-stage__placeholder">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="call-stage__avatar" />
          ) : (
            <Avatar src={null} name={name} size={112} />
          )}
        </div>
      ) : null}

      <div className="call-scrim call-scrim--top" aria-hidden="true" />
      <div className="call-scrim call-scrim--bottom" aria-hidden="true" />

      <button
        type="button"
        className="call-stage__tap"
        aria-label={chatOpen ? 'Close call chat' : 'Open call chat'}
        onClick={() => (chatOpen ? closeChat() : openChat())}
      />

      <header className="call-top">
        <div className="call-top__left">
          <div className="call-peer">
            <Avatar
              src={avatarUrl}
              name={name}
              username={username ?? undefined}
              size={42}
              online={statusTone === 'online'}
            />
            <div className="call-peer__copy">
              <strong>{name}</strong>
              <span className={cn('call-peer__status', `is-${statusTone}`)}>
                <i aria-hidden="true" />
                {statusLabel} · {formatDuration(seconds)}
              </span>
            </div>
          </div>
          <div className="call-coins">
            <Coins size={14} />
            <strong>{liveBalance === null ? '—' : formatCoins(liveBalance)}</strong>
            <span>coins</span>
            <small>{formatCoins(pricePerMinute)}/min</small>
          </div>
        </div>

        <div className="call-top__actions">
          <button
            type="button"
            className={cn('call-round-btn', !micOn && 'is-off')}
            aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
            onClick={() => void toggleMic()}
          >
            {micOn ? <Mic size={19} /> : <MicOff size={19} />}
          </button>
          <button
            type="button"
            className="call-round-btn"
            aria-label="Switch camera"
            disabled={flipping || !camOn}
            onClick={() => void flipCamera()}
          >
            {flipping ? <Spinner size={16} /> : <SwitchCamera size={19} />}
          </button>
          <button
            type="button"
            className={cn('call-round-btn', !camOn && 'is-off')}
            aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}
            onClick={() => void toggleCamera()}
          >
            {camOn ? <Video size={19} /> : <VideoOff size={19} />}
          </button>
          <button
            type="button"
            className="call-round-btn call-round-btn--end"
            aria-label="End call"
            onClick={() => hangUp('completed')}
          >
            <PhoneOff size={20} />
          </button>
        </div>
      </header>

      {needsSound ? (
        <button type="button" className="call-sound" onClick={() => void unlockSound()}>
          <Volume2 size={16} /> Tap for sound
        </button>
      ) : null}

      {mediaError ? <p className="call-banner">{mediaError}</p> : null}
      {tokenError ? (
        <div className="call-stage__fatal">
          <p>{tokenError}</p>
          <button type="button" className="btn btn--primary btn--md" onClick={() => hangUp()}>
            Close call
          </button>
        </div>
      ) : null}

      {connecting && !tokenError ? (
        <div className="call-stage__connecting">
          <Spinner size={18} /> Joining call…
        </div>
      ) : null}

      <div className={cn('call-self', !camOn && 'is-off')} aria-label="Your camera">
        <video
          ref={localVideoRef}
          className={cn(!camOn && 'is-hidden')}
          autoPlay
          playsInline
          muted
        />
        {!camOn ? (
          <span className="call-self__off">
            <VideoOff size={20} />
            You
          </span>
        ) : null}
        {!micOn ? (
          <span className="call-self__muted" aria-label="Microphone muted">
            <MicOff size={12} />
          </span>
        ) : null}
      </div>

      {!chatOpen ? (
        <div className="call-bottom">
          <button
            type="button"
            className="call-message"
            aria-label={unread > 0 ? `Open call chat, ${unread} unread` : 'Open call chat'}
            onClick={openChat}
          >
            <MessageCircle size={20} />
            <span className="call-message__placeholder">Message {firstName(name)}</span>
            <span className="call-message__send" aria-hidden="true">
              <Send size={16} />
            </span>
            {unread > 0 ? (
              <span className="call-message__badge">{unread > 9 ? '9+' : unread}</span>
            ) : null}
          </button>
        </div>
      ) : null}

      <CallChat
        peerName={name}
        peerUsername={username}
        avatarUrl={avatarUrl}
        viewerId={user?.id ?? null}
        language={profile?.language ?? 'en'}
        peerLanguage={peerLanguage}
        messages={messages}
        unread={unread}
        translatingIds={translatingIds}
        visible={chatOpen}
        canSend={connected && peerJoined}
        onOpen={openChat}
        onClose={closeChat}
        onSend={send}
        onRetry={retry}
      />

      <audio ref={audioRef} autoPlay playsInline />
    </div>
  );
}

function firstName(name: string): string {
  return name.split(' ')[0] || name;
}

function connectionError(caught: unknown): string {
  const message =
    caught && typeof caught === 'object' && 'message' in caught
      ? String((caught as { message?: unknown }).message ?? '')
      : '';
  const name =
    caught && typeof caught === 'object' && 'name' in caught
      ? String((caught as { name?: unknown }).name ?? '')
      : '';
  if (name === 'NotAllowedError' || /permission|denied/i.test(message)) {
    return 'Camera or microphone access was blocked. Allow access in your browser and try again.';
  }
  if (name === 'NotFoundError') return 'No camera or microphone was found on this device.';
  return 'Could not connect to the call. Check your network and try again.';
}

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
