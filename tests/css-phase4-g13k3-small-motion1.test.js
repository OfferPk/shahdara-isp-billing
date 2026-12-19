// CSS Phase 4 G13k3 — small sheets motion tail 1.
// Census first: every transition/animation duration in
// the small lane already rides a motion token except
// the loading slide, a progress indicator kept literal
// since G46a; the ease/ease-out/linear keywords stay
// because the motion-ease token is a different curve
// (tokens.css says existing ease stays). Line-height
// has no leading token, so its literals stay. The
// convertible remainder is z-index and shadow: the
// toast stack rides the z-toast token and the four
// shadow-none sites ride elevation-0. Both tokens are
// defined once and never redefined for dark, so the
// value is identical in both themes. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const lane = () => SMALL.map((f) => strip(read(f))).join('\n');
const count = (t) => lane().split(t).length - 1;

test('G13k3: source tokens defined once, never redefined', () => {
  const tokens = read('tokens.css');
  assert.equal(tokens.split('--z-toast:').length - 1, 1);
  assert.ok(tokens.includes('--z-toast: 1090;'));
  assert.equal(tokens.split('--elevation-0:').length - 1, 1);
  assert.ok(tokens.includes('--elevation-0: none;'));
});

test('G13k3: motion durations tokenized, loading slide kept', () => {
  const decls = lane().match(/(?:transition|animation)[^;{}]*/g) || [];
  const literals = decls.flatMap((d) => d.match(/[0-9.]+m?s\b/g) || []);
  assert.deepEqual(literals, ['1s']); // sr-loading-slide progress bar
  assert.ok(strip(read('screen-router.css'))
    .includes('animation: sr-loading-slide 1s linear infinite;'));
  assert.ok(count('var(--motion-med)') >= 8);
  assert.ok(count('var(--motion-slow)') >= 3);
  assert.ok(count('var(--motion-spin)') >= 1);
});

test('G13k3: line-height census — unitless ride leading tokens since G13m2', () => {
  // G13m2 named the exact unitless values as --leading-* tokens;
  // G13m5 named the 7 px absolutes --leading-px-*; all 16
  // longhand declarations are now token-spelled.
  // QC date-chip wrap adds one leading-token line-height in bulk-collect.
  assert.equal((lane().match(/line-height:/g) || []).length, 18); // named-bug recovery count leading +1
  assert.equal((lane().match(/line-height:\s*var\(--leading-/g) || []).length, 18);
});

test('G13k3: toast z-index rides the z-toast token', () => {
  assert.equal(count('z-index: 1090'), 0);
  assert.equal(count('z-index: var(--z-toast)'), 1);
  // G13m3 named the exact remaining values as --z-* tokens;
  // no z literal remains in the small lane.
  assert.equal((lane().match(/z-index: [0-9]+/g) || []).length, 0);
});

test('G13k3: shadow-none sites ride elevation-0', () => {
  assert.equal(count('box-shadow: none'), 0);
  assert.equal(count('box-shadow: var(--elevation-0);'), 3);
  assert.equal(count('box-shadow: var(--elevation-0) !important'), 1);
});
