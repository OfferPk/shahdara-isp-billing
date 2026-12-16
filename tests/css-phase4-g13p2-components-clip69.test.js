// CSS Phase 4 G13p2 — components clip + text tail 69 (components.css only).
// The field-mode HUD labels, backup checksum verified/unverified notes,
// owner khata section strong line, system health card note, speed entry
// status ok/error lines, ops info block, pending card body, owner pin
// body and bulk import error row had no overflow-wrap on these rules.
// They are prose/value lines whose long unbroken words cannot shrink
// min-content under break-word, so they gain anywhere. Pill/badge/amount
// nowrap and design-pinned one-line ellipsis stay. No hex.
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
  '.field-mode-hud-tile--remaining .field-mode-hud-label',
  '.field-mode-hud-tile--collected .field-mode-hud-label',
  '.backup-checksum-note.checksum-verified',
  '.backup-checksum-note.checksum-unverified',
  '.owner-khata-body .owner-khata-section p strong',
  '.system-health-card .system-health-note',
  '.speed-entry-status-ok',
  '.speed-entry-status-error',
  '.ops-info',
  '.pending-card-body',
  '.owner-pin-body',
  '.bci-row.is-error',
];

test('G13p2-1: hud/checksum/khata/health lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13p2-2: remaining status/info/body/error lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13p2-3: wrap census pinned after the twelve new lines', () => {
  // G13p2: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13s5: +12 prose/container rows anywhere (698 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 698);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13p2-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13p2-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.speed-entry-status-ok'), /font-weight:\s*700;/);
  assert.match(ruleBody('.pending-card-body'), /flex-direction:\s*column;/);
  assert.match(ruleBody('.ops-info'), /margin:\s*6px 0 0;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
