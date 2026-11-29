// Page scroll reach check (src/scripts/scroll.ts, trackPageScroll), both languages:
//   - nothing is sent on load
//   - scrolling to the bottom sends page_scroll at 25, 50, 75 and 100, once each
//     (scrolling up and down again sends nothing more)
//   - each Adobe hit carries event11/12/13/14 for its milestone, prop21 and eVar21
//     "page scrolled", and the context eVars (eVar1-3, 6, 9-11) like every hit
//   - previous page percent viewed: the first page of a visit has none; the next
//     page view carries the previous page's name and highest percent viewed in
//     the data layer (previousPage), prop7/eVar7, prop8/eVar8 and XDM
// Usage: node tests/check-scroll.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';
const EVENT = { 25: 'event11', 50: 'event12', 75: 'event13', 100: 'event14' };
const PAGES = [
  ['en-CA', '/implementation/sdr/'], ['fr-CA', '/fr/mise-en-oeuvre/sdr/'],
  ['en-CA', '/shop/product/tidepool-daypack/'], ['fr-CA', '/fr/boutique/produit/sac-de-jour-tidepool/'],
  ['en-CA', '/media/article/ferry-schedule-shakeup/'], ['fr-CA', '/fr/medias/article/nouvel-horaire-du-traversier/'],
];

(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const failures = [];
  const depths = (page) => page.evaluate(() => window.dataLayer.filter((e) => e && e.event === 'page_scroll').map((e) => e.percent_scrolled));
  const scrollThrough = async (page, down = true) => {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= h; y += 150) {
      await page.evaluate((v) => window.scrollTo(0, v), down ? y : h - y);
      await page.waitForTimeout(30);
    }
    await page.evaluate((v) => window.scrollTo(0, v), down ? h : 0);
    await page.waitForTimeout(200);
  };
  for (const [lang, path] of PAGES) {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(B + path);
    await page.waitForTimeout(600);
    const onLoad = await depths(page);
    if (onLoad.length) failures.push(`${path}: ${onLoad.length} page_scroll on load`);
    await scrollThrough(page);
    await scrollThrough(page, false);
    await scrollThrough(page);
    const got = await depths(page);
    if (JSON.stringify(got) !== '[25,50,75,100]') failures.push(`${path}: page_scroll ${JSON.stringify(got)}, expected [25,50,75,100]`);
    await page.waitForTimeout(1200);
    const hits = await page.evaluate(() => (window.labEdgeLog || []).filter((e) => e.xdm && e.data && e.data.lab && e.data.lab.scroll)
      .map((e) => ({ depth: e.data.lab.scroll.depth, v: e.data.__adobe.analytics })));
    if (hits.length !== 4) failures.push(`${path}: ${hits.length} Adobe page scrolled hits, expected 4`);
    for (const h of hits) {
      if (h.v.events !== EVENT[h.depth]) failures.push(`${path} ${h.depth}%: events ${h.v.events}, expected ${EVENT[h.depth]}`);
      if (h.v.prop21 !== 'page scrolled' || h.v.eVar21 !== 'page scrolled') failures.push(`${path} ${h.depth}%: prop21/eVar21 ${h.v.prop21}/${h.v.eVar21}`);
      for (const k of ['eVar1', 'eVar2', 'eVar3', 'eVar6', 'eVar9', 'eVar10', 'eVar11']) if (!h.v[k]) failures.push(`${path} ${h.depth}%: missing ${k}`);
      if (h.v.eVar6 !== lang) failures.push(`${path}: eVar6 ${h.v.eVar6}, expected ${lang}`);
    }
    console.log(lang, path, JSON.stringify(got), hits.map((h) => h.v.events).join(' '));
    await ctx.close();
  }
  // Previous page percent viewed, both languages
  for (const [lang, a, b] of [['en-CA', '/implementation/sdr/', '/shop/product/tidepool-daypack/'],
                              ['fr-CA', '/fr/mise-en-oeuvre/sdr/', '/fr/boutique/produit/sac-de-jour-tidepool/']]) {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(B + a);
    await page.waitForTimeout(1200);
    const first = await page.evaluate(() => ({ prev: window.labPage.previousPage, name: window.labPage.page.name,
      view: (window.labEdgeLog || []).find((e) => e.xdm && e.xdm.eventType === 'web.webpagedetails.pageViews') }));
    if (first.prev) failures.push(`${lang}: first page of the visit has previousPage`);
    if (!first.view || first.view.data.__adobe.analytics.prop7) failures.push(`${lang}: first page view has prop7, or no page view`);
    // Scroll about halfway, then a bit back up: the highest value must be kept
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 100));
    await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('lab-ppv')));
    if (!saved || saved.name !== first.name || !(saved.percentViewed > saved.initialPercentViewed) || saved.percentViewed >= 100)
      failures.push(`${lang}: saved record ${JSON.stringify(saved)}`);
    await page.goto(B + b);
    await page.waitForTimeout(1200);
    const next = await page.evaluate(() => ({ prev: window.labPage.previousPage,
      ga4: window.dataLayer.find((e) => e && e.event === 'page_data_ready'),
      view: (window.labEdgeLog || []).find((e) => e.xdm && e.xdm.eventType === 'web.webpagedetails.pageViews') }));
    const v = next.view ? next.view.data.__adobe.analytics : {};
    const pct = String(saved && saved.percentViewed);
    if (!next.prev || next.prev.name !== first.name || next.prev.percentViewed !== saved.percentViewed) failures.push(`${lang}: previousPage ${JSON.stringify(next.prev)}`);
    if (!next.ga4 || !next.ga4.previousPage || next.ga4.previousPage.name !== first.name) failures.push(`${lang}: page_data_ready without previousPage`);
    if (v.prop7 !== first.name || v.eVar7 !== first.name || v.prop8 !== pct || v.eVar8 !== pct) failures.push(`${lang}: page view prop7/eVar7/prop8/eVar8 = ${v.prop7}/${v.eVar7}/${v.prop8}/${v.eVar8}`);
    if (!next.view || !next.view.xdm._markdanalytics || next.view.xdm._markdanalytics.previousPage.percentViewed !== saved.percentViewed) failures.push(`${lang}: XDM previousPage missing`);
    for (const k of ['eVar1', 'eVar2', 'eVar3', 'eVar6', 'eVar9', 'eVar10', 'eVar11']) if (!v[k]) failures.push(`${lang} previous-page view: missing ${k}`);
    console.log(lang, 'previous page', JSON.stringify(next.prev), `prop8 ${v.prop8}`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
  console.log('Page scroll and previous page percent viewed checks passed.');
})();
