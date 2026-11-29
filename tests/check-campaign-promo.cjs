// Campaign tracking code, internal promotions and the contact lead (SDR 1.7).
//
// Campaign (Adobe "campaign" from ?cid=):
//   - a valid cid (lowercase letters, digits and hyphens, 100 characters at most, no run of 6+ digits) is sent as
//     campaign on the landing page view only, never on the hits that follow, in English and French, on the wiki,
//     the store and the news site
//   - eVar9 (URL without decoration) never has cid; eVar10 (full URL) keeps cid and the utm_* parameters; nothing
//     on the page strips the address
//   - an invalid cid (capitals, a space, an underscore, 101 characters, an email address, 6+ digits in a row) is not sent;
//     a value that looks personal is also taken out of the address, so it is not in eVar10 either
//   - no cid: no campaign
// Internal promotions (store home, English and French):
//   - promotion viewed -> event6; promotion clicked -> event7 and eVar25 "<id>:<name>", English on both pages, and
//     eVar25 is NOT on the view; GA4 view_promotion / select_promotion carry the same id and name
// Lead (contact form): event4 on a successful send only. The form is answered by this test, not by the server, so no
//   mail is ever sent. Nothing the visitor typed reaches any hit; only the topic is in the data layer.
// Not covered because it is not built: eVar26 (product list, merchandising), see the SDR.
// Usage: node tests/check-campaign-promo.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';

(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const failures = [];
  const fail = (m) => failures.push(m);
  const log = (page) => page.evaluate(() => (window.labEdgeLog || []).filter((e) => e.xdm).map((e) => ({
    type: e.xdm.eventType, name: e.xdm.web && e.xdm.web.webInteraction ? e.xdm.web.webInteraction.name : undefined,
    vars: (e.data && e.data.__adobe && e.data.__adobe.analytics) || {}, raw: JSON.stringify(e),
  })));
  const hasEvent = (v, name) => (v.events ? String(v.events).split(',') : []).some((x) => x === name || x.startsWith(name + '='));
  const isView = (h) => h.type === 'web.webpagedetails.pageViews';
  const open = async (path, opts = {}) => {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1000, height: 500 } });
    const page = await ctx.newPage();
    await page.goto(B + path);
    await page.waitForTimeout(900);
    return { ctx, page };
  };
  const scrollThrough = async (page) => {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= h; y += 200) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(40); }
    await page.waitForTimeout(700);
  };

  // ---- campaign: valid ----------------------------------------------------------------------------------
  const CID = 'em-1234-2026-fall-sale';
  const UTM = 'utm_source=newsletter&utm_medium=email&utm_campaign=1234-2026-fall-sale&utm_term=rain+shell&utm_content=hero-banner';
  for (const [label, path] of [['wiki', '/'], ['wiki FR', '/fr/'], ['store', '/shop/'], ['store FR', '/fr/boutique/'], ['news', '/media/'], ['story', '/media/article/ferry-schedule-shakeup/']]) {
    const { ctx, page } = await open(`${path}?cid=${CID}&${UTM}`);
    await scrollThrough(page);
    const hits = await log(page);
    const view = hits.find(isView);
    if (!view) { fail(`campaign ${label}: no page view`); await ctx.close(); continue; }
    if (view.vars.campaign !== CID) fail(`campaign ${label}: page view campaign = ${JSON.stringify(view.vars.campaign)}`);
    const rest = hits.filter((h) => !isView(h));
    if (!rest.length) fail(`campaign ${label}: no later hits to check`);
    for (const h of rest) if ('campaign' in h.vars) fail(`campaign ${label}: ${h.name} repeats campaign`);
    for (const h of hits) {
      if (/[?#]/.test(h.vars.eVar9 || '')) fail(`campaign ${label}: eVar9 ${h.vars.eVar9} has a query string`);
      if ((h.vars.eVar9 || '').includes('cid')) fail(`campaign ${label}: eVar9 has cid`);
      if (!(h.vars.eVar10 || '').includes('cid=' + CID) || !(h.vars.eVar10 || '').includes('utm_campaign=1234-2026-fall-sale')) fail(`campaign ${label}: eVar10 changed: ${h.vars.eVar10}`);
    }
    const search = await page.evaluate(() => location.search);
    if (!search.includes('cid=' + CID) || !search.includes('utm_term=rain+shell') || !search.includes('utm_content=hero-banner')) fail(`campaign ${label}: the address was changed to ${search}`);
    const dl = await page.evaluate(() => (window.labPage.campaign || null));
    if (!dl || dl.trackingCode !== CID) fail(`campaign ${label}: data layer campaign = ${JSON.stringify(dl)}`);
    const ga = await page.evaluate(() => window.dataLayer.filter((e) => e.event === 'page_data_ready').map((e) => e.page.urlClean));
    if (ga.some((u) => /[?#]/.test(u))) fail(`campaign ${label}: GA4 page.urlClean has a query string`);
    await ctx.close();
  }

  // ---- campaign: not sent -------------------------------------------------------------------------------------
  const bad = {
    'capitals': 'EM-1234-Fall', 'a space': 'em%201234', 'an underscore': 'em_1234_fall', 'too long (101)': 'a'.repeat(101),
    'an email address': 'jane.doe@example.com', 'a long number': '12345678', 'a symbol': 'em-1234;drop', 'empty': '',
  };
  for (const [label, value] of Object.entries(bad)) {
    const { ctx, page } = await open(`/?cid=${encodeURIComponent(value).replace(/%2520/g, '%20')}`);
    await scrollThrough(page);
    const hits = await log(page);
    if (!hits.length) fail(`bad cid (${label}): no hits`);
    for (const h of hits) {
      if ('campaign' in h.vars) fail(`bad cid (${label}): ${h.name || 'page view'} sent campaign = ${h.vars.campaign}`);
      if (/jane|example\.com|12345678/.test(h.raw)) fail(`bad cid (${label}): the value reached a hit (${h.name || 'page view'})`);
    }
    await ctx.close();
  }
  { // a valid-looking value of exactly 100 characters is sent
    const hundred = 'a'.repeat(100);
    const { ctx, page } = await open(`/?cid=${hundred}`);
    const view = (await log(page)).find(isView);
    if (!view || view.vars.campaign !== hundred) fail('cid of 100 characters was not sent');
    await ctx.close();
  }
  { // no cid, only utm_*: no campaign (GA4 reads utm_* itself)
    const { ctx, page } = await open(`/?${UTM}`);
    for (const h of await log(page)) if ('campaign' in h.vars) fail('utm_* only: campaign was sent');
    await ctx.close();
  }
  { // no parameters at all
    const { ctx, page } = await open('/');
    for (const h of await log(page)) if ('campaign' in h.vars) fail('no parameters: campaign was sent');
    await ctx.close();
  }

  // ---- promotions ----------------------------------------------------------------------------------------------------
  const PROMOS = { strip: 'P-FALL-SHIP:Free shipping on fall orders', hero: 'P-SQUALL-HERO:Squall rain shell launch' };
  const seenPromo = {};
  for (const [lang, path] of [['en-CA', '/shop/'], ['fr-CA', '/fr/boutique/']]) {
    const { ctx, page } = await open(path);
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true));
    const views = (await log(page)).filter((h) => h.name === 'promotion viewed');
    if (views.length !== 2) fail(`${lang} store home: ${views.length} promotion viewed hits, expected 2`);
    for (const h of views) {
      if (h.vars.events !== 'event6') fail(`${lang}: promotion viewed events = ${h.vars.events}, expected event6`);
      if ('eVar25' in h.vars) fail(`${lang}: eVar25 on a promotion view`);
    }
    await page.locator('[data-promo] a').first().click();
    await page.waitForTimeout(500);
    await page.locator('[data-promo-hero]').first().click();
    await page.waitForTimeout(900);
    const after = await log(page);
    const clicks = after.filter((h) => h.name === 'promotion clicked');
    if (clicks.length !== 2) fail(`${lang}: ${clicks.length} promotion clicked hits, expected 2`);
    const got = clicks.map((h) => h.vars.eVar25);
    if (got[0] !== PROMOS.strip || got[1] !== PROMOS.hero) fail(`${lang}: eVar25 on clicks = ${JSON.stringify(got)}`);
    for (const h of clicks) if (h.vars.events !== 'event7') fail(`${lang}: promotion clicked events = ${h.vars.events}, expected event7`);
    for (const h of after) if (h.name !== 'promotion clicked' && 'eVar25' in h.vars) fail(`${lang}: eVar25 on ${h.name || 'page view'}`);
    for (const h of after) if (!['promotion viewed', 'promotion clicked'].includes(h.name) && (hasEvent(h.vars, 'event6') || hasEvent(h.vars, 'event7'))) fail(`${lang}: event6/7 on ${h.name || 'page view'}`);
    const dl = await page.evaluate(() => window.dataLayer.filter((e) => e.event === 'view_promotion' || e.event === 'select_promotion').map((e) => `${e.event}|${e.ecommerce.promotion_id}:${e.ecommerce.promotion_name}`));
    const wantDl = [`view_promotion|${PROMOS.strip}`, `view_promotion|${PROMOS.hero}`, `select_promotion|${PROMOS.strip}`, `select_promotion|${PROMOS.hero}`];
    if (JSON.stringify(dl) !== JSON.stringify(wantDl)) fail(`${lang}: GA4 promotion pushes = ${JSON.stringify(dl)}`);
    seenPromo[lang] = got.join(' / ');
    await ctx.close();
  }
  if (seenPromo['en-CA'] !== seenPromo['fr-CA']) fail(`eVar25 differs between English and French: ${seenPromo['en-CA']} / ${seenPromo['fr-CA']}`);

  // ---- lead: contact form, answered by this test (no mail is sent) ----------------------------------------------
  const typed = { name: 'Testy McTestface', email: 'testy@example.org', message: 'Hello from a QA run about 555 1234 567' };
  for (const [lang, path] of [['en-CA', '/contact/'], ['fr-CA', '/fr/contact/']]) {
    for (const outcome of ['ok', 'error']) {
      const { ctx, page } = await open(path);
      let posted = 0;
      await page.route('**/api/contact', async (route) => {
        posted++;
        await route.fulfill({ status: outcome === 'ok' ? 200 : 400, contentType: 'application/json', body: JSON.stringify(outcome === 'ok' ? { ok: true } : { ok: false, field: 'email', error: 'Check your email address.' }) });
      });
      await page.fill('#c-name', typed.name);
      await page.fill('#c-email', typed.email);
      await page.selectOption('#c-topic', 'Speaking or writing');
      await page.fill('#c-message', typed.message);
      await page.click('.contact-send');
      await page.waitForTimeout(1200);
      const hits = await log(page);
      const sent = hits.filter((h) => h.name === 'form submitted');
      const label = `${lang} contact (${outcome})`;
      if (posted !== 1) fail(`${label}: the form posted ${posted} times to the stub`);
      if (outcome === 'ok') {
        if (sent.length !== 1) fail(`${label}: ${sent.length} form submitted hits, expected 1`);
        else if (sent[0].vars.events !== 'event4') fail(`${label}: form submitted events = ${sent[0].vars.events}, expected event4`);
        const gen = await page.evaluate(() => window.dataLayer.filter((e) => e.event === 'generate_lead').map((e) => JSON.parse(JSON.stringify(e))));
        if (gen.length !== 1 || gen[0].form_name !== 'contact' || gen[0].form_topic !== 'Speaking or writing') fail(`${label}: GA4 generate_lead = ${JSON.stringify(gen)}`);
        if (gen[0] && Object.keys(gen[0]).filter((k) => !k.startsWith('gtm.')).sort().join() !== 'event,form_name,form_topic') fail(`${label}: generate_lead has extra keys ${Object.keys(gen[0])}`);
      } else {
        if (sent.length) fail(`${label}: form submitted sent although the form failed`);
        if (hits.some((h) => hasEvent(h.vars, 'event4'))) fail(`${label}: event4 sent although the form failed`);
      }
      for (const h of hits) if (h.name !== 'form submitted' && hasEvent(h.vars, 'event4')) fail(`${label}: event4 on ${h.name || 'page view'}`);
      // nothing typed reaches any hit
      const all = JSON.stringify(hits.map((h) => h.raw));
      for (const [k, v] of Object.entries(typed)) if (all.includes(v) || all.includes(v.split(' ')[0] + ' ' + (v.split(' ')[1] || ''))) fail(`${label}: typed ${k} reached a hit`);
      const dlAll = JSON.stringify(await page.evaluate(() => window.dataLayer.concat(window.adobeDataLayer)));
      for (const v of Object.values(typed)) if (dlAll.includes(v)) fail(`${label}: typed text is in a data layer`);
      await ctx.close();
    }
  }

  await browser.close();
  if (failures.length) { console.log([...new Set(failures)].join('\n')); process.exit(1); }
  console.log('Campaign, promotion and lead checks passed.');
})();
