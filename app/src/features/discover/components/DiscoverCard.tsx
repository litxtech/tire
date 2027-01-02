import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { ConnectionChip } from './ConnectionChip';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useVipTenure } from '@/features/vip/tenureCache';
import { VipWindowFrame } from '@/features/vip/components/VipWindowFrame';
import {
  isFemaleBroadcasterGender,
  useBroadcasterLevel,
} from '@/features/broadcasterLevels/cache';
import { BroadcasterWindowFrame } from '@/features/broadcasterLevels/BroadcasterWindowFrame';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useIsAgencyAccount } from '@/features/agencies/accountKind';
import { WelcomeCardBadge } from '@/features/calls/components/WelcomeCardBadge';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { useWelcomeCardHolder } from '@/features/calls/welcomeCardHolders';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import type { DiscoverUser } from '@/features/discover/types';
import { UserName } from '@/features/nameBadges/components/UserName';
import { fetchProfileAge } from '@/features/profile/preview';
import { isOfficialSigoAccount } from '@/features/profile/official';
import type { DeclaredGender } from '@/features/profile/identityBadges';
import { formatLastSeenClock, wasHereRecently } from '../utils';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Karttaki cinsiyet rozeti: kişinin profilinde seçtiği değer. "Belirtmek
 * istemiyorum" ve boş değer çizilmez; tanımadığımız bir metin gelirse de
 * çizilmez (veri kaynaği genişlerse sessizce yok sayılır).
 */
const GENDER_PRESENTATION: Partial<Record<DeclaredGender, { label: TranslationKey; icon: IconName; tint: string }>> = {
  female: { label: 'gender.female', icon: 'female', tint: '#F472B6' },
  male: { label: 'gender.male', icon: 'male', tint: '#60A5FA' },
  trans_woman: { label: 'gender.transWoman', icon: 'transgender', tint: '#F472B6' },
  trans_man: { label: 'gender.transMan', icon: 'transgender', tint: '#60A5FA' },
  lesbian: { label: 'gender.lesbian', icon: 'female', tint: '#F472B6' },
  gay: { label: 'gender.gay', icon: 'male', tint: '#60A5FA' },
  bisexual: { label: 'gender.bisexual', icon: 'person-outline', tint: '#E9D5FF' },
  non_binary: { label: 'gender.nonBinary', icon: 'person-outline', tint: '#E5E7EB' },
  other: { label: 'gender.other', icon: 'person-outline', tint: '#E5E7EB' },
};

/** Dakika ücreti rozetinin altın tonu (koyu perdenin üstünde okunur). */
const COIN_ON_SCRIM = '#FFD34D';

// Alt okunabilirlik için koyu perde biraz yumuşatıldı; görselin üstüne ince
// bir ışık katmanı eklenerek kart fotoğrafları daha canlı durur.
const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)'] as const;
const SHEEN_COLORS = [
  'rgba(255,255,255,0.13)',
  'rgba(255,255,255,0.04)',
  'rgba(255,255,255,0)',
] as const;

const NAME_ROW_GAP = 5;
/** Kart görsel oranı 3:4; dikey fotoğraflar aşırı büyütülmeden kartı doldurur. */
export const DISCOVER_CARD_ASPECT = 3 / 4;

interface DiscoverCardProps {
  user: DiscoverUser;
  onPress: () => void;
  onCall: () => void;
  onReport: () => void;
  /** Yönetici yetkili hesaplarda kart üzerinden moderasyon menüsünü açar. */
  onAdmin?: () => void;
  /** Uzun basışta kişiyi yalnızca kendi listesinden gizleme penceresini açar. */
  onHide?: () => void;
  /** Seçim önizlemesi gibi etkileşimsiz kullanımlarda şikâyet düğmesini gizler. */
  preview?: boolean;
  /**
   * Sabit pencere genişliği (px). Verilmezse kart satırdaki boşluğu paylaşır
   * (eski davranış). Kişiler ızgarası kart genişliğini sütun sayısına göre
   * hesaplayıp buradan geçirir.
   */
  width?: number;
}

export const DiscoverCard = memo(function DiscoverCard({
  user,
  onPress,
  onCall,
  onReport,
  onAdmin,
  onHide,
  preview = false,
  width,
}: DiscoverCardProps) {
  const isOfficialAccount = isOfficialSigoAccount(user.id);
  // Yalnızca kadınlar aranabilir (calls.women_only_callees): kadın olmayan
  // kartlarda arama düğmesi çizilmez; kural sunucudaki create_call'da da var.
  const canCallCallee = useCallableCallee();
  const callEnabled =
    useFeature('discover.card_call') && !isOfficialAccount && canCallCallee(user.gender);
  const reportEnabled = useFeature('discover.card_report');
  const adminCardOn = useFeature('discover.card_admin');
  const pingChipOn = useFeature('discover.card_ping');
  const metaChipsOn = useFeature('discover.card_meta_chips');
  const agencyBadgeOn = useFeature('discover.agency_badge');
  const isAgencyAccount = useIsAgencyAccount(user.id);
  // VIP rozeti: sunucu `get_vip_flags` yanıtına göre çizilir; kullanıcı
  // rozetini kapattıysa gösterilmez. Referans kopyada ek istek açılmaz.
  const vipFlags = useVipFlags(preview ? null : user.id);
  const showVipBadge = preview ? Boolean(user.isVip) : vipFlags.showBadge;
  const vipTenure = useVipTenure(preview ? null : user.id);
  // Kadın yayıncılarda kişi kartı penceresi eski coin seviyesi yerine yeni
  // yayıncı seviyesi çerçevesiyle sarılır; yüklenene kadar eski VIP çerçevesi
  // kısa süreliğine görünmesin diye kadın yayıncıda VIP çerçevesi kapatılır.
  const broadcasterHint = isFemaleBroadcasterGender(user.gender);
  const broadcasterLevel = useBroadcasterLevel(
    preview ? null : user.id,
    !preview && broadcasterHint
  );
  const broadcasterFrameLevel =
    !preview && broadcasterHint && broadcasterLevel?.isBroadcaster && broadcasterLevel.level
      ? broadcasterLevel.level.code
      : null;
  // VIP penceresi: üyenin kişi kartı penceresi seviyesine göre çerçevelenir.
  const showVipFrame = !broadcasterHint && (preview ? Boolean(user.isVip) : vipFlags.isVip);
  const vipFrameLevel = vipTenure.memberLevel ?? 'member';
  const { t, language } = useI18n();
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  // Referans kartta isim yaşla birlikte ("Rojita, 25") görünür; yaş payload'da
  // olmadığı için önbellekli get_profile_age RPC'sinden gelir.
  const [age, setAge] = useState<number | null>(null);
  // Resmî hesapta ülke/bayrak, yaş, cinsiyet ve dakika ücreti gösterilmez.
  const country = isOfficialAccount ? null : getCountry(user.countryCode);
  // Cinsiyet ve dakika ücreti: ücret keşfet sorgusuyla hemen gelir, cinsiyet
  // rozetlerle birlikte ikinci toplu sorguda dolar. Yönetici anahtarı kapalıysa
  // ikisi de çizilmez (kart eski hâline döner).
  const genderChip =
    metaChipsOn && !isOfficialAccount && user.gender
      ? GENDER_PRESENTATION[user.gender] ?? null
      : null;
  const pricePerMinute = Number(user.pricePerMinute) || 0;
  const priceLabel =
    metaChipsOn && !isOfficialAccount && pricePerMinute > 0
      ? t('discover.priceShort', { price: pricePerMinute })
      : null;
  const displayName = user.firstName?.trim() || `@${user.username}`;
  // Ajans rozeti: hesap türü Keşfet hidrasyonunda account_kind RPC'sinden gelir;
  // kişi kartlarında hiçbir ek alan çizilmez.
  const showAgencyBadge = agencyBadgeOn && isAgencyAccount;
  // Hoş geldin (2 dk) kartı rozeti: yeni üyenin kartı hâlâ geçerli mi (sunucu
  // yanıtı toplu önbellekten gelir). Önizleme kopyalarında istek açılmaz.
  const welcomeCard = useWelcomeCardHolder(preview ? null : user.id);
  // Çevrimdışı kartta son görülme saati yalnızca son 4 gün içinde görülenlerde
  // çizilir; 4 gündür girmeyenlerde (veya son görülme gizliyse) etiket boş kalır.
  const showRecentVisit = !user.inCall && !user.isOnline && wasHereRecently(user.lastSeenAt);
  const lastSeenClock = showRecentVisit
    ? formatLastSeenClock(user.lastSeenAt, language)
    : null;
  const avatarUri =
    user.avatarUrl && failedAvatarUrl !== user.avatarUrl ? user.avatarUrl : null;
  const coverUri = user.coverUrl && failedCoverUrl !== user.coverUrl ? user.coverUrl : null;
  const mainUri = coverUri ?? avatarUri;
  // Üç sütunlu küçük pencerede yazılar ve düğmeler bir tık küçülür; sığmayan
  // isim zaten tek satırda kısaltılır.
  const compact = width !== undefined && width < 140;

  useEffect(() => {
    let active = true;
    fetchProfileAge(user.id)
      .then((value) => {
        if (active) setAge(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user.id]);

  const card = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          `@${user.username}`,
          genderChip ? t(genderChip.label) : null,
          priceLabel,
          welcomeCard ? t('calls.welcomeCardBadge') : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        onPress={onPress}
        onLongPress={!preview && onHide ? onHide : undefined}
        delayLongPress={350}
        style={({ pressed }) => [styles.card, pressed ? { opacity: 0.94 } : null]}
      >
        <View style={styles.media}>
          {mainUri ? (
            <Image
              source={{ uri: mainUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
              // Fotoğraf çözülünce ani belirmek yerine kısa bir geçişle akar;
              // aşağı kaydırırken yeni gelen kartlar sert görünmez.
              transition={220}
              onError={() => {
                if (coverUri) setFailedCoverUrl(coverUri);
                else if (avatarUri) setFailedAvatarUrl(avatarUri);
              }}
            />
          ) : null}

          <LinearGradient
            colors={SHEEN_COLORS}
            locations={[0, 0.42, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.45, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <LinearGradient
            colors={SCRIM_COLORS}
            locations={[0.32, 1]}
            style={styles.scrim}
            pointerEvents="none"
          />

          {user.inCall || user.isOnline || showRecentVisit || showAgencyBadge || welcomeCard ? (
            <View style={[styles.topLeftStack, compact ? { top: 6, start: 6 } : null]}>
              {user.inCall || user.isOnline || showRecentVisit ? (
                <View style={styles.statusPill}>
                  {user.inCall ? (
                    <PulseDot size={6} color={colors.danger} />
                  ) : user.isOnline ? (
                    <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
                  ) : (
                    <Ionicons name="time-outline" size={10} color="#FFFFFF" />
                  )}
                  <AppText variant="small" style={styles.statusText} numberOfLines={1}>
                    {user.inCall
                      ? t('discover.inCall')
                      : user.isOnline
                        ? t('discover.online')
                        : lastSeenClock
                          ? compact
                            ? lastSeenClock
                            : t('discover.lastSeen', { time: lastSeenClock })
                          : t('discover.wasHere')}
                  </AppText>
                </View>
              ) : null}
              {showAgencyBadge ? (
                <View style={styles.agencyPill}>
                  <Ionicons name="business-outline" size={11} color="#FFFFFF" />
                  <AppText variant="small" style={styles.statusText}>
                    {t('discover.agencyBadge')}
                  </AppText>
                </View>
              ) : null}
              {welcomeCard ? <WelcomeCardBadge size={11} /> : null}
            </View>
          ) : null}

          {preview ? null : (
            <View style={styles.topRightActions}>
              {onAdmin && adminCardOn ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('adminActions.moderationA11y')}
                  hitSlop={6}
                  onPress={(event) => {
                    event.stopPropagation();
                    onAdmin();
                  }}
                  style={({ pressed }) => [styles.adminButton, pressed ? { opacity: 0.75 } : null]}
                >
                  <Ionicons name="shield-half-outline" size={14} color="#FFD34D" />
                </Pressable>
              ) : null}
              {reportEnabled ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('safety.reportAction')}
                  hitSlop={6}
                  onPress={(event) => {
                    event.stopPropagation();
                    onReport();
                  }}
                  style={({ pressed }) => [styles.reportButton, pressed ? { opacity: 0.75 } : null]}
                >
                  <Ionicons name="ellipsis-horizontal" size={15} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
          )}

          <View style={[styles.overlay, compact ? { start: 7, end: 7, bottom: 7 } : null]}>
            <View style={styles.bottomRow}>
              <View style={styles.infoColumn}>
                <View style={styles.nameRow}>
                  <UserName
                    name={
                      age === null || isOfficialAccount ? displayName : `${displayName}, ${age}`
                    }
                    userId={user.id}
                    surface="list"
                    badgeSize="sm"
                    variant="body"
                    numberOfLines={1}
                    gap={NAME_ROW_GAP}
                    style={[
                      styles.nameText,
                      compact ? { fontSize: 12.5, lineHeight: 15 } : null,
                    ]}
                    trailing={
                      <>
                        {user.identityVerified ? (
                          <VerifiedBadge size={13} gender={user.identityGender} />
                        ) : null}
                        {showVipBadge ? <VipBadge size="xs" /> : null}
                      </>
                    }
                  />
                </View>
                {!isOfficialAccount ? (
                  <View style={styles.countryRow}>
                    {country ? (
                      <AppText style={styles.flag}>{flagEmoji(country.code)}</AppText>
                    ) : (
                      <Ionicons name="earth-outline" size={12} color="rgba(255,255,255,0.82)" />
                    )}
                    <AppText
                      variant="small"
                      color="rgba(255,255,255,0.92)"
                      numberOfLines={1}
                      style={[
                        styles.countryText,
                        compact ? { fontSize: 10, lineHeight: 13 } : null,
                      ]}
                    >
                      {country ? countryName(country, language) : '—'}
                    </AppText>
                  </View>
                ) : null}
                {genderChip || priceLabel ? (
                  <View style={styles.chipRow}>
                    {genderChip ? (
                      <View style={styles.metaChip}>
                        <Ionicons name={genderChip.icon} size={10} color={genderChip.tint} />
                        <AppText
                          variant="small"
                          numberOfLines={1}
                          style={[styles.chipText, { color: genderChip.tint }]}
                        >
                          {t(genderChip.label)}
                        </AppText>
                      </View>
                    ) : null}
                    {priceLabel ? (
                      <View
                        style={styles.metaChip}
                        accessibilityLabel={t('discover.pricePerMinute', { price: pricePerMinute })}
                      >
                        <Ionicons name="logo-bitcoin" size={10} color={COIN_ON_SCRIM} />
                        <AppText variant="small" numberOfLines={1} style={[styles.chipText, { color: COIN_ON_SCRIM }]}>
                          {priceLabel}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
              {callEnabled ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('discover.call')}
                  hitSlop={6}
                  onPress={(event) => {
                    event.stopPropagation();
                    onCall();
                  }}
                  style={({ pressed }) => [
                    styles.callButton,
                    compact ? { width: 26, height: 26 } : null,
                    pressed ? { opacity: 0.8 } : null,
                  ]}
                >
                  <Ionicons name="videocam" size={compact ? 13 : 16} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Pressable>
  );
  const framedCard = broadcasterFrameLevel ? (
    <BroadcasterWindowFrame level={broadcasterFrameLevel} radius={radius.lg}>
      {card}
    </BroadcasterWindowFrame>
  ) : (
    <VipWindowFrame enabled={showVipFrame} level={vipFrameLevel} radius={radius.lg}>
      {card}
    </VipWindowFrame>
  );

  return (
    // Kabuk `overflow: hidden` TAŞIMAZ: bağlantı rozeti kartın üst kenarının
    // tam üzerine oturur (pencere dışı), görsel ise media içinde kırpılır.
    // Sabit genişlikte `flex: 1` KULLANILMAZ: Yoga'da `flex: 1` varken
    // `flexBasis: 'auto'` es geçilip esnek taban 0'a çekilir; kart 0 genişliğe
    // düşer, görsel oranı da 0 yükseklik verir ve Kişiler listesi boş görünür.
    <View style={width === undefined ? styles.shell : [styles.shellFixed, { width }]}>
      {framedCard}
      {pingChipOn && user.pingMs && !preview ? (
        <View style={styles.chipAnchor} pointerEvents="none">
          <ConnectionChip pingMs={user.pingMs} />
        </View>
      ) : null}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    shell: {
      // Rozet kart kenarının dışına taşabilsin diye burada kırpma YOK.
      flex: 1,
      minWidth: 0,
    },
    shellFixed: {
      // Yönetici sütun ayarıyla sabitlenen pencere: `flex` yok, yalnızca
      // genişlik geçerli (esnemez, daralmaz).
      flexGrow: 0,
      flexShrink: 0,
      minWidth: 0,
    },
    chipAnchor: {
      // Kartın üst kenarının tam üzerine oturan yüzen rozet bandı.
      position: 'absolute',
      top: -10,
      left: 0,
      right: 0,
      flexDirection: 'row',
      justifyContent: 'center',
      zIndex: 4,
      elevation: 4,
    },
    card: {
      width: '100%',
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    media: {
      width: '100%',
      aspectRatio: DISCOVER_CARD_ASPECT,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    scrim: {
      position: 'absolute',
      start: 0,
      end: 0,
      bottom: 0,
      height: '56%',
    },
    topLeftStack: {
      position: 'absolute',
      top: spacing.sm,
      start: spacing.sm,
      alignItems: 'flex-start',
      gap: 5,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.58)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.16)',
    },
    agencyPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.55)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.32)',
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusText: {
      color: '#FFFFFF',
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '600',
      letterSpacing: 0.1,
      fontVariant: ['tabular-nums'],
    },
    topRightActions: {
      position: 'absolute',
      top: spacing.sm,
      end: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    reportButton: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    adminButton: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.58)',
      borderWidth: 1,
      borderColor: 'rgba(255,211,77,0.75)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    overlay: {
      position: 'absolute',
      start: 10,
      end: 10,
      bottom: 10,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    infoColumn: {
      flex: 1,
      flexShrink: 1,
      gap: 1,
      paddingEnd: 2,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: NAME_ROW_GAP,
    },
    nameText: {
      flexShrink: 1,
      color: '#FFFFFF',
      fontSize: 15.5,
      lineHeight: 19,
      fontWeight: '700',
      textShadowColor: 'rgba(0,0,0,0.55)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    countryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    flag: {
      fontSize: 12,
      lineHeight: 15,
    },
    countryText: {
      flexShrink: 1,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '600',
    },
    chipRow: {
      // Sığmazsa alt satıra iner; kartın en-boy oranı sabit olduğu için
      // yalnızca bilgi bloğu yukarı doğru büyür, resim kaymaz.
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 3,
      rowGap: 3,
      marginTop: 4,
    },
    metaChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2.5,
      paddingHorizontal: 5,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.45)',
    },
    chipText: {
      fontSize: 10,
      lineHeight: 13,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    callButton: {
      flexShrink: 0,
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.85)',
      shadowColor: '#000000',
      shadowOpacity: 0.3,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
  })
);
