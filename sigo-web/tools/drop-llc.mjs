// One-off: drop the LitxTech LLC entity from the published marketing/legal pages.
// LITXTECH LTD (England and Wales, 16745093) is the only company named on the site.
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('../public/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const files = [
  '404.html', 'contact.html', 'index.html', 'legal.html', 'refunds.html',
  'legal/agency.html', 'legal/cashback.html', 'legal/child-safety.html',
  'legal/delete-account.html', 'legal/privacy.html', 'legal/terms.html',
].map((name) => path.join(root, name));

const GENERIC = '<strong>Responsible companies.</strong> LITXTECH LTD is the main responsible company for Sigo. LitxTech LLC also acts as a responsible company for the Service within its role. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States.';
const PRIVACY = '<strong>Responsible companies.</strong> LITXTECH LTD is the main responsible company and data controller for Sigo. LitxTech LLC also acts as a responsible company for the Service within its role and may process personal data as described in this Privacy Policy and applicable law. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States.';
const TERMS = '<strong>Responsible companies.</strong> LITXTECH LTD is the main responsible company for Sigo and your primary counterparty under these Terms. LitxTech LLC also acts as a responsible company for the Service within its role. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States. References to "LitxTech", "we", "us", or "our" include the responsible companies where the context requires.';
const AGENCY = '<strong>Responsible companies.</strong> LITXTECH LTD is the main responsible company for Sigo. LitxTech LLC also acts as a responsible company for the Service within its role. LitxTech LLC is a limited liability company registered in Wyoming, United States, with an address at 15442 Ventura Blvd., Ste 201-1834, Sherman Oaks, CA 91403, United States.';

const REPLACEMENT =
  '<strong>Responsible company.</strong> LITXTECH LTD is the company responsible for Sigo. It is a private limited company registered in England and Wales, company number 16745093, with its registered office at 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.';
const REPLACEMENT_CONTROLLER =
  '<strong>Responsible company.</strong> LITXTECH LTD is the company responsible for Sigo and its data controller. It is a private limited company registered in England and Wales, company number 16745093, with its registered office at 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.';
const REPLACEMENT_TERMS =
  '<strong>Responsible company.</strong> LITXTECH LTD is the company responsible for Sigo and your primary counterparty under these Terms. It is a private limited company registered in England and Wales, company number 16745093, with its registered office at 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom. References to "LitxTech", "we", "us", or "our" mean LITXTECH LTD.';

// Address blocks that name the LLC, including the surrounding whitespace.
const LLC_ADDRESS_BLOCK = /\n\s*<address class="footer-address">\s*<strong>LITXTECH LLC[\s\S]*?<\/address>/;
const OTHER_RESPONSIBLE_LINE = /\n\s*<p><strong>Other responsible company:<\/strong> LitxTech LLC[^<]*<\/p>/;

let changed = 0;
for (const file of files) {
  const before = fs.readFileSync(file, 'utf8');
  let text = before;
  text = text.replace(LLC_ADDRESS_BLOCK, '');
  text = text.replace(OTHER_RESPONSIBLE_LINE, '');
  for (const [needle, replacement] of [
    [PRIVACY, REPLACEMENT_CONTROLLER],
    [TERMS, REPLACEMENT_TERMS],
    [GENERIC, REPLACEMENT],
    [AGENCY, REPLACEMENT],
  ]) {
    if (text.includes(needle)) text = text.split(needle).join(replacement);
  }
  if (text !== before) {
    fs.writeFileSync(file, text);
    changed += 1;
    console.log(`updated ${path.relative(root, file)}`);
  }
  const leftovers = (text.match(/LLC/g) || []).length;
  if (leftovers) console.log(`  !! ${leftovers} LLC mentions remain in ${path.relative(root, file)}`);
}
console.log(`files changed: ${changed}/${files.length}`);
