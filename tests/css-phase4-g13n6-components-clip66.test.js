// CSS Phase 4 G13n6 — components clip + text tail 66 (components.css only).
// The MAC OUI warning/invalid lines, mohalla card count, daily method
// matrix head, speed entry rownum/method, bills compact action, prelock row due,
// welcome slip preview, roznamcha note toggle, uptime stat label and
// QC re-waada set line had no overflow-wrap. They are prose/value
// lines whose long unbroken words cannot shrink min-content under
// break-word, so they gain anywhere. Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.mac-oui-warning',
  '.mac-oui-invalid',
  '.mohalla-card-count',
  '.daily-method-matrix-table thead th',
  '.bills-actions-row-compact .secondary-button',
  '.speed-entry-rownum',
  '.speed-entry-method',
  '.prelock-row-due',
  '.welcome-slip-preview',
  '.roznamcha-note-toggle',
  '.uptime-stat > span',
  '.qc-remwaada-set',
];

test('G13n6-1: mac/count/matrix/speed lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13n6-2: remaining method/prelock/preview/toggle/stat/waada lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13n6-3: wrap census pinned after the twelve new lines', () => {
  // G13n6: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13t2: +12 prose/container rows anywhere (734 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 734);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13n6-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13n6-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.mohalla-card-count'), /font-size:\s*30px;/);
  assert.match(ruleBody('.mac-oui-warning'), /font-size:\s*12px;/);
  assert.match(ruleBody('.speed-entry-rownum'), /font-variant-numeric:\s*var\(--numeric\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
