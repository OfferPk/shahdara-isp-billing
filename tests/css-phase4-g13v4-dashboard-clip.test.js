// CSS Phase 4 G13v4 — dashboard clip (dashboard.css only).
// Census at base: break-word 106, anywhere 225, normal 3, ellipsis 6,
// nowrap 38. Twelve card/list container rows in the later dashboard
// sections still had no overflow-wrap, so a long unbroken word in a
// child could push the card past the phone width; anywhere is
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
  '.recent-payments-card',
  '.recent-payments-list',
  '.power-outage-card',
  '.power-outage-list',
  '.expired-holds-card',
  '.expired-holds-list',
  '.upsell-card',
  '.upsell-list',
  '.partner-digest-card',
  '.hwaudit-card',
  '.hwaudit-list',
  '.revleak-card',
];

test('G13v4-1: card/list containers wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13v4-2: containers keep their chrome and list reset', () => {
  for (const sel of ANYWHERE_SELECTORS.filter((s) => s.endsWith('-card'))) {
    assert.match(ruleBody(sel), /background:\s*var\(--surface\);/, sel);
    assert.match(ruleBody(sel), /border-radius:\s*var\(--radius-lg\);/, sel);
  }
  for (const sel of ANYWHERE_SELECTORS.filter((s) => s.endsWith('-list'))) {
    assert.match(ruleBody(sel), /list-style:\s*none;/, sel);
    assert.match(ruleBody(sel), /margin:\s*0;/, sel);
    assert.match(ruleBody(sel), /padding:\s*0;/, sel);
  }
});

test('G13v4-3: exact dashboard overflow-wrap census after clip slice', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13v4-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13v4-5: no new hex in dashboard.css (distinct fence zero)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
