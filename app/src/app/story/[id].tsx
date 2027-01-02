import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { FeatureGuard } from '@/features/featureControls';
import { StoryPlayerView } from '@/features/stories/components/StoryPlayerView';
import { markStoryViewerOnTop, STORY_ROUTE } from '@/features/stories/routes';
import { ensureSettings, ensureStoryLoaded, loadAuthorStories, useStorySettingsValue } from '@/features/stories/store';

/**
 * Hikâye izleyici rotası. `id` hikâye kimliğidir; `author` verilmişse kuyruk
 * doğrudan o yazarın tüm hikâyelerinden kurulur. Paylaşılan bağlantılarda
 * yalnızca hikâye kimliği geldiği için önce o hikâye çekilip yazarı bulunur.
 *
 * Ekran saydam sunulur (bkz. app/_layout.tsx): kapanışta hikâyenin şeritteki
 * avatarın içine toplanabilmesi için altında Keşfet ekranının durması gerekir.
 */

/** Çözümleme başarısız olduğunda yazar kimliği bu boş değere döner. */
const MISSING = '__missing__';

function StoryViewerRoute() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { id, author } = useLocalSearchParams<{ id?: string; author?: string }>();
  const settings = useStorySettingsValue();
  /**
   * Altında başka ekran var mı? Paylaşılan bağlantı ya da bildirimle soğuk
   * açılışta bu saydam modal yığındaki tek ekran olur; altında Keşfet
   * olmadığı için saydam zemin kök pencerenin rengini (açık temada beyaz)
   * gösteriyordu. Böyle bir açılışta izleyicinin kendi siyahı devreye girene
   * kadar ekranı siyah bir zemin örter.
   */
  const standalone = !router.canGoBack();

  useEffect(() => {
    void ensureSettings();
  }, []);

  // "Üstte izleyici var" bilgisini rota verir: ikinci bir hikâye bağlantısına
  // dokununca yığına yeni bir saydam ekran eklenmez, bu ekranın içeriği değişir.
  // Temizlik hem örtülmede hem sökülmede çalışır, bayrak başka bir ekranın
  // üstünde açık kalmaz.
  useFocusEffect(
    useCallback(() => {
      markStoryViewerOnTop(true);
      return () => markStoryViewerOnTop(false);
    }, [])
  );

  if (authLoading) {
    // Saydam modal: bekleme boyunca gösterge değil, alttaki ekran görünür kalır.
    return standalone ? <View style={styles.backdrop} /> : null;
  }

  if (!user) return <Redirect href="/login" />;

  return (
    // Anahtar param çiftine bağlıdır: rota değişince çözümleme state'i sıfırdan
    // kurulur, efekt içinde senkron durum yazmaya gerek kalmaz.
    <StoryViewerByAuthor
      key={`${author ?? ''}|${id ?? ''}`}
      userId={user.id}
      author={author ?? null}
      storyId={id ?? null}
      settings={settings}
      standalone={standalone}
    />
  );
}

function StoryViewerByAuthor({
  userId,
  author,
  storyId,
  settings,
  standalone,
}: {
  userId: string;
  author: string | null;
  storyId: string | null;
  settings: ReturnType<typeof useStorySettingsValue>;
  standalone: boolean;
}) {
  const router = useRouter();
  // İki parametre de yoksa çözümleme beklenmez: doğrudan "ulaşılamıyor" durur.
  const [resolved, setResolved] = useState<string | null>(author ?? (storyId ? null : MISSING));

  // Paylaşılan bağlantı yalnızca hikâye kimliği taşır: yazar oradan çözülür.
  // Durum, ağ çağrısının geri çağrısında yazılır; efekt gövdesi bekler.
  useEffect(() => {
    if (author || !storyId) return undefined;
    let cancelled = false;
    void ensureStoryLoaded(storyId)
      .then((story) => {
        if (cancelled) return;
        if (story) {
          void loadAuthorStories(story.userId);
          setResolved(story.userId);
          return;
        }
        setResolved(MISSING);
      })
      .catch(() => {
        if (!cancelled) setResolved(MISSING);
      });
    return () => {
      cancelled = true;
    };
  }, [author, storyId]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (!author && resolved === null) {
    // Bağlantıdaki hikâye çözülürken de gösterge yok: ekran saydam kaldığı
    // için önceki yüzey görünmeye devam eder, izleyici hazır olunca açılır.
    // Altında ekran yoksa (paylaşılan bağlantıyla soğuk açılış) zemin siyahtır.
    return standalone ? <View style={styles.backdrop} /> : null;
  }

  if (!resolved || resolved === MISSING) {
    // Hikâyeye ulaşılamıyor (silinmiş/gizli): izleyiciyi boş bırakma, akışa dön.
    // Düzenleyiciye düşmek kullanıcının istemediği bir ekran açardı; çözümleme
    // tutmadığında tek doğru davranış Keşfet'e dönmektir.
    return <Redirect href="/" />;
  }

  const player = (
    <StoryPlayerView
      key={resolved}
      userId={userId}
      startAuthorId={resolved}
      startStoryId={storyId}
      settings={settings}
      onClose={close}
      onOpenComposer={() => router.push(STORY_ROUTE.composer)}
    />
  );

  return standalone ? <View style={styles.backdrop}>{player}</View> : player;
}

export default function StoryViewerScreen() {
  return (
    <FeatureGuard feature="stories.enabled">
      <FeatureGuard feature="stories.viewer_screen" fallback="/">
        <StoryViewerRoute />
      </FeatureGuard>
    </FeatureGuard>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000000',
  },
});
