import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCoinWallet } from '@/features/coins/api';
import { publishCoinWallet, subscribeCoinWallet } from '@/features/coins/walletStore';
import { startDirectConversation } from '@/features/messages/api';
import { primeChatConversation } from '@/features/messages/useChat';
import { startSellerOrderPayment } from '@/features/payments/api';
import { pollCheckoutStatus, presentProviderPage } from '@/features/payments/checkoutFlow';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { ApiError } from '@/services/errors';
import {
  fetchMyOpenSellerOrder,
  fetchPublicSellerOffer,
  listPublicSellers,
  startSellerOrder,
} from '../api';
import { linkErrorKey } from '../linkErrors';
import { paymentLinkFromDetails } from '../paymentLink';
import type {
  PublicSeller,
  SellerOfferMethod,
  SellerOfferPackage,
  SellerOfferPayload,
  SellerOpenOrder,
  SellerOrderPayload,
  SellerOrderStartResult,
  SellerOrderStatus,
  SellerPaymentMethod,
} from '../types';
import { useSellerMoney } from '../useSellerMoney';
import { PaymentDetails } from './SellerOfferMessage';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** Fastcoin kartının sabit gece laciverti + altın paleti (tema modundan bağımsız). */
const FC = {
  navy: '#0B1226',
  navyMid: '#17264F',
  navyDeep: '#0D1734',
  border: 'rgba(245, 179, 1, 0.42)',
  gold: '#F5B301',
  goldSoft: '#FFE08A',
  goldInk: '#0B1226',
  text: '#FFFFFF',
  textSoft: 'rgba(255, 255, 255, 0.80)',
  textMuted: 'rgba(255, 255, 255, 0.54)',
  divider: 'rgba(255, 255, 255, 0.12)',
  panelBg: 'rgba(255, 255, 255, 0.05)',
  panelBorder: 'rgba(255, 255, 255, 0.12)',
  optionBg: 'rgba(255, 255, 255, 0.05)',
  optionBorder: 'rgba(255, 255, 255, 0.14)',
  optionActiveBg: 'rgba(245, 179, 1, 0.14)',
  green: '#4ADE80',
  greenSoft: 'rgba(74, 222, 128, 0.18)',
  amber: '#FCD34D',
  amberSoft: 'rgba(251, 191, 36, 0.2)',
  blue: '#93C5FD',
  blueSoft: 'rgba(96, 165, 250, 0.22)',
  red: '#FCA5A5',
  redSoft: 'rgba(248, 113, 113, 0.2)',
} as const;

const BADGE_META: Record<string, { bg: string; fg: string; icon: IoniconName }> = {
  popular: { bg: FC.amberSoft, fg: FC.amber, icon: 'flame' },
  best_value: { bg: FC.greenSoft, fg: FC.green, icon: 'star' },
  premium: { bg: 'rgba(196, 181, 253, 0.22)', fg: '#C4B5FD', icon: 'diamond' },
};

const BADGE_KEYS: Record<string, TranslationKey> = {
  popular: 'fastcoin.badge.popular',
  best_value: 'fastcoin.badge.best_value',
  premium: 'fastcoin.badge.premium',
};

const METHOD_ICONS: Record<string, IoniconName> = {
  card: 'card-outline',
  crypto: 'logo-bitcoin',
  bank_transfer: 'business-outline',
};

const METHOD_KEYS: Record<SellerPaymentMethod, TranslationKey> = {
  card: 'fastcoin.method.card',
  crypto: 'fastcoin.method.crypto',
  bank_transfer: 'fastcoin.method.bank_transfer',
};

const STATUS_META: Record<
  SellerOrderStatus,
  { labelKey: TranslationKey; bg: string; fg: string; icon: IoniconName }
> = {
  awaiting_payment: {
    labelKey: 'fastcoin.status.awaiting_payment',
    bg: FC.amberSoft,
    fg: FC.amber,
    icon: 'time-outline',
  },
  receipt_sent: {
    labelKey: 'fastcoin.status.receipt_sent',
    bg: FC.blueSoft,
    fg: FC.blue,
    icon: 'document-text-outline',
  },
  completed: {
    labelKey: 'fastcoin.status.completed',
    bg: FC.greenSoft,
    fg: FC.green,
    icon: 'checkmark-circle',
  },
  cancelled: {
    labelKey: 'fastcoin.status.cancelled',
    bg: FC.redSoft,
    fg: FC.red,
    icon: 'close-circle',
  },
};

type NoticeTone = 'success' | 'info' | 'error';
type BusyPhase = 'idle' | 'creating' | 'paying' | 'chat';

function methodTitle(method: string, t: (key: TranslationKey) => string): string {
  const key = METHOD_KEYS[method as SellerPaymentMethod];
  return key ? t(key) : method;
}

/** Kart/kripto siparişte ödeme bağlantısı hâlâ açık ve süresi dolmamış mı? */
function activeCheckoutUrl(payment: SellerOpenOrder['order']['payment']): string | null {
  if (!payment || payment.status !== 'requires_action' || !payment.checkoutUrl) return null;
  if (payment.expiresAt) {
    const expires = new Date(payment.expiresAt).getTime();
    if (Number.isFinite(expires) && expires <= Date.now() + 5000) return null;
  }
  return payment.checkoutUrl;
}

/** Sipariş özeti sunucudan gelmediyse seçili paket/yöntemle yerel bir özet kur. */
function fallbackOrderPayload(
  result: SellerOrderStartResult,
  pkg: SellerOfferPackage,
  method: SellerOfferMethod
): SellerOrderPayload {
  return {
    type: 'order',
    orderId: result.orderId,
    orderNo: result.orderNo,
    lang: null,
    status: 'awaiting_payment',
    package: {
      id: pkg.id,
      code: pkg.code,
      name: pkg.name,
      coins: pkg.coins,
      priceUsdMinor: pkg.priceUsdMinor,
    },
    method: method.method,
    methodTitle: method.title,
    instructions: null,
    details: method.details ?? {},
    createdAt: new Date().toISOString(),
    completedAt: null,
    cancelReason: null,
    payment: null,
  };
}

function NoticeBox({ tone, text }: { tone: NoticeTone; text: string }) {
  const palette =
    tone === 'success'
      ? { bg: FC.greenSoft, fg: FC.green, icon: 'checkmark-circle' as IoniconName }
      : tone === 'error'
        ? { bg: FC.redSoft, fg: FC.red, icon: 'alert-circle' as IoniconName }
        : { bg: FC.amberSoft, fg: FC.amber, icon: 'information-circle' as IoniconName };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
        borderRadius: radius.sm,
        backgroundColor: palette.bg,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 7,
      }}
    >
      <Ionicons name={palette.icon} size={15} color={palette.fg} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={palette.fg} style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}

function SectionLabel({ icon, label }: { icon: IoniconName; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Ionicons name={icon} size={13} color={FC.gold} />
      <AppText
        variant="small"
        color={FC.goldSoft}
        style={{ fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' }}
      >
        {label}
      </AppText>
    </View>
  );
}

function GoldButton({
  label,
  icon,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  icon?: IoniconName;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const locked = Boolean(disabled || busy);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: locked, busy: Boolean(busy) }}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.goldButton,
        { opacity: locked ? 0.65 : pressed ? 0.9 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={FC.goldInk} />
      ) : icon ? (
        <Ionicons name={icon} size={16} color={FC.goldInk} />
      ) : null}
      <AppText variant="body" color={FC.goldInk} style={{ fontWeight: '700' }} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function GhostButton({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon?: IoniconName;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.ghostButton,
        { opacity: disabled ? 0.55 : pressed ? 0.8 : 1 },
      ]}
    >
      {icon ? <Ionicons name={icon} size={14} color={FC.goldSoft} /> : null}
      <AppText variant="small" color={FC.goldSoft} style={{ fontWeight: '700' }} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Kullanıcı değişince tüm durum sıfırdan kurulsun diye iç bileşen anahtarlanır. */
export function FastcoinWalletBanner({ onWalletRefresh }: { onWalletRefresh?: () => void }) {
  const { user } = useAuth();
  if (!user?.id) return null;
  return <FastcoinQuickBuy key={user.id} userId={user.id} onWalletRefresh={onWalletRefresh} />;
}

/**
 * Cüzdandaki Fastcoin hızlı satın alma kartı.
 *
 * Eski "Teklifleri gör" şeridinin yerini alır: kullanıcı sohbete girmeden
 * paketi ve ödeme yöntemini seçer, tek dokunuşla ödeme sayfasına gider.
 *
 * Akış:
 *  1) "Hemen satın al" → sipariş sunucuda HEMEN oluşturulur (ödeme bekliyor)
 *     ve kart sipariş panelini gösterir. Sistem siparişi kaydeder; ancak coin
 *     yalnızca ödeme sunucuda onaylandığında (apply_payment_capture) yüklenir.
 *  2) Kart/kripto: güvenli ödeme bağlantısı üretilir, ödeme sayfası açılır.
 *     Sağlayıcı sayfasında e-posta adresi sunucudan otomatik gelir. Sayfa
 *     kapandıktan sonra onay arka planda kovalanır; onay gelince kart
 *     "Ödeme onaylandı"ya döner ve bakiye tazelenir.
 *  3) Banka transferi: sipariş panelinde kopyalanabilir havale bilgileri ve
 *     "Dekontu gönder" (satıcı sohbeti) görünür; ekip onaylayınca coin yüklenir.
 *
 * Sipariş sunucuda açık kaldığı için (awaiting_payment / receipt_sent) ekran
 * kapansa da "ödeme bekliyor" durumu geri gelir. Bakiye artışı görüldüğünde
 * bekleyen sipariş sunucudan doğrulanır.
 */
function FastcoinQuickBuy({
  userId,
  onWalletRefresh,
}: {
  userId: string;
  onWalletRefresh?: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const router = useRouter();
  const money = useSellerMoney();

  const [seller, setSeller] = useState<PublicSeller | null | undefined>(undefined);
  const [offer, setOffer] = useState<SellerOfferPayload | null>(null);
  const [offerStatus, setOfferStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reloadToken, setReloadToken] = useState(0);
  const [packageId, setPackageId] = useState<string | null>(null);
  const [methodKey, setMethodKey] = useState<string | null>(null);
  const [order, setOrder] = useState<SellerOpenOrder | null>(null);
  const [phase, setPhase] = useState<BusyPhase>('idle');
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(null);

  const busyRef = useRef(false);
  const conversationRef = useRef<string | null>(null);
  const pollTokenRef = useRef(0);
  const orderRef = useRef<SellerOpenOrder | null>(null);
  const sellerRef = useRef<PublicSeller | null>(null);
  const offerRef = useRef<SellerOfferPayload | null>(null);
  const lastCoinsRef = useRef<number | null>(null);

  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  useEffect(() => {
    sellerRef.current = seller ?? null;
  }, [seller]);

  const applyOffer = useCallback((nextOffer: SellerOfferPayload) => {
    // Yalnızca banka havalesi satılır: kart ve kripto seçenekleri kullanıcıya
    // gösterilmez. (Açık kalan eski kart/kripto siparişleri sipariş panelinde
    // görünmeye ve ödenmeye devam eder.)
    const normalized: SellerOfferPayload = {
      ...nextOffer,
      methods: nextOffer.methods.filter((item) => item.method === 'bank_transfer'),
    };
    offerRef.current = normalized;
    setOffer(normalized);
    setOfferStatus('ready');
    setPackageId((prev) =>
      prev && normalized.packages.some((pkg) => pkg.id === prev)
        ? prev
        : (normalized.packages[0]?.id ?? null)
    );
    setMethodKey((prev) =>
      prev && normalized.methods.some((item) => item.method === prev)
        ? prev
        : (normalized.methods[0]?.method ?? null)
    );
  }, []);

  // 1) Satıcı + teklif belgesi (paketler, yöntemler)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await listPublicSellers();
        if (!active) return;
        const first = rows[0] ?? null;
        setSeller(first);
        if (!first) {
          setOfferStatus('ready');
          return;
        }
        try {
          const nextOffer = await fetchPublicSellerOffer(first.id);
          if (!active) return;
          if (!nextOffer) {
            setOfferStatus('error');
            return;
          }
          applyOffer(nextOffer);
        } catch {
          if (!active) return;
          // Sessiz tazeleme başarısızsa elimizdeki teklif korunur.
          setOfferStatus((prev) => (prev === 'ready' ? prev : 'error'));
        }
      } catch {
        if (active) setSeller(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, reloadToken, applyOffer]);

  // 2) Açık sipariş: ilk odakta ve ekrana her dönüşte sunucudan tazelenir.
  //    Teklif de odakta sessizce tazelenir; yönetici bir ödeme yöntemini
  //    kapattıysa cüzdana dönüldüğünde kart yeni yöntem listesini gösterir.
  const sellerId = seller?.id ?? null;
  useFocusEffect(
    useCallback(() => {
      if (!sellerId) return undefined;
      let active = true;
      if (offerRef.current) {
        void fetchPublicSellerOffer(sellerId)
          .then((nextOffer) => {
            if (active && nextOffer) applyOffer(nextOffer);
          })
          .catch(() => undefined);
      }
      void fetchMyOpenSellerOrder(sellerId)
        .then((next) => {
          if (!active || !next) return;
          setPackageId(next.order.package.id);
          setMethodKey(next.order.method);
          setOrder((prev) => {
            if (prev) {
              if (prev.order.orderId === next.order.orderId) {
                if (prev.order.status === 'completed' || prev.order.status === 'cancelled') {
                  return prev;
                }
                return next;
              }
              if (prev.order.status === 'awaiting_payment' || prev.order.status === 'receipt_sent') {
                return prev;
              }
            }
            return next;
          });
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [sellerId, applyOffer])
  );

  const refreshWallet = useCallback(() => {
    void fetchCoinWallet()
      .then((wallet) => publishCoinWallet(wallet))
      .catch(() => undefined);
    onWalletRefresh?.();
  }, [onWalletRefresh]);

  const markCompleted = useCallback((orderId: string) => {
    setOrder((prev) =>
      prev && prev.order.orderId === orderId
        ? {
            ...prev,
            order: {
              ...prev.order,
              status: 'completed',
              completedAt: prev.order.completedAt ?? new Date().toISOString(),
              payment: prev.order.payment
                ? { ...prev.order.payment, status: 'paid', checkoutUrl: null }
                : prev.order.payment,
            },
          }
        : prev
    );
  }, []);

  /** Açık siparişi sunucudan tazeler (ödeme durumu değişmiş olabilir). */
  const syncOpenOrder = useCallback(async () => {
    const currentSeller = sellerRef.current;
    if (!currentSeller) return;
    try {
      const next = await fetchMyOpenSellerOrder(currentSeller.id);
      if (!next) return;
      setOrder((prev) => {
        if (!prev || prev.order.orderId !== next.order.orderId) return prev;
        if (prev.order.status === 'completed') return prev;
        return next;
      });
    } catch {
      // sessiz: bir sonraki odakta yeniden denenir
    }
  }, []);

  // 3) Bakiye artınca bekleyen siparişi doğrula: banka transferi ekibin
  //    onayıyla ya da sohbetten yapılan ödemeyle tamamlanmış olabilir.
  useEffect(() => {
    return subscribeCoinWallet((wallet) => {
      const before = lastCoinsRef.current;
      lastCoinsRef.current = wallet.totalCoins;
      if (before === null) return;
      const delta = wallet.totalCoins - before;
      if (delta <= 0) return;
      const pending = orderRef.current;
      if (!pending || pending.order.status === 'completed' || pending.order.status === 'cancelled') {
        return;
      }
      if (delta >= pending.order.package.coins) {
        markCompleted(pending.order.orderId);
        return;
      }
      void syncOpenOrder();
    });
  }, [markCompleted, syncOpenOrder]);

  const openChat = useCallback(
    async (conversationId?: string | null) => {
      const currentSeller = sellerRef.current;
      if (!currentSeller || busyRef.current) return;
      setPhase('chat');
      setNotice(null);
      try {
        const id =
          conversationId && conversationId.length > 0
            ? conversationId
            : conversationRef.current ?? (await startDirectConversation(currentSeller.userId));
        conversationRef.current = id;
        primeChatConversation(userId, {
          id,
          kind: 'direct',
          room: null,
          peer: {
            id: currentSeller.userId,
            username: currentSeller.username ?? '',
            firstName: currentSeller.displayName,
            lastName: null,
            avatarUrl: currentSeller.avatarUrl,
            countryCode: null,
            identityVerified: true,
            identityGender: null,
            language: null,
          },
          online: false,
          lastSeenAt: null,
          unreadCount: 0,
          pinned: false,
          archived: false,
          muted: false,
          lastReadAt: null,
          lastMessageAt: null,
          lastMessagePreview: null,
          lastMessageKind: null,
        });
        router.push({ pathname: '/chat/[id]', params: { id } });
      } catch {
        setNotice({ tone: 'error', text: t('fastcoin.wallet.startFailed') });
      } finally {
        setPhase('idle');
      }
    },
    [router, t, userId]
  );

  /**
   * Açık siparişin ödemesini başlatır ya da var olan bağlantıyı yeniden açar.
   * Kart bilgileri sağlayıcının güvenli sayfasında girilir; e-posta adresi
   * sunucu tarafından otomatik doldurulur. Coin yalnızca sunucu onayında yüklenir.
   */
  const startPaymentFor = useCallback(
    async (target: SellerOpenOrder) => {
      const current = target.order;
      // Panelde sabit ödeme bağlantısı girilmişse sipariş doğrudan bu adrese
      // yönlendirilir; sağlayıcı bağlantısı üretilmez, onay satıcı ekibinden gelir.
      const directLink =
        current.method === 'card' || current.method === 'crypto'
          ? paymentLinkFromDetails(current.details)
          : null;
      if (directLink) {
        busyRef.current = true;
        setNotice(null);
        await presentProviderPage(directLink);
        busyRef.current = false;
        setPhase('idle');
        return;
      }
      const token = pollTokenRef.current + 1;
      pollTokenRef.current = token;
      busyRef.current = true;
      setNotice(null);

      let url: string | null = activeCheckoutUrl(current.payment);
      let paymentId: string | null = url && current.payment ? current.payment.id : null;

      if (!url || !paymentId) {
        setPhase('paying');
        try {
          const start = await startSellerOrderPayment(current.orderId);
          url = start.redirectUrl;
          paymentId = start.paymentId;
          if (url && paymentId) {
            // Bağlantı bilgisi karta yazılır: sayfa kapatılıp geri dönülürse
            // "Şimdi öde" aynı açık bağlantıyı yeniden açar.
            const payment = {
              id: start.paymentId,
              provider: start.provider,
              status: start.status,
              checkoutUrl: url,
              amountMinor: current.package.priceUsdMinor,
              currency: 'USD',
              environment: start.mode,
              expiresAt: null,
            };
            setOrder((prev) =>
              prev && prev.order.orderId === current.orderId
                ? { ...prev, order: { ...prev.order, payment } }
                : prev
            );
          }
        } catch (error) {
          busyRef.current = false;
          setPhase('idle');
          const code = error instanceof ApiError ? error.message : '';
          if (code === 'order_cancelled') {
            // Panel iptal durumunu ve nedenini kendisi gösterir.
            setOrder((prev) =>
              prev && prev.order.orderId === current.orderId
                ? { ...prev, order: { ...prev.order, status: 'cancelled' } }
                : prev
            );
            return;
          }
          if (code === 'order_already_paid') {
            markCompleted(current.orderId);
            refreshWallet();
            return;
          }
          setNotice({ tone: 'error', text: t(linkErrorKey(error)) });
          return;
        }
      }

      if (!url || !paymentId) {
        busyRef.current = false;
        setPhase('idle');
        setNotice({ tone: 'error', text: t('fastcoin.offer.linkFailed') });
        return;
      }

      await presentProviderPage(url);
      busyRef.current = false;
      setPhase('idle');

      // Ödeme sayfası kapandıktan sonra onay arkada kovalanır; kullanıcı
      // beklemeden kartla etkileşebilir. Yeni bir ödeme başlatılırsa eski
      // kuyruk jetonu geçersiz olur.
      const checkingPaymentId = paymentId;
      void pollCheckoutStatus(
        checkingPaymentId,
        { surface: 'wallet', packageCode: current.package.code, coins: current.package.coins },
        {
          onNotice: (next) => {
            if (pollTokenRef.current !== token) return;
            // Başarı onayı onPaid ile işlenir; test ödemesinin bilgisi burada görünür.
            if (next.message === 'wallet.purchaseSuccess') return;
            setNotice({ tone: next.tone, text: t(next.message) });
            if (next.tone === 'error') void syncOpenOrder();
          },
          onPaid: () => {
            if (pollTokenRef.current !== token) return;
            setNotice(null);
            markCompleted(current.orderId);
            refreshWallet();
          },
        }
      );
    },
    [markCompleted, refreshWallet, syncOpenOrder, t]
  );

  const selectedPackage =
    offer?.packages.find((pkg) => pkg.id === packageId) ?? offer?.packages[0] ?? null;
  const selectedMethod =
    offer?.methods.find((item) => item.method === methodKey) ?? offer?.methods[0] ?? null;

  /**
   * "Hemen satın al": siparişi anında oluşturur (sistem satın almayı kaydeder,
   * coin yüklenmez), kart sipariş panelini gösterir; kart/kripto ise ödeme
   * sayfası hemen açılır.
   */
  const buy = useCallback(async () => {
    const currentSeller = sellerRef.current;
    if (busyRef.current || !currentSeller || !selectedPackage || !selectedMethod) return;
    busyRef.current = true;
    setNotice(null);
    setPhase('creating');
    let result: SellerOrderStartResult;
    try {
      let conversationId = conversationRef.current;
      if (!conversationId) {
        conversationId = await startDirectConversation(currentSeller.userId);
        conversationRef.current = conversationId;
      }
      result = await startSellerOrder(
        conversationId,
        selectedPackage.id,
        selectedMethod.method,
        null
      );
    } catch (error) {
      busyRef.current = false;
      setPhase('idle');
      setNotice({
        tone: 'error',
        text:
          error instanceof DataError ? t(error.messageKey) : t('fastcoin.orderFailed'),
      });
      return;
    }
    const payload = result.payload ?? fallbackOrderPayload(result, selectedPackage, selectedMethod);
    const next: SellerOpenOrder = {
      conversationId: result.conversationId,
      sellerId: currentSeller.id,
      order: payload,
    };
    setPackageId(selectedPackage.id);
    setMethodKey(selectedMethod.method);
    setOrder(next);
    if (
      payload.status === 'awaiting_payment' &&
      (payload.method === 'card' || payload.method === 'crypto')
    ) {
      await startPaymentFor(next);
      return;
    }
    busyRef.current = false;
    setPhase('idle');
  }, [selectedMethod, selectedPackage, startPaymentFor, t]);

  const payNowPress = () => {
    if (!order || busyRef.current) return;
    void startPaymentFor(order);
  };

  const retryOffer = () => {
    if (offerStatus === 'loading') return;
    setOfferStatus('loading');
    setReloadToken((value) => value + 1);
  };

  const backToSelection = () => {
    if (order) {
      setPackageId(order.order.package.id);
      setMethodKey(order.order.method);
    }
    setNotice(null);
    setOrder(null);
  };

  if (!seller) return null;

  const title = seller.titleLabel || t('fastcoin.authorizedSeller');
  // Çizim, yalnızca duruma bağlıdır; busyRef yalnızca dokunma yarışına karşı
  // işleyicilerde okunur. Faz değişimi render'ı kendiliğinden kilitler.
  const idle = phase === 'idle';
  const unlocked = idle;
  const orderPayload = order?.order ?? null;
  const orderStatus = orderPayload?.status ?? null;
  const statusMeta = orderStatus ? STATUS_META[orderStatus] : null;
  const isBankOrder = orderPayload?.method === 'bank_transfer';
  const directLink =
    orderPayload && !isBankOrder
      ? paymentLinkFromDetails(orderPayload.details)
      : null;
  const checkoutUrl = orderPayload && !isBankOrder && !directLink ? activeCheckoutUrl(orderPayload.payment) : null;
  const hasPaymentRecord = Boolean(orderPayload?.payment);
  const busyLabel =
    phase === 'creating'
      ? t('fastcoin.quick.preparing')
      : phase === 'paying'
        ? t('fastcoin.order.linkPending')
        : null;

  return (
    <LinearGradient
      colors={[FC.navy, FC.navyMid, FC.navyDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      {/* Satıcı başlığı */}
      <View style={styles.header}>
        <Avatar uri={seller.avatarUrl} name={seller.displayName} size={44} userId={seller.userId} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <AppText variant="heading" color={FC.text} numberOfLines={1} style={{ flexShrink: 1 }}>
              {seller.displayName}
            </AppText>
            <Ionicons name="shield-checkmark" size={15} color={FC.gold} />
          </View>
          <View style={styles.titleChip}>
            <Ionicons name="ribbon" size={11} color={FC.goldSoft} />
            <AppText variant="small" color={FC.goldSoft} style={{ fontWeight: '700' }}>
              {title}
            </AppText>
          </View>
        </View>
        {!order ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('fastcoin.quick.openChat')}
            accessibilityState={{ disabled: !unlocked, busy: phase === 'chat' }}
            disabled={!unlocked}
            hitSlop={8}
            onPress={() => void openChat()}
            style={({ pressed }) => [
              styles.chatIconButton,
              { opacity: unlocked ? (pressed ? 0.75 : 1) : 0.55 },
            ]}
          >
            {phase === 'chat' ? (
              <ActivityIndicator size="small" color={FC.gold} />
            ) : (
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={FC.gold} />
            )}
          </Pressable>
        ) : null}
      </View>

      <AppText variant="caption" color={FC.textSoft}>
        {t('fastcoin.wallet.subtitle')}
      </AppText>

      {!orderPayload ? (
        <View style={styles.discountNote}>
          <Ionicons name="pricetag" size={14} color={FC.green} />
          <AppText variant="caption" color={FC.green} style={{ flex: 1, fontWeight: '700' }}>
            {t('fastcoin.offer.allDiscount')}
          </AppText>
        </View>
      ) : null}

      {orderPayload && order ? (
        orderStatus === 'completed' ? (
          <View style={styles.panel}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="checkmark-circle" size={24} color={FC.green} />
              <View style={{ flex: 1 }}>
                <AppText variant="body" color={FC.text} style={{ fontWeight: '700' }}>
                  {t('fastcoin.quick.paidTitle')}
                </AppText>
                <AppText variant="small" color={FC.textMuted}>
                  {t('fastcoin.order.title', { no: orderPayload.orderNo })}
                </AppText>
              </View>
            </View>
            <AppText variant="caption" color={FC.green}>
              {t('fastcoin.order.completedHint', {
                coins: formatNumber(orderPayload.package.coins),
              })}
            </AppText>
            <GoldButton
              icon="add-circle-outline"
              label={t('fastcoin.quick.buyAgain')}
              onPress={backToSelection}
            />
            <View style={styles.secondaryRow}>
              <GhostButton
                icon="chatbubble-ellipses-outline"
                label={t('fastcoin.quick.openChat')}
                onPress={() => void openChat(order.conversationId)}
              />
            </View>
          </View>
        ) : orderStatus === 'cancelled' ? (
          <View style={styles.panel}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="close-circle" size={24} color={FC.red} />
              <View style={{ flex: 1 }}>
                <AppText variant="body" color={FC.text} style={{ fontWeight: '700' }}>
                  {t('fastcoin.status.cancelled')}
                </AppText>
                <AppText variant="small" color={FC.textMuted}>
                  {t('fastcoin.order.title', { no: orderPayload.orderNo })}
                </AppText>
              </View>
            </View>
            <AppText variant="caption" color={FC.red}>
              {orderPayload.cancelReason
                ? t('fastcoin.order.cancelReason', { reason: orderPayload.cancelReason })
                : t('fastcoin.order.cancelledHint')}
            </AppText>
            {notice ? <NoticeBox tone={notice.tone} text={notice.text} /> : null}
            <GoldButton
              icon="add-circle-outline"
              label={t('fastcoin.quick.buyAgain')}
              onPress={backToSelection}
            />
            <View style={styles.secondaryRow}>
              <GhostButton
                icon="chatbubble-ellipses-outline"
                label={t('fastcoin.quick.openChat')}
                onPress={() => void openChat(order.conversationId)}
              />
            </View>
          </View>
        ) : (
          <View style={styles.panel}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="receipt-outline" size={16} color={FC.gold} />
              <AppText
                variant="body"
                color={FC.text}
                style={{ fontWeight: '700', flex: 1 }}
                numberOfLines={1}
              >
                {t('fastcoin.order.title', { no: orderPayload.orderNo })}
              </AppText>
              {statusMeta ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    borderRadius: radius.full,
                    backgroundColor: statusMeta.bg,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  }}
                >
                  <Ionicons name={statusMeta.icon} size={12} color={statusMeta.fg} />
                  <AppText variant="small" color={statusMeta.fg} style={{ fontWeight: '700' }}>
                    {t(statusMeta.labelKey)}
                  </AppText>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" color={FC.text} style={{ fontWeight: '600' }}>
                  {t('fastcoin.offer.coins', {
                    coins: formatNumber(orderPayload.package.coins),
                  })}
                </AppText>
                <AppText variant="caption" color={FC.textMuted}>
                  {t('fastcoin.order.paymentMethod', {
                    method: methodTitle(orderPayload.method, t),
                  })}
                </AppText>
              </View>
              <AppText variant="heading" color={FC.gold} style={{ fontWeight: '700' }}>
                {money.format(orderPayload.package.priceUsdMinor)}
              </AppText>
            </View>

            {isBankOrder ? (
              <>
                {Object.keys(orderPayload.details).length > 0 ? (
                  <PaymentDetails order={orderPayload} />
                ) : (
                  <AppText variant="caption" color={FC.textSoft}>
                    {t('fastcoin.order.bankDetailsPending')}
                  </AppText>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <Ionicons
                    name="information-circle-outline"
                    size={13}
                    color={FC.textMuted}
                    style={{ marginTop: 1 }}
                  />
                  <AppText variant="small" color={FC.textMuted} style={{ flex: 1 }}>
                    {t('fastcoin.quick.pendingNote')}
                  </AppText>
                </View>
                {notice ? <NoticeBox tone={notice.tone} text={notice.text} /> : null}
                <GoldButton
                  icon="document-text-outline"
                  label={t(
                    orderPayload.status === 'receipt_sent'
                      ? 'fastcoin.quick.openChat'
                      : 'fastcoin.quick.sendReceipt'
                  )}
                  busy={phase === 'chat'}
                  disabled={phase !== 'idle'}
                  onPress={() => void openChat(order.conversationId)}
                />
                <View style={styles.secondaryRow}>
                  <GhostButton
                    label={t('fastcoin.quick.changeSelection')}
                    disabled={!idle}
                    onPress={backToSelection}
                  />
                </View>
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <Ionicons
                    name="information-circle-outline"
                    size={13}
                    color={FC.textMuted}
                    style={{ marginTop: 1 }}
                  />
                  <AppText variant="small" color={FC.textMuted} style={{ flex: 1 }}>
                    {t('fastcoin.quick.pendingNote')}
                  </AppText>
                </View>
                {notice ? <NoticeBox tone={notice.tone} text={notice.text} /> : null}
                <GoldButton
                  icon={checkoutUrl || directLink ? 'card-outline' : 'link-outline'}
                  label={
                    busyLabel ??
                    (checkoutUrl || directLink
                      ? t('fastcoin.order.payNow')
                      : hasPaymentRecord
                        ? t('fastcoin.order.newLink')
                        : t('fastcoin.order.getLink'))
                  }
                  busy={phase === 'paying'}
                  disabled={!idle}
                  onPress={payNowPress}
                />
                <View style={styles.secondaryRow}>
                  <GhostButton
                    icon="chatbubble-ellipses-outline"
                    label={t('fastcoin.quick.openChat')}
                    disabled={!idle}
                    onPress={() => void openChat(order.conversationId)}
                  />
                  <GhostButton
                    label={t('fastcoin.quick.changeSelection')}
                    disabled={!idle}
                    onPress={backToSelection}
                  />
                </View>
              </>
            )}
          </View>
        )
      ) : offerStatus === 'loading' ? (
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: spacing.md }}>
          <ActivityIndicator size="small" color={FC.gold} />
          <AppText variant="small" color={FC.textMuted}>
            {t('fastcoin.quick.loading')}
          </AppText>
        </View>
      ) : offerStatus === 'error' || !offer || offer.packages.length === 0 ? (
        <View style={{ gap: spacing.sm }}>
          <NoticeBox
            tone="error"
            text={t(
              offerStatus === 'error' ? 'fastcoin.quick.loadFailed' : 'fastcoin.offer.unavailable'
            )}
          />
          {offerStatus === 'error' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.retry')}
              onPress={retryOffer}
              style={({ pressed }) => [styles.retryButton, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Ionicons name="refresh" size={14} color={FC.goldSoft} />
              <AppText variant="small" color={FC.goldSoft} style={{ fontWeight: '700' }}>
                {t('common.retry')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <>
          <SectionLabel icon="pricetags" label={t('fastcoin.quick.pickPackage')} />
          <View style={styles.packageGrid}>
            {offer.packages.map((pkg) => {
              const active = pkg.id === selectedPackage?.id;
              const badgeMeta = pkg.badge ? BADGE_META[pkg.badge] : undefined;
              const badgeKey = pkg.badge ? BADGE_KEYS[pkg.badge] : undefined;
              const discount =
                pkg.storeUsdMinor && pkg.storeUsdMinor > pkg.priceUsdMinor
                  ? Math.round((1 - pkg.priceUsdMinor / pkg.storeUsdMinor) * 100)
                  : 0;
              return (
                <Pressable
                  key={pkg.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, disabled: !unlocked }}
                  accessibilityLabel={`${t('fastcoin.offer.coins', {
                    coins: formatNumber(pkg.coins),
                  })} · ${money.format(pkg.priceUsdMinor)}`}
                  disabled={!unlocked}
                  onPress={() => {
                    setPackageId(pkg.id);
                    setNotice(null);
                  }}
                  style={({ pressed }) => [
                    styles.packageTile,
                    {
                      borderColor: active ? FC.gold : FC.optionBorder,
                      backgroundColor: active ? FC.optionActiveBg : FC.optionBg,
                      opacity: !unlocked ? 0.6 : pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={styles.packageTopRow}>
                    <AppText
                      variant="heading"
                      color={FC.text}
                      style={{ fontWeight: '700', flexShrink: 1 }}
                      numberOfLines={1}
                    >
                      {formatNumber(pkg.coins)}
                    </AppText>
                    <AppText variant="small" color={FC.textMuted} numberOfLines={1}>
                      {t('wallet.coinUnit')}
                    </AppText>
                    <View style={{ flex: 1 }} />
                    {badgeMeta && badgeKey ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 2,
                          backgroundColor: badgeMeta.bg,
                          borderRadius: radius.full,
                          paddingHorizontal: 6,
                          paddingVertical: 1.5,
                        }}
                      >
                        <Ionicons name={badgeMeta.icon} size={9} color={badgeMeta.fg} />
                        <AppText
                          variant="small"
                          color={badgeMeta.fg}
                          style={{ fontWeight: '700', fontSize: 9.5 }}
                        >
                          {t(badgeKey)}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    <AppText variant="body" color={FC.gold} style={{ fontWeight: '700' }}>
                      {money.format(pkg.priceUsdMinor)}
                    </AppText>
                    {discount > 0 && pkg.storeUsdMinor ? (
                      <AppText
                        variant="small"
                        color={FC.textMuted}
                        style={{ textDecorationLine: 'line-through' }}
                      >
                        {money.format(pkg.storeUsdMinor)}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <SectionLabel icon="card-outline" label={t('fastcoin.offer.payment')} />
          {selectedMethod ? (
            <View style={styles.bankRow}>
              <View style={styles.bankIcon}>
                <Ionicons
                  name={METHOD_ICONS[selectedMethod.method] ?? 'business-outline'}
                  size={16}
                  color={FC.gold}
                />
              </View>
              <AppText
                variant="body"
                color={FC.text}
                style={{ flex: 1, fontWeight: '700' }}
                numberOfLines={1}
              >
                {methodTitle(selectedMethod.method, t)}
              </AppText>
              <Ionicons name="checkmark-circle" size={18} color={FC.gold} />
            </View>
          ) : (
            <NoticeBox tone="error" text={t('fastcoin.orderUnavailable')} />
          )}

          {notice ? <NoticeBox tone={notice.tone} text={notice.text} /> : null}

          <GoldButton
            label={
              busyLabel ??
              (selectedPackage && selectedMethod
                ? t('fastcoin.quick.payCta', {
                    price: money.format(selectedPackage.priceUsdMinor),
                  })
                : t('fastcoin.offer.unavailable'))
            }
            busy={phase === 'creating' || phase === 'paying'}
            disabled={!unlocked || !selectedPackage || !selectedMethod}
            onPress={() => void buy()}
          />

          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
            <Ionicons
              name="shield-checkmark-outline"
              size={13}
              color={FC.textMuted}
              style={{ marginTop: 1 }}
            />
            <AppText variant="small" color={FC.textMuted} style={{ flex: 1 }}>
              {t('fastcoin.quick.secureNote')}
            </AppText>
          </View>
        </>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    backgroundColor: 'rgba(245, 179, 1, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chatIconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: radius.md,
    backgroundColor: FC.greenSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  panel: {
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: spacing.md,
    gap: spacing.sm,
  },
  packageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  packageTile: {
    flexGrow: 1,
    flexBasis: '46%',
    maxWidth: '49%',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  packageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(245, 179, 1, 0.10)',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  bankIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 179, 1, 0.16)',
  },
  goldButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: radius.md,
    backgroundColor: FC.gold,
    paddingVertical: 13,
    paddingHorizontal: spacing.md,
  },
  ghostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingVertical: 8,
    paddingHorizontal: spacing.sm + 4,
  },
  secondaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
  },
});
