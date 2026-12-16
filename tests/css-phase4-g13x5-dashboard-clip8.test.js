// CSS Phase 4 G13x5 — dashboard clip 8 (dashboard.css only).
// Census at base: break-word 106, anywhere 309, normal 3, ellipsis 6,
// nowrap 38. The nine home section wrappers (recent-payments /
// power-outage / expired-holds / upsell / partner-digest / hwaudit /
// revleak / winback / fuel-efficiency) plus the wada home card, the
// summary card and the home today card still had no overflow-wrap, so
// a long unbroken word in a child could push the section past the
// phone width; anywhere is inherited by the children, the earlier
// container treatment. Ellipsis and nowrap lines stay one-line by
// design. No new hex.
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
  '.wada-home-card',
  '.summary-card',
  '.home-today-card',
  '.recent-payments-section',
  '.power-outage-section',
  '.expired-holds-section',
  '.upsell-section',
  '.partner-digest-section',
  '.hwaudit-section',
  '.revleak-section',
  '.winback-section',
  '.fuel-efficiency-section',
];

test('G13x5-1: sections and home cards wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13x5-2: sections and home cards keep their chrome', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(3)) {
    assert.match(ruleBody(sel), /margin-top:\s*var\(--space-2-5\);/, sel);
  }
  assert.match(ruleBody('.wada-home-card'), /width:\s*100%;/);
  assert.match(ruleBody('.summary-card'), /border-radius:\s*var\(--radius-16\);/);
  assert.match(ruleBody('.home-today-card'), /overflow:\s*hidden;/);
});

test('G13x5-3: exact dashboard overflow-wrap census after clip slice 8', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13x5-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13x5-5: no new hex in dashboard.css (distinct fence zero)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
