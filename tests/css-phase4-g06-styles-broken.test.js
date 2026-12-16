// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// CSS Phase 4 G06 — styles broken group (styles.css only).
//
// Seven broken-first fixes, each pinned so the breakage cannot
// silently return:
//  1. P3-7 reduced-motion specificity — pinned in
//     css-phase3-p7-check-pop-verify.test.js (tripwire updated there).
//  2. 37-5 `linear-space(...)` typo made the .mqp-avatar background
//     declaration invalid; only the flat background-color showed.
//  3. 35-6 new-customer sticky actions bar was background:#fff — a
//     white bar across the dark modal. Now var(--surface) (light
//     #ffffff, dark #14241f = the dark modal background).
//  4. 36-2 sticky first table column stayed white in dark mode under
//     light text (contrast ~1.14). Body cells var(--surface), header
//     corners var(--surface-soft) (dark #182d27 = dark thead tint).
//  5. 36-3 #inventoryTabs stuck at top:78px under the 58/56px phone
//     topbar, leaving a gap. Phone widths now 58px / 56px, the
//     .profile-tabs pattern.
//  6. 31-4 standard `line-clamp: 2` beside -webkit-line-clamp.
//  7. 39-5 `-webkit-user-select: none` beside the nine standalone
//     user-select:none sites (Safari). The copyable TID value
//     (user-select: text) stays copyable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const tokens = read('tokens.css');

test('G06 fix 2: mqp-avatar gradient typo fixed, no linear-space anywhere', () => {
  assert.ok(!styles.includes('linear-space('), 'invalid linear-space() must be gone');
  assert.ok(
    styles.includes('background: linear-gradient(135deg, #0284c7, var(--color-info-dark));'),
    'avatar uses the intended gradient (info-dark token, G42q)',
  );
});

test('G06 fix 3: new-customer sticky actions bar uses the surface token', () => {
  assert.ok(
    styles.includes('.new-customer-fields .modal-actions{margin-top:var(--space-3);position:sticky;bottom:0;background:var(--surface);padding-top:9px}'),
    'sticky bar background follows the theme surface',
  );
  assert.ok(!styles.includes('.new-customer-fields .modal-actions{margin-top:var(--space-3);position:sticky;bottom:0;background:#fff'),
    'white literal must not return');
  // Token values: light white, dark matches the dark modal background.
  assert.ok(tokens.includes('--surface: var(--color-neutral-0);'), 'light surface is white');
  // G13y2 re-pin: dark surface aliases the dk background token
  // it always duplicated; computed value unchanged.
  assert.ok(tokens.includes('--surface: var(--dk-bg);'), 'dark surface matches dark modal');
});

test('G06 fix 4: sticky first column follows the theme surface', () => {
  assert.ok(
    styles.includes('.table-scroll th:first-child, .table-scroll td:first-child { position: sticky; inset-inline-start: 0; z-index: 3; background: var(--surface); }'),
    'table-scroll sticky column opaque surface',
  );
  assert.ok(
    styles.includes('.table-scroll thead th:first-child { z-index: 4; background: var(--surface-soft); }'),
    'table-scroll corner header tint',
  );
  assert.ok(
    styles.includes('.roll-forward-table thead th:first-child { z-index: 3; background: var(--surface-soft); }'),
    'roll-forward corner header tint',
  );
  assert.ok(
    styles.includes('.roll-forward-table tbody td:first-child { background: var(--surface); }'),
    'roll-forward sticky body cell surface',
  );
  assert.ok(tokens.includes('--surface-soft: #192d27;') || tokens.includes('--surface-soft: #182d27;'),
    'dark surface-soft is a dark tint, not white');
});

test('G06 fix 5: inventory tabs sit under the phone topbar (58/56)', () => {
  assert.ok(styles.includes('#inventoryTabs { position: sticky; top: 78px; z-index: 5; }'),
    'desktop offset unchanged');
  assert.ok(styles.includes('@media (max-width: 620px) { #inventoryTabs { top: 58px; } }'),
    'phone offset matches the 58px topbar');
  assert.ok(styles.includes('@media (max-width: 380px) { #inventoryTabs#inventoryTabs { top: 56px; } }'),
    'small-phone offset matches the 56px topbar, doubled id wins cascade');
});

test('G06 fix 6: standard line-clamp beside the -webkit- form', () => {
  assert.ok(styles.includes('  -webkit-line-clamp: 2;\n  line-clamp: 2;\n'),
    'both clamp forms present together');
});

test('G06 fix 7: -webkit-user-select beside all nine standalone sites', () => {
  const paired = styles.split('  -webkit-user-select: none;\n  user-select: none;').length - 1;
  assert.equal(paired, 9, 'nine paired sites');
  const standalone = styles.split('\n  user-select: none;').length - 1;
  assert.equal(standalone, 9, 'no unpaired standalone user-select:none remains');
  assert.ok(styles.includes('#quickCollectModal.qc-success-open .qc-tid-value { user-select: text; }'),
    'TID value stays copyable');
});
