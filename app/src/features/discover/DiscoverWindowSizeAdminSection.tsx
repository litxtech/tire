import { useCallback, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtRelative } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  ChipBar,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  SectionTitle,
  StatusBadge,
} from '@/features/admin/ui';
import { DISCOVER_CARD_ASPECT } from './components/DiscoverCard';
import {
  clampDiscoverCardColumns,
  computeDiscoverGrid,
  DISCOVER_CARD_COLUMNS_DEFAULT,
  DISCOVER_GRID_GAP,
} from './cardGrid';

interface DiscoverLayoutSettings {
  card_columns: number;
  updated_at: string | null;
}

const SIZE_OPTIONS = [
  { value: '3', label: 'Küçük · 3 sütun' },
  { value: '2', label: 'Orta · 2 sütun' },
  { value: '1', label: 'Büyük · tek sütun' },
];

function sizeName(columns: number): string {
  if (columns >= 3) return 'Küçük';
  if (columns === 2) return 'Orta';
  return 'Büyük';
}

const SAMPLE_PEOPLE = [
  { name: 'Elif, 24', variant: 0, online: true },
  { name: 'Merve, 27', variant: 1, online: false },
  { name: 'Zeynep, 22', variant: 2, online: true },
  { name: 'Deniz, 29', variant: 3, online: false },
  { name: 'Sude, 25', variant: 1, online: false },
  { name: 'Ece, 21', variant: 2, online: true },
  { name: 'Buse, 26', variant: 0, online: false },
];

const CARD_GRADIENTS: readonly (readonly [string, string, string])[] = [
  ['#2c3a5e', '#4c5f9e', '#8a6fd1'],
  ['#5a2c4a', '#9a3f78', '#e06aa5'],
  ['#1f4a44', '#2f7d6d', '#7cc7a8'],
  ['#4a3a1f', '#8a6a2a', '#d8a94a'],
];

const LIVE_GRADIENT = ['#3b2a55', '#6d3f8f', '#c0447f'] as const;
const LOVED_GRADIENT = ['#3a2f24', '#6b4a2a', '#b07a3a'] as const;
const LIVE_NAMES = ['Ayşe', 'Melis', 'Derya', 'Nazlı'];
const LOVED_NAMES = ['Elif', 'Merve', 'Zeynep', 'Deniz'];

/**
 * Önizleme: uygulamadaki kişi penceresi ızgarasının aynısı — üstte Canlı
 * Yayın rayı, hemen altında En Sevilenler rayı, altında seçilen sütun
 * sayısına göre hesaplanan kişi pencereleri. Genişlik, bulunduğu kabın
 * genişliğinden ölçülür; hesap cardGrid.ts ile birebir aynıdır.
 */
function LayoutPreview({ columns }: { columns: number }) {
  const [width, setWidth] = useState(0);
  const safeColumns = clampDiscoverCardColumns(columns);
  const grid = width > 0 ? computeDiscoverGrid(width, safeColumns) : null;

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    setWidth((prev) => (Math.abs(prev - next) > 1 ? next : prev));
  }, []);

  const rows: (typeof SAMPLE_PEOPLE)[] = [];
  if (grid) {
    for (let index = 0; index < SAMPLE_PEOPLE.length; index += safeColumns) {
      rows.push(SAMPLE_PEOPLE.slice(index, index + safeColumns));
    }
  }
  const compact = grid ? grid.cardWidth < 130 : false;

  return (
    <View
      onLayout={onLayout}
      style={{
        borderRadius: radius.lg,
        backgroundColor: '#0e0d14',
        overflow: 'hidden',
        paddingVertical: spacing.sm,
        gap: spacing.sm,
        minHeight: 140,
      }}
    >
      {grid ? (
        <>
          <View style={{ paddingHorizontal: 12, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444' }} />
              <AppText style={{ color: '#fff', fontWeight: '700', fontSize: 10.5 }}>
                Canlı Yayın
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, overflow: 'hidden' }}>
              {LIVE_NAMES.map((name) => (
                <View
                  key={name}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: 'rgba(239,68,68,0.75)',
                    justifyContent: 'flex-end',
                    padding: 5,
                  }}
                >
                  <LinearGradient
                    colors={LIVE_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <AppText numberOfLines={1} style={{ color: '#fff', fontSize: 8, fontWeight: '700' }}>
                    {name}
                  </AppText>
                </View>
              ))}
            </View>
          </View>

          <View style={{ paddingHorizontal: 12, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="star" size={11} color="#facc15" />
              <AppText style={{ color: '#fff', fontWeight: '700', fontSize: 10.5 }}>
                En Sevilenler
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, overflow: 'hidden' }}>
              {LOVED_NAMES.map((name) => (
                <View
                  key={name}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: 'rgba(250,204,21,0.5)',
                    justifyContent: 'flex-end',
                    padding: 5,
                  }}
                >
                  <LinearGradient
                    colors={LOVED_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <AppText numberOfLines={1} style={{ color: '#fff', fontSize: 8, fontWeight: '700' }}>
                    {name}
                  </AppText>
                </View>
              ))}
            </View>
          </View>

          <View style={{ paddingHorizontal: 12, alignItems: 'center' }}>
            {rows.map((row, rowIndex) => (
              <View
                key={rowIndex}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'center',
                  gap: DISCOVER_GRID_GAP,
                  paddingTop: rowIndex === 0 ? 0 : DISCOVER_GRID_GAP,
                }}
              >
                {row.map((person) => (
                  <View
                    key={person.name}
                    style={{
                      width: grid.cardWidth,
                      aspectRatio: DISCOVER_CARD_ASPECT,
                      borderRadius: radius.lg,
                      overflow: 'hidden',
                      backgroundColor: '#1b1926',
                    }}
                  >
                    <LinearGradient
                      colors={CARD_GRADIENTS[person.variant]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <LinearGradient
                      colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']}
                      start={{ x: 0, y: 0.35 }}
                      end={{ x: 0, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    {person.online ? (
                      <View
                        style={{
                          position: 'absolute',
                          top: 5,
                          left: 5,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          backgroundColor: 'rgba(0,0,0,0.55)',
                          borderRadius: 999,
                          paddingHorizontal: 5,
                          paddingVertical: 1.5,
                        }}
                      >
                        <View
                          style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#22c55e' }}
                        />
                        <AppText style={{ color: '#fff', fontSize: 7.5, fontWeight: '700' }}>
                          Çevrimiçi
                        </AppText>
                      </View>
                    ) : null}
                    <View
                      style={{
                        position: 'absolute',
                        left: compact ? 6 : 8,
                        right: compact ? 6 : 8,
                        bottom: compact ? 6 : 8,
                        flexDirection: 'row',
                        alignItems: 'flex-end',
                        justifyContent: 'space-between',
                        gap: 4,
                      }}
                    >
                      <AppText
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          color: '#fff',
                          fontWeight: '700',
                          fontSize: compact ? 10 : 12,
                          lineHeight: compact ? 12 : 15,
                        }}
                      >
                        {person.name}
                      </AppText>
                      <View
                        style={{
                          width: compact ? 18 : 22,
                          height: compact ? 18 : 22,
                          borderRadius: 999,
                          backgroundColor: colors.accent,
                          borderWidth: 1.5,
                          borderColor: 'rgba(255,255,255,0.85)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="videocam" size={compact ? 8 : 10} color="#fff" />
                      </View>
                    </View>
                  </View>
                ))}
                {row.length < safeColumns ? (
                  <View
                    style={{
                      width: grid.cardWidth,
                      aspectRatio: DISCOVER_CARD_ASPECT,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: 'rgba(255,255,255,0.28)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={compact ? 11 : 14}
                      color="rgba(255,255,255,0.55)"
                    />
                    <AppText style={{ color: 'rgba(255,255,255,0.55)', fontSize: 8.5 }}>
                      Bitti
                    </AppText>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * Kişi penceresi boyutu yönetici kartı: Kişiler (Keşfet) sayfasında bir satırda
 * kaç pencere yan yana duracağı (1 büyük / 2 orta / 3 küçük) seçilir. Seçim
 * canlı önizlemeyle birlikte tek RPC ile kaydedilir; denetim kaydına
 * 'discover_layout_settings_updated' olarak yazılır.
 */
export function DiscoverWindowSizeAdminSection() {
  const { has } = useAdmin();
  const canManage = has('settings.manage');
  const query = useAdminQuery(
    useCallback(() => adminRpc<DiscoverLayoutSettings>('admin_get_discover_layout_settings'), [])
  );

  const [open, setOpen] = useState(false);
  const [columns, setColumns] = useState<number>(DISCOVER_CARD_COLUMNS_DEFAULT);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = query.data;
  const savedColumns = clampDiscoverCardColumns(data?.card_columns);

  const openSheet = () => {
    setColumns(savedColumns);
    setReason('');
    setError(null);
    setOpen(true);
  };

  const closeSheet = () => {
    if (busy) return;
    setOpen(false);
    setReason('');
    setError(null);
  };

  const save = async () => {
    if (busy) return;
    if (reason.trim().length < 3) {
      setError('İşlem nedeni en az 3 karakter olmalı.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_update_discover_layout_settings', {
        p_card_columns: columns,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setOpen(false);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  return (
    <>
      <SectionTitle
        right={
          canManage && data ? <ActionPill label="Düzenle" icon="create" onPress={openSheet} /> : null
        }
      >
        Kişi penceresi boyutu
      </SectionTitle>
      <SectionCard
        title="Kişiler (Keşfet) kart boyutu"
        subtitle="Bir satırda kaç kişi penceresinin yan yana duracağını belirler. Canlı Yayın rayı listenin en üstünde, hemen altında En Sevilenler rayı durur."
      >
        {query.loading && !data ? <LoadingBlock /> : null}
        {query.error && !data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {data ? (
          <>
            <KeyValueList
              rows={[
                {
                  label: 'Pencere boyutu',
                  value: (
                    <StatusBadge
                      label={`${sizeName(savedColumns)} · ${savedColumns} sütun`}
                      tone={savedColumns === 2 ? 'success' : 'accent'}
                    />
                  ),
                },
                { label: 'Son güncelleme', value: fmtRelative(data.updated_at) },
              ]}
            />
            <AppText variant="caption" color={colors.textSecondary}>
              Önizleme (bu ekran genişliği)
            </AppText>
            <LayoutPreview columns={savedColumns} />
          </>
        ) : null}
      </SectionCard>

      <ReasonSheet
        visible={open}
        title="Kişi penceresi boyutunu düzenle"
        description="Pencere boyutunu seçin; canlı önizleme anında güncellenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={closeSheet}
        onConfirm={save}
      >
        <AppText variant="caption" color={colors.textSecondary}>
          Pencere boyutu
        </AppText>
        <ChipBar
          options={SIZE_OPTIONS}
          value={String(columns)}
          scroll={false}
          onChange={(value) => setColumns(clampDiscoverCardColumns(Number(value)))}
        />
        <AppText variant="small" color={colors.textSecondary}>
          Küçük: 3 pencere yan yana · Orta: 2 pencere (varsayılan) · Büyük: tek pencere, tam
          genişlik. Değişiklik açık uygulamalara en geç bir dakikada yansır.
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          Canlı önizleme
        </AppText>
        <LayoutPreview columns={columns} />
      </ReasonSheet>
    </>
  );
}
