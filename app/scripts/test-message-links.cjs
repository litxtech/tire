/* eslint-disable */
// Contract test for clickable in-app chat links.
//
// Typecheck cannot see the two things this feature actually depends on:
//   1. the address detector must not turn ordinary Turkish sentences, file
//      names or version numbers into links, and must survive the punctuation
//      people paste around a URL;
//   2. a tapped link must never reach the system browser by accident, which is
//      enforced by keeping every open path inside openMessageLink.ts.
// Run with: node scripts/test-message-links.cjs

const fs = require('fs');
const path = require('path');
const ts = require('typescript');

require.extensions['.ts'] = function register(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(output, filename);
};

const links = require('../src/features/messages/links.ts');
const legal = require('../src/features/legal/appLinkRoutes.ts');

let passed = 0;
const failures = [];

function check(name, condition) {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(name);
}

function equal(name, expected, actual) {
  check(`${name} (beklenen ${JSON.stringify(expected)}, gelen ${JSON.stringify(actual)})`,
    expected === actual);
}

const { splitMessageSegments, firstWebLink, messageLinks, toMessageLink } = links;

function linkOf(body) {
  return messageLinks(body);
}

// --- doğru pozitifler ------------------------------------------------------

const plain = toMessageLink('https://sigochat.com/invite/ABC123');
check('şemalı adres tanındı', plain && plain.kind === 'web');
equal('host www’suz', 'sigochat.com', plain && plain.host);
equal('href aynen korundu', 'https://sigochat.com/invite/ABC123', plain && plain.href);

const bare = toMessageLink('ntv.com.tr/haber/son-dakika');
check('çıplak alan adı tanındı', bare && bare.kind === 'web');
equal('çıplak adrese https eklendi', 'https://ntv.com.tr/haber/son-dakika', bare && bare.href);

const www = toMessageLink('www.milliyet.com.tr');
check('www önekli adres tanındı', www && www.kind === 'web');
equal('www hosttan düşüldü', 'milliyet.com.tr', www && www.host);

const port = toMessageLink('https://example.com:8443/yol');
check('portlu adres korundu', port && port.href.includes(':8443'));

const query = toMessageLink('https://example.com/a?b=1&c=2');
equal('sorgu ayrımı korundu', 'https://example.com/a?b=1&c=2', query && query.href);

const upper = toMessageLink('HTTPS://EXAMPLE.COM/X');
check('büyük harfli şema kabul edildi', upper && upper.href === 'https://example.com/X');

const mail = toMessageLink('destek@sigochat.com');
equal('e-posta türü', 'email', mail && mail.kind);
equal('e-posta mailto oldu', 'mailto:destek@sigochat.com', mail && mail.href);

const mailtoRaw = toMessageLink('mailto:destek@sigochat.com');
equal('mailto şeması korunur', 'mailto:destek@sigochat.com', mailtoRaw && mailtoRaw.href);
equal('mailto türü e-posta', 'email', mailtoRaw && mailtoRaw.kind);

// --- yanlış pozitifler -----------------------------------------------------

check('sürüm numarası bağlantı değil', toMessageLink('v1.2') === null);
check('ondalık sayı bağlantı değil', toMessageLink('3.14') === null);
check('dosya adı bağlantı değil', toMessageLink('resim.jpg') === null);
check('bilinmeyen TLD bağlantı değil', toMessageLink('merhaba.dunya') === null);
check('şemasız tek etiket bağlantı değil', toMessageLink('localhost:8081') === null);
check('boş metin bağlantı değil', toMessageLink('   ') === null);
check('yerel adres tıklanmaz', toMessageLink('http://127.0.0.1/x') === null);
check('özel ağ adresi tıklanmaz', toMessageLink('http://192.168.1.10/') === null);
check('kullanıcı adı parolalı adres reddedildi', toMessageLink('https://a:b@example.com/') === null);
check('2048 üzeri adres reddedildi', toMessageLink(`https://example.com/${'x'.repeat(2100)}`) === null);

check('kelimeye yapışık adres parçalanmaz',
  messageLinks('ad_software.com yazdım').length === 0);
check('“site.com.tr” gibi çift uzantı tek parça',
  (firstWebLink('site.com.tr') || {}).host === 'site.com.tr');

// --- çıplak alan adı metin içinde de yakalanır -----------------------------

equal('tek etiketli çıplak alan ad', 'https://google.com/', (firstWebLink('google.com ara') || {}).href);
equal('iki etiketli çıplak alan ad', 'https://openai.com/chat',
  (firstWebLink('şuraya bak: openai.com/chat') || {}).href);
check('“dosya.txt gönderdim” bağlantı olmadı', messageLinks('dosya.txt gönderdim').length === 0);
check('“sürüm v2.1 çıktı” bağlantı olmadı', messageLinks('sürüm v2.1 çıktı').length === 0);
check('“tamam.anlıyorum” uydurma eşleşme vermedi', messageLinks('tamam.anlıyorum').length === 0);
check('“Not: 10.05.2026” tarih bağlantı olmadı', messageLinks('Not: 10.05.2026').length === 0);
check('“mail: ad@site.com” yalnızca e-posta', (() => {
  const list = messageLinks('mail: ad@site.com');
  return list.length === 1 && list[0].kind === 'email';
})());

// --- metin içindeki konum ve kabuk temizliği -------------------------------

const mixed = splitMessageSegments('bak şuraya https://example.com/x bakar mısın');
equal('parça sayısı', 3, mixed.length);
equal('ön metin', 'bak şuraya ', mixed[0] && mixed[0].text);
check('ortadaki parça bağlantı', Boolean(mixed[1] && mixed[1].link));
equal('bağlantı metni aynen çizilir', 'https://example.com/x', mixed[1] && mixed[1].text);
equal('arka metin', ' bakar mısın', mixed[2] && mixed[2].text);

const dotted = splitMessageSegments('adresim example.com/site.');
equal('cümlenin sonundaki nokta adrese dahil değil',
  'https://example.com/site', dotted[1] && dotted[1].link.href);

const parens = splitMessageSegments('(https://example.com/site)');
check('kapanan parantez href’den atıldı', parens.find((s) => s.link)
  && parens.find((s) => s.link).link.href === 'https://example.com/site');

const comma = splitMessageSegments('link: example.com/a, diğer: b.com/c');
check('virgülden sonra temiz href', comma.length >= 3
  && messageLinks('link: example.com/a, diğer: b.com/c').every((l) => !l.href.endsWith(',')));

const amp = toMessageLink('https://example.com/a?b=1&amp;c=2');
equal('html kaçışı çözüldü', 'https://example.com/a?b=1&c=2', amp && amp.href);

const twoMails = splitMessageSegments('iletişim: a@b.com ya da destek@sigochat.com');
equal('iki e-posta iki bağlantı parçası', 2, twoMails.filter((s) => s.link).length);
check('e-posta alan adı ayrıca web bağlantısı olmadı',
  !messageLinks('iletişim: a@b.com ya da destek@sigochat.com').some((l) => l.kind === 'web'));

const emoji = splitMessageSegments('🔥 sigochat.com 🔥');
check('emoji etrafında bağlantı bulundu', Boolean(emoji.find((s) => s.link)));

const multi = messageLinks(Array.from({ length: 30 }, (_, i) => `https://example.com/${i}`).join(' '));
check('çok bağlantı sınırlı sayıya indirildi', multi.length <= 24 && multi.length > 20);

const sameHref = messageLinks('example.com/a ve example.com/a');
equal('aynı adres iki kez listelenir (menüde tek gösterilir)', 2, sameHref.length);

// --- önizleme kartı yalnızca ilk web bağlantısını kullanır -----------------

const first = firstWebLink('mailto:destek@sigochat.com sonra https://example.com/1 ve https://example.com/2');
check('ilk web bağlantısı mailto’yu atlar', first && first.href === 'https://example.com/1');
check('bağlantısız mesajda kart olmaz', firstWebLink('merhaba, nasılın?') === null);
check('boş mesaj parçalanmaz', splitMessageSegments('').length === 0);
check('null mesaj parçalanmaz', splitMessageSegments(null).length === 0);

// --- Sigo’nun kendi adresleri uygulama rotasına döner ----------------------

equal('yasal gizlilik rotası', '/legal/privacy', legal.sigoLegalAppRoute('/privacy'));
equal('sigo öneki düşülür', '/legal/terms', legal.sigoLegalAppRoute('/sigo/terms'));
equal('para iadesi takma adı', '/legal/refund-policy', legal.sigoLegalAppRoute('/refunds'));
equal('hesap silme ayarlara gider', '/settings/delete-account',
  legal.sigoLegalAppRoute('/sigo/delete-account'));
check('çok parçalı pazarlama yolu uygulama rotası değil',
  legal.sigoLegalAppRoute('/en/agency/istanbul') === null);
check('yerel dil sayfası rotası değil', legal.sigoLegalAppRoute('/tr/refunds') === null);
check('üst dizin kaçışı reddedildi', legal.sigoLegalAppRoute('/../etc/passwd') === null);
equal('doğrudan yasal yol da eşlenir', '/legal/privacy', legal.sigoLegalAppRoute('/legal/privacy'));
equal('kök yasal ekran', '/legal', legal.sigoLegalAppRoute('/legal'));

const routeCount = Object.keys(legal.SIGO_LEGAL_ROUTES).length;
check('yasal rota tablosu dolu', routeCount >= 15);
Object.values(legal.SIGO_LEGAL_ROUTES).forEach((route) => {
  check(`rota kökten başlar: ${route}`, route.startsWith('/'));
});

// --- bağlantı açma yolları tek dosyada kalır -------------------------------

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const openSource = read('src/features/messages/openMessageLink.ts');
check('balon dokunuşı yerleşik web sayfasını çağırır', openSource.includes('openCampaignWebSheet('));
check('e-posta dışında Linking çağrısı yok',
  (openSource.match(/Linking\.openURL/g) || []).length === 2);
check("bilinçli 'tarayıcıda aç' eylemi ayrı fonksiyonda",
  openSource.includes('export function openMessageLinkExternally'));
check('yalnızca http/https şemaları kabul edilir',
  openSource.includes("url.protocol !== 'https:'") && openSource.includes("url.protocol !== 'http:'"));

['src/features/messages/components/LinkedText.tsx',
  'src/features/messages/components/LinkPreviewCard.tsx',
  'src/features/calls/CallChatOverlay.tsx',
  'src/features/messages/components/MessageBubble.tsx'].forEach((rel) => {
  const source = read(rel);
  check(`çizim katmanı harici tarayıcı açmıyor: ${path.basename(rel)}`,
    !source.includes('Linking.openURL') && !source.includes('openMessageLinkExternally'));
});

// --- paylaşılmış hikâye bağlantısı oynatıcıya düşer ------------------------

const share = require('../src/features/stories/shareLink.ts');

equal('hikâye adresi çözüldü', '0f0f0f0f-1111-2222-3333-444444444444',
  share.storyIdFromShareUrl('https://sigochat.com/sigo/story/0f0f0f0f-1111-2222-3333-444444444444'));
equal('www öneki affedilir', 'abc123',
  share.storyIdFromShareUrl('https://www.sigochat.com/sigo/story/abc123'));
equal('tıklama izi kimliği bozmaz', 'abc123',
  share.storyIdFromShareUrl('https://sigochat.com/sigo/story/abc123?cid=11111111-2222-3333-4444-555555555555'));
equal('üretim adresi çözümden geri döner', 'https://sigochat.com/sigo/story/abc123',
  share.storyShareUrl('abc123'));
equal('boş kimlik kabul edilmez', null, share.storyIdFromShareUrl('https://sigochat.com/sigo/story/'));
equal('hikâye dışı yol hikâye sayılmaz', null,
  share.storyIdFromShareUrl('https://sigochat.com/sigo/privacy'));
equal('başka sitedeki /story/ yolu sayılmaz', null,
  share.storyIdFromShareUrl('https://example.com/x/story/abc123'));
equal('üst dizin oyunu reddedilir', null,
  share.storyIdFromShareUrl('https://sigochat.com/sigo/story/../admin'));
equal('şemasız adres reddedilir', null,
  share.storyIdFromShareUrl('ftp://sigochat.com/sigo/story/abc123'));

const routesSource = read('src/features/stories/routes.ts');
check('hikâye bağlantısı yerleşik sayfadan önce oynatıcıya bakıyor',
  openSource.includes('storyIdFromShareUrl(') && openSource.includes('openStory(') &&
  openSource.indexOf('openStory(') < openSource.indexOf('openCampaignWebSheet(link.href'));
check('izleyici üst üste binmez: açıksa içeriği değiştirilir',
  routesSource.includes('viewerOnTop') && routesSource.includes('router.replace(') &&
  routesSource.includes('router.push('));
check('izleyici üstte olduğunu kendi rotası bildirir',
  read('src/app/story/[id].tsx').includes('markStoryViewerOnTop(true)'));

// --- hikâye silinince izleyicide sıra --------------------------------------

// Silinen hikâyenin izleyicideki davranışı tip denetiminin göremediği iki
// şeye dayanıyor: parça sırasının yeniden hesabı ve hikâyenin bellekten
// tamamen düşmesi. Kuyruk saf bir modül olduğu için sıra hesabı burada gerçek
// işlevle denenir, geri kalanı kaynak bağlamıyla doğrulanır.

const queue = require('../src/features/stories/queue.ts');

function storyOf(id, kinds) {
  return {
    id,
    userId: 'author-1',
    media: kinds.map((kind, position) => ({
      id: `${id}-${position}`,
      kind,
      url: `https://cdn.example/${id}-${position}`,
      thumbUrl: `https://cdn.example/${id}-${position}.jpg`,
      width: null,
      height: null,
      durationMs: kind === 'video' ? 2000 : null,
      position,
      overlays: [],
    })),
  };
}

const three = queue.buildAuthorQueue(
  [storyOf('A', ['photo']), storyOf('B', ['photo']), storyOf('C', ['photo'])],
  6000
);
equal('ilk hikâye silinince akış sonraki hikâyede durur', 0, queue.indexAfterStoryRemoval(three, 'A'));
equal('orta hikâye silinince akış sonraki hikâyede durur', 1, queue.indexAfterStoryRemoval(three, 'B'));
equal('son hikâye silinince bir öncekinin son parçasına kayar', 1, queue.indexAfterStoryRemoval(three, 'C'));
equal('kuyrukta olmayan hikâye sıra vermez', null, queue.indexAfterStoryRemoval(three, 'Y'));

const twoParts = queue.buildAuthorQueue(
  [storyOf('A', ['photo', 'video']), storyOf('B', ['photo'])],
  6000
);
const spanA = queue.storyShardSpan(twoParts, 'A');
check('aralık hikâyenin bütün parçalarını sayar', spanA && spanA.start === 0 && spanA.end === 2);
equal('çok parçalı hikâye silinince sonraki hikâyenin ilk parçasına düşer', 0,
  queue.indexAfterStoryRemoval(twoParts, 'A'));

const lastWide = queue.buildAuthorQueue(
  [storyOf('A', ['photo']), storyOf('B', ['photo', 'photo'])],
  6000
);
equal('son hikâyenin bütün parçaları silinince geriye tek adım düşer', 0,
  queue.indexAfterStoryRemoval(lastWide, 'B'));

const solo = queue.buildAuthorQueue([storyOf('A', ['photo'])], 6000);
equal('yazarın tek hikâyesi silinince sıra yok: izleyici kapanır', null,
  queue.indexAfterStoryRemoval(solo, 'A'));

const storeSource = read('src/features/stories/store.ts');
check('silinen hikâye bellekten tamamen çıkarılıyor',
  storeSource.includes('export function removeStoryLocal'));
check('uçuştaki liste yanıtı silinen hikâyeyi geri koyamıyor',
  storeSource.includes('deletedStories.has(story.id)'));
check('silinmiş hikâyenin bağlantısı oynatıcıda açılmıyor',
  storeSource.includes('if (deletedStories.has(storyId)) return null;'));

const sheetSource = read('src/features/stories/components/StoryShareSheet.tsx');
check('silme hikâyeyi listede "deleted" olarak bırakmıyor',
  !sheetSource.includes("status: 'deleted'"));
check('kendi hikâyesinin menüsünde seans ayır (kapora) düzenleyicisi yok',
  !sheetSource.includes('StoryReservationPanel') &&
  !sheetSource.includes('setStoryReservation') &&
  !sheetSource.includes("page === 'reservation'"));

const viewerSource = read('src/features/stories/components/StoryPlayerView.tsx');
check('izleyici silmeyi kuyruktan hesapladığı sırayla karşılıyor',
  viewerSource.includes('indexAfterStoryRemoval(queue, deletedId)') &&
  viewerSource.includes('removeStoryLocal(deletedId)') &&
  viewerSource.includes('onDeleted={handleStoryDeleted}'));
check('kuyruk boşalırken boş ekran kartı kapanışta parlamıyor',
  viewerSource.includes("authorState.status !== 'loading' && !dismissing"));
check('kendi hikâyesinde seans çekmecesi hiç açılmıyor',
  viewerSource.includes('bookingStoryId !== null && !isOwner && story') &&
  viewerSource.includes('story?.userId === userId'));

// --- önizleme isteği Worker üzerinden ------------------------------

const previewSource = read('src/features/messages/linkPreviews.ts');
check('metadata Worker ucundan alınır', previewSource.includes('/link/preview?u='));
check('istek transport katmanından geçiyor', previewSource.includes('mediaApiFetch'));
check('önizleme uzaktan kapatılabilir', previewSource.includes("isFeatureEnabledSync('chat.link_preview')"));
check('hatalı yanıt sessizce yutuluyor', /catch\s*\{/.test(previewSource));

const catalogSource = read('src/features/featureControls/catalog.ts');
check('katalogda chat.link_preview anahtarı var', catalogSource.includes("'chat.link_preview'"));
const adminCatalog = read(path.join('..', 'admin/src/lib/featureCatalog.ts'));
check('admin kataloğu aynı anahtarı içeriyor', adminCatalog.includes("'chat.link_preview'"));

// --- düzenleyici: sağ ray, yayınlama, sürükleme, video ---------------------

const composerSource = read('src/features/stories/components/StoryComposer.tsx');
check('araçlar sağ rayda dikey', composerSource.includes('toolRail: {'));
check('yayınla düğmesi artık kenara sıkılmıyor',
  composerSource.includes("alignSelf: 'stretch'") && !composerSource.includes("marginLeft: 'auto'"));
check('rayda bağlantı düğmesi var', composerSource.includes('icon="link-outline"'));
check('rayda video düğmesi var', composerSource.includes('icon="videocam-outline"'));
check('araç satırı tamamen kaldırıldı', !composerSource.includes('styles.toolbar'));

const pickSource = read('src/features/stories/pick.ts');
check('kamera videosu tek türe indirgeniyor', pickSource.includes("return ['videos'];"));
check('video süresi sistem kamerasına gömülü',
  pickSource.includes('maxDuration: Math.max(1, settings.maxVideoSeconds)'));

const stageSource = read('src/features/stories/components/StoryCameraStage.tsx');
check('kamera sahnesi video moduyla açılabiliyor', stageSource.includes("initialMode ?? "));
check('uyarı kartında da sistem videosu yolu var',
  stageSource.includes("onFallbackPick('camera', 'video')") ||
  // Deklanşör modun türünü taşıyor: video modunda sistem kamerası video ister.
  stageSource.includes("onFallbackPick('camera', mode === 'video' ? 'video' : 'photo')"));

const layerSource = read('src/features/stories/components/StoryOverlayLayer.tsx');
check('sürükleme mutlak koordinat okumuyor',
  !layerSource.includes('nativeEvent.locationX') && !layerSource.includes('nativeEvent.locationY'));
check('pan elçisi her katmanın kendi düğümünde',
  layerSource.includes('responders.get(key)?.panHandlers'));
check('bırakış kutu içinde kırpılıyor', layerSource.includes('const clampUnit ='));

const playerSource = read('src/features/stories/components/StoryPlayerView.tsx');
check('ray yazarın tüm kuyruğunu sayıyor',
  playerSource.includes('count={Math.max(1, shards.length)}')
  && playerSource.includes('index={current.shardIndex}'));
check('ray artık tek hikâyenin parça sayısını almıyor',
  !playerSource.includes('count={Math.max(1, story?.media.length ?? 1)}'));

// --- i18n anahtarları ------------------------------------------------------

const tr = read('src/i18n/tr.ts');
const en = read('src/i18n/en.ts');
['messages.openLink', 'messages.copyLink', 'messages.openInBrowser', 'messages.linkPreview']
  .forEach((key) => {
    check(`tr anahtarı: ${key}`, tr.includes(`'${key}'`));
    check(`en anahtarı: ${key}`, en.includes(`'${key}'`));
  });

// --- Hikâye halkası: izlenen söner, yeninin kenarı parlar -------------------

const ringSource = read('src/features/stories/components/StoryRing.tsx');
const traySource = read('src/features/stories/components/StoryTray.tsx');

check('halka izlenme durumunu çerçeve türünden okuyor', ringSource.includes("const seen = variant === 'plain';"));
check('izlenen hikâye soluk çiziliyor', ringSource.includes('...(seen ? { opacity: SEEN_OPACITY } : GLOW)'));
check('solukluk ölçüsü tanımlı', /const SEEN_OPACITY = 0\.[0-6]\d?;/.test(ringSource));
check('izlenmeyenin kenarı doygun degradeli', ringSource.includes("const GRADIENT = ['#FF6FB5', '#C24BF0', '#5B8CFF'] as const;"));
check('yeninin kenarı dışa parlıyor', ringSource.includes('shadowColor: \'#C24BF0\'') && ringSource.includes('elevation: 3'));
check('izlenmeyende çerçeve daha kalın', ringSource.includes('const border = seen ? 1.5 : Math.max(3, Math.round(size * 0.065));'));
check('şerit kutusu parlamayı kırpmıyor', (traySource.match(/overflow: 'visible'/g) || []).length >= 2);
check('artı rozeti sönük halkadan bağımsız kalıyor', (() => {
  // Rozet, halkanın ({ring}) kardeşi olarak ve sonra çizilmeli: degrade
  // halkanın içine girerse Android'de kayboluyor. Köşe öğesi ara değişkene
  // ({corner}) taşındığında da sıra aynı kalmalı.
  const body = ringSource.slice(ringSource.lastIndexOf('return (\n    <View style={{ width: size'));
  const ring = body.indexOf('{ring}');
  const badge = Math.min(
    ...['{corner}', '<CornerBadge', '<AddBadge'].map((needle) => {
      const at = body.indexOf(needle);
      return at === -1 ? Infinity : at;
    })
  );
  return ring !== -1 && badge !== Infinity && ring < badge;
})());

if (failures.length) {
  console.error(`FAIL — ${failures.length} denetleme takıldı, ${passed} geçti`);
  failures.forEach((name) => console.error(` - ${name}`));
  process.exit(1);
}
console.log(`OK — ${passed} sohbet bağlantısı denetimi geçti`);
