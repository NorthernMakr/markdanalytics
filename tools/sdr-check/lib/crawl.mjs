// Browser side: crawl pages, run journeys, record data layer pushes and analytics requests.
// Uses the pre-installed Playwright. Nothing is sent anywhere by this tool itself.
import { requireDep, INSTALL_HINT } from './deps.mjs';
import { parseRequest, classifyRequest } from './parsers.mjs';

export function loadPlaywright() {
  return requireDep('playwright', 'Playwright was not found. ' + INSTALL_HINT);
}

// Runs in every page before the page's own scripts: records every push to both data layers (window.dataLayer and
// window.adobeDataLayer). A digitalData object is read at the end of each page instead (see reconcile).
const INIT_SCRIPT = `(() => {
  if (window.top !== window) return;
  const docId = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const send = (kind, payload) => { try { window.__sdrPush(JSON.stringify({ kind, docId, url: location.href, payload })); } catch (e) {} };
  const clone = (x) => { try { return JSON.parse(JSON.stringify(x)); } catch (e) { return { event: '(unserialisable)' }; } };
  send('doc', null);
  const hook = (name) => {
    const wrap = (arr) => {
      if (!Array.isArray(arr) || arr.__sdrHooked) return arr;
      Object.defineProperty(arr, '__sdrHooked', { value: true, enumerable: false });
      arr.forEach((e) => send('push', { layer: name, entry: clone(e) }));
      const orig = arr.push;
      arr.push = function () { for (const a of arguments) { if (a && typeof a === 'object' && !('length' in a && typeof a.callee === 'function')) send('push', { layer: name, entry: clone(a) }); } return orig.apply(this, arguments); };
      return arr;
    };
    let value = window[name];
    if (value) wrap(value);
    Object.defineProperty(window, name, { configurable: true, enumerable: true, get() { return value; }, set(v) { value = wrap(v); } });
  };
  hook('dataLayer'); hook('adobeDataLayer');
})();`;

const SKIP_EXT = /\.(pdf|xlsx?|docx?|pptx?|zip|csv|json|xml|txt|png|jpe?g|gif|svg|webp|ico|mp4|webm|mp3|css|js|woff2?|rss)$/i;
const SKIP_PATH = /^\/(cdn-cgi|downloads|ee|api)\//;

const NODE_HOSTS = new Map(); // host name -> address, so Node (not only the browser) can reach local test sites
export function hostRules(map) {
  if (!map) return [];
  for (const p of map.split(',')) { const [a, b] = p.split('='); if (a && b) NODE_HOSTS.set(a.trim(), b.trim()); }
  return [`--host-resolver-rules=${map.split(',').map((p) => { const [a, b] = p.split('='); return `MAP ${a.trim()} ${b.trim()}`; }).join(', ')}`];
}

export class Recorder {
  constructor() {
    this.pushes = []; this.hits = []; this.pages = []; this.docs = new Map(); this.seq = 0;
    this.requestIds = new Set(); this.rawHitCount = 0; this.pageUrls = new Set(); this.lastActivity = Date.now();
  }
  async attach(context, { blockCollection, origin }) {
    await context.addInitScript(INIT_SCRIPT);
    const current = new Map(); // page -> docId
    await context.exposeBinding('__sdrPush', (source, json) => {
      let m; try { m = JSON.parse(json); } catch { return; }
      current.set(source.page, m.docId);
      this.lastActivity = Date.now();
      if (m.kind === 'doc') {
        this.docs.set(m.docId, { docId: m.docId, url: m.url, order: this.docs.size + 1, via: this.via });
        this.pageUrls.add(m.url);
      } else if (m.kind === 'push') {
        this.pushes.push({ docId: m.docId, layer: m.payload.layer, entry: m.payload.entry, url: m.url, seq: this.seq++ });
      }
    });
    context.on('page', (page) => {
      page.on('request', (req) => {
        const tool = classifyRequest(req.url());
        if (!tool) return;
        // The Web SDK sends the same request twice when the first try fails (a keepalive or beacon call that can't
        // connect, then a plain fetch) and reuses the requestId. One request is one hit, so repeats are ignored.
        const rid = tool === 'adobe-websdk' ? new URL(req.url()).searchParams.get('requestId') : null;
        if (rid) { if (this.requestIds.has(rid)) return; this.requestIds.add(rid); }
        this.lastActivity = Date.now();
        const docId = current.get(page);
        const doc = this.docs.get(docId);
        const hits = parseRequest({ url: req.url(), postData: req.postData() || '', pageUrl: doc && doc.url });
        for (const h of hits) { this.hits.push({ ...h, docId, seq: this.seq++, requestHost: new URL(req.url()).host }); }
        this.rawHitCount++;
      });
    });
    // A local test site speaks plain http, but the Web SDK always calls https://<host>/ee/... (the stand-in Edge in
    // src/worker.ts). Nothing listens on that address, so the checker hands those calls to the site over http. Without
    // this the SDK never gets an identity back and delays or repeats its requests, which would be reported as site faults.
    const site = new URL(origin);
    if (site.protocol === 'http:') {
      const target = `http://${NODE_HOSTS.get(site.hostname) || site.hostname}:${site.port || 80}`;
      await context.route(`https://${site.hostname}/ee/**`, async (route) => {
        try {
          const r = await route.fetch({ url: route.request().url().replace(`https://${site.hostname}`, target), headers: { ...route.request().headers(), host: site.host } });
          await route.fulfill({ response: r });
        } catch { await route.abort().catch(() => {}); }
      });
    }
    if (blockCollection) {
      await context.route((u) => !!classifyRequest(u.toString()) && new URL(u).origin !== origin, (route) => route.fulfill({ status: 204, body: '' }));
    }
    this.current = current;
  }
  // Wait until nothing new has been pushed or sent for `quiet` ms (hits can trail the push that caused them)
  async settle(page, quiet = 700, max = 6000) {
    const start = Date.now();
    while (Date.now() - this.lastActivity < quiet && Date.now() - start < max) await page.waitForTimeout(100);
  }
  // Add anything that is in the arrays but was not seen by the hook (for example pushes made before it)
  async reconcile(page) {
    let docId, arrays;
    try {
      arrays = await page.evaluate(() => {
        const copy = (e) => { try { return JSON.parse(JSON.stringify(e)); } catch (x) { return null; } };
        const arr = (a) => (Array.isArray(a) ? a.map(copy) : []);
        // digitalData (the W3C customer experience data layer) is an object, not a list of pushes: keep its state at the end of the page
        const dd = window.digitalData && typeof window.digitalData === 'object' && !Array.isArray(window.digitalData) ? copy(window.digitalData) : null;
        return JSON.stringify({ dataLayer: arr(window.dataLayer), adobeDataLayer: arr(window.adobeDataLayer), digitalData: dd ? [dd] : [] });
      });
      docId = this.current.get(page);
    } catch { return; }
    const have = new Set(this.pushes.filter((p) => p.docId === docId).map((p) => p.layer + JSON.stringify(p.entry)));
    const doc = this.docs.get(docId);
    const a = JSON.parse(arrays);
    for (const layer of ['dataLayer', 'adobeDataLayer', 'digitalData']) {
      for (const entry of a[layer]) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const k = layer + JSON.stringify(entry);
        if (!have.has(k)) { have.add(k); this.pushes.push({ docId, layer, entry, url: doc && doc.url, seq: this.seq++, late: true }); }
      }
    }
  }
}

export async function scrollToBottom(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.6));
    for (let i = 0; i < 80; i++) {
      window.scrollBy(0, step);
      await new Promise((r) => setTimeout(r, 120));
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) break;
    }
  }).catch(() => {});
}

export async function visit(page, url, rec, { wait = 800 } = {}) {
  const res = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(wait);
  await scrollToBottom(page);
  await page.waitForTimeout(wait);
  await rec.settle(page);
  await rec.reconcile(page);
  return res ? res.status() : null;
}

const key = (u) => { const x = new URL(u); return x.origin + x.pathname; };
const groupOf = (u) => { const seg = new URL(u).pathname.split('/').filter(Boolean); const fr = seg[0] === 'fr'; return (fr ? 'fr:' : '') + (seg[fr ? 1 : 0] || ''); };

export async function crawl(browser, { start, maxPages, wait, blockCollection, locale }) {
  const origin = new URL(start).origin;
  const rec = new Recorder();
  const context = await browser.newContext({ locale: locale || 'en-US' });
  await rec.attach(context, { blockCollection, origin });
  const page = await context.newPage();
  const frontier = [key(start)];
  const queued = new Set(frontier);
  const visited = [];
  const groupsSeen = new Set();
  while (visited.length < maxPages && frontier.length) {
    // prefer a section of the site not visited yet, otherwise first in line
    let idx = frontier.findIndex((u) => !groupsSeen.has(groupOf(u)));
    if (idx < 0) idx = 0;
    const url = frontier.splice(idx, 1)[0];
    groupsSeen.add(groupOf(url));
    rec.via = 'crawl';
    const entry = { url, status: null, error: null };
    try {
      entry.status = await visit(page, url, rec, { wait });
      const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href));
      for (const l of links) {
        let u; try { u = new URL(l); } catch { continue; }
        if (u.origin !== origin || !/^https?:$/.test(u.protocol) || SKIP_EXT.test(u.pathname) || SKIP_PATH.test(u.pathname)) continue;
        const k = key(l);
        if (!queued.has(k)) { queued.add(k); frontier.push(k); }
      }
    } catch (e) { entry.error = String(e.message || e).split('\n')[0]; }
    visited.push(entry);
  }
  await context.close();
  return { rec, visited };
}

export async function runJourney(browser, journey, { start, wait, blockCollection, locale }) {
  const origin = new URL(start).origin;
  const rec = new Recorder();
  rec.via = journey.name;
  const context = await browser.newContext({ locale: locale || 'en-US' });
  await rec.attach(context, { blockCollection, origin });
  const page = await context.newPage();
  const result = { name: journey.name, description: journey.description || '', steps: [], ok: true };
  const abs = (u) => new URL(u, origin + '/').toString();
  for (const [i, step] of journey.steps.entries()) {
    const label = describeStep(step);
    try {
      if (step.goto !== undefined) await page.goto(abs(step.goto), { waitUntil: 'load', timeout: 30000 });
      else if (step.click) { await page.locator(step.click).first().click({ timeout: 8000 }); await page.waitForLoadState('load').catch(() => {}); }
      else if (step.fill) await page.locator(step.fill).first().fill(String(step.value ?? ''), { timeout: 8000 });
      else if (step.select) await page.selectOption(step.select, String(step.value), { timeout: 8000 });
      else if (step.check) await page.check(step.check, { timeout: 8000 });
      else if (step.stub) {
        // Answer requests to this address from the browser, so the site's server never sees them. Used to send a form
        // that would otherwise send real mail. The page runs as it would for a visitor; only the answer is made up.
        const answer = step.json === undefined ? {} : step.json;
        await page.route(step.stub, (route) => route.fulfill({ status: Number(step.status || 200), contentType: 'application/json', body: JSON.stringify(answer) }));
      }
      else if (step.press) await page.locator(step.press).first().press(step.key || 'Enter', { timeout: 8000 });
      else if (step.waitForUrl) await page.waitForURL(new RegExp(step.waitForUrl), { timeout: 10000 });
      else if (step.wait !== undefined) await page.waitForTimeout(Number(step.wait));
      else if (step.scrollToBottom) await scrollToBottom(page);
      else if (step.playVideo) {
        await page.evaluate(async ({ sel, finish }) => {
          const v = document.querySelector(sel); if (!v) throw new Error('no video element');
          v.muted = true; await v.play();
          if (finish) { await new Promise((r) => setTimeout(r, 600)); v.currentTime = Math.max(0, (v.duration || 30) - 0.8); }
        }, { sel: step.playVideo === true ? 'video' : step.playVideo, finish: !!step.finish });
      } else throw new Error('Unknown step: ' + JSON.stringify(step));
      if (step.wait === undefined) await rec.settle(page, 500, 4000);
      result.steps.push({ step: label, ok: true });
    } catch (e) {
      result.ok = false;
      result.steps.push({ step: label, ok: false, error: String(e.message || e).split('\n')[0] });
      break;
    }
  }
  await page.waitForTimeout(wait);
  await rec.settle(page);
  await rec.reconcile(page);
  await context.close();
  return { rec, result };
}

function describeStep(s) {
  const k = Object.keys(s).find((x) => !['value', 'key', 'finish', 'note', 'json', 'status'].includes(x));
  return `${k}${s[k] !== true ? ' ' + JSON.stringify(s[k]) : ''}${s.value !== undefined ? ' = ' + JSON.stringify(s.value) : ''}`;
}
