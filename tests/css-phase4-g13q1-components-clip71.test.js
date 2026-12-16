// CSS Phase 4 G13q1 — components clip + text tail 71 (components.css only).
// The uptime certificate/contrib/owner month report fields, port swap
// lock option, dfib core set, ticket resolve collect/billing rows,
// outage impact script, power zone, uptime month label, qc late fee
// waiver row and bci include line had no overflow-wrap on these rules.
// They are prose/container rows whose long unbroken words cannot shrink
// min-content under break-word, so they gain anywhere (inherited by
// their text descendants). Pill/badge/amount nowrap and design-pinned
// one-line ellipsis stay. No hex.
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
  '.uptime-certificate-field',
  '.contrib-field',
  '.port-swap-lock-option',
  '.dfib-core-set',
  '.ticket-resolve-collect',
  '.ticket-resolve-billing',
  '.outage-impact-script',
  '.owner-month-report-field',
  '.power-zone',
  '.uptime-month-label',
  '.qc-late-fee-waiver-row',
  '.bci-include',
];

test('G13q1-1: field/option/set/resolve lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13q1-2: remaining script/field/zone/label/row lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13q1-3: wrap census pinned after the twelve new lines', () => {
  // G13q1: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13t2: +12 prose/container rows anywhere (734 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 734);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13q1-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13q1-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.uptime-certificate-field'), /min-width:\s*180px;/);
  assert.match(ruleBody('.ticket-resolve-collect'), /background:\s*var\(--amber-bg\);/);
  assert.match(ruleBody('.bci-include'), /font-size:\s*12px;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
