// Check rules: parse and print the compact text form, expand into per-variable rules.
//
// Text form (the "Check rule" column in Excel):
//   when=every-hit; source=page.name; pattern=^[a-z0-9-]+$; absentOn=interaction
// Fields are separated by "; " (semicolon and a space). Keys:
//   when      every-hit | page-view | interaction | manual | event:<name>[,<name>...][?path=value]
//             every-hit, page-view and interaction can be narrowed: every-hit?page.section=media&page.type=article
//             (only hits on pages whose page-load push has those values)
//   source    data layer path the value must equal; "a|b" means "a, or else b"
//   pattern   regular expression the value must match
//   absentOn  when-style condition where the variable must NOT be sent
//   events    for rows that list several event variables: eventVar:when-event|eventVar:when-event
//   optional  true: a missing value is not a failure (kept for completeness)

export const WHEN_PLAIN = ['every-hit', 'page-view', 'interaction', 'manual'];

export function parseCheckText(text) {
  if (!text || !String(text).trim()) return null;
  const out = {};
  const parts = String(text).trim().split(/;\s+(?=[A-Za-z]+=)/);
  for (const part of parts) {
    const i = part.indexOf('=');
    if (i < 1) throw new Error(`Bad check rule part "${part}" in "${text}"`);
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim().replace(/;$/, '');
    if (key === 'events') {
      out.events = {};
      for (const pair of value.split('|')) {
        const j = pair.indexOf(':');
        if (j < 1) throw new Error(`Bad events entry "${pair}" in "${text}"`);
        out.events[pair.slice(0, j).trim()] = pair.slice(j + 1).trim();
      }
    } else if (key === 'optional') out.optional = value === 'true';
    else if (['when', 'source', 'pattern', 'absentOn'].includes(key)) out[key] = value;
    else throw new Error(`Unknown check rule key "${key}" in "${text}"`);
  }
  return out;
}

export function checkToText(check) {
  if (!check) return '';
  const parts = [];
  for (const k of ['when', 'source', 'pattern', 'absentOn']) if (check[k]) parts.push(`${k}=${check[k]}`);
  if (check.events) parts.push('events=' + Object.entries(check.events).map(([k, v]) => `${k}:${v}`).join('|'));
  if (check.optional) parts.push('optional=true');
  return parts.join('; ');
}

const parseFilters = (text) => String(text).split('&').map((p) => { const k = p.indexOf('='); return [p.slice(0, k), p.slice(k + 1)]; });

// "event:page scrolled?scroll.depth=25,cart add" -> a condition object
// "every-hit?page.section=media&page.type=article" -> the plain condition, narrowed to pages whose page-load push has those values
export function parseWhen(when) {
  const w = String(when || '').trim();
  if (!w) return null;
  if (WHEN_PLAIN.includes(w)) return { type: w };
  const narrowed = /^(every-hit|page-view|interaction)\?(.+)$/.exec(w);
  if (narrowed) {
    const filters = parseFilters(narrowed[2]);
    if (filters.some(([k, v]) => !k || v === '')) throw new Error(`Bad filter in "when" value: ${w}`);
    return { type: narrowed[1], filters };
  }
  const m = /^event:(.+)$/.exec(w);
  if (!m) throw new Error(`Unknown "when" value: ${w}`);
  const events = m[1].split(',').map((s) => {
    const [name, filter] = s.trim().split('?');
    const f = filter ? filter.split('&').map((p) => { const k = p.indexOf('='); return [p.slice(0, k), p.slice(k + 1)]; }) : [];
    return { name: name.trim(), filters: f };
  });
  return { type: 'event', events };
}

// "Every hit" and "Page views" in the Set on column are the only texts treated as unambiguous.
export function inferWhenFromSetOn(text) {
  const t = String(text || '').trim().toLowerCase().replace(/[.]$/, '');
  if (t === 'every hit') return 'every-hit';
  if (t === 'page views' || t === 'page view') return 'page-view';
  return null;
}

// Turn "eVar1", "evar 1", "s.eVar1", "prop3", "event5" into one canonical name.
export function canonicalName(raw) {
  let s = String(raw || '').trim().replace(/^s\./i, '').replace(/\s+/g, '');
  let m;
  if ((m = /^evar(\d+)$/i.exec(s))) return `eVar${m[1]}`;
  if ((m = /^prop(\d+)$/i.exec(s))) return `prop${m[1]}`;
  if ((m = /^event(\d+)$/i.exec(s))) return `event${m[1]}`;
  if (/^pagename$/i.test(s)) return 'pageName';
  if (/^products?$/i.test(s)) return 'products';
  if (/^campaign$/i.test(s)) return 'campaign';
  if (/^channel$/i.test(s)) return 'channel';
  return s;
}

export function splitNames(cell) {
  return String(cell || '').split(/[,\n]+|\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
}

export function normaliseStatus(text) {
  const t = String(text || '').trim().toLowerCase();
  if (/^(live|en production|production|implemented|built|active)/.test(t)) return 'live';
  if (/propos|planned|not live|todo|draft|future|reserved|proposé/.test(t)) return 'proposed';
  return t ? 'other' : 'live';
}

// One SDR row -> one rule per variable name in the row.
// row: { names:[...], status, name, dl, example, expiry, setOn, check (object|null) , sheetRow }
export function expandRow(row) {
  const out = [];
  const names = row.names.map(canonicalName);
  for (const name of names) {
    const base = {
      variable: name, rowLabel: row.names.join(', '), label: row.name || '', status: normaliseStatus(row.status),
      dl: row.dl || '', example: row.example || '', expiry: row.expiry || '', setOn: row.setOn || '', sheetRow: row.sheetRow,
    };
    let check = row.check ? { ...row.check } : null;
    let inferred = false;
    if (check && check.events) {
      const mapped = check.events[name] || check.events[row.names[names.indexOf(name)]];
      check = { ...check, when: mapped ? `event:${mapped}` : check.when };
      delete check.events;
    }
    if (!check || !check.when) {
      const w = inferWhenFromSetOn(row.setOn);
      if (w && !check) { check = { when: w }; inferred = true; }
      else if (w && check && !check.when) { check = { ...check, when: w }; inferred = true; }
    }
    base.check = check;
    base.inferred = inferred;
    base.when = check && check.when ? parseWhen(check.when) : null;
    base.absentOn = check && check.absentOn ? [parseWhen(check.absentOn)] : [];
    out.push(base);
  }
  return out;
}
