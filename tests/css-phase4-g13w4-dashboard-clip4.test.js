// CSS Phase 4 G13w4 — dashboard clip 4 (dashboard.css only).
// Census at base: break-word 106, anywhere 261, normal 3, ellipsis 6,
// nowrap 38. Twelve more modal cards from the G13w2 tail (ltv /
// incident / solar / aerial / microwave / splice / jetting / pon-dba /
// splicer / bgp / iptv / dns) still had no overflow-wrap, so a long
// unbroken word in a child could push the card past the phone width;
// anywhere is inherited by the children, the earlier container
// treatment. The grouped ltv/incident rule was split so each card
// carries its own declaration at the same max-width. Ellipsis and
// nowrap lines stay one-line by design. No new hex.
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
  '.ltv-modal-card',
  '.incident-modal-card',
  '.solar-modal-card',
  '.aerial-modal-card',
  '.microwave-modal-card',
  '.splice-modal-card',
  '.jetting-modal-card',
  '.pon-dba-modal-card',
  '.splicer-modal-card',
  '.bgp-modal-card',
  '.iptv-modal-card',
  '.dns-modal-card',
];

test('G13w4-1: modal cards wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13w4-2: modal cards keep their sizing', () => {
  assert.match(ruleBody('.ltv-modal-card'), /max-width:\s*var\(--modal-w-720\);/);
  assert.match(ruleBody('.incident-modal-card'), /max-width:\s*var\(--modal-w-720\);/);
  assert.match(ruleBody('.solar-modal-card'), /max-width:\s*var\(--modal-w-920\);/);
  assert.match(ruleBody('.aerial-modal-card'), /max-width:\s*var\(--modal-w-940\);/);
  assert.match(ruleBody('.microwave-modal-card'), /max-width:\s*var\(--modal-w-940\);/);
  assert.match(ruleBody('.splice-modal-card'), /max-width:\s*var\(--modal-w-940\);/);
  assert.match(ruleBody('.jetting-modal-card'), /max-width:\s*var\(--modal-w-940\);/);
  assert.match(ruleBody('.pon-dba-modal-card'), /max-width:\s*var\(--modal-w-960\);/);
  assert.match(ruleBody('.splicer-modal-card'), /max-width:\s*var\(--modal-w-960\);/);
  assert.match(ruleBody('.bgp-modal-card'), /max-width:\s*var\(--modal-w-960\);/);
  assert.match(ruleBody('.iptv-modal-card'), /max-width:\s*var\(--modal-w-960\);/);
  assert.match(ruleBody('.dns-modal-card'), /max-width:\s*var\(--modal-w-960\);/);
});

test('G13w4-3: exact dashboard overflow-wrap census after clip slice 4', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13w4-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13w4-5: no new hex in dashboard.css (distinct fence zero)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
