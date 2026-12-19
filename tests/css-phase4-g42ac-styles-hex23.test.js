// G42af: line dead fallbacks dropped; pins re-pinned.
// G42ae: muted dead fallbacks dropped; pins re-pinned.
// G42ad: ink dead fallbacks dropped; pins re-pinned.
// CSS Phase 4 G42ac — styles hex tail 23, border-color dead
// fallbacks plus case normalisation. Census at base: the
// stable-token route is exhausted — the only remaining exact
// stable match is the chart offline swatch amber, kept as hex
// by an earlier parent decision recorded beside it, so it
// stays untouched. This slice drops the thirty dead hex
// fallbacks on the border-color token: it is defined once in
// the tokens.css root block through the ds-line token,
// tokens.css loads before styles.css, and the chain flips in
// dark, so the fallbacks never fired in either theme. The
// nested token fallbacks on the same name stay untouched. It
// also lowercases the last uppercase hex spelling in the
// sheet, in its rule and its naming comment. The distinct
// count is unmoved because the fallback hex also occurs
// outside fallbacks; the fallback-site count drops instead.
// Rendering is identical in both themes. Skipped unsafe: the
// slate and pale base families would flip unreadable in
// dark, one pale literal sits in an attribute selector
// matching inline styles, the chart offline swatch stays
// hex, and the primary-token fallbacks are live because that
// token has no root definition. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42ac: border-color sites ride the bare token', () => {
  assert.equal(raw.split('var(--border-color)').length - 1, 31);
  assert.ok(!/var\(--border-color\s*,\s*#/.test(raw),
    'dead border-color fallback remains');
});

test('G42ac: border-color token chain stays defined', () => {
  // G14c0 re-pin: the print ink reset repeats the alias.
  assert.equal(tokens.split('--border-color: var(--ds-line);').length - 1, 2,
    'border-color definition moved');
  assert.ok(tokens.includes('--ds-line: #e2e8f0;'),
    'ds-line light value moved');
  // G13x9 re-pin: dark ds-line aliases the line token, whose
  // dark value is the same hex the literal always carried.
  assert.ok(tokens.includes('--ds-line: var(--line);'),
    'ds-line dark alias moved');
  assert.ok(tokens.includes('--line: #253d35;'),
    'line dark value moved');
});

test('G42ac: nested border-color fallbacks stay untouched', () => {
  assert.equal(
    raw.split('var(--border-color, var(--color-slate-300))').length - 1, 24,
    'nested fallback count moved');
});

test('G42ac: migrated sites keep their colour roles', () => {
  const body = strip(raw);
  const paid = body.indexOf('.customer-card-name--paid');
  assert.ok(paid >= 0
    && /color:\s*#1e3a5f/.test(body.slice(paid, paid + 80)),
    'paid name navy spelling not normalised');
  assert.ok(!raw.includes('#1E3A5F'), 'uppercase navy spelling remains');
  const swatch = body.indexOf('.chart-legend-swatch--offline');
  assert.ok(swatch >= 0
    && /background:#f59e0b/.test(body.slice(swatch, swatch + 80)),
    'offline swatch must stay hex by parent decision');
});

test('G42ac: distinct hex count holds, fallback sites drop', () => {
  const body = strip(raw);
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
  const fallbacks = body.match(
    /var\(--[a-zA-Z0-9-]+\s*,\s*#[0-9a-fA-F]{3,8}\)/g) || [];
  assert.equal(fallbacks.length, 1, /* G22c: selected row drops its live primary fallback, 1 remains */ String(fallbacks.length)); // G42ag: last 65 dead fallbacks dropped, 2 live primary remain // G42af: line dead fallbacks dropped
});
