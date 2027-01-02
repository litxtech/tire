import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';
import { RELATION_COLOR } from '@/features/friends/relationMeta';
import { RelationKindSheet } from '@/features/friends/RelationKindSheet';
import { useProfileRelationsState } from '@/features/friends/relationsCache';
import type { ProfileRelation } from '@/features/friends/types';
import { fetchPublicProfileById } from '@/features/profile/api';
import { KindPill, MiniPair } from '@/features/profile/components/ProfileRelations';
import { prefetchPublicProfile, readPublicProfileCache } from '@/features/profile/publicProfileCache';
import type { PublicProfile } from '@/features/profile/types';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';

interface OwnerVisuals {
  character: AvatarCharacterConfig | null;
  avatarUrl: string | null;
  name: string;
}

function relationFullName(item: Pick<ProfileRelation, 'firstName' | 'lastName'>): string {
  return [item.firstName, item.lastName]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(' ');
}

function PartnerCard({
  item,
  owner,
  isDark,
  canEdit,
  onChangeKind,
  onPress,
  onPressIn,
}: {
  item: ProfileRelation;
  owner: OwnerVisuals;
  isDark: boolean;
  canEdit: boolean;
  onChangeKind: () => void;
  onPress: () => void;
  onPressIn: () => void;
}) {
  const { t } = useI18n();
  const fullName = relationFullName(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`@${item.username}`}
      onPressIn={onPressIn}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
    >
      <LinearGradient
        colors={
          isDark
            ? ['rgba(255,22,133,0.20)', 'rgba(124,92,245,0.14)']
            : ['#FFE3F0', '#EFE7FF']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          alignItems: 'center',
          paddingVertical: 12,
          paddingHorizontal: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255,122,184,0.28)' : 'rgba(255,22,133,0.16)',
        }}
      >
        <MiniPair
          height={150}
          left={{ character: owner.character, avatarUrl: owner.avatarUrl, name: owner.name }}
          right={{ character: item.avatarCharacter, avatarUrl: item.avatarUrl, name: item.username }}
        />
        <View style={{ marginTop: 4 }}>
          <KindPill kind="partner" size="lg" />
        </View>
        <AppText numberOfLines={1} style={{ marginTop: 5, fontSize: 12.5, fontWeight: '700' }}>
          @{item.username}
        </AppText>
        {fullName ? (
          <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ marginTop: 1, fontSize: 11 }}>
            {fullName}
          </AppText>
        ) : null}
        {canEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('relations.changeTitle')} · @${item.username}`}
            accessibilityHint={t('relations.changeBody')}
            hitSlop={8}
            onPress={onChangeKind}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 8,
              right: 8,
              width: 32,
              height: 32,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDark ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.78)',
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,22,133,0.18)',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="swap-horizontal" size={17} color={isDark ? '#FFFFFF' : '#FF1685'} />
          </Pressable>
        ) : null}
      </LinearGradient>
    </Pressable>
  );
}

function GridCard({
  item,
  owner,
  canEdit,
  onChangeKind,
  onPress,
  onPressIn,
}: {
  item: ProfileRelation;
  owner: OwnerVisuals;
  canEdit: boolean;
  onChangeKind: () => void;
  onPress: () => void;
  onPressIn: () => void;
}) {
  const { t } = useI18n();
  const fullName = relationFullName(item);
  const tone = RELATION_COLOR[item.kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`@${item.username}`}
      onPressIn={onPressIn}
      onPress={onPress}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: '46%', opacity: pressed ? 0.9 : 1 })}
    >
      <View
        style={{
          alignItems: 'center',
          paddingVertical: 10,
          paddingHorizontal: 6,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
        }}
      >
        <MiniPair
          height={108}
          left={{ character: owner.character, avatarUrl: owner.avatarUrl, name: owner.name }}
          right={{ character: item.avatarCharacter, avatarUrl: item.avatarUrl, name: item.username }}
        />
        <View style={{ marginTop: 2 }}>
          <KindPill kind={item.kind} />
        </View>
        <AppText
          numberOfLines={1}
          style={{ marginTop: 4, fontSize: 12.5, fontWeight: '700', color: colors.text }}
        >
          @{item.username}
        </AppText>
        {fullName ? (
          <AppText
            variant="small"
            color={colors.muted}
            numberOfLines={1}
            style={{ marginTop: 1, fontSize: 10.5 }}
          >
            {fullName}
          </AppText>
        ) : null}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: tone.fg,
          }}
        />
        {canEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('relations.changeTitle')} · @${item.username}`}
            accessibilityHint={t('relations.changeBody')}
            hitSlop={8}
            onPress={onChangeKind}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 6,
              left: 6,
              width: 28,
              height: 28,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="swap-horizontal" size={15} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Profildeki "Dostlar" satırının açtığı temiz sayfa: profil sahibinin kabul
 * edilmiş ilişkileri (sevgili, dost, arkadaş) aynı kart düzeniyle listelenir.
 * Kullanıcı adı veya ad/soyad ile arama yapılır; karşı tarafın profiline
 * bakarken benim de ilişkim olan kişiler (ortak arkadaşlar) en üstte durur.
 */
export default function ProfileRelationsScreen() {
  return (
    <FeatureGuard feature="profile.relations" fallback="/profile">
      <ProfileRelationsScreenInner />
    </FeatureGuard>
  );
}

function ProfileRelationsScreenInner() {
  const { t, isRTL } = useI18n();
  const { mode } = useTheme();
  const isDark = isDarkTheme(mode);
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ userId?: string; name?: string }>();
  const paramUserId = typeof params.userId === 'string' && params.userId ? params.userId : null;
  const paramName = typeof params.name === 'string' && params.name ? params.name : null;
  const targetId = paramUserId ?? user?.id ?? null;
  const isOwn = Boolean(user?.id && targetId === user.id);

  const { items, loading } = useProfileRelationsState(targetId);
  // Ortak arkadaşlar: karşı tarafın profiline bakarken benim ilişkilerimle kesişim.
  const viewerId = !isOwn && user?.id ? user.id : null;
  const viewerRelations = useProfileRelationsState(viewerId);

  const [ownerState, setOwnerState] = useState<{
    userId: string | null;
    profile: PublicProfile | null;
  }>(() => ({
    userId: targetId,
    profile: readPublicProfileCache(targetId)?.profile ?? null,
  }));
  if (ownerState.userId !== targetId) {
    setOwnerState({
      userId: targetId,
      profile: readPublicProfileCache(targetId)?.profile ?? null,
    });
  }
  const owner = ownerState.profile;
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [kindTarget, setKindTarget] = useState<{
    userId: string;
    kind: ProfileRelation['kind'];
    session: number;
  } | null>(null);
  const kindSessionRef = useRef(0);

  /** Yalnızca kendi listende tür değiştirme paneli açılır. */
  const openKindSheet = (item: ProfileRelation) => {
    kindSessionRef.current += 1;
    setNotice(null);
    setKindTarget({ userId: item.userId, kind: item.kind, session: kindSessionRef.current });
  };

  useEffect(() => {
    if (!targetId) return undefined;
    let active = true;
    fetchPublicProfileById(targetId)
      .then((profile) => {
        if (active && profile) setOwnerState({ userId: targetId, profile });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [targetId]);

  const ownerName = owner?.username || paramName || '';
  const ownerVisuals: OwnerVisuals = {
    character: owner?.avatarCharacter ?? null,
    avatarUrl: owner?.avatarUrl ?? null,
    name: ownerName,
  };

  const mutualIds = useMemo(() => {
    if (!viewerId) return new Set<string>();
    return new Set(viewerRelations.items.map((item) => item.userId));
  }, [viewerId, viewerRelations.items]);

  const foldedQuery = query.trim().replace(/^@+/, '').toLocaleLowerCase('tr');
  const matchesQuery = (item: ProfileRelation) => {
    if (!foldedQuery) return true;
    const fullName = relationFullName(item);
    return [item.username, item.firstName ?? '', item.lastName ?? '', fullName].some((value) =>
      value.toLocaleLowerCase('tr').includes(foldedQuery)
    );
  };

  const mutualItems = items.filter((item) => mutualIds.has(item.userId) && matchesQuery(item));
  const restItems = items.filter((item) => !mutualIds.has(item.userId) && matchesQuery(item));
  const restPartners = restItems.filter((item) => item.kind === 'partner');
  const restOthers = restItems.filter((item) => item.kind !== 'partner');
  const hasResults = mutualItems.length + restItems.length > 0;
  const waiting = loading || (Boolean(viewerId) && viewerRelations.loading);

  const openProfile = (item: ProfileRelation) => {
    router.push({ pathname: '/u/[username]', params: { username: item.username, id: item.userId } });
  };
  const prewarmProfile = (item: ProfileRelation) =>
    prefetchPublicProfile({ id: item.userId, username: item.username });

  return (
    <Screen scroll>
      <BackHeader
        title={t('relations.title')}
        subtitle={ownerName ? `@${ownerName}` : t('relations.subtitle')}
      />

      {notice ? (
        <View style={{ marginBottom: spacing.sm }}>
          <Notice tone="success" message={t(notice)} />
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          height: 44,
          paddingHorizontal: spacing.md,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Ionicons name="search-outline" size={18} color={colors.muted} />
        <TextInput
          placeholder={t('relations.searchPlaceholder')}
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={{
            flex: 1,
            fontSize: 15,
            color: colors.text,
            paddingVertical: 0,
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          }}
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('discover.clear')}
            hitSlop={8}
            onPress={() => setQuery('')}
          >
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {waiting ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : items.length === 0 ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="people-outline" size={26} color={colors.muted} />
          </View>
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('relations.empty')}
          </AppText>
        </View>
      ) : !hasResults ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="search-outline" size={26} color={colors.muted} />
          </View>
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('relations.noResults')}
          </AppText>
        </View>
      ) : (
        <View style={{ paddingBottom: spacing.xxl }}>
          {mutualItems.length > 0 ? (
            <View style={{ marginTop: spacing.lg }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: spacing.sm,
                }}
              >
                <Ionicons name="people" size={16} color={colors.muted} />
                <AppText variant="heading" style={{ flex: 1 }}>
                  {t('relations.mutualTitle')}
                </AppText>
                <View
                  style={{
                    minWidth: 24,
                    height: 22,
                    paddingHorizontal: 7,
                    borderRadius: radius.full,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.surface,
                  }}
                >
                  <AppText style={{ fontSize: 11.5, fontWeight: '800' }}>
                    {mutualItems.length}
                  </AppText>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {mutualItems.map((item) => (
                  <GridCard
                    key={`mutual-${item.kind}-${item.userId}`}
                    item={item}
                    owner={ownerVisuals}
                    canEdit={false}
                    onChangeKind={() => undefined}
                    onPressIn={() => prewarmProfile(item)}
                    onPress={() => openProfile(item)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {restPartners.length > 0 ? (
            <View
              style={{
                marginTop: mutualItems.length > 0 ? spacing.lg : spacing.md,
                gap: spacing.md,
              }}
            >
              {restPartners.map((item) => (
                <PartnerCard
                  key={`partner-${item.userId}`}
                  item={item}
                  owner={ownerVisuals}
                  isDark={isDark}
                  canEdit={isOwn}
                  onChangeKind={() => openKindSheet(item)}
                  onPressIn={() => prewarmProfile(item)}
                  onPress={() => openProfile(item)}
                />
              ))}
            </View>
          ) : null}

          {restOthers.length > 0 ? (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: spacing.sm,
                marginTop: spacing.md,
              }}
            >
              {restOthers.map((item) => (
                <GridCard
                  key={`${item.kind}-${item.userId}`}
                  item={item}
                  owner={ownerVisuals}
                  canEdit={isOwn}
                  onChangeKind={() => openKindSheet(item)}
                  onPressIn={() => prewarmProfile(item)}
                  onPress={() => openProfile(item)}
                />
              ))}
            </View>
          ) : null}
        </View>
      )}

      <RelationKindSheet
        visible={kindTarget !== null}
        target={kindTarget}
        onClose={() => setKindTarget(null)}
        onNotice={setNotice}
      />
    </Screen>
  );
}
