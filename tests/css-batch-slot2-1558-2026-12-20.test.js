import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const comp = read('components.css'), idx = read('index.html');
const lines = idx.split('\n');
const line = (id) => lines.find((l) => l.includes(`id="${id}"`)) || '';
test('recent pill visual 30px defeats 44px floor, tap area via ::after', () => {
  assert.ok(comp.includes('button:not([hidden]).recent-payment-pill{min-height:calc(var(--space-6) + var(--space-1-5))!important}'));
});
test('collections-by-method value 20px ink over provider-cost leak', () => {
  assert.ok(comp.includes('#dmsMethodRows .ds-stat-box__value{text-align:start;font-size:var(--text-lg);color:var(--ink)}'));
});
test('due list actions summary chevron rotates when open', () => {
  assert.ok(comp.includes('.defaulters-actions-summary{position:relative}'));
  assert.match(comp, /\.defaulters-actions-summary::after\{content:"[^"]+";position:absolute;inset-inline-end:var\(--space-3\)/);
  assert.ok(comp.includes('.defaulters-actions-details[open] .defaulters-actions-summary::after{transform:rotate(180deg)}'));
});
test('daily register summary highlights ride flipping tokens', () => {
  assert.ok(comp.includes('.register-summary-val.highlight-green{color:var(--ds-success)}'));
  assert.ok(comp.includes('.register-summary-val.highlight-blue{color:var(--color-info-strong)}'));
  assert.ok(comp.includes('.register-summary-val.highlight-red{color:var(--ds-danger-strong)}'));
});
test('ghost QA form controls 16px floor (11)', () => {
  for (const id of ['ghostPresetSelect','ghostSpanInput','ghostWavelengthSelect','ghostPrimaryDistInput','ghostPrimaryReflInput','ghostCandidateDistInput','ghostCandidateReflInput','ghostCandidateLossInput','ghostTechnicianInput','ghostLocationInput','ghostNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('ghost form grid one column on phone', () => {
  assert.ok(idx.includes('class="ghost-form-grid"'));
  assert.ok(comp.includes('.ghost-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4);margin-bottom:var(--space-5)}'));
  assert.ok(comp.includes('@media (max-width:640px){.ghost-form-grid{grid-template-columns:1fr}}'));
});
test('tag new customers checkbox 22px scoped rescue', () => {
  assert.ok(comp.includes('#nctTagModal .nct-select{width:22px;height:22px;min-height:22px;padding:0;border:0;background:transparent;accent-color:var(--green);flex:0 0 auto}'));
});
test('jetting QA form controls 16px floor (13)', () => {
  for (const id of ['jettingPresetSelect','jettingCustInput','jettingRouteInput','jettingTechInput','jettingCableSelect','jettingDuctSelect','jettingEquipSelect','jettingLengthInput','jettingPressInput','jettingPushInput','jettingSpeedInput','jettingBendsInput','jettingSearchInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('slitting QA form controls 16px floor (10)', () => {
  for (const id of ['slittingPresetSelect','slittingCustInput','slittingRouteInput','slittingTechInput','slittingToolSelect','slittingTubeSelect','slittingDepthInput','slittingWindowInput','slittingRadiusInput','slittingSearchInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
