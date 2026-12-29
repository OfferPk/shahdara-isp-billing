// G42af: line dead fallbacks dropped; pins re-pinned.
// G42ae: muted dead fallbacks dropped; pins re-pinned.
// G42ac: border-color dead fallbacks dropped + navy case normalised; pins re-pinned.
// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// CSS Phase 4 G42z — styles hex tail 20, dead fallback septet.
// Census at base: seven hex literals rode styles.css only as
// var fallbacks — accent at one site, line at two, and the
// sunken-surface, soft-background, muted, border-colour,
// subtle-surface and page-surface fallbacks at one site each.
// Every one of those tokens is defined in the tokens.css root
// block (line, muted, soft-background and subtle-surface also
// in both dark blocks) and tokens.css loads before styles.css,
// so the fallbacks never fired and dropping them changes
// nothing in either theme. The defaulter rank comment that
// spelled one fallback literal now names the token instead.
// Skipped unsafe: the paid background and overdue literals
// also sit in the minified head, the slate and pale base
// families would flip unreadable in dark, one pale literal
// also sits in an attribute selector matching inline
// styles, and the chart offline swatch literal stays hex
// by an earlier parent decision recorded beside it.
// The minified head is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42z: dead fallback hex are gone from the whole sheet', () => {
  for (const h of ['#1f6b52', '#d0e0d8', '#f1f5f3', '#556b62',
    '#d0d7de', '#f6f8fa', '#f0f2f5']) {
    assert.ok(!new RegExp(h, 'i').test(raw), h + ' fallback literal remains');
  }
});

test('G42z: every migrated site rides the bare tokens', () => {
  assert.equal(raw.split('var(--accent)').length - 1, 5); // G42ag: 4 dead accent fallbacks dropped
  assert.equal(raw.split('var(--line)').length - 1, 231 /* Business Khooji line +3 2026-12-29 */ /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */ /* install-screen 2026-12-27 */ /* QC CSS batch 2026-12-19: concession select border joins */ /* Quick Collect file border joins */ /* top-defaulters modal/chart borders */); // G42af: 96 line dead fallbacks dropped
  assert.equal(raw.split('var(--surface-sunken)').length - 1, 9); // G42ag: 2 dead fallbacks dropped
  assert.equal(raw.split('var(--bg-soft)').length - 1, 7) // G14d5 hex2: batch controls ride bg-soft; // G42ag: 3 dead fallbacks dropped
  assert.equal(raw.split('var(--muted)').length - 1, 207 /* Business Khooji muted +2 2026-12-29 */ /* Quick Collect confirm sub joins */ /* receipt-history meta rides muted */ /* G22c: month-status empty rides muted */); // G42ae: 70 muted dead fallbacks dropped
  assert.equal(raw.split('var(--border-color)').length - 1, 31); // G42ac: 30 more dead fallbacks dropped
  assert.equal(raw.split('var(--surface-bg-subtle)').length - 1, 1);
  assert.equal(raw.split('var(--surface-bg)').length - 1, 2); // G42ag: dead fallback dropped
});

test('G42z: tokens stay defined in root and dark blocks', () => {
  assert.equal(tokens.split('--accent: var(--color-brand-600);').length - 1, 2); // G15a: print ink reset repeats the light value
  assert.equal(tokens.split('--line: var(--color-neutral-200);').length - 1, 2); // G15a: print ink reset repeats the light value
  assert.equal(tokens.split('--line: #253d35;').length - 1, 2);
  assert.equal(tokens.split('--bg-soft: #f4f8f6;').length - 1, 2); // G15a: print ink reset repeats the light value
  // G13y2 re-pin: dark bg-soft aliases surface-soft.
  assert.equal(tokens.split('--bg-soft: var(--surface-soft);').length - 1, 2);
  assert.equal(tokens.split('--muted: var(--color-neutral-500);').length - 1, 2); // G15a: print ink reset repeats the light value
  assert.equal(tokens.split('--muted: #8ca39a;').length - 1, 2);
  assert.equal(tokens.split('--border-color: var(--ds-line);').length - 1, 2); // G14c0: print reset repeats it
  assert.equal(tokens.split('--surface-bg-subtle: #f6f8fa;').length - 1, 2); // G15a: print ink reset repeats the light value
  // G13y2 re-pin: dark surface-bg-subtle aliases the dk surface.
  assert.equal(tokens.split('--surface-bg-subtle: var(--dk-surface);').length - 1, 2);
  assert.equal(tokens.split('--surface-bg: var(--color-slate-50);').length - 1, 2); // G14c0: print reset repeats it
});

test('G42z: migrated sites keep their colour roles', () => {
  const body = strip(raw);
  const sort = body.indexOf('.sort-indicator');
  assert.ok(sort >= 0 && /color: var\(--accent\);/
    .test(body.slice(sort, sort + 200)), 'sort indicator not on the accent token');
  const rank = body.indexOf('.defaulter-card-rank');
  assert.ok(rank >= 0 && /background: var\(--bg-soft\);/
    .test(body.slice(rank, rank + 400)), 'defaulter rank not on the soft token');
  const dialog = body.indexOf('.inline-bill-dialog');
  assert.ok(dialog >= 0 && /border: 1px solid var\(--border-color\);/
    .test(body.slice(dialog, dialog + 300)), 'inline-bill dialog not on the border token');
});

test('G42z: distinct hex count drops by seven', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
