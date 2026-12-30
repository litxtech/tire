import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import type { ChatMessage } from '@/features/messages/types';
import type { TranslationResult } from '@/features/messages/useAutoTranslate';
import { fetchPaymentOrderStatus, startSellerOrderPayment } from '@/features/payments/api';
import { presentProviderPage } from '@/features/payments/checkoutFlow';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { DataError } from '@/services/dataErrors';
import { fetchMySigoId, startSellerOrder } from '../api';
import { detailLabelKey, orderDetailRows, type BankDetailKey } from '../bankDetails';
import { linkErrorKey } from '../linkErrors';
import { isSellerMessageLocalizedFor } from '../localized';
import { paymentLinkFromDetails } from '../paymentLink';
import { useSellerMoney } from '../useSellerMoney';
import type {
  SellerOfferMethod,
  SellerOfferPayload,
  SellerOrderPayment,
  SellerOrderPayload,
  SellerOrderStatus,
  SellerPaymentMethod,
} from '../types';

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
  violet: '#C4B5FD',
  violetSoft: 'rgba(196, 181, 253, 0.22)',
} as const;

const BADGE_META: Record<string, { bg: string; fg: string; icon: IoniconName }> = {
  popular: { bg: FC.amberSoft, fg: FC.amber, icon: 'flame' },
  best_value: { bg: FC.greenSoft, fg: FC.green, icon: 'star' },
  premium: { bg: FC.violetSoft, fg: FC.violet, icon: 'diamond' },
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

const ORDER_STEPS: { labelKey: TranslationKey; icon: IoniconName }[] = [
  { labelKey: 'fastcoin.steps.pay', icon: 'card-outline' },
  { labelKey: 'fastcoin.steps.receipt', icon: 'document-text-outline' },
  { labelKey: 'fastcoin.steps.coins', icon: 'wallet-outline' },
];

/** Kart/kripto (linkle ödenen) siparişlerde dekont adımı yoktur. */
const LINK_ORDER_STEPS: { labelKey: TranslationKey; icon: IoniconName }[] = [
  { labelKey: 'fastcoin.steps.pay', icon: 'card-outline' },
  { labelKey: 'fastcoin.steps.coins', icon: 'wallet-outline' },
];

/** Kart/kripto siparişte ödeme bağlantısı hâlâ açık ve süresi dolmamış mı? */
function activeCheckoutUrl(payment: SellerOrderPayment | null): string | null {
  if (!payment || payment.status !== 'requires_action' || !payment.checkoutUrl) return null;
  if (payment.expiresAt) {
    const expires = new Date(payment.expiresAt).getTime();
    if (Number.isFinite(expires) && expires <= Date.now() + 5000) return null;
  }
  return payment.checkoutUrl;
}

interface SellerOfferMessageProps {
  message: ChatMessage;
  isOwn: boolean;
  translation: string | null;
  translating: boolean;
  /** Karttaki yazıyı görüntüleyenin diline çevirir (üst sağdaki dil düğmesi). */
  onTranslate?: (message: ChatMessage) => Promise<TranslationResult>;
  highlighted?: boolean;
  onLongPress: (message: ChatMessage) => void;
  onPressAvatar?: (message: ChatMessage) => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (message: ChatMessage) => void;
}

/** Panelde varsayılan kalan satıcı unvanları; kartta uygulamanın diline çevrilir. */
const DEFAULT_SELLER_TITLES = new Set([
  'yetkili satıcı',
  'yetkili satici',
  'authorized seller',
  'verified seller',
]);

function methodTitle(method: string, t: (key: TranslationKey) => string): string {
  const key = METHOD_KEYS[method as SellerPaymentMethod];
  return key ? t(key) : method;
}

function NoticeBox({
  tone,
  text,
}: {
  tone: 'success' | 'info' | 'error';
  text: string;
}) {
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

/** Teklif kartı gövdesi: paket seçimi ve yönteme dokununca ödeme başlatma. */
function OfferBody({
  offer,
  conversationId,
  messageId,
  disabled,
}: {
  offer: SellerOfferPayload;
  conversationId: string;
  /** Kartın ait olduğu mesaj; kampanya fiyatı siparişte bu karttan okunur. */
  messageId: string;
  disabled?: boolean;
}) {
  const { t, locale } = useI18n();
  const money = useSellerMoney();
  const [packageId, setPackageId] = useState<string | null>(null);
  const [methodKey, setMethodKey] = useState<string | null>(null);
  // Ödeme yöntemine dokunulunca sipariş ve (kart/kripto ise) ödeme bağlantısı
  // bu yöntem için hazırlanır; işlem sürerken diğer yöntem düğmeleri kilitlenir.
  const [busyMethod, setBusyMethod] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const selectedPackage =
    offer.packages.find((pkg) => pkg.id === packageId) ?? offer.packages[0] ?? null;

  if (!selectedPackage) {
    return (
      <View
        style={{
          borderRadius: radius.md,
          backgroundColor: FC.panelBg,
          borderWidth: 1,
          borderColor: FC.panelBorder,
          padding: spacing.md,
        }}
      >
        <AppText variant="caption" color={FC.textSoft}>
          {t('fastcoin.offer.unavailable')}
        </AppText>
      </View>
    );
  }

  /**
   * Ödeme yöntemine dokunulur dokunulmaz sipariş açılır:
   * - Kart / Kripto: sunucuda ödeme bağlantısı üretilir, güvenli ödeme sayfası
   *   uygulamanın içinde (uygulama içi tarayıcı sayfası) açılır; ödeme
   *   onaylanınca sunucu siparişi tamamlayıp coinleri cüzdana yükler.
   * - Banka transferi: sipariş kartı havale bilgileriyle sohbete düşer, alıcı
   *   dekontu sohbete gönderir, ekip doğrulayınca coinler yüklenir.
   */
  const submit = async (method: SellerOfferMethod) => {
    if (busyMethod || disabled) return;
    setMethodKey(method.method);
    setBusyMethod(method.method);
    setNotice(null);
    try {
      const result = await startSellerOrder(
        conversationId,
        selectedPackage.id,
        method.method,
        messageId
      );
      const tone = result.existing ? 'info' : 'success';
      const online = method.method === 'card' || method.method === 'crypto';
      if (!online) {
        setNotice({
          tone,
          text: t(result.existing ? 'fastcoin.offer.existing' : 'fastcoin.offer.created', {
            orderNo: result.orderNo,
          }),
        });
        return;
      }
      // Panelden sabit ödeme bağlantısı girilmişse sipariş açılır ve bağlantı
      // doğrudan uygulama içi tarayıcıda açılır; sağlayıcı bağlantısı üretilmez.
      const directLink = paymentLinkFromDetails(method.details);
      if (directLink) {
        setNotice({
          tone,
          text: t('fastcoin.offer.directLinkReady', { orderNo: result.orderNo }),
        });
        void presentProviderPage(directLink);
        return;
      }
      // Kart/kripto: sipariş açılır açılmaz ödeme bağlantısı sunucuda
      // hazırlanır ve aynı sohbetteki sipariş kartına yazılır; ödeme
      // sayfası hemen açılır.
      try {
        const start = await startSellerOrderPayment(result.orderId);
        if (start.redirectUrl) {
          setNotice({
            tone,
            text: t('fastcoin.offer.linkReady', { orderNo: result.orderNo }),
          });
          void presentProviderPage(start.redirectUrl);
        } else {
          setNotice({ tone: 'error', text: t('fastcoin.offer.linkFailed') });
        }
      } catch (payError) {
        setNotice({ tone: 'error', text: t(linkErrorKey(payError)) });
      }
    } catch (error) {
      setNotice({
        tone: 'error',
        text: error instanceof DataError ? t(error.messageKey) : t('fastcoin.orderFailed'),
      });
    } finally {
      setBusyMethod(null);
    }
  };

  // Yalnızca banka havalesi satılır: kart ve kripto seçenekleri kullanıcıya
  // gösterilmez (eski açık kart/kripto siparişleri sipariş kartında çalışmaya
  // devam eder).
  const bankMethods = offer.methods.filter((item) => item.method === 'bank_transfer');

  // Kart/kripto seçeneği kalmadığı için footer bilgilerin sohbetteki sipariş
  // kartında geleceğini söyler.
  const hasOnlineMethod = bankMethods.some(
    (item) => item.method === 'card' || item.method === 'crypto'
  );
  // Online yöntemlerden biri panelde girilen sabit bağlantıyla çalışıyorsa
  // alt not otomatik onay değil, dekont onayını anlatır.
  const hasDirectLinkMethod = bankMethods.some(
    (item) =>
      (item.method === 'card' || item.method === 'crypto') &&
      paymentLinkFromDetails(item.details) !== null
  );
  const hasBankDetails = bankMethods.some(
    (item) => item.method === 'bank_transfer' && orderDetailRows(item.details).length > 0
  );

  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          borderRadius: radius.md,
          backgroundColor: FC.greenSoft,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: 7,
        }}
      >
        <Ionicons name="pricetag" size={13} color={FC.green} />
        <AppText variant="caption" color={FC.green} style={{ flex: 1, fontWeight: '700' }}>
          {t('fastcoin.offer.allDiscount')}
        </AppText>
      </View>
      <SectionLabel icon="pricetags" label={t('fastcoin.offer.packages')} />
      <View style={{ gap: 6 }}>
        {offer.packages.map((pkg) => {
          const active = pkg.id === selectedPackage.id;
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
              accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
              accessibilityLabel={t('fastcoin.offer.coins', {
                coins: formatNumberValue(pkg.coins, locale),
              })}
              disabled={disabled}
              onPress={() => {
                setPackageId(pkg.id);
                setNotice(null);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: active ? FC.gold : FC.optionBorder,
                backgroundColor: active ? FC.optionActiveBg : FC.optionBg,
                paddingHorizontal: spacing.sm + 2,
                paddingVertical: spacing.sm,
              }}
            >
              <Ionicons
                name={active ? 'radio-button-on' : 'radio-button-off'}
                size={19}
                color={active ? FC.gold : FC.textMuted}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <AppText variant="body" color={FC.text} style={{ fontWeight: '700' }}>
                    {t('fastcoin.offer.coins', {
                      coins: formatNumberValue(pkg.coins, locale),
                    })}
                  </AppText>
                  {badgeMeta && badgeKey ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        backgroundColor: badgeMeta.bg,
                        borderRadius: radius.full,
                        paddingHorizontal: 7,
                        paddingVertical: 1,
                      }}
                    >
                      <Ionicons name={badgeMeta.icon} size={10} color={badgeMeta.fg} />
                      <AppText variant="small" color={badgeMeta.fg} style={{ fontWeight: '700' }}>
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
                    marginTop: 1,
                  }}
                >
                  <AppText variant="heading" color={FC.gold} style={{ fontWeight: '700' }}>
                    {money.format(pkg.priceUsdMinor)}
                  </AppText>
                  {discount > 0 && pkg.storeUsdMinor ? (
                    <>
                      <AppText
                        variant="caption"
                        color={FC.textMuted}
                        style={{ textDecorationLine: 'line-through' }}
                      >
                        {money.format(pkg.storeUsdMinor)}
                      </AppText>
                      <View
                        style={{
                          backgroundColor: FC.greenSoft,
                          borderRadius: radius.full,
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                        }}
                      >
                        <AppText variant="small" color={FC.green} style={{ fontWeight: '700' }}>
                          {t('fastcoin.offer.discount', { percent: discount })}
                        </AppText>
                      </View>
                    </>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>

      <SectionLabel icon="card-outline" label={t('fastcoin.offer.payment')} />
      {bankMethods.length > 0 ? (
        <View style={{ gap: 6 }}>
          {bankMethods.map((item) => {
            const active = item.method === methodKey;
            const busy = busyMethod === item.method;
            // İşlem sürerken tüm yöntem düğmeleri kilitlenir; çift dokunuş
            // ikinci sipariş veya ikinci ödeme sayfası açmaz.
            const locked = Boolean(disabled) || busyMethod !== null;
            const label = t('fastcoin.offer.payWith', {
              method: methodTitle(item.method, t),
            });
            return (
              <Pressable
                key={item.method}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled: locked, busy, selected: active }}
                disabled={locked}
                onPress={() => void submit(item)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: busy || active ? FC.gold : FC.optionBorder,
                  backgroundColor: busy || active ? FC.optionActiveBg : FC.optionBg,
                  paddingHorizontal: spacing.sm + 2,
                  paddingVertical: 11,
                  opacity: locked && !busy ? 0.55 : 1,
                }}
              >
                <Ionicons
                  name={METHOD_ICONS[item.method] ?? 'wallet-outline'}
                  size={18}
                  color={busy || active ? FC.gold : FC.goldSoft}
                />
                <AppText
                  variant="body"
                  color={FC.text}
                  style={{ flex: 1, fontWeight: '700' }}
                  numberOfLines={1}
                >
                  {busy ? t('fastcoin.offer.processing') : label}
                </AppText>
                {busy ? (
                  <ActivityIndicator size="small" color={FC.gold} />
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={FC.textMuted} />
                )}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <NoticeBox tone="error" text={t('fastcoin.orderUnavailable')} />
      )}

      {notice ? <NoticeBox tone={notice.tone} text={notice.text} /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
        <Ionicons
          name="shield-checkmark-outline"
          size={13}
          color={FC.textMuted}
          style={{ marginTop: 1 }}
        />
        <AppText variant="small" color={FC.textMuted} style={{ flex: 1 }}>
          {t(
            hasOnlineMethod
              ? hasDirectLinkMethod
                ? 'fastcoin.offer.secureLinkDirect'
                : 'fastcoin.offer.secureLink'
              : hasBankDetails
                ? 'fastcoin.offer.secure'
                : 'fastcoin.offer.securePending'
          )}
        </AppText>
      </View>
    </View>
  );
}

/** Sipariş kartı gövdesi: durum, adımlar ve kopyalanabilir ödeme bilgileri. */
function OrderBody({ order, disabled }: { order: SellerOrderPayload; disabled?: boolean }) {
  const { t, locale } = useI18n();
  const money = useSellerMoney();
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [paidLocal, setPaidLocal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    []
  );

  const isLinkOrder = order.method === 'card' || order.method === 'crypto';
  const isOpen = order.status === 'awaiting_payment' || order.status === 'receipt_sent';
  const payment = order.payment;
  // Panelde sabit ödeme bağlantısı girilmişse sipariş bu adresi kullanır;
  // sağlayıcı bağlantısı yoktur ve onay satıcı ekibinden gelir.
  const directLink = isLinkOrder ? paymentLinkFromDetails(order.details) : null;
  const checkoutUrl = isLinkOrder && isOpen && !directLink ? activeCheckoutUrl(payment) : null;
  const paymentPaid = paidLocal || payment?.status === 'paid';

  const statusMeta = STATUS_META[order.status] ?? STATUS_META.awaiting_payment;
  const steps = isLinkOrder && !directLink ? LINK_ORDER_STEPS : ORDER_STEPS;
  const activeStep = directLink
    ? order.status === 'awaiting_payment'
      ? 0
      : order.status === 'receipt_sent'
        ? 1
        : order.status === 'completed'
          ? 2
          : -1
    : isLinkOrder
      ? order.status === 'completed'
        ? 2
        : paymentPaid
          ? 1
          : 0
      : order.status === 'awaiting_payment'
        ? 0
        : order.status === 'receipt_sent'
          ? 1
          : order.status === 'completed'
            ? 2
            : -1;
  const hasDetails = Object.keys(order.details).length > 0;
  const showDetails =
    !isLinkOrder &&
    hasDetails &&
    (order.status === 'awaiting_payment' || order.status === 'receipt_sent');

  // Ödeme bilgileri görünüyorken dekont uyarısı aynı işi görüyor; genel ipucu
  // yalnızca bilgi satırı olmayan siparişlerde kalıyor. Kart/kripto
  // siparişlerinde ipucu ödeme bağlantısının durumunu anlatır.
  let hint: string | null = null;
  if (order.status === 'completed') {
    hint = t('fastcoin.order.completedHint', {
      coins: formatNumberValue(order.package.coins, locale),
    });
  } else if (order.status === 'cancelled') {
    hint = order.cancelReason
      ? t('fastcoin.order.cancelReason', { reason: order.cancelReason })
      : t('fastcoin.order.cancelledHint');
  } else if (isLinkOrder) {
    if (paymentPaid) {
      hint = t('fastcoin.order.payLinkConfirming');
    } else if (directLink) {
      // Sabit bağlantılı sipariş: ödeme sonrası dekont sohbete gelir, ekip onaylar.
      hint = t('fastcoin.order.directLinkHint');
    } else if (
      payment &&
      (payment.status === 'failed' ||
        payment.status === 'cancelled' ||
        payment.status === 'refunded' ||
        payment.status === 'requires_action')
    ) {
      // Geçerli bağlantı yok (süresi dolmuş ya da ödeme başarısız): düğme
      // "yeni bağlantı al" olur.
      hint = t('fastcoin.order.payLinkExpired');
    } else {
      // Açık bağlantı varken "Şimdi öde" düğmesini, bağlantı henüz yokken
      // "Ödeme bağlantısı al" düğmesini anlatır.
      hint = t('fastcoin.order.payLinkHint');
    }
  } else if (showDetails) {
    hint = order.status === 'receipt_sent' ? t('fastcoin.order.receiptHint') : null;
  } else if (!isLinkOrder && !hasDetails && order.status === 'awaiting_payment') {
    // Banka bilgileri panelde henüz girilmemiş: kullanıcıya IBAN'ın sohbette
    // paylaşılacağını açıkça söyle; "dekontu gönder" tek başına kafa karıştırır.
    hint = t('fastcoin.order.bankDetailsPending');
  } else {
    hint =
      order.status === 'awaiting_payment'
        ? t('fastcoin.order.awaitingHint')
        : t('fastcoin.order.receiptHint');
  }

  const copyLink = (url: string) => {
    void Clipboard.setStringAsync(url)
      .then(() => {
        setCopied(true);
        if (copyTimer.current) clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => undefined);
  };

  /**
   * Sağlayıcı ödeme sayfasını açar; kullanıcı geri döndüğünde sunucudan
   * ödeme durumunu doğrular. Ödeme alındıysa sunucu siparişi otomatik
   * tamamlar ve realtime güncelleme kartı "Tamamlandı"ya çevirir.
   */
  const payNow = async (url: string, paymentId: string) => {
    if (checking) return;
    setNotice(null);
    setChecking(true);
    try {
      await presentProviderPage(url);
      const status = await fetchPaymentOrderStatus(paymentId, true);
      if (status.status === 'paid') {
        setPaidLocal(true);
      } else if (
        status.status === 'failed' ||
        status.status === 'cancelled' ||
        status.status === 'refunded'
      ) {
        setNotice({ tone: 'error', text: t('fastcoin.order.payLinkExpired') });
      }
    } catch {
      // Ağ hatasında kart sunucudan gelen güncellemeyle tazelenir.
    } finally {
      setChecking(false);
    }
  };

  /** Panelde girilen sabit ödeme bağlantısını açar; onay satıcı ekibinden gelir. */
  const openDirect = async (url: string) => {
    if (checking) return;
    setNotice(null);
    setChecking(true);
    try {
      await presentProviderPage(url);
    } finally {
      setChecking(false);
    }
  };

  /** Kart/kripto siparişte (yeni) ödeme bağlantısı üretir ve sayfayı açar. */
  const requestLink = async () => {
    if (busy || checking || disabled) return;
    setBusy(true);
    setNotice(null);
    let redirectUrl: string | null = null;
    let paymentId: string | null = null;
    try {
      const start = await startSellerOrderPayment(order.orderId);
      redirectUrl = start.redirectUrl;
      paymentId = start.paymentId;
    } catch (error) {
      setNotice({ tone: 'error', text: t(linkErrorKey(error)) });
      setBusy(false);
      return;
    }
    setBusy(false);
    if (!redirectUrl || !paymentId) {
      setNotice({ tone: 'error', text: t('fastcoin.offer.linkFailed') });
      return;
    }
    await payNow(redirectUrl, paymentId);
  };

  const buttonBusy = busy || checking || Boolean(disabled);

  return (
    <View
      style={{
        borderRadius: radius.md,
        backgroundColor: FC.panelBg,
        borderWidth: 1,
        borderColor: FC.panelBorder,
        padding: spacing.sm + 2,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="receipt-outline" size={16} color={FC.gold} />
        <AppText variant="body" color={FC.text} style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
          {t('fastcoin.order.title', { no: order.orderNo })}
        </AppText>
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
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" color={FC.text} style={{ fontWeight: '600' }}>
            {t('fastcoin.offer.coins', {
              coins: formatNumberValue(order.package.coins, locale),
            })}
          </AppText>
          <AppText variant="caption" color={FC.textMuted}>
            {t('fastcoin.order.paymentMethod', {
              method: methodTitle(order.method, t),
            })}
          </AppText>
        </View>
        <AppText variant="heading" color={FC.gold} style={{ fontWeight: '700' }}>
          {money.format(order.package.priceUsdMinor)}
        </AppText>
      </View>

      {order.status !== 'cancelled' ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {steps.map((step, index) => {
            const done = order.status === 'completed' || index < activeStep;
            const active = order.status !== 'completed' && index === activeStep;
            const color = done ? FC.green : active ? FC.gold : FC.textMuted;
            const bg = done ? FC.greenSoft : active ? FC.optionActiveBg : FC.optionBg;
            return (
              <View
                key={step.labelKey}
                style={{
                  flex: index === steps.length - 1 ? 0 : 1,
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                }}
              >
                <View style={{ alignItems: 'center', gap: 3, minWidth: 52 }}>
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      borderWidth: 1.5,
                      borderColor: color,
                      backgroundColor: bg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={done ? 'checkmark' : step.icon} size={13} color={color} />
                  </View>
                  <AppText
                    variant="small"
                    color={color}
                    style={{ fontWeight: active || done ? '700' : '500' }}
                    numberOfLines={1}
                  >
                    {t(step.labelKey)}
                  </AppText>
                </View>
                {index < steps.length - 1 ? (
                  <View
                    style={{
                      flex: 1,
                      height: 2,
                      borderRadius: 1,
                      marginTop: 12,
                      marginHorizontal: 2,
                      backgroundColor: done ? FC.green : FC.divider,
                    }}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {hint ? (
        <AppText
          variant="caption"
          color={
            order.status === 'completed' || paymentPaid
              ? FC.green
              : order.status === 'cancelled'
                ? FC.red
                : FC.textSoft
          }
        >
          {hint}
        </AppText>
      ) : null}

      {isLinkOrder && isOpen && !paymentPaid ? (
        <View style={{ gap: 6 }}>
          {directLink ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('fastcoin.order.payNow')}
                accessibilityState={{ disabled: buttonBusy, busy: checking }}
                disabled={buttonBusy}
                onPress={() => void openDirect(directLink)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  borderRadius: radius.md,
                  backgroundColor: FC.gold,
                  paddingVertical: 12,
                  paddingHorizontal: spacing.md,
                  opacity: buttonBusy ? 0.65 : 1,
                }}
              >
                {checking ? (
                  <ActivityIndicator size="small" color={FC.goldInk} />
                ) : (
                  <Ionicons name="card-outline" size={16} color={FC.goldInk} />
                )}
                <AppText variant="body" color={FC.goldInk} style={{ fontWeight: '700' }} numberOfLines={1}>
                  {t('fastcoin.order.payNow')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('fastcoin.order.copyLink')}
                accessibilityState={{ disabled: buttonBusy }}
                disabled={buttonBusy}
                onPress={() => copyLink(directLink)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: FC.optionBorder,
                  backgroundColor: copied ? FC.greenSoft : FC.optionBg,
                  paddingVertical: 8,
                  paddingHorizontal: spacing.sm,
                  opacity: buttonBusy ? 0.65 : 1,
                }}
              >
                <Ionicons
                  name={copied ? 'checkmark' : 'link-outline'}
                  size={14}
                  color={copied ? FC.green : FC.goldSoft}
                />
                <AppText
                  variant="small"
                  color={copied ? FC.green : FC.goldSoft}
                  style={{ fontWeight: '700' }}
                  numberOfLines={1}
                >
                  {copied ? t('fastcoin.order.copied') : t('fastcoin.order.copyLink')}
                </AppText>
              </Pressable>
            </>
          ) : checkoutUrl && payment ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('fastcoin.order.payNow')}
                accessibilityState={{ disabled: buttonBusy, busy: checking }}
                disabled={buttonBusy}
                onPress={() => void payNow(checkoutUrl, payment.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  borderRadius: radius.md,
                  backgroundColor: FC.gold,
                  paddingVertical: 12,
                  paddingHorizontal: spacing.md,
                  opacity: buttonBusy ? 0.65 : 1,
                }}
              >
                {checking ? (
                  <ActivityIndicator size="small" color={FC.goldInk} />
                ) : (
                  <Ionicons name="card-outline" size={16} color={FC.goldInk} />
                )}
                <AppText variant="body" color={FC.goldInk} style={{ fontWeight: '700' }} numberOfLines={1}>
                  {checking ? t('fastcoin.order.payLinkChecking') : t('fastcoin.order.payNow')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('fastcoin.order.copyLink')}
                accessibilityState={{ disabled: buttonBusy }}
                disabled={buttonBusy}
                onPress={() => copyLink(checkoutUrl)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: FC.optionBorder,
                  backgroundColor: copied ? FC.greenSoft : FC.optionBg,
                  paddingVertical: 8,
                  paddingHorizontal: spacing.sm,
                  opacity: buttonBusy ? 0.65 : 1,
                }}
              >
                <Ionicons
                  name={copied ? 'checkmark' : 'link-outline'}
                  size={14}
                  color={copied ? FC.green : FC.goldSoft}
                />
                <AppText
                  variant="small"
                  color={copied ? FC.green : FC.goldSoft}
                  style={{ fontWeight: '700' }}
                  numberOfLines={1}
                >
                  {copied ? t('fastcoin.order.copied') : t('fastcoin.order.copyLink')}
                </AppText>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={payment ? t('fastcoin.order.newLink') : t('fastcoin.order.getLink')}
              accessibilityState={{ disabled: buttonBusy, busy: busy || checking }}
              disabled={buttonBusy}
              onPress={() => void requestLink()}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                borderRadius: radius.md,
                backgroundColor: FC.gold,
                paddingVertical: 12,
                paddingHorizontal: spacing.md,
                opacity: buttonBusy ? 0.65 : 1,
              }}
            >
              {busy || checking ? (
                <ActivityIndicator size="small" color={FC.goldInk} />
              ) : (
                <Ionicons name="link-outline" size={16} color={FC.goldInk} />
              )}
              <AppText variant="body" color={FC.goldInk} style={{ fontWeight: '700' }} numberOfLines={1}>
                {busy
                  ? t('fastcoin.order.linkPending')
                  : payment
                    ? t('fastcoin.order.newLink')
                    : t('fastcoin.order.getLink')}
              </AppText>
            </Pressable>
          )}
        </View>
      ) : null}

      {notice ? <NoticeBox tone={notice.tone} text={notice.text} /> : null}

      {showDetails ? <PaymentDetails order={order} /> : null}
    </View>
  );
}

/** Kanonik alana göre satır ikonu; tanınmayan alanlar bilgi simgesiyle çizilir. */
const BANK_ICONS: Record<BankDetailKey, IoniconName> = {
  account_holder_name: 'person-outline',
  iban: 'card-outline',
  account_number: 'wallet-outline',
  ach_routing_number: 'swap-horizontal-outline',
  wire_route_number: 'flash-outline',
  swift_bic: 'globe-outline',
  sort_code: 'list-outline',
  currency: 'cash-outline',
  bank_name: 'business-outline',
  bank_address: 'location-outline',
  bank_region: 'flag-outline',
  account_nickname: 'pricetag-outline',
};

/**
 * Ödeme bilgisi satırları: etiket uygulamanın dilinde gelir, değer
 * seçilebilir ve her satır yanındaki düğmeyle tek dokunuşta kopyalanır.
 * Paneldeki serbest anahtarlar tanınmadığında ham hâliyle gösterilir.
 */
function DetailRows({ details }: { details: Record<string, string> }) {
  const { t, isRTL } = useI18n();
  const rows = useMemo(() => orderDetailRows(details), [details]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    []
  );

  const copy = (key: string, value: string) => {
    void Clipboard.setStringAsync(value)
      .then(() => {
        setCopiedKey(key);
        if (copyTimer.current) clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopiedKey(null), 1600);
      })
      .catch(() => undefined);
  };

  /** Hesap numarası gibi değerler her dilde soldan okunur. */
  const valueStyle = {
    writingDirection: 'ltr' as const,
    textAlign: isRTL ? ('right' as const) : ('left' as const),
  };

  return (
    <>
      {rows.map((row) => {
        const copied = copiedKey === row.key;
        const labelKey = detailLabelKey(row);
        return (
          <View
            key={row.key}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              borderRadius: radius.sm,
              backgroundColor: FC.optionBg,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: 7,
            }}
          >
            <Ionicons
              name={row.canonical ? BANK_ICONS[row.canonical] : 'information-circle-outline'}
              size={15}
              color={copied ? FC.green : FC.gold}
              style={{ width: 17 }}
            />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="small" color={FC.textMuted}>
                {labelKey ? t(labelKey) : row.key}
              </AppText>
              <AppText variant="caption" color={FC.text} selectable style={valueStyle}>
                {row.value}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('fastcoin.order.copy')}
              hitSlop={8}
              onPress={() => copy(row.key, row.value)}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: copied ? FC.greenSoft : FC.optionActiveBg,
              }}
            >
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={15}
                color={copied ? FC.green : FC.goldSoft}
              />
            </Pressable>
          </View>
        );
      })}
    </>
  );
}

/**
 * Ödeme bilgileri bloğu: her satırın yanında kopyalama düğmesi, üstte tek
 * dokunuşla tümünü kopyalama, altta ödemeye yazılacak Sigo ID ve dekont
 * uyarısı. Etiketler uygulamanın dilinde gelir; satıcı panelindeki serbest
 * anahtarlar tanınmadığında ham hâliyle gösterilir.
 */
export function PaymentDetails({ order }: { order: SellerOrderPayload }) {
  const { t, isRTL } = useI18n();
  const { user } = useAuth();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sigoId, setSigoId] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rows = useMemo(() => orderDetailRows(order.details), [order.details]);
  const receiptSent = order.status === 'receipt_sent';
  // Banka açıklamasına yapıştırılacak metin: ürün ifadesi + kullanıcının ID'si.
  const descriptionText = sigoId ? `${t('fastcoin.bank.descriptionPrefix')} ${sigoId}` : null;

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    []
  );

  useEffect(() => {
    const id = user?.id;
    if (!id) return;
    let active = true;
    void fetchMySigoId(id).then((value) => {
      if (active) setSigoId(value);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const copy = (key: string, value: string) => {
    void Clipboard.setStringAsync(value)
      .then(() => {
        setCopiedKey(key);
        if (copyTimer.current) clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopiedKey(null), 1600);
      })
      .catch(() => undefined);
  };

  const copyAll = () => {
    const lines = rows.map((row) => {
      const labelKey = detailLabelKey(row);
      return `${labelKey ? t(labelKey) : row.key}: ${row.value}`;
    });
    if (descriptionText) {
      lines.push(`${t('fastcoin.bank.descriptionLabel')}: ${descriptionText}`);
    }
    copy('__all__', lines.join('\n'));
  };

  /** Hesap numarası gibi değerler her dilde soldan okunur. */
  const valueStyle = {
    writingDirection: 'ltr' as const,
    textAlign: isRTL ? ('right' as const) : ('left' as const),
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <SectionLabel icon="information-circle-outline" label={t('fastcoin.order.details')} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('fastcoin.bank.copyAll')}
          hitSlop={6}
          onPress={copyAll}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            borderRadius: radius.full,
            backgroundColor: copiedKey === '__all__' ? FC.greenSoft : FC.optionActiveBg,
            paddingHorizontal: 9,
            paddingVertical: 5,
          }}
        >
          <Ionicons
            name={copiedKey === '__all__' ? 'checkmark' : 'copy-outline'}
            size={13}
            color={copiedKey === '__all__' ? FC.green : FC.goldSoft}
          />
          <AppText
            variant="small"
            color={copiedKey === '__all__' ? FC.green : FC.goldSoft}
            style={{ fontWeight: '700' }}
            numberOfLines={1}
          >
            {copiedKey === '__all__' ? t('fastcoin.bank.copiedAll') : t('fastcoin.bank.copyAll')}
          </AppText>
        </Pressable>
      </View>

      <DetailRows details={order.details} />

      {descriptionText ? (
        <View
          style={{
            borderRadius: radius.sm,
            borderWidth: 1.5,
            borderColor: FC.border,
            backgroundColor: FC.optionActiveBg,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: spacing.sm,
            gap: 4,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons name="person-circle-outline" size={17} color={FC.gold} style={{ width: 17 }} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="small" color={FC.goldSoft} style={{ fontWeight: '700' }}>
                {t('fastcoin.bank.yourId')}
              </AppText>
              <AppText
                variant="heading"
                color={FC.text}
                selectable
                style={{ ...valueStyle, fontWeight: '800', letterSpacing: 0.4 }}
              >
                {descriptionText}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('fastcoin.order.copy')}
              hitSlop={8}
              onPress={() => copy('__id__', descriptionText)}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: copiedKey === '__id__' ? FC.greenSoft : 'rgba(245, 179, 1, 0.22)',
              }}
            >
              <Ionicons
                name={copiedKey === '__id__' ? 'checkmark' : 'copy-outline'}
                size={15}
                color={copiedKey === '__id__' ? FC.green : FC.goldSoft}
              />
            </Pressable>
          </View>
          <AppText variant="small" color={FC.textSoft}>
            {t('fastcoin.bank.idHint')}
          </AppText>
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: spacing.sm,
          borderRadius: radius.sm,
          backgroundColor: FC.blueSoft,
          paddingHorizontal: spacing.sm + 2,
          paddingVertical: spacing.sm,
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(147, 197, 253, 0.26)',
            marginTop: 1,
          }}
        >
          <Ionicons
            name={receiptSent ? 'checkmark' : 'time-outline'}
            size={13}
            color={FC.blue}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="caption" color={FC.blue} style={{ fontWeight: '700' }}>
            {t('fastcoin.bank.receiptTitle')}
          </AppText>
          <AppText variant="small" color={FC.textSoft}>
            {t(receiptSent ? 'fastcoin.bank.receiptSentBody' : 'fastcoin.bank.receiptBody')}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/**
 * Yetkili satıcı (Fastcoin) sohbet kartı. `seller_offer` alanı teklif paketini
 * (`type: 'offer'`) veya sipariş özetini (`type: 'order'`) taşır; mesaj gövdesi
 * normal metin gibi (otomatik çevirisiyle) kartın üstünde gösterilir.
 */
export const SellerOfferMessage = memo(function SellerOfferMessage({
  message,
  isOwn,
  translation,
  translating,
  onTranslate,
  highlighted,
  onLongPress,
  onPressAvatar,
  selectable,
  selected,
  onToggleSelect,
}: SellerOfferMessageProps) {
  const { t, language, formatTime } = useI18n();
  const offer = message.sellerOffer;
  // Görünüm anahtarı: mesaj ya da uygulama dili değişince çeviri görünürlüğü
  // ve hata durumu kendiliğinden sıfırlanır.
  const viewKey = `${message.id}:${language}`;
  // Çeviri hazır olduğunda otomatik gösterilir; üst sağdaki dil düğmesiyle
  // gizlenip yeniden açılabilir.
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);
  const [manualTranslating, setManualTranslating] = useState(false);
  const [errorState, setErrorState] = useState<{ key: string; keyName: TranslationKey } | null>(
    null
  );

  if (!offer) return null;

  const isOffer = offer.type === 'offer';
  const senderName =
    [message.sender.firstName, message.sender.lastName].filter(Boolean).join(' ').trim() ||
    message.sender.username ||
    'Fastcoin';
  const name = isOffer
    ? offer.sellerName
    : senderName || 'Fastcoin';
  // Varsayılan satıcı unvanı panelde Türkçe saklanır; kartta görüntüleyenin
  // dilinde yazılsın. Satıcının özel unvanı olduğu gibi gösterilir.
  const rawTitle = (isOffer ? offer.sellerTitle : '').trim();
  const title =
    rawTitle && !DEFAULT_SELLER_TITLES.has(rawTitle.toLocaleLowerCase('tr-TR'))
      ? rawTitle
      : t('fastcoin.authorizedSeller');
  const avatarUrl = (isOffer ? offer.sellerAvatarUrl : null) ?? message.sender.avatarUrl ?? null;

  const hasTranslation = Boolean(translation);
  const translateBusy = manualTranslating || translating;
  // Sunucu mesajı zaten görüntüleyenin dilinde yazdıysa çeviri düğmesi
  // gösterilmez; gövde hedef dilde olduğundan LLM'e tekrar gönderilmez.
  const messageLocalized = isSellerMessageLocalizedFor(message, language);
  const canTranslate = Boolean(message.body) && Boolean(onTranslate) && !messageLocalized;
  const showTranslation = hiddenFor !== viewKey;
  // Çeviri orijinal gövdeyle birebir aynıysa (eski otomatik çevirilerden
  // kalma kopyalar) ikinci kez çeviri bloğu çizilmez.
  const bodyTrimmed = (message.body ?? '').trim();
  const translationDiffers =
    hasTranslation && translation !== null && translation.trim() !== bodyTrimmed;
  // Çeviri bloğu yalnızca gerçek çeviri metni geldiğinde çizilir. Beklerken
  // "Çevriliyor…" satırı balonu büyütüp sonra kayboluyordu; ters sohbet
  // listesinde bu, tüm ekranın oynatıyordu. Bekleme bilgisi düğmede durur.
  const translationVisible = showTranslation && !messageLocalized && translationDiffers;
  const showingTranslation = showTranslation && !messageLocalized && translationDiffers;
  // Çeviri gelince eski hata kendiliğinden gizlenir.
  const translateError =
    !hasTranslation && errorState?.key === viewKey ? errorState.keyName : null;

  const pressTranslate = () => {
    if (!canTranslate || translateBusy) return;
    setErrorState(null);
    if (translationDiffers) {
      // Çeviri zaten var: göster/gizle arasında geçiş yap, yeni istek atma.
      setHiddenFor(showTranslation ? viewKey : null);
      return;
    }
    if (!onTranslate) return;
    setManualTranslating(true);
    void onTranslate(message)
      .then((result) => {
        if (result.ok) {
          setHiddenFor(null);
          return;
        }
        setErrorState({
          key: viewKey,
          keyName:
            result.error instanceof DataError
              ? result.error.messageKey
              : 'messages.translateFailed',
        });
      })
      .catch(() => setErrorState({ key: viewKey, keyName: 'messages.translateFailed' }))
      .finally(() => setManualTranslating(false));
  };

  return (
    <View style={{ alignItems: isOwn ? 'flex-end' : 'flex-start', marginTop: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        onLongPress={() => onLongPress(message)}
        onPress={selectable ? () => onToggleSelect?.(message) : undefined}
        delayLongPress={280}
        style={{ width: '92%', maxWidth: 460, borderRadius: radius.lg }}
      >
        <LinearGradient
          colors={[FC.navy, FC.navyMid, FC.navyDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: radius.lg,
            borderWidth: 1.5,
            borderColor: highlighted || selected ? colors.accent : FC.border,
            padding: spacing.md,
            gap: spacing.sm,
            opacity: selectable && !selected ? 0.78 : 1,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Avatar
              uri={avatarUrl}
              name={name}
              size={40}
              userId={message.senderId}
              onPress={onPressAvatar ? () => onPressAvatar(message) : undefined}
            />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <AppText
                  variant="heading"
                  color={FC.text}
                  numberOfLines={1}
                  style={{ flexShrink: 1 }}
                >
                  {name}
                </AppText>
                <Ionicons name="shield-checkmark" size={15} color={FC.gold} />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  alignSelf: 'flex-start',
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: FC.border,
                  backgroundColor: 'rgba(245, 179, 1, 0.16)',
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                }}
              >
                <Ionicons name="ribbon" size={11} color={FC.goldSoft} />
                <AppText variant="small" color={FC.goldSoft} style={{ fontWeight: '700' }}>
                  {title}
                </AppText>
              </View>
            </View>
            {canTranslate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showingTranslation ? t('fastcoin.card.original') : t('fastcoin.card.translate')
                }
                accessibilityState={{ busy: translateBusy, disabled: translateBusy }}
                disabled={translateBusy}
                hitSlop={6}
                onPress={pressTranslate}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  alignSelf: 'flex-start',
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: showingTranslation ? FC.gold : FC.optionBorder,
                  backgroundColor: showingTranslation ? FC.optionActiveBg : FC.optionBg,
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                }}
              >
                {translateBusy ? (
                  <ActivityIndicator size="small" color={FC.goldSoft} />
                ) : (
                  <Ionicons
                    name={showingTranslation ? 'language' : 'language-outline'}
                    size={13}
                    color={showingTranslation ? FC.gold : FC.goldSoft}
                  />
                )}
                <AppText
                  variant="small"
                  color={showingTranslation ? FC.goldSoft : FC.textSoft}
                  style={{ fontWeight: '700' }}
                  numberOfLines={1}
                >
                  {translateBusy
                    ? t('messages.translating')
                    : showingTranslation
                      ? t('fastcoin.card.original')
                      : t('fastcoin.card.translate')}
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {message.body ? (
            <AppText variant="body" color={FC.textSoft}>
              {message.body}
            </AppText>
          ) : null}

          {translationVisible ? (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: FC.divider,
                paddingTop: 6,
                gap: 2,
              }}
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                accessibilityLabel={t('messages.translation')}
              >
                <Ionicons name="checkmark-circle" size={12} color={FC.green} />
                <AppText variant="small" color={FC.green} style={{ fontWeight: '600' }}>
                  {t('messages.translation')}
                </AppText>
              </View>
              <AppText variant="body" color={FC.text}>
                {translation}
              </AppText>
            </View>
          ) : null}

          {translateError ? <NoticeBox tone="error" text={t(translateError)} /> : null}

          {offer.type === 'offer' ? (
            <OfferBody
              offer={offer}
              conversationId={message.conversationId}
              messageId={message.id}
              disabled={selectable}
            />
          ) : (
            <OrderBody order={offer} disabled={selectable} />
          )}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 5,
            }}
          >
            {selectable ? (
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={15}
                color={FC.gold}
              />
            ) : null}
            <AppText variant="small" color={FC.textMuted}>
              {formatTime(message.createdAt)}
            </AppText>
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
});
