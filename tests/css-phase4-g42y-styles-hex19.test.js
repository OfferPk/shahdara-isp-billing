// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// CSS Phase 4 G42y — styles hex tail 19, dead fallback trio.
// Census at base: three hex literals rode styles.css only as
// var fallbacks — the sunken-surface fallback at seven sites
// (six on the sunken token, one on the alt token), the
// alt-surface fallback at three sites, and the muted-text
// fallback at three inline-bill sites. All three tokens are
// defined in the tokens.css root block (the two surface
// tokens also in both dark blocks) and tokens.css loads
// before styles.css, so the fallbacks never fired and
// dropping them changes nothing in either theme.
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

test('G42y: dead fallback hex are gone from the whole sheet', () => {
  assert.ok(!/#f0f5f2/i.test(raw), 'sunken fallback literal remains');
  assert.ok(!/#f7fbf9/i.test(raw), 'alt fallback literal remains');
  assert.ok(!/#57606a/i.test(raw), 'muted fallback literal remains');
});

test('G42y: every migrated site rides the bare tokens', () => {
  assert.equal(raw.split('var(--surface-sunken)').length - 1, 9 /* G42z: adj-history fallback dropped; G42ag: 2 more */);
  assert.equal(raw.split('var(--surface-alt)').length - 1, 5); // G42ag: dead fallback dropped
  assert.equal(raw.split('var(--text-muted)').length - 1, 8 /* top-defaulters chart muted text */);
});

test('G42y: tokens stay defined in root and dark blocks', () => {
  assert.equal(tokens.split('--surface-sunken: #f0f5f2;').length - 1, 2); // G15a: print ink reset repeats the light value
  // G13y2 re-pin: dark surface-sunken aliases the dk background.
  assert.equal(tokens.split('--surface-sunken: var(--dk-bg);').length - 1, 4); // CT1: dark contrast blocks repeat it
  assert.equal(tokens.split('--surface-alt: #f7fbf9;').length - 1, 2); // G15a: print ink reset repeats the light value
  // G13y2 re-pin: dark surface-alt aliases surface-soft.
  assert.equal(tokens.split('--surface-alt: var(--surface-soft);').length - 1, 2);
  assert.equal(tokens.split('--text-muted: var(--color-slate-500);').length - 1, 2); // G14c0: print reset repeats it
});

test('G42y: migrated sites keep their surface and text roles', () => {
  const body = strip(raw);
  const hover = body.indexOf('.clear-filter-btn:hover');
  assert.ok(hover >= 0 && /background: var\(--surface-alt\);/
    .test(body.slice(hover, hover + 200)), 'clear-filter hover not on the alt token');
  const controls = body.indexOf('.invoice-modal-controls');
  assert.ok(controls >= 0 && /background: var\(--surface-sunken\);/
    .test(body.slice(controls, controls + 400)), 'invoice controls not on the sunken token');
  const hint = body.indexOf('.inline-bill-hint');
  assert.ok(hint >= 0 && /color: var\(--text-muted\);/
    .test(body.slice(hint, hint + 200)), 'inline-bill hint not on the muted token');
});

test('G42y: distinct hex count drops by three', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
