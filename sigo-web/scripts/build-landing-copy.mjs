// Generates src/seo/landingCopy.mjs from the app i18n dictionaries so the
// "/sigo/*" landing pages speak the same 17 languages with the same wording
// as the Sigo app. Run from sigo-web: `node scripts/build-landing-copy.mjs`.
//
// Campaign values mirror the live referral_campaigns row used by the invite
// page (expiration_days=30, reward_hold_hours=72, min_purchase_minor=499,
// min_sale_minor=199).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appI18n = path.resolve(here, '../../app/src/i18n');
const outFile = path.resolve(here, '../src/seo/landingCopy.mjs');

const LOCALES = ['en', 'tr', 'de', 'ar', 'es', 'fa', 'fil', 'fr', 'hi', 'id', 'ja', 'ko', 'ms', 'pt', 'ru', 'th', 'zh'];
const CAMP = { days: 30, hours: 72, amount: '$4.99', amount2: '$1.99' };

function fill(v) {
  return v
    .replace(/\{days\}/g, String(CAMP.days))
    .replace(/\{hours\}/g, String(CAMP.hours))
    .replace(/\{amount2\}/g, CAMP.amount2)
    .replace(/\{amount\}/g, CAMP.amount);
}

function readValues(file, keys) {
  const s = fs.readFileSync(file, 'utf8');
  const map = {};
  for (const k of keys) {
    const prefix = "  '" + k + "': ";
    const i = s.indexOf(prefix);
    if (i < 0) throw new Error('missing ' + k + ' in ' + file);
    const j = i + prefix.length;
    if (s[j] === '"') {
      let e = j + 1;
      while (e < s.length) {
        if (s[e] === '\\') { e += 2; continue; }
        if (s[e] === '"') break;
        e++;
      }
      map[k] = JSON.parse(s.slice(j, e + 1));
    } else if (s[j] === "'") {
      let e = j + 1;
      while (e < s.length) {
        if (s[e] === '\\') { e += 2; continue; }
        if (s[e] === "'") break;
        e++;
      }
      map[k] = s.slice(j + 1, e).replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    } else {
      throw new Error('bad value ' + k + ' in ' + file);
    }
  }
  return map;
}

const KEYS = [
  'referral.invitee.title',
  'referral.invitee.body',
  'referral.invitee.howTitle',
  'referral.invitee.rule.profile',
  'referral.invitee.rule.bonus',
  'referral.web.openTitle',
  'referral.web.openApp',
  'referral.web.openHint',
  'referral.web.desktopHint',
  'referral.web.noApp',
  'referral.web.copyHint',
  'referral.web.invalidCode',
  'referral.step.purchase',
  'referral.step.sale',
  'referral.conditions.step.purchase.desc',
  'referral.conditions.step.sale.desc',
  'referral.conditions.rulesTitle',
  'referral.conditions.rule.newAccounts',
  'referral.conditions.rule.window',
  'referral.conditions.rule.device',
  'referral.conditions.rule.review',
  'referral.invitee.rule.earn',
  'referral.invitee.rule.hold',
  'referral.invitee.rule.refund',
  'referral.landing.note',
  'referral.card.codeLabel',
  'referral.copyCode',
  'referral.copied',
  'story.player.getAppStore',
  'story.player.getGooglePlay',
];

const copy = {};
for (const loc of LOCALES) {
  const file = loc === 'en' || loc === 'tr'
    ? path.join(appI18n, loc + '.ts')
    : path.join(appI18n, 'locales', loc + '.ts');
  const m = readValues(file, KEYS);
  copy[loc] = {
    inviteTitle: fill(m['referral.invitee.title']),
    inviteBody: fill(m['referral.invitee.body']),
    howTitle: fill(m['referral.invitee.howTitle']),
    stepTitles: [
      fill(m['referral.step.purchase']),
      fill(m['referral.step.sale']),
    ],
    stepDescs: [
      fill(m['referral.conditions.step.purchase.desc']),
      fill(m['referral.conditions.step.sale.desc']),
    ],
    rulesTitle: fill(m['referral.conditions.rulesTitle']),
    rules: [
      fill(m['referral.conditions.rule.newAccounts']),
      fill(m['referral.invitee.rule.profile']),
      fill(m['referral.invitee.rule.earn']),
      fill(m['referral.invitee.rule.hold']),
      fill(m['referral.invitee.rule.refund']),
      fill(m['referral.conditions.rule.window']),
      fill(m['referral.conditions.rule.device']),
      fill(m['referral.conditions.rule.review']),
      fill(m['referral.invitee.rule.bonus']),
    ],
    note: fill(m['referral.landing.note']),
    codeLabel: fill(m['referral.card.codeLabel']),
    copy: fill(m['referral.copyCode']),
    copied: fill(m['referral.copied']),
    copyHint: fill(m['referral.web.copyHint']),
    openTitle: fill(m['referral.web.openTitle']),
    openApp: fill(m['referral.web.openApp']),
    openHint: fill(m['referral.web.openHint']),
    desktopHint: fill(m['referral.web.desktopHint']),
    noApp: fill(m['referral.web.noApp']),
    appStore: fill(m['story.player.getAppStore']),
    googlePlay: fill(m['story.player.getGooglePlay']),
    invalidCode: fill(m['referral.web.invalidCode']),
  };
}

const header = `/**
 * sigochat.com "/sigo/*" açılış sayfası metinleri.
 *
 * Kaynak: app/src/i18n (en, tr ve 15 dil dosyası). Davet sayfası ile
 * uygulama birebir aynı dili ve aynı cümleleri gösterir.
 *
 * Bu dosya \`scripts/build-landing-copy.mjs\` tarafından üretilir; elle
 * düzenlemeyin, önce uygulama sözlüğünü güncelleyip betiği çalıştırın.
 *
 * Kampanya değerleri (gün / onay saati / tutarlar) canlı referral_campaigns
 * satırıyla eşleşmelidir: expiration_days=30, reward_hold_hours=72,
 * min_purchase_minor=499, min_sale_minor=199.
 */

export const LANDING_CAMPAIGN = ${JSON.stringify(CAMP)};

export const RTL_LANGUAGES = new Set(['ar', 'fa']);

`;

const body = 'export const LANDING_COPY = {\n' +
  LOCALES.map((loc) => `  ${loc}: ${JSON.stringify(copy[loc], null, 2).split('\n').join('\n  ')},`).join('\n') +
  '\n};\n';

fs.writeFileSync(outFile, header + body);
console.log('landingCopy.mjs written:', LOCALES.length, 'languages');
