// CSS Phase 4 G14i3 — styles muted-ink ride 2.
// The next twenty-five declaration sites of the
// muted-ink hue ride the root-only exact name from
// G14i0. Defined once and never redefined for dark
// or print, so every ridden site renders the
// identical colour in both themes. Fifty sites stay
// literal for rides three and four, so the distinct
// hex count does not fall yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();

test('G14i3-1: census — sites fall by twenty-five, distinct holds', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */);
  assert.equal(lower.split('#5c6e66').length - 1, 0,
    'muted literals remaining — hue closed by G14i5 ride4');
});

test('G14i3-2: fifty sites ride the muted-ink name', () => {
  assert.equal(styles.split('var(--color-muted-ink)').length - 1, 100);
  assert.equal((styles.match(/var\(--/g) || []).length, 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */ /* G14j2 danger-ink-deep ride +15, Top Defaulters card +15 var reads */,
    'token reads');
});

test('G14i3-3: the name is root-only at the exact literal value', () => {
  const defs = [...tokens.matchAll(/--color-muted-ink\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.deepEqual(defs, ['#5c6e66']);
  assert.ok(tokens.indexOf('--color-muted-ink:')
    < tokens.indexOf('[data-theme="dark"]'));
});

test('G14i3-4: the next ridden selectors carry the name, not the literal', () => {
  for (const sel of ['.customer-lifetime-grid small{',
    '.customer-lifetime-basis{',
    '.new-customers-month-trigger-chevron{', '.new-customers-totals{',
    '.new-customer-date{', '.new-customers-empty{',
    '.new-customers-note{', '.detail-name-sub{', '.detail-known-as{',
    '.customer-known-as{', '.global-result-known-as{',
    '.fcs-known-as{', '.hhl-relationship{', '.hhl-date{',
    '.hhl-none{', '.mvh-annotations li{', '.mvh-annotation-date{',
    '.ncl-annotations li{', '.ncl-annotation-date{', '.ncl-summary{',
    '.ncl-none{', '.mcr-annotations li{', '.mcr-annotation-date{',
    '.mcr-summary{', '.mcr-none{']) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes('var(--color-muted-ink)'), sel);
    assert.ok(!rule.toLowerCase().includes('#5c6e66'), sel);
  }
});

test('G14i3-5: no new hex, important count and near token unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185 /* top-defaulters mobile fix: +6 scoped modal overrides */);
  const near = [...tokens.matchAll(/--color-neutral-500\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.deepEqual(near, ['#586e65'],
    'near muted token keeps its own different value');
});
