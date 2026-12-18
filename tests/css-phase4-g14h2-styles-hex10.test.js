// CSS Phase 4 G14h2 — styles.css hex slice 10 (pair close).
// The last rideable background/text/border pair rules ride their exact
// tokens together, so the flipping warning tokens move as a designed
// pair in dark instead of one side flipping alone. Light rendering
// is the same colour; print resets restore root values. Every other
// remaining exact-token pair rule stays literal by design (below),
// so the pair lane closes with this slice. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (bare.match(re) || []).length;
const rootValue = (name) => {
  const m = tokens.match(new RegExp(`${name}:\\s*([^;]+);`));
  return m && m[1].trim();
};

test('G14h2-1: hex census drops by the 5 ridden pair sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */);
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14h2-2: wada today warning trio rides exact root values', () => {
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.equal(rootValue('--ds-warning-border'), '#fde68a');
  assert.match(bare, /\.wada-badge-today \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*border: 1px solid var\(--ds-warning-border\);\s*\}/);
  // The dues-breakdown due pill carries the same warning pair; its
  // pale border rides the root-only pending-border name (G14j5).
  assert.match(bare, /\.dmb-due\{font-weight:600;color:var\(--color-warning\);background:var\(--color-warning-bg\);border:1px solid var\(--color-pending-border\);/); // G14j5 pending-border ride, same colour
});

test('G14h2-3: profile cards stay literal — dark text pins keep them light/dark by design', () => {
  // Install card: the dark-theme dd override pins dark text, so the
  // light background must not flip with the slate token.
  assert.match(bare, /\.profile-info-group--install \.profile-readonly-field\{[^}]*border:1px solid #e2e8f0;[^}]*background:#f8fafc\}/);
  assert.match(bare, /\[data-theme="dark"\] \.profile-info-group--install \.profile-readonly-field dd\{color:rgb\(15 23 42\)\}/);
  // Hardware/disconnect pills carry static white text, so their dark
  // fill must not flip light with the slate token.
  assert.match(bare, /\.profile-info-group--hardware \.profile-readonly-field\{[^}]*border:1px solid #334155;[^}]*background:#334155\}/);
  assert.match(bare, /\.profile-disconnect-section > p,\.profile-disconnect-section li\{[^}]*border:1px solid #334155;[^}]*background:#334155;color:var\(--color-neutral-0\)/);
});

test('G14h2-4: earlier intentional literals stay literal', () => {
  assert.match(bare, /\.qc-help-popover \{[^}]*background: #0f172a; color: #f8fafc;/);
  assert.match(bare, /\.qc3-action-btn--location \{[^}]*background: #c2410c;\s*border-color: #c2410c;/);
  assert.match(bare, /\.chart-legend-swatch--offline\{background:#f59e0b;\}/);
});

test('G14h2-5: neighbouring wada badges keep their literal hues', () => {
  assert.match(bare, /\.wada-badge-broken \{\s*background: #fee2e2;\s*color: var\(--color-danger-ink-deep\);/); // G14j2 danger-ink-deep ride
  assert.match(bare, /\.wada-badge-fulfilled \{\s*background: #dcfce7;\s*color: var\(--color-success-ink-deep\);\s*border: 1px solid var\(--color-success-border-soft\);\s*\}/); // G14j4 success-border-soft ride; G14j6 success-ink ride
});
