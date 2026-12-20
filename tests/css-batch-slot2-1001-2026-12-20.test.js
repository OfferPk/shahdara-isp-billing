import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const dash = read('dashboard.css'), comp = read('components.css'), css = read('styles.css'), idx = read('index.html');
const line = (id) => idx.split('\n').find((l) => l.includes(`id="${id}"`)) || '';
test('diagnostics controls-bar select stays inside modal', () => {
  assert.match(dash, /\.otdr-control-item \{[^}]*min-width: 0;[^}]*max-width: 100%;/);
  assert.match(dash, /\.otdr-select \{[^}]*min-width: 0;[^}]*max-width: 100%;[^}]*flex: 1 1 auto;/);
});
test('shop cash WhatsApp pill hit area reaches 44px+', () => {
  assert.ok(comp.includes('.shop-aging-remind-pill { position: relative; }'));
  assert.ok(comp.includes(".shop-aging-remind-pill::after { content: ''; position: absolute; inset: calc(var(--space-2-5) * -1) 0; }"));
});
test('worklist amount not hidden under Notice button on phones', () => {
  assert.match(dash, /#workListModal \.worklist-item-actions \{\s*flex-wrap: wrap;/);
  assert.ok(dash.includes('#workListModal .worklist-item { contain-intrinsic-size: auto calc(var(--space-8) * 4 + var(--space-4)); }'));
});
test('late fee policy grid fits 360px modal', () => {
  assert.ok(css.includes('.late-fee-reason-label { grid-column: span 2; }'));
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.late-fee-policy-grid \{ grid-template-columns: 1fr; \}\s*\.late-fee-reason-label \{ grid-column: auto; \}/);
  assert.ok(idx.includes('<label class="late-fee-reason-label">'));
});
test('daily closing handover banner readable in dark, controls 16px', () => {
  assert.ok(idx.includes('id="handoverStatusBanner" hidden style="background: var(--color-slate-100); color: var(--color-slate-900); border-left: 4px solid var(--green);'));
  for (const id of ['handoverCollectorSelect','handoverCountedCashInput','handoverToInput','handoverNotesInput','handoverCorrectionReasonInput','dailyClosingReceiptsSearch'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('audit-history QA controls 16px floor', () => {
  for (const id of ['bfaHistorySearch','bfaHistoryVerdictFilter','slsHistorySearch','slsHistoryVerdictFilter','talksetHistorySearch','talksetHistoryVerdictFilter'])
    assert.ok(line(id).includes('font-size:16px'), id);
});
test('quick collect advance/split toggle labels 44px', () => {
  assert.ok(idx.includes('for="quickCollectAdvanceCheckbox" style="display:flex;align-items:center;gap:8px;cursor:pointer;min-height:44px;"'));
  assert.ok(idx.includes('for="quickCollectSplitToggle" style="display:flex;align-items:center;gap:8px;cursor:pointer;min-height:44px;"'));
});
