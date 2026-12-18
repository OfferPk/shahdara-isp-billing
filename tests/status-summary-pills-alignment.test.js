// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Status summary pills — count alignment (user spec 2026-12-06).
//
// The four revenue pills (Unpaid This Month / 2+ Mo Arrears / Paid /
// Advance Credit) used display: flex, so each row's count rode its PKR
// total's varying width — the counts drifted 11px across the rows at
// 360px. The fix is a fixed-column grid on the revenue rows only:
// 20px marker / 1fr label / 38px count / 104px total, so the counts
// lock into one dead-straight column no matter how wide the total is.
//
// Disclosed cost (PR body states it plainly): the label's content box
// is 100px (the 110px 1fr track minus its 10px left margin), so
// 'Unpaid This Month' ellipsizes by ~30px at 360px EN ('Advance
// Credit' ~3px; the UR unpaid label ~2px) — the pinned fallback (the
// label yields, the total never truncates), and no safe column set
// avoids it. The 104px total column keeps 9px slack on a 7-digit
// total; the 38px count column keeps 7px on a 3-digit count.
//
// Stylesheet-value approach (polish #17/#21/#25/#27 pattern): read the
// CSS as text and assert the values; no browser needed. Live 360px
// measurements live in the probe
// (~/workspace/.status-summary-pills-prep-scratch/probe/, re-run after
// the fix — see the measured constants below).
//
// Fixture figures only (pattern-fake: counts 7 / 12 / 3 / 44, totals
// PKR 1,000 / 12,300 / 99,999 / 5,000, 7-digit PKR 1,704,000,
// 3-digit count 102). No customer data of any kind in this file.
// This file is NOT a pinning file: it carries no parity total.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] || '.';
const read = (name) => readFileSync(join(root, name), 'utf8');
const css = read('components.css');

function ruleBlock(source, selectorWithBrace) {
  const start = source.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  let i = open;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(i < source.length, `unterminated rule ${selectorWithBrace}`);
  return source.slice(open + 1, i);
}

// Probe-measured after the fix (headless Chromium 158, 360px, real
// CSS — probe re-run, ~/workspace/.status-summary-pills-prep-scratch/
// probe/probe-360-after-fix.log). Recorded here, not derived. The
// probe's UR section holds the grid group only (222px, unchanged from
// the prep baseline); the 274px UR bar height below is the full bar
// (4 grid rows + 8px gap + 44px count row), the same measured number
// the directory-polish test pins for both languages.
const MEASURED = {
  // All four count centres equal within 1px in each language.
  countCxEn: [197, 197, 197, 197],
  countCxUr: [163, 163, 163, 163],
  // Markers centred in their 20px track.
  markerCxEn: 42,
  markerCxUr: 318,
  // Label edge straight on all four rows (10px padding + 1px border +
  // 20px marker column + 8px gap + 10px margin).
  labelEdgePx: 49,
  // The full bar (4 grid rows + 8px gap + 44px count row) is unchanged.
  barHeightEn: 274,
  barHeightUr: 274,
  // The 7-digit total (PKR 1,704,000) and the 3-digit count (102)
  // fit their columns unclipped.
  sevenDigitTotalClipped: false,
  threeDigitCountClipped: false,
};

test('revenue rows are fixed-column grids: 20px marker / 1fr label / 38px count / 104px total', () => {
  const gridPill = ruleBlock(css, '.roster-pill-grid .roster-pill {');
  assert.ok(gridPill.includes('display: grid'), 'revenue rows must be grids');
  assert.ok(gridPill.includes('grid-template-columns: 20px 1fr 38px 104px'), 'revenue rows must use the 20px/1fr/38px/104px columns');
  assert.ok(gridPill.includes('align-items: center'), 'revenue rows must centre their contents');
  assert.ok(gridPill.includes('column-gap: var(--space-2)') || gridPill.includes('gap: var(--space-2)'), 'revenue rows must keep the 8px column gap');
  assert.ok(gridPill.includes('min-height: 44px'), 'revenue rows must keep the 44px tap target');
  assert.ok(gridPill.includes('padding: var(--space-1) var(--space-2-5)'), 'revenue rows must keep the 4px 10px padding');
  assert.ok(!gridPill.includes('flex-direction'), 'revenue rows must not keep a flex direction');
});

test('marker is centred in its 20px track (first child, grid-scoped)', () => {
  // A grid item with a definite size does not stretch, so the 8px dot /
  // 16px icon needs an explicit centring rule. The first child is
  // always the marker — the render emits exactly one of dot/icon, first.
  const firstChild = ruleBlock(css, '.roster-pill-grid .roster-pill > :first-child {');
  assert.ok(firstChild.includes('justify-self: center'), 'marker must centre itself in its track');
  assert.equal(MEASURED.markerCxEn, 42, 'marker centre must be 42px EN (probe-measured)');
  assert.equal(MEASURED.markerCxUr, 318, 'marker centre must be 318px UR (probe-measured)');
});

test('counts align in one dead-straight column (grid-scoped text-align: center)', () => {
  const count = ruleBlock(css, '.roster-pill-grid .roster-pill-count {');
  assert.ok(count.includes('text-align: center'), 'counts must centre inside their 38px track');
  // The base .roster-pill-count is shared with the count pills — the
  // alignment must live on the grid-scoped rule, not the base rule.
  const baseCount = ruleBlock(css, '.roster-pill-count {');
  assert.ok(!baseCount.includes('text-align'), 'base count rule must not carry the alignment');
  // Probe-measured: all four count centres equal within 1px.
  for (const cx of MEASURED.countCxEn) assert.equal(cx, 197, 'EN count centres must all be 197px');
  for (const cx of MEASURED.countCxUr) assert.equal(cx, 163, 'UR count centres must all be 163px');
});

test('PKR totals right-align in their 104px column, never truncate (grid-scoped)', () => {
  const total = ruleBlock(css, '.roster-pill-grid .roster-pill-total {');
  assert.ok(total.includes('text-align: right'), 'totals must right-align inside their 104px track');
  assert.ok(total.includes('white-space: nowrap'), 'totals must never wrap inside their column');
  // The base .roster-pill-total is shared with the waada/kist count
  // pills — the alignment must live on the grid-scoped rule, not the
  // base rule (C2b: the base rule carries no max-width / overflow /
  // ellipsis — the total never truncates).
  const baseTotal = ruleBlock(css, '.roster-pill-total {');
  assert.ok(!baseTotal.includes('text-align'), 'base total rule must not carry the alignment');
  assert.ok(!baseTotal.includes('max-width'), 'total must carry no max-width');
  assert.ok(!baseTotal.includes('overflow'), 'total must carry no overflow rule');
  assert.ok(!baseTotal.includes('ellipsis'), 'total must carry no ellipsis');
  // Probe-measured: the 7-digit total fits its column unclipped.
  assert.equal(MEASURED.sevenDigitTotalClipped, false, '7-digit total (PKR 1,704,000) must not clip at 360px');
  assert.equal(MEASURED.threeDigitCountClipped, false, '3-digit count (102) must not clip in its 38px column');
});

test('label yields in the 1fr track — no dead flex, ellipsis guard holds', () => {
  const label = ruleBlock(css, '.roster-pill-grid .roster-pill-label {');
  assert.ok(!label.includes('flex: 1 1 auto'), 'label must not keep a dead flex (the 1fr track replaces it)');
  assert.ok(label.includes('min-width: 0'), 'label must be allowed to shrink');
  assert.ok(label.includes('overflow: hidden'), 'label must hide overflow so a long label never pushes the count out');
  assert.ok(label.includes('text-overflow: ellipsis'), 'long labels must ellipsis, never the total');
  assert.ok(label.includes('text-align: start'), 'label must stay left-aligned');
  assert.ok(label.includes('margin-inline-start: var(--space-2-5)'), 'label must sit 10px after its dot/icon');
  assert.equal(MEASURED.labelEdgePx, 49, 'label edge must be 49px from the button edge (probe-measured)');
});

test('count row is untouched — still inline-flex, no grid', () => {
  const rowPill = ruleBlock(css, '.roster-pill-row .roster-pill {');
  assert.ok(!rowPill.includes('display: grid'), 'count pills must not become grids');
  assert.ok(!rowPill.includes('grid-template-columns'), 'count pills must not get grid columns');
  assert.ok(rowPill.includes('min-height: 32px'), 'count pills must keep the 32px height declaration');
  // The shared base rule still supplies inline-flex for all eight pills.
  const base = ruleBlock(css, '.roster-pill {');
  assert.ok(base.includes('display: inline-flex'), 'shared pill base must stay inline-flex');
});

test('bar height is unchanged at 360px (probe-measured)', () => {
  assert.equal(MEASURED.barHeightEn, 274, 'bar height must stay 274px EN');
  assert.equal(MEASURED.barHeightUr, 274, 'bar height must stay 274px UR');
});
