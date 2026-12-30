import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import {
  fetchLivePkAllowed,
  liveErrorMessage,
  LIVE_DESCRIPTION_MAX,
  LIVE_TITLE_MAX,
  setLivePkAllowed,
} from '@/features/lives/api';
import { openLive, startAndEnterLive } from '@/features/lives/goLive';
import { loadMyLive, useEnsureMyLiveLoaded, useMyLive } from '@/features/lives/liveStore';
import { LivePrepScreen } from '@/features/lives/LivePrep';
import { fetchMyProfile } from '@/features/profile/api';
import { useMyAvatar } from '@/features/profile/avatarStore';
import { displayName } from '@/features/profile/utils';
import { storyCameraModule } from '@/features/stories/components/StoryCameraStage';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const SHELL = '#080A0D';

/**
 * Yayın açma ekranı — TikTok'un "Go live" akışı örnek alındı: arkada canlı
 * kamera önizlemesi, altında başlık ve açıklama, onların altında mikrofon /
 * kamera / çevir düğmeleri, en altta tek büyük başlatma düğmesi.
 *
 * Önizleme `expo-camera` ile çizilir, yayın ise LiveKit kamerasını kullanır.
 * İkisi aynı anda cihaza tutamaz; bu yüzden başlatmaya basar basmaz önizleme
 * sökülür, oda ondan sonra açılır. İzinler de ekranın açılışında sorulur ki
 * düğme bastığında diyalog yayını geciktirmesin.
 */
function LiveGoScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const userId = user?.id;
  const myLive = useMyLive();
  // Yayın kapalıysa bu ekran formu gösterir; bayat "yayınım" kaydını
  // temizlemek için açılışta taze yoklama yapılır.
  useEnsureMyLiveLoaded();
  const cameraOn = useFeature('live.camera');
  const micOn = useFeature('live.mic');
  const pkOn = useFeature('live.pk');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [previewOn, setPreviewOn] = useState(true);
  const [micReady, setMicReady] = useState(true);
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  // Kullanıcı izin istemini kapatabilir; izinler tamamlanınca ya da ekrana
  // dönüldüğünde yeniden değerlendirilir.
  const [permissionDismissed, setPermissionDismissed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  // Yayın ayarı: PK daveti almak istemeyen yayıncı burada kapatır.
  const [pkAllowed, setPkAllowed] = useState(true);
  const [pkPrefLoaded, setPkPrefLoaded] = useState(false);
  const [pkPrefBusy, setPkPrefBusy] = useState(false);
  const [pkPrefError, setPkPrefError] = useState<TranslationKey | null>(null);
  const mounted = useRef(true);

  const cameraModule = storyCameraModule();
  const CameraView = cameraModule?.CameraView ?? null;
  const avatarUrl = useMyAvatar(user?.id ?? null);
  // İzin yalnızca yerel kamera bu yapıda gerçekten varsa beklenir: önizlemesiz
  // kurulumlarda kamera yoktur, yayın yine de açılır.
  const needsPermission = CameraView !== null && permission !== 'granted';
  const micNeedsPermission = CameraView !== null && micPermission !== 'granted';
  /** İki izinden biri sistemce kalıcı olarak reddedildiyse ayarlara yönlendirilir. */
  const permissionBlocked = permission === 'denied' || micPermission === 'denied';
  const permissionPanelOn =
    CameraView !== null &&
    !permissionDismissed &&
    (permission !== 'granted' || micPermission !== 'granted');
  const metadataName =
    typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null;
  const name = profileName || metadataName || t('common.user');

  const topics = useMemo(
    () => [
      { key: 'live.topicChat', label: t('live.topicChat') },
      { key: 'live.topicMusic', label: t('live.topicMusic') },
      { key: 'live.topicGame', label: t('live.topicGame') },
      { key: 'live.topicQna', label: t('live.topicQna') },
      { key: 'live.topicFitness', label: t('live.topicFitness') },
    ],
    [t]
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Kimlik şeridi: ad ve @kullanıcı adı profil kaydından gelir.
  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    void fetchMyProfile(user.id)
      .then((profile) => {
        if (!alive) return;
        setProfileName(displayName(profile) || null);
        setProfileUsername(profile.username ?? null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user?.id]);

  // PK davet tercihi: sunucudaki kalıcı ayar form açılırken okunur.
  useEffect(() => {
    if (!userId || !pkOn) return undefined;
    let alive = true;
    void fetchLivePkAllowed(userId)
      .then((allowed) => {
        if (!alive) return;
        setPkAllowed(allowed);
        setPkPrefLoaded(true);
      })
      .catch(() => {
        if (alive) setPkPrefLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [pkOn, userId]);

  const togglePkAllowed = useCallback(
    async (next: boolean) => {
      if (!userId || pkPrefBusy) return;
      setPkAllowed(next);
      setPkPrefBusy(true);
      setPkPrefError(null);
      try {
        await setLivePkAllowed(userId, next);
      } catch (caught) {
        setPkAllowed(!next);
        if (mounted.current) setPkPrefError(liveErrorMessage(caught));
      } finally {
        if (mounted.current) setPkPrefBusy(false);
      }
    },
    [pkPrefBusy, userId]
  );

  // İzin durumu açılışta, ekrana her dönüşte ve uygulama öne geldiğinde
  // tazelenir: sistem diyaloğunda ya da ayarlarda verilen izin kartı ekranda
  // bayat bırakmaz. Kamera modülü olmayan yapılarda izin hiç istenmez.
  const syncPermissions = useCallback(async () => {
    const mod = storyCameraModule();
    if (!mod) return;
    try {
      const [camera, mic] = await Promise.all([
        mod.Camera.getCameraPermissionsAsync(),
        mod.Camera.getMicrophonePermissionsAsync(),
      ]);
      if (!mounted.current) return;
      setPermission(camera.granted ? 'granted' : camera.canAskAgain === false ? 'denied' : 'unknown');
      setMicPermission(mic.granted ? 'granted' : mic.canAskAgain === false ? 'denied' : 'unknown');
      setMicReady(Boolean(mic.granted));
    } catch {
      // Sorgu başarısızsa eldeki durum korunur; başlatma yine izin ister.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setPermissionDismissed(false);
      void syncPermissions();
      return undefined;
    }, [syncPermissions])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setPermissionDismissed(false);
      void syncPermissions();
    });
    return () => sub.remove();
  }, [syncPermissions]);

  /** İzin istenir ve sonuç geri döner: düğme aynı dokunuşta yayına geçebilsin. */
  const askPermission = useCallback(async (): Promise<boolean> => {
    const mod = storyCameraModule();
    if (!mod) return true;
    try {
      const [camera, mic] = await Promise.all([
        mod.Camera.requestCameraPermissionsAsync(),
        mod.Camera.requestMicrophonePermissionsAsync(),
      ]);
      const cameraOk = Boolean(camera.granted);
      const micOk = Boolean(mic.granted);
      if (mounted.current) {
        setPermission(cameraOk ? 'granted' : camera.canAskAgain === false ? 'denied' : 'unknown');
        setMicPermission(micOk ? 'granted' : mic.canAskAgain === false ? 'denied' : 'unknown');
        setMicReady(micOk);
      }
      return cameraOk && micOk;
    } catch {
      if (mounted.current) setPermission('denied');
      return false;
    }
  }, []);

  /** Tek izni ister; sonuç kalıcı retse düğme ayarlara yönlendirir. */
  const requestOne = useCallback(async (kind: 'camera' | 'mic') => {
    const mod = storyCameraModule();
    if (!mod) return;
    try {
      const result =
        kind === 'camera'
          ? await mod.Camera.requestCameraPermissionsAsync()
          : await mod.Camera.requestMicrophonePermissionsAsync();
      if (!mounted.current) return;
      const next = result.granted
        ? ('granted' as const)
        : result.canAskAgain === false
          ? ('denied' as const)
          : ('unknown' as const);
      if (kind === 'camera') {
        setPermission(next);
      } else {
        setMicPermission(next);
        setMicReady(Boolean(result.granted));
      }
    } catch {
      if (!mounted.current) return;
      if (kind === 'camera') setPermission('denied');
      else setMicPermission('denied');
    }
  }, []);

  const openPermission = useCallback(
    (kind: 'camera' | 'mic') => {
      const state = kind === 'camera' ? permission : micPermission;
      if (state === 'granted') return;
      if (state === 'denied') {
        void Linking.openSettings().catch(() => undefined);
        return;
      }
      void requestOne(kind);
    },
    [micPermission, permission, requestOne]
  );

  const begin = useCallback(async () => {
    if (starting) return;
    setFailure(null);
    setStarting(true);
    // İzin alınmadan yayın açılırsa sahne siyah kalır: kullanıcı o an
    // "yayın açılmıyor" sanır. Sistem dialoğu oda açılmadan önce kurulur.
    if (needsPermission || micNeedsPermission) {
      const granted = await askPermission();
      if (!mounted.current) return;
      if (!granted) {
        setStarting(false);
        return;
      }
    }
    // Önizleme bu andan itibaren söküldü: LiveKit aynı kamerayı açabilsin.
    try {
      await startAndEnterLive({
        title: title.trim() || undefined,
        description: description.trim() || undefined,
      });
      // Hazırlık ekranı yalnızca yayın açılırken görünür. Yayın başladıktan
      // sonra bu ekran arkada açık kalır; burada kapatılmazsa yayını
      // bitirip geri dönen yayıncı yine "Yayının hazırlanıyor" ekranıyla
      // karşılaşır. Form durumu temizlenince dönüş "Yayın aç" sayfasına olur.
      if (mounted.current) setStarting(false);
    } catch (caught) {
      // Sunucu "zaten yayındasın" derse kart hemen görünüme yansısın:
      // Form yerine yayına dönme çağrısı çizilir.
      void loadMyLive({ force: true });
      if (mounted.current) {
        setFailure(liveErrorMessage(caught));
        setStarting(false);
      }
    }
  }, [askPermission, description, micNeedsPermission, needsPermission, starting, title]);

  const addTopic = useCallback((topic: string) => {
    setTitle((current) => {
      const base = current.trim();
      if (base.toLocaleLowerCase().includes(topic.toLocaleLowerCase())) return current;
      return (base ? `${base} · ${topic}` : topic).slice(0, LIVE_TITLE_MAX);
    });
  }, []);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/live');
  }, []);

  // Yayın zaten açıksa ikinci oda üretilmez, mevcut yayına dönülür.
  if (myLive && !starting) {
    return (
      <View style={styles.shell}>
        <StatusBar style="light" />
        <View style={[styles.head, { paddingTop: insets.top + spacing.md }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={close}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.iconButton}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          <AppText variant="heading" color="#FFFFFF" style={styles.headTitle}>
            {t('live.title')}
          </AppText>
          <View style={styles.iconSlot} />
        </View>
        <View style={styles.resumeBody}>
          <LinearGradient
            colors={['#2A1B4C', '#0E1017']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Avatar uri={avatarUrl} name={name} userId={user?.id ?? null} size={78} />
          <AppText variant="title" color="#FFFFFF" style={styles.resumeTitle}>
            {t('live.myLive')}
          </AppText>
          <AppText variant="caption" color="rgba(255,255,255,0.78)" style={styles.resumeText}>
            {t('live.myLiveHint')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => openLive(myLive)}
            style={({ pressed }) => [styles.startPill, pressed ? { opacity: 0.92 } : null]}
          >
            <LinearGradient
              colors={['#7C3AED', '#DB2777']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="play" size={18} color="#FFFFFF" />
            <AppText variant="body" color="#FFFFFF" style={styles.startPillText}>
              {t('live.watch')}
            </AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  /**
   * Başlatma bekletilmez: forma yüklenen karartma yerine yayının hazırlık
   * ekranı çizilir. Bu geçiş aynı anda önizleme kamerasını da serbest bırakır,
   * LiveKit cihazı devralır; sahne açıldığında ekran kendiliğinden kalkar.
   */
  if (starting) {
    return (
      <LivePrepScreen
        room={null}
        isHost
        step="room"
        host={{ name, avatarUrl: avatarUrl ?? null, userId: user?.id ?? null }}
        notice={{ title: t('live.prep.startTitle'), body: t('live.prep.startHint') }}
        onExit={close}
        insetsTop={insets.top}
      />
    );
  }

  const showPreview =
    !starting && previewOn && permission === 'granted' && cameraOn && CameraView !== null;

  return (
    <View style={styles.shell}>
      <StatusBar style="light" />

      {showPreview && CameraView ? (
        <CameraErrorBoundary>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing={facing}
            mode="video"
            mute={!micReady}
            onMountError={() => setPreviewOn(false)}
          />
        </CameraErrorBoundary>
      ) : (
        <LinearGradient
          colors={['#241536', '#0A0C12']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      <LinearGradient
        colors={['rgba(0,0,0,0.74)', 'rgba(0,0,0,0)']}
        style={[styles.scrimTop, { height: insets.top + 132 }]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(4,5,8,0.9)']}
        style={styles.scrimBottom}
        pointerEvents="none"
      />

      <View style={[styles.head, { paddingTop: insets.top + spacing.md }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={close}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.iconButton}
        >
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </Pressable>
        <AppText variant="heading" color="#FFFFFF" style={styles.headTitle}>
          {t('live.goTitle')}
        </AppText>
        <View style={styles.iconSlot} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.formWrap}
        pointerEvents="box-none"
      >
        <ScrollView
          contentContainerStyle={[styles.form, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hostPill}>
            <Avatar uri={avatarUrl} name={name} userId={user?.id ?? null} size={30} />
            <AppText variant="caption" color="#FFFFFF" numberOfLines={1} style={styles.hostName}>
              {name}
            </AppText>
            {profileUsername ? (
              <AppText variant="small" color="rgba(255,255,255,0.62)" numberOfLines={1}>
                @{profileUsername}
              </AppText>
            ) : null}
          </View>

          <View style={styles.fieldCard}>
            <View style={styles.fieldHead}>
              <AppText variant="small" color="rgba(255,255,255,0.72)" style={styles.fieldLabel}>
                {t('live.titleLabel')}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.48)">
                {`${title.length}/${LIVE_TITLE_MAX}`}
              </AppText>
            </View>
            <TextInput
              value={title}
              onChangeText={(next) => setTitle(next.slice(0, LIVE_TITLE_MAX))}
              placeholder={t('live.titlePlaceholder')}
              placeholderTextColor="rgba(255,255,255,0.55)"
              maxLength={LIVE_TITLE_MAX}
              returnKeyType="next"
              style={styles.titleInput}
            />
            <View style={styles.topics}>
              {topics.map((topic) => (
                <Pressable
                  key={topic.key}
                  accessibilityRole="button"
                  onPress={() => addTopic(topic.label)}
                  style={styles.topicChip}
                >
                  <Ionicons name="chatbubbles-outline" size={11} color="rgba(255,255,255,0.72)" />
                  <AppText variant="small" color="rgba(255,255,255,0.86)">
                    {topic.label}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.fieldCard}>
            <View style={styles.fieldHead}>
              <AppText variant="small" color="rgba(255,255,255,0.72)" style={styles.fieldLabel}>
                {t('live.descLabel')}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.48)">
                {`${description.length}/${LIVE_DESCRIPTION_MAX}`}
              </AppText>
            </View>
            <TextInput
              value={description}
              onChangeText={(next) => setDescription(next.slice(0, LIVE_DESCRIPTION_MAX))}
              placeholder={t('live.descPlaceholder')}
              placeholderTextColor="rgba(255,255,255,0.55)"
              maxLength={LIVE_DESCRIPTION_MAX}
              multiline
              textAlignVertical="top"
              style={styles.descInput}
            />
            <AppText variant="small" color="rgba(255,255,255,0.54)">
              {t('live.descHint')}
            </AppText>
          </View>

          {pkOn ? (
            <View style={styles.fieldCard}>
              <View style={styles.fieldHead}>
                <AppText variant="small" color="rgba(255,255,255,0.72)" style={styles.fieldLabel}>
                  {t('live.settingsTitle')}
                </AppText>
              </View>
              <View style={styles.settingRow}>
                <View style={styles.settingIcon}>
                  <Ionicons name="thunderstorm-outline" size={17} color="#FDE68A" />
                </View>
                <View style={styles.settingText}>
                  <AppText variant="caption" color="#FFFFFF" style={styles.settingTitle}>
                    {t('live.pkSettingTitle')}
                  </AppText>
                  <AppText variant="small" color="rgba(255,255,255,0.6)" style={styles.settingHint}>
                    {t('live.pkSettingHint')}
                  </AppText>
                </View>
                <Switch
                  value={pkAllowed}
                  onValueChange={(next) => void togglePkAllowed(next)}
                  disabled={pkPrefBusy || !pkPrefLoaded}
                  trackColor={{ false: 'rgba(255,255,255,0.18)', true: '#A855F7' }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor="rgba(255,255,255,0.18)"
                  accessibilityRole="switch"
                  accessibilityLabel={t('live.pkSettingTitle')}
                />
              </View>
              {pkPrefError ? (
                <AppText variant="small" color="#FCA5A5">
                  {t(pkPrefError)}
                </AppText>
              ) : null}
            </View>
          ) : null}

          {failure ? (
            <Pressable accessibilityRole="button" onPress={() => void begin()} style={styles.errorRow}>
              <Ionicons name="alert-circle" size={15} color="#FCA5A5" />
              <AppText variant="small" color="#FFFFFF" style={{ flex: 1 }}>
                {t(failure)}
              </AppText>
              <AppText variant="small" color="rgba(255,255,255,0.72)" style={{ fontWeight: '700' }}>
                {t('common.retry')}
              </AppText>
            </Pressable>
          ) : null}

          <View style={styles.controls}>
            {cameraOn ? (
              <ControlButton
                icon={permission === 'granted' && previewOn ? 'videocam' : 'videocam-off'}
                label={t('live.cameraToggle')}
                active={permission === 'granted' && previewOn}
                onPress={() => {
                  if (permission !== 'granted') {
                    openPermission('camera');
                    return;
                  }
                  setPreviewOn((value) => !value);
                }}
              />
            ) : null}
            {micOn ? (
              <ControlButton
                icon={micPermission === 'granted' && micReady ? 'mic' : 'mic-off'}
                label={t('live.micToggle')}
                active={micPermission === 'granted' && micReady}
                onPress={() => {
                  if (micPermission !== 'granted') {
                    openPermission('mic');
                    return;
                  }
                  setMicReady((value) => !value);
                }}
              />
            ) : null}
            <ControlButton
              icon="swap-horizontal"
              label={t('live.flipCamera')}
              active
              onPress={() => setFacing((value) => (value === 'front' ? 'back' : 'front'))}
            />
          </View>

          {permissionPanelOn ? (
            <View style={styles.permissionPanel}>
              <View style={styles.permissionHead}>
                <View style={styles.permissionIcon}>
                  <Ionicons
                    name={permissionBlocked ? 'settings-outline' : 'lock-closed-outline'}
                    size={16}
                    color="#E9D5FF"
                  />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="caption" color="#FFFFFF" style={styles.permissionTitle}>
                    {t(permissionBlocked ? 'live.permissionDeniedTitle' : 'live.permissionTitle')}
                  </AppText>
                  <AppText
                    variant="small"
                    color="rgba(255,255,255,0.62)"
                    style={styles.permissionBody}
                  >
                    {t(permissionBlocked ? 'live.permissionDeniedBody' : 'live.permissionBody')}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.close')}
                  hitSlop={8}
                  onPress={() => setPermissionDismissed(true)}
                  style={({ pressed }) => [styles.permissionClose, pressed ? { opacity: 0.75 } : null]}
                >
                  <Ionicons name="close" size={15} color="rgba(255,255,255,0.72)" />
                </Pressable>
              </View>
              <View style={styles.permissionButtons}>
                <PermissionPill
                  icon={
                    permission === 'granted'
                      ? 'checkmark-circle'
                      : permission === 'denied'
                        ? 'settings-outline'
                        : 'videocam'
                  }
                  label={t('live.cameraToggle')}
                  state={permission}
                  onPress={() => openPermission('camera')}
                />
                <PermissionPill
                  icon={
                    micPermission === 'granted'
                      ? 'checkmark-circle'
                      : micPermission === 'denied'
                        ? 'settings-outline'
                        : 'mic'
                  }
                  label={t('live.micToggle')}
                  state={micPermission}
                  onPress={() => openPermission('mic')}
                />
              </View>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('live.start')}
            onPress={() => void begin()}
            disabled={starting}
            style={({ pressed }) => [styles.startPill, pressed ? { opacity: 0.92 } : null]}
          >
            <LinearGradient
              colors={['#7C3AED', '#DB2777']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="videocam" size={19} color="#FFFFFF" />
            <AppText variant="body" color="#FFFFFF" style={styles.startPillText}>
              {t('live.start')}
            </AppText>
          </Pressable>

          <AppText variant="small" color="rgba(255,255,255,0.5)" style={styles.notice}>
            {t('live.rulesHint')}
          </AppText>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function PermissionPill({
  icon,
  label,
  state,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  state: 'unknown' | 'granted' | 'denied';
  onPress: () => void;
}) {
  const granted = state === 'granted';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: granted }}
      disabled={granted}
      onPress={onPress}
      style={({ pressed }) => [
        styles.permissionPill,
        granted ? styles.permissionPillDone : null,
        pressed ? { opacity: 0.85 } : null,
      ]}
    >
      <Ionicons name={icon} size={16} color={granted ? '#A7F3D0' : '#FFFFFF'} />
      <AppText
        variant="small"
        color={granted ? 'rgba(255,255,255,0.72)' : '#FFFFFF'}
        style={styles.permissionPillText}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function ControlButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.control,
        active ? null : styles.controlOff,
        pressed ? { opacity: 0.85 } : null,
      ]}
    >
      <Ionicons name={icon} size={19} color="#FFFFFF" />
      <AppText variant="small" color="rgba(255,255,255,0.82)" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface BoundaryState {
  failed: boolean;
}

/** Android'de kamera yöneticisi başlatılamazsa form ekranı ölmesin. */
class CameraErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

export default function LiveGoRoute() {
  return (
    <FeatureGuard feature="live.start">
      <LiveGoScreen />
    </FeatureGuard>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: SHELL,
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '62%',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  headTitle: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '800',
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  iconSlot: {
    width: 36,
  },
  formWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  form: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  hostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingLeft: 5,
    paddingRight: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  hostName: {
    fontWeight: '800',
  },
  fieldCard: {
    gap: 6,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  fieldHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  settingIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(168,85,247,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.32)',
  },
  settingText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  settingTitle: {
    fontWeight: '800',
  },
  settingHint: {
    lineHeight: 15,
  },
  titleInput: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    paddingVertical: 2,
  },
  descInput: {
    minHeight: 64,
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 19,
    paddingVertical: 2,
  },
  topics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  controls: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  control: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  controlOff: {
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderColor: 'rgba(255,255,255,0.06)',
    opacity: 0.74,
  },
  permissionPanel: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  permissionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  permissionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(168,85,247,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(168,85,247,0.34)',
  },
  permissionTitle: {
    fontWeight: '800',
  },
  permissionBody: {
    lineHeight: 15,
  },
  permissionClose: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  permissionButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  permissionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: 'rgba(139,92,246,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,0.62)',
  },
  permissionPillDone: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.1)',
  },
  permissionPillText: {
    fontWeight: '700',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(69,10,10,0.66)',
  },
  startPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 52,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  startPillText: {
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  notice: {
    textAlign: 'center',
    lineHeight: 15,
  },
  resumeBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    margin: spacing.lg,
    marginBottom: spacing.xxl,
    borderRadius: radius.lg,
    overflow: 'hidden',
    padding: spacing.xl,
  },
  resumeTitle: {
    fontWeight: '800',
    textAlign: 'center',
  },
  resumeText: {
    textAlign: 'center',
    marginBottom: spacing.md,
  },
});
