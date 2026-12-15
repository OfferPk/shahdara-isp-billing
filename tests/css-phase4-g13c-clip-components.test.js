// CSS Phase 4 G13c — clip family, components tail (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// Selector-wise overflow-wrap audit (4b-6 + 4ad-3), following the G13a
// dashboard method: name, label, note and sentence lines move
// anywhere -> break-word so long names wrap between words instead of
// shredding mid-word; a single over-long word still breaks rather than
// clipping. Amount/value strongs, stat values, table cells, pre-wrap
// receipt text and code-like values (credential, GPS, box id) keep
// anywhere so amounts and codes never clip. No blanket conversion:
// every selector is listed below. Fence: no hard-coded hex outside
// comments (design-tokens-230).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const BREAK_WORD_SELECTORS = [
  ".shop-settlement-card h3",
  ".shop-settlement-receipt-list li small",
  ".shop-passbook-rows li small",
  ".shop-aging-badge",
  ".billing-cycle-warning",
  ".billing-cycle-success",
  ".month-end-wizard-step-body p",
  ".occupancy-risk-warning",
  ".complaint-upchain-warning",
  ".complaint-register-card .complaint-material-line span",
  ".root-cause-body",
  ".root-cause-fix",
  ".jc-core-name",
  ".splitter-port-customer",
  ".profile-polish-warning",
  ".splitter-sim-card p strong",
  ".area-signal-name",
  ".field-mode-sub",
  ".field-mode-zone-chip",
  ".field-mode-nearest-status",
  ".field-mode-hud-label",
  ".field-mode-customer-main",
  ".field-mode-customer-main small",
  ".field-mode-nearby-head h3",
  ".field-mode-package-current",
  ".field-mode-actions h3",
  ".field-mode-due-line",
  ".field-mode-action-btn",
  ".field-mode-loose-chip",
  ".field-mode-note",
  ".field-mode-receipt h3",
  ".field-mode-receipt p",
  ".post-repair-checkin-card p span",
  ".daisy-node-name",
  ".saad-visits-dates",
  ".pending-works-due-line",
  ".shop-scorecard-card h4",
  ".payment-reassign-summary",
  ".payment-reassign-error",
  ".void-payment-effects li",
  ".partner-settlement-row span:first-child",
  ".partner-capex-toggle",
  ".partner-settlement-card h4",
  ".profile-relocation-section h4",
  ".relocation-timeline-note, .relocation-timeline-empty, .relocation-intro, .relocation-no-bill-note",
  ".relocation-customer-name",
  ".relocation-timeline-body strong",
  ".relocation-timeline-body span",
  ".field-mode-collected-pill",
  ".group-billing-member",
  ".group-billing-card p",
  ".suspense-card p",
  ".power-card p",
  ".supplier-khata-card p",
  ".tool-custody-card p",
  ".qr-scanner-status",
  ".receipt-verify-headline",
  ".qr-scanner-group-text",
  ".lineman-new-connections p",
  ".lineman-card p",
  ".register-customer-sub",
  ".morning-pill-sub",
  ".status-session-line",
  ".uptime-period-head span",
  ".uptime-period-reason",
  ".fleet-uptime-name",
  ".fleet-uptime-sub",
  ".qc-remwaada-label",
  ".qc-package-current",
  ".bci-hint",
  ".bci-status",
  ".bci-fields",
  ".bci-done-list li",
  ".fcst-area-label",
  ".xest-result-label",
  ".self-test-row",
  ".install-gate-customer",
  ".install-gate-row-detail",
  ".credit-transfer-list li",
  ".credit-transfer-row",
  ".system-health-card p",
  ".speed-entry-method-name",
  ".field-dispatch-zone-name",
  ".field-dispatch-item-title",
  ".field-dispatch-item-detail",
  ".manual-baqaya-note",
  ".lineman-payout-row span",
  ".report-area-chip span",
  ".pending-card-meta-line",
];

const ANYWHERE_SELECTORS = [
  // G13df: complaint span is a flex item; break-word stayed 502px at 360px (probe), so anywhere.
  ".complaint-register-card p span",
  ".shop-settlement-receipt-text",
  ".billing-cycle-totals p strong",
  ".billing-cycle-table th, .billing-cycle-table td",
  ".month-end-wizard-rows p strong",
  ".complaint-register-card p strong",
  ".downtime-cause-card p strong, .downtime-customer-card p strong",
  ".upstream-sla-total-card p strong",
  ".upstream-sla-card p strong",
  ".splitter-map-gps-line",
  ".splitter-weak-card p strong",
  ".optical-budget-rows p strong",
  ".dfib-core-box",
  ".monthly-report-stat-card strong",
  ".monthly-report-table th, .monthly-report-table td",
  ".post-repair-checkin-card p strong",
  ".inventory-stock-card p strong, .inventory-log-card p strong",
  ".field-bag-card p strong",
  ".fiber-drum-summary p strong",
  ".fiber-drum-card p strong",
  ".outage-impact-card p strong",
  ".storm-inspection-card p strong",
  ".saad-visits-summary-cards p strong",
  ".saad-visits-day-card p strong, .saad-visits-card p strong",
  ".install-tracker-summary-cards p strong",
  ".install-tracker-card p strong",
  ".pending-works-summary-cards p strong",
  ".pending-works-card p strong",
  ".router-cred-value",
  ".wallet-ledger-line p strong, .wallet-ledger-payment p strong",
  ".partner-settlement-row strong",
  ".group-billing-receipt-text",
  ".suspense-receipt-text",
  ".receipt-verify-facts dd",
  ".morning-pill-value",
  ".uptime-stat strong",
  ".mmx-card-item p strong",
  ".mohalla-card-metrics strong",
  // G13dk: chain row children are flex items; break-word overrode the
  // inherited anywhere and clipped at 360px (probe-caught), so anywhere.
  ".complaint-chain-list li strong",
  ".complaint-chain-list li span",
];

test('G13c-1: name/label/sentence lines wrap between words (break-word)', () => {
  for (const sel of BREAK_WORD_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
    assert.doesNotMatch(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13c-2: amount/value/table/code sites keep anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
    assert.doesNotMatch(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13c-3: exact components overflow-wrap census after audit', () => {
  // G13e added ten break-word prose/meta lines; census moves with it.
  // G13g: +10 prose lines break-word (112 total).
  // G13o: +12 more prose lines break-word (160 total).
  // G13q: +12 more prose lines break-word (172 total).
  // G13t: +12 more prose lines break-word (184 total).
  // G13ae: +12 more prose lines break-word (220 total).
  // G13ai: +12 more prose lines break-word (232 total).
  // G13al: +10 prose lines break-word, +2 flex lines anywhere (314 total).
  // G13aq: +12 more prose lines break-word (314 total).
  // G13at: +12 more prose lines break-word (314 total).
  // G13ba: +12 more prose lines break-word (314 total).
  // G13bb: +12 more prose lines break-word (314 total).
  // G13be: +12 more prose lines break-word (314 total).
  // G13bj: +10 more prose lines break-word (312 total).
  // G13bo: +9 more prose lines break-word (321 total).
  // G13br: +9 more prose lines break-word (330 total).
  // G13bw: +8 more prose lines break-word (338 total).
  // G13ca: +4 more prose lines break-word (342 total).
  // G13ce: +2 status prose lines break-word (344 total).
  // G13ci: +9 ds stack/list/card container lines break-word (353 total).
  // G13cn: +7 stat/label/banner lines break-word (360 total).
  // G13cr: +6 banner/error/title/label lines break-word (366 total).
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13g: qr-khata-link break-all -> anywhere (38 total).
  // G13al: +2 flex prose lines anywhere (40 total).
  // G13bj: +2 grid label lines anywhere (42 total).
  // G13bo: +3 flex label/row lines anywhere (45 total).
  // G13br: +3 flex label/title lines anywhere (48 total).
  // G13bw: +4 flex/grid heading/row/drawer/small lines anywhere (52 total).
  // G13ca: +8 flex row/summary/head lines anywhere (60 total).
  // G13ce: +10 flex control/chip/action lines anywhere (70 total).
  // G13ci: +3 ds kpi-grid/done-btn/register-row lines anywhere (73 total).
  // G13cn: +5 summary/filter flex lines anywhere (78 total).
  // G13cr: +6 summary/banner/label flex lines anywhere (84 total).
  // G13cu: +6 label/summary flex-grid lines anywhere (90 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 314);
  assert.equal(BREAK_WORD_SELECTORS.length + ANYWHERE_SELECTORS.length, 129);
});

test('G13c-4: no hard-coded hex outside comments in components.css', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
