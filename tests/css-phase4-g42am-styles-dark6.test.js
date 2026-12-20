// CSS Phase 4 G42am — styles dark tail 6. Census at base:
// dark rules carried 277 hex literals. The pale slate text
// family and the two largest deep surface families have no
// exact role token (the nearest dark ink/surface tokens are
// different values, so a token route would change
// rendering), so their 58 dark sites are respelled from hex
// to modern rgb() at identical values, the G42ah/G42ai/
// G42al dark respelling precedent: pale slate text (26
// color sites), deep green surface (20 background sites)
// and deep navy surface (12 background sites). Dark hex
// drops and two distinct hex leave the sheet; the pale
// slate hex survives at non-dark sites. Skipped, disclosed:
// the remaining dark border/surface families still have no
// exact role token, and the border-token hex on background
// sites would misname the role. No new hex.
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

test('G42am: pale slate dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(241 245 249\)/g) || []).length, 26,
    'dark pale slate text rgb count moved');
  assert.equal((dark.match(/color:\s*#f1f5f9/g) || []).length, 0,
    'dark pale slate text hex remains');
});

test('G42am: deep green dark surface respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*rgb\(25 46 39\)/g) || []).length, 20,
    'dark deep green surface rgb count moved');
  assert.equal((dark.match(/background:\s*#192e27/g) || []).length, 0,
    'dark deep green surface hex remains');
});

test('G42am: deep navy dark surface respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*rgb\(17 26 46\)/g) || []).length, 12,
    'dark deep navy surface rgb count moved');
  assert.equal((dark.match(/background:\s*#111a2e/g) || []).length, 0,
    'dark deep navy surface hex remains');
});

test('G42am: skipped families keep their hex spelling', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/border-color:\s*rgb\(40 68 59\)/g) || []).length, 9, // G42an dark7 respelling
    'dark green border hex count moved');
  assert.equal((dark.match(/background:\s*rgb\(20 36 30\)/g) || []).length, 8, // G42an dark7 respelling
    'dark deep surface hex count moved');
  assert.equal((dark.match(/background:\s*rgb\(51 65 85\)/g) || []).length, 8, // G42an dark7 respelling
    'dark border-token background hex count moved');
});

test('G42am: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
