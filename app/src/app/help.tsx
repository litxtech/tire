import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View, type ScrollViewInstance } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { VipBadge } from '@/components/ui/VipBadge';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { formatUsdMinor } from '@/features/coins/packages';
import { fetchMyPurchases, type MyPurchase } from '@/features/payments/api';
import { listMyTickets, type SupportCategory, type SupportTicket } from '@/features/support/api';
import { refreshVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { SUPPORT_CATEGORY_META, SUPPORT_STATUS_META } from '@/features/support/meta';
import { useSupportUnread } from '@/features/support/unread';
import { openWhatsAppSupport } from '@/features/support/whatsapp';
import { openSupportLink, supportLinkDisplay } from '@/features/support/telegram';
import { useSupportChannels } from '@/features/support/SupportChannelsProvider';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

const FAQ_KEYS = [1, 2, 3, 4, 5, 6] as const;

/**
 * Destek Merkezi konuları. Talep kategorileri veritabanındaki mevcut taksonomi
 * korunarak eşlenir: görüntülü görüşme teknik, arkadaşlık/eşleşme diğer konu.
 */
const TOPIC_TILES: {
  category: SupportCategory;
  icon: keyof typeof Ionicons.glyphMap;
  label: TranslationKey;
}[] = [
  { category: 'account', icon: 'person-circle-outline', label: 'support.topic.account' },
  { category: 'payment', icon: 'card-outline', label: 'support.topic.payment' },
  { category: 'technical', icon: 'videocam-outline', label: 'support.topic.call' },
  { category: 'other', icon: 'people-outline', label: 'support.topic.friends' },
  { category: 'abuse', icon: 'shield-checkmark-outline', label: 'support.topic.security' },
];

function TopicTile({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: '48%',
        flexGrow: 0,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        gap: spacing.sm,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: radius.md,
          backgroundColor: SIGO_BRAND.soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={19} color={SIGO_BRAND.primary} />
      </View>
      <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={2}>
        {label}
      </AppText>
    </Pressable>
  );
}

function TicketCard({ ticket, onPress }: { ticket: SupportTicket; onPress: () => void }) {
  const { t, formatDateTime } = useI18n();
  const category = SUPPORT_CATEGORY_META[ticket.category];
  const status = SUPPORT_STATUS_META[ticket.status];

  return (
    <Card onPress={onPress} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.full,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={category.icon} size={19} color={colors.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
            {ticket.subject}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {t(category.label)}
          </AppText>
        </View>
        <Badge label={t(status.label)} tone={status.tone} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="chatbubbles-outline" size={13} color={colors.muted} />
        <AppText variant="small" color={colors.muted}>
          {t('help.messageCount', { count: ticket.messageCount })}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          ·
        </AppText>
        <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
          {t('help.updated', { time: formatDateTime(ticket.lastMessageAt) })}
        </AppText>
        <Ionicons name="chevron-forward" size={14} color={colors.muted} />
      </View>
    </Card>
  );
}

/**
 * Satın alınmış coin paketi kartı. Pakete dokunmak, ödeme kategorisinde bu
 * alışverişin bilgileriyle önceden doldurulmuş bir destek talebi açar.
 */
function PurchaseCard({ purchase, onPress }: { purchase: MyPurchase; onPress: () => void }) {
  const { t, locale, formatDateTime } = useI18n();
  const refunded = purchase.status === 'refunded';
  const name = purchase.packageName || purchase.packageCode || t('support.purchaseFallback');

  return (
    <Card onPress={onPress} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.full,
            backgroundColor: SIGO_BRAND.soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="bag-handle-outline" size={19} color={SIGO_BRAND.primary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {t('support.purchaseCoins', { count: purchase.totalCoins })} ·{' '}
            {formatUsdMinor(purchase.amountMinor, locale)}
          </AppText>
        </View>
        {refunded ? <Badge label={t('support.purchaseRefunded')} tone="warning" /> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="calendar-outline" size={13} color={colors.muted} />
        <AppText variant="small" color={colors.muted}>
          {formatDateTime(purchase.paidAt ?? purchase.createdAt)}
        </AppText>
        <View style={{ flex: 1 }} />
        <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
          {t('support.purchaseAsk')}
        </AppText>
      </View>
    </Card>
  );
}

export default function HelpScreen() {
  return (
    <FeatureGuard feature="help.screen">
      <HelpScreenInner />
    </FeatureGuard>
  );
}

function HelpScreenInner() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { snapshot: vipStatus } = useVipStatusState();
  const supportUnread = useSupportUnread();
  const whatsappOn = useFeature('support.whatsapp');
  const telegramOn = useFeature('support.telegram');
  const supportQuickOn = useFeature('support.quick');
  const guideOn = useFeature('guide.screen');
  const { telegramUrl, whatsappNumber, whatsappDisplay } = useSupportChannels();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [purchases, setPurchases] = useState<MyPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const faqY = useRef(0);
  const ticketsY = useRef(0);

  const scrollTo = useCallback((y: number) => {
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  }, []);

  const openNewTicket = useCallback(
    (category?: SupportCategory) => {
      if (!user) {
        router.push('/login');
        return;
      }
      router.push(
        category ? { pathname: '/help/new', params: { category } } : { pathname: '/help/new' }
      );
    },
    [router, user]
  );

  const openPurchaseTicket = useCallback(
    (purchase: MyPurchase) => {
      if (!user) {
        router.push('/login');
        return;
      }
      router.push({
        pathname: '/help/new',
        params: {
          category: 'payment',
          packageName: purchase.packageName || purchase.packageCode,
          packageCoins: String(purchase.totalCoins),
          packagePrice: formatUsdMinor(purchase.amountMinor, locale),
          purchaseDate: purchase.paidAt ?? purchase.createdAt,
          paymentRef: purchase.id,
        },
      });
    },
    [locale, router, user]
  );

  const load = useCallback(async () => {
    if (!user) {
      setTickets([]);
      setPurchases([]);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [nextTickets, nextPurchases] = await Promise.all([
        listMyTickets(),
        // Paket geçmişi yüklenemezse destek merkezi çalışmaya devam eder.
        fetchMyPurchases().catch(() => [] as MyPurchase[]),
      ]);
      setTickets(nextTickets);
      setPurchases(nextPurchases);
    } catch (err) {
      setError(t(err instanceof DataError ? err.messageKey : 'help.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t, user]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void refreshVipStatus();
      void load();
    }, [load])
  );

  return (
    <Screen scroll scrollRef={scrollRef}>
      <BackHeader title={t('support.title')} fallbackHref="/(tabs)/profile" />

      {vipStatus?.isVip ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            marginBottom: spacing.md,
            padding: spacing.md,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: VIP_COLORS.goldDeep,
            backgroundColor: VIP_COLORS.goldSoft,
          }}
        >
          <VipBadge size="xs" />
          <AppText variant="caption" style={{ flex: 1 }}>
            {t('vip.support.priority')}
          </AppText>
        </View>
      ) : null}

      <LinearGradient
        colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: radius.xl, padding: spacing.xl, overflow: 'hidden', gap: spacing.md }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 140,
            height: 140,
            borderRadius: 70,
            backgroundColor: 'rgba(255,255,255,0.16)',
            top: -48,
            right: -32,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 90,
            height: 90,
            borderRadius: 45,
            backgroundColor: 'rgba(255,255,255,0.1)',
            bottom: -30,
            left: -20,
          }}
        />
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radius.full,
            backgroundColor: 'rgba(255,255,255,0.2)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="chatbubbles-outline" size={22} color="#FFFFFF" />
        </View>
        <AppText variant="title" color="#FFFFFF" style={{ fontSize: 24 }}>
          {t('help.heroTitle')}
        </AppText>
        <AppText variant="caption" color="rgba(255,255,255,0.85)">
          {t('help.heroSubtitle')}
        </AppText>
        {user ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => (supportQuickOn ? router.push('/help/report') : openNewTicket())}
            style={({ pressed }) => ({
              marginTop: spacing.sm,
              height: 44,
              borderRadius: radius.full,
              backgroundColor: '#FFFFFF',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.lg,
              alignSelf: 'flex-start',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="add" size={18} color={SIGO_BRAND.primary} />
            <AppText variant="heading" color={SIGO_BRAND.primary}>
              {t('support.report')}
            </AppText>
          </Pressable>
        ) : null}
      </LinearGradient>

      {guideOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/guide')}
          style={({ pressed }) => ({ marginTop: spacing.lg, opacity: pressed ? 0.9 : 1 })}
        >
          <View
            style={{
              borderRadius: radius.xl,
              padding: spacing.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.full,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="book-outline" size={22} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading">{t('guide.title')}</AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('guide.helpLinkHint')}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </View>
        </Pressable>
      ) : null}

      {whatsappOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('support.whatsappTitle')} · ${whatsappDisplay}`}
        onPress={() => openWhatsAppSupport(t('support.whatsappPrefill'), whatsappNumber)}
        style={({ pressed }) => ({ marginTop: spacing.lg, opacity: pressed ? 0.9 : 1 })}
      >
        <LinearGradient
          colors={['#25D366', '#128C7E']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: radius.xl,
            padding: spacing.lg,
            overflow: 'hidden',
            gap: spacing.md,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: 150,
              height: 150,
              borderRadius: 75,
              backgroundColor: 'rgba(255,255,255,0.14)',
              top: -60,
              right: -40,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: radius.full,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="logo-whatsapp" size={26} color="#25D366" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" color="#FFFFFF">
                {t('support.whatsappTitle')}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.88)">
                {t('support.whatsappSubtitle')}
              </AppText>
            </View>
          </View>

          <AppText variant="title" color="#FFFFFF" style={{ letterSpacing: 0.4 }}>
            {whatsappDisplay}
          </AppText>

          <View
            style={{
              height: 44,
              borderRadius: radius.full,
              backgroundColor: '#FFFFFF',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
            }}
          >
            <Ionicons name="logo-whatsapp" size={18} color="#128C7E" />
            <AppText variant="heading" color="#128C7E">
              {t('support.whatsappAction')}
            </AppText>
          </View>
        </LinearGradient>
      </Pressable>
      ) : null}

      {telegramOn ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('support.telegramTitle')} · ${supportLinkDisplay(telegramUrl)}`}
        onPress={() => openSupportLink(telegramUrl)}
        style={({ pressed }) => ({ marginTop: spacing.lg, opacity: pressed ? 0.9 : 1 })}
      >
        <LinearGradient
          colors={['#2AABEE', '#1D8FD0']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: radius.xl,
            padding: spacing.lg,
            overflow: 'hidden',
            gap: spacing.md,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: 150,
              height: 150,
              borderRadius: 75,
              backgroundColor: 'rgba(255,255,255,0.14)',
              top: -60,
              right: -40,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: radius.full,
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="paper-plane" size={24} color="#229ED9" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading" color="#FFFFFF">
                {t('support.telegramTitle')}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.88)">
                {t('support.telegramSubtitle')}
              </AppText>
            </View>
          </View>

          <AppText variant="title" color="#FFFFFF" style={{ letterSpacing: 0.4 }}>
            {supportLinkDisplay(telegramUrl)}
          </AppText>

          <View
            style={{
              height: 44,
              borderRadius: radius.full,
              backgroundColor: '#FFFFFF',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
            }}
          >
            <Ionicons name="paper-plane" size={18} color="#1D8FD0" />
            <AppText variant="heading" color="#1D8FD0">
              {t('support.telegramAction')}
            </AppText>
          </View>
        </LinearGradient>
      </Pressable>
      ) : null}

      <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
        <Card style={{ padding: 0 }}>
          <View style={{ paddingHorizontal: spacing.lg }}>
            <ListRow
              icon="book-outline"
              iconColor={SIGO_BRAND.primary}
              iconBackground={SIGO_BRAND.soft}
              title={t('support.helpCenter')}
              subtitle={t('support.helpCenterSub')}
              showChevron
              onPress={() => scrollTo(faqY.current)}
            />
          </View>
        </Card>
        <Card style={{ padding: 0 }}>
          <View style={{ paddingHorizontal: spacing.lg }}>
            <ListRow
              icon="chatbox-ellipses-outline"
              iconColor={SIGO_BRAND.primary}
              iconBackground={SIGO_BRAND.soft}
              title={t('support.myTickets')}
              subtitle={t('support.myTicketsSub')}
              right={
                supportUnread > 0 ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: radius.full,
                      backgroundColor: SIGO_BRAND.soft,
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: SIGO_BRAND.primary,
                      }}
                    />
                    <AppText variant="small" color={SIGO_BRAND.primary}>
                      {t('support.newReplies', { count: supportUnread })}
                    </AppText>
                  </View>
                ) : undefined
              }
              showChevron
              onPress={() => {
                if (!user) {
                  router.push('/login');
                  return;
                }
                scrollTo(ticketsY.current);
              }}
            />
          </View>
        </Card>
      </View>

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('support.topicsTitle')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {TOPIC_TILES.map((topic) => (
          <TopicTile
            key={topic.label}
            icon={topic.icon}
            label={t(topic.label)}
            onPress={() => openNewTicket(topic.category)}
          />
        ))}
      </View>

      {purchases.length > 0 ? (
        <View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginTop: spacing.xl,
              marginBottom: spacing.sm,
            }}
          >
            <AppText variant="heading" style={{ flex: 1 }}>
              {t('support.purchasesTitle')}
            </AppText>
            <Ionicons name="bag-check-outline" size={16} color={SIGO_BRAND.primary} />
          </View>
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={{ marginBottom: spacing.sm }}
          >
            {t('support.purchasesSub')}
          </AppText>
          <View style={{ gap: spacing.sm }}>
            {purchases.map((purchase) => (
              <PurchaseCard
                key={purchase.id}
                purchase={purchase}
                onPress={() => openPurchaseTicket(purchase)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View
        onLayout={(event) => {
          faqY.current = event.nativeEvent.layout.y;
        }}
      >
        <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
          {t('help.faqTitle')}
        </AppText>
        <View style={{ gap: spacing.sm }}>
          {FAQ_KEYS.map((index) => {
            const open = expanded === index;
            return (
              <Card key={index} style={{ padding: 0 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  onPress={() => setExpanded(open ? null : index)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.lg,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <AppText variant="body" style={{ flex: 1, fontWeight: '600' }}>
                    {t(`help.faq.q${index}` as TranslationKey)}
                  </AppText>
                  <Ionicons
                    name={open ? 'remove-circle-outline' : 'add-circle-outline'}
                    size={20}
                    color={open ? colors.accent : colors.muted}
                  />
                </Pressable>
                {open ? (
                  <View
                    style={{
                      paddingHorizontal: spacing.lg,
                      paddingBottom: spacing.lg,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                      paddingTop: spacing.md,
                    }}
                  >
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t(`help.faq.a${index}` as TranslationKey)}
                    </AppText>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      </View>

      <View
        onLayout={(event) => {
          ticketsY.current = event.nativeEvent.layout.y;
        }}
      >
        {user ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                marginTop: spacing.xl,
                marginBottom: spacing.sm,
              }}
            >
              <AppText variant="heading" style={{ flex: 1 }}>
                {t('help.ticketsTitle')}
              </AppText>
              {tickets.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openNewTicket()}
                  hitSlop={8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Ionicons name="add" size={16} color={colors.accent} />
                  <AppText variant="caption" color={colors.accent}>
                    {t('help.newTicket')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {error ? (
              <View style={{ gap: spacing.sm }}>
                <Notice tone="error" message={error} />
                <Button label={t('common.retry')} variant="secondary" onPress={() => void load()} />
              </View>
            ) : loading ? (
              <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : tickets.length === 0 ? (
              <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: radius.full,
                    backgroundColor: colors.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="mail-open-outline" size={22} color={colors.accent} />
                </View>
                <AppText variant="body" style={{ fontWeight: '600' }}>
                  {t('help.emptyTitle')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  {t('help.emptyBody')}
                </AppText>
              </Card>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {tickets.map((ticket) => (
                  <TicketCard
                    key={ticket.id}
                    ticket={ticket}
                    onPress={() => router.push(`/help/${ticket.id}`)}
                  />
                ))}
              </View>
            )}
          </>
        ) : (
          <View style={{ marginTop: spacing.xl }}>
            <Notice tone="info" message={t('errors.sessionRequired')} />
          </View>
        )}
      </View>

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
