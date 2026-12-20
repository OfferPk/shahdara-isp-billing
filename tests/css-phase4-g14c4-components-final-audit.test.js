// CSS Phase 4 G14c4 — components final audit
// (components.css only). Every lane in this sheet has
// closed: hex zero, clip anywhere census pinned, border
// widths all token-ridden (G13z9), accent widths token-
// ridden. This closing audit rides the last literal
// widths found — ten 3px focus outlines — onto
// var(--border-width-3), exactly 3px, defined once in
// tokens.css and never redefined for dark, so every
// computed ring is identical, then pins the sheet's
// final census and accounts for all sixteen remaining
// !important declarations by category. The two forced-
// colors Highlight outlines stay literal 2px (system
// colour keyword, no width token named for it in this
// lane). No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const count = (re) => (css.match(re) || []).length;

test('G14c4-1: outline widths close — ten rings ride the exact token', () => {
  assert.equal(count(/outline\s*:\s*3px\b/g), 0);
  assert.equal(count(/outline\s*:\s*var\(--border-width-3\)/g), 10);
  // qr frame plus the ten rings.
  assert.equal(count(/var\(--border-width-3\)/g), 11);
  // Forced-colors Highlight rings stay literal by design.
  // Slot5 re-pin: selected-state tail grouped ring (2026-12-18).
  assert.equal(count(/outline\s*:\s*2px solid Highlight;/g), 3);
  assert.equal(count(/outline\s*:\s*none !important;/g), 1);
});

test('G14c4-2: colour census final — hex zero, one rgba stays', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  // G14d4 rode the swatch inset shadow and qr frame edge
  // onto exact color-mix (black 35% / white 85%); only the
  // overheads banner shadow stays rgba — its amber has no
  // frozen exact token (the qc amber flips in dark).
  // G14d9 re-pin: that frozen token was named (G14d7) and
  // is now ridden, so no rgba remains in the sheet.
  assert.equal(count(/rgba\(/g), 0);
  assert.equal(count(/hsla?\(/g), 0);
});

test('G14c4-3: clip census final', () => {
  assert.equal(count(/overflow-wrap: anywhere/g), 818);
  assert.equal(count(/overflow-wrap: break-word/g), 376);
  assert.equal(count(/word-break: break-all/g), 0);
  assert.equal(count(/text-overflow: ellipsis/g), 5);
  assert.equal(count(/white-space: nowrap/g), 56); // Slot5 item23 re-pin: .report-tag wraps now (2026-12-18).
});

test('G14c4-4: all seventeen !important accounted for by category', () => {
  assert.equal(count(/!important/g), 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close min-height (2026-12-18).
  // Readonly-field trio beats the earlier sheet's flag.
  assert.equal(count(/background: var\(--surface-soft\) !important;/g), 1);
  assert.equal(count(/color: var\(--muted\) !important;/g), 1);
  assert.equal(count(/border-color: var\(--line\) !important;/g), 1);
  // Eight min-height defeaters against the global button
  // floor: field-mode 34, overheads 0, qc-shop 40,
  // additional-pending 24, delete 34, help-info 40,
  // header help-info 28, pending-header 34.
  assert.equal(count(/min-height: \d+(?:px)? !important;/g), 9); // +1 Batch B close 44 beats the 34 floor defeater.
  // Field-mode focus outline suppression.
  assert.equal(count(/outline: none !important;/g), 1);
  // Three analytics defeaters against inline styles.
  assert.equal(count(/display: grid !important;/g), 1);
  assert.equal(count(/width: 100% !important;/g), 1);
  assert.equal(count(/width: auto !important;/g), 1);
  // Collapsed ops accordion body.
  assert.equal(count(/display: none !important;/g), 1);
});

test('G14c4-5: sheet census final — breakpoints, radius, z, fonts', () => {
  assert.equal(count(/@media/g), 88) // slot2-css-0053 KPI grid phone +1 // slot2-css-1558 ghost grid mobile +1 // +1 slot2-css-1236 reminder-stages mobile card (2026-12-20); // +3 slot2-css-next title/pills/tag media (2026-12-20); // +1 Installation Batch B phone grid block (2026-12-18). // Slot5 re-pin item30 campaign-queue <=640px block (2026-12-18); prior item29 upstream-card <=640px block (2026-12-18); prior: expenses <=480px toolbar (2026-12-17) + item23 sort-select <=620px block (2026-12-18) + item26 partner-card <=640px block (2026-12-18).
  const bp = (v) => count(new RegExp(
    '@media[^{]*\\((?:min|max)-width:\\s*' + v + '\\)', 'g'));
  assert.equal(bp('480px'), 35); // +1 slot2-css-next pills wrap (2026-12-20) // +1 Batch B summary/list grid.
  assert.equal(bp('620px'), 7); // Slot5 item23 re-pin: sort-select block (2026-12-18).
  assert.equal(bp('700px'), 19);
  // Radius: fully token-ridden, no literal px left
  // (G14c9 rode the eight 6/9/16px sites on --radius-6/9/16;
  // G14d3 rode the last four on --radius-2/7/11, closing it).
  assert.equal(count(/border-radius\s*:[^;]*var\(--radius/g), 186) // slot2-css-0053 small-action radius +1 // slot2-css-1346 billing select+badge radius +2 // +1 upstream delete radius (2026-12-18); // Slot5 re-pin item30 editor+placeholder radius-sm (2026-12-18); prior item29 overheads input radius (2026-12-18); prior: due-list chip pill radius (2026-12-17) + item26 payroll Remove / partner text-button radius (2026-12-18).
  assert.equal(count(/border-radius\s*:[^;]*\dpx/g), 0);
  // One stacking step between nav and modal.
  // G14d9 re-pin: it rides --z-1055 (named G14d7).
  assert.deepEqual(
    [...css.matchAll(/z-index\s*:\s*([^;]+);/g)].map((m) => m[1].trim()),
    ['var(--z-1055)']);
  // Fonts: token stacks plus the mono stack and inherit.
  // G14d9 re-pin: mono rides --font-mono (named G14d7).
  assert.equal(count(/font-family\s*:\s*var\(--font-sans\);/g), 7);
  assert.equal(count(/font-family\s*:\s*var\(--font-urdu\);/g), 1);
  assert.equal(count(/font-family\s*:\s*var\(--font-mono\);/g), 4); // Slot5 re-pin item30 placeholder strip mono (2026-12-18).
  assert.equal(count(/font-family\s*:\s*ui-monospace/g), 0);
  assert.equal(count(/font-family\s*:\s*inherit;/g), 5) // slot2-css-2130 area select inherit +1; // Slot5 re-pin: due-list chips inherit app font (2026-12-17).
});
