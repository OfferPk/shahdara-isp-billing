// CSS Phase 4 G13r — dashboard clip tail 3 (dashboard.css only).
// Twelve prose/meta lines still had no overflow-wrap, so a long
// unbroken word could push its card. They now wrap between words
// (break-word, the G13a/G13f/G13h sentence-line treatment).
// Ellipsis lines stay one-line by design. No new hex.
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

const PROSE_SELECTORS = [
  '.chart-subtitle',
  '.briefing-meta',
  '.risk-factors-text',
  '.cust-sub-meta',
  '.home-primary-subtitle',
  '.worklists-card-kpi-sub',
  '.worklist-field-desc',
  '.qc6-collection-insights-card .qc6-line',
  '.qc6-insights-tile-sub',
  '.dash-meta-note',
  '.otdr-empty-chart',
  'table td.dash-empty-cell',
];

test('G13r-1: prose/meta lines wrap between words', () => {
  for (const sel of PROSE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13r-2: exact dashboard overflow-wrap census after tail 3', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106); // G13ao: eight more heading/meta lines joined (four flex rows took anywhere)
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13r-3: no word-break anywhere in dashboard.css', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
});

test('G13r-4: ellipsis lines keep nowrap, hidden overflow and truncation', () => {
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13r-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0); // G13k2: print ink respelled, hex census zero
});
