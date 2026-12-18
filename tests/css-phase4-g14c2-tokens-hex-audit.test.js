// CSS Phase 4 G14c2 — tokens hex audit (close).
// Every hex spelling left in tokens.css is accounted for:
// the root block carries the light palette, both dark
// blocks carry the same dark literals, and the print
// reset restates light values. No block outside the root
// repeats a colour, and the root duplicate groups that
// remain pair a flipping member (its own dark override)
// with a frozen one (same value in dark), so aliasing
// either direction would either move a dark value or
// couple two unrelated component families that merely
// share a colour today. The lane closes with this pin;
// a future slice needs a new candidate definition, such
// as naming a canonical palette token for a group.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const clean = strip(read('tokens.css'));

const blocks = [];
for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const defs = [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
    .map((d) => [d[1], d[2].trim()]);
  if (defs.length) blocks.push(defs);
}
const hexDefs = (i) => blocks[i].filter(([, v]) => /^#[0-9a-f]{6}$/.test(v));
const byName = new Map();
blocks.forEach((defs, i) => {
  for (const [n, v] of defs) {
    if (!byName.has(n)) byName.set(n, {});
    byName.get(n)[i] = v;
  }
});

test('G14c2-1: hex census by block adds up', () => {
  // Root light palette, dark-attribute, dark-media, two
  // single-token blocks, print reset.
  // G14i0 re-pin: fourteen styles hues named in the
  // root block at exact values, root-only, so the
  // root hex count, census and distinct colours
  // each grow by fourteen.
  // CT1 re-pin: contrast blocks are alias-only, so
  // their hex counts are zero and totals unmoved.
  assert.deepEqual(blocks.map((_, i) => hexDefs(i).length),
    [229 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, 38, 38, 0, 0, 0, 0, 0, 44]);
  const hexes = clean.match(/#[0-9a-fA-F]{6}\b/g) || [];
  assert.equal(hexes.length, 349 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  assert.equal(new Set(hexes).size, 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  // One spelling per colour: lowercase six-digit only,
  // no short or alpha hex anywhere in the sheet.
  assert.equal(hexes.filter((h) => h !== h.toLowerCase()).length, 0);
  assert.equal((clean.match(/#[0-9a-fA-F]{3}\b/g) || []).length, 0);
  assert.equal((clean.match(/#[0-9a-fA-F]{8}\b/g) || []).length, 0);
});

test('G14c2-2: no block outside the root repeats a colour', () => {
  for (const i of [1, 2, 8]) {
    const values = hexDefs(i).map(([, v]) => v);
    assert.equal(new Set(values).size, values.length, `block ${i}`);
  }
  // Both dark paths spell the identical literal set.
  assert.deepEqual(
    hexDefs(1).map(([, v]) => v).sort(),
    hexDefs(2).map(([, v]) => v).sort());
  // Dark introduces colours the light palette does not
  // carry; the print reset only restates light colours.
  const rootColours = new Set(hexDefs(0).map(([, v]) => v));
  const darkColours = new Set(hexDefs(1).map(([, v]) => v));
  assert.equal([...darkColours].filter((v) => !rootColours.has(v)).length, 21);
  assert.equal(hexDefs(5).filter(([, v]) => !rootColours.has(v)).length, 0);
  assert.equal(rootColours.size, 215 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */); // G14i0: fourteen new root colours
});

test('G14c2-3: the eleven root duplicate groups are exact', () => {
  const byHex = new Map();
  for (const [n, v] of hexDefs(0)) {
    byHex.set(v, [...(byHex.get(v) || []), n]);
  }
  const groups = [...byHex.entries()]
    .filter(([, ns]) => ns.length > 1)
    .sort(([a], [b]) => a.localeCompare(b));
  assert.deepEqual(groups, [
    ['#065f46', ['--qc-mint-strong-text', '--roster-all-active']],
    ['#115e59', ['--roster-teal-800', '--roster-kist-active']],
    ['#16342b', ['--dash-shadow', '--small-shadow-router']],
    ['#64748b', ['--color-slate-500', '--small-slate-frozen']],
    ['#6d28d9', ['--qc-purple-text', '--roster-waada-active']],
    ['#6ee7b7', ['--qc-chip-full-border', '--dash-accent-installation-dark']],
    ['#a7f3d0', ['--phs-dues-zero-border', '--qc-mint-border']],
    ['#d97706', ['--qc-amber-strong-text', '--td-risk-moderate-deep']],
    ['#ecfdf5', ['--phs-dues-zero-bg', '--qc-mint-bg']],
    ['#ef4444', ['--qc-high-border', '--mohalla-band-low', '--td-risk-critical']],
    ['#f59e0b', ['--qc-amber-strong-border', '--ds-strip-amber',
      '--mohalla-band-mid', '--td-risk-moderate']],
  ]);
});

test('G14c2-4: each group pairs flipping with frozen members', () => {
  // Flipping: a dark override whose value differs from
  // the light literal. Frozen: no dark override, or a
  // dark literal restating the light value. Aliasing a
  // frozen member to a flipping one would move its dark
  // value; aliasing the other way couples unrelated
  // families, so every group stays literal by design.
  const byHex = new Map();
  for (const [n, v] of hexDefs(0)) {
    byHex.set(v, [...(byHex.get(v) || []), n]);
  }
  let flipping = 0;
  let frozen = 0;
  for (const [value, ns] of byHex) {
    if (ns.length < 2) continue;
    const kinds = ns.map((n) => {
      const dark = byName.get(n)[1];
      return dark !== undefined && dark !== value ? 'flip' : 'frozen';
    });
    flipping += kinds.filter((k) => k === 'flip').length;
    frozen += kinds.filter((k) => k === 'frozen').length;
    // The shadow pair is the one group frozen on both
    // sides; every other group mixes the two kinds.
    if (value === '#16342b') {
      assert.deepEqual(kinds, ['frozen', 'frozen']);
    } else {
      assert.ok(kinds.includes('flip') && kinds.includes('frozen'), value);
    }
  }
  assert.equal(flipping, 13);
  assert.equal(frozen, 12);
});

test('G14c2-5: dark and print literals are load-bearing', () => {
  // Every dark hex differs from its own root value except
  // the six explicitly frozen tokens, whose dark literal
  // restates the light value so a later root retune
  // cannot silently move their dark rendering.
  const frozenDark = hexDefs(1)
    .filter(([n, v]) => byName.get(n)[0] === v)
    .map(([n]) => n)
    .sort();
  assert.deepEqual(frozenDark, [
    '--ds-strip-blue', '--ds-strip-purple', '--phs-label',
    '--roster-all-active', '--roster-kist-active',
    '--roster-waada-active',
  ]);
  // Every print hex restates a light value: either the
  // token's own root literal or the root literal of the
  // token it aliases in the root block.
  for (const [n, v] of hexDefs(5)) {
    const root = byName.get(n)[0];
    const alias = /^var\((--[\w-]+)\)$/.exec(root || '');
    const light = alias ? byName.get(alias[1])[0] : root;
    assert.equal(v, light, n);
  }
});
