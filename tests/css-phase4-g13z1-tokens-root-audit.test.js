// CSS Phase 4 G13z1 — tokens root audit (tokens.css only).
// Root duplicate-group audit after the dark alias slices
// closed: 45 duplicate groups over 112 root members. Most
// are cross-scale dimensions sharing a px step (text, space,
// radius, border — aliasing would couple unrelated scales)
// or hex groups pairing a frozen member with a flipping
// one. One safe family remains: thirteen root tokens whose
// light literal duplicates a canonical token exactly and
// which carry their own dark override in both dark blocks
// (plus a print reset, or a frozen canonical target), so
// aliasing the root value cannot move any dark or print
// value. Those thirteen now alias their canonical token in
// :root. No distinct colour is added or removed; the
// remaining eleven root hex duplicate groups are
// frozen/flipping or cross-family semantic pairs and
// stay literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const ALIASED = [
  ['--ds-warning-bg', '--color-warning-bg'],
  ['--ds-danger-border', '--color-danger-light'],
  ['--ds-border', '--color-slate-300'],
  ['--ds-canvas', '--color-neutral-100'],
  ['--ds-card', '--color-neutral-0'],
  ['--ds-nested', '--color-slate-50'],
  ['--ds-input-border', '--color-slate-300'],
  ['--ds-label', '--color-slate-600'],
  ['--ds-divider', '--color-slate-100'],
  ['--qc-emerald-text', '--color-emerald-dark'],
  ['--mohalla-band-high', '--color-emerald'],
  ['--bg-card', '--color-neutral-0'],
  ['--bg-surface', '--color-neutral-0'],
];

const darkAt = tokens.indexOf('[data-theme="dark"]');
const prefersAt = tokens.indexOf('@media (prefers-color-scheme: dark)');
const printAt = tokens.indexOf('@media print');
const rootSeg = tokens.slice(0, darkAt);
const darkSeg = tokens.slice(darkAt, prefersAt);
const prefersSeg = tokens.slice(prefersAt, printAt);
const printSeg = tokens.slice(printAt);

test('G13z1-1: the thirteen root tokens alias their canonical token in :root', () => {
  for (const [name, target] of ALIASED) {
    const decl = name + ': var(' + target + ');';
    assert.ok(rootSeg.includes(decl), 'root ' + decl);
    // Canonical target is itself defined in :root, before
    // the alias that reads it.
    assert.ok(rootSeg.indexOf(target + ':') < rootSeg.indexOf(decl),
      target + ' defined before ' + name);
  }
});

test('G13z1-2: every aliased token keeps its own dark override in both blocks', () => {
  for (const [name] of ALIASED) {
    assert.ok(darkSeg.includes(name + ':'), 'dark ' + name);
    assert.ok(prefersSeg.includes(name + ':'), 'prefers ' + name);
  }
});

test('G13z1-3: print safety — reset present or canonical target frozen', () => {
  for (const [name, target] of ALIASED) {
    const hasPrintReset = printSeg.includes(name + ':');
    // A frozen target is never redefined for dark or print,
    // so the root alias computes the same value everywhere.
    const targetFrozen = !darkSeg.includes(target + ':')
      && !prefersSeg.includes(target + ':')
      && !printSeg.includes(target + ':');
    assert.ok(hasPrintReset || targetFrozen,
      name + ' print reset or frozen ' + target);
  }
});

test('G13z1-4: root alias census and hex census move together', () => {
  const rootAliases = [...rootSeg.matchAll(/--[a-z0-9-]+:\s*var\(/g)].length;
  // Forty root aliases before this slice, plus thirteen.
  assert.equal(rootAliases, 53);
  const hexes = tokens.match(/#[0-9a-f]{6}\b/g) || [];
  // G14c0 re-pin: print-reset duplicate literals alias their
  // canonical reset token, 29 fewer hex spellings.
  // G14i0 re-pin: fourteen styles hues named in
  // :root at exact values (258 -> 272, 145 -> 159).
  assert.equal(hexes.length, 349 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  assert.equal(new Set(hexes).size, 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
});

test('G13z1-5: remaining root hex duplicates are the frozen/flipping pairs', () => {
  const rootDefs = [...rootSeg.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const hexDefs = rootDefs.filter(([, v]) => /^#[0-9a-f]{6}$/.test(v));
  const byHex = new Map();
  for (const [n, v] of hexDefs) byHex.set(v, [...(byHex.get(v) || []), n]);
  const dupGroups = [...byHex.values()].filter((ns) => ns.length > 1);
  assert.equal(dupGroups.length, 11);
  // The exact remaining groups: frozen/flipping pairs
  // (td-risk, phs, small-slate-frozen), cross-family
  // semantic pairs (roster active pills against qc text,
  // shadow colours), and groups with no canonical target.
  // None aliases safely without coupling unrelated
  // families or moving a frozen dark value.
  assert.deepEqual(
    dupGroups.map((ns) => [...ns].sort().join(' ')).sort(),
    [
      '--dash-shadow --small-shadow-router',
      '--color-slate-500 --small-slate-frozen',
      '--dash-accent-installation-dark --qc-chip-full-border',
      '--mohalla-band-low --qc-high-border --td-risk-critical',
      '--ds-strip-amber --mohalla-band-mid --qc-amber-strong-border --td-risk-moderate',
      '--phs-dues-zero-bg --qc-mint-bg',
      '--phs-dues-zero-border --qc-mint-border',
      '--qc-amber-strong-text --td-risk-moderate-deep',
      '--qc-mint-strong-text --roster-all-active',
      '--qc-purple-text --roster-waada-active',
      '--roster-kist-active --roster-teal-800',
    ].sort());
});
