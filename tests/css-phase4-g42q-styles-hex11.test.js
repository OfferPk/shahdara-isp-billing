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
// CSS Phase 4 G42q — styles hex tail 11, info pair slice.
// Census at base: the info-dark literal rode the body at
// twelve sites (text, one gradient stop, one border, one
// dark-scoped background) and the info-soft literal at
// eleven sites (ten backgrounds, one as a var fallback,
// and one dark-scoped text colour). Both
// tokens are defined once in the root token block with no
// dark override, so they inherit unchanged into dark mode
// and rendering is identical in both themes — no flip.
// The slate and pale base families were skipped: their
// base backgrounds would flip unreadable in dark, and one
// pale literal also sits in an attribute selector matching
// inline styles. The minified head is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42q: info pair hex are gone from the whole sheet', () => {
  assert.ok(!/#0369a1/i.test(raw), 'info-dark literal remains');
  assert.ok(!/#e0f2fe/i.test(raw), 'info-soft literal remains');
});

test('G42q: every migrated site rides the info tokens', () => {
  // Fourteen info-dark mentions: twelve migrated body sites,
  // one pre-existing site, and the speed-pill comment.
  assert.equal(raw.split('var(--color-info-dark)').length - 1, 14);
  assert.equal(raw.split('var(--color-info-soft)').length - 1, 11);
});

test('G42q: tokens hold the literal values with no dark override', () => {
  assert.equal(tokens.split('--color-info-dark: #0369a1;').length - 1, 1);
  assert.equal(tokens.split('--color-info-soft: #e0f2fe;').length - 1, 1);
});

test('G42q: info-soft sites stay backgrounds, the fallback, or dark text', () => {
  const body = strip(raw);
  for (const m of body.matchAll(/var\(--color-info-soft\)/g)) {
    const before = body.slice(Math.max(0, m.index - 60), m.index);
    assert.ok(/(background|color):\s*(var\(--primary-light,\s*)?$/.test(before),
      'info-soft outside background/color: ' + before.trim());
  }
});

test('G42q: distinct hex count drops by two', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
