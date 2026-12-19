// CSS Phase 4 G13j8 — dashboard font tail 2 (dashboard.css only).
// G13j5 took the 15px shorthand sites; the remaining exact Plan A
// shorthand steps were 12px x9, 13px x3 and 16px x1. This slice
// swaps them to the value-identical tokens --text-xs, --text-tab
// and --text-md. The shorthand px left (12.5px, 17px, 18px) and
// the font-size px left (12.5px x9, 18px x2, 14.5px, 15.5px) have
// no exact token and stay. Next-family census: bare hex 2 (print
// ink rules), rgb()/rgba() 24 — audited next, untouched here.
// No new hex.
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

const XS_SELECTORS = [
  '.dashboard-charts-tab-button',
  '.hisaab-view-toggle-btn',
  '.recent-payments-all',
  '.expired-holds-count',
  '.upsell-offer-btn',
  '.partner-digest-copy',
  '.hwaudit-count',
  '.winback-offer-btn',
  '.fuel-efficiency-cost',
];

test('G13j8-1: 12px shorthand sites use the exact xs token', () => {
  for (const sel of XS_SELECTORS) {
    assert.match(ruleBody(sel), /font:\s*\d+ var\(--text-xs\)/, sel);
  }
  assert.equal((bare.match(/var\(--text-xs\)/g) || []).length, 115) // staff-perf toolbar controls raised to the 16px floor (text-md);
});

test('G13j8-2: 13px shorthand sites use the exact tab token', () => {
  // G13n1: leadings ride exact-value tokens; values unchanged.
  assert.match(ruleBody('.briefing-brand-name'), /font:\s*800 var\(--text-tab\)\/var\(--leading-1-2\)/);
  assert.match(ruleBody('.modal-section-title'), /font:\s*700 var\(--text-tab\)\/var\(--leading-1-3\)/);
  assert.match(ruleBody('.power-outage-remaining'), /font:\s*700 var\(--text-tab\)/);
  assert.equal((bare.match(/var\(--text-tab\)/g) || []).length, 21);
});

test('G13j8-3: 16px shorthand site uses the exact md token', () => {
  assert.match(ruleBody('.ltv-kpi-val'), /font:\s*800 var\(--text-md\)\/var\(--leading-1-2\)/);
  // Simulator number inputs (margin cost + projection recovery/churn/
  // net-adds) sat at var(--text-sm) 14px, beating the global 16px
  // input floor on specificity, so iPhone Safari auto-zoomed on focus.
  assert.match(ruleBody('.sim-number-input'), /font-size:\s*var\(--text-md\);/);
  assert.equal((bare.match(/var\(--text-sm\)/g) || []).length, 8); // slot4 hisaab-metric phone size
  assert.equal((bare.match(/var\(--text-md\)/g) || []).length, 22); // fuel month + staff-perf + sim number 16px floors
});

test('G13j8-4: no exact-step shorthand px literal remains', () => {
  assert.equal((bare.match(/font:\s*\d+ (?:12|13|16)px/g) || []).length, 0);
  // G13n8: exact-value --text-px-* tokens (G13m9) now exist, so the
  // 12.5px/17px/18px shorthand sites ride them at identical values.
  assert.equal((bare.match(/font:\s*\d+ 12\.5px/g) || []).length, 0);
  assert.equal((bare.match(/font:\s*\d+ 17px/g) || []).length, 0);
  assert.equal((bare.match(/font:\s*\d+ 18px/g) || []).length, 0);
});

test('G13j8-5: clip and colour census unmoved by the font slice', () => {
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0); // G13k2: print ink respelled, hex census zero
  assert.equal((bare.match(/rgba?\(/g) || []).length, 3); // G13k8: shadow/accent hues named in tokens.css; dark info twin pair + print ink remain
});
