// CSS Phase 4 G13bh — dashboard tail 11 (dashboard.css only).
// Census at base: break-word 106, anywhere 30, normal 3, ellipsis 6.
// The eleven remaining space-between flex rows (toolbars, modal
// footers, stat heads and item rows left by tail 10) take anywhere,
// inherited by the name/label child, which cannot shrink below
// min-content with break-word alone. After this slice no
// space-between flex row in dashboard.css lacks overflow-wrap.
// Spacing/dark census disclosed in the PR body for the next slice:
// hardcoded-px padding/margin/gap values and rgba literals remain.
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
  '.chart-card-ltv .chart-header-actions-row',
  '.sim-input-row',
  '.sim-impact-banner',
  '.otdr-slider-label-row',
  '.worklist-modal-footer',
  '.staff-perf-modal-footer',
  '.recent-payment-open',
  '.advance-holder-row',
  '.advance-holders-total',
  '.fuel-efficiency-stats p',
];

test('G13bh-1: remaining space-between flex rows wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
  // The qc5/qc6 stat-head rule is a two-selector group.
  assert.match(
    bare,
    /\.qc5-field-recovery-card \.ds-stat-head,\s*\.qc6-collection-insights-card \.ds-stat-head \{[^}]*overflow-wrap:\s*anywhere;/,
    'qc5/qc6 ds-stat-head group',
  );
});

test('G13bh-2: rows stay space-between flex rows', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /display:\s*flex;/, sel);
    assert.match(ruleBody(sel), /justify-content:\s*space-between;/, sel);
  }
});

test('G13bh-3: exact dashboard overflow-wrap census after tail 11', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined // G13ec: twelve flex/grid containers joined // G13bh: eleven remaining rows joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13bh-4: no space-between flex row lacks overflow-wrap; ellipsis kept', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/display:\s*flex;/.test(m[2]) && /justify-content:\s*space-between;/.test(m[2])) {
      assert.match(m[2], /overflow-wrap:/, m[1].trim());
    }
  }
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13bh-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2);
});
