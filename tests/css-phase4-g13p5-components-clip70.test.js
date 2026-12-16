// CSS Phase 4 G13p5 — components clip + text tail 70 (components.css only).
// The profile complaints/downtime sections, field-mode HUD sub lines,
// owner khata section, four modal bodies, dfib missing line,
// daisy node number and system health alert strong had no overflow-wrap
// on these rules. They are prose/container rows whose long unbroken words
// cannot shrink min-content under break-word, so they gain anywhere
// (inherited by their text descendants). Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.profile-complaints-section',
  '.field-mode-hud-tile--remaining .field-mode-hud-sub',
  '.field-mode-hud-tile--collected .field-mode-hud-sub',
  '.owner-khata-body .owner-khata-section',
  '.profile-downtime-section',
  '.qr-scanner-modal .modal-body',
  '.receipt-verify-modal .modal-body',
  '.lineman-scorecard-modal .modal-body',
  '.bulk-import-modal .modal-body',
  '.dfib-core-missing',
  '.daisy-node-num',
  '.system-health-card p strong.system-health-status-alert',
];

test('G13p5-1: status/hud/khata/note lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13p5-2: remaining modal/missing/number/alert lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13p5-3: wrap census pinned after the twelve new lines', () => {
  // G13p5: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u6: +12 prose/container rows anywhere (782 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 782);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13p5-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13p5-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.profile-complaints-section'), /margin-top:\s*var\(--space-4\);/);
  assert.match(ruleBody('.qr-scanner-modal .modal-body'), /display:\s*grid;/);
  assert.match(ruleBody('.dfib-core-missing'), /color:\s*var\(--color-overdue\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
