import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';
import { CharacterStage } from '@/features/avatarBuilder/components/CharacterStage';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { RELATION_COLOR, RELATION_ICON } from '@/features/friends/relationMeta';
import { useProfileRelations } from '@/features/friends/relationsCache';
import type { RelationKind } from '@/features/friends/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useFeature } from '@/features/featureControls';
import { useI18n, type TranslationKey } from '@/i18n';
import { profileVisuals } from '../profileVisuals';

interface ProfileRelationsProps {
  /** Dostlar sayfası kimin profili için açılacak? */
  userId: string;
  /** Profil sahibinin karakteri (çift kartlarında sol tarafta durur). */
  ownerCharacter?: AvatarCharacterConfig | null;
  ownerAvatarUrl?: string | null;
  ownerName?: string;
}

/** Sevgili rozetindeki minik kalp: hafif nabız animasyonu (hareket azaltma açıksa sabit). */
export function PulsingHeart({ size = 15 }: { size?: number }) {
  const reduceMotion = useReduceMotion();
  const [pulse] = useState(() => new Animated.Value(0));
  // Kalp nabzı yalnızca ekran odaktayken ve uygulama ön plandayken atar (ısınma/pil).
  const foreground = useDecorativeMotion();

  useEffect(() => {
    if (reduceMotion) return;
    if (!foreground) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [foreground, pulse, reduceMotion]);

  return (
    <Animated.View
      style={{
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) }],
      }}
    >
      <Ionicons name="heart" size={size} color="#FF1685" />
    </Animated.View>
  );
}

/** Karttaki tek kişilik figür: karakteri varsa o, yoksa daire fotoğraf/baş harf. */
export function MiniPerson({
  character,
  avatarUrl,
  name,
  height = 112,
}: {
  character?: AvatarCharacterConfig | null;
  avatarUrl?: string | null;
  name: string;
  height?: number;
}) {
  if (character) {
    return <CharacterStage config={character} height={height} animate={false} />;
  }
  return (
    <View
      style={{
        height,
        width: Math.round(height * 0.52),
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingBottom: Math.round(height * 0.125),
      }}
    >
      <Avatar uri={avatarUrl ?? null} name={name} size={Math.round(height * 0.465)} />
    </View>
  );
}

/**
 * İki gerçek karakteri yan yana durduran çift düzeni (kapaktaki gibi): profil
 * sahibinin karakteri solda, diğer kişinin karakteri sağda. Sarılmış hazır
 * görsel yerine iki kullanıcının kendi karakteri çizilir.
 */
export function MiniPair({
  left,
  right,
  height,
}: {
  left: { character?: AvatarCharacterConfig | null; avatarUrl?: string | null; name: string };
  right: { character?: AvatarCharacterConfig | null; avatarUrl?: string | null; name: string };
  height: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' }}>
      <MiniPerson {...left} height={height} />
      <View style={{ marginLeft: -Math.round(height * 0.055) }}>
        <MiniPerson {...right} height={Math.round(height * 0.94)} />
      </View>
    </View>
  );
}

export function KindPill({ kind, size = 'sm' }: { kind: RelationKind; size?: 'sm' | 'lg' }) {
  const { t } = useI18n();
  const tone = RELATION_COLOR[kind];
  const large = size === 'lg';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: large ? 6 : 4,
        paddingHorizontal: large ? 11 : 8,
        paddingVertical: large ? 5 : 3,
        borderRadius: radius.full,
        backgroundColor: tone.bg,
      }}
    >
      {large && kind === 'partner' ? (
        <PulsingHeart />
      ) : (
        <Ionicons name={RELATION_ICON[kind]} size={large ? 15 : 11} color={tone.fg} />
      )}
      <AppText
        style={{
          fontSize: large ? 13.5 : 10.5,
          fontWeight: '800',
          color: tone.fg,
        }}
      >
        {t(`relations.kind.${kind}` as TranslationKey)}
      </AppText>
    </View>
  );
}

/**
 * Profildeki "Dostlar" girişi: kabul edilmiş ilişkiler (arkadaş, dost, sevgili)
 * kapağın altında yer kaplamasın diye kompakt bir satır olarak durur; dokununca
 * temiz bir sayfa açılır (bkz. app/profile/relations.tsx). İlişki yoksa hiç
 * çizilmez.
 */
export function ProfileRelations({
  userId,
  ownerName,
}: ProfileRelationsProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const relationsOn = useFeature('profile.relations');
  // Liste ortak önbellekten gelir: kapağın içindeki çift düzeniyle aynı tur.
  const items = useProfileRelations(userId);

  if (!relationsOn || items.length === 0) return null;

  const openRelations = () => {
    router.push({
      pathname: '/profile/relations',
      params: ownerName ? { userId, name: ownerName } : { userId },
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('relations.title')} · ${t('relations.subtitle')}`}
      onPress={openRelations}
      style={({ pressed }) => ({
        transform: [{ scale: pressed ? 0.985 : 1 }],
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: visual.brandBorder,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          paddingVertical: 10,
        }}
      >
        <LinearGradient
          colors={['#FF3DC8', '#A855F7']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="people" size={18} color="#FFFFFF" />
        </LinearGradient>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText style={{ fontSize: 15, fontWeight: '800' }}>{t('relations.title')}</AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('relations.subtitle')}
          </AppText>
        </View>
        <View
          style={{
            minWidth: 24,
            height: 24,
            paddingHorizontal: 7,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: visual.brandSoft,
          }}
        >
          <AppText style={{ fontSize: 12, fontWeight: '800' }}>{items.length}</AppText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </View>
    </Pressable>
  );
}
