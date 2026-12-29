// G42ae: muted dead fallbacks dropped; pins re-pinned.
// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// CSS Phase 4 G42w — styles hex tail 17, info blue, due
// orange and dark muted trio slice.
// Census at base: the info blue literal rode the body at
// four sites (three backgrounds, one of them dark-scoped,
// plus one token fallback), the due orange literal at one
// accent-bar background, and the dark muted literal at one
// dark-scoped chart-label fill. The info blue and due
// orange tokens are each defined once in the root token
// block with no dark override, the primary-dark token
// resolves to the info blue token, and both dark token
// blocks hold the muted literal, so rendering is identical
// in both themes — no flip. Skipped unsafe: the paid
// background and overdue literals also sit in the minified
// head, the slate and pale base families would flip
// unreadable in dark, one pale literal also sits in an
// attribute selector matching inline styles, and the
// chart offline swatch literal stays hex by an earlier
// parent decision recorded beside it.
// The minified head is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42w: info blue, due orange and dark muted hex are gone from the whole sheet', () => {
  assert.ok(!/#0270a8/i.test(raw), 'info blue literal remains');
  assert.ok(!/#f97316/i.test(raw), 'due orange literal remains');
  assert.ok(!/#8ca39a/i.test(raw), 'dark muted literal remains');
});

test('G42w: every migrated site rides the tokens', () => {
  assert.equal(raw.split('var(--color-info)').length - 1, 11 /* G22c: month-status partial border rides info */);
  assert.equal(raw.split('var(--primary-dark)').length - 1, 2);
  assert.equal(raw.split('var(--td-risk-high)').length - 1, 3 /* Dues chart high amount rides qc-amber-text, fill/dot keep bright */);
  assert.equal(raw.split('var(--muted)').length - 1, 207 /* Business Khooji muted +2 2026-12-29 */ /* Quick Collect confirm sub joins */ /* receipt-history meta rides muted */ /* G42ae: 70 muted dead fallbacks dropped */);
});

test('G42w: tokens hold the literal values unchanged across themes', () => {
  assert.equal(tokens.split('--color-info: #0270a8;').length - 1, 1);
  assert.equal(tokens.split('--primary-dark: var(--color-info);').length - 1, 2); // G15a: print ink reset repeats the light value
  assert.equal(tokens.split('--td-risk-high: #f97316;').length - 1, 1); // G13v0 audit: spelling normalised to lowercase hex, same colour
  assert.equal(tokens.split('--muted: #8ca39a;').length - 1, 2);
});

test('G42w: migrated sites stay background or fill colours', () => {
  const body = strip(raw);
  for (const sel of ['.mqp-avatar', '.mqp-btn-call',
    '.customer-view-btn.is-active', '.customer-card--due::before']) {
    const at = body.indexOf(sel);
    assert.ok(at >= 0, sel + ' missing');
    assert.ok(/background(-color)?: var\(--(color-info|primary-dark|td-risk-high)\);/
      .test(body.slice(at, at + 400)), sel + ' not on a migrated token');
  }
  const dark = body.indexOf('[data-theme="dark"] .customer-view-btn.is-active');
  assert.ok(/background: var\(--color-info\);/.test(body.slice(dark, dark + 200)),
    'dark active view button not on the info token');
  const label = body.indexOf('[data-theme="dark"] .chart-axis-label');
  assert.ok(label >= 0 && /fill: var\(--muted\);/.test(body.slice(label, label + 200)),
    'dark chart label not on the muted token');
});

test('G42w: distinct hex count drops by three', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
