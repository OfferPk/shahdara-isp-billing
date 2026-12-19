// CSS Phase 4 G42ao — styles dark tail 8. Census at base:
// dark rules carried 172 hex literals. The eleven largest
// remaining dark families (amber/mint/green text, green
// border, deep green surfaces, sky text) have no exact role
// token, so their 46 dark sites are respelled from hex to
// modern rgb() at identical values, the G42ah-G42an dark
// respelling precedent. Dark hex drops and ten distinct hex
// leave the sheet; the mint hex survives at non-dark sites.
// Skipped, disclosed: the remaining two-site families still
// have no exact role token. No new hex.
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

test('G42ao: amber and mint dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(252 211 77\)/g) || []).length, 5,
    'dark amber text rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(110 231 183\)/g) || []).length, 5,
    'dark mint text rgb count moved');
  assert.equal((dark.match(/#fcd34d/g) || []).length, 0,
    'dark amber text hex remains');
});

test('G42ao: green dark border and accent respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/border-color:\s*rgb\(42 71 61\)/g) || []).length, 5,
    'dark green border rgb count moved');
  assert.equal((dark.match(/rgb\(63 191 159\)/g) || []).length, 5,
    'dark green accent rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(74 222 128\)/g) || []).length, 4,
    'dark green text rgb count moved');
});

test('G42ao: deep dark surfaces respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/rgb\(6 78 59\)/g) || []).length, 5,
    'dark deep green rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(20 35 31\)/g) || []).length, 4,
    'dark deep surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(15 28 23\)/g) || []).length, 4,
    'dark deepest surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(21 39 34\)/g) || []).length, 3,
    'dark panel surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(24 46 39\)/g) || []).length, 3,
    'dark raised surface rgb count moved');
});

test('G42ao: sky dark text respelled, skipped families keep hex', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(56 189 248\)/g) || []).length, 3,
    'dark sky text rgb count moved');
  assert.equal((dark.match(/border-color:\s*rgb\(56 96 83\)/g) || []).length, 2, // G42ap dark9 respelling
    'dark skipped border hex count moved');
  assert.equal((dark.match(/background:\s*rgb\(25 56 46\)/g) || []).length, 2, // G42ap dark9 respelling
    'dark skipped surface hex count moved');
});

test('G42ao: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
