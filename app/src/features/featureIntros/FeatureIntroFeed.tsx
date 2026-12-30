import { useMemo, useState, type ReactNode } from 'react';
import type { MasonryInsertion } from '@/features/feed/components/ExploreMasonry';
import { FeatureIntroTile } from './FeatureIntroTile';
import { FeatureIntroViewer } from './FeatureIntroViewer';
import { useFeatureIntros } from './store';
import type { FeatureIntro } from './types';

function firstPlayableId(intros: FeatureIntro[]): string | null {
  return intros.find((item) => item.mediaKind === 'video' || item.mediaKind === 'youtube')?.id ?? null;
}

/**
 * Akış ızgarasına düşen özellik tanıtım pencereleri. Yöneticinin sırasıyla
 * en başa (slot 0) yerleşir; genişlik 1/2/3 pencere olabilir. Mevcut canlı
 * yayın ve kampanya pencereleriyle aynı ızgarayı paylaşır, yerleşim mantığı
 * ExploreMasonry'de `span` ile çözülür.
 */
export function useFeatureIntroFeedWindows(): {
  insertions: MasonryInsertion[];
  viewer: ReactNode;
} {
  const intros = useFeatureIntros('feed');
  const [selected, setSelected] = useState<FeatureIntro | null>(null);
  const autoId = useMemo(() => firstPlayableId(intros), [intros]);

  const insertions = useMemo<MasonryInsertion[]>(
    () =>
      intros.map((intro) => ({
        key: `feature-intro-${intro.id}`,
        slot: 0,
        layout: 'window' as const,
        span: intro.widthColumns,
        render: ({ width, height }) => (
          <FeatureIntroTile
            key={intro.id}
            intro={intro}
            width={width}
            height={height}
            autoPreview={intro.id === autoId}
            onOpen={setSelected}
          />
        ),
      })),
    [autoId, intros]
  );

  return {
    insertions,
    viewer: <FeatureIntroViewer intro={selected} onClose={() => setSelected(null)} />,
  };
}
