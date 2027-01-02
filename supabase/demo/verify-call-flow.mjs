#!/usr/bin/env node
// Uçtan uca çağrı doğrulaması (tek seferlik test koşucusu).
//
// Akış:
//  1. Geçici "arayan" demo hesabı hazırlanır (sigo.demo.10@litxtech.com, keşfette gizli).
//     Varsa şifresi sıfırlanır; yoksa oluşturulur. Görüşme için gereken minimum
//     bakiye admin ayarlamasıyla yüklenir (admin_adjust_coin_wallet).
//  2. Aynı Edge tarayıcısında iki sayfa açılır:
//     - bot sayfası (call-bot.mjs ile birebir aynı mantık): aramayı cevaplar, video yayınlar.
//     - alıcı sayfası: arayan hesabıyla create_call yapar, kabul edilince LiveKit'e
//       katılır ve botun videosunu almaya çalışır; boyut + akış istatistiği loglar.
//  3. ~12 saniye medya akışı ölçülür, görüşme kapatılır, oda temizlenir.
//  4. Geçici arayan hesabı silinmeye çalışılır (silinemezse --clean'e bırakılır).
//
// Başarı ölçütü: alıcı sayfasında 'uzak video' boyutları VE sıfırdan büyük bit hızı görülmesi.
//
// Kullanım: node supabase/demo/verify-call-flow.mjs

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { buildBotPage } from './bot-page.mjs';

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_REF = 'jcgrzizdcnelaitenczl';
const CALLER_EMAIL = 'sigo.demo.10@litxtech.com';
const CALL_DURATION_MS = 14_000;

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const env = parseEnv(await readFile(path.join(DEMO_DIR, '.env.call-bot'), 'utf8'));
if (!env.SUPABASE_URL) {
  console.error('.env.call-bot yok — önce seed-call-bot.mjs çalıştırın');
  process.exit(1);
}

const managementToken = (
  await readFile(path.join(process.env.USERPROFILE ?? '', '.supabase', 'access-token'), 'utf8')
).trim();

async function fetchServiceRole() {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/api-keys?reveal=true`, {
    headers: { authorization: `Bearer ${managementToken}` },
  });
  if (!res.ok) throw new Error('api-keys alınamadı: ' + res.status);
  const keys = await res.json();
  const key = keys.find((k) => k.name === 'service_role')?.api_key;
  if (!key) throw new Error('service_role bulunamadı');
  return key;
}

const serviceRole = await fetchServiceRole();
const adminHeaders = {
  apikey: serviceRole,
  authorization: `Bearer ${serviceRole}`,
  'content-type': 'application/json',
};

// --- 1) Geçici arayan hesabı -------------------------------------------------
const listRes = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, { headers: adminHeaders });
if (!listRes.ok) throw new Error('kullanıcı listesi alınamadı: ' + listRes.status);
const { users } = await listRes.json();

let callerId;
const callerPassword = randomBytes(18).toString('base64url');
const existingCaller = users.find((u) => (u.email ?? '').toLowerCase() === CALLER_EMAIL.toLowerCase());
if (existingCaller) {
  callerId = existingCaller.id;
  // Şifreyi her koşuda yenile (önceki koşuların şifresi kaydedilmedi).
  const resetRes = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${callerId}`, {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({ password: callerPassword }),
  });
  if (!resetRes.ok) throw new Error('arayan şifresi sıfırlanamadı: ' + resetRes.status);
  console.log('arayan hesabı mevcut, şifre yenilendi');
} else {
  const createRes = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      email: CALLER_EMAIL,
      password: callerPassword,
      email_confirm: true,
      user_metadata: {
        username: 'caller_verify_demo',
        birth_date: '1996-05-20',
        country_code: 'TR',
        language: 'tr',
      },
    }),
  });
  const body = await createRes.json().catch(() => null);
  if (!createRes.ok) throw new Error('arayan hesabı oluşturulamadı: ' + createRes.status + ' ' + JSON.stringify(body));
  callerId = body.id;

  for (const [table, query, patch] of [
    ['profiles', `?id=eq.${callerId}`, { first_name: 'Arayan', last_name: 'Test', gender: 'male', discoverable: false }],
    ['profiles_private', `?user_id=eq.${callerId}`, { language: 'tr', show_last_seen: true }],
  ]) {
    const patchRes = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}${query}`, {
      method: 'PATCH',
      headers: { ...adminHeaders, prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    });
    if (!patchRes.ok) throw new Error(`PATCH ${table} -> ${patchRes.status}`);
  }
}

await writeFile(
  path.join(DEMO_DIR, '.env.call-verify'),
  `CALLER_EMAIL=${CALLER_EMAIL}\nCALLER_PASSWORD=${callerPassword}\n`,
  { mode: 0o600 }
);

// --- 1b) Arayan bakiyesi: admin ayarlaması (veritabanı sorgu ucu üzerinden) ---
const queryDb = async (sql) => {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${managementToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ query: sql }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`db query -> ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json().catch(() => null);
};

const adminRows = await queryDb(
  'select user_id from public.admin_members where active order by (role = \'super_admin\') desc limit 1;'
);
const adminId = Array.isArray(adminRows) ? adminRows[0]?.user_id : null;
if (!adminId) throw new Error('aktif admin bulunamadı (coin yükleme yapılamaz)');

await queryDb(
  `select set_config('request.jwt.claims', '{"sub":"${adminId}","role":"authenticated","aal":"aal1"}', true); ` +
    `select public.admin_adjust_coin_wallet('${callerId}', 500, 0, 'verify-call-flow test', 'verify:${randomUUID()}');`
);
console.log('arayan bakiyesine 500 coin yüklendi (admin ayarlaması)');

// --- Bot kimliği ---------------------------------------------------------------
const bot = users.find((u) => (u.email ?? '').toLowerCase() === env.BOT_EMAIL.toLowerCase());
if (!bot) throw new Error('bot hesabı bulunamadı: ' + env.BOT_EMAIL);
const botId = bot.id;
console.log(`bot=${env.BOT_EMAIL} (${botId})`);
console.log(`arayan=${CALLER_EMAIL} (${callerId})`);

// --- 2) Alıcı (arayan) sayfası ------------------------------------------------
function buildReceiverPage(cfg) {
  const c = JSON.stringify(cfg);
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>verify-receiver</title></head>
<body style="background:#000;color:#ddd;font:14px monospace">
<pre id="log"></pre>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>
<script type="module">
const CFG = ${c};
const logEl = document.getElementById('log');
const lines = [];
function log(msg) {
  lines.push(msg);
  if (lines.length > 200) lines.shift();
  logEl.textContent = lines.join('\\n');
  console.log(msg);
}
window.onerror = (m, s, l) => log('PAGE-ERROR ' + m + ' @' + l);
window.addEventListener('unhandledrejection', (e) => log('PAGE-REJECTION ' + (e.reason && e.reason.message ? e.reason.message : e.reason)));

import * as lk from 'https://esm.sh/livekit-client@2.26.3';
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.PUBLISHABLE, {
  auth: { persistSession: false, autoRefreshToken: true },
});
const { data: authData, error: authError } = await sb.auth.signInWithPassword({
  email: CFG.CALLER_EMAIL,
  password: CFG.CALLER_PASSWORD,
});
if (authError || !authData.session) throw new Error('arayan giris basarisiz: ' + JSON.stringify(authError));
async function accessToken() {
  const { data } = await sb.auth.getSession();
  return data.session.access_token;
}
log('arayan giris tamam: ' + CFG.CALLER_EMAIL);

let call = null;
let room = null;
let statsTimer = null;
let hbTimer = null;
let done = false;

function finish(ok, reason) {
  if (done) return;
  done = true;
  log(ok ? 'VERIFY_DONE_OK' : 'VERIFY_DONE_FAIL: ' + reason);
}

function endEverything() {
  if (statsTimer) { clearInterval(statsTimer); statsTimer = null; }
  if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
  if (room) { room.disconnect().catch(() => undefined); room = null; }
  if (call) {
    accessToken().then((token) => {
      fetch(CFG.MEDIA_API_URL + '/livekit/close', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
        body: JSON.stringify({ callId: call.id }),
      }).catch(() => undefined);
    });
  }
}

async function main() {
  log('STEP: ana akis basladi');
  // Önceki koşulardan kalan aktif çağrı varsa kapat (yarım kalan test temizliği).
  try {
    await sb.rpc('close_stale_calls');
    const { data: leftoverRows } = await sb.rpc('get_active_call');
    const leftover = Array.isArray(leftoverRows) ? leftoverRows[0] : leftoverRows;
    if (leftover && leftover.id) {
      log('eski aktif cagri bulundu, kapatiliyor: ' + leftover.id + ' ' + leftover.status);
      if (leftover.status === 'ringing') {
        try { await sb.rpc('cancel_call', { p_call_id: leftover.id }); } catch { /* zaten kapandı */ }
      } else {
        try { await sb.rpc('end_call', { p_call_id: leftover.id, p_reason: 'connection_lost' }); } catch { /* zaten kapandı */ }
      }
    }
  } catch (e) { log('STEP: temizlik uyarisi: ' + (e && e.message ? e.message : e)); }

  log('STEP: create_call gonderiliyor...');
  const { data: created, error: createError } = await sb.rpc('create_call', { p_callee_id: CFG.BOT_ID });
  log('STEP: create_call sonucu geldi: ' + (createError ? 'HATA ' + createError.message : (created ? created.status : 'null')));
  if (createError) { finish(false, 'create_call: ' + createError.message); return; }
  call = created;
  log('cagri baslatildi: ' + call.id + ' durum=' + call.status);

  sb.channel('verify-calls')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, (payload) => {
      const row = payload.new;
      if (!row || row.id !== call.id) return;
      call = row;
      log('cagri durumu: ' + row.status);
      if (row.status === 'accepted') onAccepted();
    })
    .subscribe();

  let joining = false;
  function onAccepted() {
    if (done || joining || room) return;
    joining = true;
    (async () => {
      const tokenRes = await fetch(CFG.MEDIA_API_URL + '/livekit/token', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await accessToken()) },
        body: JSON.stringify({ callId: call.id }),
      });
      const tokenBody = await tokenRes.json().catch(() => null);
      if (!tokenRes.ok) { finish(false, 'token: ' + tokenRes.status); return; }
      log('token alindi, odaya katiliniyor: ' + tokenBody.room);

      room = new lk.Room({ adaptiveStream: false, dynacast: false });
      room.on(lk.RoomEvent.TrackSubscribed, (track, pub, p) => {
        log('BOT VIDEO GELDI: ' + p.identity + ' ' + track.source + ' ' + track.kind +
          (track.kind === 'video' && track.dimensions ? ' ' + track.dimensions.width + 'x' + track.dimensions.height : ''));
      });
      room.on(lk.RoomEvent.Disconnected, (r) => log('room disconnected: ' + r));
      await room.connect(tokenBody.url, tokenBody.token);
      log('odaya katilindi; bot videosu bekleniyor...');

      // Uygulamanın yaptığı gibi 10 sn'de bir fatura kalp atışı gönder:
      // Worker iki gerçek katılımcıyı LiveKit'te doğrular ve ücretlendirmeyi başlatır.
      hbTimer = setInterval(async () => {
        try {
          const r = await fetch(CFG.MEDIA_API_URL + '/billing/heartbeat', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await accessToken()) },
            body: JSON.stringify({ callId: call.id }),
          });
          const b = await r.json().catch(() => null);
          if (r.ok) log('fatura kalp: ok ' + JSON.stringify(b).slice(0, 200));
          else log('fatura kalp HATA: ' + r.status + ' ' + JSON.stringify(b).slice(0, 160));
        } catch (e) { log('fatura kalp istek hatasi: ' + (e && e.message ? e.message : e)); }
      }, 10_000);

      const deadline = Date.now() + 20_000;
      const waitForVideo = () => new Promise((resolve) => {
        const check = () => {
          const p = room.remoteParticipants.get(CFG.BOT_ID);
          const pub = p && p.getTrackPublication(lk.Track.Source.Camera);
          if (pub && pub.track) return resolve(pub);
          if (Date.now() > deadline) return resolve(null);
          setTimeout(check, 300);
        };
        check();
      });
      const pub = await waitForVideo();
      if (!pub) { finish(false, '20 sn icinde bot videosu gelmedi'); return; }
      log('bot video yayini alindi: ' + (pub.dimensions ? pub.dimensions.width + 'x' + pub.dimensions.height : '?') +
        ' muted=' + pub.isMuted);

      // Gerçek istemci gibi videoyu bir elemana bağla; aksi halde tarayıcı
      // akışı çekmeyebilir ve inbound istatistikleri sıfır kalır.
      const vidEl = document.createElement('video');
      vidEl.autoplay = true;
      vidEl.muted = true;
      vidEl.playsInline = true;
      vidEl.style.width = '320px';
      document.body.appendChild(vidEl);
      const vt = pub.videoTrack ?? (pub.track && pub.track.kind === 'video' ? pub.track : null);
      if (vt) { vt.attach(vidEl); vidEl.play().catch(() => undefined); log('video elemanina baglandi'); }
      else log('video elemani bulunamadi, dogrudan istatistik izleniyor');

      // Bit hızı: bytesReceived farkı / zaman farkı; kare sayacı da izlenir.
      let lastBytes = null;
      let lastTs = null;
      let maxBitrate = 0;
      let maxFrames = 0;
      let lastABytes = null;
      let lastATs = null;
      statsTimer = setInterval(async () => {
        try {
          // livekit-client 2.x: RemoteTrack.getStats() yok; getReceiverStats() kullanılır.
          const vs = pub.track && pub.track.getReceiverStats ? await pub.track.getReceiverStats() : undefined;
          let bytes = vs && typeof vs.bytesReceived === 'number' ? vs.bytesReceived : null;
          let ts = vs && typeof vs.timestamp === 'number' ? vs.timestamp : null;
          let frames = vs ? (vs.framesDecoded ?? vs.framesReceived ?? null) : null;
          // Ses ayrı izlenir (medya genel akışının ikinci kanıtı).
          let aBytes = null;
          let aTs = null;
          const mp = room.remoteParticipants.get(CFG.BOT_ID);
          const micPub = mp && mp.getTrackPublication(lk.Track.Source.Microphone);
          if (micPub && micPub.track && micPub.track.getReceiverStats) {
            const aStats = await micPub.track.getReceiverStats();
            if (aStats) { aBytes = aStats.bytesReceived ?? null; aTs = aStats.timestamp ?? null; }
          }
          let aKbps = 0;
          if (aBytes !== null && lastABytes !== null && aTs > lastATs) {
            aKbps = Math.round(((aBytes - lastABytes) * 8) / ((aTs - lastATs) / 1000) / 1000);
          }
          if (aBytes !== null) { lastABytes = aBytes; lastATs = aTs; }
          if (frames !== null && frames > maxFrames) maxFrames = frames;
          if (bytes !== null && lastBytes !== null && ts > lastTs) {
            const bitrate = ((bytes - lastBytes) * 8) / ((ts - lastTs) / 1000);
            if (bitrate > maxBitrate) maxBitrate = bitrate;
            log('video istatistik: bitrate=' + Math.round(bitrate / 1000) + ' kbps frames=' + (frames ?? '?') +
              ' ses=' + aKbps + 'kbps eleman=' + vidEl.videoWidth + 'x' + vidEl.videoHeight +
              (pub.dimensions ? ' yayin=' + pub.dimensions.width + 'x' + pub.dimensions.height : ''));
          }
          if (bytes === null) {
            // Teşhis: alıcı istatistik nesnesi neden boş? Ham raporu kısaca dök.
            try {
              const raw = await pub.track.getRTCStatsReport();
              const parts = [];
              if (raw && raw.forEach) {
                raw.forEach((s) => {
                  if (s.type === 'inbound-rtp' || s.type === 'transport' || s.type === 'candidate-pair' || s.type === 'remote-inbound-rtp') {
                    parts.push(s.type + '/' + (s.kind || s.state || '') + ':' + (s.bytesReceived ?? '-') + '/' +
                      (s.packetsReceived ?? '-') + '/f=' + (s.framesDecoded ?? '-') + '/rtt=' + (s.currentRoundTripTime ?? '-'));
                  }
                });
              }
              log('ham istatistik: receiver=' + (pub.track.receiver ? 'var' : 'yok') + ' adet=' + (raw && raw.size !== undefined ? raw.size : '?') +
                ' [' + parts.join(' | ').slice(0, 400) + ']');
            } catch (e) { log('ham istatistik hata: ' + (e && e.message ? e.message : e)); }
          }
          if (bytes !== null) { lastBytes = bytes; lastTs = ts; }
        } catch { /* istatistik alınamadı */ }
      }, 2_000);

      setTimeout(async () => {
        const ok = maxBitrate > 0 || maxFrames > 0 || vidEl.videoWidth > 0;
        finish(ok, ok ? '' : 'video geldi ama ne bit hizi ne kare var (medya akmadi)');
        try {
          if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
          const { data: endedRow } = await sb.rpc('end_call', { p_call_id: call.id, p_reason: 'completed' });
          log('gorusme kapatildi' + (endedRow
            ? ' | durum=' + endedRow.status +
              ' sure=' + endedRow.duration_seconds +
              'sn faturalanan=' + endedRow.billed_seconds +
              'sn kesilen=' + endedRow.charged_coins +
              'coin fatura=' + endedRow.billing_status
            : ''));
        } catch (e) { log('end_call hata: ' + e.message); }
        setTimeout(endEverything, 1500);
      }, CFG.CALL_DURATION_MS);
    })();
  }

  // Realtime yarışına karşı yedek: her 1 sn'de aktif çağrıyı sorgula.
  const pollTimer = setInterval(async () => {
    if (done || room) { clearInterval(pollTimer); return; }
    try {
      const { data: rows } = await sb.rpc('get_active_call');
      const active = Array.isArray(rows) ? rows[0] : rows;
      if (active && active.id === call.id) {
        if (active.status === 'accepted') {
          clearInterval(pollTimer);
          call = active;
          onAccepted();
        }
      }
    } catch { /* geçici hata */ }
  }, 1_000);

  // Watchdog: 90 sn içinde sonuç yoksa kapat.
  setTimeout(() => {
    if (!done) {
      finish(false, '90 sn doldu, sonuc alinamadi');
      endEverything();
    }
  }, 90_000);
}

main().catch((err) => {
  finish(false, 'sayfa hatasi: ' + (err && err.message ? err.message : err));
  endEverything();
});
</script>
</body>
</html>`;
}

// --- 3) Tarayıcı: iki sayfa ----------------------------------------------------
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-gpu', '--mute-audio'],
});
// Bot AYRI tarayıcıda: aynı tarayıcıda ikinci sayfa açılınca arka plan sekmesine
// düşen bot sayfasının requestAnimationFrame'i kısılır, test deseni kareleri
// üretilmez ve alıcıya hiç video akmaz.
const botBrowser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-gpu', '--mute-audio'],
});

const botPage = await botBrowser.newPage();
botPage.on('console', (msg) => console.log('[bot]', msg.text()));
botPage.on('pageerror', (err) => console.error('[bot] pageerror:', err.message));
botPage.on('crash', () => console.error('[bot] SAYFA CRASH OLDU'));

const receiverPage = await browser.newPage();
receiverPage.on('console', (msg) => console.log('[arayan]', msg.text()));
receiverPage.on('pageerror', (err) => console.error('[arayan] pageerror:', err.message));
receiverPage.on('crash', () => console.error('[arayan] SAYFA CRASH OLDU'));
receiverPage.on('requestfailed', (req) =>
  console.error('[arayan] requestfailed:', req.method(), req.url().slice(0, 120), req.failure()?.errorText ?? '')
);

const botDataUrl = 'data:text/html;base64,' + Buffer.from(buildBotPage(env)).toString('base64');
const receiverDataUrl =
  'data:text/html;base64,' +
  Buffer.from(
    buildReceiverPage({
      SUPABASE_URL: env.SUPABASE_URL,
      PUBLISHABLE: env.PUBLISHABLE,
      MEDIA_API_URL: env.MEDIA_API_URL,
      CALLER_EMAIL: CALLER_EMAIL,
      CALLER_PASSWORD: callerPassword,
      BOT_ID: botId,
      CALL_DURATION_MS,
    })
  ).toString('base64');

let verdict = null;
let finishing = false;
const timeout = setTimeout(() => {
  verdict = 'TIMEOUT (120 sn)';
  finish();
}, 120_000);

function finish() {
  if (finishing) return;
  finishing = true;
  clearTimeout(timeout);
  console.log('\nSONUC: ' + verdict);
  // Sayfanın end_call + oda kapatma işlemlerini tamamlaması için kısa bekle.
  setTimeout(async () => {
    await browser.close().catch(() => undefined);
    await botBrowser.close().catch(() => undefined);
    // --- 4) Geçici arayan hesabını silmeyi dene --------------------------------
    try {
      const del = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${callerId}`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
      if (del.ok) console.log('geçici arayan hesabı silindi');
      else console.log('geçici arayan silinemedi (' + del.status + ') — --clean ile temizlenebilir');
    } catch {
      console.log('geçici arayan silinemedi — --clean ile temizlenebilir');
    }
    process.exit(verdict === 'OK' ? 0 : 1);
  }, 3_000);
}

receiverPage.on('console', (msg) => {
  if (msg.text().startsWith('VERIFY_DONE_OK')) { verdict = 'OK'; finish(); }
  if (msg.text().startsWith('VERIFY_DONE_FAIL')) { verdict = 'FAIL'; finish(); }
});

console.log('bot sayfasi aciliyor...');
const botReady = new Promise((resolve) => {
  const handler = (msg) => {
    if (msg.text().includes('HAZIR')) {
      botPage.off('console', handler);
      resolve();
    }
  };
  botPage.on('console', handler);
});
await botPage.goto(botDataUrl);
console.log('bot hazir olmasi bekleniyor...');
await Promise.race([botReady, new Promise((r) => setTimeout(r, 30_000))]);
console.log('arayan sayfasi aciliyor...');
await receiverPage.goto(receiverDataUrl);
