// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// CSS Phase 4 G42t — styles hex tail 14, dark danger and
// success-background pair slice.
// Census at base: the dark danger literal rode the body at
// nine sites, every one a text colour inside a dark-scoped
// rule, and the success-background literal at nine sites
// (seven backgrounds, one border, one dark-scoped text
// colour). The danger token holds the literal as its dark
// value in both dark token blocks, and the success token
// is defined once in the root token block with no dark
// override, so rendering is identical in both themes —
// no flip. The slate and pale base families were skipped:
// their base backgrounds would flip unreadable in dark,
// one pale literal also sits in an attribute selector
// matching inline styles, and the paid-background literal
// also sits in the minified head. The minified head is
// untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42t: dark danger and success hex are gone from the whole sheet', () => {
  assert.ok(!/#f87171/i.test(raw), 'dark danger literal remains');
  assert.ok(!/#d1fae5/i.test(raw), 'success-background literal remains');
});

test('G42t: every migrated site rides the two tokens', () => {
  // Sixteen danger mentions: nine migrated sites plus the
  // seven that already rode the token.
  assert.equal(raw.split('var(--ds-danger-strong)').length - 1, 20 /* QC card row: validation error + tier label ride */ /* G14g2 hex7: delete-confirm border+background ride */);
  assert.equal(raw.split('var(--color-success-bg)').length - 1, 9);
});

test('G42t: tokens hold the literal values unchanged across themes', () => {
  assert.equal(tokens.split('--ds-danger-strong: #f87171;').length - 1, 2);
  assert.equal(tokens.split('--color-success-bg: #d1fae5;').length - 1, 1);
});

test('G42t: migrated sites stay text, background or border colours', () => {
  const body = strip(raw);
  for (const m of body.matchAll(/var\(--(?:ds-danger-strong|color-success-bg)\)/g)) {
    const before = body.slice(Math.max(0, m.index - 60), m.index);
    assert.ok(/(border|border-color|background|color):\s*(1px solid\s*)?$/.test(before),
      'migrated token outside color/background/border: ' + before.trim());
  }
});

test('G42t: distinct hex count drops by two', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
