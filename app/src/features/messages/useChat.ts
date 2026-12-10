import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type { TranslationKey } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import {
  deleteMessage as deleteMessageApi,
  editMessage as editMessageApi,
  fetchConversation,
  fetchMessage,
  fetchMessages,
  markMessagesDelivered,
  markMessagesRead,
  resolveStatus,
  sendMessage,
  setConversationFlags,
  toggleReaction as toggleReactionApi,
} from './api';
import { enqueueMessage, flushQueue, queuedForConversation, removeQueuedMessage } from './queue';
import type {
  ChatMessage,
  ConversationSummary,
  MessageKind,
  OutgoingAttachment,
  QueuedMessage,
} from './types';
import { isLocalId, localMessageId, newClientId } from './utils';

interface SendOptions {
  replyToId?: string | null;
  attachment?: OutgoingAttachment | null;
  kind?: MessageKind;
}

function withStatus(message: ChatMessage, viewerId: string | null): ChatMessage {
  return { ...message, status: resolveStatus(message, viewerId) };
}

function sortNewestFirst(items: ChatMessage[]): ChatMessage[] {
  return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function mergeUnique(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  const byClient = new Map<string, ChatMessage>();
  for (const message of byId.values()) {
    const current = byClient.get(message.clientId);
    if (!current || isLocalId(current.id)) byClient.set(message.clientId, message);
  }
  return sortNewestFirst([...byClient.values()]);
}

function buildLocalMessage(item: QueuedMessage, viewerId: string): ChatMessage {
  return {
    id: localMessageId(item.clientId),
    conversationId: item.conversationId,
    senderId: viewerId,
    clientId: item.clientId,
    body: item.body,
    kind: item.kind,
    replyToId: item.replyToId,
    editedAt: null,
    deletedAt: null,
    deletedForAll: false,
    createdAt: item.createdAt,
    sender: {
      id: viewerId,
      username: '',
      firstName: null,
      lastName: null,
      avatarUrl: null,
      countryCode: null,
    },
    attachments: item.attachment
      ? [
          {
            id: `${item.clientId}:attachment`,
            kind: item.attachment.kind,
            url: item.attachment.url,
            fileName: item.attachment.fileName ?? null,
            contentType: item.attachment.contentType ?? null,
            sizeBytes: item.attachment.sizeBytes ?? null,
            durationMs: item.attachment.durationMs ?? null,
            width: item.attachment.width ?? null,
            height: item.attachment.height ?? null,
            metadata: item.attachment.metadata ?? null,
          },
        ]
      : [],
    reactions: [],
    receipts: [],
    translations: {},
    status: 'sending',
  };
}

interface ChatState {
  messages: ChatMessage[];
  conversation: ConversationSummary | null;
  loading: boolean;
  error: TranslationKey | null;
  hasMore: boolean;
  loadingMore: boolean;
  typing: boolean;
}

export function useChat(conversationId: string) {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;

  const [state, setState] = useState<ChatState>({
    messages: [],
    conversation: null,
    loading: true,
    error: null,
    hasMore: false,
    loadingMore: false,
    typing: false,
  });

  const messagesRef = useRef<ChatMessage[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);
  const lastReadCallRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    messagesRef.current = state.messages;
  }, [state.messages]);

  const applyServerMessage = useCallback(
    (incoming: ChatMessage) => {
      const next = withStatus(incoming, viewerId);
      setState((prev) => {
        const existing = prev.messages.findIndex(
          (message) => message.id === next.id || message.clientId === next.clientId
        );
        if (existing >= 0) {
          const messages = [...prev.messages];
          messages[existing] = next;
          return { ...prev, messages };
        }
        return { ...prev, messages: sortNewestFirst([next, ...prev.messages]) };
      });
    },
    [viewerId]
  );

  const markReadSoon = useCallback(() => {
    const now = Date.now();
    if (now - lastReadCallRef.current < 1200) return;
    lastReadCallRef.current = now;
    void markMessagesDelivered(conversationId).catch(() => undefined);
    void markMessagesRead(conversationId).catch(() => undefined);
  }, [conversationId]);

  const deliver = useCallback(
    async (item: QueuedMessage) => {
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.clientId === item.clientId
            ? { ...message, status: 'sending', errorKey: undefined }
            : message
        ),
      }));

      try {
        const server = await sendMessage(item);
        await removeQueuedMessage(item.conversationId, item.clientId);
        applyServerMessage(server);
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((message) =>
            message.clientId === item.clientId && message.id !== server.id
              ? { ...server, status: resolveStatus(server, viewerId) }
              : message
          ),
        }));
      } catch (error) {
        const key = error instanceof DataError ? error.messageKey : 'messages.sendFailed';
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((message) =>
            message.clientId === item.clientId
              ? { ...message, status: 'failed', errorKey: key }
              : message
          ),
        }));
      }
    },
    [applyServerMessage, viewerId]
  );

  const runFlush = useCallback(async () => {
    const result = await flushQueue(async (item) => {
      const server = await sendMessage(item);
      applyServerMessage(server);
      return server;
    });

    if (result.failed.length > 0 && mountedRef.current) {
      const failures = new Map(
        result.failed.map((entry) => [
          entry.item.clientId,
          entry.error instanceof DataError ? entry.error.messageKey : ('messages.sendFailed' as const),
        ])
      );
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) => {
          const key = failures.get(message.clientId);
          if (!key || message.status === 'failed') return message;
          return { ...message, status: 'failed', errorKey: key };
        }),
      }));
    }
  }, [applyServerMessage]);

  // İlk yükleme + çevrimdışı kuyruğun birleştirilmesi.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [page, conversation, queued] = await Promise.all([
          fetchMessages(conversationId, null),
          fetchConversation(conversationId),
          queuedForConversation(conversationId),
        ]);
        if (cancelled || !mountedRef.current) return;

        const locals = queued.map((item) => buildLocalMessage(item, viewerId ?? ''));
        setState({
          messages: mergeUnique(
            page.messages.map((message) => withStatus(message, viewerId)),
            locals
          ),
          conversation,
          loading: false,
          error: null,
          hasMore: page.hasMore,
          loadingMore: false,
          typing: false,
        });

        markReadSoon();
        void runFlush();
      } catch (error) {
        if (cancelled || !mountedRef.current) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: error instanceof DataError ? error.messageKey : 'errors.loadFailed',
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId, markReadSoon, runFlush, viewerId]);

  // Presence son görülme bilgisini taze tut.
  useEffect(() => {
    const interval = setInterval(() => {
      void fetchConversation(conversationId)
        .then((conversation) => {
          if (mountedRef.current) setState((prev) => ({ ...prev, conversation }));
        })
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(interval);
  }, [conversationId]);

  // Bekleyen kuyruğu periyodik ve uygulama öne gelince dene.
  useEffect(() => {
    const interval = setInterval(() => {
      void runFlush();
    }, 15_000);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void runFlush();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [runFlush]);

  // Realtime aboneliği.
  useEffect(() => {
    const channel = supabase.channel(`chat:${conversationId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
          const id = (payload.new as { id?: string }).id;
          if (!id) return;
          void fetchMessage(id)
            .then((message) => {
              applyServerMessage(message);
              if (message.senderId !== viewerId) markReadSoon();
            })
            .catch(() => undefined);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
          const id = (payload.new as { id?: string }).id;
          if (!id) return;
          void fetchMessage(id)
            .then((message) => applyServerMessage(message))
            .catch(() => undefined);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_receipts' },
        (payload: RealtimePostgresChangesPayload<{
          message_id: string;
          user_id: string;
          delivered_at: string | null;
          read_at: string | null;
        }>) => {
          const row = (payload.new ?? payload.old) as {
            message_id?: string;
            user_id?: string;
          };
          if (!row.message_id || !row.user_id) return;
          setState((prev) => {
            if (!prev.messages.some((message) => message.id === row.message_id)) return prev;
            return {
              ...prev,
              messages: prev.messages.map((message) => {
                if (message.id !== row.message_id) return message;
                const receipts = message.receipts.filter(
                  (receipt) => receipt.userId !== row.user_id
                );
                if (payload.eventType !== 'DELETE') {
                  receipts.push({
                    userId: row.user_id as string,
                    deliveredAt: (payload.new as { delivered_at?: string | null }).delivered_at ?? null,
                    readAt: (payload.new as { read_at?: string | null }).read_at ?? null,
                  });
                }
                const next = { ...message, receipts };
                return { ...next, status: resolveStatus(next, viewerId) };
              }),
            };
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reactions' },
        (payload: RealtimePostgresChangesPayload<{
          message_id: string;
          user_id: string;
          emoji: string;
        }>) => {
          const row = payload.new as { message_id: string; user_id: string; emoji: string };
          void fetchMessage(row.message_id)
            .then((message) => applyServerMessage(message))
            .catch(() => undefined);
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'message_reactions' },
        (payload: RealtimePostgresChangesPayload<{ message_id: string }>) => {
          const row = payload.old as { message_id?: string };
          if (!row.message_id) return;
          void fetchMessage(row.message_id)
            .then((message) => applyServerMessage(message))
            .catch(() => undefined);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_translations' },
        (payload: RealtimePostgresChangesPayload<{ message_id: string; language: string; body: string }>) => {
          const row = payload.new as { message_id?: string; language?: string; body?: string };
          if (!row.message_id || !row.language || payload.eventType === 'DELETE') return;
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((message) =>
              message.id === row.message_id
                ? {
                    ...message,
                    translations: { ...message.translations, [row.language as string]: row.body as string },
                  }
                : message
            ),
          }));
        }
      )
      .on('broadcast', { event: 'typing' }, (event: { payload?: { userId?: string } }) => {
        const sender = event.payload?.userId;
        if (!sender || sender === viewerId) return;
        setState((prev) => ({ ...prev, typing: true }));
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setState((prev) => ({ ...prev, typing: false }));
        }, 4000);
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [applyServerMessage, conversationId, markReadSoon, viewerId]);

  const send = useCallback(
    async (body: string, options: SendOptions = {}) => {
      if (!viewerId) return;
      const kind = options.kind ?? 'text';
      const trimmed = body.trim();
      if (kind === 'text' && !trimmed) return;

      const clientId = newClientId();
      const item: QueuedMessage = {
        conversationId,
        clientId,
        body: kind === 'text' ? trimmed : null,
        kind,
        replyToId: options.replyToId ?? null,
        attachment: options.attachment
          ? {
              kind: options.attachment.kind,
              url: options.attachment.url,
              fileName: options.attachment.fileName ?? undefined,
              contentType: options.attachment.contentType ?? undefined,
              sizeBytes: options.attachment.sizeBytes ?? undefined,
              durationMs: options.attachment.durationMs ?? undefined,
              width: options.attachment.width ?? undefined,
              height: options.attachment.height ?? undefined,
              metadata: options.attachment.metadata ?? undefined,
            }
          : undefined,
        createdAt: new Date().toISOString(),
        attempts: 0,
      };

      const local = buildLocalMessage(item, viewerId);
      setState((prev) => ({
        ...prev,
        messages: sortNewestFirst([local, ...prev.messages]),
      }));

      await enqueueMessage(item);
      await deliver(item);
    },
    [conversationId, deliver, viewerId]
  );

  const retry = useCallback(
    async (message: ChatMessage) => {
      const queued = (await queuedForConversation(conversationId)).find(
        (item) => item.clientId === message.clientId
      );
      const item: QueuedMessage =
        queued ?? {
          conversationId,
          clientId: message.clientId,
          body: message.body,
          kind: message.kind,
          replyToId: message.replyToId,
          attachment: message.attachments[0]
            ? {
                kind: message.attachments[0].kind,
                url: message.attachments[0].url,
                fileName: message.attachments[0].fileName ?? undefined,
                contentType: message.attachments[0].contentType ?? undefined,
                sizeBytes: message.attachments[0].sizeBytes ?? undefined,
                durationMs: message.attachments[0].durationMs ?? undefined,
                width: message.attachments[0].width ?? undefined,
                height: message.attachments[0].height ?? undefined,
                metadata: message.attachments[0].metadata ?? undefined,
              }
            : undefined,
          createdAt: new Date().toISOString(),
          attempts: message.id.startsWith('local:') ? 1 : 0,
        };

      if (!queued) await enqueueMessage(item);
      await deliver(item);
    },
    [conversationId, deliver]
  );

  const loadOlder = useCallback(async () => {
    if (state.loadingMore || !state.hasMore) return;
    const serverMessages = messagesRef.current.filter((message) => !isLocalId(message.id));
    const oldest = serverMessages[serverMessages.length - 1];
    if (!oldest) return;

    setState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const page = await fetchMessages(conversationId, oldest.createdAt);
      if (!mountedRef.current) return;
      setState((prev) => ({
        ...prev,
        messages: mergeUnique(
          prev.messages,
          page.messages.map((message) => withStatus(message, viewerId))
        ),
        hasMore: page.hasMore,
        loadingMore: false,
      }));
    } catch {
      if (mountedRef.current) setState((prev) => ({ ...prev, loadingMore: false }));
    }
  }, [conversationId, state.hasMore, state.loadingMore, viewerId]);

  const edit = useCallback(
    async (messageId: string, body: string) => {
      const updated = await editMessageApi(messageId, body);
      applyServerMessage(updated);
    },
    [applyServerMessage]
  );

  const remove = useCallback(async (message: ChatMessage, forAll: boolean) => {
    await deleteMessageApi(message.id, forAll);
    setState((prev) => {
      if (!forAll) {
        return { ...prev, messages: prev.messages.filter((entry) => entry.id !== message.id) };
      }
      return {
        ...prev,
        messages: prev.messages.map((entry) =>
          entry.id === message.id
            ? {
                ...entry,
                body: null,
                deletedAt: new Date().toISOString(),
                deletedForAll: true,
                attachments: [],
                reactions: [],
              }
            : entry
        ),
      };
    });
  }, []);

  const react = useCallback(
    async (message: ChatMessage, emoji: string) => {
      if (!viewerId) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((entry) => {
          if (entry.id !== message.id) return entry;
          const active = entry.reactions.some(
            (reaction) => reaction.userId === viewerId && reaction.emoji === emoji
          );
          return {
            ...entry,
            reactions: active
              ? entry.reactions.filter(
                  (reaction) => !(reaction.userId === viewerId && reaction.emoji === emoji)
                )
              : [...entry.reactions, { userId: viewerId, emoji }],
          };
        }),
      }));
      try {
        await toggleReactionApi(message.id, emoji);
      } catch {
        // Realtime tam listeyi yeniden getireceği için yerel iyimser durum düzelir.
      }
    },
    [viewerId]
  );

  const notifyTyping = useCallback(() => {
    if (!viewerId) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2200) return;
    lastTypingSentRef.current = now;
    void channelRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: viewerId },
    });
  }, [viewerId]);

  const addTranslation = useCallback((messageId: string, language: string, body: string) => {
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((message) =>
        message.id === messageId
          ? { ...message, translations: { ...message.translations, [language]: body } }
          : message
      ),
    }));
  }, []);

  const updateFlags = useCallback(    async (flags: { pinned?: boolean; archived?: boolean; muted?: boolean }) => {
      setState((prev) => ({
        ...prev,
        conversation: prev.conversation ? { ...prev.conversation, ...flags } : prev.conversation,
      }));
      try {
        await setConversationFlags(conversationId, flags);
      } catch {
        // Liste yenilendiğinde sunucu değeri esas alınır.
      }
    },
    [conversationId]
  );

  return {
    ...state,
    viewerId,
    peer: state.conversation?.peer ?? null,
    send,
    retry,
    loadOlder,
    edit,
    remove,
    react,
    notifyTyping,
    markReadSoon,
    updateFlags,
    addTranslation,
  };
}
