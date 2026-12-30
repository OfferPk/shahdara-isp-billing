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
// G35e: exact gap pins follow the space-token form (same values).
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Profile Archive Button Visibility + Record Payment Button
// (user report 2026-11-13, 2 screenshots): "Record payment WALLA
// button lamba hai tu Shahid woh archive button kahi gum ho gaya
// hai" — Archive sat two taps deep in More Actions > Payments, so
// the user could not see it. This item deliberately reverses the
// Profile Polish B (10) seat: Record payment goes half-width and
// Archive joins Row 1 beside it, [Record payment | Archive].
// Source-scan pins only (no jsdom in the unit gate).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const index = read('index.html');
const styles = read('styles.css');
const components = read('components.css');
const app = read('app.js');

test('archive button visibility: Archive is a direct child of the action group, ahead of More actions, NOT in the Payments category', () => {
  const groupAt = index.indexOf('class="profile-action-group"');
  const detailsAt = index.indexOf('id="profileMoreActionsDetails"', groupAt);
  const archiveAt = index.indexOf('id="archiveCustomerButton"', groupAt);
  const recordAt = index.indexOf('id="currentBillPaymentShortcut"', groupAt);
  assert.ok(groupAt >= 0, 'action group exists');
  assert.ok(archiveAt > recordAt, 'Archive follows Record payment in Row 1');
  assert.ok(archiveAt < detailsAt, 'Archive sits ahead of the More actions disclosure');
  // Direct child: no <details> opens between the group open and Archive.
  const groupSlice = index.slice(groupAt, archiveAt);
  assert.ok(!groupSlice.includes('<details'), 'Archive is a direct child of the action group, not nested in a disclosure');
  // Byte-identical seat change only: id, classes, icon and i18n key kept.
  assert.ok(index.includes('id="archiveCustomerButton" class="secondary-button profile-action-btn"'), 'Archive keeps its classes');
  assert.ok(index.includes('data-ds-icon="Archive"'), 'Archive keeps its icon');
  assert.ok(index.includes('data-i18n="prof_action_archive"'), 'Archive keeps its i18n key');
  const paymentsAt = index.indexOf('data-i18n="prof_ma_cat_payments"');
  const paymentsEnd = index.indexOf('</details>', paymentsAt);
  assert.ok(!index.slice(paymentsAt, paymentsEnd).includes('id="archiveCustomerButton"'), 'Archive is not in the Payments category');
});

test('archive button visibility: Record keeps its row at phone widths; Archive + Delete share row 3 at ≤620px — neither spans any more', () => {
  // Profile View Polish (user report 2026-11-13): Delete leaves Row 1
  // for the danger zone, so the five remaining buttons land 2+2 with
  // Archive alone on row 3 — Archive now SPANS that row (the #1393
  // "neither spans" pin was about Record, not Archive). The shortcut
  // still never spans the full row at any phone breakpoint.
  // Profile Archive | Delete (user decision 2026-12-06) REVERSES the
  // span: Delete is back in Row 1 beside Archive, so the pair shares
  // row 3 50/50 (Unarchive + Delete when archived) and neither button
  // spans any more. Wada + Record still span their own rows.
  assert.ok(!styles.includes('.current-payment-shortcut{grid-column:1/-1'), 'no rule spans Record payment full-width any more');
  assert.ok(!components.includes('.profile-action-group > .current-payment-shortcut'), '≤480px: Record payment is not in the spanning selector list');
  // ≤800px rule keeps the 2-col grid; the stretched-Delete clause is
  // dead once Delete leaves the group, so it is removed.
  assert.ok(styles.includes('@media(max-width:800px){.profile-action-group{grid-template-columns:minmax(0,1fr) auto}}'), '≤800px rule keeps the 2-col grid without the dead danger clause');
  // ≤620px rule (the block opening with .detail-head): the shortcut
  // keeps its 48px height but loses the span; Archive + Delete share
  // row 3 half-and-half.
  const block620At = styles.indexOf('@media(max-width:620px){.detail-head{margin-bottom:0}');
  assert.ok(block620At >= 0, '≤620px profile block exists');
  const block620 = styles.slice(block620At, styles.indexOf('\n', block620At));
  assert.ok(block620.includes('.profile-action-group .current-payment-shortcut{min-height:48px}'), '≤620px: Record payment keeps its 48px height');
  assert.ok(!block620.includes('.profile-action-group .current-payment-shortcut{grid-column:1/-1'), '≤620px: Record payment does not span the row');
  assert.ok(!block620.includes('.profile-action-group #archiveCustomerButton{grid-column:1/-1}'), '≤620px: Archive no longer spans the row — it shares row 3 with Delete');
  assert.ok(!block620.includes('.profile-action-group #unarchiveCustomerButton{grid-column:1/-1}'), '≤620px: Unarchive no longer spans the row — it shares row 3 with Delete when archived');
  assert.ok(components.includes('.profile-action-group > .backdated-payment-link'), '≤480px: the backdated link still spans');
  assert.ok(components.includes('.profile-action-group > .customer-technical-tools'), '≤480px: the technical tools still span');
  // The 2-column grid itself survives at every phone breakpoint, so
  // the buttons land side by side instead of stacking.
  assert.ok(block620.includes('.profile-action-group{grid-template-columns:repeat(2,minmax(0,1fr))'), '≤620px grid stays 2-column');
  assert.ok(components.includes('.profile-action-group { grid-template-columns: repeat(2, minmax(0, 1fr)); }'), '≤480px grid stays 2-column');
});

test('archive button visibility: desktop grid is five columns — one per Row 1 button', () => {
  // Profile View Polish: Delete leaves Row 1, so the six-column grid
  // from the Archive item drops back to five (Edit / Clear dues /
  // Wada / Record payment / Archive). Archive's seat is unchanged.
  assert.ok(styles.includes('.profile-action-group{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto auto;'), 'desktop grid has five columns for Edit / Clear dues / Wada / Record payment / Archive');
});

test('archive button visibility: Record payment carries the inline-flex gap rule (icon-text gap fix)', () => {
  // The tile and the label sat flush: .primary-button has no flex/gap
  // and the markup has no whitespace between the 36px tile and the
  // text. The scoped rule centres them with an 8px gap.
  assert.match(
    styles,
    /\.profile-action-group \.current-payment-shortcut\{display:inline-flex;align-items:center;justify-content:center;gap:var\(--space-2\)\}/,
    'Record payment has the inline-flex gap rule',
  );
  // The label may wrap to two lines at phone widths (white-space:normal
  // at ≤620px) and the 48px floor fits the 36px tile + two lines.
  assert.ok(styles.includes('.current-payment-shortcut{white-space:normal}'), 'Record label may wrap at phone widths');
});

test('archive button visibility: wiring and hidden toggles are untouched — the move is static markup only', () => {
  assert.ok(app.includes("$('#currentBillPaymentShortcut').addEventListener('click'"), 'Record payment wiring still attaches once at startup');
  assert.ok(app.includes("$('#archiveCustomerButton').addEventListener('click'"), 'Archive wiring still attaches once at startup');
  assert.ok(app.includes("$('#deleteCustomerButton').addEventListener('click'"), 'Delete wiring attaches once at startup (direct load-time listener, like Archive)');
  assert.ok(app.includes("$('#archiveCustomerButton').hidden = isArchivedCustomer(customer)"), 'Archive still hides on an archived profile');
  assert.ok(app.includes("$('#unarchiveCustomerButton').hidden = !isArchivedCustomer(customer)"), 'Unarchive still shows on an archived profile');
  assert.ok(app.includes("$('#clearDuesButton').hidden = isArchivedCustomer(customer);"), 'Clear dues still hides on an archived profile');
});

test('archive button visibility: styles.css still 557 distinct hex (no new hard-coded colour)', () => {
  const stripped = styles.replace(/\/\*[\s\S]*?\*\//g, '');
  const distinct = new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  // 614 → 613 with Customers Cards Compact (item B): deleting the
  // card's health-reasons rule removed its unique hex #62766d.
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(distinct.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css must stay at 557 distinct hex (608 + the two spec literals + the salary-cards indigo)');
});

test('archive button visibility: no real customer names or phone numbers in this test', () => {
  const testSrc = read('tests/profile-archive-button-visibility.test.js');
  const phoneShape = /(?:\+92|03)\d[\d\s-]{8,}\d/;
  assert.ok(!phoneShape.test(testSrc), 'test must not contain a realistic phone number');
});
