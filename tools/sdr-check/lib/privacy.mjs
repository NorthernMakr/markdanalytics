// Looks for values that look like personal data: email addresses, phone numbers, long digit runs.
// Same idea as analyticsTerm() in src/scripts/search.ts. Findings never carry the full value.

const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;
const PHONE = /(?<!\d)(?:\+?\d{1,2}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/;
const LONG_DIGITS = /(?<!\d)\d{9,}(?!\d)/;

export function mask(s) {
  const t = String(s);
  if (t.includes('@')) {
    const [local, domain] = t.split('@');
    const dot = domain.lastIndexOf('.');
    return `${local.slice(0, 1)}***@${domain.slice(0, 1)}***${dot > 0 ? domain.slice(dot) : ''}`;
  }
  return t.length <= 4 ? '***' : `${'*'.repeat(t.length - 2)}${t.slice(-2)}`;
}

export function scanString(value) {
  let text = String(value);
  try { text = decodeURIComponent(text); } catch { /* keep as is */ }
  const found = [];
  let m;
  if ((m = EMAIL.exec(text))) found.push({ type: 'email address', masked: mask(m[0]) });
  if ((m = PHONE.exec(text))) found.push({ type: 'phone number', masked: mask(m[0]) });
  else if ((m = LONG_DIGITS.exec(text))) found.push({ type: 'long digit run', masked: mask(m[0]) });
  return found;
}

// Walk any object; call back with the path and the findings for each string/number leaf.
export function scanObject(obj, basePath, skipPath = () => false) {
  const out = [];
  (function walk(v, p) {
    if (v === null || v === undefined || skipPath(p)) return;
    if (typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
      return;
    }
    for (const f of scanString(v)) out.push({ path: p, ...f });
  })(obj, basePath);
  return out;
}

// Replace anything that looks like personal data inside a string, so examples in a report are safe to share.
export function maskText(value) {
  if (value === undefined || value === null) return value;
  let t = String(value);
  try { if (/%[0-9a-f]{2}/i.test(t)) t = decodeURIComponent(t); } catch { /* keep */ }
  const g = (re) => new RegExp(re.source, 'g');
  return t.replace(g(EMAIL), (m) => mask(m)).replace(g(PHONE), (m) => mask(m)).replace(g(LONG_DIGITS), (m) => mask(m));
}
