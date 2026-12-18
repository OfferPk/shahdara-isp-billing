// CSS Phase 4 G14e2 — styles.css hex slice 4 (exact-token ride).
// The next 24 literal hex sites in file order whose value has an
// exact token AND whose rendered colour cannot move: flipping
// selectors already carry a [data-theme="dark"] override for the
// same property, and the WhatsApp token is stable in every theme.
// Light rendering is the same colour; print resets restore the
// root value inside the print modals. Two hues are fully ridden
// and leave the distinct census. No new hex; parity untouched.
// Pool after this slice: 40 exact-token sites.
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

test('G14e2-1: hex census drops by the 24 ridden sites', () => {
  const hexes = bare.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(hexes.length, 546 /* QC card row: amount+validation hex to tokens */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride: 13 sites; G14j3 danger-border-soft ride: 13 sites ride */ /* G14j2 danger-ink-deep ride: 15 sites ride */, 'hex occurrences'); // G14i8 partial trio ride3 close
  assert.equal(new Set(hexes.map((h) => h.toLowerCase())).size, 350 /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */); // G14i8 ride3 close: partial trio fully ridden
  assert.equal(count(/var\(--/g), 7086 /* QC card row: +5 token reads */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* search-placeholder 14px hint +1 */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next hues ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft ride +13; G14j3 danger-border-soft ride +13 */, 'token reads'); // G14j2 danger-ink-deep +15, Top Defaulters card +15
});

test('G14e2-2: badge and balance-hero sites ride exact root values', () => {
  assert.equal(rootValue('--color-warning-bg'), '#fef3c7');
  assert.equal(rootValue('--color-warning'), '#92400e');
  assert.equal(rootValue('--ds-danger-bg'), '#fee2e2');
  assert.equal(rootValue('--ds-footer-good'), '#f0fdf4');
  assert.equal(rootValue('--qc-amber-soft-bg'), '#fffbeb');
  assert.equal(rootValue('--ds-warning-border'), '#fde68a');
  assert.equal(rootValue('--ds-footer-bad'), '#fef2f2');
  assert.match(bare, /\.badge-warning \{\s*background: var\(--color-warning-bg\);\s*color: var\(--color-warning\);/);
  assert.match(bare, /\.target-status-badge\.badge-missed \{\s*background: var\(--ds-danger-bg\);/);
  assert.match(bare, /\.mqp-balance-hero\.is-settled \{\s*background: var\(--ds-footer-good\);/);
  assert.match(bare, /\.mqp-balance-hero\.is-partial \{\s*background: var\(--qc-amber-soft-bg\);\s*border-color: var\(--ds-warning-border\);\s*color: var\(--color-warning\);/);
  assert.match(bare, /\.mqp-balance-hero\.is-overdue \{\s*background: var\(--ds-footer-bad\);/);
});

test('G14e2-3: receipt badge, whatsapp and prorata sites ride exact root values', () => {
  assert.equal(rootValue('--ds-success-bg'), '#dcfce7');
  assert.equal(rootValue('--ds-success'), '#15803d');
  assert.equal(rootValue('--color-slate-100'), '#f1f5f9');
  assert.equal(rootValue('--ds-line'), '#e2e8f0');
  assert.equal(rootValue('--small-whatsapp-bright'), '#25d366');
  assert.match(bare, /\.badge-receipt-shared \{[^}]*background: var\(--ds-success-bg\);\s*color: var\(--ds-success\);/);
  assert.match(bare, /\.badge-receipt-unshared \{[^}]*background: var\(--color-slate-100\);\s*color: var\(--color-slate-500\);\s*border: 1px solid var\(--ds-line\);/);
  assert.match(bare, /\.mqp-btn-whatsapp \{\s*background: var\(--small-whatsapp-bright\);/);
  assert.match(bare, /\.profile-prorata-preview \{[^}]*background: var\(--ds-footer-good\);/);
  assert.match(bare, /\.prorata-calc-summary \{[^}]*border: 1px solid var\(--ds-line\);/);
});

test('G14e2-4: aging pill and waive sites ride exact root values', () => {
  assert.equal(rootValue('--ds-warning'), '#b45309');
  assert.equal(rootValue('--fm-hud-amber-mid'), '#ffedd5');
  assert.equal(rootValue('--qc-amber-text'), '#c2410c');
  assert.equal(rootValue('--qc-amber-border'), '#fed7aa');
  assert.equal(rootValue('--ds-danger'), '#b91c1c');
  assert.match(bare, /\.aging-pill-moderate \{\s*background: var\(--color-warning-bg\);\s*color: var\(--ds-warning\);\s*border: 1px solid var\(--ds-warning-border\);/);
  assert.match(bare, /\.aging-pill-severe \{\s*background: var\(--fm-hud-amber-mid\);\s*color: var\(--qc-amber-text\);\s*border: 1px solid var\(--qc-amber-border\);/);
  assert.match(bare, /\.aging-pill-critical \{\s*background: var\(--ds-danger-bg\);\s*color: var\(--ds-danger\);/);
  assert.match(bare, /\.waive-late-fee-btn:hover \{\s*background: var\(--ds-footer-bad\);/);
});

test('G14e2-5: flipping-token selectors keep their dark override', () => {
  for (const sel of [
    '.badge-warning', '.target-status-badge.badge-missed',
    '.mqp-balance-hero.is-settled', '.mqp-balance-hero.is-partial',
    '.mqp-balance-hero.is-overdue', '.badge-receipt-shared',
    '.badge-receipt-unshared', '.profile-prorata-preview',
    '.prorata-calc-summary', '.aging-pill-moderate',
    '.aging-pill-severe', '.aging-pill-critical',
    '.waive-late-fee-btn',
  ]) {
    assert.ok(
      bare.includes(`[data-theme="dark"] ${sel}`),
      `dark override present for ${sel}`,
    );
  }
});
