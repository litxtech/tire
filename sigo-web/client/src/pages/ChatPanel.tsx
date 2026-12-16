import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  ImagePlus,
  Languages,
  Loader2,
  MessageCircle,
  Send,
  ShieldAlert,
  Video,
  X,
} from 'lucide-react';
import { Avatar, Button, Spinner, VerifiedBadge } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/contexts/CallContext';
import { useToast } from '@/contexts/ToastContext';
import {
  fetchConversation,
  fetchMessage,
  fetchMessages,
  friendlyError,
  markMessagesRead,
  sendMessage,
  translateText,
  uploadFile,
  type OutgoingAttachment,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { countryName, flagEmoji } from '@/lib/countries';
import {
  cn,
  displayName,
  formatCoins,
  formatDateSeparator,
  formatTime,
} from '@/lib/format';
import type { ChatMessage, ConversationSummary, MessageAttachment } from '@/lib/types';

interface Props {
  conversationId: string;
  initialConversation?: ConversationSummary | null;
  onBack: () => void;
  onChanged: () => void;
}

type CachedThread = {
  conversation: ConversationSummary;
  messages: ChatMessage[];
  hasMore: boolean;
};

let cacheOwner: string | null = null;
const threadCache = new Map<string, CachedThread>();

/** Conversations are cached per signed-in user so reopening a chat is instant. */
function threadsFor(userId: string | null | undefined): Map<string, CachedThread> {
  const owner = userId ?? 'anonymous';
  if (cacheOwner !== owner) {
    threadCache.clear();
    cacheOwner = owner;
  }
  return threadCache;
}

function rememberThread(
  cache: Map<string, CachedThread>,
  conversationId: string,
  thread: CachedThread,
) {
  cache.delete(conversationId);
  cache.set(conversationId, thread);
  if (cache.size > 10) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

export function ChatPanel({ conversationId, initialConversation, onBack, onChanged }: Props) {
  const { profile, user } = useAuth();
  const { startCall } = useCall();
  const toast = useToast();
  const cache = threadsFor(user?.id);
  const cachedThread = cache.get(conversationId);
  const [conversation, setConversation] = useState<ConversationSummary | null>(
    cachedThread?.conversation ?? null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>(cachedThread?.messages ?? []);
  const [loading, setLoading] = useState(!cachedThread);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(cachedThread?.hasMore ?? false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const skipAutoScrollRef = useRef(false);
  const initialScrollRef = useRef(true);

  useEffect(() => {
    let active = true;
    const activeCache = threadsFor(user?.id);
    const cached = activeCache.get(conversationId);
    initialScrollRef.current = true;
    setError(null);
    setTranslations({});
    if (cached) {
      // Show the cached thread immediately, then refresh it quietly.
      setConversation(cached.conversation);
      setMessages(cached.messages);
      setHasMore(cached.hasMore);
      setLoading(false);
    } else {
      setConversation(null);
      setMessages([]);
      setHasMore(false);
      setLoading(true);
    }
    Promise.all([fetchConversation(conversationId), fetchMessages(conversationId, null, 40)])
      .then(([nextConversation, page]) => {
        if (!active) return;
        const nextMessages = [...page.messages].sort(byCreatedAsc);
        setConversation(nextConversation);
        setMessages(nextMessages);
        setHasMore(page.hasMore);
        if (nextConversation) {
          rememberThread(activeCache, conversationId, {
            conversation: nextConversation,
            messages: nextMessages,
            hasMore: page.hasMore,
          });
        }
        void markMessagesRead(conversationId).catch(() => undefined);
        onChanged();
      })
      .catch((caught) => {
        if (active) setError(friendlyError(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [conversationId, user?.id]); // onChanged intentionally stable enough for this screen

  useEffect(() => {
    if (!conversation) return;
    rememberThread(cache, conversationId, { conversation, messages, hasMore });
  }, [cache, conversation, conversationId, hasMore, messages]);

  useEffect(() => {
    if (!user) return undefined;
    let topic = `chat:${conversationId}`;
    const joined = supabase
      .getChannels()
      .some((channel) => channel.topic === `realtime:${topic}` && (channel.state === 'joined' || channel.state === 'joining'));
    if (joined) topic = `chat:${conversationId}:web${Date.now().toString(36)}`;

    const channel = supabase
      .channel(topic, { config: { broadcast: { self: false } } })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const id = (payload.new as { id?: string } | null)?.id;
          if (!id) return;
          void fetchMessage(id)
            .then((message) => {
              mergeMessage(message);
              if (message.senderId !== user.id) {
                void markMessagesRead(conversationId).catch(() => undefined);
                onChanged();
              }
            })
            .catch(() => undefined);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const id = (payload.new as { id?: string } | null)?.id;
          if (!id) return;
          void fetchMessage(id)
            .then((message) => mergeMessage(message))
            .catch(() => undefined);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_receipts' },
        () => {
          void refreshReceipts();
        },
      )
      .on('broadcast', { event: 'typing' }, (event: { payload?: { userId?: string } }) => {
        if (!event.payload?.userId || event.payload.userId === user.id) return;
        setTyping(true);
        if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = window.setTimeout(() => setTyping(false), 3500);
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [conversationId, user?.id]);

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    const container = scrollRef.current;
    if (!container) return;
    const behavior: ScrollBehavior = loading || initialScrollRef.current ? 'auto' : 'smooth';
    initialScrollRef.current = false;
    container.scrollTo({ top: container.scrollHeight, behavior });
  }, [messages.length, loading, conversationId]);

  function handleImageLoad() {
    const container = scrollRef.current;
    if (!container) return;
    const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distance < 900) container.scrollTo({ top: container.scrollHeight });
  }

  async function refreshReceipts() {
    try {
      const page = await fetchMessages(conversationId, null, 40);
      setMessages((prev) => {
        const byId = new Map(page.messages.map((message) => [message.id, message]));
        return prev.map((message) => {
          const next = byId.get(message.id);
          return next ? { ...message, receipts: next.receipts } : message;
        });
      });
    } catch {
      // best effort
    }
  }

  function mergeMessage(message: ChatMessage) {
    setMessages((prev) => {
      const next = prev.filter(
        (item) => item.id !== message.id && item.clientId !== message.clientId,
      );
      next.push(message);
      return next.sort(byCreatedAsc);
    });
  }

  async function loadMore() {
    if (!hasMore || loadingMore || messages.length === 0) return;
    setLoadingMore(true);
    const container = scrollRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    try {
      const oldest = messages[0]?.createdAt ?? null;
      const page = await fetchMessages(conversationId, oldest, 40);
      skipAutoScrollRef.current = true;
      setMessages((prev) => [...page.messages, ...prev].sort(byCreatedAsc));
      setHasMore(page.hasMore);
      window.requestAnimationFrame(() => {
        if (container) container.scrollTop += container.scrollHeight - previousHeight;
      });
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setLoadingMore(false);
    }
  }

  function handleDraftChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setDraft(event.target.value.slice(0, 2000));
    if (channelRef.current) {
      void channelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: user?.id },
      });
    }
  }

  async function sendText() {
    const body = draft.trim();
    if (!body || !user || sending) return;
    const clientId = crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: clientId,
      conversationId,
      senderId: user.id,
      clientId,
      body,
      kind: 'text',
      replyToId: null,
      editedAt: null,
      deletedAt: null,
      deletedForAll: false,
      createdAt: new Date().toISOString(),
      sender: {
        id: user.id,
        username: profile?.username ?? 'you',
        firstName: profile?.firstName ?? null,
        lastName: profile?.lastName ?? null,
        avatarUrl: profile?.avatarUrl ?? null,
        countryCode: profile?.countryCode ?? null,
        identityVerified: profile?.identityVerified ?? false,
        identityGender: profile?.identityGender ?? null,
        language: profile?.language ?? null,
      },
      attachments: [],
      reactions: [],
      receipts: [],
      translations: {},
      status: 'sending',
    };
    setMessages((prev) => [...prev, optimistic].sort(byCreatedAsc));
    setDraft('');
    setSending(true);
    try {
      const saved = await sendMessage({
        conversationId,
        clientId,
        body,
        kind: 'text',
      });
      mergeMessage(saved);
      onChanged();
    } catch (caught) {
      setMessages((prev) =>
        prev.map((message) => (message.clientId === clientId ? { ...message, status: 'failed' } : message)),
      );
      toast.show(friendlyError(caught), 'error');
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendText();
    }
  }

  async function onPickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading) return;
    if (!file.type.startsWith('image/')) {
      toast.show('Choose a JPG, PNG or WebP image.', 'error');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      toast.show('Images must be under 12 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadFile(file, 'chat');
      const attachment: OutgoingAttachment = {
        kind: 'image',
        url: uploaded.url,
        storageKey: uploaded.key,
        fileName: file.name,
        contentType: uploaded.contentType || file.type,
        sizeBytes: uploaded.size,
      };
      const saved = await sendMessage({
        conversationId,
        clientId: crypto.randomUUID(),
        body: null,
        kind: 'image',
        attachments: [attachment],
      });
      mergeMessage(saved);
      onChanged();
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleTranslate(message: ChatMessage) {
    if (!message.body || translating) return;
    setTranslating(message.id);
    try {
      const result = await translateText(message.body, profile?.language ?? 'en');
      setTranslations((prev) => ({ ...prev, [message.id]: result }));
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    } finally {
      setTranslating(null);
    }
  }

  const activeConversation = conversation ?? initialConversation ?? null;
  const peer = activeConversation?.peer;

  async function callPeer() {
    if (!peer) return;
    try {
      await startCall({
        id: peer.id,
        username: peer.username,
        firstName: peer.firstName,
        lastName: peer.lastName,
        avatarUrl: peer.avatarUrl,
        pricePerMinute: peer.pricePerMinute ?? 0,
      });
    } catch (caught) {
      toast.show(friendlyError(caught), 'error');
    }
  }

  const grouped = useMemo(() => groupByDay(messages), [messages]);
  const canSend = draft.trim().length > 0 && !sending;

  return (
    <section className="chat">
      <header className="chat__head">
        <button type="button" className="icon-btn chat__back" aria-label="Back to messages" onClick={onBack}>
          <ArrowLeft size={19} />
        </button>
        {peer ? (
          <>
            <Avatar
              src={peer.avatarUrl}
              name={peer.firstName}
              username={peer.username}
              size={42}
              online={activeConversation?.online}
            />
            <div className="chat__peer">
              <strong>
                {displayName(peer)}
                <VerifiedBadge verified={peer.identityVerified} gender={peer.identityGender} size={14} />
              </strong>
              <span>
                @{peer.username}
                {activeConversation?.online ? (
                  <>
                    {' '}
                    · <span className="chat__online">online</span>
                  </>
                ) : typing ? (
                  <> · typing…</>
                ) : peer.countryCode ? (
                  <>
                    {' '}
                    · {flagEmoji(peer.countryCode)} {countryName(peer.countryCode)}
                  </>
                ) : null}
              </span>
            </div>
            {(peer.pricePerMinute ?? 0) > 0 ? (
              <span className="chat__price">
                {formatCoins(peer.pricePerMinute ?? 0)} <small>coins/min</small>
              </span>
            ) : null}
            <button
              type="button"
              className="icon-btn chat__call"
              aria-label={`Video call ${displayName(peer)}`}
              onClick={() => void callPeer()}
            >
              <Video size={19} />
            </button>
          </>
        ) : (
          <div className="chat__peer">
            <strong>Conversation</strong>
          </div>
        )}
      </header>

      <div className="chat__messages" ref={scrollRef} aria-live="polite">
        {loading ? (
          <div className="chat__loading">
            <Spinner size={22} />
            <span>Loading conversation…</span>
          </div>
        ) : error ? (
          <div className="chat__error">
            <ShieldAlert size={22} />
            <p>{error}</p>
            <Link to="/messages" className="text-link">
              Back to messages
            </Link>
          </div>
        ) : messages.length === 0 ? (
          <div className="chat__empty">
            <div className="chat__empty-icon">
              <MessageCircle size={24} />
            </div>
            <h3>Say hello to {peer ? displayName(peer) : 'them'}</h3>
            <p>Start with something simple. Your conversation stays private.</p>
          </div>
        ) : (
          <>
            {hasMore ? (
              <div className="chat__more">
                <Button variant="ghost" size="sm" loading={loadingMore} onClick={loadMore}>
                  Load earlier messages
                </Button>
              </div>
            ) : null}
            {grouped.map((group) => (
              <div key={group.label} className="chat__day">
                <div className="chat__day-label">
                  <span>{group.label}</span>
                </div>
                {group.messages.map((message) => {
                  const mine = message.senderId === user?.id;
                  const peerRead = message.receipts.some((receipt) => receipt.userId !== user?.id && receipt.readAt);
                  const peerDelivered = message.receipts.some(
                    (receipt) => receipt.userId !== user?.id && receipt.deliveredAt,
                  );
                  return (
                    <div key={message.id} className={cn('msg-row', mine && 'msg-row--mine')}>
                      {!mine ? (
                        <Avatar
                          src={message.sender.avatarUrl}
                          name={message.sender.firstName}
                          username={message.sender.username}
                          size={30}
                        />
                      ) : null}
                      <div className={cn('msg', mine && 'msg--mine', message.status === 'failed' && 'msg--failed')}>
                        {message.kind === 'image' && message.attachments.length > 0 ? (
                          <div className="msg__image">
                            <a href={message.attachments[0].url} target="_blank" rel="noreferrer">
                              <img
                                src={message.attachments[0].url}
                                alt={message.attachments[0].fileName ?? 'Shared image'}
                                width={message.attachments[0].width ?? undefined}
                                height={message.attachments[0].height ?? undefined}
                                loading="lazy"
                                onLoad={handleImageLoad}
                              />
                            </a>
                          </div>
                        ) : null}
                        {message.body ? <p className="msg__text">{message.body}</p> : null}
                        {translations[message.id] ? (
                          <div className="msg__translation">
                            <Languages size={13} />
                            <p>{translations[message.id]}</p>
                          </div>
                        ) : null}
                        <div className="msg__meta">
                          {formatTime(message.createdAt)}
                          {mine ? (
                            message.status === 'failed' ? (
                              <span className="msg__failed">Not sent</span>
                            ) : message.status === 'sending' ? (
                              <Clock size={12} />
                            ) : peerRead ? (
                              <CheckCheck size={13} className="msg__ticks msg__ticks--read" />
                            ) : peerDelivered ? (
                              <CheckCheck size={13} className="msg__ticks" />
                            ) : (
                              <Check size={13} className="msg__ticks" />
                            )
                          ) : null}
                        </div>
                        {!mine && message.body && !translations[message.id] ? (
                          <button
                            type="button"
                            className="msg__translate"
                            title="Translate message"
                            onClick={() => void handleTranslate(message)}
                            disabled={translating === message.id}
                          >
                            {translating === message.id ? <Loader2 className="spin" size={13} /> : <Languages size={13} />}
                            Translate
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      <footer className="chat__composer">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={onPickImage}
        />
        <button
          type="button"
          className="icon-btn composer__icon"
          title="Send a photo"
          aria-label="Send a photo"
          onClick={() => fileRef.current?.click()}
          disabled={uploading || loading || Boolean(error)}
        >
          {uploading ? <Spinner size={18} /> : <ImagePlus size={19} />}
        </button>
        <textarea
          className="composer__input"
          value={draft}
          onChange={handleDraftChange}
          onKeyDown={onKeyDown}
          placeholder="Write a message…"
          rows={1}
          maxLength={2000}
          disabled={loading || Boolean(error)}
          aria-label="Message"
          enterKeyHint="send"
        />
        <button
          type="button"
          className="composer__send"
          aria-label="Send message"
          onClick={() => void sendText()}
          disabled={!canSend}
        >
          {sending ? <Spinner size={17} /> : <Send size={18} />}
        </button>
      </footer>
    </section>
  );
}

function byCreatedAsc(a: ChatMessage, b: ChatMessage): number {
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

function groupByDay(messages: ChatMessage[]): { label: string; messages: ChatMessage[] }[] {
  const groups: { label: string; messages: ChatMessage[] }[] = [];
  for (const message of messages) {
    const label = formatDateSeparator(message.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.messages.push(message);
    else groups.push({ label, messages: [message] });
  }
  return groups;
}

export type { MessageAttachment };
