// G42ad: ink dead fallbacks dropped; pins re-pinned.
// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// CSS Phase 4 G42x — styles hex tail 18, dark brand green
// and ink fallback trio slice.
// Census at base: the dark brand green literal rode the body
// at four dark-scoped sites (focus border, nav hover text,
// active nav background and border) plus one comment; the
// green token resolves through the brand token, whose dark
// value in both dark token blocks is that literal, so dark
// rendering is identical and light never sees these rules.
// Two ink fallback literals rode sixteen sites between
// them, every one a var fallback on the ink token; the ink
// token is defined in the root block and both dark blocks
// and tokens.css loads before styles.css, so the fallbacks
// never fired and dropping them changes nothing.
// Skipped unsafe: the paid background and overdue literals
// also sit in the minified head, the slate and pale base
// families would flip unreadable in dark, one pale literal
// also sits in an attribute selector matching inline
// styles, and the chart offline swatch literal stays hex
// by an earlier parent decision recorded beside it.
// The minified head is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42x: dark brand green and ink fallback hex are gone from the whole sheet', () => {
  assert.ok(!/#29b88f/i.test(raw), 'dark brand green literal remains');
  assert.ok(!/#12211c/i.test(raw), 'first ink fallback literal remains');
  assert.ok(!/#1f2d28/i.test(raw), 'second ink fallback literal remains');
});

test('G42x: every migrated site rides the tokens', () => {
  assert.equal(raw.split('var(--green)').length - 1, 97 /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* #3060 CSS finisher */ /* G22c: selected row border rides green */); // G42ag: 3 dead green fallbacks dropped
  assert.equal(raw.split('var(--ink)').length - 1, 229 /* batch29 Khooji bar marker ink +1 */ /* batch23 install-editor ink +1 */ /* Business Khooji ink +1 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* QC CSS batch 2026-12-19: concession select ink joins */ /* Quick Collect file and confirm ink joins */ /* top-defaulters modal/chart ink */); // G42ad: 64 ink dead fallbacks dropped
  assert.ok(!/var\(--ink\s*,\s*#(?:12211c|1f2d28)\)/i.test(raw), 'an ink fallback literal remains');
});

test('G42x: tokens hold the values unchanged across themes', () => {
  assert.equal(tokens.split('--green: var(--color-brand-500);').length - 1, 2); // G14c0: print reset repeats it
  assert.equal(tokens.split('--color-brand-500: #29b88f;').length - 1, 2);
  assert.equal(tokens.split('--ink: var(--color-neutral-900);').length - 1, 2); // G15a: print ink reset repeats the light value
  // G13y2 re-pin: dark ink aliases the dk ink token.
  assert.equal(tokens.split('--ink: var(--dk-ink);').length - 1, 2);
});

test('G42x: migrated dark sites stay border, text and background colours', () => {
  const body = strip(raw);
  const focus = body.indexOf('[data-theme="dark"] input:focus');
  assert.ok(focus >= 0 && /border-color: var\(--green\) !important;/
    .test(body.slice(focus, focus + 300)), 'dark focus border not on the green token');
  const hover = body.indexOf('[data-theme="dark"] .view-nav-button:hover');
  assert.ok(hover >= 0 && /color: var\(--green\);/
    .test(body.slice(hover, hover + 200)), 'dark nav hover text not on the green token');
  const active = body.indexOf('[data-theme="dark"] .view-nav-button[aria-current=page]');
  assert.ok(active >= 0 && /background: var\(--green\);/.test(body.slice(active, active + 200))
    && /border-color: var\(--green\);/.test(body.slice(active, active + 200)),
    'dark active nav button not on the green token');
});

test('G42x: distinct hex count drops by three', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
