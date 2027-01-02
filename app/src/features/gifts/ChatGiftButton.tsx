import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable } from 'react-native';
import { colors, radius } from '@/constants/theme';
import { fetchCoinWallet } from '@/features/coins/api';
import type { CoinWallet } from '@/features/coins/types';
import type { ChatMessage } from '@/features/messages/types';
import { useI18n } from '@/i18n';
import { GiftOverlay } from './GiftOverlay';
import { GiftSheet } from './GiftSheet';
import { sendChatGiftWithRetry } from './api';
import type { ProfileGiftEvent } from './types';

interface ChatGiftButtonProps {
  conversationId: string;
  selfId: string | null;
  /** Sunucunun yazdığı hediye balonunu sohbet akışına ekler. */
  onMessage?: (message: ChatMessage) => void;
}

/**
 * Sohbet yazma satırındaki hediye düğmesi. Dokunuş yerel bir açılış olduğu
 * için coin cüzdanı ağ cevabı beklenmeden (eski değerle) gösterilir ve
 * paralelde tazelenir. Balon, RPC'nin döndürduğu gerçek mesajla eklenir;
 * yerel tahmin yapılmaz, böylece tekrar denemede çift balon oluşmaz.
 */
export function ChatGiftButton({ conversationId, selfId, onMessage }: ChatGiftButtonProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [overlay, setOverlay] = useState<ProfileGiftEvent | null>(null);
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  // Başka sohbete geçildiğinde açık sayfa ve katman taşınmaz.
  const [seenConversation, setSeenConversation] = useState(conversationId);
  if (seenConversation !== conversationId) {
    setSeenConversation(conversationId);
    setOpen(false);
    setOverlay(null);
  }

  const refreshWallet = useCallback(() => {
    void fetchCoinWallet()
      .then(setWallet)
      .catch(() => undefined);
  }, []);

  // Hediye paneli ilk açılışta da bakiyeyi hazır göstersin diye cüzdan önceden
  // çekilir; panel açılırken yine tazelenir.
  useEffect(() => {
    refreshWallet();
  }, [conversationId, refreshWallet]);

  const openSheet = useCallback(() => {
    setOpen(true);
    refreshWallet();
  }, [refreshWallet]);

  const closeSheet = useCallback(() => setOpen(false), []);

  const handleSend = useCallback(
    async (giftId: string, quantity: number) => {
      const result = await sendChatGiftWithRetry(conversationId, giftId, quantity);
      if (result.message) onMessageRef.current?.(result.message);
      setOverlay(result.event);
      refreshWallet();
    },
    [conversationId, refreshWallet]
  );

  const openCoinShop = useCallback(() => {
    setOpen(false);
    router.push({ pathname: '/wallet', params: { tab: 'packages' } });
  }, [router]);

  const clearOverlay = useCallback(() => setOverlay(null), []);

  if (!selfId) return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('gifts.open')}
        onPress={openSheet}
        hitSlop={6}
        style={{
          width: 38,
          height: 38,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surface,
        }}
      >
        <Ionicons name="gift-outline" size={19} color={colors.coin} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeSheet}
      >
        <GiftSheet
          visible={open}
          wallet={wallet}
          onClose={closeSheet}
          onSend={handleSend}
          onOpenCoinShop={openCoinShop}
          subtitleKey={null}
        />
      </Modal>

      {overlay ? (
        <Modal visible transparent animationType="none" statusBarTranslucent>
          <GiftOverlay key={overlay.eventId} event={overlay} selfId={selfId} onDone={clearOverlay} />
        </Modal>
      ) : null}
    </>
  );
}
