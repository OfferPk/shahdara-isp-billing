// CSS Phase 4 G13j5 — dashboard font tail 1 (dashboard.css only).
// Clip tail exhausted in G13j1. Font census at base: font-size px
// literals left are 12.5px x9, 18px x2, 14.5px and 15.5px — none has
// an exact --text-* token, so they stay (changing them would move
// the design). Font shorthand still carries exact Plan A steps:
// 15px x13, 12px x9, 13px x3, 16px x1. This slice takes the 15px
// shorthand sites — all card titles / stat values, so the semantic
// token is --text-card-name (exact 15px step, value-identical, the
// G13j1 precedent). No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[},])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const TITLE_SELECTORS = [
  '.recent-payments-title',
  '.power-outage-title',
  '.expired-holds-title',
  '.upsell-title',
  '.partner-digest-title',
  '.hwaudit-title',
  '.revleak-title',
  '.winback-title',
  '.fuel-efficiency-title',
];

const VALUE_SELECTORS = [
  '.briefing-slip-title',
  '.srv6-stat-val',
  '.flex-algo-stat-val',
  '.optical-evm-stat-val',
];

// G33d: dead Manrope stack now rides var(--font-sans); size intent unchanged.
test('G13j5-1: card titles use the exact card-name token in shorthand', () => {
  for (const sel of TITLE_SELECTORS) {
    assert.match(ruleBody(sel), /font:\s*700 var\(--text-card-name\) var\(--font-sans\)/, sel);
  }
});

test('G13j5-2: stat values use the exact card-name token in shorthand', () => {
  for (const sel of VALUE_SELECTORS) {
    // G13n1: leading rides its exact-value token; value unchanged.
    assert.match(ruleBody(sel), /font:\s*800 var\(--text-card-name\)\/var\(--leading-1-2\) var\(--font-sans\)/, sel);
  }
});

test('G13j5-3: no 15px font shorthand literal remains', () => {
  assert.equal((bare.match(/font:\s*\d+ 15px/g) || []).length, 0);
  // 4 font-size sites from G13j1 + 13 shorthand sites here.
  assert.equal((bare.match(/var\(--text-card-name\)/g) || []).length, 17);
});

test('G13j5-4: no font-size px literal remains', () => {
  // G13s2: the last off-scale size rides --text-px-14-5
  // (G13r9 exact naming) at the identical rendered size.
  assert.equal((bare.match(/font-size:\s*12\.5px;/g) || []).length, 0);
  assert.equal((bare.match(/font-size:\s*18px;/g) || []).length, 0);
  assert.equal((bare.match(/font-size:\s*14\.5px;/g) || []).length, 0);
  assert.equal((bare.match(/font-size:\s*var\(--text-px-14-5\);/g) || []).length, 1);
});

test('G13j5-5: clip census unmoved by the font slice', () => {
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
});
