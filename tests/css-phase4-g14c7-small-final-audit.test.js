// CSS Phase 4 G14c7 — small sheets final audit. The nine small
// sheets (bulk-collect, customer-import, field-view,
// new-customer-tag, payments-inbox, payments-list, profile-ui,
// screen-router, ui-feedback) at fresh main: every scale lane
// closed (hex, font, leading, radius, motion, z, border, clip,
// important); the remaining literals are deliberate layout
// values with no token scale behind them, pinned exact here so
// a new literal anywhere fails this fence first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SHEETS = ['bulk-collect.css', 'customer-import.css',
  'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
  'payments-list.css', 'profile-ui.css', 'screen-router.css',
  'ui-feedback.css'];
const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const perSheet = Object.fromEntries(SHEETS.map((s) => [s, read(s)]));
const css = SHEETS.map((s) => perSheet[s]).join('\n');
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const count = (text, re) => (text.match(re) || []).length;
const values = (prop) => decls.filter(([p]) => p === prop).map(([, v]) => v);

test('G14c7: fences hold — no hex, one rgba, flagged thirty-five', () => {
  assert.equal(count(css, /#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(css, /rgba?\(/g), 1);
  assert.equal(count(css, /!important/g), 36); // QC contrast title flag
  // G14e8 re-pin: customer-import mono ride adds one var read.
  // G14f2 re-pin: payments-inbox mono rides add two.
  // QC dark/date-chip overrides in bulk-collect add eight var reads.
  assert.equal(count(css, /var\(--/g), 1923 /* customers-scroll-ship screen-router vars +5 on 1918 */ /* named-bug batch ui-feedback vars +8 on 1910 */); // Customers E ui-feedback +3 and F7 install disclosure +10 var reads; QC contrast nine + customers compact rows and stack disclosures twenty-one
  // The single rgba is the bulk-collect focus-ring fallback,
  // exact-value, disclosed in that sheet; no other sheet has one.
  assert.ok(perSheet['bulk-collect.css']
    .includes('box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.14) !important;'));
  for (const s of SHEETS.filter((x) => x !== 'bulk-collect.css')) {
    assert.equal(count(perSheet[s], /rgba?\(/g), 0, s);
  }
});

test('G14c7: per-sheet important and clip census exact', () => {
  const expected = {
    'bulk-collect.css': [5, 102], 'customer-import.css': [0, 58],
    'field-view.css': [0, 11], 'new-customer-tag.css': [0, 41],
    'payments-inbox.css': [1, 58], 'payments-list.css': [2, 27],
    'profile-ui.css': [0, 34], 'screen-router.css': [16, 50],
    'ui-feedback.css': [12, 46],
  };
  for (const s of SHEETS) {
    assert.equal(count(perSheet[s], /!important/g), expected[s][0], s);
    assert.equal(count(perSheet[s], /overflow-wrap: anywhere/g), expected[s][1], s);
  }
  assert.equal(count(css, /overflow-wrap: anywhere/g), 427);
  assert.equal(count(css, /overflow-wrap: break-word/g), 130);
  assert.equal(count(css, /white-space: nowrap/g), 39); // customers stack summary label
  assert.equal(count(css, /text-overflow: ellipsis/g), 14); // customers stack summary label
});

test('G14c7: scale lanes fully token-ridden', () => {
  for (const [prop, total] of [['line-height', 17], ['transition', 9],
    ['z-index', 7]]) {
    const vs = values(prop);
    assert.equal(vs.length, total, prop);
    assert.ok(vs.every((v) => v.includes('var(')), prop);
  }
  const font = values('font-size');
  assert.equal(font.length, 213); // F7 summary/badge/actions // QC contrast title size
  assert.deepEqual(font.filter((v) => !v.includes('var(')), ['0']);
  const radius = values('border-radius');
  assert.equal(radius.length, 131); // slot-css-1657 first-run card/button radius +2
  assert.equal(radius.filter((v) => v.includes('var(')).length, 125);
  // The six literal radii are fifty-percent circles.
  assert.deepEqual([...new Set(radius.filter((v) => !v.includes('var(')))], ['50%']);
  const border = values('border');
  assert.equal(border.length, 116); // slot-css-1657 first-run button border:0 +1 // customers stack summary + installation slotc category contrast pair
  assert.equal(border.filter((v) => v.includes('var(')).length, 100); // installation slotc category contrast pair
  assert.deepEqual([...new Set(border.filter((v) => !v.includes('var(')))],
    ['0', '0 !important']);
});

test('G14c7: shadow and outline literals are the named exceptions', () => {
  const shadow = values('box-shadow');
  assert.equal(shadow.length, 26);
  assert.equal(shadow.filter((v) => v.includes('var(')).length, 20);
  // Five colour-mix elevation shadows plus the one rgba ring.
  assert.equal(shadow.filter((v) => !v.includes('var(') && v.includes('color-mix(')).length, 5);
  const outline = values('outline');
  assert.equal(outline.length, 24);
  assert.equal(outline.filter((v) => v.includes('var(')).length, 17);
  assert.deepEqual([...new Set(outline.filter((v) => !v.includes('var(')))].sort(),
    ['2px solid Highlight', 'none', 'none !important']);
});

test('G14c7: remaining px literals are layout, fully categorised', () => {
  const px = decls.filter(([, v]) => !v.includes('var(')
    && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 289); // slot2-0557 collect-setup checkbox min-height 22px // slot-css-1657 min-height 44px x4 + intrinsic 240px // F7 summary 52px + fields gap 7px // customers search-help min-width // slot6 RTL: ui-feedback toolbar 17px pair is now one padding-inline decl
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  assert.deepEqual(by, {
    'min-height': 90, width: 36, height: 28, padding: 16, 'padding-inline': 3, // slot6: bulk + nct search + ui-feedback toolbar padding are logical padding-inline
    'max-height': 15, 'grid-template-columns': 12,
    'contain-intrinsic-size': 12, 'outline-offset': 9,
    'min-width': 10, 'max-width': 9, gap: 8, inset: 1, 'box-shadow': 6,
    'letter-spacing': 6, flex: 4, outline: 4, margin: 3, // slot6: cust-compact 44px indents logical
    'padding-left': 1, transform: 3, 'margin-top': 3, 'padding-inline-start': 2, // slot6 inbox dup indent logical; padding-left/right 1 each = body safe-area env pair
    'padding-bottom': 2, 'padding-top': 2, 'padding-right': 1,
    'backdrop-filter': 1, 'scroll-padding-top': 1,
    'scroll-padding-bottom': 1,
  });
  // No literal rem anywhere; weights and tracking stay numeric.
  assert.equal(decls.filter(([, v]) => !v.includes('var(')
    && /\drem/.test(v)).length, 0);
  assert.deepEqual([...new Set(values('font-weight'))].sort(),
    ['400', '500', '600', '700', '800']);
});
