// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
// CSS Phase 4 G42h — styles hex tail 2, white/neutral slice.
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Census at base: styles.css carried hundreds of distinct hex
// values; this slice takes the long-form white and neutral
// literals whose tokens are defined once in the light root and
// never redefined for dark, so every replacement is
// value-identical in both themes. The short white form, the
// minified head and comments are untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const body = strip(raw.split('\n').slice(12) /* G09: wrapper line above the minified head */.join('\n'));
const tokens = strip(read('tokens.css'));
const FAMILY = ['#ffffff', '#dce6e1', '#586e65'];

test('G42h: white/neutral hex literals are gone from the body', () => {
  for (const h of FAMILY) {
    assert.ok(!new RegExp(h + '\\b', 'i').test(body), h + ' remains');
  }
});

test('G42h: the family rides its non-flipping neutral tokens', () => {
  // G42i: short white slice added its sites to neutral-0.
  const want = { '--color-neutral-0': 320 /* batch23 install-editor bg +1 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* slot2-css-1055 saad tooltip +1 */ /* slot2-css-0646 profile-delete/business-health leave neutral-0 */ /* G14c8 hex1: seven white sites ride */ /* receipt-history row + name button ride neutral-0 */, '--color-neutral-200': 31 /* batch23 install-editor border +1 */ /* G42aa: head borders ride the neutral token */,
    '--color-neutral-500': 5 };
  for (const [t, n] of Object.entries(want)) {
    assert.equal(raw.split(`var(${t})`).length - 1, n, t);
  }
});

test('G42h: every token used is defined exactly once, in the light root', () => {
  for (const t of ['--color-neutral-0', '--color-neutral-200',
    '--color-neutral-500']) {
    const defs = tokens.match(new RegExp(t + '\\s*:', 'g')) || [];
    assert.equal(defs.length, 1, t + ' must not flip in dark');
  }
});

test('G42h: token values match the literals they replaced', () => {
  const pairs = [['--color-neutral-0', '#ffffff'],
    ['--color-neutral-200', '#dce6e1'],
    ['--color-neutral-500', '#586e65']];
  for (const [t, h] of pairs) {
    assert.ok(tokens.includes(`${t}: ${h};`), t);
  }
});

test('G42h: distinct hex count dropped and stays bounded', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
