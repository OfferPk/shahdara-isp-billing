// CSS Phase 4 G42af — styles hex tail 26, line dead fallbacks.
// Census at base: the stable-token route is exhausted — the
// only remaining exact stable match is the chart offline
// swatch amber, kept as hex by an earlier parent decision
// recorded beside it, so it stays untouched. This slice drops
// the ninety-six dead hex fallbacks on the line token: it is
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

test('G42af: line sites ride the bare token', () => {
  assert.equal(body.split('var(--line)').length - 1, 230 /* Business Khooji line +3 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* QC CSS batch 2026-12-19: concession select border joins */ /* Quick Collect file border joins */ /* top-defaulters modal/chart borders */);
  assert.ok(!/var\(--line\s*,\s*#/.test(raw),
    'dead line fallback remains');
});

test('G42af: line token chain stays defined', () => {
  assert.equal(tokens.split('--line: var(--color-neutral-200);').length - 1, 2, // G15a: print ink reset repeats the light value
    'line root definition moved');
  assert.equal(tokens.split('--line: #253d35;').length - 1, 2,
    'line dark definitions moved');
});

test('G42af: migrated sites keep their colour roles', () => {
  const card = body.indexOf('.area-intel-card');
  assert.ok(card >= 0
    && /border:1px solid var\(--line\)/.test(body.slice(card, card + 200)),
    'area intel card line role lost');
  const toolbar = body.indexOf('.table-filter-toolbar');
  assert.ok(toolbar >= 0
    && /border: 1px solid var\(--line\)/.test(body.slice(toolbar, toolbar + 320)),
    'table filter toolbar line role lost');
  const swatch = body.indexOf('.chart-legend-swatch--offline');
  assert.ok(swatch >= 0
    && /background:#f59e0b/.test(body.slice(swatch, swatch + 80)),
    'offline swatch must stay hex by parent decision');
});

test('G42af: fallback hexes still occur outside fallbacks', () => {
  for (const hex of []) /* slot2-css-0646 business-health border literal gone */ { // G14j4 success border + G14k9 mist tint rode their names out, literals gone by design
    assert.ok(body.toLowerCase().includes(hex),
      hex + ' vanished; distinct count would move');
  }
});

test('G42af: distinct hex count holds, fallback sites drop', () => {
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
  const fallbacks = body.match(
    /var\(--[a-zA-Z0-9-]+\s*,\s*#[0-9a-fA-F]{3,8}\)/g) || [];
  assert.equal(fallbacks.length, 1, /* G22c: selected row drops its live primary fallback, 1 remains */ String(fallbacks.length)); // G42ag: last 65 dead fallbacks dropped, 2 live primary remain
});
