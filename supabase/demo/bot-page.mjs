// Sigo çağrı botu sayfası. `call-bot.mjs` ve `verify-call-flow.mjs` tarafından kullanılır.
//
// Sayfa, verilen config'i data: URL içine gömer; kimlik bilgileri komut satırında
// veya süreç listesinde görünmez. Tarayıcıda çalışan sayfa:
//  - bot hesabıyla Supabase'e giriş yapar, presence'ı canlı tutar,
//  - gelen aramaları Realtime üzerinden görür ve OTOMATİK CEVAPLAR,
//  - LiveKit odasına katılıp test deseni videosu + düşük sesli ton yayınlar,
//  - görüşme içi sohbete gelen mesajlara İspanyolca OTOMATİK CEVAP verir
//    (uygulamanın otomatik çevirisini karşı tarafın ekranında test etmek için),
//  - görüşme bitince odayı temizler ve yeni aramayı bekler.

export function buildBotPage(config) {
  const cfg = JSON.stringify(config);
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>sigo-call-bot</title></head>
<body style="background:#000;color:#ddd;font:14px monospace">
<canvas id="cv" width="1280" height="720" style="width:320px;height:180px;border:1px solid #333"></canvas>
<pre id="log"></pre>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>
<script type="module">
const CFG = ${cfg};
const logEl = document.getElementById('log');
const lines = [];
function log(msg) {
  lines.push(msg);
  if (lines.length > 200) lines.shift();
  logEl.textContent = lines.join('\\n');
  console.log(msg);
}
window.onerror = (msg, src, line) => log('PAGE-ERROR ' + msg + ' @' + line);
window.addEventListener('unhandledrejection', (e) => log('PAGE-REJECTION ' + (e.reason && e.reason.message ? e.reason.message : e.reason)));

import * as lk from 'https://esm.sh/livekit-client@2.26.3';
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.PUBLISHABLE, {
  auth: { persistSession: false, autoRefreshToken: true },
});

const { data: authData, error: authError } = await sb.auth.signInWithPassword({
  email: CFG.BOT_EMAIL,
  password: CFG.BOT_PASSWORD,
});
if (authError || !authData.session) {
  log('GIRIS BASARISIZ: ' + JSON.stringify(authError));
  throw new Error('sign-in failed');
}
const botId = authData.user.id;
async function accessToken() {
  const { data } = await sb.auth.getSession();
  return data.session.access_token;
}
log('giris tamam: ' + CFG.BOT_EMAIL + ' (id=' + botId + ')');

// --- Varlık: her 30 sn'de bir touch_presence -------------------------------
async function touchPresence() {
  const { error } = await sb.rpc('touch_presence');
  if (error) log('presence hata: ' + error.message);
}
await touchPresence();
setInterval(touchPresence, 30_000);
log('presence aktif — keşfette çevrimiçi görünüyorum');

// --- Sohbet: gelen mesaja otomatik İspanyolca cevap --------------------------
// Botun dili İspanyolca olduğu için karşı tarafın uygulaması bu cevabı kendi
// diline otomatik çevirir; böylece görüşme içi sohbet çevirisi uçtan uca test edilir.
const CHAT_REPLIES = [
  'Hola, te veo y te escucho perfectamente. Como estas?',
  'Estoy aqui contigo. Quieres hablar un rato?',
  'Me alegra hablar contigo. De donde eres?',
  'Si, te entiendo. Que tal tu dia?',
];
let chatReplyIndex = 0;
const answeredChatMessages = new Set();

// data: URL sayfaları güvenli bağlam sayılmadığı için crypto.randomUUID yok;
// getRandomValues ile RFC 4122 v4 üretilir.
function newClientId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
}

async function replyToChat(row) {
  if (!row || !row.id || !row.conversation_id) return;
  if (row.sender_id === botId) return;
  if (row.kind !== 'text' || !row.body || !row.body.trim()) return;
  if (answeredChatMessages.has(row.id)) return;
  answeredChatMessages.add(row.id);
  if (answeredChatMessages.size > 200) {
    const first = answeredChatMessages.values().next().value;
    answeredChatMessages.delete(first);
  }
  const text = CHAT_REPLIES[chatReplyIndex % CHAT_REPLIES.length];
  chatReplyIndex += 1;
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const { error } = await sb.rpc('send_message', {
    p_conversation_id: row.conversation_id,
    p_client_id: newClientId(),
    p_body: text,
    p_kind: 'text',
  });
  if (error) log('sohbet cevap hatasi: ' + error.message);
  else log('sohbet cevabi gonderildi: ' + text);
}

const chatChannel = sb
  .channel('bot-chat')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
    replyToChat(payload.new).catch((err) => log('sohbet handler hata: ' + err.message));
  })
  .subscribe((status) => log('sohbet kanali: ' + status));

// --- Test deseni videosu ----------------------------------------------------
const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const bars = ['#C0392B', '#E67E22', '#F1C40F', '#27AE60', '#2980B9', '#8E44AD', '#2C3E50'];
let drawCount = 0;
function drawFrame(t) {
  drawCount += 1;
  const bw = W / bars.length;
  for (let i = 0; i < bars.length; i++) {
    ctx.fillStyle = bars[i];
    ctx.fillRect(i * bw, 0, bw, H);
  }
  // Portre ekranda cover ile kırpılınca yalnızca ortadaki ~331px görünür.
  // Deseni bu güvenli alana sığdır; alt şerit/koyu kutu yok (UI kartı sanılmasın).
  const secs = Math.floor(t / 1000);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  ctx.font = 'bold 30px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.fillStyle = '#fff';
  const label = mm + ':' + ss;
  ctx.strokeText(label, W / 2, 92);
  ctx.fillText(label, W / 2, 92);
  const bx = W / 2 + Math.sin(t / 700) * 110;
  const by = H / 2 + Math.cos(t / 900) * 140;
  ctx.beginPath();
  ctx.arc(bx, by, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.font = 'bold 30px Consolas, monospace';
  ctx.fillText(String(Math.round(t / 100) % 10), bx, by + 11);
  ctx.textAlign = 'start';
  // Döngüyü sürdür: tek kare çizilirse canvas captureStream yeni kare üretmez
  // ve karşı tarafa hiç video akmaz (canlı çağrı botunda da aynı kural).
  requestAnimationFrame(drawFrame);
}
requestAnimationFrame(drawFrame);
const videoStream = canvas.captureStream(24);
const videoTrack = videoStream.getVideoTracks()[0];

// --- Ses tonu (düşük sesli sinüs) -------------------------------------------
const audioCtx = new AudioContext();
const osc = audioCtx.createOscillator();
osc.frequency.value = 440;
const gain = audioCtx.createGain();
gain.gain.value = 0.04;
const dest = audioCtx.createMediaStreamDestination();
osc.connect(gain);
gain.connect(dest);
osc.start();
const audioTrack = dest.stream.getAudioTracks()[0];

// --- Görüşme içi sohbet: LiveKit data channel --------------------------------
// Uygulama görüşme sohbetini 'sigo.callchat' konulu Data Channel paketleriyle
// taşır. Bot hem gelen mesajları günlüğe yazar hem de aynı formatla otomatik
// İspanyolca cevap verir; böylece telefonda çeviri ve teslim uçtan uca görülür.
const IN_CALL_REPLIES = [
  'Hola, te leo muy bien. Como estas?',
  'Aqui estoy, dime que tal tu dia.',
  'Que bueno escucharte. De donde eres?',
  'Si, te entiendo perfectamente. Saludos!',
];
let inCallReplyIndex = 0;

function decodeChatPacket(payload) {
  try {
    return JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return null;
  }
}

async function replyInCallChat(incoming) {
  if (!room || !inCall) return;
  const text = IN_CALL_REPLIES[inCallReplyIndex % IN_CALL_REPLIES.length];
  inCallReplyIndex += 1;
  await new Promise((resolve) => setTimeout(resolve, 1200));
  if (!room) return;
  const packet = {
    v: 1,
    id: newClientId(),
    call_id: (currentCall && currentCall.id) || (incoming && incoming.call_id) || '',
    sender_id: botId,
    body: text,
    lang: 'es',
    created_at: new Date().toISOString(),
  };
  try {
    await room.localParticipant.publishData(
      new TextEncoder().encode(JSON.stringify(packet)),
      { reliable: true, topic: 'sigo.callchat' }
    );
    log('GORUSME SOHBETI cevabi gonderildi: ' + text);
  } catch (err) {
    log('GORUSME SOHBETI cevap hatasi: ' + (err && err.message ? err.message : err));
  }
}

function handleChatData(payload, participant, _kind, topic) {
  if (topic && topic !== 'sigo.callchat') return;
  if (!participant) return;
  const msg = decodeChatPacket(payload);
  if (!msg || typeof msg.body !== 'string' || !msg.body.trim()) return;
  if (msg.sender_id === botId) return;
  log('GORUSME SOHBETI alindi (' + participant.identity + '): ' + msg.body);
  void replyInCallChat(msg);
}

// --- Canlı görüşme durumu ----------------------------------------------------
let room = null;
let inCall = false;
let currentCall = null;

function logRoomEvents() {
  room.on(lk.RoomEvent.TrackSubscribed, (track, pub, p) => {
    log('uzak yayin alindi: ' + p.identity + ' ' + track.source + ' ' + track.kind +
      (track.kind === 'video' && track.dimensions ? ' ' + track.dimensions.width + 'x' + track.dimensions.height : ''));
  });
  room.on(lk.RoomEvent.ParticipantConnected, (p) => log('oda katilimcisi: ' + p.identity));
  room.on(lk.RoomEvent.ParticipantDisconnected, (p) => log('oda ayrilani: ' + p.identity));
  room.on(lk.RoomEvent.ActiveSpeakersChanged, (speakers) => log('konusanlar: ' + speakers.map((s) => s.identity).join(',')));
  room.on(lk.RoomEvent.DataReceived, (payload, participant, kind, topic) => {
    handleChatData(payload, participant, kind, topic);
  });
}

async function handleRinging(row) {
  if (inCall) {
    log('mesgul: yeni arama yok sayilir: ' + row.id);
    return;
  }
  inCall = true;
  currentCall = { id: row.id, roomName: null };
  log('ARAMA GELDI: ' + row.id + ' (arayan=' + row.caller_id + ') — cevaplaniyor...');
  try {
    const { data: answered, error } = await sb.rpc('respond_call', { p_call_id: row.id, p_accept: true });
    if (error) throw new Error('respond_call: ' + error.message);
    log('cevaplandi, durum=' + answered.status);

    const tokenRes = await fetch(CFG.MEDIA_API_URL + '/livekit/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await accessToken()) },
      body: JSON.stringify({ callId: row.id }),
    });
    const tokenBody = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok) throw new Error('token: ' + tokenRes.status + ' ' + JSON.stringify(tokenBody));
    log('livekit token alindi, odaya giriliyor: ' + tokenBody.room);

    room = new lk.Room({ adaptiveStream: false, dynacast: false });
    logRoomEvents();
    await room.connect(tokenBody.url, tokenBody.token);
    log('oda baglantisi kuruldu');

    await room.localParticipant.publishTrack(videoTrack, { source: lk.Track.Source.Camera, name: 'bot-test-pattern', simulcast: false });
    log('test deseni videosu yayinda');
    await room.localParticipant.publishTrack(audioTrack, { source: lk.Track.Source.Microphone, name: 'bot-test-tone' });
    log('test tonu yayinda — telefonda gormeniz/duymaniz lazim');
  } catch (err) {
    log('CEVAP/ODA HATASI: ' + (err && err.message ? err.message : err));
    await cleanupRoom();
    inCall = false;
    currentCall = null;
  }
}

async function cleanupRoom() {
  if (currentCall && currentCall.id) {
    try {
      await fetch(CFG.MEDIA_API_URL + '/livekit/close', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await accessToken()) },
        body: JSON.stringify({ callId: currentCall.id }),
      });
    } catch { /* oda zaten kapanmış olabilir */ }
  }
  if (room) {
    try { await room.disconnect(); } catch { /* ignore */ }
    room = null;
  }
}

async function handleCallRow(row, event) {
  if (!row || !row.id) return;
  if (row.callee_id !== botId && row.caller_id !== botId) return;
  if (row.id !== (currentCall && currentCall.id)) {
    if (row.status === 'ringing' && row.callee_id === botId && event === 'INSERT') {
      await handleRinging(row);
    }
    return;
  }
  const terminal = ['ended', 'rejected', 'cancelled', 'timeout', 'failed'];
  if (terminal.includes(row.status)) {
    log('gorusme sonlandi: ' + row.status + (row.end_reason ? ' (' + row.end_reason + ')' : ''));
    await cleanupRoom();
    inCall = false;
    currentCall = null;
  }
}

// Başlangıç temizliği: bot kapalıyken yarım kalan çağrıları kapat
// (uygulamanın close_stale_calls davranışının karşılığı).
try {
  await sb.rpc('close_stale_calls');
  const { data: leftoverRows } = await sb.rpc('get_active_call');
  const leftover = Array.isArray(leftoverRows) ? leftoverRows[0] : leftoverRows;
  if (leftover && leftover.id) {
    // Taze çağrılara dokunma: bu oturumun henüz gelen yeni araması olabilir.
    const { data: row } = await sb.from('calls').select('created_at').eq('id', leftover.id).maybeSingle();
    const ageMs = row && row.created_at ? Date.now() - new Date(row.created_at).getTime() : Infinity;
    if (ageMs > 60_000) {
      log('eski aktif cagri bulundu, kapatiliyor: ' + leftover.id + ' ' + leftover.status);
      if (leftover.status === 'ringing') {
        await sb.rpc('respond_call', { p_call_id: leftover.id, p_accept: false });
      } else {
        await sb.rpc('end_call', { p_call_id: leftover.id, p_reason: 'connection_lost' });
      }
    } else {
      log('taze aktif cagri var, dokunulmuyor: ' + leftover.id + ' ' + leftover.status);
    }
  }
} catch (e) {
  log('baslangic temizlik uyarisi: ' + (e && e.message ? e.message : e));
}

// --- Gönderim istatistiği: bot kendi çıkışını izler (medya akıyor mu?) --------
// livekit-client 2.x: LocalVideoTrack.getSenderStats() → dizi (video),
// LocalAudioTrack.getSenderStats() → tek nesne (audio). Eski getStats() yok.
setInterval(async () => {
  if (!room || !inCall) return;
  try {
    const vPub = room.localParticipant.getTrackPublication(lk.Track.Source.Camera);
    if (vPub && vPub.track && vPub.track.getSenderStats) {
      const res = await vPub.track.getSenderStats();
      const list = Array.isArray(res) ? res : (res ? [res] : []);
      if (list.length === 0) log('gonderim(video): istatistik bos');
      for (const s of list) {
        if (!s) continue;
        log('gonderim(video): bytesSent=' + s.bytesSent + ' framesSent=' + s.framesSent +
          ' fps=' + (s.framesPerSecond === undefined ? '?' : s.framesPerSecond) +
          ' boyut=' + (s.frameWidth || '?') + 'x' + (s.frameHeight || '?') +
          ' kisit=' + (s.qualityLimitationReason || '?'));
      }
      log('cizim=' + drawCount + ' gorunurluk=' + document.visibilityState +
        ' izDurum=' + videoTrack.readyState + ' izAcik=' + videoTrack.enabled + ' izSessiz=' + videoTrack.muted);
      // Ham RTCRtpSender raporu: kare kaynaktan mi gelmiyor, kodlayici mi takili?
      try {
        const raw = vPub.track.sender && vPub.track.sender.getStats ? await vPub.track.sender.getStats() : null;
        if (raw) {
          const codecs = {};
          raw.forEach((s) => { if (s.type === 'codec') codecs[s.id] = s.mimeType; });
          raw.forEach((s) => {
            if (s.type === 'outbound-rtp' && s.kind === 'video') {
              log('ham video out: bytes=' + s.bytesSent + ' kareGonderilen=' + s.framesSent +
                ' kareKodlanan=' + (s.framesEncoded ?? '?') + ' aktif=' + s.active +
                ' kodek=' + (codecs[s.codecId] || '?') + ' kisit=' + (s.qualityLimitationReason || '?'));
            }
            if (s.type === 'media-source' && s.kind === 'video') {
              log('ham video kaynak: ' + s.width + 'x' + s.height + ' fps=' + s.framesPerSecond +
                ' kare=' + s.frames);
            }
          });
        } else {
          log('ham video out: sender istatistigi yok');
        }
      } catch (e) { log('ham video out hata: ' + (e && e.message ? e.message : e)); }
    }
    const aPub = room.localParticipant.getTrackPublication(lk.Track.Source.Microphone);
    if (aPub && aPub.track && aPub.track.getSenderStats) {
      const a = await aPub.track.getSenderStats();
      if (a) log('gonderim(ses): bytesSent=' + a.bytesSent + ' packetsSent=' + a.packetsSent);
    }
  } catch (e) { log('gonderim istatistik hata: ' + (e && e.message ? e.message : e)); }
}, 4_000);

const channel = sb
  .channel('bot-calls')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, (payload) => {
    handleCallRow(payload.new, payload.eventType).catch((err) => log('handler hata: ' + err.message));
  })
  .subscribe((status) => {
    log('realtime kanal: ' + status);
    if (status === 'SUBSCRIBED') log('HAZIR — telefonda ' + CFG.BOT_EMAIL + ' kullanicisini bulup arayabilirsiniz');
  });

window.addEventListener('beforeunload', () => { if (room) room.disconnect(); });
setTimeout(() => log('sayfa durumu: gorunurluk=' + document.visibilityState + ' cizim=' + drawCount), 2_000);
log('bot baslatildi, arama bekleniyor...');
</script>
</body>
</html>`;
}
