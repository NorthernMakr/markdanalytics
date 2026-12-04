// Implementation map check (src/components/ImplementationMap.astro, src/scripts/link-names.ts).
// On the Google Analytics approach page, in English and in French, this clicks the SAME step ("Custom dimensions") in the
// desktop diagram (an SVG link) and in the phone list (an HTML link). Navigation is NOT blocked: the click really leaves the
// page, so the destination is checked too. It checks:
//   - each click sends exactly one GA4 link_click and exactly one Adobe "link clicked", with the same link name
//     on both layouts, the same name in English and French, and the destination of the step (the GA4 part of Variable setup)
//   - the phone list shows a status for every step with no page: "Property and data stream" is partial, "Permissions" planned
//   - the GA4 page has the status table (id imap-status-table), its link target exists, and the table has the GA4 steps
//   - the map's accessible description only mentions a table when the page has one (GA4 page and Adobe approach page)
//   - the home page offers both approaches at "The approach", and all four destinations open in the right language
// Usage: node tests/check-map-links.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';
const FORMAT = /^[a-z0-9-]+(:[a-z0-9-]+)*$/;

const LANGS = {
  en: { ga4: '/process/google-analytics-approach/', adobe: '/process/adobe-analytics-approach/', home: '/', step: 'Custom dimensions',
    dest: '/process/variable-setup/', partial: '(partial or simulated)', planned: '(planned)' },
  fr: { ga4: '/fr/processus/approche-google-analytics/', adobe: '/fr/processus/approche-adobe-analytics/', home: '/fr/', step: 'Dimensions personnalisées',
    dest: '/fr/processus/configuration-des-variables/', partial: '(partiel ou simulé)', planned: '(prévu)' },
};
const STEPS = { en: ['Property and data stream', 'Enhanced measurement', 'Consent mode'], fr: ['Propriété et flux de données', 'Mesure améliorée', 'Mode de consentement'] };
const STEP_PLANNED = { en: 'Permissions', fr: 'Autorisations' };

(async () => {
  const failures = [];
  const fail = (m) => failures.push(m);
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const names = {};

  async function newPage(viewport) {
    const ctx = await browser.newContext({ viewport, locale: 'en-US' });
    // The SDK always calls https://<host>/ee/; answer it so the page never waits on a network that is not there
    await ctx.route((u) => u.pathname.includes('/ee/'), (r) => r.fulfill({ status: 204, body: '' }));
    await ctx.addInitScript(() => {
      const hook = (arr, tag) => {
        const push = arr.push.bind(arr);
        arr.push = function () {
          for (const e of arguments) if (e && typeof e === 'object' && (e.event === 'link_click' || e.event === 'link clicked')) console.log('LABHIT ' + JSON.stringify({ tag, event: e.event, name: e.link_name || (e.link && e.link.name) }));
          return push.apply(arr, arguments);
        };
        return arr;
      };
      window.dataLayer = hook([], 'ga4');
      window.adobeDataLayer = hook([], 'adobe');
    });
    const page = await ctx.newPage();
    const hits = [];
    page.on('console', (m) => { if (m.text().startsWith('LABHIT ')) hits.push(JSON.parse(m.text().slice(7))); });
    return { ctx, page, hits };
  }

  for (const [lang, L] of Object.entries(LANGS)) {
    for (const [layout, viewport, sel] of [['desktop diagram', { width: 1280, height: 900 }, 'svg a'], ['phone list', { width: 390, height: 844 }, '.imap-list a']]) {
      const id = `${lang} ${layout}`;
      const { ctx, page, hits } = await newPage(viewport);
      await page.goto(B + L.ga4, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      const link = page.locator(`${sel}:has-text("${L.step}")`).first();
      if (!(await link.count())) { fail(`${id}: no "${L.step}" link found`); await ctx.close(); continue; }
      await Promise.all([page.waitForURL((u) => u.pathname === L.dest, { timeout: 8000 }).catch(() => {}), link.click()]);
      await page.waitForTimeout(600);
      const ga4 = hits.filter((h) => h.tag === 'ga4' && h.event === 'link_click');
      const adobe = hits.filter((h) => h.tag === 'adobe' && h.event === 'link clicked');
      if (ga4.length !== 1) fail(`${id}: ${ga4.length} GA4 link_click pushes, expected 1`);
      if (adobe.length !== 1) fail(`${id}: ${adobe.length} Adobe "link clicked" pushes, expected 1`);
      const name = (ga4[0] && ga4[0].name) || '';
      if (ga4[0] && adobe[0] && ga4[0].name !== adobe[0].name) fail(`${id}: GA4 name "${ga4[0].name}" differs from Adobe name "${adobe[0].name}"`);
      if (name && !FORMAT.test(name)) fail(`${id}: link name "${name}" is not lowercase words joined by colons`);
      names[id] = name;
      const here = new URL(page.url());
      if (here.pathname !== L.dest || here.hash !== '#ga4') fail(`${id}: landed on ${here.pathname}${here.hash}, expected ${L.dest}#ga4`);
      console.log(`${id}: GA4 pushes ${ga4.length}, Adobe pushes ${adobe.length}, name "${name}", landed ${here.pathname}${here.hash}`);
      await ctx.close();
    }
    if (names[`${lang} desktop diagram`] !== names[`${lang} phone list`]) fail(`${lang}: desktop name "${names[`${lang} desktop diagram`]}" differs from phone name "${names[`${lang} phone list`]}"`);
  }
  if (names['en desktop diagram'] !== names['fr desktop diagram']) fail(`English name "${names['en desktop diagram']}" differs from French name "${names['fr desktop diagram']}"`);

  // Statuses, table, description (no clicks)
  for (const [lang, L] of Object.entries(LANGS)) {
    const { ctx, page } = await newPage({ width: 390, height: 844 });
    await page.goto(B + L.ga4, { waitUntil: 'networkidle' });
    const list = await page.locator('.imap-list').innerText();
    const line = (label) => list.split('\n').find((l) => l.startsWith(label)) || '';
    if (!line(STEPS[lang][0]).includes(L.partial)) fail(`${lang}: phone list shows "${line(STEPS[lang][0])}", expected ${L.partial}`);
    if (!line(STEP_PLANNED[lang]).includes(L.planned)) fail(`${lang}: phone list shows "${line(STEP_PLANNED[lang])}", expected ${L.planned}`);
    if (!(await page.locator('#imap-status-table').count())) fail(`${lang}: GA4 page has no #imap-status-table`);
    if (!(await page.locator('a[href="#imap-status-table"]').count())) fail(`${lang}: GA4 page has no link to #imap-status-table`);
    const table = await page.locator('#imap-status-table').innerText().catch(() => '');
    for (const s of STEPS[lang]) if (!table.includes(s)) fail(`${lang}: status table lacks "${s}"`);
    for (const p of [L.ga4, L.adobe]) {
      await page.goto(B + p, { waitUntil: 'networkidle' });
      const desc = await page.locator('#imap-desc').evaluate((e) => e.textContent);
      const hasTable = (await page.locator('#imap-status-table').count()) > 0;
      const claimsTable = /table below|tableau ci-dessous/.test(desc);
      if (claimsTable !== hasTable) fail(`${lang} ${p}: map description ${claimsTable ? 'mentions' : 'does not mention'} a table, but the page ${hasTable ? 'has' : 'has no'} one`);
    }
    await ctx.close();
  }

  // Home page: both approaches at "The approach"
  for (const [lang, L] of Object.entries(LANGS)) {
    const { ctx, page } = await newPage({ width: 1280, height: 900 });
    await page.goto(B + L.home, { waitUntil: 'networkidle' });
    const hrefs = await page.locator('[data-region="home"] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const want of [L.adobe, L.ga4]) {
      if (!hrefs.includes(want)) { fail(`${lang} home: no link to ${want} on the trail`); continue; }
      const status = await page.evaluate((u) => fetch(u).then((r) => r.status), want);
      if (status !== 200) fail(`${lang} home: ${want} answered ${status}`);
    }
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.error('\nMap link checks FAILED:\n - ' + failures.join('\n - ')); process.exit(1); }
  console.log('Map link checks passed.');
})();
