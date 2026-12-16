// CSS Phase 4 G13dy — components clip + text tail 35 (components.css only).
// The shop-settlement, upstream SLA total/SLA, splitter weak/sim, DFIB
// cable, monthly-report stat, post-repair check-in, field-bag, fiber-drum,
// outage-impact and storm-inspection cards had no overflow-wrap. They are
// card containers whose long unbroken words cannot shrink min-content
// under break-word, so they gain anywhere. Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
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

const ANYWHERE_SELECTORS = [
  '.shop-settlement-card',
  '.upstream-sla-total-card',
  '.upstream-sla-card',
  '.splitter-weak-card',
  '.splitter-sim-card',
  '.dfib-cable-card',
  '.monthly-report-stat-card',
  '.post-repair-checkin-card',
  '.field-bag-card',
  '.fiber-drum-card',
  '.outage-impact-card',
  '.storm-inspection-card',
];

test('G13dy-1: settlement/SLA/splitter/DFIB cards now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dy-2: report/check-in/bag/drum/outage/storm cards now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dy-3: wrap census pinned after the twelve new lines', () => {
  // G13dy: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u4: +12 prose/container rows anywhere (770 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 770);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13dy-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13dy-5: cards keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-card'), /min-width:\s*0;/);
  assert.match(ruleBody('.storm-inspection-card'), /padding:\s*var\(--space-3\);/);
  assert.match(ruleBody('.dfib-cable-card'), /border-radius:\s*var\(--ds-radius\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
