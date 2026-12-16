// CSS Phase 4 G13eg — components clip + text tail 38 (components.css only).
// The ticket preset/list/card/head/actions/resolve and profile-tickets
// container lines, plus the field-bag, fiber-drum, outage-impact and
// storm-inspection list container lines, had no overflow-wrap. They are
// container lines whose long unbroken words cannot shrink min-content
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
  '.ticket-preset-row',
  '.field-tickets-list',
  '.ticket-card',
  '.ticket-card-head',
  '.ticket-card-actions',
  '.ticket-resolve-line',
  '.profile-tickets-list',
  '.field-bag-list',
  '.fiber-drum-list',
  '.outage-impact-result-list',
  '.storm-inspection-list',
  '.storm-inspection-cards',
];

test('G13eg-1: ticket container lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13eg-2: field-bag/fiber/outage/storm list lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13eg-3: wrap census pinned after the twelve new lines', () => {
  // G13eg: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13r1: +12 prose/container rows anywhere (638 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 638);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13eg-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13eg-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.ticket-card'), /display:\s*grid;/);
  assert.match(ruleBody('.ticket-card-head'), /display:\s*flex;/);
  assert.match(ruleBody('.storm-inspection-cards'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
