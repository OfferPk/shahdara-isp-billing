// Plan 552 — Quick Collect success card shows the sales-tax row.
//
// The operator's on-screen slip after a taxed collection showed Amount
// Collected with no tax breakdown, while the WhatsApp draft for the
// same payment did show it. The card now carries one full-width row
// reading receipt.salesTaxCents, shown only when positive, labelled
// with the shared polish #11 constant SALES_TAX_RECEIPT_LABEL — the
// same label Plan 551 reused on the PNG receipt, never a re-typed
// string. No change to the receipt object, the draft, or the share
// draft; no amount math touched.
// Pattern-fake data only: Test Customer, RCPT-12-202611-01.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  renderQuickCollectReceiptCardHtml,
  formatQuickCollectWhatsAppReceipt,
} from '../nav-quick-collect.js';
import { SALES_TAX_RECEIPT_LABEL } from '../package-sales-tax.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const quickCollectSrc = read('nav-quick-collect.js');

// A taxed 1,000-package collection: 1,000 package + 195 tax = 1,195
// collected, nothing remaining.
function taxedReceipt(overrides = {}) {
  return {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    amount: 1195,
    customerName: 'Test Customer',
    customerNumber: 12,
    date: '2026-11-08',
    month: '2026-11',
    method: 'Cash',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
    salesTaxCents: 19500,
    ...overrides,
  };
}

function untaxedReceipt(overrides = {}) {
  const receipt = taxedReceipt({ amount: 1000, salesTaxCents: undefined });
  delete receipt.salesTaxCents;
  return { ...receipt, ...overrides };
}

// The card row carrying the tax label, or null when the card has none.
// QC success modal redesign (2026-12-03): the grid is gone — the tax
// row is a container row now, not a .qc-receipt-item.
function taxRowOf(html) {
  const at = html.indexOf(SALES_TAX_RECEIPT_LABEL);
  if (at < 0) return null;
  const rowStart = html.lastIndexOf('<div class="qc-receipt-amount-row', at);
  const rowEnd = html.indexOf('</div>', at);
  return html.slice(rowStart, rowEnd);
}

// The PKR figure on one surface's tax line.
function taxFigureOf(text) {
  const m = text.match(/Sales tax \/ سیلز ٹیکس \(19\.5%\)[^P]*?(PKR [\d,]+(?:\.\d+)?)/);
  return m ? m[1] : null;
}

test('Plan 552 REPRO: a taxed collection\'s success card shows the tax row with the shared label and PKR 195', () => {
  const html = renderQuickCollectReceiptCardHtml(taxedReceipt());
  const row = taxRowOf(html);
  assert.ok(row, 'tax row present on a taxed receipt');
  // QC success modal redesign (2026-12-03): the grid is gone — the
  // tax row is a container row now, like every other detail row.
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'tax row is a container row like the other detail rows');
  assert.equal(taxFigureOf(html), 'PKR 195', 'card tax figure is PKR 195');
  assert.ok(html.includes('PKR 1,195'), 'hero amount stays the tax-inclusive total');
});

test('Plan 552: the card tax figure equals the WhatsApp draft tax figure on the same fixture', () => {
  const receipt = taxedReceipt();
  const html = renderQuickCollectReceiptCardHtml(receipt);
  const draft = formatQuickCollectWhatsAppReceipt(receipt).text;
  assert.ok(draft.includes('Sales tax / سیلز ٹیکس (19.5%):* PKR 195'), 'draft carries the tax line');
  assert.equal(taxFigureOf(html), taxFigureOf(draft), 'card and draft must agree on the figure');
  assert.equal(taxFigureOf(html), 'PKR 195');

  // A whole-rupee tax (1,500 package) reads PKR 293 on both surfaces.
  // Whole-rupee tax since the 2026-11-22 user decision (the old paisa
  // rule read PKR 292.50 here) — the intent pinned here, "card and
  // draft agree on the figure", is unchanged.
  const half = taxedReceipt({ amount: 1793, salesTaxCents: 29300 });
  const halfHtml = renderQuickCollectReceiptCardHtml(half);
  const halfDraft = formatQuickCollectWhatsAppReceipt(half).text;
  assert.equal(taxFigureOf(halfHtml), 'PKR 293', 'card shows the whole-rupee figure');
  assert.equal(taxFigureOf(halfHtml), taxFigureOf(halfDraft), 'card and draft agree on the figure');
});

test('Plan 552: an untaxed collection\'s card shows no tax row (never PKR 0)', () => {
  assert.equal(taxRowOf(renderQuickCollectReceiptCardHtml(untaxedReceipt())), null, 'no tax row when the receipt carries no tax');
  assert.ok(!renderQuickCollectReceiptCardHtml(untaxedReceipt()).includes(SALES_TAX_RECEIPT_LABEL), 'no tax label at all on an untaxed card');

  // An explicit zero, a null, and a negative tax are all no row.
  for (const salesTaxCents of [0, null, -100]) {
    const html = renderQuickCollectReceiptCardHtml(taxedReceipt({ salesTaxCents }));
    assert.equal(taxRowOf(html), null, `salesTaxCents ${String(salesTaxCents)} must show no row`);
  }
  // Hide-zero-remaining: the card no longer reads "PKR 0" on the
  // Remaining Balance row of a fully-paid receipt — the row is hidden
  // when nothing remains. The "never PKR 0" rule below is about the
  // tax row only, which the loop above pins; this pin now asserts
  // the row itself is gone on a fully-paid card.
  assert.ok(!renderQuickCollectReceiptCardHtml(taxedReceipt({ salesTaxCents: 0 })).includes('Remaining Balance'), 'a fully-paid card hides the Remaining Balance row');
});

test('Plan 552: the tax row sits in the container with the other financial rows, before the TID block', () => {
  // With a waived late fee present, the tax row follows it — the
  // financial rows stay together.
  const html = renderQuickCollectReceiptCardHtml(taxedReceipt({ waivedAmount: 100 }));
  // QC success modal redesign (2026-12-03): the grid is gone — the
  // tax row is a container row now, after the hero and after the
  // waived-fee row, before the terms block.
  // Receipt-instructions move (2026-12-05): the terms block left the
  // card for the receipt image — the row after the financial rows is
  // now the TID block, so the pin re-points at it; the ordering
  // intent (tax row last among the financial rows) is unchanged.
  const container = html.indexOf('qc-summary-container');
  const tax = html.indexOf(SALES_TAX_RECEIPT_LABEL);
  const waived = html.indexOf('Late Fee');
  const tid = html.indexOf('qc-tid-block');
  assert.ok(container >= 0 && container < tax, 'tax row must sit inside the summary container');
  assert.ok(waived >= 0 && waived < tax, 'tax row must follow the waived-fee row');
  assert.ok(tax < tid, 'tax row must sit before the TID block');
  assert.ok(html.indexOf('qc-hero') < tax, 'tax row must sit below the hero');
});

test('Plan 552: the row uses the shared polish #11 label constant, never a re-typed string', () => {
  assert.ok(
    quickCollectSrc.includes("import { salesTaxCentsForPrice, salesTaxCentsOfBill, SALES_TAX_RECEIPT_LABEL } from './package-sales-tax.js';")
      || quickCollectSrc.includes('SALES_TAX_RECEIPT_LABEL } from \'./package-sales-tax.js\''),
    'nav-quick-collect.js must import SALES_TAX_RECEIPT_LABEL from package-sales-tax.js',
  );
  const cardStart = quickCollectSrc.indexOf('export function renderQuickCollectReceiptCardHtml');
  const cardEnd = quickCollectSrc.indexOf('export function quickCollectShopChoices');
  const cardSrc = quickCollectSrc.slice(cardStart, cardEnd);
  assert.ok(cardSrc.includes('SALES_TAX_RECEIPT_LABEL'), 'the card builder must read the shared constant');
  assert.ok(!cardSrc.includes("'Sales tax / سیلز ٹیکس (19.5%)'"), 'the card builder must not re-type the label');
  assert.equal(SALES_TAX_RECEIPT_LABEL, 'Sales tax / سیلز ٹیکس (19.5%)', 'the constant is the WhatsApp tax line label');
});

// --- Fit budget: what the new row costs ---
// The row is a stacked full-width grid item (label above value —
// .qc-receipt-item is flex-direction: column), so its height is the
// label line + the value line + one success grid gap:
//   label 0.72rem x body line-height 1.5 = 17.28px
//   value (grid font-size) 0.82rem x 1.5 = 19.68px
//   success grid gap = 6px
//   total = 42.96px, rounded to 43px.
// The polish #21 computed total is 681px (baseline 745 − savings 64).
// A taxed receipt therefore computes to 681 + 43 = 724px — 24px OVER
// the 700px gate. This test RECORDS that overage; it does not bless
// it. The untaxed total is unchanged at 681px. The phone screenshot
// is the authority for the true total, and the polish #21 reserve
// knobs (banner padding 10→8, card gap 8→6, terms 11px, tick 28→24,
// then status gap, card padding, amount, message) recover the 24px
// if the user wants the taxed card back under 700 — none of them is
// applied here, per the plan: nothing else is silently shrunk to
// compensate. Upper bound if the long label wraps to two lines:
// one more label line (17.28px) → ~741px.
// Month-name fix: the taxed fixture already carries month '2026-11',
// so it now also renders the Month row — the row fills the
// lone-Remaining half-width row (5 → 6 half-width items, still 3
// rows), so the taxed total stays 724px in this arithmetic (pinned by
// the test below). Why the 681 baseline still stands here: it predates
// the BUT HOUSE phone row — the polish17 fit test owns the live total
// (736px); this test pins the tax-row delta only.
function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

function remSize(block) {
  // G35e: the meta label sits at the 12px label step token.
  if (/font-size:\s*var\(--text-xs\)/.test(block)) return 12 / 16;
  const m = block.match(/font-size:\s*([\d.]+)rem/);
  assert.ok(m, `missing font-size in rem in "${block.trim()}"`);
  return parseFloat(m[1]);
}

test('Plan 552 fit budget: the tax row costs ~39px; a fully-paid taxed receipt computes to 671px, a partial one to 710px', () => {  const labelBlock = ruleBlock(stylesSrc, '.qc-meta-label {');
  const gridBlock = ruleBlock(stylesSrc, '.qc-receipt-grid {');
  const successGrid = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-receipt-grid {');
  const bodyBlock = ruleBlock(stylesSrc, 'body {');
  const lineHeight = parseFloat(bodyBlock.match(/line-height:\s*([\d.]+)/)[1]);
  assert.equal(lineHeight, 1.5, 'body line-height must be 1.5');
  const labelPx = remSize(labelBlock) * 16 * lineHeight;
  const valuePx = remSize(gridBlock) * 16 * lineHeight;
  const rowGapPx = parseFloat(successGrid.match(/row-gap:\s*([\d.]+)px/)[1]);
  const colGapPx = parseFloat(successGrid.match(/column-gap:\s*([\d.]+)px/)[1]);
  // QC receipt micro-polish (2026-11-20): the success grid gap splits —
  // row-gap 5 → 2px (column-gap stays 5px), so a grid row costs 3px
  // less (label + value + 2px row-gap).
  assert.equal(rowGapPx, 2, 'success grid row-gap must be 2px');
  assert.equal(colGapPx, 5, 'success grid column-gap must stay 5px');
  const rowCostPx = Math.round(labelPx + valuePx + rowGapPx);
  assert.equal(rowCostPx, 40, `tax row cost must be 40px (G35e label floor) (label ${labelPx}px + value ${valuePx}px + row-gap ${rowGapPx}px)`);
  // QC success-receipt polish (TOP, 2026-11-19): the 681 baseline's
  // grid has 4 rows (7 half-width items — the Still-owed row is still
  // visible in the untaxed baseline), so 3 row-gaps × 1px = −3px:
  // 681 → 678. QC receipt micro-polish (2026-11-20): the row-gap is
  // 5 → 2px, so 3 row-gaps × 3px = −9px more: 678 → 669. The
  // fully-paid card hides the Still-owed row (−39px, exactly
  // cancelling the tax row's +39px) and the amount pill's 1px border
  // adds 2px: 669 + 2 = 671px — 29px UNDER the 700px gate. A partial
  // card keeps the row: 669 + 39 + 2 = 710px, 10px over. The 669
  // baseline predates the phone row; the polish17 fit test owns the
  // live total, and re-baselining this test's arithmetic is a separate
  // small item, not folded in here.
  const POLISH_21_COMPUTED_TOTAL_PX = 669;
  const fullyPaidTaxedTotalPx = POLISH_21_COMPUTED_TOTAL_PX + 2;
  assert.equal(fullyPaidTaxedTotalPx, 671, 'fully-paid taxed receipt computed total must be 671px');
  assert.ok(fullyPaidTaxedTotalPx <= 700, 'the fully-paid taxed total is 29px UNDER the 700px gate — recorded here, to be confirmed by the phone screenshot');
  const partialTaxedTotalPx = POLISH_21_COMPUTED_TOTAL_PX + rowCostPx + 2;
  assert.equal(partialTaxedTotalPx, 711, 'partial taxed receipt computed total must be 711px (G35e label floor)');
  assert.ok(partialTaxedTotalPx > 700, 'the partial taxed total is 11px OVER the 700px gate — recorded here, to be confirmed by the phone screenshot');
});

test('Plan 552: the Month row renders on the taxed card as a container row; the grid is gone (the Still-owed row is hidden when fully paid)', () => {
  // Month-name fix: the taxed fixture already carries month '2026-11',
  // so the card now renders a Month / November row between Date &
  // Method and Area. QC Success Card Polish (2026-11-13): the taxed
  // fixture is fully paid, so it hides the Still-owed row instead of
  // reading "Fully paid". QC success modal redesign (2026-12-03):
  // the 999px pill rows are gone — the six detail rows are compact
  // container rows now, and the grid itself is gone (its leftovers
  // are container rows too), so the half-width count is 0 because
  // there are no .qc-receipt-item divs at all. The 681 baseline
  // predates the phone row; the polish17 fit test owns the live
  // total, and re-baselining this test's arithmetic is a separate
  // small item, not folded in here.
  const html = renderQuickCollectReceiptCardHtml(taxedReceipt());
  const at = html.indexOf('>Month<');
  assert.ok(at >= 0, 'taxed card must carry the Month row');
  assert.ok(html.includes('>November<'), 'Month row must read November');
  // The Month row is a container row now, not a half-width grid item
  // and not a pill row any more.
  const rowStart = html.lastIndexOf('<div', at);
  const rowTag = html.slice(rowStart, html.indexOf('>', rowStart) + 1);
  assert.ok(!rowTag.includes('qc-amount-pill'), 'Month row must not be a pill row any more (container row now)');
  assert.ok(rowTag.includes('qc-receipt-detail-row'), 'Month row must carry the compact detail-row class');
  assert.ok(html.indexOf('Date &amp; Method') < at, 'Month row must sit after Date & Method');
  assert.ok(at < html.indexOf('Area / Location'), 'Month row must sit before Area / Location');
  // (The phone row carries a data-qc-receipt-phone attribute, so the
  // half-width count matches the class prefix and subtracts full-width
  // rows instead of matching the bare `>` form.)
  const halfWidth = (h) => {
    const all = (h.match(/<div class="qc-receipt-item/g) || []).length;
    const full = (h.match(/<div class="qc-receipt-item full-width/g) || []).length;
    return all - full;
  };
  const noMonth = taxedReceipt();
  delete noMonth.month;
  assert.equal(halfWidth(html), 0, 'zero half-width items — the grid is gone (Still-owed row hidden when fully paid)');
  assert.equal(Math.ceil(halfWidth(html) / 2), 0, '0 half-width rows with the Month row');
  assert.equal(Math.ceil(halfWidth(renderQuickCollectReceiptCardHtml(noMonth)) / 2), 0, '0 half-width rows without the Month row — 5 container rows, no grid rows');
});
