// CSS Phase 4 G14k5 — styles Naming-B mist/slate/sage ride.
// The remaining five-site hues with no exact token
// (mist border, slate ink; the user-specified WhatsApp
// green is deliberately untouched) plus the first
// four-site hue in file order (sage ink) are named at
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

test('G14k5-1: census — mist/slate/sage close, distinct falls by three', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 547 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */, 'distinct hex');
  assert.equal(lower.split('#d8e6de').length - 1, 0, 'mist border literals left');
  assert.equal(lower.split('#4a5568').length - 1, 0, 'slate ink literals left');
  assert.equal(lower.split('#5b7068').length - 1, 0, 'sage ink literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues compact re-derive 2026-12-18 */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k5-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-mist-border)').length - 1, 5);
  assert.equal(styles.split('var(--color-slate-ink)').length - 1, 5);
  assert.equal(styles.split('var(--color-sage-ink)').length - 1, 4);
  assert.equal((styles.match(/var\(--/g) || []).length, 7116 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */,
    'token reads');
});

test('G14k5-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-mist-border', '#d8e6de'],
    ['--color-slate-ink', '#4a5568'],
    ['--color-sage-ink', '#5b7068']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k5-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.detail-identity-action{', 'var(--color-mist-border)'],
    ['.profile-completion-pill{', 'var(--color-mist-border)'],
    ['.invoice-meta-block {', 'var(--color-slate-ink)'],
    ['.party-line {', 'var(--color-slate-ink)'],
    ['.count-badge{', 'var(--color-sage-ink)'],
    ['.chart-legend{', 'var(--color-sage-ink)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#d8e6de'), sel);
    assert.ok(!rule.toLowerCase().includes('#4a5568'), sel);
    assert.ok(!rule.toLowerCase().includes('#5b7068'), sel);
  }
});

test('G14k5-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
