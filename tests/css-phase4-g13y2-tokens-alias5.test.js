// CSS Phase 4 G13y2 — tokens alias 5 (tokens.css only).
// Surface-family dark slice: the surface/bg/qc surface
// literals that duplicated the dk dark surface set (or the
// slate / surface-soft canonical) now alias that token in
// both dark blocks (data-theme and prefers-color-scheme),
// the same pattern as G13w5/G13x1/G13x4/G13x9. Computed
// values are unchanged. Thirteen of the sixteen keep their
// explicit print resets; the three qc surface tints have
// none, and their alias computed on the root keeps the dark
// value inside the print modal exactly as the old literal
// did, so print rendering is unchanged too.
// Tail: the danger-strong/qc-high pair and the five
// data-theme-only tokens (mohalla bands, mohalla card
// shadow, qc purple border) stay for a later close slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--surface', '--dk-bg'],
  ['--modal-surface', '--dk-bg'],
  ['--ink', '--dk-ink'],
  ['--qc-low-bg', '--dk-surface'],
  ['--qc-scroll-tint', '--dk-surface'],
  ['--qc-purple-bg', '--dk-surface-2'],
  ['--bg-card', '--color-slate-100'],
  ['--bg-soft', '--surface-soft'],
  ['--bg-surface', '--color-slate-100'],
  ['--line-strong', '--dk-line'],
  ['--surface-2', '--dk-surface-2'],
  ['--surface-alt', '--surface-soft'],
  ['--surface-bg-subtle', '--dk-surface'],
  ['--surface-muted', '--surface-soft'],
  ['--surface-subtle', '--surface-soft'],
  ['--surface-sunken', '--dk-bg'],
];
const NO_PRINT = ['--qc-low-bg', '--qc-scroll-tint', '--qc-purple-bg'];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13y2-1: sixteen surface dark tokens alias their canonical token in both dark blocks', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(darkSeg.includes(decl), 'dark ' + decl);
    assert.ok(prefersSeg.includes(decl), 'prefers ' + decl);
    // CT1 re-pin: surface-sunken repeats in dark contrast blocks.
    assert.equal(tokens.split(decl).length - 1, name === '--surface-sunken' ? 4 : 2, decl);
  }
});

test('G13y2-2: canonical targets are defined in both dark blocks', () => {
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(darkSeg.includes(target + ':'), 'dark ' + target);
    assert.ok(prefersSeg.includes(target + ':'), 'prefers ' + target);
  }
});

test('G13y2-3: root light values are untouched', () => {
  for (const [name, target] of ALIASED) {
    const m = rootSeg.match(new RegExp(name + ':\\s*([^;]+);'));
    assert.ok(m, name);
    assert.notEqual(m[1].trim(), 'var(' + target + ')', name + ' root is not the dark alias');
  }
});

test('G13y2-4: print resets stay explicit, qc tints have none', () => {
  for (const [name] of ALIASED) {
    if (NO_PRINT.includes(name)) {
      assert.ok(!printSeg.includes(name + ':'), 'print ' + name);
    } else {
      assert.ok(printSeg.includes(name + ':'), 'print ' + name);
    }
  }
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(printSeg.includes(target + ':'), 'print target ' + target);
  }
});

test('G13y2-5: dark alias census after the surface slice, tail literals stay', () => {
  const darkAliases = [...darkSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  const prefersAliases = [...prefersSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // Elevation alias, twelve DS dk aliases (G13w5), thirteen
  // QC/roster/fm-hud dk aliases (G13x1), twenty colour
  // aliases (G13x4), twelve DS canonical aliases (G13x9),
  // sixteen surface aliases (this slice).
  // G13y7 re-pin: the five close tokens (qc-high, mohalla
  // bands, qc purple border) alias their canonical token
  // in both dark blocks.
  assert.equal(darkAliases, 79);
  assert.equal(prefersAliases, 160); // CT1: prefers segment now also holds the three contrast blocks
  // Close-slice tail: still literal in dark.
  assert.ok(darkSeg.includes('--ds-danger-strong: #'));
  // G13y7 re-pin: the close slice aliased these three; only
  // the canonical danger-strong literal above stays.
  assert.ok(darkSeg.includes('--qc-high-border: var(--ds-danger-strong);'));
  assert.ok(darkSeg.includes('--mohalla-band-low: var(--ds-danger-strong);'));
  assert.ok(darkSeg.includes('--qc-purple-border: var(--ds-strip-purple);'));
});
