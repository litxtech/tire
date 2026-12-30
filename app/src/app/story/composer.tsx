import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { FeatureGuard } from '@/features/featureControls';
import { StoryComposer } from '@/features/stories/components/StoryComposer';
import { ensureSettings, useStorySettingsValue } from '@/features/stories/store';

/**
 * Hikâye düzenleyici rotası. Ayarlar (süre, üst limit, bağlantı/konum izinleri)
 * sunucudan gelmeden arayüz açılmaz: aksi halde kullanıcı 60 saniyelik videoyu
 * seçip sonra "izin verilmiyor" cevabı alırdı.
 */

function StoryComposerRoute() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const settings = useStorySettingsValue();

  useEffect(() => {
    void ensureSettings();
  }, []);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (authLoading) {
    return (
      <View style={styles.lobby}>
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  if (!user) return null;

  return (
    <StoryComposer
      userId={user.id}
      settings={settings}
      onDone={close}
      onClose={close}
    />
  );
}

export default function StoryComposerScreen() {
  return (
    <FeatureGuard feature="stories.enabled">
      <StoryComposerRoute />
    </FeatureGuard>
  );
}

const styles = {
  lobby: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B0B10',
  },
} as const;
