import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { fetchMySales } from '../api';
import { PRIVATE_PINK } from '../tokens';

const TILE_WIDTH = 104;
const TILE_RADIUS = radius.lg - 2;

type TileArt =
  | { kind: 'photo'; uri: string }
  | { kind: 'wash'; colors: readonly [string, string, string] }
  | { kind: 'add' };

/**
 * Profildeki "Özel Koleksiyon" şeridi.
 *
 * Karolar kısa tutulur (1:1.15) ve yumuşak tonlu zemin kullanır: gerçek önizleme
 * fotoğrafı varsa o gösterilir, yoksa hedefin renginin yumuşak geçişi. Köşedeki
 * ikon cam bir kürede, sayı cam bir rozette durur; gölge kartın dışına taşar
 * (içerik kırpma gölgeyi kesmesin diye gölge dış katmanda). "Yeni Set" karosu
 * doygun gradyan yerine kesik çizgili sakin bir ekleme kartıdır.
 */
function CollectionTile({
  label,
  icon,
  art,
  dark,
  count,
  onPress,
}: {
  label: string;
  icon: React.ReactNode;
  art: TileArt;
  dark: boolean;
  count?: number;
  onPress: () => void;
}) {
  const isAdd = art.kind === 'add';
  const addInk = dark ? '#FF8CC4' : '#C6005C';
  const baseBg = isAdd ? (dark ? 'rgba(255,22,133,0.10)' : '#FFF1F7') : dark ? '#2A0C1E' : '#F6D9E8';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: TILE_WIDTH,
        opacity: pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      {/* Gölge dış katmanda: iç katmandaki overflow:'hidden' gölgeyi kırpmasın. */}
      <View
        style={{
          width: TILE_WIDTH,
          borderRadius: TILE_RADIUS,
          backgroundColor: baseBg,
          shadowColor: isAdd ? PRIVATE_PINK : '#000000',
          shadowOpacity: isAdd ? 0.1 : dark ? 0.34 : 0.14,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 5 },
          elevation: 3,
        }}
      >
        <View
          style={{
            width: TILE_WIDTH,
            aspectRatio: 1 / 1.15,
            borderRadius: TILE_RADIUS,
            borderWidth: isAdd ? 1.5 : 1,
            borderStyle: isAdd ? 'dashed' : 'solid',
            borderColor: isAdd
              ? dark
                ? 'rgba(255,90,160,0.45)'
                : '#F7A9CC'
              : dark
                ? 'rgba(255,255,255,0.16)'
                : 'rgba(255,255,255,0.72)',
            overflow: 'hidden',
            backgroundColor: baseBg,
            justifyContent: 'flex-end',
            alignItems: 'flex-start',
            padding: 10,
          }}
        >
          {art.kind === 'photo' ? (
            <Image
              source={{ uri: art.uri }}
              contentFit="cover"
              transition={140}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
          ) : art.kind === 'wash' ? (
            <LinearGradient
              colors={[...art.colors] as [string, string, string]}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
          ) : null}

          {!isAdd ? (
            <>
              {/* Üstte yumuşak ışık: yüzey düz karton gibi değil, cam gibi okunur. */}
              <LinearGradient
                colors={['rgba(255,255,255,0.24)', 'rgba(255,255,255,0)']}
                start={{ x: 0.2, y: 0 }}
                end={{ x: 0.8, y: 0.7 }}
                pointerEvents="none"
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              />
              <LinearGradient
                colors={
                  dark
                    ? ['rgba(12,4,12,0)', 'rgba(12,4,12,0.86)']
                    : ['rgba(26,8,22,0)', 'rgba(26,8,22,0.74)']
                }
                start={{ x: 0.5, y: 0.25 }}
                end={{ x: 0.5, y: 1 }}
                pointerEvents="none"
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              />
            </>
          ) : null}

          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 9,
              start: 9,
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isAdd
                ? dark
                  ? 'rgba(255,22,133,0.22)'
                  : '#FFDCEB'
                : 'rgba(255,255,255,0.22)',
              borderWidth: isAdd ? 0 : 1,
              borderColor: 'rgba(255,255,255,0.34)',
            }}
          >
            {icon}
          </View>

          {count && count > 0 ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 8,
                end: 8,
                minWidth: 22,
                height: 22,
                paddingHorizontal: 6,
                borderRadius: 11,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(10,5,14,0.42)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.3)',
              }}
            >
              <AppText color="#FFFFFF" style={{ fontSize: 11, fontWeight: '800' }}>
                {count}
              </AppText>
            </View>
          ) : null}

          <AppText
            numberOfLines={2}
            color={isAdd ? addInk : '#FFFFFF'}
            style={{ fontSize: 11.5, lineHeight: 14.5, fontWeight: '800' }}
          >
            {label}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

export function PrivateCollectionShortcuts() {
  const { t } = useI18n();
  const { mode } = useTheme();
  const router = useRouter();
  const dark = isDarkTheme(mode);
  const icon = (name: keyof typeof Ionicons.glyphMap) => (
    <Ionicons name={name} size={16} color="#FFFFFF" />
  );

  const sectionOn = useFeature('profile.private_photos');
  const newOn = useFeature('private_photos.new');
  const collectionOn = useFeature('private_photos.collection');
  const salesOn = useFeature('private_photos.sales');

  const [activePreview, setActivePreview] = useState<string | null>(null);
  const [hiddenPreview, setHiddenPreview] = useState<string | null>(null);
  const [counts, setCounts] = useState<{ active: number; hidden: number } | null>(null);

  // Satış listesi tek istekte hem yayında hem satıştan çekilen kayıtları döner;
  // kapaklar ve sayaçlar oradan alınır. Hata profil ekranını kırmaz, boş kalır.
  useEffect(() => {
    if (!sectionOn || !salesOn) return;
    let alive = true;
    fetchMySales()
      .then(({ items, summary }) => {
        if (!alive) return;
        const active = items.find((item) => item.status === 'active' && item.previewUrl);
        const hidden = items.find((item) => item.status === 'withdrawn' && item.previewUrl);
        setActivePreview(active?.previewUrl ?? null);
        setHiddenPreview(hidden?.previewUrl ?? null);
        setCounts({
          active: summary.activeCount,
          hidden: summary.withdrawnCount,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sectionOn, salesOn]);

  if (!sectionOn || (!newOn && !collectionOn && !salesOn)) return null;

  return (
    <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 8,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#FFE4F1',
          }}
        >
          <Ionicons name="diamond" size={11} color={PRIVATE_PINK} />
        </View>
        <AppText style={{ flex: 1, fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
          {t('privatePhotos.profile.section')}
        </AppText>
        {collectionOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('privatePhotos.viewAll')}
            onPress={() => router.push('/private-photos/collection')}
            hitSlop={6}
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
              {t('privatePhotos.viewAll')}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexDirection: 'row', gap: 8, paddingEnd: 2 }}
        style={{ flexGrow: 0, marginHorizontal: -2, paddingHorizontal: 2 }}
      >
        {collectionOn ? (
          <CollectionTile
            label={t('privatePhotos.collection.title')}
            icon={icon('albums-outline')}
            art={{ kind: 'wash', colors: ['#EFDDFF', '#B57BEA', '#5D249B'] as const }}
            dark={dark}
            onPress={() => router.push('/private-photos/collection')}
          />
        ) : null}

        {salesOn ? (
          <CollectionTile
            label={t('privatePhotos.sales.title')}
            icon={<MaterialCommunityIcons name="hand-coin" size={16} color="#FFFFFF" />}
            art={
              activePreview
                ? { kind: 'photo', uri: activePreview }
                : ({ kind: 'wash', colors: ['#FFF0C9', '#F4B84A', '#8F4F0B'] as const } as TileArt)
            }
            dark={dark}
            count={counts?.active}
            onPress={() => router.push('/private-photos/sales')}
          />
        ) : null}

        {salesOn ? (
          <CollectionTile
            label={t('privatePhotos.tiles.hidden')}
            icon={icon('lock-closed-outline')}
            art={
              hiddenPreview
                ? { kind: 'photo', uri: hiddenPreview }
                : ({ kind: 'wash', colors: ['#6A5B7E', '#322642', '#140D1E'] as const } as TileArt)
            }
            dark={dark}
            count={counts?.hidden}
            onPress={() => router.push('/private-photos/sales?segment=other')}
          />
        ) : null}

        {newOn ? (
          <CollectionTile
            label={t('privatePhotos.tiles.new')}
            icon={<Ionicons name="add" size={18} color={dark ? '#FF8CC4' : '#C6005C'} />}
            art={{ kind: 'add' }}
            dark={dark}
            onPress={() => router.push('/private-photos/new')}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}
