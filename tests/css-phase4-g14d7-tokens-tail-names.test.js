// CSS Phase 4 G14d7 — tokens tail names.
// The components tail slice (G14d4) accounted for the
// sheet's last literals but could not retire three of
// them for want of exact tokens, disclosed in that
// lane's PR body as a tokens.css naming call: the sole
// literal z step between the nav and modal tokens, the
// mono stack three rules share, and the overheads
// banner amber shadow whose same-hue token flips in
// dark. This slice names those rendered values
// --z-1055, --font-mono and --qc-amber-shadow-2-8, each
// defined once in :root and never redefined for dark
// or print, so the components consumer slice rides
// them at the identical value in either theme. Naming
// only: no consumer sheet changes here, no visual
// change. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14d7-1: the three names are defined once at exact values, never redefined', () => {
  assert.deepEqual(defsOf('--z-1055'), ['1055']);
  assert.deepEqual(defsOf('--font-mono'),
    ['ui-monospace, SFMono-Regular, Menlo, monospace']);
  assert.deepEqual(defsOf('--qc-amber-shadow-2-8'),
    ['0 2px 8px rgba(217, 119, 6, 0.08)']);
});

test('G14d7-2: the neighbouring scales are unmoved', () => {
  for (const [name, value] of [
    ['--z-nav', '1050'], ['--z-modal', '1060'],
    ['--z-toast', '1090'], ['--z-sticky', '200'],
    ['--z-1030', '1030'],
    ['--font-sans',
      '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif'],
    ['--font-urdu', '"Noto Nastaliq Urdu", "Noto Naskh Arabic", serif'],
  ]) {
    assert.deepEqual(defsOf(name), [value], name);
  }
  // The amber hue token still flips in both dark blocks,
  // which is why the shadow token is frozen separately.
  assert.equal(defsOf('--qc-amber-strong-text').length, 3);
});

test('G14d7-3: each sits with its family in :root, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--font-mono:') > at('--font-urdu:'));
  assert.ok(at('--qc-amber-shadow-2-8:') > at('--qc-amber-strong-text:')
    && at('--qc-collect-from:') > at('--qc-amber-shadow-2-8:'));
  assert.ok(at('--z-1055: 1055;') > at('--z-1030: 1030;')
    && at('--radius-none:') > at('--z-1055: 1055;'));
  for (const n of ['--font-mono:', '--qc-amber-shadow-2-8:', '--z-1055:']) {
    assert.ok(dark > at(n), n);
  }
});

test('G14d7-4: naming only — no sheet rides the new names yet', () => {
  // G14d9 re-pin: components now rides all three names at
  // the five literal sites; other sheets still do not.
  const comp = strip(read('components.css'));
  assert.equal((comp.match(/var\(--z-1055\)/g) || []).length, 1);
  assert.equal((comp.match(/var\(--font-mono\)/g) || []).length, 4); // Slot5 re-pin item30 placeholder strip mono (2026-12-18).
  assert.equal(
    (comp.match(/var\(--qc-amber-shadow-2-8\)/g) || []).length, 1);
  for (const f of ['dashboard.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const n of ['--z-1055', '--font-mono', '--qc-amber-shadow-2-8']) {
      assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
    }
  }
  // G14e0 re-pin: nav profile sheet rides --z-1055 once;
  // its mono stacks do not match --font-mono exactly.
  // G14e8 re-pin: customer-import rides --font-mono once
  // (its textarea stack equalled the token exactly).
  const ci = strip(read('customer-import.css'));
  assert.equal((ci.match(/var\(--font-mono\)/g) || []).length, 1);
  const nav = strip(read('nav.css'));
  assert.equal((nav.match(/var\(--z-1055\)/g) || []).length, 1);
  for (const n of ['--font-mono', '--qc-amber-shadow-2-8']) {
    assert.ok(!nav.includes('var(' + n + ')'), 'nav.css ' + n);
  }
});

test('G14d7-5: the literal sites they will serve are still there, no hex added', () => {
  const comp = strip(read('components.css'));
  // G14d9 re-pin: the literal sites now ride the tokens.
  assert.equal((comp.match(/z-index\s*:\s*1055;/g) || []).length, 0);
  assert.equal((comp.match(
    /font-family: ui-monospace, SFMono-Regular, Menlo, monospace;/g)
    || []).length, 0);
  assert.ok(!comp.includes(
    'box-shadow: 0 2px 8px rgba(217,119,6,0.08);'));
  assert.equal((comp.match(/rgba\(/g) || []).length, 0);
  for (const line of ['--z-1055: 1055;',
    '--font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;',
    '--qc-amber-shadow-2-8: 0 2px 8px rgba(217, 119, 6, 0.08);']) {
    assert.equal((line.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  }
});
