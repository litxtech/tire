import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { fetchSearchSuggestions } from '@/features/agencies/api';
import type { SearchSuggestionResult } from '@/features/agencies/types';
import { useI18n } from '@/i18n';

interface AgencySuggestionPanelProps {
  /** Arama kutusundaki ham metin; kırpma ve bekleme burada yönetilir. */
  query: string;
  /** Seçili ülke kodları; Keşfet'in ülke çipleriyle aynı dil. */
  countries?: string[] | null;
  minCreators?: number;
  minTeam?: number;
  recentOnly?: boolean;
  /** Kişi satırı: kişisel profil ekranı. */
  onOpenProfile: (params: { username: string; id: string }) => void;
  /** Ajans satırı: ajansın kendi vitrin sayfası. */
  onOpenAgency: (params: { username: string; id: string }) => void;
}

const EMPTY_RESULT: SearchSuggestionResult = {
  query: null,
  people: [],
  agencies: [],
  agencyTotal: 0,
};

/**
 * Keşfet arama kutusunun birleşik önerisi: tek kutuda Kişiler ve Ajanslar.
 *
 * Öneri, alttaki filtreli listenin yerini almaz; onun üstünde kısa bir önizleme
 * olarak durur. Görünürlük kapuları sunucu tarafındadır: kişi grubu Keşfet'in
 * `discover_users_page` kümesinden gelir (ajans kimlikleri ayrı gruptadır),
 * ajans grubu `agency_leaderboard` ile aynı kapıları kullanır.
 *
 * Payload'da para alanı yoktur; panel de coin/fiyat göstermez.
 */
export function AgencySuggestionPanel({
  query,
  countries,
  minCreators,
  minTeam,
  recentOnly,
  onOpenProfile,
  onOpenAgency,
}: AgencySuggestionPanelProps) {
  const { t } = useI18n();
  const trimmed = query.trim();
  const key = trimmed.toLowerCase();
  const [state, setState] = useState<{ key: string; result: SearchSuggestionResult }>({
    key: '',
    result: EMPTY_RESULT,
  });
  const epochRef = useRef(0);

  useEffect(() => {
    if (!key) return;
    const epoch = ++epochRef.current;
    const timer = setTimeout(() => {
      fetchSearchSuggestions(
        trimmed,
        { countries, minCreators, minTeam, recentOnly },
        { people: 6, agencies: 5 }
      ).then((result) => {
        if (epoch === epochRef.current) setState({ key, result });
      });
    }, 280);
    return () => clearTimeout(timer);
  }, [countries, key, minCreators, minTeam, recentOnly, trimmed]);

  const loading = state.key !== key;
  const result = state.key === key ? state.result : EMPTY_RESULT;
  const hasRows = result.people.length > 0 || result.agencies.length > 0;

  // RPC henüz veritabanında yoksa boş döner; o durumda panel hiç çizilmez ve
  // altındaki filtreli liste tek sonuç kaynağı olarak kalır.
  if (!trimmed || (!loading && !hasRows)) return null;

  return (
    <ScrollView style={styles.panel} keyboardShouldPersistTaps="handled">
      {loading ? (
        <View style={styles.loadingRow}>
          <Ionicons name="search-outline" size={14} color={colors.muted} />
          <AppText variant="small" color={colors.muted}>
            {trimmed}
          </AppText>
        </View>
      ) : null}

      {!loading && result.people.length > 0 ? (
        <View style={styles.group}>
          <AppText variant="caption" color={colors.muted} style={styles.groupTitle}>
            {t('discover.surface.people')}
          </AppText>
          {result.people.map((person) => (
            <Pressable
              key={person.userId}
              accessibilityRole="button"
              accessibilityLabel={person.displayName || person.username}
              onPress={() => onOpenProfile({ username: person.username, id: person.userId })}
              style={({ pressed }) => [styles.row, pressed ? { opacity: 0.85 } : null]}
            >
              {person.avatarUrl ? (
                <Image
                  source={{ uri: person.avatarUrl }}
                  style={styles.avatar}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={120}
                />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Ionicons name="person-outline" size={15} color={colors.muted} />
                </View>
              )}
              <View style={styles.rowBody}>
                <AppText variant="small" numberOfLines={1} style={styles.rowTitle}>
                  {person.displayName || `@${person.username}`}
                </AppText>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {`@${person.username}`}
                </AppText>
              </View>
              {person.isOnline ? <View style={styles.onlineDot} /> : null}
              <Ionicons name="chevron-forward" size={15} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {!loading && result.agencies.length > 0 ? (
        <View style={styles.group}>
          <AppText variant="caption" color={colors.muted} style={styles.groupTitle}>
            {result.agencyTotal > result.agencies.length
              ? `${t('discover.surface.agencies')} · ${result.agencyTotal}`
              : t('discover.surface.agencies')}
          </AppText>
          {result.agencies.map((agency) => (
            <Pressable
              key={agency.agencyId}
              accessibilityRole="button"
              accessibilityLabel={agency.name}
              onPress={() => {
                // Kimlik hesabı olmayan ajanslarda kullanıcı adı yok; rota adı
                // için sahipin adı kullanılır, kimlik zaten efektif kullanıcıyı taşır.
                const handle = agency.username ?? agency.ownerUsername;
                if (!handle || !agency.userId) return;
                onOpenAgency({ username: handle, id: agency.userId });
              }}
              style={({ pressed }) => [styles.row, pressed ? { opacity: 0.85 } : null]}
            >
              <AppText variant="small" color={colors.muted} style={styles.rank}>
                {agency.rank}
              </AppText>
              {agency.logoUrl ? (
                <Image
                  source={{ uri: agency.logoUrl }}
                  style={styles.logo}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={120}
                />
              ) : (
                <View style={[styles.logo, styles.avatarFallback]}>
                  <Ionicons name="business-outline" size={15} color={colors.muted} />
                </View>
              )}
              <View style={styles.rowBody}>
                <AppText variant="small" numberOfLines={1} style={styles.rowTitle}>
                  {agency.name}
                </AppText>
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {`${agency.activeCreators} ${t('discover.agencies.creators')} · ${agency.teamSize} ${t('discover.agencies.team')}`}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={15} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    panel: {
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      gap: spacing.sm,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      // Öneri akışın üstünde yüzen bir kutudur; ekranı kaplamasın.
      flexGrow: 0,
      maxHeight: 388,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    group: {
      gap: 2,
    },
    groupTitle: {
      fontWeight: '700',
      letterSpacing: 0.3,
      paddingHorizontal: 2,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.sm,
    },
    rank: {
      width: 16,
      textAlign: 'center',
      fontWeight: '700',
    },
    avatar: {
      width: 34,
      height: 34,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
    },
    logo: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceStrong,
    },
    avatarFallback: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBody: {
      flex: 1,
      flexShrink: 1,
      gap: 1,
    },
    rowTitle: {
      fontWeight: '600',
    },
    onlineDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.success,
    },
  })
);
