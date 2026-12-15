// CSS Phase 4 G13dk — components clip + text tail 31 (components.css only).
// The profile referral list items had no overflow-wrap; they now wrap
// between words (break-word, the earlier G13 sentence-line treatment)
// so a long unbroken word cannot push the list sideways at 360px.
// The settlement receipt/passbook rows, complaint chain rows,
// upstream total, PON capacity, splitter weak/sim and optical-budget
// card lines, plus the profile uptime-certificate/contributors/
// splitter prose (global p flex, as probe-caught in clip30), are flex
// lines and gain anywhere, since break-word cannot shrink a flex
// item's min-content. Probe-caught: the chain row's strong/span
// children carried break-word, which overrode the inherited anywhere
// and stayed 502px wide at 360px; both move to anywhere.
// Pill/badge/amount nowrap and design-pinned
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
  '.profile-referral-list li',
];

const ANYWHERE_SELECTORS = [
  '.shop-settlement-receipt-list li',
  '.shop-passbook-rows li',
  '.complaint-chain-list li',
  '.complaint-chain-list li strong',
  '.complaint-chain-list li span',
  '.upstream-sla-total-card p',
  '.pon-cap-row p',
  '.splitter-weak-card p',
  '.splitter-sim-card p',
  '.optical-budget-rows p',
  '.profile-uptime-cert-section p',
  '.profile-contributors-section p',
  '.profile-splitter-section p',
];

test('G13dk-1: prose line now break-word', () => {
  for (const sel of WRAP_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13dk-2: card/list flex lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dk-3: wrap census pinned after the twelve new lines', () => {
  // G13dk: +1 prose line break-word, -2 chain children moved (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13dv: +12 head/row/list flex-grid lines anywhere (158 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 158);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13dk-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13dk-5: lines keep their layout/size, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-receipt-list li'), /display:\s*flex;/);
  assert.match(ruleBody('.complaint-chain-list li'), /display:\s*flex;/);
  assert.match(ruleBody('.profile-uptime-cert-section p'), /font-size:\s*13px;/);
  assert.match(ruleBody('.profile-referral-list li'), /margin:\s*3px 0;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
