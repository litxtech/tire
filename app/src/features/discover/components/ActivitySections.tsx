import { Ionicons } from '@expo/vector-icons';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { fetchDiscoverActivitySections, type DiscoverActivitySection } from '../api';
import type { DiscoverFilters, DiscoverUser } from '../types';
import { DISCOVER_CARD_ASPECT, DiscoverCard } from './DiscoverCard';

/**
 * Keşfet listesinin dibinde çevrimdışı hesapların akışa karışması.
 *
 * "Yalnızca çevrimiçi" filtresi yüzünden liste 4-6 kartta bitip ekran boş
 * kalıyordu. Burası o boşluğu, son görülmesine göre sıralanmış ve dürüstçe
 * etiketlenmiş hesaplarla doldurur: istemci RPC'yi yalnızca liste bittiğinde
 * bir kez çağırır, sonuç gelmezse hiçbir şey çizmez, tekrar denemeye girmez.
 *
 * Kartlar bölüm başlığına gömülmez: ana listenin aynı iki sütunlu ızgarasında
 * devam ederler. Bölüm başlıkları kaldırıldığı için listede tek bir ince
 * etiket satırı kalır ("bu kişiler çevrimiçi değil") ve kartlar sessizce,
 * tek seferde yumuşak bir belirişle yerini alır; atlama ve sarsılma olmaz.
 *
 * Ek istek yok: RPC zaten liste tükendiğinde tek sefer çağrılır, sonuç bellekte
 * tutulur, filtre imzası değişmeden yenisi çekilmez.
 */

/** Akışa ilk düşecek kart sayısı; devamı düğmeyle açılır (40 kart tek seferde bağlanmasın). */
const INITIAL_CARDS = 16;
/** Beliriş süresi: kısa ve tek seferlik; kartlar tek tek gelmez, blok birlikte akar. */
const REVEAL_MS = 320;

interface ActivitySectionsProps {
  /** Ana listede görünen kullanıcılar; aynı kart iki kez çizilmesin diye geçirilir. */
  users: DiscoverUser[];
  filters: DiscoverFilters;
  /** Yöneticinin/kişinin yerel olarak gizledikleri; bölümde de gösterilmez. */
  hiddenIds: ReadonlySet<string>;
  /**
   * Ana liste gerçekten bitti mi ve bölüm çekilebilir mi? Çağıran taraf
   * "yalnızca çevrimiçi" filtresiyle arama yapmadığını da buraya dahil eder;
   * bileşen kendisi yalnızca özellik anahtarına bakar.
   */
  active: boolean;
  onOpen: (user: DiscoverUser) => void;
  onCall: (user: DiscoverUser) => void;
  onReport: (user: DiscoverUser) => void;
  onAdmin?: (user: DiscoverUser) => void;
  onHide?: (user: DiscoverUser) => void;
  adminEnabled?: boolean;
}

/** Bölümleri tek kart dizisine indirger; sıralama sunucudan (bucket) gelir. */
function flattenSections(sections: DiscoverActivitySection[]): DiscoverUser[] {
  const users: DiscoverUser[] = [];
  for (const section of sections) {
    for (const user of section.users) users.push(user);
  }
  return users;
}

export const ActivitySections = memo(function ActivitySections({
  users,
  filters,
  hiddenIds,
  active,
  onOpen,
  onCall,
  onReport,
  onAdmin,
  onHide,
  adminEnabled = false,
}: ActivitySectionsProps) {
  const sectionsOn = useFeature('discover.activity_sections');
  const { t } = useI18n();
  const [sections, setSections] = useState<DiscoverActivitySection[]>([]);
  const [expanded, setExpanded] = useState(false);
  // Çekilen imza; aynı liste/filtre için tekrar istek atılmaz.
  const [fetchedKey, setFetchedKey] = useState<string | null>(null);
  // Blok tek seferde yumuşakça belirir: ilk boş→dolu geçişte oynar, sonrasında
  // her kart güncellemesinde yeniden çizilmez.
  const [reveal] = useState(() => new Animated.Value(0));
  const revealed = useRef(false);

  // Yerel olarak gizlenenler ana listeden düşürülmüş olabilir; alt bölümde de
  // görünmesinler. Dizi kimliği yalnızca gerçek değişimde yenilenir.
  const excludeIds = useMemo(() => {
    const ids: string[] = [];
    for (const user of users) {
      if (!hiddenIds.has(user.id)) ids.push(user.id);
    }
    return ids;
  }, [users, hiddenIds]);

  const signature = useMemo(
    () =>
      JSON.stringify([
        filters.countryCodes,
        filters.minPrice,
        filters.maxPrice,
        filters.languageCodes,
        filters.minAge,
        filters.maxAge,
        excludeIds.length,
        excludeIds[0] ?? '',
        excludeIds[excludeIds.length - 1] ?? '',
      ]),
    [filters, excludeIds]
  );

  useEffect(() => {
    if (!sectionsOn || !active) {
      // Filtre kapanınca veya liste yeniden dolunca eski bölümler geçersizdir.
      if (fetchedKey !== null) setFetchedKey(null);
      setExpanded(false);
      revealed.current = false;
      reveal.setValue(0);
      setSections((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    if (fetchedKey === signature) return;

    let cancelled = false;
    void fetchDiscoverActivitySections({ ...filters, search: '' }, excludeIds)
      .then((rows) => {
        if (cancelled) return;
        setSections(rows);
        setFetchedKey(signature);
      })
      .catch(() => {
        if (cancelled) return;
        // Bölüm yedek içeriktir: hata listeyi bozmaz, tekrar denemeye girmez.
        setSections([]);
        setFetchedKey(signature);
      });

    return () => {
      cancelled = true;
    };
  }, [sectionsOn, active, signature, filters, excludeIds, fetchedKey, reveal]);

  const all = useMemo(
    () =>
      hiddenIds.size === 0
        ? flattenSections(sections)
        : flattenSections(sections).filter((user) => !hiddenIds.has(user.id)),
    [sections, hiddenIds]
  );

  // Boş→dolu geçişte tek seferlik beliriş. Kaydırma sırasında tekrar tetiklenmez.
  useEffect(() => {
    if (all.length === 0) {
      revealed.current = false;
      reveal.setValue(0);
      return;
    }
    if (revealed.current) return;
    revealed.current = true;
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: REVEAL_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [all.length, reveal]);

  const shown = expanded ? all : all.slice(0, INITIAL_CARDS);
  const restCount = expanded ? 0 : Math.max(0, all.length - INITIAL_CARDS);

  if (!sectionsOn || !active || shown.length === 0) return null;

  return (
    <Animated.View
      style={[
        styles.root,
        { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
      ]}
    >
      {/* Tek ince etiket: kartlar çevrimdışı olduğu için dürüstçe söylenir. */}
      <View style={styles.captionRow}>
        <View style={styles.captionDot} />
        <AppText variant="caption" color={colors.muted} style={styles.caption}>
          {t('discover.sections.note')}
        </AppText>
      </View>
      {shown.map((user, index) =>
        index % 2 === 0 ? (
          <View key={user.id} style={styles.row}>
            <DiscoverCard
              user={user}
              onPress={() => onOpen(user)}
              onCall={() => onCall(user)}
              onReport={() => onReport(user)}
              onAdmin={adminEnabled && onAdmin ? () => onAdmin(user) : undefined}
              onHide={onHide ? () => onHide(user) : undefined}
            />
            {shown[index + 1] ? (
              <DiscoverCard
                user={shown[index + 1]}
                onPress={() => onOpen(shown[index + 1])}
                onCall={() => onCall(shown[index + 1])}
                onReport={() => onReport(shown[index + 1])}
                onAdmin={adminEnabled && onAdmin ? () => onAdmin(shown[index + 1]) : undefined}
                onHide={onHide ? () => onHide(shown[index + 1]) : undefined}
              />
            ) : (
              // Tek kalan kartın yarım genişlikte durmaması için hizalama payı.
              <View
                style={{ flex: 1, aspectRatio: DISCOVER_CARD_ASPECT, borderRadius: radius.lg }}
              />
            )}
          </View>
        ) : null
      )}
      {restCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded(true)}
          style={styles.more}
        >
          <Ionicons name="time-outline" size={15} color={colors.accent} />
          <AppText variant="caption" color={colors.accent} style={styles.moreText}>
            {t('discover.sections.more', { count: restCount })}
          </AppText>
        </Pressable>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  root: {
    // Ana listeyle arasında büyük boşluk kalmasın: etiket bitişe bitişe, kartlar
    // onun altından aynı ızgarayla devam eder.
    marginTop: spacing.sm,
  },
  captionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
    paddingTop: spacing.xs,
  },
  captionDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.muted,
  },
  caption: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  moreText: {
    fontWeight: '700',
  },
});