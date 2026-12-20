// CSS Phase 4 G42ai — styles dark tail 2. Census at base:
// after the first dark slice, thirty-one legacy rgba
// literals remained inside dark rules — slate, deep-green,
// teal, orange and black shadow families behind dark
// surfaces, badges and shadows. This slice respells all
// thirty-one in the modern space-slash form, value-
// identical in both themes, closing the dark rgba lane.
// No token flip is taken: these hues have no exact stable
// token that names their role, and the nearest slate
// tokens flip in dark, so a token route would misname or
// flip. Skipped, disclosed: the dark hex families and the
// slate/pale base families still need flip-safe treatment;
// the important and inline tails follow the dark lane.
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

test('G42ai: no legacy rgba remains in a dark rule', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/rgba\(/g) || []).length, 0,
    'legacy rgba remains in a dark rule');
  assert.equal((body.match(/rgba\(/g) || []).length, 144, // G22c: selected blue rgba gone
    'sheet rgba total moved beyond this slice');
});

test('G42ai: migrated families ride the modern spelling', () => {
  const dark = darkDecls();
  const modern = {
    'rgb(21 39 34 / 92%)': 3, 'rgb(22 101 52 / 35%)': 2,
    'rgb(63 191 159 /': 4, 'rgb(14 91 77 /': 3,
    'rgb(249 115 22 /': 2, 'rgb(20 184 166 /': 2,
    'rgb(148 163 184 /': 2, 'rgb(0 0 0 /': 2,
  };
  for (const [spelling, count] of Object.entries(modern)) {
    assert.equal(dark.split(spelling).length - 1, count,
      spelling + ' dark count moved');
  }
});

test('G42ai: alpha steps are preserved', () => {
  const dark = darkDecls();
  for (const spelling of [
    'rgb(148 163 184 / 18%)', 'rgb(148 163 184 / 30%)',
    'rgb(0 0 0 / 35%)', 'rgb(0 0 0 / 50%)',
    'rgb(45 212 191 / 35%)', 'rgb(56 189 248 / 20%)',
    'rgb(30 41 59 / 45%)', 'rgb(3 105 161 / 35%)',
  ]) {
    assert.ok(dark.includes(spelling), spelling + ' alpha step lost');
  }
});

test('G42ai: migrated sites keep their colour roles', () => {
  const nav = body.indexOf('[data-theme="dark"] .mobile-bottom-nav{');
  assert.ok(nav >= 0
    && body.slice(nav, nav + 200)
      .includes('background:rgb(21 39 34 / 92%)'),
    'bottom nav dark surface role lost');
  assert.ok(nav >= 0
    && body.slice(nav, nav + 220)
      .includes('box-shadow:0 -4px 18px rgb(0 0 0 / 35%)'),
    'bottom nav dark shadow role lost');
});

test('G42ai: distinct hex count holds', () => {
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
});
