// CSS Phase 4 G03 — small-file broken group (35-1, 32-1, 32-2).
//
// Five broken-first fixes, each pinned so it cannot silently regress:
//   1. 35-1 bulk-collect .bc-footer invalid `-var()` margin (the whole
//      declaration was dropped by the browser) -> calc() negation.
//   2. 32-1 color-mix focus rings in bulk-collect / customer-import /
//      new-customer-tag gain @supports-not fallbacks (existing token /
//      rgba only, no new hex) for browsers without color-mix.
//   3. 32-2 profile-ui overflow:clip gains an overflow:hidden fallback
//      declared first, so no-clip browsers keep the clipping while
//      clip browsers keep sticky working (later clip rule wins).
//   4. The G01 checker baseline ceiling for bulk-collect -var( is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASELINE_INVALID } from '../scripts/css-check.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const bulk = read('bulk-collect.css');
const ci = read('customer-import.css');
const nct = read('new-customer-tag.css');
const profile = read('profile-ui.css');

const SUPPORTS = '@supports not (color: color-mix(in srgb, red 50%, transparent))';

test('G03 35-1: bc-footer margin uses calc() negation, no -var() anywhere in bulk-collect', () => {
  assert.ok(bulk.includes('margin: 0 calc(-1 * var(--space-4)) calc(-1 * var(--space-4));'));
  assert.ok(!bulk.includes('-var('), 'invalid -var( must not return');
});

test('G03 checker ceiling: bulk-collect -var( baseline entry deleted', () => {
  assert.ok(!('bulk-collect.css:-var(' in BASELINE_INVALID));
});

test('G03 32-1: bulk-collect focus ring has a no-color-mix rgba fallback', () => {
  assert.ok(bulk.includes(SUPPORTS));
  assert.ok(bulk.includes('box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.14) !important;'));
  // Original color-mix ring stays for supporting browsers.
  assert.ok(bulk.includes('box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-success) 14%, transparent) !important;'));
});

test('G03 32-1: bulk-collect amount outline has a token fallback', () => {
  // G42b: defined-token hex fallback dropped; bare token remains.
  assert.ok(bulk.includes('.bc-amount:focus { outline: 3px solid var(--green); }'));
});

test('G03 32-1: customer-import focus outlines have token fallbacks (3 sites)', () => {
  // G42b: defined-token hex fallbacks dropped; bare token remains.
  assert.equal(ci.split(SUPPORTS).length - 1, 3);
  assert.ok(ci.includes('.ci-text:focus { outline: 3px solid var(--green); }'));
  assert.ok(ci.includes('.ci-f input:focus { outline: 3px solid var(--green); }'));
  assert.ok(ci.includes('.bog-f select:focus, .bog-f input:focus { outline: 3px solid var(--green); }'));
});

test('G03 32-1: new-customer-tag search outline has a token fallback', () => {
  assert.ok(nct.includes(SUPPORTS));
  assert.ok(nct.includes('.nct-search-input:focus { outline: 3px solid var(--green); }'));
});

test('G03 32-2: profile overflow hidden fallback precedes clip (sticky preserved)', () => {
  for (const sel of ['.detail-pane', '.month-card', '.customer-profile-card']) {
    // G13dz clip tail 34: detail/month hidden rules also carry overflow-wrap
    const hidden = Math.max(profile.indexOf(`${sel} { overflow: hidden; }`), profile.indexOf(`${sel} { overflow: hidden; overflow-wrap: anywhere; }`));
    const clip = profile.indexOf(`${sel} { overflow: clip; }`);
    assert.ok(hidden !== -1, `${sel} hidden fallback present`);
    assert.ok(clip !== -1, `${sel} clip rule present`);
    assert.ok(hidden < clip, `${sel} hidden must come first so clip wins where supported`);
  }
});

test('G03 32-2: empty-months hidden fallback precedes clip in the same rule', () => {
  assert.ok(profile.includes('overflow: hidden; overflow: clip;'));
});

test('G03: no new hex introduced by the fallbacks', () => {
  // Every hex in the added fallback rules already existed in the same
  // file's original color-mix rules (the --green fallback #0e5b4d).
  // Scan only the fallback rule lines themselves (the solid-token
  // outline lines pinned above), not the rest of each file.
  const fallbackLines = [
    ...bulk.split('\n'), ...ci.split('\n'), ...nct.split('\n'),
  ].filter((l) => l.includes('outline: 3px solid var(--green'));
  assert.equal(fallbackLines.length, 5);
  for (const line of fallbackLines) {
    for (const hex of line.match(/#[0-9a-fA-F]{3,8}\b/g) || []) {
      assert.equal(hex.toLowerCase(), '#0e5b4d', `fallback hex ${hex} is not the pre-existing green fallback`);
    }
  }
});
