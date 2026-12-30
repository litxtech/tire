import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import {
  fetchPlaceSuggestions,
  labelForPoint,
  readDevicePoint,
  type PlaceSuggestion,
} from '@/features/maps/places';
import type { GeoPoint } from '@/features/maps/types';

/**
 * Hikâyeye konum etiketi eklerken kullanılan arama yüzeyi.
 *
 * Instagram'ın akışı burada da kuruludur: panel açılır açılmaz cihaz çevresindeki
 * yerler listelenir, yazmaya başlayınca liste aramaya döner ve bir satıra
 * dokunmak etiketi anında yerleştirir. Liste `onApply` ile tek noktadan çıkar;
 * koordinat yalnızca gerçekten seçilmiş bir yer varsa yazılır, elle yazılan
 * serbest metin haritasız kalır.
 *
 * İstekler sıraya alınır: yavaş bir "yakındaki yerler" yanıtı, ondan sonra
 * gelen "taksim" aramasının üstüne yazmamalı. `seqRef` bunu sağlar.
 */

/** Tuşa basma ritminde istek patlatmamak için bekleme. */
const DEBOUNCE_MS = 320;

const MAX_LABEL = 96;

type PanelError = 'story.composer.locationDenied' | 'maps.locationUnavailable';

export interface StoryLocationPanelProps {
  /** Panele girilirken kutuda duran metin (varsa seçili etiket). */
  initialLabel: string;
  /** Boş label konumu kaldırır; koordinat yoksa etiket haritasızdır. */
  onApply: (label: string, lat: number | null, lng: number | null) => void;
  /**
   * Panelden uygulamadan çıkış: kullanıcı yazdığı konumu paylaşmaktan
   * vazgeçtiğinde çarpıya ya da sahnenin boşluğuna dokunur. Var olan konum
   * katmanı olduğu gibi kalır.
   */
  onCancel: () => void;
}

export function StoryLocationPanel({ initialLabel, onApply, onCancel }: StoryLocationPanelProps) {
  const { t, language } = useI18n();
  const [query, setQuery] = useState(initialLabel);
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<PanelError | null>(null);
  const pointRef = useRef<GeoPoint | null>(null);
  const askedRef = useRef(false);
  const seqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  const search = useCallback(
    async (value: string) => {
      const seq = seqRef.current + 1;
      seqRef.current = seq;
      setSearching(true);
      // Çevre önerileri konum olmadan da anlamlı olsun diye cihaz konumu bir kez
      // denenir; izin reddedilirse ikinci bir istek daha yapılmaz.
      if (!pointRef.current && !askedRef.current) {
        askedRef.current = true;
        pointRef.current = await readDevicePoint();
      }
      const list = await fetchPlaceSuggestions({
        query: value,
        point: pointRef.current,
        language,
      });
      if (!mountedRef.current || seq !== seqRef.current) return;
      setPlaces(list);
      setSearching(false);
    },
    [language]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void search(query.trim());
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, search]);

  function submitTyped() {
    const label = query.trim();
    if (!label) {
      onApply('', null, null);
      return;
    }
    const match = places.find((place) => place.name.toLowerCase() === label.toLowerCase());
    onApply(label.slice(0, MAX_LABEL), match?.latitude ?? null, match?.longitude ?? null);
  }

  async function addCurrentPlace() {
    setError(null);
    setLocating(true);
    try {
      askedRef.current = true;
      const point = await readDevicePoint();
      pointRef.current = point;
      if (!point) {
        setError('story.composer.locationDenied');
        return;
      }
      const label = await labelForPoint(point, language);
      if (!mountedRef.current) return;
      onApply(label || `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`, point.latitude, point.longitude);
    } catch {
      setError('maps.locationUnavailable');
    } finally {
      if (mountedRef.current) setLocating(false);
    }
  }

  const empty = !searching && places.length === 0;

  return (
    <View style={styles.host}>
      <View style={styles.inputRow}>
        <Ionicons name="search" size={16} color="rgba(255,255,255,0.65)" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('story.composer.locationSearchPlaceholder')}
          placeholderTextColor="rgba(255,255,255,0.55)"
          maxLength={MAX_LABEL}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={submitTyped}
          style={styles.input}
        />
        {searching ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
        <Pressable accessibilityRole="button" onPress={submitTyped} hitSlop={8} style={styles.iconButton}>
          <Ionicons name="checkmark" size={24} color="#FFFFFF" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onCancel}
          hitSlop={8}
          style={styles.iconButton}
        >
          <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => void addCurrentPlace()}
        disabled={locating}
        style={({ pressed }) => [styles.locateRow, pressed || locating ? { opacity: 0.7 } : null]}
      >
        {locating ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons name="locate-outline" size={18} color="#FFFFFF" />
        )}
        <AppText variant="caption" color="#FFFFFF">
          {t('story.composer.useMyLocation')}
        </AppText>
      </Pressable>

      {error ? (
        <AppText variant="small" color="#FF9A9A">
          {t(error)}
        </AppText>
      ) : null}

      {places.length > 0 ? (
        <AppText variant="small" color="rgba(255,255,255,0.6)" style={styles.section}>
          {query.trim() ? t('story.composer.locationResults') : t('story.composer.locationNearby')}
        </AppText>
      ) : null}

      {empty ? (
        <AppText variant="small" color="rgba(255,255,255,0.6)" style={styles.section}>
          {t('story.composer.locationEmpty')}
        </AppText>
      ) : (
        <ScrollView
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {places.map((place) => (
            <Pressable
              key={`${place.kind}-${place.latitude}-${place.longitude}-${place.name}`}
              accessibilityRole="button"
              onPress={() => onApply(place.name, place.latitude, place.longitude)}
              style={({ pressed }) => [styles.row, pressed ? { opacity: 0.75 } : null]}
            >
              <Ionicons name="location" size={16} color="rgba(255,255,255,0.85)" />
              <View style={styles.rowText}>
                <AppText variant="body" color="#FFFFFF" numberOfLines={1}>
                  {place.name}
                </AppText>
                {place.address ? (
                  <AppText variant="small" color="rgba(255,255,255,0.6)" numberOfLines={1}>
                    {place.address}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { gap: spacing.xs },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    paddingVertical: 8,
  },
  iconButton: { padding: 2, alignItems: 'center', justifyContent: 'center' },
  locateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    minHeight: 38,
  },
  section: { marginTop: spacing.xs, paddingHorizontal: 2 },
  list: { maxHeight: 196 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
  },
  rowText: { flex: 1, gap: 1 },
});
