import test from 'node:test';
import assert from 'node:assert/strict';
import { scanString, scanObject, mask } from '../lib/privacy.mjs';

const EMAIL = ['jane.doe', 'example.org'].join('@');
test('finds email addresses, phone numbers and long digit runs, and masks them', () => {
  const e = scanString(`contact ${EMAIL} now`);
  assert.equal(e[0].type, 'email address');
  assert.ok(!e[0].masked.includes('jane.doe'));
  assert.equal(scanString('call 416-555-0199').some((f) => f.type === 'phone number'), true);
  assert.equal(scanString('(416) 555 0199')[0].type, 'phone number');
  assert.equal(scanString('4111111111111111')[0].type, 'long digit run');
  assert.equal(scanString(`q=${encodeURIComponent(EMAIL)}`)[0].type, 'email address');
});

test('does not flag dates, prices, SKUs, [redacted] or short numbers', () => {
  for (const ok of ['2026-10-28', '2026-11-29T05:51:54.296+00:00', 'TG-PK-101', '129.00', '[redacted]', '12345', 'wiki:implementation:sdr', '1 × 129.00']) {
    assert.deepEqual(scanString(ok), [], ok);
  }
});

test('mask never returns the whole value', () => {
  assert.ok(!mask('4111111111111111').includes('41111111'));
  assert.equal(mask(EMAIL).split('@')[0], 'j***');
});

test('scanObject gives the path of each hit', () => {
  const r = scanObject({ a: { b: [`x ${EMAIL}`] }, c: 'fine' }, 'root');
  assert.equal(r.length, 1);
  assert.equal(r[0].path, 'root.a.b.0');
});
