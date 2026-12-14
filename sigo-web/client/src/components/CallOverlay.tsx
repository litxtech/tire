import { lazy, Suspense, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins, Phone, PhoneOff } from 'lucide-react';
import { Avatar, Spinner } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/contexts/CallContext';
import { useWallet } from '@/contexts/WalletContext';
import { displayName, formatCoins } from '@/lib/format';

const CallRoom = lazy(() => import('./CallRoom').then((module) => ({ default: module.CallRoom })));

export function CallOverlay() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { call, peer, phase, error, busy, accept, reject, hangUp, dismiss } = useCall();
  const { refresh: refreshWallet } = useWallet();

  useEffect(() => {
    if (!call) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [call?.id]);

  useEffect(() => {
    if (call && call.status !== 'ringing' && call.status !== 'accepted') {
      void refreshWallet();
    }
  }, [call?.id, call?.status, refreshWallet]);

  if (!call) return null;

  const name = peer ? displayName(peer) : 'Sigo member';
  const incoming = phase === 'incoming';
  const accepted = call.status === 'accepted';
  const ended = !incoming && !accepted && phase !== 'outgoing';

  const closeAndGo = (path: string) => {
    dismiss();
    navigate(path);
  };

  return (
    <div className="call-overlay" role="dialog" aria-modal="true" aria-label={`Call with ${name}`}>
      {accepted ? (
        <Suspense
          fallback={
            <div className="call-stage call-stage--ringing">
              <div className="call-ringing__person">
                <Spinner size={30} />
                <p className="call-ringing__status">Connecting securely…</p>
              </div>
            </div>
          }
        >
          <CallRoom
            key={call.id}
            callId={call.id}
            name={name}
            username={peer?.username ?? null}
            avatarUrl={peer?.avatarUrl ?? null}
            pricePerMinute={call.pricePerMinute}
            answeredAt={call.answeredAt}
            onHangUp={(reason) => {
              void hangUp(reason).then(() => void refreshWallet());
            }}
          />
        </Suspense>
      ) : (
        <div className="call-stage call-stage--ringing">
          <div className="call-ringing__glow" aria-hidden="true" />
          <div className="call-ringing__person">
            {peer?.avatarUrl ? (
              <img src={peer.avatarUrl} alt="" className="call-ringing__avatar" />
            ) : (
              <Avatar src={null} name={name} username={peer?.username} size={112} />
            )}
            <h1>{name}</h1>
            {peer?.username ? <p>@{peer.username}</p> : null}
            <span className="call-ringing__price">
              <Coins size={14} /> {formatCoins(call.pricePerMinute)} coins/min
            </span>
            <p className="call-ringing__status">
              {ended
                ? error ?? endLabel(call.status, call.calleeId === user?.id)
                : incoming
                  ? 'Incoming video call'
                  : 'Callingâ€¦'}
            </p>
            {error && !ended ? <p className="call-ringing__error">{error}</p> : null}
          </div>

          {incoming ? (
            <div className="call-ringing__actions">
              <button
                type="button"
                className="call-round call-round--decline"
                aria-label="Decline call"
                disabled={busy}
                onClick={() => void reject()}
              >
                <PhoneOff size={26} />
              </button>
              <button
                type="button"
                className="call-round call-round--accept"
                aria-label="Accept call"
                disabled={busy}
                onClick={() => void accept()}
              >
                {busy ? <Spinner size={24} /> : <Phone size={26} />}
              </button>
            </div>
          ) : ended ? (
            <div className="call-ringing__actions">
              <button type="button" className="btn btn--primary btn--md" onClick={dismiss}>
                Close
              </button>
              {error?.toLowerCase().includes('coins') ? (
                <button
                  type="button"
                  className="btn btn--secondary btn--md"
                  onClick={() => closeAndGo('/coins')}
                >
                  Buy coins
                </button>
              ) : null}
            </div>
          ) : (
            <div className="call-ringing__actions">
              <button
                type="button"
                className="call-round call-round--decline"
                aria-label="Cancel call"
                onClick={() => void hangUp()}
              >
                <PhoneOff size={26} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function endLabel(status: string, incoming: boolean): string {
  if (status === 'timeout') return incoming ? 'Missed call.' : 'No answer.';
  if (status === 'rejected') return incoming ? 'Call declined.' : 'Call was declined.';
  if (status === 'cancelled') return 'Call cancelled.';
  if (status === 'failed') return 'Call failed.';
  return 'Call ended.';
}

