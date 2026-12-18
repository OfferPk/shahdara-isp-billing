// CSS Phase 4 G14f8 — styles.css hex slice 6 (pool close + pair ride).
// The last 15 exact-token pool sites ride (stable token, or a dark
// override already paints the same property); the guarded offline
// chart swatch stays literal by the earlier parent decision. The
// first four background/text/border pair rules then ride together,
// so their flipping tokens move as a designed pair in dark instead
// of one side flipping alone. Light rendering is the same colour;
// print resets restore the root values. One hue is fully ridden
// and leaves the distinct census. No new hex; parity untouched.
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

test('G14f8-1: hex census drops by the 25 ridden sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14f8-2: pair rules ride background, text and border together', () => {
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--color-slate-700'), '#334155');
  assert.equal(rootValue('--qc-amber-soft-bg'), '#fffbeb');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.equal(rootValue('--ds-warning-border'), '#fde68a');
  assert.equal(rootValue('--color-pending-bg'), '#fff5df');
  assert.equal(rootValue('--color-pending'), '#9a5e06');
  assert.equal(rootValue('--ds-warning'), '#b45309');
  assert.match(bare, /\.customer-id-pill-0 \{ background: var\(--color-slate-100\); color: var\(--color-slate-700\);/);
  assert.match(bare, /\.customer-card-meta-chip--ref \{ background: var\(--qc-amber-soft-bg\); color: var\(--color-warning\); border-color: var\(--ds-warning-border\); \}/);
  assert.match(bare, /\.customer-card-health-pill\.health-score-mid \{ background: var\(--color-pending-bg\); color: var\(--color-pending\); \}/);
  assert.match(bare, /\.health-risk \{ background: var\(--qc-amber-soft-bg\); color: var\(--ds-warning\); border: 1px solid var\(--ds-warning-border\); \}/);
});

test('G14f8-3: pool-close expense and wada sites ride exact root values', () => {
  assert.equal(rootValue('--dash-accent-installation-dark'), '#6ee7b7');
  assert.equal(rootValue('--ds-line'), '#e2e8f0');
  assert.match(bare, /th\[data-sort-expense\]\[aria-sort="descending"\] \{\s*background: var\(--phs-dues-zero-bg\);\s*border-color: var\(--dash-accent-installation-dark\);/);
  assert.match(bare, /\.expense-actions \.edit-payment \{\s*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /#expenseTableCount \{[^}]*background: var\(--color-slate-100\);/);
  assert.match(bare, /\.wada-card\.is-today \{\s*border-color: var\(--ds-warning-border\);\s*background: var\(--qc-amber-soft-bg\);/);
});

test('G14f8-4: pool-close escalation, panel and profile sites ride exact root values', () => {
  assert.equal(rootValue('--ds-success-bg'), '#dcfce7');
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--ds-danger-bg'), '#fee2e2');
  assert.equal(rootValue('--surface-muted'), '#f7faf8');
  assert.equal(rootValue('--color-slate-900'), '#0f172a');
  assert.match(bare, /\.escalation-grace \{\s*background: var\(--ds-success-bg\);/);
  assert.match(bare, /\.escalation-final \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*border: 1px solid var\(--ds-warning-border\);/);
  assert.match(bare, /\.escalation-lock \{\s*background: var\(--ds-danger-bg\);/);
  assert.match(bare, /\.vacation-hold-badge \{\s*background: var\(--ds-success-bg\);/);
  assert.match(bare, /\.lock-due-toggle\.is-active \{\s*background: var\(--ds-danger-bg\);/);
  assert.match(bare, /\.new-customers-panel\{[^}]*background:var\(--surface-muted\);/);
  assert.match(bare, /\.profile-readonly-field dd\{color:var\(--color-slate-900\);/);
});

test('G14f8-5: guarded swatch stays, flipping pool selectors keep dark overrides', () => {
  assert.match(bare, /\.chart-legend-swatch--offline\{background:#f59e0b;\}/);
  for (const sel of [
    '.expense-actions .edit-payment', '#expenseTableCount',
    '.wada-card.is-today', '.escalation-grace', '.escalation-final',
    '.escalation-lock', '.vacation-hold-badge',
    '.lock-due-toggle.is-active', '.new-customers-panel',
  ]) {
    assert.ok(
      bare.includes(`[data-theme="dark"] ${sel}`),
      `dark override present for ${sel}`,
    );
  }
});
