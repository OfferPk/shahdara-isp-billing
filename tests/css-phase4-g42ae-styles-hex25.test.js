// G42af: line dead fallbacks dropped; pins re-pinned.
// CSS Phase 4 G42ae — styles hex tail 25, muted dead fallbacks.
// Census at base: the stable-token route is exhausted — the
// only remaining exact stable match is the chart offline
// swatch amber, kept as hex by an earlier parent decision
// recorded beside it, so it stays untouched. This slice drops
// the seventy dead hex fallbacks on the muted token: it is
// defined in the tokens.css root block through the neutral
// scale and redefined in both dark blocks, tokens.css loads
// before styles.css, so the fallbacks never fired in either
// theme. Nested token fallbacks on this name stay untouched.
// The distinct count is unmoved because every fallback hex
// also occurs outside fallbacks; the fallback-site count
// drops instead. Rendering is identical in both themes.
// Skipped unsafe: the slate and pale base families would flip
// unreadable in dark, one pale literal sits in an attribute
// selector matching inline styles, the chart offline swatch
// stays hex, and the primary-token fallbacks are live because
// that token has no root definition. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const body = strip(raw);
const tokens = strip(read('tokens.css'));

test('G42ae: muted sites ride the bare token', () => {
  assert.equal(body.split('var(--muted)').length - 1, 207 /* Business Khooji muted +2 2026-12-29 */ /* Quick Collect confirm sub joins */ /* receipt-history meta rides muted */ /* G22c: month-status empty rides muted */);
  assert.ok(!/var\(--muted\s*,\s*#/.test(raw),
    'dead muted fallback remains');
});

test('G42ae: muted token chain stays defined', () => {
  assert.equal(tokens.split('--muted: var(--color-neutral-500);').length - 1, 2, // G15a: print ink reset repeats the light value
    'muted root definition moved');
  assert.equal(tokens.split('--muted: #8ca39a;').length - 1, 2,
    'muted dark definitions moved');
});

test('G42ae: migrated sites keep their colour roles', () => {
  const count = body.indexOf('.table-filter-count');
  assert.ok(count >= 0
    && /color: var\(--muted\)/.test(body.slice(count, count + 160)),
    'table filter count muted role lost');
  const level = body.indexOf('.area-intel-level');
  assert.ok(level >= 0
    && /color:var\(--muted\)/.test(body.slice(level, level + 160)),
    'area intel level muted role lost');
  const swatch = body.indexOf('.chart-legend-swatch--offline');
  assert.ok(swatch >= 0
    && /background:#f59e0b/.test(body.slice(swatch, swatch + 80)),
    'offline swatch must stay hex by parent decision');
});

test('G42ae: fallback hexes still occur outside fallbacks', () => {
  for (const hex of ['#667a72']) { // G14k5 sage ink + G14k6 metric-label ink fully ridden, literals gone by design
    assert.ok(body.toLowerCase().includes(hex),
      hex + ' vanished; distinct count would move');
  }
});

test('G42ae: distinct hex count holds, fallback sites drop', () => {
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
  const fallbacks = body.match(
    /var\(--[a-zA-Z0-9-]+\s*,\s*#[0-9a-fA-F]{3,8}\)/g) || [];
  assert.equal(fallbacks.length, 1, /* G22c: selected row drops its live primary fallback, 1 remains */ String(fallbacks.length)); // G42ag: last 65 dead fallbacks dropped, 2 live primary remain // G42af: line dead fallbacks dropped
});
