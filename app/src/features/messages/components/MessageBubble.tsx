import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { formatDuration } from '@/features/calls/utils';
import { useFeature } from '@/features/featureControls';
import { useMyAvatar } from '@/features/profile/avatarStore';
import {
  GIFT_BY_ID,
  GIFT_IMAGES,
  GIFT_RARITY_COLORS,
} from '@/features/gifts/catalog';
import type { GiftId } from '@/features/gifts/types';
import type { GeoPoint } from '@/features/maps/types';
import { staticMapUrl } from '@/features/maps/api';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { firstWebLink } from '../links';
import {
  callMessageLabelKey,
  giftDisplayName,
  isUnansweredCall,
  kindKey,
  quotedSummary,
} from '../messageSummary';
import { replyTick } from '../haptics';
import { storyMarkerFromUrl } from '@/features/stories/chat';
import { StoryReplyBadge } from '@/features/stories/components/StoryReplyBadge';
import type { CallMessageInfo, ChatMessage, MessageAttachment, MessageKind } from '../types';
import { formatMediaDuration } from '../utils';
import { LinkedText } from './LinkedText';
import { LinkPreviewCard } from './LinkPreviewCard';
import { MediaGroupGrid } from './MediaGroupGrid';
import { VideoFrame } from './VideoFrame';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  viewerId: string | null;
  replyTo: ChatMessage | null;
  /**
   * Görüntüleyenin diline hazır çeviri. Bekleyen çeviri için ayrı bir
   * "Çevriliyor…" satırı ÇİZİLMEZ: ters (inverted) sohbet listesinde balon
   * önce bekleme satırıyla, sonra çeviriyle iki kez büyüdüğü için tüm ekran
   * oynuyordu. Üstelik kendi mesajımız karşı tarafın diline çevrilirken de
   * bu satır görünüyor, bize ait bir çeviri hiç gelmediği için balonun
   * altında asılı kalıp sonra kayboluyordu. Çeviri tek adımda, soluşla gelir.
   */
  translation: string | null;
  onLongPress: (message: ChatMessage) => void;
  /**
   * Çift dokunuşla yanıt. Verilmezse balonun tek dokunuş davranışı değişmez;
   * yanıt özelliği kapalı ekranlar bu geri çağrıyı hiç göndermez.
   */
  onReply?: (message: ChatMessage) => void;
  onRetry: (message: ChatMessage) => void;
  /** Alıntı bloğuna dokununca yanıtlanan mesaja gidilir (WhatsApp'ın "mesaja git"i). */
  onOpenReplyTo?: (message: ChatMessage) => void;
  /** Kısa süreli vurgu: alıntıya dokunulduğunda hedef balon renklenir. */
  highlighted?: boolean;
  onOpenLocation?: (point: GeoPoint, label: string | null) => void;
  onOpenVideo?: (url: string) => void;
  onOpenImage?: (url: string) => void;
  /** Birden fazla fotoğraf/videodan oluşan mesaj grubunu açar. */
  onOpenMedia?: (attachments: MessageAttachment[], index: number) => void;
  /**
   * Balonun yanında gönderenin kendi avatarını (çerçevesi ve VIP tacıyla)
   * çizer. DM sohbeti ve oda ekranı açık gönderir.
   */
  showAvatar?: boolean;
  /** Balonun yanındaki gönderen avatarına dokununca tetiklenir (profile git). */
  onPressAvatar?: (message: ChatMessage) => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (message: ChatMessage) => void;
}

function callDurationSeconds(call: CallMessageInfo): number {
  if (typeof call.durationSeconds === 'number') return call.durationSeconds;
  if (call.answeredAt && call.endedAt) {
    const ms = new Date(call.endedAt).getTime() - new Date(call.answeredAt).getTime();
    return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 1000)) : 0;
  }
  return 0;
}

const KIND_ICONS: Partial<Record<MessageKind, 'image-outline' | 'videocam-outline' | 'mic-outline' | 'document-outline'>> = {
  image: 'image-outline',
  video: 'videocam-outline',
  audio: 'mic-outline',
  file: 'document-outline',
};

/**
 * Çift dokunuş penceresi (WhatsApp'la aynı eşik): ikinci dokunuş bu sürede
 * gelmezse tek dokunuşun işi yapılır, gelirse yanıt açılır.
 */
const DOUBLE_TAP_MS = 300;

/**
 * Kaydırarak yanıt ölçüleri (WhatsApp jesti): balon kendi kenarının tersine
 * SWIPE_ESSI kadar gidince jest tamamlanır; SWIPE_DERINLIK balonun gidebileceği
 * en fazla piksel, ok ipucu ise hareketin ilk piksellerinde belirir.
 */
const SWIPE_ESSI = 28;
const SWIPE_DERINLIK = 52;

// Balon yanındaki gönderen avatarı: dibe hizalı durur ve balonun yanındaki
// toplam genişliği (avatar + boşluk) alıntı/reaksiyon hizasını korumak için
// tek sabitten hesaplanır.
const AVATAR_SIZE = 28;
const AVATAR_GAP = 6;
const AVATAR_SHIFT = AVATAR_SIZE + AVATAR_GAP;

function StatusIcon({
  status,
  frameless,
}: {
  status: ChatMessage['status'];
  frameless?: boolean;
}) {
  const soft = frameless ? colors.muted : colors.accentSoft;
  if (status === 'queued' || status === 'sending') {
    return <Ionicons name="time-outline" size={12} color={soft} />;
  }
  if (status === 'failed') {
    return <Ionicons name="alert-circle" size={13} color={colors.danger} />;
  }
  if (status === 'read') {
    return (
      <Ionicons
        name="checkmark-done"
        size={13}
        color={frameless ? colors.accent : colors.onPrimary}
      />
    );
  }
  if (status === 'delivered') {
    return <Ionicons name="checkmark-done" size={13} color={soft} />;
  }
  return <Ionicons name="checkmark" size={13} color={soft} />;
}

function VideoPreview({
  url,
  width,
  height,
  duration,
  accessibilityLabel,
}: {
  url: string;
  width: number;
  height: number;
  duration: string | null;
  accessibilityLabel: string;
}) {
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.sm,
        overflow: 'hidden',
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <VideoFrame url={url} width={width} height={height} accessibilityLabel={accessibilityLabel} />
      <View
        style={{
          position: 'absolute',
          width: 54,
          height: 54,
          borderRadius: 27,
          backgroundColor: 'rgba(0,0,0,0.32)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />
      </View>
      {duration ? (
        <View
          style={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            borderRadius: radius.full,
            paddingHorizontal: 8,
            paddingVertical: 2,
            backgroundColor: 'rgba(0,0,0,0.55)',
          }}
        >
          <AppText variant="small" color="#fff">
            {duration}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Balonun başındaki alıntı bloğu: ön kenarda ince renkli çubuk, üstte yanıtlanan
 * kişinin adı, altta iki satıra kesilen içerik. Sözün kendisi ReplyQuoteBar ile
 * aynı yerden (messageSummary) gelir; iki ekran iki ayrı cümle kurmasın.
 *
 * `onOpen` verilirse blok ayrı bir dokunuş hedefi olur ve WhatsApp'ta olduğu gibi
 * yanıtlanan mesaja gidilir. Verilmezse dokunulmaz bir View olarak kalır; böylece
 * alıntı gösteren ama yönlendirmeyen ekranlar yanlış bir beklenti yaratmaz.
 */
function QuoteBlock({
  replyTo,
  viewerId,
  tint,
  onOpen,
}: {
  replyTo: ChatMessage;
  viewerId: string | null;
  tint: { strong: string; body: string };
  onOpen?: (message: ChatMessage) => void;
}) {
  const { t } = useI18n();
  const content = (
    <>
      <AppText variant="small" color={tint.strong} numberOfLines={1}>
        {replyTo.senderId === viewerId
          ? t('messages.you')
          : replyTo.sender.firstName || replyTo.sender.username}
      </AppText>
      <AppText variant="caption" color={tint.body} numberOfLines={2}>
        {quotedSummary(replyTo, t)}
      </AppText>
    </>
  );
  const shell = {
    borderStartWidth: 2,
    borderStartColor: tint.strong,
    paddingStart: spacing.sm,
    opacity: 0.9,
  };

  if (!onOpen) return <View style={shell}>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('messages.goToMessage')}
      hitSlop={4}
      onPress={() => onOpen(replyTo)}
      style={({ pressed }) => [{ ...shell, opacity: pressed ? 0.65 : 0.9 }]}
    >
      {content}
    </Pressable>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  viewerId,
  replyTo,
  translation,
  onLongPress,
  onReply,
  onRetry,
  onOpenReplyTo,
  highlighted = false,
  onOpenLocation,
  onOpenVideo,
  onOpenImage,
  onOpenMedia,
  showAvatar = false,
  onPressAvatar,
  selectable = false,
  selected = false,
  onToggleSelect,
}: MessageBubbleProps) {
  const { t, formatTime, locale } = useI18n();
  const deleted = message.deletedForAll || Boolean(message.deletedAt);
  const attachment = message.attachments[0];
  const mediaAttachments = deleted
    ? []
    : message.attachments.filter(
        (entry) => entry.kind === 'image' || entry.kind === 'video'
      );
  const isMediaGroup = mediaAttachments.length > 1;
  const gift = deleted ? null : message.gift;
  const call = deleted ? null : message.call;
  const giftDefinition = gift ? GIFT_BY_ID[gift.giftId] : null;
  const giftImage = giftDefinition ? GIFT_IMAGES[giftDefinition.id as GiftId] : null;
  const giftColor = GIFT_RARITY_COLORS[giftDefinition?.rarity ?? gift?.rarity ?? 'mini'];
  const isImage = !isMediaGroup && attachment?.kind === 'image';
  const isVideo = !isMediaGroup && attachment?.kind === 'video';
  const location = attachment?.kind === 'location' ? attachment.metadata : null;
  // Fotoğraf/video mesajlarında renkli balon çerçevesi gösterilmez; medya
  // doğrudan sohbet zemininde, şeffaf arka planla görünür.
  const frameless = !deleted && (isMediaGroup || isImage || isVideo);
  const inkText = frameless ? colors.text : isOwn ? colors.onPrimary : colors.text;
  const inkBody = isOwn ? colors.onPrimary : colors.text;
  const inkAccent = isOwn ? colors.onPrimary : colors.accent;
  const inkLink = !frameless && isOwn ? colors.onPrimary : colors.accent;
  const inkMeta = frameless ? colors.muted : isOwn ? colors.accentSoft : colors.muted;
  const inkDim = isOwn ? colors.accentSoft : colors.muted;
  const inkSoft = isOwn ? colors.accentSoft : colors.textSecondary;
  /** Alıntı kartı gövde yazısı: çerçevesiz balonda zemin şeffaf, ton koyu kalır. */
  const inkQuote = !frameless && isOwn ? colors.accentSoft : colors.textSecondary;
  const inkChip = isOwn ? colors.accentSoft : colors.surfaceStrong;
  const inkLine = frameless ? colors.border : isOwn ? colors.accentSoft : colors.border;
  /** Çeviri tikinin rengi: dolu renkli kendi balonunda yeşil okunmadığı için açık ton kullanılır. */
  const translationInk = isOwn && !frameless ? colors.onPrimary : colors.success;
  // Çeviri hazır olduğunda balon yalnızca bir kez büyür; o büyümeyi yumuşak
  // hissettirmek için satır 0 → 1 soluşla girer. Yerleşimi etkilemez, sadece
  // ani "belirme"yi ortadan kaldırır.
  const [translationFade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!translation) {
      translationFade.setValue(0);
      return;
    }
    Animated.timing(translationFade, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [translation, translationFade]);
  // Hikâye yanıtı: ek adresindeki işaretten anlaşılır (bkz. features/stories/chat.ts).
  const storyBadge = deleted ? null : storyMarkerFromUrl(attachment?.url);
  const imageWidth = 220;
  const imageHeight =
    attachment?.width && attachment?.height
      ? Math.min(300, Math.max(120, Math.round((imageWidth * attachment.height) / attachment.width)))
      : 200;
  const videoDuration =
    isVideo && attachment?.durationMs ? formatMediaDuration(attachment.durationMs) : null;
  const mapImage =
    location && !deleted
      ? staticMapUrl(location, imageWidth, 130)
      : null;

  // Balonun yanındaki gönderen avatarı. Kendi mesajımızda taze avatar defteri
  // (profil güncellemesi anında yayılır) sunucu satırındaki adresten önce gelir;
  // böylece iyimser mesajda ve eski önbellekte de kişinin kendi resmi görünür.
  const myAvatar = useMyAvatar(showAvatar && isOwn ? viewerId : null);
  const avatarUrl = isOwn
    ? (myAvatar ?? message.sender.avatarUrl ?? null)
    : (message.sender.avatarUrl ?? null);
  const avatarName =
    [message.sender.firstName, message.sender.lastName].filter(Boolean).join(' ').trim() ||
    message.sender.username ||
    null;
  const avatarNode = showAvatar ? (
    <Pressable
      accessible={Boolean(onPressAvatar)}
      accessibilityRole={onPressAvatar ? 'button' : undefined}
      accessibilityLabel={onPressAvatar ? t('agencyJoin.openProfile') : undefined}
      disabled={!onPressAvatar}
      onPress={onPressAvatar ? () => onPressAvatar(message) : undefined}
      hitSlop={8}
      style={({ pressed }) => (pressed && onPressAvatar ? { opacity: 0.8 } : undefined)}
    >
      <Avatar
        uri={avatarUrl}
        name={avatarName}
        size={AVATAR_SIZE}
        userId={isOwn ? viewerId : message.senderId}
      />
    </Pressable>
  ) : null;

  const reactions = message.reactions.reduce<Record<string, number>>((acc, reaction) => {
    acc[reaction.emoji] = (acc[reaction.emoji] ?? 0) + 1;
    return acc;
  }, {});

  // Balondaki ilk web bağlantısı: adres tıklanabilir çizilir, önizleme kartı
  // metnin altına gelir. Yönetim panelinden `chat.link_preview` kapatılırsa
  // kart çizilmez; bağlantı yine uygulama içinde açılır.
  const previewCardOn = useFeature('chat.link_preview');
  const inlineLink = useMemo(
    () => (deleted ? null : firstWebLink(message.body)),
    [deleted, message.body]
  );

  /**
   * Balonun tek dokunuşunun işi: çoklu seçim, harita, video ya da fotoğraf.
   * Yanıt açıkken bu iş ikinci dokunuş kadar ertelenir (aşağıya bak), böylece
   * fotoğrafa çift dokunmak hem görüntüleyiciyi açmaz hem de yanıtı açar.
   */
  function runSingleTap() {
    if (selectable) {
      onToggleSelect?.(message);
      return;
    }
    if (deleted || isMediaGroup) return;
    if (location) {
      onOpenLocation?.(
        { latitude: location.latitude, longitude: location.longitude },
        location.label
      );
      return;
    }
    if (isVideo && attachment) {
      onOpenVideo?.(attachment.url);
      return;
    }
    if (isImage && attachment) {
      onOpenImage?.(attachment.url);
    }
  }

  const lastTapAt = useRef(0);
  const pendingTap = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (pendingTap.current) clearTimeout(pendingTap.current);
    },
    []
  );

  const canReply = Boolean(onReply) && !deleted && !selectable;
  // Tek dokunuşun bir ekran açtığı balonlarda beklenir; düz metin, hediye veya
  // çoklu medya balonunda bekleyecek bir şey olmadığı için yanıt gecikmez.
  const defersTap =
    canReply &&
    (Boolean(location) || (isVideo && Boolean(attachment)) || (isImage && Boolean(attachment)));

  // Kaydırarak yanıt (WhatsApp'ın jesti): balon kendi kenarının tersine çekilir,
  // eşik geçilip parmak kalkınca yanıt şeridi bağlanır. Dikey kaydırma listeye
  // kalsın diye yalnızca yatay baskın hareket yakalanır.
  const [pull] = useState(() => new Animated.Value(0));
  const swipe = useRef({ armed: false, endedAt: 0 });
  const replyRef = useRef(onReply);
  const messageRef = useRef(message);

  useEffect(() => {
    replyRef.current = onReply;
    messageRef.current = message;
  }, [message, onReply]);

  // Yerleşim dile göre çevrilmediği için yön balonun tarafıyla belirlenir:
  // gelen balon sağa, giden balon sola çekilir.
  const pullSign = isOwn ? -1 : 1;

  const settleSwipe = useCallback(() => {
    const fired = swipe.current.armed;
    swipe.current.armed = false;
    swipe.current.endedAt = Date.now();
    if (fired) replyRef.current?.(messageRef.current);
    // Bırakma animasyonu sürerken yeni bir çekme setValue yapabildiği için JS
    // sürücüsü kullanılır; native sürücü bu karışmayı desteklemez.
    Animated.spring(pull, { toValue: 0, friction: 7, useNativeDriver: false }).start();
  }, [pull]);

  const swipeResponder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onPanResponderGrant: () => {
          // Çekme başladığı anda ertelenmiş tek dokunuş iptal edilir; aksi halde
          // jestin ortasında görüntüleyici açılabilir.
          if (pendingTap.current) {
            clearTimeout(pendingTap.current);
            pendingTap.current = null;
          }
          lastTapAt.current = 0;
        },
        onMoveShouldSetPanResponderCapture: (_event, state) =>
          canReply && state.dx * pullSign > 10 && Math.abs(state.dx) > Math.abs(state.dy) * 1.6,
        onPanResponderMove: (_event, state) => {
          const amount = Math.min(SWIPE_DERINLIK, Math.max(0, state.dx * pullSign));
          pull.setValue(amount);
          if (amount >= SWIPE_ESSI) {
            if (!swipe.current.armed) {
              swipe.current.armed = true;
              replyTick();
            }
          } else {
            swipe.current.armed = false;
          }
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: settleSwipe,
        onPanResponderTerminate: settleSwipe,
      }),
    [canReply, pull, pullSign, settleSwipe]
  );

  const swipeShift = pull.interpolate({
    inputRange: [0, SWIPE_DERINLIK],
    outputRange: [0, pullSign * SWIPE_DERINLIK],
  });
  const swipeHint = pull.interpolate({ inputRange: [0, SWIPE_ESSI], outputRange: [0, 1] });

  function handleBubblePress() {
    // Kaydırma bittikten sonra iletilen artık dokunuş tek dokunuşun işini
    // yapmasın; aksi halde jestin yanında görüntüleyici de açılabilir.
    if (Date.now() - swipe.current.endedAt < 250) return;
    const now = Date.now();
    const isDouble = now - lastTapAt.current < DOUBLE_TAP_MS;
    lastTapAt.current = now;
    if (canReply && isDouble) {
      if (pendingTap.current) {
        clearTimeout(pendingTap.current);
        pendingTap.current = null;
      }
      lastTapAt.current = 0;
      replyTick();
      onReply?.(message);
      return;
    }
    if (!defersTap) {
      runSingleTap();
      return;
    }
    pendingTap.current = setTimeout(() => {
      pendingTap.current = null;
      runSingleTap();
    }, DOUBLE_TAP_MS);
  }

  // Alıntının hedefine gidildiğinde balon kısa süre renklenir. Medya balonunda
  // zemin şeffaf kaldığı için renklenme yerine çerçeve devreye girer.
  let bubbleBackground = frameless
    ? 'transparent'
    : isOwn
      ? colors.accent
      : colors.surface;
  if (highlighted && !frameless && !isOwn) bubbleBackground = colors.accentSoft;

  // Arama kayıtları da sistem şeridi gibi ortalanmış kart olarak çizilir;
  // balon jestleri (kaydırma, yanıtlama, uzun basma) arama kartına işlemez.
  if (message.kind === 'call' && !deleted && call) {
    const missed = isUnansweredCall(call);
    const completed =
      call.status === 'ended' &&
      (call.endReason === 'completed' || call.endReason === null);
    const active = call.status === 'ringing' || call.status === 'accepted';
    const tone =
      missed || call.status === 'failed'
        ? { fg: colors.danger, bg: colors.dangerSoft }
        : completed
          ? { fg: colors.success, bg: colors.successSoft }
          : active
            ? { fg: colors.accent, bg: colors.accentSoft }
            : { fg: colors.textSecondary, bg: colors.surfaceStrong };
    const duration = callDurationSeconds(call);
    return (
      <View style={{ alignItems: 'center', marginTop: spacing.sm }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            maxWidth: '88%',
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tone.bg,
            }}
          >
            <Ionicons name="videocam" size={17} color={tone.fg} />
          </View>
          <View style={{ flexShrink: 1, gap: 1 }}>
            <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }}>
              {t('messages.callRecord')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t(callMessageLabelKey(call, viewerId))}
              {duration > 0 ? ` · ${formatDuration(duration, locale)}` : ''}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {formatTime(message.createdAt)}
            </AppText>
          </View>
        </View>
      </View>
    );
  }

  // Sistem mesajları (ör. otomatik eşleştirme odasının açılış daveti) balon
  // olarak değil, ortalanmış bilgi şeridi olarak çizilir; gönderen resmî
  // hesap olsa bile iki tarafta da aynı görünür, kaydırma/yanıt almaz.
  if (message.kind === 'system' && !deleted) {
    return (
      <View style={{ alignItems: 'center', marginTop: spacing.sm }}>
        <View
          style={{
            maxWidth: '88%',
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          }}
        >
          <AppText
            variant="small"
            color={colors.textSecondary}
            style={{ textAlign: 'center' }}
          >
            {message.body}
          </AppText>
          <AppText
            variant="caption"
            color={colors.muted}
            style={{ textAlign: 'center', marginTop: 2 }}
          >
            {formatTime(message.createdAt)}
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={{ alignItems: isOwn ? 'flex-end' : 'flex-start', marginTop: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: AVATAR_GAP,
          maxWidth: showAvatar ? '90%' : '82%',
        }}
      >
        {showAvatar && !isOwn ? avatarNode : null}
        <Animated.View
          style={{
            flexShrink: 1,
            transform: [{ translateX: swipeShift }],
          }}
          {...swipeResponder.panHandlers}
        >
        {/* Jest ipucu: balon kenarından uzaklaştıkça yanıt oku belirir. */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            [isOwn ? 'right' : 'left']: -26,
            top: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: swipeHint,
          }}
        >
          <Ionicons
            name={isOwn ? 'arrow-redo-outline' : 'arrow-undo-outline'}
            size={17}
            color={colors.muted}
          />
        </Animated.View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={canReply ? t('messages.doubleTapReply') : t('messages.actions')}
        accessibilityLabel={
          selectable || deleted
            ? undefined
            : isVideo
              ? t('messages.playVideo')
              : isImage
                ? t('profile.avatar.view')
                : isMediaGroup
                  ? t('messages.mediaSelectedCount', { count: mediaAttachments.length })
                  : undefined
        }
        onPress={handleBubblePress}
        onLongPress={() => onLongPress(message)}
        delayLongPress={280}
        style={{
          maxWidth: '100%',
          borderRadius: radius.md,
          borderBottomRightRadius: isOwn ? 4 : radius.md,
          borderBottomLeftRadius: isOwn ? radius.md : 4,
          backgroundColor: bubbleBackground,
          paddingHorizontal: frameless ? 0 : spacing.md,
          paddingVertical: frameless ? 0 : spacing.sm,
          gap: 4,
          borderWidth: selectable || highlighted ? 2 : 0,
          borderColor: selected || highlighted ? colors.accent : 'transparent',
          opacity: selectable && !selected ? 0.72 : 1,
        }}
      >
        {replyTo ? (
          <QuoteBlock
            replyTo={replyTo}
            viewerId={viewerId}
            tint={{
              strong: inkLink,
              body: inkQuote,
            }}
            onOpen={selectable ? undefined : onOpenReplyTo}
          />
        ) : null}

        {!deleted && storyBadge ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <StoryReplyBadge storyId={storyBadge.storyId} isOwn={isOwn} />
          </View>
        ) : null}

        {!deleted && isMediaGroup ? (
          <MediaGroupGrid
            attachments={mediaAttachments}
            onOpen={(index) => onOpenMedia?.(mediaAttachments, index)}
          />
        ) : null}

        {!deleted && isImage && attachment ? (
          <Image
            source={{ uri: attachment.url }}
            style={{
              width: imageWidth,
              height: imageHeight,
              borderRadius: radius.sm,
            }}
            contentFit="cover"
            transition={120}
            accessibilityLabel={t('messages.previewPhoto')}
          />
        ) : null}

        {!deleted && isVideo && attachment ? (
          <VideoPreview
            url={attachment.url}
            width={imageWidth}
            height={imageHeight}
            duration={videoDuration}
            accessibilityLabel={t('messages.previewVideo')}
          />
        ) : null}

        {!deleted && location ? (
          <View style={{ gap: 6 }}>
            {mapImage ? (
              <Image
                source={{ uri: mapImage }}
                style={{
                  width: imageWidth,
                  height: 130,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceStrong,
                }}
                contentFit="cover"
                transition={120}
                accessibilityLabel={t('messages.previewLocation')}
              />
            ) : (
              <View
                style={{
                  width: imageWidth,
                  height: 130,
                  borderRadius: radius.sm,
                  backgroundColor: inkChip,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="map-outline" size={30} color={colors.muted} />
              </View>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons
                name="location"
                size={14}
                color={inkAccent}
              />
              <AppText
                variant="caption"
                color={inkBody}
                numberOfLines={2}
                style={{ flexShrink: 1 }}
              >
                {location.label || t('messages.previewLocation')}
              </AppText>
            </View>
          </View>
        ) : null}

        {!deleted && gift ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              padding: 8,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: `${giftColor.main}55`,
              backgroundColor: isOwn ? 'rgba(255,255,255,0.14)' : colors.surfaceStrong,
            }}
          >
            {giftImage ? (
              <Image
                source={giftImage}
                style={{ width: 44, height: 44 }}
                contentFit="contain"
                accessibilityLabel={giftDisplayName(gift, t)}
              />
            ) : (
              <Ionicons name="gift" size={30} color={giftColor.main} />
            )}
            <View style={{ flexShrink: 1, gap: 3 }}>
              <AppText
                variant="body"
                color={inkBody}
                numberOfLines={1}
                style={{ fontWeight: '700' }}
              >
                {giftDisplayName(gift, t)}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: '#FFC94A',
                  }}
                />
                <AppText
                  variant="small"
                  color={inkSoft}
                >
                  {formatNumberValue(gift.totalCoins, locale)}
                </AppText>
                {gift.quantity > 1 ? (
                  <AppText variant="small" color={inkDim}>
                    ×{gift.quantity}
                  </AppText>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

        {!deleted && !isImage && !isVideo && !location && attachment ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons
              name={KIND_ICONS[attachment.kind] ?? 'document-outline'}
              size={18}
              color={inkAccent}
            />
            <AppText variant="body" color={inkBody} numberOfLines={1}>
              {attachment.fileName || t(kindKey(attachment.kind))}
            </AppText>
          </View>
        ) : null}

        {deleted ? (
          <AppText
            variant="body"
            color={inkDim}
            style={{ fontStyle: 'italic' }}
          >
            {t('messages.deletedForEveryone')}
          </AppText>
        ) : message.body && storyBadge ? (
          // Hikâye yanıtı: medya çerçevesiz çizildiği için metin balonun
          // zemininde çıplak kalıyordu. Pencerenin altında, solunda ince
          // vurgu çubuğu olan hafif bir alıntı kartı olarak durur.
          <View
            style={{
              alignSelf: 'stretch',
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.sm,
              marginTop: spacing.xs,
              paddingVertical: spacing.sm,
              paddingLeft: spacing.md,
              paddingRight: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              borderLeftWidth: 3,
              borderLeftColor: colors.accent,
              backgroundColor: isOwn ? colors.accentSoft : colors.surface,
            }}
          >
            <Ionicons
              name="return-down-back"
              size={13}
              color={colors.muted}
              style={{ marginTop: 3 }}
            />
            <LinkedText
              body={message.body}
              variant="body"
              color={colors.text}
              linkColor={colors.accent}
              style={{ flexShrink: 1 }}
            />
          </View>
        ) : message.body ? (
          <LinkedText
            body={message.body}
            variant="body"
            color={inkText}
            linkColor={inkLink}
          />
        ) : !attachment && !gift ? (
          <AppText variant="body" color={inkDim}>
            {t(kindKey(message.kind))}
          </AppText>
        ) : null}

        {!deleted && previewCardOn && inlineLink && !selectable ? (
          <LinkPreviewCard link={inlineLink} />
        ) : null}

        {!deleted && translation ? (
          <Animated.View
            style={{
              opacity: translationFade,
              borderTopWidth: 1,
              borderTopColor: inkLine,
              paddingTop: 4,
              gap: 2,
            }}
          >
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
              accessibilityLabel={t('messages.translation')}
            >
              <Ionicons
                name="checkmark-circle"
                size={11}
                color={translationInk}
              />
              <AppText
                variant="small"
                color={translationInk}
                style={{ fontWeight: '600' }}
              >
                {t('messages.translation')}
              </AppText>
            </View>
            <AppText variant="body" color={inkText}>
              {translation}
            </AppText>
          </Animated.View>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-end',
            gap: 4,
          }}
        >
          {selectable ? (
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={15}
              color={inkAccent}
            />
          ) : null}
          {message.editedAt && !deleted ? (
            <AppText variant="small" color={inkMeta}>
              {t('messages.edited')}
            </AppText>
          ) : null}
          <AppText variant="small" color={inkMeta}>
            {formatTime(message.createdAt)}
          </AppText>
          {isOwn ? <StatusIcon status={message.status} frameless={frameless} /> : null}
        </View>
      </Pressable>
        </Animated.View>
        {showAvatar && isOwn ? avatarNode : null}
      </View>

      {Object.keys(reactions).length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 4,
            marginTop: 3,
            justifyContent: isOwn ? 'flex-end' : 'flex-start',
            paddingStart: showAvatar && !isOwn ? AVATAR_SHIFT : 0,
            paddingEnd: showAvatar && isOwn ? AVATAR_SHIFT : 0,
          }}
        >
          {Object.entries(reactions).map(([emoji, count]) => (
            <View
              key={emoji}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                backgroundColor: colors.surfaceStrong,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 1,
              }}
            >
              <AppText variant="small">{emoji}</AppText>
              {count > 1 ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {count}
                </AppText>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {isOwn && message.status === 'failed' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onRetry(message)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            marginTop: 3,
            marginEnd: showAvatar ? AVATAR_SHIFT : 0,
          }}
        >
          <Ionicons name="refresh" size={12} color={colors.danger} />
          <AppText variant="small" color={colors.danger}>
            {t('messages.retry')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
});
