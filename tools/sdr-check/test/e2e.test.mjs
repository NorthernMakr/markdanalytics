// Browser test: runs the checker against the demo site with a deliberately wrong SDR and checks it is caught.
// Needs the site running (npx wrangler dev --port 8787; for another port set SDR_CHECK_URL, for example
// SDR_CHECK_URL=http://lab.test:8788). Runs when SDR_CHECK_E2E=1 (npm run test:sdrcheck),
// or when the site answers; otherwise it is skipped with a message.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const URL_ = process.env.SDR_CHECK_URL || 'http://lab.test:8787';
const PORT = new URL(URL_).port || '80';
const reachable = async () => { try { return (await fetch(`http://127.0.0.1:${PORT}/`)).ok; } catch { return false; } };
const must = process.env.SDR_CHECK_E2E === '1';
const up = await reachable();

test('the checker catches a deliberately wrong SDR', { skip: !must && !up ? `demo site not running on :${PORT}` : false }, async () => {
  assert.ok(up, `The demo site must be running on port ${PORT} (npx wrangler dev --port ${PORT}).`);
  const row = (adobe, status, check, dl = 'x') => ({ adobe, type: 'eVar', status, name: { en: adobe }, dl, example: 'x', expiry: 'Never', allocation: '—', setOn: { en: 'Every hit' }, ...(check ? { check } : {}) });
  const sdr = { version: 'test', variables: [
    row('eVar99', 'live', { when: 'every-hit' }),                                          // live but never sent
    row('eVar6', 'live', { when: 'every-hit', source: 'page.language', pattern: '^zz$' }), // wrong pattern
    row('eVar1', 'live', { when: 'every-hit', source: 'page.type' }),                      // value is not the data layer source
    row('eVar3', 'proposed'),                                                               // sent, though not live
    row('eVar24', 'live', { when: 'event:an event nobody triggers' }),                     // no journey exercised it
    // eVar2 and eVar9 and others are deliberately left out: sent but undocumented
  ] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdr-check-'));
  const file = path.join(dir, 'bad-sdr.json');
  fs.writeFileSync(file, JSON.stringify(sdr));
  const cli = new URL('../cli.mjs', import.meta.url).pathname;
  const run = spawnSync('node', [cli, '--sdr', file, '--url', URL_, '--pages', '3', '--host-map', 'lab.test=127.0.0.1', '--out', dir], { encoding: 'utf8', timeout: 110000 });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
  const f = (level, kind, variable) => report.findings.find((x) => x.level === level && x.kind === kind && x.variable === variable);
  assert.ok(f('FAIL', 'missing', 'eVar99'), 'eVar99 should FAIL: live but never sent');
  assert.ok(f('FAIL', 'pattern', 'eVar6'), 'eVar6 should FAIL: wrong pattern');
  assert.ok(f('FAIL', 'mismatch', 'eVar1'), 'eVar1 should FAIL: does not equal its source');
  assert.ok(f('WARN', 'proposed-but-sent', 'eVar3'), 'eVar3 should WARN: proposed but sent');
  assert.ok(f('WARN', 'undocumented', 'eVar2'), 'eVar2 should WARN: sent but not in the SDR');
  assert.ok(f('WARN', 'not-exercised', 'eVar24'), 'eVar24 should WARN: no journey exercised it');
  for (const file of ['report.md', 'report.html']) assert.ok(fs.statSync(path.join(dir, file)).size > 1000);
});
