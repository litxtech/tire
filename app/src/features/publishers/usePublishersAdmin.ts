import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { AdminMe } from '@/features/admin/api';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import { adminPublishersGroupMembers } from './api';
import type { PublisherGroupMember } from './types';

/** Tam yoklamalar arası üst sınır; Realtime olayları bunu genelde beklemez. */
const REFRESH_MS = 12000;
/** Aynı anda gelen çok sayıda Realtime olayını tek isteğe indirger. */
const REALTIME_DEBOUNCE_MS = 450;

/** Pasifken dönen sabit boş harita; her render'da yeni nesne üretilmez. */
const EMPTY_MEMBERS: Record<string, PublisherGroupMember> = {};

export interface PublishersAdminState {
  /** Yönetici bu odada canlı özeti görebiliyor mu? */
  active: boolean;
  loading: boolean;
  error: string | null;
  total: number;
  members: Record<string, PublisherGroupMember>;
  refresh: () => void;
}

/**
 * Sigo Yayıncılar odasında yönetici için grup üyelerinin canlı özetini yükler.
 *
 * Normal kullanıcıda veya başka odalarda hiç istek atmaz (`active` false).
 * Açıkken Supabase Realtime ile `calls`, `earnings_wallets` ve odanın
 * `conversation_participants` satırları dinlenir; ilgili bir değişiklik
 * geldiğinde 450 ms içinde sessizce tazelenir (toplam kazanç, günlük ciro,
 * çevrimiçi durum ve süren çağrı anlık güncellenir). RLS olayları süzerse
 * yedek olarak 12 saniyede bir yoklama yapılır; uygulama arka plandaysa istek
 * atılmaz. Yeni mesaj geldiğinde oda ekranı `refresh` çağırabilir.
 */
export function usePublishersAdmin(
  conversationId: string,
  adminMe: AdminMe | null,
  enabled: boolean
): PublishersAdminState {
  const canView = Boolean(
    adminMe &&
      (adminMe.role === 'super_admin' ||
        adminMe.permissions.includes('publishers.view') ||
        adminMe.permissions.includes('chats.view'))
  );
  const active = enabled && canView && Boolean(conversationId);

  const [members, setMembers] = useState<Record<string, PublisherGroupMember>>({});
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** Özeti yüklenmiş oda kimliği; bu odadan farklıysa ilk yükleme sürüyor. */
  const [loadedConversationId, setLoadedConversationId] = useState<string | null>(null);
  const inflight = useRef(false);
  const pendingReload = useRef(false);
  const mounted = useRef(true);
  const loadRef = useRef<(silent: boolean) => void>(() => undefined);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, []);

  const load = useCallback(
    async (silent: boolean) => {
      if (!active || !conversationId) return;
      if (inflight.current) {
        // Uçuştaki istek eski veriyi getirecek; bittiğinde bir kez daha çek.
        pendingReload.current = true;
        return;
      }
      inflight.current = true;
      try {
        const result = await adminPublishersGroupMembers(conversationId);
        if (!mounted.current) return;
        const map: Record<string, PublisherGroupMember> = {};
        for (const member of result.members ?? []) map[member.user_id] = member;
        setMembers(map);
        setTotal(result.total ?? 0);
        setError(null);
        if (!silent) setLoadedConversationId(conversationId);
      } catch (caught) {
        if (!mounted.current) return;
        setError(caught instanceof Error ? caught.message : 'Özet yüklenemedi.');
        if (!silent) setLoadedConversationId(conversationId);
      } finally {
        inflight.current = false;
        if (pendingReload.current && mounted.current) {
          pendingReload.current = false;
          setTimeout(() => {
            if (mounted.current) loadRef.current(true);
          }, 0);
        }
      }
    },
    [active, conversationId]
  );

  useEffect(() => {
    loadRef.current = (silent: boolean) => {
      void load(silent);
    };
  }, [load]);

  const scheduleRefresh = useCallback(() => {
    if (AppState.currentState !== 'active') return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      if (AppState.currentState === 'active') void load(true);
    }, REALTIME_DEBOUNCE_MS);
  }, [load]);

  useEffect(() => {
    if (!active || !conversationId) return undefined;
    // İlk yükleme bir sonraki mikro görevde başlar; effect gövdesinden doğrudan
    // çağırmak React'in eşzamanlı setState uyarısını tetikliyordu.
    void Promise.resolve().then(() => {
      if (mounted.current) void load(false);
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void load(true);
    }, REFRESH_MS);

    // Canlı kazanç / çağrı / katılımcı değişiklikleri. Her tablo için ayrı
    // benzersiz konu kullanılır (realtime-js konu yeniden kullanımı çöker).
    let channel = supabase.channel(realtimeTopic(`publishers-live:${conversationId}`));
    channel = channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calls' },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'earnings_wallets' },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversation_participants',
          filter: `conversation_id=eq.${conversationId}`,
        },
        scheduleRefresh
      )
      .subscribe();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load(true);
    });
    return () => {
      clearInterval(timer);
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      subscription.remove();
      void supabase.removeChannel(channel);
    };
  }, [active, conversationId, load, scheduleRefresh]);

  const refresh = useCallback(() => {
    if (AppState.currentState !== 'active') return;
    void load(true);
  }, [load]);

  const loading = active && loadedConversationId !== conversationId;

  const value = useMemo<PublishersAdminState>(
    () => ({
      active,
      loading,
      error: active ? error : null,
      total: active ? total : 0,
      members: active ? members : EMPTY_MEMBERS,
      refresh,
    }),
    [active, loading, error, total, members, refresh]
  );
  return value;
}
