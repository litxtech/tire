import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { MAX_TEXT_LENGTH, TEXT_MAX_SIZE, TEXT_MIN_SIZE, clampTextSize } from '../overlays';
import {
  HUE_TRACK,
  TEXT_ALIGNMENTS,
  TEXT_PALETTE,
  contrastOn,
  isHexColor,
  normalizeHex,
  paintFor,
  slidersForColor,
  toneColor,
  withAlpha,
} from '../textTools';
import type { StoryTextAlign } from '../types';

/**
 * Hikâye metin paneli: yazı alanı, boyut / hizalama / vurgu araçları ve
 * Instagram tarzı yuvarlak renk noktaları. Renk noktalarının başında duran
 * gökkuşağı tekeri kendi renk açısı + ton kaydırıcılarını açar.
 *
 * Giriş kutusu artık sahne metninin puntosunu taklit etmez: metin iki parmakla
 * 140'a çıkarıldığında kutu da 140 px yazıyla taşıp panelden dışarı akıyordu.
 * Kutu sabit ve dar tutulur, sahne metni kendi işini orada yapar.
 */

const INPUT_FONT_SIZE = 17;
const INPUT_LINE_HEIGHT = 23;
/** Kaydırıcı yolunun yüksekliği ve tutamağın çapı. */
const SLIDER_HEIGHT = 28;
const THUMB_SIZE = 16;
const SWATCH_SIZE = 32;
const SWATCH_HIT = 40;

interface StoryTextPanelProps {
  value: string;
  onChangeText: (value: string) => void;
  /** Taban yazı rengi (vurgu kapalıyken görünen renk). */
  color: string;
  /** Vurgu zemini: dolu hex ya da eski yarı saydam zemin; null = kapalı. */
  bg: string | null;
  /** Sahneyle eşitlenen punto; iki parmakla ölçeklenince buraya da yansır. */
  size: number;
  align: StoryTextAlign;
  /** Renk seçimi: vurgu açıkken zemini, kapalıyken yazı rengini değiştirir. */
  onPickColor: (color: string) => void;
  onToggleHighlight: () => void;
  onSizeChange: (size: number) => void;
  onAlignChange: (align: StoryTextAlign) => void;
}

/** Punto adımı: küçük metinde ince, büyükte belirgin adımlar. */
function sizeStep(size: number): number {
  if (size < 24) return 2;
  if (size < 64) return 4;
  return 8;
}

export function StoryTextPanel({
  value,
  onChangeText,
  color,
  bg,
  size,
  align,
  onPickColor,
  onToggleHighlight,
  onSizeChange,
  onAlignChange,
}: StoryTextPanelProps) {
  const { t } = useI18n();
  const [customOpen, setCustomOpen] = useState(false);
  const [hue, setHue] = useState(0);
  const [tone, setTone] = useState(0.5);

  const highlightOn = bg !== null;
  const solid = bg && isHexColor(bg) ? normalizeHex(bg) : null;
  const baseColor = isHexColor(color) ? normalizeHex(color) : '#FFFFFF';
  const activeColor = solid ?? baseColor;
  const paint = paintFor(color, bg);
  const glyphColor = solid ?? baseColor;
  const canShrink = size > TEXT_MIN_SIZE;
  const canGrow = size < TEXT_MAX_SIZE;

  const toneTrack = useMemo(
    () => [toneColor(hue, 0), toneColor(hue, 0.5), toneColor(hue, 1)] as const,
    [hue]
  );

  /**
   * Palet şeridi `memo` ile sarılıdır: her tuş vuruşunda 30'dan fazla renk
   * noktası yeniden çizilmesin diye geri çağrılar kararlıdır ve güncel
   * duruma/işleve ref üzerinden erişir. Android'de yazma akıcılığını bu belirler.
   */
  const paletteActions = useRef({ onPickColor, activeColor, customOpen });
  useEffect(() => {
    paletteActions.current = { onPickColor, activeColor, customOpen };
  });
  const handlePickPalette = useCallback((next: string) => {
    setCustomOpen(false);
    paletteActions.current.onPickColor(next);
  }, []);
  const handleTogglePicker = useCallback(() => {
    const current = paletteActions.current;
    if (current.customOpen) {
      setCustomOpen(false);
      return;
    }
    const start = slidersForColor(current.activeColor);
    setHue(start.hue);
    setTone(start.tone);
    setCustomOpen(true);
  }, []);

  function changeHue(ratio: number) {
    const nextHue = ratio * 360;
    setHue(nextHue);
    onPickColor(toneColor(nextHue, tone));
  }

  function changeTone(ratio: number) {
    setTone(ratio);
    onPickColor(toneColor(hue, ratio));
  }

  const customSelected = customOpen || !TEXT_PALETTE.includes(activeColor);

  return (
    <View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={t('story.composer.tapToType')}
        placeholderTextColor={paint.bg ? withAlpha(paint.color, 0.55) : 'rgba(255,255,255,0.45)'}
        multiline
        maxLength={MAX_TEXT_LENGTH}
        autoFocus
        style={[
          styles.input,
          {
            color: paint.color,
            backgroundColor: paint.bg ?? 'rgba(255,255,255,0.08)',
            borderColor: paint.bg ? withAlpha(paint.color, 0.22) : 'rgba(255,255,255,0.12)',
          },
        ]}
      />

      {/* Araç sırası: boyut · hizalama · vurgu */}
      <View style={styles.toolRow}>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('story.composer.textSize')} -`}
            disabled={!canShrink}
            onPress={() => onSizeChange(clampTextSize(size - sizeStep(size)))}
            style={({ pressed }) => [
              styles.toolButton,
              !canShrink ? styles.toolButtonOff : null,
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            <AppText style={styles.letterSmall}>A</AppText>
            <Ionicons name="remove" size={10} color="#FFFFFF" style={styles.signSmall} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('story.composer.textSize')} +`}
            disabled={!canGrow}
            onPress={() => onSizeChange(clampTextSize(size + sizeStep(size)))}
            style={({ pressed }) => [
              styles.toolButton,
              !canGrow ? styles.toolButtonOff : null,
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            <AppText style={styles.letterBig}>A</AppText>
            <Ionicons name="add" size={11} color="#FFFFFF" style={styles.signBig} />
          </Pressable>
        </View>

        <View style={styles.group}>
          {TEXT_ALIGNMENTS.map((option) => {
            const on = align === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityLabel={t(
                  option === 'left'
                    ? 'story.composer.alignLeft'
                    : option === 'right'
                      ? 'story.composer.alignRight'
                      : 'story.composer.alignCenter'
                )}
                accessibilityState={{ selected: on }}
                onPress={() => onAlignChange(option)}
                style={({ pressed }) => [
                  styles.toolButton,
                  on ? styles.toolButtonOn : null,
                  pressed ? { opacity: 0.7 } : null,
                ]}
              >
                <AlignGlyph align={option} active={on} />
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('story.composer.textBg')}
          accessibilityState={{ selected: highlightOn }}
          onPress={onToggleHighlight}
          style={({ pressed }) => [
            styles.toolButton,
            highlightOn ? styles.toolButtonOn : null,
            pressed ? { opacity: 0.7 } : null,
          ]}
        >
          <View
            style={[
              styles.highlightGlyph,
              highlightOn ? { backgroundColor: glyphColor, borderColor: glyphColor } : null,
            ]}
          >
            <AppText
              style={[
                styles.highlightLetter,
                { color: highlightOn ? contrastOn(glyphColor) : '#FFFFFF' },
              ]}
            >
              A
            </AppText>
          </View>
        </Pressable>
      </View>

      {/* Renk noktaları: başta gökkuşağı tekeri, ardından hazır palet. */}
      <TextPalette
        activeColor={activeColor}
        customSelected={customSelected}
        onPick={handlePickPalette}
        onTogglePicker={handleTogglePicker}
      />

      {customOpen ? (
        <View style={styles.picker}>
          <ColorSlider
            colors={HUE_TRACK}
            value={hue / 360}
            label={t('story.composer.textColor')}
            onChange={changeHue}
          />
          <ColorSlider
            colors={toneTrack}
            value={tone}
            label={t('story.composer.textColor')}
            onChange={changeTone}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Renk şeridi: gökkuşağı tekeri ve hazır palet. Yalnızca seçili renk ya da
 * özel seçici durumu değişince yeniden çizilir; yazarken olduğu gibi durur.
 */
const TextPalette = memo(function TextPalette({
  activeColor,
  customSelected,
  onPick,
  onTogglePicker,
}: {
  activeColor: string;
  customSelected: boolean;
  onPick: (color: string) => void;
  onTogglePicker: () => void;
}) {
  const { t } = useI18n();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.paletteScroll}
      contentContainerStyle={styles.paletteRow}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('story.composer.textColor')}
        accessibilityState={{ selected: customSelected }}
        onPress={onTogglePicker}
        hitSlop={4}
        style={({ pressed }) => [styles.swatchHit, pressed ? { opacity: 0.8 } : null]}
      >
        <LinearGradient
          colors={HUE_TRACK}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.wheelRing, customSelected ? styles.swatchSelected : null]}
        >
          <View style={[styles.wheelDot, { backgroundColor: activeColor }]} />
        </LinearGradient>
      </Pressable>

      {TEXT_PALETTE.map((swatch) => {
        const normalized = normalizeHex(swatch);
        const on = !customSelected && activeColor === normalized;
        return (
          <Pressable
            key={swatch}
            accessibilityRole="button"
            accessibilityLabel={t('story.composer.textColor')}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(swatch)}
            hitSlop={4}
            style={({ pressed }) => [styles.swatchHit, pressed ? { opacity: 0.8 } : null]}
          >
            <View
              style={[styles.swatchDot, { backgroundColor: swatch }, on ? styles.swatchSelected : null]}
            >
              {on ? <Ionicons name="checkmark" size={16} color={contrastOn(swatch)} /> : null}
            </View>
          </Pressable>
        );
      })}
      {/* Son noktanın sağda nefes payı: kenara yapışmasın. */}
      <View style={{ width: spacing.xs }} />
    </ScrollView>
  );
});

/** Hizalama simgesi: üç çubuk seçilen kenara yaslanır. */
function AlignGlyph({ align, active }: { align: StoryTextAlign; active: boolean }) {
  const tint = active ? '#FFFFFF' : 'rgba(255,255,255,0.72)';
  const barAlign = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
  return (
    <View style={{ width: 20, height: 14, justifyContent: 'space-between' }}>
      {[17, 10, 14].map((width, index) => (
        <View
          key={index}
          style={{
            height: 2.4,
            borderRadius: 2,
            width,
            alignSelf: barAlign,
            backgroundColor: tint,
          }}
        />
      ))}
    </View>
  );
}

/** Renk açısı / ton kaydırıcısı: parmak nereye değerse oran oraya düşer. */
function ColorSlider({
  colors,
  value,
  label,
  onChange,
}: {
  colors: readonly [string, string, ...string[]];
  value: number;
  label: string;
  onChange: (ratio: number) => void;
}) {
  const trackRef = useRef<ComponentRef<typeof View>>(null);
  const box = useRef({ left: 0, width: 0 });
  const [width, setWidth] = useState(0);
  const latest = useRef({ onChange });
  useEffect(() => {
    latest.current = { onChange };
  });

  const measure = useCallback(() => {
    trackRef.current?.measureInWindow((x, _y, w) => {
      if (w > 0) box.current = { left: x, width: w };
    });
  }, []);

  const applyPageX = useCallback((pageX: number) => {
    const current = box.current;
    if (current.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (pageX - current.left) / current.width));
    latest.current.onChange(ratio);
  }, []);

  const pageXOf = (event: GestureResponderEvent) => {
    const touches = event.nativeEvent.touches;
    const touch = touches && touches.length > 0 ? touches[0] : event.nativeEvent;
    return touch.pageX;
  };

  const responder = useMemo(
    () =>
      // Elleçleyiciler ref'leri yalnızca dokunuş geri çağrılarında okur; fabrika
      // çağrısı bu yüzden muaf tutulur.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const pageX = pageXOf(event);
          trackRef.current?.measureInWindow((x, _y, w) => {
            if (w > 0) box.current = { left: x, width: w };
            applyPageX(pageX);
          });
        },
        onPanResponderMove: (event) => applyPageX(pageXOf(event)),
      }),
    [applyPageX]
  );

  const ratio = Math.min(1, Math.max(0, value));
  const thumbLeft = Math.max(
    0,
    Math.min(width - THUMB_SIZE, ratio * width - THUMB_SIZE / 2)
  );

  return (
    <View
      ref={trackRef}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
        measure();
      }}
      style={styles.sliderTrack}
      {...responder.panHandlers}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[styles.sliderThumb, { left: thumbLeft }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 46,
    maxHeight: 104,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    fontSize: INPUT_FONT_SIZE,
    lineHeight: INPUT_LINE_HEIGHT,
    fontWeight: '600',
    textAlign: 'center',
    overflow: 'hidden',
  },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  group: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  toolButton: {
    width: 40,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  toolButtonOn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderColor: 'rgba(255,255,255,0.7)',
  },
  toolButtonOff: { opacity: 0.35 },
  letterSmall: { fontSize: 14, lineHeight: 18, fontWeight: '700', color: '#FFFFFF' },
  letterBig: { fontSize: 18, lineHeight: 22, fontWeight: '700', color: '#FFFFFF' },
  signSmall: { marginLeft: -1, marginTop: 4 },
  signBig: { marginLeft: -1 },
  highlightGlyph: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  highlightLetter: { fontSize: 14, lineHeight: 17, fontWeight: '800' },
  paletteScroll: { flexGrow: 0, marginTop: spacing.sm },
  paletteRow: { alignItems: 'center', gap: 6, paddingVertical: 1 },
  swatchHit: {
    width: SWATCH_HIT,
    height: SWATCH_HIT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: SWATCH_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  swatchSelected: {
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.05 }],
  },
  wheelRing: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: SWATCH_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  wheelDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  picker: { gap: spacing.sm, marginTop: spacing.sm },
  sliderTrack: {
    height: SLIDER_HEIGHT,
    borderRadius: radius.full,
    overflow: 'hidden',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  sliderThumb: {
    position: 'absolute',
    top: (SLIDER_HEIGHT - THUMB_SIZE) / 2,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(0,0,0,0.35)',
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
