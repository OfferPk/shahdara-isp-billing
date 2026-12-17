// CSS Phase 4 G14h0 — tokens modal names.
// The dashboard px slice (G14g7) left the modal
// max-width literals as the sheet's largest px tail:
// sixty-two declarations on thirteen distinct widths,
// with no modal-width token to ride and no breakpoint
// token borrowed across meaning. This slice names those
// rendered widths --modal-w-<px>, each defined once in
// :root beside the breakpoint registry and never
// redefined for dark or print, so the dashboard
// consumer slice rides them at the identical value in
// either theme. The 480px briefing-slip width is not a
// modal and stays unnamed here. Naming only: no
// consumer sheet changes, no visual change. No new
// hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dash = strip(read('dashboard.css'));

const WIDTHS = [540, 680, 720, 760, 800, 820, 840, 860,
  900, 920, 940, 960, 980];

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14h0-1: the thirteen names are defined once at exact values, never redefined', () => {
  for (const w of WIDTHS) {
    assert.deepEqual(defsOf('--modal-w-' + w), [w + 'px'], String(w));
  }
});

test('G14h0-2: each sits in width order in :root, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--bp-1150:') < at('--modal-w-540:'));
  for (let i = 1; i < WIDTHS.length; i++) {
    assert.ok(at('--modal-w-' + WIDTHS[i - 1] + ':')
      < at('--modal-w-' + WIDTHS[i] + ':'), String(WIDTHS[i]));
  }
  for (const w of WIDTHS) assert.ok(dark > at('--modal-w-' + w + ':'), String(w));
});

test('G14h0-3: the literal modal widths they will serve are still there', () => {
  // Sixty-two modal declarations on the thirteen widths,
  // plus the mef svg at the 840 step and the briefing
  // slip at its own unnamed 480.
  const decls = [...dash.matchAll(/max-width:\s*([0-9]+)px;/g)]
    .map((m) => Number(m[1]));
  assert.equal(decls.length, 64);
  assert.deepEqual([...new Set(decls)].sort((a, b) => a - b),
    [480, ...WIDTHS]);
  assert.equal(decls.filter((w) => w === 960).length, 18);
  assert.equal(decls.filter((w) => w === 480).length, 1);
});

test('G14h0-4: naming only — no sheet rides the new names yet', () => {
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const w of WIDTHS) {
      assert.ok(!txt.includes('var(--modal-w-' + w + ')'), f + ' ' + w);
    }
  }
  // No breakpoint token is borrowed for a modal width.
  assert.equal((dash.match(/var\(--bp-/g) || []).length, 0);
});

test('G14h0-5: no hex added, neighbouring registry unmoved', () => {
  for (const w of WIDTHS) {
    const line = '--modal-w-' + w + ':';
    const def = tokens.slice(tokens.indexOf(line)).split(';')[0];
    assert.equal((def.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, line);
  }
  assert.deepEqual(defsOf('--bp-800'), ['800px']);
  assert.deepEqual(defsOf('--bp-900'), ['900px']);
  assert.deepEqual(defsOf('--bp-1150'), ['1150px']);
});
