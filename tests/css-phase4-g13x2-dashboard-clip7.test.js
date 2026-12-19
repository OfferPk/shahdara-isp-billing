// CSS Phase 4 G13x2 — dashboard clip 7 (dashboard.css only).
// Census at base: break-word 106, anywhere 297, normal 3, ellipsis 6,
// nowrap 38. The last eleven modal cards (flex-algo / optical-evm /
// otn / mpls-tp / l3vpn / edfa / ptp / rpki / polarization / rocev2 /
// olp) plus the charts section wrapper still had no overflow-wrap, so
// a long unbroken word in a child could push the card past the phone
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
  '.flex-algo-modal-card',
  '.optical-evm-modal-card',
  '.otn-modal-card',
  '.mpls-tp-modal-card',
  '.l3vpn-modal-card',
  '.edfa-modal-card',
  '.ptp-modal-card',
  '.rpki-modal-card',
  '.polarization-modal-card',
  '.rocev2-modal-card',
  '.olp-modal-card',
  '.dashboard-charts-region',
];

test('G13x2-1: modal cards and charts region wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13x2-2: modal cards keep their sizing', () => {
  const widths = {
    '.flex-algo-modal-card': 'var(--modal-w-860)',
    '.optical-evm-modal-card': 'var(--modal-w-860)',
    '.otn-modal-card': 'var(--modal-w-900)',
    '.mpls-tp-modal-card': 'var(--modal-w-900)',
    '.l3vpn-modal-card': 'var(--modal-w-900)',
    '.edfa-modal-card': 'var(--modal-w-900)',
    '.ptp-modal-card': 'var(--modal-w-900)',
    '.rpki-modal-card': 'var(--modal-w-900)',
    '.polarization-modal-card': 'var(--modal-w-900)',
    '.rocev2-modal-card': 'var(--modal-w-900)',
    '.olp-modal-card': 'var(--modal-w-900)',
  };
  for (const [sel, w] of Object.entries(widths)) {
    assert.match(ruleBody(sel), new RegExp(`max-width:\\s*${w.replace(/([()])/g, '\\$1')};`), sel); // G14h1: widths ride modal tokens
  }
  assert.match(ruleBody('.dashboard-charts-region'), /border-radius:\s*var\(--radius-16\);/);
});

test('G13x2-3: exact dashboard overflow-wrap census after clip slice 7', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13x2-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/white-space:\s*nowrap;/g) || []).length, 38);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13x2-5: no new hex in dashboard.css (distinct fence zero)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
