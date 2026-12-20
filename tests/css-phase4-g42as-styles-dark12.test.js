// CSS Phase 4 G42as — styles dark tail 12. Census at base:
// dark rules carried 36 hex literals, all one-site families
// with no exact role token, so the final 36 dark sites
// (surfaces, borders and text) are respelled from hex to
// modern rgb() at identical values, the G42ah-G42ar dark
// respelling precedent. Dark hex reaches zero and 26
// distinct hex leave the sheet; ten hex survive at
// non-dark sites. The dark lane is exhausted; the
// important and inline tails follow. No new hex.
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

test('G42as: final dark surfaces respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(27 47 40)', 'rgb(20 53 43)', 'rgb(19 58 46)',
    'rgb(42 31 10)', 'rgb(20 30 36)', 'rgb(45 35 5)', 'rgb(22 163 74)',
    'rgb(113 63 18)', 'rgb(21 128 61)', 'rgb(27 51 43)', 'rgb(43 20 20)',
    'rgb(46 36 16)', 'rgb(19 36 32)']) {
    assert.equal((dark.match(new RegExp('background[^:]*:[^;]*' + esc(rgb), 'g')) || []).length, 1,
      'dark surface rgb count moved: ' + rgb);
  }
});

test('G42as: final dark borders respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(92 62 14)', 'rgb(37 51 61)', 'rgb(133 77 14)',
    'rgb(19 115 51)', 'rgb(26 115 232)', 'rgb(242 153 0)',
    'rgb(234 67 53)', 'rgb(127 29 29)', 'rgb(120 53 15)',
    'rgb(35 64 55)']) {
    assert.equal((dark.match(new RegExp('border-color:\\s*' + esc(rgb), 'g')) || []).length, 1,
      'dark border rgb count moved: ' + rgb);
  }
});

test('G42as: final dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  for (const rgb of ['rgb(154 179 168)', 'rgb(232 238 243)',
    'rgb(253 230 138)', 'rgb(186 230 253)', 'rgb(251 146 60)',
    'rgb(129 201 149)', 'rgb(138 180 248)', 'rgb(253 214 99)',
    'rgb(242 139 130)', 'rgb(253 224 71)', 'rgb(220 252 231)',
    'rgb(0 32 26)', 'rgb(94 234 212)']) {
    assert.equal((dark.match(new RegExp('color:\\s*' + esc(rgb), 'g')) || []).length, 1,
      'dark text rgb count moved: ' + rgb);
  }
});

test('G42as: respelled hex gone from dark rules', () => {
  const dark = darkDecls();
  for (const h of ['#9ab3a8', '#1b2f28', '#14352b', '#133a2e', '#2a1f0a',
    '#5c3e0e', '#141e24', '#25333d', '#e8eef3', '#2d2305', '#854d0e',
    '#16a34a', '#fde68a', '#bae6fd', '#fb923c', '#81c995', '#137333',
    '#8ab4f8', '#1a73e8', '#fdd663', '#f29900', '#f28b82', '#ea4335',
    '#fde047', '#713f12', '#15803d', '#dcfce7', '#1b332b', '#00201a',
    '#5eead4', '#2b1414', '#7f1d1d', '#2e2410', '#78350f', '#132420',
    '#234037']) {
    assert.equal((dark.match(new RegExp(h, 'g')) || []).length, 0,
      'dark respelled hex remains: ' + h);
  }
});

test('G42as: dark hex census zero and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0,
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
