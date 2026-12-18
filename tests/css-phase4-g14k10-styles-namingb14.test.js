// CSS Phase 4 G14k10 — styles Naming-B hues ride,
// closing the four-site band and opening the
// three-site band. The next most frequent remaining
// hues with no exact token (danger red and pale
// slate at four sites each, then dim ink and mist
// line at three sites each, file order) are named
// at their exact rendered values in tokens.css and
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

test('G14k10-1: census — four-site band closes, distinct falls by four', () => {
  const hexes = lower.match(/#[0-9a-f]{3,8}\b/g) || [];
  assert.equal(hexes.length, 547 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */, 'hex occurrences');
  assert.equal(new Set(hexes).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */, 'distinct hex');
  assert.equal(lower.split('#c53030').length - 1, 0, 'danger red literals left');
  assert.equal(lower.split('#edf2f7').length - 1, 0, 'pale slate literals left');
  assert.equal(lower.split('#657970').length - 1, 0, 'dim ink literals left');
  assert.equal(lower.split('#edf2ef').length - 1, 0, 'mist line literals left');
  assert.equal(lower.split('#128c7e').length - 1, 4 /* Dues compact re-derive 2026-12-18 */,
    'user-specified WhatsApp green declarations untouched');
});

test('G14k10-2: every site rides its name', () => {
  assert.equal(styles.split('var(--color-danger-red)').length - 1, 4);
  assert.equal(styles.split('var(--color-pale-slate)').length - 1, 4);
  assert.equal(styles.split('var(--color-dim-ink)').length - 1, 3);
  assert.equal(styles.split('var(--color-mist-line)').length - 1, 3);
  assert.equal((styles.match(/var\(--/g) || []).length, 7116 /* Dues compact re-derive 2026-12-18 */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */, 
    'token reads');
});

test('G14k10-3: the names are root-only at the exact literal values', () => {
  for (const [name, value] of [['--color-danger-red', '#c53030'],
    ['--color-pale-slate', '#edf2f7'],
    ['--color-dim-ink', '#657970'],
    ['--color-mist-line', '#edf2ef']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))]
      .map((m) => m[1].trim());
    assert.deepEqual(defs, [value], name);
    assert.ok(tokens.indexOf(name + ':')
      < tokens.indexOf('[data-theme="dark"]'), name);
  }
});

test('G14k10-4: sample rules carry the names, no literal', () => {
  for (const [sel, name] of [
    ['.invoice-badge.unpaid {', 'var(--color-danger-red)'],
    ['.audit-kpi-val.highlight-red {', 'var(--color-danger-red)'],
    ['.invoice-table th {', 'var(--color-pale-slate)'],
    ['.invoice-table td {', 'var(--color-pale-slate)'],
    ['.month-summary{display:flex', 'var(--color-dim-ink)'],
    ['.bill-audit{margin:-6px 0 13px', 'var(--color-dim-ink)'],
    ['.customer-item{padding:0 0 7px', 'var(--color-mist-line)'],
    ['.online-snapshot-rail{height:14px', 'var(--color-mist-line)']]) {
    const at = styles.indexOf(sel);
    assert.ok(at >= 0, sel);
    const rule = styles.slice(at, styles.indexOf('}', at));
    assert.ok(rule.includes(name), sel);
    assert.ok(!rule.toLowerCase().includes('#c53030'), sel);
    assert.ok(!rule.toLowerCase().includes('#edf2f7'), sel);
    assert.ok(!rule.toLowerCase().includes('#657970'), sel);
    assert.ok(!rule.toLowerCase().includes('#edf2ef'), sel);
  }
});

test('G14k10-5: important count unmoved', () => {
  assert.equal((styles.match(/!important/g) || []).length, 185);
});
