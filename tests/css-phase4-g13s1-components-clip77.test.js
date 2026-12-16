// CSS Phase 4 G13s1 — components clip + text tail 77 (components.css only).
// The splitter port and dfib core cards, roznamcha/ticket/supplier/tool forms,
// welcome slip section, profile deposit settlement/offset blocks, deposit
// offset entries, power history and receipt verify result had no
// overflow-wrap on these rules. They are prose/container rows whose long
// unbroken words cannot shrink min-content under break-word, so they gain
// anywhere (inherited by their text descendants).
// Pill/badge/amount nowrap and design-pinned one-line ellipsis stay.
// No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'g'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.splitter-port',
  '.dfib-core',
  '.roznamcha-outflow-form',
  '.ticket-resolve-form',
  '.welcome-slip-section-ur',
  '.profile-deposit-settlement',
  '.profile-deposit-offset',
  '.deposit-offset-entries',
  '.power-history',
  '.supplier-khata-form',
  '.tool-custody-form',
  '.receipt-verify-result',
];

test('G13s1-1: card/form/section lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13s1-2: remaining container/form lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13s1-3: wrap census pinned after the twelve new lines', () => {
  // G13s1: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u4: +12 prose/container rows anywhere (770 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 770);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13s1-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13s1-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.splitter-port'), /display:\s*flex;/);
  assert.match(ruleBody('.ticket-resolve-form'), /display:\s*grid;/);
  assert.match(ruleBody('.receipt-verify-result'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
