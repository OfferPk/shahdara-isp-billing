// CSS Phase 4 G13v0 — tokens audit.
// Census of tokens.css at the audit base: 692 definitions
// over 361 distinct names (353 in the main :root block,
// 121 dark-attribute, 116 dark-media, 100 print, plus two
// single-token :root blocks). The one safe exact
// consolidation the audit found is spelling: six values
// were written in uppercase hex and five of them were
// case-variant duplicates of values already present in
// lowercase, so the exact-case distinct census read 150
// while only 145 colours exist. Those six spellings are
// normalised to lowercase in this slice; no colour, and
// therefore no pixel, changes in either theme.
// Everything else the audit found is deliberate and stays:
// duplicate exact values are semantic aliases whose dark
// redefinitions differ, and the unused names are the
// breakpoint registry (media queries cannot read custom
// properties) plus scale steps kept for adoption.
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
  if (defs.length) blocks.push([m[1].replace(/\s+/g, ' ').trim(), defs]);
}
const root = blocks[0][1];
const names = [...new Set(blocks.flatMap(([, defs]) => defs.map(([n]) => n)))].sort();

test('G13v0-1: hex census is one spelling per colour', () => {
  const hexes = clean.match(/#[0-9a-fA-F]{6}\b/g) || [];
  // G13w5 re-pin: twelve DS dark tokens alias their dk token in
  // both dark blocks, removing 24 duplicate hex spellings;
  // the distinct-colour census below is unchanged.
  // G13x1 re-pin: thirteen QC/roster/fm-hud dark tokens alias
  // their dk token in both dark blocks, removing 26 more
  // duplicate hex spellings; distinct colours unchanged.
  // G13x4 re-pin: twenty QC/roster/fm-hud dark tokens alias
  // their colour token in both dark blocks, removing 40 more
  // duplicate hex spellings; distinct colours unchanged.
  // G13x9 re-pin: twelve DS dark tokens alias their canonical
  // colour/line token in both dark blocks, removing 24 more
  // duplicate hex spellings; distinct colours unchanged.
  // G13y2 re-pin: sixteen surface dark tokens alias their
  // canonical token in both dark blocks, removing 32 more
  // duplicate hex spellings; distinct colours unchanged.
  // G13y7 re-pin: qc-high aliases danger-strong in both
  // dark blocks and the mohalla/purple dark literals alias
  // their canonical token, removing 6 more duplicate hex
  // spellings; distinct colours unchanged.
  // G13z1 re-pin: thirteen root tokens alias the canonical
  // token carrying their exact light value, removing 13
  // more duplicate hex spellings; distinct colours
  // unchanged.
  // G14c0 re-pin: the print ink reset aliases its duplicate
  // light literals to the canonical reset token in the same
  // rule, removing 29 more duplicate hex spellings; distinct
  // colours unchanged.
  // G14i0 re-pin: the fourteen most frequent styles
  // hues are named in :root at exact values, so the
  // hex census and distinct colours each grow by
  // fourteen (258 -> 272, 145 -> 159).
  assert.equal(hexes.length, 349 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  // Exact-case and case-folded censuses now agree: the
  // five case-variant duplicates are gone.
  assert.equal(new Set(hexes).size, 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 236 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  assert.equal(hexes.filter((h) => h !== h.toLowerCase()).length, 0);
});

test('G13v0-2: the six normalised spellings keep their colours', () => {
  for (const line of [
    '--phs-dues-zero-bg: #ecfdf5;',
    '--phs-dues-zero-border: #a7f3d0;',
    '--td-risk-critical: #ef4444;',
    '--td-risk-high: #f97316;',
    '--td-risk-moderate: #f59e0b;',
    '--td-risk-moderate-deep: #d97706;',
  ]) {
    assert.equal(clean.split(line).length - 1, 1, line);
  }
});

test('G13v0-3: definition census by block', () => {
  // G13y7 re-pin: the five data-theme-only tokens are
  // mirrored into the dark-media block (116 -> 121), so
  // both dark paths define the same token set.
  // G13z0 re-pin: --border-width-3 named in :root, so the
  // root block and the distinct-name census each grow by
  // one (353 -> 354, 361 -> 362).
  // G14d0 re-pin: --radius-2/7/11 named in :root, so the
  // root block and the distinct-name census each grow by
  // three (354 -> 357, 362 -> 365).
  // G14d7 re-pin: --font-mono, --qc-amber-shadow-2-8 and
  // --z-1055 named in :root, so both grow by three again
  // (357 -> 360, 365 -> 368).
  // G14e4 re-pin: the three dashboard sans stacks named
  // in :root, so both grow by three again
  // (360 -> 363, 368 -> 371).
  // G14f0 re-pin: the three remaining mono stacks named
  // in :root, so both grow by three again
  // (363 -> 366, 371 -> 374).
  // G14f9 re-pin: the two nav spacing half-steps named
  // in :root, so both grow by two
  // (366 -> 368, 374 -> 376).
  // G14h0 re-pin: the thirteen dashboard modal widths
  // named in :root, so both grow by thirteen
  // (368 -> 381, 376 -> 389).
  // G14h3 re-pin: the three dashboard grid minimums
  // named in :root, so both grow by three
  // (381 -> 384, 389 -> 392).
  // G14h6 re-pin: the twelve dashboard tracking and
  // geometry names in :root, so both grow by twelve
  // (384 -> 396, 392 -> 404).
  // G14i0 re-pin: the fourteen styles hex names in
  // :root, so both grow by fourteen
  // (396 -> 410, 404 -> 418).
  // CT1 re-pin: three contrast override blocks join
  // before print; distinct names unmoved.
  assert.deepEqual(blocks.map(([, defs]) => defs.length),
    [515 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, 121, 121, 1, 1, 27, 27, 27, 100]);
  assert.equal(names.length, 523 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues named */);
  // Root families, largest first: the audit found no
  // orphan family; every prefix is a live scale or a
  // named component family.
  const fam = {};
  for (const [n] of root) {
    const f = n.slice(2).split('-')[0];
    fam[f] = (fam[f] || 0) + 1;
  }
  // G14h3 re-pin: grid is a new root family.
  // G14h6 re-pin: geom and tracking are new root
  // families.
  assert.equal(Object.keys(fam).length, 45); // G14i6 control family
  assert.deepEqual(
    ['text', 'color', 'ds', 'qc', 'dash', 'leading', 'space',
      'btn', 'radius', 'z', 'surface', 'small'].map((f) => fam[f]),
    // G14d7 re-pin: qc and z families each grow by one.
    // G14f9 re-pin: the space family grows by two.
    // G14i0 re-pin: the color family grows by fourteen.
    [48, 136 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, 33, 30, 25, 15, 17, 15, 18 /* G14i5 radius-20/30 named */, 12, 10, 10]);
});

test('G13v0-4: duplicate exact values are semantic aliases', () => {
  const byValue = new Map();
  for (const [n, v] of root) {
    const key = v.replace(/\s+/g, ' ').toLowerCase();
    byValue.set(key, [...(byValue.get(key) || []), n]);
  }
  // G13z1 re-pin: thirteen root literals became aliases of
  // their canonical token, so distinct root value spellings
  // grow (287 -> 294) while duplicate groups shrink.
  // G14d0 re-pin: of the three new radius steps only the
  // 7px spelling is new to :root (2px and 11px already
  // exist on other scales), so distinct spellings grow
  // by one (294 -> 295).
  // G14d7 re-pin: all three tail values are new spellings
  // to :root, so distinct spellings grow by three and no
  // duplicate group forms (295 -> 298).
  // G14e4 re-pin: the three sans stacks are likewise new
  // spellings, so distinct spellings grow by three again
  // and no duplicate group forms (298 -> 301).
  // G14f0 re-pin: the three mono stacks are likewise new
  // spellings, so distinct spellings grow by three again
  // and no duplicate group forms (301 -> 304).
  // G14f9 re-pin: both half-step values already exist on
  // other scales, so distinct spellings stay put and the
  // two cross-scale groups each gain a member instead.
  // G14h0 re-pin: eleven modal widths are new spellings
  // to :root (800/900 already exist as breakpoint steps),
  // so distinct spellings grow by eleven (304 -> 315).
  // G14h3 re-pin: all three grid minimums are new
  // spellings to :root, so distinct spellings grow by
  // three and no duplicate group forms (315 -> 318).
  // G14h6 re-pin: eight of the twelve tracking and
  // geometry values are new spellings to :root (the
  // other four already exist on the breakpoint and
  // grid scales), so distinct spellings grow by
  // eight (318 -> 326).
  // G14i0 re-pin: all fourteen hex values are new
  // spellings to :root, so distinct spellings grow
  // by fourteen and no duplicate group forms
  // (326 -> 340).
  assert.equal(byValue.size, 436 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  const dupGroups = [...byValue.values()].filter((ns) => ns.length > 1);
  // G13z0 re-pin: --border-width-3 shares the exact 3px
  // value with --radius-3 (different scales, kept
  // un-aliased), adding one duplicate group of two.
  // G13z1 re-pin: the root alias slice removes the ten
  // hex duplicate groups whose members carry their own
  // dark (and print) overrides, so aliasing the light
  // value cannot move any dark or print value
  // (45 -> 37 groups, 112 -> 97 members; the alias
  // spellings join or form their own groups).
  // G14d0 re-pin: --radius-2 joins the cross-scale 2px
  // group and --radius-11 pairs with the 11px text step,
  // adding one duplicate group (37 -> 38, 97 -> 100
  // members; different scales, kept un-aliased).
  // G14f9 re-pin: the half-steps join their cross-scale
  // groups (100 -> 102 members, groups unmoved).
  // G14h0 re-pin: --modal-w-800/900 pair with the
  // breakpoint steps, adding two duplicate groups
  // (38 -> 40, 102 -> 106 members; different scales,
  // kept un-aliased).
  // G14h6 re-pin: four geometry widths pair with the
  // breakpoint and grid steps, adding four duplicate
  // groups (40 -> 44, 106 -> 114 members; different
  // scales, kept un-aliased).
  // G14i5 re-pin: radius/grid steps pair cross-scale (44 -> 46 groups, 114 -> 119 members).
  assert.equal(dupGroups.length, 49);
  assert.equal(dupGroups.reduce((a, ns) => a + ns.length, 0), 128);
  // Root hex-valued tokens: 138 names over 124 colours,
  // 11 duplicate groups. The remaining groups stay
  // un-aliased: each pairs a frozen member (no dark
  // override, e.g. the td-risk and roster-active scales)
  // with a flipping one, or has no canonical target, so
  // pointing one at another would move a dark value.
  // G14i0 re-pin: fourteen root-only hex names join,
  // each a new colour, duplicate groups unmoved.
  const hexDefs = root.filter(([, v]) => /^#[0-9a-f]{6}$/.test(v));
  assert.equal(hexDefs.length, 229 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues ride */);
  const byHex = new Map();
  for (const [n, v] of hexDefs) byHex.set(v, [...(byHex.get(v) || []), n]);
  assert.equal(byHex.size, 215 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  assert.equal([...byHex.values()].filter((ns) => ns.length > 1).length, 11);
});

test('G13v0-5: unused names are the registry and scale steps', () => {
  const sheets = [
    'bulk-collect.css', 'components.css', 'customer-import.css',
    'dark-contrast.css', 'dashboard.css', 'field-view.css',
    'inter-font.css', 'nav.css', 'new-customer-tag.css',
    'payments-inbox.css', 'payments-list.css', 'profile-ui.css',
    'screen-router.css', 'styles.css', 'ui-feedback.css',
    'urdu-font.css', 'index.html',
  ];
  const used = new Set();
  for (const f of sheets) {
    for (const m of read(f).matchAll(/var\(\s*(--[\w-]+)/g)) used.add(m[1]);
  }
  const selfUsed = new Set(
    [...clean.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  // G22h4 slice 127 re-pin: a consumer merged after the
  // audit now reads one more name, so the used census
  // moved by one and the alias-only list shrank.
  // G13z2 + G13z4 re-pin (collision merge): the components
  // qr frame and dashboard focus rings both read
  // --border-width-3; one name, so the census grows by one.
  // G14c6 re-pin: the nav offline banner now reads --z-nav,
  // so the used census grows by one again.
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
  // Referenced only by other tokens (aliases).
  assert.deepEqual(names.filter((n) => !used.has(n) && selfUsed.has(n)),
    ['--dash-shadow']);
  // No consumer anywhere in CSS or the shell: the nine
  // breakpoint registry steps (media queries cannot read
  // custom properties, so the registry is documentation
  // by design) and four scale steps kept for adoption.
  // Deleting any of them would undo the scale, so the
  // audit pins the list instead.
  // G13z2 + G13z4 re-pin: --border-width-3 leaves the
  // list; both consumer slices now read it.
  // G14c6 re-pin: --z-nav leaves the list; the nav offline
  // banner adopted it (the styles bottom-nav literal is
  // that lane's remaining site).
  // G14d0 re-pin: the three new radius steps join the
  // list until the components consumer slice rides them.
  // G14d7 re-pin: the three tail names join the list
  // until their components consumer slice rides them.
  // G14e4 re-pin: the three font names join the list
  // until their dashboard consumer slice rides them.
  // G14f0 re-pin: the three mono names join the list
  // until their nav/small consumer slices ride them.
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
