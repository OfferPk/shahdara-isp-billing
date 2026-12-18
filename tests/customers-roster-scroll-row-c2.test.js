/**
 * customers-roster-scroll-row-c2.test.js — Customers C2: at phone
 * widths (620px and under) the four revenue roster pills scroll as
 * one horizontal row of two-line pills instead of stacking four
 * full-width rows, so the first customer card reaches the fold.
 * The label and the PKR total never truncate; the next pill peeks
 * as the scroll cue, with the same mask pattern as the count row.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');

function phoneBlock() {
  const anchor = css.indexOf('row is now a single horizontal scrollable row');
  assert.ok(anchor >= 0, 'roster phone block comment exists');
  const start = css.indexOf('@media (max-width: 620px)', anchor);
  assert.ok(start >= 0, '620px media block exists');
  const rest = css.slice(start);
  const end = rest.indexOf('\n}\n');
  assert.ok(end > 0, '620px media block closes');
  return rest.slice(0, end);
}

test('revenue grid scrolls as one row at phone widths', () => {
  const block = phoneBlock();
  assert.match(block, /\.roster-pill-grid \{[^}]*flex-direction: row;/);
  assert.match(block, /\.roster-pill-grid \{[^}]*overflow-x: auto;/);
  assert.match(block, /\.roster-pill-grid \{[^}]*scroll-snap-type: x proximity;/);
  assert.match(block, /\.roster-pill-grid \{[^}]*scroll-padding-inline: var\(--space-1\);/);
  assert.match(block, /\.roster-pill-grid \{[^}]*scrollbar-width: none;/);
  assert.match(block, /\.roster-pill-grid \{[^}]*overscroll-behavior-x: contain;/);
  assert.match(block, /\.roster-pill-grid::\-webkit-scrollbar \{ display: none; \}/);
});

test('scroll cue mask mirrors in RTL', () => {
  const block = phoneBlock();
  assert.match(block, /\.roster-pill-grid \{[^}]*mask-image: linear-gradient\(to right, black 96%, transparent\);/);
  assert.match(block, /\[dir="rtl"\] \.roster-pill-grid \{[^}]*mask-image: linear-gradient\(to left, black 96%, transparent\);/);
});

test('pill is two lines: marker label count, then total', () => {
  const block = phoneBlock();
  assert.match(block, /\.roster-pill-grid \.roster-pill \{[^}]*flex: 0 0 auto;/);
  assert.match(block, /\.roster-pill-grid \.roster-pill \{[^}]*scroll-snap-align: start;/);
  assert.match(block, /grid-template-columns: 20px auto auto;/);
  assert.match(block, /grid-template-areas: "marker label count" "marker total total";/);
  assert.match(block, /\.roster-pill-grid \.roster-pill > :first-child \{ grid-area: marker; \}/);
  assert.match(block, /\.roster-pill-grid \.roster-pill-count \{ grid-area: count; \}/);
  assert.match(block, /\.roster-pill-grid \.roster-pill-total \{ grid-area: total; \}/);
});

test('label never truncates at phone widths', () => {
  const block = phoneBlock();
  assert.match(block, /\.roster-pill-grid \.roster-pill-label \{[^}]*grid-area: label;/);
  assert.match(block, /\.roster-pill-grid \.roster-pill-label \{[^}]*overflow: visible;/);
  assert.match(block, /\.roster-pill-grid \.roster-pill-label \{[^}]*text-overflow: clip;/);
  assert.match(block, /\.roster-pill-grid \.roster-pill-label \{[^}]*margin-inline-start: 0;/);
});

test('desktop shape is untouched', () => {
  assert.match(css, /\.roster-pill-grid \{\n  display: flex;\n  flex-direction: column;/);
  assert.match(css, /grid-template-columns: 20px 1fr 38px 104px;/);
  assert.match(css, /\.roster-pill-grid \.roster-pill-label \{\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;/);
});
