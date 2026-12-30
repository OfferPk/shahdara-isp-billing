// G42af: line dead fallbacks dropped; pins re-pinned.
// G42ae: muted dead fallbacks dropped; pins re-pinned.
// CSS Phase 4 G42ad — styles hex tail 24, ink dead fallbacks.
// Census at base: the stable-token route is exhausted — the
// only remaining exact stable match is the chart offline
// swatch amber, kept as hex by an earlier parent decision
// recorded beside it, so it stays untouched. This slice drops
// the sixty-four dead hex fallbacks on the ink token: it is
// defined in the tokens.css root block through the neutral
// scale and redefined in both dark blocks, tokens.css loads
// before styles.css, so the fallbacks never fired in either
// theme. There are no nested token fallbacks on this name.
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

test('G42ad: ink sites ride the bare token', () => {
  assert.equal(body.split('var(--ink)').length - 1, 228 /* batch29 Khooji bar marker ink +1 */ /* batch23 install-editor ink +1 */ /* Business Khooji ink +1 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* QC CSS batch 2026-12-19: concession select ink joins */ /* Quick Collect file and confirm ink joins */ /* top-defaulters modal/chart ink */);
  assert.ok(!/var\(--ink\s*,\s*#/.test(raw),
    'dead ink fallback remains');
  assert.ok(!/var\(--ink\s*,\s*var\(/.test(raw),
    'nested ink fallback appeared');
});

test('G42ad: ink token chain stays defined', () => {
  assert.equal(tokens.split('--ink: var(--color-neutral-900);').length - 1, 2, // G15a: print ink reset repeats the light value
    'ink root definition moved');
  // G13y2 re-pin: dark ink aliases the dk ink token.
  assert.equal(tokens.split('--ink: var(--dk-ink);').length - 1, 2,
    'ink dark definitions moved');
});

test('G42ad: migrated sites keep their colour roles', () => {
  const amount = body.indexOf('budget-item-amount');
  assert.ok(amount >= 0
    && /color:var\(--ink\)/.test(body.slice(amount, amount + 120)),
    'budget amount ink role lost');
  const metrics = body.indexOf('.area-breakdown-metrics strong');
  assert.ok(metrics >= 0
    && /color:var\(--ink\)/.test(body.slice(metrics, metrics + 80)),
    'area metrics ink role lost');
  const swatch = body.indexOf('.chart-legend-swatch--offline');
  assert.ok(swatch >= 0
    && /background:#f59e0b/.test(body.slice(swatch, swatch + 80)),
    'offline swatch must stay hex by parent decision');
});

test('G42ad: fallback hexes still occur outside fallbacks', () => {
  for (const hex of ['#14211e']) /* slot2-css-0646 business-health ink literals gone */ { // G14j6 success-ink-deep + G14k8 heading ink + G14k15 evergreen ink fully ridden, literals gone by design
    assert.ok(body.toLowerCase().includes(hex),
      hex + ' vanished; distinct count would move');
  }
});

test('G42ad: distinct hex count holds, fallback sites drop', () => {
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
  const fallbacks = body.match(
    /var\(--[a-zA-Z0-9-]+\s*,\s*#[0-9a-fA-F]{3,8}\)/g) || [];
  assert.equal(fallbacks.length, 1, /* G22c: selected row drops its live primary fallback, 1 remains */ String(fallbacks.length)); // G42ag: last 65 dead fallbacks dropped, 2 live primary remain // G42af: line dead fallbacks dropped
});
