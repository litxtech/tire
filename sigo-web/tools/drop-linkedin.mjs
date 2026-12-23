// One-off: the site-wide footer listed the founder's personal LinkedIn profile under a
// "company social" heading. Google reads that as the entity's own profile and it publishes
// an individual's name on every page. Swap it for the brand's Instagram account, which is the
// company property already listed in the Organization schema and on the About page.
//
// Run: node tools/drop-linkedin.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const LINKEDIN_ANCHOR =
  /<a href="https:\/\/www\.linkedin\.com\/in\/soner-toprak-[^"]*"[^>]*>[\s\S]*?<\/a>/;

const instagram = (eol) =>
  [
    '<a href="https://www.instagram.com/sigochatapp/" target="_blank" rel="noopener" aria-label="Instagram">',
    '              <span class="footer-social-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="3.5" y="3.5" width="17" height="17" rx="4.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.9" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.1" cy="6.9" r="1.2" fill="currentColor"/></svg></span>',
    '              Instagram',
    '            </a>',
  ].join(eol);

const files = [
  'src/seo/render.mjs',
  'public/404.html',
  'public/contact.html',
  'public/index.html',
  'public/legal.html',
  'public/refunds.html',
  'public/legal/agency.html',
  'public/legal/cashback.html',
  'public/legal/child-safety.html',
  'public/legal/delete-account.html',
  'public/legal/privacy.html',
  'public/legal/terms.html',
];

let changed = 0;
for (const rel of files) {
  const file = path.join(ROOT, rel);
  const source = fs.readFileSync(file, 'utf8');
  if (!LINKEDIN_ANCHOR.test(source)) {
    console.log(`skip (no personal profile link): ${rel}`);
    continue;
  }
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const next = source.replace(LINKEDIN_ANCHOR, () => instagram(eol));
  fs.writeFileSync(file, next);
  changed += 1;
  console.log(`updated: ${rel}`);
}

const leftovers = files.filter((rel) => {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return /linkedin\.com\/in\/|soner/i.test(text);
});

console.log(`files changed: ${changed}/${files.length}`);
console.log(`leftover personal references: ${leftovers.length ? leftovers.join(', ') : 'none'}`);
