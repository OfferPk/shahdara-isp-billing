// CSS Phase 4 G13u3 — styles clip 2 (styles.css only).
// The customer card controls, payment guidance, phase3 pane, table
// heading, phase3 metric, table card, mohalla coverage village, row,
// name, remaining, note and surveyed lines had no overflow-wrap on
// these rules. They are prose/container rows whose long unbroken words
// cannot shrink min-content under break-word, so they gain anywhere
// (inherited by text descendants). Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'g'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.customer-card-controls',
  '.payment-guidance',
  '.phase3-pane',
  '.table-heading',
  '.phase3-metric',
  '.table-card',
  '.moh-cov-village',
  '.moh-cov-row',
  '.moh-cov-name',
  '.moh-cov-remaining',
  '.moh-cov-note',
  '.moh-cov-surveyed',
];

test('G13u3-1: controls/guidance/pane/heading/metric/card lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere/, sel);
  }
});

test('G13u3-2: mohalla coverage lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere/, sel);
  }
});

test('G13u3-3: wrap census pinned after the twelve new lines', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word/g) || []).length, 14) // +2 Top Defaulters card name/id break-word;
  // G13u3: +12 prose/container rows anywhere; G13u5 clip3 +12 more;
  // G13v1 clip4 +12; G13v5 clip5 +12 more (173 total after Top Defaulters card fix removed the name anywhere).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere/g) || []).length, 187 /* batch26 wrap +1 */ /* Business Khooji wrap +6 2026-12-29 */ /* slot2 0753 expenses note/category wrap +2 */) // CSS finisher batch recovery count wrap +1;
  assert.equal((bare.match(/text-overflow:\s*ellipsis/g) || []).length, 50 /* install-screen 2026-12-27 */); // top-defaulters mobile fix: bar name ellipsis
  assert.equal((bare.match(/word-break:\s*break-all/g) || []).length, 0);
});

test('G13u3-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.customer-profit-line'), /text-overflow:\s*ellipsis/);
  assert.match(ruleBody('.customer-profit-line'), /white-space:\s*nowrap/);
  assert.ok((bare.match(/white-space:\s*nowrap/g) || []).length >= 150);
});

test('G13u3-5: lines keep their styling, only wrap added', () => {
  assert.match(ruleBody('.customer-card-controls'), /display:\s*grid/);
  assert.match(ruleBody('.phase3-metric'), /min-height:\s*112px/);
  assert.match(ruleBody('.table-card'), /border-radius:\s*15px/);
  assert.match(ruleBody('.moh-cov-name'), /font-weight:\s*700/);
});
