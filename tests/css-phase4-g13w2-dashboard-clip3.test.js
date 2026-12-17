// CSS Phase 4 G13w2 — dashboard clip 3 (dashboard.css only).
// Census at base: break-word 106, anywhere 249, normal 3, ellipsis 6,
// nowrap 38. Twelve more container rows from the G13w0 tail (charts
// headers, briefing-slip header, cohort card, and the acquisition /
// shaping / fiber / delinquency / cpe / power / route-density / otdr
// modal cards) still had no overflow-wrap, so a long unbroken word in
// a child could push the card past the phone width; anywhere is
// inherited by the children, the earlier container treatment.
// Ellipsis and nowrap lines stay one-line by design. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.dashboard-charts-header',
  '.chart-card-header',
  '.briefing-slip-header',
  '.cohort-card',
  '.acquisition-modal-card',
  '.shaping-modal-card',
  '.fiber-modal-card',
  '.delinquency-modal-card',
  '.cpe-modal-card',
  '.power-modal-card',
  '.route-density-modal-card',
  '.otdr-modal-card',
];

test('G13w2-1: containers wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13w2-2: containers keep their chrome and sizing', () => {
  assert.match(ruleBody('.dashboard-charts-header'), /margin-bottom:\s*calc\(var\(--space-2-5\) - var\(--space-1\)\);/); // sticky tab-bar move: 6px + bar padding = old 10px gap
  assert.match(ruleBody('.chart-card-header'), /margin-bottom:\s*var\(--space-3\);/);
  assert.match(ruleBody('.briefing-slip-header'), /text-align:\s*center;/);
  assert.match(ruleBody('.cohort-card'), /cursor:\s*default;/);
  assert.match(ruleBody('.acquisition-modal-card'), /max-width:\s*var\(--modal-w-820\);/);
  assert.match(ruleBody('.shaping-modal-card'), /max-width:\s*var\(--modal-w-800\);/);
  assert.match(ruleBody('.fiber-modal-card'), /max-width:\s*var\(--modal-w-840\);/);
  assert.match(ruleBody('.delinquency-modal-card'), /max-width:\s*var\(--modal-w-860\);/);
  assert.match(ruleBody('.cpe-modal-card'), /max-width:\s*var\(--modal-w-860\);/);
  assert.match(ruleBody('.power-modal-card'), /max-width:\s*var\(--modal-w-900\);/);
  assert.match(ruleBody('.route-density-modal-card'), /max-width:\s*var\(--modal-w-900\);/);
  assert.match(ruleBody('.otdr-modal-card'), /max-width:\s*var\(--modal-w-920\);/);
});

test('G13w2-3: exact dashboard overflow-wrap census after clip slice 3', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13w2-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13w2-5: no new hex in dashboard.css (distinct fence zero)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
