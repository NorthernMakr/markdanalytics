// Adobe processing rules check. The other tests confirm what the browser sends. This one applies three
// documented Adobe Analytics rules to those payloads, because a payload can look right and still be
// counted wrongly once Adobe processes it:
//   1. Hit type: a page name or URL with no web interaction type is a PAGE VIEW
//      https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/hit-types
//   2. One events list: data.__adobe.analytics.events replaces every event derived from XDM
//      https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/events/events-overview
//   3. Products with no event count a Product View
//      https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/page-vars/products
// It uses the SDR checker's parser (tools/sdr-check/lib/parsers.mjs), which applies those rules.
// Checked on the product page, the store home (lists and promotions), the cart and the checkout, EN and FR:
//   - each page load is exactly ONE page view; every later hit is a link event
//   - opening a product page gives exactly one prodView; the related list adds none
//   - a named Add to cart gives exactly scAdd and event5, once each
//   - no hit anywhere is flagged by the parser
// Usage: node tests/check-adobe-rules.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';

(async () => {
  const { parseEdge } = await import('../tools/sdr-check/lib/parsers.mjs');
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const failures = [];
  const hitsOf = async (page) => {
    await page.waitForTimeout(1200);
    const log = await page.evaluate(() => (window.labEdgeLog || []).filter((e) => e.xdm));
    return parseEdge({ events: log }, page.url());
  };
  const count = (hits, ev) => hits.filter((h) => h.events.includes(ev)).length;
  const check = (label, hits) => {
    const views = hits.filter((h) => h.kind === 'page-view');
    if (views.length !== 1) failures.push(`${label}: ${views.length} hits Adobe would count as page views, expected 1 (${views.map((h) => h.eventName).join(', ')})`);
    for (const h of hits) for (const n of h.notes || []) failures.push(`${label}: "${h.eventName}": ${n}`);
    return hits;
  };
  for (const [lang, pdp, home, cart, checkout] of [
    ['en', '/shop/product/tidepool-daypack/', '/shop/', '/shop/cart/', '/shop/checkout/'],
    ['fr', '/fr/boutique/produit/sac-de-jour-tidepool/', '/fr/boutique/', '/fr/boutique/panier/', '/fr/boutique/caisse/'],
  ]) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    // Product page: one page view, one product view, nothing from the related list
    await page.goto(B + pdp);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    let hits = check(`${lang} product page`, await hitsOf(page));
    if (count(hits, 'prodView') !== 1) failures.push(`${lang} product page: ${count(hits, 'prodView')} product views, expected 1`);
    // Named Add to cart: one cart addition and one named link click, on the same hit
    const before = hits.length;
    await page.locator('.add-form button[type=submit]').first().click();
    hits = check(`${lang} add to cart`, await hitsOf(page));
    const add = hits.slice(before).filter((h) => h.eventName === 'cart add');
    if (add.length !== 1 || add[0].events.slice().sort().join() !== 'event5,scAdd') failures.push(`${lang} add to cart: events ${JSON.stringify(add.map((h) => h.events))}, expected one hit with scAdd and event5`);
    if (count(hits, 'prodView') !== 1) failures.push(`${lang} after add to cart: ${count(hits, 'prodView')} product views, expected 1`);
    console.log(lang, 'product page:', hits.map((h) => `${h.eventName}[${h.kind === 'page-view' ? 'PV' : 'link'}${h.events.length ? ' ' + h.events.join('+') : ''}]`).join('  '));
    // Store home (lists, promotions), cart, checkout: one page view each and no accidental product views
    for (const [name, path, expected] of [['store home', home, 0], ['cart', cart, 0], ['checkout', checkout, 0]]) {
      await page.goto(B + path);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      hits = check(`${lang} ${name}`, await hitsOf(page));
      if (count(hits, 'prodView') !== expected) failures.push(`${lang} ${name}: ${count(hits, 'prodView')} product views, expected ${expected}`);
      console.log(lang, `${name}:`, [...new Set(hits.map((h) => `${h.eventName}[${h.kind === 'page-view' ? 'PV' : 'link'}${h.events.length ? ' ' + h.events.join('+') : ''}]`))].join('  '));
    }
    await page.context().close();
  }
  await browser.close();
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
  console.log('Adobe processing rule checks passed.');
})();
