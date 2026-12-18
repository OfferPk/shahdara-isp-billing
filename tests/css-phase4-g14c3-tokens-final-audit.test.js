// CSS Phase 4 G14c3 — tokens final audit (close).
// Every tokens.css lane is closed: dark aliases (G13y7),
// root duplicates (G13z1), unused names (G13z6), print
// reset (G14c0) and hex groups (G14c2). This slice is the
// sheet-level close: it pins the whole-sheet census so
// any future drift in shape, value kinds, dark parity,
// duplicate categories or consumer coverage fails loudly
// instead of silently reopening a closed lane.
// Tests only; no CSS change, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

const tokens = read('tokens.css');
const clean = strip(tokens);
const blocks = [];
for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const defs = [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
    .map((d) => [d[1], d[2].trim()]);
  const other = m[2].split(';').map((x) => x.trim())
    .filter((x) => x && !x.startsWith('--'));
  blocks.push([m[1].replace(/\s+/g, ' ').trim(), defs, other]);
}
const allDefs = blocks.flatMap(([, defs]) => defs);
const names = [...new Set(allDefs.map(([n]) => n))].sort();

const kind = (v) => {
  if (/^var\(--[\w-]+\)$/.test(v)) return 'alias';
  if (/^#[0-9a-f]{6}$/.test(v)) return 'hex';
  if (v.includes('var(')) return 'composite-var';
  if (/rgba?\(/.test(v)) return 'rgb';
  if (/^-?[\d.]+(px|rem|em|%|ms|s|vh|vw)?$/.test(v)) return 'numeric';
  return 'other';
};
const kinds = (defs) => {
  const out = {};
  for (const [, v] of defs) out[kind(v)] = (out[kind(v)] || 0) + 1;
  return out;
};

test('G14c3-1: sheet shape is nine blocks, custom properties only', () => {
  // Root, the two dark paths, the two topbar-height media
  // steps and the print reset — nothing else.
  // G14d0 re-pin: --radius-2/7/11 named in :root, so the
  // root block, sheet total and distinct-name census
  // each grow by three.
  // G14d7 re-pin: --font-mono, --qc-amber-shadow-2-8 and
  // --z-1055 named in :root, so each grows by three again.
  // G14e4 re-pin: the three dashboard sans stacks named
  // in :root, so each grows by three again.
  // G14f0 re-pin: the three remaining mono stacks named
  // in :root, so each grows by three again.
  // G14f9 re-pin: the two nav spacing half-steps named
  // in :root, so each grows by two.
  // G14h0 re-pin: the thirteen dashboard modal widths
  // named in :root, so each grows by thirteen.
  // G14h3 re-pin: the three grid minimums named in
  // :root, so each grows by three.
  // G14h6 re-pin: the twelve tracking and geometry
  // names in :root, so each grows by twelve.
  // G14i0 re-pin: the fourteen styles hex names in
  // :root, so each grows by fourteen.
  // CT1 re-pin: three contrast override blocks (light,
  // dark, system-dark twin) of twenty-seven alias
  // definitions each join before the print reset; no
  // new names, so the distinct census is unmoved.
  assert.deepEqual(blocks.map(([, defs]) => defs.length),
    [515 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, 121, 121, 1, 1, 27, 27, 27, 100]);
  assert.equal(allDefs.length, 940 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nine names */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues named */);
  assert.equal(names.length, 523 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */);
  // The only non-custom declaration in the sheet is the
  // print reset's ink colour; tokens.css styles nothing.
  assert.deepEqual(blocks.flatMap(([, , other]) => other),
    ['color: var(--ink)']);
  assert.equal((clean.match(/!important/g) || []).length, 0);
  assert.deepEqual(clean.match(/@[\w-]+/g),
    ['@layer', '@layer', '@media', '@media', '@media', '@media', '@media', '@media']); // G09 layer + CT1 screen scopes
  // Definition-count spread: most names are root-only;
  // the rest flip in dark and/or reset in print.
  const counts = {};
  for (const n of names) {
    const c = allDefs.filter(([x]) => x === n).length;
    counts[c] = (counts[c] || 0) + 1;
  }
  // G14d7 re-pin: the three tail names are root-only, so
  // the single-definition count grows by three.
  // G14e4 re-pin: the three font names are root-only too,
  // so it grows by three again.
  // G14f0 re-pin: the three mono names are root-only too,
  // so it grows by three again.
  // G14f9 re-pin: the two half-steps are root-only too,
  // so it grows by two.
  // G14h0 re-pin: the thirteen modal widths are root-only
  // too, so it grows by thirteen.
  // G14h3 re-pin: the three grid minimums are root-only
  // too, so it grows by three.
  // G14h6 re-pin: the twelve tracking and geometry
  // names are root-only too, so it grows by twelve.
  // G14i0 re-pin: the fourteen hex names are root-only
  // too, so it grows by fourteen.
  // CT1 re-pin: contrast overrides add definitions to
  // existing names only, spreading the counts upward.
  assert.deepEqual(counts, { 1 /* G14i9 nav gap/size repeats named */: 372 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nine root-only names */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, 2: 20, 3: 59, 4: 45, 5: 9, 7: 18 });
});

test('G14c3-2: value-kind census accounts for every definition', () => {
  // G14d7 re-pin: --z-1055 is numeric, --font-mono is
  // other, --qc-amber-shadow-2-8 is rgb; each kind grows
  // by one in :root and in the sheet totals below.
  // G14e4 re-pin: the three sans stacks are other, so
  // that kind grows by three in :root and below.
  // G14f0 re-pin: the three mono stacks are other, so
  // that kind grows by three in :root and below.
  // G14f9 re-pin: the two half-steps are numeric, so
  // that kind grows by two in :root and below.
  // G14h0 re-pin: the thirteen modal widths are numeric,
  // so that kind grows by thirteen in :root and below.
  // G14h3 re-pin: the three grid minimums are numeric,
  // so that kind grows by three in :root and below.
  // G14h6 re-pin: the twelve tracking and geometry
  // names are numeric, so that kind grows by twelve
  // in :root and below.
  assert.deepEqual(kinds(blocks[0][1]), {
    // G14i0 re-pin: hex kind grows by fourteen in
    // :root and in the sheet totals below.
    other: 26 /* G14i9 nav gap/size repeats named */, numeric: 178 /* G14i8 nav modal tail named */ /* G14i6 four numeric names */ /* G14i7 nav shadow repeats named */ /* G14i7 nav shadow repeats named */ /* G14i5 nine numeric names */, hex: 229 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, rgb: 21,
    alias: 53, 'composite-var': 8,
  });
  for (const i of [1, 2]) {
    assert.deepEqual(kinds(blocks[i][1]),
      { hex: 38, alias: 79, rgb: 4 });
  }
  for (const i of [5, 6, 7]) {
    assert.deepEqual(kinds(blocks[i][1]), { alias: 27 });
  }
  assert.deepEqual(kinds(blocks[8][1]),
    { hex: 44, alias: 52, other: 2, rgb: 2 });
  // Sheet totals: aliases are the largest family, then
  // hex literals (the closed G14c2 census), then the
  // numeric scales.
  assert.deepEqual(kinds(allDefs), {
    other: 28 /* G14i9 nav gap/size repeats named */, numeric: 180 /* G14i8 nav modal tail named */ /* G14i6 four numeric names */ /* G14i7 nav shadow repeats named */ /* G14i7 nav shadow repeats named */ /* G14i5 nine numeric names */, hex: 349 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, rgb: 31,
    alias: 344, 'composite-var': 8, // CT1: eighty-one contrast aliases
  });
  // No short or alpha hex spelling anywhere in the sheet.
  assert.equal((clean.match(/#[0-9a-fA-F]+\b/g) || []).length, 349 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues ride */); // G14i0: fourteen named styles hues
  assert.equal(new Set(clean.match(/#[0-9a-f]{6}\b/g)).size, 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues ride */); // G14i0: fourteen new colours
});

test('G14c3-3: dark paths are identical, print stays inside root plus dk', () => {
  const rootNames = new Set(blocks[0][1].map(([n]) => n));
  const dk = ['--dk-accent', '--dk-bg', '--dk-ink', '--dk-line',
    '--dk-muted', '--dk-subtle', '--dk-surface', '--dk-surface-2'];
  // The eight dk names are the only tokens defined outside
  // the root; both dark blocks and the print reset carry
  // exactly that same outside set.
  for (const i of [1, 2, 8]) {
    assert.deepEqual(
      blocks[i][1].map(([n]) => n).filter((n) => !rootNames.has(n)).sort(),
      dk);
  }
  // Attribute-dark and media-dark define the same names
  // with the same values, so the two paths cannot drift.
  assert.deepEqual(new Map(blocks[1][1]), new Map(blocks[2][1]));
  // The two single-definition blocks are the topbar-height
  // media steps, in scale order.
  assert.deepEqual(blocks[3][1], [['--topbar-height', '58px']]);
  assert.deepEqual(blocks[4][1], [['--topbar-height', '56px']]);
  // Every var() the sheet itself reads is defined in it.
  const selfRefs = new Set(
    [...clean.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual([...selfRefs].filter((n) => !names.includes(n)), []);
});

test('G14c3-4: root duplicate values are closed by category', () => {
  const byValue = new Map();
  for (const [n, v] of blocks[0][1]) {
    if (!byValue.has(v)) byValue.set(v, []);
    byValue.get(v).push(n);
  }
  const dups = [...byValue.entries()].filter(([, ns]) => ns.length > 1);
  // G14d0 re-pin: --radius-2 joins the cross-scale 2px
  // group and --radius-11 pairs with the 11px text step
  // (37 -> 38 groups, 97 -> 100 members).
  // G14f9 re-pin: the half-steps join their cross-scale
  // groups (100 -> 102 members, groups unmoved).
  // G14h0 re-pin: --modal-w-800/900 pair with the
  // breakpoint steps, adding two numeric groups
  // (38 -> 40, 102 -> 106 members).
  // G14h6 re-pin: four geometry widths pair with the
  // breakpoint and grid steps, adding four numeric
  // groups (40 -> 44, 106 -> 114 members).
  // G14i5 re-pin: radius/grid steps pair cross-scale (44 -> 46 groups, 114 -> 119 members).
  assert.equal(dups.length, 49);
  assert.equal(dups.reduce((sum, [, ns]) => sum + ns.length, 0), 128);
  // Eleven hex groups (G14c2: flipping/frozen pairs),
  // twenty numeric groups (cross-scale steps sharing a
  // length, kept un-aliased so scales move independently)
  // and seven alias groups (semantic names for one target).
  const cats = {};
  const members = {};
  for (const [v, ns] of dups) {
    const c = kind(v) === 'hex' ? 'hex'
      : kind(v) === 'alias' ? 'alias' : 'numeric';
    cats[c] = (cats[c] || 0) + 1;
    members[c] = (members[c] || 0) + ns.length;
  }
  // G14h0 re-pin: numeric groups grow by two.
  // G14h6 re-pin: numeric groups grow by four.
  assert.deepEqual(cats, { hex: 11, numeric: 31 /* G14i9 nav gap/size repeats named */ /* G14i8 nav modal tail named */ /* G14i5 */, alias: 7 });
  // G14f9 re-pin: numeric members grow by two.
  // G14h0 re-pin: numeric members grow by four.
  // G14h6 re-pin: numeric members grow by eight.
  assert.deepEqual(members, { hex: 25, numeric: 78 /* G14i9 nav gap/size repeats named */ /* G14i8 nav modal tail named */ /* G14i5 */, alias: 25 });
});

test('G14c3-5: consumer census closes the sheet', () => {
  const sheets = [
    'bulk-collect.css', 'components.css', 'customer-import.css',
    'dark-contrast.css', 'dashboard.css', 'field-view.css',
    'inter-font.css', 'nav.css', 'new-customer-tag.css',
    'payments-inbox.css', 'payments-list.css', 'profile-ui.css',
    'screen-router.css', 'styles.css', 'ui-feedback.css',
    'urdu-font.css',
  ];
  const used = new Set();
  for (const txt of [...sheets.map(read), read('index.html')]) {
    for (const m of txt.matchAll(/var\(\s*(--[\w-]+)/g)) used.add(m[1]);
  }
  const selfUsed = new Set(
    [...clean.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  // 349 names have an external consumer, one is read only
  // by other tokens, and the unused names are the closed
  // G13z6 registry/scale list plus the G14d0 radius steps
  // awaiting their components consumer slice.
  // G14c6 re-pin: the nav offline banner adopted --z-nav,
  // so the used census grew by one and it leaves the list.
  // G14d3 re-pin: components rides --radius-2/7/11, so
  // the used census grows by three and they leave below.
  // G14d9 re-pin: components rides --z-1055, --font-mono
  // and --qc-amber-shadow-2-8, so used grows by three.
  // G14e6 re-pin: dashboard rides --font-system,
  // --font-system-ui and --font-system-compact, so the
  // used census grows by three and they leave below.
  // G14f2 re-pin: extended + short mono gain a consumer.
  // G14f3 re-pin: nav rides --font-mono-generic, so
  // used grows by one (extended already had a consumer).
  assert.equal(names.filter((n) => used.has(n)).length, 509 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14i5 nav unnamed steps ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* fuel month input widened: --geom-170 loses its only consumer */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */) /* G14j6: warning-border+success-ink gain first consumers; G14j5: pending ink+border gain first consumers; G14j4: success-border-soft gains its first consumer; G14j3: danger-border-soft gains its first consumer */; // G14j2: danger-ink-deep gains its first styles consumer
  assert.deepEqual(names.filter((n) => !used.has(n) && selfUsed.has(n)),
    ['--dash-shadow']);
  // G14d7 re-pin: the three tail names join the unused
  // list until their components consumer slice rides them.
  // G14e4 re-pin: the three font names join the unused
  // list until their dashboard consumer slice rides them.
  // G14f0 re-pin: the three mono names join the unused
  // list until their nav/small consumer slices ride them.
  // G14f9 re-pin: the two spacing half-steps join the
  // list until the nav consumer slice rides them.
  // G14h0 re-pin: the thirteen modal widths join the
  // list until the dashboard consumer slice rides them.
  // G14h3 re-pin: the three grid minimums join the
  // list the same way.
  // G14h6 re-pin: the twelve tracking and geometry
  // names join the list the same way.
  assert.deepEqual(names.filter((n) => !used.has(n) && !selfUsed.has(n)), [
    '--bp-1024', '--bp-1150', '--bp-380', '--bp-480', '--bp-620',
    '--bp-640', '--bp-700', '--bp-800', '--bp-900',
    // G14i0: the fourteen styles hex names join the
    // unused list until the styles consumer rides
    // G14j3: danger-border-soft leaves the unused list
    // G14j1: focus-border leaves the unused list
    '--color-partial', // G14i6: partial trio leaves the unused list
    '--geom-170', // fuel month input widened to --geom-190 for the 16px floor
    // G14h8: geometry names leave the unused list
    // G14h4: grid minimums leave the unused list
    // G14h1: modal widths leave the unused list
    '--radius-xl',
    // G14h8: tracking names leave the unused list too
    '--z-sticky', // G14g0: space steps leave unused list
  ]);
});
