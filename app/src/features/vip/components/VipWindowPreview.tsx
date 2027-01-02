import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VipBadge } from '@/components/ui/VipBadge';
import { VipMemberChip } from '@/components/ui/VipMemberChip';
import { useAuth } from '@/contexts/AuthContext';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { readMyProfileCache } from '@/features/profile/myProfileCache';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { VIP_COLORS } from '../vipTheme';
import type { VipLevel } from '../types';
import { VipWindowFrame, VIP_WINDOW_FRAME_PALETTE } from './VipWindowFrame';
import { useI18n, type TranslationKey } from '@/i18n';

const LEVELS: VipLevel[] = ['member', 'silver', 'gold', 'elite'];
const LEVEL_MONTHS: Record<VipLevel, number> = { member: 0, silver: 3, gold: 6, elite: 12 };
type PreviewTab = 'discover' | 'profile';

const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(10,6,18,0.9)'] as const;
const GLOSS_COLORS = ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)'] as const;
const STAGE_COLORS = ['rgba(124,58,237,0.32)', 'rgba(245,196,81,0.10)', 'rgba(10,6,18,0)'] as const;

interface VipWindowPreviewProps {
  level: VipLevel | null;
  isVip: boolean;
  memberMonths?: number;
  coverUrl?: string | null;
}

/**
 * VIP satın alma sayfasındaki canlı pencere önizlemesi: sekmeyle Keşfet kartı
 * ve profil kapağı arasında geçilir, seviyeye dokununca Aurora çerçeve,
 * taç ve kapak tonu anında değişir. Kullanıcının kendi adı/fotoğrafı
 * önbellekte varsa sahnede o kullanılır; VIP olmayanlarda seviyeler kısa bir
 * turla kendiliğinden gezilir.
 */
export function VipWindowPreview({
  level,
  isVip,
  memberMonths = 0,
  coverUrl = null,
}: VipWindowPreviewProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const motion = useDecorativeMotion();
  const reduceMotion = useReduceMotion();
  const mine = readMyProfileCache(user?.id)?.profile ?? null;
  const baseLevel: VipLevel = isVip && level ? level : 'gold';
  const baseKey = `${isVip ? 1 : 0}:${level ?? ''}`;
  // Kullanıcı bir seviyeye dokunduysa el seçimi gösterilir; VIP durumu/seviye
  // değişince (ör. satın alma sonrası) bu seçim kendiliğinden geçersiz olur.
  const [manual, setManual] = useState<{ level: VipLevel; base: string } | null>(null);
  const manualLevel = manual && manual.base === baseKey ? manual.level : null;
  const [cycleIndex, setCycleIndex] = useState(() => LEVELS.indexOf(baseLevel));
  const previewLevel: VipLevel =
    manualLevel ?? (isVip && level ? level : LEVELS[cycleIndex]);
  const [tab, setTab] = useState<PreviewTab>('discover');
  const autoCycle = !isVip && manualLevel === null && motion && !reduceMotion;

  // VIP olmayan ziyaretçide seviyeler sırayla gezilir; dokununca durur.
  useEffect(() => {
    if (!autoCycle) return undefined;
    const timer = setInterval(() => {
      setCycleIndex((current) => (current + 1) % LEVELS.length);
    }, 3400);
    return () => clearInterval(timer);
  }, [autoCycle]);

  const activePalette = VIP_WINDOW_FRAME_PALETTE[previewLevel];
  const displayName =
    mine?.firstName?.trim() ||
    (mine?.username ? `@${mine.username}` : '') ||
    t('vip.level.member');
  const avatarUrl = mine?.avatarUrl ?? null;
  const discoverImage = coverUrl ?? avatarUrl;

  const pickLevel = (next: VipLevel) => {
    setManual({ level: next, base: baseKey });
  };

  const explainRows: { icon: keyof typeof Ionicons.glyphMap; titleKey: TranslationKey; bodyKey: TranslationKey }[] = [
    {
      icon: 'sparkles-outline',
      titleKey: 'vip.window.explainFrameTitle',
      bodyKey: 'vip.window.explainFrameBody',
    },
    {
      icon: 'ribbon-outline',
      titleKey: 'vip.window.explainCrestTitle',
      bodyKey: 'vip.window.explainCrestBody',
    },
    {
      icon: 'color-palette-outline',
      titleKey: 'vip.window.explainThemeTitle',
      bodyKey: 'vip.window.explainThemeBody',
    },
  ];

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={styles.headIcon}>
          <MaterialCommunityIcons name="crown" size={15} color={VIP_COLORS.gold} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="heading" color={VIP_COLORS.text}>
            {t('vip.window.title')}
          </AppText>
          <AppText variant="small" color={VIP_COLORS.textMuted}>
            {t('vip.window.subtitle')}
          </AppText>
        </View>
      </View>

      <View style={styles.tabs}>
        {(['discover', 'profile'] as const).map((item) => {
          const active = tab === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item)}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 9,
                borderRadius: 12,
                backgroundColor: active ? VIP_COLORS.goldSoft : 'transparent',
                borderWidth: 1,
                borderColor: active ? VIP_COLORS.border : 'transparent',
                opacity: pressed ? 0.82 : 1,
              })}
            >
              <Ionicons
                name={item === 'discover' ? 'compass-outline' : 'person-circle-outline'}
                size={15}
                color={active ? VIP_COLORS.gold : VIP_COLORS.textMuted}
              />
              <AppText
                variant="caption"
                color={active ? VIP_COLORS.gold : VIP_COLORS.textSecondary}
                style={{ fontWeight: active ? '800' : '600' }}
              >
                {t(item === 'discover' ? 'vip.window.tabDiscover' : 'vip.window.tabProfile')}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <LinearGradient
        colors={[...STAGE_COLORS]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.stage}
      >
        <VipWindowFrame
          level={previewLevel}
          radius={18}
          thickness={5}
          style={{ width: '66%' }}
        >
          {tab === 'discover' ? (
            <View style={styles.discoverWindow}>
              {discoverImage ? (
                <Image
                  source={{ uri: discoverImage }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : (
                <LinearGradient
                  colors={[activePalette.colors[3], '#150B24']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <LinearGradient
                colors={SCRIM_COLORS}
                locations={[0.35, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <LinearGradient
                colors={GLOSS_COLORS}
                style={styles.windowGloss}
                pointerEvents="none"
              />
              <View style={styles.cornerTopRight} pointerEvents="none">
                <VipBadge size="xs" />
              </View>
              <View style={styles.windowFooter}>
                <AppText
                  variant="caption"
                  color={VIP_COLORS.text}
                  numberOfLines={1}
                  style={{ fontWeight: '800' }}
                >
                  {displayName}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="sparkles" size={10} color={VIP_COLORS.gold} />
                  <AppText
                    variant="small"
                    color={VIP_COLORS.goldSoft}
                    numberOfLines={1}
                    style={{ fontSize: 10 }}
                  >
                    {t('vip.window.cardSubtitle')}
                  </AppText>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.profileWindow}>
              {coverUrl ? (
                <Image
                  source={{ uri: coverUrl }}
                  style={styles.profileCover}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : null}
              <LinearGradient
                colors={[activePalette.colors[0], activePalette.colors[2], 'rgba(10,6,18,0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.profileCover}
              />
              <View style={styles.avatarWrap}>
                <LinearGradient
                  colors={activePalette.colors}
                  locations={activePalette.locations}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.avatarRing,
                    {
                      shadowColor: activePalette.glow,
                      shadowOpacity: 0.65,
                      shadowRadius: 10,
                      shadowOffset: { width: 0, height: 0 },
                    },
                  ]}
                >
                  <View style={styles.avatarInner}>
                    <Avatar uri={avatarUrl} name={displayName} userId={user?.id} size={44} />
                  </View>
                </LinearGradient>
                <View style={[styles.avatarCrest, { backgroundColor: activePalette.crest[0] }]}>
                  <MaterialCommunityIcons
                    name={activePalette.crestIcon}
                    size={9}
                    color={activePalette.crestInk}
                  />
                </View>
              </View>
              <AppText
                variant="caption"
                color={VIP_COLORS.text}
                numberOfLines={1}
                style={{ fontWeight: '800', fontSize: 12 }}
              >
                {displayName}
              </AppText>
              <VipMemberChip
                level={previewLevel}
                months={LEVEL_MONTHS[previewLevel]}
                compact
              />
              <AppText
                variant="small"
                color={VIP_COLORS.textMuted}
                numberOfLines={1}
                style={{ fontSize: 10 }}
              >
                {t('vip.window.profileSubtitle')}
              </AppText>
            </View>
          )}
        </VipWindowFrame>

        <View style={styles.captionPill}>
          <Ionicons
            name={tab === 'discover' ? 'compass-outline' : 'person-outline'}
            size={12}
            color={VIP_COLORS.gold}
          />
          <AppText variant="small" color={VIP_COLORS.textSecondary} style={{ fontWeight: '600' }}>
            {t(tab === 'discover' ? 'vip.window.discoverCaption' : 'vip.window.profileCaption')}
          </AppText>
        </View>
      </LinearGradient>

      <View style={styles.levelsCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="layers-outline" size={14} color={VIP_COLORS.gold} />
          <AppText variant="caption" color={VIP_COLORS.text} style={{ fontWeight: '700', flex: 1 }}>
            {t('vip.window.levelsTitle')}
          </AppText>
          <AppText variant="small" color={VIP_COLORS.textMuted} style={{ fontSize: 10 }}>
            {t('vip.window.previewHint')}
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', gap: 4 }}>
          {LEVELS.map((item) => {
            const palette = VIP_WINDOW_FRAME_PALETTE[item];
            const active = item === previewLevel;
            const isActual = isVip && level === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => pickLevel(item)}
                style={({ pressed }) => ({
                  flex: 1,
                  alignItems: 'center',
                  gap: 4,
                  paddingVertical: 8,
                  paddingHorizontal: 2,
                  borderRadius: 13,
                  borderWidth: 1,
                  borderColor: active ? VIP_COLORS.border : 'transparent',
                  backgroundColor: active ? VIP_COLORS.goldSoft : 'transparent',
                  opacity: pressed ? 0.82 : 1,
                })}
              >
                <View>
                  <LinearGradient
                    colors={palette.colors}
                    locations={palette.locations}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      padding: 2,
                      opacity: active || !isVip || isActual ? 1 : 0.78,
                      shadowColor: palette.glow,
                      shadowOpacity: active ? 0.75 : 0.25,
                      shadowRadius: active ? 9 : 4,
                      shadowOffset: { width: 0, height: 0 },
                    }}
                  >
                    <View style={styles.levelIconInner}>
                      <MaterialCommunityIcons
                        name={palette.crestIcon}
                        size={15}
                        color={palette.gem}
                      />
                    </View>
                  </LinearGradient>
                  {isActual ? (
                    <View style={styles.actualDot}>
                      <Ionicons name="checkmark" size={8} color={VIP_COLORS.goldInk} />
                    </View>
                  ) : null}
                </View>
                <AppText
                  variant="small"
                  color={active ? VIP_COLORS.gold : VIP_COLORS.textSecondary}
                  numberOfLines={1}
                  style={{ fontSize: 10, fontWeight: active ? '800' : '600' }}
                >
                  {t(`vip.level.${item}` as const)}
                </AppText>
                <AppText
                  variant="small"
                  color={VIP_COLORS.textMuted}
                  numberOfLines={1}
                  style={{ fontSize: 9 }}
                >
                  {LEVEL_MONTHS[item] === 0
                    ? t('vip.window.levelsStart')
                    : t('vip.window.months', { count: LEVEL_MONTHS[item] })}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {isVip && level ? (
          <View style={styles.currentRow}>
            <Ionicons name="navigate-circle-outline" size={14} color={VIP_COLORS.gold} />
            <AppText variant="small" color={VIP_COLORS.gold} style={{ fontWeight: '700', flex: 1 }}>
              {t('vip.window.youAreHere')}: {t(`vip.level.${level}` as const)}
              {memberMonths >= 1 ? ` · ${t('vip.tenure.months', { count: memberMonths })}` : ''}
            </AppText>
          </View>
        ) : null}

        <AppText variant="small" color={VIP_COLORS.textMuted}>
          {t('vip.window.levelsNote')}
        </AppText>
      </View>

      <View style={styles.explainCard}>
        {explainRows.map((row, index) => (
          <View
            key={row.titleKey}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 10,
              paddingTop: index === 0 ? 0 : 10,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: 'rgba(255,255,255,0.07)',
            }}
          >
            <View style={styles.explainIcon}>
              <Ionicons name={row.icon} size={14} color={VIP_COLORS.gold} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" color={VIP_COLORS.text} style={{ fontWeight: '800' }}>
                {t(row.titleKey)}
              </AppText>
              <AppText variant="small" color={VIP_COLORS.textMuted}>
                {t(row.bodyKey)}
              </AppText>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: 'rgba(245,196,81,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,196,81,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: VIP_COLORS.borderSoft,
  },
  stage: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: VIP_COLORS.borderSoft,
    paddingHorizontal: 12,
    paddingTop: 22,
    paddingBottom: 14,
    alignItems: 'center',
    gap: 12,
  },
  captionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(10,6,18,0.55)',
    borderWidth: 1,
    borderColor: VIP_COLORS.borderSoft,
  },
  discoverWindow: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#150B24',
    overflow: 'hidden',
  },
  cornerTopRight: {
    position: 'absolute',
    top: 7,
    end: 7,
  },
  windowFooter: {
    position: 'absolute',
    start: 8,
    end: 8,
    bottom: 8,
    gap: 2,
  },
  profileWindow: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: '#150B24',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  profileCover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '52%',
  },
  windowGloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '38%',
  },
  avatarWrap: {
    alignItems: 'center',
  },
  avatarRing: {
    padding: 2.5,
    borderRadius: 999,
  },
  avatarInner: {
    padding: 2,
    borderRadius: 999,
    backgroundColor: '#0B0714',
  },
  avatarCrest: {
    position: 'absolute',
    bottom: -4,
    alignSelf: 'center',
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#0B0714',
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelsCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: VIP_COLORS.borderSoft,
    backgroundColor: VIP_COLORS.surface,
    padding: 10,
    gap: 8,
  },
  levelIconInner: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#0B0714',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actualDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: VIP_COLORS.gold,
    borderWidth: 1.5,
    borderColor: '#0B0714',
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: VIP_COLORS.goldSoft,
    borderWidth: 1,
    borderColor: VIP_COLORS.border,
  },
  explainCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: VIP_COLORS.borderSoft,
    backgroundColor: VIP_COLORS.surface,
    padding: 12,
  },
  explainIcon: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: VIP_COLORS.goldSoft,
    borderWidth: 1,
    borderColor: VIP_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
