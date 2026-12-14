import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { Avatar } from '@/components/ui';
import type { CallChatMessage } from '@/hooks/useCallChat';
import { cn } from '@/lib/format';

export interface CallChatProps {
  peerName: string;
  peerUsername: string | null;
  avatarUrl: string | null;
  viewerId: string | null;
  language: string;
  peerLanguage: string | null;
  messages: CallChatMessage[];
  unread: number;
  translatingIds: Set<string>;
  visible: boolean;
  canSend: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSend: (text: string) => void;
  onRetry: (id: string) => void;
}

export function CallChat({
  peerName,
  peerUsername,
  avatarUrl,
  viewerId,
  language,
  peerLanguage,
  messages,
  unread,
  translatingIds,
  visible,
  canSend,
  onOpen,
  onClose,
  onSend,
  onRetry,
}: CallChatProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const displayed = useMemo(() => messages.slice(0, 40).reverse(), [messages]);

  useEffect(() => {
    if (!visible) return;
    pinnedRef.current = true;
    const frame = requestAnimationFrame(() => {
      const list = listRef.current;
      if (list) list.scrollTop = list.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  useEffect(() => {
    if (!visible || !pinnedRef.current) return;
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, visible]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !canSend) return;
    setDraft('');
    pinnedRef.current = true;
    onSend(text);
  }

  if (!visible) {
    if (messages.length === 0) return null;
    const recent = messages.slice(0, 4).reverse();
    return (
      <button
        type="button"
        className="call-peek"
        aria-label={unread > 0 ? `Open call chat, ${unread} unread` : 'Open call chat'}
        onClick={onOpen}
      >
        {recent.map((message) => {
          const own = message.senderId === viewerId;
          const translation = !own ? message.translations[language] : null;
          const text = translation ?? message.body;
          return (
            <span className={cn('call-peek__line', own && 'is-own')} key={message.id}>
              <strong>{own ? 'You' : peerName}</strong>
              <span>{text}</span>
            </span>
          );
        })}
      </button>
    );
  }

  return (
    <section className="call-chat" aria-label={`Chat with ${peerName}`}>
      <header className="call-chat__head">
        <Avatar src={avatarUrl} name={peerName} username={peerUsername ?? undefined} size={30} />
        <div className="call-chat__who">
          <strong>{peerName}</strong>
          <span>Messages disappear when the call ends</span>
        </div>
        <button
          type="button"
          className="call-chat__close"
          aria-label="Close call chat"
          onClick={onClose}
        >
          <X size={17} />
        </button>
      </header>

      <div
        ref={listRef}
        className="call-chat__list"
        onScroll={(event) => {
          const list = event.currentTarget;
          pinnedRef.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 40;
        }}
      >
        {displayed.length === 0 ? (
          <div className="call-chat__empty">
            <MessageCircle size={21} />
            <p>No messages yet. Say hi without leaving the call.</p>
          </div>
        ) : (
          displayed.map((message) => {
            const own = message.senderId === viewerId;
            const target = own
              ? peerLanguage && peerLanguage !== language
                ? peerLanguage
                : null
              : language;
            const translation = target ? message.translations[target] : null;
            const translating = translatingIds.has(message.id);
            return (
              <div className={cn('call-msg', own && 'is-own')} key={message.id}>
                {!own ? (
                  <Avatar
                    src={avatarUrl}
                    name={peerName}
                    username={peerUsername ?? undefined}
                    size={22}
                  />
                ) : null}
                <div className="call-msg__body">
                  <span className="call-msg__who">{own ? 'You' : peerName}</span>
                  <p>{message.body}</p>
                  {translating ? <small className="call-msg__meta">Translating…</small> : null}
                  {translation ? (
                    <span className="call-msg__translation">
                      <small>Translated</small>
                      {translation}
                    </span>
                  ) : null}
                  {message.failed && own ? (
                    <button
                      type="button"
                      className="call-msg__retry"
                      onClick={() => onRetry(message.id)}
                    >
                      Tap to retry
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form className="call-chat__composer" onSubmit={handleSubmit}>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={canSend ? `Message ${peerName.split(' ')[0] || peerName}` : 'Connecting…'}
          aria-label="Message"
          maxLength={600}
          disabled={!canSend}
          autoComplete="off"
        />
        <button
          type="submit"
          className="call-chat__send"
          aria-label="Send message"
          disabled={!draft.trim() || !canSend}
        >
          <Send size={17} />
        </button>
      </form>
    </section>
  );
}
