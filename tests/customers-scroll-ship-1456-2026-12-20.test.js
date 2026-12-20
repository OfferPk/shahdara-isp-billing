// Customers phone scroll ship (Chief bug 2026-12-20 14:04 PKT):
// the Customers screen looked stuck on phones because #customerList
// was a non-scrollable scroll box (height = scrollHeight) with
// overflow:auto + overscroll-behavior:contain, so wheel/touch
// gestures starting on the list never chained to the page, which
// is the real scroll container at phone widths (pane height:auto).
// Probe (40 pattern-fake, 360px, Urdu/English x dark/light):
// orig wheel/touch over list delta 0, heading wheel 800;
// fixed wheel 800, touch 565+. Same trap class pinned for the
// archived panel, new-customers list and roster table, plus the
// related tap/clip fixes measured in the same probe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sr = read('screen-router.css');
const styles = read('styles.css');
const mobileAt = sr.indexOf('Customers phone scroll (Chief, 2026-12-20)');
const block = sr.slice(mobileAt, sr.indexOf('.sr-screen-title', mobileAt));

test('mobile twin: list, archived panel and new-customers list chain to the page', () => {
  assert.ok(mobileAt > -1, 'scroll ship block exists');
  assert.ok(block.includes('#customerList,'));
  assert.ok(block.includes('#archivedCustomersPanel,'));
  assert.ok(block.includes('#customerPane .new-customers-list { overflow: visible; overscroll-behavior: auto; max-height: none; }'));
});

test('mobile block sits inside the phone media query, before the screen title rule', () => {
  const mediaAt = sr.lastIndexOf('@media (max-width: 620px)', mobileAt);
  assert.ok(mediaAt > -1 && mediaAt < mobileAt, 'inside max-width 620 block');
});

test('desktop twin rule is untouched (pane scrolls, list natural height)', () => {
  assert.ok(sr.includes('body.sr-screen-mode[data-screen="customers"] #customerPane { overflow-y: auto; overscroll-behavior: contain; }'));
  assert.ok(sr.includes('body.sr-screen-mode[data-screen="customers"] #customerPane > #customerList { flex: 0 0 auto; overflow: visible; }'));
});

test('base trap rules in styles.css are the ones being overridden, not edited', () => {
  assert.ok(styles.includes('.customer-list{list-style:none;margin:0;padding:0 10px 12px;overflow:auto;flex:1}'));
});

test('roster table keeps horizontal contain but chains vertically', () => {
  assert.ok(block.includes('#customerPane .customer-table-scroll { overscroll-behavior: contain auto; }'));
});

test('clear-dues card action reaches the 44px tap floor', () => {
  assert.ok(block.includes('#customerPane .customer-card-clear-dues { min-height: var(--btn-min-h); }'));
});

test('roster sort headers reach the 44px tap floor', () => {
  assert.ok(block.includes('.customer-roster-table thead th { padding-block: var(--space-3); }'));
});

test('show-more buttons stop bleeding to the screen edges', () => {
  assert.ok(block.includes('#customerPane .receipt-finder-show-more { display: flex; width: auto; margin-inline: var(--space-3); }'));
});

test('search-help card anchors to the pane instead of clipping off either edge', () => {
  assert.ok(block.includes('#customerPane .search-help { position: static; }'));
  assert.ok(block.includes('#customerPane .search-help-body { inset-inline: var(--space-3); top: auto; margin-top: var(--space-5); }'));
});

test('scroll ship block adds no hex, no important flag, no weight change', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block.replace(/#customer\w+/g, '')), 'no hex colour');
  assert.ok(!block.includes('!important'));
  assert.ok(!/font-weight/.test(block), 'weight-800 locked, untouched');
  assert.ok(!block.includes('overflow-wrap'), 'anywhere census untouched');
});

test('screen-router sheet stays inside the shared screens layer', () => {
  const lines = sr.split('\n');
  assert.equal(lines[0], '@layer screens {');
  assert.equal((sr.match(/@layer screens \{/g) || []).length, 1);
});
