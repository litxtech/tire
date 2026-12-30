// E-postalardaki "uygulamayı aç" bağlantıları buraya gelir (sigochat.com/open/?to=calls).
// Android'de intent:// ile uygulama açılır, yüklü değilse Google Play'e düşer.
// iOS'ta sigo:// şeması denenir; yüklü değilse sayfadaki App Store rozeti kalır.
// Yalnızca beyaz listedeki uygulama rotaları açılır (açık yönlendirme yok).
(function () {
  var ROUTES = {
    home: '',
    calls: 'calls',
    notifications: 'notifications',
  };
  var PKG = 'com.sigo.litxtech';
  var PLAY_URL = 'https://play.google.com/store/apps/details?id=' + PKG +
    '?referrer=' + encodeURIComponent('utm_source=web&utm_medium=redirect');

  var params = new URLSearchParams(window.location.search);
  var key = params.get('to') || 'home';
  var path = Object.prototype.hasOwnProperty.call(ROUTES, key) ? ROUTES[key] : '';

  var ua = navigator.userAgent || '';
  var isAndroid = /Android/i.test(ua);
  var isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  var schemeUrl = 'sigo://' + path;
  var intentUrl =
    'intent://' + path +
    '#Intent;scheme=sigo;package=' + PKG +
    ';S.browser_fallback_url=' + encodeURIComponent(PLAY_URL) +
    ';end';
  var openUrl = isAndroid ? intentUrl : schemeUrl;

  var btn = document.getElementById('open-btn');
  if (btn) btn.setAttribute('href', openUrl);

  if (!isAndroid && !isIOS) {
    var title = document.getElementById('title');
    var text = document.getElementById('text');
    var hint = document.getElementById('desktop-hint');
    if (title) title.textContent = 'Continue in the Sigo app';
    if (text) text.hidden = true;
    if (btn) btn.hidden = true;
    if (hint) hint.hidden = false;
    return;
  }

  if (isAndroid) {
    var appStore = document.getElementById('appstore-link');
    if (appStore) appStore.hidden = true;
  } else {
    var play = document.getElementById('play-link');
    if (play) play.hidden = true;
  }

  window.setTimeout(function () {
    window.location.href = openUrl;
  }, 150);
})();
