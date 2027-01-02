import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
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
import { radius, spacing } from '@/constants/theme';
import { displayName } from '@/features/profile/utils';
import type { PublicProfile } from '@/features/profile/types';
import { GIFT_BY_ID, GIFT_IMAGES, GIFT_NAME_KEYS } from '@/features/gifts/catalog';
import { NEEDS_MANUAL_LIFT, useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { LinkedText } from '@/features/messages/components/LinkedText';
import type { CallChatMessage } from './useCallChat';
import { CALL_VOICE_UNLOCK_COINS } from './api';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { flagEmoji } from '@/features/countries/helpers';

/** Çok kişili odalarda balonun gönderenini çizmek için hafif kimlik. */
export interface CallChatSender {
  id: string;
  name: string;
  avatarUrl: string | null;
  countryCode?: string | null;
}

interface CallChatOverlayProps {
  peer: PublicProfile | null;
  /** Çok kişili odalarda gönderenin adı/avatarı; verilmezse `peer` kullanılır. */
  resolveSender?: (senderId: string) => CallChatSender | null;
  /** Karşı taraf balonlarında gönderen adını göster (grup sesli odası). */
  showSenderNames?: boolean;
  /** Sesle yazma düğmesi gösterilsin mi? Varsayılan açık. */
  showSpeech?: boolean;
  /** Panelin altından ek boşluk (sesli odada alt dock üstünde durması için). */
  bottomOffset?: number;
  /** Çağıran ekran SafeAreaView içindeyse güvenli alan payını tekrar ekleme. */
  insideSafeArea?: boolean;
  visible: boolean;
  /** Yerel kullanıcının kimliği; kendi mesajlarını ayırt etmek için. */
  viewerId: string | null;
  messages: CallChatMessage[];
  /** Sohbet kapalıyken kısa süreli baloncuk olarak gösterilecek mesaj. */
  peekId: string | null;
  /** Karşı tarafın uygulama dili; kendi mesajlarımız ona çevrilir. */
  peerLanguage: string | null;
  translatingIds: Set<string>;
  onSend: (text: string) => void;
  onRetry: (id: string) => void;
  /** Sohbet kartı açıkken de hediye gönderimi erişilebilir kalır. */
  onOpenGift?: (() => void) | null;
  canSend: boolean;
  /** Sesle yazma: mikrofon düğmesiyle konuşma metne çevrilir. */
  speechListening: boolean;
  speechBusy: boolean;
  /** Mikrofon bu görüşmede henüz açılmadıysa ücret rozeti gösterilir. */
  speechLocked: boolean;
  speechPaying: boolean;
  speechTranscript: string;
  onToggleSpeech: () => void;
}

const PANEL_RATIO = 0.34;
// Balonlar yarı saydam koyu zeminde; bağlantı rengi hem siyah hem indigo
// balon üzerinde beyaz metinden ayrışacak kadar açık olmalı.
const LINK_ON_CALL = '#A5B4FC';
// Mesaj yazarken panel ekranın yarısına kadar yükselir (TikTok canlı sohbeti).
const COMPOSING_RATIO = 0.5;
const PANEL_MIN = 208;
const PANEL_MAX = 336;
// Üst kontrol şeridi + SELF önizlemesi için ayrılan bölge.
const TOP_RESERVED = 112;
const STICK_THRESHOLD = 28;
// Sohbet kapalıyken beliren yeni mesaj balonunun ekranda kalma süresi.
const PEEK_DURATION = 3600;
// Kapalıyken alt mesaj çubuğunun (güvenli alan hariç) tahmini yüksekliği.
const CLOSED_BAR_HEIGHT = 54;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Klavye kaldırma mantığı mesaj girişiyle ortak: bkz. useKeyboardLift.
 */

export function CallChatOverlay({
  peer,
  resolveSender,
  showSenderNames,
  showSpeech = true,
  bottomOffset = 0,
  insideSafeArea = false,
  visible,
  viewerId,
  messages,
  peekId,
  peerLanguage,
  translatingIds,
  onSend,
  onRetry,
  onOpenGift,
  canSend,
  speechListening,
  speechBusy,
  speechLocked,
  speechPaying,
  speechTranscript,
  onToggleSpeech,
}: CallChatOverlayProps) {
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const { t, language } = useI18n();
  // Klavyeye yükselmeyi panel kendi NATIVE sürücülü transform'uyla yapar;
  // ortak kancanın JS sürücülü `lift` animasyonu burada çalıştırılmaz (aşağıda).
  const { height: keyboard, duration: keyboardDuration } = useKeyboardLift({ animate: false });
  const [composing, setComposing] = useState(false);
  const heightAnim = useRef(new Animated.Value(0)).current;
  const liftAnim = useRef(new Animated.Value(0)).current;

  // Sohbet kartı kapalıyken gelen son mesaj kısa süreli bir baloncuk olarak
  // videonun üzerinde belirip kaybolur; kart açılınca mesaj listede zaten var.
  const peekOpacity = useRef(new Animated.Value(0)).current;
  const peekMessage = useMemo(
    () => (peekId ? messages.find((item) => item.id === peekId) ?? null : null),
    [messages, peekId]
  );
  const peekVisible = !visible && peekMessage !== null;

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
    // Kaybolma süresi useCallChat'teki peek zamanlayıcısıyla aynı; son 300 ms'de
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
  const available = screen - raised - TOP_RESERVED - (raised > 0 ? 0 : bottomOffset);
  const ratio = composing ? COMPOSING_RATIO : PANEL_RATIO;
  const panelHeight = Math.round(screen * ratio);
  const boundedHeight = Math.max(
    168,
    Math.min(composing ? panelHeight : clamp(panelHeight, PANEL_MIN, PANEL_MAX), available)
  );
  // Panel alt kenarı güvenli alan çizgisinden başlar; klavye açılınca klavye üstü
  // ile güvenli alan arasındaki fark kadar yukarı taşınır. Composer'ın alt
  // boşluğu sabit kalır: eskiden `bottomSafe` aniden sıfırlanıp 30+ px'lik
  // zıplama yapıyordu.
  const liftTarget = -Math.max(0, raised - insets.bottom - bottomOffset);
  // SafeAreaView içindeki ekranlarda güvenli alan zaten dış kabukta ayrıldığı
  // için overlay tabanı kökün alt kenarıdır; çift pay eklenmez.
  const baseBottom = insideSafeArea ? 0 : insets.bottom;

  const senderOf = useCallback(
    (senderId: string): CallChatSender | null => {
      if (resolveSender) return resolveSender(senderId);
      if (!peer) return null;
      return {
        id: peer.id,
        name: displayName(peer),
        avatarUrl: peer.avatarUrl,
        countryCode: peer.countryCode ?? null,
      };
    },
    [peer, resolveSender]
  );

  useEffect(() => {
    if (!visible) {
      // Panel gizliyken kaldırma sıfıra döner; sonraki açılış doğru konumdan başlar.
      liftAnim.stopAnimation();
      liftAnim.setValue(0);
      return;
    }
    const duration = Math.max(keyboardDuration || 0, 180);
    const easing = Easing.out(Easing.cubic);
    // İki animasyon tek efektte, aynı süre ve eğriyle başlatılır: alt kenar
    // (klavye kaldırması) native transform ile UI thread'de, üst kenar (panel
    // yüksekliği) aynı ritimde ilerler. Daha önce `bottom` ve `height` ayrı
    // JS sürücülü iki animasyondu; videolu görüşmede kare gecikince baloncuklar
    // yukarı kayıp inerken titriyordu.
    Animated.timing(liftAnim, {
      toValue: liftTarget,
      duration,
      easing,
      useNativeDriver: true,
    }).start();
    Animated.timing(heightAnim, {
      toValue: boundedHeight,
      duration,
      easing,
      useNativeDriver: false,
    }).start();
  }, [boundedHeight, liftTarget, keyboardDuration, heightAnim, liftAnim, visible]);

  // Sohbet kartı kapalıyken katman yalnızca yeni gelen mesajın kısa süreli
  // baloncuğunu gösterir; altta tek satırlık mesaj input çubuğu kalır.
  if (!visible) {
    if (!peekVisible || !peekMessage) return null;
    const own = peekMessage.senderId === viewerId;
    const translationTarget = own
      ? peerLanguage && peerLanguage !== language
        ? peerLanguage
        : null
      : language;
    const translated = translationTarget
      ? peekMessage.translations[translationTarget] ?? null
      : null;
    const sender = own ? null : senderOf(peekMessage.senderId);
    const label = own ? t('messages.you') : sender?.name ?? null;
    const peekBottom =
      baseBottom +
      (bottomOffset > 0
        ? bottomOffset + spacing.sm
        : spacing.md + CLOSED_BAR_HEIGHT + spacing.sm + spacing.xs);
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.peekWrap,
          {
            bottom: peekBottom,
            opacity: peekOpacity,
            transform: [
              {
                translateY: peekOpacity.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.bubbleRow}>
          {!own && sender ? (
            <Avatar uri={sender.avatarUrl} name={sender.name} userId={sender.id} size={22} />
          ) : null}
          <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubblePeer]}>
            {label ? (
              <AppText
                variant="small"
                color={own ? '#DDE2FF' : '#93C5FD'}
                style={styles.chatMeta}
              >
                {label}
              </AppText>
            ) : null}
            <LinkedText
              body={peekMessage.body}
              variant="body"
              color="#FFFFFF"
              linkColor={LINK_ON_CALL}
              style={styles.chatText}
            />
            {translated ? (
              <View style={styles.translationBox}>
                <AppText
                  variant="small"
                  color="rgba(255,255,255,0.9)"
                  style={styles.chatMeta}
                >
                  {t('calls.chatTranslated')}
                </AppText>
                <AppText variant="body" color="#FFFFFF" style={styles.chatText}>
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
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          bottom: baseBottom + bottomOffset,
          transform: [{ translateY: liftAnim }],
        },
      ]}
    >
      {/* Kaldırma (native transform) ile yükseklik (JS) AYRI görünümlerde
          sürülür: aynı Animated.View'de birleşince native animasyon tüm düğümü
          native'e çevirir ve hemen başlayan JS yükseklik animasyonu "moved to
          native" hatası fırlatır — panel input'a dokununca açılırken çökerdi. */}
      <Animated.View style={{ height: heightAnim }}>
        <View style={styles.panel}>
          <ChatBody
            peer={peer}
            senderOf={senderOf}
            showSenderNames={showSenderNames}
            showSpeech={showSpeech}
            viewerId={viewerId}
            messages={messages}
            peerLanguage={peerLanguage}
            translatingIds={translatingIds}
            onSend={onSend}
            onRetry={onRetry}
            onOpenGift={onOpenGift ?? null}
            canSend={canSend}
            speechListening={speechListening}
            speechBusy={speechBusy}
            speechLocked={speechLocked}
            speechPaying={speechPaying}
            speechTranscript={speechTranscript}
            onToggleSpeech={onToggleSpeech}
            onComposingChange={setComposing}
          />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

function ChatBody({
  peer,
  senderOf,
  showSenderNames,
  showSpeech,
  viewerId,
  messages,
  peerLanguage,
  onSend,
  onRetry,
  onOpenGift,
  canSend,
  speechListening,
  speechBusy,
  speechLocked,
  speechPaying,
  speechTranscript,
  onToggleSpeech,
  onComposingChange,
}: {
  peer: PublicProfile | null;
  senderOf: (senderId: string) => CallChatSender | null;
  showSenderNames?: boolean;
  showSpeech: boolean;
  viewerId: string | null;
  messages: CallChatMessage[];
  peerLanguage: string | null;
  /**
   * Çevirisi süren mesaj kimlikleri. Balonda ayrı "çevriliyor" satırı
   * çizilmez; çeviri hazır olduğunda tek adımda ve yeşil tikle belirir.
   */
  translatingIds: Set<string>;
  onSend: (text: string) => void;
  onRetry: (id: string) => void;
  onOpenGift: (() => void) | null;
  canSend: boolean;
  speechListening: boolean;
  speechBusy: boolean;
  speechLocked: boolean;
  speechPaying: boolean;
  speechTranscript: string;
  onToggleSpeech: () => void;
  onComposingChange: (composing: boolean) => void;
}) {
  const { t, language, locale } = useI18n();
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Sohbet paneli açıldığında bestecinin input'unu tek seferde odakla:
  // alttaki mesaj çubuğuna ilk dokunuşta klavye açılır, ikinci dokunuş gerekmez.
  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => clearTimeout(timer);
  }, []);

  // Input'a dokunulduğunda ya da yazı yazıldığında panel ekranın yarısına
  // yükselir; odak ve taslak boşalınca normal yüksekliğe döner.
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
    if (speechBusy || speechPaying) return;
    if (!speechListening) {
      setDraft('');
      Keyboard.dismiss();
    }
    onToggleSpeech();
  }, [onToggleSpeech, speechBusy, speechListening, speechPaying]);

  const displayed = useMemo(() => messages.slice(0, 40).reverse(), [messages]);

  const peerCountryFlag = peer?.countryCode ? flagEmoji(peer.countryCode) : null;

  return (
    <View style={styles.body}>
      <View style={styles.listWrap}>
        {displayed.length === 0 ? (
          // Mesaj yokken ScrollView yok; boş alana dokunuş klavyeyi kapatsın.
          <Pressable style={styles.emptyBox} onPress={() => Keyboard.dismiss()}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color="rgba(255,255,255,0.7)" />
            <AppText
              variant="small"
              color="rgba(255,255,255,0.82)"
              style={[styles.chatMeta, { textAlign: 'center' }]}
            >
              {t('calls.chatEmpty')}
            </AppText>
          </Pressable>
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
            // Boşluk (balon olmayan alan) dokunuşu klavyeyi kapatsın; balon
            // üstündeki dokunuşlar (bağlantı, çeviri, tekrar gönder) çalışmaya devam eder.
            keyboardShouldPersistTaps="never"
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {displayed.map((message) => {
              const own = message.senderId === viewerId;
              const sender = own ? null : senderOf(message.senderId);
              // Gelen mesajlar bana, giden mesajlar karşı tarafa çevrilir.
              const translationTarget = own
                ? peerLanguage && peerLanguage !== language
                  ? peerLanguage
                  : null
                : language;
              const translated = translationTarget
                ? message.translations[translationTarget] ?? null
                : null;
              const gift = message.gift;
              const giftDefinition = gift ? GIFT_BY_ID[gift.giftId] : null;
              const giftImage = giftDefinition ? GIFT_IMAGES[giftDefinition.id] : null;
              return (
                <View
                  key={message.id}
                  style={[styles.bubbleRow, own ? styles.bubbleRowOwn : null]}
                >
                  {!own && sender ? (
                    <Avatar
                      uri={sender.avatarUrl}
                      name={sender.name}
                      userId={sender.id}
                      size={22}
                    />
                  ) : null}
                  <View
                    style={[
                      styles.bubble,
                      gift
                        ? styles.bubbleGift
                        : own
                          ? styles.bubbleOwn
                          : styles.bubblePeer,
                    ]}
                  >
                    {/* Sohbet paneli tamamen şeffaf; baloncuklar yarı saydam
                        zeminleriyle doğrudan video üzerinde yüzer. Kendi
                        mesajını avatar yerine "Sen" etiketiyle ayırıyoruz. */}
                    {own ? (
                      <AppText variant="small" color="#DDE2FF" style={styles.chatMeta}>
                        {t('messages.you')}
                      </AppText>
                    ) : showSenderNames && sender?.name ? (
                      <AppText variant="small" color="#93C5FD" style={styles.chatMeta}>
                        {sender.name}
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
                      <LinkedText
                        body={message.body}
                        variant="body"
                        color="#FFFFFF"
                        linkColor={LINK_ON_CALL}
                        style={styles.chatText}
                      />
                    ) : null}
                    {translated ? (
                      <View style={styles.translationBox}>
                        <View
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                          accessibilityLabel={t('messages.translation')}
                        >
                          <Ionicons name="checkmark-circle" size={11} color="#4ADE80" />
                          <AppText variant="small" color="rgba(255,255,255,0.9)" style={styles.chatMeta}>
                            {t('calls.chatTranslated')}
                            {peerCountryFlag ? ` ${peerCountryFlag}` : ''}
                          </AppText>
                        </View>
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

      <View style={styles.composer}>
        <TextInput
          ref={inputRef}
          value={speechListening ? speechTranscript : draft}
          onChangeText={setDraft}
          editable={!speechListening}
          placeholder={speechListening ? t('calls.voiceListening') : t('messages.messagePlaceholder')}
          placeholderTextColor="rgba(255,255,255,0.62)"
          multiline
          style={styles.composerInput}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          blurOnSubmit={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {showSpeech ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            speechListening
              ? t('calls.voiceStop')
              : speechLocked
                ? t('calls.voiceCostLabel', { coins: CALL_VOICE_UNLOCK_COINS })
                : t('calls.voiceInput')
          }
          accessibilityState={{
            selected: speechListening,
            busy: speechBusy || speechPaying,
            disabled: !canSend || speechBusy || speechPaying,
          }}
          onPress={handleMicPress}
          disabled={!canSend || speechBusy || speechPaying}
          style={({ pressed }) => [
            styles.composerMic,
            speechListening ? styles.composerMicActive : null,
            !canSend ? { opacity: 0.4 } : null,
            pressed ? { opacity: 0.78 } : null,
          ]}
        >
          {speechBusy || speechPaying ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name={speechListening ? 'mic' : 'mic-outline'} size={18} color="#FFFFFF" />
          )}
          {speechLocked && !speechListening && !speechBusy && !speechPaying ? (
            <View style={styles.composerMicBadge} pointerEvents="none">
              <AppText variant="small" color="#1A1200" style={styles.composerMicBadgeText}>
                {CALL_VOICE_UNLOCK_COINS}
              </AppText>
            </View>
          ) : null}
        </Pressable>
        ) : null}
        {onOpenGift ? (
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
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('messages.send')}
          onPress={handleSend}
          disabled={speechListening || !draft.trim() || !canSend}
          style={({ pressed }) => [
            styles.sendButton,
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
  // Sohbet kartı kapalıyken yeni gelen mesaj için beliren geçici baloncuk.
  // Panel gibi ekranın altına yapışır; alt mesaj çubuğunun üzerine konumlanır.
  peekWrap: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 15,
    elevation: 15,
  },
  // Sohbet kapalıyken akan mesajlar: kart zemini yok, yalnızca gölgeli metin.
  // Görüntülü görüşmede sohbet kartı/arka planı yok: baloncuklar doğrudan
  // videonun üzerinde yüzer.
  panel: {
    flex: 1,
  },
  body: {
    flex: 1,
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
  // Görüşme içi sohbette tüm mesajlar solda durur; her mesaj yarı saydam
  // bir baloncuk içinde videonun üzerinde yüzer. Kendi baloncuğun hafif
  // indigo tonuyla ayrılır.
  bubbleRowOwn: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    gap: 1,
  },
  bubbleOwn: {
    backgroundColor: 'rgba(79,70,229,0.6)',
    borderColor: 'rgba(165,180,252,0.42)',
  },
  bubblePeer: {
    backgroundColor: 'rgba(8,10,18,0.64)',
    borderColor: 'rgba(255,255,255,0.18)',
  },
  bubbleGift: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  chatText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.95)',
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
    borderTopColor: 'rgba(255,255,255,0.32)',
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
  composerMic: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  composerMicActive: {
    backgroundColor: '#EF4444',
    borderColor: '#F87171',
  },
  composerMicBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FACC15',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.22)',
  },
  composerMicBadgeText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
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

/** Canlı yayın sohbet kartı aynı baloncuk dilini kullanır. */
export { styles as chatStyles };
