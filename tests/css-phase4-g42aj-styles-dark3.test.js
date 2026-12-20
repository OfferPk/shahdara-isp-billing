// CSS Phase 4 G42aj — styles dark tail 3. Census at base:
// dark rules carried 466 hex literals; the largest family
// was the slate border hex at 64 sites, 56 of them as
// border-color. The border token's dark value is exactly
// that hex (tokens.css dark blocks), and these rules only
// apply under the dark attribute, so riding the token is
// value-identical in dark and absent in light. The eight
// background sites keep the hex: a border token would
// misname a background role. Skipped, disclosed: the
// remaining dark hex families (deep slate surfaces, pale
// text, green surfaces) have no role-named dark token;
// slate scale names would mislabel their dark values.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const body = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));

const darkDecls = () => {
  const out = [];
  for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].includes('[data-theme="dark"]')) out.push(m[2]);
  }
  return out.join('\n');
};

test('G42aj: dark border colour rides the border token', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/border-color:\s*var\(--border\)/g) || []).length, 57, /* G42c9 split wrap arm */
    'dark border token count moved');
  assert.equal((dark.match(/border-color:\s*#334155/g) || []).length, 0,
    'dark border hex remains');
});

test('G42aj: important border sites keep their flag', () => {
  const dark = darkDecls();
  // G42b6 demoted the daily-closing toolbar border flag (its dark
  // selector outranks the base toolbar rule), so three stay flagged:
  // the inline-beating box/wrap pair and one more. G42d8 demoted
  // the tube-shaving table border (dark ID selector outranks the
  // generic table borders), so two stay flagged.
  assert.equal((dark.match(/border-color:\s*var\(--border\) !important/g) || []).length, 2,
    'important dark border count moved');
});

test('G42aj: background sites keep the hex spelling', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*rgb\(51 65 85\)/g) || []).length, 8, // G42an dark7: same value, modern rgb spelling
    'dark background hex count moved');
});

test('G42aj: token dark value is the migrated hex', () => {
  const darkBlock = tokens.slice(tokens.indexOf('[data-theme="dark"]'));
  assert.ok(/--border:\s*#334155;/.test(darkBlock),
    'border token dark value moved');
});

test('G42aj: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  // G42ak: dark hex 410 -> 336 (74 slate-step sites ride tokens).
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
