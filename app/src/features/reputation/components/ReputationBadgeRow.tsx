import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import type { ReputationTag, UserReputation } from '../types';

const TAG_KEY: Record<ReputationTag, TranslationKey> = {
  polite: 'reputation.tag.polite',
  friendly: 'reputation.tag.friendly',
  good_chat: 'reputation.tag.good_chat',
  funny: 'reputation.tag.funny',
  rude: 'reputation.tag.rude',
  spam: 'reputation.tag.spam',
  fake: 'reputation.tag.fake',
};

const NEGATIVE_TAG_KEYS: readonly TranslationKey[] = [
  'reputation.tag.rude',
  'reputation.tag.spam',
  'reputation.tag.fake',
];

interface ReputationBadgeRowProps {
  reputation: UserReputation;
}

/**
 * Tanıtım kartındaki itibar satırı: cevap verme olasılığı, saygı göstergesi
 * ve (eşik dolduysa) öne çıkan etiketler. Kart koyu cam zeminli olduğu için
 * renkler sabit açık tonlardır; hiç veri yoksa "Yeni üye" rozeti gösterilir.
 */
export const ReputationBadgeRow = memo(function ReputationBadgeRow({
  reputation,
}: ReputationBadgeRowProps) {
  const { t } = useI18n();
  const replyRate = reputation.reply.rate;
  const { pct, verdict, tags } = reputation.respect;
  const hasReply = replyRate !== null;
  const hasRespect = pct !== null && verdict !== null;

  if (!hasReply && !hasRespect) {
    return (
      <View style={styles.row}>
        <View style={styles.chip}>
          <Ionicons name="sparkles-outline" size={12} color="rgba(255,255,255,0.6)" />
          <AppText style={styles.chipTextMuted}>{t('reputation.newMember')}</AppText>
        </View>
      </View>
    );
  }

  const verdictKey: TranslationKey =
    verdict === 'respectful'
      ? 'reputation.respectRespectful'
      : verdict === 'disrespectful'
        ? 'reputation.respectDisrespectful'
        : 'reputation.respectMixed';
  const verdictColor =
    verdict === 'respectful' ? '#4ADE80' : verdict === 'disrespectful' ? '#F87171' : '#FCD34D';
  const verdictBg =
    verdict === 'respectful'
      ? 'rgba(74,222,128,0.16)'
      : verdict === 'disrespectful'
        ? 'rgba(248,113,113,0.16)'
        : 'rgba(252,211,77,0.16)';
  const verdictIcon =
    verdict === 'respectful'
      ? 'shield-checkmark'
      : verdict === 'disrespectful'
        ? 'shield-outline'
        : 'shield-half-outline';

  const breakdown: string[] = [];
  if (reputation.reply.callRate !== null) {
    breakdown.push(t('reputation.callAnswerRate', { pct: reputation.reply.callRate }));
  }
  if (reputation.reply.messageRate !== null) {
    breakdown.push(t('reputation.messageAnswerRate', { pct: reputation.reply.messageRate }));
  }

  // Etiketler yalnız saygı eşiği dolduysa görünür; tek bir olumsuz oy
  // profili etiketle damgalamasın.
  const visibleTags = hasRespect ? tags.slice(0, 3) : [];

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {hasReply ? (
          <View style={styles.chip}>
            <Ionicons name="flash" size={12} color="#FCD34D" />
            <AppText style={styles.chipText}>
              {t('reputation.replyRate', { pct: replyRate ?? 0 })}
            </AppText>
          </View>
        ) : null}
        {hasRespect ? (
          <View style={[styles.chip, { backgroundColor: verdictBg }]}>
            <Ionicons name={verdictIcon} size={12} color={verdictColor} />
            <AppText style={[styles.chipText, { color: verdictColor }]}>
              {t(verdictKey, { pct: pct ?? 0 })}
            </AppText>
          </View>
        ) : null}
      </View>
      {breakdown.length > 0 ? (
        <AppText style={styles.detail}>{breakdown.join(' · ')}</AppText>
      ) : null}
      {visibleTags.length > 0 ? (
        <View style={styles.tagRow}>
          {visibleTags.map((item) => {
            const negative = NEGATIVE_TAG_KEYS.includes(TAG_KEY[item.tag]);
            return (
              <View
                key={item.tag}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: negative
                      ? 'rgba(248,113,113,0.14)'
                      : 'rgba(74,222,128,0.14)',
                  },
                ]}
              >
                <AppText style={[styles.tagText, { color: negative ? '#FCA5A5' : '#86EFAC' }]}>
                  {t(TAG_KEY[item.tag])}
                </AppText>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.13)',
  },
  chipText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.9)',
  },
  chipTextMuted: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
  },
  detail: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.62)',
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: spacing.xs / 2,
  },
  tagChip: {
    height: 22,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: radius.full,
  },
  tagText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '700',
  },
});
