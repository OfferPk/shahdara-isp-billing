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
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
// CSS Phase 4 G42n — styles hex tail 8, slate-800 slice.
// Census at base: the slate-800 literal rode the body at
// sixty-four declaration sites (dark card backgrounds and
// borders, base text). Every site moves to the theme-stable
// slate-800 token, which holds the same value in the light
// and dark token blocks, so rendering is identical in both
// themes — no flip, safe for backgrounds and text alike.
// The pale slate families were skipped: their literal also
// sits in an attribute selector matching inline styles,
// which must keep the literal spelling. The minified head
// is untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('styles.css');
const tokens = strip(read('tokens.css'));

test('G42n: slate-800 hex is gone from the whole sheet', () => {
  assert.ok(!/#1e293b/i.test(raw), 'slate-800 literal remains');
});

test('G42n: every migrated site rides the slate-800 token', () => {
  assert.equal(raw.split('var(--roster-slate-800)').length - 1, 65); /* G42c9 daily-closing wrap split */
});

test('G42n: token is theme-stable at the literal value', () => {
  // G13x4 re-pin: the dark blocks now alias the slate-100
  // token, whose dark value is the same literal, so the
  // computed value is still theme-stable.
  const hits = tokens.split('--roster-slate-800: #1e293b;').length - 1;
  assert.equal(hits, 1, 'root block holds the literal value');
  assert.equal(tokens.split('--roster-slate-800: var(--color-slate-100);').length - 1, 2,
    'both dark blocks alias slate-100');
  assert.equal(tokens.split('--color-slate-100: #1e293b;').length - 1, 2,
    'slate-100 dark value is the same literal');
});

test('G42n: dark card and base text sites keep their rules', () => {
  assert.ok(raw.includes('[data-theme="dark"] .bidirectional-otdr-modal-card'));
  assert.ok(raw.includes('.statement-table td'));
});

test('G42n: distinct hex count drops by one', () => {
  const distinct = new Set((strip(raw)
    .match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []));
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ String(distinct.size));
});
