// CSS Phase 4 G13cn — components clip + text tail 26 (components.css only).
// G13g8: census 376/314 after clip47 (+12 anywhere; profile-outage/saad-visits/profile-custody/checklist/deposit-settlement/deposit-offset/offset-entries/hardware-recovery/router-cred/group-billing-members/power-history/pole-assets prose rows).
// G13db: census 374/100 after clip29 (+2 break-word, +10 anywhere).
// The ds stat label/meta, shop/billing/complaint form label and
// complaint/root-cause banner lines (filters label is a flex item, anywhere below) had no overflow-wrap; they now
// wrap between words (break-word, the earlier G13 sentence-line
// treatment) so a long unbroken word cannot push the card sideways
// at 360px. The shop/billing/complaint/downtime summary flex rows
// gain anywhere, since break-word cannot shrink a flex item's
// min-content. Pill/badge/amount nowrap and design-pinned one-line
// ellipsis stay. No hex.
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
  '.ds-stat-box__label',
  '#dmsMethodRows .ds-stat-box__meta',
  '.shop-settlement-form label',
  '.billing-cycle-form label',
  '.complaint-register-form label',
  '.complaint-chain-banner',
  '.root-cause-banner',
];

const ANYWHERE_SELECTORS = [
  '.complaint-register-filters label',
  '.shop-settlement-summary p',
  '.billing-cycle-summary p',
  '.complaint-register-summary p',
  '.downtime-analytics-summary p',
];

test('G13cn-1: stat/label/banner lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13cn-2: summary flex-row lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13cn-3: wrap census pinned after the twelve new lines', () => {
  // G13cn: +7 stat/label/banner lines break-word (360 total).
  // G13cr: +6 banner/error/title/label lines break-word (366 total).
  // G13cu: +6 alert/note/error/summary lines break-word (372 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13cn: +5 summary/filter flex lines anywhere (78 total).
  // G13cr: +6 summary/banner/label flex lines anywhere (84 total).
  // G13cu: +6 label/summary flex-grid lines anywhere (90 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 314);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13cn-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13cn-5: lines keep their size/colour, only wrap added; no hex', () => {
  assert.match(ruleBody('.complaint-chain-banner'), /background:\s*var\(--amber-bg\);/);
  assert.match(ruleBody('.shop-settlement-summary p'), /display:\s*flex;/);
  assert.match(ruleBody('.shop-settlement-form label'), /font-weight:\s*600;/);
  assert.match(ruleBody('.ds-stat-box__label'), /text-transform:\s*uppercase;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
