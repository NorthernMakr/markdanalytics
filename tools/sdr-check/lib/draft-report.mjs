// Write a draft SDR (from lib/draft.mjs) as an Excel workbook in this site's SDR layout, and as a short Markdown summary.
import { buildXlsx } from './xlsx-write.mjs';
import { checkToText } from './rules.mjs';

const pct = (x) => `${Math.round(x * 100)}%`;

export function draftWorkbook(d) {
  const head = ['Variable', 'Name', 'Requirements', 'Data layer source', 'Example', 'Expiry', 'Allocation', 'Set on', 'GA4', 'GA4 scope', 'Status', 'Check rule',
    'Hits seen', 'Share of hits', 'Pages seen', 'Value pattern', 'Values off the pattern', 'Draft notes'];
  const sdr = [head, ...d.variables.map((v) => [
    v.adobe, (v.name && v.name.en) || '', '', v.dl, v.example, v.expiry || '', v.allocation || '', v.setOn.en, '', '', 'Live', checkToText(v.check),
    v.draft.hits, pct(v.draft.shareOfHits), `${v.draft.pageCount}: ${v.draft.pages.slice(0, 5).join(', ')}${v.draft.pageCount > 5 ? ', …' : ''}`,
    v.draft.convention ? `${v.draft.convention.pattern} (${pct(v.draft.convention.share)} of values)` : '',
    v.draft.convention && v.draft.convention.exceptionCount ? v.draft.convention.exceptions.join(', ') : '',
    v.draft.notes.join(' '),
  ])];
  const ga4 = [['Event', 'Hits', 'Pages', 'Parameters (example values)'], ...d.ga4.map((g) => [g.event, g.hits, g.pages, g.params.map((p) => `${p.name}: ${p.examples.join(' / ')}`).join('\n')])];
  const dl = [['Data layer event', 'Layer', 'Pushes', 'Adobe hits for it'], ...d.dataLayer.events.map((e) => [e.event, e.layer, e.pushes, e.hits])];
  const about = [['About this draft'],
    [`Draft SDR for ${d.draftOf || 'the scanned site'}, written by the SDR checker on ${d.updated} from one scan.`],
    [`The scan saw ${d.stats.adobeHits} Adobe hits (${d.stats.pageViews} page views, ${d.stats.interactions} other hits) on ${d.stats.pagesWithHits} page loads, and ${d.stats.ga4Hits} GA4 hits.`],
    ['Every row is inferred. Status says Live because the variable was seen being sent, not because anyone approved it.'],
    ['Fill in: Name, Requirements, Expiry, Allocation and the GA4 columns. A scan cannot see why a variable exists or what is set inside Adobe.'],
    ['Check rule: written only where the scan was sure (on nearly every hit, or on every hit of certain events). Edit or delete any rule you disagree with.'],
    ['Value pattern: the shape most values follow. The most common shape is not always the intended one.'],
    ['Pages the scan did not visit, and actions no journey performed, are not in this draft.'],
    ['Once confirmed, run the checker with this file as the SDR: node cli.mjs --sdr draft-sdr.xlsx --url <site>.']];
  return buildXlsx([
    { name: 'SDR', rows: sdr, widths: [12, 22, 14, 24, 30, 10, 12, 22, 14, 10, 8, 50, 10, 10, 40, 40, 30, 60] },
    { name: 'GA4 seen', rows: ga4, widths: [24, 8, 8, 90] },
    { name: 'Data layer events', rows: dl, widths: [30, 16, 10, 16] },
    { name: 'About', rows: about, widths: [120] },
  ]);
}

export function draftMarkdown(d) {
  const L = [];
  L.push('# Draft SDR', '', `Site: ${d.draftOf}  `, `Written: ${d.updated}, from one scan`, '');
  L.push(`Adobe hits seen: ${d.stats.adobeHits} (${d.stats.pageViews} page views, ${d.stats.interactions} other hits) on ${d.stats.pagesWithHits} page loads. GA4 hits: ${d.stats.ga4Hits}. Data layer: ${d.dataLayer.layers.join(', ') || 'none found'}.`, '');
  L.push('Every row is a draft for a person to confirm. A scan cannot see why a variable exists or what is set inside Adobe (expiry, allocation, classifications), and it only knows the pages and journeys it ran.', '');
  L.push('| Variable | Set on | Data layer source | Example | Value pattern | Rule | Notes |', '|---|---|---|---|---|---|---|');
  const c = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  for (const v of d.variables) {
    L.push(`| ${c(v.adobe)} | ${c(v.setOn.en)} | ${c(v.dl)} | ${c(v.example)} | ${v.draft.convention ? c(`${v.draft.convention.pattern} (${pct(v.draft.convention.share)})`) : ''} | ${c(checkToText(v.check))} | ${c(v.draft.notes.join(' '))} |`);
  }
  if (d.ga4.length) {
    L.push('', '## GA4 events seen', '', '| Event | Hits | Parameters |', '|---|---|---|');
    for (const g of d.ga4) L.push(`| ${c(g.event)} | ${g.hits} | ${c(g.params.map((p) => p.name).join(', '))} |`);
  }
  const quiet = d.dataLayer.events.filter((e) => !e.hits);
  if (quiet.length) {
    L.push('', '## Data layer events with no Adobe hit', '', 'These were pushed but no Adobe hit followed. Some may be meant for another tool; some may be missing tags.', '');
    for (const e of quiet) L.push(`- ${e.event} (${e.layer}, ${e.pushes} push(es))`);
  }
  return L.join('\n') + '\n';
}
