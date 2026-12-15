// CSS Phase 4 G13df — components clip + text tail 30 (components.css only).
// The settlement gross line, commission posted line, billing-cycle
// last-run line and area-signal no-rows line had no overflow-wrap;
// they now wrap between words (break-word, the earlier G13
// sentence-line treatment) so a long unbroken word cannot push the
// card sideways at 360px. The settlement/billing-cycle/month-end/
// complaint/upstream card lines, profile downtime/referral prose
// (global p flex, probe-caught: break-word stayed 521px at 360px),
// complaint card span (probe-caught) and profile complaints list
// items are flex lines and gain anywhere, since break-word cannot
// shrink a flex item's min-content. Pill/badge/amount nowrap and design-pinned one-line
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
  '.shop-settlement-gross-line',
  '.commission-posted',
  '.billing-cycle-last-run',
  '.area-signal-norows',
];

const ANYWHERE_SELECTORS = [
  '.shop-settlement-card p',
  '.billing-cycle-totals p',
  '.month-end-wizard-rows p',
  '.complaint-register-card p',
  '.profile-complaints-list li',
  '.upstream-sla-card p',
  '.profile-downtime-section p',
  '.profile-referral-section p',
  '.complaint-register-card p span',
];

test('G13df-1: prose lines now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13df-2: card/list flex lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13df-3: wrap census pinned after the twelve new lines', () => {
  // G13dk: +1 prose line break-word, -2 chain children moved (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13dv: +12 head/row/list flex-grid lines anywhere (158 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 158);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13df-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13df-5: lines keep their layout/size, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-card p'), /display:\s*flex;/);
  assert.match(ruleBody('.profile-complaints-list li'), /display:\s*flex;/);
  assert.match(ruleBody('.shop-settlement-gross-line'), /font-size:\s*13px;/);
  assert.match(ruleBody('.area-signal-norows'), /font-size:\s*13px;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
