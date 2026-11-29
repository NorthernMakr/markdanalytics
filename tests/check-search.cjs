// Site search check: wiki, store and news site, both languages.
//   - the header box opens that site's search page with ?q=
//   - results are found; one search / search performed event carries the term,
//     result count and site; the Adobe hit has prop24 = eVar24 = term and event9
//     (plus event10 when nothing is found) and the context eVars (eVar1-3, 6, 9-11, 21)
//   - result clicks are named search:results:{position}:… (same name in EN and FR
//     for the same product)
//   - terms that look like an email address or a phone number become [redacted],
//     in the events AND in the page address every tag reads
// Usage: node tests/check-search.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';
const SITES = [
  // [site, lang, home page, search page, query, expected first link name (or prefix)]
  ['wiki', 'en-CA', '/', '/search/', 'data layer', 'search:results:1:'],
  ['wiki', 'fr-CA', '/fr/', '/fr/recherche/', 'couche de données', 'search:results:1:'],
  ['store', 'en-CA', '/shop/', '/shop/search/', 'tidepool', 'search:results:1:tidepool-daypack:tg-pk-101'],
  ['store', 'fr-CA', '/fr/boutique/', '/fr/boutique/recherche/', 'tidepool', 'search:results:1:tidepool-daypack:tg-pk-101'],
  ['media', 'en-CA', '/media/', '/media/search/', 'ferry', 'search:results:1:ferry-schedule-shakeup'],
  ['media', 'fr-CA', '/fr/medias/', '/fr/medias/recherche/', 'traversier', 'search:results:1:ferry-schedule-shakeup'],
];
const EMAIL = ['jane', 'example.org'].join('@');

(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const failures = [];
  const run = async (page, path, q) => {
    await page.goto(`${B}${path}?q=${encodeURIComponent(q)}`);
    await page.waitForTimeout(1200);
    return page.evaluate(() => ({
      type: window.labPage.page.type,
      ga4: window.dataLayer.filter((e) => e && e.event === 'search'),
      hits: (window.labEdgeLog || []).filter((e) => e.data && e.data.lab && e.data.lab.search).map((e) => e.data.__adobe.analytics),
      sent: JSON.stringify([window.dataLayer, window.adobeDataLayer, window.labEdgeLog || []]) + location.href + document.title,
      box: document.querySelector('.search-page input[name=q]').value,
      shown: document.querySelectorAll('.search-results li').length,
    }));
  };
  for (const [site, lang, home, path, q, expected] of SITES) {
    const ctx = await browser.newContext({ locale: 'en-US' });
    const page = await ctx.newPage();
    // Header search box → this site's search page
    await page.goto(B + home);
    await page.locator('form.search-box input[name=q]').first().fill(q);
    await page.locator('form.search-box input[name=q]').first().press('Enter');
    await page.waitForLoadState('load');
    const url = new URL(page.url());
    if (url.pathname !== path || url.searchParams.get('q') !== q) failures.push(`${site} ${lang}: header box went to ${page.url()}`);

    const r = await run(page, path, q);
    const term = q.toLowerCase();
    if (r.type !== 'search results') failures.push(`${site} ${lang}: page.type ${r.type}`);
    if (!r.shown) failures.push(`${site} ${lang}: no results for "${q}"`);
    if (r.ga4.length !== 1 || r.ga4[0].search_term !== term || r.ga4[0].search_results !== r.shown || r.ga4[0].search_site !== site)
      failures.push(`${site} ${lang}: GA4 search ${JSON.stringify(r.ga4)}`);
    const h = r.hits[0] || {};
    if (r.hits.length !== 1 || h.prop24 !== term || h.eVar24 !== term || h.prop21 !== 'search performed' || h.eVar21 !== 'search performed' || h.events !== 'event9') failures.push(`${site} ${lang}: Adobe ${JSON.stringify(h)}`);
    for (const k of ['eVar1', 'eVar2', 'eVar3', 'eVar6', 'eVar9', 'eVar10', 'eVar11']) if (!h[k]) failures.push(`${site} ${lang}: missing ${k}`);
    if (h.eVar6 !== lang) failures.push(`${site} ${lang}: eVar6 ${h.eVar6}`);
    if (h.eVar3 !== ({ wiki: 'wiki', store: 'shop', media: 'media' }[site]) || !h.eVar1.startsWith(h.eVar3 + ':')) failures.push(`${site} ${lang}: eVar3 ${h.eVar3} / eVar1 ${h.eVar1}`);
    if (!/[?]q=/.test(h.eVar10 || '') || /[?#]/.test(h.eVar9 || '?')) failures.push(`${site} ${lang}: eVar9/eVar10 ${h.eVar9} / ${h.eVar10}`);

    // First result click: named in the search region
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true));
    await page.locator('.search-results li a').first().click();
    await page.waitForTimeout(200);
    const name = await page.evaluate(() => (window.dataLayer.filter((e) => e && e.event === 'link_click').pop() || {}).link_name);
    if (!name || !name.startsWith(expected) || (expected.split(':').length > 4 && name !== expected)) failures.push(`${site} ${lang}: result click "${name}", expected ${expected}`);

    // Nothing found: event9 + event10
    const none = await run(page, path, 'zzqx');
    if (none.shown || !none.hits[0] || none.hits[0].events !== 'event9,event10' || none.ga4[0].search_results !== 0) failures.push(`${site} ${lang}: null search ${JSON.stringify(none.hits[0])}`);
    // Personal data is never sent
    for (const pd of [EMAIL, '416 555 0199']) {
      const red = await run(page, path, pd);
      if (red.ga4[0]?.search_term !== '[redacted]' || red.hits[0]?.eVar24 !== '[redacted]') failures.push(`${site} ${lang}: "${pd}" sent as ${red.ga4[0]?.search_term}`);
      if (red.sent.includes(pd) || red.sent.includes(encodeURIComponent(pd))) failures.push(`${site} ${lang}: "${pd}" is still in the address or a payload`);
      if (red.box !== pd) failures.push(`${site} ${lang}: search box lost what was typed`);
    }
    console.log(site, lang, `"${q}": ${r.shown} results, first click ${name}`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
  console.log('Search checks passed.');
})();
