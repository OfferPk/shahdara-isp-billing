import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const comp = read('components.css'), idx = read('index.html');
const lines = idx.split('\n');
const line = (id) => lines.find((l) => l.includes(`id="${id}"`)) || '';
test('wada filter tabs scroll fade + RTL mirror', () => {
  assert.ok(comp.includes('.wada-filter-tabs{scrollbar-width:none;mask-image:linear-gradient(to right, black 96%, transparent)'));
  assert.ok(comp.includes('[dir="rtl"] .wada-filter-tabs{mask-image:linear-gradient(to left, black 96%, transparent)'));
  assert.ok(comp.includes('.wada-filter-tabs::-webkit-scrollbar{display:none}'));
});
test('seven summary cards styled summary lines', () => {
  for (const c of ['owner-khata-summary','install-tracker-summary','pending-works-summary','pole-landmark-summary','hardware-recovery-summary','outage-impact-summary','inventory-book-summary'])
    assert.ok(comp.includes('.'+c), c);
  assert.match(comp, /inventory-book-summary\) p\{display:flex;flex-wrap:wrap;[^}]*margin:0;font-size:13px;color:var\(--muted\)/);
});
test('partner share-detail headings styled', () => {
  assert.ok(comp.includes('#partnerShareDetail h4{margin:var(--space-4) 0 var(--space-2);font-size:var(--text-sm);color:var(--ink)}'));
});
test('photo hisaab icon aligned, wada chevron RTL flip', () => {
  assert.ok(comp.includes('#expenseScanBillBtn{display:inline-flex;align-items:center;gap:var(--space-1-5)}'));
  assert.ok(comp.includes('.lang-ur .wada-home-chevron{transform:scaleX(-1)}'));
});
test('more-menu search input full width, empty status hidden', () => {
  assert.ok(comp.includes('.more-menu-search-input{width:100%'));
  assert.ok(comp.includes('.more-menu-search-status:empty{display:none}'));
});
test('record expense tile home-primary parity', () => {
  assert.ok(idx.includes('id="quickActionRecordExpense" class="home-primary-btn quick-action-tile primary-action-expense"'));
  assert.ok(idx.includes('home-primary-title quick-action-label">Record Expense'));
});
test('ribbonSplice QA controls 16px floor (10)', () => {
  for (const id of ['ribbonSplicePresetSelect','ribbonSpliceRouteInput','ribbonSpliceSplicerSelect','ribbonSpliceFiberCountSelect','ribbonSpliceWavelengthSelect','ribbonSplicePitchVarInput','ribbonSpliceCleaveDiffInput','ribbonSpliceArcBalanceInput','ribbonSpliceTechInput','ribbonSpliceNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('fastConnector QA controls 16px floor (11)', () => {
  for (const id of ['fastConnectorPresetSelect','fastConnectorCustInput','fastConnectorRouteInput','fastConnectorModelSelect','fastConnectorPolishSelect','fastConnectorGelSelect','fastConnectorGapInput','fastConnectorAngInput','fastConnectorTensileInput','fastConnectorSlipInput','fastConnectorTechInput','fastConnectorNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('splice/sleeve/dnssec/search QA controls 16px floor', () => {
  for (const id of ['dnssecModeSelect','spliceInboundCoreInput','spliceOutboundCoreInput','spliceNotesInput','splicePresetSelect','sleevePresetSelect','adssSearchInput','armoredSearchInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
