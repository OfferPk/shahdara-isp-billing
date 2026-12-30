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
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences'); // G14i8 partial trio ride3 close: last 24 sites ride
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/!important/g), 185 /* top-defaulters mobile fix: +6 scoped modal overrides; G14i5 finisher both intents */, 'important remainder');
  assert.equal(count(/overflow-wrap:\s*anywhere/g), 187 /* batch26 wrap +1 */ /* Business Khooji wrap +6 2026-12-29 */ /* slot2 0753 expenses wrap +2 */ /* CSS finisher batch recovery count wrap +1 */, 'clip anywhere' /* Top Defaulters card: name wrap normal */);
  assert.equal(count(/var\(--/g), 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* slot2-css-1055 saad tooltip token +1 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
  assert.equal(count(/rgba?\(/g), 580, 'rgb/rgba sites');
});

test('G14c5-2: breakpoint scale plus the one held 320 site', () => {
  const widths = [...bare.matchAll(/@media[^{]*?(?:max|min)-width:\s*(\d+)px/g)]
    .map((m) => Number(m[1]));
  const census = {};
  for (const w of widths) census[w] = (census[w] || 0) + 1;
  assert.deepEqual(census, {
    320: 1, 380: 12, /* Business Khooji bar-row <=380 (house scale) +1 2026-12-29 */ 480: 11, /* search-placeholder <=480 block +1 */ 620: 48, 640: 16, /* slot2 1001 late-fee <=640 +1 */ /* Dues compact <=640 +1 */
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
  assert.equal(count(/@media/g), 283, /* Business Khooji media +1 2026-12-29 */ /* slot2 1001 late-fee media +1 */ /* Dues compact media +1 */ /* search-placeholder media block +1 */ 'media blocks');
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
