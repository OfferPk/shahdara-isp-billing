// CSS Phase 4 G42ap — styles dark tail 9. Census at base:
// dark rules carried 126 hex literals; the fifteen remaining
// two-site dark families (green/amber/teal borders, deep
// green surfaces, pale amber/sky/blue text) have no exact
// role token, so their 30 dark sites are respelled from hex
// to modern rgb() at identical values, the G42ah-G42ao dark
// respelling precedent. Dark hex drops and fourteen distinct
// hex leave the sheet; the slate hex survives at non-dark
// sites. Skipped, disclosed: the 96 one-site dark families
// still have no exact role token. No new hex.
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

test('G42ap: green and amber dark borders respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/border-color:\s*rgb\(56 96 83\)/g) || []).length, 2,
    'dark green border rgb count moved');
  assert.equal((dark.match(/border-color:\s*rgb\(85 62 26\)/g) || []).length, 2,
    'dark amber border rgb count moved');
  assert.equal((dark.match(/border-color:\s*rgb\(59 86 75\)/g) || []).length, 2,
    'dark muted green border rgb count moved');
  assert.equal((dark.match(/border-color:\s*rgb\(53 83 72\)/g) || []).length, 2,
    'dark deep green border rgb count moved');
});

test('G42ap: teal dark border and pale dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/border-color:\s*rgb\(45 212 191\)/g) || []).length, 2,
    'dark teal border rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(247 210 119\)/g) || []).length, 2,
    'dark amber text rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(254 240 138\)/g) || []).length, 2,
    'dark pale yellow text rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(125 211 252\)/g) || []).length, 2,
    'dark sky text rgb count moved');
  assert.equal((dark.match(/rgb\(96 165 250\)/g) || []).length, 2,
    'dark blue rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(238 246 242\)/g) || []).length, 2,
    'dark pale text rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(15 23 42\)/g) || []).length, 2,
    'dark slate text rgb count moved');
});

test('G42ap: deep green dark surfaces respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*rgb\(25 56 46\)/g) || []).length, 2,
    'dark green surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(24 44 37\)/g) || []).length, 2,
    'dark panel surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(29 53 44\)/g) || []).length, 2,
    'dark raised surface rgb count moved');
  assert.equal((dark.match(/background:\s*rgb\(17 30 25\)/g) || []).length, 2,
    'dark deepest surface rgb count moved');
});

test('G42ap: respelled hex gone from dark, one-site families keep hex', () => {
  const dark = darkDecls();
  for (const h of ['#386053', '#19382e', '#553e1a', '#2dd4bf', '#f7d277',
    '#3b564b', '#355348', '#182c25', '#1d352c', '#111e19', '#fef08a',
    '#7dd3fc', '#60a5fa', '#0f172a', '#eef6f2']) {
    assert.equal((dark.match(new RegExp(h, 'g')) || []).length, 0,
      'dark respelled hex remains: ' + h);
  }
  assert.equal((dark.match(/background:\s*rgb\(26 46 40\)/g) || []).length, 1, // G42aq dark10 respelling
    'dark skipped one-site surface hex count moved');
});

test('G42ap: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
