// Navigation hit check: a click that LEAVES the page must still send its analytics hit.
// Nothing here blocks navigation. Each scenario runs in fresh browser contexts (N times, default 5):
// open the page, wait for the page view hit, click, let the browser navigate, then check that the
// Web SDK request for the click ARRIVED at the Edge (the JSON body is parsed for the interaction name).
//
// Why a local HTTPS server: the Web SDK always calls https://<host>/ee/..., and the dev server speaks plain
// http. So this test starts a small HTTPS server (self-signed certificate, made with openssl) on port 443
// that passes every call on to the site's own mock Edge (src/worker.ts) and writes down what arrived.
// The browser is told to trust it and to resolve the test host to 127.0.0.1. "Arrived" is therefore
// measured on the server side, which is the truth a browser's developer tools can't give for a beacon
// sent while a page unloads. The SDK also only switches to sendBeacon once the page view response has
// given it an identity (ECID), so the page view has to succeed too.
// Page latency: a local server answers a page in about 15 ms, faster than any real network, and the Web SDK
// needs about 10 ms after the click to hand its beacon to the browser, so on a zero-latency server the click
// races the page change and loses now and then. By default each page request here is held for 100 ms (an
// ordinary connection). Set NAV_LATENCY_MS=0 to see the raw race, or another number of milliseconds.
// Needs permission to listen on port 443 (EDGE_PORT overrides it, but the SDK only calls 443).
// Usage: node tests/check-navigation-hits.cjs [base URL, default http://lab.test:8787] [runs per scenario]
const { chromium } = require('playwright');
const https = require('https');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const B = process.argv[2] || 'http://lab.test:8787';
const RUNS = Number(process.argv[3] || 5);
const BASE = new URL(B);
const LATENCY = Number(process.env.NAV_LATENCY_MS ?? 100);
const UPSTREAM_HOST = BASE.hostname === 'lab.test' ? '127.0.0.1' : BASE.hostname;

// [label, start path, selector, Adobe event name expected in the hit, expected link name or null (any)]
const SCENARIOS = [
  ['store menu link (product page)', '/shop/product/tidepool-daypack/', '.shop-nav li:nth-child(2) a', 'link clicked', 'header:nav:packs-and-bags'],
  ['language switch (product page)', '/shop/product/tidepool-daypack/', '.lang-switch a', 'language switched', 'header:language:fr'],
  ['language switch (wiki page)', '/implementation/sdr/', '.blog-lang a', 'language switched', 'header:language:fr'],
  ['wiki menu link', '/implementation/sdr/', '.blog-menu > ul > li:nth-child(1) > a, .blog-menu > ul > li:nth-child(1) .nav-split > a', 'link clicked', null],
  ['wiki body link', '/implementation/sdr/', 'main a[href^="/implementation/"]:not([href*="#"])', 'link clicked', null],
];

const arrived = []; // what the Edge received: { path, events: [{ interaction, link }] }
const parseEvents = (post) => {
  try {
    return (JSON.parse(post).events || []).map((e) => ({
      interaction: e.xdm?.web?.webInteraction?.name || e.xdm?.eventType,
      link: e.data?.lab?.link?.name,
    }));
  } catch { return []; }
};

function startEdge() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'navhits-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=lab.test',
    '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
  const server = https.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      arrived.push({ path: req.url, events: parseEvents(body.toString()) });
      const up = http.request({ host: UPSTREAM_HOST, port: BASE.port || 80, path: req.url, method: req.method, headers: { ...req.headers, host: BASE.host } }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      up.on('error', () => { res.writeHead(502); res.end(); });
      up.end(body);
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(Number(process.env.EDGE_PORT || 443), '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  const edge = await startEdge();
  const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${BASE.hostname} 127.0.0.1`], proxy: { server: 'http://127.0.0.1:1', bypass: BASE.hostname } });
  const failures = [];
  const rows = [];
  for (const [label, p, sel, event, name] of SCENARIOS) {
    let hits = 0, ran = 0, skipped = false;
    for (let i = 0; i < RUNS; i++) {
      const ctx = await browser.newContext({ locale: 'en-US', ignoreHTTPSErrors: true });
      if (LATENCY > 0) {
        await ctx.route(`${BASE.origin}/**`, (route) => {
          if (route.request().resourceType() === 'document') setTimeout(() => route.continue().catch(() => {}), LATENCY);
          else route.continue().catch(() => {});
        });
      }
      const page = await ctx.newPage();
      await page.goto(B + p);
      await page.waitForTimeout(1500); // the page view hit goes out first and gives the SDK its identity
      const target = page.locator(sel).first();
      if (!(await target.count())) { skipped = true; await ctx.close(); break; }
      const before = arrived.length;
      const startUrl = page.url();
      await Promise.all([
        page.waitForNavigation({ timeout: 5000 }).catch(() => {}),
        target.click(),
      ]);
      await page.waitForTimeout(1500);
      if (page.url() === startUrl) failures.push(`${label} run ${i + 1}: the click did not leave the page`);
      ran++;
      if (arrived.slice(before).some((r) => r.events.some((e) => e.interaction === event && (!name || e.link === name)))) hits++;
      await ctx.close();
    }
    if (skipped) { rows.push(`${label}: skipped (element not on the page)`); continue; }
    rows.push(`${label}: hit arrived ${hits}/${ran}`);
    if (hits !== ran) failures.push(`${label}: hit arrived in ${hits} of ${ran} tries`);
  }
  await browser.close();
  edge.close();
  console.log(`Added page latency: ${LATENCY} ms`);
  console.log(rows.join('\n'));
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
  console.log('Navigation hit checks passed.');
})().catch((e) => { console.error(e); process.exit(1); });
