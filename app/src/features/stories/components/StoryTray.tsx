import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { FlatList, Pressable, View, type ListRenderItemInfo, type ViewInstance } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useMyAvatar } from '@/features/profile/avatarStore';
import { useI18n } from '@/i18n';
import { registerHeroAnchor } from '../heroAnchors';
import { hydrateTrayCache, loadAuthorStories, loadTray, useStoryTray } from '../store';
import { storyUserJob, useStoryUploadJobs } from '../uploadQueue';
import type { StoryTrayEntry } from '../types';
import { STORY_ROUTE, openStory } from '../routes';
import { StoryRing } from './StoryRing';

/**
 * Hikâye şeridi. Keşfet ekranının en üstünde durur ve besleme akışının kendi
 * durumunu hiç etkilemez: kendi belleği, kendi yüklemesi, kendi satırı.
 *
 * Kart genişliği sabittir; isim uzunluğuna göre satır yüksekliği zıplamaz ve
 * yatay kaydırma akıcı kalır.
 */

export const STORY_TRAY_RING = 76;

/**
 * Şeridin düşey ölçüleri artık sabittir ve iki platformda aynıdır.
 *
 * iOS'ta (Fabric) şeridin yatay ScrollView'ı kendi yüksekliğini içerikten
 * (metin ölçüsü Platform'a göre değişiyor) türetiyordu; içerik kutusu
 * çerçeveden birkaç dp yüksek kalınca kayan görünüm düşeyde kaydırılabilir
 * hâle geliyor, parmağın düşey hareketi içeriği yukarı itiyor ve halkaların
 * üstü çerçevenin üst kenarında düz kesiliyordu. Yükseklikler açıkça
 * verilince çerçeve yüksekliği = içerik yüksekliği olur, düşey kaydırma
 * aralığı sıfırlanır ve içerik hiçbir zaman yukarı taşamaz.
 */
const LABEL_HEIGHT = 16;
const ITEM_GAP = spacing.xs;
const TRAY_PADDING_V = spacing.xs;
const ITEM_HEIGHT = STORY_TRAY_RING + ITEM_GAP + LABEL_HEIGHT;
const TRAY_HEIGHT = TRAY_PADDING_V * 2 + ITEM_HEIGHT;

const labelStyle = {
  maxWidth: STORY_TRAY_RING,
  height: LABEL_HEIGHT,
  lineHeight: LABEL_HEIGHT,
  fontSize: 11.5,
  textAlign: 'center' as const,
  // Android'de yazı tipi dolgusu 16dp'lik kutuda satırı alta itmesin.
  includeFontPadding: false,
};

/** İlk yüklemede diğer kişilerin yerinde duran iskelet halka sayısı. */
const SKELETON_SLOTS = [0, 1, 2];

/** Şerit satırının sabit genişliği (halka + aradaki boşluk). */
const ROW_WIDTH = STORY_TRAY_RING + spacing.sm;

/** Şeritteki tek bir hücre: kendi kartım, başka birinin halkası veya yer tutucu. */
type TrayRow =
  | { key: 'own'; kind: 'own' }
  | { key: string; kind: 'other'; entry: StoryTrayEntry }
  | { key: string; kind: 'skeleton'; slot: number }
  | { key: 'retry'; kind: 'retry' };

const RowSeparator = () => <View style={{ width: spacing.sm }} />;

function trayRowLayout(_data: ArrayLike<TrayRow> | null | undefined, index: number) {
  return { length: ROW_WIDTH, offset: ROW_WIDTH * index, index };
}

/** Tek satırlık etiket; büyük sistem yazısında 16dp kutuyu taşmadan büyür. */
const LABEL_FONT_SCALE_CAP = 1.2;

interface StoryTrayProps {
  currentUserId: string | null;
  /**
   * Şeridi denetleyen özellik anahtarı. Akış ve Kişiler listesi ayrı
   * anahtarlarla açılıp kapatılır; varsayılan Akış anahtarıdır.
   */
  featureKey?: string;
}

/**
 * Şerit kartına dokununca izleyici HEMEN açılır; kapanışta hikâyenin avatarın
 * içine toplanabilmesi için kartın dikdörtgeni ölçülür.
 *
 * "İzlendi" işareti ve şeridin yeniden sıralanması burada, dokunuş anında
 * YAPILMAZ: burada işaretlemek şeridi daha izleyici açılmadan yeniden
 * sıralıyor, Android'de dokunulan avatar göz önünde kayıp yer değiştiriyor ve
 * hikâye ancak ondan sonra açılıyordu. İşaretlemeyi izleyici, açılıp hikâye
 * göründükten sonra kendisi yapar (bkz. StoryPlayerView).
 */
export function openStoryAuthor(entry: StoryTrayEntry, node: ViewInstance | null): void {
  openStory(entry.firstStoryId ?? entry.latestStoryId ?? '', entry.userId);
  // Kuyruk, izleyici açılırken yolda başlasın: ilk kare beklemeden gelir.
  void loadAuthorStories(entry.userId);
  if (node?.measureInWindow) {
    node.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) registerHeroAnchor(entry.userId, { x, y, width, height });
    });
  }
}

export function StoryTray({
  currentUserId,
  featureKey = 'discover.stories_tray',
}: StoryTrayProps) {
  const { t } = useI18n();
  const enabled = useFeature('stories.enabled');
  const trayOn = useFeature(featureKey);
  const tray = useStoryTray();
  // Kendi kartının resmi: sekme çubuğuyla aynı kaynak (avatarStore). Şerit
  // verisinde kendi girişim yoksa — henüz hikâyem yoksa — burada duran
  // avatar/initials tek kimlik göstergesidir.
  const ownAvatar = useMyAvatar(currentUserId);
  const itemRefs = useRef(new Map<string, ViewInstance>());

  useEffect(() => {
    if (!enabled || !trayOn || !currentUserId) return;
    // Son oturumdan kalan şerit diskten anında boyanır; ağ tazelemesi arkadan
    // gelir. Böylece şerit açılışta boş kalıp sonradan dolmaz.
    void hydrateTrayCache(currentUserId);
    void loadTray();
  }, [enabled, trayOn, currentUserId]);

  /**
   * Rozetin yolu: hikâyen olsa bile artı yeni hikâye yazmaya gider. Kartın
   * kendisi izleyiciyi açar; iki hedef birbirinin dokunuşunu yutmaz.
   */
  const openComposer = useCallback(() => {
    router.push(STORY_ROUTE.composer);
  }, []);

  /**
   * Kuyruktaki kendi işimiz: paylaşım ekranı artık yüklemeyi bekletmiyor,
   * kullanıcı uygulamada gezinmeye devam ediyor. Devam eden ya da başarısız
   * bir iş varsa kartın dokunuşu izleyiciye değil durum sayfasına gider;
   * orada ilerlemeyi görür, vazgeçer ya da yeniden dener.
   */
  const jobs = useStoryUploadJobs();
  const ownJob = useMemo(
    () => (currentUserId ? storyUserJob(jobs, currentUserId) : null),
    [jobs, currentUserId]
  );
  const uploading = ownJob ? ownJob.phase !== 'error' : false;
  const percent = ownJob ? Math.min(100, Math.round(ownJob.progress * 100)) : 0;

  const openOwn = useCallback(
    (entry: StoryTrayEntry | null) => {
      if (ownJob) {
        router.push(STORY_ROUTE.upload);
        return;
      }
      if (!entry) {
        router.push(STORY_ROUTE.composer);
        return;
      }
      openStoryAuthor(entry, itemRefs.current.get(entry.userId) ?? null);
    },
    [ownJob]
  );

  const own = useMemo(
    () => tray.items.find((entry) => entry.userId === currentUserId) ?? null,
    [tray.items, currentUserId]
  );

  const others = useMemo(
    () => tray.items.filter((entry) => entry.userId !== currentUserId),
    [tray.items, currentUserId]
  );

  /**
   * Kapanış hedefi canlı tutulur: kart izlenince şeridin sonuna kayıyor ve
   * kaydırma da yerini değiştiriyor. Açılışta ölçülen dikdörtgen birkaç yüz
   * milisaniye sonra bayat kaldığı için hikâye boşluğa toplanıyordu; her
   * yerleşim ve kayma sonunda yeniden ölçülür.
   */
  const remeasure = useCallback(() => {
    itemRefs.current.forEach((node, userId) => {
      if (!node.measureInWindow) return;
      node.measureInWindow((x, y, width, height) => {
        registerHeroAnchor(userId, { x, y, width, height });
      });
    });
  }, []);

  useEffect(() => {
    // Ölçüm durum yazmaz, yalnızca modül haritasını tazeler: döngü doğmaz.
    const timer = setTimeout(remeasure, 0);
    return () => clearTimeout(timer);
  }, [remeasure, tray.items]);

  const loading = tray.items.length === 0 && (tray.status === 'idle' || tray.status === 'loading');
  const failed = tray.status === 'error' && tray.items.length === 0;

  // Şerit hücreleri: kendi kartım başta, sonra diğer kişiler, en sonda (gerekirse)
  // iskeletler veya yeniden dene kartı. Sanallaştırılmış yatay liste sayesinde
  // ekran dışındaki halkalar bağlanmaz; onlarca hikâyelik şerit hafifler.
  const rows = useMemo<TrayRow[]>(() => {
    const list: TrayRow[] = [{ key: 'own', kind: 'own' }];
    for (const entry of others) list.push({ key: entry.userId, kind: 'other', entry });
    if (loading) {
      for (const slot of SKELETON_SLOTS) {
        list.push({ key: `story-skeleton-${slot}`, kind: 'skeleton', slot });
      }
    }
    if (failed) list.push({ key: 'retry', kind: 'retry' });
    return list;
  }, [failed, loading, others]);

  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<TrayRow>) => {
      if (item.kind === 'skeleton') {
        return (
          <View
            style={{
              width: STORY_TRAY_RING,
              height: ITEM_HEIGHT,
              alignItems: 'center',
              gap: ITEM_GAP,
            }}
          >
            <View
              style={{
                width: STORY_TRAY_RING,
                height: STORY_TRAY_RING,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
              }}
            />
            <View
              style={{
                width: 46,
                height: 10,
                marginTop: 3,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
              }}
            />
          </View>
        );
      }
      if (item.kind === 'retry') {
        return (
          <View style={{ width: STORY_TRAY_RING, alignItems: 'center', justifyContent: 'center' }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadTray({ force: true })}
              hitSlop={8}
              style={{
                width: STORY_TRAY_RING,
                height: STORY_TRAY_RING,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 4,
              }}
            >
              <AppText variant="small" color={colors.muted} numberOfLines={3} style={{ textAlign: 'center' }}>
                {t('story.tray.retry')}
              </AppText>
            </Pressable>
          </View>
        );
      }
      if (item.kind === 'own') {
        if (!currentUserId) return null;
        return (
          /* Kendi kartın her zaman başta: hikâyen varsa izlemeye, yoksa yazmaya gider. */
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              ownJob
                ? t('story.tray.uploadingAria')
                : own
                  ? t('story.tray.yourStory')
                  : t('story.tray.add')
            }
            onPress={() => openOwn(own)}
            style={({ pressed }) => [
              { width: STORY_TRAY_RING, height: ITEM_HEIGHT, alignItems: 'center', gap: ITEM_GAP },
              pressed ? { opacity: 0.82 } : null,
            ]}
          >
            <View
              ref={(node) => {
                if (node) itemRefs.current.set(currentUserId, node);
                else itemRefs.current.delete(currentUserId);
              }}
              // Android'de taşma varsayılan olarak gizlidir: rozet halkanın dışına
              // taştığı için kap da görünür bırakmalı, yoksa rozet kesilir.
              style={{ width: STORY_TRAY_RING, height: STORY_TRAY_RING, overflow: 'visible' }}
            >
              <StoryRing
                size={STORY_TRAY_RING}
                // Paylaşım sürerken kabarma yok: ortada henüz izlenecek bir hikâye
                // yok, abartılı degrade "yeni var" diye yalan söylemiş olur.
                variant={
                  ownJob
                    ? 'plain'
                    : own
                      ? own.viewedByMe
                        ? 'plain'
                        : 'gradient'
                      : 'none'
                }
                avatarUri={ownAvatar ?? own?.avatarUrl ?? null}
                username={own?.username ?? ''}
                userId={currentUserId}
                previewUri={ownJob ? (ownAvatar ?? null) : (own?.previewThumbUrl ?? null)}
                previewKind={ownJob ? null : (own?.previewKind ?? null)}
                addBadge
                onAddPress={openComposer}
                addLabel={t('story.tray.add')}
                status={
                  ownJob
                    ? ownJob.phase === 'error'
                      ? { kind: 'error' }
                      : { kind: 'uploading', progress: ownJob.progress }
                    : null
                }
              />
            </View>
            <AppText
              variant="small"
              color={ownJob?.phase === 'error' ? colors.danger : colors.textSecondary}
              numberOfLines={1}
              maxFontSizeMultiplier={LABEL_FONT_SCALE_CAP}
              style={labelStyle}
            >
              {ownJob?.phase === 'error'
                ? t('story.tray.failed')
                : uploading
                  ? `${percent}%`
                  : t('story.tray.yourStory')}
            </AppText>
          </Pressable>
        );
      }
      const entry = item.entry;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('story.tray.openUser', { username: entry.username })}
          onPress={() => openStoryAuthor(entry, itemRefs.current.get(entry.userId) ?? null)}
          style={({ pressed }) => [
            { width: STORY_TRAY_RING, height: ITEM_HEIGHT, alignItems: 'center', gap: ITEM_GAP },
            pressed ? { opacity: 0.82 } : null,
          ]}
        >
          <View
            ref={(node) => {
              if (node) itemRefs.current.set(entry.userId, node);
              else itemRefs.current.delete(entry.userId);
            }}
            // Parlayan kenar kesilmesin: Android'de taşma varsayılan olarak
            // gizlidir, degrade halkanın gölgesi kutunun dışında kalır.
            style={{ width: STORY_TRAY_RING, height: STORY_TRAY_RING, overflow: 'visible' }}
          >
            <StoryRing
              size={STORY_TRAY_RING}
              variant={entry.viewedByMe ? 'plain' : 'gradient'}
              avatarUri={entry.avatarUrl}
              username={entry.username}
              userId={entry.userId}
              previewUri={entry.viewedByMe ? null : entry.previewThumbUrl}
              previewKind={entry.previewKind}
            />
          </View>
          <AppText
            variant="small"
            color={colors.textSecondary}
            numberOfLines={1}
            maxFontSizeMultiplier={LABEL_FONT_SCALE_CAP}
            style={labelStyle}
          >
            {entry.username}
          </AppText>
        </Pressable>
      );
    },
    [
      currentUserId,
      openComposer,
      openOwn,
      own,
      ownAvatar,
      ownJob,
      percent,
      t,
      uploading,
    ]
  );

  if (!enabled || !trayOn || !currentUserId || !tray.enabled) return null;
  // Şerit ilk kareden itibaren yerindedir: kendi kartın hemen çizilir, diğer
  // kişiler yüklenene dek yerlerinde iskelet halkalar durur. Önceden yükleme
  // boyunca hiç çizilmediği için şerit (ve Kişiler listesindeki çekmece)
  // sonradan belirip ekranı zıplatıyordu.

  return (
    <View
      accessibilityLabel={t('story.tray.aria')}
      style={{ height: TRAY_HEIGHT, marginBottom: spacing.sm }}
    >
      <FlatList
        horizontal
        data={rows}
        keyExtractor={trayRowKey}
        renderItem={renderRow}
        getItemLayout={trayRowLayout}
        ItemSeparatorComponent={RowSeparator}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // Düşeyde kaydırma/bounce yok: şerit tek satırlıktır.
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
        style={{ height: TRAY_HEIGHT }}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingVertical: TRAY_PADDING_V,
          alignItems: 'flex-start',
        }}
        initialNumToRender={7}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        // Android'de subview kırpma halkaların yeniden bağlanma titremesini yapıyordu.
        removeClippedSubviews={false}
        onMomentumScrollEnd={remeasure}
        onScrollEndDrag={remeasure}
      />
    </View>
  );
}

function trayRowKey(row: TrayRow): string {
  return row.key;
}
