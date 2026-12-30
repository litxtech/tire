import { useCallback, useState } from 'react';
import { Animated, View, type LayoutChangeEvent } from 'react-native';

/**
 * Bölüm ilerleme çubuğu. Kaydırma "yağ gibi" aksın diye dolgu genişlikle
 * değil `scaleX` dönüşümüyle animasyon yapılır: genişlik değişimi her karede
 * yeniden yerleşim (layout) gerektirir ve JS iş parçacığını sıkıştırır,
 * dönüşüm ise native sürücüde çizilir.
 *
 * Dönüşüm öğenin kendi merkezinden büyür; dolgunun kenardan (Instagram'daki
 * gibi) akması için sıralama önce öteleme, sonra ölçek olmalıdır. React Native
 * dönüşümleri soldan sağa bileştirir, yani soldaki dönüşüm dışta kalır ve
 * ötelenme ölçekten bağımsız uygulanır. Sıra tersine çevrilirse ötelenme de
 * ölçekle küçülür; dolgu merkezden iki yana büyür ve bar ters akıyor görünür.
 * Çubuğun genişliği yerleşimde ölçülür, tahmin edilmez.
 *
 * Sağdan soldan yazılan dillerde akış yönü değişse de hikâye ilerlemesi
 * yürüyen kenardan dolar; bu, video zaman ekseninin bir göstergesidir.
 *
 * Boş ray, sonraki bölümlerin sayısını göstermek için oradadır. Eskiden
 * beyaz medya üstünde gri örtünün solgunlaştırdığı %32 opaklıkla çiziliyor,
 * çubuklar kayboluyordu; şimdi ray kendi başına yeterince kontrastlı ve bekleyen
 * çubuklar kısalmıyor, yalnızca etkin olandan bir ton daha soluk çiziliyor.
 * Koyu örtüye (scrim) yaslanmak yerine doğrudan yarı saydam beyaz: medyanın
 * üstünde tek katman, daha temiz bir çizgi.
 */

interface StoryProgressRailProps {
  count: number;
  /** Şu an oynatılan bölümün sırası. */
  index: number;
  /**
   * Hangi çubuk yeni bir hikâyenin ilk parçası. Verilirse o çubuğun önüne
   * fazladan boşluk girer: aynı yazarın art arda paylaştığı hikâyeler tek
   * kuyruk gibi aksa da nereden bölündüğü görünür kalır.
   */
  storyStarts?: boolean[];
  /** Yalnızca etkin çubuk bu değeri kullanır; diğerleri sabittir. */
  progress: Animated.Value;
  height?: number;
  gap?: number;
  /** Hikâyeler arası boşluk; `gap`ten büyük olmalı ki ayrım sezilsin. */
  groupGap?: number;
  trackColor?: string;
  /** Bekleyen çubukların rayı; etkin olana göre bir ton soluktur. */
  upcomingTrackColor?: string;
  fillColor?: string;
}

export function StoryProgressRail({
  count,
  index,
  storyStarts,
  progress,
  height = 3,
  gap = 4,
  groupGap = 9,
  trackColor = 'rgba(255,255,255,0.34)',
  upcomingTrackColor = 'rgba(255,255,255,0.2)',
  fillColor = '#FFFFFF',
}: StoryProgressRailProps) {
  const bars = Math.max(1, count);
  const [barWidth, setBarWidth] = useState(0);
  const measureBar = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    setBarWidth((previous) => (Math.abs(previous - width) < 0.5 ? previous : width));
  }, []);
  const shift = progress.interpolate({ inputRange: [0, 1], outputRange: [-barWidth / 2, 0] });
  return (
    <View
      pointerEvents="none"
      style={{ flexDirection: 'row', gap, paddingHorizontal: 4 }}
    >
      {Array.from({ length: bars }, (_, position) => {
        const done = position < index;
        const active = position === index;
        const upcoming = position > index;
        return (
          <View
            key={position}
            onLayout={active ? measureBar : undefined}
            style={{
              flex: 1,
              height,
              borderRadius: height,
              backgroundColor: done || active ? trackColor : upcomingTrackColor,
              overflow: 'hidden',
              ...(position > 0 && storyStarts?.[position] ? { marginLeft: groupGap } : null),
            }}
          >
            {done ? (
              <View style={{ flex: 1, backgroundColor: fillColor }} />
            ) : upcoming ? null : (
              <Animated.View
                style={{
                  flex: 1,
                  backgroundColor: fillColor,
                  transform: [{ translateX: shift }, { scaleX: progress }],
                }}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}
