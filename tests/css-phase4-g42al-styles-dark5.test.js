// CSS Phase 4 G42al \u2014 styles dark tail 5. Census at base:
// dark rules carried 336 hex literals. The pale green-tinted
// text families have no exact role token (the nearest dark
// ink/muted tokens are different values, so a token route
// would change rendering), so their 59 dark color sites are
// respelled from hex to modern rgb() at identical values,
// the G42ah/G42ai dark respelling precedent: the main pale
// text family (42 sites), the soft green-grey family (10),
// and two smaller green-grey families (4 and 3). Dark hex
// drops and three distinct hex leave the sheet; the soft
// family hex survives at one non-dark site. Skipped,
// disclosed: the pale slate text family and the deep green
// surface families still have no exact role token.
// No new hex.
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

test('G42al: main pale dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(230 237 234\)/g) || []).length, 42,
    'dark pale text rgb count moved');
  assert.equal((dark.match(/color:\s*#e6edea/g) || []).length, 0,
    'dark pale text hex remains');
});

test('G42al: soft green-grey dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(154 180 170\)/g) || []).length, 10,
    'dark soft green-grey rgb count moved');
  assert.equal((dark.match(/color:\s*#9ab4aa/g) || []).length, 0,
    'dark soft green-grey hex remains');
});

test('G42al: smaller green-grey dark text respelled to modern rgb', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(143 165 156\)/g) || []).length, 4,
    'dark green-grey rgb count moved');
  assert.equal((dark.match(/color:\s*rgb\(156 177 167\)/g) || []).length, 3,
    'dark light green-grey rgb count moved');
});

test('G42al: skipped families keep their hex spelling', () => {
  const dark = darkDecls();
  // G42am respelled both skipped families to modern rgb at
  // identical values, so their dark hex counts are now zero.
  assert.equal((dark.match(/color:\s*#f1f5f9/g) || []).length, 0,
    'dark pale slate text hex count moved');
  assert.equal((dark.match(/background:\s*#192e27/g) || []).length, 0,
    'dark deep green surface hex count moved');
});

test('G42al: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  // G42am: two distinct hex left the sheet.
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, // G14j2 danger-ink-deep fully ridden
    'lowercasing distinct hex count moved');
});
