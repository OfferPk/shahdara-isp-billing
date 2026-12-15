// CSS Phase 4 G13cu — components clip + text tail 28 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// The budget alerts, credit error, help-guide body, calculation
// caption and visits/install month-summary lines had no overflow-wrap;
// they now wrap between words (break-word, the earlier G13
// sentence-line treatment) so a long unbroken word cannot push the
// card sideways at 360px. The passbook/commission/optical/dfib label
// lines and the PON capacity summary grid gain anywhere, since
// break-word cannot shrink a flex/grid item's min-content. The
// month-end status and channel-lock note badges were probe-rejected
// (shrink-to-fit inline-flex stayed 499px at 360px even with anywhere)
// and swapped for the two month-summary lines, disclosed in the PR. Pill/badge/amount nowrap and design-pinned
// one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const WRAP_SELECTORS = [
  '.expense-budget-alerts',
  '.credit-transfer-error',
  '.help-guide-modal .help-guide-body',
  '.calculation-rules .chart-caption',
  '.saad-visits-month-summary',
  '.install-tracker-month-summary',
];

const ANYWHERE_SELECTORS = [
  '.shop-passbook-controls label',
  '.commission-rule-row label',
  '.optical-budget-form label',
  '.dfib-count-label',
  '.dfib-assign-row label',
  '.pon-capacity-summary',
];

test('G13cu-1: alert/note/error/summary lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13cu-2: label/summary flex-grid lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13cu-3: wrap census pinned after the twelve new lines', () => {
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13cu: +6 label/summary flex-grid lines anywhere (90 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 314);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13cu-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13cu-5: lines keep their size/colour, only wrap added; no hex', () => {
  assert.match(ruleBody('.expense-budget-alerts'), /border:\s*1px solid var\(--amber\);/);
  assert.match(ruleBody('.pon-capacity-summary'), /display:\s*grid;/);
  assert.match(ruleBody('.credit-transfer-error'), /font-size:\s*13px;/);
  assert.match(ruleBody('.shop-passbook-controls label'), /font-weight:\s*600;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
