// CSS Phase 4 G13y7 — tokens alias close (tokens.css only).
// Final dark slice: the danger-strong/qc-high pair and the
// five data-theme-only tokens. --qc-high-border now aliases
// --ds-danger-strong in both dark blocks; the mohalla band
// trio and --qc-purple-border alias the canonical dark
// tokens they always duplicated; and those five tokens
// (bands, purple border, card shadow) are mirrored into the
// prefers-color-scheme block, so a system-dark phone without
// the data-theme attribute gets the same dark band/border/
// shadow values instead of the light ones. Root light values
// are untouched and no distinct colour is added or removed.
// After this slice the dark duplicate-value census is zero
// in both dark blocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--qc-high-border', '--ds-danger-strong'],
  ['--mohalla-band-low', '--ds-danger-strong'],
  ['--mohalla-band-mid', '--color-pending'],
  ['--mohalla-band-high', '--dk-accent'],
  ['--qc-purple-border', '--ds-strip-purple'],
];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13y7-1: the five close tokens alias their canonical token in both dark blocks', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(darkSeg.includes(decl), 'dark ' + decl);
    assert.ok(prefersSeg.includes(decl), 'prefers ' + decl);
    assert.equal(tokens.split(decl).length - 1, 2, decl);
  }
});

test('G13y7-2: card shadow is mirrored into the prefers block', () => {
  const decl = '--mohalla-card-shadow: 0 3px 10px rgba(0, 0, 0, .35);';
  assert.ok(darkSeg.includes(decl), 'dark shadow');
  assert.ok(prefersSeg.includes(decl), 'prefers shadow');
  assert.equal(tokens.split(decl).length - 1, 2, decl);
});

test('G13y7-3: canonical targets are defined in both dark blocks, root light untouched', () => {
  for (const target of new Set(ALIASED.map(([, t]) => t))) {
    assert.ok(darkSeg.includes(target + ':'), 'dark ' + target);
    assert.ok(prefersSeg.includes(target + ':'), 'prefers ' + target);
  }
  for (const [name, target] of ALIASED) {
    const m = rootSeg.match(new RegExp(name + ':\\s*([^;]+);'));
    assert.ok(m, name);
    assert.notEqual(m[1].trim(), 'var(' + target + ')', name + ' root is not the dark alias');
  }
});

test('G13y7-4: no print reset for the five, danger-strong reset stays explicit', () => {
  for (const [name] of ALIASED) {
    assert.ok(!printSeg.includes(name + ':'), 'print ' + name);
  }
  assert.ok(!printSeg.includes('--mohalla-card-shadow:'), 'print shadow');
  assert.ok(printSeg.includes('--ds-danger-strong:'), 'print danger-strong');
});

test('G13y7-5: dark alias census closes, duplicate values exhausted', () => {
  const darkAliases = [...darkSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  const prefersAliases = [...prefersSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // Seventy-four after the surface slice (G13y2), plus the
  // five close aliases in each dark block.
  assert.equal(darkAliases, 79);
  assert.equal(prefersAliases, 160); // CT1: prefers segment now also holds the three contrast blocks
  // No literal value is defined twice inside either dark
  // block any more.
  for (const seg of [darkSeg, prefersSeg]) {
    const vals = [...seg.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)]
      .map((m) => m[2].trim().toLowerCase())
      .filter((v) => !v.startsWith('var('));
    assert.equal(new Set(vals).size, vals.length);
  }
  // The one remaining danger literal is the canonical target.
  assert.ok(darkSeg.includes('--ds-danger-strong: #'));
  assert.ok(prefersSeg.includes('--ds-danger-strong: #'));
});
