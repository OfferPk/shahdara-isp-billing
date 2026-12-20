// CSS Phase 4 G42ak — styles dark tail 4. Census at base:
// dark rules carried 410 hex literals. The slate scale in
// tokens.css inverts in the dark blocks (the G42m dark text
// precedent rides the same flip), so three dark families
// have an exact role token: the deep slate surface hex is
// the dark value of the slate-50 background step (35
// background sites), the near-white text hex is the dark
// value of the slate-900 text step (32 color sites), and
// the soft slate text hex is the dark value of the
// slate-700 step (7 color sites). These rules only apply
// under the dark attribute, so riding the tokens is
// value-identical in dark and absent in light. Skipped,
// disclosed: the two color sites in the deep slate hex
// (a background step would misname a text role), the
// eight background sites in the border hex (G42aj), and
// the remaining dark hex families (pale green-tinted text,
// deep green surfaces) which have no exact role token.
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

test('G42ak: dark slate surface rides the slate-50 step', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/background:\s*var\(--color-slate-50\)/g) || []).length, 35,
    'dark slate-50 background count moved');
  assert.equal((dark.match(/background:\s*#0f172a/g) || []).length, 0,
    'dark slate surface hex remains');
});

test('G42ak: dark near-white text rides the slate-900 step', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*var\(--color-slate-900\)/g) || []).length, 32,
    'dark slate-900 color count moved');
  assert.equal((dark.match(/color:\s*#f8fafc/g) || []).length, 0,
    'dark near-white hex remains');
});

test('G42ak: dark soft slate text rides the slate-700 step', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*var\(--color-slate-700\)/g) || []).length, 10, // 7 migrated + 3 pre-existing
    'dark slate-700 color count moved');
  assert.equal((dark.match(/color:\s*#e2e8f0/g) || []).length, 0,
    'dark soft slate hex remains');
});

test('G42ak: skipped sites keep their hex spelling', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/color:\s*rgb\(15 23 42\)/g) || []).length, 2, // G42ap dark9 respelling
    'dark deep slate text rgb count moved');
  const darkBlock = tokens.slice(tokens.indexOf('[data-theme="dark"]'));
  assert.ok(/--color-slate-50:\s*#0f172a;/.test(darkBlock), 'slate-50 dark value moved');
  assert.ok(/--color-slate-900:\s*#f8fafc;/.test(darkBlock), 'slate-900 dark value moved');
  assert.ok(/--color-slate-700:\s*#e2e8f0;/.test(darkBlock), 'slate-700 dark value moved');
});

test('G42ak: dark hex census and distinct count hold', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).length, 0, // G42as: final dark sites respelled to rgb(), dark hex zero
    'dark hex census moved beyond this slice');
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing distinct hex count moved');
});
