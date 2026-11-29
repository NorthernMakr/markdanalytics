// News story article and video variables (SDR 1.7), one story in English and its French twin.
//
// Article (eVar31-38, prop31-38, event3):
//   - eVar31-38 are on EVERY Adobe hit on the story; props 31-38 only on its page view
//   - the values are English on the French page and equal the English page's, and match the SDR examples
//   - event3 (article read) is sent once, with the "content scrolled" hit for 75%, however often
//     the visitor scrolls up and down; pages that are not news stories send none of it
// Video (eVar41-49, prop41-50, event1, event2, event8, event15):
//   - every video hit has eVar41-49 and prop41-49 (same value per number), English on both pages
//   - event1 and event15=<length> on the start only, event2 and prop50=100 on the complete only,
//     prop50 = 10/25/50/75/90 on milestones, once each
//   - event8=<seconds> on start/milestone/pause/complete hits; the sum is close to the seconds actually played
// GA4 (data layer): the article keys in page_data_ready, the video_* parameters on every video event,
//   scroll_depth 75 once; the two values counted in tag management (title length, video length type) are
//   checked by running the container's own JavaScript.
// Usage: node tests/check-content-video.cjs [base URL, default http://lab.test:8787]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const B = process.argv[2] || 'http://lab.test:8787';

const STORY = {
  'en-CA': '/media/article/ferry-schedule-shakeup/',
  'fr-CA': '/fr/medias/article/nouvel-horaire-du-traversier/',
};
const ART = {
  eVar31: 'Island ferry schedule shakeup adds early sailings, drops late-night run',
  eVar32: 'Ferry schedule rewrite',
  eVar33: 'ferry-schedule-shakeup',
  eVar34: 'Dana Layer',
  eVar35: 'Transportation',
  eVar36: '2026-10-28',
  eVar37: '71',
  eVar38: '770',
};
const VID = {
  41: 'What the new ferry schedule means for commuters',
  42: 'ferry-schedule-explainer-final',
  43: 'vid-ferry-001',
  44: 'Dana Layer',
  45: 'Transportation',
  46: '2026-10-28',
  47: '47',
  48: '30',
  49: 'short',
};

(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP lab.test 127.0.0.1', '--autoplay-policy=no-user-gesture-required'] });
  const failures = [];
  const fail = (m) => failures.push(m);
  const seen = {}; // per language, for the EN = FR comparison
  const log = (page) => page.evaluate(() => (window.labEdgeLog || []).filter((e) => e.xdm).map((e) => ({
    type: e.xdm.eventType, name: e.xdm.web && e.xdm.web.webInteraction ? e.xdm.web.webInteraction.name : undefined,
    vars: (e.data && e.data.__adobe && e.data.__adobe.analytics) || {}, lab: e.data && e.data.lab,
  })));
  const eventList = (v) => (v.events ? String(v.events).split(',') : []);
  const hasEvent = (v, name) => eventList(v).some((x) => x === name || x.startsWith(name + '='));
  const eventValue = (v, name) => { const x = eventList(v).find((y) => y.startsWith(name + '=')); return x ? Number(x.split('=')[1]) : undefined; };

  for (const [lang, url] of Object.entries(STORY)) {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 900, height: 500 } });
    const page = await ctx.newPage();
    const L = `${lang} story`;
    // The local dev server answers every request with the whole file (no Range support), so the browser
    // cannot use the seek bar. Serve ranges here, as the real host does, so the jump below works.
    await page.route('**/*.mp4', async (route) => {
      const u = new URL(route.request().url()); u.hostname = '127.0.0.1'; // route.fetch() would not know lab.test
      const body = Buffer.from(await (await fetch(u)).arrayBuffer());
      const m = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
      if (!m) return route.fulfill({ status: 200, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes' }, body });
      const start = m[1] ? Number(m[1]) : 0, end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
      return route.fulfill({ status: 206, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${body.length}` }, body: body.subarray(start, end + 1) });
    });
    await page.goto(B + url);
    await page.waitForTimeout(1200);

    // ---- page view: article eVars and props -------------------------------------------------
    let hits = await log(page);
    const view = hits.find((h) => h.type === 'web.webpagedetails.pageViews');
    if (!view) { fail(`${L}: no page view hit`); await ctx.close(); continue; }
    for (const [k, want] of Object.entries(ART)) {
      if (view.vars[k] !== want) fail(`${L}: page view ${k} = ${JSON.stringify(view.vars[k])}, expected ${JSON.stringify(want)}`);
      const prop = k.replace('eVar', 'prop');
      if (view.vars[prop] !== want) fail(`${L}: page view ${prop} = ${JSON.stringify(view.vars[prop])}, expected ${JSON.stringify(want)}`);
    }
    for (const k of ['eVar41', 'prop41', 'prop50', 'campaign']) if (k in view.vars) fail(`${L}: page view has ${k}`);
    if (hasEvent(view.vars, 'event3')) fail(`${L}: event3 on the page view`);

    // ---- scroll the story body through 75% in steps, then up and down again ---------------------
    const scrollTo = async (y) => { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(120); };
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= total; y += 100) await scrollTo(y);
    await scrollTo(0);
    for (let y = 0; y <= total; y += 100) await scrollTo(y);
    await page.waitForTimeout(800);

    // ---- video: play 3 s, pause 1 s, play 2 s more, jump near the end, let it finish -------------------
    const played = await page.evaluate(async () => {
      const v = document.querySelector('video'); v.muted = true;
      let playing = 0, since = 0;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await v.play(); since = performance.now();
      await wait(3000);
      v.pause(); playing += performance.now() - since;
      await wait(1000);
      await v.play(); since = performance.now();
      await wait(2000);
      v.currentTime = v.duration - 1.6; // the seek bar: the jump itself must not count as watching
      await new Promise((r) => v.addEventListener('ended', r, { once: true }));
      playing += performance.now() - since;
      return playing / 1000;
    });
    await page.waitForTimeout(1500);
    hits = await log(page);
    const dl = await page.evaluate(() => window.dataLayer.filter((e) => e && e.event).map((e) => JSON.parse(JSON.stringify(e))));

    // ---- article variables on every hit ---------------------------------------------------------
    for (const h of hits) {
      for (const [k, want] of Object.entries(ART)) {
        if (h.vars[k] !== want) fail(`${L}: ${h.name || h.type} ${k} = ${JSON.stringify(h.vars[k])}, expected ${JSON.stringify(want)}`);
      }
      if (h.type !== 'web.webpagedetails.pageViews') {
        for (let n = 31; n <= 38; n++) if (`prop${n}` in h.vars) fail(`${L}: ${h.name} has prop${n} (page view only)`);
      }
    }
    // ---- event3 ---------------------------------------------------------------------------------
    const read = hits.filter((h) => hasEvent(h.vars, 'event3'));
    if (read.length !== 1) fail(`${L}: event3 on ${read.length} hits, expected 1`);
    else {
      if (read[0].name !== 'content scrolled' || !read[0].lab || !read[0].lab.content || read[0].lab.content.scrollDepth !== 75) fail(`${L}: event3 not on the content scrolled 75 hit`);
      if (read[0].vars.events !== 'event3') fail(`${L}: event3 hit events = ${read[0].vars.events}`);
    }
    const depth75 = hits.filter((h) => h.name === 'content scrolled' && h.lab && h.lab.content.scrollDepth === 75);
    if (depth75.length !== 1) fail(`${L}: ${depth75.length} content scrolled 75 hits`);
    const other = hits.filter((h) => h.name === 'content scrolled' && h.lab.content.scrollDepth !== 75 && hasEvent(h.vars, 'event3'));
    if (other.length) fail(`${L}: event3 on a depth other than 75`);

    // ---- video hits -------------------------------------------------------------------------------------
    const vhits = hits.filter((h) => /^media /.test(h.name || ''));
    const byName = (n) => vhits.filter((h) => h.name === n);
    if (byName('media start').length !== 1) fail(`${L}: ${byName('media start').length} media start hits`);
    if (byName('media complete').length !== 1) fail(`${L}: ${byName('media complete').length} media complete hits`);
    if (byName('media pause').length !== 1) fail(`${L}: ${byName('media pause').length} media pause hits, expected 1`);
    const miles = byName('media milestone').map((h) => h.vars.prop50);
    if (miles.join(',') !== '10,25,50,75,90') fail(`${L}: milestone prop50 values ${miles.join(',')}, expected 10,25,50,75,90 once each`);
    for (const h of vhits) {
      for (const [n, want] of Object.entries(VID)) {
        if (h.vars['eVar' + n] !== want) fail(`${L}: ${h.name} eVar${n} = ${JSON.stringify(h.vars['eVar' + n])}, expected ${JSON.stringify(want)}`);
        if (h.vars['prop' + n] !== want) fail(`${L}: ${h.name} prop${n} = ${JSON.stringify(h.vars['prop' + n])}, expected ${JSON.stringify(want)}`);
      }
      const ev = h.vars.events || '';
      const isStart = h.name === 'media start', isEnd = h.name === 'media complete';
      if (hasEvent(h.vars, 'event1') !== isStart) fail(`${L}: event1 ${isStart ? 'missing from the start' : 'on ' + h.name}`);
      if (hasEvent(h.vars, 'event15') !== isStart) fail(`${L}: event15 ${isStart ? 'missing from the start' : 'on ' + h.name}`);
      if (isStart && eventValue(h.vars, 'event15') !== 30) fail(`${L}: event15 = ${eventValue(h.vars, 'event15')}, expected 30 (video length)`);
      if (hasEvent(h.vars, 'event2') !== isEnd) fail(`${L}: event2 ${isEnd ? 'missing from the complete' : 'on ' + h.name}`);
      if (isEnd && h.vars.prop50 !== '100') fail(`${L}: media complete prop50 = ${h.vars.prop50}, expected 100`);
      if (!isEnd && h.name !== 'media milestone' && 'prop50' in h.vars) fail(`${L}: ${h.name} has prop50`);
      if (h.name === 'media seek' && ev.includes('event8')) fail(`${L}: event8 on a seek`);
      if (/event8=(?!\d)/.test(ev) || /event8=0(,|$)/.test(ev)) fail(`${L}: event8 is empty or zero in "${ev}"`);
    }
    const watched = vhits.reduce((n, h) => n + (eventValue(h.vars, 'event8') || 0), 0);
    if (!(watched >= played - 2 && watched <= played + 1)) fail(`${L}: event8 values add up to ${watched} s, the video played about ${played.toFixed(1)} s`);
    if (watched < 4) fail(`${L}: event8 total ${watched} is too small`);
    // a hit may carry event8 only with seconds from real playback: no hit may carry more than the playing time
    for (const h of vhits) { const s = eventValue(h.vars, 'event8'); if (s !== undefined && s > played + 1) fail(`${L}: ${h.name} event8=${s} is more than was played`); }

    // ---- GA4 data layer -----------------------------------------------------------------------------------
    const ready = dl.find((e) => e.event === 'page_data_ready');
    const c = (ready && ready.content) || {};
    const wantC = { title: ART.eVar31, name: ART.eVar32, id: ART.eVar33, author: ART.eVar34, section: ART.eVar35, publishDate: ART.eVar36, characterCount: 770 };
    for (const [k, want] of Object.entries(wantC)) if (c[k] !== want) fail(`${L}: dataLayer content.${k} = ${JSON.stringify(c[k])}, expected ${JSON.stringify(want)}`);
    const gaVideo = dl.filter((e) => /^video_/.test(e.event));
    const gaWant = { video_title: VID[41], video_name: VID[42], video_id: VID[43], video_author: VID[44], video_subject: VID[45], video_publish_date: VID[46], video_duration: 30, video_provider: 'html5' };
    for (const e of gaVideo) for (const [k, want] of Object.entries(gaWant)) if (e[k] !== want) fail(`${L}: ${e.event} ${k} = ${JSON.stringify(e[k])}, expected ${JSON.stringify(want)}`);
    for (const e of gaVideo) if (typeof e.video_percent !== 'number' || typeof e.video_current_time !== 'number') fail(`${L}: ${e.event} lacks video_percent or video_current_time`);
    const gaStart = gaVideo.filter((e) => e.event === 'video_start').length, gaEnd = gaVideo.filter((e) => e.event === 'video_complete');
    if (gaStart !== 1 || gaEnd.length !== 1 || gaEnd[0].video_percent !== 100) fail(`${L}: GA4 video_start x${gaStart}, video_complete x${gaEnd.length}`);
    const gaMiles = gaVideo.filter((e) => e.event === 'video_progress').map((e) => e.video_percent);
    if (gaMiles.join(',') !== '10,25,50,75,90') fail(`${L}: GA4 video_progress percents ${gaMiles.join(',')}`);
    const ga75 = dl.filter((e) => e.event === 'scroll_depth' && e.percent_scrolled === 75).length;
    if (ga75 !== 1) fail(`${L}: GA4 scroll_depth 75 x${ga75}`);
    // The data layer has no personal-data keys or typed text; the demo author is an invented name.
    seen[lang] = {
      article: Object.fromEntries(Object.keys(ART).map((k) => [k, view.vars[k]])),
      video: Object.fromEntries(Object.keys(VID).map((n) => [n, (byName('media start')[0] || { vars: {} }).vars['eVar' + n]])),
      milestones: miles.join(','), reads: read.length, watched, played: Number(played.toFixed(1)),
    };
    await ctx.close();
  }
  if (JSON.stringify(seen['en-CA'] && seen['en-CA'].article) !== JSON.stringify(seen['fr-CA'] && seen['fr-CA'].article)) fail('article eVars differ between English and French');
  if (JSON.stringify(seen['en-CA'] && seen['en-CA'].video) !== JSON.stringify(seen['fr-CA'] && seen['fr-CA'].video)) fail('video eVars differ between English and French');

  // ---- pages that are not news stories send none of it ----------------------------------------------------
  for (const [label, url] of [['news home', '/media/'], ['wiki article', '/site-notes/'], ['wiki content page', '/implementation/sdr/'],
                              ['story without video', '/media/article/night-market-returns/']]) {
    const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 900, height: 500 } });
    const page = await ctx.newPage();
    await page.goto(B + url);
    await page.waitForTimeout(1000);
    const hits = await log(page);
    for (const h of hits) {
      for (const k of Object.keys(h.vars)) {
        if (label === 'story without video') { if (/^(eVar|prop)4\d$/.test(k) || k === 'prop50') fail(`${label}: ${k} sent`); continue; }
        if (/^(eVar|prop)(3[1-8]|4\d)$/.test(k) || k === 'prop50') fail(`${label}: ${k} sent`);
      }
      if (hasEvent(h.vars, 'event3')) fail(`${label}: event3 sent`);
    }
    if (label === 'story without video' && !hits[0].vars.eVar33) fail(`${label}: article eVars missing`);
    await ctx.close();
  }

  // ---- the container: parameters exist, and the two values counted in tag management are right ----------------
  const container = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gtm', 'markdanalytics-ga4-container.json'), 'utf8')).containerVersion;
  const params = (tagName) => {
    const t = container.tag.find((x) => x.name === tagName);
    const tbl = t.parameter.find((p) => p.key === 'configSettingsTable' || p.key === 'eventSettingsTable');
    return Object.fromEntries(tbl.list.map((m) => [m.map[0].value, m.map[1].value]));
  };
  const cfg = params('GA4 - Google tag');
  for (const k of ['content_title', 'content_name', 'content_id', 'content_title_length', 'content_character_count', 'content_author', 'content_section', 'content_publish_date']) if (!cfg[k]) fail(`container: Google tag has no ${k}`);
  const vid = params('GA4 - Event - Video');
  for (const k of ['video_name', 'video_id', 'video_author', 'video_subject', 'video_publish_date', 'video_title_length', 'video_length_type', 'video_title', 'video_duration']) if (!vid[k]) fail(`container: video tag has no ${k}`);
  const js = (name, subs) => {
    const v = container.variable.find((x) => x.name === name);
    let code = v.parameter.find((p) => p.key === 'javascript').value;
    for (const [from, to] of Object.entries(subs)) code = code.split(from).join(JSON.stringify(to));
    return new Function('return (' + code + ')()')();
  };
  const titleLen = js('JS - content.title length', { '{{DLV - content.title}}': ART.eVar31 });
  if (titleLen !== '71') fail(`container: title length = ${titleLen}`);
  if (js('JS - content.title length', { '{{DLV - content.title}}': '' }) !== undefined) fail('container: title length of nothing should be undefined');
  const vlen = (d) => js('JS - video length type', { '{{DLV - video_duration}}': d });
  if (vlen(30) !== 'short' || vlen(359) !== 'short' || vlen(360) !== 'long' || vlen(1200) !== 'long' || vlen(0) !== undefined) fail('container: video length type is wrong');
  if (js('JS - video_title length', { '{{DLV - video_title}}': VID[41] }) !== '47') fail('container: video title length is wrong');

  await browser.close();
  if (failures.length) { console.log([...new Set(failures)].join('\n')); process.exit(1); }
  console.log('Article and video checks passed:', JSON.stringify({ en: seen['en-CA'].milestones, watched: [seen['en-CA'].watched, seen['fr-CA'].watched], played: [seen['en-CA'].played, seen['fr-CA'].played] }));
})();
