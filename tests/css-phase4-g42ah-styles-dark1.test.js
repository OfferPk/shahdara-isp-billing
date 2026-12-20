// CSS Phase 4 G42ah — styles dark tail 1. Census at base:
// the sheet carries hundreds of explicit dark rules; inside
// them, eighty legacy rgba literals remained, and forty-nine
// of those are the four semantic tint families (emerald,
// red, amber, sky) behind dark badges, pills and selected
// rows. This slice respells those forty-nine in the modern
// space-slash form, value-identical in both themes — the
// same move the dashboard dark tail closed with. No token
// flip is taken: the only exact stable tokens for these
// hues are risk-scale names that would mislabel badge
// roles, and the sky hue has no stable token at all (its
// nearest token flips in dark), so a token route would
// either misname or flip. Skipped, disclosed: the other
// thirty-one dark rgba literals (slate, deep-green and
// black shadow families) and the dark hex families stay
// for later slices; the slate and pale base families
// still need flip-safe treatment. No new hex.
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

test('G42ah: semantic dark tints ride the modern spelling', () => {
  const dark = darkDecls();
  const modern = {
    'rgb(16 185 129 /': 17, 'rgb(239 68 68 /': 14,
    'rgb(245 158 11 /': 13, 'rgb(2 132 199 /': 4, // G22c: selected row dark blue twin removed
  };
  for (const [spelling, count] of Object.entries(modern)) {
    assert.equal(dark.split(spelling).length - 1, count,
      spelling + ' dark count moved');
  }
  assert.ok(!/rgba\(\s*(16,\s*185,\s*129|239,\s*68,\s*68|245,\s*158,\s*11|2,\s*132,\s*199)\s*,/.test(dark),
    'legacy semantic rgba remains in a dark rule');
});

test('G42ah: alpha steps are preserved per family', () => {
  const dark = darkDecls();
  for (const spelling of [
    'rgb(16 185 129 / 25%)', 'rgb(16 185 129 / 50%)',
    'rgb(245 158 11 / 20%)', 'rgb(245 158 11 / 40%)',
    'rgb(239 68 68 / 15%)', 'rgb(239 68 68 / 30%)',
    'rgb(2 132 199 / 18%)', 'rgb(2 132 199 / 25%)',
  ]) {
    assert.ok(dark.includes(spelling), spelling + ' alpha step lost');
  }
});

test('G42ah: migrated sites keep their colour roles', () => {
  const healthy = body.indexOf('[data-theme="dark"] .safety-badge.badge-healthy');
  assert.ok(healthy >= 0
    && body.slice(healthy, healthy + 160)
      .includes('background:rgb(16 185 129 / 25%)'),
    'healthy badge tint role lost');
  const critical = body.indexOf('[data-theme="dark"] .aging-pill-critical');
  assert.ok(critical >= 0
    && /background: rgb\(239 68 68 \/ 20%\)/
      .test(body.slice(critical, critical + 200)),
    'critical pill tint role lost');
  // G22c: selected row is mint/green in both themes, dark twin gone.
  assert.ok(body.includes('.customer-table-row.is-selected {\n  background: var(--mint);'),
    'selected row tint role lost');
});

test('G42ah: remaining dark rgba tail stays untouched', () => {
  const dark = darkDecls();
  assert.equal((dark.match(/rgba\(/g) || []).length, 0, // G42ai respelled the last dark rgba
    'dark rgba tail moved; later slices own it');
  assert.equal((body.match(/rgba\(/g) || []).length, 144, // G42ai: 176-31; G22c: selected blue rgba gone
    'sheet rgba total moved beyond this slice');
});

test('G42ah: distinct hex count holds', () => {
  const hexes = body.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  assert.equal(new Set(hexes).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(new Set(hexes).size));
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */
    'lowercasing ratchet must stay put');
});
