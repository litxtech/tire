import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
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
import { radius, spacing } from '@/constants/theme';
import { displayName } from '@/features/profile/utils';
import type { PublicProfile } from '@/features/profile/types';
import { GIFT_BY_ID, GIFT_IMAGES, GIFT_NAME_KEYS } from '@/features/gifts/catalog';
import type { CallChatMessage } from './useCallChat';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { flagEmoji } from '@/features/countries/helpers';

interface CallChatOverlayProps {
  peer: PublicProfile | null;
  visible: boolean;
  onClose: () => void;
  /** Sohbet kapalıyken akan mesajlara dokununca tam sohbeti açar. */
  onOpen: () => void;
  /** Yerel kullanıcının kimliği; kendi mesajlarını ayırt etmek için. */
  viewerId: string | null;
  messages: CallChatMessage[];
  /** Karşı tarafın uygulama dili; kendi mesajlarımız ona çevrilir. */
  peerLanguage: string | null;
  translatingIds: Set<string>;
  onSend: (text: string) => void;
  onRetry: (id: string) => void;
  /** Sohbet kartı açıkken de hediye gönderimi erişilebilir kalır. */
  onOpenGift: () => void;
  canSend: boolean;
}

const PANEL_RATIO = 0.34;
// Mesaj yazarken panel ekranın yarısına kadar yükselir (TikTok canlı sohbeti).
const COMPOSING_RATIO = 0.5;
const PANEL_MIN = 208;
const PANEL_MAX = 336;
// Üst kontrol şeridi + SELF önizlemesi için ayrılan bölge.
const TOP_RESERVED = 112;
const STICK_THRESHOLD = 28;
// Sohbet kapalıyken alttaki input çubuğunun üstünde akan son mesajlar.
const PEEK_LINES = 4;
const PEEK_BOTTOM = 84;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Android 15 (API 35) ile pencere zorunlu edge-to-edge oldu: windowSoftInputMode
 * adjustResize uygulanmıyor, klavye içeriğin üstüne biniyor. Cihazda doğrulandı —
 * klavye açıkken bile pencere çerçevesi [0,0][1080,2400] kalıyor. Daha eski
 * Android sürümlerinde pencere hâlâ küçüldüğü için elle kaldırma uygulanmamalı,
 * aksi halde panel klavyenin üstüne boşlukla çıkar.
 */
const NEEDS_MANUAL_LIFT =
  Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 35);

function useKeyboardLift() {
  const [lift] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (!NEEDS_MANUAL_LIFT) return undefined;
    // Android yalnızca Did* olaylarını yayınlar; iOS'ta will* klavyeyle senkron gider.
    const shown = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (event) => {
      setHeight(event.endCoordinates.height);
      Animated.timing(lift, {
        toValue: event.endCoordinates.height,
        duration: Math.max(event.duration ?? 0, 180),
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start();
    });
    const hidden = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', (event) => {
      setHeight(0);
      Animated.timing(lift, {
        toValue: 0,
        duration: Math.max(event.duration ?? 0, 160),
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start();
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [lift]);

  return { lift, height };
}

export function CallChatOverlay({
  peer,
  visible,
  onClose,
  onOpen,
  viewerId,
  messages,
  peerLanguage,
  translatingIds,
  onSend,
  onRetry,
  onOpenGift,
  canSend,
}: CallChatOverlayProps) {
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const { lift, height: keyboard } = useKeyboardLift();
  const { t, language } = useI18n();
  const [composing, setComposing] = useState(false);
  const heightAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) Keyboard.dismiss();
  }, [visible]);

  const raised = NEEDS_MANUAL_LIFT ? keyboard : 0;
  const available = screen - raised - TOP_RESERVED;
  const ratio = composing ? COMPOSING_RATIO : PANEL_RATIO;
  const panelHeight = Math.round(screen * ratio);
  const boundedHeight = Math.max(
    168,
    Math.min(composing ? panelHeight : clamp(panelHeight, PANEL_MIN, PANEL_MAX), available)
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

  // Sohbet paneli kapalıyken mesajlar gizlenmez: son birkaç mesaj videonun
  // üzerinde, input çubuğunun hemen üstünde akar (TikTok canlı sohbeti).
  if (!visible) {
    if (messages.length === 0) return null;
    const recent = messages.slice(0, PEEK_LINES).reverse();
    return (
      <Animated.View
        pointerEvents="box-none"
        style={[styles.peekWrap, { bottom: insets.bottom + PEEK_BOTTOM }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('calls.chatToggle')}
          onPress={onOpen}
          style={styles.peek}
        >
          {recent.map((message) => {
            const own = message.senderId === viewerId;
            const gift = message.gift;
            const giftDefinition = gift ? GIFT_BY_ID[gift.giftId] : null;
            const translated = !own ? message.translations[language] : null;
            const text = gift
              ? giftDefinition
                ? t(GIFT_NAME_KEYS[giftDefinition.id])
                : t('messages.previewGift')
              : translated ?? message.body;
            if (!text) return null;
            return (
              <View key={message.id} style={styles.peekLine}>
                <AppText
                  variant="small"
                  color={own ? '#C7D2FE' : '#93C5FD'}
                  style={[styles.chatMeta, { fontWeight: '700' }]}
                >
                  {own ? t('messages.you') : peer ? displayName(peer) : ''}
                  {': '}
                </AppText>
                <AppText
                  variant="small"
                  color={own ? '#E0E7FF' : '#FFFFFF'}
                  numberOfLines={2}
                  style={[styles.chatText, { flexShrink: 1 }]}
                >
                  {text}
                </AppText>
              </View>
            );
          })}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.overlay, { height: heightAnim, bottom: lift }]}
    >
      <View style={styles.panel}>
        <ChatBody
          peer={peer}
          viewerId={viewerId}
          messages={messages}
          peerLanguage={peerLanguage}
          translatingIds={translatingIds}
          onClose={onClose}
          onSend={onSend}
          onRetry={onRetry}
          onOpenGift={onOpenGift}
          canSend={canSend}
          bottomSafe={bottomSafe}
          onComposingChange={setComposing}
        />
      </View>
    </Animated.View>
  );
}

function ChatBody({
  peer,
  viewerId,
  messages,
  peerLanguage,
  translatingIds,
  onClose,
  onSend,
  onRetry,
  onOpenGift,
  canSend,
  bottomSafe,
  onComposingChange,
}: {
  peer: PublicProfile | null;
  viewerId: string | null;
  messages: CallChatMessage[];
  peerLanguage: string | null;
  translatingIds: Set<string>;
  onClose: () => void;
  onSend: (text: string) => void;
  onRetry: (id: string) => void;
  onOpenGift: () => void;
  canSend: boolean;
  bottomSafe: number;
  onComposingChange: (composing: boolean) => void;
}) {
  const { t, language, locale } = useI18n();
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);

  // Input'a dokunulduğunda ya da yazı yazıldığında panel ekranın yarısına
  // yükselir; odak ve taslak boşalınca normal yüksekliğe döner.
  useEffect(() => {
    onComposingChange(focused || draft.trim().length > 0);
  }, [draft, focused, onComposingChange]);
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
    const text = draft.trim();
    if (!text || !canSend) return;
    setDraft('');
    // Klavye açık kalır; panel zıplamadan gönderilen balon görünür kalır.
    pinnedRef.current = true;
    onSend(text);
  }, [canSend, draft, onSend]);

  const displayed = useMemo(() => messages.slice(0, 40).reverse(), [messages]);

  const peerCountryFlag = peer?.countryCode ? flagEmoji(peer.countryCode) : null;

  return (
    <View style={styles.body}>
      <View style={styles.bodyHeader}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar
            uri={peer?.avatarUrl ?? null}
            name={peer ? displayName(peer) : null}
            userId={peer?.id}
            size={26}
          />
          <AppText variant="body" color="#FFFFFF" style={[styles.chatText, { fontWeight: '700' }]}>
            {peer ? displayName(peer) : t('common.user')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('calls.coinClose')}
          onPress={onClose}
          hitSlop={8}
          style={styles.closeButton}
        >
          <Ionicons name="close" size={16} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={styles.listWrap}>
        {displayed.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color="rgba(255,255,255,0.7)" />
            <AppText
              variant="small"
              color="rgba(255,255,255,0.82)"
              style={[styles.chatMeta, { textAlign: 'center' }]}
            >
              {t('calls.chatEmpty')}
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
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {displayed.map((message) => {
              const own = message.senderId === viewerId;
              // Gelen mesajlar bana, giden mesajlar karşı tarafa çevrilir.
              const translationTarget = own
                ? peerLanguage && peerLanguage !== language
                  ? peerLanguage
                  : null
                : language;
              const translated = translationTarget
                ? message.translations[translationTarget] ?? null
                : null;
              const translating = translatingIds.has(message.id);
              const gift = message.gift;
              const giftDefinition = gift ? GIFT_BY_ID[gift.giftId] : null;
              const giftImage = giftDefinition ? GIFT_IMAGES[giftDefinition.id] : null;
              return (
                <View
                  key={message.id}
                  style={[styles.bubbleRow, own ? styles.bubbleRowOwn : null]}
                >
                  {!own && peer ? (
                    <Avatar
                      uri={peer.avatarUrl}
                      name={displayName(peer)}
                      userId={peer.id}
                      size={22}
                    />
                  ) : null}
                  <View style={styles.bubble}>
                    {/* Balon arka planı yok; kendi mesajını avatar yerine
                        küçük "Sen" etiketiyle ayırıyoruz. */}
                    {own ? (
                      <AppText variant="small" color="#C7D2FE" style={styles.chatMeta}>
                        {t('messages.you')}
                      </AppText>
                    ) : null}
                    {gift ? (
                      <View style={styles.giftRow}>
                        {giftImage ? (
                          <Image
                            source={giftImage}
                            style={{ width: 38, height: 38 }}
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
                            style={[styles.chatText, { fontWeight: '700' }]}
                          >
                            {giftDefinition
                              ? t(GIFT_NAME_KEYS[giftDefinition.id])
                              : t('messages.previewGift')}
                          </AppText>
                          <View style={styles.giftMeta}>
                            <View style={styles.giftCoinDot} />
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
                      <AppText variant="body" color="#FFFFFF" style={styles.chatText}>
                        {message.body}
                      </AppText>
                    ) : null}
                    {translating ? (
                      <AppText variant="small" color="rgba(255,255,255,0.75)" style={styles.chatMeta}>
                        {t('calls.chatTranslating')}
                      </AppText>
                    ) : null}
                    {translated ? (
                      <View style={styles.translationBox}>
                        <AppText variant="small" color="rgba(255,255,255,0.7)" style={styles.chatMeta}>
                          {t('calls.chatTranslated')}
                          {peerCountryFlag ? ` ${peerCountryFlag}` : ''}
                        </AppText>
                        <AppText variant="body" color="#FFFFFF" style={styles.chatText}>
                          {translated}
                        </AppText>
                      </View>
                    ) : null}
                    {message.failed && own ? (
                      <Pressable onPress={() => onRetry(message.id)}>
                        <AppText variant="small" color="#FCA5A5" style={styles.chatMeta}>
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

      <View style={[styles.composer, { paddingBottom: bottomSafe + spacing.sm }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t('messages.messagePlaceholder')}
          placeholderTextColor="rgba(255,255,255,0.62)"
          multiline
          style={styles.composerInput}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          blurOnSubmit={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('gifts.open')}
          onPress={onOpenGift}
          style={({ pressed }) => [styles.composerGift, pressed ? { opacity: 0.8 } : null]}
        >
          <LinearGradient
            colors={['#FF3DC8', '#A855F7']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="gift" size={17} color="#FFFFFF" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('messages.send')}
          onPress={handleSend}
          disabled={!draft.trim() || !canSend}
          style={({ pressed }) => [
            styles.sendButton,
            !draft.trim() || !canSend ? { opacity: 0.4 } : null,
            pressed ? { opacity: 0.78 } : null,
          ]}
        >
          <Ionicons name="send" size={16} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    // Android elevation, kardeş SelfPreview'dan (z7) düşük kalırsa sohbet kartı
    // görüntünün altında çizilir ve input dokunuşları preview'a gider.
    elevation: 20,
  },
  // Sohbet kapalıyken akan mesajlar: kart zemini yok, yalnızca gölgeli metin.
  peekWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 15,
    elevation: 15,
    paddingHorizontal: spacing.md,
  },
  peek: {
    gap: 4,
    paddingVertical: spacing.xs,
  },
  peekLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    maxWidth: '96%',
  },
  // Görüntülü görüşmede sohbet kartı yok: mesajlar videonun üzerinde yüzer.
  panel: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  bodyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listWrap: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: 8,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  // Görüşme içi sohbette tüm mesajlar solda durur ve balon zemini yoktur;
  // okunabilirlik beyaz, kalın ve gölgeli metinle sağlanır.
  bubbleRowOwn: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '86%',
    paddingVertical: 2,
    gap: 2,
  },
  chatText: {
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  chatMeta: {
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  giftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,201,74,0.5)',
    backgroundColor: 'rgba(5,4,12,0.42)',
  },
  giftMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  giftCoinDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFC94A',
    borderWidth: 1,
    borderColor: 'rgba(255,240,184,0.9)',
  },
  translationBox: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: 4,
    marginTop: 2,
    gap: 2,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  composerInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 100,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    // Yarım saydam koyu dolgu: video görünür kalır, yazı alanı ayırt edilir.
    backgroundColor: 'rgba(0,0,0,0.32)',
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  composerGift: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(91,91,214,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
