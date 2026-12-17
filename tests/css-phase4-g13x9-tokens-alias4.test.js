// CSS Phase 4 G13x9 — tokens alias 4 (tokens.css only).
// DS dark slice: the remaining DS dark literals that were
// derived by reusing a canonical colour/line token verbatim
// now alias that token in both dark blocks (data-theme and
// prefers-color-scheme), the same pattern as
// G13w5/G13x1/G13x4. Computed values are unchanged. Eleven
// of the twelve keep their explicit print resets; the strip
// amber has none, and its alias computed on the root keeps
// the dark value inside the print modal exactly as the old
// literal did, so print rendering is unchanged too.
// Danger-strong and the blue/purple strip values stay
// literal: no canonical target, frozen light values.
// Tail: surface-family duplicate groups and the five
// data-theme-only tokens stay for a later slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--ds-brand', '--color-brand-500'],
  ['--ds-brand-hover', '--color-brand-dark'],
  ['--ds-brand-soft', '--color-brand-soft'],
  ['--ds-success-bg', '--color-brand-soft'],
  ['--ds-warning', '--color-warning'],
  ['--ds-warning-bg', '--color-warning-bg'],
  ['--ds-danger', '--color-danger'],
  ['--ds-danger-bg', '--color-danger-bg'],
  ['--ds-line', '--line'],
  ['--ds-footer-good', '--color-brand-soft'],
  ['--ds-footer-bad', '--color-danger-bg'],
  ['--ds-strip-amber', '--color-pending'],
];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13x9-1: twelve DS dark tokens alias their canonical token in both dark blocks', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(darkSeg.includes(decl), 'dark ' + decl);
    assert.ok(prefersSeg.includes(decl), 'prefers ' + decl);
    // G13z1 re-pin: --ds-warning-bg also aliases the same
    // canonical token in :root, so its declaration appears
    // three times; the other eleven stay dark-only.
    // G14c0 re-pin: the print ink reset aliases it too, so
    // the declaration now appears four times.
    assert.equal(tokens.split(decl).length - 1,
      name === '--ds-warning-bg' ? 4 : 2, decl);
  }
});

test('G13x9-2: canonical targets are defined in both dark blocks', () => {
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(darkSeg.includes(target + ':'), 'dark ' + target);
    assert.ok(prefersSeg.includes(target + ':'), 'prefers ' + target);
  }
});

test('G13x9-3: root light values are untouched literals', () => {
  for (const [name, target] of ALIASED) {
    const m = rootSeg.match(new RegExp(name + ':\\s*([^;]+);'));
    assert.ok(m, name);
    // G13z1 re-pin: --ds-warning-bg root now aliases its
    // canonical token at the identical light value; the
    // other eleven root values stay literals.
    if (name === '--ds-warning-bg') {
      assert.equal(m[1].trim(), 'var(' + target + ')', name + ' root alias');
    } else {
      assert.ok(m[1].trim().startsWith('#'), name + ' root stays a literal');
    }
  }
});

test('G13x9-4: print resets stay explicit, strip amber has none', () => {
  for (const [name] of ALIASED) {
    if (name === '--ds-strip-amber') {
      assert.ok(!printSeg.includes(name + ':'), 'print ' + name);
    } else {
      assert.ok(printSeg.includes(name + ':'), 'print ' + name);
    }
  }
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(printSeg.includes(target + ':'), 'print target ' + target);
  }
});

test('G13x9-5: dark alias census after the DS slice, frozen DS literals stay', () => {
  const darkAliases = [...darkSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  const prefersAliases = [...prefersSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // Elevation alias, twelve DS dk aliases (G13w5), thirteen
  // QC/roster/fm-hud dk aliases (G13x1), twenty colour
  // aliases (G13x4), twelve DS canonical aliases (this slice).
  // G13y2 re-pin: sixteen surface dark tokens alias their
  // canonical token in both dark blocks.
  // G13y7 re-pin: the five close tokens (qc-high, mohalla
  // bands, qc purple border) alias their canonical token
  // in both dark blocks.
  assert.equal(darkAliases, 79);
  assert.equal(prefersAliases, 160); // CT1: prefers segment now also holds the three contrast blocks
  // No canonical target / frozen light: still literal in dark.
  assert.ok(darkSeg.includes('--ds-danger-strong: #'));
  assert.ok(darkSeg.includes('--ds-strip-blue: #'));
  assert.ok(darkSeg.includes('--ds-strip-purple: #'));
});
