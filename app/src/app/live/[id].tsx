import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { FeatureGuard } from '@/features/featureControls';
import { LiveStage } from '@/features/lives/LiveStage';
import { getLiveDirectorySnapshot, getMyLiveSnapshot } from '@/features/lives/liveStore';

/**
 * Canlı yayın sahnesi. Oda bellekten geliyorsa ekranda tek bir bekleme
 * karesi bile çizilmez; LiveStage token'ı da hazır bulur.
 */
export default function LiveRoomScreen() {
  return (
    <FeatureGuard feature="live.stage">
      <LiveRoomScreenInner />
    </FeatureGuard>
  );
}

function LiveRoomScreenInner() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const liveId = id ?? '';

  const initialRoom = useMemo(() => {
    const mine = getMyLiveSnapshot();
    if (mine?.liveId === liveId) return mine;
    return getLiveDirectorySnapshot().items.find((room) => room.liveId === liveId) ?? null;
  }, [liveId]);

  const exit = useMemo(() => () => router.back(), [router]);

  if (!liveId) {
    return (
      <View style={styles.shell} />
    );
  }

  return (
    <View style={styles.shell}>
      <StatusBar style="light" />
      <LiveStage key={liveId} liveId={liveId} initialRoom={initialRoom} onExit={exit} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: '#0B0D10',
  },
});
