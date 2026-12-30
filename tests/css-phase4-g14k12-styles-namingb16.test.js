// CSS Phase 4 G14k12 — styles Naming-B hues ride,
// continuing the three-site band. The next most
// frequent remaining hues with no exact token
// (mint mist, forest ink, fern ink, moss ink and
// peach mist, three sites each, file order) are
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

test('G14k12-1: census — three-site band continues, distinct falls by five', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */, 'distinct hex');
  assert.equal(lower.split('#f4faf6').length - 1, 0, 'mint mist literals left');
  assert.equal(lower.split('#203b31').length - 1, 0, 'forest ink literals left');
  assert.equal(lower.split('#526b61').length - 1, 0, 'fern ink literals left');
  assert.equal(lower.split('#5b7067').length - 1, 0, 'moss ink literals left');
  assert.equal(lower.split('#fff0e8').length - 1, 0, 'peach mist literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues prelock deep gradient retired one */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k12-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-mint-mist)').length - 1, 3);
  assert.equal(styles.split('var(--color-forest-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-fern-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-moss-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-peach-mist)').length - 1, 3);
  assert.equal((styles.match(/var\(--/g) || []).length, 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */,
    'token reads');
});

test('G14k12-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-mint-mist', '#f4faf6'],
    ['--color-forest-ink', '#203b31'],
    ['--color-fern-ink', '#526b61'],
    ['--color-moss-ink', '#5b7067'],
    ['--color-peach-mist', '#fff0e8']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k12-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.backup-preview-summary{', 'var(--color-mint-mist)'],
    ['.report-credit-cell {', 'var(--color-mint-mist)'],
    ['.customer-filter-month select{', 'var(--color-forest-ink)'],
    ['.backup-manager select{', 'var(--color-forest-ink)'],
    ['.phase3-form label{', 'var(--color-fern-ink)'],
    ['.analytics-range-controls label{', 'var(--color-fern-ink)'],
    ['.customer-number-line, .customer-profit-line {', 'var(--color-moss-ink)'],
    ['.profile-readonly-field dt{', 'var(--color-moss-ink)'],
    ['.customer-id-pill-7 {', 'var(--color-peach-mist)'],
    ['.profile-info-group--location .profile-readonly-field{', 'var(--color-peach-mist)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#f4faf6'), sel);
    assert.ok(!rule.toLowerCase().includes('#203b31'), sel);
    assert.ok(!rule.toLowerCase().includes('#526b61'), sel);
    assert.ok(!rule.toLowerCase().includes('#5b7067'), sel);
    assert.ok(!rule.toLowerCase().includes('#fff0e8'), sel);
  }
});

test('G14k12-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
