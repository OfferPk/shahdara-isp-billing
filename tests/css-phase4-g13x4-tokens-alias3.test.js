// CSS Phase 4 G13x4 — tokens alias 3 (tokens.css only).
// Colour-target QC/roster/fm-hud dark slice: the info,
// warning, danger, brand-soft and slate duplicate groups
// had dark values derived by reusing the canonical colour
// tokens verbatim, so the twenty tokens below now alias
// their colour token in both dark blocks (data-theme and
// prefers-color-scheme), the same pattern as G13w5/G13x1.
// Computed values are unchanged. None of the twenty has a
// print reset; the targets keep their explicit print
// resets, and an alias computed on the root keeps the
// dark value inside the print modal exactly as the old
// literal did, so print rendering is unchanged too.
// Tail: DS/surface duplicate groups and the five
// data-theme-only tokens stay for a later slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--qc-blue-bg', '--color-info-bg'],
  ['--qc-indigo-bg', '--color-info-bg'],
  ['--qc-blue-text', '--color-info-strong'],
  ['--qc-low-text', '--color-info-strong'],
  ['--qc-indigo-text', '--color-info-strong'],
  ['--qc-purple-text', '--color-info-strong'],
  ['--roster-sky-900', '--color-info-strong'],
  ['--qc-amber-bg', '--color-warning-bg'],
  ['--qc-amber-soft-bg', '--color-warning-bg'],
  ['--fm-hud-amber-mid', '--color-warning-bg'],
  ['--qc-amber-text', '--color-warning'],
  ['--qc-amber-strong-text', '--color-warning'],
  ['--fm-hud-amber-label', '--color-warning'],
  ['--fm-hud-amber-sub', '--color-warning'],
  ['--qc-rose-bg', '--color-danger-bg'],
  ['--qc-rose-text', '--color-danger'],
  ['--qc-rose-strong-text', '--color-danger'],
  ['--qc-mint-bg', '--color-brand-soft'],
  ['--roster-teal-50', '--color-brand-soft'],
  ['--roster-slate-800', '--color-slate-100'],
];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13x4-1: twenty QC/roster/fm-hud dark tokens alias their colour token in both dark blocks', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(darkSeg.includes(decl), 'dark ' + decl);
    assert.ok(prefersSeg.includes(decl), 'prefers ' + decl);
    assert.equal(tokens.split(decl).length - 1, 2, decl);
  }
});

test('G13x4-2: colour targets are defined in both dark blocks', () => {
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(darkSeg.includes(target + ':'), 'dark ' + target);
    assert.ok(prefersSeg.includes(target + ':'), 'prefers ' + target);
  }
});

test('G13x4-3: root light values are untouched literals', () => {
  for (const [name] of ALIASED) {
    const m = rootSeg.match(new RegExp(name + ':\\s*([^;]+);'));
    assert.ok(m, name);
    assert.ok(!m[1].trim().startsWith('var(--color-'), name);
  }
});

test('G13x4-4: no print reset for the aliased tokens, targets keep theirs', () => {
  for (const [name] of ALIASED) {
    assert.ok(!printSeg.includes(name + ':'), 'print ' + name);
  }
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(printSeg.includes(target + ':'), 'print target ' + target);
  }
});

test('G13x4-5: dark alias census after the colour-target slice', () => {
  const darkAliases = [...darkSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  const prefersAliases = [...prefersSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // Elevation alias, twelve DS aliases (G13w5), thirteen
  // QC/roster/fm-hud dk aliases (G13x1), twenty colour
  // aliases (this slice), twelve DS canonical aliases
  // (G13x9 re-pin).
  // G13y2 re-pin: sixteen surface dark tokens alias their
  // canonical token in both dark blocks.
  // G13y7 re-pin: the five close tokens (qc-high, mohalla
  // bands, qc purple border) alias their canonical token
  // in both dark blocks.
  assert.equal(darkAliases, 79);
  assert.equal(prefersAliases, 160); // CT1: prefers segment now also holds the three contrast blocks
});
