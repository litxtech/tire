(function () {
  "use strict";

  var STORAGE_KEY = "sigo_vid";
  var VISIT_KEY = "sigo_visit";
  var ENDPOINT = "/activity/web";
  var PING_MS = 60000;
  var VISIT_IDLE_RESET_MS = 30 * 60 * 1000;
  var COOKIE_MAX_AGE = 31536000;
  var memoryVisit = null;
  var ATTRIBUTION_KEYS = {
    ref: 1, src: 1, source: 1, via: 1, from: 1, campaign: 1, content: 1, link: 1,
    channel: 1, post: 1, tg: 1, entry: 1, placement: 1, creative: 1
  };

  // ---- İlk temas (attribution) kaydı -------------------------------------
  // Kayıt formu (SPA) bu anahtarı okuyup Supabase signUp metadata'sına yazar;
  // sosyal girişte ise kayıt sonrası record_user_acquisition RPC'si kullanılır.
  // Anahtar ve alan adları client/src/lib/attribution.ts ile birebir aynı olmalı.
  var ACQ_KEY = "sigo_attr_v1";
  var ACQ_COOKIE = "sigo_attr";
  var ACQ_TTL_MS = 90 * 24 * 60 * 60 * 1000;
  var ACQ_MAP = {
    utm_source: ["utm_source", "src", "source", "via", "channel", "from"],
    utm_medium: ["utm_medium", "medium", "entry"],
    utm_campaign: ["utm_campaign", "campaign", "post"],
    utm_content: ["utm_content", "content", "link", "creative", "placement"],
    utm_term: ["utm_term", "term"],
    agency_code: ["agency_code", "agency", "ag"],
    invite_code: ["invite_code", "invite", "refcode", "ref", "tg"]
  };

  function clean(value, max) {
    var text = String(value == null ? "" : value).trim();
    if (!text) return "";
    return text.slice(0, max);
  }

  function readAcquisition() {
    var raw = "";
    try { raw = window.localStorage.getItem(ACQ_KEY) || ""; } catch (e) { raw = readCookie(ACQ_KEY) || ""; }
    if (!raw) raw = readCookie(ACQ_COOKIE) || "";
    if (!raw) return {};
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return {};
      if (parsed.expires_at && Date.now() > Number(parsed.expires_at)) return {};
      return parsed;
    } catch (e) {
      return {};
    }
  }

  function writeAcquisition(snapshot) {
    var value = JSON.stringify(snapshot);
    try { window.localStorage.setItem(ACQ_KEY, value); } catch (e) {}
    try { window.sessionStorage.setItem(ACQ_KEY, value); } catch (e) {}
    writeCookie(ACQ_COOKIE, value);
  }

  function captureAcquisition() {
    var stored = readAcquisition();
    var params;
    try {
      params = new URLSearchParams(window.location.search || "");
    } catch (e) {
      params = null;
    }
    var changed = false;
    var snapshot = {
      landing_path: stored.landing_path || "",
      referrer: stored.referrer || "",
      utm_source: stored.utm_source || "",
      utm_medium: stored.utm_medium || "",
      utm_campaign: stored.utm_campaign || "",
      utm_content: stored.utm_content || "",
      utm_term: stored.utm_term || "",
      agency_code: stored.agency_code || "",
      invite_code: stored.invite_code || "",
      platform: "web",
      first_seen_at: stored.first_seen_at || Date.now(),
      expires_at: stored.expires_at || Date.now() + ACQ_TTL_MS
    };
    if (!snapshot.landing_path) {
      snapshot.landing_path = clean(window.location.pathname + window.location.search, 200);
      changed = true;
    }
    if (!snapshot.referrer) {
      var fromQuery = params ? clean(params.get("referrer") || params.get("ref_url"), 500) : "";
      var docRef = clean(document.referrer, 500);
      // Kendi sitemizden gelen referrer yapışkan sayılmaz.
      var self = /\/\/(sigochat\.com|litxtech\.com)(\/|$|:)/i.test(docRef);
      var value = fromQuery || (self ? "" : docRef);
      if (value) {
        snapshot.referrer = value;
        changed = true;
      }
    }
    if (params) {
      for (var field in ACQ_MAP) {
        if (!Object.prototype.hasOwnProperty.call(ACQ_MAP, field)) continue;
        if (snapshot[field]) continue;
        var aliases = ACQ_MAP[field];
        for (var i = 0; i < aliases.length; i += 1) {
          var raw = params.get(aliases[i]);
          var value2 = clean(raw, field === "referrer" ? 500 : 120);
          if (value2) {
            snapshot[field] = field.indexOf("code") > -1 ? value2.toUpperCase().slice(0, 24) : value2;
            changed = true;
            break;
          }
        }
      }
    }
    if (changed) writeAcquisition(snapshot);
    try {
      window.SIGO_ACQUISITION = snapshot;
    } catch (e) {}
    return snapshot;
  }

  function validId(value) {
    return typeof value === "string" && /^[a-zA-Z0-9_-]{6,80}$/.test(value);
  }

  function readCookie(name) {
    try {
      var parts = document.cookie ? document.cookie.split(";") : [];
      for (var i = 0; i < parts.length; i += 1) {
        var item = parts[i].replace(/^\s+/, "");
        if (item.indexOf(name + "=") === 0) {
          return decodeURIComponent(item.slice(name.length + 1));
        }
      }
    } catch (e) {
      // yoksay
    }
    return "";
  }

  function writeCookie(name, value) {
    try {
      var secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie =
        name + "=" + encodeURIComponent(value) + "; max-age=" + COOKIE_MAX_AGE +
        "; path=/; SameSite=Lax" + secure;
    } catch (e) {
      // yoksay
    }
  }

  function visitorId() {
    try {
      var existing = window.localStorage.getItem(STORAGE_KEY);
      if (validId(existing)) {
        writeCookie(STORAGE_KEY, existing);
        return existing;
      }
    } catch (e) {
      // localStorage kapalı olabilir; diğer depolara düşülür.
    }
    var fromCookie = readCookie(STORAGE_KEY);
    if (validId(fromCookie)) {
      try { window.localStorage.setItem(STORAGE_KEY, fromCookie); } catch (e) {}
      try { window.sessionStorage.setItem(STORAGE_KEY, fromCookie); } catch (e) {}
      return fromCookie;
    }
    try {
      var fromSession = window.sessionStorage.getItem(STORAGE_KEY);
      if (validId(fromSession)) {
        writeCookie(STORAGE_KEY, fromSession);
        try { window.localStorage.setItem(STORAGE_KEY, fromSession); } catch (e) {}
        return fromSession;
      }
    } catch (e) {
      // yoksay
    }
    try {
      if (typeof window.name === "string" && window.name.indexOf("sigo_vid:") === 0) {
        var fromName = window.name.slice(9);
        if (validId(fromName)) {
          writeCookie(STORAGE_KEY, fromName);
          try { window.localStorage.setItem(STORAGE_KEY, fromName); } catch (e) {}
          try { window.sessionStorage.setItem(STORAGE_KEY, fromName); } catch (e) {}
          return fromName;
        }
      }
    } catch (e) {
      // yoksay
    }
    var bytes = new Uint8Array(12);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    var id = "w" + Array.prototype.map.call(bytes, function (b) {
      return ("0" + b.toString(16)).slice(-2);
    }).join("");
    writeCookie(STORAGE_KEY, id);
    try { window.localStorage.setItem(STORAGE_KEY, id); } catch (e) {}
    try { window.sessionStorage.setItem(STORAGE_KEY, id); } catch (e) {}
    try { window.name = "sigo_vid:" + id; } catch (e) {}
    return id;
  }

  var vid = visitorId();

  function send(payload, beacon) {
    payload.visitorId = vid;
    var body = JSON.stringify(payload);
    if (beacon && navigator.sendBeacon) {
      try {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      } catch (e) {
        // sendBeacon başarısızsa fetch'e düşülür.
      }
    }
    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body,
        keepalive: true,
      }).catch(function () {});
    } catch (e) {
      // Analitik gönderimi sayfa akışını asla engellemez.
    }
  }

  /* ---------- Ziyaret (oturum) süresi: sekme boyunca görünür kalınan süre ---------- */
  function freshVisit(now) {
    return { startedAt: now, hiddenMs: 0, hiddenAt: 0 };
  }

  function loadVisit() {
    var now = Date.now();
    try {
      var raw = window.sessionStorage.getItem(VISIT_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.startedAt === "number" && isFinite(parsed.startedAt)) {
          return {
            startedAt: parsed.startedAt,
            hiddenMs:
              typeof parsed.hiddenMs === "number" && isFinite(parsed.hiddenMs)
                ? Math.max(0, parsed.hiddenMs)
                : 0,
            hiddenAt:
              typeof parsed.hiddenAt === "number" && isFinite(parsed.hiddenAt)
                ? parsed.hiddenAt
                : 0
          };
        }
      }
    } catch (e) {
      // yoksay
    }
    if (memoryVisit) return memoryVisit;
    return freshVisit(now);
  }

  var visit = loadVisit();

  function saveVisit() {
    memoryVisit = visit;
    try {
      window.sessionStorage.setItem(VISIT_KEY, JSON.stringify(visit));
    } catch (e) {
      // yoksay
    }
  }

  if (visit.hiddenAt && document.visibilityState !== "hidden") {
    var loadGap = Math.max(0, Date.now() - visit.hiddenAt);
    if (loadGap >= VISIT_IDLE_RESET_MS) {
      visit = freshVisit(Date.now());
    } else {
      visit.hiddenMs += loadGap;
      visit.hiddenAt = 0;
    }
  }
  saveVisit();

  function visitActiveMs(at) {
    var t = typeof at === "number" ? at : Date.now();
    var hiddenNow = visit.hiddenAt ? Math.max(0, t - visit.hiddenAt) : 0;
    return Math.max(0, t - visit.startedAt - visit.hiddenMs - hiddenNow);
  }

  var currentPath = null;
  var enteredAt = 0;
  var lastPingAt = 0;

  function pathNow() {
    var p = window.location.pathname || "/";
    return p.length > 200 ? p.slice(0, 200) : p;
  }

  function leaveCurrent(beacon, pageChange) {
    if (!currentPath) return;
    var now = Date.now();
    var payload = {
      type: "leave",
      path: currentPath,
      durationMs: Math.max(0, now - enteredAt),
      visitMs: visitActiveMs(now)
    };
    if (pageChange) payload.pageChange = true;
    send(payload, beacon);
    currentPath = null;
  }

  function attributionQuery() {
    try {
      if (!window.URLSearchParams) return "";
      var params = new URLSearchParams(window.location.search || "");
      var keys = [];
      params.forEach(function (_value, key) {
        var lower = String(key || "").toLowerCase();
        if (/^utm_[a-z0-9_]{1,24}$/.test(lower) || ATTRIBUTION_KEYS[lower]) keys.push(key);
      });
      var parts = [];
      var seen = {};
      for (var i = 0; i < keys.length && parts.length < 8; i += 1) {
        var key = keys[i];
        var lower = key.toLowerCase();
        if (seen[lower]) continue;
        seen[lower] = true;
        var value = (params.get(key) || "").trim().slice(0, 120);
        if (!value) continue;
        parts.push(encodeURIComponent(lower) + "=" + encodeURIComponent(value));
      }
      return parts.join("&").slice(0, 400);
    } catch (e) {
      return "";
    }
  }

  function view(path, referrer) {
    currentPath = path;
    enteredAt = Date.now();
    lastPingAt = enteredAt;
    var payload = { type: "view", path: path };
    var query = attributionQuery();
    if (query) payload.query = query;
    if (referrer) payload.referrer = String(referrer).slice(0, 500);
    send(payload, false);
  }

  function onRouteChange() {
    var next = pathNow();
    if (next === currentPath) return;
    leaveCurrent(false, true);
    view(next, "");
  }

  function wrapHistory(name) {
    var original = window.history && window.history[name];
    if (typeof original !== "function") return;
    window.history[name] = function () {
      var result = original.apply(this, arguments);
      try {
        onRouteChange();
      } catch (e) {
        // yoksay
      }
      return result;
    };
  }

  wrapHistory("pushState");
  wrapHistory("replaceState");
  window.addEventListener("popstate", function () {
    try {
      onRouteChange();
    } catch (e) {
      // yoksay
    }
  });

  document.addEventListener("visibilitychange", function () {
    var now = Date.now();
    if (document.visibilityState === "hidden") {
      if (!visit.hiddenAt) {
        visit.hiddenAt = now;
        saveVisit();
      }
      leaveCurrent(true, false);
    } else if (document.visibilityState === "visible") {
      if (visit.hiddenAt) {
        var gap = Math.max(0, now - visit.hiddenAt);
        if (gap >= VISIT_IDLE_RESET_MS) {
          visit = freshVisit(now);
        } else {
          visit.hiddenMs += gap;
          visit.hiddenAt = 0;
        }
        saveVisit();
      }
      if (!currentPath) view(pathNow(), "");
    }
  });
  window.addEventListener("pagehide", function () {
    leaveCurrent(true, false);
  });
  window.addEventListener("pageshow", function (event) {
    if (event.persisted && !currentPath) view(pathNow(), "");
  });

  setInterval(function () {
    if (document.visibilityState !== "visible" || !currentPath) return;
    var now = Date.now();
    if (now - lastPingAt >= PING_MS) {
      lastPingAt = now;
      send({ type: "ping", path: currentPath }, false);
    }
  }, 15000);

  /* ---------- Birinci taraf aksiyon ölçümü ---------- */
  // GA4 ve consent banner'ından bağımsız çalışır: siteden mağazaya giden her
  // dokunuş kendi veritabanımızda da satır olur (visitor_events: source='web',
  // type='action', name='store_click'). Böylece "web sitesinden kaç kişi
  // Play/App Store'a yöneldi" sayısı GA4 erişimi olmadan da okunabilir.
  var STORE_HOSTS = [
    ["play.google.com", "play"],
    ["market.android.com", "play"],
    ["apps.apple.com", "app_store"],
    ["itunes.apple.com", "app_store"]
  ];
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

  function action(name, meta) {
    var safe = clean(name, 60);
    if (!/^[a-z0-9][a-z0-9_.:-]{0,59}$/.test(safe)) return;
    var payload = { type: "action", name: safe, path: pathNow() };
    if (meta && typeof meta === "object") payload.meta = meta;
    send(payload, true);
  }

  function langOf(path) {
    var first = clean((String(path || "").split("/")[1] || "").toLowerCase(), 8);
    return /^[a-z]{2}(-[a-z]{2,3})?$/.test(first) ? first : "";
  }

  function storeOf(href, link) {
    var declared = link && link.getAttribute ? link.getAttribute("data-track-store") : "";
    if (declared) return clean(declared, 20);
    for (var i = 0; i < STORE_HOSTS.length; i += 1) {
      if (href.indexOf(STORE_HOSTS[i][0]) !== -1) return STORE_HOSTS[i][1];
    }
    return "";
  }

  function hrefUtm(href) {
    var out = {};
    if (!href || !window.URL) return out;
    try {
      var url = new URL(href, window.location.origin);
      for (var i = 0; i < UTM_KEYS.length; i += 1) {
        var value = (url.searchParams.get(UTM_KEYS[i]) || "").trim();
        if (value) out[UTM_KEYS[i]] = clean(value, 48);
      }
      // Play bağlantıları işareti `referrer=` içinde taşır (utm_… & utm_…).
      if (!out.utm_source) {
        var decoded = decodeURIComponent(url.searchParams.get("referrer") || "");
        if (decoded) {
          try {
            var inner = new URL("https://referrer.invalid/?" + decoded.replace(/^.*[?]/, ""));
            for (var j = 0; j < UTM_KEYS.length; j += 1) {
              var innerValue = (inner.searchParams.get(UTM_KEYS[j]) || "").trim();
              if (innerValue && !out[UTM_KEYS[j]]) out[UTM_KEYS[j]] = clean(innerValue, 48);
            }
          } catch (e) {
            // çözülemeyen referrer: utm alanları boş kalır, tıklama yine sayılır
          }
        }
      }
    } catch (e) {
      // geçersiz href: yalnızca mağaza hedefi yazılır
    }
    return out;
  }

  document.addEventListener("click", function (event) {
    try {
      var node = event.target;
      if (!node || typeof node.closest !== "function") return;
      var link = node.closest("a[href]");
      if (!link) return;
      var href = link.href || "";
      var store = storeOf(href, link);
      if (!store) return;
      var meta = {
        store: store,
        slot: clean(link.getAttribute("data-cta-slot") || "page", 24)
      };
      var lang = langOf(pathNow());
      if (lang) meta.language = lang;
      var utm = hrefUtm(href);
      for (var key in utm) {
        if (Object.prototype.hasOwnProperty.call(utm, key)) meta[key] = utm[key];
      }
      action("store_click", meta);
    } catch (e) {
      // ölçüm tıklamayı asla engellemez
    }
  }, true);

  window.sigoActivity = { action: action, visitorId: function () { return vid; } };

  captureAcquisition();
  view(pathNow(), document.referrer || "");
})();
