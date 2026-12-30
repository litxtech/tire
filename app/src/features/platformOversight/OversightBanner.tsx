import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { OversightOwner } from './api';
import { joinOversightForChat, useOversightState } from './store';

const GRADIENT: [string, string, string] = ['#312E81', '#5B21B6', '#7C3AED'];
const INK = '#FFFFFF';
const INK_SOFT = 'rgba(255,255,255,0.86)';
const INK_MUTED = 'rgba(255,255,255,0.68)';
const GOLD = '#FDE047';
const GOLD_DEEP = '#B45309';

function ownerDisplay(owner: OversightOwner): { name: string; handle: string | null } {
  const full = [owner.firstName, owner.lastName].filter(Boolean).join(' ').trim();
  if (full) return { name: full, handle: owner.username ? `@${owner.username}` : null };
  return { name: owner.username ? `@${owner.username}` : '', handle: null };
}

/**
 * Denetim bannerının görsel gövdesi. Keşfet başlığında canlı kullanılır;
 * yönetici panelindeki önizleme de aynı kartı çizer.
 */
export function OversightBannerCard({
  owner,
  memberCount = 0,
  busy = false,
  onPress,
  style,
}: {
  owner: OversightOwner;
  memberCount?: number;
  busy?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const { name, handle } = ownerDisplay(owner);
  const title = t('discover.platformOversight.title');
  const body = t('discover.platformOversight.body');
  const cta = busy ? t('discover.platformOversight.opening') : t('discover.platformOversight.ask');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${name ? ` · ${name}` : ''}`}
      accessibilityState={{ busy }}
      disabled={busy || !onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null, style]}
    >
      <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* Üstten süzülen cam parlaklığı: kartı derinlikli gösterir. */}
      <LinearGradient
        colors={['rgba(255,255,255,0.20)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0)']}
        locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      {/* Sağ üstte altın hale: "denetimde" vurgusu. */}
      <View pointerEvents="none" style={styles.halo} />

      <View style={styles.topRow}>
        <View style={styles.badgeChip}>
          <Ionicons name="shield-checkmark" size={12} color={GOLD_DEEP} />
          <AppText style={styles.badgeText}>{t('discover.platformOversight.badge')}</AppText>
        </View>
        {memberCount > 0 ? (
          <View style={styles.countChip}>
            <Ionicons name="people" size={11} color={INK_SOFT} />
            <AppText style={styles.countText}>
              {t('discover.platformOversight.roomCount', { count: memberCount })}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.mainRow}>
        <View style={styles.avatarRing}>
          <Avatar uri={owner.avatarUrl} name={name} size={46} userId={owner.id} />
        </View>
        <View style={styles.textCol}>
          <AppText style={styles.title} numberOfLines={1}>
            {title}
          </AppText>
          <View style={styles.nameRow}>
            <AppText style={styles.name} numberOfLines={1}>
              {name}
            </AppText>
            {owner.identityVerified ? (
              <Ionicons name="checkmark-circle" size={14} color="#7DD3FC" />
            ) : null}
            {handle ? (
              <AppText style={styles.handle} numberOfLines={1}>
                {handle}
              </AppText>
            ) : null}
          </View>
          <AppText style={styles.body}>{body}</AppText>
        </View>
      </View>

      <View style={styles.ctaRow}>
        <View style={styles.ctaPill}>
          {busy ? (
            <ActivityIndicator size="small" color="#3B0764" />
          ) : (
            <Ionicons name="chatbubble-ellipses" size={14} color="#3B0764" />
          )}
          <AppText style={styles.ctaText} numberOfLines={1}>
            {cta}
          </AppText>
          {busy ? null : <Ionicons name="arrow-forward" size={13} color="#3B0764" />}
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Keşfet başlığındaki canlı denetim bannerı: mod kapalıyken hiçbir şey çizmez.
 * Dokununca kullanıcı soru odasına katılır ve oda sohbeti açılır.
 */
export function PlatformOversightBanner() {
  const state = useOversightState();
  const router = useRouter();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const open = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const conversationId = await joinOversightForChat();
      router.push({ pathname: '/rooms/[id]', params: { id: conversationId } });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : '';
      const detail = message.includes('room_banned')
        ? t('discover.platformOversight.errorBanned')
        : message.includes('oversight_disabled')
          ? t('discover.platformOversight.errorClosed')
          : message.includes('room_overflow')
            ? t('discover.platformOversight.errorFull')
            : t('discover.platformOversight.errorGeneric');
      Alert.alert(t('discover.platformOversight.errorTitle'), detail);
    } finally {
      setBusy(false);
    }
  }, [busy, router, t]);

  if (!state.enabled || !state.owner) return null;

  return (
    <View style={styles.hostRow}>
      <OversightBannerCard
        owner={state.owner}
        memberCount={state.memberCount}
        busy={busy}
        onPress={() => void open()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hostRow: { marginBottom: spacing.sm },
  card: {
    borderRadius: 18,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.sm + 2,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.38)',
    gap: spacing.sm,
    shadowColor: '#4C1D95',
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pressed: { opacity: 0.94, transform: [{ scale: 0.995 }] },
  halo: {
    position: 'absolute',
    top: -46,
    right: -28,
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: 'rgba(253,224,71,0.16)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: GOLD,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  badgeText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.3, color: GOLD_DEEP },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,10,40,0.32)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  countText: { fontSize: 10.5, fontWeight: '700', color: INK_SOFT },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  avatarRing: {
    borderRadius: 999,
    padding: 2.5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(253,224,71,0.75)',
  },
  textCol: { flex: 1, gap: 1 },
  title: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4, color: 'rgba(255,255,255,0.82)', textTransform: 'uppercase' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontSize: 16.5, fontWeight: '900', color: INK, letterSpacing: -0.2, flexShrink: 1 },
  handle: { fontSize: 12, fontWeight: '600', color: INK_MUTED, flexShrink: 1 },
  body: { fontSize: 12.5, fontWeight: '500', color: INK_SOFT, lineHeight: 17.5, marginTop: 2 },
  ctaRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: INK,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  ctaText: { fontSize: 13, fontWeight: '900', color: '#3B0764', letterSpacing: 0.1 },
});
