import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCheckText, checkToText, parseWhen, expandRow, canonicalName, inferWhenFromSetOn } from '../lib/rules.mjs';
import { fromTable, loadSdr } from '../lib/sdr-load.mjs';
import fs from 'node:fs';

test('check rule text round trips, including patterns with | and ;', () => {
  const text = 'when=every-hit; source=page.name; pattern=^(wiki|shop)(:[a-z0-9-]+)+$; absentOn=interaction';
  const c = parseCheckText(text);
  assert.equal(c.pattern, '^(wiki|shop)(:[a-z0-9-]+)+$');
  assert.equal(checkToText(c), text);
  const e = parseCheckText('events=event11:page scrolled?scroll.depth=25|event12:page scrolled?scroll.depth=50');
  assert.equal(e.events.event12, 'page scrolled?scroll.depth=50');
  assert.equal(checkToText(e), 'events=event11:page scrolled?scroll.depth=25|event12:page scrolled?scroll.depth=50');
  assert.equal(parseCheckText(''), null);
  assert.throws(() => parseCheckText('whenever=x'));
});

test('parseWhen handles plain words, event lists and filters', () => {
  assert.deepEqual(parseWhen('page-view'), { type: 'page-view' });
  const w = parseWhen('event:cart add,page scrolled?scroll.depth=25');
  assert.equal(w.events.length, 2);
  assert.deepEqual(w.events[1].filters, [['scroll.depth', '25']]);
  assert.throws(() => parseWhen('sometimes'));
});

test('names are normalised and "Set on" is only inferred when unambiguous', () => {
  assert.equal(canonicalName('s.eVar12'), 'eVar12');
  assert.equal(canonicalName('PROP3'), 'prop3');
  assert.equal(canonicalName('Pagename'), 'pageName');
  assert.equal(inferWhenFromSetOn('Every hit'), 'every-hit');
  assert.equal(inferWhenFromSetOn('Page views'), 'page-view');
  assert.equal(inferWhenFromSetOn('Every hit (pages that have one)'), null);
});

test('expandRow: one rule per variable, event map becomes per-variable "when"', () => {
  const rules = expandRow({ names: ['event11', 'event12'], status: 'Live', setOn: 'x', check: { events: { event11: 'page scrolled?scroll.depth=25', event12: 'page scrolled?scroll.depth=50' } } });
  assert.equal(rules.length, 2);
  assert.equal(rules[1].check.when, 'event:page scrolled?scroll.depth=50');
  assert.equal(rules[1].when.events[0].filters[0][1], '50');
  const inferred = expandRow({ names: ['eVar1'], status: 'live', setOn: 'Every hit', check: null })[0];
  assert.equal(inferred.inferred, true);
  assert.equal(inferred.check.when, 'every-hit');
  const observeOnly = expandRow({ names: ['eVar2'], status: 'live', setOn: 'Sometimes', check: null })[0];
  assert.equal(observeOnly.when, null);
});

test('Excel-style tables load by header name, in any order, with extra columns', () => {
  const table = [
    ['Notes', 'Status', 'Check rule', 'Variable', 'Name', 'Example'],
    ['x', 'Live', 'when=every-hit; source=page.name', 'eVar1', 'Page name', 'wiki:home'],
    ['y', 'Proposed', '', 'prop5', 'Thing', 'a'],
  ];
  const sdr = fromTable(table, { format: 'xlsx' });
  assert.equal(sdr.rules.length, 2);
  assert.equal(sdr.rules[0].check.source, 'page.name');
  assert.equal(sdr.rules[1].status, 'proposed');
  assert.throws(() => fromTable([['Foo', 'Bar'], ['1', '2']]), /No "Variable" column/);
});

test('the site SDR loads from JSON and from its Excel workbook with the same rules', async () => {
  const j = await loadSdr('src/data/sdr.json');
  const x = await loadSdr('public/downloads/markdanalytics-sdr-en.xlsx');
  assert.equal(x.rules.length, j.rules.length);
  const strip = (r) => [r.variable, r.status, r.check && JSON.stringify(r.check)];
  assert.deepEqual(x.rules.map(strip), j.rules.map(strip));
  assert.ok(j.rules.filter((r) => r.when).length > 30);
});

test('every check rule in sdr.json parses', () => {
  const data = JSON.parse(fs.readFileSync('src/data/sdr.json', 'utf8'));
  for (const v of data.variables) if (v.check) { parseCheckText(checkToText(v.check)); }
});

test('parseWhen: a plain condition can be narrowed to pages with given values', () => {
  const w = parseWhen('every-hit?page.section=media&page.type=article');
  assert.equal(w.type, 'every-hit');
  assert.deepEqual(w.filters, [['page.section', 'media'], ['page.type', 'article']]);
  assert.deepEqual(parseWhen('page-view?page.section=media').filters, [['page.section', 'media']]);
  assert.throws(() => parseWhen('every-hit?page.section='));
  // the text form survives a round trip through the Excel column
  const text = 'when=every-hit?page.section=media&page.type=article; source=content.title';
  assert.equal(checkToText(parseCheckText(text)), text);
});
