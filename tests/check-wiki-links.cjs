// Wiki link tracking check (product page spec section 4, extended to the wiki; src/scripts/link-names.ts).
// On the home page, a content page with body links, downloads and links to other sites (/implementation/sdr/)
// and a hub page (/implementation/), in English and in French, this clicks EVERY link on the page (navigation is
// prevented, the click handlers still run) and checks:
//   - a link in a region sends exactly one push with a link name (link_click, file_download or outbound_click;
//     link clicked, file downloaded or exit link clicked), and a link outside any region, a same-page anchor and
//     the menu caret buttons send none
//   - names are lowercase words joined by colons, 100 characters at most
//   - the same name list on the English and French version of each page
//   - normal, download and outbound links send the right event with its fields (file_name, file_extension,
//     link_domain, link_url, link_name, link_region)
//   - the Adobe hit of each click carries prop22 = eVar22 = name, prop23 = eVar23 = region, event5 (and event17 for a
//     download, event18 for an exit link) and the XDM web interaction type other, download or exit
// Usage: node tests/check-wiki-links.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://lab.test:8787';
const FORMAT = /^[a-z0-9-]+(:[a-z0-9-]+)*$/;

const PAGES = [
  ['home', '/', '/fr/'],
  ['content page', '/implementation/sdr/', '/fr/mise-en-oeuvre/sdr/'],
  ['hub page', '/implementation/', '/fr/mise-en-oeuvre/'],
];

// Names that must appear (the same in both languages)
const EXPECTED = {
  home: ['header:logo', 'header:contact', 'header:search', 'header:nav:implementation', 'header:nav:store', 'header:nav:implementation:adobe-analytics', 'header:nav:implementation:adobe-analytics:approach', 'header:nav:implementation:google-analytics',
    'header:nav:implementation:implementation-artifacts', 'header:nav:implementation:implementation-artifacts:sdr', 'footer:contact', 'footer:sitemap', 'footer:rss',
    'home:trail:1:business-requirements', 'home:trail:2:adobe-analytics-approach', 'home:trail:2:ga4-approach', 'home:trail:4:solution-design-reference-sdr', 'home:trail:6:demo-store',
    'home:demo-sites:store:catalog', 'home:demo-sites:news:media-home', 'home:contact:contact-me'],
  'content page': ['header:logo', 'body:breadcrumb:implementation', 'body:link:implementation-sdr-developers', 'body:download:markdanalytics-sdr-xlsx',
    'body:exit:experienceleague-adobe-com-docs'],
  'hub page': ['header:logo', 'body:hub:implementation-sdr', 'body:hub:implementation-product-page-specification'],
};

// Runs in the page: click every anchor and button (programmatically) and report what each one sent.
async function clickAll(page) {
  await page.evaluate(() => {
    document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true);
    document.addEventListener('submit', (e) => e.preventDefault(), true);
  });
  const count = await page.evaluate(() => document.querySelectorAll('a[href], .nav-sub-toggle, .search-box button').length);
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push(await page.evaluate((i) => {
      const el = document.querySelectorAll('a[href], .nav-sub-toggle, .search-box button')[i];
      const href = el.getAttribute('href') || '';
      const u = el.href ? new URL(el.href) : null;
      const bare = (h) => h.replace(/^www\./, '');
      const external = !!u && /^https?:$/.test(u.protocol) && bare(u.hostname) !== bare(location.hostname);
      const samePage = !!u && !external && u.hash && u.pathname === location.pathname && u.search === location.search;
      const web = !!u && /^https?:$/.test(u.protocol);
      const tracked = (web || el.tagName === 'BUTTON') && !samePage && !!el.closest('[data-region]') && !el.closest('[data-link-skip]');
      const g = window.dataLayer.length, a = window.adobeDataLayer.length;
      el.click();
      return {
        i, href, external, tracked, isLang: !!el.closest('.lang-switch'), isButton: el.tagName === 'BUTTON', text: (el.textContent || '').trim().slice(0, 40),
        ga4: window.dataLayer.slice(g).filter((e) => e && (e.link_name || e.event === 'link_click')),
        adobe: window.adobeDataLayer.slice(a).filter((e) => e && e.link && e.link.name),
      };
    }, i));
  }
  await page.waitForTimeout(1500);
  const hits = await page.evaluate(() => (window.labEdgeLog || []).filter((e) => e.xdm && e.data && e.data.lab && e.data.lab.link && e.data.lab.link.name)
    .map((e) => ({ name: e.data.lab.link.name, event: e.data.lab.link ? e.xdm.web.webInteraction.name : '', type: e.xdm.web.webInteraction.type, v: e.data.__adobe.analytics })));
  return { rows, hits };
}

(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1'] });
  const failures = [];
  const seen = { link: 0, download: 0, exit: 0 };
  const sample = {};
  for (const [label, enPath, frPath] of PAGES) {
    const names = {};
    for (const [lang, path] of [['en', enPath], ['fr', frPath]]) {
      const ctx = await browser.newContext({ locale: 'en-US' });
      const page = await ctx.newPage();
      await page.goto(B + path);
      await page.waitForTimeout(1000);
      const { rows, hits } = await clickAll(page);
      const where = `${label} ${lang}`;
      names[lang] = [];
      let tracked = 0;
      for (const r of rows) {
        const id = `${where} [${r.text || r.href}]`;
        if (!r.tracked) {
          if (r.ga4.length || r.adobe.length) failures.push(`${id}: not meant to be tracked but sent ${r.ga4.length + r.adobe.length} push(es)`);
          continue;
        }
        tracked++;
        if (r.ga4.length !== 1) { failures.push(`${id}: ${r.ga4.length} dataLayer pushes with a link name, expected 1 (${r.href})`); continue; }
        if (r.adobe.length !== 1) { failures.push(`${id}: ${r.adobe.length} adobeDataLayer pushes with a link name, expected 1`); continue; }
        const g = r.ga4[0], a = r.adobe[0];
        const name = g.link_name;
        names[lang].push(r.isLang ? name.replace(/:(en|fr)$/, ':{to}') : name); // the language switch points the other way
        if (!FORMAT.test(name) || name.length > 100) failures.push(`${id}: bad name "${name}"`);
        if (a.link.name !== name || a.link.region !== g.link_region) failures.push(`${id}: GA4 and Adobe names differ`);
        const isDownload = /\/downloads\//.test(r.href) || /\.(xlsx?|pdf|json|csv|zip)$/i.test(r.href);
        const kind = r.external ? 'exit' : isDownload ? 'download' : 'link';
        seen[kind]++;
        if (r.isLang) {
          if (g.event !== 'language_switch' || a.event !== 'language switched' || name !== `header:language:${lang === 'en' ? 'fr' : 'en'}`) failures.push(`${id}: language switch sent ${g.event} / ${a.event} named ${name}`);
        } else if (r.isButton && kind === 'link') {
          if (name !== 'header:search') failures.push(`${id}: the search button should be header:search, got ${name}`);
        } else if (kind === 'link') {
          if (g.event !== 'link_click' || a.event !== 'link clicked') failures.push(`${id}: expected link_click / link clicked, got ${g.event} / ${a.event}`);
        } else if (kind === 'download') {
          if (g.event !== 'file_download' || a.event !== 'file downloaded') failures.push(`${id}: expected file_download / file downloaded, got ${g.event} / ${a.event}`);
          const file = decodeURIComponent(r.href.split('?')[0].split('/').pop());
          if (g.file_name !== file || g.file_extension !== file.split('.').pop().toLowerCase() || !g.link_url) failures.push(`${id}: file_download fields wrong ${JSON.stringify(g)}`);
          if (!a.file || a.file.name !== file || a.file.extension !== g.file_extension || !a.link.url) failures.push(`${id}: file downloaded fields wrong ${JSON.stringify(a)}`);
          if (!/^body:download:/.test(name) && g.link_region === 'body') failures.push(`${id}: download name should start with body:download:, got ${name}`);
        } else {
          if (g.event !== 'outbound_click' || a.event !== 'exit link clicked') failures.push(`${id}: expected outbound_click / exit link clicked, got ${g.event} / ${a.event}`);
          if (g.link_domain !== new URL(r.href).hostname || !g.link_url || /[?#]/.test(g.link_url)) failures.push(`${id}: outbound_click fields wrong ${JSON.stringify(g)}`);
          if (!a.link.url || /[?#]/.test(a.link.url)) failures.push(`${id}: exit link url wrong ${JSON.stringify(a)}`);
          if (g.link_region === 'body' && !/^body:exit:/.test(name)) failures.push(`${id}: outbound name should start with body:exit:, got ${name}`);
        }
      }
      // Adobe: every named click made a hit with the matching variables
      const named = hits.length;
      if (named < tracked) failures.push(`${where}: ${tracked} tracked clicks but only ${named} Adobe hits with a link name`);
      for (const h of hits) {
        const v = h.v;
        if (v.prop22 !== h.name || v.eVar22 !== h.name) failures.push(`${where} ${h.name}: prop22 ${v.prop22} / eVar22 ${v.eVar22}`);
        if (!v.prop23 || v.prop23 !== v.eVar23) failures.push(`${where} ${h.name}: prop23 ${v.prop23} / eVar23 ${v.eVar23}`);
        const ev = String(v.events || '').split(',');
        if (!ev.includes('event5')) failures.push(`${where} ${h.name}: no event5`);
        if (h.event === 'file downloaded' && (!ev.includes('event17') || h.type !== 'download')) failures.push(`${where} ${h.name}: download without event17 / type download (${v.events}, ${h.type})`);
        if (h.event === 'exit link clicked' && (!ev.includes('event18') || h.type !== 'exit')) failures.push(`${where} ${h.name}: exit without event18 / type exit (${v.events}, ${h.type})`);
        if (h.event === 'link clicked' && (ev.includes('event17') || ev.includes('event18') || h.type !== 'other')) failures.push(`${where} ${h.name}: plain link has event17/18 or the wrong type`);
        for (const k of ['eVar1', 'eVar2', 'eVar3', 'eVar6', 'eVar9', 'eVar10', 'eVar11', 'eVar21']) if (!v[k]) failures.push(`${where} ${h.name}: missing ${k}`);
      }
      // Expected names
      for (const want of EXPECTED[label]) if (!names[lang].includes(want)) failures.push(`${where}: expected the name ${want}`);
      console.log(`${where}: ${tracked} tracked links, ${new Set(names[lang]).size} different names`);
      await ctx.close();
    }
    const en = [...new Set(names.en)].sort(), fr = [...new Set(names.fr)].sort();
    const onlyEn = en.filter((n) => !fr.includes(n)), onlyFr = fr.filter((n) => !en.includes(n));
    if (onlyEn.length || onlyFr.length) failures.push(`${label}: names differ between languages. Only EN: ${onlyEn.join(', ')}. Only FR: ${onlyFr.join(', ')}`);
    sample[label] = en;
  }
  await browser.close();
  console.log(`Clicks by kind: ${seen.link} links, ${seen.download} downloads, ${seen.exit} links to other sites`);
  if (!seen.download || !seen.exit) failures.push('the pages did not include both a download and a link to another site');
  if (process.env.SHOW_NAMES) console.log(JSON.stringify(sample, null, 1));
  if (failures.length) { console.log([...new Set(failures)].slice(0, 60).join('\n')); process.exit(1); }
  console.log('Wiki link checks passed.');
})();
