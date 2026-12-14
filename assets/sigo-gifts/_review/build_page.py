import json

data = json.load(open("assets/sigo-gifts/catalog.json", encoding="utf-8"))
payload = json.dumps(data, ensure_ascii=False)

html = r"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SIGO Original Gifts — Koleksiyon</title>
<style>
  :root{
    --bg:#08060F; --card:#141026; --line:rgba(255,255,255,.08);
    --txt:#F4F1FF; --dim:#A79FC2; --pink:#FF3DC8; --violet:#A855F7; --cyan:#39D9FF; --gold:#FFC94A;
  }
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{
    background:
      radial-gradient(1100px 520px at 12% -8%, rgba(168,85,247,.20), transparent 60%),
      radial-gradient(900px 480px at 88% -12%, rgba(255,61,200,.16), transparent 60%),
      radial-gradient(900px 600px at 50% 115%, rgba(57,217,255,.10), transparent 60%),
      var(--bg);
    color:var(--txt);
    font-family:"Segoe UI",Inter,system-ui,-apple-system,Roboto,Arial,sans-serif;
    min-height:100vh;
    padding:34px clamp(16px,4vw,56px) 80px;
  }
  header{display:flex;flex-wrap:wrap;align-items:flex-end;gap:18px;justify-content:space-between;margin:0 auto 22px;max-width:1440px}
  .brand{display:flex;align-items:center;gap:14px}
  .logo{
    font-weight:900;font-size:26px;letter-spacing:.5px;
    background:linear-gradient(92deg,#fff 30%,#FFD7F7 55%,#C77DFF 100%);
    -webkit-background-clip:text;background-clip:text;color:transparent;
  }
  .mark{width:12px;height:12px;transform:rotate(45deg);border-radius:3px;
    background:linear-gradient(135deg,var(--pink),var(--violet));box-shadow:0 0 18px rgba(255,61,200,.65)}
  h1{font-size:clamp(22px,3vw,34px);margin:2px 0 0;font-weight:800;letter-spacing:-.4px}
  .sub{color:var(--dim);font-size:14px;margin:6px 0 0;max-width:620px;line-height:1.5}
  .stats{display:flex;gap:10px;flex-wrap:wrap}
  .stat{border:1px solid var(--line);background:rgba(255,255,255,.03);border-radius:14px;padding:10px 16px;text-align:center;min-width:86px}
  .stat b{display:block;font-size:19px}
  .stat span{font-size:11px;color:var(--dim);letter-spacing:.4px;text-transform:uppercase}
  .filters{display:flex;gap:8px;overflow-x:auto;padding:6px 0 18px;margin:0 auto;max-width:1440px;scrollbar-width:none}
  .filters::-webkit-scrollbar{display:none}
  .chip{
    border:1px solid var(--line);background:rgba(255,255,255,.04);color:var(--txt);
    padding:9px 17px;border-radius:999px;font-size:13.5px;cursor:pointer;white-space:nowrap;
    transition:.2s;
  }
  .chip:hover{background:rgba(255,255,255,.08)}
  .chip.on{background:linear-gradient(120deg,rgba(255,61,200,.26),rgba(168,85,247,.30));border-color:rgba(255,61,200,.55);box-shadow:0 0 24px rgba(168,85,247,.22) inset}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px;max-width:1440px;margin:0 auto}
  .card{
    position:relative;border:1px solid var(--line);border-radius:20px;overflow:hidden;
    background:linear-gradient(180deg,#171228 0%,#100C1E 100%);
    cursor:pointer;transition:transform .22s,border-color .22s,box-shadow .22s;
  }
  .card:hover{transform:translateY(-3px);border-color:rgba(199,125,255,.55);box-shadow:0 16px 40px rgba(0,0,0,.45),0 0 0 1px rgba(199,125,255,.18)}
  .thumb{position:relative;aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;background:radial-gradient(75% 75% at 50% 42%,#1A1430 0%,#0C0918 100%)}
  .thumb img{width:100%;height:100%;object-fit:contain;display:block}
  .rare{
    position:absolute;top:10px;left:10px;font-size:10px;letter-spacing:.7px;text-transform:uppercase;
    padding:4px 9px;border-radius:999px;font-weight:700;backdrop-filter:blur(6px);
  }
  .rare.legendary{color:#FFE2A6;background:rgba(255,201,74,.14);border:1px solid rgba(255,201,74,.45)}
  .rare.premium{color:#E5CCFF;background:rgba(199,125,255,.14);border:1px solid rgba(199,125,255,.42)}
  .rare.mini{color:#B9F2FF;background:rgba(57,217,255,.12);border:1px solid rgba(57,217,255,.35)}
  .body{padding:12px 14px 14px}
  .name{font-weight:700;font-size:15px;letter-spacing:-.1px}
  .meta{display:flex;align-items:center;justify-content:space-between;margin-top:7px;font-size:12.5px;color:var(--dim)}
  .coin{display:inline-flex;align-items:center;gap:6px;color:#FFE2A6;font-weight:700}
  .coin i{width:13px;height:13px;border-radius:50%;display:inline-block;
    background:radial-gradient(circle at 35% 30%,#FFF0B8,#FFC94A 55%,#C98A12);
    box-shadow:0 0 8px rgba(255,201,74,.55)}
  .dur{color:#8F87AB}
  .coll{position:absolute;top:10px;right:10px;font-size:10px;color:#CFC6E8;background:rgba(8,6,15,.55);border:1px solid var(--line);
    padding:4px 9px;border-radius:999px;backdrop-filter:blur(6px)}
  .backdrop{position:fixed;inset:0;background:rgba(5,3,12,.72);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:22px;z-index:20}
  .backdrop.open{display:flex}
  .modal{
    width:min(880px,100%);max-height:92vh;overflow:auto;border-radius:24px;border:1px solid rgba(199,125,255,.30);
    background:linear-gradient(180deg,#17122A,#0C0918);box-shadow:0 40px 120px rgba(0,0,0,.6);
    display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);position:relative;
  }
  .modal .hero{position:relative;background:radial-gradient(70% 70% at 50% 45%,#1C1535,#0A0714);min-height:320px;display:flex;align-items:center;justify-content:center;padding:18px}
  .modal .hero img{width:100%;height:100%;max-height:420px;object-fit:contain}
  .modal .info{padding:26px 26px 24px}
  .modal .info h2{margin:0 0 4px;font-size:26px;letter-spacing:-.4px}
  .modal .info .en{color:var(--dim);font-size:13px;margin-bottom:12px}
  .row{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}
  .tag{font-size:11px;padding:5px 10px;border-radius:999px;border:1px solid var(--line);color:#D8D0EE;background:rgba(255,255,255,.03)}
  .tag.gold{color:#FFE2A6;border-color:rgba(255,201,74,.45);background:rgba(255,201,74,.10)}
  .section{margin:16px 0 0}
  .section h3{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#9F94C0;margin:0 0 8px}
  .section p{margin:0;font-size:13.5px;line-height:1.55;color:#DCD5F0}
  .anim{list-style:none;padding:0;margin:0;display:grid;gap:8px}
  .anim li{font-size:12.8px;line-height:1.45;color:#D3CBEA;border-left:2px solid rgba(199,125,255,.45);padding:2px 0 2px 10px}
  .anim b{color:#fff;font-weight:600}
  .file{font-family:ui-monospace,Consolas,monospace;font-size:12px;color:#B9AEDB;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:8px;padding:6px 9px;display:inline-block;margin-top:4px}
  .sound{display:flex;gap:10px;align-items:flex-start;margin-top:2px;font-size:13px;color:#DCD5F0;line-height:1.5}
  .sound .wave{flex:0 0 auto;width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,rgba(255,61,200,.18),rgba(168,85,247,.24));border:1px solid rgba(199,125,255,.35);display:flex;align-items:center;justify-content:center;color:#E9D9FF;font-size:15px}
  .close{
    position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:1px solid var(--line);
    background:rgba(10,7,20,.6);color:#fff;font-size:17px;cursor:pointer;backdrop-filter:blur(8px);z-index:2
  }
  .close:hover{background:rgba(255,61,200,.18)}
  @media (max-width:820px){
    .modal{grid-template-columns:1fr}
    .modal .hero{min-height:240px;max-height:300px}
  }
  footer{max-width:1440px;margin:34px auto 0;color:#7E759B;font-size:12.5px;line-height:1.6;border-top:1px solid var(--line);padding-top:14px}
</style>
</head>
<body>
<header>
  <div>
    <div class="brand"><span class="mark"></span><span class="logo">SIGO</span></div>
    <h1>Original Gifts — Koleksiyon</h1>
    <p class="sub">18 özgün dijital hediye. Şeffaf PNG/WebP, kare kompozisyon, neon sinematik 3D dil. Kartlara tıklayarak tasarım ve animasyon senaryosunu inceleyin.</p>
  </div>
  <div class="stats">
    <div class="stat"><b id="statCount">18</b><span>Hediye</span></div>
    <div class="stat"><b>7</b><span>Koleksiyon</span></div>
    <div class="stat"><b>1024²</b><span>Master</span></div>
  </div>
</header>

<div class="filters" id="filters"></div>
<div class="grid" id="grid"></div>

<div class="backdrop" id="backdrop">
  <div class="modal" id="modal" role="dialog" aria-modal="true"></div>
</div>

<footer>
  SIGO Original Gifts v1.0 · Görseller yapay zekâ ile üretilmiş statik render'lardır; animasyon dosyaları (Rive/Lottie) ve ses dosyaları ayrı üretim adımıdır.
  Dosya standardı: <span style="font-family:ui-monospace,Consolas,monospace">sigo_gift_&lt;id&gt;.png</span> · PNG 1024² RGBA · WebP 512² · Thumb 256².
</footer>

<script>
const DATA = __DATA__;
const rarLabel = {mini:'Mini', premium:'Premium', legendary:'Efsanevi'};
const filters = ['Tümü', ...new Set(DATA.gifts.map(g=>g.collection))];
let active = 'Tümü';

const fEl = document.getElementById('filters');
const gEl = document.getElementById('grid');
const backdrop = document.getElementById('backdrop');
const modal = document.getElementById('modal');

function render(){
  fEl.innerHTML = filters.map(f=>`<button class="chip ${f===active?'on':''}" data-f="${f}">${f}</button>`).join('');
  const list = DATA.gifts.filter(g=> active==='Tümü' || g.collection===active);
  gEl.innerHTML = list.map(g=>`
    <div class="card" data-id="${g.id}">
      <div class="thumb">
        <img src="thumbs/${g.file.replace('.png','.webp')}" alt="${g.name}" loading="lazy">
        <span class="rare ${g.rarity}">${rarLabel[g.rarity]}</span>
        <span class="coll">${g.collection}</span>
      </div>
      <div class="body">
        <div class="name">${g.name}</div>
        <div class="meta">
          <span class="coin"><i></i>${g.coin_price.toLocaleString('tr-TR')}</span>
          <span class="dur">${g.duration_s.toFixed(1).replace('.',',')} sn</span>
        </div>
      </div>
    </div>`).join('');
  document.getElementById('statCount').textContent = list.length;
}

fEl.addEventListener('click', e=>{
  const b = e.target.closest('.chip'); if(!b) return;
  active = b.dataset.f; render();
});

gEl.addEventListener('click', e=>{
  const c = e.target.closest('.card'); if(!c) return;
  open(c.dataset.id);
});

function open(id){
  const g = DATA.gifts.find(x=>x.id===id);
  modal.innerHTML = `
    <div class="hero">
      <img src="png/${g.file}" alt="${g.name}">
      <button class="close" aria-label="Kapat">✕</button>
    </div>
    <div class="info">
      <h2>${g.name}</h2>
      <div class="en">${g.name_en} · <span style="font-family:ui-monospace,Consolas,monospace">${g.id}</span></div>
      <div class="row">
        <span class="tag gold">${rarLabel[g.rarity]}</span>
        <span class="tag">${g.collection}</span>
        <span class="tag">${g.coin_price.toLocaleString('tr-TR')} coin</span>
        <span class="tag">${g.duration_s.toFixed(1).replace('.',',')} sn</span>
      </div>
      <div class="section">
        <h3>Özgün tasarım</h3>
        <p>${g.design}</p>
      </div>
      <div class="section">
        <h3>Animasyon senaryosu</h3>
        <ul class="anim">
          <li><b>Giriş</b> — ${g.animation.intro}</li>
          <li><b>Ana hareket</b> — ${g.animation.main}</li>
          <li><b>Parçacıklar</b> — ${g.animation.particles}</li>
          <li><b>Çıkış</b> — ${g.animation.outro}</li>
        </ul>
      </div>
      <div class="section">
        <h3>Ses efekti</h3>
        <div class="sound"><span class="wave">♪</span><span>${g.animation.sound}<br><span style="color:#9F94C0;font-size:11.5px;font-family:ui-monospace,Consolas,monospace">${g.animation.sound_file}</span></span></div>
      </div>
      <div class="section">
        <h3>Dosya</h3>
        <span class="file">${g.file}</span>
        <div style="color:#9F94C0;font-size:11.5px;margin-top:7px">PNG 1024×1024 RGBA · WebP 512×512 · Thumb 256×256 · şeffaf alfa · kare</div>
      </div>
    </div>`;
  backdrop.classList.add('open');
  modal.querySelector('.close').onclick = close;
}
function close(){ backdrop.classList.remove('open'); }
backdrop.addEventListener('click', e=>{ if(e.target===backdrop) close(); });
document.addEventListener('keydown', e=>{ if(e.key==='Escape') close(); });

render();
const initial = decodeURIComponent(location.hash.replace('#',''));
if (initial && DATA.gifts.some(g=>g.id===initial)) open(initial);
</script>
</body>
</html>"""

html = html.replace("__DATA__", payload)
open("assets/sigo-gifts/index.html", "w", encoding="utf-8").write(html)
print("written", round(len(html) / 1024), "KB")
