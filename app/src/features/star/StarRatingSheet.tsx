import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { STAR_GOLD, fetchStarSummary, submitStarRating, toStarError } from './api';
import type { StarSummary } from './types';

type StarIconName = 'star' | 'star-half' | 'star-outline';

function averageIcon(index: number, average: number | null): StarIconName {
  if (average === null) return 'star-outline';
  const diff = average - index;
  if (diff >= 0.75) return 'star';
  if (diff >= 0.25) return 'star-half';
  return 'star-outline';
}

function StarPicker({
  value,
  disabled,
  onChange,
}: {
  value: number | null;
  disabled: boolean;
  onChange: (rating: number) => void;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.pickerRow} accessibilityRole="radiogroup" accessibilityLabel={t('star.yourRating')}>
      {[1, 2, 3, 4, 5].map((rating) => {
        const active = value !== null && rating <= value;
        return (
          <Pressable
            key={rating}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === rating, disabled }}
            accessibilityLabel={`${rating}/5`}
            disabled={disabled}
            hitSlop={4}
            onPress={() => onChange(rating)}
            style={({ pressed }) => ({
              padding: 6,
              opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
            })}
          >
            <Ionicons
              name={active ? 'star' : 'star-outline'}
              size={38}
              color={active ? STAR_GOLD : colors.borderStrong}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

export function StarRatingSheet({
  visible,
  postId,
  isOwner,
  onClose,
  onRated,
}: {
  visible: boolean;
  postId: string;
  isOwner: boolean;
  onClose: () => void;
  onRated: (summary: StarSummary) => void;
}) {
  const { t, formatNumber } = useI18n();
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<StarSummary | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    fetchStarSummary(postId)
      .then((next) => {
        if (!active) return;
        setSummary(next);
        setSelected(next.myRating);
        setError(null);
        setSaved(false);
        setLoading(false);
      })
      .catch((caught) => {
        if (!active) return;
        setError(toStarError(caught, 'star.errors.load').messageKey);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, postId]);

  async function submit() {
    if (!summary || selected === null || submitting) return;
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const next = await submitStarRating(postId, selected);
      setSummary(next);
      setSelected(next.myRating);
      setSaved(true);
      onRated(next);
    } catch (caught) {
      setError(toStarError(caught, 'star.errors.submit').messageKey);
    } finally {
      setSubmitting(false);
    }
  }

  const statusNote: TranslationKey | null = !summary
    ? null
    : !summary.enabled
      ? 'star.disabled'
      : isOwner
        ? 'star.self'
        : summary.myRatingStatus === 'invalid'
          ? 'star.invalidated'
          : !summary.canRate
            ? 'star.cannotRate'
            : null;

  const canSubmit =
    Boolean(summary?.canRate) &&
    selected !== null &&
    selected !== summary?.myRating &&
    !submitting;
  const averageText =
    summary?.average === null || summary?.average === undefined
      ? '—'
      : formatNumber(summary.average, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('star.close')} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.handle} />

          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Ionicons name="star" size={20} color={STAR_GOLD} />
              <AppText variant="heading">{t('star.title')}</AppText>
            </View>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={STAR_GOLD} />
            </View>
          ) : error && !summary ? (
            <View style={styles.loadingBox}>
              <AppText variant="caption" color={colors.danger} style={{ textAlign: 'center' }}>
                {t(error)}
              </AppText>
            </View>
          ) : summary ? (
            <>
              <View style={styles.averageCard}>
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <AppText variant="heading" style={{ fontSize: 34, color: colors.text }}>
                    {averageText}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {summary.ratingCount > 0
                      ? t('star.ratingCount', { count: formatNumber(summary.ratingCount) })
                      : t('star.noRatings')}
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.averageStars} accessibilityLabel={t('star.averageLabel')}>
                    {[0, 1, 2, 3, 4].map((index) => (
                      <Ionicons
                        key={index}
                        name={averageIcon(index, summary.average)}
                        size={22}
                        color={summary.average === null ? colors.borderStrong : STAR_GOLD}
                      />
                    ))}
                  </View>
                  <AppText variant="small" color={colors.textSecondary}>
                    {t('star.subtitle')}
                  </AppText>
                </View>
              </View>

              <View style={styles.pickerBlock}>
                <AppText variant="caption" style={{ fontWeight: '600' }}>
                  {t('star.yourRating')}
                </AppText>
                <StarPicker
                  value={selected}
                  disabled={!summary.canRate || submitting}
                  onChange={(rating) => {
                    setSelected(rating);
                    setSaved(false);
                    setError(null);
                  }}
                />
                <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
                  {selected !== null ? t('star.rated', { rating: selected }) : t('star.tapToRate')}
                </AppText>
              </View>

              {statusNote ? (
                <View style={styles.noteRow}>
                  <Ionicons name="information-circle-outline" size={15} color={colors.muted} />
                  <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
                    {t(statusNote)}
                  </AppText>
                </View>
              ) : null}

              <AppText variant="small" color={colors.muted} style={styles.privacy}>
                {t('star.privacy')}
              </AppText>

              {summary.myRating !== null && summary.canRate ? (
                <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
                  {t('star.updateHint')}
                </AppText>
              ) : null}

              {error ? (
                <AppText variant="small" color={colors.danger} style={{ textAlign: 'center' }}>
                  {t(error)}
                </AppText>
              ) : null}
              {saved ? (
                <AppText variant="small" color={colors.success} style={{ textAlign: 'center' }}>
                  {t('star.saved')}
                </AppText>
              ) : null}

              <Button
                label={summary.myRating !== null ? t('star.update') : t('star.submit')}
                loading={submitting}
                disabled={!canSubmit}
                onPress={() => void submit()}
              />
              <Button label={t('star.close')} variant="secondary" onPress={onClose} />
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    marginBottom: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingBox: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  averageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  averageStars: {
    flexDirection: 'row',
    gap: 2,
  },
  pickerBlock: {
    alignItems: 'center',
    gap: 6,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  privacy: {
    textAlign: 'center',
  },
}));
