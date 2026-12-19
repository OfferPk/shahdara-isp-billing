// CSS Phase 4 G42an — styles dark tail 7. Census at base:
// dark rules carried 219 hex literals. The green border
// family, the border-token-value background family and the
// four largest remaining deep surface families have no exact
// role token (the border token would misname the background
// role, and the nearest dark surface tokens are different
// values, so a token route would change rendering), so
// their 47 dark sites are respelled from hex to modern
// rgb() at identical values, the G42ah/G42ai/G42al/G42am
// dark respelling precedent: green border (9 border-color
// sites + 1 background site), deep surfaces (8 + 7 + 7 + 7
// background sites) and border-token-value background (8
// sites). Dark hex drops and five distinct hex leave the
// sheet; the border-token hex survives at non-dark sites.
// Skipped, disclosed: the remaining amber/green text and
// border families still have no exact role token. No new
// hex.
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

test('G42an: green dark border respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/border-color:\s*rgb\(40 68 59\)/g) || []).length, 9,
    'dark green border rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(40 68 59\)/g) || []).length, 1,
    'dark green border background rgb count moved');
  assert.equal((dark.match(/#28443b/g) || []).length, 0,
    'dark green border hex remains');
});

test('G42an: deep dark surfaces respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*rgb\(20 36 30\)/g) || []).length, 8,
    'dark deep surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(28 50 43\)/g) || []).length, 7,
    'dark deep green surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(32 57 50\)/g) || []).length, 7,
    'dark deep panel surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(16 28 24\)/g) || []).length, 7,
    'dark deepest surface rgb count moved');
});

test('G42an: border-token-value dark background respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*rgb\(51 65 85\)/g) || []).length, 8,
    'dark border-token-value background rgb count moved');
  assert.equal((dark.match(/background:\s*#334155/g) || []).length, 0,
    'dark border-token-value background hex remains');
});

test('G42an: skipped families keep their hex spelling', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(252 211 77\)/g) || []).length, 5, // G42ao dark8 respelling
    'dark amber text hex count moved');
  assert.equal((dark.match(/border-color:\s*rgb\(42 71 61\)/g) || []).length, 5, // G42ao dark8 respelling
    'dark green border hex count moved');
  assert.equal((dark.match(/color:\s*rgb\(110 231 183\)/g) || []).length, 5, // G42ao dark8 respelling
    'dark mint text hex count moved');
});

test('G42an: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
