import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, View, type ViewInstance, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { AvatarFrame } from '@/components/ui/AvatarFrame';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { resolveBadgeGender, VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { RichBadge } from '@/components/ui/RichBadge';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { CharacterPortrait } from '@/features/avatarBuilder/components/CharacterPortrait';
import { CharacterStage } from '@/features/avatarBuilder/components/CharacterStage';
import { DressMeBubble } from '@/features/avatarBuilder/components/DressMeBubble';
import { KissHearts } from '@/features/avatarBuilder/components/KissHearts';
import {
  CHARACTER_LIVE_BACKDROP,
  CHARACTER_LIVE_SUBJECT_HEIGHT,
  CHARACTER_LIVE_SUBJECT_TOP,
  isCharacterPortraitKey,
  isColdCharacter,
  resolveKissPose,
  usesPhotoArt,
} from '@/features/avatarBuilder/catalog';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { FlagBackdrop } from '@/features/countries/FlagBackdrop';
import { hasFlagCode } from '@/features/countries/flagImage';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { CharacterNoticeLayer } from '@/features/characterNotices/CharacterNoticeLayer';
import { formatUsd } from '@/features/earnings/format';
import { useFeature } from '@/features/featureControls';
import { useProfileRelations } from '@/features/friends/relationsCache';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useVipTenure } from '@/features/vip/tenureCache';
import { VipMemberChip } from '@/components/ui/VipMemberChip';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { UserName } from '@/features/nameBadges/components/UserName';
import { STORY_RING_GRADIENT } from '@/features/stories/components/StoryRing';
import { registerHeroAnchor } from '@/features/stories/heroAnchors';
import { openStory } from '@/features/stories/routes';
import { loadAuthorStories, useAuthorStories } from '@/features/stories/store';
import { VIP_PROFILE_PALETTES } from '@/features/vip/vipTheme';
import { VipWindowFrame } from '@/features/vip/components/VipWindowFrame';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';
import { coverPairHug, coverPairLayout, pickCoverCompanion } from '../coverPair';
import { profileVisuals } from '../profileVisuals';
import { genderOption } from '../genders';
import type { ProfileStats, PublicProfile } from '../types';
import { displayName } from '../utils';
import { CoverCompanion } from './CoverCompanion';

interface ProfileHeroProps {
  profile: PublicProfile;
  stats?: ProfileStats | null;
  postCount?: number | null;
  /** Profil tamamlanma yüzdesi; verilirse fiyat rozetinin yanında gösterilir. */
  completion?: number | null;
  /** Adın yanındaki doğrulama işareti. */
  verified?: boolean;
  /** Çevrimiçi noktası; varsayılan açık. */
  online?: boolean;
  /** Kullanıcı adının altında gösterilecek ek bilgi (ülke, çevrimiçi, katılım). */
  meta?: ReactNode;
  /** Fiyat rozetlerinin yanına eklenen küçük rozetler (seviye vb.). */
  badges?: ReactNode;
  /** Sahne üzerinde duran başlık satırı (kendi profilim). */
  header?: ReactNode;
  /**
   * Sahne alanının tamamına yayılan isteğe bağlı katman (ör. başlık düğmesine
   * bağlı tanıtım balonu). Başlıkla aynı güvenli alan kutusunda durur.
   */
  coverOverlay?: ReactNode;
  /** Alt alta istatistik şeridi; cüzdan odaklı düzende ekran aşağıda kendisi çizer. */
  showStats?: boolean;
  /**
   * Kapak görünürken karakter animasyonu oynatılsın mı. Profil sayfası aşağı
   * kaydırılıp kapak ekrandan çıkınca false verilir; cihaz yükü düşük kalır.
   */
  liveVideo?: boolean;
  /**
   * Karakter bildirimleri (yöneticinin karaktere bıraktığı haber/duyuru/istek
   * notları) gösterilsin mi. Yalnız profilin sahibinde açıktır.
   */
  showCharacterNotices?: boolean;
  /**
   * Ziyaretçi karşılaması (yalnız başkasının profilinde açık): karakter kısa
   * bir öpücük atar, ardından kahkahaya boğulur. Ekran her odağa gelişte
   * baştan oynar; "hareketi azalt" açıkken gösteri oynamaz.
   */
  visitShow?: boolean;
  /** Üşüyen karakterin "Beni giydir" balonuna basılınca (kendi profilim). */
  onDressMe?: () => void;
  /**
   * Kapakta sahibin yanında ikinci bir karakter (sevgili/dost/arkadaş) varken
   * sahibine gösterilen "Kaldır" düğmesi. İlişkiyi sonlandırmadan yan karakteri
   * kapaktan gizler; yalnız profilin sahibinde verilir.
   */
  onHideCompanion?: () => void;
  /**
   * Güncel kazanç (USD minor). Yalnız profilin sahibinde verilir; karakterin
   * başının sağında altın sayaç olarak gösterilir. Verilmezse sayaç çizilmez.
   */
  earningsMinor?: number | null;
  /** Kazanç sayacına dokununca açılacak ekran (ör. kazanç panosu). */
  onPressEarnings?: () => void;
  children?: ReactNode;
}

/**
 * Kapak kartı: ülkenin bayrağı karakterin arkasında, kartın içinde durur.
 * Başlık satırı kartın ÜSTÜNDE, akışta kalır; böylece düğmeler hiçbir cihazda
 * karakterin yüzüne binmez ve kapak kenardan kenara değil, kart gibi durur.
 */
const COVER_HEIGHT = 322;
/** Karakteri olmayan (yalnız fotoğraf) profilde kapak daha alçak kalır. */
const COVER_HEIGHT_PLAIN = 212;
/** Karakterin başı ile kartın üst kenarı arasındaki nefes payı. */
const HEAD_ROOM = 18;
/**
 * Karakterin ayakları ile kartın alt kenarı arasındaki pay. Avatarın karta
 * giren kısmından büyük tutulur ki ayakkabılar avatarın altında kalmasın.
 */
const FEET_PAD = 30;
/** CharacterStage'in giriş payı için köküne eklediği boşluk (height * 0.03). */
const CHARACTER_STAGE_FOOTER = 10;
/** Daire avatar: kartın alt kenarına yaslanır, büyük bölümü dışarı taşar. */
const STAGE_AVATAR_SIZE = 92;
const STAGE_AVATAR_PORTRAIT = STAGE_AVATAR_SIZE - 14;
/** Avatarın karta giren payı — referanstaki gibi "yarı gömük" değil, hafif bindirme. */
const AVATAR_OVERLAP = 16;
/**
 * Fotoğrafsız profilde tam ekran karakterin boyu. Kaynak PNG'ler 900 px
 * yüksekliğinde; 3x ekranda 300 dp tam 900 px'e denk gelir. Daha büyük
 * gösterilince (eskiden 420 dp) görsel 1260 px'e gerilip bulanıklaşıyordu.
 */
const CHARACTER_FULLSCREEN_HEIGHT = 300;

/**
 * Kapak ölçüleri. Karakter bildirimleri 9:16 klipteki yüzde konumu üzerinden
 * hizalanır; karakter şeffaf PNG ile doğrudan bayrağın üstüne çizildiği için
 * sahne kutusu o oranı koruyacak şekilde sanal bir "live" kutusuna çevrilir.
 * Böylece bildirim karakterin cebinde durur.
 */
function coverGeometry(hasCharacter: boolean) {
  const coverHeight = hasCharacter ? COVER_HEIGHT : COVER_HEIGHT_PLAIN;
  const characterHeight = hasCharacter
    ? coverHeight - HEAD_ROOM - FEET_PAD - CHARACTER_STAGE_FOOTER
    : 0;
  const liveHeight = Math.round(characterHeight / CHARACTER_LIVE_SUBJECT_HEIGHT);
  const subjectTop = coverHeight - FEET_PAD - characterHeight;
  return {
    coverHeight,
    characterHeight,
    liveHeight,
    liveTop: Math.round(subjectTop - liveHeight * CHARACTER_LIVE_SUBJECT_TOP),
  };
}

/**
 * Ziyaret karşılamasının evreleri: öpücük pozu ve kalpler ('kiss') → kahkaha
 * nöbeti ('laugh') → normal duruş ('rest').
 */
type VisitPhase = 'kiss' | 'laugh' | 'rest';

/** Öpücüğe geçiş gecikmesi (ms). */
const VISIT_KISS_DELAY = 460;
/** Öpücük pozunun ekranda kalma süresi (ms). */
const VISIT_KISS_MS = 2400;
/** Kahkaha nöbetinin ekranda kalma süresi (ms); CharacterStage'in salınımıyla uyumlu. */
const VISIT_LAUGH_MS = 1700;
/** Kalp patlamasının `burst` değeri üzerindeki süresi (ms). */
const VISIT_HEART_MS = 1500;

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}K`;
  return String(value);
}

function Stat({
  icon,
  value,
  label,
  iconBg,
}: {
  icon: 'videocam' | 'eye' | 'call';
  value: string;
  label: string;
  iconBg: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: iconBg,
        }}
      >
        <Ionicons name={icon} size={15} color={SIGO_BRAND.primary} />
      </View>
      <AppText
        style={{ fontSize: 18, lineHeight: 22, fontWeight: '800', letterSpacing: -0.3 }}
        numberOfLines={1}
      >
        {value}
      </AppText>
      <AppText
        style={{ fontSize: 10.5, lineHeight: 14, fontWeight: '600', color: colors.muted }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}

/** Profilin üst blokları: tam boy karakter sahnesi, kimlik ve istatistikler. */
export function ProfileHero({
  profile,
  stats,
  postCount,
  completion,
  verified = false,
  online = true,
  meta,
  badges,
  header,
  coverOverlay,
  showStats = true,
  liveVideo = true,
  showCharacterNotices = false,
  visitShow = false,
  onDressMe,
  onHideCompanion,
  earningsMinor = null,
  onPressEarnings,
  children,
}: ProfileHeroProps) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const profileGenderMeta = genderOption(profile.gender);
  const visual = profileVisuals(mode);
  const flags = useVipFlags(profile.id);
  const vipTenure = useVipTenure(profile.id);
  const equippedFrame = useAvatarFrame(profile.id);
  const vipPalette =
    flags.isVip && flags.profileTheme ? VIP_PROFILE_PALETTES[flags.profileTheme] : null;
  const vipFrameLevel = vipTenure.memberLevel ?? 'member';
  const [copied, setCopied] = useState(false);
  const statIconBg = mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.78)';
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Profildeki karakter, "Beni giydir" ekranında seçilenin birebir aynısıdır:
  // cinsiyet, saç, sakal, yüz ve ten seçimleri katmanlardan çizilir. Yalnızca
  // hiç özelleştirilmemiş hazır kombin (esmer ten + özgün yüz) tek parça
  // gerçekçi figürle ve canlı klibiyle çizilir (bkz. usesPhotoArt).
  const character = profile.avatarCharacter ?? null;
  const coldCharacter = Boolean(character && isColdCharacter(character));
  // Sevgili veya dost olunan kişinin karakteri kapakta sahibin yanında durur
  // (bkz. coverPair.ts). İlişkiler ortak önbellekten gelir: "Dostlar" kartıyla
  // aynı tek ağ turu kullanılır. Sahibi kapaktaki "Kaldır" düğmesiyle bu yan
  // karakteri gizlediyse (coverCompanionHidden) ilişki korunur, çift çizilmez.
  const profileRelations = useProfileRelations(profile.id);
  const coverPartner =
    character && !profile.coverCompanionHidden
      ? pickCoverCompanion(profileRelations, profile.id)
      : null;
  const partnerCharacter = useMemo(
    () => coverPartner?.avatarCharacter ?? null,
    [coverPartner]
  );
  // Kapak ölçüleri karakterin varlığına göre değişir; karakter bildirimleri
  // aynı sanal sahne kutusunu (liveTop/liveHeight) paylaşır.
  // Çift düzeninde sahibin ölçüleri ayrıca küçültülür (aşağıda pairLayout).
  const geometry = coverGeometry(Boolean(character));
  const { coverHeight } = geometry;
  // Ülke seçilmişse kapağı o ülkenin bayrağı doldurur; yoksa tema gradyanı kalır.
  // Resmî Sigo hesabında kişisel ülke/bayrak gösterilmez.
  const flagCountry =
    !isOfficialSigoAccount(profile.id) && hasFlagCode(profile.countryCode)
      ? profile.countryCode
      : null;
  // Kapak kartının ölçülmüş genişliği: çift yerleşimi buna dayanır.
  const [stageWidth, setStageWidth] = useState(0);
  // --- Kapak çifti: sevgili/dost olunan kişinin karakteri kapağın İÇİNDE durur.
  // Kart ölçülmeden yerleşim kurulamaz; o karede tek karakter çizilir.
  const pairLayout =
    character && partnerCharacter && stageWidth > 0
      ? coverPairLayout({
          stageWidth,
          characterHeight: geometry.characterHeight,
          feetLine: coverHeight - FEET_PAD,
          ownerGender: character.gender,
          partnerGender: partnerCharacter.gender,
        })
      : null;
  const pairMode = Boolean(pairLayout);
  // Karşı cinsteki sevgilide kapak hazır sarılma pozuyla çizilir; diğer
  // ilişkilerde iki kullanıcının kendi karakterleri birbirine sokulur.
  // Hazır sarılma pozu tek parça bir görseldir: iki kişi de hiç özelleştirilmemiş
  // hazır kombindegiyse kullanılır. Taraflardan biri saç/sakal/kıyafet/ten/yüzünü
  // değiştirdiyse o poz seçimleri tamamen siler, bu yüzden iki gerçek karakter
  // yan yana çizilir (bkz. CoverCompanion).
  const hugFlip =
    character &&
    partnerCharacter &&
    coverPartner &&
    usesPhotoArt(character) &&
    usesPhotoArt(partnerCharacter)
      ? coverPairHug(coverPartner.kind, character.gender, partnerCharacter.gender)
      : null;
  const hugMode = hugFlip !== null;

  // --- Profil avatarındaki hikâye girişi -----------------------------------
  // Profil sahibinin aktif hikâyesi varsa daire avatar bir hikâye halkasına
  // dönüşür: karakter avatarı arkasından çıkarıp öne uzatır. Avatara dokunmak
  // her durumda profil resmini tam ekran açar; hikâye varsa basılı tutunca
  // hikâye izlenir.
  const reduceMotion = useReduceMotion();
  // Profil sekmesi ağaçta mounted kaldığı için süs döngüleri (hikâye nabzı,
  // karakter nefesi, bayrak dalgası, not balonu) yalnızca ekran odaktayken döner.
  const decorative = useDecorativeMotion();
  const storiesOn = useFeature('stories.enabled');
  const authorStories = useAuthorStories(storiesOn ? profile.id : null);
  const activeStories = useMemo(
    () =>
      storiesOn
        ? authorStories.stories.filter((story) => story.status === 'visible')
        : [],
    [storiesOn, authorStories.stories]
  );
  const hasStory = activeStories.length > 0;
  const storySeen = hasStory && activeStories.every((story) => story.viewedByMe);
  const firstStoryId = activeStories[0]?.id ?? null;
  const canShowPhoto = Boolean(profile.avatarUrl || character);
  const [photoOpen, setPhotoOpen] = useState(false);
  const storyMotion = !reduceMotion;
  const [storyReveal] = useState(() => new Animated.Value(1));
  const [storyPulse] = useState(() => new Animated.Value(0));
  // Ziyaret karşılaması değerleri: kalp patlaması ve öpücük anındaki küçük
  // zıplama. Gösteri oynamazsa sıfırda kalırlar.
  const [burst] = useState(() => new Animated.Value(0));
  const [kissPop] = useState(() => new Animated.Value(0));
  const [visitPhase, setVisitPhase] = useState<VisitPhase>('rest');
  /**
   * Kahkaha sayacı: her artışı karakterde bir kahkaha nöbeti başlatır
   * (bkz. CharacterStage.laughToken). Ekran her odağa gelişte gösteri baştan
   * oynadığı için sayaç da bir artar — "her ziyarette bir kez" kuralı böyle
   * kurulur; aynı ziyaret içinde ikinci kez artmaz.
   */
  const [laughTick, setLaughTick] = useState(0);
  const revealedFor = useRef<string | null>(null);
  const avatarMeasureRef = useRef<ViewInstance | null>(null);

  // Hikâye durumu her ekrana girişte tazelenir; bellek 30 sn taze kaldığı için
  // aynı profilde gereksiz istek atılmaz.
  useFocusEffect(
    useCallback(() => {
      if (!storiesOn) return undefined;
      void loadAuthorStories(profile.id);
      return undefined;
    }, [storiesOn, profile.id])
  );

  // "Arkasından çıkarıp uzatma": avatar karakterin arkasında gizlenmiş başlar,
  // kısa bir duraklamadan sonra yay etkisiyle öne uzanır. Profil başına bir kez
  // oynar; hareketi azalt ayarı açıkken doğrudan son hâli görünür.
  useEffect(() => {
    if (!hasStory) {
      revealedFor.current = null;
      storyReveal.stopAnimation();
      storyReveal.setValue(1);
      return undefined;
    }
    if (revealedFor.current === profile.id) return undefined;
    revealedFor.current = profile.id;
    storyReveal.stopAnimation();
    if (!storyMotion) {
      storyReveal.setValue(1);
      return undefined;
    }
    storyReveal.setValue(0);
    const show = Animated.sequence([
      Animated.delay(220),
      Animated.spring(storyReveal, {
        toValue: 1,
        friction: 6,
        tension: 58,
        useNativeDriver: true,
      }),
    ]);
    show.start();
    return () => show.stop();
  }, [hasStory, profile.id, storyMotion, storyReveal]);

  // Okunmamış hikâyede hafif nabız: avatara dokunulabileceğini fısıldar.
  useEffect(() => {
    if (!hasStory || storySeen || !storyMotion || !decorative) {
      storyPulse.stopAnimation();
      storyPulse.setValue(0);
      return undefined;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.delay(1500),
        Animated.timing(storyPulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(storyPulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [decorative, hasStory, storySeen, storyMotion, storyPulse]);

  // Ziyaret karşılaması: karakter kısa bir öpücük atar, ardından kahkahaya
  // boğulur. Ekran her odağa gelişte baştan oynar; çift düzeninde ve "hareketi
  // azalt" açıkken gösteri oynamaz.
  const runVisit = useCallback(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => {
      timers.push(setTimeout(run, ms));
    };
    const startKiss = () => {
      setVisitPhase('kiss');
      burst.setValue(0);
      Animated.timing(burst, {
        toValue: 1,
        duration: VISIT_HEART_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      // "Püf": öpücük savrulurken karakter iki kez hafifçe yükselip iner.
      const pop = () =>
        Animated.sequence([
          Animated.timing(kissPop, {
            toValue: 1,
            duration: 180,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.spring(kissPop, {
            toValue: 0,
            friction: 4.5,
            tension: 120,
            useNativeDriver: true,
          }),
        ]);
      kissPop.setValue(0);
      Animated.sequence([pop(), Animated.delay(520), pop()]).start();
    };
    // Kapanış vuruşu: öpücüğün ardından karakter kahkahaya boğulur. Yalnızca
    // animasyon oynatılır (ses yok); sayaç artışı CharacterStage'de tek seferlik
    // bir nöbet tetikler.
    const startLaugh = () => {
      setVisitPhase('laugh');
      setLaughTick((tick) => tick + 1);
    };

    burst.stopAnimation();
    kissPop.stopAnimation();
    burst.setValue(0);
    kissPop.setValue(0);

    if (!visitShow || !character || pairMode || reduceMotion) {
      setVisitPhase('rest');
      return undefined;
    }

    at(VISIT_KISS_DELAY, startKiss);
    at(VISIT_KISS_DELAY + VISIT_KISS_MS, startLaugh);
    at(VISIT_KISS_DELAY + VISIT_KISS_MS + VISIT_LAUGH_MS, () => setVisitPhase('rest'));
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [burst, character, kissPop, pairMode, reduceMotion, visitShow]);
  useFocusEffect(runVisit);

  function handleOpenStory() {
    if (!firstStoryId) return;
    // İzleyici açılırken ve kapanırken avatarın yerinden büyüyüp küçülmesi
    // için ekrandaki dikdörtgen kaydedilir (şerit kartlarıyla aynı mekanizma).
    const node = avatarMeasureRef.current;
    if (node?.measureInWindow) {
      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) registerHeroAnchor(profile.id, { x, y, width, height });
      });
    }
    void loadAuthorStories(profile.id);
    openStory(firstStoryId, profile.id);
  }

  function handleOpenPhoto() {
    if (canShowPhoto) setPhotoOpen(true);
  }

  const ringColors: [string, string, ...string[]] = hasStory
    ? storySeen
      ? [colors.muted, colors.muted]
      : [...STORY_RING_GRADIENT]
    : vipPalette
      ? [...vipPalette.ringGradient]
      : [...visual.ringGradient];
  const storyGlow =
    hasStory && !storySeen
      ? {
          shadowColor: '#C98AF4',
          shadowOpacity: 0.32,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 0 },
          // Android'de elevation verilmez: yükseltilmiş çocuk, karakterin önüne
          // çizilip "arkasından çıkma" sırasını bozardı. Gölge yalnız iOS'ta.
        }
      : null;
  const pulseStyle = {
    transform: [
      { scale: storyPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) },
    ],
  };
  // Karakter kartın tam ortasında, daire avatar onun alt kenarında durur. Hikâye
  // sunumunda avatar aşağıdan hafifçe yükselerek yerine oturur; kartın dışına
  // taştığı için karakterin üstünden geçmesi gerekmez.
  // Çift düzeninde (bkz. yukarıdaki pairLayout) sahibin karakteri küçülür ve
  // sola ötelenir; sahne ölçüleri o yerleşimden alınır.
  const { characterHeight, liveHeight, liveTop } = pairLayout
    ? {
        characterHeight: pairLayout.ownerHeight,
        liveHeight: pairLayout.ownerLiveHeight,
        liveTop: pairLayout.ownerLiveTop,
      }
    : geometry;
  const characterCenterX = hugMode
    ? stageWidth / 2
    : pairLayout?.ownerCenterX ?? (stageWidth > 0 ? stageWidth / 2 : 0);
  // Çift düzeninde katmanlar ortadan yana ötelenir ve hafifçe içe eğilir;
  // tek karakterde şık yoktur. Sarılma pozunda sahibin ayrı katmanı çizilmez.
  const ownerShiftStyle: ViewStyle | undefined =
    pairLayout && !hugMode
      ? {
          transform: [
            { translateX: pairLayout.ownerCenterX - stageWidth / 2 },
            { rotate: '4deg' },
          ],
          transformOrigin: '50% 100%',
        }
      : undefined;
  // --- Ziyaret karşılaması: öpücük pozu + kalpler → kahkaha → normal duruş ----
  // Gösteri yalnız ziyaretçi görünümünde ve "hareketi azalt" kapalıyken oynar;
  // çift düzeninde hiç oynamaz.
  const visitActive = visitShow && Boolean(character) && !reduceMotion && !pairMode;
  const kissPose = character ? resolveKissPose(character) : null;
  const stageKissPose = visitActive && visitPhase === 'kiss' ? kissPose : null;
  const kissPopStyle = {
    transform: [
      { scale: kissPop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) },
      { translateY: kissPop.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
    ],
  };
  const feetLine = coverHeight - FEET_PAD;
  // Kalplerin doğduğu nokta: öpücük pozundaki el/dudak hizası (görselden
  // ölçülmüş); özel karakterde poz yoktur, yüz hizası tahmini kullanılır.
  const kissPoint = (() => {
    if (kissPose) {
      const w = Math.round(characterHeight * kissPose.ratio);
      const left = characterCenterX - w / 2;
      const top = feetLine - characterHeight;
      return {
        x: left + kissPose.kissX * w,
        y: top + kissPose.kissY * characterHeight,
      };
    }
    return { x: characterCenterX, y: feetLine - characterHeight * 0.8 };
  })();
  // --- Kazanç sayacı: karakterin başının sağına oturur ----------------------
  // Baş hattı, bildirim katmanıyla aynı canlı sahne kutusundan türetilir
  // (liveTop + liveHeight * SUBJECT_TOP = karakterin görünen tepesi).
  // Çift düzeninde iki baş da kartın ortasına doğru eğilir (sahip sağa, yan
  // karakter sola); sahibin başının sağı yan karakterin başına denk geldiği
  // için sayaç, iki başın da üstünde boş kalan sol üst köşeye taşınır. Tek
  // karakterde ve sarılma pozunda başın sağı boş kalır.
  const pairPill = Boolean(pairLayout) && !hugMode;
  const subjectTop = liveTop + liveHeight * CHARACTER_LIVE_SUBJECT_TOP;
  const earningsHeadHalf = Math.max(14, characterHeight * 0.078);
  const earningsLeft = pairPill
    ? 10
    : Math.round(
        Math.max(
          8,
          Math.min(
            Math.max(8, stageWidth - 8),
            characterCenterX + earningsHeadHalf + 4
          )
        )
      );
  const earningsTop = pairPill
    ? 10
    : Math.round(
        Math.max(
          8,
          Math.min(coverHeight - 40, subjectTop + Math.max(4, characterHeight * 0.035))
        )
      );
  // Sol üst köşedeki sayaç uzun bakiyede sağ üstteki "Kaldır" düğmesine
  // binmesin diye kartın yarısından geniş olamaz.
  const earningsMaxWidth = pairPill
    ? Math.max(56, Math.min(Math.round(stageWidth * 0.5), stageWidth - earningsLeft - 8))
    : Math.max(56, stageWidth - earningsLeft - 8);
  const kissHeartsOn = visitActive && visitPhase === 'kiss';
  const avatarRevealStyle = {
    opacity: storyReveal.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
    transform: [
      { translateY: storyReveal.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) },
      { scale: storyReveal.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) },
    ],
  };
  const crownBadge = flags.showBadge ? (
    <LinearGradient
      colors={['#FFE08A', '#D19A2A']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        position: 'absolute',
        top: -4,
        right: -2,
        width: 28,
        height: 28,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name="crown" size={15} color="#5C3A00" />
    </LinearGradient>
  ) : null;
  // Uygulamanın ürettiği karakter portresi de figürle aynı görünsün: daire
  // avatarda eski katmanlı çizim yerine figürün baş-omuz kırpması çizilir.
  const avatarShowsCharacter = Boolean(character && isCharacterPortraitKey(profile.avatarKey));
  // Daire avatar tek biçim çizilir: dışta hikâye/VIP/tema halkası, içte ya
  // kullanıcının kendi fotoğrafı ya da karakterin baş-omuz kırpması. Takılı
  // çerçeve karakteri veya hikâye halkası olan hesaplarda da görünür: halka
  // dışarıda kalır, çerçeve fotoğraf/karakterin çevresine çizilir (bkz.
  // Avatar: liste/sohbet yüzlerinde de çerçeve hikâye halkasının içindedir).
  const avatarFace = (
    <>
      {!character && equippedFrame && !hasStory ? (
        <Avatar
          uri={profile.avatarUrl}
          name={displayName(profile)}
          size={STAGE_AVATAR_SIZE}
          frame={equippedFrame}
          accessibilityLabel={t('profile.avatar.view')}
        />
      ) : (
        <LinearGradient
          colors={ringColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            { flex: 1, borderRadius: STAGE_AVATAR_SIZE / 2, padding: storySeen ? 2 : 3 },
            storyGlow,
          ]}
        >
          <View
            style={{
              flex: 1,
              borderRadius: STAGE_AVATAR_SIZE / 2,
              backgroundColor: colors.background,
              padding: 3,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AvatarFrame frame={equippedFrame} size={STAGE_AVATAR_PORTRAIT}>
              {(innerSize) =>
                profile.avatarUrl && !avatarShowsCharacter ? (
                  <Avatar
                    uri={profile.avatarUrl}
                    name={displayName(profile)}
                    size={innerSize}
                    frame={null}
                  />
                ) : character ? (
                  <CharacterPortrait config={character} size={innerSize} breathe={decorative} />
                ) : (
                  <Avatar name={displayName(profile)} size={innerSize} frame={null} />
                )
              }
            </AvatarFrame>
          </View>
        </LinearGradient>
      )}
      {crownBadge}
    </>
  );

  const badgeGender = resolveBadgeGender(profile.gender, profile.identityGender);
  const badgeColor =
    badgeGender === 'female' ? '#EC4899' : badgeGender === 'male' ? '#3B82F6' : colors.accent;
  // Doğrulanmış hesaplarda daire avatarın hemen altında hesap diline göre
  // "Gerçek Profil" etiketi görünür.
  const realProfileTag = verified ? (
    <View
      accessibilityLabel={t('profile.realProfile')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 7,
        paddingVertical: 2.5,
        borderRadius: radius.full,
        backgroundColor: mode === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.86)',
        borderWidth: 1,
        borderColor: mode === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(236,72,153,0.28)',
        maxWidth: '100%',
      }}
    >
      <Ionicons name="shield-checkmark" size={11} color={badgeColor} />
      <AppText
        numberOfLines={1}
        style={{
          fontSize: 9.5,
          lineHeight: 12,
          fontWeight: '800',
          color: badgeColor,
          flexShrink: 1,
        }}
      >
        {t('profile.realProfile')}
      </AppText>
    </View>
  ) : null;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  async function handleCopyId() {
    try {
      await Clipboard.setStringAsync(profile.publicId);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // pano erişimi yoksa ID görünür kalır
    }
  }

  return (
    <View style={{ overflow: 'visible' }}>
      {/* Başlık satırı akışta, kartın üstünde durur. Böylece düğmeler hiçbir
          cihazda karakterin yüzüne binmez ve kapak kenardan kenara taşmaz. */}
      {header ? (
        <SafeAreaView edges={['top']} pointerEvents="box-none">
          {header}
        </SafeAreaView>
      ) : null}

      {/* Kapak kartı: seçilen ülkenin bayrağı karakterin arkasında durur.
          Karakter şeffaf PNG olarak bayrağın üstüne bindirilir; canlı klip
          zemini pastel ve opak olduğu için kapakta kullanılmaz — bayrağın
          üstünde dikdörtgen bir leke bırakırdı. PNG sahne zaten nefes alır,
          hafifçe sallanır; dokunmak görsel tepki oynatmaz. */}
      <View style={{ marginHorizontal: spacing.lg }}>
        <VipWindowFrame
          enabled={flags.isVip}
          level={vipFrameLevel}
          radius={radius.xl}
          thickness={5}
        >
        <View
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.width);
            setStageWidth((prev) => (prev === next ? prev : next));
          }}
          style={{
            height: coverHeight,
            overflow: 'hidden',
            borderRadius: radius.xl,
            backgroundColor: mode === 'dark' ? colors.surface : CHARACTER_LIVE_BACKDROP[0],
            borderWidth: flags.isVip ? 0 : 1,
            borderColor: mode === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.85)',
            shadowColor: flagCountry ? '#1C0F24' : SIGO_BRAND.primary,
            shadowOpacity: flags.isVip ? 0 : mode === 'dark' ? 0.46 : 0.16,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: flags.isVip ? 0 : 6,
          }}
        >
          {flagCountry ? (
            <FlagBackdrop code={flagCountry} dark={mode === 'dark'} />
          ) : (
            <LinearGradient
              colors={
                mode === 'dark'
                  ? [visual.brandSoft, colors.background]
                  : [CHARACTER_LIVE_BACKDROP[0], CHARACTER_LIVE_BACKDROP[1]]
              }
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
          )}

          {/* VIP profil teması kapağa renk katar: seçilen tema paletinin
              gradyanı bayrağın/temanın üstünde, karakterin arkasında durur. */}
          {vipPalette ? (
            <LinearGradient
              colors={vipPalette.coverOverlay}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
          ) : null}

          {/* Karakter, öpücük pozu ve kalpler tek sahnede durur; profilde
              parmakla döndürme kapalıdır, karaktere dokunmak animasyon
              oynatmaz. Ziyaretçi görünümünde karakter öpücük atar ve kalpler
              uçar, ardından kahkahaya boğulur (bkz. runVisit). */}
          {character ? (
            <View
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            >
              {/* Çift düzeninde ilişkideki kişinin KENDİ karakteri sahibin
                  yanında durur: aynı zemin hattı, %94 boy, dokununca kendi
                  profili açılır (bkz. CoverCompanion). */}
              {pairLayout && coverPartner ? (
                <CoverCompanion
                  relation={coverPartner}
                  layout={pairLayout}
                  headRoom={HEAD_ROOM}
                  feetPad={FEET_PAD}
                  animate={liveVideo && !photoOpen && decorative}
                  hugFlip={hugFlip}
                />
              ) : null}

              {/* Karakter, ayakları kart tabanından FEET_PAD yukarıda kalacak
                  şekilde sahnenin altına yaslanır; sarılma pozunda sahibin
                  ayrı karakteri çizilmez, iki kişi tek pozdadır. */}
              {!hugMode ? (
                <View
                  pointerEvents="box-none"
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: HEAD_ROOM,
                    bottom: FEET_PAD,
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    zIndex: 1,
                  }}
                >
                  <Animated.View pointerEvents="box-none" style={kissPopStyle}>
                    <CharacterStage
                      config={character}
                      pose="single"
                      kissPose={stageKissPose}
                      laughToken={laughTick}
                      height={characterHeight}
                      animate={liveVideo && !photoOpen && decorative}
                      accessibilityLabel={t('character.preview')}
                      style={ownerShiftStyle}
                    />
                  </Animated.View>
                </View>
              ) : null}

              {/* Öpücükle uçan kalpler: karakterin önünde, el/dudak hizasından. */}
              {kissHeartsOn ? (
                <View
                  pointerEvents="none"
                  style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 3 }}
                >
                  <KissHearts x={kissPoint.x} y={kissPoint.y} burst={burst} />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Üşüyen temel karakterin konuşma balonu: hesap diline göre
              "Beni giydir" der; kendi profilde düzenlemeye götürür. */}
          {coldCharacter && !hugMode ? (
            <View
              pointerEvents="box-none"
              style={{
                position: 'absolute',
                ...(pairLayout ? { left: 12 } : { right: 12 }),
                top: Math.max(10, liveTop + Math.round(liveHeight * 0.1)),
                zIndex: 6,
              }}
            >
              <DressMeBubble onPress={onDressMe} animate={decorative} />
            </View>
          ) : null}

          {/* Karakter bildirimleri: yöneticinin karakterin cebine bıraktığı not.
              Yalnız profilin sahibinde açık; karta dokununca ilgili sayfaya gider
              ve not bir daha gösterilmez. */}
          {character && showCharacterNotices ? (
            <CharacterNoticeLayer
              liveHeight={liveHeight}
              liveTop={liveTop}
              centerX={characterCenterX}
              stageWidth={stageWidth}
            />
          ) : null}

          {/* Kazanç sayacı: güncel kazanç (USD) karakterin başının sağında
              altın bir rozette durur; yalnız profilin sahibinde ve veri hazır
              olduğunda çizilir. Dokununca kazanç panosu açılır. */}
          {earningsMinor !== null && stageWidth > 0 ? (
            <View
              pointerEvents="box-none"
              style={
                character
                  ? {
                      position: 'absolute',
                      left: earningsLeft,
                      top: earningsTop,
                      maxWidth: earningsMaxWidth,
                      zIndex: 6,
                    }
                  : { position: 'absolute', right: 10, top: 10, maxWidth: stageWidth - 20, zIndex: 6 }
              }
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('earnings.summary.balance')}: ${formatUsd(earningsMinor, locale)}`}
                onPress={onPressEarnings}
                disabled={!onPressEarnings}
                hitSlop={6}
                style={({ pressed }) => ({
                  opacity: pressed ? 0.86 : 1,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                })}
              >
                <LinearGradient
                  colors={['#FFF4C7', '#FFD34D', '#F2A400']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    height: 30,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 9,
                    borderRadius: radius.full,
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.75)',
                    shadowColor: '#FFB300',
                    shadowOpacity: 0.45,
                    shadowRadius: 6,
                    shadowOffset: { width: 0, height: 2 },
                    elevation: 4,
                  }}
                >
                  <Ionicons name="cash" size={13} color="#3A2200" />
                  <AppText
                    numberOfLines={1}
                    style={{
                      fontSize: 12,
                      lineHeight: 15,
                      fontWeight: '800',
                      letterSpacing: -0.2,
                      color: '#3A2200',
                      flexShrink: 1,
                    }}
                  >
                    {formatUsd(earningsMinor, locale)}
                  </AppText>
                </LinearGradient>
              </Pressable>
            </View>
          ) : null}

          {/* Yan karakteri kaldır: yalnız profilin sahibinde ve kapakta gerçekten
              ikinci bir karakter varken görünür. İlişki sonlandırılmaz; yan
              karakter kapaktan gizlenir (Profili düzenle ekranından geri açılır). */}
          {pairLayout && coverPartner && onHideCompanion ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profile.companion.hideA11y', { username: coverPartner.username })}
              onPress={onHideCompanion}
              hitSlop={8}
              style={({ pressed }) => ({
                position: 'absolute',
                top: 10,
                right: 10,
                zIndex: 7,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                minHeight: 30,
                paddingHorizontal: spacing.sm + 2,
                borderRadius: radius.full,
                backgroundColor: 'rgba(24,12,32,0.66)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.28)',
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Ionicons name="close" size={13} color="#FFFFFF" />
              <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '700' }}>
                {t('profile.companion.hideChip')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
        </VipWindowFrame>

        {/* Daire avatar kartın alt kenarına yaslanır ama karakterin ayaklarını
            kapatmaz: kartın içine yalnız AVATAR_OVERLAP kadar girer. Hikâyesi
            olan profilde aşağıdan yükselerek yerine oturur ve nabız atar. */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              alignSelf: 'center',
              bottom: -(STAGE_AVATAR_SIZE - AVATAR_OVERLAP),
              width: STAGE_AVATAR_SIZE,
              height: STAGE_AVATAR_SIZE,
              zIndex: 3,
            },
            hasStory ? avatarRevealStyle : null,
          ]}
        >
          <Animated.View style={[{ flex: 1 }, hasStory ? pulseStyle : null]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profile.avatar.view')}
              onPress={handleOpenPhoto}
              onLongPress={hasStory ? handleOpenStory : undefined}
              delayLongPress={350}
              style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.86 : 1 })}
            >
              <View ref={avatarMeasureRef} style={{ flex: 1 }}>
                {avatarFace}
              </View>
            </Pressable>
          </Animated.View>
        </Animated.View>

        {/* Başlığa bağlı balon gibi katmanlar kapağın üstüne yayılır; boş
            alanlar dokunuşu geçirir. */}
        {coverOverlay ? (
          <SafeAreaView
            edges={['top']}
            pointerEvents="box-none"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          >
            {coverOverlay}
          </SafeAreaView>
        ) : null}
      </View>

      {/* Kimlik bloğu avatarın kart dışına taşan kısmını boşlayarak ortalanır.
          "Gerçek Profil" etiketi doğrudan avatarın altında akar. */}
      <View
        style={{
          alignItems: 'center',
          marginTop: STAGE_AVATAR_SIZE - AVATAR_OVERLAP + 10,
          paddingHorizontal: spacing.lg,
        }}
      >
        {/* Doğrulanmış hesapta "Gerçek Profil" etiketi avatarın hemen altında. */}
        {realProfileTag ? (
          <View pointerEvents="none" style={{ marginBottom: 6 }}>
            {realProfileTag}
          </View>
        ) : null}

        <UserName
          name={displayName(profile)}
          userId={profile.id}
          surface="profile"
          badgeSize="md"
          numberOfLines={1}
          gap={6}
          style={{ fontSize: 25, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 }}
          rowStyle={{ justifyContent: 'center', alignSelf: 'stretch' }}
          trailing={
            <>
              {verified ? (
                <VerifiedBadge size={18} gender={badgeGender} />
              ) : null}
              {flags.showBadge ? <VipBadge size="sm" animated /> : null}
            </>
          }
        />

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            marginTop: 6,
          }}
        >
          {online ? (
            <View
              accessibilityLabel={t('discover.online')}
              style={{
                width: 9,
                height: 9,
                borderRadius: 4.5,
                backgroundColor: '#3EDC81',
                borderWidth: 1.5,
                borderColor: colors.background,
              }}
            />
          ) : null}
          <AppText
            variant="caption"
            color={colors.textSecondary}
            numberOfLines={1}
            style={{ fontSize: 13.5, fontWeight: '600' }}
          >
            @{profile.username}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.copyId')}
            hitSlop={8}
            onPress={() => void handleCopyId()}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <AppText
              variant="small"
              color={colors.textSecondary}
              style={{ fontSize: 11, fontWeight: '700' }}
            >
              {t('profile.idLabel')} {profile.publicId}
            </AppText>
            <Ionicons
              name={copied ? 'checkmark-circle' : 'copy-outline'}
              size={12}
              color={copied ? colors.success : colors.muted}
            />
          </Pressable>
        </View>

        {profileGenderMeta || meta ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              marginTop: 8,
            }}
          >
            {profileGenderMeta ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Ionicons name={profileGenderMeta.icon} size={12} color={colors.muted} />
                <AppText
                  variant="small"
                  color={colors.textSecondary}
                  style={{ fontWeight: '600' }}
                >
                  {t(profileGenderMeta.labelKey)}
                </AppText>
              </View>
            ) : null}
            {meta}
          </View>
        ) : null}

        {profile.bio ? (
          <AppText
            style={{
              marginTop: 10,
              textAlign: 'center',
              fontSize: 13.5,
              lineHeight: 19,
              color: colors.textSecondary,
            }}
            numberOfLines={3}
          >
            {profile.bio}
          </AppText>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 7,
            marginTop: spacing.md,
          }}
        >
          {vipTenure.memberLevel ? (
            <VipMemberChip level={vipTenure.memberLevel} months={vipTenure.memberMonths} />
          ) : null}
          {vipPalette && flags.profileTheme ? (
            <View
              style={{
                height: 30,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 11,
                borderRadius: radius.full,
                backgroundColor: vipPalette.accentSoft,
                borderWidth: 1,
                borderColor: vipPalette.accentBorder,
              }}
            >
              <Ionicons name="color-palette-outline" size={12} color={vipPalette.accentText} />
              <AppText variant="small" color={vipPalette.accentText} style={{ fontWeight: '700' }}>
                {t(`vip.theme.${flags.profileTheme}` as TranslationKey)}
              </AppText>
            </View>
          ) : null}
          <LinearGradient
            colors={['#FFF4C7', '#FFD34D', '#F2A400']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 30,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 11,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.7)',
              shadowColor: '#FFB300',
              shadowOpacity: 0.45,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <Ionicons name="logo-bitcoin" size={12} color="#3A2200" />
            <AppText
              style={{ fontSize: 11.5, fontWeight: '800', color: '#3A2200' }}
            >
              {profile.pricePerMinute} {t('profile.statsPrice')}
            </AppText>
          </LinearGradient>
          {profile.isRich ? <RichBadge size="sm" /> : null}
          {completion !== null && completion !== undefined ? (
            <View
              style={{
                height: 30,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 11,
                borderRadius: radius.full,
                backgroundColor: visual.brandSoft,
                borderWidth: 1,
                borderColor: visual.brandBorder,
              }}
            >
              <Ionicons name="flash" size={12} color={SIGO_BRAND.primary} />
              <AppText
                style={{ fontSize: 11.5, fontWeight: '800', color: SIGO_BRAND.primary }}
              >
                {completion}%
              </AppText>
            </View>
          ) : null}
          {badges}
        </View>

        {showStats ? (
        <View
          style={{
            alignSelf: 'stretch',
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: spacing.md,
            paddingVertical: 11,
            paddingHorizontal: 4,
            borderRadius: radius.lg,
            backgroundColor: vipPalette ? vipPalette.accentSoft : visual.statSurface,
            borderWidth: 1,
            borderColor: vipPalette ? vipPalette.accentBorder : visual.statBorder,
          }}
        >
          <Stat
            icon="videocam"
            value={postCount === null || postCount === undefined ? '—' : compact(postCount)}
            label={t('feed.posts')}
            iconBg={statIconBg}
          />
          <View
            style={{
              width: 1,
              alignSelf: 'stretch',
              marginVertical: 6,
              backgroundColor: vipPalette ? vipPalette.accentBorder : visual.statBorder,
            }}
          />
          <Stat
            icon="eye"
            value={stats ? compact(stats.views) : '—'}
            label={t('profile.statsViews')}
            iconBg={statIconBg}
          />
          <View
            style={{
              width: 1,
              alignSelf: 'stretch',
              marginVertical: 6,
              backgroundColor: vipPalette ? vipPalette.accentBorder : visual.statBorder,
            }}
          />
          <Stat
            icon="call"
            value={stats ? compact(stats.calls) : '—'}
            label={t('profile.statsCalls')}
            iconBg={statIconBg}
          />
        </View>
        ) : null}

        {children ? (
          <View style={{ alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md }}>{children}</View>
        ) : null}
      </View>

      {/* Avatara dokunma: profil resmi tam ekran. Karakterli ama fotoğrafı
          olmayan profilde resim yerine karakter büyük sahne olarak gösterilir. */}
      {profile.avatarUrl ? (
        <FullscreenImageModal visible={photoOpen} uri={profile.avatarUrl} onClose={() => setPhotoOpen(false)} />
      ) : character ? (
        <Modal
          visible={photoOpen}
          animationType="fade"
          presentationStyle="fullScreen"
          onRequestClose={() => setPhotoOpen(false)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }} edges={['top', 'bottom']}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                paddingHorizontal: spacing.md,
                paddingTop: spacing.sm,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                hitSlop={10}
                onPress={() => setPhotoOpen(false)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <CharacterStage
                config={character}
                height={CHARACTER_FULLSCREEN_HEIGHT}
                animate={false}
                accessibilityLabel={t('character.circlePreview')}
              />
            </View>
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}
