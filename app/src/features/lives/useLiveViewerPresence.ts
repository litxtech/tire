import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { listLiveViewers } from './api';
import type { LiveViewer } from './types';

/**
 * Yayıncıda yeni izleyici yoklaması. `live_viewers` tablosu istemciye kapalı
 * olduğundan ve Realtime yayınına eklenmediğinden yeni gelen izleyici ancak
 * `list_live_viewers` yoklamasıyla görülür. Yalnızca yayıncıda ve uygulama
 * önde açıkken çalışır; ilk yoklama taban çizgisidir, önceden izleyenler
 * "yeni" sayılmaz.
 */
const VIEWERS_POLL_MS = 8_000;
const JOIN_ALERT_MS = 4_800;
const EMPTY_IDS: ReadonlySet<string> = new Set();

export interface LiveViewerJoinAlert {
  /** Aynı izleyici art arda gelirse animasyon yeniden başlasın diye tekil anahtar. */
  key: string;
  viewer: LiveViewer;
  /** Aynı yoklamada gelen diğer yeni izleyiciler. */
  extraCount: number;
}

interface UseLiveViewerPresenceOptions {
  liveId: string | null;
  /** Yalnızca yayıncıda çalışır; izleyicide yoklama yapılmaz. */
  enabled: boolean;
}

export interface UseLiveViewerPresenceResult {
  /** Son başarılı yoklamanın listesi; ilk yoklamadan önce null. */
  viewers: LiveViewer[] | null;
  /** Liste değiştikçe artar; açık olan izleyici sayfası bunu izleyip tazelenir. */
  revision: number;
  alert: LiveViewerJoinAlert | null;
  /** Yayıncı yayına başladıktan sonra katılanlar; listede "Yeni" rozeti alır. */
  freshIds: ReadonlySet<string>;
  /** Liste açılmadıkça izleyici düğmesindeki uyarı noktasını yakar. */
  unseenCount: number;
  markSeen: () => void;
  dismissAlert: () => void;
}

export function useLiveViewerPresence({
  liveId,
  enabled,
}: UseLiveViewerPresenceOptions): UseLiveViewerPresenceResult {
  const [viewers, setViewers] = useState<LiveViewer[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [alert, setAlert] = useState<LiveViewerJoinAlert | null>(null);
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(EMPTY_IDS);
  const [unseenCount, setUnseenCount] = useState(0);

  /** Yayın boyunca görülen tüm izleyiciler; kısa kopuşta aynı kişi tekrar uyarmaz. */
  const knownRef = useRef<Set<string> | null>(null);
  const signatureRef = useRef('');

  useEffect(() => {
    knownRef.current = null;
    signatureRef.current = '';
    if (!liveId || !enabled) return undefined;

    let alive = true;
    let inFlight = false;

    const poll = async () => {
      if (!alive || inFlight || AppState.currentState !== 'active') return;
      inFlight = true;
      try {
        const rows = await listLiveViewers(liveId);
        if (!alive) return;
        // Liste değişmediyse durum yazılmaz: 8 saniyede bir aynı listeyi yeni
        // diziyle yazmak yayıncının tüm sahnesini boşuna yeniden çiziyordu.
        const signature = rows.map((row) => row.userId).join(',');
        if (knownRef.current === null || signature !== signatureRef.current) {
          signatureRef.current = signature;
          setViewers(rows);
          setRevision((value) => value + 1);
        }
        const known = knownRef.current;
        if (known === null) {
          // İlk yoklama taban çizgisi: o an izleyenlerin hepsi "eski" sayılır.
          knownRef.current = new Set(rows.map((row) => row.userId));
          return;
        }
        const joined = rows.filter((row) => !known.has(row.userId));
        if (joined.length === 0) return;
        joined.forEach((row) => known.add(row.userId));
        setFreshIds((prev) => {
          const next = new Set(prev);
          joined.forEach((row) => next.add(row.userId));
          return next;
        });
        setUnseenCount((value) => value + joined.length);
        const first = joined[0];
        setAlert({
          key: `${Date.now()}:${first.userId}`,
          viewer: first,
          extraCount: joined.length - 1,
        });
      } catch {
        // Yoklama en iyi çabadır; bir sonraki tur ya da öne dönüş devralır.
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void poll();
    }, VIEWERS_POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void poll();
    });
    return () => {
      alive = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [enabled, liveId]);

  useEffect(() => {
    if (!alert) return undefined;
    const key = alert.key;
    const timer = setTimeout(() => {
      setAlert((prev) => (prev?.key === key ? null : prev));
    }, JOIN_ALERT_MS);
    return () => clearTimeout(timer);
  }, [alert]);

  const markSeen = useCallback(() => {
    setUnseenCount(0);
    setAlert(null);
  }, []);

  const dismissAlert = useCallback(() => {
    setAlert(null);
  }, []);

  return {
    viewers,
    revision,
    alert,
    freshIds,
    unseenCount,
    markSeen,
    dismissAlert,
  };
}
