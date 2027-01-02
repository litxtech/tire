import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { AdminMapView } from './AdminMapView';
import { useAdmin } from './AdminContext';
import { fmtNumber } from './format';
import { useAdminQuery } from './hooks';
import { loadAdminUserMap } from './userMap';
import { buildAdminUserMapView } from './userMapView';

/**
 * Yönetim merkezinin en üstündeki canlı kullanıcı haritası önizlemesi.
 * Dokununca tam ekran Kullanıcı Haritası açılır; harita yalnızca önizleme
 * olduğu için dokunuşları yakalamaz, sayfa kaydırması rahat kalır.
 */
export function AdminMapPreview() {
  const { has } = useAdmin();
  const { language } = useI18n();
  const router = useRouter();
  const enabled = has('users.view');
  const query = useAdminQuery(loadAdminUserMap, enabled);
  const view = useMemo(() => buildAdminUserMapView(query.data, language), [query.data, language]);

  if (!enabled) return null;

  const summary = query.data
    ? view.latest
      ? `Son konum @${view.latest.username ?? '—'}`
      : `${fmtNumber(query.data.total_users)} hesap`
    : null;
  const countrySummary = query.data ? `${fmtNumber(query.data.countries.length)} ülke` : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Kullanıcı haritasını tam ekran aç"
      onPress={() => router.push('/admin/user-map' as Href)}
      style={({ pressed }) => ({
        marginTop: spacing.sm,
        marginBottom: spacing.xs,
        height: 200,
        borderRadius: 22,
        overflow: 'hidden',
        backgroundColor: colors.surfaceStrong,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.92 : 1,
      })}
    >
      {query.data ? (
        <View pointerEvents="none" style={{ flex: 1 }}>
          <AdminMapView
            initialCenter={view.center}
            initialZoom={view.zoom}
            markers={view.markers}
            style={{ flex: 1 }}
          />
        </View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
          {query.loading ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <Ionicons name="map-outline" size={28} color={colors.muted} />
          )}
          <AppText variant="caption" color={colors.textSecondary}>
            {query.error ? 'Harita önizlemesi yüklenemedi' : 'Harita yükleniyor…'}
          </AppText>
        </View>
      )}

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          right: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            shadowColor: colors.text,
            shadowOpacity: 0.16,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
          }}
        >
          <Ionicons name="map" size={14} color={colors.accent} />
          <AppText variant="caption" color={colors.text} style={{ fontWeight: '800' }}>
            Kullanıcı Haritası
          </AppText>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 9,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: colors.primary,
            shadowColor: colors.text,
            shadowOpacity: 0.16,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
          }}
        >
          <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '800' }}>
            Tam ekran
          </AppText>
          <Ionicons name="expand-outline" size={13} color={colors.onPrimary} />
        </View>
      </View>

      {query.data ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 10,
            right: 10,
            bottom: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.sm,
          }}
        >
          <View
            style={{
              flexShrink: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              shadowColor: colors.text,
              shadowOpacity: 0.16,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: colors.success,
              }}
            />
            <AppText variant="caption" color={colors.text} numberOfLines={1} style={{ fontWeight: '700' }}>
              {summary}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              · {countrySummary}
            </AppText>
          </View>
          <View
            style={{
              paddingHorizontal: 7,
              paddingVertical: 4,
              borderRadius: 8,
              backgroundColor: colors.background,
              opacity: 0.9,
            }}
          >
            <AppText variant="caption" color={colors.muted} style={{ fontSize: 8 }}>
              {Platform.OS === 'ios' ? 'Apple Haritalar' : '© Mapbox · © OSM'}
            </AppText>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}
