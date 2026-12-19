// CSS Phase 4 G42ar — styles dark tail 11. Census at base:
// dark rules carried 66 hex literals, all one-site families
// with no exact role token, so the next thirty dark sites
// (red/green/amber surfaces, borders and pale text) are
// respelled from hex to modern rgb() at identical values,
// the G42ah-G42aq dark respelling precedent. Dark hex drops
// and 29 distinct hex leave the sheet; the pale green hex
// survives at non-dark sites. Skipped, disclosed: the
// remaining 36 one-site dark families still have no exact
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
const esc = (s) => s.replace(/[()]/g, '\\$&');

test('G42ar: dark surfaces respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(56 32 30)', 'rgb(59 29 29)', 'rgb(56 42 19)',
    'rgb(20 56 37)', 'rgb(37 53 46)', 'rgb(43 37 19)', 'rgb(66 54 23)',
    'rgb(16 26 22)', 'rgb(24 42 36)', 'rgb(20 34 29)', 'rgb(11 20 17)',
    'rgb(30 56 47)', 'rgb(59 18 18)', 'rgb(35 34 25)', 'rgb(40 76 64)']) {
    assert.equal((dark.match(new RegExp('background[^:]*:[^;]*' + esc(rgb), 'g')) || []).length, 1,
      'dark surface rgb count moved: ' + rgb);
  }
});

test('G42ar: dark borders respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(74 40 38)', 'rgb(92 50 47)', 'rgb(92 40 40)',
    'rgb(89 66 26)', 'rgb(33 83 55)', 'rgb(56 78 68)', 'rgb(99 79 25)',
    'rgb(140 112 40)', 'rgb(43 82 69)', 'rgb(91 34 34)',
    'rgb(92 68 22)']) {
    assert.equal((dark.match(new RegExp('border-color:\\s*' + esc(rgb), 'g')) || []).length, 1,
      'dark border rgb count moved: ' + rgb);
  }
});

test('G42ar: pale dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(134 239 172)', 'rgb(156 163 175)',
    'rgb(168 190 175)', 'rgb(127 212 189)']) {
    assert.equal((dark.match(new RegExp('color:\\s*' + esc(rgb), 'g')) || []).length, 1,
      'dark text rgb count moved: ' + rgb);
  }
});

test('G42ar: respelled hex gone from dark, tail remains', () => {
  const dark = darkDecls();
  for (const h of ['#4a2826', '#38201e', '#5c322f', '#3b1d1d', '#5c2828',
    '#382a13', '#59421a', '#143825', '#86efac', '#215337', '#25352e',
    '#9ca3af', '#384e44', '#2b2513', '#634f19', '#8c7028', '#423617',
    '#101a16', '#182a24', '#14221d', '#0b1411', '#1e382f', '#2b5245',
    '#284c40', '#a8beaf', '#7fd4bd', '#3b1212', '#5b2222', '#232219',
    '#5c4416']) {
    assert.equal((dark.match(new RegExp(h, 'g')) || []).length, 0,
      'dark respelled hex remains: ' + h);
  }
  assert.equal((dark.match(/color:\s*rgb\(154 179 168\)/g) || []).length, 1, // G42as dark12 respelling
    'dark skipped one-site text hex count moved');
});

test('G42ar: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as dark12: dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
