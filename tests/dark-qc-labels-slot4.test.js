// Slot4 QC dark labels (css bug log 2026-12-18 03:58/20:12/21:32):
// three Quick Collect dark-mode leaks fixed in dark-contrast.css only
// (loaded last, @layer screens) so the styles lane stays free.
// Token-only, no new hex, no weight-800, no !important (census 30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
const block = css.slice(css.indexOf('Slot4 QC dark labels'));
assert.ok(block.length > 0, 'slot4 QC dark block present');

test('customer number and override summary take the flipping info token', () => {
  assert.match(block, /\[data-theme="dark"\] :is\(\.qc-tag-num, \.qc-override-summary\) \{ color: var\(--color-info-strong\); \}/);
});

test('step and Cash/Other method badges flip their slate background', () => {
  assert.match(block, /\[data-theme="dark"\] :is\(\.qc-step-badge, \.qc-method-badge--cash, \.qc-method-badge--other\) \{ background: var\(--color-slate-100\); \}/);
});

test('selected filter pill re-asserts its fill with dark text', () => {
  assert.match(block, /\[data-theme="dark"\] #quickCollectModal \.quick-collect-filter-chip\.is-active \{ background: var\(--ds-brand\); border-color: var\(--ds-brand\); color: var\(--dk-bg\); \}/);
});

test('slot4 QC dark block carries no hex, no weight-800, no important flag', () => {
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'no hex');
  assert.ok(!/font-weight:\s*800/.test(block), 'no weight-800');
  assert.ok(!/!important/.test(block), 'no important flag');
});
