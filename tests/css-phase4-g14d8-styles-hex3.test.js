// CSS Phase 4 G14d8 — styles.css hex slice 3 (exact-token ride).
// The next 24 literal hex sites in file order whose value has an
// exact token AND whose rendered colour cannot move: flipping
// selectors already carry a [data-theme="dark"] override for the
// same property, and the WhatsApp/adj-calc tokens are stable in
// every theme. Light rendering is the same colour; print resets
// restore the root value inside the print modals. No new hex;
// parity untouched. Pool after this slice: 64 exact-token sites.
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

test('G14d8-1: hex census drops by the 24 ridden sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14d8-2: thermal, reminder and adjustment sites ride exact root values', () => {
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--color-slate-700'), '#334155');
  assert.equal(rootValue('--ds-line'), '#e2e8f0');
  assert.equal(rootValue('--ds-warning'), '#b45309');
  assert.equal(rootValue('--ds-footer-good'), '#f0fdf4');
  assert.equal(rootValue('--ds-success-border'), '#86efac');
  assert.equal(rootValue('--dash-accent-installation-dark'), '#6ee7b7');
  assert.match(bare, /\.thermal-receipt-button,\s*\.thermal58-receipt-button \{[^}]*background: var\(--color-slate-100\);[^}]*color: var\(--color-slate-700\);/);
  assert.match(bare, /\.thermal-receipt-button:hover,\s*\.thermal58-receipt-button:hover \{\s*background: var\(--ds-line\);/);
  assert.match(bare, /\.reminder-due-val \{[^}]*color: var\(--ds-warning\);/);
  assert.match(bare, /\.adj-bal-item\.highlight-projected \{\s*background: var\(--ds-footer-good\);\s*border-color: var\(--ds-success-border\);/);
  assert.match(bare, /\.adj-calc-result \{[^}]*border: 1px solid var\(--dash-accent-installation-dark\);/);
});

test('G14d8-3: preview, kyc, migration and otdr sites ride exact root values', () => {
  assert.equal(rootValue('--color-slate-50'), '#f8fafc');
  assert.equal(rootValue('--ds-danger'), '#b91c1c');
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--ds-warning-border'), '#fde68a');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.match(bare, /\.contract-preview-box \{[^}]*background: var\(--color-slate-50\);/);
  assert.match(bare, /\.dispute-preview-box \{[^}]*background: var\(--color-slate-50\);/);
  assert.match(bare, /\.dispute-rec-text \{[^}]*color: var\(--color-slate-700\);/);
  assert.match(bare, /\.kyc-row-discrepancy \{[^}]*color: var\(--ds-danger\);/);
  assert.match(bare, /\.mig-warning-banner \{[^}]*background: var\(--color-warning-bg\);\s*border: 1px solid var\(--ds-warning-border\);[^}]*color: var\(--color-warning\);/);
  assert.match(bare, /\.otdr-dz-recommendation-box\.critical \{[^}]*color: var\(--ds-danger\);/);
});

test('G14d8-4: whatsapp, qc, monthly and badge sites ride exact root values', () => {
  assert.equal(rootValue('--small-whatsapp-bright'), '#25d366');
  assert.equal(rootValue('--color-slate-900'), '#0f172a');
  assert.equal(rootValue('--ds-danger-bg'), '#fee2e2');
  assert.match(bare, /\.qc-wa-btn \{\s*background: var\(--small-whatsapp-bright\);/);
  assert.match(bare, /#quickCollectModal\.qc-success-open \.qc-wa-btn \{\s*background: linear-gradient\(90deg, var\(--small-whatsapp-bright\), #128c7e\);/);
  assert.match(bare, /#quickCollectModal\.qc-success-open \.qc-wa-btn:hover \{ background: linear-gradient\(90deg, var\(--small-whatsapp-bright\), #128c7e\); \}/);
  assert.match(bare, /\.qc-digital-fields \{[^}]*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.qc-txnid-code \{[^}]*background: var\(--ds-line\);[^}]*color: var\(--color-slate-900\);/);
  assert.match(bare, /\.monthly-report-method-breakdown \{[^}]*border-top: 1px dashed var\(--ds-line\);/);
  assert.match(bare, /\.badge-critical \{\s*background: var\(--ds-danger-bg\);/);
});

test('G14d8-5: flipping-token selectors keep their dark override', () => {
  for (const sel of [
    '.thermal-receipt-button', '.reminder-due-val',
    '.adj-bal-item.highlight-projected', '.contract-preview-box',
    '.dispute-preview-box', '.dispute-rec-text',
    '.kyc-row-discrepancy', '.mig-warning-banner',
    '.otdr-dz-recommendation-box.critical', '.qc-digital-fields',
    '.qc-txnid-code', '.monthly-report-method-breakdown',
    '.badge-critical',
  ]) {
    assert.ok(
      bare.includes(`[data-theme="dark"] ${sel}`),
      `dark override present for ${sel}`,
    );
  }
});
