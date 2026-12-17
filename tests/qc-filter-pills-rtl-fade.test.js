// QC filter pills RTL scroll-fade (2026-12-17): the base
// .qc-filter-pills mask fades the right edge (LTR overflow side).
// In Urdu/RTL mode the row overflows to the left, so without an
// override the first pill was cut/faded on the right and the
// hidden-pills side had no scroll hint. Mirror of the expense-tabs
// fix (#2603): the override mirrors the gradient to the left edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const styles = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('base qc-filter-pills fade stays on the right edge for LTR', () => {
  assert.match(
    styles,
    /\.qc-filter-pills \{[^}]*mask-image: linear-gradient\(to right, #000 96%, transparent\);\s*-webkit-mask-image: linear-gradient\(to right, #000 96%, transparent\);/
  );
});

test('RTL override mirrors the fade to the left edge', () => {
  assert.match(
    styles,
    /\[dir="rtl"\] \.qc-filter-pills \{\s*mask-image: linear-gradient\(to left, black 96%, transparent\);\s*-webkit-mask-image: linear-gradient\(to left, black 96%, transparent\);\s*\}/
  );
});

test('RTL override comes after the base rule so it wins', () => {
  const base = styles.indexOf('.qc-filter-pills {');
  const rtl = styles.indexOf('[dir="rtl"] .qc-filter-pills {');
  assert.ok(base !== -1 && rtl !== -1 && rtl > base);
});

test('RTL override adds no hex literal (styles hex census unmoved)', () => {
  const block = styles.slice(styles.indexOf('[dir="rtl"] .qc-filter-pills {'));
  const rule = block.slice(0, block.indexOf('}') + 1);
  assert.doesNotMatch(rule, /#[0-9a-fA-F]{3,8}\b/);
});
