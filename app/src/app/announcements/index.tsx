import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextButton } from '@/components/ui/TextButton';
import { colors, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import {
  AnnouncementListRow,
  announcementHref,
  ensureAnnouncementArchive,
  invalidateAnnouncements,
  markAnnouncementRead,
  refreshAnnouncements,
  useAnnouncementArchive,
  useAnnouncementCenter,
  useAnnouncementPresentation,
  useAnnouncementUnread,
} from '@/features/announcements';
import { useI18n } from '@/i18n';

/**
 * Duyuru Merkezi (master plan 3. bölüm): Yeni / Önemli / Tümü / Arşiv.
 * Dört sekme AYNI snapshot'ı süzer; arşiv ilk girişte ayrıca çekilir. Okundu
 * işareti geri alınamaz — bu yüzden "Yeni" azalır, "Tümü" kaybolmaz.
 */

type CenterTab = 'new' | 'important' | 'all' | 'archive';

const TABS: CenterTab[] = ['new', 'important', 'all', 'archive'];

export default function AnnouncementsScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const center = useAnnouncementCenter(language);
  const archive = useAnnouncementArchive(language);
  const unread = useAnnouncementUnread(language);
  const presentation = useAnnouncementPresentation(language);
  const [tab, setTab] = useState<CenterTab>('new');
  const [refreshing, setRefreshing] = useState(false);
  // feature_controls kapalıysa merkez içeriği açılmaz; şerit (banner) kendi
  // anahtarından ve sunucunun center_enabled ayarından bağımsız çalışmaya devam eder.
  const centerOn = useFeature('discover.announcement_center');
  const centerClosed = !centerOn || presentation.center_enabled === false;

  const items = useMemo(() => {
    if (!centerOn) return [];
    if (tab === 'archive') return archive;
    if (tab === 'new') return center.filter((card) => !card.is_read);
    if (tab === 'important') return center.filter((card) => card.urgency !== 'normal');
    return center;
  }, [centerOn, tab, center, archive]);

  const select = useCallback(
    (next: CenterTab) => {
      setTab(next);
      if (next === 'archive') void ensureAnnouncementArchive(language);
    },
    [language]
  );

  const reload = useCallback(async () => {
    setRefreshing(true);
    invalidateAnnouncements();
    await refreshAnnouncements(language, true);
    if (tab === 'archive') await ensureAnnouncementArchive(language);
    setRefreshing(false);
  }, [language, tab]);

  const markAll = useCallback(() => {
    const ids = items.filter((card) => !card.is_read).map((card) => card.id);
    if (!ids.length) return;
    void markAnnouncementRead(ids, 'center', language);
  }, [items, language]);

  const emptyKey =
    tab === 'archive'
      ? 'announcements.empty.archive'
      : tab === 'new'
        ? 'announcements.empty.new'
        : tab === 'important'
          ? 'announcements.empty.important'
          : 'announcements.empty.all';

  const tabsRow = (
    <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
      {TABS.map((key) => {
        const active = tab === key;
        const count = key === 'new' ? unread.unread : key === 'archive' ? archive.length : center.length;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => select(key)}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: active ? colors.primary : colors.surfaceStrong,
            }}
          >
            <AppText variant="small" color={active ? colors.onPrimary : colors.textSecondary}>
              {t(`announcements.tab.${key}`)}
              {key === 'new' && count > 0 ? ` · ${count}` : ''}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <BackHeader
        title={t('announcements.title')}
        subtitle={
          unread.unread > 0
            ? t('announcements.banner.newCount', { count: unread.unread })
            : t('announcements.subtitle')
        }
        right={
          tab !== 'archive' && items.some((card) => !card.is_read) ? (
            <TextButton label={t('announcements.markAllRead')} onPress={markAll} />
          ) : null
        }
      />

      <FlatList
        data={items}
        keyExtractor={(card) => card.id}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void reload()} tintColor={colors.accent} />
        }
        ListHeaderComponent={
          <View>
            {tabsRow}
            {centerClosed ? (
              <View style={{ marginBottom: spacing.md }}>
                <Notice tone="info" message={t('announcements.centerClosed')} />
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <AnnouncementListRow
            card={item}
            locale={language}
            origin={tab === 'archive' ? 'archive' : 'center'}
            onOpen={(id) => router.push(announcementHref(id))}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
            <Ionicons name="megaphone-outline" size={34} color={colors.muted} />
            <AppText variant="heading" color={colors.textSecondary}>
              {t(emptyKey)}
            </AppText>
            <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {t('announcements.empty.hint')}
            </AppText>
          </View>
        }
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xxl }}
      />
    </Screen>
  );
}
