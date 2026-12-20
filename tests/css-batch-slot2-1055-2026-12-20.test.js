import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const dash = read('dashboard.css'), comp = read('components.css'), css = read('styles.css'), idx = read('index.html');
const line = (id) => idx.split('\n').find((l) => l.includes(`id="${id}"`)) || '';
test('wallet ledger filter select stays inside modal', () => {
  assert.ok(comp.includes('#walletLedgerModal .form-input { width: 100%; max-width: 100%; box-sizing: border-box; }'));
});
test('saad payroll help tooltip text readable in light', () => {
  assert.ok(css.includes('.saad-payroll-card .help-tip-content, .saad-payroll-card .help-tip-content span { color: var(--color-neutral-0); }'));
});
test('whatsapp action ink white in both themes', () => {
  assert.match(css, /\.action-btn-whatsapp \{[^}]*color: var\(--white\);/);
});
test('dashboard charts region fields cannot exceed card', () => {
  assert.ok(dash.includes('.dashboard-charts-region input, .dashboard-charts-region textarea, .dashboard-charts-region select { max-width: 100%; box-sizing: border-box; }'));
});
test('qa history search/filter controls 16px floor', () => {
  for (const id of ['spliceHistorySearch','spliceHistoryVerdictFilter','sleeveHistorySearch','sleeveHistoryVerdictFilter','cleaveHistorySearch','cleaveHistoryFilter','ghostHistorySearch','ghostHistoryFilter','fusionArcSearchInput','fusionArcStatusFilterSelect','stripForceSearchInput','stripForceStatusFilterSelect','ribbonSpliceSearchInput','ribbonSpliceStatusFilter','fastConnectorSearchInput','fastConnectorStatusFilter'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
