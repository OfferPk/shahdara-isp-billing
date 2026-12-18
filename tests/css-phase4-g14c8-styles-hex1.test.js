// CSS Phase 4 G14c8 — styles.css hex slice 1 (exact-token ride).
// The first 24 literal hex sites in file order whose value has an
// exact token AND whose rendered colour cannot move: either the
// token is stable in every theme/print context (neutral-0,
// small-pale-border), or the selector already carries a
// [data-theme="dark"] override for the same property, so the
// token's dark value is never what paints. Light rendering is
// byte-for-byte the same colour; print resets restore the root
// value inside the print modals. No new hex; parity untouched.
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

test('G14c8-1: hex census drops by the 24 ridden sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close: last 24 sites ride
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14c8-2: stable-token sites ride exact values', () => {
  assert.equal(rootValue('--color-neutral-0'), '#ffffff');
  assert.equal(rootValue('--small-pale-border'), '#dfe8e3');
  // Defined once: no dark/print redefinition can move these.
  assert.equal((tokens.match(/--color-neutral-0:/g) || []).length, 1);
  assert.equal((tokens.match(/--small-pale-border:/g) || []).length, 1);
  assert.match(bare, /\.skip-link\{[^}]*background:var\(--color-neutral-0\)/);
  assert.match(bare, /\.customer-pane,\.detail-pane\{background:var\(--color-neutral-0\)/);
  assert.match(bare, /\.icon-button\{[^}]*color:var\(--color-neutral-0\)/);
  assert.match(bare, /\.secondary-button\{[^}]*background:var\(--color-neutral-0\)/);
  assert.match(bare, /\.month-card\{[^}]*background:var\(--color-neutral-0\)/);
  assert.match(bare, /\.edit-payment\{border:1px solid var\(--small-pale-border\);background:var\(--color-neutral-0\)/);
  assert.match(bare, /\.toast\{[^}]*color:var\(--color-neutral-0\)/);
  assert.match(bare, /\.transaction-actions \.edit-payment,\.payment-actions \.edit-payment\{border:1px solid var\(--small-pale-border\)/);
  assert.equal(count(/#fff\b/g), 0, 'no short white literal remains');
  assert.equal(count(/#dfe8e3/g), 0, 'pale border literal gone');
});

test('G14c8-3: surface sites ride exact root values', () => {
  assert.equal(rootValue('--bg-soft'), '#f4f8f6');
  assert.equal(rootValue('--surface-subtle'), '#f8faf9');
  assert.equal(rootValue('--surface-muted'), '#f7faf8');
  assert.match(bare, /\.customer-select:hover\{background:var\(--bg-soft\)\}/);
  assert.match(bare, /\.customer-meta\{[^}]*background:var\(--surface-subtle\)/);
  assert.match(bare, /\.notice\{[^}]*background:var\(--surface-muted\)/);
  assert.match(bare, /\.transaction-filters\{[^}]*background:var\(--surface-muted\)/);
  assert.match(bare, /\.transactions-empty\{[^}]*background:var\(--surface-muted\)/);
  assert.match(bare, /\.incident-section\{[^}]*background:var\(--surface-subtle\)/);
  assert.match(bare, /\.customer-filter-panel\{[^}]*background:var\(--surface-muted\)/);
  assert.match(bare, /\.phase3-form\{[^}]*background:var\(--surface-muted\)/);
  assert.match(bare, /\.analytics-range-controls\{[^}]*background:var\(--surface-muted\)/);
  assert.match(bare, /\.transaction-summary-bar,\s*\.monthly-report-summary-bar \{[^}]*background: var\(--bg-soft\)/);
});

test('G14c8-4: semantic sites ride exact root values', () => {
  assert.equal(rootValue('--color-danger-bg'), '#fdecea');
  assert.equal(rootValue('--ds-warning'), '#b45309');
  assert.equal(rootValue('--ds-danger'), '#b91c1c');
  assert.equal(rootValue('--color-brand-soft'), '#e6f3ee');
  assert.equal(rootValue('--ds-danger-bg'), '#fee2e2');
  assert.match(bare, /\.storage-recovery-warning\{[^}]*background:var\(--color-danger-bg\)/);
  assert.match(bare, /\.safety-badge\.badge-warning\{[^}]*color:var\(--ds-warning\)/);
  assert.match(bare, /\.safety-badge\.badge-danger\{[^}]*color:var\(--ds-danger\)/);
  assert.match(bare, /\.mobile-bottom-nav button\[aria-current=page\]\{background:var\(--color-brand-soft\)/);
  assert.match(bare, /\.stock-status-pill\.pill-danger \{\s*background: var\(--ds-danger-bg\)/);
  assert.equal(count(/#fdecea/g), 0, 'danger-bg literal gone');
});

test('G14c8-5: flipping-token selectors keep their dark override', () => {
  // Each selector below rides a token whose dark value differs;
  // the pre-existing dark rule for the same property must stay,
  // so dark rendering is unchanged.
  for (const sel of [
    '.customer-select:hover', '.customer-meta', '.notice',
    '.transaction-filters', '.transactions-empty', '.incident-section',
    '.storage-recovery-warning', '.customer-filter-panel', '.phase3-form',
    '.safety-badge.badge-warning', '.safety-badge.badge-danger',
    '.analytics-range-controls', '.transaction-summary-bar',
    '.monthly-report-summary-bar', '.stock-status-pill.pill-danger',
  ]) {
    assert.ok(
      bare.includes(`[data-theme="dark"] ${sel}`),
      `dark override present for ${sel}`,
    );
  }
  assert.ok(bare.includes('[data-theme="dark"] .mobile-bottom-nav'),
    'dark override present for bottom nav');
});
