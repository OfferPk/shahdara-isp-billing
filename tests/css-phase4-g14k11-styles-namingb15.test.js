// CSS Phase 4 G14k11 — styles Naming-B hues ride,
// continuing the three-site band. The next most
// frequent remaining hues with no exact token
// (pine ink, rose mist, mint line, cream mist and
// archive ink, three sites each, file order) are
// named at their exact rendered values in
// tokens.css and ridden by styles.css in this same
// slice, so no literal remains in styles.css
// declarations or comments. The names are defined
// once and never redefined for dark or print, so
// every ridden site renders the identical colour
// in both themes. The user-specified WhatsApp
// green stays a literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();

test('G14k11-1: census — three-site band continues, distinct falls by five', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */, 'distinct hex');
  assert.equal(lower.split('#365c4e').length - 1, 0, 'pine ink literals left');
  assert.equal(lower.split('#fff2f0').length - 1, 0, 'rose mist literals left');
  assert.equal(lower.split('#e7efeb').length - 1, 0, 'mint line literals left');
  assert.equal(lower.split('#fffaf0').length - 1, 0, 'cream mist literals left');
  assert.equal(lower.split('#536a61').length - 1, 0, 'archive ink literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues prelock deep gradient retired one */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k11-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-pine-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-rose-mist)').length - 1, 3);
  assert.equal(styles.split('var(--color-mint-line)').length - 1, 3);
  assert.equal(styles.split('var(--color-cream-mist)').length - 1, 3);
  assert.equal(styles.split('var(--color-archive-ink)').length - 1, 3);
  assert.equal((styles.match(/var\(--/g) || []).length, 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */,
    'token reads');
});

test('G14k11-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-pine-ink', '#365c4e'],
    ['--color-rose-mist', '#fff2f0'],
    ['--color-mint-line', '#e7efeb'],
    ['--color-cream-mist', '#fffaf0'],
    ['--color-archive-ink', '#536a61']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k11-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.profile-profit{', 'var(--color-pine-ink)'],
    ['.profile-view-profit{', 'var(--color-pine-ink)'],
    ['.delete-payment:hover{', 'var(--color-rose-mist)'],
    ['.spw-warning {', 'var(--color-rose-mist)'],
    ['.incident-section{', 'var(--color-mint-line)'],
    ['.profile-wada-banner{', 'var(--color-mint-line)'],
    ['.summary-credit{', 'var(--color-cream-mist)'],
    ['.smart-alert-warning{', 'var(--color-cream-mist)'],
    ['.archived-customers-panel>summary{', 'var(--color-archive-ink)'],
    ['.archive-state-badge{', 'var(--color-archive-ink)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#365c4e'), sel);
    assert.ok(!rule.toLowerCase().includes('#fff2f0'), sel);
    assert.ok(!rule.toLowerCase().includes('#e7efeb'), sel);
    assert.ok(!rule.toLowerCase().includes('#fffaf0'), sel);
    assert.ok(!rule.toLowerCase().includes('#536a61'), sel);
  }
});

test('G14k11-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
