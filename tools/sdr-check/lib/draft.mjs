// Draft an SDR from what a site sends, for a site that has none (or has lost track of it).
// Input: the same observations the checker records (hits and data layer pushes). Output: rows in this repo's SDR
// JSON shape, so the draft can go straight back into the checker, plus what the scan found for each variable.
// Everything here is inferred from one run. A person has to confirm it: a scan cannot tell why a variable exists,
// what is set inside Adobe (expiry, allocation, classifications), or what pages it did not visit.
import { pairHitsWithPushes } from './pair.mjs';
import { dataLayerOf, getPath, isEventVariable } from './evaluate.mjs';
import { maskText, scanString } from './privacy.mjs';

const SKIP = new Set(['pageURL']);
const EVERY = 0.95; // share of hits that counts as "every hit" (a few hits can be lost in transit)
const present = (v) => v !== undefined && v !== null && v !== '';

// --- value conventions ------------------------------------------------------------------------------------------
// A value is cut into segments at its most common separator. Each segment is a number, a lower-case slug or free text.
// Values with the same separator and the same kinds of segment follow the same convention.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const SEPARATORS = [':', '|', '>', '/', ' - '];
const segFor = (kind, sep) => {
  if (kind === 'num') return '[0-9]+';
  if (kind === 'slug') return '[a-z0-9][a-z0-9_-]*';
  if (!sep) return '.+';
  return sep.length === 1 ? `[^${sep.replace(/[\]\\^-]/g, '\\$&')}]+` : `(?:(?!${esc(sep)}).)+`;
};
const kindOf = (s) => (/^[0-9]+$/.test(s) ? 'num' : /^[a-z0-9][a-z0-9_-]*$/.test(s) ? 'slug' : 'text');

function shapeOf(value, sep) {
  const parts = sep ? String(value).split(sep) : [String(value)];
  const kinds = [...new Set(parts.map(kindOf))].sort();
  return { key: `${sep}|${kinds.join(',')}`, sep, kinds, n: parts.length, parts };
}

export function convention(values) {
  const vals = values.map(String).filter((v) => v !== '');
  if (vals.length < 5) return null;
  // the separator present in most values
  const sep = SEPARATORS.map((s) => [s, vals.filter((v) => v.includes(s)).length]).sort((a, b) => b[1] - a[1])[0];
  const useSep = sep[1] >= vals.length * 0.5 ? sep[0] : '';
  const groups = new Map();
  for (const v of vals) {
    const sh = shapeOf(v, useSep);
    if (!groups.has(sh.key)) groups.set(sh.key, { ...sh, values: [], min: sh.n, max: sh.n });
    const g = groups.get(sh.key); g.values.push(v); g.min = Math.min(g.min, sh.n); g.max = Math.max(g.max, sh.n);
  }
  const top = [...groups.values()].sort((a, b) => b.values.length - a.values.length)[0];
  if (top.kinds.length === 1 && top.kinds[0] === 'text' && !useSep) return null; // free text: no convention to state
  const seg = top.kinds.length === 1 ? segFor(top.kinds[0], useSep) : `(?:${top.kinds.map((k) => segFor(k, useSep)).join('|')})`;
  const reps = top.max - 1, minReps = top.min - 1;
  const pattern = useSep
    ? `^${seg}(?:${esc(useSep)}${seg})${reps === minReps ? `{${reps}}` : `{${minReps},${reps}}`}$`
    : `^${seg}$`;
  let re; try { re = new RegExp(pattern); } catch { return null; }
  const follow = vals.filter((v) => re.test(v));
  const exceptions = [...new Set(vals.filter((v) => !re.test(v)))];
  return {
    pattern, share: follow.length / vals.length, separator: useSep || null,
    segments: top.min === top.max ? `${top.min}` : `${top.min} to ${top.max}`, kinds: top.kinds,
    exceptions: exceptions.slice(0, 10).map(maskText), exceptionCount: exceptions.length,
  };
}

// --- leaf paths of a data layer entry -----------------------------------------------------------------------------
function leaves(obj, base = '', out = new Map()) {
  if (obj === null || obj === undefined) return out;
  if (typeof obj !== 'object') { out.set(base, String(obj)); return out; }
  if (Array.isArray(obj)) return out; // lists (product lists) are not single-value sources
  for (const [k, v] of Object.entries(obj)) leaves(v, base ? `${base}.${k}` : k, out);
  return out;
}

const ORDER = (n) => {
  const m = /^(eVar|prop|event)(\d+)$/.exec(n);
  const fixed = ['pageName', 'channel', 'server', 'pageType', 'campaign', 'products', 'purchaseID'];
  if (fixed.includes(n)) return [0, fixed.indexOf(n)];
  if (m) return [{ eVar: 1, prop: 2, event: 3 }[m[1]], Number(m[2])];
  return isEventVariable(n) ? [4, n] : [5, n];
};
const byOrder = (a, b) => { const x = ORDER(a), y = ORDER(b); return x[0] - y[0] || (x[1] > y[1] ? 1 : x[1] < y[1] ? -1 : 0); };

const safePath = (u) => { try { const x = new URL(u); return x.pathname; } catch { return String(u || ''); } };
const firstSegment = (u) => { const p = safePath(u).split('/').filter(Boolean); return p[0] && p[0].length <= 3 && p[1] ? `${p[0]}/${p[1]}` : (p[0] || '(home)'); };

export function buildDraft(obs, opts = {}) {
  const adobeHits = obs.hits.filter((h) => h.tool.startsWith('adobe'));
  const ga4Hits = obs.hits.filter((h) => h.tool === 'ga4');

  // context for each hit: the push that caused it and the page's own values (same logic as the checker)
  const docs = new Map();
  for (const p of obs.pushes) { if (!docs.has(p.docId)) docs.set(p.docId, { pushes: [], hits: [] }); docs.get(p.docId).pushes.push(p); }
  for (const h of adobeHits) { if (!docs.has(h.docId)) docs.set(h.docId, { pushes: [], hits: [] }); docs.get(h.docId).hits.push(h); }
  const ctx = new Map();
  const layers = new Set();
  for (const d of docs.values()) {
    const src = dataLayerOf(d.pushes);
    for (const p of src) layers.add(p.layer);
    const pagePush = src.find((p) => p.entry && p.entry.page && typeof p.entry.page === 'object') || d.pushes.find((p) => p.layer === 'digitalData') || null;
    if (pagePush) layers.add(pagePush.layer);
    const pairs = pairHitsWithPushes(src, d.hits);
    for (const h of d.hits) ctx.set(h, { push: pairs.get(h) || null, pagePush });
  }
  const pageOf = (h) => { const c = ctx.get(h); return (c.pagePush && (getPath(c.pagePush.entry, 'page.name') || getPath(c.pagePush.entry, 'page.pageInfo.pageName'))) || safePath(h.pageUrl) || '(unknown page)'; };
  const groupOf = (h) => {
    const c = ctx.get(h); const pe = c.pagePush && c.pagePush.entry;
    const g = pe && (getPath(pe, 'page.section') || getPath(pe, 'page.category.primaryCategory') || getPath(pe, 'page.type'));
    return g ? String(g) : firstSegment(h.pageUrl);
  };
  const eventOf = (h) => { const c = ctx.get(h); return (c.push && c.push.entry && c.push.entry.event) || h.eventName; };

  const N = adobeHits.length;
  const PV = adobeHits.filter((h) => h.kind === 'page-view').length;
  const IA = N - PV;
  const hitsByEvent = new Map();
  for (const h of adobeHits) { const e = eventOf(h); hitsByEvent.set(e, (hitsByEvent.get(e) || 0) + 1); }

  // every variable seen, with the hits that carried it
  const seen = new Map();
  for (const h of adobeHits) {
    for (const [k, v] of Object.entries(h.variables)) { if (SKIP.has(k)) continue; if (!seen.has(k)) seen.set(k, []); seen.get(k).push({ h, v }); }
    for (const e of h.events) { if (!seen.has(e)) seen.set(e, []); seen.get(e).push({ h, v: '(fired)' }); }
  }

  const rows = [];
  for (const name of [...seen.keys()].sort(byOrder)) {
    const list = seen.get(name);
    const hits = list.map((x) => x.h);
    const onPV = hits.filter((h) => h.kind === 'page-view').length;
    const onIA = hits.length - onPV;
    const pages = [...new Set(hits.map(pageOf))];
    const groups = [...new Set(hits.map(groupOf))];
    const events = [...new Set(hits.map(eventOf))];
    const notes = [];
    const ev = isEventVariable(name);
    const values = ev ? [] : list.map((x) => x.v).filter(present).map(String);
    const personal = values.some((v) => scanString(v).length);

    // when it is set
    let when = null, setOn;
    const share = N ? hits.length / N : 0;
    if (!ev && N >= 3 && share >= EVERY) { when = 'every-hit'; setOn = 'Every hit'; }
    else if (onIA === 0 && PV >= 3 && onPV >= PV * EVERY) { when = 'page-view'; setOn = 'Page views'; }
    else if (events.length <= 6 && (onIA > 0 || ev)) {
      // the events it rode on; a rule only if it was on (nearly) every hit of those events
      const cover = events.reduce((a, e) => a + (hitsByEvent.get(e) || 0), 0);
      setOn = `On: ${events.join(', ')}`;
      if (hits.length >= cover * EVERY) when = `event:${events.join(',')}`;
      else notes.push(`Sent on ${hits.length} of ${cover} hits of those events, so no rule was written.`);
    } else if (onIA === 0) {
      setOn = 'Some page views';
      notes.push(`Seen on page views in: ${groups.slice(0, 6).join(', ')}${groups.length > 6 ? '…' : ''}.`);
    } else setOn = 'Some hits';

    // where its value comes from: a data layer field with the same value on (nearly) every hit
    let source = '';
    if (!ev && values.length) {
      const score = new Map();
      for (const { h, v } of list) {
        if (!present(v)) continue;
        const c = ctx.get(h); const seenPaths = new Set();
        for (const p of [c.push, c.pagePush]) {
          if (!p || !p.entry) continue;
          for (const [path, val] of leaves(p.entry)) if (val === String(v) && path !== 'event' && !seenPaths.has(path)) { seenPaths.add(path); score.set(path, (score.get(path) || 0) + 1); }
        }
      }
      const best = [...score].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
      if (best && best[1] >= values.length * 0.9) { source = best[0]; if (values.length < 3) notes.push(`Seen on only ${values.length} hit(s), so the data layer source is a guess.`); }
      else if (best && best[1] >= 2) notes.push(`Matches data layer field ${best[0]} on ${best[1]} of ${values.length} hits.`);
    }

    // the value convention most values follow
    const conv = !ev && !personal ? convention(values) : null;
    const distinct = [...new Set(values)];
    if (conv && conv.share < 1) notes.push(`${conv.exceptionCount} value(s) do not follow the most common pattern.`);
    if (!ev && distinct.length && distinct.length <= 6 && values.length >= 5) notes.push(`Only ${distinct.length} value(s) seen: ${distinct.map(maskText).join(', ')}.`);
    if (personal) notes.push('Some values look like personal data (masked here). Check this variable before keeping it.');
    if (!when && !source) notes.push('No rule written: the scan could not tell when it must be sent.');

    const check = {};
    if (when) check.when = when;
    if (source) check.source = source;
    if (conv && conv.pattern && conv.share >= 0.8 && (source || when)) check.pattern = conv.pattern;
    const examples = [...new Set(values.map(maskText))].slice(0, 3);
    rows.push({
      adobe: name,
      status: 'live',
      name: { en: '' },
      dl: source,
      example: ev ? '' : (examples[0] || ''),
      expiry: '',
      allocation: '',
      setOn: { en: setOn },
      ...(Object.keys(check).length ? { check } : {}),
      draft: {
        hits: hits.length, shareOfHits: Math.round(share * 1000) / 1000, onPageViews: onPV, onInteractions: onIA,
        pages: pages.slice(0, 8), pageCount: pages.length, pageGroups: groups.slice(0, 8), events: events.slice(0, 8),
        examples, convention: conv, notes,
      },
    });
  }

  // GA4: event names and their parameters (listed, not turned into SDR rows: the SDR format is Adobe first)
  const ga4 = new Map();
  for (const h of ga4Hits) {
    if (!ga4.has(h.eventName)) ga4.set(h.eventName, { event: h.eventName, hits: 0, params: new Map(), pages: new Set() });
    const g = ga4.get(h.eventName); g.hits++; g.pages.add(safePath(h.pageUrl));
    for (const [k, v] of Object.entries(h.variables)) {
      if (['dl', 'dt', 'dr'].includes(k)) continue;
      if (!g.params.has(k)) g.params.set(k, new Set());
      const s = g.params.get(k); if (s.size < 3) s.add(maskText(v));
    }
  }
  const ga4Rows = [...ga4.values()].sort((a, b) => b.hits - a.hits).map((g) => ({
    event: g.event, hits: g.hits, pages: g.pages.size,
    params: [...g.params].map(([k, s]) => ({ name: k, examples: [...s] })),
  }));

  // data layer events: did each one lead to an Adobe hit?
  const pushed = new Map();
  for (const d of docs.values()) for (const p of dataLayerOf(d.pushes)) {
    const e = p.entry && p.entry.event; if (typeof e !== 'string') continue;
    if (!pushed.has(e)) pushed.set(e, { event: e, layer: p.layer, pushes: 0, hits: hitsByEvent.get(e) || 0 });
    pushed.get(e).pushes++;
  }

  return {
    version: 'draft',
    updated: opts.date || new Date().toISOString().slice(0, 10),
    draftOf: opts.url || '',
    note: 'Draft written by the SDR checker from one scan. Names, purposes and Adobe settings (expiry, allocation) are not known from a scan: fill them in and confirm every row before using it as the SDR.',
    variables: rows,
    ga4: ga4Rows,
    dataLayer: { layers: [...layers], events: [...pushed.values()].sort((a, b) => b.pushes - a.pushes) },
    stats: { adobeHits: N, pageViews: PV, interactions: IA, ga4Hits: ga4Hits.length, pagesWithHits: new Set(adobeHits.map((h) => h.docId)).size, variables: rows.length },
  };
}
