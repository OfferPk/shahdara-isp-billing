// CSS Phase 4 G13z6 — tokens unused audit (close).
// The G13v0 audit pinned the unused names; this slice
// re-derives the census after the border-width-3 consumer
// slices landed and closes the lane. Thirteen names have
// no consumer: the nine breakpoint registry steps (media
// conditions cannot read custom properties, so the
// registry is documentation by design) and four scale
// steps kept for adoption. Deleting any of them would
// undo its scale, so the audit pins the list, verifies
// each step still fits its scale, and records the verdict
// in tokens.css comments. No value changes.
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
const root = new Map(blocks[0][1]);
const names = [...new Set(blocks.flatMap(([, defs]) => defs.map(([n]) => n)))].sort();

const sheets = [
  'bulk-collect.css', 'components.css', 'customer-import.css',
  'dark-contrast.css', 'dashboard.css', 'field-view.css',
  'inter-font.css', 'nav.css', 'new-customer-tag.css',
  'payments-inbox.css', 'payments-list.css', 'profile-ui.css',
  'screen-router.css', 'styles.css', 'ui-feedback.css',
  'urdu-font.css',
];
const sheetText = sheets.map((f) => read(f));
const used = new Set();
for (const txt of [...sheetText, read('index.html')]) {
  for (const m of txt.matchAll(/var\(\s*(--[\w-]+)/g)) used.add(m[1]);
}
const selfUsed = new Set(
  [...clean.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
const unused = names.filter((n) => !used.has(n) && !selfUsed.has(n));

test('G13z6-1: unused census is the registry plus four scale steps', () => {
  // G14d0 re-pin: --radius-2/7/11 named in :root
  // (362 -> 365 names); they join the unused list below
  // until the components consumer slice rides them.
  // G14d7 re-pin: --font-mono, --qc-amber-shadow-2-8 and
  // --z-1055 named in :root (365 -> 368 names); they join
  // the unused list below the same way.
  // G14e4 re-pin: the three dashboard sans stacks named
  // in :root (368 -> 371 names); they join the unused
  // list below the same way.
  // G14f0 re-pin: the three remaining mono stacks named
  // in :root (371 -> 374 names); they join the unused
  // list below the same way.
  // G14f9 re-pin: the two nav spacing half-steps named
  // in :root (374 -> 376 names); they join the unused
  // list below the same way.
  // G14h0 re-pin: the thirteen dashboard modal widths
  // named in :root (376 -> 389 names); they join the
  // unused list below the same way.
  // G14h3 re-pin: the three dashboard grid minimums
  // named in :root (389 -> 392 names); they join the
  // unused list below the same way.
  // G14h6 re-pin: the twelve dashboard tracking and
  // geometry names in :root (392 -> 404 names); they
  // join the unused list below the same way.
  // G14i0 re-pin: the fourteen styles hex names in
  // :root (404 -> 418 names); they join the unused
  // list below the same way.
  assert.equal(names.length, 523 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */);
  // G14c6 re-pin: the nav offline banner adopted --z-nav,
  // so one more name has a consumer and the unused list
  // below drops it.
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
  assert.equal(names.filter((n) => used.has(n)).length, 509 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14i5 nav unnamed steps ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* fuel month input widened: --geom-170 loses its only consumer */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */) /* G14j6: warning-border+success-ink gain first consumers; G14j5: pending ink+border gain first consumers; G14j4: success-border-soft gains its first consumer; G14j3: danger-border-soft gains its first consumer */; // G14j2: danger-ink-deep gains its first styles consumer
  // Referenced only by other tokens (the dash shadow tint
  // family reads it through color-mix aliases).
  assert.deepEqual(names.filter((n) => !used.has(n) && selfUsed.has(n)),
    ['--dash-shadow']);
  assert.deepEqual(unused, [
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

test('G13z6-2: no root script reads an unused name', () => {
  // The CSS census cannot see a JS consumer reading a
  // token by name, so scan every root script for the
  // literal name (var() spelling or quoted string alike).
  const rootUrl = new URL('../', import.meta.url);
  const scripts = fs.readdirSync(rootUrl).filter((f) => f.endsWith('.js'));
  assert.ok(scripts.length > 0, 'root scripts present');
  for (const f of scripts) {
    const txt = read(f);
    for (const n of unused) {
      assert.ok(!txt.includes(n), `${f} reads ${n}`);
    }
  }
});

test('G13z6-3: breakpoint registry mirrors the live media scale', () => {
  const media = new Map();
  for (const txt of sheetText) {
    for (const m of txt.matchAll(/@media[^{]*\((?:min|max)-width:\s*(\d+)px\)/g)) {
      media.set(Number(m[1]), (media.get(Number(m[1])) || 0) + 1);
    }
  }
  // Every registry step is a width some sheet renders on,
  // and the only live width without a registry step is
  // the single held tail site.
  const registry = unused.filter((n) => n.startsWith('--bp-'))
    .map((n) => Number(root.get(n).replace('px', ''))).sort((a, b) => a - b);
  assert.deepEqual(registry, [380, 480, 620, 640, 700, 800, 900, 1024, 1150]);
  assert.deepEqual([...media.keys()].sort((a, b) => a - b),
    [320, ...registry]);
  assert.equal(media.get(320), 1);
  for (const n of unused.filter((x) => x.startsWith('--bp-'))) {
    assert.equal(root.get(n), n.slice('--bp-'.length) + 'px', n);
  }
});

test('G13z6-4: the four scale steps still fit their scales', () => {
  // Radius: xl is the top step above lg, and no sheet
  // writes the literal value a consumer would ride.
  assert.equal(root.get('--radius-xl'), '24px');
  assert.equal(root.get('--radius-lg'), '18px');
  const radiusLiteral = sheetText.join('').match(/border-radius:\s*24px/g) || [];
  assert.equal(radiusLiteral.length, 0);
  // Z: nav sits between the 1030 step and modal; two
  // literal sites at its exact value were the adoption
  // candidates for their own sheet lanes. G14c6: the nav
  // banner adopted it; the styles bottom-nav literal is
  // the one remaining site. Sticky has no literal site.
  assert.equal(root.get('--z-nav'), '1050');
  assert.equal(root.get('--z-modal'), '1060');
  assert.equal(root.get('--z-sticky'), '200');
  const all = sheetText.join('');
  assert.equal((all.match(/z-index:\s*1050\b/g) || []).length, 1);
  assert.equal((all.match(/z-index:\s*200\b/g) || []).length, 0);
  // Partial: semantic alias of pending in root, flipping
  // with it in dark, reset to the same frozen value in
  // print.
  assert.equal(root.get('--color-partial'), 'var(--color-pending)');
  const print = new Map(blocks[8][1]); // CT1: contrast blocks sit before print
  // G14c0 re-pin: the print reset aliases partial to the
  // pending reset in the same rule; the frozen print value
  // is unchanged.
  assert.equal(print.get('--color-partial'), 'var(--color-pending)');
});

test('G13z6-5: audit verdict is recorded in tokens.css', () => {
  for (const marker of [
    'G13z6 unused audit: the registry',
    'G13z6 audit: nav/sticky steps unadopted, kept.',
    'G13z6 audit: the xl radius step is',
    'G13z6: semantic alias, unadopted',
  ]) {
    assert.equal(tokens.split(marker).length - 1, 1, marker);
  }
  // Comment-only slice: definition census unmoved.
  // G14d0 re-pin: --radius-2/7/11 named in :root grow
  // the root block by three (354 -> 357).
  // G14d7 re-pin: the three tail names grow it by three
  // again (357 -> 360).
  // G14e4 re-pin: the three font names grow it by three
  // again (360 -> 363).
  // G14f0 re-pin: the three mono names grow it by three
  // again (363 -> 366).
  // G14f9 re-pin: the two spacing half-steps grow it by
  // two (366 -> 368).
  // G14h0 re-pin: the thirteen modal widths grow it by
  // thirteen (368 -> 381).
  // G14h3 re-pin: the three grid minimums grow it by
  // three (381 -> 384).
  // G14h6 re-pin: the twelve tracking and geometry
  // names grow it by twelve (384 -> 396).
  // G14i0 re-pin: the fourteen styles hex names grow
  // it by fourteen (396 -> 410).
  // CT1 re-pin: three contrast override blocks join
  // before the print reset.
  assert.deepEqual(blocks.map(([, defs]) => defs.length),
    [515 /* G14i9 nav gap/size repeats named */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues named */ /* G14i8 nav modal tail named */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues named */ /* G14i7 nav shadow repeats named */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues named */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues named */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues named */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues named */ /* G14k10 Naming-B danger/slate/dim/mist hues named */ /* G14k9 Naming-B rust/mist/slate hues named */ /* G14i5 nav unnamed steps named */ /* G14k8 Naming-B heading/amber/mist hues named */ /* G14k7 Naming-B paid/offline hues named */ /* G14k6 Naming-B four-site hues named */ /* G14k5 Naming-B mist/slate/sage hues named */ /* G14k4 Naming-B five-site hues named */ /* G14k3 Naming-B five-site hues named */ /* G14k2 Naming-B five-site hues named */ /* G14k1 Naming-B next hues named */ /* G14k0 Naming-B six-site hues named */ /* G14j9 Naming-B next hues named */ /* G14j8 Naming-B next hues named */ /* G14j7 Naming-B first hues named */, 121, 121, 1, 1, 27, 27, 27, 100]);
});
