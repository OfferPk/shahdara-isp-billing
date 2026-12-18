// CSS Phase 4 G14g4 — styles.css hex slice 8 (pair ride).
// The next twelve background/text/border pair rules in file order
// ride their exact tokens together, so flipping tokens move as a
// designed pair in dark instead of one side flipping alone; rules
// that already carry a dark override stay identical there. Light
// rendering is the same colour; print resets restore root values.
// No hue fully leaves the sheet in this slice. No new hex.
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

test('G14g4-1: hex census drops by the 24 ridden pair sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14g4-2: danger and slate pairs ride exact root values', () => {
  assert.equal(rootValue('--ds-danger-bg'), '#fee2e2');
  assert.equal(rootValue('--ds-danger'), '#b91c1c');
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--color-slate-700'), '#334155');
  assert.match(bare, /\.splice-status-badge\.status-failed \{\s*background: var\(--ds-danger-bg\);\s*color: var\(--ds-danger\);/);
  assert.match(bare, /\.qc-cust-num \{[^}]*background: var\(--color-slate-100\);\s*color: var\(--color-slate-700\);/);
  assert.match(bare, /\.quick-amount-chip \{[^}]*background: var\(--color-slate-100\);\s*color: var\(--color-slate-700\);/);
  assert.match(bare, /\.qab-amount-chip \{[^}]*background: var\(--color-slate-100\);\s*color: var\(--color-slate-700\);/);
  assert.match(bare, /\.kpd-key \{[^}]*background: var\(--color-slate-100\);\s*color: var\(--color-slate-700\);/);
});

test('G14g4-3: warning pairs ride exact root values', () => {
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.match(bare, /\.qc-due-tag \{[^}]*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);/);
  assert.match(bare, /\.qc-method-badge--raast \{ background: var\(--color-warning-bg\); color: var\(--color-warning\); \}/);
});

test('G14g4-4: surface and success pairs ride exact root values', () => {
  assert.equal(rootValue('--color-slate-50'), '#f8fafc');
  assert.equal(rootValue('--ds-line'), '#e2e8f0');
  assert.equal(rootValue('--ds-success-bg'), '#dcfce7');
  assert.equal(rootValue('--qc-collect-from'), '#16a34a');
  assert.equal(rootValue('--color-slate-900'), '#0f172a');
  assert.match(bare, /\.qc-active-cust-bar \{[^}]*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.qc-receipt-card \{\s*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.qc-success-check \{[^}]*background: var\(--ds-success-bg\);\s*color: var\(--qc-collect-from\);/);
  assert.match(bare, /\.osb-saved-badge \{[^}]*background: var\(--ds-success-bg\);\s*color: var\(--qc-collect-from\);/);
  assert.match(bare, /\.qc-receipt-badge \{[^}]*border: 1px solid var\(--ds-line\);[^}]*color: var\(--color-slate-900\);/);
});

test('G14g4-5: guarded offline swatch stays literal', () => {
  assert.match(bare, /\.chart-legend-swatch--offline\{background:#f59e0b;\}/);
});
