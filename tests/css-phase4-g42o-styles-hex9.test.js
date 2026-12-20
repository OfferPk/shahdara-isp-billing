// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// CSS Phase 4 G42o — styles hex tail 9, dark surface/ink slice.
// Census at base: the dark background literal rode the body at
// thirty-nine sites and the dark ink literal at twenty-seven,
// every one inside a dark-scoped rule. Both move to the dk
// tokens, which hold the same values in both dark token
// blocks, so dark rendering is identical and light rendering
// never sees these rules — no flip, safe for backgrounds and
// text alike. The slate-900 and pale-slate families were
// skipped: their base backgrounds would flip unreadable in
// dark, and one literal also sits in an attribute selector
// matching inline styles. The minified head is untouched.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42o: dark background and ink hex are gone from the whole sheet', () => {
  assert.ok(!/#14241f/i.test(raw), 'dark background literal remains');
  assert.ok(!/#e8f3ee/i.test(raw), 'dark ink literal remains');
});

test('G42o: every migrated site rides the dk tokens', () => {
  assert.equal((raw.match(/background:\s*var\(--dk-bg\)/g) || []).length, 37);
  assert.equal((raw.match(/color:\s*var\(--dk-ink\)/g) || []).length, 32); // QC CSS batch 2026-12-19: receipt preview values in dark
});

test('G42o: dk tokens hold the literal values in both dark blocks', () => {
  assert.ok(tokens.split('--dk-bg: #14241f;').length - 1 >= 2);
  assert.ok(tokens.split('--dk-ink: #e8f3ee;').length - 1 >= 2);
});

test('G42o: migrated rules stay dark-scoped', () => {
  const body = strip(raw);
  for (const m of body.matchAll(/var\(--dk-(?:bg|ink)\)/g)) {
    const selStart = body.lastIndexOf('}', m.index) + 1;
    const sel = body.slice(selStart, body.indexOf('{', selStart));
    assert.ok(sel.includes('dark'), 'dk token outside dark rule: ' + sel.trim());
  }
});

test('G42o: distinct hex count drops by two', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
