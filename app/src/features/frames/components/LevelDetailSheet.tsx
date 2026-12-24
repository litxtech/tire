import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { fetchLevelLadder } from '../api';
import type { AvatarLevel, ProfileLevelInfo, ProfileLevelRef } from '../types';
import { levelVisual, localizedLevelName, LEVEL_LADDER_SIZE } from './LevelBadge';

function StatTile({
  icon,
  label,
  value,
  accent,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        gap: 2,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Ionicons name={icon} size={12} color={accent} />
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText
        variant="heading"
        color={colors.text}
        numberOfLines={1}
        style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}
      >
        {value}
      </AppText>
    </View>
  );
}

/**
 * Ziyaret edilen kullanıcının seviye ayrıntısı. Profil ekranındaki seviye
 * rozetine dokununca açılır; kendi hesabının değil, bakılan hesabın seviyesini,
 * toplam yüklediği coin'i ve merdivendeki yerini gösterir.
 */
export function LevelDetailSheet({
  visible,
  username,
  info,
  onClose,
  onOpenFrames,
}: {
  visible: boolean;
  username: string;
  info: ProfileLevelInfo;
  onClose: () => void;
  /** Kendi profilinde açıldığında çerçeve vitrinine gider; başkasında gösterilmez. */
  onOpenFrames?: () => void;
}) {
  const { t, language, locale } = useI18n();
  const [ladder, setLadder] = useState<AvatarLevel[] | null>(null);
  const [ladderFailed, setLadderFailed] = useState(false);

  useEffect(() => {
    if (!visible || ladder) return;
    let active = true;
    fetchLevelLadder()
      .then((rows) => {
        if (!active) return;
        setLadder(rows);
        setLadderFailed(false);
      })
      .catch(() => {
        if (active) setLadderFailed(true);
      });
    return () => {
      active = false;
    };
  }, [ladder, visible]);

  const dismiss = useCallback(() => onClose(), [onClose]);

  const total = Math.max(0, info.totalPurchasedCoins ?? 0);
  const levels: ProfileLevelRef[] = ladder
    ? ladder
    : ([info.level, info.nextLevel].filter(Boolean) as ProfileLevelRef[]);
  const current =
    info.level ?? [...levels].reverse().find((level) => total >= level.minTotalCoins) ?? null;
  const next =
    info.isMaxLevel
      ? null
      : info.nextLevel ?? levels.find((level) => level.minTotalCoins > total) ?? null;
  const visual = levelVisual(current?.code ?? next?.code);
  const currentName = current ? localizedLevelName(current.name, language) || current.code : null;
  const nextName = next ? localizedLevelName(next.name, language) || next.code : null;
  // Merdiven yüklenemezse bilinen basamak sayısına düşer; konum yine doğrudur.
  const size = Math.max(
    ladder ? ladder.length : LEVEL_LADDER_SIZE,
    current ? Math.round(current.sortOrder / 10) : 0,
    next ? Math.round(next.sortOrder / 10) : 0,
    1
  );
  const reached = current ? Math.min(size, Math.max(1, Math.round(current.sortOrder / 10))) : 0;
  const base = current?.minTotalCoins ?? 0;
  const target = next?.minTotalCoins ?? null;
  const ratio =
    target !== null && target > base ? Math.min(1, Math.max(0, (total - base) / (target - base))) : 1;
  const remaining = target !== null ? Math.max(0, target - total) : 0;
  const isTopTier = reached >= size;
  const formatCoins = (value: number) => formatNumberValue(value, locale);
  const coinUnit = t('wallet.coinUnit');

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={dismiss}>
      <Pressable
        onPress={dismiss}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        style={{ flex: 1, backgroundColor: 'rgba(18,6,14,0.46)', justifyContent: 'flex-end' }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            maxHeight: '86%',
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.sm,
            paddingBottom: spacing.xxl,
            backgroundColor: colors.background,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 42,
              height: 4,
              borderRadius: radius.full,
              backgroundColor: colors.borderStrong,
              marginBottom: spacing.sm,
            }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="heading">{t('frames.detail.title')}</AppText>
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                @{username}
              </AppText>
            </View>
            <Pressable accessibilityRole="button" onPress={dismiss} hitSlop={10}>
              <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.md }}
          >
            <LinearGradient
              colors={visual.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: visual.accent,
                padding: spacing.lg,
                gap: spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: visual.accent,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                  }}
                >
                  <Ionicons name={visual.icon} size={22} color={visual.accent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText
                    color="#FFFFFF"
                    numberOfLines={1}
                    style={{ fontSize: 19, fontWeight: '800' }}
                  >
                    {currentName ?? t('frames.detail.noTier')}
                  </AppText>
                  <AppText
                    color="rgba(255,255,255,0.72)"
                    numberOfLines={2}
                    style={{ fontSize: 12 }}
                  >
                    {current
                      ? info.isMaxLevel || !nextName
                        ? t('frames.detail.maxTier')
                        : t('frames.nextLevel', { level: nextName })
                      : target !== null
                        ? t('frames.detail.unlockAt', {
                            level: nextName ?? '',
                            coins: formatCoins(target),
                          })
                        : t('frames.detail.noTier')}
                  </AppText>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: radius.full,
                    backgroundColor: 'rgba(255,255,255,0.14)',
                  }}
                >
                  <MaterialCommunityIcons
                    name={isTopTier ? 'crown' : 'star-four-points'}
                    size={12}
                    color="#FFE08A"
                  />
                  <AppText
                    color="#FFFFFF"
                    style={{ fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] }}
                  >
                    {reached}/{size}
                  </AppText>
                </View>
              </View>

              <View style={{ gap: 5 }}>
                <View
                  style={{
                    height: 6,
                    borderRadius: radius.full,
                    backgroundColor: 'rgba(255,255,255,0.18)',
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      height: 6,
                      width: `${Math.round(ratio * 100)}%`,
                      borderRadius: radius.full,
                      backgroundColor: visual.accent,
                    }}
                  />
                </View>
                <AppText color="rgba(255,255,255,0.8)" numberOfLines={1} style={{ fontSize: 11.5 }}>
                  {target !== null
                    ? t('frames.levelProgress', {
                        current: formatCoins(total),
                        next: formatCoins(target),
                      })
                    : t('frames.totalPurchased', { coins: formatCoins(total) })}
                </AppText>
              </View>
            </LinearGradient>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <StatTile
                icon="arrow-up-circle-outline"
                label={t('frames.detail.loadedTitle')}
                value={`${formatCoins(total)} ${coinUnit}`}
                accent={visual.accent}
              />
              <StatTile
                icon={next ? 'hourglass-outline' : 'trophy-outline'}
                label={next ? t('frames.detail.remainingTitle') : t('frames.detail.allTiers')}
                value={next ? `${formatCoins(remaining)} ${coinUnit}` : `${reached}/${size}`}
                accent={next ? colors.textSecondary : colors.success}
              />
            </View>

            {levels.length > 0 ? (
              <View style={{ gap: spacing.xs }}>
                <AppText
                  variant="caption"
                  color={colors.muted}
                  style={{ letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 2 }}
                >
                  {t('frames.detail.ladder')}
                </AppText>
                {levels.map((level) => {
                  const reachedTier = total >= level.minTotalCoins;
                  const isCurrent = current?.code === level.code;
                  const isNext = !isCurrent && next?.code === level.code;
                  const tierVisual = levelVisual(level.code);
                  return (
                    <View
                      key={level.code}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                        paddingVertical: spacing.sm,
                        paddingHorizontal: spacing.md,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: isCurrent ? tierVisual.accent : colors.border,
                        backgroundColor: isCurrent ? colors.surface : 'transparent',
                      }}
                    >
                      <Ionicons
                        name={reachedTier ? tierVisual.icon : 'lock-closed-outline'}
                        size={16}
                        color={reachedTier ? tierVisual.accent : colors.muted}
                      />
                      <View style={{ flex: 1, gap: 1, minWidth: 0 }}>
                        <AppText
                          numberOfLines={1}
                          style={{ fontSize: 13.5, fontWeight: isCurrent ? '800' : '600' }}
                        >
                          {localizedLevelName(level.name, language) || level.code}
                        </AppText>
                        {isNext && remaining > 0 ? (
                          <AppText variant="caption" color={tierVisual.accent} numberOfLines={1}>
                            {t('frames.coinsToNext', { coins: formatCoins(remaining) })}
                          </AppText>
                        ) : null}
                      </View>
                      <AppText
                        variant="caption"
                        color={colors.textSecondary}
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {`${formatCoins(level.minTotalCoins)} ${coinUnit}`}
                      </AppText>
                      {isCurrent ? (
                        <AppText
                          variant="caption"
                          color={tierVisual.accent}
                          style={{ fontWeight: '800' }}
                        >
                          {t('frames.detail.current')}
                        </AppText>
                      ) : reachedTier ? (
                        <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                      ) : null}
                    </View>
                  );
                })}
                {ladderFailed && levels.length < 3 ? (
                  <AppText variant="caption" color={colors.muted}>
                    {t('frames.detail.ladderUnavailable')}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            {onOpenFrames ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  onOpenFrames();
                }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: spacing.sm,
                  paddingVertical: spacing.md,
                  borderRadius: radius.full,
                  borderWidth: 1,
                  borderColor: visual.accent,
                  backgroundColor: colors.surface,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Ionicons name="images-outline" size={16} color={visual.accent} />
                <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }}>
                  {t('frames.detail.openStore')}
                </AppText>
              </Pressable>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.sm,
                borderRadius: radius.md,
                padding: spacing.md,
                backgroundColor: colors.surface,
              }}
            >
              <Ionicons name="information-circle-outline" size={15} color={visual.accent} />
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                {t('frames.detail.note')}
              </AppText>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
