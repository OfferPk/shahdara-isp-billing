// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// CSS Phase 4 G42u — styles hex tail 15, dark amber and
// deep amber pair slice.
// Census at base: the dark amber literal rode the body at
// eight sites, every one a text colour inside a dark-scoped
// rule, and the deep amber literal at six sites (two text
// colours, two backgrounds, one border, one gradient stop). The pending token holds
// the dark amber as its dark value in both dark token
// blocks, and the deep amber token is defined once in the
// root token block with no dark override, so rendering is
// identical in both themes — no flip. The slate and pale
// base families were skipped: their base backgrounds would
// flip unreadable in dark, one pale literal also sits in an
// attribute selector matching inline styles, and the
// paid-background literal also sits in the minified head.
// The minified head is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42u: dark amber and deep amber hex are gone from the whole sheet', () => {
  assert.ok(!/#fbbf24/i.test(raw), 'dark amber literal remains');
  assert.ok(!/#d97706/i.test(raw), 'deep amber literal remains');
});

test('G42u: every migrated site rides the two tokens', () => {
  // Thirteen pending mentions: eight migrated sites, the four
  // that already rode the token, and the G14f8 pair ride.
  assert.equal(raw.split('var(--color-pending)').length - 1, 15 /* G14g2 hex7: health-mid + health-risk text ride */);
  assert.equal(raw.split('var(--td-risk-moderate-deep)').length - 1, 4 /* Dues chart moderate amount rides ds-warning text token */);
});

test('G42u: tokens hold the literal values unchanged across themes', () => {
  assert.equal(tokens.split('--color-pending: #fbbf24;').length - 1, 2);
  assert.equal(tokens.split('--td-risk-moderate-deep: #d97706;').length - 1, 1); // G13v0 audit: spelling normalised to lowercase hex, same colour
});

test('G42u: migrated sites stay text, background, border or gradient colours', () => {
  const body = strip(raw);
  for (const m of body.matchAll(/var\(--(?:color-pending|td-risk-moderate-deep)\)/g)) {
    const before = body.slice(Math.max(0, m.index - 60), m.index);
    assert.ok(/(background|color|border[^:;{}]*):[^;{}]*$/.test(before),
      'migrated token outside color/background/border/gradient: ' + before.trim());
  }
});

test('G42u: distinct hex count drops by two', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
