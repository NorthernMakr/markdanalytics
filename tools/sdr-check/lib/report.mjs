// Build report.json, report.md and a self-contained report.html from an evaluation.

export function summarise(rows, findings) {
  const count = (l) => findings.filter((f) => f.level === l).length;
  const by = (s) => rows.filter((r) => r.status === s).length;
  return {
    fail: count('FAIL'), privacy: count('PRIVACY'), warn: count('WARN'),
    pass: by('PASS'), observed: by('OBSERVED'), notSent: by('NOT SENT'), manual: by('MANUAL'), variables: rows.length,
  };
}

const LIMITS = [
  'It reports what the browser sent. It cannot see how Adobe or Google process the data afterwards (report suite settings, processing rules, attribution, filters).',
  'It checks only the pages it visited and the journeys it ran. A variable that no page or journey exercised is reported as such, not as a pass.',
  'A site behind a consent banner shows nothing until a journey step accepts it. Single-page apps, logins and bot protection need a journey or may block the run.',
  'GA4 hits are parsed and scanned for personal data, but SDR rows are not yet checked against GA4 parameters.',
  'Pairing a hit with the data layer push that caused it is done by event name and order. If a site sends hits that do not line up with pushes, source checks are skipped for those hits (counted below).',
  'The tool sends nothing itself. The site loads as it would for any visitor, so the site\'s own tags may send their usual hits unless you used --block-collection.',
];

export function buildReport({ meta, sdr, summary, rows, findings, pages, journeys, stats, notes }) {
  return { meta, summary, findings, variables: rows, pages, journeys, stats, notes, limits: LIMITS, sdr: { format: sdr.meta.format, version: sdr.meta.version, rules: sdr.rules.length } };
}

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const exText = (e) => (typeof e === 'string' ? e : [e.page, e.event && `on "${e.event}"`, e.value !== undefined && `sent "${trunc(e.value)}"`, e.expected !== undefined && `expected "${trunc(e.expected)}"`].filter(Boolean).join(', '));
const trunc = (s, n = 70) => (String(s).length > n ? String(s).slice(0, n) + '…' : String(s));

export function toMarkdown(r) {
  const s = r.summary;
  const L = [];
  L.push(`# SDR compliance report`, '');
  L.push(`Site: ${r.meta.url}  `, `SDR: ${r.meta.sdr} (${r.sdr.format}, ${r.sdr.rules} variables)  `, `Run: ${r.meta.finished}`, '');
  L.push('## Summary', '');
  L.push(`- FAIL: ${s.fail}`, `- PRIVACY: ${s.privacy}`, `- WARN: ${s.warn}`, `- PASS: ${s.pass} variables`, `- Observed only: ${s.observed}`, `- Proposed and not sent: ${s.notSent}`, `- Manual: ${s.manual}`, '');
  L.push('## Items that need fixing', '');
  const items = r.findings;
  if (!items.length) L.push('Nothing to fix.', '');
  for (const f of items) {
    L.push(`### ${f.level}: ${f.title}`, '', f.detail, '');
    if (f.pages.length) L.push(`Pages: ${f.pages.join(', ')}`, '');
    if (f.examples.length) L.push('Examples:', ...f.examples.map((e) => `- ${exText(e)}`), '');
  }
  L.push('## Every variable', '', '| Variable | Name | SDR status | Result | Hits | Pages | Examples | Notes |', '|---|---|---|---|---|---|---|---|');
  for (const v of r.variables) L.push(`| ${cell(v.variable)} | ${cell(v.label)} | ${cell(v.sdrStatus)} | ${v.status} | ${v.hitsWithVariable} | ${cell(v.pages.slice(0, 4).join(', '))}${v.pages.length > 4 ? ` (+${v.pages.length - 4})` : ''} | ${cell(v.examples.map((x) => trunc(x, 40)).join(' · '))} | ${cell(v.notes.join(' '))} |`);
  L.push('', '## Pages visited', '', ...r.pages.map((p) => `- ${p.url} (${p.status ?? 'no response'}${p.error ? ', ' + p.error : ''})`), '');
  L.push('## Journeys run', '');
  if (!r.journeys.length) L.push('None.', '');
  for (const j of r.journeys) L.push(`- ${j.name}: ${j.ok ? 'all steps ran' : 'stopped early'} (${j.steps.length} steps)${j.steps.filter((x) => !x.ok).map((x) => `; failed at ${x.step}: ${x.error}`).join('')}`);
  L.push('', '## Limits', '', ...r.limits.map((x) => `- ${x}`));
  if (r.notes.length) L.push('', '## Notes from this run', '', ...r.notes.map((x) => `- ${x}`));
  L.push('', `Hits seen: ${r.stats.adobeHits} Adobe, ${r.stats.ga4Hits} GA4. Adobe hits without a matching data layer push: ${r.stats.unpairedAdobeHits}.`, '');
  return L.join('\n');
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function toHtml(r) {
  const s = r.summary;
  const badge = (x) => `<span class="b ${esc(String(x).toLowerCase().replace(/\s+/g, '-'))}">${esc(x)}</span>`;
  const item = (f) => `<article class="item ${f.level.toLowerCase()}"><h3>${badge(f.level)} ${esc(f.title)}</h3><p>${esc(f.detail)}</p>${f.pages.length ? `<p class="m">Pages: ${esc(f.pages.join(', '))}</p>` : ''}${f.examples.length ? `<ul>${f.examples.map((e) => `<li>${esc(exText(e))}</li>`).join('')}</ul>` : ''}</article>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>SDR compliance report</title>
<style>
:root{--bg:#fff;--fg:#14213d;--mut:#5b6575;--line:#d5dae1;--card:#f6f8fa;--fail:#b3261e;--priv:#7a2e8e;--warn:#9a6700;--pass:#1a7f37}
@media (prefers-color-scheme:dark){:root{--bg:#10151c;--fg:#e6e9ee;--mut:#9aa5b4;--line:#2b3340;--card:#171d26;--fail:#ff8a80;--priv:#d7a6ee;--warn:#f2c14e;--pass:#6fd08c}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 64px}
h1{margin:0 0 4px}h2{margin-top:36px;border-bottom:1px solid var(--line);padding-bottom:6px}
.m{color:var(--mut);font-size:.9em}
.cards{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 16px;min-width:110px}
.card b{display:block;font-size:1.8em;line-height:1.1}
.b{display:inline-block;font-size:.75em;font-weight:700;padding:1px 8px;border-radius:10px;border:1px solid currentColor;vertical-align:middle}
.b.fail{color:var(--fail)}.b.privacy{color:var(--priv)}.b.warn{color:var(--warn)}.b.pass{color:var(--pass)}.b.observe,.b.observed,.b.not-sent,.b.manual{color:var(--mut)}
.item{border:1px solid var(--line);border-left-width:5px;border-radius:6px;padding:4px 14px;margin:12px 0;background:var(--card)}
.item.fail{border-left-color:var(--fail)}.item.privacy{border-left-color:var(--priv)}.item.warn{border-left-color:var(--warn)}
.item h3{font-size:1.05em;margin:10px 0 4px}
.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.88em}
th,td{border:1px solid var(--line);padding:5px 8px;text-align:left;vertical-align:top}th{background:var(--card)}
code{font-family:ui-monospace,Menlo,monospace;font-size:.92em}
</style></head><body><main>
<h1>SDR compliance report</h1>
<p class="m">Site: ${esc(r.meta.url)}<br>SDR: ${esc(r.meta.sdr)} (${esc(r.sdr.format)}, ${r.sdr.rules} variables)<br>Run: ${esc(r.meta.finished)}</p>
<div class="cards">
<div class="card"><b style="color:var(--fail)">${s.fail}</b>FAIL</div>
<div class="card"><b style="color:var(--priv)">${s.privacy}</b>PRIVACY</div>
<div class="card"><b style="color:var(--warn)">${s.warn}</b>WARN</div>
<div class="card"><b style="color:var(--pass)">${s.pass}</b>PASS</div>
<div class="card"><b>${s.observed}</b>Observed only</div>
<div class="card"><b>${s.notSent}</b>Proposed, not sent</div>
</div>
<h2>Items that need fixing</h2>
${r.findings.length ? r.findings.map(item).join('\n') : '<p>Nothing to fix.</p>'}
<h2>Every variable</h2>
<div class="wrap"><table><thead><tr><th>Variable</th><th>Name</th><th>SDR status</th><th>Result</th><th>Hits</th><th>Pages seen</th><th>Examples</th><th>Notes</th></tr></thead><tbody>
${r.variables.map((v) => `<tr><td><code>${esc(v.variable)}</code></td><td>${esc(v.label)}</td><td>${esc(v.sdrStatus)}</td><td>${badge(v.status)}</td><td>${v.hitsWithVariable}</td><td>${esc(v.pages.slice(0, 4).join(', '))}${v.pages.length > 4 ? ` (+${v.pages.length - 4})` : ''}</td><td>${esc(v.examples.map((x) => trunc(x, 40)).join(' · '))}</td><td>${esc(v.notes.join(' '))}</td></tr>`).join('\n')}
</tbody></table></div>
<h2>Pages visited</h2>
<ul>${r.pages.map((p) => `<li><code>${esc(p.url)}</code> (${esc(p.status ?? 'no response')}${p.error ? ', ' + esc(p.error) : ''})</li>`).join('')}</ul>
<h2>Journeys run</h2>
${r.journeys.length ? `<ul>${r.journeys.map((j) => `<li><b>${esc(j.name)}</b>: ${j.ok ? 'all steps ran' : 'stopped early'} (${j.steps.length} steps)${j.steps.filter((x) => !x.ok).map((x) => `; failed at ${esc(x.step)}: ${esc(x.error)}`).join('')}</li>`).join('')}</ul>` : '<p>None.</p>'}
<h2>Limits</h2>
<ul>${r.limits.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
${r.notes.length ? `<h2>Notes from this run</h2><ul>${r.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<p class="m">Hits seen: ${r.stats.adobeHits} Adobe, ${r.stats.ga4Hits} GA4. Adobe hits without a matching data layer push: ${r.stats.unpairedAdobeHits}.</p>
</main></body></html>`;
}
