// CSS Phase 4 G14c0 — tokens print audit. The G15a print ink
// reset (statement/invoice/audit/register flow roots) carried
// duplicate light literals inside its one rule: the same light
// value spelled out for every alias token. Audit verdict: every
// reset resolves to its light root value (the two shadow resets
// to none, deliberately; the dark-only dk family to light
// neutrals), and the dark-flipped tokens with no reset belong
// to families never referenced inside these flow roots. Slice:
// duplicate print literals alias the canonical reset token in
// the same rule, which resolves on the same element to the
// identical value. No visual change, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

function blocks(css) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const defs = [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
      .map((d) => [d[1], d[2].trim()]);
    if (defs.length) out.push([m[1].replace(/\s+/g, ' ').trim(), defs]);
  }
  return out;
}
const all = blocks(tokens);
const root = new Map(all[0][1]);
const dark = new Map();
for (const [sel, defs] of all) {
  if (sel.includes('data-theme') || sel.includes('prefers-color-scheme')) {
    for (const [n, v] of defs) {
      if (!dark.has(n)) dark.set(n, new Set());
      dark.get(n).add(v);
    }
  }
}
const [printSel, printDefs] = all[all.length - 1];
const print = new Map(printDefs);

function resolve(name, scope, seen = new Set()) {
  const v = scope.get(name);
  if (v === undefined) return undefined;
  const m = v.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  if (m && !seen.has(name)) return resolve(m[1], scope, new Set([...seen, name]));
  return v;
}

test('G14c0-1: print reset census after the alias slice', () => {
  assert.ok(printSel.includes('body.printing-statement #accountStatementModal'));
  assert.equal(printDefs.length, 100);
  assert.equal(new Set(printDefs.map(([n]) => n)).size, 100);
  const hex = printDefs.filter(([, v]) => /^#[0-9a-f]{6}$/.test(v));
  const alias = printDefs.filter(([, v]) => v.startsWith('var('));
  const other = printDefs.filter(([, v]) => !/^#[0-9a-f]{6}$/.test(v) && !v.startsWith('var('));
  assert.equal(hex.length, 44);
  assert.equal(alias.length, 52);
  assert.deepEqual(other.map(([n]) => n).sort(),
    ['--bg-hover', '--border', '--elevation-1', '--shadow']);
});

test('G14c0-2: every reset resolves to its light root value', () => {
  const merged = new Map([...root, ...print]);
  for (const [n] of printDefs) {
    if (n === '--shadow' || n === '--elevation-1') {
      assert.equal(print.get(n), 'none', `${n} deliberately reset to none`);
    } else if (!root.has(n)) {
      assert.ok(n.startsWith('--dk-'), `${n} is dark-only, reset to a light neutral`);
      assert.match(resolve(n, merged), /^#[0-9a-f]{6}$/);
    } else {
      assert.equal(resolve(n, merged), resolve(n, root),
        `${n} print value is its light root value`);
    }
  }
});

test('G14c0-3: no duplicate light literal remains in the reset', () => {
  const byValue = new Map();
  for (const [n, v] of printDefs) {
    if (/^#[0-9a-f]{6}$/.test(v)) {
      if (!byValue.has(v)) byValue.set(v, []);
      byValue.get(v).push(n);
    }
  }
  for (const [v, ns] of byValue) {
    assert.equal(ns.length, 1, `${v} spelled once, on ${ns.join(', ')}`);
  }
  // Every alias target is itself reset in the same rule, or a
  // frozen token that never flips, so same-element resolution
  // cannot pick up a dark value.
  for (const [n, v] of printDefs) {
    const m = v.match(/^var\(\s*(--[\w-]+)\s*\)$/);
    if (m) {
      assert.ok(print.has(m[1]) || !dark.has(m[1]),
        `${n} aliases ${m[1]}, reset here or never flipping`);
    }
  }
});

test('G14c0-4: dark-flipped tokens without a reset are other families', () => {
  const missing = [];
  for (const [n, values] of dark) {
    const light = resolve(n, root);
    const flipped = [...values].some(
      (v) => resolve(n, new Map([...root, [n, v]])) !== light);
    if (flipped && !print.has(n)) missing.push(n);
  }
  assert.equal(missing.length, 44);
  for (const n of missing) {
    assert.match(n, /^--(qc|fm-hud|roster|mohalla)-|^--ds-(focus-ring|strip-amber)$/,
      `${n} belongs to a family outside the print flow roots`);
  }
});

test('G14c0-5: hex census moves, distinct colours do not', () => {
  const hexes = tokens.match(/#[0-9a-f]{6}\b/g) || [];
  // G14i0 re-pin: fourteen styles hues named in
  // :root at exact values (258 -> 272, 145 -> 159).
  assert.equal(hexes.length, 349 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  assert.equal(new Set(hexes).size, 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  for (const flow of ['printing-receipt', 'printing-batch', 'printing-reminder', 'printing-thermal']) {
    assert.ok(!printSel.includes(flow), `${flow} stays outside the reset`);
  }
});
