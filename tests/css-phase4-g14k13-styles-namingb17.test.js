// CSS Phase 4 G14k13 — styles Naming-B hues ride,
// continuing the three-site band. The next most
// frequent remaining hues with no exact token
// (sky line, juniper ink, spruce ink, cedar ink
// and frost mist, three sites each, file order)
// are named at their exact rendered values in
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

test('G14k13-1: census — three-site band continues, distinct falls by five', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */, 'distinct hex');
  assert.equal(lower.split('#bae6fd').length - 1, 0, 'sky line literals left');
  assert.equal(lower.split('#254a3b').length - 1, 0, 'juniper ink literals left');
  assert.equal(lower.split('#34584a').length - 1, 0, 'spruce ink literals left');
  assert.equal(lower.split('#1d382d').length - 1, 0, 'cedar ink literals left');
  assert.equal(lower.split('#f5faf7').length - 1, 0, 'frost mist literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues prelock deep gradient retired one */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k13-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-sky-line)').length - 1, 3);
  assert.equal(styles.split('var(--color-juniper-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-spruce-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-cedar-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-frost-mist)').length - 1, 3);
  assert.equal((styles.match(/var\(--/g) || []).length, 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */,
    'token reads');
});

test('G14k13-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-sky-line', '#bae6fd'],
    ['--color-juniper-ink', '#254a3b'],
    ['--color-spruce-ink', '#34584a'],
    ['--color-cedar-ink', '#1d382d'],
    ['--color-frost-mist', '#f5faf7']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k13-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.customer-card-meta-chip--area {', 'var(--color-sky-line)'],
    ['.wada-badge-upcoming {', 'var(--color-sky-line)'],
    ['.current-bill-heading h3,', 'var(--color-juniper-ink)'],
    ['.profile-completion-pill{', 'var(--color-juniper-ink)'],
    ['.reports-tab{', 'var(--color-spruce-ink)'],
    ['.profile-info-group h4{', 'var(--color-spruce-ink)'],
    ['.profile-readonly-field dd{', 'var(--color-cedar-ink)'],
    ['.business-health-heading h3{', 'var(--color-cedar-ink)'],
    ['.customer-profile-card{', 'var(--color-frost-mist)'],
    ['.business-health-panel{', 'var(--color-frost-mist)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#bae6fd'), sel);
    assert.ok(!rule.toLowerCase().includes('#254a3b'), sel);
    assert.ok(!rule.toLowerCase().includes('#34584a'), sel);
    assert.ok(!rule.toLowerCase().includes('#1d382d'), sel);
    assert.ok(!rule.toLowerCase().includes('#f5faf7'), sel);
  }
});

test('G14k13-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
