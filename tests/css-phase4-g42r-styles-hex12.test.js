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
// CSS Phase 4 G42r — styles hex tail 12, dues-zero pair slice.
// Census at base: the dues-zero background literal rode the
// body at fourteen sites (eleven pale success backgrounds
// and three dark-scoped text colours) plus one comment, and
// the dues-zero border literal at ten sites (eight borders
// and two dark-scoped text colours). Both tokens are
// defined once in the root token block with no dark
// override, so they inherit unchanged into dark mode and
// rendering is identical in both themes — no flip. The
// slate and pale base families were skipped: their base
// backgrounds would flip unreadable in dark, and one pale
// literal also sits in an attribute selector matching
// inline styles. The minified head is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42r: dues-zero pair hex are gone from the whole sheet', () => {
  assert.ok(!/#ecfdf5/i.test(raw), 'dues-zero background literal remains');
  assert.ok(!/#a7f3d0/i.test(raw), 'dues-zero border literal remains');
});

test('G42r: every migrated site rides the dues-zero tokens', () => {
  // Sixteen background mentions: fourteen migrated body
  // sites, one pre-existing pill site, and the picker comment.
  assert.equal(raw.split('var(--phs-dues-zero-bg)').length - 1, 16);
  // Eleven border mentions: ten migrated, one pre-existing.
  assert.equal(raw.split('var(--phs-dues-zero-border)').length - 1, 11);
});

test('G42r: tokens hold the literal values with no dark override', () => {
  assert.equal(tokens.split('--phs-dues-zero-bg: #ecfdf5;').length - 1, 1); // G13v0 audit: spelling normalised to lowercase hex, same colour
  assert.equal(tokens.split('--phs-dues-zero-border: #a7f3d0;').length - 1, 1);
});

test('G42r: migrated sites stay backgrounds, borders, or dark text', () => {
  const body = strip(raw);
  for (const m of body.matchAll(/var\(--phs-dues-zero-(?:bg|border)\)/g)) {
    const before = body.slice(Math.max(0, m.index - 60), m.index);
    assert.ok(/(background|border|border-color|color):\s*(1px solid\s*)?$/.test(before),
      'dues-zero token outside background/border/color: ' + before.trim());
  }
});

test('G42r: distinct hex count drops by two', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
