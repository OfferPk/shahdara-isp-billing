// CSS Phase 4 G17a — modal programme B, styles part (34-3, 39-7, 33-2).
// Styles lane only: nav/dashboard/payments-inbox backdrop overrides and
// the tokens.css backdrop token pair are other lanes, documented in the
// PR body. Kept exceptions: #quickCollectModal (success sheet) and
// #bottomSheetPicker (popover, not a dialog).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const g17a = styles.slice(styles.indexOf('/* G17a modal programme B'));

test('G17a 34-3: six per-dialog backdrop overrides deleted, global rule serves all', () => {
  for (const sel of ['.modal::backdrop', '.invoice-modal::backdrop',
    '.adjustment-modal::backdrop', 'dialog.help-guide-modal::backdrop',
    '#digitalPaymentsSettingsModal::backdrop', '.inline-bill-dialog::backdrop']) {
    assert.equal(styles.includes(sel), false, sel + ' override must be gone');
  }
  const at = styles.indexOf('\ndialog::backdrop {');
  const body = styles.slice(at, styles.indexOf('}', at));
  assert.match(body, /background: rgba\(15, 23, 20, 0\.65\);/);
  assert.match(body, /backdrop-filter: blur\(3px\);/);
  assert.match(body, /-webkit-backdrop-filter: blur\(3px\);/);
});

test('G17a 34-3: kept exceptions stay (quick-collect sheet, picker popover)', () => {
  assert.match(styles, /#quickCollectModal::backdrop \{ background: rgba\(15, 23, 42, 0\.55\); backdrop-filter: blur\(4px\);/);
  assert.match(styles, /#bottomSheetPicker::backdrop \{ background: rgba\(15, 23, 42, 0\.5\); backdrop-filter: blur\(4px\);/);
});

test('G17a 39-7: dialog enter animation, opacity + rise, motion tokens, no scale', () => {
  assert.match(g17a, /dialog\[open\]:not\(#quickCollectModal\) \{\n  animation: dialog-enter var\(--motion-med\) var\(--motion-ease\);\n\}/);
  const kf = g17a.slice(g17a.indexOf('@keyframes dialog-enter'));
  assert.match(kf, /from \{ opacity: 0; transform: translateY\(8px\); \}/);
  assert.match(kf, /to \{ opacity: 1; transform: translateY\(0\); \}/);
  assert.equal(/scale\(/.test(kf.slice(0, kf.indexOf('}\n}') + 3)), false);
});

test('G17a 39-7: backdrop fades in via starting-style', () => {
  assert.match(g17a, /dialog::backdrop \{\n  transition: opacity var\(--motion-med\) var\(--motion-ease\);\n\}/);
  assert.match(g17a, /@starting-style \{\n  dialog\[open\]::backdrop \{ opacity: 0; \}\n\}/);
});

test('G17a 39-7 trap: reduced-motion explicitly kills enter + backdrop fade', () => {
  // The global kill covers element/before/after, never ::backdrop.
  const rm = g17a.slice(g17a.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(rm, /dialog\[open\]:not\(#quickCollectModal\) \{ animation: none; \}/); // G42c3: flag dropped, global kill covers the element
  assert.match(rm, /dialog::backdrop \{ transition: none; \}/); /* G42c9: flag demoted, later same-selector rule still kills the fade */
});

test('G17a 33-2: reduced transparency drops blur, bars go opaque on card token', () => {
  const rt = g17a.slice(g17a.indexOf('@media (prefers-reduced-transparency: reduce)'));
  assert.ok(rt.length > 0, 'reduced-transparency block exists');
  for (const sel of ['dialog::backdrop', '#quickCollectModal::backdrop',
    '#bottomSheetPicker::backdrop', '.topbar', '.mobile-bottom-nav',
    '.profile-tabs', '.reports-tabs', '.analytics-tab-bar']) {
    assert.ok(rt.includes(sel), sel + ' covered');
  }
  assert.match(rt, /background: var\(--ds-card\);/);
  assert.match(rt, /\[data-theme="dark"\] \.topbar,/);
  // G42b6: the dark twin demoted — it still wins by position at
  // equal specificity over the demoted dark topbar/bottom-nav rules.
  assert.doesNotMatch(rt, /background: var\(--ds-card\) !important;/);
  assert.match(rt, /backdrop-filter: none;/);
  assert.match(rt, /-webkit-backdrop-filter: none;/);
});
