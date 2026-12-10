import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { buildDraft, convention } from '../lib/draft.mjs';
import { draftWorkbook, draftMarkdown } from '../lib/draft-report.mjs';
import { buildXlsx } from '../lib/xlsx-write.mjs';
import { loadSdrJson, fromTable } from '../lib/sdr-load.mjs';
import { evaluate } from '../lib/evaluate.mjs';

// Three page loads on a site with an Adobe Client Data Layer, like this site.
function acdlSite() {
  const pushes = [], hits = [];
  const pages = [
    { id: 'd1', name: 'wiki:home', section: 'wiki', url: 'https://x.test/' },
    { id: 'd2', name: 'shop:product:tent', section: 'shop', url: 'https://x.test/shop/tent/' },
    { id: 'd3', name: 'media:article:storm', section: 'media', url: 'https://x.test/news/storm/' },
    { id: 'd4', name: 'wiki:about', section: 'wiki', url: 'https://x.test/about/' },
    { id: 'd5', name: 'Shop:Cart', section: 'shop', url: 'https://x.test/shop/cart/' },
  ];
  for (const p of pages) {
    pushes.push({ docId: p.id, layer: 'adobeDataLayer', entry: { event: 'page loaded', page: { name: p.name, section: p.section, language: 'en-CA' } }, url: p.url });
    hits.push({ tool: 'adobe-websdk', kind: 'page-view', eventName: 'page view', docId: p.id, pageUrl: p.url, events: [], variables: { pageName: p.name, eVar1: p.name, eVar2: 'en-CA', channel: p.section } });
  }
  // a link click on two pages, a search on one
  for (const id of ['d1', 'd2']) {
    pushes.push({ docId: id, layer: 'adobeDataLayer', entry: { event: 'link clicked', link: { name: 'header:nav:shop' } }, url: '' });
    hits.push({ tool: 'adobe-websdk', kind: 'interaction', eventName: 'link clicked', docId: id, pageUrl: '', events: ['event5'], variables: { eVar1: pages.find((x) => x.id === id).name, eVar2: 'en-CA', eVar10: 'header:nav:shop' } });
  }
  pushes.push({ docId: 'd3', layer: 'adobeDataLayer', entry: { event: 'search performed', search: { term: 'tide' } }, url: '' });
  hits.push({ tool: 'adobe-websdk', kind: 'interaction', eventName: 'search performed', docId: 'd3', pageUrl: '', events: ['event9'], variables: { eVar1: 'media:article:storm', eVar2: 'en-CA', eVar24: 'tide' } });
  hits.push({ tool: 'ga4', kind: 'page-view', eventName: 'page_view', docId: 'd1', pageUrl: 'https://x.test/', events: [], variables: { 'ep.page_name': 'wiki:home' } });
  return { pushes, hits, pageUrls: pages.map((p) => p.url) };
}

test('draft: finds when each variable is sent, its data layer source and its value pattern', () => {
  const d = buildDraft(acdlSite(), { url: 'https://x.test/', date: '2026-12-10' });
  const v = (n) => d.variables.find((x) => x.adobe === n);
  assert.equal(v('eVar1').check.when, 'every-hit');
  assert.equal(v('eVar1').check.source, 'page.name');
  assert.equal(v('pageName').check.when, 'page-view');
  assert.equal(v('eVar2').check.source, 'page.language');
  assert.equal(v('event5').check.when, 'event:link clicked');
  assert.equal(v('eVar24').check.source, 'search.term');
  // most page names are lower case and colon separated; "Shop:Cart" is listed as off the pattern
  const c = v('eVar1').draft.convention;
  assert.ok(c.share >= 0.8 && c.share < 1);
  assert.deepEqual(c.exceptions, ['Shop:Cart']);
  assert.ok(v('eVar1').check.pattern);
  assert.equal(d.ga4[0].event, 'page_view');
  assert.equal(d.variables[0].adobe, 'pageName'); // standard variables first, then eVars in number order
});

test('draft: goes straight back into the checker, and the same scan passes, apart from values off the pattern', () => {
  const obs = acdlSite();
  const d = buildDraft(obs, { url: 'https://x.test/' });
  const sdr = loadSdrJson(d);
  const r = evaluate(sdr.rules, obs);
  const fails = r.findings.filter((f) => f.level === 'FAIL');
  assert.ok(fails.every((f) => f.kind === 'pattern'), JSON.stringify(fails.map((f) => f.title)));
  assert.ok(fails.some((f) => f.variable === 'eVar1'));
  assert.equal(r.findings.filter((f) => f.kind === 'undocumented').length, 0);
});

test('draft: a site with only window.dataLayer (tag manager style) still gets sources', () => {
  const pushes = [], hits = [];
  for (const [i, n] of ['home', 'products', 'contact', 'blog', 'careers'].entries()) {
    const id = `g${i}`;
    pushes.push({ docId: id, layer: 'dataLayer', entry: { 'gtm.start': 1 }, url: '' });
    pushes.push({ docId: id, layer: 'dataLayer', entry: { event: 'gtm.js' }, url: '' });
    pushes.push({ docId: id, layer: 'dataLayer', entry: { event: 'pageview', pageType: n === 'home' ? 'home' : 'content', pageTitle: n }, url: '' });
    hits.push({ tool: 'adobe-appmeasurement', kind: 'page-view', eventName: 'page view', docId: id, pageUrl: `https://y.test/${n}`, events: [], variables: { pageName: `y:${n}`, prop1: n === 'home' ? 'home' : 'content' } });
  }
  const d = buildDraft({ pushes, hits, pageUrls: [] });
  const prop1 = d.variables.find((x) => x.adobe === 'prop1');
  assert.equal(prop1.check.source, 'pageType');
  assert.deepEqual(d.dataLayer.layers, ['dataLayer']);
});

test('draft: personal data is masked and gets no pattern', () => {
  const obs = acdlSite();
  for (const h of obs.hits.filter((x) => x.kind === 'page-view')) h.variables.eVar30 = 'someone@example.com';
  const d = buildDraft(obs);
  const v = d.variables.find((x) => x.adobe === 'eVar30');
  assert.ok(!JSON.stringify(v).includes('someone@example.com'));
  assert.ok(!v.check || !v.check.pattern);
  assert.ok(v.draft.notes.some((n) => /personal data/.test(n)));
});

test('convention: no pattern for free text, number pattern for numbers', () => {
  assert.equal(convention(['Home Page', 'About Us', 'Contact', 'Shop', 'News']), null);
  assert.equal(convention(['1', '22', '3', '4', '5']).pattern, '^[0-9]+$');
  assert.equal(convention(['a', 'b']), null);
});

// Read a sheet back out of an .xlsx built here (no outside packages): unzip, then pull the inline strings per row.
function readBack(buf, sheetNo) {
  let i = buf.length - 22; while (buf.readUInt32LE(i) !== 0x06054b50) i--;
  let p = buf.readUInt32LE(i + 16); const n = buf.readUInt16LE(i + 10); const files = {};
  for (let k = 0; k < n; k++) {
    const nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42), size = buf.readUInt32LE(p + 20);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString();
    const ln = buf.readUInt16LE(off + 26), le = buf.readUInt16LE(off + 28);
    files[name] = zlib.inflateRawSync(buf.slice(off + 30 + ln + le, off + 30 + ln + le + size)).toString();
    p += 46 + nameLen + extra + comment;
  }
  const xml = files[`xl/worksheets/sheet${sheetNo}.xml`];
  const un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  return [...xml.matchAll(/<row r="\d+">(.*?)<\/row>/g)].map((m) => {
    const out = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"[^>]*>(?:<v>([^<]*)<\/v>|<is><t[^>]*>([\s\S]*?)<\/t><\/is>)<\/c>/g)) {
      const col = [...c[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      out[col] = c[2] !== undefined ? Number(c[2]) : un(c[3]);
    }
    return Array.from(out, (x) => (x === undefined ? null : x));
  });
}

test('xlsx: the draft workbook reads back through the checker\'s own Excel column matching', () => {
  const d = buildDraft(acdlSite(), { url: 'https://x.test/' });
  const buf = draftWorkbook(d);
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  const rows = readBack(buf, 1);
  assert.equal(rows[0][0], 'Variable');
  const sdr = fromTable(rows, { format: 'xlsx' });
  assert.equal(sdr.rules.length, d.variables.length);
  const e1 = sdr.rules.find((r) => r.variable === 'eVar1');
  assert.equal(e1.check.source, 'page.name');
  assert.equal(e1.status, 'live');
  assert.match(draftMarkdown(d), /\| eVar1 \| Every hit \| page.name \|/);
});

test('xlsx: escapes text and keeps numbers as numbers', () => {
  const buf = buildXlsx([{ name: 'S', rows: [['a', 'b'], ['<x & "y">', 42]] }]);
  const rows = readBack(buf, 1);
  assert.deepEqual(rows[1], ['<x & "y">', 42]);
});
