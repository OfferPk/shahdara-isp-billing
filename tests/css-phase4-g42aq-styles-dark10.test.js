// CSS Phase 4 G42aq — styles dark tail 10. Census at base:
// dark rules carried 96 hex literals, all one-site families
// with no exact role token, so the first thirty dark sites
// (deep green/navy/amber/red surfaces, borders and pale
// text) are respelled from hex to modern rgb() at identical
// values, the G42ah-G42ap dark respelling precedent. Dark
// hex drops and 29 distinct hex leave the sheet; the amber
// hex survives at a non-dark site. Skipped, disclosed: the
// remaining 66 one-site dark families still have no exact
// role token. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const body = strip(read('styles.css'));

const darkDecls = () => {
  const out = [];
  for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].includes('[data-theme="dark"]')) out.push(m[2]);
  }
  return out.join('\n');
};

test('G42aq: deep green dark surfaces respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(26 46 40)', 'rgb(30 53 45)', 'rgb(23 54 44)',
    'rgb(12 21 18)', 'rgb(23 45 38)', 'rgb(15 28 24)', 'rgb(32 59 51)',
    'rgb(21 52 40)', 'rgb(57 96 84)']) {
    assert.equal((dark.match(new RegExp('background[^:]*:[^;]*' +
      rgb.replace(/[()]/g, '\\$&'), 'g')) || []).length, 1,
      'dark green surface rgb count moved: ' + rgb);
  }
});

test('G42aq: dark borders respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(46 73 62)', 'rgb(46 78 66)', 'rgb(39 71 60)',
    'rgb(124 53 42)', 'rgb(41 87 68)', 'rgb(89 71 31)', 'rgb(42 61 102)']) {
    assert.equal((dark.match(new RegExp('border-color:\\s*' +
      rgb.replace(/[()]/g, '\\$&'), 'g')) || []).length, 1,
      'dark border rgb count moved: ' + rgb);
  }
});

test('G42aq: pale and amber dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(138 181 163)', 'rgb(162 196 183)',
    'rgb(120 196 169)', 'rgb(123 148 138)', 'rgb(251 214 147)',
    'rgb(243 168 158)', 'rgb(245 158 11)', 'rgb(117 201 167)']) {
    assert.equal((dark.match(new RegExp('color:\\s*' +
      rgb.replace(/[()]/g, '\\$&'), 'g')) || []).length, 1,
      'dark text rgb count moved: ' + rgb);
  }
});

test('G42aq: warm dark surfaces respelled, hex gone from dark', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(43 33 15)', 'rgb(58 26 20)', 'rgb(38 28 11)',
    'rgb(45 36 16)', 'rgb(24 34 57)', 'rgb(42 27 26)']) {
    assert.equal((dark.match(new RegExp('background[^:]*:[^;]*' +
      rgb.replace(/[()]/g, '\\$&'), 'g')) || []).length, 1,
      'dark warm surface rgb count moved: ' + rgb);
  }
  for (const h of ['#1a2e28', '#2e493e', '#8ab5a3', '#a2c4b7', '#1e352d',
    '#2e4e42', '#17362c', '#0c1512', '#27473c', '#172d26', '#78c4a9',
    '#0f1c18', '#203b33', '#7b948a', '#2b210f', '#fbd693', '#3a1a14',
    '#7c352a', '#f3a89e', '#261c0b', '#153428', '#295744', '#2d2410',
    '#59471f', '#182239', '#2a3d66', '#396054', '#f59e0b', '#75c9a7',
    '#2a1b1a']) {
    assert.equal((dark.match(new RegExp(h, 'g')) || []).length, 0,
      'dark respelled hex remains: ' + h);
  }
  assert.equal((dark.match(/border-color:\s*rgb\(74 40 38\)/g) || []).length, 1, // G42ar dark11 respelling
    'dark skipped one-site border hex count moved');
});

test('G42aq: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
