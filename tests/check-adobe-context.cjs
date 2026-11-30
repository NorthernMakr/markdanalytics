// Adobe Web SDK variable check. Runs page views and interactions through the
// mock Edge Network in both languages and checks every request the SDK sends:
//   - the context eVars are on EVERY request, page views and interactions alike:
//     eVar1 page name, eVar2 page type, eVar3 site section (wiki, shop, media),
//     eVar4 site subsection ("none" when the page has none), eVar6 page language,
//     eVar9 page URL without decoration, eVar10 full page URL, eVar11 browser language
//   - page views also carry prop1 page name, prop2 page type, prop3 section, prop4
//     subsection and prop9 clean URL (same values as their eVars)
//   - every other request carries prop21 AND eVar21 (the interaction, same value),
//     no prop1/prop2/prop3; prop41 video title on media events; prop22 link name
//     on teaser clicks; all values in English
//   - eVar5, eVar12, prop10 and eVar6-as-language-match are unassigned and never sent
// Usage: node tests/check-adobe-context.cjs [base URL, default http://lab.test:8787]
// (The SDK won't accept an IP address as its edge domain, so the default maps
// lab.test to 127.0.0.1.)
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';

(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const failures = [];
  const sent = async (page) => {
    await page.waitForTimeout(1200);
    return page.evaluate(() => (window.labEdgeLog || []).filter((e) => e.xdm).map((e) => ({ type: e.xdm.eventType, name: e.xdm.web?.webInteraction?.name, vars: e.data?.__adobe?.analytics || {} })));
  };
  const check = (label, reqs, lang, sub) => {
    if (!reqs.length) failures.push(`${label}: no Web SDK requests`);
    for (const r of reqs) {
      const v = r.vars, isView = r.type === 'web.webpagedetails.pageViews';
      for (const k of ['eVar1', 'eVar2', 'eVar3', 'eVar6', 'eVar9', 'eVar10', 'eVar11']) if (!v[k]) failures.push(`${label} ${r.type}: missing ${k}`);
      if (v.eVar6 !== lang) failures.push(`${label} ${r.type}: eVar6 ${v.eVar6}, expected ${lang}`);
      if (!['wiki', 'shop', 'media'].includes(v.eVar3)) failures.push(`${label} ${r.type}: eVar3 ${v.eVar3} isn't wiki, shop or media`);
      if (v.eVar1 && v.eVar3 && !v.eVar1.startsWith(v.eVar3 + ':')) failures.push(`${label} ${r.type}: eVar1 ${v.eVar1} doesn't start with eVar3 ${v.eVar3}`);
      if (sub && v.eVar4 !== sub) failures.push(`${label} ${r.type}: eVar4 ${v.eVar4}, expected ${sub}`);
      // A page with no subsection sends "none", so eVar4 (Never expires) can't keep the previous page's value
      if (!sub && v.eVar4 !== 'none') failures.push(`${label} ${r.type}: eVar4 ${v.eVar4} on a page with no subsection, expected "none"`);
      if (v.eVar9 && !/^https?:\/\/[^?#]+$/.test(v.eVar9)) failures.push(`${label} ${r.type}: eVar9 ${v.eVar9} has a query string or anchor`);
      if (v.eVar10 && v.eVar9 && !v.eVar10.startsWith(v.eVar9)) failures.push(`${label} ${r.type}: eVar10 ${v.eVar10} doesn't start with eVar9 ${v.eVar9}`);
      for (const k of ['eVar5', 'eVar12', 'prop10']) if (k in v) failures.push(`${label} ${r.type}: ${k} is unassigned and must not be sent`);
      if (isView) {
        for (const k of ['prop1', 'prop2', 'prop3', 'prop9']) if (!v[k]) failures.push(`${label}: page view without ${k}`);
        if (v.prop1 !== v.eVar1 || v.prop2 !== v.eVar2 || v.prop3 !== v.eVar3 || v.prop9 !== v.eVar9 || v.prop4 !== v.eVar4) failures.push(`${label}: page view props differ from eVars (${v.prop1}/${v.prop2}/${v.prop3}/${v.prop4}/${v.prop9})`);
        if (v.prop21 || v.eVar21) failures.push(`${label}: page view has an interaction (prop21/eVar21)`);
      } else {
        for (const k of ['prop1', 'prop2', 'prop3', 'prop4', 'prop9']) if (k in v) failures.push(`${label} ${r.type}: ${k} on a non-page-view hit`);
        if (!v.prop21) failures.push(`${label} ${r.type}: missing prop21 (interaction)`);
        if (v.eVar21 !== v.prop21) failures.push(`${label} ${r.type}: eVar21 ${v.eVar21} differs from prop21 ${v.prop21}`);
      }
    }
    return reqs;
  };

  for (const [lang, pdp, story] of [['en-CA', '/shop/product/tidepool-daypack/', '/media/article/ferry-schedule-shakeup/'],
                                     ['fr-CA', '/fr/boutique/produit/sac-de-jour-tidepool/', '/fr/medias/article/nouvel-horaire-du-traversier/']]) {
    const ctx = await browser.newContext({ locale: 'en-US' });
    const page = await ctx.newPage();
    // Product page: page view, product viewed, product list viewed, then cart add
    await page.goto(B + pdp);
    await page.locator('.add-form button[type=submit]').first().click();
    const shop = check(`${lang} product page`, await sent(page), lang, 'packs');
    // Media: page view, video start, teaser click
    await page.goto(B + story);
    await page.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
    await page.waitForTimeout(800);
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true));
    await page.locator('.read-next a').first().click();
    const media = check(`${lang} story`, await sent(page), lang, 'transportation');
    const video = media.find((r) => r.name === 'media start');
    const click = media.find((r) => r.name === 'content clicked');
    if (!video || video.vars.prop41 !== 'What the new ferry schedule means for commuters') failures.push(`${lang}: media start prop41 = ${video?.vars.prop41}`);
    if (!click || !/^[A-Z][a-z]/.test(click.vars.prop22 || '') || /[éèàô]/.test(click.vars.prop22)) failures.push(`${lang}: content clicked prop22 = ${click?.vars.prop22}`);
    // Wiki page with a query string: eVar9 drops it, eVar10 keeps it; names carry the site and the subsection
    await page.goto(B + (lang === 'fr-CA' ? '/fr/recherche/?q=impl&utm_source=test#top' : '/search/?q=impl&utm_source=test#top'));
    const wiki = check(`${lang} wiki search page`, await sent(page), lang, 'site');
    const wv = wiki.find((r) => r.type === 'web.webpagedetails.pageViews')?.vars || {};
    if (wv.eVar1 !== 'wiki:site:search') failures.push(`${lang}: wiki search eVar1 = ${wv.eVar1}`);
    if (!/\?q=impl&utm_source=test/.test(wv.eVar10 || '') || /[?#]/.test(wv.eVar9 || '?')) failures.push(`${lang}: wiki search eVar9/eVar10 = ${wv.eVar9} / ${wv.eVar10}`);
    console.log(lang, [...shop, ...media].map((r) => `${r.name || r.type}: ${JSON.stringify(r.vars)}`).join('\n   '));
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
  console.log('Adobe variable checks passed.');
})();
