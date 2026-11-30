import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../lib/evaluate.mjs';
import { expandRow } from '../lib/rules.mjs';
import { pairHitsWithPushes } from '../lib/pair.mjs';

const rules = (...rows) => rows.flatMap((r) => expandRow({ status: 'live', setOn: '', ...r }));
const push = (entry, layer = 'adobeDataLayer', docId = 'd1') => ({ docId, layer, entry, url: 'https://x.test/a/' });
const pageEntry = { event: 'page loaded', page: { name: 'wiki:a', type: 'article', language: 'en-CA' } };
const hit = (o) => ({ tool: 'adobe-websdk', kind: 'page-view', eventName: 'page view', variables: {}, events: [], docId: 'd1', pageUrl: 'https://x.test/a/', ...o });
const find = (r, kind, variable) => r.findings.find((f) => f.kind === kind && (!variable || f.variable === variable));

test('passes when value equals source, matches pattern and is present', () => {
  const r = evaluate(rules({ names: ['eVar1'], check: { when: 'every-hit', source: 'page.name', pattern: '^wiki:' } }), { pushes: [push(pageEntry)], hits: [hit({ variables: { eVar1: 'wiki:a' } })], pageUrls: [] });
  assert.equal(r.rows[0].status, 'PASS');
  assert.equal(r.findings.length, 0);
});

test('FAIL when missing, different from the source, or off pattern', () => {
  const sdr = rules({ names: ['eVar1'], check: { when: 'every-hit', source: 'page.name' } }, { names: ['eVar2'], check: { when: 'page-view', pattern: '^[0-9]+$' } }, { names: ['eVar3'], check: { when: 'every-hit', source: 'page.type' } });
  const r = evaluate(sdr, { pushes: [push(pageEntry)], hits: [hit({ variables: { eVar1: 'wiki:other', eVar2: 'abc' } })], pageUrls: [] });
  assert.ok(find(r, 'mismatch', 'eVar1'));
  assert.ok(find(r, 'pattern', 'eVar2'));
  assert.ok(find(r, 'missing', 'eVar3'));
  assert.equal(r.findings.filter((f) => f.level === 'FAIL').length, 3);
});

test('a variable with a source is not required when the data layer has no value', () => {
  const r = evaluate(rules({ names: ['eVar4'], check: { when: 'every-hit', source: 'page.subsection' } }), { pushes: [push(pageEntry)], hits: [hit({ variables: {} })], pageUrls: [] });
  assert.equal(r.rows[0].status, 'PASS');
});

test('FAIL when sent where it must be absent', () => {
  const r = evaluate(rules({ names: ['prop1'], check: { when: 'page-view', absentOn: 'interaction' } }), { pushes: [push(pageEntry), push({ event: 'click' })], hits: [hit({ variables: { prop1: 'a' } }), hit({ kind: 'interaction', eventName: 'click', variables: { prop1: 'a' } })], pageUrls: [] });
  assert.ok(find(r, 'present', 'prop1'));
});

test('live but never seen: FAIL for every-hit; WARN when its event never happened', () => {
  const sdr = rules({ names: ['eVar9'], check: { when: 'every-hit' } }, { names: ['eVar24'], check: { when: 'event:search performed' } });
  const r = evaluate(sdr, { pushes: [push(pageEntry)], hits: [hit({ variables: { eVar1: 'x' } })], pageUrls: [] });
  assert.equal(find(r, 'missing', 'eVar9').level, 'FAIL');
  assert.equal(find(r, 'not-exercised', 'eVar24').level, 'WARN');
});

test('event happened in the data layer but no hit: FAIL', () => {
  const r = evaluate(rules({ names: ['event9'], check: { when: 'event:search performed' } }), { pushes: [push(pageEntry), push({ event: 'search performed' })], hits: [hit({})], pageUrls: [] });
  assert.equal(find(r, 'event-without-hit', 'event9').level, 'FAIL');
});

test('event variables are checked against the paired push, with filters', () => {
  const sdr = rules({ names: ['event9', 'event10'], check: { events: { event9: 'search performed', event10: 'search performed?search.results=0' } } });
  const pushes = [push(pageEntry), push({ event: 'search performed', search: { term: 'a', results: 0 } })];
  const hits = [hit({}), hit({ kind: 'interaction', eventName: 'search performed', events: ['event9'] })];
  const r = evaluate(sdr, { pushes, hits, pageUrls: [] });
  assert.equal(r.rows.find((x) => x.variable === 'event9').status, 'PASS');
  assert.equal(find(r, 'missing', 'event10').level, 'FAIL');
});

test('undocumented variables and proposed-but-sent variables are WARN', () => {
  const sdr = rules({ names: ['eVar1'], check: { when: 'every-hit' } }, { names: ['eVar13'], status: 'proposed' });
  const r = evaluate(sdr, { pushes: [push(pageEntry)], hits: [hit({ variables: { eVar1: 'a', eVar13: '1', eVar77: 'z' } })], pageUrls: [] });
  assert.equal(find(r, 'undocumented', 'eVar77').level, 'WARN');
  assert.equal(find(r, 'proposed-but-sent', 'eVar13').level, 'WARN');
});

test('a context variable that changes within one page view is WARN', () => {
  const r = evaluate(rules({ names: ['eVar1'], check: { when: 'every-hit' } }), { pushes: [push(pageEntry)], hits: [hit({ variables: { eVar1: 'a' } }), hit({ kind: 'interaction', eventName: 'x', variables: { eVar1: 'b' } })], pageUrls: [] });
  assert.equal(find(r, 'inconsistent', 'eVar1').level, 'WARN');
});

const MAIL = ['sam', 'example.com'].join('@');
test('PRIVACY findings for data layer pushes, hits and page addresses; values are masked', () => {
  const r = evaluate([], { pushes: [push({ event: 'x', user: { email: MAIL } })], hits: [hit({ variables: { eVar5: 'call 416-555-0100' } })], pageUrls: [`https://x.test/?q=${MAIL}`] }, {});
  const p = r.findings.filter((f) => f.level === 'PRIVACY');
  assert.equal(p.length, 3);
  assert.ok(!JSON.stringify(r).includes(MAIL));
  assert.ok(!JSON.stringify(r).includes('555-0100'));
});

test('pairHitsWithPushes pairs by name, then page views, then order', () => {
  const pushes = [push(pageEntry), push({ event: 'cart add' }), push({ event: 'product viewed' })];
  const hits = [hit({}), hit({ kind: 'interaction', eventName: 'commerce.productViews' }), hit({ kind: 'interaction', eventName: 'cart add' })];
  const pairs = pairHitsWithPushes(pushes, hits);
  assert.equal(pairs.get(hits[0]).entry.event, 'page loaded');
  assert.equal(pairs.get(hits[2]).entry.event, 'cart add');
  assert.equal(pairs.get(hits[1]).entry.event, 'product viewed');
});

test('a narrowed "when" (every-hit?page.section=media) is only required on hits of those pages', () => {
  const story = { event: 'page loaded', page: { name: 'media:article:a', type: 'article', section: 'media' }, content: { title: 'T' } };
  const wiki = { event: 'page loaded', page: { name: 'wiki:a', type: 'article', section: 'wiki' }, content: { title: 'W' } };
  const sdr = rules({ names: ['eVar31'], check: { when: 'every-hit?page.section=media&page.type=article', source: 'content.title' } });
  const ok = evaluate(sdr, {
    pushes: [push(story, 'adobeDataLayer', 'd1'), push({ event: 'cart add' }, 'adobeDataLayer', 'd1'), push(wiki, 'adobeDataLayer', 'd2')],
    hits: [hit({ docId: 'd1', variables: { eVar31: 'T' } }), hit({ docId: 'd1', kind: 'interaction', eventName: 'cart add', variables: { eVar31: 'T' } }), hit({ docId: 'd2', variables: {} })],
    pageUrls: [],
  });
  assert.equal(ok.rows[0].status, 'PASS');
  assert.equal(ok.rows[0].targetHits, 2); // the wiki page view is not a target
  const bad = evaluate(sdr, {
    pushes: [push(story, 'adobeDataLayer', 'd1'), push({ event: 'cart add' }, 'adobeDataLayer', 'd1')],
    hits: [hit({ docId: 'd1', variables: { eVar31: 'T' } }), hit({ docId: 'd1', kind: 'interaction', eventName: 'cart add', variables: {} })],
    pageUrls: [],
  });
  assert.equal(find(bad, 'missing', 'eVar31').level, 'FAIL');
});

test('an event variable with a source applies only where the source has a value', () => {
  const story = { event: 'page loaded', page: { name: 'media:article:a', type: 'article', section: 'media' }, content: { characterCount: 770 } };
  const wiki = { event: 'page loaded', page: { name: 'wiki:a', type: 'article', section: 'wiki' } };
  const sdr = rules({ names: ['event3'], check: { when: 'event:content scrolled?content.scrollDepth=75', source: 'content.characterCount' } });
  const scrolled = { event: 'content scrolled', content: { scrollDepth: 75 } };
  const pass = evaluate(sdr, {
    pushes: [push(story, 'adobeDataLayer', 'd1'), push(scrolled, 'adobeDataLayer', 'd1'), push(wiki, 'adobeDataLayer', 'd2'), push(scrolled, 'adobeDataLayer', 'd2')],
    hits: [hit({ docId: 'd1' }), hit({ docId: 'd1', kind: 'interaction', eventName: 'content scrolled', events: ['event3'] }), hit({ docId: 'd2' }), hit({ docId: 'd2', kind: 'interaction', eventName: 'content scrolled', events: [] })],
    pageUrls: [],
  });
  assert.equal(pass.rows[0].status, 'PASS');
});
