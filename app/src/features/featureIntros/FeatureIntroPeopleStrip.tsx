import { useSyncExternalStore, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { spacing } from '@/constants/theme';
import {
  getDiscoverSurface,
  subscribeDiscoverSurface,
} from '@/features/agencies/surface';
import { FeatureIntroTile } from './FeatureIntroTile';
import { FeatureIntroViewer } from './FeatureIntroViewer';
import { useFeatureIntros } from './store';
import type { FeatureIntro } from './types';

const GAP = 10;
const SIDE_PADDING = spacing.md;

function firstPlayableId(intros: FeatureIntro[]): string | null {
  return intros.find((item) => item.mediaKind === 'video' || item.mediaKind === 'youtube')?.id ?? null;
}

/**
 * Kişiler listesinin başında duran özellik tanıtım pencereleri. Kişi
 * kartlarıyla aynı iki sütunlu ızgaraya oturur: tek pencere yarım genişlik,
 * iki/üç pencere tam genişlik (iki sütunu kaplar). Yönetici sırası korunur.
 * Kişi listesi başka bir yüzey (Ajanslar / Yeni / Canlı) açıkken gizli
 * kaldığından önizleme yalnızca Kişiler yüzeyi görünürken oynar.
 */
export function FeatureIntroPeopleStrip() {
  const { width: windowWidth } = useWindowDimensions();
  const intros = useFeatureIntros('people');
  const surface = useSyncExternalStore(
    subscribeDiscoverSurface,
    getDiscoverSurface,
    getDiscoverSurface
  );
  const [selected, setSelected] = useState<FeatureIntro | null>(null);
  const autoId = useMemo(() => firstPlayableId(intros), [intros]);

  if (intros.length === 0) return null;

  const columnWidth = Math.max(120, Math.floor((windowWidth - SIDE_PADDING * 2 - GAP) / 2));
  const active = surface === 'people';

  return (
    <View style={styles.wrap}>
      {intros.map((intro) => {
        const fullWidth = intro.widthColumns >= 2;
        const width = fullWidth ? columnWidth * 2 + GAP : columnWidth;
        const height = fullWidth ? Math.round(width * 0.58) : Math.round(columnWidth * 1.28);
        return (
          <FeatureIntroTile
            key={intro.id}
            intro={intro}
            width={width}
            height={height}
            autoPreview={intro.id === autoId}
            active={active}
            onOpen={setSelected}
          />
        );
      })}
      <FeatureIntroViewer intro={selected} onClose={() => setSelected(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingTop: GAP,
  },
});
