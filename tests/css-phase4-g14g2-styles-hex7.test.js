// CSS Phase 4 G14g2 — styles.css hex slice 7 (pair ride).
// The next twelve background/text/border pair rules in file order
// ride their exact tokens together, so the flipping tokens move as
// a designed pair in dark instead of one side flipping alone.
// Light rendering is the same colour; print resets restore the
// root values. Three hues are fully ridden and leave the distinct
// census. No new hex; parity untouched.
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

test('G14g2-1: hex census drops by the 25 ridden pair sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14g2-2: health and profile pairs ride exact root values', () => {
  assert.equal(rootValue('--color-pending-bg'), '#fff5df');
  assert.equal(rootValue('--color-pending'), '#9a5e06');
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--color-slate-700'), '#334155');
  assert.equal(rootValue('--ds-danger-strong'), '#dc2626');
  assert.equal(rootValue('--ds-line'), '#e2e8f0');
  assert.match(bare, /\.health-score-mid \{ background: var\(--color-pending-bg\); color: var\(--color-pending\); \}/);
  assert.match(bare, /\.health-risk\{background:var\(--color-pending-bg\);color:var\(--color-pending\)\}/);
  assert.match(bare, /\.profile-sheet-actions \.secondary-button\{flex:1;background:var\(--color-slate-100\);color:var\(--color-slate-700\);/);
  assert.match(bare, /border:1px solid var\(--ds-danger-strong\);border-radius:9px;background:var\(--ds-danger-strong\);/);
  assert.match(bare, /#profileSectionSheetClose \{[^}]*border: 1px solid var\(--ds-line\);\s*background: var\(--color-slate-100\);\s*color: var\(--color-slate-700\);/);
});

test('G14g2-3: warning pairs ride exact root values', () => {
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--ds-warning'), '#b45309');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.match(bare, /\.batch-slip-status\.status-partial \{\s*background: var\(--color-warning-bg\);\s*color: var\(--ds-warning\);\s*\}/);
  assert.match(bare, /\.audit-pill-warning \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*\}/);
  assert.match(bare, /\.audit-status-tag\.partial \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*\}/);
});

test('G14g2-4: success pairs ride exact root values', () => {
  assert.equal(rootValue('--ds-footer-good'), '#f0fdf4');
  assert.equal(rootValue('--ds-success-border'), '#86efac');
  assert.equal(rootValue('--ds-success-bg'), '#dcfce7');
  assert.equal(rootValue('--ds-success'), '#15803d');
  assert.match(bare, /\.reg-kpi-card\.highlight-box \{\s*background: var\(--ds-footer-good\);\s*border-color: var\(--ds-success-border\);\s*\}/);
  assert.match(bare, /\.register-variance-badge\.status-balanced \{\s*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);\s*\}/);
  assert.match(bare, /\.pay-method-badge\.badge-cash \{\s*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);\s*\}/);
  assert.match(bare, /\.splice-status-badge\.status-passed \{\s*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);\s*\}/);
});

test('G14g2-5: fully ridden hues leave the sheet, guarded swatch stays', () => {
  for (const hue of ['#fff5df', '#9a5e06', '#86efac']) {
    assert.ok(!bare.toLowerCase().includes(hue), `${hue} fully ridden`);
  }
  assert.match(bare, /\.chart-legend-swatch--offline\{background:#f59e0b;\}/);
});
