import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

/**
 * Telegram paket satış kartı görünümü: Fastcoin teklif kartındaki lacivert +
 * altın palet, kupon/indirim bandı, radyo düğmeli paket satırları ve ödeme
 * düğmesi düzeni VIP paket teklifine uyarlanır. Hem yeni üye satışında hem
 * mevcut VIP üyelere uzatma/yükseltme teklifinde kullanılır.
 */
const FC = {
  navy: '#0B1226',
  navyMid: '#17264F',
  border: 'rgba(245, 179, 1, 0.42)',
  gold: '#F5B301',
  goldSoft: '#FFE08A',
  text: '#FFFFFF',
  textSoft: 'rgba(255, 255, 255, 0.80)',
  textMuted: 'rgba(255, 255, 255, 0.54)',
  divider: 'rgba(255, 255, 255, 0.12)',
  optionBg: 'rgba(255, 255, 255, 0.05)',
  optionBorder: 'rgba(255, 255, 255, 0.14)',
  optionActiveBg: 'rgba(245, 179, 1, 0.14)',
  green: '#4ADE80',
  greenSoft: 'rgba(74, 222, 128, 0.18)',
  amber: '#FCD34D',
  amberSoft: 'rgba(251, 191, 36, 0.2)',
  cardBg: '#0D1734',
} as const;

export interface VipOfferPlan {
  code: string;
  title: string;
  price: string;
  periodLabel: string;
  badgeLabel?: string | null;
  badgeTone?: 'green' | 'amber' | 'violet';
  effectiveMonthly?: string | null;
  discountLabel?: string | null;
  note?: string | null;
}

export interface VipOfferPerk {
  icon: keyof typeof Ionicons.glyphMap;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}

interface VipOfferCardProps {
  isVip: boolean;
  plans: VipOfferPlan[];
  selectedCode: string | null;
  onSelect: (code: string) => void;
  perks: VipOfferPerk[];
  bannerText: string;
  attentionTitle: string;
  attentionBody: string;
  ctaLabel: string;
  busy: boolean;
  canBuy: boolean;
  loading?: boolean;
  emptyText?: string | null;
  unavailableText?: string | null;
  unsupportedText?: string | null;
  onSubscribe: () => void;
}

function SectionLabel({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
      <Ionicons name={icon} size={13} color={FC.gold} />
      <AppText variant="small" color={FC.goldSoft} style={{ fontWeight: '800', letterSpacing: 0.5 }}>
        {label}
      </AppText>
    </View>
  );
}

const BADGE_TONE: Record<'green' | 'amber' | 'violet', { bg: string; fg: string }> = {
  green: { bg: FC.greenSoft, fg: FC.green },
  amber: { bg: FC.amberSoft, fg: FC.amber },
  violet: { bg: 'rgba(196, 181, 253, 0.22)', fg: '#C4B5FD' },
};

export function VipOfferCard({
  isVip,
  plans,
  selectedCode,
  onSelect,
  perks,
  bannerText,
  attentionTitle,
  attentionBody,
  ctaLabel,
  busy,
  canBuy,
  loading = false,
  emptyText,
  unavailableText,
  unsupportedText,
  onSubscribe,
}: VipOfferCardProps) {
  const { t } = useI18n();

  return (
    <View
      style={{
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: FC.border,
        backgroundColor: FC.navy,
        overflow: 'hidden',
      }}
    >
      <LinearGradient
        colors={['#1B2C5C', FC.navy]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={{ padding: spacing.md + 2, gap: spacing.sm }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: FC.border,
              backgroundColor: FC.optionActiveBg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="diamond" size={20} color={FC.gold} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText style={{ fontWeight: '900', fontSize: 17, color: FC.text, letterSpacing: 0.4 }}>
                SIGO <AppText style={{ fontWeight: '900', fontSize: 17, color: FC.gold }}>VIP</AppText>
              </AppText>
              <View
                style={{
                  paddingHorizontal: 7,
                  paddingVertical: 1.5,
                  borderRadius: radius.full,
                  backgroundColor: FC.optionActiveBg,
                  borderWidth: 1,
                  borderColor: FC.border,
                }}
              >
                <AppText style={{ fontSize: 9.5, fontWeight: '800', color: FC.goldSoft }}>
                  {isVip ? t('vip.offer.renewTag') : t('vip.offer.newTag')}
                </AppText>
              </View>
            </View>
            <AppText variant="small" color={FC.textSoft} numberOfLines={1}>
              {isVip ? t('vip.offer.renewSubtitle') : t('vip.offer.headerSubtitle')}
            </AppText>
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 7,
            borderRadius: radius.md,
            backgroundColor: FC.greenSoft,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: 8,
          }}
        >
          <Ionicons name="pricetag" size={14} color={FC.green} />
          <AppText variant="caption" color={FC.green} style={{ flex: 1, fontWeight: '700' }}>
            {bannerText}
          </AppText>
        </View>

        <SectionLabel icon="sparkles" label={t('vip.offer.perksLabel')} />
        <View style={{ gap: 8 }}>
          {perks.map((perk) => (
            <View key={perk.titleKey} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 9,
                  backgroundColor: FC.optionBg,
                  borderWidth: 1,
                  borderColor: FC.divider,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={perk.icon} size={15} color={FC.gold} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="caption" color={FC.text} style={{ fontWeight: '700' }}>
                  {t(perk.titleKey)}
                </AppText>
                <AppText variant="small" color={FC.textMuted}>
                  {t(perk.bodyKey)}
                </AppText>
              </View>
            </View>
          ))}
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 8,
            borderRadius: radius.md,
            backgroundColor: FC.amberSoft,
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: 8,
          }}
        >
          <Ionicons name="flame" size={15} color={FC.amber} style={{ marginTop: 1 }} />
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="caption" color={FC.amber} style={{ fontWeight: '800' }}>
              {attentionTitle}
            </AppText>
            <AppText variant="small" color={FC.goldSoft} style={{ opacity: 0.9 }}>
              {attentionBody}
            </AppText>
          </View>
        </View>

        <SectionLabel icon="pricetags" label={t('vip.offer.packagesLabel')} />

        {loading && plans.length === 0 ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <ActivityIndicator color={FC.gold} />
          </View>
        ) : null}

        {!loading && plans.length === 0 ? (
          <View
            style={{
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: FC.divider,
              backgroundColor: FC.optionBg,
              padding: spacing.md,
            }}
          >
            <AppText variant="small" color={FC.textSoft}>
              {emptyText ?? t('vip.error.productsUnavailable')}
            </AppText>
          </View>
        ) : null}

        {plans.length > 0 ? (
          <View style={{ gap: 6 }}>
            {plans.map((plan) => {
              const active = plan.code === selectedCode;
              const tone = BADGE_TONE[plan.badgeTone ?? 'amber'];
              return (
                <Pressable
                  key={plan.code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelect(plan.code)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: active ? FC.gold : FC.optionBorder,
                    backgroundColor: active ? FC.optionActiveBg : FC.optionBg,
                    paddingHorizontal: spacing.sm + 2,
                    paddingVertical: spacing.sm,
                    opacity: pressed ? 0.9 : 1,
                  })}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={19}
                    color={active ? FC.gold : FC.textMuted}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <AppText variant="body" color={FC.text} style={{ fontWeight: '800' }}>
                        {plan.title}
                      </AppText>
                      {plan.badgeLabel ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                            backgroundColor: tone.bg,
                            borderRadius: radius.full,
                            paddingHorizontal: 7,
                            paddingVertical: 1.5,
                          }}
                        >
                          <Ionicons
                            name={plan.badgeTone === 'green' ? 'star' : 'flame'}
                            size={10}
                            color={tone.fg}
                          />
                          <AppText variant="small" color={tone.fg} style={{ fontWeight: '800' }}>
                            {plan.badgeLabel}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <AppText variant="heading" color={FC.gold} style={{ fontWeight: '800' }}>
                        {plan.price}
                      </AppText>
                      <AppText variant="small" color={FC.textMuted}>
                        {plan.periodLabel}
                      </AppText>
                      {plan.effectiveMonthly ? (
                        <AppText variant="small" color={FC.textSoft}>
                          · {plan.effectiveMonthly}
                        </AppText>
                      ) : null}
                      {plan.discountLabel ? (
                        <View
                          style={{
                            backgroundColor: FC.greenSoft,
                            borderRadius: radius.full,
                            paddingHorizontal: 6,
                            paddingVertical: 1,
                          }}
                        >
                          <AppText variant="small" color={FC.green} style={{ fontWeight: '700' }}>
                            {plan.discountLabel}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    {plan.note ? (
                      <AppText variant="small" color={FC.amber} style={{ fontWeight: '600' }}>
                        {plan.note}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {plans.length > 0 ? (
          <SectionLabel icon="card-outline" label={t('vip.offer.paymentLabel')} />
        ) : null}

        {plans.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canBuy || busy, busy }}
            disabled={!canBuy || busy}
            onPress={onSubscribe}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: FC.gold,
              backgroundColor: busy ? FC.optionActiveBg : FC.cardBg,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: 13,
              opacity: !canBuy || busy ? 0.6 : pressed ? 0.88 : 1,
            })}
          >
            {busy ? (
              <ActivityIndicator size="small" color={FC.gold} />
            ) : (
              <Ionicons name="card-outline" size={18} color={FC.gold} />
            )}
            <AppText variant="body" color={FC.text} style={{ flex: 1, fontWeight: '800' }} numberOfLines={1}>
              {ctaLabel}
            </AppText>
            {!busy ? <Ionicons name="chevron-forward" size={16} color={FC.goldSoft} /> : null}
          </Pressable>
        ) : null}

        {unavailableText ? (
          <AppText variant="small" color={FC.textMuted} style={{ textAlign: 'center' }}>
            {unavailableText}
          </AppText>
        ) : null}

        {unsupportedText ? (
          <AppText variant="small" color={FC.textMuted} style={{ textAlign: 'center' }}>
            {unsupportedText}
          </AppText>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <Ionicons
            name="shield-checkmark-outline"
            size={13}
            color={FC.textMuted}
            style={{ marginTop: 1 }}
          />
          <AppText variant="small" color={FC.textMuted} style={{ flex: 1 }}>
            {t('vip.offer.secureNote')}
          </AppText>
        </View>
      </LinearGradient>
    </View>
  );
}
