// CSS Phase 4 G14k1 — styles Naming-B next hues ride.
// The next most frequent remaining hues with no exact
// token (six sites each: action ink green, surface
// card faint, muted ink green) are named at their
// exact rendered values in tokens.css and ridden by
// styles.css in this same slice, so no literal
// remains in styles.css declarations. The names are
// defined once and never redefined for dark or print,
// so every ridden site renders the identical colour
// in both themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();

test('G14k1-1: census — Naming-B next hues close, distinct falls by three', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */, 'distinct hex');
  assert.equal(lower.split('#426459').length - 1, 0, 'action ink literals left');
  assert.equal(lower.split('#fbfdfc').length - 1, 0, 'surface card literals left');
  assert.equal(lower.split('#60736b').length - 1, 0, 'muted ink literals left');
});

test('G14k1-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-action-ink-green)').length - 1, 6);
  assert.equal(styles.split('var(--color-surface-card-faint)').length - 1, 6);
  assert.equal(styles.split('var(--color-muted-ink-green)').length - 1, 6);
  assert.equal((styles.match(/var\(--/g) || []).length, 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */,
    'token reads');
});

test('G14k1-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-action-ink-green', '#426459'],
    ['--color-surface-card-faint', '#fbfdfc'],
    ['--color-muted-ink-green', '#60736b']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k1-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.edit-payment{', 'var(--color-action-ink-green)'],
    ['.global-result-action{', 'var(--color-action-ink-green)'],
    ['.transaction-card:hover{', 'var(--color-surface-card-faint)'],
    ['.saved-closing-card,', 'var(--color-surface-card-faint)'],
    ['.business-health-heading p{', 'var(--color-muted-ink-green)'],
    ['.smart-alert-card p,', 'var(--color-muted-ink-green)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#426459'), sel);
    assert.ok(!rule.toLowerCase().includes('#fbfdfc'), sel);
    assert.ok(!rule.toLowerCase().includes('#60736b'), sel);
  }
});

test('G14k1-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
