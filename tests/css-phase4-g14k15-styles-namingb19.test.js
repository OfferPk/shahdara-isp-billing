// CSS Phase 4 G14k15 — styles Naming-B hues ride,
// closing the three-site band and opening the
// two-site band. The last three-site hues and the
// first two-site hues with no exact token (pewter
// mist, harbor ink, chiffon mist and ochre ink,
// three sites each, then evergreen ink and jade
// leaf, two sites each, file order) are named at
// their exact rendered values in tokens.css and
// ridden by styles.css in this same slice, so no
// literal remains in styles.css declarations or
// comments. The names are defined once and never
// redefined for dark or print, so every ridden
// site renders the identical colour in both
// themes. The user-specified WhatsApp green stays
// a literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();

test('G14k15-1: census — three-site band closed, distinct falls by six', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */, 'distinct hex');
  for (const h of ['#cbd5e0', '#075985', '#fef9c3', '#854d0e',
    '#182e2a']) {
    assert.equal(lower.split(h).length - 1, 0, h + ' literals left');
  }
  // jade leaf: only its 8-digit alpha sibling remains, a
  // separate one-site hue, untouched by this ride.
  assert.equal((lower.match(/#2a9b70(?![0-9a-f])/g) || []).length, 0,
    'jade leaf literals left');
  assert.equal(lower.split('#2a9b7020').length - 1, 1,
    'jade alpha sibling untouched');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues prelock deep gradient retired one */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k15-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-pewter-mist)').length - 1, 3);
  assert.equal(styles.split('var(--color-harbor-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-chiffon-mist)').length - 1, 3);
  assert.equal(styles.split('var(--color-ochre-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-evergreen-ink)').length - 1, 2);
  assert.equal(styles.split('var(--color-jade-leaf)').length - 1, 2);
  assert.equal((styles.match(/var\(--/g) || []).length, 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */,
    'token reads');
});

test('G14k15-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-pewter-mist', '#cbd5e0'],
    ['--color-harbor-ink', '#075985'],
    ['--color-chiffon-mist', '#fef9c3'],
    ['--color-ochre-ink', '#854d0e'],
    ['--color-evergreen-ink', '#182e2a'],
    ['--color-jade-leaf', '#2a9b70']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k15-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.totals-divider', 'var(--color-pewter-mist)'],
    ['.invoice-footer', 'var(--color-pewter-mist)'],
    ['.audit-pill-info', 'var(--color-harbor-ink)'],
    ['\n.badge-info {', 'var(--color-harbor-ink)'],
    ['.splice-status-badge.status-conditional', 'var(--color-chiffon-mist)'],
    ['.encrypted-hint-block', 'var(--color-chiffon-mist)'],
    ['.splice-status-badge.status-conditional', 'var(--color-ochre-ink)'],
    ['.encrypted-hint-block', 'var(--color-ochre-ink)'],
    ['\n.batch-receipt-slip {', 'var(--color-evergreen-ink)'],
    ['.privacy-dot', 'var(--color-jade-leaf)'],
    ['.summary-today-collection::before', 'var(--color-jade-leaf)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    for (const h of ['#cbd5e0', '#075985', '#fef9c3', '#854d0e',
      '#182e2a']) {
      assert.ok(!rule.toLowerCase().includes(h), sel);
    }
    assert.ok(!/#2a9b70(?![0-9a-f])/.test(rule.toLowerCase()), sel);
  }
});

test('G14k15-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
