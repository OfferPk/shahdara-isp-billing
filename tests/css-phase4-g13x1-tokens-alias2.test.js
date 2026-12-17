// CSS Phase 4 G13x1 — tokens alias 2 (tokens.css only).
// QC/roster/fm-hud dark slice, dk-target group: the QC
// border set, the roster teal border, and the mint/collect
// text set had dark values derived by reusing the dk dark
// tokens verbatim, so the thirteen tokens below now alias
// their dk token in both dark blocks (data-theme and
// prefers-color-scheme), the same pattern as G13w5.
// Computed values are unchanged. None of these tokens has
// a print reset, so no print entry is needed; the frozen
// roster active pills keep their light values untouched.
// Tail: the colour-target duplicates (info, warning,
// danger, brand-soft, slate) alias in G13x4.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--qc-blue-border', '--dk-line'],
  ['--qc-amber-border', '--dk-line'],
  ['--qc-amber-strong-border', '--dk-line'],
  ['--qc-low-border', '--dk-line'],
  ['--qc-mint-border', '--dk-line'],
  ['--qc-chip-full-border', '--dk-line'],
  ['--qc-rose-border', '--dk-line'],
  ['--roster-teal-200', '--dk-line'],
  ['--qc-collect-from', '--dk-accent'],
  ['--qc-mint-strong-text', '--dk-accent'],
  ['--qc-emerald-text', '--dk-accent'],
  ['--fm-hud-mint-sub', '--dk-accent'],
  ['--roster-teal-800', '--dk-accent'],
];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13x1-1: thirteen QC/roster/fm-hud dark tokens alias their dk token in both dark blocks', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(darkSeg.includes(decl), 'dark ' + decl);
    assert.ok(prefersSeg.includes(decl), 'prefers ' + decl);
    assert.equal(tokens.split(decl).length - 1, 2, decl);
  }
});

test('G13x1-2: dk targets are defined in both dark blocks', () => {
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(darkSeg.includes(target + ':'), 'dark ' + target);
    assert.ok(prefersSeg.includes(target + ':'), 'prefers ' + target);
  }
});

test('G13x1-3: root light values are untouched literals', () => {
  for (const [name] of ALIASED) {
    const m = rootSeg.match(new RegExp(name + ':\\s*([^;]+);'));
    assert.ok(m, name);
    assert.ok(!m[1].trim().startsWith('var(--dk-'), name);
  }
});

test('G13x1-4: no print reset exists or is needed for the aliased tokens', () => {
  for (const [name] of ALIASED) {
    assert.ok(!printSeg.includes(name + ':'), 'print ' + name);
  }
  // Frozen roster active pills keep light values in dark.
  assert.ok(darkSeg.includes('--roster-all-active:'));
  assert.ok(!tokens.includes('--roster-all-active: var('));
});

test('G13x1-5: dark alias census after the QC/roster/fm-hud slice', () => {
  const darkAliases = [...darkSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  const prefersAliases = [...prefersSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // Elevation alias, twelve DS aliases (G13w5), thirteen
  // QC/roster/fm-hud aliases (this slice), twenty colour
  // aliases (G13x4 re-pin), twelve DS canonical aliases
  // (G13x9 re-pin).
  // G13y2 re-pin: sixteen surface dark tokens alias their
  // canonical token in both dark blocks.
  // G13y7 re-pin: the five close tokens (qc-high, mohalla
  // bands, qc purple border) alias their canonical token
  // in both dark blocks.
  assert.equal(darkAliases, 79);
  assert.equal(prefersAliases, 160); // CT1: prefers segment now also holds the three contrast blocks
});
