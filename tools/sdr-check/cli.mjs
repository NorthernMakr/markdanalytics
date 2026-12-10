#!/usr/bin/env node
// SDR compliance checker. See README.md.
import fs from 'node:fs';
import path from 'node:path';
import { loadSdr } from './lib/sdr-load.mjs';
import { evaluate } from './lib/evaluate.mjs';
import { loadPlaywright, hostRules, crawl, runJourney } from './lib/crawl.mjs';
import { buildReport, summarise, toMarkdown, toHtml } from './lib/report.mjs';
import { buildDraft } from './lib/draft.mjs';
import { draftWorkbook, draftMarkdown } from './lib/draft-report.mjs';

const HELP = `Usage: node tools/sdr-check/cli.mjs --sdr <file> --url <start URL> [options]
       node tools/sdr-check/cli.mjs --draft --url <start URL> [options]

  --sdr <file>          SDR as .json (this repo's format) or .xlsx (sheet "SDR")
  --draft               no SDR: scan the site and write a draft SDR (draft-sdr.xlsx, .json, .md) instead of a report
  --url <url>           start URL; the crawl stays on this origin
  --pages <n>           pages to crawl (default 15)
  --journey <file>      JSON file of named journeys to run after the crawl
  --out <dir>           output folder (default tools/sdr-check/out)
  --host-map "a=b,..."  map host names to addresses, for local test sites (lab.test=127.0.0.1)
  --sheet <name>        Excel sheet name (default SDR)
  --lang en|fr          language of names in a JSON SDR (default en)
  --wait <ms>           pause after load and after scrolling (default 800)
  --ignore a,b          variables to leave out of the "not in the SDR" check
  --block-collection    answer third-party analytics requests with an empty reply instead of letting them through
  --help
`;

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`Unexpected argument ${a}`);
    const k = a.slice(2);
    if (['help', 'block-collection', 'draft'].includes(k)) o[k] = true;
    else { o[k] = argv[++i]; if (o[k] === undefined) throw new Error(`--${k} needs a value`); }
  }
  return o;
}

async function main() {
  const o = args(process.argv.slice(2));
  if (o.help || !o.url || (!o.sdr && !o.draft)) { console.log(HELP); process.exit(o.help ? 0 : 2); }
  if (o.sdr && o.draft) throw new Error('Use --sdr to check a site against its SDR, or --draft to write a draft SDR, not both.');
  const outDir = path.resolve(o.out || path.join(path.dirname(new URL(import.meta.url).pathname), 'out'));
  const pagesMax = Number(o.pages || 15);
  const wait = Number(o.wait || 800);
  const sdr = o.draft ? null : await loadSdr(o.sdr, { sheet: o.sheet, lang: o.lang });
  if (sdr) console.log(`SDR: ${sdr.rowCount} rows, ${sdr.rules.length} variables (${sdr.meta.format}); rules: ${sdr.rules.filter((r) => r.when).length} with a check`);
  else console.log('No SDR: writing a draft SDR from what the site sends.');

  const journeys = o.journey ? JSON.parse(fs.readFileSync(o.journey, 'utf8')).journeys : [];
  const pw = loadPlaywright();
  const browser = await pw.chromium.launch({ args: hostRules(o['host-map']) });
  const obs = { hits: [], pushes: [], pageUrls: [] };
  const pages = [], journeyResults = [], notes = [];
  const merge = (rec) => { obs.hits.push(...rec.hits); obs.pushes.push(...rec.pushes); obs.pageUrls.push(...rec.pageUrls); };
  try {
    console.log(`Crawling ${o.url} (up to ${pagesMax} pages)…`);
    const c = await crawl(browser, { start: o.url, maxPages: pagesMax, wait, blockCollection: o['block-collection'] });
    merge(c.rec); pages.push(...c.visited);
    for (const j of journeys) {
      console.log(`Journey: ${j.name}`);
      const r = await runJourney(browser, j, { start: o.url, wait, blockCollection: o['block-collection'] });
      merge(r.rec); journeyResults.push(r.result);
      for (const s of r.result.steps.filter((x) => !x.ok)) notes.push(`Journey "${j.name}" stopped at step ${s.step}: ${s.error}. Variables that depend on the later steps were not exercised.`);
    }
  } finally { await browser.close(); }

  const failedPages = pages.filter((p) => p.error || (p.status && p.status >= 400));
  for (const p of failedPages) notes.push(`Page ${p.url} did not load cleanly (${p.error || 'HTTP ' + p.status}).`);
  if (o.draft) return writeDraft(o, outDir, obs, pages, journeyResults, notes);
  const ev = evaluate(sdr.rules, obs, { ignore: o.ignore ? o.ignore.split(',') : [] });
  // journeys that stopped early become findings: they explain gaps
  for (const j of journeyResults.filter((x) => !x.ok)) ev.findings.push({ level: 'WARN', kind: 'journey-failed', variable: '', title: `Journey "${j.name}" did not finish`, detail: j.steps.filter((x) => !x.ok).map((x) => `${x.step}: ${x.error}`).join('; '), pages: [], examples: [] });
  const summary = summarise(ev.rows, ev.findings);
  const report = buildReport({
    meta: { url: o.url, sdr: path.basename(o.sdr), pagesRequested: pagesMax, finished: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' },
    sdr, summary, rows: ev.rows, findings: ev.findings, pages, journeys: journeyResults, stats: ev.stats, notes,
  });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outDir, 'report.md'), toMarkdown(report));
  fs.writeFileSync(path.join(outDir, 'report.html'), toHtml(report));
  console.log(`\nPages: ${pages.length}, journeys: ${journeyResults.length}, Adobe hits: ${ev.stats.adobeHits}, GA4 hits: ${ev.stats.ga4Hits}`);
  console.log(`FAIL ${summary.fail}   PRIVACY ${summary.privacy}   WARN ${summary.warn}   PASS ${summary.pass}   observed ${summary.observed}   proposed-not-sent ${summary.notSent}`);
  for (const f of ev.findings.slice(0, 40)) console.log(`  ${f.level}: ${f.title}`);
  console.log(`Report written to ${outDir}`);
  process.exit(summary.fail || summary.privacy ? 1 : 0);
}

function writeDraft(o, outDir, obs, pages, journeyResults, notes) {
  const d = buildDraft(obs, { url: o.url });
  d.pages = pages; d.journeys = journeyResults; d.notes = notes;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'draft-sdr.json'), JSON.stringify(d, null, 2));
  fs.writeFileSync(path.join(outDir, 'draft-sdr.xlsx'), draftWorkbook(d));
  fs.writeFileSync(path.join(outDir, 'draft-sdr.md'), draftMarkdown(d));
  console.log(`\nPages: ${pages.length}, journeys: ${journeyResults.length}, Adobe hits: ${d.stats.adobeHits}, GA4 hits: ${d.stats.ga4Hits}`);
  console.log(`Draft SDR: ${d.variables.length} variables, ${d.variables.filter((v) => v.check).length} with a check rule; ${d.ga4.length} GA4 event names listed`);
  for (const n of notes) console.log('  Note: ' + n);
  if (!d.stats.adobeHits) console.log('  No Adobe hits were seen, so the SDR sheet is empty. A consent banner, a login or bot protection may be in the way; see README.md.');
  console.log(`Draft written to ${outDir} (draft-sdr.xlsx, draft-sdr.json, draft-sdr.md)`);
  process.exit(0);
}

main().catch((e) => { console.error('Error: ' + (e && e.message || e)); process.exit(2); });
