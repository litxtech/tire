// Çevrimdışı: ağ, gerçek anahtar, kart ve veritabanı kullanılmaz.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(result.outputText, filename);
};
const { createUtopayAdapter, withUtopayCardProvider, steerUtopayCardCheckoutUrl } = require('../src/payment-providers/utopay.ts');
const { handleCardAvailability } = require('../src/payment-providers/index.ts');
const env = { UTOPAY_LIVE_ENABLED: 'true', UTOPAY_LIVE_SECRET_KEY: 'utopay_sk_live_unit_test' };
const adapter = createUtopayAdapter(env);
const input = { preferredRail: 'card', amountMinor: 1000, buyerCountry: 'TR', currency: 'USD', mode: 'live' };
const id = 'ord_ex-amp_le';
const page = `https://api.utopay.app/pay/${id}`;
let route = 'transak';
let fallback = false;
let sent = [];
let fetchedId = id;
global.fetch = async (url, init) => {
  const { pathname, searchParams } = new URL(url);
  if (pathname === '/v1/providers') {
    assert.equal(searchParams.get('country'), 'TR');
    return Response.json({ providers: [{ id: 'creditcard', status: 'active' }, { id: route, status: 'active' }] });
  }
  if (pathname === '/v1/payments' && init.method === 'POST') {
    const body = JSON.parse(init.body);
    sent.push(body);
    return Response.json({ id, checkout_url: body.provider && !fallback ? `${page}/go?provider=${body.provider}` : page });
  }
  if (pathname === `/v1/payments/${id}`) return Response.json({ id: fetchedId, status: 'pending', amount: 10, currency: 'USD' });
  throw Error('Unexpected URL');
};
(async () => {
  const req = new Request('https://example.invalid/payments/card-availability?amountMinor=600', { headers: { 'cf-ipcountry': 'TR' } });
  route = 'coinbase';
  assert.deepEqual(await (await handleCardAvailability(req, env, new URL(req.url))).json(), { available: false });
  await assert.rejects(adapter.createCheckout({ ...input, amountMinor: 600 }), /card_unavailable/);
  assert.equal(sent.length, 0);
  for (route of ['transak', 'stripe']) {
    const order = await adapter.createCheckout(input);
    assert.equal(order.cardUnavailable, false);
    assert.equal(sent.at(-1).payment_methods, 'cards');
    assert.equal(sent.at(-1).provider, route);
    assert.equal(order.checkoutUrl, `${page}/go?provider=${route}`);
    assert.equal(withUtopayCardProvider(page, route), order.checkoutUrl);
  }
  assert.equal(await steerUtopayCardCheckoutUrl(env, { ...input, checkoutUrl: 'https://pay.nftheaven.io/pay/' + id }), null);
  assert.equal(await steerUtopayCardCheckoutUrl(env, { ...input, checkoutUrl: page + '/go?provider=creditcard' }), page + '/go?provider=stripe');
  fallback = true;
  assert.equal((await adapter.createCheckout(input)).cardUnavailable, true);
  await adapter.createCheckout({ ...input, preferredRail: 'crypto' });
  assert.equal(sent.at(-1).payment_methods, 'crypto');
  assert.equal(sent.at(-1).provider, undefined);
  assert.equal((await adapter.fetchOrder(id, 'live')).status, 'pending');
  fetchedId = 'ord_other';
  await assert.rejects(adapter.fetchOrder(id, 'live'), /provider_invalid_response/);
  console.log('UTOPAY: offline checkout checks passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
