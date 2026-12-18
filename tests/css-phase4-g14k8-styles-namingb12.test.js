// CSS Phase 4 G14k8 — styles Naming-B four-site hues ride.
// The next most frequent remaining hues with no exact
// token (four sites each, file order: heading ink,
// chart amber, pale mist) are named at their exact
// rendered values in tokens.css and ridden by
// styles.css in this same slice, so no literal
// remains in styles.css declarations. The names are
// defined once and never redefined for dark or
// print, so every ridden site renders the identical
// colour in both themes. The user-specified WhatsApp
// green stays a literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();

test('G14k8-1: census — four-site hues close, distinct falls by three', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 547 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */, 'distinct hex');
  assert.equal(lower.split('#244a3e').length - 1, 0, 'heading ink literals left');
  assert.equal(lower.split('#efaa47').length - 1, 0, 'chart amber literals left');
  assert.equal(lower.split('#f6faf8').length - 1, 0, 'pale mist literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues compact re-derive 2026-12-18 */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k8-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-heading-ink)').length - 1, 4);
  assert.equal(styles.split('var(--color-chart-amber)').length - 1, 4);
  assert.equal(styles.split('var(--color-pale-mist)').length - 1, 4);
  assert.equal((styles.match(/var\(--/g) || []).length, 7116 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */,
    'token reads');
});

test('G14k8-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-heading-ink', '#244a3e'],
    ['--color-chart-amber', '#efaa47'],
    ['--color-pale-mist', '#f6faf8']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k8-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.phase3-heading h3,.table-heading h3,.chart-card h3{', 'var(--color-heading-ink)'],
    ['.customer-lifetime-value h4{', 'var(--color-heading-ink)'],
    ['.chart-bar-second{', 'var(--color-chart-amber)'],
    ['.offline-segment{', 'var(--color-chart-amber)'],
    ['.table-scroll thead th{background:', 'var(--color-pale-mist)'],
    ['.network-issues-list li.has-incidents{', 'var(--color-pale-mist)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#244a3e'), sel);
    assert.ok(!rule.toLowerCase().includes('#efaa47'), sel);
    assert.ok(!rule.toLowerCase().includes('#f6faf8'), sel);
  }
});

test('G14k8-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
