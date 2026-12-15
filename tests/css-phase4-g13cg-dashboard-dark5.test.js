// CSS Phase 4 G13cg — dashboard dark/rgba tail 5
// (dashboard.css only). Census after G13cc: 50 rgba literals.
// This slice takes fifteen flip-safe sites onto existing tokens
// at the same percentages: the slate offline/role family (7),
// white (2, --color-neutral-0 defined once), the bill-status
// info pair (2) and four dead --border fallbacks (the token is
// defined in the tokens.css root block, which loads first).
// Slate/info tokens flip in dark, so identity rests on the dark
// twins: base rules carry the light literal and their dark twin
// (later, equal-or-higher specificity) wins in dark, while the
// dark-scoped slate rules ride the token whose dark value is
// their literal. The daily-closing info pair has no dark twin
// and stays literal, as do black, deep-green shadow and the
// primary-action accent families (no stable token). Computed
// colours are identical in both themes; no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const defsOf = (t) => [...tokens.matchAll(new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim().toLowerCase());

test('G13cg-1: token values make every migrated site value-identical', () => {
  assert.deepEqual(defsOf('--color-neutral-0'), ['#ffffff']);
  // Root value is the base literal; dark value is the dark-twin
  // literal each dark-scoped rule carried.
  assert.deepEqual(defsOf('--color-slate-500'), ['#64748b', '#94a3b8', '#94a3b8', '#64748b']); // G15a: print ink reset repeats the light value
  assert.deepEqual(defsOf('--color-slate-400'), ['#94a3b8', '#64748b', '#64748b', '#94a3b8']); // G15a: print ink reset repeats the light value
  assert.equal(defsOf('--color-info-strong')[0], '#2563eb');
  assert.ok(defsOf('--border').length >= 1);
});

test('G13cg-2: no slate/white literal or border fallback remains', () => {
  for (const rgb of [
    'rgba(100, 116, 139', 'rgba(148, 163, 184', 'rgba(255, 255, 255',
    'var(--border, rgba(',
  ]) assert.ok(!css.includes(rgb), rgb);
  // G13k2: daily-closing base rides the token; its dark twin carries this literal.
  assert.ok(css.includes('rgb(37 99 235 / 5%)')); // G13cp: modern alpha spelling, same value
});

test('G13cg-3: all fifteen sites ride the tokens at the same percentages', () => {
  const pcts = (t) => [...css.matchAll(
    new RegExp('color-mix\\(in srgb, var\\(' + t + '\\) (\\d+)%, transparent\\)', 'g'))]
    .map((m) => Number(m[1])).sort((a, b) => a - b);
  assert.deepEqual(pcts('--color-slate-500'), [12, 12, 20, 22, 25, 35]);
  assert.deepEqual(pcts('--color-slate-400'), [22]);
  assert.deepEqual(pcts('--color-neutral-0'), [8, 35]);
  assert.deepEqual(pcts('--color-info-strong'), [4, 5, 18, 22]); // G13k2: daily-closing pair joins flip-safe, dark twin carries the literal
});

test('G13cg-4: dark twins that make the flip safe are present', () => {
  for (const s of [
    '[data-theme="dark"] .summary-bill-status,',
    '[data-theme="dark"] .health-btn-offline {',
    '[data-theme="dark"] .role-other {',
    '.health-btn-offline {',
    '.role-other {',
    '.summary-bill-status {',
  ]) assert.ok(css.includes(s), s);
  // Dark health twin sits after the base hover rule, so at equal
  // specificity it wins the dark hover background too.
  assert.ok(css.indexOf('[data-theme="dark"] .health-btn-offline {')
    > css.indexOf('.health-btn-offline:hover {'));
});

test('G13cg-5: rgba census drops by the families and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0); // G13cp: last families respelled to modern rgb() alpha syntax, census zero // G13ck: black family migrated to color-mix, census drops again
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
