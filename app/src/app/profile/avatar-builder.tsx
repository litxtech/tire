import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  CHARACTER_LIVE_BACKDROP,
  GENDERS,
  LAYER_BASE,
  LAYER_CANVAS,
  NATIONS,
  OUTFITS,
  PRESET_LOOKS,
  SLOT_LABEL_KEYS,
  WARDROBE_TABS,
  characterAsset,
  characterLook,
  defaultCharacter,
  emptyWardrobeLook,
  isCharacterNation,
  isCharacterPortraitKey,
  isColdLook,
  isNewWardrobeItem,
  nationAsset,
  nationCharacter,
  newWardrobeCount,
  newWardrobeTotal,
  normalizeLook,
  portraitPreviewStyle,
  presetCharacter,
} from '@/features/avatarBuilder/catalog';
import {
  FACE_EXPRESSIONS,
  FACE_LABEL_KEYS,
  SKIN_TONES,
  SKIN_TONE_LABEL_KEYS,
  SKIN_TONE_SWATCHES,
  resolveConfigFace,
  resolveSkinTone,
  type FaceExpression,
  type SkinTone,
} from '@/features/avatarBuilder/appearance';
import {
  localizedRemoteName,
  useWardrobeItems,
} from '@/features/avatarBuilder/remoteWardrobe';
import { saveCharacterAndPortrait } from '@/features/avatarBuilder/save';
import { ensureMyCharacterProfile } from '@/features/avatarBuilder/autoCharacter';
import type {
  AvatarCharacterConfig,
  CharacterGender,
  CharacterNation,
  CharacterOutfit,
  CharacterPreset,
  WardrobeLook,
  WardrobeSlot,
} from '@/features/avatarBuilder/types';
import { CharacterLiveStage } from '@/features/avatarBuilder/components/CharacterLiveStage';
import { CharacterStage } from '@/features/avatarBuilder/components/CharacterStage';
import { LayeredPortrait } from '@/features/avatarBuilder/components/LayeredCharacter';
import { SpinStage } from '@/features/avatarBuilder/components/SpinStage';
import {
  AVATAR_REWARD_FEATURE,
  claimFirstAvatarBonus,
  refreshWalletAfterReward,
} from '@/features/profile/avatarReward';
import { fetchMyProfile } from '@/features/profile/api';
import { publishMyAvatar, publishMyCharacter } from '@/features/profile/avatarStore';
import { patchMyProfileCache } from '@/features/profile/myProfileCache';
import { patchPublicProfileCache } from '@/features/profile/publicProfileCache';
import { profileVisuals } from '@/features/profile/profileVisuals';
import { markProfileDirty } from '@/features/profile/refreshFlag';
import type { MyProfile } from '@/features/profile/types';
import { useFeature } from '@/features/featureControls';
import { useTheme } from '@/features/theme/ThemeProvider';
import { DataError } from '@/services/dataErrors';
import { useI18n, type TranslationKey } from '@/i18n';

const PORTRAIT_BOX = 78;
/** Gardırop sekmeleri + yüz ifadesi ve ten rengi sekmeleri. */
type WardrobeCategory = WardrobeSlot | 'face' | 'skin';
const CATEGORY_LABEL_KEYS: Record<WardrobeCategory, TranslationKey> = {
  ...SLOT_LABEL_KEYS,
  face: 'character.category.face',
  skin: 'character.category.skin',
};
/** Yüz ifadesi seçenek kartındaki küçük portre çemberinin çapı (dp). */
const FACE_PREVIEW_SIZE = 68;
/** Gardırop kartındaki parça görselinin kutu kenarı (yüz/ten kartlarıyla aynı). */
const ITEM_PREVIEW_SIZE = FACE_PREVIEW_SIZE;

/**
 * Parçanın kendi katman görseli kutuya sığacak oranla ölçülendirilir; parçasız
 * (temel) seçenekte bütün manken gösterilir. Böylece kullanıcı dokunmadan
 * hangi kıyafetin/saçın geleceğini görür.
 */
function itemPreviewStyle(layer: { w: number; h: number } | null): {
  width: number;
  height: number;
} {
  const box = ITEM_PREVIEW_SIZE - 10;
  if (!layer) {
    return { width: (box * LAYER_CANVAS.w) / LAYER_CANVAS.h, height: box };
  }
  const ratio = layer.w / layer.h;
  return ratio >= 1 ? { width: box, height: box / ratio } : { width: box * ratio, height: box };
}
/**
 * Kaydırma sırasında üstte sabit kalan kompakt önizlemenin yüksekliği.
 * Kıyafet seçerken karakter her zaman görünür kalır.
 */
const PREVIEW_HEIGHT = 208;

/**
 * Kullanıcının kendi yüklediği profil fotoğrafı korunmalı mı?
 * - Avatar boşsa karakter portresi yerleşir (false).
 * - Avatar uygulamanın ürettiği portre işaretini taşıyorsa yenilenebilir (false).
 * - Avatar dolu ve portre işareti yoksa kullanıcı fotoğrafı kabul edilir (true);
 *   bayrak eski kayıtlarda eksik olsa bile güvenli taraf seçilir.
 */
function shouldPreservePhoto(profile: MyProfile | null): boolean {
  if (!profile?.avatarUrl?.trim()) return false;
  if (profile.avatarCharacter?.characterPortrait === true) return false;
  if (isCharacterPortraitKey(profile.avatarKey)) return false;
  return true;
}

/** Karaktere fotoğraf koruma / portre işaretini tek biçimde uygular. */
function withPortraitFlags(
  config: AvatarCharacterConfig,
  preservePhoto: boolean
): AvatarCharacterConfig {
  const next: AvatarCharacterConfig = { ...config };
  delete next.keepPhoto;
  delete next.characterPortrait;
  if (preservePhoto) next.keepPhoto = true;
  else next.characterPortrait = true;
  return next;
}

export default function AvatarBuilderScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const { user, loading } = useAuth();
  const avatarRewardOn = useFeature(AVATAR_REWARD_FEATURE);

  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [gender, setGender] = useState<CharacterGender>('female');
  // Son seçilen hazır kombin (casual/hoodie/jacket) ve özel kombin.
  const [preset, setPreset] = useState<CharacterPreset>('casual');
  const [outfit, setOutfit] = useState<CharacterOutfit>('casual');
  const [look, setLook] = useState<WardrobeLook>(() => ({ ...PRESET_LOOKS.female.casual }));
  const [skin, setSkin] = useState<SkinTone>('tan');
  // Hazır kombinlerin özgün görselindeki yüz 'classic' kabul edilir; ilk açılış
  // kombin seçimi hazır olduğundan varsayılan da klasiktir.
  const [face, setFace] = useState<FaceExpression>('classic');
  // Ülke tiplemesi: seçiliyken profil figürü o ülkenin hazır figüründen çizilir;
  // klasik kombin/özel görünüm seçimi korunur, "Standart" ile geri dönülür.
  const [nation, setNation] = useState<CharacterNation | null>(null);
  const [category, setCategory] = useState<WardrobeCategory>('top');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Yeni parça etiketi yayın tarihinden itibaren kısa süre görünür; ekranın ilk
  // açılış anı sabit alınır ki yeniden çizimlerde etiket titremesin.
  const [renderedAt] = useState(() => Date.now());
  const portraitRef = useRef<ComponentRef<typeof View> | null>(null);
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Paket içi parçalar + yönetici onaylı uzaktan parçalar (uygulama güncellemesi
  // gerekmeden yayına alınanlar). Kanca erken dönüşlerden önce çağrılmalıdır.
  // Hazır kombinlerde gardırop parçaları yoktur (yalnızca yüz/ten sekmeleri);
  // kanca yine de sabit bir bölümle çağrılır.
  const items = useWardrobeItems(
    gender,
    preset !== 'custom' || category === 'face' || category === 'skin' ? 'top' : category
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchMyProfile();
        if (!active) return;
        let resolved = data;
        // Karakteri olmayan hesaplara (mevcut hesap: cinsiyetine uygun kombin,
        // yeni hesap: atlet/şort) otomatik karakter yazılır. Profil resmi boşsa
        // daire avatara karakter portresi yerleşir; fotoğraf varsa dokunulmaz.
        if (!data.avatarCharacter || !data.avatarUrl?.trim()) {
          const ensured = await ensureMyCharacterProfile(data.id);
          if (!active) return;
          if (ensured) {
            resolved = {
              ...data,
              avatarCharacter: ensured.character,
              ...(ensured.avatarUrl ? { avatarUrl: ensured.avatarUrl } : {}),
              ...(ensured.avatarKey ? { avatarKey: ensured.avatarKey } : {}),
            };
          }
        }
        setProfile(resolved);
        const initial =
          resolved.avatarCharacter ??
          defaultCharacter(resolved.gender === 'male' ? 'male' : 'female');
        setGender(initial.gender);
        setPreset(initial.preset);
        setOutfit(initial.outfit);
        setLook(characterLook(initial));
        setSkin(resolveSkinTone(initial.skin));
        setFace(resolveConfigFace(initial.preset, initial.face));
        setNation(isCharacterNation(initial.nation) ? initial.nation : null);
      } catch {
        // Profil okunamazsa varsayılan görünümle devam edilir.
      } finally {
        if (active) setProfileReady(true);
      }
    })();
    return () => {
      active = false;
      if (backTimer.current) clearTimeout(backTimer.current);
    };
  }, []);

  const normalizedLook = normalizeLook(gender, look);
  // Önizleme ve portre için güncel yapılandırma.
  const customConfig: AvatarCharacterConfig = {
    v: 2,
    gender,
    preset: 'custom',
    outfit,
    ...normalizedLook,
    skin,
    face,
  };
  // Hazır kombinlerde de seçilen yüz ve ten korunur; ten esmer + yüz klasik
  // dışına çıkılınca aynı kombin katmanlı görünümle çizilir.
  // Ülke tiplemesi seçiliyse hazır tek parça ülke figürü çizilir; ten/yüz ve
  // klasik kombin seçimi arka planda korunur.
  const standardConfig: AvatarCharacterConfig =
    preset === 'custom' ? customConfig : { ...presetCharacter(gender, preset), skin, face };
  const previewConfig: AvatarCharacterConfig = nation
    ? { ...nationCharacter(gender, nation), skin, face }
    : standardConfig;
  // Katmanlı önizlemelerde (yüz sekmeleri, portre) kullanılan görünüm: özel
  // kombinde seçilen parçalar, hazır kombinde o kombinin katmanlı karşılığı.
  const layeredLook: WardrobeLook = preset === 'custom' ? normalizedLook : PRESET_LOOKS[gender][preset];

  function selectGender(next: CharacterGender) {
    if (next === gender || saving) return;
    const wasCold = preset === 'custom' && isColdLook(gender, look);
    setGender(next);
    // Üşüyen temel görünüm korunur; giyinik özel kombinde yeni cinsiyetin aynı
    // hazır kombiniyle başlanır (parça kimlikleri cinsiyete özgüdür).
    setLook(wasCold ? emptyWardrobeLook() : { ...PRESET_LOOKS[next][outfit] });
    if (next === 'female') setCategory((prev) => (prev === 'beard' ? 'top' : prev));
  }

  function selectOutfit(next: CharacterOutfit) {
    setNation(null);
    setPreset(next);
    setOutfit(next);
    setLook({ ...PRESET_LOOKS[gender][next] });
    // Hazır kombinde yalnızca yüz/ten sekmeleri vardır; seçili sekme parça
    // sekmesiyse yüz sekmesine geçilir.
    setCategory((prev) => (prev === 'face' || prev === 'skin' ? prev : 'face'));
  }

  function selectCustom() {
    setNation(null);
    setPreset('custom');
    setLook((prev) => normalizeLook(gender, prev));
  }

  /** Ülke tiplemesi seçimi; null = standart (klasik kombin / özel görünüm). */
  function selectNation(next: CharacterNation | null) {
    if (saving || next === nation) return;
    setNation(next);
  }

  function selectItem(slot: WardrobeSlot, id: string | null) {
    setLook((prev) => {
      const next: WardrobeLook = { ...prev, [slot]: id };
      // Ayakkabı ve terlik aynı anda giyilemez: biri seçilince diğeri çıkar.
      if (slot === 'shoes' && id) next.slippers = null;
      if (slot === 'slippers' && id) next.shoes = null;
      return normalizeLook(gender, next);
    });
  }

  async function handleSave() {
    if (!user || saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const sourceProfile = profile;
      // Kullanıcının kendi yüklediği profil resmi her durumda korunur: karakter
      // yalnızca profil resmi boşsa ya da mevcut avatar uygulamanın ürettiği
      // portreyse daire avatarı günceller.
      const preservePhoto = shouldPreservePhoto(sourceProfile);
      const baseConfig = previewConfig;
      const config = withPortraitFlags(baseConfig, preservePhoto);
      const result = await saveCharacterAndPortrait({
        userId: user.id,
        config,
        portraitRef,
        previousAvatarKey: sourceProfile?.avatarKey ?? null,
        previousAvatarUrl: sourceProfile?.avatarUrl ?? null,
        preservePhoto,
      });
      markProfileDirty();
      // Profil sekmesi geri dönüşte ağ yanıtı beklemesin: yeni karakter ve
      // portre adresi önbelleğe (ve sekme çubuğu avatarına) anında yazılır.
      const savedPatch: Partial<MyProfile> = {
        avatarCharacter: config,
        ...(result.avatarUrl ? { avatarUrl: result.avatarUrl } : {}),
      };
      patchMyProfileCache(user.id, savedPatch);
      patchPublicProfileCache(user.id, savedPatch);
      setProfile((current) => (current ? { ...current, ...savedPatch } : current));
      if (result.avatarUrl) publishMyAvatar(user.id, result.avatarUrl);
      publishMyCharacter(user.id, config);
      let savedMessage = t('character.saved');
      let rewarded = false;
      if (avatarRewardOn) {
        try {
          const reward = await claimFirstAvatarBonus();
          if (reward.claimed && reward.amount > 0) {
            savedMessage = t('profile.avatar.rewardEarned', { amount: String(reward.amount) });
            rewarded = true;
            void refreshWalletAfterReward();
          }
        } catch {
          // ödül talebi başarısız olsa da karakter kaydedilmiştir
        }
      }
      // Profil fotoğrafı korunduysa ya da portre yüklenemediyse kullanıcıya
      // fotoğrafının/mevcut avatarının kullanılmaya devam ettiği açıkça söylenir.
      if (!rewarded && (preservePhoto || (result.avatarUrl === null && sourceProfile?.avatarUrl))) {
        savedMessage = t('character.photoFallback');
      }
      setNotice(savedMessage);
      backTimer.current = setTimeout(() => router.back(), 950);
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'character.saveFailed');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (!user) return <Redirect href="/login" />;

  const busy = saving || !profileReady;
  // Açık/pembe temada sahne, canlı klip zemininin gradyanıyla birebir aynı
  // renkleri kullanır; klip kartın içinde dikişsiz görünür. Özel kombinde
  // daha yumuşak, katmanlı bir pastel derinlik kullanılır.
  const previewSceneColors: [string, string, string] =
    mode === 'dark'
      ? [visual.brandSoft, colors.surface, colors.background]
      : preset === 'custom' && !nation
        ? ['#FFF2F8', '#FBE7F2', '#EEE6FF']
        : [CHARACTER_LIVE_BACKDROP[0], CHARACTER_LIVE_BACKDROP[1], '#F3ECFF'];
  // Hazır kombinlerde esmer ten + klasik yüz, kombinin özgün insan çizimi
  // görselidir (canlı klip ve pozlarla aynı). Bunun dışında katmanlı çizilir.
  // Ülke tiplemesi seçiliyse o ülkenin kendi figürü kullanılır.
  const portraitAsset = nation
    ? nationAsset(gender, nation)
    : preset === 'custom' || skin !== 'tan' || face !== 'classic'
      ? null
      : characterAsset(gender, preset);
  // Hazır kombinlerde yalnızca yüz/ten sekmeleri vardır.
  const tabs: WardrobeCategory[] =
    preset === 'custom' ? [...WARDROBE_TABS[gender], 'face', 'skin'] : ['face', 'skin'];
  const activeCategory: WardrobeCategory =
    preset === 'custom' || category === 'face' || category === 'skin' ? category : 'face';
  const newTotal = newWardrobeTotal(gender, renderedAt);
  const noneSelected =
    activeCategory === 'shoes' || activeCategory === 'slippers'
      ? look[activeCategory] === null
      : false;

  // Kaydırma alanının üstünde sabit kalan başlık + kompakt karakter önizlemesi.
  const pinnedHeader = (
    <>
      <BackHeader title={t('character.editTitle')} />
      {/* Canlı önizleme: karakter doğal hareketlerle canlanır (klip yoksa ya da
          hareketi azalt açıksa şeffaf PNG nefes animasyonuna düşer). Kıyafet
          seçerken kaydırma yapılsa da bu kart sabit kalır. */}
      <View
        style={{
          borderRadius: radius.xl,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: visual.brandBorder,
          backgroundColor: colors.surface,
          shadowColor: '#1B1225',
          shadowOpacity: mode === 'dark' ? 0 : 0.08,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: mode === 'dark' ? 0 : 2,
        }}
      >
        <View style={{ height: PREVIEW_HEIGHT, flexDirection: 'row', alignItems: 'stretch' }}>
          <View style={{ flex: 1, height: PREVIEW_HEIGHT }}>
            <LinearGradient
              colors={previewSceneColors}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={{ flex: 1 }}
            >
              <SpinStage style={{ flex: 1 }}>
                <CharacterLiveStage
                  config={previewConfig}
                  height={PREVIEW_HEIGHT}
                  animate
                  accessibilityLabel={t('character.preview')}
                  style={{ zIndex: 1 }}
                />
              </SpinStage>
            </LinearGradient>
          </View>
          <View
            style={{
              width: 116,
              paddingHorizontal: 8,
              paddingVertical: 10,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: colors.background,
              borderStartWidth: 1,
              borderStartColor: colors.border,
            }}
          >
            <View style={{ alignItems: 'center', gap: 3 }}>
              {/* Daire avatarlar (keşfet, sohbet, alt sekme) için yakalanan portre */}
              <View
                style={{
                  width: PORTRAIT_BOX,
                  height: PORTRAIT_BOX,
                  borderRadius: PORTRAIT_BOX / 2,
                  overflow: 'hidden',
                  borderWidth: 2,
                  borderColor: visual.brandBorder,
                  backgroundColor: visual.brandSoft,
                }}
              >
                <View
                  ref={portraitRef}
                  collapsable={false}
                  style={{ width: PORTRAIT_BOX, height: PORTRAIT_BOX, alignItems: 'center' }}
                >
                  <LinearGradient
                    colors={['#FFE3F0', '#EFE7FF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                  />
                  {portraitAsset ? (
                    <Image
                      source={portraitAsset.source}
                      resizeMode="contain"
                      style={portraitPreviewStyle(portraitAsset, PORTRAIT_BOX)}
                    />
                  ) : (
                    <LayeredPortrait
                      gender={gender}
                      look={layeredLook}
                      skin={skin}
                      face={face}
                      size={PORTRAIT_BOX}
                    />
                  )}
                </View>
              </View>
              <AppText
                variant="small"
                color={colors.muted}
                style={{ fontSize: 9.5, textAlign: 'center' }}
                numberOfLines={1}
              >
                {t('character.circlePreview')}
              </AppText>
            </View>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <AppText
                style={{ fontSize: 12.5, fontWeight: '800', textAlign: 'center' }}
                numberOfLines={1}
              >
                {t('character.preview')}
              </AppText>
              <AppText
                variant="small"
                color={colors.muted}
                style={{ fontSize: 10, lineHeight: 13, textAlign: 'center' }}
                numberOfLines={3}
              >
                {t('character.tapHint')}
              </AppText>
            </View>
          </View>
        </View>
      </View>

      {error ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}
      {notice ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="success" message={notice} />
        </View>
      ) : null}
    </>
  );

  return (
    <Screen scroll pinned={pinnedHeader}>
      {/* Cinsiyet seçimi */}
      <AppText style={{ marginTop: spacing.md, marginBottom: spacing.sm, fontSize: 13, fontWeight: '800' }}>
        {t('character.gender')}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {GENDERS.map((option) => {
          const selected = gender === option.id;
          const inner = (
            <>
              <Ionicons
                name={option.icon}
                size={16}
                color={selected ? '#FFFFFF' : colors.textSecondary}
              />
              <AppText
                style={{
                  fontSize: 14,
                  fontWeight: '800',
                  color: selected ? '#FFFFFF' : colors.text,
                }}
              >
                {t(option.labelKey)}
              </AppText>
            </>
          );
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={t(option.labelKey)}
              disabled={saving}
              onPress={() => selectGender(option.id)}
              style={({ pressed }) => ({
                flex: 1,
                height: 46,
                borderRadius: 23,
                overflow: 'hidden',
                opacity: pressed ? 0.9 : 1,
              })}
            >
              {selected ? (
                <LinearGradient
                  colors={visual.brandGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  {inner}
                </LinearGradient>
              ) : (
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 23,
                  }}
                >
                  {inner}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Ülke tiplemesi: tek parça hazır ülke figürleri (yüz, saç, ten ve
          kıyafet görselin kendisinde birlikte gelir). Seçiliyken klasik
          kombin / özel görünüm bölümleri gizlenir; "Standart" ile önceki
          görünüme dönülür. */}
      <AppText style={{ marginTop: spacing.lg, marginBottom: 2, fontSize: 13, fontWeight: '800' }}>
        {t('character.nation')}
      </AppText>
      <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.sm }}>
        {t('character.nationHint')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, columnGap: '2.75%' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: nation === null }}
          accessibilityLabel={t('character.nation.none')}
          disabled={saving}
          onPress={() => selectNation(null)}
          style={({ pressed }) => ({
            width: '31.5%',
            alignItems: 'center',
            paddingVertical: spacing.sm,
            paddingHorizontal: 4,
            borderRadius: radius.lg,
            borderWidth: 1.5,
            borderColor: nation === null ? SIGO_BRAND.primary : colors.border,
            backgroundColor: nation === null ? visual.brandSoft : colors.surface,
            opacity: pressed ? 0.9 : 1,
          })}
        >
          <CharacterStage config={standardConfig} height={68} animate={false} />
          <AppText
            style={{
              marginTop: 4,
              fontSize: 11.5,
              fontWeight: '800',
              color: nation === null ? SIGO_BRAND.primary : colors.text,
              textAlign: 'center',
            }}
            numberOfLines={1}
          >
            {t('character.nation.none')}
          </AppText>
        </Pressable>
        {NATIONS.map((option) => {
          const selected = nation === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={t(option.labelKey)}
              disabled={saving}
              onPress={() => selectNation(option.id)}
              style={({ pressed }) => ({
                width: '31.5%',
                alignItems: 'center',
                paddingVertical: spacing.sm,
                paddingHorizontal: 4,
                borderRadius: radius.lg,
                borderWidth: 1.5,
                borderColor: selected ? SIGO_BRAND.primary : colors.border,
                backgroundColor: selected ? visual.brandSoft : colors.surface,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <CharacterStage
                config={nationCharacter(gender, option.id)}
                height={68}
                animate={false}
              />
              <AppText
                style={{
                  marginTop: 4,
                  fontSize: 11.5,
                  fontWeight: '800',
                  color: selected ? SIGO_BRAND.primary : colors.text,
                  textAlign: 'center',
                }}
                numberOfLines={1}
              >
                {t(option.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {nation === null ? (
        <>
          {/* Kombin seçimi: hazır kombinler + özel (katmanlı) kombin */}
          <AppText style={{ marginTop: spacing.lg, marginBottom: spacing.sm, fontSize: 13, fontWeight: '800' }}>
            {t('character.outfit')}
          </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, columnGap: '4%' }}>
        {OUTFITS.map((option) => {
          const selected = preset === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${t(option.labelKey)} · ${t(option.descriptionKey)}`}
              disabled={saving}
              onPress={() => selectOutfit(option.id)}
              style={({ pressed }) => ({
                width: '48%',
                alignItems: 'center',
                paddingVertical: spacing.sm,
                paddingHorizontal: 6,
                borderRadius: radius.lg,
                borderWidth: 1.5,
                borderColor: selected ? SIGO_BRAND.primary : colors.border,
                backgroundColor: selected ? visual.brandSoft : colors.surface,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <CharacterStage
                config={presetCharacter(gender, option.id)}
                height={76}
                animate={false}
              />
              <AppText
                style={{
                  marginTop: 4,
                  fontSize: 12.5,
                  fontWeight: '800',
                  color: selected ? SIGO_BRAND.primary : colors.text,
                }}
                numberOfLines={1}
              >
                {t(option.labelKey)}
              </AppText>
              <AppText
                variant="small"
                color={colors.muted}
                style={{ fontSize: 10, textAlign: 'center' }}
                numberOfLines={2}
              >
                {t(option.descriptionKey)}
              </AppText>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: preset === 'custom' }}
          accessibilityLabel={`${t('character.custom')} · ${t('character.customDesc')}`}
          disabled={saving}
          onPress={selectCustom}
          style={({ pressed }) => ({
            width: '48%',
            alignItems: 'center',
            paddingVertical: spacing.sm,
            paddingHorizontal: 6,
            borderRadius: radius.lg,
            borderWidth: 1.5,
            borderColor: preset === 'custom' ? SIGO_BRAND.primary : colors.border,
            backgroundColor: preset === 'custom' ? visual.brandSoft : colors.surface,
            opacity: pressed ? 0.9 : 1,
          })}
        >
          <CharacterStage config={customConfig} height={76} animate={false} />
          <AppText
            style={{
              marginTop: 4,
              fontSize: 12.5,
              fontWeight: '800',
              color: preset === 'custom' ? SIGO_BRAND.primary : colors.text,
            }}
            numberOfLines={1}
          >
            {t('character.custom')}
          </AppText>
          <AppText
            variant="small"
            color={colors.muted}
            style={{ fontSize: 10, textAlign: 'center' }}
            numberOfLines={2}
          >
            {t('character.customDesc')}
          </AppText>
        </Pressable>
      </View>

      {/* Gardırop: özel kombinde kategori kategori parça seçimi; hazır
          kombinlerde aynı bölüm yalnızca yüz ve ten sekmelerini gösterir. */}
      <View style={{ marginTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText style={{ fontSize: 13, fontWeight: '800' }}>
            {t(preset === 'custom' ? 'character.wardrobe' : 'character.styleTitle')}
          </AppText>
          {preset === 'custom' && newTotal > 0 ? (
            <Badge label={t('character.newCount', { count: newTotal })} tone="accent" />
          ) : null}
        </View>
        <AppText variant="small" color={colors.muted} style={{ marginTop: 2, marginBottom: spacing.sm }}>
          {t(preset === 'custom' ? 'character.wardrobeHint' : 'character.styleHint')}
        </AppText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.xs, paddingRight: spacing.sm }}
        >
          {tabs.map((slot) => {
            const active = activeCategory === slot;
              const label = t(CATEGORY_LABEL_KEYS[slot]);
              const isNewTab =
                slot !== 'face' && slot !== 'skin' && newWardrobeCount(gender, slot, renderedAt) > 0;
              return (
                <Pressable
                  key={slot}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={label}
                  disabled={saving}
                  onPress={() => setCategory(slot)}
                  style={({ pressed }) => ({
                    height: 36,
                    paddingHorizontal: 16,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1.5,
                    borderColor: active ? SIGO_BRAND.primary : colors.border,
                    backgroundColor: active ? SIGO_BRAND.primary : colors.surface,
                    opacity: pressed ? 0.9 : 1,
                  })}
                >
                  <AppText
                    style={{
                      fontSize: 13,
                      fontWeight: '800',
                      color: active ? '#FFFFFF' : colors.textSecondary,
                    }}
                  >
                    {label}
                  </AppText>
                  {isNewTab ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 6,
                        width: 7,
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: active ? '#FFFFFF' : SIGO_BRAND.primary,
                      }}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <View
            style={{
              marginTop: spacing.sm,
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              rowGap: spacing.sm,
            }}
          >
            {activeCategory === 'face'
              ? FACE_EXPRESSIONS.map((expression) => {
                  const selected = face === expression;
                  const label = t(FACE_LABEL_KEYS[expression]);
                  // Hazır kombinde 'klasik' yüz, kombinin özgün insan çizimi
                  // yüzüdür; esmer tende o görselin portresi gösterilir.
                  const photoFace =
                    preset !== 'custom' && expression === 'classic' && skin === 'tan'
                      ? characterAsset(gender, preset)
                      : null;
                  return (
                    <Pressable
                      key={expression}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={label}
                      disabled={saving}
                      onPress={() => setFace(expression)}
                      style={({ pressed }) => ({
                        width: '31.5%',
                        alignItems: 'center',
                        paddingVertical: spacing.sm,
                        paddingHorizontal: 4,
                        borderRadius: radius.md,
                        borderWidth: 1.5,
                        borderColor: selected ? SIGO_BRAND.primary : colors.border,
                        backgroundColor: selected ? visual.brandSoft : colors.surface,
                        opacity: pressed ? 0.9 : 1,
                      })}
                    >
                      <View
                        style={{
                          width: FACE_PREVIEW_SIZE,
                          height: FACE_PREVIEW_SIZE,
                          borderRadius: FACE_PREVIEW_SIZE / 2,
                          overflow: 'hidden',
                          borderWidth: 1,
                          borderColor: colors.border,
                          backgroundColor: visual.brandSoft,
                        }}
                      >
                        {photoFace ? (
                          <Image
                            source={photoFace.source}
                            resizeMode="contain"
                            style={portraitPreviewStyle(photoFace, FACE_PREVIEW_SIZE)}
                          />
                        ) : (
                          <LayeredPortrait
                            gender={gender}
                            look={layeredLook}
                            skin={skin}
                            face={expression}
                            size={FACE_PREVIEW_SIZE}
                          />
                        )}
                      </View>
                      <AppText
                        numberOfLines={1}
                        style={{
                          marginTop: 5,
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: selected ? SIGO_BRAND.primary : colors.text,
                          textAlign: 'center',
                        }}
                      >
                        {label}
                      </AppText>
                      <AppText
                        numberOfLines={1}
                        variant="small"
                        color={colors.muted}
                        style={{ fontSize: 10 }}
                      >
                        {' '}
                      </AppText>
                    </Pressable>
                  );
                })
              : null}
            {activeCategory === 'skin'
              ? SKIN_TONES.map((tone) => {
                  const selected = skin === tone;
                  const label = t(SKIN_TONE_LABEL_KEYS[tone]);
                  // Yüz sekmesiyle aynı yönlendirme: hazır kombin, klasik yüz ve
                  // özgün tonda karakter tek görselden çizilir, portre de öyle.
                  const photoSkin =
                    preset !== 'custom' && tone === 'tan' && face === 'classic'
                      ? characterAsset(gender, preset)
                      : null;
                  return (
                    <Pressable
                      key={tone}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={label}
                      disabled={saving}
                      onPress={() => setSkin(tone)}
                      style={({ pressed }) => ({
                        width: '31.5%',
                        alignItems: 'center',
                        paddingVertical: spacing.sm,
                        paddingHorizontal: 4,
                        borderRadius: radius.md,
                        borderWidth: 1.5,
                        borderColor: selected ? SIGO_BRAND.primary : colors.border,
                        backgroundColor: selected ? visual.brandSoft : colors.surface,
                        opacity: pressed ? 0.9 : 1,
                      })}
                    >
                      <View style={{ width: FACE_PREVIEW_SIZE, height: FACE_PREVIEW_SIZE }}>
                        <View
                          style={{
                            width: FACE_PREVIEW_SIZE,
                            height: FACE_PREVIEW_SIZE,
                            borderRadius: FACE_PREVIEW_SIZE / 2,
                            overflow: 'hidden',
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: visual.brandSoft,
                          }}
                        >
                          {photoSkin ? (
                            <Image
                              source={photoSkin.source}
                              resizeMode="contain"
                              style={portraitPreviewStyle(photoSkin, FACE_PREVIEW_SIZE)}
                            />
                          ) : (
                            <LayeredPortrait
                              gender={gender}
                              look={layeredLook}
                              skin={tone}
                              face={face}
                              size={FACE_PREVIEW_SIZE}
                            />
                          )}
                        </View>
                        {/* Tonun ham rengi, portrenin köşesinde küçük nokta olarak durur. */}
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            right: -1,
                            bottom: -1,
                            width: 16,
                            height: 16,
                            borderRadius: 8,
                            backgroundColor: SKIN_TONE_SWATCHES[tone],
                            borderWidth: 2,
                            borderColor: selected ? SIGO_BRAND.primary : colors.surface,
                          }}
                        />
                      </View>
                      <AppText
                        numberOfLines={1}
                        style={{
                          marginTop: 5,
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: selected ? SIGO_BRAND.primary : colors.text,
                          textAlign: 'center',
                        }}
                      >
                        {label}
                      </AppText>
                      <AppText
                        numberOfLines={1}
                        variant="small"
                        color={colors.muted}
                        style={{ fontSize: 10 }}
                      >
                        {' '}
                      </AppText>
                    </Pressable>
                  );
                })
              : null}
            {activeCategory === 'shoes' || activeCategory === 'slippers' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: noneSelected }}
                accessibilityLabel={t('character.noneItem')}
                disabled={saving}
                onPress={() => selectItem(activeCategory, null)}
                style={({ pressed }) => ({
                  width: '31.5%',
                  alignItems: 'center',
                  paddingVertical: spacing.sm,
                  paddingHorizontal: 4,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: noneSelected ? SIGO_BRAND.primary : colors.border,
                  backgroundColor: noneSelected ? visual.brandSoft : colors.surface,
                  opacity: pressed ? 0.9 : 1,
                })}
              >
                <View
                  style={{
                    width: ITEM_PREVIEW_SIZE,
                    height: ITEM_PREVIEW_SIZE,
                    borderRadius: radius.sm,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: colors.muted,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.background,
                  }}
                >
                  <Ionicons name="remove" size={22} color={colors.muted} />
                </View>
                <AppText
                  numberOfLines={1}
                  style={{
                    marginTop: 5,
                    fontSize: 11.5,
                    fontWeight: '800',
                    color: noneSelected ? SIGO_BRAND.primary : colors.text,
                    textAlign: 'center',
                  }}
                >
                  {t('character.noneItem')}
                </AppText>
                <AppText
                  numberOfLines={1}
                  variant="small"
                  color={colors.muted}
                  style={{ fontSize: 10 }}
                >
                  {' '}
                </AppText>
              </Pressable>
            ) : null}
            {activeCategory !== 'face' && activeCategory !== 'skin'
              ? items.map((item) => {
                  const selected = look[activeCategory] === item.id;
              // Paket içi parçalar sözlükten, sunucudan gelenler kayıttaki adıyla gösterilir.
              const design = item.designKey
                ? t(item.designKey)
                : localizedRemoteName(item.name, language);
              const color = item.colorKey
                ? t(item.colorKey)
                : localizedRemoteName(item.colorName, language);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${design} · ${color}`}
                  disabled={saving}
                  onPress={() => selectItem(activeCategory, item.id)}
                  style={({ pressed }) => ({
                    width: '31.5%',
                    alignItems: 'center',
                    paddingVertical: spacing.sm,
                    paddingHorizontal: 4,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: selected ? SIGO_BRAND.primary : colors.border,
                    backgroundColor: selected ? visual.brandSoft : colors.surface,
                    opacity: pressed ? 0.9 : 1,
                  })}
                >
                  <View style={{ width: ITEM_PREVIEW_SIZE, height: ITEM_PREVIEW_SIZE }}>
                    <View
                      style={{
                        width: ITEM_PREVIEW_SIZE,
                        height: ITEM_PREVIEW_SIZE,
                        borderRadius: radius.sm,
                        overflow: 'hidden',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: visual.brandSoft,
                      }}
                    >
                      <Image
                        source={item.layer ? item.layer.source : LAYER_BASE[gender]}
                        resizeMode="contain"
                        fadeDuration={0}
                        style={itemPreviewStyle(item.layer)}
                      />
                    </View>
                    {/* Parçanın kendi rengi köşedeki noktada durur. */}
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        right: -1,
                        bottom: -1,
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: item.swatch,
                        borderWidth: 2,
                        borderColor: selected ? SIGO_BRAND.primary : colors.surface,
                      }}
                    />
                  </View>
                  <AppText
                    numberOfLines={1}
                    style={{
                      marginTop: 5,
                      fontSize: 11.5,
                      fontWeight: '800',
                      color: selected ? SIGO_BRAND.primary : colors.text,
                      textAlign: 'center',
                    }}
                  >
                    {design}
                  </AppText>
                  <AppText
                    numberOfLines={1}
                    variant="small"
                    color={colors.muted}
                    style={{ fontSize: 10 }}
                  >
                    {color}
                  </AppText>
                  {isNewWardrobeItem(item, renderedAt) ? (
                    <View pointerEvents="none" style={{ position: 'absolute', top: 2, right: 2 }}>
                      <Badge label={t('character.newBadge')} tone="accent" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })
              : null}
          </View>
      </View>
        </>
      ) : (
        <View style={{ marginTop: spacing.lg }}>
          <Notice tone="info" message={t('character.nationNote')} />
        </View>
      )}

      <View style={{ marginTop: spacing.xl, gap: spacing.sm, paddingBottom: spacing.lg }}>
        <Button
          pill
          label={saving ? t('character.saving') : t('character.save')}
          loading={saving}
          disabled={busy}
          onPress={() => void handleSave()}
        />
        {profile?.avatarUrl && !profile.avatarCharacter ? (
          <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('character.photoFallback')}
          </AppText>
        ) : null}
      </View>
    </Screen>
  );
}
