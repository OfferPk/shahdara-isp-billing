// CSS Phase 4 G14c5 — styles.css final audit (sheet close-out).
// Final census of the sheet after the Phase 4 lanes closed on it:
// dark hex exhausted, !important audited to its load-bearing
// remainder, dead font names and italic gone, clip anywhere
// audited, breakpoint rares aligned to the scale, physical
// inline-direction reduced to the deliberate remainder, print
// blocks audited, containers reviewed. This slice pins the
// resulting census exactly so any future drift is a deliberate,
// reviewed change, and records the verdict on the one held
// breakpoint site. No CSS change; no new hex, parity untouched.
//
// The held 320 site verdict: KEEP. The single max-width 320
// block tightens the Quick Collect card-actions gap to 6px,
// measured (parent decision D-A10) because the labelled row
// needs 239.4px against 236px available at the 8px gap on a
// 320px floor device, and body itself floors at min-width 320.
// Aligning it up to the 380 scale step would also tighten the
// gap across 321-380, changing the 360px layout the owner
// uses daily for no measured need; aligning it away entirely
// would clip Collect at 320. It is a measured device-floor
// exception, not a scale straggler, so it stays and is pinned.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (bare.match(re) || []).length;

test('G14c5-1: final census is pinned exactly', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 547 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close: last 24 sites ride
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/!important/g), 185 /* top-defaulters mobile fix: +6 scoped modal overrides; G14i5 finisher both intents */, 'important remainder');
  assert.equal(count(/overflow-wrap:\s*anywhere/g), 173, 'clip anywhere' /* Top Defaulters card: name wrap normal */);
  assert.equal(count(/var\(--/g), 7116 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
  assert.equal(count(/rgba?\(/g), 580, 'rgb/rgba sites');
});

test('G14c5-2: breakpoint scale plus the one held 320 site', () => {
  const widths = [...bare.matchAll(/@media[^{]*?(?:max|min)-width:\s*(\d+)px/g)]
    .map((m) => Number(m[1]));
  const census = {};
  for (const w of widths) census[w] = (census[w] || 0) + 1;
  assert.deepEqual(census, {
    320: 1, 380: 11, 480: 11, /* search-placeholder <=480 block +1 */ 620: 48, 640: 15, /* Dues compact <=640 block +1 */
    700: 15, 800: 12, 900: 1, 1150: 7,
  });
});

test('G14c5-3: the 320 block is the measured QC gap exception', () => {
  const block = bare.match(/@media \(max-width: 320px\) \{([\s\S]*?)\}\s*\}/);
  assert.ok(block, '320 block present');
  assert.match(block[1], /#quickCollectModal \.qc3-card-actions/);
  assert.match(block[1], /gap:\s*6px/);
  assert.equal(count(/@media \(max-width: 320px\)/g), 1, 'exactly one 320 block');
  assert.match(bare, /body\s*\{[^}]*min-width:\s*320px/, 'body floors at 320');
});

test('G14c5-4: media, print and container census', () => {
  assert.equal(count(/@media/g), 281, /* Dues compact media block +1 */ /* search-placeholder media block +1 */ 'media blocks');
  assert.equal(count(/@media print/g), 34, 'print blocks');
  assert.equal(count(/@container/g), 0, 'no container queries in this sheet');
  assert.equal(count(/prefers-color-scheme:\s*dark/g), 0, 'dark rides data-theme');
});

test('G14c5-5: closed-lane remainders stay closed', () => {
  assert.equal(count(/text-align:\s*left/g), 0, 'no physical left align');
  assert.equal(count(/margin-left\s*:/g), 0, 'no physical margin-left');
  assert.equal(count(/margin-right\s*:/g), 0, 'no physical margin-right');
  assert.equal(count(/font-style:\s*italic/g), 0, 'italic lane closed');
  assert.equal(count(/overflow-wrap:\s*break-all/g), 0, 'no break-all');
});
