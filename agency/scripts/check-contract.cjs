#!/usr/bin/env node
/**
 * Sigo Ajans Portalı (agency/) — statik sözleşme doğrulama betiği.
 *
 * Sunucuya (Supabase) bağlanmadan, kaynak dosyalar ile migration'lar arasındaki
 * sözleşmeyi doğrular:
 *   1. Zorunlu dosyalar ve sayfalar mevcut mu?
 *   2. SPA'dan çağrılan her RPC migration'larda `function public.<ad>` olarak var mı?
 *   3. İletişim katmanı migration'ı kayıtlı ve yetkilendirmeleri yerinde mi?
 *   4. Güvenlik: istemcide service_role anahtarı yok, CSP/başlıklar, robots noindex.
 *   5. Kimlik doğrulama akışı: e-posta + şifre, OTP doğrulama, şifre sıfırlama.
 *   6. Web yetenek matrisi mobil uygulamadaki matrisle birebir aynı mı?
 *   7. Rotalar, gezinme bağlantıları ve ajans politikası URL'i tutarlı mı?
 *   8. styles.css, kaynakta kullanılan tüm sınıf belirteçlerini kapsıyor mu?
 *
 * Kullanım: node scripts/check-contract.cjs
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REPO = path.resolve(ROOT, '..');
const SRC = path.join(ROOT, 'src');
const MIGRATIONS = path.join(REPO, 'supabase', 'migrations');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    failures.push(detail ? `${name} — ${detail}` : name);
  }
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.test(entry.name)) out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 0) Dosya toplama
// ---------------------------------------------------------------------------
const srcFiles = walk(SRC, /\.(tsx|ts)$/);
const srcAll = srcFiles.map(read).join('\n');
const migrationFiles = fs
  .readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .map((f) => path.join(MIGRATIONS, f));
const migrationsAll = migrationFiles.map(read).join('\n');

// ---------------------------------------------------------------------------
// 1) Zorunlu dosyalar
// ---------------------------------------------------------------------------
const REQUIRED_FILES = [
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
  'worker.js',
  'wrangler.agency.toml',
  'scripts/check-contract.cjs',
  'src/main.tsx',
  'src/App.tsx',
  'src/styles.css',
  'src/lib/supabase.ts',
  'src/lib/rpc.ts',
  'src/lib/api.ts',
  'src/lib/types.ts',
  'src/lib/labels.ts',
  'src/lib/format.ts',
  'src/lib/hooks.ts',
  'src/lib/theme.ts',
  'src/lib/countries.ts',
  'src/lib/documents.ts',
  'src/auth/AuthProvider.tsx',
  'src/components/Shell.tsx',
  'src/components/ui.tsx',
  'src/components/Layouts.tsx',
  'src/components/ThemeToggle.tsx',
  'src/components/UserSearch.tsx',
  'src/components/icons.tsx',
];
for (const rel of REQUIRED_FILES) {
  check(`dosya:${rel}`, fs.existsSync(path.join(ROOT, rel)));
}

// ---------------------------------------------------------------------------
// 2) Sayfalar
// ---------------------------------------------------------------------------
const PAGES = [
  'Agreements',
  'Applications',
  'Campaigns',
  'Codes',
  'Contact',
  'Creators',
  'Earnings',
  'Forgot',
  'Live',
  'Login',
  'Notifications',
  'Onboarding',
  'Overview',
  'Payouts',
  'Performance',
  'Reset',
  'Settings',
  'Signup',
  'Team',
  'Verification',
  'VerifyOtp',
  'Wallet',
];
for (const page of PAGES) {
  const file = path.join(SRC, 'pages', `${page}.tsx`);
  check(`sayfa:${page}`, fs.existsSync(file));
  if (fs.existsSync(file)) {
    const content = read(file);
    check(`sayfa-export:${page}`, /export\s+default\s+function/.test(content) || /export\s+default\s+\w+/.test(content));
  }
}

// App.tsx her sayfayı içe aktarıp rotada kullanmalı (Contact bileşen adıyla kullanılır, Agreement vb.)
const appSrc = read(path.join(SRC, 'App.tsx'));
for (const page of PAGES) {
  if (page === 'Contact') {
    check('app-import:Contact', /import\s+Contact\s+from\s+'\.\/pages\/Contact'/.test(appSrc));
    continue;
  }
  const importRe = new RegExp(`import\\s+${page}\\s+from\\s+'\\./pages/${page}'`);
  check(`app-import:${page}`, importRe.test(appSrc));
}

// ---------------------------------------------------------------------------
// 3) RPC çağrıları ↔ migration fonksiyonları
// ---------------------------------------------------------------------------
const rpcNames = new Set();
for (const file of srcFiles) {
  // rpc.ts yardımcı katmanı tarayıcısızdır; RPC adları api.ts ve sayfalardan gelir.
  if (file.endsWith(path.join('lib', 'rpc.ts'))) continue;
  const content = read(file);
  const callRe = /\brpc\b/g;
  let m;
  while ((m = callRe.exec(content))) {
    const slice = content.slice(m.index, m.index + 400);
    // Çağrı biçimi: rpc<T>('agency_ad', {...}) veya rpc('agency_ad', {...})
    const name = slice.match(/^rpc\s*(?:<[\s\S]*?>\s*)?\(\s*['"]([a-z][a-z0-9_]+)['"]/);
    if (name) rpcNames.add(name[1]);
  }
}
check('rpc:sayisi', rpcNames.size >= 40, `bulunan=${rpcNames.size}`);

// Tablo/oturum adları RPC değildir.
const NON_RPC = new Set(['agency_live_feed']);
for (const name of [...rpcNames].sort()) {
  if (NON_RPC.has(name)) continue;
  const fnRe = new RegExp(`function\\s+public\\.${name}\\s*\\(`);
  check(`rpc:migration:${name}`, fnRe.test(migrationsAll));
}

// Kritik RPC'ler mutlaka istemci tarafından çağrılmalı.
const MUST_CALL = [
  'agency_me',
  'agency_apply',
  'agency_withdraw_application',
  'agency_dashboard',
  'agency_team',
  'agency_invite_member',
  'agency_invite_candidates',
  'agency_respond_member',
  'agency_update_member',
  'agency_campaigns',
  'agency_create_campaign',
  'agency_update_campaign',
  'agency_codes',
  'agency_create_code',
  'agency_update_code',
  'agency_attributions',
  'agency_wallet',
  'agency_ledger',
  'agency_payout_profiles',
  'agency_save_payout_profile',
  'agency_remove_payout_profile',
  'agency_verification_overview',
  'agency_register_document',
  'agency_delete_document',
  'agency_submit_verification',
  'agency_request_payout',
  'agency_payouts',
  'agency_cancel_payout',
  'agency_settings_for',
  'agency_update_settings',
  'agency_agreements_for',
  'agency_accept_agreement',
  'agency_notifications',
  'agency_notifications_read',
  'agency_creator_invite',
  'agency_creator_respond',
  'agency_creator_memberships_list',
  'agency_creator_plans',
  'agency_creator_update',
  'agency_earnings_summary',
  'agency_report',
  'agency_live_monitor',
  'agency_creator_earnings_breakdown',
  'agency_join_requests_v2',
  'agency_join_decide',
  'agency_contact_request_submit',
  'agency_contact_requests',
  'crypto_payout_status',
  'is_username_available',
];
for (const name of MUST_CALL) {
  check(`rpc:kullaniliyor:${name}`, rpcNames.has(name));
}

// Hiçbir sayfa doğrudan service role / admin RPC çağırmamalı.
for (const name of rpcNames) {
  if (name.startsWith('admin_')) check(`rpc:admin-yasak:${name}`, false, 'web istemcisi admin_* RPC çağıramaz');
}

// ---------------------------------------------------------------------------
// 4) İletişim katmanı migration'ı
// ---------------------------------------------------------------------------
const portalFile = path.join(MIGRATIONS, '20270228850000_agency_portal.sql');
check('migration:portal-dosya', fs.existsSync(portalFile));
if (fs.existsSync(portalFile)) {
  const portal = read(portalFile);
  for (const fn of [
    'agency_contact_request_submit',
    'agency_contact_requests',
    'admin_agency_contact_requests',
    'admin_agency_contact_request_update',
    'agency_contact_request_json',
  ]) {
    check(`portal:fn:${fn}`, new RegExp(`function\\s+public\\.${fn}\\s*\\(`).test(portal));
  }
  check('portal:kayit', /insert\s+into\s+supabase_migrations\.schema_migrations[\s\S]*'20270228850000'/.test(portal));
  check('portal:kayit-ad', /'20270228850000'\s*,\s*'agency_portal'/.test(portal));
  check('portal:revoke-public', /revoke\s+all\s+on\s+function\s+public\.agency_contact_request_submit[\s\S]*from\s+public/.test(portal));
  check('portal:grant-authenticated', /grant\s+execute\s+on\s+function\s+public\.agency_contact_request_submit[\s\S]*to\s+authenticated/.test(portal));
  check('portal:rate-limit', /contact_rate_limited/.test(portal) && /54000/.test(portal));
  check('portal:kategori-kisiti', /invalid_category/.test(portal));
  check('portal:konu-kisiti', /invalid_subject/.test(portal));
  check('portal:mesaj-kisiti', /invalid_message/.test(portal));
  check('portal:silme-yok', !/delete\s+from\s+(public\.)?agency_contact_requests/i.test(portal));
}

const liveFile = path.join(MIGRATIONS, '20270228840000_agency_live_creator_tracking.sql');
check('migration:live-dosya', fs.existsSync(liveFile));

// ---------------------------------------------------------------------------
// 5) Güvenlik
// ---------------------------------------------------------------------------
check('guvenlik:service-role-yok', !/service_role/i.test(srcAll));
check('guvenlik:worker-service-role-yok', !/service_role/i.test(read(path.join(ROOT, 'worker.js'))));
const wrangler = read(path.join(ROOT, 'wrangler.agency.toml'));
check('guvenlik:wrangler-service-role-yok', !/service_role|SERVICE_ROLE/i.test(wrangler));
check('guvenlik:wrangler-anahtar-adlari', !/secret_key|secret-key/i.test(wrangler));
check('wrangler:isim', /name\s*=\s*"sigo-agency"/.test(wrangler));
check('wrangler:domain', /pattern\s*=\s*"agency\.sigochat\.com"/.test(wrangler) && /custom_domain\s*=\s*true/.test(wrangler));
check('wrangler:assets', /directory\s*=\s*"\.\/dist"/.test(wrangler) && /run_worker_first\s*=\s*true/.test(wrangler));
check('wrangler:preview-kapali', /workers_dev\s*=\s*false/.test(wrangler) && /preview_urls\s*=\s*false/.test(wrangler));

const worker = read(path.join(ROOT, 'worker.js'));
check('worker:csp-connect', /connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/.test(worker));
check('worker:csp-script-self', /script-src 'self'/.test(worker) && !/unsafe-eval/.test(worker));
check('worker:csp-frame', /frame-ancestors 'none'/.test(worker));
check('worker:noindex', /X-Robots-Tag[\s\S]{0,80}noindex/.test(worker));
check('worker:x-frame', /'X-Frame-Options':\s*'DENY'/.test(worker));
check('worker:hsts', /Strict-Transport-Security/.test(worker));
check('worker:robots', /\/robots\.txt/.test(worker) && /Disallow: \//.test(worker));
check('worker:spa-fallback', /index\.html|'\/'/.test(worker) && /isSpaRoute/.test(worker));
check('worker:sadece-get-head', /request\.method !== 'GET' && request\.method !== 'HEAD'/.test(worker));

const indexHtml = read(path.join(ROOT, 'index.html'));
check('index:lang-tr', /<html[^>]+lang="tr"/.test(indexHtml));
check('index:noindex', /noindex/.test(indexHtml));
check('index:theme-color', /theme-color/.test(indexHtml));
check('index:main-giris', /src="\/src\/main\.tsx"/.test(indexHtml));

const supabaseSrc = read(path.join(SRC, 'lib', 'supabase.ts'));
check('supabase:env-url', /import\.meta\.env\.VITE_SUPABASE_URL/.test(supabaseSrc));
check('supabase:env-anon', /import\.meta\.env\.VITE_SUPABASE_ANON_KEY/.test(supabaseSrc));
check('supabase:oturum-saklama', /persistSession|localStorage/.test(supabaseSrc) || /createClient\(\s*url\s*,\s*key/.test(supabaseSrc));
check('supabase:e-posta-sifre', /signInWithPassword/.test(srcAll));
check('supabase:kayit-metadata', /signUp\(\s*\{[\s\S]{0,400}(username|birth_date|country_code|language)/.test(srcAll));
check('supabase:otp-dogrulama', /verifyOtp\(\s*\{[\s\S]{0,120}type:\s*mode/.test(srcAll) || /verifyOtp\(\s*\{[\s\S]{0,120}type:\s*'(?:signup|recovery)'/.test(srcAll));
const verifyOtpSrc = fs.existsSync(path.join(SRC, 'pages', 'VerifyOtp.tsx')) ? read(path.join(SRC, 'pages', 'VerifyOtp.tsx')) : '';
check('supabase:otp-signup', verifyOtpSrc.includes("'signup'") && /type:\s*mode/.test(verifyOtpSrc));
check('supabase:otp-recovery', verifyOtpSrc.includes("'recovery'") && /type:\s*mode/.test(verifyOtpSrc));
check('supabase:otp-6-hane', /length\s*!==\s*6/.test(verifyOtpSrc) && /maxLength=\{?6\}?/.test(verifyOtpSrc));
check('supabase:otp-yeniden-gonder', /auth\.resend\(\s*\{[\s\S]{0,80}type:\s*'signup'/.test(verifyOtpSrc));
check('supabase:sifre-sifirlama', /resetPasswordForEmail/.test(srcAll));
check('supabase:sifre-guncelleme', /updateUser\(\s*\{[^}]*password/.test(srcAll));
check('supabase:cikis', /signOut\(/.test(srcAll));
check('supabase:sadece-https', !/http:\/\/(?!localhost)/.test(read(path.join(SRC, 'lib', 'supabase.ts'))));

// RPC hata anahtarları Türkçe mesaj sözlüğünde karşılanmalı.
const rpcSrc = read(path.join(SRC, 'lib', 'rpc.ts'));
for (const code of [
  'invalid_category',
  'invalid_subject',
  'invalid_message',
  'contact_rate_limited',
  'contact_request_not_found',
  'owner_only',
  'payout_profile_exists',
  'below_minimum_payout',
  'insufficient_available_balance',
  'duplicate',
  'crypto_payouts_disabled',
  'crypto_country_not_supported',
  'invalid_crypto_asset',
  'invalid_crypto_network',
  'invalid_crypto_address',
  'crypto_address_confirm_required',
]) {
  check(`rpc-hata-mesaji:${code}`, rpcSrc.includes(code));
}

// ---------------------------------------------------------------------------
// 6) Yetenek matrisi: web ↔ mobil
// ---------------------------------------------------------------------------
function extractCaps(file) {
  const src = read(file);
  const start = src.indexOf('export function capabilitiesFor');
  if (start < 0) return null;
  const retIdx = src.indexOf('return {', start);
  const endIdx = src.indexOf('};', retIdx);
  const block = src.slice(retIdx + 'return {'.length, endIdx);
  const pairs = {};
  const re = /(\w+)\s*:\s*([^,\n]+),?/g;
  let m;
  while ((m = re.exec(block))) pairs[m[1]] = m[2].trim();
  const evalCap = (role) => {
    const admin = role === 'owner' || role === 'admin';
    const manager = admin || role === 'manager';
    const finance = admin || role === 'finance';
    const viewer = Boolean(role) && role !== 'representative';
    const env = { admin, manager, finance, viewer, role };
    const out = {};
    for (const [k, expr] of Object.entries(pairs)) {
      // eslint-disable-next-line no-new-func
      out[k] = Boolean(new Function(...Object.keys(env), `return (${expr});`)(...Object.values(env)));
    }
    return out;
  };
  return evalCap;
}

const webCapsFile = path.join(SRC, 'lib', 'labels.ts');
const mobileCapsFile = path.join(REPO, 'app', 'src', 'features', 'agency', 'labels.ts');
check('yetenek:web-dosya', fs.existsSync(webCapsFile));
check('yetenek:mobil-dosya', fs.existsSync(mobileCapsFile));
if (fs.existsSync(webCapsFile) && fs.existsSync(mobileCapsFile)) {
  const webFn = extractCaps(webCapsFile);
  const mobileFn = extractCaps(mobileCapsFile);
  const roles = ['owner', 'admin', 'manager', 'representative', 'finance', 'viewer', null];
  for (const role of roles) {
    const a = JSON.stringify(webFn(role));
    const b = JSON.stringify(mobileFn(role));
    check(`yetenek:esit:${String(role)}`, a === b, `web=${a} mobil=${b}`);
  }
  const keys = Object.keys(webFn('owner'));
  for (const key of [
    'viewDashboard',
    'viewTeam',
    'viewCodes',
    'viewCampaigns',
    'manageTeam',
    'manageCreators',
    'manageCodes',
    'viewFinance',
    'managePayouts',
    'manageSettings',
    'viewAgreements',
    'viewSettings',
  ]) {
    check(`yetenek:anahtar:${key}`, keys.includes(key));
  }
}

// ---------------------------------------------------------------------------
// 7) Rotalar ve gezinme
// ---------------------------------------------------------------------------
const ROUTES = [
  '/login',
  '/signup',
  '/verify',
  '/forgot',
  '/reset',
  '/onboarding',
  '/contact',
  '/overview',
  '/live',
  '/performance',
  '/applications',
  '/creators',
  '/team',
  '/codes',
  '/campaigns',
  '/earnings',
  '/wallet',
  '/payouts',
  '/verification',
  '/agreements',
  '/notifications',
  '/settings',
];
for (const route of ROUTES) {
  check(`rota:${route}`, appSrc.includes(`path="${route}"`));
}

const shellSrc = read(path.join(SRC, 'components', 'Shell.tsx'));
const navTargets = [...shellSrc.matchAll(/to:\s*'(\/[a-z-]+)'/g)].map((m) => m[1]);
check('nav:bos-degil', navTargets.length >= 14, `adet=${navTargets.length}`);
for (const target of navTargets) {
  check(`nav:rota-var:${target}`, appSrc.includes(`path="${target}"`));
}
// RequireCapability ile korunan kabuk rotaları
const guarded = [...appSrc.matchAll(/<RequireCapability cap="(\w+)">/g)].map((m) => m[1]);
check('rota:yetki-korumasi', guarded.length >= 12, `adet=${guarded.length}`);
check('rota:bilinmeyen-yonlendirme', /path="\*"/.test(appSrc));
// Giriş sayfası mevcut yolu korur
check('rota:donus-yolu', /state=\{\{\s*from:/.test(appSrc));
// Varsayılan ana sayfa yönlendirmesi
check('rota:ana-sayfa', /Navigate to=\{activeAgencyId \? '\/overview' : '\/onboarding'\}/.test(appSrc));

check('politika:url', srcAll.includes('https://sigochat.com/legal/agency'));
check('marka:baslik', /Sigo Ajans/.test(shellSrc));

// Sayfalardaki tüm navigate('/...') hedefleri geçerli rota olmalı
for (const file of srcFiles) {
  const content = read(file);
  for (const m of content.matchAll(/navigate\(\s*'(\/[a-z-]+)'/g)) {
    check(`yonlendirme:${path.basename(file)}:${m[1]}`, ROUTES.includes(m[1]), 'bilinmeyen rota');
  }
  for (const m of content.matchAll(/<Link\s+to="(\/[a-z-]+)"/g)) {
    check(`baglanti:${path.basename(file)}:${m[1]}`, ROUTES.includes(m[1]), 'bilinmeyen rota');
  }
}

// ---------------------------------------------------------------------------
// 8) CSS kapsamı
// ---------------------------------------------------------------------------
const css = read(path.join(SRC, 'styles.css'));
const cssTokens = new Set();
for (const file of srcFiles) {
  const content = read(file);
  const attrRe = /className=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\})/g;
  const strRe = /className=\{(?:[^}]*?)(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;
  const collect = (raw) => {
    const s = raw.replace(/\$\{[^}]*\}/g, ' ');
    for (const t of s.split(/\s+/)) {
      if (t && /^[a-z][a-z0-9-]*$/.test(t) && !t.endsWith('-')) cssTokens.add(t);
    }
  };
  let m;
  while ((m = attrRe.exec(content))) collect(m[1] || m[2] || m[3] || '');
  while ((m = strRe.exec(content))) {
    const s = m[1] || m[2] || m[3] || '';
    if (!s.includes('${')) collect(s);
  }
}
check('css:belirtec-sayisi', cssTokens.size > 100, `adet=${cssTokens.size}`);
for (const token of [...cssTokens].sort()) {
  const re = new RegExp(`\\.${token}(?![a-zA-Z0-9_-])`);
  check(`css:kapsam:${token}`, re.test(css));
}

const DYNAMIC_CLASSES = [
  'badge-neutral',
  'badge-accent',
  'badge-success',
  'badge-warning',
  'badge-danger',
  'alert-info',
  'alert-success',
  'alert-warning',
  'alert-error',
  'tone-primary',
  'tone-success',
  'tone-warning',
  'tone-danger',
  'tone-accent',
  'conn-live',
  'conn-reconnecting',
  'conn-connecting',
  'nav-item-active',
  'chip-active',
  'shell-menu-open',
  'live-card-active',
  'check-done',
  'check-todo',
  'notif-dot-read',
  'btn-danger',
  'btn-outline',
  'btn-lg',
  'btn-sm',
  'btn-primary',
  'btn-soft',
  'btn-ghost',
  'card-body-flush',
  'card-pad',
];
for (const token of DYNAMIC_CLASSES) {
  const re = new RegExp(`\\.${token}(?![a-zA-Z0-9_-])`);
  check(`css:dinamik:${token}`, re.test(css));
}
check('css:koyu-tema', /\[data-theme='dark'\]/.test(css));
check('css:duyarli-menu', /@media\s*\(max-width:\s*980px\)/.test(css));
check('css:azaltilmis-hareket', /prefers-reduced-motion/.test(css));

// ---------------------------------------------------------------------------
// Sonuç
// ---------------------------------------------------------------------------
console.log(`RPC adedi: ${rpcNames.size}, CSS belirteci: ${cssTokens.size}, kaynak dosya: ${srcFiles.length}`);
if (failures.length) {
  console.log('\nBAŞARISIZ KONTROLLER:');
  for (const f of failures) console.log(' -', f);
}
console.log(`\nRESULT passed=${passed} failed=${failed}`);
process.exit(failed === 0 ? 0 : 1);
