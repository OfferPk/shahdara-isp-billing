// CSS Phase 4 G14k4 — styles Naming-B five-site hues ride.
// The next most frequent remaining hues with no exact
// token (five sites each, file order: health-critical
// bg, health-critical ink, receipt void) are named at
// their exact rendered values in tokens.css and ridden
// by styles.css in this same slice, so no literal
// remains in styles.css declarations. The names are
// defined once and never redefined for dark or
// print, so every ridden site renders the identical
// colour in both themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();

test('G14k4-1: census — Naming-B five-site hues close, distinct falls by three', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */, 'distinct hex');
  assert.equal(lower.split('#ffebea').length - 1, 0, 'health-critical bg literals left');
  assert.equal(lower.split('#a3342d').length - 1, 0, 'health-critical ink literals left');
  assert.equal(lower.split('#a11d1d').length - 1, 0, 'receipt void literals left');
});

test('G14k4-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-health-critical-bg)').length - 1, 5);
  assert.equal(styles.split('var(--color-health-critical-ink)').length - 1, 5);
  assert.equal(styles.split('var(--color-receipt-void)').length - 1, 5);
  assert.equal((styles.match(/var\(--/g) || []).length, 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */,
    'token reads');
});

test('G14k4-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-health-critical-bg', '#ffebea'],
    ['--color-health-critical-ink', '#a3342d'],
    ['--color-receipt-void', '#a11d1d']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k4-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.customer-card-meta-chip--not-set {', 'var(--color-health-critical-bg)'],
    ['.customer-card-health-pill.health-score-low {', 'var(--color-health-critical-ink)'],
    ['.health-critical{', 'var(--color-health-critical-bg)'],
    ['.receipt-img-void {', 'var(--color-receipt-void)'],
    ['.receipt-field dd.receipt-status-void{', 'var(--color-receipt-void)'],
    ['.receipt-void-stamp{', 'var(--color-receipt-void)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#ffebea'), sel);
    assert.ok(!rule.toLowerCase().includes('#a3342d'), sel);
    assert.ok(!rule.toLowerCase().includes('#a11d1d'), sel);
  }
});

test('G14k4-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
