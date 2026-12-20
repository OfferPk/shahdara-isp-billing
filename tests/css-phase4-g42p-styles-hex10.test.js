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
// CSS Phase 4 G42p — styles hex tail 10, dark line/surface slice.
// Census at base: the dark line literal rode the body at
// ninety-two sites (border colours and one stroke), every one
// inside a dark-scoped rule, and the dark surface literal at
// nine background sites, also all dark-scoped. The line sites
// move to the ds-line token, whose dark value is the literal,
// and the surface sites to the dk-surface token, which holds
// the literal in both dark token blocks — dark rendering is
// identical and light rendering never sees these rules, so
// there is no flip. The slate and pale base families were
// skipped: their base backgrounds would flip unreadable in
// dark, and one pale literal also sits in an attribute
// selector matching inline styles. The minified head is
// untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42p: dark line and surface hex are gone from the whole sheet', () => {
  assert.ok(!/#253d35/i.test(raw), 'dark line literal remains');
  assert.ok(!/#182d27/i.test(raw), 'dark surface literal remains');
});

test('G42p: every migrated site rides the line/surface tokens', () => {
  assert.equal(raw.split('var(--ds-line)').length - 1, 153 /* G14g8 hex9: TID block border rides ds-line */);
  assert.equal(raw.split('var(--dk-surface)').length - 1, 12);
  assert.equal((raw.match(/background:\s*var\(--dk-surface\)/g) || []).length, 12);
});

test('G42p: tokens hold the literal values in both dark blocks', () => {
  // G13x9 re-pin: dark ds-line aliases the line token in
  // both dark blocks; the line token holds the literal.
  assert.ok(tokens.split('--ds-line: var(--line);').length - 1 >= 2);
  assert.ok(tokens.split('--line: #253d35;').length - 1 >= 2);
  assert.ok(tokens.split('--dk-surface: #182d27;').length - 1 >= 2);
});

test('G42p: dk-surface rules stay dark-scoped', () => {
  const body = strip(raw);
  for (const m of body.matchAll(/var\(--dk-surface\)/g)) {
    const selStart = body.lastIndexOf('}', m.index) + 1;
    const sel = body.slice(selStart, body.indexOf('{', selStart));
    assert.ok(sel.includes('dark'), 'dk-surface outside dark rule: ' + sel.trim());
  }
});

test('G42p: distinct hex count drops by two', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
