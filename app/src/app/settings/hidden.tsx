import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useHiddenDiscoverUsers } from '@/features/discover/adminHiddenUsers';
import { useHiddenFeedWindows } from '@/features/feed/adminAccess';
import { FeatureGuard } from '@/features/featureControls';
import { useI18n } from '@/i18n';

function RestoreButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.restoreButton, pressed ? { opacity: 0.75 } : null]}
    >
      <Ionicons name="eye-outline" size={15} color={colors.accent} />
      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function RestoreAllButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.restoreAll, pressed ? { opacity: 0.7 } : null]}
    >
      <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function HiddenScreenInner() {
  const { t } = useI18n();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const {
    entries: hiddenPeople,
    restoreUser,
    restoreAll: restoreAllPeople,
  } = useHiddenDiscoverUsers(userId);
  const {
    entries: hiddenPosts,
    restoreWindow,
    restoreAll: restoreAllPosts,
  } = useHiddenFeedWindows(userId);
  const unknownUser = t('common.user').toLocaleLowerCase();

  return (
    <Screen scroll>
      <BackHeader title={t('hidden.title')} />
      <AppText
        variant="caption"
        color={colors.textSecondary}
        style={{ marginBottom: spacing.xs }}
      >
        {t('hidden.subtitle')}
      </AppText>
      <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.lg }}>
        {t('hidden.localNote')}
      </AppText>

      <View style={styles.sectionHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading">{t('hidden.peopleTitle')}</AppText>
          <AppText variant="small" color={colors.muted}>
            {t('hidden.peopleCount', { count: hiddenPeople.length })}
          </AppText>
        </View>
        {hiddenPeople.length > 0 ? (
          <RestoreAllButton label={t('hidden.restoreAll')} onPress={restoreAllPeople} />
        ) : null}
      </View>

      {hiddenPeople.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="person-outline" size={22} color={colors.muted} />
          <AppText variant="caption" color={colors.textSecondary}>
            {t('hidden.peopleEmpty')}
          </AppText>
        </Card>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {hiddenPeople.map((entry) => {
            const username = entry.username || unknownUser;
            const displayName = entry.displayName || `@${username}`;
            return (
              <Card key={entry.id} style={styles.rowCard}>
                <View style={styles.avatarFallback}>
                  <Ionicons name="person" size={18} color={colors.muted} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
                    {displayName}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    @{username}
                  </AppText>
                </View>
                <RestoreButton
                  label={t('hidden.restore')}
                  onPress={() => restoreUser(entry.id)}
                />
              </Card>
            );
          })}
        </View>
      )}

      <View style={[styles.sectionHead, { marginTop: spacing.xl }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading">{t('hidden.postsTitle')}</AppText>
          <AppText variant="small" color={colors.muted}>
            {t('hidden.postsCount', { count: hiddenPosts.length })}
          </AppText>
        </View>
        {hiddenPosts.length > 0 ? (
          <RestoreAllButton label={t('hidden.restoreAll')} onPress={restoreAllPosts} />
        ) : null}
      </View>

      {hiddenPosts.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="images-outline" size={22} color={colors.muted} />
          <AppText variant="caption" color={colors.textSecondary}>
            {t('hidden.postsEmpty')}
          </AppText>
        </Card>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {hiddenPosts.map((entry) => (
            <Card key={entry.id} style={styles.rowCard}>
              <View style={styles.avatarFallback}>
                <Ionicons name="image-outline" size={18} color={colors.muted} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" style={{ fontWeight: '700' }} numberOfLines={1}>
                  @{entry.username || unknownUser}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                  {entry.caption || t('feedAdmin.noCaption')}
                </AppText>
              </View>
              <RestoreButton
                label={t('hidden.restore')}
                onPress={() => restoreWindow(entry.id)}
              />
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

export default function HiddenScreen() {
  return (
    <FeatureGuard feature="settings.hidden">
      <HiddenScreenInner />
    </FeatureGuard>
  );
}

const styles = StyleSheet.create({
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  avatarFallback: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  restoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  restoreAll: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
  },
});
