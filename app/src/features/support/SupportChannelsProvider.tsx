import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';
import {
  DEFAULT_SUPPORT_WHATSAPP_NUMBER,
  formatWhatsAppDisplay,
  setSupportWhatsAppNumberSync,
  whatsAppNumberFromUrl,
} from './whatsapp';

/**
 * Destek kanalı bağlantıları (Telegram grubu, WhatsApp destek hattı)
 * sunucudaki `support_channels` tablosundan okunur; yönetici panelinden
 * değiştirilince realtime ile anında, ağ yoksa son önbellekten kullanılır.
 * WhatsApp satırı `https://wa.me/<numara>` biçiminde tutulur.
 */
export const DEFAULT_TELEGRAM_URL = 'https://t.me/+xYwxJbFptYxkNzc0';
export const DEFAULT_WHATSAPP_URL = `https://wa.me/${DEFAULT_SUPPORT_WHATSAPP_NUMBER}`;

const DEFAULT_CHANNELS: Record<string, string> = {
  telegram: DEFAULT_TELEGRAM_URL,
  whatsapp: DEFAULT_WHATSAPP_URL,
};
const STORAGE_KEY = 'sigo.support-channels.v1';

interface SupportChannelsContextValue {
  channels: Readonly<Record<string, string>>;
  telegramUrl: string;
  /** WhatsApp destek numarası: wa.me biçimi (rakamlar, ülke kodu dahil). */
  whatsappNumber: string;
  /** WhatsApp destek numarası: ekranda gösterilecek okunabilir biçim. */
  whatsappDisplay: string;
  refresh: () => Promise<void>;
}

const SupportChannelsContext = createContext<SupportChannelsContextValue>({
  channels: DEFAULT_CHANNELS,
  telegramUrl: DEFAULT_TELEGRAM_URL,
  whatsappNumber: DEFAULT_SUPPORT_WHATSAPP_NUMBER,
  whatsappDisplay: formatWhatsAppDisplay(DEFAULT_SUPPORT_WHATSAPP_NUMBER),
  refresh: async () => undefined,
});

function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/\S+$/i.test(value.trim());
}

function withDefaults(record: Record<string, unknown> | null | undefined): Record<string, string> {
  const next: Record<string, string> = { ...DEFAULT_CHANNELS };
  if (record) {
    for (const [key, value] of Object.entries(record)) {
      if (isHttpsUrl(value)) next[key] = value.trim();
    }
  }
  // WhatsApp satırı yalnızca geçerli bir wa.me numarası taşıyorsa kabul edilir.
  if (!whatsAppNumberFromUrl(next.whatsapp)) next.whatsapp = DEFAULT_WHATSAPP_URL;
  return next;
}

function parseCache(raw: string | null): Record<string, string> {
  if (!raw) return { ...DEFAULT_CHANNELS };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return withDefaults(parsed as Record<string, unknown>);
    }
  } catch {
    // bozuk önbellek yok sayılır
  }
  return { ...DEFAULT_CHANNELS };
}

export function SupportChannelsProvider({ children }: PropsWithChildren) {
  const [channels, setChannels] = useState<Record<string, string>>(DEFAULT_CHANNELS);
  const channelsRef = useRef<Record<string, string>>(channels);
  const mountedRef = useRef(true);

  const apply = useCallback((next: Record<string, string>) => {
    channelsRef.current = next;
    setChannels(next);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('support_channels').select('channel, url');
      if (error || !mountedRef.current) return;
      const fresh: Record<string, string> = {};
      for (const row of (data ?? []) as { channel: string; url: string }[]) {
        if (typeof row.channel === 'string' && isHttpsUrl(row.url)) {
          fresh[row.channel] = row.url.trim();
        }
      }
      apply(withDefaults(fresh));
    } catch {
      // ağ yoksa önbellekteki bağlantı kullanılmaya devam eder
    }
  }, [apply]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    void AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (cancelled) return;
      const cached = parseCache(raw);
      channelsRef.current = cached;
      setChannels(cached);
    });
    // Ağ isteği ve realtime kanalı açılışın ilk anındaki diğer isteklerle
    // yarışmasın; destek bağlantıları ekranına uzak bir gecikmenin etkisi yok
    // (önbellek zaten yukarıda anında okunur).
    const networkDelayMs = 900;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const startNetwork = () => {
      if (cancelled) return;
      void refresh();
      // Realtime: benzersiz konu adı (paylaşılan kanal yeniden kullanımı hatasını önler).
      const topic = `support-channels-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      try {
        channel = supabase
          .channel(topic)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'support_channels' },
            (payload) => {
              const record = (payload.new ?? payload.old) as
                | { channel?: string; url?: string }
                | null;
              const key = record?.channel;
              if (!key) return;
              const next = { ...channelsRef.current };
              if (payload.eventType === 'DELETE') {
                if (DEFAULT_CHANNELS[key]) next[key] = DEFAULT_CHANNELS[key];
                else delete next[key];
              } else if (isHttpsUrl(record?.url)) {
                next[key] = record.url.trim();
              }
              if (key === 'whatsapp' && !whatsAppNumberFromUrl(next.whatsapp)) {
                next.whatsapp = DEFAULT_WHATSAPP_URL;
              }
              apply(next);
            }
          )
          .subscribe();
      } catch {
        channel = null;
      }
    };
    const networkTimer = setTimeout(startNetwork, networkDelayMs);

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      cancelled = true;
      clearTimeout(networkTimer);
      mountedRef.current = false;
      appStateSub.remove();
      if (channel) {
        void supabase.removeChannel(channel).catch(() => undefined);
      }
    };
  }, [refresh, apply]);

  const whatsappNumber =
    whatsAppNumberFromUrl(channels.whatsapp) ?? DEFAULT_SUPPORT_WHATSAPP_NUMBER;
  const whatsappDisplay = formatWhatsAppDisplay(whatsappNumber);

  // Provider dışı yardımcılar (openWhatsAppSupport) senkron aynadan okur.
  useEffect(() => {
    setSupportWhatsAppNumberSync(whatsappNumber);
  }, [whatsappNumber]);

  const value = useMemo<SupportChannelsContextValue>(
    () => ({
      channels,
      telegramUrl: channels.telegram ?? DEFAULT_TELEGRAM_URL,
      whatsappNumber,
      whatsappDisplay,
      refresh,
    }),
    [channels, whatsappNumber, whatsappDisplay, refresh]
  );

  return (
    <SupportChannelsContext.Provider value={value}>{children}</SupportChannelsContext.Provider>
  );
}

export function useSupportChannels(): SupportChannelsContextValue {
  return useContext(SupportChannelsContext);
}
