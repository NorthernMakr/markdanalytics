// Compare what was observed with the SDR rules and produce rows + findings.
import { pairHitsWithPushes } from './pair.mjs';
import { scanObject, scanString, maskText } from './privacy.mjs';
import { COMMERCE_EVENTS } from './parsers.mjs';

// The pushes a page's hits are matched with: the Adobe Client Data Layer when the page has one (this site), otherwise
// window.dataLayer, without the tag manager's own entries. A digitalData object, read at the end of the page, is used
// only as the page's values (it has no events to pair with).
export function dataLayerOf(pushes) {
  const acdl = pushes.filter((p) => p.layer === 'adobeDataLayer');
  if (acdl.length) return acdl;
  return pushes.filter((p) => p.layer === 'dataLayer' && p.entry && !(typeof p.entry.event === 'string' && p.entry.event.startsWith('gtm.')) && !p.entry['gtm.start']);
}

export const getPath = (obj, p) => String(p).split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
const present = (v) => v !== undefined && v !== null && v !== '';
const text = (v) => (typeof v === 'object' ? JSON.stringify(v) : String(v));

const STANDARD_EVENTS = new Set([...Object.values(COMMERCE_EVENTS)]);
export const isEventVariable = (name) => /^event\d+$/.test(name) || STANDARD_EVENTS.has(name);
const DEFAULT_IGNORE = ['pageURL'];

function resolveSource(source, ctx) {
  for (const alt of String(source).split('|')) {
    const a = alt.trim();
    for (const obj of [ctx.push && ctx.push.entry, ctx.pagePush && ctx.pagePush.entry]) {
      if (!obj) continue;
      const v = getPath(obj, a);
      if (present(v)) return v;
    }
  }
  return undefined;
}

// A narrowed plain condition (every-hit?page.section=media) looks its values up in the page-load push, then in the hit's own push.
function passesPageFilters(when, ctx) {
  return (when.filters || []).every(([path, val]) => {
    for (const obj of [ctx.pagePush && ctx.pagePush.entry, ctx.push && ctx.push.entry]) {
      const v = obj ? getPath(obj, path) : undefined;
      if (present(v)) return String(v) === val;
    }
    return false;
  });
}

function matchesWhen(when, hit, ctx) {
  if (!when) return false;
  switch (when.type) {
    case 'every-hit': return passesPageFilters(when, ctx);
    case 'page-view': return hit.kind === 'page-view' && passesPageFilters(when, ctx);
    case 'interaction': return hit.kind === 'interaction' && passesPageFilters(when, ctx);
    case 'event': {
      const name = ctx.push ? ctx.push.entry.event : hit.eventName;
      return when.events.some((e) => (e.name === name || e.name === hit.eventName)
        && e.filters.every(([path, val]) => { const v = ctx.push ? getPath(ctx.push.entry, path) : undefined; return present(v) && String(v) === val; }));
    }
    default: return false;
  }
}

function hasVariable(hit, name) {
  return isEventVariable(name) ? hit.events.includes(name) : Object.prototype.hasOwnProperty.call(hit.variables, name);
}

export function evaluate(sdrRules, obs, opts = {}) {
  const ignore = new Set([...(opts.ignore || []), ...DEFAULT_IGNORE]);
  const adobeHits = obs.hits.filter((h) => h.tool.startsWith('adobe'));
  const ga4Hits = obs.hits.filter((h) => h.tool === 'ga4');

  // Build a context per Adobe hit
  const docs = new Map();
  for (const p of obs.pushes) {
    if (!docs.has(p.docId)) docs.set(p.docId, { pushes: [], hits: [] });
    docs.get(p.docId).pushes.push(p);
  }
  for (const h of adobeHits) {
    if (!docs.has(h.docId)) docs.set(h.docId, { pushes: [], hits: [] });
    docs.get(h.docId).hits.push(h);
  }
  let unpaired = 0;
  const pushNoHit = new Map();
  const ctxOf = new Map();
  for (const d of docs.values()) {
    const adobePushes = d.pushes.filter((p) => p.layer === 'adobeDataLayer');
    const sourcePushes = dataLayerOf(d.pushes);
    const pagePush = sourcePushes.find((p) => p.entry && p.entry.page && typeof p.entry.page === 'object')
      || d.pushes.find((p) => p.layer === 'digitalData') || null;
    const pairs = pairHitsWithPushes(sourcePushes, d.hits);
    const paired = new Set(pairs.values());
    for (const p of adobePushes) {
      const ev = p.entry && p.entry.event;
      if (typeof ev !== 'string' || /^gtm\./.test(ev) || /^adobe_/.test(ev) || paired.has(p)) continue;
      if (!pushNoHit.has(ev)) pushNoHit.set(ev, { count: 0, pages: new Set() });
      const g = pushNoHit.get(ev); g.count++; g.pages.add((pagePush && getPath(pagePush.entry, 'page.name')) || (p.url ? safePath(p.url) : '(unknown page)'));
    }
    for (const h of d.hits) {
      const push = pairs.get(h) || null;
      if (!push) unpaired++;
      ctxOf.set(h, { push, pagePush, doc: d });
    }
  }
  const pageLabel = (h) => {
    const c = ctxOf.get(h);
    const n = c && c.pagePush && getPath(c.pagePush.entry, 'page.name');
    return n || (h.pageUrl ? safePath(h.pageUrl) : '(unknown page)');
  };

  // Everything observed, by variable name
  const seen = new Map();
  const note = (name, h, value) => {
    if (!seen.has(name)) seen.set(name, { hits: 0, pages: new Set(), examples: [] });
    const s = seen.get(name);
    s.hits++; s.pages.add(pageLabel(h));
    const shown = maskText(value);
    if (shown !== undefined && !s.examples.includes(shown) && s.examples.length < 3) s.examples.push(shown);
  };
  for (const h of adobeHits) {
    for (const [k, v] of Object.entries(h.variables)) note(k, h, v);
    for (const e of h.events) note(e, h, '(fired)');
  }

  const findings = [];
  const rows = [];
  const docRules = new Map(sdrRules.map((r) => [r.variable, r]));
  const eventsPushed = new Set([...docs.values()].flatMap((d) => dataLayerOf(d.pushes)).filter((p) => p.entry && p.entry.event).map((p) => p.entry.event));
  const eventsHit = new Set(adobeHits.map((h) => h.eventName));

  for (const rule of sdrRules) {
    const row = {
      variable: rule.variable, label: rule.label, sdrStatus: rule.status, rule: ruleText(rule), inferred: rule.inferred,
      setOn: rule.setOn, status: 'OBSERVE', targetHits: 0, hitsWithVariable: 0, pages: [], examples: [], notes: [],
    };
    rows.push(row);
    const sv = seen.get(rule.variable);
    if (sv) { row.hitsWithVariable = sv.hits; row.pages = [...sv.pages]; row.examples = sv.examples; }

    if (rule.status === 'proposed') {
      if (sv) {
        row.status = 'WARN';
        row.notes.push('Marked Proposed in the SDR but it is being sent.');
        findings.push({ level: 'WARN', kind: 'proposed-but-sent', variable: rule.variable, title: `${rule.variable} is marked Proposed in the SDR but is being sent`, detail: `Seen on ${sv.hits} hit(s). Either the SDR status is out of date or the variable should not be sent yet.`, pages: [...sv.pages].slice(0, 5), examples: sv.examples });
      } else { row.status = 'NOT SENT'; row.notes.push('Proposed, and not sent (as documented).'); }
      continue;
    }
    if (rule.check && rule.check.when === 'manual') { row.status = 'MANUAL'; row.notes.push('Cannot be checked automatically.'); continue; }

    if (!rule.when) {
      // observe only
      if (sv) { row.status = 'OBSERVED'; row.notes.push('No check rule: reported where it was seen.'); }
      else {
        row.status = 'WARN';
        row.notes.push('Documented as live; not seen on any page or journey, and no rule says where it should appear.');
        findings.push({ level: 'WARN', kind: 'live-not-seen', variable: rule.variable, title: `${rule.variable} is documented as live but was not seen`, detail: 'The SDR gives no rule saying when it is sent, so this may only mean no page or journey exercised it. Add a journey or a check rule.', pages: [], examples: [] });
      }
      continue;
    }

    // Rule-based
    const targets = adobeHits.filter((h) => matchesWhen(rule.when, h, ctxOf.get(h)));
    row.targetHits = targets.length;
    const problems = { missing: [], mismatch: [], pattern: [], present: [] };
    const re = rule.check && rule.check.pattern ? safeRegex(rule.check.pattern) : null;
    if (rule.check && rule.check.pattern && !re) row.notes.push(`Pattern is not a valid regular expression: ${rule.check.pattern}`);
    const eventVar = isEventVariable(rule.variable);
    for (const h of targets) {
      const ctx = ctxOf.get(h);
      const has = hasVariable(h, rule.variable);
      const value = h.variables[rule.variable];
      const src = rule.check.source ? resolveSource(rule.check.source, ctx) : undefined;
      const required = !rule.check.optional && (rule.check.source ? present(src) : true);
      const where = { page: pageLabel(h), event: ctx.push ? ctx.push.entry.event : h.eventName };
      if (required && !has) { problems.missing.push({ ...where, expected: src !== undefined ? maskText(text(src)) : undefined }); continue; }
      if (has && !eventVar) {
        if (present(src) && typeof src !== 'object' && String(value) !== text(src)) problems.mismatch.push({ ...where, value: maskText(value), expected: maskText(text(src)), source: rule.check.source });
        if (re && !re.test(String(value))) problems.pattern.push({ ...where, value: maskText(value) });
      }
    }
    for (const cond of rule.absentOn) {
      for (const h of adobeHits) {
        if (matchesWhen(cond, h, ctxOf.get(h)) && hasVariable(h, rule.variable)) problems.present.push({ page: pageLabel(h), event: ctxOf.get(h).push ? ctxOf.get(h).push.entry.event : h.eventName, value: maskText(h.variables[rule.variable]) });
      }
    }
    // Context variables must not change within one page view
    if (rule.when.type === 'every-hit' && !eventVar) {
      for (const d of docs.values()) {
        const vals = new Set(d.hits.filter((h) => hasVariable(h, rule.variable)).map((h) => h.variables[rule.variable]));
        if (vals.size > 1) {
          const label = pageLabel(d.hits[0]);
          findings.push({ level: 'WARN', kind: 'inconsistent', variable: rule.variable, title: `${rule.variable} changes within one page view`, detail: `${vals.size} different values on the same page load.`, pages: [label], examples: [...vals].slice(0, 3).map(maskText) });
          row.notes.push(`Inconsistent within one page view on ${label}.`);
          if (row.status === 'OBSERVE') row.status = 'WARN';
        }
      }
    }

    const ruleNote = rule.inferred ? ' (rule inferred from the "Set on" column)' : '';
    const add = (kind, list, title, detail) => {
      if (!list.length) return;
      row.status = 'FAIL';
      findings.push({ level: 'FAIL', kind, variable: rule.variable, title: title + ruleNote, detail: `${detail} ${list.length} hit(s).`, pages: unique(list.map((x) => x.page)).slice(0, 6), examples: list.slice(0, 3).map((x) => ({ page: x.page, event: x.event, value: x.value, expected: x.expected })) });
    };
    add('missing', problems.missing, `${rule.variable} is missing where the SDR says it must be sent`, `Rule: ${ruleText(rule)}.`);
    add('mismatch', problems.mismatch, `${rule.variable} does not match its data layer source (${rule.check.source})`, 'The value sent differs from the data layer.');
    add('pattern', problems.pattern, `${rule.variable} does not match the expected pattern`, `Pattern: ${rule.check.pattern}.`);
    add('present', problems.present, `${rule.variable} is sent where it must not be`, `Rule: absent on ${rule.check.absentOn}.`);

    if (row.status === 'FAIL') continue;
    if (row.status === 'WARN') continue;
    if (!targets.length) {
      const occurred = rule.when.type === 'event' ? rule.when.events.some((e) => eventsPushed.has(e.name) || eventsHit.has(e.name)) : false;
      if (adobeHits.length === 0) {
        row.status = 'FAIL'; row.notes.push('No Adobe hits were observed at all.');
        findings.push({ level: 'FAIL', kind: 'no-hits', variable: rule.variable, title: `${rule.variable} was never observed (no Adobe hits seen on any page)`, detail: `Rule: ${ruleText(rule)}.`, pages: [], examples: [] });
      } else if (rule.when.type === 'event' && !occurred) {
        row.status = 'WARN'; row.notes.push('No journey exercised it.');
        findings.push({ level: 'WARN', kind: 'not-exercised', variable: rule.variable, title: `${rule.variable} not checked: no journey exercised it`, detail: `It is sent on: ${rule.check.when}. That event never happened during the run.`, pages: [], examples: [] });
      } else if (rule.when.type === 'event') {
        row.status = 'FAIL';
        findings.push({ level: 'FAIL', kind: 'event-without-hit', variable: rule.variable, title: `${rule.variable}: the event happened in the data layer but no matching hit was sent`, detail: `Rule: ${ruleText(rule)}.`, pages: [], examples: [] });
      } else if (rule.when.type === 'interaction') {
        row.status = 'WARN'; row.notes.push('No journey produced an interaction hit.');
        findings.push({ level: 'WARN', kind: 'not-exercised', variable: rule.variable, title: `${rule.variable} not checked: no journey exercised it`, detail: 'No interaction hits were seen.', pages: [], examples: [] });
      } else {
        row.status = 'FAIL';
        findings.push({ level: 'FAIL', kind: 'never-seen', variable: rule.variable, title: `${rule.variable} is documented as live but was never observed`, detail: `Rule: ${ruleText(rule)}.`, pages: [], examples: [] });
      }
    } else row.status = 'PASS';
  }

  // Data layer events that never became a hit (a tag did not fire, or the page was left before it could send)
  for (const [ev, g] of pushNoHit) {
    findings.push({ level: 'WARN', kind: 'push-without-hit', variable: '', title: `Data layer event "${ev}" was pushed but no analytics hit was seen for it`, detail: `${g.count} time(s). The tag may not fire for it, or the visitor left the page before the hit was sent (a click that opens another page can lose its hit).`, pages: [...g.pages].slice(0, 5), examples: [] });
  }

  // Undocumented variables
  for (const [name, s] of seen) {
    if (docRules.has(name) || ignore.has(name)) continue;
    findings.push({ level: 'WARN', kind: 'undocumented', variable: name, title: `${name} is sent but is not in the SDR`, detail: `Seen on ${s.hits} hit(s).`, pages: [...s.pages].slice(0, 5), examples: s.examples });
    rows.push({ variable: name, label: '(not in the SDR)', sdrStatus: 'undocumented', rule: '', inferred: false, setOn: '', status: 'WARN', targetHits: 0, hitsWithVariable: s.hits, pages: [...s.pages], examples: s.examples, notes: ['Sent but not documented.'] });
  }

  // What Adobe Analytics would do with a hit that the browser cannot show (set by the parser as notes)
  const processing = new Map();
  for (const h of obs.hits) for (const n of h.notes || []) {
    const key = `${h.eventName}|${n}`;
    if (!processing.has(key)) processing.set(key, { eventName: h.eventName, note: n, count: 0, pages: new Set() });
    const g = processing.get(key); g.count++; if (h.pageUrl) g.pages.add(safePath(h.pageUrl));
  }
  for (const g of processing.values()) {
    findings.push({ level: 'FAIL', kind: 'adobe-processing', variable: g.eventName, title: `"${g.eventName}": ${g.note}`, detail: `${g.count} hit(s). This follows Adobe's documented rules for hit type, events and products; it is not something the browser shows.`, pages: [...g.pages].slice(0, 5), examples: [] });
  }

  // Privacy
  const priv = new Map();
  const addPriv = (where, path, f, label) => {
    const key = `${where}|${path.replace(/\[\d+\]/g, '[]')}|${f.type}`;
    if (!priv.has(key)) priv.set(key, { where, path, type: f.type, count: 0, pages: new Set(), masked: new Set() });
    const g = priv.get(key);
    g.count++; g.pages.add(label); if (g.masked.size < 3) g.masked.add(f.masked);
  };
  const skipIdentifiers = (p) => /(^|\.)(timestamp|localTime|requestId|ecid)$/i.test(p);
  for (const p of obs.pushes) {
    if (p.entry && typeof p.entry.event === 'string' && p.entry.event.startsWith('gtm.')) continue; // tag manager internals (timestamps)
    if (p.entry && p.entry['gtm.start']) continue;
    for (const f of scanObject(p.entry, '', skipIdentifiers)) addPriv(`${p.layer} push "${p.entry && p.entry.event || '(no event)'}"`, f.path, f, p.url ? safePath(p.url) : '');
  }
  const idVars = new Set(sdrRules.filter((r) => /ecid|customer/i.test(r.dl + ' ' + r.label)).map((r) => r.variable));
  for (const h of obs.hits) {
    for (const [k, v] of Object.entries(h.variables)) {
      if (idVars.has(k) || k === 'pageURL') continue;
      for (const f of scanString(v)) addPriv(`${h.tool} hit`, k, f, h.pageUrl ? safePath(h.pageUrl) : '');
    }
  }
  for (const u of obs.pageUrls || []) for (const f of scanString(u)) addPriv('page address', '(URL)', f, safePath(u));
  for (const g of priv.values()) {
    findings.push({ level: 'PRIVACY', kind: 'privacy', variable: g.path, title: `Possible ${g.type} in ${g.where}, at ${g.path}`, detail: `${g.count} occurrence(s). Values are masked in this report.`, pages: [...g.pages].slice(0, 5), examples: [...g.masked] });
  }

  const rank = { FAIL: 0, PRIVACY: 1, WARN: 2 };
  findings.sort((a, b) => rank[a.level] - rank[b.level]);
  return {
    rows, findings,
    stats: { adobeHits: adobeHits.length, ga4Hits: ga4Hits.length, unpairedAdobeHits: unpaired, variablesSeen: seen.size },
  };
}

const unique = (a) => [...new Set(a)];
function safePath(u) { try { const x = new URL(u); return x.pathname + (x.search ? '?…' : ''); } catch { return String(u); } }
function safeRegex(p) { try { return new RegExp(p); } catch { return null; } }
function ruleText(rule) {
  if (!rule.check) return '';
  const c = rule.check;
  return [c.when && `when=${c.when}`, c.source && `source=${c.source}`, c.pattern && `pattern=${c.pattern}`, c.absentOn && `absentOn=${c.absentOn}`].filter(Boolean).join('; ');
}
