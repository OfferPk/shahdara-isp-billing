// CSS Phase 4 G13q8 — small border accents (small sheets only).
// Census at base: 11 literal accent border sites across six
// small sheets (1.5px x1, 2px x7, 4px x3). The accent tokens
// hold exactly those values, defined once in tokens.css and
// never redefined for dark, so every site rides its exact
// token at the identical value. The 5px left borders in
// payments-inbox.css have no exact token and stay literal,
// disclosed — not approximated. No new hex/token, no visual
// change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const sheets = {
  bulk: strip(read('bulk-collect.css')),
  ci: strip(read('customer-import.css')),
  field: strip(read('field-view.css')),
  nct: strip(read('new-customer-tag.css')),
  inbox: strip(read('payments-inbox.css')),
  profile: strip(read('profile-ui.css')),
  ui: strip(read('ui-feedback.css')),
};
const tokens = strip(read('tokens.css'));
const widths = (css) => [...css.matchAll(
  /border(?:-(?:top|right|bottom|left|inline-start|inline-end))?(?:-width)?\s*:\s*([0-9.]+px|var\(--border-width[^)]*\))/g)]
  .map((m) => m[1]);
const all = Object.values(sheets).flatMap(widths);

test('G13q8-1: accent census — 11 token sites, no literal accents', () => {
  assert.equal(all.filter((v) => v === 'var(--border-width-1-5)').length, 1);
  assert.equal(all.filter((v) => v === 'var(--border-width-2)').length, 7);
  assert.equal(all.filter((v) => v === 'var(--border-width-4)').length, 3);
  for (const lit of ['1.5px', '2px', '4px']) {
    assert.equal(all.filter((v) => v === lit).length, 0, lit);
  }
});

test('G13q8-2: 5px rides its exact token (G13r2)', () => {
  // G13r2: --border-width-5 (named in G13r0) holds exactly
  // 5px, so the disclosed literal edges now ride it.
  assert.equal(widths(sheets.inbox).filter((v) => v === '5px').length, 0);
  assert.equal(widths(sheets.inbox).filter((v) => v === 'var(--border-width-5)').length, 3);
  assert.ok(sheets.inbox.includes('border-inline-start: var(--border-width-5) solid var(--green);'));
});

test('G13q8-3: accent tokens defined once at exact values', () => {
  for (const [name, val] of [['--border-width-1-5', '1.5px'],
    ['--border-width-2', '2px'], ['--border-width-4', '4px']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), val, name);
  }
});

test('G13q8-4: samples ride their exact token', () => {
  assert.ok(sheets.bulk.includes('border: var(--border-width-1-5) solid var(--color-success) !important;'));
  assert.ok(sheets.ci.includes('border-inline-start-width: var(--border-width-4);'));
  assert.ok(sheets.field.includes('border: var(--border-width-2) solid var(--ink);'));
  assert.ok(sheets.ui.includes('border-inline-start: var(--border-width-4) solid var(--tsx-accent'));
  assert.ok(sheets.ui.includes('.tsx-progress { border-top: var(--border-width-2) solid CanvasText; }'));
});

test('G13q8-5: radius calc untouched, important unmoved in ui', () => {
  assert.ok(sheets.profile.includes('border-radius: calc(var(--radius-sm) - 2px);'));
  assert.equal((sheets.ui.match(/!important/g) || []).length, 12); // G13u2: 8 toast/delete flags demoted
});
