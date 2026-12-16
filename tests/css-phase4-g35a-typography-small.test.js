// CSS Phase 4 G35a — typography floors, small files (4b-3).
// Labels/meta floor is 12px: every sub-12 content size in the small-file
// lane now resolves via var(--text-xs). Amounts sit on the 16/14 scale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const LANE = ['bulk-collect.css','customer-import.css','profile-ui.css','screen-router.css','ui-feedback.css','dark-contrast.css','payments-list.css'];

test('G35a: no sub-12px font-size remains in the small-file lane', () => {
  for (const f of LANE) {
    const css = read(f);
    for (const m of css.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) {
      const px = m[2] === 'rem' ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
      assert.ok(px === 0 || px >= 12, `${f}: font-size ${m[0]} below 12px floor`);
    }
    assert.ok(!css.includes('var(--text-2xs)'), `${f}: 10px token below floor`);
  }
});

test('G35a: raised sites use the text-xs token', () => {
  assert.ok(read('bulk-collect.css').includes('.bc-badge { display: inline-block; padding: var(--space-0-5) var(--space-2); border-radius: var(--radius-pill); font-size: var(--text-xs);'));
  assert.ok(read('customer-import.css').includes('.ci-f { display: grid; gap: var(--space-0-5); min-width: 0; font-size: var(--text-xs);')); // G13h6 spacing 2: gap rides half-step token, same value
  // G44a: flag dropped — payments-list.css loads after styles.css and
  // the chip selector outranks the report-status rules it overrides.
  assert.ok(read('payments-list.css').includes('.tx-status-chip { font-size: var(--text-xs);'));
});

test('G35a: transaction amount on scale, bold, never clips', () => {
  const css = read('payments-list.css');
  assert.ok(css.includes('.tx-side .transaction-amount { font-size: var(--text-md); font-weight: 700; white-space: nowrap; }'));
  assert.ok(css.includes('.tx-side .transaction-amount { line-height: var(--leading-px-17); font-size: var(--text-sm); }')); // G13m5: 17px rides its exact token, same value
});

test('G35a: text-xs token is the 12px step', () => {
  assert.ok(read('tokens.css').includes('--text-xs: 12px'));
});
