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
// CSS Phase 4 G42j — styles hex tail 4, flipping slate slice.
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Census at base: the slate muted literal rode the body at
// seventy sites, almost all muted text. Base sites move to
// the slate token whose light value is that literal and whose
// dark value is the brighter muted step, so muted text stays
// readable on dark surfaces. The two dark-scoped sites move
// to the neighbouring slate token whose dark value is the
// literal exactly, so their dark rendering is unchanged.
// The minified head and comments are untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const body = strip(raw.split('\n').slice(12) /* G09: wrapper line above the minified head */.join('\n'));
const tokens = strip(read('tokens.css'));

test('G42j: slate muted hex is gone from the body', () => {
  assert.ok(!/#64748b/i.test(body), 'slate muted literal remains in body');
});

test('G42j: base sites ride the flipping slate token', () => {
  assert.equal(raw.split('var(--color-slate-500)').length - 1, 87); // G42m: +16 dark text sites
});

test('G42j: dark-scoped sites ride the exact-dark slate token', () => {
  assert.equal(raw.split('var(--color-slate-400)').length - 1, 16); // G42m: +13 base sites
  assert.ok(body.includes('[data-theme="dark"] .mqp-btn-disabled'));
  assert.ok(body.includes('[data-theme="dark"] .expense-roznamcha-hint'));
});

test('G42j: token values match the literal in each theme', () => {
  assert.ok(tokens.includes('--color-slate-500: #64748b;'), 'light value');
  assert.ok(tokens.includes('--color-slate-400: #64748b;'), 'dark value');
  assert.ok(tokens.includes('--color-slate-500: #94a3b8;'), 'dark flip');
});

test('G42j: distinct hex count drops by one', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
