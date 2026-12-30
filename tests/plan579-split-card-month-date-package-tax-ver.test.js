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
// Plan 579 — Split success card shows month, date, package, tax and VER.
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
//
// The split card (renderSplitReceiptCardHtml) showed the total received,
// the customer, the area, the remaining balance and the leg rows — but
// no billing month, no payment date, no package, no tax and no VER
// reference, although the combined object already carries month, date,
// package and salesTaxCents and each leg carries a receipt number.
// The single-payment card beside it already showed all four.
//
// FIX (parent decisions D1–D9, 2026-11-18; see
// ~/workspace/plan-579-prep.md):
// - D1(b) VER = per-leg stamps on the leg rows, reusing
//   splitLegVerificationStamp (the Plan 560 pattern) — there is
//   deliberately no combined receipt number to bind a combined code to.
// - D2(a) month NAME via monthName ('October') — the single card's
//   form, so the two cards beside each other read alike.
// - D3(a) date RAW '2026-10-29' — the sheet/draft form; the DD/MM/YYYY
//   helper cannot be imported (cycle).
// - D4(a) sheet order, grid-economical: Month + Date half-width after
//   Area, Package half-width, Tax full-width before the legs.
// - D5(a) tax row in the single-card form (full-width, SALES_TAX_
//   RECEIPT_LABEL, PKR figure, no '+' prefix) — the distinct-bill tax,
//   never a per-leg sum (a naive sum prints double).
// - D7(b) the raw Number(remaining) formula is FIXED (566's R11
//   hand-off): a finite-cents guard + formatReceiptMoneyFigure at the
//   render site, mirroring 566's single-card guard.
// - D8(a) 'Still owed' stays as-is. D9(a) visual/fit proof required.
//
// Fixtures (synthetic data only; pattern-fake EP99887766): the Plan 557
// taxed split (1,000 package + 195 tax, legs 1,000 Cash + 195 Easypaisa)
// and untaxed split (3,000 due, 2,000 + 1,000) via the REAL
// executeSplitTenderCollection; the qc-success-card-polish baseSplit
// hand-built combined (no month/date/package/salesTaxCents).
//
// Groups: G1 card rows (7), G2 VER stamps (3), G3 conditional
// rendering (3), G4 guards (6), G5 D7(b) finite-cents guard (2) =
// 21 tests. Expected suite: 20,500 + 21 = 20,521/0. Build dist 23.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveBillMonth } from '../core.js';
import { executeQuickCollection } from '../nav-quick-collect.js';
import {
  executeSplitTenderCollection,
  formatSplitTenderWhatsAppText, generateSplitTenderReceiptHtml,
  renderSplitReceiptCardHtml
} from '../split-tender-collect.js';
import { verifyReceiptCode } from '../receipt-verifier.js';
import { SALES_TAX_RECEIPT_LABEL } from '../package-sales-tax.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const navCss = read('nav.css');
const components = read('components.css');

function hexCount(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(noComments.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []).size;
}

const NOW = new Date('2026-10-29T12:00:00+05:00');
const MONTH = '2026-10';
const DATE = '2026-10-29';

// A taxed 1,000-package split: 1,000 package + 195 tax = 1,195 due,
// settled 1,000 Cash + 195 Easypaisa (Plan 557 fixture, verbatim).
function taxedFixture() {
  let s = { version: 1, nextCustomerNumber: 2, customers: [{
    id: 'a', customerNumber: 1, name: 'Test Customer', phone: '03000000001',
    area: 'Shahdara', archived: false, bills: [],
    monthlySellingAmount: 1000, packageSpeed: '3Mbps / 100GB'
  }] };
  s = saveBillMonth(s, 'a', { month: MONTH, dueAmount: 1195, packageId: '3mbps-100gb', salesTaxCents: 19500, status: 'pending' }, NOW);
  return s;
}
const { combinedReceipt: taxed } = executeSplitTenderCollection(taxedFixture(), {
  customerId: 'a', month: MONTH, date: DATE, paidBy: 'Self',
  legs: [
    { amount: 1000, method: 'Cash' },
    { amount: 195, method: 'Easypaisa', transactionId: 'EP99887766' }
  ]
}, { execute: executeQuickCollection, referenceDate: NOW });

// An untaxed, unpackaged split: 3,000 due, settled 2,000 Cash + 1,000 Easypaisa.
function untaxedFixture() {
  let s = { version: 1, nextCustomerNumber: 2, customers: [{
    id: 'a', customerNumber: 1, name: 'Test Customer', phone: '03000000001',
    area: 'Shahdara', archived: false, bills: [],
    monthlySellingAmount: 3000, packageSpeed: '3Mbps / 100GB'
  }] };
  s = saveBillMonth(s, 'a', { month: MONTH, dueAmount: 3000, status: 'pending' }, NOW);
  return s;
}
const { combinedReceipt: untaxed } = executeSplitTenderCollection(untaxedFixture(), {
  customerId: 'a', month: MONTH, date: DATE, paidBy: 'Self',
  legs: [
    { amount: 2000, method: 'Cash' },
    { amount: 1000, method: 'Easypaisa', transactionId: 'EP99887766' }
  ]
}, { execute: executeQuickCollection, referenceDate: NOW });

// Hand-built combined (qc-success-card-polish baseSplit, verbatim) —
// no month/date/package/salesTaxCents, so the new rows must stay out.
function baseSplit(overrides = {}) {
  return {
    customerName: 'Test Customer',
    customerNumber: 37,
    area: 'Sodaa',
    totalReceived: 3000,
    balanceDueCents: 0,
    payableRemainingCents: 0,
    legs: [
      { leg: 1, method: 'Cash', amount: 2000, receiptNumber: 'RCPT-12-202611-01' },
      { leg: 2, method: 'Easypaisa', amount: 1000, receiptNumber: 'RCPT-12-202611-02' },
    ],
    ...overrides,
  };
}

// The labelled row for a label's exact cell text, or '' when absent.
function rowOf(html, label) {
  const at = html.indexOf(`>${label}<`);
  if (at < 0) return '';
  const rowStart = html.lastIndexOf('<div class="qc-receipt-item', at);
  const rowEnd = html.indexOf('</div>', at);
  return html.slice(rowStart, rowEnd);
}

// All VER codes stamped on the card, in row order.
function verCodesOf(html) {
  return [...html.matchAll(/VER: ([A-Z0-9]{4}-[A-Z0-9]{2})/g)].map((m) => m[1]);
}

/* ---------------- G1 — the card rows (7) ---------------- */

test('plan579 G1: taxed card shows the billing month NAME (October), not the raw YYYY-MM', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  const row = rowOf(html, 'Month');
  assert.ok(row, 'card must carry a Month row');
  assert.ok(row.includes('October'), 'Month row must read the name October');
  assert.ok(!html.includes('>2026-10<'), 'no raw YYYY-MM cell may appear on the card');
});

test('plan579 G1: taxed card shows the payment date raw (2026-10-29)', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  const row = rowOf(html, 'Date');
  assert.ok(row, 'card must carry a Date row');
  assert.ok(row.includes('2026-10-29'), 'Date row must read the raw payment date');
});

test('plan579 G1: taxed card shows the package (3Mbps / 100GB)', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  const row = rowOf(html, 'Package');
  assert.ok(row, 'card must carry a Package row');
  assert.ok(row.includes('3Mbps / 100GB'), 'Package row must read the settled package');
});

test('plan579 G1: taxed card shows the tax figure once (PKR 195), never doubled', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  assert.ok(html.includes(SALES_TAX_RECEIPT_LABEL), 'tax row must carry the bilingual tax label');
  assert.ok(html.includes('PKR 195'), 'tax row must read the distinct-bill tax, PKR 195');
  assert.ok(!html.includes('PKR 390'), 'a per-leg sum would print double — never PKR 390');
});

test('plan579 G1: row order is Month, Date, Package, Tax, then the leg rows', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  const monthAt = html.indexOf('>Month<');
  const dateAt = html.indexOf('>Date<');
  const packageAt = html.indexOf('>Package<');
  const taxAt = html.indexOf(SALES_TAX_RECEIPT_LABEL);
  const verAt = html.indexOf('VER: ');
  assert.ok(monthAt > 0 && dateAt > 0 && packageAt > 0 && taxAt > 0 && verAt > 0, 'all five rows must exist');
  assert.ok(monthAt < dateAt, 'Month must sit before Date');
  assert.ok(dateAt < packageAt, 'Date must sit before Package');
  assert.ok(packageAt < taxAt, 'Package must sit before Tax');
  assert.ok(taxAt < verAt, 'Tax must sit before the leg rows');
});

test('plan579 G1: untaxed card shows NO tax row and NO tax label', () => {
  const html = renderSplitReceiptCardHtml(untaxed);
  assert.ok(!html.includes(SALES_TAX_RECEIPT_LABEL), 'untaxed card must not carry the tax label');
  assert.ok(!html.includes('>Sales tax<'), 'untaxed card must not carry a tax row');
});

test('plan579 G1: unpackaged split shows no Package row', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({ month: '2026-11', date: '2026-11-08', package: '' }));
  assert.ok(rowOf(html, 'Month').includes('November'), 'Month row still shows for a dated split');
  assert.ok(rowOf(html, 'Date').includes('2026-11-08'), 'Date row still shows for a dated split');
  assert.equal(rowOf(html, 'Package'), '', 'no Package row when the bill carries no package');
});

/* ---------------- G2 — the per-leg VER stamps (3) ---------------- */

test('plan579 G2: each leg row carries its own VER stamp in XXXX-XX form', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  const codes = verCodesOf(html);
  assert.equal(codes.length, 2, 'one stamp per leg, two legs');
  for (const code of codes) {
    assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{2}$/, 'stamp must read VER: XXXX-XX');
  }
});

test('plan579 G2: each stamp verifies for its own leg facts, never for the other leg', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  const codes = verCodesOf(html);
  assert.equal(codes.length, 2, 'one stamp per leg, two legs');
  const [leg1, leg2] = taxed.legs;
  const factsOf = (leg) => ({
    receiptId: leg.receiptNumber,
    customerId: taxed.customerId,
    amountPaid: leg.amount,
    date: leg.date
  });
  assert.ok(verifyReceiptCode(codes[0], factsOf(leg1)), 'leg 1 stamp must verify for leg 1 facts');
  assert.ok(verifyReceiptCode(codes[1], factsOf(leg2)), 'leg 2 stamp must verify for leg 2 facts');
  assert.ok(!verifyReceiptCode(codes[0], factsOf(leg2)), 'leg 1 stamp must NOT verify for leg 2 facts');
  assert.ok(!verifyReceiptCode(codes[1], factsOf(leg1)), 'leg 2 stamp must NOT verify for leg 1 facts');
});

test('plan579 G2: a leg without a receipt number shows no VER stamp', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({
    legs: [
      { leg: 1, method: 'Cash', amount: 2000 },
      { leg: 2, method: 'Easypaisa', amount: 1000, receiptNumber: 'RCPT-12-202611-02' }
    ]
  }));
  const codes = verCodesOf(html);
  assert.equal(codes.length, 1, 'only the leg with a receipt number carries a stamp');
  assert.ok(verifyReceiptCode(codes[0], {
    receiptId: 'RCPT-12-202611-02',
    customerId: undefined,
    amountPaid: 1000,
    date: undefined
  }), 'the one stamp belongs to leg 2 and verifies for its facts');
});

/* ---------------- G3 — conditional rendering (3) ---------------- */

test('plan579 G3: bare combined renders no new rows and no undefined/NaN', () => {
  const html = renderSplitReceiptCardHtml(baseSplit());
  assert.equal(rowOf(html, 'Month'), '', 'no Month row without a month');
  assert.equal(rowOf(html, 'Date'), '', 'no Date row without a date');
  assert.equal(rowOf(html, 'Package'), '', 'no Package row without a package');
  assert.ok(!html.includes(SALES_TAX_RECEIPT_LABEL), 'no tax row without a tax');
  assert.ok(!html.includes('undefined'), 'no undefined text on a bare card');
  assert.ok(!html.includes('NaN'), 'no NaN text on a bare card');
});

test('plan579 G3: combined with month but no package shows Month, no Package', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({ month: '2026-11' }));
  assert.ok(rowOf(html, 'Month').includes('November'), 'Month row shows the name');
  assert.equal(rowOf(html, 'Package'), '', 'no Package row without a package');
  assert.equal(rowOf(html, 'Date'), '', 'no Date row without a date');
});

test('plan579 G3: invalid month shows no Month row (monthName returns empty)', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({ month: '2026-13' }));
  assert.equal(rowOf(html, 'Month'), '', 'month 13 has no name, so no Month row');
  const html2 = renderSplitReceiptCardHtml(baseSplit({ month: 'not-a-month' }));
  assert.equal(rowOf(html2, 'Month'), '', 'a non-YYYY-MM month has no name, so no Month row');
});

/* ---------------- G4 — guards (6) ---------------- */

test('plan579 G4: leg rows unchanged — receipt numbers, TIDs and methods still present', () => {
  // QC receipt numbering: the taxed legs are built through the real
  // collection path, so each carries a global sequence — the leg row
  // shows the sequence as #NNNN (#0001, #0002) where it used to show
  // the stored number. TIDs and methods are unchanged.
  const html = renderSplitReceiptCardHtml(taxed);
  assert.ok(html.includes('PKR 1,000 · #0001'), 'leg 1 shows its receipt sequence');
  assert.ok(html.includes('PKR 195 · #0002'), 'leg 2 shows its receipt sequence');
  assert.ok(html.includes('TID EP99887766'), 'leg TID still shows');
  assert.ok(html.includes('Cash'), 'leg 1 method still shows');
  assert.ok(html.includes('Easypaisa'), 'leg 2 method still shows');
  // A hand-built combined without sequences falls back to the stored
  // number in short form (shortReceiptNumber), exactly as before.
  const bareHtml = renderSplitReceiptCardHtml(baseSplit());
  assert.ok(bareHtml.includes('PKR 2,000 · RCPT-1'), 'a leg without a sequence still shows its stored number, short form');
  assert.ok(bareHtml.includes('PKR 1,000 · RCPT-2'), 'leg 2 the same');
});

test('plan579 G4: fully-paid card still hides Still-owed', () => {
  const html = renderSplitReceiptCardHtml(taxed);
  assert.ok(!html.includes('Still owed'), 'fully-paid split card must not carry a Still owed row');
});

test('plan579 G4: terms block GONE from the split card (moved to the image)', () => {
  // Receipt-instructions move (2026-12-05): the split card no longer
  // renders the terms block — no Nastaliq class, no gradient class,
  // no receipt-urdu-notice. The text rides the canvas image instead
  // (plan576 G10), the printed sheet and the WhatsApp draft
  // (plan577/plan570 pins).
  const html = renderSplitReceiptCardHtml(taxed);
  assert.ok(!html.includes('qc-urdu-nastaliq'), 'split card must not carry the Nastaliq class any more');
  assert.ok(!html.includes('qc-urdu-gradient'), 'split card must not carry the gradient class any more');
  assert.ok(!html.includes('receipt-urdu-notice'), 'split card must not carry the terms block any more');
});

test('plan579 G4: combined HTML sheet + WhatsApp text unchanged (557 precedent)', () => {
  const sheet = generateSplitTenderReceiptHtml(taxed);
  assert.ok(sheet.includes('2026-10'), 'sheet still shows the billing month');
  assert.ok(sheet.includes('2026-10-29'), 'sheet still shows the payment date');
  assert.ok(sheet.includes('3Mbps / 100GB'), 'sheet still shows the package');
  assert.ok(sheet.includes(SALES_TAX_RECEIPT_LABEL), 'sheet still shows the tax label');
  const draft = formatSplitTenderWhatsAppText(taxed);
  assert.ok(draft.includes('2026-10'), 'draft still shows the billing month');
  assert.ok(draft.includes('2026-10-29'), 'draft still shows the payment date');
  assert.ok(draft.includes('3Mbps / 100GB'), 'draft still shows the package');
});

test('plan579 G4: EN/UR parity stays 4,669/4,669 — the rows use hardcoded labels, no new keys', () => {
  // Plan 582 (D1(b)): re-pinned 4,675 → 4,669 — six orphan
  // dash_tile_collect_*/dash_tile_closing_* keys deleted.
  // Plan 584: +38 ledger_filter_* keys — parity 4,669 → 4,707/4,707.
  // Plan 585: +16 global_search_* keys — parity 4,707 → 4,723/4,723.
  // Plan 586: drawer_settings deleted (dead key) — parity 4,723 → 4,722/4,722.
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
  // Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,482 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6211 /* batch24 +36 keys */, 'EN key count moved');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6211 /* batch24 +36 keys */, 'UR key count moved');});

test('plan579 G4: hex pins hold, and the taxed fully-paid card has 9 grid items (D4(a) placement)', () => {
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
  assert.equal(hexCount(styles), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ `styles.css hex count moved (${hexCount(styles)})`);
  // Plan 588 D5(b) re-pins nav.css 164 -> 163: .btn-primary:hover #094338
  // (its only occurrence) is re-tokened to var(--color-brand-700).
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  assert.equal(hexCount(navCss), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */, `nav.css hex count moved (${hexCount(navCss)})`);
  assert.equal(hexCount(components), 0, `components.css hex count moved (${hexCount(components)})`);
  // D4(a) placement, counted: 6 half-width (Customer, Area, Month,
  // Date, Package, Next due date) + 1 tax full-width + 2 leg rows.
  // Still-owed is hidden (fully paid); no waada/waived rows here.
  const html = renderSplitReceiptCardHtml(taxed);
  const items = (html.match(/<div class="qc-receipt-item/g) || []).length;
  assert.equal(items, 9, `taxed fully-paid card must carry 9 grid items, found ${items}`);
});

/* ---------------- G5 — D7(b) finite-cents guard (2) ---------------- */

test('plan579 G5: Infinity cents never reach the row — no PKR ∞, no NaN, row hidden', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({
    payableRemainingCents: Infinity, balanceDueCents: Infinity
  }));
  assert.ok(!html.includes('∞'), 'no infinity glyph on the card');
  assert.ok(!html.includes('PKR ∞'), 'never PKR ∞ on the card');
  assert.ok(!html.includes('NaN'), 'no NaN text on the card');
  assert.ok(!html.includes('Still owed'), 'an unguarded remainder hides the row, never prints');
});

test('plan579 G5: Infinity first field falls through to the next finite field', () => {
  const html = renderSplitReceiptCardHtml(baseSplit({
    payableRemainingCents: Infinity, balanceDueCents: 50000
  }));
  assert.ok(html.includes('Still owed'), 'the finite fallback still shows the row');
  assert.ok(html.includes('PKR 500'), 'the figure reads the finite fallback, PKR 500');
});
