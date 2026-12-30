/* eslint-disable */
// Contract test for the live broadcast surfaces.
//
// Yayın özelliğinin üç davranışı tip denetiminden görünmez; hepsi kaynak
// yapısıyla doğrulanır:
//   1) kapalı yayın "Yayınım" olarak görünmez — bellek yalnızca açık odayı
//      taşır ve bayat kayıt kendi kendine tazelenir;
//   2) yayın bitince izleyicinin penceresi ve kartı düşer — kapanış her
//      çıkış yolundan yürür, izleyici odanın boşaldığını fark edince
//      sunucuyu beklemez;
//   3) yayın kapalıyken "Yayın aç" görünür — yüzeyler yayın kartının
//      doluluğundan değil, yayının canlılığından sorar.
// Run with: node scripts/test-live-contract.cjs

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
const failures = [];

function check(name, condition) {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(name);
}

const store = read('src/features/lives/liveStore.ts');
const stage = read('src/features/lives/LiveStage.tsx');
const tray = read('src/features/lives/LiveTray.tsx');
const lobby = read('src/app/live/index.tsx');
const go = read('src/app/live/go.tsx');
const goLive = read('src/features/lives/goLive.ts');
const tr = read('src/i18n/tr.ts');
const en = read('src/i18n/en.ts');

// --- 1) "Yayınım" yalnızca açık yayındır -----------------------------------

check('bellek sona ermiş kaydı canlı saymıyor', store.includes("return room && room.status === 'live' ? room : null;"));
check('setMyLive gelen kaydı canlılık süzgecinden geçiriyor', store.includes('const next = activeLive(room);'));
check('kendi yayını kapandığında kartı da düşürüyor', store.includes('dropLiveRoom(previous);'));
check("kendi yayını kapandığında tokenı atıyor", store.includes('tokens.delete(previous);'));

// Bayat "yayınım" tek tuşla iyileşmeli: ekran açılınca süre dolduysa sorulur.
check('kendi yayını için tazeleme süresi tanımlı', store.includes('const MY_LIVE_TTL_MS = 15_000;'));
check('taze kayıt için ağ beklenmiyor', store.includes('Date.now() - myLiveLoadedAt < MY_LIVE_TTL_MS'));
check('bayat kayıtta sessiz tazeleme yapılıyor', store.includes('if (myLiveLoaded && fresh && !options?.force) return myLive;'));
check('yayın açıkken nefes yoklaması çalışıyor', store.includes('void loadMyLive({ force: true });'));
check('yoklama zamanlayıcısı yayın bitince sökülüyor', store.includes('stopMyLiveWatch();'));
check('oturuma veda ederken yoklama da duruyor', /resetLiveStores[\s\S]*stopMyLiveWatch\(\);/.test(store));
check('kendi kartı listeye girmiyor', store.includes("if (room.isHost || room.status !== 'live') return;"));
check('useMyLive yalnızca canlı yayını döndürdüğünü belgeliyor', /Yalnızca açık yayın\./.test(store));

// Kaçan Realtime olayları kartı sonsuza kadar ekranda tutmasın.
check('liste aralıkla kendiliğinden tazeleniyor', store.includes('void loadLiveDirectory({ force: true });'));
check('tazeleme abonelikle birlikte sönüyor', (store.match(/directoryPoll = null;/g) || []).length >= 2);
check('tazeleme aralığı uzun tutulmuş', store.includes('const DIRECTORY_POLL_MS = 45_000;'));

// --- 2) Yayıncı hangi yolla çıkarsa çıksın yayını kapanır ------------------

check('kapanış tek kapıdan yürüyor', stage.includes('const finishOwnLive = useCallback('));
check('çıkış düğmesi kapanışı çağırıyor', stage.includes("finishOwnLive('host_ended');"));
check('sahne tamamen kapanırken de yayın kapatılıyor', stage.includes("finishRef.current('host_ended')"));
check('bağlantı kurulmadan kapatma da aynı yoldan geçiyor', (stage.match(/onExit=\{handleExit\}/g) || []).length >= 5);
check('çıkış ham haline bağlanmıyor', !stage.includes('onExit={onExit}'));
check('sahne dışı kalırken kapanış yeniden denenmiyor', stage.includes('onMarkClosing();'));
check('kapanış sunucuya ulaştıktan sonra işaretleniyor', (() => {
  const region = stage.slice(stage.indexOf('const closeLive = useCallback('));
  return region.indexOf('await endLive(') < region.indexOf('onMarkClosing();');
})());
check('kendi yayını sunucuda da bitiriliyor', stage.includes("endLive(liveId, reason)"));
check('LiveKit odası da siliniyor', stage.includes('void closeLiveRoom(liveId);'));

// --- İzleyici: pencere ve kart beklemesin ---------------------------------

check('izleyici odanın boşaldığını izliyor', stage.includes('room.remoteParticipants.size'));
check('kopuş olayu dinleniyor', stage.includes('room.on(RoomEvent.ParticipantDisconnected, evaluate)'));
check('dinleyiciler temizleniyor',
  (stage.match(/room\.on\(RoomEvent\.(ParticipantConnected|ParticipantDisconnected|Reconnected)/g) || []).length ===
  (stage.match(/room\.off\(RoomEvent\.(ParticipantConnected|ParticipantDisconnected|Reconnected)/g) || []).length);
check('boşalan odada yoklama hızlanıyor', stage.includes('hostGone ? HOST_GONE_POLL_MS : isHost ? HEARTBEAT_MS : VIEWER_HEARTBEAT_MS'));
check('boşalan odada hemen yoklama yapılıyor', stage.includes('if (hostGone) void beat();'));
check('tanıma payı tanımlı', stage.includes('const HOST_LEFT_GRACE_MS = 1_500;'));
check('izleyici beklediğini görüyor', stage.includes("t('live.hostAway')"));
check('yayıncı bu şeridi görmez', /if \(isHost\) return undefined;/.test(stage));

// --- 3) Yüzeyler "Yayın aç" doğru gösterir --------------------------------

check('şerit kendi yayın kartını listelemiyor', tray.includes("room.status === 'live' && !room.isHost"));
check('lobi kendi yayın kartını listelemiyor', lobby.includes('if (room.isHost) return false;'));
check('yayın açma ekranı açılışta taze yoklama istiyor', go.includes('useEnsureMyLiveLoaded();'));
check('"zaten yayındasın" yanıtı kartı anında düzeltiyor', go.includes('void loadMyLive({ force: true });'));
check('yeni yayın belleğe yazılıyor', goLive.includes('setMyLive(room);'));

// --- 4) Anında açılış: bekleme simgesi yok, hazırlık ekranı var ------------

const prep = read('src/features/lives/LivePrep.tsx');
const pk = read('src/features/lives/LivePkLayer.tsx');
const chat = read('src/features/lives/LiveChatOverlay.tsx');
const liveFiles = { stage, prep, pk, chat, go, lobby, goLive, store };

check('yayın yüzeylerinde yükleme simgesi kalmadı',
  Object.values(liveFiles).every((src) => !src.includes('<ActivityIndicator')));
check('react-native ActivityIndicator importu söküldü',
  !/import\s*\{[^}]*ActivityIndicator[^}]*\}\s*from\s*'react-native'/s.test(stage + prep + pk + chat + go + lobby));

// Basış anında anahtar yola çıkar; sahne ağ bekleyerek açılmaz.
check('yayına giriş düğmesi anahtarı önden ısındırıyor', goLive.includes('warmLiveToken(room.liveId);'));
check('kart dokunuşu anahtarı geçiş animasyonuyla birlikte yollar', (() => {
  const fn = goLive.slice(goLive.indexOf('export function openLive('));
  return fn.indexOf('warmLiveToken(') < fn.indexOf('router.push(');
})());

// Aynı oda için tek token isteği; ölü odaya gelen anahtar belleğe yazılmaz.
check('token isteği tek gidişe indirgendi', store.includes('const running = tokenRequests.get(liveId);'));
check('yoldaki istek paylaşıyor', store.includes('tokenRequests.set(liveId, request);'));
check('oda düşünce yoldaki anahtar geçersiz kılınıyor', store.includes('if (epoch === tokenEpoch) tokens.set(liveId, token);'));
check('düşüş sayacı oda kapanınca artıyor', (() => {
  const fn = store.slice(store.indexOf('export function dropLiveRoom('));
  return fn.includes('tokenEpoch += 1;') && fn.includes('tokenRequests.delete(liveId);');
})());
check('ısındırma önbellek varsa ağa düşmüyor', store.includes('if (!liveId || tokens.has(liveId)) return;'));

// Açılış ekranı: adım adım bilgilendirme, simge değil.
check('hazırlık ekranı adım merdiveni taşıyor', prep.includes("STEP_ORDER") && prep.includes("host: ['room', 'link', 'camera']"));
check('hazırlık ekranında adım metinleri çeviri anahtarından geliyor', prep.includes('live.prep.room') && prep.includes('live.prep.camera'));
check('hazırlık ekranı yükleme simgesi değil nabız çiziyor',
  prep.includes('PulseRing') && prep.includes('ProgressBar') && !prep.includes('ActivityIndicator'));
check('hazırlık ekranı hata durumunda düğme gösteriyor', prep.includes('notice?.actionLabel && notice.onAction'));
check('sahne açılırken hazırlık ekranı çiziliyor', stage.includes('<LivePrepScreen'));
check('yayın açma ekranı hazırlık ekranına geçiyor', go.includes('<LivePrepScreen'));
check('bağlanıyor kapısı hazırlık ekranına devredildi', !stage.includes("title={t('live.connecting')}"));

// Kamera/izin el sıkışması: yayın siyah açılmasın.
check('yayın açmadan izin bekleniyor', go.includes('const granted = await askPermission();'));
check('izin yoksa yayın açılmıyor', go.includes('if (!granted) {'));
check('izin reddedilirse ayarlara yönlendiriliyor', go.includes('Linking.openSettings()'));
check('hazırlık ekranı için izin düğmesi gerekiyor', go.includes('const needsPermission = CameraView !== null && permission !=='));
check('önizleme başlatma anından kalkıyor', go.includes('if (starting) {'));

// Kopa hata yayının bittiği anlamına gelmez: önce sunucuya sorulur.
check('koptuğunda sunucu durumu yoklanıyor', stage.includes('const failOver = useCallback(') && stage.includes('void heartbeatLive(liveId)'));
check('yeniden kurma denemesi sınırlı', stage.includes('if (recoveriesRef.current >= RECONNECT_MAX)'));
check('deneme sınırı tanımlı', stage.includes('const RECONNECT_MAX = 3;'));
check('cihaz hatası ayrı değerlendiriliyor', stage.includes('onMediaDeviceFailure={() => recover(\'media\')}'));
check('bağlantı kurulunca sayaç sıfırlanıyor', stage.includes('recoveriesRef.current = 0;'));
check('anahtar atılıp yeniden bağlanılıyor', (() => {
  const fn = stage.slice(stage.indexOf('const recover = useCallback('));
  return fn.includes('evictLiveTokens([liveId]);') && fn.includes('setAttempt((value) => value + 1);');
})());
check('sahne denemeye göre yeniden kuruluyor', stage.includes('key={`${liveId}:${attempt}`}'));
check('kullanıcı çıkmayı seçerse kopma doğrulanmıyor', stage.includes('if (endedRef.current || leavingRef.current || connectedRef.current) return;'));
check('sağlıklı akış yolda kalan yoklamayla bölünmüyor', stage.includes('if (connectedRef.current || leavingRef.current || endedRef.current) return;'));
check('ses yolu kurulmadan bağlantı denenmiyor', stage.includes('if (active) setAudioReady(true);'));
check('ses yolu bekçisi var', stage.includes('const AUDIO_SESSION_FALLBACK_MS = 1_500;'));
check('açılış kapısı ses ve kamerayı bekliyor', stage.includes('if (!token || !live || !audioReady || !cameraSettled) {'));
check('yayıncı kamera devri için pay bırakıyor', stage.includes('const HOST_CAMERA_SETTLE_MS = 350;'));
check('izleyici tek sefer odaya giriyor', stage.includes('}, [joined, liveId]);'));
check('yayın sahnesinde bağlantı öncesi kapı spinner değil', stage.includes('function StageGate({ title, body, actionLabel'));

// Bilgilendirici şeritler: görüntü gelirken ne olduğunu söyler.
check('yayıncı kamera beklediğini görüyor', stage.includes("t(linked ? 'calls.cameraOff' : 'live.prep.cameraWait')"));
check('izleyici görüntü beklediğini görüyor', stage.includes("t(linked ? 'live.hostCameraOff' : 'live.prep.videoWait')"));
check('yayıncı düşünce şerit nabızla çiziliyor', stage.includes('<PulseDot size={8} color="#FCA5A5" />'));
check('davet gönderimi nabızla anlatılıyor', pk.includes("t('live.pkSendWait')"));
check('sesli yazım meşgulse nabız görünüyor', chat.includes('<PulseDot size={11} color="#FFFFFF" />'));

// --- Metinler --------------------------------------------------------------

check('tr yayın şeridi metni', tr.includes("'live.hostAway'"));
check('en yayın şeridi metni', en.includes("'live.hostAway'"));
check('şerit metni boş değil', /'live\.hostAway': '.{5,}'/.test(tr) && /'live\.hostAway': '.{5,}'/.test(en));

// Hazırlık ekranının kullandığı her anahtar iki kaynak dilde de dolu olmalı.
const PREP_KEYS = [
  'live.prep.room',
  'live.prep.link',
  'live.prep.camera',
  'live.prep.watch',
  'live.prep.video',
  'live.prep.youTitle',
  'live.prep.youHint',
  'live.prep.joinTitle',
  'live.prep.joinHint',
  'live.prep.startTitle',
  'live.prep.startHint',
  'live.prep.cameraWait',
  'live.prep.videoWait',
  'live.prep.finding',
  'live.prep.mediaTitle',
  'live.prep.dropTitle',
  'live.prep.mediaRetrying',
  'live.prep.dropRetrying',
  'live.prep.mediaFailed',
  'live.prep.dropFailed',
  'live.hostCameraOff',
  'live.pkSendWait',
  'live.permissionDeniedTitle',
  'live.permissionDeniedBody',
];
const usedPrepKeys = PREP_KEYS.filter((key) => (prep + stage + pk + go).includes(`'${key}'`));
check('kullanılan hazırlık anahtarları eksiksiz', usedPrepKeys.length === PREP_KEYS.length);
PREP_KEYS.forEach((key) => {
  const esc = key.replace(/\./g, '\\.');
  check(`${key} tr karşılığı dolu`, new RegExp(`'${esc}': '[^']{4,}'`).test(tr));
  check(`${key} en karşılığı dolu`, new RegExp(`'${esc}': '[^']{4,}'`).test(en));
});

// --- 4) Aynı odada iki yüz: ortak yayın ------------------------------------

const coSurface = read('src/features/lives/LiveCoBroadcast.tsx');
const viewerModal = read('src/features/lives/LiveViewerModal.tsx');
const coHook = read('src/features/lives/useLiveCoHost.ts');
const coApi = read('src/features/lives/api.ts');
const giftSheet = read('src/features/gifts/GiftSheet.tsx');
const preview = read('src/features/lives/LivePreview.tsx');
const windows = read('src/features/lives/LiveTray.tsx');
const catalog = read('src/features/featureControls/catalog.ts');

// Kaynak doğru: davet iki-pencereli yayının tek gerçegidir, Realtime habercidir.
check('ortak yayın RPC kapıları api.ts içinde', /inviteLiveCoHost[\s\S]*respondLiveCoHost[\s\S]*endLiveCoHost/.test(coApi));
check('davet kutusu tablodan yoklanıyor', coHook.includes("table: 'live_cobroadcasts'"));
check('aday listesi odaya etiketleniyor', coHook.includes('candidateList?.liveId === liveId'));
check('yayıncı tarafı yalnızca yayıncı için çekiyor', coHook.includes('if (!liveId || !broadcaster) return;'));
check('davet sayacı sunucu TTLi ile sınırlı', coSurface.includes('const CO_INVITE_TTL_SECONDS = 45;'));
check('izleyici davet sayacı üstten kesiliyor', coHook.includes('Math.max(0, Math.min(MAX_TICK_SECONDS, target - tick))'));

// Sahne tek oda içinde iki yüzü basar; kenarlık şeffaftır.
check('iki yüz tek sahneye basılıyor', stage.includes('<LiveCoSplit'));
check('yüzler tek noktadan kuruluyor', coSurface.includes('export function buildCoPanels('));
check('pencere kenarlığı saydam', coSurface.includes("borderColor: 'rgba(255,255,255,0.34)'"));
check('katman dokunuşu yutmuyor', coSurface.includes('pointerEvents="box-none"'));
check('sahne ortak yayını kapalıysa hiç kurmuyor', stage.includes("const coOn = useFeature('live.cobroadcast');"));

// Konuk ekrana çıkabilmek için yayınlayan anahtarı yeniden alır.
check('yayıncı rolü anahtardan okunuyor', stage.includes('liveTokenPublishes(token?.role)'));
check('oda yalnızca yayınlayan rolde mikrofona kalkıyor', stage.includes('audio={canPublish}'));
check('konuk kabul edince anahtar yenileniyor', stage.includes('onNeedPublisherToken()'));
check('anahtar yenileme denemesi sınırlı', stage.includes('if (publisherMintsRef.current >= 2) return;'));
check('izleyici aktif kaydı beklemez, tohumla açılıyor', stage.includes('setCoSeed(roomResult.value?.co ?? null)'));
check('kalp atışı açık kaydı taşıyor', stage.includes('syncCo(out.co)'));

// Ödül bölüşümü: hedef ya iki yüz ya tek seçilen yüz.
check('hediye hedefi konuk yüzü de sayıyor', stage.includes('.filter((item) => item.userId !== meId)'));
check('hediye kartına hedef listesi veriliyor', stage.includes('targets={giftTargets}'));
check('hedef seçilmezse bölüşüme düşüyor', giftSheet.includes('target?.userId ?? null'));
check('ödül tek hedefle gönderiliyor', stage.includes('sendGift(giftId, quantity, targetUserId ?? null)'));
check('bölüşüm payları api sözleşmesinde', coApi.includes('coinsHost') && coApi.includes('coinsGuest'));

// İzleyici listesi tek kapıdır: eski "Odadakiler" seçicisi kalktı, ortak yayın
// daveti aynı listeden verilir; satıra dokunmak profili açar, yayını bitirmez.
check('ayrı odadakiler düğmesi kalktı', !stage.includes('setCoPickerOpen') && !stage.includes("'person-add-outline'"));
check('odadakiler seçici katmanı kalktı', !coSurface.includes('pickerOpen') && !coSurface.includes('live.coPick'));
check('izleyici düğmesi ikon olarak sağ üstte', stage.includes('styles.viewerButton') && stage.includes('name="people-outline"') && stage.includes('onPress={openViewerList}'));
check('izleyici listesi satırı profile gidiyor', viewerModal.includes("pathname: '/u/[username]'") && viewerModal.includes('openProfile(viewer)'));
check('profil ziyareti yayını bitirmiyor', viewerModal.includes('onClose();') && !/endLive|leaveLive|onExit\(|router\.back\(/.test(viewerModal));
check('ortak yayın daveti izleyici listesinden veriliyor', stage.includes('coInvite={') && viewerModal.includes("t('live.coInviteSend')") && viewerModal.includes('candidateIds') && viewerModal.includes('coInvite?.onInvite'));
check('liste satırı avatar ve ad gösteriyor', viewerModal.includes('{viewer.displayName || t(\'common.user\')}') && viewerModal.includes('@{viewer.username}'));

// Kullanılan her ortak yayın anahtarı iki kaynak dilde dolu olmalı.
const CO_KEYS = [
  ...new Set(
    ((coSurface + stage + coHook + giftSheet + viewerModal).match(/'(live\.co[A-Za-z]*|live\.error\.co[A-Za-z]*|gifts\.sheet\.target[A-Za-z]*)'/g) ||
      []).map((key) => key.slice(1, -1))
  ),
].filter((key) => !catalog.includes(`key: '${key}'`)).sort();
check('ortak yayın anahtarları yüzeylerde kullanılıyor', CO_KEYS.length >= 20);
CO_KEYS.forEach((key) => {
  const esc = key.replace(/\./g, '\\.');
  check(`${key} tr karşılığı dolu`, new RegExp(`'${esc}': '[^']{3,}'`).test(tr));
  check(`${key} en karşılığı dolu`, new RegExp(`'${esc}': '[^']{3,}'`).test(en));
});

// --- 5) Şerit önizlemesi: tek kart, sessiz, izleyici sayılmadan --------------

check('yayın pencereleri ızgaraya düşüyor', windows.includes("layout: 'window'") && windows.includes('slot: 0'));
check('pencereler etkileşime göre sıralanıyor', windows.includes('function byLiveEngagement('));
check('önizleme tek kartta oynuyor', windows.includes('previewOn && index === 0'));
check('önizleme özellik düğmesine bağlı', windows.includes("useFeature('live.preview')"));
check('pencere ikinci yüzü de gösteriyor', windows.includes('room.onCamera > 1 ? room.cohost : null'));
check('pencere dokununca yayına giriyor', windows.includes('openLive(room)'));
check('odağın düşmesi akışı söndürüyor', windows.includes('useFocusEffect') && windows.includes('setActive(false)'));

// Yük bütçesi: ses inmez, en düşük katman istenir, kart görünür değilse bağlanmaz.
check('önizleme ses yayınlamıyor', preview.includes('audio={false}') && preview.includes('video={false}'));
check('ses aboneliği düşürülüyor', preview.includes('publication.setSubscribed(false)'));
check('en düşük görüntü katmanı isteniyor', preview.includes('VideoQuality.LOW'));
check('önizleme izleyici sayılmıyor', !preview.includes('joinLive(') && !preview.includes('heartbeatLive('));
check('aynı anda tek akış taşınıyor', preview.includes('let previewOwner: symbol | null = null;'));
check('kart sabitlenmeden bağlantı kurulmuyor', preview.includes('const ARM_DELAY_MS = 420;'));
check('ekran dışına kayan kart söndürüyor', preview.includes('measureInWindow') && preview.includes('OFF_SCREEN_MISSES'));
check('arka plana düşince akış kesiliyor', preview.includes("AppState.addEventListener('change'"));
check('bağlanmazsa kart pes ediyor', preview.includes('gaveUpRef.current = true;'));
check('deneme için taze anahtar alınıyor', preview.includes('evictLiveTokens([liveId]);'));
check('anahtar önbellekten geliyor', preview.includes('resolveLiveToken(liveId)'));
check('yüzler kimlikten aranıyor', preview.includes('refs.find((ref) => ref.participant.identity === identity)'));
check('görüntü yoksa kapak kalıyor', preview.includes('if (!faces.length) return null;'));

// Özellik kataloğu hem ortak yayını hem önizlemeyi tanır.
check('katolog ortak yayını biliyor', catalog.includes("key: 'live.cobroadcast'"));
check('katolog önizlemeyi biliyor', catalog.includes("key: 'live.preview'"));

if (failures.length) {
  console.error(`FAIL — ${failures.length} denetleme takıldı, ${passed} geçti`);
  failures.forEach((name) => console.error(` - ${name}`));
  process.exit(1);
}
console.log(`OK — ${passed} canlı yayın denetimi geçti`);
