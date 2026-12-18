// CSS Phase 4 G14d5 — styles.css hex slice 2 (exact-token ride).
// The next 24 literal hex sites in file order whose value has an
// exact token AND whose rendered colour cannot move: every
// selector already carries a [data-theme="dark"] override for the
// same property, so the token's dark value is never what paints.
// Light rendering is the same colour; print resets restore the
// root value inside the print modals. No new hex; parity
// untouched. Pool after this slice: 88 exact-token sites.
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

test('G14d5-1: hex census drops by the 24 ridden sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close: last 24 sites ride
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14d5-2: stock pill sites ride exact root values', () => {
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.equal(rootValue('--ds-warning-border'), '#fde68a');
  assert.equal(rootValue('--ds-success-bg'), '#dcfce7');
  assert.match(bare, /\.stock-status-pill\.pill-warning \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*border: 1px solid var\(--ds-warning-border\);/);
  assert.match(bare, /\.stock-status-pill\.pill-success \{\s*background: var\(--ds-success-bg\);/);
});

test('G14d5-3: batch and summary surface sites ride exact root values', () => {
  assert.equal(rootValue('--bg-soft'), '#f4f8f6');
  assert.equal(rootValue('--surface-subtle'), '#f8faf9');
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--color-slate-700'), '#334155');
  assert.match(bare, /\.batch-receipt-controls \{[^}]*background: var\(--bg-soft\);/);
  assert.match(bare, /\.batch-receipt-slips-container \{[^}]*background: var\(--surface-subtle\);/);
  assert.match(bare, /\.batch-slip-stub \{\s*background: var\(--color-slate-100\);/);
  assert.match(bare, /\.customer-technical-summary \{[^}]*color: var\(--color-slate-700\);/);
});

test('G14d5-4: statement sites ride exact root values', () => {
  assert.equal(rootValue('--ds-line'), '#e2e8f0');
  assert.equal(rootValue('--ds-tabs-bg'), '#eef2f0');
  assert.equal(rootValue('--color-slate-50'), '#f8fafc');
  assert.equal(rootValue('--ds-danger'), '#b91c1c');
  assert.equal(rootValue('--ds-footer-bad'), '#fef2f2');
  assert.match(bare, /\.statement-mini-table th \{\s*text-align: start;\s*background: var\(--color-slate-100\);[^}]*border-bottom: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.statement-mini-table td \{[^}]*border-bottom: 1px solid var\(--ds-tabs-bg\);/);
  assert.match(bare, /\.statement-trend-svg \{\s*display: block;\s*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.statement-overdue-badge \{[^}]*color: var\(--ds-danger\);\s*background: var\(--ds-footer-bad\);/);
  assert.match(bare, /\.statement-detail-list > div \{[^}]*border-bottom: 1px solid var\(--ds-tabs-bg\);/);
  assert.match(bare, /\.statement-info-box \{[^}]*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.statement-summary-card \{[^}]*background: var\(--color-slate-100\);/);
  assert.match(bare, /\.statement-table th \{\s*background: var\(--color-slate-100\);\s*color: var\(--color-slate-700\);/);
  assert.match(bare, /\.statement-table td \{[^}]*border-bottom: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.opening-balance-row td \{\s*background: var\(--color-slate-50\);/);
  assert.match(bare, /\.statement-footer \{[^}]*border-top: 1px solid var\(--ds-line\);/);
});

test('G14d5-5: flipping-token selectors keep their dark override', () => {
  // Each selector below rides a token whose dark value differs;
  // the pre-existing dark rule for the same property must stay,
  // so dark rendering is unchanged.
  for (const sel of [
    '.stock-status-pill.pill-warning', '.stock-status-pill.pill-success',
    '.batch-receipt-controls', '.batch-receipt-slips-container',
    '.batch-slip-stub', '.customer-technical-summary',
    '.statement-mini-table th', '.statement-mini-table td',
    '.statement-trend-svg', '.statement-overdue-badge',
    '.statement-detail-list > div', '.statement-info-box',
    '.statement-summary-card', '.statement-table th',
    '.statement-table td', '.opening-balance-row td',
    '.statement-footer',
  ]) {
    assert.ok(
      bare.includes(`[data-theme="dark"] ${sel}`),
      `dark override present for ${sel}`,
    );
  }
});
