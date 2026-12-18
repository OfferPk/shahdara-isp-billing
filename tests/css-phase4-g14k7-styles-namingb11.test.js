// CSS Phase 4 G14k7 — styles Naming-B four-site hues ride.
// The next most frequent remaining hues with no exact
// token (four sites each, file order: paid border,
// offline border, offline bg) are named at their
// exact rendered values in tokens.css and ridden by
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

test('G14k7-1: census — four-site hues close, distinct falls by three', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 547 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */, 'distinct hex');
  assert.equal(lower.split('#a8d6ba').length - 1, 0, 'paid border literals left');
  assert.equal(lower.split('#dfb4b1').length - 1, 0, 'offline border literals left');
  assert.equal(lower.split('#fff1f0').length - 1, 0, 'offline bg literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues compact re-derive 2026-12-18 */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k7-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-paid-border)').length - 1, 4);
  assert.equal(styles.split('var(--color-offline-border)').length - 1, 4);
  assert.equal(styles.split('var(--color-offline-bg)').length - 1, 4);
  assert.equal((styles.match(/var\(--/g) || []).length, 7116 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */,
    'token reads');
});

test('G14k7-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-paid-border', '#a8d6ba'],
    ['--color-offline-border', '#dfb4b1'],
    ['--color-offline-bg', '#fff1f0']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k7-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.status-received,.report-status-paid,', 'var(--color-paid-border)'],
    ['.service-choice-offline{', 'var(--color-offline-border)'],
    ['.service-choice-offline{', 'var(--color-offline-bg)'],
    ['.customer-service-offline {', 'var(--color-offline-bg)'],
    ['.customer-card-meta-chip--offline {', 'var(--color-offline-border)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#a8d6ba'), sel);
    assert.ok(!rule.toLowerCase().includes('#dfb4b1'), sel);
    assert.ok(!rule.toLowerCase().includes('#fff1f0'), sel);
  }
});

test('G14k7-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
