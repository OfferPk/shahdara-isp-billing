// Slot4 Dues List CSS batch (css bug log 2026-12-18 19:09/20:27,
// 2026-12-19 06:01/06:47/07:52/08:32/10:42 + fresh-main audit):
// 20 fixes in dark-contrast.css only, token-only, no new hex, no
// weight-800, no important flag. styles.css (Slot1) and
// components.css (Slot8) untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('Slot4 Dues dark surfaces'));
assert.ok(block.length > 0, 'slot4 dues dark block present');

test('selected recovery pill and mohalla primary take dark text on bright green (2.52:1 -> 6.41:1)', () => {
  assert.match(block, /#areaAnalyticsModule \.mohalla-card-collect--primary,\s*\.recovery-priority-pills button\[aria-pressed="true"\]\) \{ color: var\(--dk-bg\); \}/);
});

test('recovery and wada dark surfaces flip with surface/ink/line tokens', () => {
  for (const sel of ['.recovery-summary-stat', '.recovery-customer-card',
    '.recovery-search input', '.recovery-mohalla select',
    '.recovery-whatsapp-row select', '.recovery-phone-editor input',
    '.recovery-priority-pills button:not([aria-pressed="true"])',
    '.profile-wada-banner', '.wada-quick-form input',
    '.wada-banner-actions button', '.wada-history-remove',
    '.recovery-filter-row', '.wada-history li']) {
    assert.ok(block.includes(sel), sel + ' in dark surface group');
  }
  assert.match(block, /background: var\(--surface\); color: var\(--ink\); border-color: var\(--line\);/);
});

test('hide-contacted ON state uses flipping mint tokens', () => {
  assert.match(block, /#topDefaultersHideContactedBtn\.is-active \{\s*background: var\(--qc-mint-bg\); color: var\(--qc-mint-strong-text\);\s*border-color: var\(--qc-mint-border\);/);
});

test('waada date chips wrap at phone width instead of hiding off-screen', () => {
  assert.match(block, /@media \(max-width: 480px\) \{\s*\.waada-chip-row \{ flex-wrap: wrap; overflow-x: visible; \}/);
});

test('zone sheet waada checkbox is not stretched by the input floor', () => {
  assert.match(block, /\.zone-sheet-waada input\[type="checkbox"\] \{ min-height: 18px; flex: none; \}/);
});

test('dues aging phone link is styled with the flipping green token', () => {
  assert.match(block, /\.table-link \{\s*color: var\(--green\); font-weight: 600; text-decoration: underline;/);
});

test('recovery bill reminder button spans the full actions row', () => {
  assert.match(block, /\.recovery-customer-actions \.bill-reminder-btn \{ grid-column: 1 \/ -1; \}/);
});

test('slot4 dues block carries no hex, no weight-800, no important flag', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block.replace(/#topDefaultersHideContactedBtn/g, '')), 'no hex');
  assert.ok(!/font-weight:\s*800/.test(block), 'no weight-800');
  assert.ok(!/!important/.test(block), 'no important flag');
});
