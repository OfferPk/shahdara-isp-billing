// CSS Phase 4 G13x0 — dashboard clip 6 (dashboard.css only).
// Census at base: break-word 106, anywhere 285, normal 3, ellipsis 6,
// nowrap 38. Twelve more modal cards from the G13w7 tail (kerr /
// mpls-te / mef-ethernet / erps / y1731 / pseudowire / bfd / vpls /
// botda / cgnat / olt-chassis / srv6) still had no overflow-wrap, so a
// long unbroken word in a child could push the card past the phone
// width; anywhere is inherited by the children, the earlier container
// treatment. Ellipsis and nowrap lines stay one-line by design.
// No new hex.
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
  '.kerr-modal-card',
  '.mpls-te-modal-card',
  '.mef-ethernet-modal-card',
  '.erps-modal-card',
  '.y1731-modal-card',
  '.pseudowire-modal-card',
  '.bfd-modal-card',
  '.vpls-modal-card',
  '.botda-modal-card',
  '.cgnat-modal-card',
  '.olt-chassis-modal-card',
  '.srv6-modal-card',
];

test('G13x0-1: modal cards wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13x0-2: modal cards keep their sizing', () => {
  const widths = {
    '.kerr-modal-card': 'var(--modal-w-980)',
    '.mpls-te-modal-card': 'var(--modal-w-980)',
    '.mef-ethernet-modal-card': 'var(--modal-w-960)',
    '.erps-modal-card': 'var(--modal-w-820)',
    '.y1731-modal-card': 'var(--modal-w-820)',
    '.pseudowire-modal-card': 'var(--modal-w-820)',
    '.bfd-modal-card': 'var(--modal-w-820)',
    '.vpls-modal-card': 'var(--modal-w-820)',
    '.botda-modal-card': 'var(--modal-w-840)',
    '.cgnat-modal-card': 'var(--modal-w-840)',
    '.olt-chassis-modal-card': 'var(--modal-w-840)',
    '.srv6-modal-card': 'var(--modal-w-860)',
  };
  for (const [sel, w] of Object.entries(widths)) {
    assert.match(ruleBody(sel), new RegExp(`max-width:\\s*${w.replace(/([()])/g, '\\$1')};`), sel); // G14h1: widths ride modal tokens
  }
});

test('G13x0-3: exact dashboard overflow-wrap census after clip slice 6', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 357); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13x0-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13x0-5: no new hex in dashboard.css (distinct fence zero)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
