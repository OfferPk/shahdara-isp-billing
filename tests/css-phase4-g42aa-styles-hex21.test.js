// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// CSS Phase 4 G42aa — styles hex tail 21, stable-token quintet.
// Census at base: five hex literals in styles.css exactly equal
// stable tokens defined once in the tokens.css root block with
// no dark override — the paid background at nine sites, the
// overdue red at six (two of them dead var fallbacks), the
// neutral-100 page tint and neutral-200 border tint at two
// sites each, and the paid green at one. Earlier slices left
// these because some sites sit in the minified head; this
// slice migrates every site, head included, without
// reformatting anything. tokens.css loads before styles.css
// and none of the five tokens flips in dark, so rendering is
// identical in both themes. Skipped unsafe: the slate and
// pale base families would flip unreadable in dark, one pale
// literal sits in an attribute selector matching inline
// styles, and the chart offline swatch literal stays hex by
// an earlier parent decision recorded beside it. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42aa: migrated hex are gone from the whole sheet', () => {
  for (const h of ['#e8f5ed', '#b33c33', '#f4f7f5',
    '#dce6e1', '#19704e']) {
    assert.ok(!new RegExp(h, 'i').test(raw), h + ' literal remains');
  }
});

test('G42aa: every migrated site rides the bare tokens', () => {
  assert.equal(raw.split('var(--color-paid-bg)').length - 1, 11);
  assert.equal(raw.split('var(--color-overdue)').length - 1, 10);
  assert.equal(raw.split('var(--color-neutral-100)').length - 1, 3); // QC CSS batch 2026-12-19: Day Summary disc rides slate-100 (flips in dark)
  assert.equal(raw.split('var(--color-neutral-200)').length - 1, 31 /* batch23 install-editor border +1 */);
  assert.equal(raw.split('var(--color-paid)').length - 1, 13);
});

test('G42aa: tokens stay defined once, with no dark override', () => {
  assert.equal(tokens.split('--color-paid: #19704e;').length - 1, 1);
  assert.equal(tokens.split('--color-paid-bg: #e8f5ed;').length - 1, 1);
  assert.equal(tokens.split('--color-overdue: #b33c33;').length - 1, 1);
  assert.equal(tokens.split('--color-neutral-100: #f4f7f5;').length - 1, 1);
  assert.equal(tokens.split('--color-neutral-200: #dce6e1;').length - 1, 1);
});

test('G42aa: migrated sites keep their colour roles', () => {
  const body = strip(raw);
  const received = body.indexOf('.status-received');
  assert.ok(received >= 0
    && /background:var\(--color-paid-bg\);color:var\(--color-paid\)/
      .test(body.slice(received, received + 120)),
    'received status not on the paid tokens');
  const danger = body.indexOf('.danger{');
  assert.ok(danger >= 0 && /color:var\(--color-overdue\)/
    .test(body.slice(danger, danger + 60)),
    'danger text not on the overdue token');
  const secondary = body.indexOf('.secondary-button{');
  assert.ok(secondary >= 0
    && /border:1px solid var\(--color-neutral-200\)/
      .test(body.slice(secondary, secondary + 80)),
    'secondary button border not on the neutral token');
});

test('G42aa: distinct hex count drops by five', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
