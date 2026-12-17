// Dashboard physical text-align cluster RTL: label/row rules kept
// text-align:left after styles.css/nav.css converted to logical
// properties (Sharafat 95), so in Urdu mode quick-action tiles,
// modal table headers, share/primary buttons and the recent-payment,
// upsell, hardware-audit, revenue-leak, winback and advance-holder
// rows pinned their text to the far (left) edge instead of the inline
// start beside their icon/name. The recent-payment actions menu was
// physical right (the start edge in RTL) and the collector rank tag
// gap was margin-right, so in RTL the gap sat on the outer edge and
// the tag touched the collector name. All thirteen declarations now
// ride logical properties; LTR rendering is identical.
//
// Deliberate physical sites stay: the .text-right/.text-left utility
// family (G45e: class name is the physical contract, kept as-is) and
// the .sim-number-input numeric right alignment (Sharafat 95 C2 /
// G13w8 amount-columns-stay-right precedent). Token-only, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const startAligned = [
  '.quick-action-tile',
  '.dashboard-modal-table th',
  '.home-share-menu-item',
  '.home-primary-btn',
  '.recent-payment-open',
  '.upsell-row',
  '.hwaudit-row',
  '.revleak-row',
  '.winback-row',
  '.advance-holder-row',
  '.table-link-btn',
];

test('dashboard label and row rules align to the inline start', () => {
  for (const sel of startAligned) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(css, new RegExp(`^${esc} \\{[^}]*text-align: start;`, 'm'), sel);
  }
});

test('recent-payment actions menu and collector rank gap mirror in RTL', () => {
  assert.match(css, /^\.recent-payment-actions-menu \{[^}]*text-align: end;/m);
  assert.match(css, /^\.collector-rank-tag \{[^}]*margin-inline-end: var\(--space-1-5\);/m);
  assert.doesNotMatch(css, /margin-right:/);
});

test('only the deliberate physical alignment sites remain', () => {
  assert.equal((css.match(/text-align: left/g) || []).length, 1, 'table text-left utility only');
  assert.equal((css.match(/text-align: right/g) || []).length, 3, 'text-right utility x2 + sim numeric input');
  assert.match(css, /\.text-right \{ text-align: right; \}/);
  assert.match(css, /table td\.text-left,\s*table th\.text-left \{ text-align: left; overflow-wrap: anywhere; \}/);
  assert.match(css, /^\.sim-number-input \{[^}]*text-align: right;/m);
});
