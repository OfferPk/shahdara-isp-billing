// CSS Phase 3 P3-9 PR-B: button-height dead/redundant !important
// removals in nav.css + payments-list.css (prep:
// css-phase3-p9-prep.md, verdict B). The height system is a floor +
// defeaters architecture: styles.css `button:not([hidden])` sets
// min-height 44px !important and deliberate exceptions beat it with
// their own !important — 62 of 63 button height !importants are
// load-bearing and stay. This slice removes only the two proven
// dead/redundant declarations in these files, zero visual change
// (probe: toggle 44px and tx-row 48px @360 / 54px @768 before and
// after, Urdu/English, dark/light):
//   1. payments-list.css .tx-row min-height 60px !important — dead
//      under the later same-specificity 54px !important rule in the
//      same file (48px at <=620px), which always governed.
//   2. nav.css #mobileMoreMenu #mobileActionSheetToggle min-height
//      44px !important — redundant with the 44px floor; the element
//      is a <button> in index.html and never gets [hidden].
// nav.css line endings: 309 CRLF lines, preserved exactly.
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const payments = read('payments-list.css');
const nav = read('nav.css');
const styles = read('styles.css');
const index = read('index.html');

test('tx-row dead 60px min-height is gone', () => {
  assert.ok(!payments.includes('min-height: 60px'), 'dead 60px declaration removed');
});

test('tx-row governing 54px and 48px rules intact', () => {
  // G47c: the row gained content-visibility before the same
  // governing min-height; the 54px height itself is unchanged.
  assert.ok(payments.includes(
    'contain-intrinsic-size: auto 54px; min-height: 54px !important;'),
    '54px governing rule intact');
  assert.ok(payments.includes(
    '.tx-compact > button.tx-row:not([hidden]) { min-height: 48px !important;'),
    '48px <=620px rule intact');
});

test('mobileActionSheetToggle rule carries no min-height', () => {
  const m = nav.match(/#mobileMoreMenu #mobileActionSheetToggle \{([^}]*)\}/);
  assert.ok(m, 'toggle rule exists');
  assert.ok(!/min-height/.test(m[1]), 'floor-redundant min-height removed');
  // The rest of the rule is untouched.
  assert.ok(m[1].includes('display: flex;')); // G44d: double-id wins without the flag
  assert.ok(m[1].includes('padding: var(--space-3) var(--space-3-5);')) // G14g5 close; // G39a token; G44d flag stripped
});

test('44px floor intact and toggle is a real button', () => {
  assert.ok(styles.includes('button:not([hidden]) { min-height: 44px !important; }'),
    'floor rule exact text intact');
  assert.match(index, /<button id="mobileActionSheetToggle"/,
    'toggle element is a <button>, so the floor covers it');
});

test('nav.css CRLF line endings preserved', () => {
  const crlf = (nav.match(/\r\n/g) || []).length;
  assert.equal(crlf, 309, 'nav.css keeps its 309 CRLF lines');
});
