import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MessageCircle, Search, Sparkles, X } from 'lucide-react';
import { Avatar, Button, EmptyState, Skeleton, VerifiedBadge } from '@/components/ui';
import { PageHeader } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { useUnread } from '@/contexts/UnreadContext';
import { friendlyError, listConversations } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { cn, displayName, formatTime } from '@/lib/format';
import type { ConversationSummary } from '@/lib/types';
import { ChatPanel } from './ChatPanel';

export function MessagesPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { refresh: refreshUnread } = useUnread();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const rows = await listConversations();
        setConversations(rows);
        setError(null);
      } catch (caught) {
        setError(friendlyError(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const onChanged = useCallback(() => {
    void load(true);
    void refreshUnread();
  }, [load, refreshUnread]);

  useEffect(() => {
    if (!user) return undefined;
    let timer: number | null = null;
    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = null;
        void load(true);
        void refreshUnread();
      }, 500);
    };
    const channel = supabase
      .channel(`web-messages-page:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, schedule)
      .subscribe();
    return () => {
      if (timer) window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [load, refreshUnread, user]);

  useEffect(() => {
    if (conversationId) void refreshUnread();
  }, [conversationId, refreshUnread]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((item) => {
      const name = displayName(item.peer).toLowerCase();
      return name.includes(q) || item.peer.username.toLowerCase().includes(q) || (item.lastMessagePreview ?? '').toLowerCase().includes(q);
    });
  }, [conversations, query]);

  return (
    <div className={cn('page', 'page--messages', conversationId && 'page--chat')}>
      <PageHeader
        kicker="Messages"
        title="Your conversations"
        subtitle="Private one-on-one chat. Photos, translations and realtime delivery."
        actions={
          <Link to="/discover" className="btn btn--secondary btn--sm">
            <Sparkles size={15} /> Find someone new
          </Link>
        }
      />

      <div className={cn('messages', conversationId && 'messages--open')}>
        <aside className="conv-list">
          <label className="search search--compact">
            <Search size={16} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search conversations"
              aria-label="Search conversations"
              enterKeyHint="search"
            />
            {query ? (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={15} />
              </button>
            ) : null}
          </label>

          <div className="conv-list__scroll">
            {loading ? (
              Array.from({ length: 5 }).map((_, index) => (
                <div className="conv-item conv-item--skeleton" key={index}>
                  <Skeleton className="conv-item__avatar" />
                  <div>
                    <Skeleton className="w-50" />
                    <Skeleton className="w-80" />
                  </div>
                </div>
              ))
            ) : error ? (
              <div className="conv-list__error">
                <p>{error}</p>
                <Button size="sm" variant="secondary" onClick={() => void load()}>
                  Retry
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="conv-list__empty">
                <MessageCircle size={22} />
                <strong>{conversations.length === 0 ? 'No conversations yet' : 'No matches'}</strong>
                <p>{conversations.length === 0 ? 'Say hello to someone from Discover.' : 'Try a different search.'}</p>
                {conversations.length === 0 ? (
                  <Link to="/discover" className="text-link">
                    Discover people
                  </Link>
                ) : null}
              </div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={cn('conv-item', item.id === conversationId && 'is-active')}
                  onClick={() => navigate(`/messages/${item.id}`)}
                >
                  <Avatar
                    src={item.peer.avatarUrl}
                    name={item.peer.firstName}
                    username={item.peer.username}
                    size={48}
                    online={item.online}
                  />
                  <span className="conv-item__body">
                    <span className="conv-item__top">
                      <span className="conv-item__name">
                        {displayName(item.peer)}
                        <VerifiedBadge verified={item.peer.identityVerified} gender={item.peer.identityGender} size={13} />
                        {item.pinned ? <span className="conv-item__pin">Pinned</span> : null}
                      </span>
                      <span className="conv-item__time">{formatTime(item.lastMessageAt)}</span>
                    </span>
                    <span className="conv-item__preview">
                      {item.lastMessageKind === 'image' ? (
                        <em>Photo</em>
                      ) : item.lastMessageKind === 'gift' ? (
                        <em>Gift</em>
                      ) : (
                        item.lastMessagePreview || 'Start the conversation'
                      )}
                    </span>
                  </span>
                  {item.unreadCount > 0 ? (
                    <span className="conv-item__badge">{item.unreadCount > 99 ? '99+' : item.unreadCount}</span>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </aside>

        <div className="messages__pane">
          {conversationId ? (
            <ChatPanel
              conversationId={conversationId}
              initialConversation={conversations.find((item) => item.id === conversationId) ?? null}
              onBack={() => navigate('/messages')}
              onChanged={onChanged}
            />
          ) : (
            <div className="messages__placeholder">
              <EmptyState
                icon={<MessageCircle size={26} />}
                title="Pick a conversation"
                body="Your chats live here. Choose someone on the left, or find a new person to message."
                action={
                  <Link to="/discover" className="btn btn--primary btn--sm">
                    Discover people
                  </Link>
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
