// CSS Phase 4 G14f4 — styles.css hex slice 5 (exact-token ride).
// The next 24 literal hex sites in file order whose value has an
// exact token AND whose rendered colour cannot move: flipping
// selectors already carry a [data-theme="dark"] override for the
// same property, and the WhatsApp token is stable in every theme.
// Light rendering is the same colour; print resets restore the
// root value inside the print modals. One hue is fully ridden
// and leaves the distinct census. No new hex; parity untouched.
// Pool after this slice: 16 exact-token sites.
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

test('G14f4-1: hex census drops by the 24 ridden sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14f4-2: late-fee and defaulter reminder sites ride exact root values', () => {
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.equal(rootValue('--ds-warning-border'), '#fde68a');
  assert.equal(rootValue('--ds-success-bg'), '#dcfce7');
  assert.equal(rootValue('--small-whatsapp-bright'), '#25d366');
  assert.match(bare, /\.late-fee-badge-applied \{[^}]*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*border: 1px solid var\(--ds-warning-border\);/);
  assert.match(bare, /\.defaulter-reminder-polite \{\s*background: var\(--ds-success-bg\);/);
  assert.match(bare, /\.defaulter-reminder-final \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);\s*border-color: var\(--ds-warning-border\);/);
  assert.match(bare, /linear-gradient\(90deg, var\(--small-whatsapp-bright\), #128c7e\)/);
});

test('G14f4-3: table pill and billing badge sites ride exact root values', () => {
  assert.equal(rootValue('--qc-low-text'), '#0284c7');
  assert.equal(rootValue('--ds-success'), '#15803d');
  assert.equal(rootValue('--ds-danger-bg'), '#fee2e2');
  assert.equal(rootValue('--ds-danger'), '#b91c1c');
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--ds-warning'), '#b45309');
  assert.match(bare, /\.table-plan-badge \{[^}]*color: var\(--qc-low-text\);/);
  assert.match(bare, /\.table-service-pill\.service-active \{\s*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);/);
  assert.match(bare, /\.table-service-pill\.service-offline \{\s*background: var\(--ds-danger-bg\);\s*color: var\(--ds-danger\);/);
  assert.match(bare, /\.table-service-pill\.service-not-set \{\s*background: var\(--color-slate-100\);/);
  assert.match(bare, /\.table-billing-badge\.status-received \{\s*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);/);
  assert.match(bare, /\.table-billing-badge\.status-pending \{\s*background: var\(--color-warning-bg\);\s*color: var\(--ds-warning\);/);
  assert.match(bare, /\.table-billing-badge\.status-empty \{\s*background: var\(--color-slate-100\);/);
});

test('G14f4-4: roster, field-error, expense badge and sort sites ride exact root values', () => {
  assert.match(bare, /\.export-roster-btn:hover \{\s*background: var\(--color-slate-100\);/);
  assert.match(bare, /\.field-error \{\s*color: var\(--ds-danger\);/);
  assert.match(bare, /\.expense-roznamcha-badge \{[^}]*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);/);
  assert.match(bare, /th\[data-sort-expense\]:hover \{\s*background: var\(--color-slate-100\);/);
});

test('G14f4-5: flipping-token selectors keep their dark override', () => {
  for (const sel of [
    '.late-fee-badge-applied', '.defaulter-reminder-polite',
    '.defaulter-reminder-final', '.table-plan-badge',
    '.table-service-pill.service-active', '.table-service-pill.service-offline',
    '.table-service-pill.service-not-set', '.table-billing-badge.status-received',
    '.table-billing-badge.status-pending', '.table-billing-badge.status-empty',
    '.export-roster-btn', '.field-error', '.expense-roznamcha-badge',
    'th[data-sort-expense]',
  ]) {
    assert.ok(
      bare.includes(`[data-theme="dark"] ${sel}`),
      `dark override present for ${sel}`,
    );
  }
});
