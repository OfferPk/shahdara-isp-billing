// CSS Phase 4 G42ag — styles hex tail 27, remaining dead
// fallbacks. Census at base: the stable-token route is
// exhausted — the only remaining exact stable match is the
// chart offline swatch amber, kept as hex by an earlier
// parent decision recorded beside it, so it stays untouched.
// This slice drops the sixty-five dead hex fallbacks on the
// mint, bg-subtle, surface-subtle, bg-surface, surface-muted,
// accent, green, bg-soft, surface-secondary, surface-sunken,
// surface-soft, border, neutral, bg-card-subtle, badge-bg,
// surface-alt, bg, surface-bg, bg-card, text-primary and
// surface-2 tokens: every one is defined in the tokens.css
// root block and tokens.css loads before styles.css, so the
// fallbacks never fired in either theme. Nested token
// fallbacks on these names stay untouched, and the two
// primary-token hex fallbacks stay because that token has no
// root definition, so they are live. The distinct count is
// unmoved because every fallback hex also occurs outside
// fallbacks; the fallback-site count drops instead.
// Rendering is identical in both themes. Skipped unsafe:
// the slate and pale base families would flip unreadable in
// dark, one pale literal sits in an attribute selector
// matching inline styles, and the chart offline swatch stays
// hex. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const body = strip(raw);
const tokens = strip(read('tokens.css'));

test('G42ag: migrated sites ride the bare tokens', () => {
  const bare = {
    '--mint': 18, /* slot2-css-0646 selected avatar */ /* G22c: selected row rides mint */ '--bg-subtle': 8, '--surface-subtle': 10, /* G14d5 hex2 */
    '--bg-surface': 7, '--surface-muted': 13 /* install-screen 2026-12-27 */, /* G14f8 hex6: new-customers panel rides surface-muted */ '--accent': 5,
    '--green': 93 /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */, /* slot2-css-0646 business-health action */ /* #3060 CSS finisher: dark sort/summary rides green */ /* G22c: selected row border rides green */ '--bg-soft': 7, /* G14d5 hex2 */ '--surface-secondary': 3,
    '--surface-sunken': 9, '--surface-soft': 34 /* slot2-css-0646 provider/neutral/search/area */ /* Quick Collect file button joins */, /* G22c: month-status empty rides surface-soft */ '--border': 59, // G42aj: +56 dark border sites ride the token; G42c9: +1 split wrap arm
    '--color-neutral-100': 3, /* QC CSS batch 2026-12-19: Day Summary disc rides slate-100 */ '--bg-card-subtle': 2,
    '--badge-bg': 3, /* top-defaulters bar track */ '--surface-alt': 5, '--bg': 1,
    '--surface-bg': 2, '--bg-card': 1, '--text-primary': 1,
    '--surface-2': 1,
  };
  for (const [name, count] of Object.entries(bare)) {
    assert.equal(body.split('var(' + name + ')').length - 1, count,
      name + ' bare count moved');
    assert.ok(!new RegExp('var\\(' + name + '\\s*,\\s*#').test(raw),
      'dead ' + name + ' fallback remains');
  }
});

test('G42ag: token chains stay defined, primary stays live', () => {
  // G14c0 re-pin: the print ink reset repeats the alias.
  assert.equal(tokens.split('--mint: var(--color-brand-soft);').length - 1, 2,
    'mint root definition moved');
  assert.equal(tokens.split('--bg-subtle: var(--color-slate-50);').length - 1, 2, // G14c0: print reset repeats it
    'bg-subtle root definition moved');
  assert.equal(tokens.split('--surface-subtle: #f8faf9;').length - 1, 2, // G15a: print ink reset repeats the light value
    'surface-subtle root definition moved');
  // G13y2 re-pin: dark surface-subtle aliases surface-soft.
  assert.equal(tokens.split('--surface-subtle: var(--surface-soft);').length - 1, 2,
    'surface-subtle dark definitions moved');
  // G13z1 re-pin: root value aliases the canonical
  // neutral token at the identical light value; the
  // print reset already spelled the same alias, so the
  // declaration now appears twice.
  assert.equal(tokens.split('--bg-surface: var(--color-neutral-0);').length - 1, 2,
    'bg-surface root definition moved');
  // G13y2 re-pin: dark bg-surface aliases the slate token.
  assert.equal(tokens.split('--bg-surface: var(--color-slate-100);').length - 1, 2,
    'bg-surface dark definitions moved');
  assert.ok(!/(^|[{\s;])--primary\s*:/.test(tokens),
    'primary gained a root definition; its fallbacks would be dead');
  assert.equal(body.split('var(--primary, #0284c7)').length - 1, 1, // G22c: selected row primary fallback gone
    'live primary fallbacks must stay');
});

test('G42ag: migrated sites keep their colour roles', () => {
  const toggle = body.indexOf('.theme-toggle:hover');
  assert.ok(toggle >= 0
    && /background: var\(--mint\)/.test(body.slice(toggle, toggle + 120)),
    'theme toggle mint role lost');
  const card = body.indexOf('.isp-card strong');
  assert.ok(card >= 0
    && /color:var\(--green\)/.test(body.slice(card, card + 80)),
    'isp card green role lost');
  const badge = body.indexOf('.customer-billing-badge:focus-visible');
  assert.ok(badge >= 0
    && /outline: 2px solid var\(--accent\)/.test(body.slice(badge, badge + 160)),
    'billing badge accent role lost');
  const swatch = body.indexOf('.chart-legend-swatch--offline');
  assert.ok(swatch >= 0
    && /background:#f59e0b/.test(body.slice(swatch, swatch + 80)),
    'offline swatch must stay hex by parent decision');
});

test('G42ag: fallback hexes still occur outside fallbacks', () => {
  for (const hex of ['#f8fafc', '#f4faf7', '#f8faf9', '#f7faf8',
    '#0284c7', '#1e654b', '#e6f3ee', '#f4f8f6', '#334155',
    '#f0f4f2', '#f1f5f9'] /* slot2-css-0646 home-budget/connection literals gone */) { // G14k1 surface-card-faint fully ridden, literal gone
    assert.ok(body.toLowerCase().includes(hex),
      hex + ' vanished; distinct count would move');
  }
});

test('G42ag: distinct hex count holds, fallback sites drop', () => {
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
  const fallbacks = body.match(
    /var\(--[a-zA-Z0-9-]+\s*,\s*#[0-9a-fA-F]{3,8}\)/g) || [];
  assert.equal(fallbacks.length, 1, /* G22c: selected row drops its live primary fallback, 1 remains */ String(fallbacks.length));
});
