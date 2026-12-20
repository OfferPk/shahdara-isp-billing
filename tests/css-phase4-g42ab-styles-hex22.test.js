// CSS Phase 4 G42ab — styles hex tail 22, text-family dead
// fallbacks plus case normalisation. Census at base: the
// stable-token route is exhausted — the only remaining exact
// stable match is the chart offline swatch amber, kept as hex
// by an earlier parent decision recorded beside it, so it
// stays untouched. This slice drops the dead hex fallbacks
// on the three text tokens: each is defined once in the
// tokens.css root block, tokens.css loads before styles.css,
// and the value chain flips through the slate token in dark,
// so the fallbacks never fired in either theme. It also
// lowercases the two uppercase spellings of hexes that
// already exist in lowercase elsewhere in the sheet, so the
// case-sensitive distinct count drops by two while the
// lowercasing ratchet is unmoved. Rendering is identical in
// both themes. Skipped unsafe: the slate and pale base
// families would flip unreadable in dark, one pale literal
// sits in an attribute selector matching inline styles, the
// chart offline swatch stays hex, and the primary-token
// fallbacks are live because that token has no root
// definition. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42ab: uppercase spellings are gone from the whole sheet', () => {
  assert.ok(!raw.includes('#14211E'), 'uppercase ink spelling remains');
  assert.ok(!raw.includes('#3FBF9F'), 'uppercase mint spelling remains');
  assert.ok(raw.includes('#14211e'), 'lowercase ink spelling kept');
  assert.ok(raw.includes('rgb(63 191 159)'), 'mint kept as modern rgb'); // G42ao dark8 respelling, same value
});

test('G42ab: text sites ride the bare tokens', () => {
  assert.equal(raw.split('var(--text-main)').length - 1, 16);
  assert.equal(raw.split('var(--text-color)').length - 1, 13);
  assert.equal(raw.split('var(--text)').length - 1, 10);
  assert.ok(!/var\(--text(-main|-color)?\s*,\s*#/.test(raw),
    'dead text fallback remains');
});

test('G42ab: text tokens stay defined once in the root block', () => {
  for (const t of ['--text', '--text-color', '--text-main']) {
    // G14c0 re-pin: the print ink reset repeats the alias.
    assert.equal(tokens.split(t + ': var(--color-slate-900);').length - 1, 2,
      t + ' definition moved');
  }
});

test('G42ab: migrated sites keep their colour roles', () => {
  const body = strip(raw);
  const desc = body.indexOf('.encrypted-restore-desc');
  assert.ok(desc >= 0
    && /color:\s*var\(--text\)/.test(body.slice(desc, desc + 160)),
    'restore description not on the text token');
  const pill = body.indexOf('[data-theme="dark"] .encrypted-badge-pill');
  assert.ok(pill >= 0
    && /color:\s*rgb\(63 191 159\)/.test(body.slice(pill, pill + 120)), // G42ao dark8 respelling
    'dark badge pill mint spelling not normalised');
  const swatch = body.indexOf('.chart-legend-swatch--offline');
  assert.ok(swatch >= 0
    && /background:#f59e0b/.test(body.slice(swatch, swatch + 80)),
    'offline swatch must stay hex by parent decision');
});

test('G42ab: case-sensitive distinct hex count drops by two', () => {
  const hexes = strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
});
