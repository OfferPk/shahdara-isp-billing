// Expenses tabs RTL scroll-fade (2026-12-17): the base .expense-tabs
// mask fades the right edge (LTR overflow side). In Urdu/RTL mode the
// row overflows to the left, so without an override the first active
// tab was cut/faded on the right and the hidden-tabs side had no
// scroll hint. The override mirrors the gradient to the left edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const styles = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('base expense-tabs fade stays on the right edge for LTR', () => {
  assert.match(
    styles,
    /\.expense-tabs\{[^}]*mask-image:linear-gradient\(to right,#000 96%,transparent\);-webkit-mask-image:linear-gradient\(to right,#000 96%,transparent\)\}/
  );
});

test('RTL override mirrors the fade to the left edge', () => {
  assert.match(
    styles,
    /\[dir="rtl"\] \.expense-tabs\{mask-image:linear-gradient\(to left,black 96%,transparent\);-webkit-mask-image:linear-gradient\(to left,black 96%,transparent\)\}/
  );
});

test('RTL override comes after the base rule so it wins', () => {
  const base = styles.indexOf('.expense-tabs{');
  const rtl = styles.indexOf('[dir="rtl"] .expense-tabs{');
  assert.ok(base !== -1 && rtl !== -1 && rtl > base);
});

test('RTL override adds no hex literal (styles hex census unmoved)', () => {
  const line = styles.split('\n').find((l) => l.startsWith('[dir="rtl"] .expense-tabs{'));
  assert.ok(line);
  assert.doesNotMatch(line, /#[0-9a-fA-F]{3,8}\b/);
});
