// CSS Phase 4 G13u6 — components clip + text tail 86 (components.css only).
// The field mode inner shell, field mode panel, profile deposit roznamcha
// row, qr scanner manual and continuous blocks, register customer top,
// register figures, ds stat card and body, qc remainder waada box,
// collection velocity section and defaulter contact picker had no
// overflow-wrap on these rules. They are prose/container rows whose long
// unbroken words cannot shrink min-content under break-word, so they gain
// anywhere (inherited by text descendants, twelve declarations in all).
// No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'gm'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.field-mode-inner',
  '.field-mode-panel',
  '.profile-deposit-roznamcha',
  '.qr-scanner-manual',
  '.qr-scanner-continuous',
  '.register-customer-top',
  '.register-figures',
  '.ds-stat',
  '.ds-stat__body',
  '.qc-remainder-waada',
  '.collection-velocity-section',
  '.defaulter-contact-picker',
];

test('G13u6-1: card/form/section lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13u6-2: remaining container/form lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13u6-3: wrap census pinned after the twelve new lines', () => {
  // G13u6: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u6: +12 prose/container rows anywhere (782 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 782);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13u6-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13u6-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.register-customer-top'), /display:\s*flex;/);
  assert.match(ruleBody('.register-figures'), /display:\s*grid;/);
  assert.match(ruleBody('.defaulter-contact-picker'), /flex-wrap:\s*wrap;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
