// G13p0: border width rides var(--border-width) (exactly 1px);
// exact-rule spelling updated, intent preserved.
// CSS Phase 4 G13k2 — dashboard rgba/hex audit 1
// (dashboard.css only). Census at base: 22 rgb() alpha sites,
// 2 solid rgb() sites, 2 print hex values. Token-exact audit:
// the deep-green shadow hue and the primary-action accent hues
// have no token at their exact value in either theme, and the
// dark-scoped accent hues match no dark token value either, so
// they stay literal until tokens.css names them (G13cg/G13cp
// decision, outside this lane). The one flip-safe family is
// the daily-closing info pair: its token's light value is the
// literal blue, the token flips pale in dark, so the base rule
// rides the token and a dark twin carries the literal pair —
// computed colours identical in both themes. The print
// briefing-slip ink respells to rgb()/black at the same
// values, taking the dashboard hex census to zero. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const defsOf = (t) => [...tokens.matchAll(new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim().toLowerCase());

test('G13k2-1: info token flips, so the dark twin is load-bearing', () => {
  const defs = defsOf('--color-info-strong');
  assert.equal(defs[0], '#2563eb');
  assert.ok(defs.includes('#d5e2ff'), 'dark value stays the pale tint');
});

test('G13k2-2: daily-closing base rides the token, twin keeps the literal', () => {
  assert.ok(css.includes(
    '.summary-daily-closing {\n'
    + '  background: linear-gradient(155deg, color-mix(in srgb, var(--color-info-strong) 5%, transparent), var(--surface));\n'
    + '  border-color: color-mix(in srgb, var(--color-info-strong) 22%, transparent);\n'
    + '}'));
  assert.ok(css.includes(
    '[data-theme="dark"] .summary-daily-closing {\n'
    + '  background: linear-gradient(155deg, rgb(37 99 235 / 5%), var(--surface));\n'
    + '  border-color: rgb(37 99 235 / 22%);\n'
    + '}'));
  // Twin after base, higher specificity: dark keeps the literal.
  assert.ok(css.indexOf('[data-theme="dark"] .summary-daily-closing')
    > css.indexOf('.summary-daily-closing {'));
});

test('G13k2-3: print slip ink respelled at the same values', () => {
  assert.ok(css.includes('border: var(--border-width) solid rgb(24 46 42) !important;'));
  assert.ok(css.includes('color: black !important;'));
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
});

test('G13k2-4: alpha census unchanged, hues without a token stay', () => {
  // G13k8: shadow/accent hues named in tokens.css; only the dark
  // daily-closing info twin still spells its literal pair.
  const sites = [...css.matchAll(/rgb\((\d+) (\d+) (\d+) \/ (\d+(?:\.\d+)?)%\)/g)];
  assert.equal(sites.length, 2);
  const byHue = {};
  for (const m of sites) {
    const hue = `${m[1]},${m[2]},${m[3]}`;
    (byHue[hue] ||= []).push(Number(m[4]));
  }
  for (const k of Object.keys(byHue)) byHue[k].sort((a, b) => a - b);
  assert.deepEqual(byHue, {
    '37,99,235': [5, 22],
  });
  assert.ok(!css.includes('rgba('));
});

test('G13k2-5: no token names the remaining hues exactly', () => {
  // G13k8 took the tokens.css decision: the shadow/accent hues
  // are now named there at their exact rendered values.
  for (const hex of ['#16342b', '#4da686', '#0d6ea3', '#0d9488',
    '#38bdf8', '#a78bfa']) {
    assert.ok(tokens.toLowerCase().includes(hex), hex);
  }
  // The emerald accent hue matches only a light chip-border
  // token whose dark value differs, so the dark-scoped rules
  // cannot ride it and stay literal.
  // G13x1 re-pin: the dark chip border now aliases the dk
  // line token it always duplicated; that token's dark
  // value is the same hex, so the intent is unchanged.
  assert.deepEqual(defsOf('--qc-chip-full-border'),
    ['#6ee7b7', 'var(--dk-line)', 'var(--dk-line)']);
  assert.deepEqual(defsOf('--dk-line'),
    ['#2d4a40', '#2d4a40', 'var(--color-neutral-200)']);
});
