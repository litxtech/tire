/* eslint-disable */
// Static contract test for the Sigo Agency module.
//
// It does not replace the Postgres harness or a device run. It catches the
// regressions that typecheck cannot see: a mobile screen calling an RPC that no
// migration defines, a route pushed from one screen that has no file, a
// capability matrix drifting away from the SQL role gates, missing translation
// keys, or a policy link that points at a page the website does not ship.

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

const appRoot = path.join(__dirname, '..');
const repoRoot = path.join(appRoot, '..');
const agencyDir = path.join(appRoot, 'src/app/agency');
const agencyFeature = path.join(appRoot, 'src/features/agency');
const migrations = [
  '20270119100000_agency_schema.sql',
  '20270119100100_agency_core_functions.sql',
  '20270119100200_agency_user_functions.sql',
  '20270119100300_agency_admin_functions.sql',
  '20270119100400_agency_policy_seed.sql',
  '20270119100500_agency_dashboard_volatile.sql',
  '20270119100600_agency_contact_email_nullable.sql',
  '20270121100000_agency_governance.sql',
  '20270122100000_agency_earnings_summary.sql',
  '20270123100000_agency_invite_candidates.sql',
  '20270218160000_agency_integrity_fixes.sql',
  '20270228440000_agency_net_basis.sql',
  '20270228450000_agency_verification_flow.sql',
  '20270228460000_agency_backfill_attribution.sql',
  '20270228840000_agency_live_creator_tracking.sql',
  '20270228850000_agency_portal.sql',
  '20270228860000_crypto_payout_rail.sql',
  '20270228930000_agency_verification_auto.sql',
  '20270521000000_agency_power_member_insights.sql',
];

let checks = 0;
const failures = [];
function check(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}
function read(file) {
  return fs.readFileSync(file, 'utf8');
}
function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// ------------------------------------------------------------------ screens
const EXPECTED_SCREENS = [
  '_layout.tsx',
  'index.tsx',
  'apply.tsx',
  'status.tsx',
  'dashboard.tsx',
  'team.tsx',
  'creators.tsx',
  'codes.tsx',
  'campaigns.tsx',
  'performance.tsx',
  'wallet.tsx',
  'ledger.tsx',
  'payouts.tsx',
  'settings.tsx',
  'agreements.tsx',
  'notifications.tsx',
  'creator.tsx',
  'live.tsx',
  'login.tsx',
  'contact.tsx',
];
for (const file of EXPECTED_SCREENS) {
  check(fs.existsSync(path.join(agencyDir, file)), `missing agency screen ${file}`);
}

// Ajans doğrulama sistemi kaldırıldı (26 Aralık 2026): ajans tarafında ne
// doğrulama ekranı ne de "talep gönder" düğmesi olabilir. Yönetici başvuruyu
// onayladığında ajans sunucu tarafında zaten 'verified' doğar.
check(!fs.existsSync(path.join(agencyDir, 'verification.tsx')),
  'agency verification screen must stay removed');
check(!/['"]\/agency\/verification['"]/.test(
  walk(agencyDir).concat(walk(agencyFeature)).filter((f) => /\.tsx?$/.test(f)).map(read).join('\n')
), 'no agency screen may link to the removed verification route');

const appRoutes = new Set(
  walk(path.join(appRoot, 'src/app'))
    .filter((file) => file.endsWith('.tsx') || file.endsWith('.ts'))
    .map((file) => {
      const rel = path.relative(path.join(appRoot, 'src/app'), file).replace(/\\/g, '/');
      return '/' + rel.replace(/\.tsx?$/, '').replace(/\/index$/, '').replace(/^\([^)]+\)\//, '');
    })
);

const sourceFiles = walk(agencyDir).filter((file) => /\.tsx?$/.test(file));
const agencySource = sourceFiles.map(read).join('\n') + '\n' + walk(agencyFeature).map(read).join('\n');

// --------------------------------------------------------------- navigation
const routeRefs = new Set();
for (const match of agencySource.matchAll(/['"](\/(?:agency|earnings)(?:\/[^'"?]*)?)['"]/g)) {
  routeRefs.add(match[1]);
}
for (const route of routeRefs) {
  const base = route.split('?')[0].replace(/\/$/, '') || '/';
  check(
    appRoutes.has(base),
    `route ${route} is pushed from the agency module but no screen resolves it`
  );
}

// -------------------------------------------------------------------- RPCs
const sql = migrations.map((name) => read(path.join(repoRoot, 'supabase/migrations', name))).join('\n');
const definedRpc = new Set(
  [...sql.matchAll(/create\s+or\s+replace\s+function\s+public\.(agency_[a-z0-9_]+)/gi)].map((m) =>
    m[1].toLowerCase()
  )
);
const apiSource = read(path.join(agencyFeature, 'api.ts'));
const usedRpc = new Set(
  [...apiSource.matchAll(/rpc\(\s*['"]([a-z0-9_]+)['"]/g)].map((m) => m[1].toLowerCase())
);
check(usedRpc.size >= 15, `expected the agency api to wrap many RPCs, found ${usedRpc.size}`);
for (const name of usedRpc) {
  check(definedRpc.has(name), `mobile calls ${name}() but no agency migration defines it`);
}
for (const name of ['agency_me', 'agency_dashboard', 'agency_creator_dashboard', 'agency_request_payout']) {
  check(definedRpc.has(name), `core RPC ${name}() is missing from the migration set`);
}

// ------------------------------------------------------- role gates in SQL
function functionChunk(name) {
  const marker = new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\(`, 'i');
  const start = sql.search(marker);
  if (start < 0) return '';
  const next = sql.slice(start + 10).search(/create\s+or\s+replace\s+function\s+public\./i);
  return next < 0 ? sql.slice(start) : sql.slice(start, start + 10 + next);
}
function gateRoles(name) {
  const chunk = functionChunk(name);
  const roles = new Set();
  for (const match of chunk.matchAll(/agency_require_member\([^;]*?array\[([^\]]*)\]/gi)) {
    for (const role of match[1].matchAll(/'([a-z]+)'/g)) roles.add(role[1]);
  }
  return [...roles].sort();
}
const GATES = {
  agency_dashboard: ['admin', 'finance', 'manager', 'owner', 'viewer'],
  agency_team: ['admin', 'finance', 'manager', 'owner', 'viewer'],
  agency_create_code: ['admin', 'manager', 'owner'],
  agency_create_campaign: ['admin', 'manager', 'owner'],
  agency_creator_invite: ['admin', 'manager', 'owner'],
  agency_wallet: ['admin', 'finance', 'owner', 'viewer'],
  agency_request_payout: ['admin', 'finance', 'owner'],
  agency_update_settings: ['admin', 'owner'],
  agency_accept_agreement: ['admin', 'finance', 'manager', 'owner', 'viewer'],
};
for (const [name, expected] of Object.entries(GATES)) {
  const actual = gateRoles(name);
  check(
    actual.length > 0,
    `${name}() has no role gate; a security-definer RPC must always check membership`
  );
  check(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${name}() gate drifted: expected [${expected}], found [${actual}]`
  );
}

// ------------------------------------------------------- mobile capability map
const { capabilitiesFor } = require('../src/features/agency/labels.ts');
const expectedCapabilities = {
  owner: {
    viewDashboard: true, viewTeam: true, viewCodes: true, viewCampaigns: true,
    manageTeam: true, manageCreators: true, manageCodes: true, viewFinance: true,
    managePayouts: true, manageSettings: true, viewAgreements: true, viewSettings: true,
  },
  manager: {
    viewDashboard: true, viewTeam: true, viewCodes: true, viewCampaigns: true,
    manageTeam: false, manageCreators: true, manageCodes: true, viewFinance: false,
    managePayouts: false, manageSettings: false, viewAgreements: true, viewSettings: false,
  },
  finance: {
    viewDashboard: true, viewTeam: true, viewCodes: true, viewCampaigns: true,
    manageTeam: false, manageCreators: false, manageCodes: false, viewFinance: true,
    managePayouts: true, manageSettings: false, viewAgreements: true, viewSettings: false,
  },
  representative: {
    viewDashboard: false, viewTeam: false, viewCodes: true, viewCampaigns: true,
    manageTeam: false, manageCreators: false, manageCodes: false, viewFinance: false,
    managePayouts: false, manageSettings: false, viewAgreements: true, viewSettings: false,
  },
  viewer: {
    viewDashboard: true, viewTeam: true, viewCodes: true, viewCampaigns: true,
    manageTeam: false, manageCreators: false, manageCodes: false, viewFinance: true,
    managePayouts: false, manageSettings: false, viewAgreements: true, viewSettings: true,
  },
};
for (const [role, expected] of Object.entries(expectedCapabilities)) {
  check(
    JSON.stringify(capabilitiesFor(role)) === JSON.stringify(expected),
    `capabilitiesFor(${role}) does not match the server role matrix`
  );
}
check(
  Object.values(capabilitiesFor(null)).every((value) => value === false),
  'a user without an agency role must have no agency capabilities'
);

// -------------------------------------------------------------- translations
const { tr } = require('../src/i18n/tr.ts');
const { en } = require('../src/i18n/en.ts');
const staticKeys = new Set();
for (const match of agencySource.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) staticKeys.add(match[1]);
check(staticKeys.size > 100, `expected many static agency keys, found ${staticKeys.size}`);
for (const key of staticKeys) {
  check(tr[key] !== undefined, `translation key ${key} is missing from tr.ts`);
  check(en[key] !== undefined, `translation key ${key} is missing from en.ts`);
}
for (const key of Object.keys(tr).filter((key) => key.startsWith('agency.'))) {
  check(en[key] !== undefined, `agency key ${key} has no English translation`);
}
const labelMaps = require('../src/features/agency/labels.ts');
for (const [name, map] of Object.entries(labelMaps)) {
  if (!name.endsWith('_KEYS') || !map || typeof map !== 'object') continue;
  for (const [value, key] of Object.entries(map)) {
    check(
      typeof key === 'string' && tr[key] !== undefined && en[key] !== undefined,
      `${name}.${value} points at missing translation key ${key}`
    );
  }
}

// ----------------------------------------------------------------- policy URL
const { AGENCY_POLICY_URL } = require('../src/features/agency/links.ts');
check(
  AGENCY_POLICY_URL === 'https://sigochat.com/legal/agency',
  `policy URL drifted: ${AGENCY_POLICY_URL}`
);
const policyFile = path.join(repoRoot, 'sigo-web/public/legal/agency.html');
check(fs.existsSync(policyFile), 'website policy page public/legal/agency.html is missing');
if (fs.existsSync(policyFile)) {
  const policy = read(policyFile);
  for (const id of ['eligibility', 'roles', 'commissions', 'payouts', 'data', 'enforcement']) {
    check(policy.includes(`id="${id}"`), `policy page is missing section #${id}`);
  }
  check(
    policy.includes('https://sigochat.com/legal/agency'),
    'policy page canonical URL does not match the app link'
  );
}

// ---------------------------------------------------------------- outcome
if (failures.length) {
  console.error(`Agency contract test failed (${failures.length} of ${checks}):`);
  for (const failure of failures) console.error(`  FAIL ${failure}`);
  process.exit(1);
}
console.log(`Agency contract test passed: ${checks} checks`);
