// Count live SEO surfaces that carry stale payout claims vs the hosted finance_settings.
import { allPages } from '../src/seo/routes.mjs';
import { renderPage } from '../src/seo/render.mjs';

const pages = allPages();
const hits = { usdc: 0, usdcPaths: [], usd75: 0, day5: 0, monthly: 0 };
const esc = (s) => s;
for (const p of pages) {
  let html;
  try {
    html = renderPage(p).html;
  } catch {
    continue;
  }
  const hay = html + ' ' + (p.title || '') + ' ' + (p.description || '');
  if (/USDC/i.test(hay)) {
    hits.usdc++;
    if (hits.usdcPaths.length < 12) hits.usdcPaths.push(p.path);
  }
  if (/75\s?USD|\b75 \$/.test(hay)) hits.usd75++;
  if (/día\s5\b|day\s5\b|giorno\s5|jour\s5/.test(hay)) hits.day5++;
  if (/mensual|monthly|cada mes|el día 5 de cada mes/.test(hay)) hits.monthly++;
}
console.log('total indexable pages:', pages.length);
console.log('pages mentioning USDC          :', hits.usdc);
console.log('  sample paths                 :', hits.usdcPaths.join(', '));
console.log('pages with "75 USD"            :', hits.usd75);
console.log('pages with payout "day 5"      :', hits.day5);
console.log('pages with monthly-cadence word:', hits.monthly);
