// CSS Phase 4 G14k16 — styles Naming-B two-site
// band ride. The next eight two-site hues with no
// exact token (willow mist, laurel ink, ashfern
// ink, celadon line, amberwood ink, stonefern ink,
// meadow mist and acacia line, two sites each,
// file order) are named at their exact rendered
// values in tokens.css and ridden by styles.css in
// this same slice, so no literal remains in
// styles.css declarations or comments. The names
// are defined once and never redefined for dark or
// print, so every ridden site renders the
// identical colour in both themes. The
// user-specified WhatsApp green stays a literal
// by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const lower = styles.toLowerCase();
const HUES = [['#eff4f1', '--color-willow-mist'],
  ['#284b3f', '--color-laurel-ink'],
  ['#7a8c84', '--color-ashfern-ink'],
  ['#cfe5d8', '--color-celadon-line'],
  ['#725720', '--color-amberwood-ink'],
  ['#63766e', '--color-stonefern-ink'],
  ['#f3f8f5', '--color-meadow-mist'],
  ['#e7eeea', '--color-acacia-line']];

test('G14k16-1: census — sixteen sites leave, distinct falls by eight', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 520 /* QC payable CSS batch hex -8 */ /* Customers C3 row-sub rides muted-ink token */ /* Dues compact synced: QC 546 -1 prelock hex */, 'hex occurrences'); // QC card row: amount+validation hex to tokens
  assert.equal(new Set(hexes).size, 338 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */, 'distinct hex');
  for (const [h] of HUES) {
    assert.equal((lower.match(new RegExp(h + '(?![0-9a-f])', 'g')) || []).length,
      0, h + ' literals left');
    // no 8-digit alpha sibling of any ridden hue exists
    assert.equal((lower.match(new RegExp(h + '[0-9a-f]{2}\\b', 'g')) || []).length,
      0, h + ' alpha sibling');
  }
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues prelock deep gradient retired one */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k16-2: every site rides its name', () => {
  for (const [, name] of HUES) {
    assert.equal(styles.split('var(' + name + ')').length - 1, 2, name);
  }
  assert.equal((styles.match(/var\(--/g) || []).length, 7288 /* batch30 expenses bar token +1 */ /* batch29 Khooji bar marker token +2 */ /* batch26 token +1 */ /* batch24 Khooji negative bar + QC proof thumb tokens +3 */ /* batch23 install-editor token reads +7 */ /* Business Khooji token reads +32 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* CSS finisher batch token reads +13 */ /* QC payable CSS batch token reads */ /* QC CSS batch 2026-12-19: +17 var reads */ /* Customers E health/tap +5 var reads (PR #2778) */ /* Customers C3 plus Quick Collect batch token reads */ /* Dues compact synced: QC 7086 +35 */, // QC card row: +5 token reads
    'token reads');
});

test('G14k16-3: the names are root-only at the exact literal values', () => {
  for (const [value, name] of HUES) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k16-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.count-badge', 'var(--color-willow-mist)'],
    ['.new-customer-id', 'var(--color-willow-mist)'],
    ['.month-summary strong', 'var(--color-laurel-ink)'],
    ['.provider-cost-breakdown h3', 'var(--color-laurel-ink)'],
    ['.payment-meta', 'var(--color-ashfern-ink)'],
    ['.receipt-month-empty', 'var(--color-ashfern-ink)'],
    ['.summary-profit', 'var(--color-celadon-line)'],
    ['.customer-lifetime-grid>.customer-lifetime-estimate',
      'var(--color-celadon-line)'],
    ['.dashboard-exclusions', 'var(--color-amberwood-ink)'],
    ['.backup-conflict-list', 'var(--color-amberwood-ink)'],
    ['.view-nav-button', 'var(--color-stonefern-ink)'],
    ['.incident-count{', 'var(--color-stonefern-ink)'],
    ['.carry-credit-source', 'var(--color-meadow-mist)'],
    ['.analytics-summary-table tbody tr.summary-row-area th',
      'var(--color-meadow-mist)'],
    ['.provider-cost-list li', 'var(--color-acacia-line)'],
    ['\n.customer-health-summary{', 'var(--color-acacia-line)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    for (const [h] of HUES) {
      assert.ok(!new RegExp(h + '(?![0-9a-f])').test(rule.toLowerCase()), sel);
    }
  }
});

test('G14k16-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
