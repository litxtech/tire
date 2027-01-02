import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { spacing } from '@/constants/theme';
import { GIFT_BY_ID, GIFT_IMAGES, GIFT_NAME_KEYS } from '@/features/gifts/catalog';
import { LinkedText } from '@/features/messages/components/LinkedText';
import { NEEDS_MANUAL_LIFT, useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { chatStyles } from '@/features/calls/CallChatOverlay';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import type { LiveChatMessage, LiveChatProfile } from './useLiveChat';

interface LiveChatOverlayProps {
  visible: boolean;
  viewerId: string | null;
  viewerName: string;
  viewerAvatarUrl: string | null;
  messages: LiveChatMessage[];
  /** Data Channel paketinden öğrenilen gönderici adları ve avatarları. */
  profiles: Record<string, LiveChatProfile>;
  /** Sohbet kapalıyken kısa süreli baloncuk olarak gösterilecek mesaj. */
  peekId: string | null;
  /**
   * Çevirisi süren mesaj kimlikleri. Balonda "çevriliyor" satırı ÇİZİLMEZ;
   * çeviri hazır olduğunda tek adımda ve yeşil tikle gelir (iki aşamalı
   * büyüme sohbeti oynatıyordu).
   */
  translatingIds: Set<string>;
  canSend: boolean;
  /** Yayıncı kendine hediye gönderemez; sahnede hediye düğmesi görünmez. */
  canGift: boolean;
  speechListening: boolean;
  speechBusy: boolean;
  speechTranscript: string;
  onToggleSpeech: () => void;
  onSend: (text: string) => void;
  onRetry: (id: string) => void;
  /** Sohbet kartı açıkken de hediye gönderimi erişilebilir kalır. */
  onOpenGift: () => void;
  /** Ekranda boşluğa dokununca kart kapanır. */
  onClose: () => void;
}

// Balonlar yarı saydam koyu zeminde; bağlantı rengi hem siyah hem indigo
// balon üzerinde beyaz metinden ayrışacak kadar açık olmalı.
const LINK_ON_STAGE = '#A5B4FC';
// Sohbet kartı PK pencerelerini örtmeyecek kadar alçak durur; yazarken
// klavyenin üstünde biraz daha açılır. Oranlar hediye şeridiyle paylaşılır:
// şerit açık kartın üstüne taşınırken aynı yüksekliği kullanır.
export const LIVE_CHAT_PANEL_RATIO = 0.3;
export const LIVE_CHAT_COMPOSING_RATIO = 0.42;
const PANEL_MIN = 180;
const TOP_RESERVED = 170;
const STICK_THRESHOLD = 28;
// Sohbet kapalıyken beliren yeni mesaj balonunun ekranda kalma süresi.
const PEEK_DURATION = 3600;
// Kapalıyken alt mesaj çubuğunun (güvenli alan hariç) tahmini yüksekliği.
const CLOSED_BAR_HEIGHT = 54;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Yayın içi sohbet kartı. Baloncuklar, klavye kaldırma, çeviri bloğu ve
 * composer düzeni görüntülü görüşme sohbetiyle aynı stili kullanır; tek
 * fark her balonun yazarının avatarı ve adıyla gelmesidir.
 */
export function LiveChatOverlay(props: LiveChatOverlayProps) {
  const { visible, peekId, messages, viewerId } = props;
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const { t, language } = useI18n();
  const { lift, height: keyboard } = useKeyboardLift({ nativeDriver: true });
  const [composing, setComposing] = useState(false);
  const heightAnim = useRef(new Animated.Value(0)).current;

  const peekMessage = useMemo(
    () => (peekId ? messages.find((item) => item.id === peekId) ?? null : null),
    [messages, peekId]
  );
  const peekVisible = !visible && peekMessage !== null;
  const peekOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!peekVisible) {
      peekOpacity.stopAnimation();
      peekOpacity.setValue(0);
      return;
    }
    peekOpacity.stopAnimation();
    peekOpacity.setValue(0);
    Animated.timing(peekOpacity, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
    // Kaybolma süresi useLiveChat'teki peek zamanlayıcısıyla aynı; son 300 ms'de
    // balon yumuşakça soluklaşır, ardından mesaj kimliği temizlenir.
    const fadeOut = setTimeout(() => {
      Animated.timing(peekOpacity, {
        toValue: 0,
        duration: 280,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
    }, PEEK_DURATION - 320);
    return () => clearTimeout(fadeOut);
  }, [peekId, peekOpacity, peekVisible]);

  useEffect(() => {
    if (!visible) Keyboard.dismiss();
  }, [visible]);

  const raised = NEEDS_MANUAL_LIFT ? keyboard : 0;
  const available = screen - raised - TOP_RESERVED;
  const panelHeight = Math.round(
    screen * (composing ? LIVE_CHAT_COMPOSING_RATIO : LIVE_CHAT_PANEL_RATIO)
  );
  const boundedHeight = Math.max(
    PANEL_MIN,
    Math.min(composing ? panelHeight : clamp(panelHeight, PANEL_MIN, available), available)
  );
  const bottomSafe = raised > 0 ? 0 : insets.bottom;

  useEffect(() => {
    if (!visible) return;
    Animated.timing(heightAnim, {
      toValue: boundedHeight,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [boundedHeight, heightAnim, visible]);

  // Kart kapalıyken katman yalnızca yeni mesajın geçici baloncuğunu gösterir.
  if (!visible) {
    if (!peekVisible || !peekMessage) return null;
    const own = peekMessage.senderId === viewerId;
    const profile = resolveProfile(peekMessage, props);
    const translated = own ? null : peekMessage.translations[language] ?? null;
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          chatStyles.peekWrap,
          {
            bottom: insets.bottom + spacing.md + CLOSED_BAR_HEIGHT + spacing.sm + spacing.xs,
            opacity: peekOpacity,
            transform: [{ translateY: peekOpacity.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
          },
        ]}
      >
        <View style={chatStyles.bubbleRow}>
          <Avatar uri={profile.avatarUrl} name={profile.name} userId={profile.id} size={22} />
          <View style={[chatStyles.bubble, own ? chatStyles.bubbleOwn : chatStyles.bubblePeer]}>
            <AppText variant="small" color={own ? '#DDE2FF' : '#93C5FD'} style={chatStyles.chatMeta}>
              {own ? t('messages.you') : profile.name}
            </AppText>
            <LinkedText
              body={peekMessage.body}
              variant="body"
              color="#FFFFFF"
              linkColor={LINK_ON_STAGE}
              style={chatStyles.chatText}
            />
            {translated ? (
              <View style={chatStyles.translationBox}>
                <AppText variant="small" color="rgba(255,255,255,0.9)" style={chatStyles.chatMeta}>
                  {t('calls.chatTranslated')}
                </AppText>
                <AppText variant="body" color="#FFFFFF" style={chatStyles.chatText}>
                  {translated}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
      </Animated.View>
    );
  }

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* Boşluğa dokunmak kartı kapatır; baloncuğun kendisi dokunuşu yutar. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('live.chatClose')}
        onPress={onCloseDismiss(props.onClose)}
        style={{ flex: 1 }}
      />
      {/* Klavye kaldırması native transform, panel yüksekliği JS sürücüyle
          AYRI görünümlerde yürür (görüntülü görüşme sohbetiyle aynı desen):
          ikisi aynı Animated.View'de karışınca "moved to native" hatası ya da
          native düğümün JS güncellemesini gölgelemesi oluşabiliyordu. */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          chatStyles.overlay,
          {
            bottom: 0,
            transform: [
              { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) },
            ],
          },
        ]}
      >
        <Animated.View pointerEvents="box-none" style={{ height: heightAnim }}>
          <View style={styles.card}>
            <ChatBody {...props} bottomSafe={bottomSafe} onComposingChange={setComposing} />
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function onCloseDismiss(onClose: () => void) {
  return () => {
    Keyboard.dismiss();
    onClose();
  };
}

function resolveProfile(
  message: LiveChatMessage,
  props: LiveChatOverlayProps
): LiveChatProfile & { id: string } {
  if (message.senderId === props.viewerId) {
    return { id: props.viewerId ?? '', name: props.viewerName, avatarUrl: props.viewerAvatarUrl };
  }
  const known = props.profiles[message.senderId];
  if (known) return { id: message.senderId, ...known };
  const giftName = message.gift?.senderDisplayName;
  return { id: message.senderId, name: giftName || 'SIGO', avatarUrl: null };
}

function ChatBody({
  viewerId,
  messages,
  profiles,
  canSend,
  canGift,
  speechListening,
  speechBusy,
  speechTranscript,
  onToggleSpeech,
  onSend,
  onRetry,
  onOpenGift,
  viewerName,
  viewerAvatarUrl,
  bottomSafe,
  onComposingChange,
}: LiveChatOverlayProps & { bottomSafe: number; onComposingChange: (v: boolean) => void }) {
  const { t, language, locale } = useI18n();
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);

  // Input'a dokunulduğunda ya da yazı yazıldığında panel yükselir; odak ve
  // taslak boşalınca normal yüksekliğe döner.
  useEffect(() => {
    onComposingChange(focused || draft.trim().length > 0 || speechListening);
  }, [draft, focused, onComposingChange, speechListening]);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Yalnızca kullanıcı parmağıyla kaydırınca güncellenir; programatik otomatik
  // kaydırma bu bayrağı yanlışlıkla kapatıp yeni balonu ekran dışında bırakmasın.
  const pinnedRef = useRef(true);
  const draggingRef = useRef(false);
  const filledRef = useRef(false);

  const isNearBottom = useCallback(
    (event: {
      nativeEvent: {
        contentOffset: { y: number };
        contentSize: { height: number };
        layoutMeasurement: { height: number };
      };
    }) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      return contentOffset.y + layoutMeasurement.height >= contentSize.height - STICK_THRESHOLD;
    },
    []
  );

  const handleSend = useCallback(() => {
    if (speechListening) return;
    const text = draft.trim();
    if (!text || !canSend) return;
    setDraft('');
    // Klavye açık kalır; panel zıplamadan gönderilen balon görünür kalır.
    pinnedRef.current = true;
    onSend(text);
  }, [canSend, draft, onSend, speechListening]);

  const handleMicPress = useCallback(() => {
    if (speechBusy) return;
    if (!speechListening) {
      setDraft('');
      Keyboard.dismiss();
    }
    onToggleSpeech();
  }, [onToggleSpeech, speechBusy, speechListening]);

  const displayed = useMemo(() => messages.slice(0, 40).reverse(), [messages]);
  const self = useMemo(
    () => ({ id: viewerId ?? '', name: viewerName, avatarUrl: viewerAvatarUrl }),
    [viewerAvatarUrl, viewerId, viewerName]
  );

  return (
    <View style={chatStyles.body}>
      <View style={chatStyles.listWrap}>
        {displayed.length === 0 ? (
          <View style={chatStyles.emptyBox}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color="rgba(255,255,255,0.7)" />
            <AppText
              variant="small"
              color="rgba(255,255,255,0.82)"
              style={[chatStyles.chatMeta, { textAlign: 'center' }]}
            >
              {t('live.chatEmpty')}
            </AppText>
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            onScroll={(event) => {
              // Programatik kaydırma sırasında gelen olaylar dibe yapışma
              // durumunu bozmasın; yalnızca kullanıcı kaydırırken güncelle.
              if (!draggingRef.current) return;
              pinnedRef.current = isNearBottom(event);
            }}
            onScrollBeginDrag={() => {
              draggingRef.current = true;
            }}
            onScrollEndDrag={(event) => {
              draggingRef.current = false;
              pinnedRef.current = isNearBottom(event);
            }}
            onMomentumScrollEnd={(event) => {
              draggingRef.current = false;
              pinnedRef.current = isNearBottom(event);
            }}
            onContentSizeChange={(_width, contentHeight) => {
              const firstFill = !filledRef.current && contentHeight > 0;
              filledRef.current = true;
              if (firstFill || pinnedRef.current) {
                scrollRef.current?.scrollToEnd({ animated: !firstFill });
              }
            }}
            // Panel yüksekliği (klavye, büyüyen çok satırlı input, çeviri bloğu)
            // değişince liste yeniden ölçülür; yeni balon composer altında kalmasın.
            onLayout={() => {
              if (pinnedRef.current) {
                scrollRef.current?.scrollToEnd({ animated: false });
              }
            }}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[chatStyles.listContent, styles.listContent]}
            showsVerticalScrollIndicator={false}
          >
            {displayed.map((message) => {
              const own = message.senderId === viewerId;
              const profile = own ? self : (profiles[message.senderId] ?? fallbackProfile(message));
              const translated = own ? null : message.translations[language] ?? null;
              const gift = message.gift;
              const giftDefinition = gift ? GIFT_BY_ID[gift.giftId] : null;
              const giftImage = giftDefinition ? GIFT_IMAGES[giftDefinition.id] : null;
              return (
                <View key={message.id} style={[chatStyles.bubbleRow, styles.bubbleRow]}>
                  <Avatar
                    uri={profile.avatarUrl}
                    name={profile.name}
                    userId={message.senderId}
                    size={20}
                  />
                  <View
                    style={[
                      chatStyles.bubble,
                      styles.bubble,
                      gift ? chatStyles.bubbleGift : own ? chatStyles.bubbleOwn : chatStyles.bubblePeer,
                    ]}
                  >
                    {/* Sohbet kartı yarı saydamdır; baloncuğun üstündeki ad
                        satırı yazanı ayırır (TikTok canlı sohbeti gibi). */}
                    <AppText
                      variant="small"
                      color={own ? '#DDE2FF' : '#93C5FD'}
                      numberOfLines={1}
                      style={chatStyles.chatMeta}
                    >
                      {own ? t('messages.you') : profile.name}
                    </AppText>
                    {gift ? (
                      <View style={[chatStyles.giftRow, styles.giftRow]}>
                        {giftImage ? (
                          <Image
                            source={giftImage}
                            style={styles.giftImage}
                            contentFit="contain"
                            accessibilityLabel={
                              giftDefinition
                                ? t(GIFT_NAME_KEYS[giftDefinition.id])
                                : t('messages.previewGift')
                            }
                          />
                        ) : (
                          <Ionicons name="gift" size={26} color="#FFC94A" />
                        )}
                        <View style={{ flexShrink: 1, gap: 2 }}>
                          <AppText
                            variant="body"
                            color="#FFFFFF"
                            numberOfLines={1}
                            style={[chatStyles.chatText, { fontWeight: '700' }]}
                          >
                            {giftDefinition
                              ? t(GIFT_NAME_KEYS[giftDefinition.id])
                              : t('messages.previewGift')}
                          </AppText>
                          <View style={chatStyles.giftMeta}>
                            <View style={chatStyles.giftCoinDot} />
                            <AppText variant="small" color="#F6E3B4">
                              {formatNumberValue(gift.totalCoins, locale)}
                            </AppText>
                            {gift.quantity > 1 ? (
                              <AppText variant="small" color="rgba(255,255,255,0.7)">
                                ×{gift.quantity}
                              </AppText>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    ) : message.body ? (
                      <LinkedText
                        body={message.body}
                        variant="body"
                        color="#FFFFFF"
                        linkColor={LINK_ON_STAGE}
                        style={chatStyles.chatText}
                      />
                    ) : null}
                    {translated ? (
                      <View style={chatStyles.translationBox}>
                        <View
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                          accessibilityLabel={t('messages.translation')}
                        >
                          <Ionicons name="checkmark-circle" size={11} color="#4ADE80" />
                          <AppText
                            variant="small"
                            color="rgba(255,255,255,0.9)"
                            style={chatStyles.chatMeta}
                          >
                            {t('calls.chatTranslated')}
                          </AppText>
                        </View>
                        <AppText variant="body" color="#FFFFFF" style={chatStyles.chatText}>
                          {translated}
                        </AppText>
                      </View>
                    ) : null}
                    {message.failed && own ? (
                      <Pressable onPress={() => onRetry(message.id)}>
                        <AppText variant="small" color="#FCA5A5" style={chatStyles.chatMeta}>
                          {t('messages.retry')}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View
        style={[
          chatStyles.composer,
          styles.composer,
          { paddingBottom: bottomSafe + spacing.xs },
        ]}
      >
        <TextInput
          value={speechListening ? speechTranscript : draft}
          onChangeText={setDraft}
          editable={!speechListening}
          placeholder={
            speechListening ? t('calls.voiceListening') : t('messages.messagePlaceholder')
          }
          placeholderTextColor="rgba(255,255,255,0.62)"
          multiline
          style={[chatStyles.composerInput, styles.composerInput]}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          blurOnSubmit={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={speechListening ? t('calls.voiceStop') : t('calls.voiceInput')}
          accessibilityState={{ selected: speechListening, busy: speechBusy, disabled: !canSend }}
          onPress={handleMicPress}
          disabled={!canSend || speechBusy}
          style={({ pressed }) => [
            chatStyles.composerMic,
            speechListening ? chatStyles.composerMicActive : null,
            !canSend ? { opacity: 0.4 } : null,
            pressed ? { opacity: 0.78 } : null,
          ]}
        >
          {speechBusy ? (
            <PulseDot size={11} color="#FFFFFF" />
          ) : (
            <Ionicons name={speechListening ? 'mic' : 'mic-outline'} size={18} color="#FFFFFF" />
          )}
        </Pressable>
        {canGift ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('gifts.open')}
            onPress={onOpenGift}
            style={({ pressed }) => [chatStyles.composerGift, pressed ? { opacity: 0.8 } : null]}
          >
            <LinearGradient
              colors={['#FF3DC8', '#A855F7']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="gift" size={17} color="#FFFFFF" />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('messages.send')}
          onPress={handleSend}
          disabled={speechListening || !draft.trim() || !canSend}
          style={({ pressed }) => [
            chatStyles.sendButton,
            speechListening || !draft.trim() || !canSend ? { opacity: 0.4 } : null,
            pressed ? { opacity: 0.78 } : null,
          ]}
        >
          <Ionicons name="send" size={16} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

function fallbackProfile(message: LiveChatMessage): LiveChatProfile & { id: string } {
  return {
    id: message.senderId,
    name: message.gift?.senderDisplayName || 'SIGO',
    avatarUrl: null,
  };
}

// Canlı sohbet kartı görüşmeden daha derli topludur: kendi yuvarlatılmış
// cam yüzeyi vardır, PK pencerelerini kapatmaz; satır aralıkları sıkıdır.
const styles = StyleSheet.create({
  // Baloncuklar videonun üzerinde doğrudan durur; arkalarındaki yarı saydam
  // kart kaldırıldı, böylece balonlar daha temiz görünür.
  card: {
    flex: 1,
    marginHorizontal: spacing.sm,
  },
  listContent: {
    gap: 6,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  bubbleRow: {
    gap: 5,
  },
  bubble: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  giftRow: {
    gap: 6,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  giftImage: {
    width: 32,
    height: 32,
  },
  composer: {
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.xs + 2,
    paddingTop: 2,
  },
  composerInput: {
    minHeight: 34,
    maxHeight: 88,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    fontSize: 14,
  },
});
