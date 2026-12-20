// CSS Phase 4 G13z5 — components border11 (components.css
// only). Census at base: 36 literal 1px border sites, 216
// riding var(--border-width), 15 accent token sites plus
// the qr frame on var(--border-width-3). This slice rides
// the next 24 literal sites in true file order — the
// dashed welcome-slip divider first, then manual-baqaya
// through the analytics-panel form controls — onto
// var(--border-width), exactly 1px, defined once in
// tokens.css and never redefined for dark, so every
// computed width is identical. Remaining 12 literal sites
// stay for the final bounded slice. No new hex/token, no
// visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const tokens = strip(read('tokens.css'));
const lit = (v) => (css.match(new RegExp(
  'border(?:-(?:top|right|bottom|left))?(?:-width)?\\s*:\\s*'
  + v.replace('.', '\\.') + '\\b', 'g')) || []).length;

test('G13z5-1: census — literal 36 to 12, token sites 216 to 240', () => {
  // G13z9 rode the final 12 literal sites onto the token,
  // closing the lane: 0 literal / 252 token sites.
  assert.equal(lit('1px'), 0);
  assert.equal((css.match(/var\(--border-width\)/g) || []).length, 266) // slot2-css-0053 report/modal/small-action borders +3 // +1 slot2-css-1750 more-menu search border (2026-12-20) // +1 slot2-css-1346 billing audit select border (2026-12-20) // +2 slot2-css-next escalation/data-table borders (2026-12-20) // +1 upstream delete border (2026-12-18) // +2 bug-log badge borders (2026-12-18); // Slot5 re-pin: due-list chips add one token site (2026-12-17), item26 adds two (2026-12-18). + item29 overheads input border (2026-12-18).
  assert.equal(lit('3px'), 0);
  assert.equal((css.match(/var\(--border-width-3\)/g) || []).length, 11); // G14c4 re-pin: ten focus outlines rode it too
});

test('G13z5-2: width token defined once at exactly 1px', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13z5-3: converted sites ride the token', () => {
  for (const sel of [
    '.welcome-slip-section-ur {', '.manual-baqaya-section {',
    '.manual-baqaya-row {', '.additional-pending-btn {',
    '.customer-card-delete-btn {', '.additional-pending-warning {',
    'button:not([hidden]).help-info-btn {',
    '.profile-disconnect-section {', '.lineman-payout-totals {',
    '.lineman-payout-row {', '.runbook-contact-block {',
    '.runbook-input {', '.revstream-card {', '.revstream-row {',
    '.report-tag {', '.calculation-rules {', '.mohalla-card-btn {',
    '.mohalla-card-package {', '.mohalla-sort-pill {',
    '.report-area-chip {', '\n.pending-header-icon-btn {',
    '#pendingActionsModal .pending-header-icon-btn {',
    '.ops-accordion {', '.analytics-panel input[type="text"],',
  ]) {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, sel);
    const body = css.slice(i, css.indexOf('}', i));
    assert.ok(/border(?:-top|-bottom)?: var\(--border-width\) (?:solid|dashed)/.test(body), sel);
  }
  assert.ok(css.includes(
    'border-top: var(--border-width) dashed var(--line)'));
});

test('G13z5-4: accent token census unmoved', () => {
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13z5-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
