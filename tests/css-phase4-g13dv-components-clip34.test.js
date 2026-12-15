// CSS Phase 4 G13dv — components clip + text tail 34 (components.css only).
// The month-end wizard step head, complaint register head, DFIB cable
// head/assign row, signal history/record rows, area-signal summary/row,
// monthly-report share row, post-repair check-in list/head and roznamcha
// summary had no overflow-wrap. They are flex/grid containers whose long
// unbroken words cannot shrink min-content under break-word, so they gain
// anywhere. Pill/badge/amount nowrap and design-pinned one-line ellipsis
// stay. No hex.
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
  '.month-end-wizard-step-head',
  '.complaint-register-head',
  '.dfib-cable-head',
  '.dfib-assign-row',
  '.signal-history-row',
  '.signal-record-row',
  '.area-signal-summary',
  '.area-signal-row',
  '.monthly-report-share-row',
  '.post-repair-checkin-list',
  '.post-repair-checkin-head',
  '.roznamcha-summary',
];

test('G13dv-1: wizard/complaint/DFIB/signal heads and rows now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dv-2: area-signal/share/check-in/roznamcha lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dv-3: wrap census pinned after the twelve new lines', () => {
  // G13dv: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13dv: +12 head/row/list flex-grid lines anywhere (158 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 158);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13dv-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13dv-5: lines keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.roznamcha-summary'), /flex-direction:\s*column;/);
  assert.match(ruleBody('.post-repair-checkin-list'), /display:\s*grid;/);
  assert.match(ruleBody('.signal-history-row'), /display:\s*flex;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
