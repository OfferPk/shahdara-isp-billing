// SISP-140: Disconnected Customer Final Account & Hardware Clearance
// Slip — the Clearance NOC (بے باق سرٹیفکیٹ). Pure builders only: the
// assessment, the slip snapshot and the print HTML. Nothing here writes
// the ledger; app.js renders the profile section and prints through the
// shared receipt print area, exactly like the SISP-50 clearance receipt.
//
// WHAT THIS IS: when a customer is disconnected (archived — the app's
// disconnect action, SISP-19 mapping) the operator can hand them a
// printed certificate stating the final account is fully cleared: no
// balance pending and every ISP-owned hardware item returned.
//
// HOW IT DIFFERS FROM SISP-50: the SISP-50 clearance receipt is the
// record of a security-deposit SETTLEMENT (it reads the settlement
// stamped on the customer and can never print without one). This NOC is
// a different document: it certifies the ACCOUNT, needs no deposit and
// no settlement, and its eligibility is derived live from the canonical
// allocation engine at render/click time. The two coexist — a settled
// deposit is disclosed on the NOC as a final-account line, never
// re-settled or re-counted by it. Like the SISP-50 statement, this
// certificate is a final-account document, not a payment receipt, so
// the SISP-83 receipt verifier deliberately does not stamp it.
//
// ELIGIBILITY (all three, engine truth only):
//  1. archived === true (not archived -> the action is not offered).
//  2. Zero balance due across every bill, computed by
//     calculatePaymentAllocations exactly as app.js computes profile
//     arrears (per-bill balanceDueCents), PLUS zero pending billed
//     ticket charges (SISP-43 — repair charges live on tickets, not
//     bills, and are a real recorded due in this app, so an honest
//     "no dues" certificate must gate on them too, named separately).
//     Kist remainders gate exactly as far as they are billed into
//     bills (their engine balance); unbilled future installments are
//     not dues and never gate. PLUS zero outstanding manual baqaya
//     (OWNER-LOAN — the owner's hand-written dues on the customer
//     record, a real due the bill engine never sees): the remaining
//     amount derives canonically in core.js
//     (manualBaqayaOutstandingCents — entry amounts minus the
//     settlement stamps of the customer's non-voided receipts, the
//     same figure totalOutstandingFigures adds to bill dues on every
//     other surface), and it gates as its own named blocker.
//  3. Every ISP-owned custody item (SISP-19) has a recorded recovery
//     date. Customer-owned items never block — they are not ISP
//     property and never appear on the certificate.
// LEFTOVER ADVANCE CREDIT never blocks: a cleared account can still
// hold unapplied credit (money the ISP owes the customer). It is
// disclosed on the slip as refundable/adjustable — never silently
// zeroed, never netted against the eligibility figure (targeted
// advances are reserved money under the engine's own rules).
import { calculatePaymentAllocations, formatPKR, manualBaqayaOutstandingCents } from './core.js';
import { advanceBalanceCents } from './advance-payment.js';
import { billedTicketChargesPending } from './complaint-tickets.js';
import {
  custodyItems,
  depositSettlementOf,
  isDisconnected,
  normalizeCustodyFields,
  pendingRecoveryItems
} from './hardware-custody.js';
import { bilingualCustomerName } from './urdu-names.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { t } from './nav-language.js';
import { documentFooterHtml } from './document-branding.js';

// Urdu/Arabic-Indic digits fold to ASCII; placeholder/blank text is
// not zero and booleans/arrays are not money (moneyNumber -> null).
const foldDigits = (value) => String(value).replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/g, (ch) => {
  const code = ch.charCodeAt(0);
  if (code >= 0xFF10) return String(code - 0xFF10);
  return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
});
const cleanText = (value) => foldDigits(typeof value === 'string' ? value.trim() : '')
  .replace(/[\u0640\uFE0E\uFE0F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
const PLACEHOLDER_KEYS = new Set(['', 'na', 'null', 'none', 'undefined', 'unknown', 'notset', 'unassigned']);
const isPlaceholder = (value) => { const cleaned = cleanText(value); const key = cleaned.toLowerCase().replace(/[^a-z0-9]/g, ''); return PLACEHOLDER_KEYS.has(key) && !/[\u0600-\u06FF]/.test(cleaned); };
const isGonePayment = (payment) => {
  try {
    if (isVoidedPayment(payment)) return true;
    const mark = (v) => v === true || v === 1 || (typeof v === 'string'
      && ['true', 'yes', 'y', 'haan', 'voided', 'void', 'cancelled', 'canceled', 'deleted', 'removed']
        .includes(v.trim().toLowerCase().replace(/[^a-z]/g, '')));
    return mark(payment.voided) || mark(payment.status) || mark(payment.state)
      || Boolean(cleanField(payment.deletedAt) || cleanField(payment.voidedAt));
  } catch { return false; }
};
const PLACEHOLDERS = new Set(['', '-', '—', '–', 'n/a', 'na', 'null', 'none', 'undefined', '?']);
const cleanField = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const cleaned = typeof value === 'string' ? cleanText(value) : '';
  return isPlaceholder(cleaned) ? '' : cleaned;
};
const moneyNumber = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let cleaned = foldDigits(value).trim().replace(/,/g, '');
  if (isPlaceholder(cleaned)) return null;
  cleaned = cleaned.replace(/^(?:pkr|rs\.?|rupees?)\s*/i, '').replace(/\s*(?:pkr|rs\.?|rupees?)$/i, '')
    .replace(/\/-$/, '').replace(/(\d)\s+(?=\d)/g, '$1').trim();
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};
const nocCents = (value) => {
  const amount = moneyNumber(value);
  return amount === null ? 0 : Math.round(amount * 100);
};
const nocRupees = (centsValue) => Math.round(centsValue) / 100;

function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  value = foldDigits(value.trim()).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const normDateString = (value) => {
  const raw = typeof value === 'string'
    ? foldDigits(value.trim()).replace(/^(\d{4})[.\/](\d{2})[.\/](\d{2})/, '$1-$2-$3') : '';
  const date = raw.slice(0, 10);
  if (raw.length > 10 && !/^[T ]/.test(raw.slice(10))) return null;
  return isValidDateString(date) ? date : null;
};

// Today in Pakistan time as YYYY-MM-DD (en-CA formats ISO-style).
function pakistanToday() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

// The money figures behind the assessment, all from the canonical
// engine for this customer alone (the engine is per-customer: bills and
// payments live on the record, so a scoped run equals the full-state
// figures app.js reads). Voided payments never count as received
// (SISP-34). Ticket charges are read from the caller's ticket list via
// the SISP-43 helper — this module never loads storage itself.
const manualBaqayaSafe = (source) => {
  try {
    return Math.max(0, manualBaqayaOutstandingCents(source) || 0);
  } catch {
    return 0;
  }
};

export function clearanceNocFigures(customer = {}, tickets = []) {
  const source = customer && typeof customer === 'object' ? customer : {};
  let allocations;
  try {
    allocations = calculatePaymentAllocations({ customers: [source] });
  } catch {
    allocations = { forMonth: () => null };
  }
  let outstandingCents = 0;
  let totalBilledCents = 0;
  let totalReceivedCents = 0;
  let billCount = 0;
  let lastBillMonth = null;
  // The engine summary is per month: a duplicated bill row for the
  // same month must not double-count that month's outstanding.
  const countedMonths = new Set();
  for (const bill of Array.isArray(source.bills) ? source.bills : []) {
    if (!bill || typeof bill !== 'object' || Array.isArray(bill)) continue;
    try {
      const month = typeof bill.month === 'string'
        ? foldDigits(bill.month.trim()).replace(/^(\d{4})[.\/](\d{2})$/, '$1-$2') : '';
      const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : '';
      if (month && !countedMonths.has(month)) {
        countedMonths.add(month);
        const summary = allocations.forMonth(source.id, month);
        if (summary && typeof summary.balanceDueCents === 'number' && summary.balanceDueCents > 0) {
          outstandingCents += summary.balanceDueCents;
        }
      }
      const due = moneyNumber(bill.dueAmount);
      if (due !== null && due >= 0) {
        billCount += 1;
        totalBilledCents += Math.round(due * 100);
        if (validMonth && (lastBillMonth === null || validMonth > lastBillMonth)) {
          lastBillMonth = validMonth;
        }
      }
      for (const payment of Array.isArray(bill.payments) ? bill.payments : []) {
        try {
          const amount = payment && typeof payment === 'object' ? moneyNumber(payment.amount) : null;
          if (amount !== null && amount > 0 && !isGonePayment(payment)) {
            totalReceivedCents += Math.round(amount * 100);
          }
        } catch { /* a damaged payment row never sinks the figures */ }
      }
    } catch { /* a damaged bill row (throwing getter) is skipped, never fatal */ }
  }
  let creditCents = 0;
  try {
    creditCents = Math.max(0, advanceBalanceCents({ customers: [source] }, source.id, allocations) || 0);
  } catch { creditCents = 0; }
  let ticketChargesCents = 0;
  try {
    ticketChargesCents = Math.max(0, nocCents(billedTicketChargesPending(Array.isArray(tickets) ? tickets : [], source.id)));
  } catch { ticketChargesCents = 0; }
  return {
    outstanding: nocRupees(outstandingCents),
    creditBalance: nocRupees(creditCents),
    manualBaqayaOutstanding: nocRupees(manualBaqayaSafe(source)),
    ticketChargesPending: nocRupees(ticketChargesCents),
    totalBilled: nocRupees(totalBilledCents),
    totalReceived: nocRupees(totalReceivedCents),
    billCount,
    lastBillMonth
  };
}

// The eligibility verdict. `visible` is the profile-section rule (only
// disconnected customers are offered the action at all). Blockers are
// structured and language-free — the presentation layer words them.
export function assessClearanceNoc(customer = {}, { tickets = [] } = {}) {
  const source = customer && typeof customer === 'object' ? customer : {};
  const figures = clearanceNocFigures(source, tickets);
  const visible = isDisconnected(source);
  const pendingItems = pendingRecoveryItems(source).map((item) => ({ key: item.key, label: item.label }));
  const returnedItems = custodyItems(source)
    .filter((item) => item.ownership === 'isp-owned' && item.recoveredAt !== null)
    .map((item) => ({ key: item.key, label: item.label, recoveredAt: item.recoveredAt }));
  const ispOwnedItems = custodyItems(source).filter((item) => item.ownership === 'isp-owned');
  const blockers = [];
  if (figures.outstanding > 0) blockers.push({ kind: 'balance', amount: figures.outstanding });
  if (figures.manualBaqayaOutstanding > 0) blockers.push({ kind: 'baqaya', amount: figures.manualBaqayaOutstanding });
  if (figures.ticketChargesPending > 0) blockers.push({ kind: 'ticket-charges', amount: figures.ticketChargesPending });
  if (pendingItems.length > 0) blockers.push({ kind: 'hardware', items: pendingItems });
  const depositSettlement = depositSettlementOf(source);
  const custody = normalizeCustodyFields(source);
  return {
    visible,
    eligible: visible && blockers.length === 0,
    blockers,
    figures,
    pendingItems,
    returnedItems,
    noIspHardware: ispOwnedItems.length === 0,
    depositHeld: depositSettlement === null && (custody.securityDeposit ?? 0) > 0 ? custody.securityDeposit : 0,
    depositSettlement: depositSettlement
      ? { settledAt: depositSettlement.settledAt, refundAmount: depositSettlement.refundAmount }
      : null
  };
}

// Profile-section wording for the assessment (current app language via
// t()). Amounts render through core's formatPKR, the same formatter the
// other profile sections use.
export function clearanceNocPresentation(customer = {}, { tickets = [] } = {}) {
  const assessment = assessClearanceNoc(customer, { tickets });
  if (!assessment.visible) return { visible: false, eligible: false, blockerLabels: [] };
  const blockerLabels = assessment.blockers.map((blocker) => {
    if (blocker.kind === 'balance') return t('noc_block_balance', null, { amount: formatPKR(blocker.amount) });
    if (blocker.kind === 'baqaya') return t('noc_block_baqaya', null, { amount: formatPKR(blocker.amount) });
    if (blocker.kind === 'ticket-charges') return t('noc_block_tickets', null, { amount: formatPKR(blocker.amount) });
    return t('noc_block_hardware', null, { items: blocker.items.map((item) => item.label).join(', ') });
  });
  return {
    visible: true,
    eligible: assessment.eligible,
    headingLabel: t('noc_heading'),
    ariaLabel: t('noc_aria'),
    readyLabel: assessment.eligible ? t('noc_ready') : '',
    blockerLabels,
    creditLabel: assessment.figures.creditBalance > 0
      ? t('noc_credit_note', null, { amount: formatPKR(assessment.figures.creditBalance) })
      : '',
    printLabel: t('noc_print_btn')
  };
}

// The certificate snapshot. Null unless the customer is eligible RIGHT
// NOW — app.js rebuilds it at click time, so a stale profile render can
// never print a clearance the ledger no longer supports. Read-only: it
// reads the record and the engine, and stamps nothing.
export function buildClearanceNocSlip(customer = {}, { tickets = [], issueDate = '' } = {}) {
  const source = customer && typeof customer === 'object' ? customer : {};
  const assessment = assessClearanceNoc(source, { tickets });
  if (!assessment.eligible) return null;
  const numberText = cleanField(source.customerNumber);
  const customerNumber = /^\d+$/.test(numberText) && Number(numberText) > 0 ? String(Number(numberText)) : '';
  return {
    customerName: bilingualCustomerName(source),
    customerNumber,
    mohalla: cleanField(source.mohalla),
    connectionDate: normDateString(source.connectionDate),
    disconnectedDate: normDateString(source.archivedAt),
    issueDate: normDateString(issueDate) || pakistanToday(),
    billCount: assessment.figures.billCount,
    lastBillMonth: assessment.figures.lastBillMonth,
    totalBilled: assessment.figures.totalBilled,
    totalReceived: assessment.figures.totalReceived,
    balanceDue: 0,
    creditBalance: assessment.figures.creditBalance,
    depositHeld: assessment.depositHeld,
    depositSettlement: assessment.depositSettlement,
    returnedItems: assessment.returnedItems,
    noIspHardware: assessment.noIspHardware,
    status: 'CLEARED'
  };
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// A certificate field label in both languages, from the dictionary —
// the printed document is bilingual by design (the SISP-50 receipt
// pattern), so every label renders en + ur regardless of UI language.
const biLabel = (key, params = {}) => `${t(key, 'en', params)} / ${t(key, 'ur', params)}`;

// Printable clearance certificate. Single A4-style layout reusing the
// standard receipt classes (the SISP-50 pattern), so the existing print
// CSS applies. Paper styling is deliberate, not an app UI surface.
export function generateClearanceNocSlipHtml(slip, {
  businessName = 'Shahdara ISP',
  businessPhone = '0300-1234567',
  receiptFooter = null
} = {}) {
  if (!slip || typeof slip !== 'object' || Array.isArray(slip)) return '';
  const formatAmount = (val) => {
    const num = moneyNumber(val);
    return `PKR ${(num === null || num < 0 ? 0 : num).toLocaleString()}`;
  };
  const returnedItems = (Array.isArray(slip.returnedItems) ? slip.returnedItems : [])
    .filter((item) => item && typeof item === 'object');
  const notRecorded = biLabel('noc_not_recorded');
  const hardwareRows = slip.noIspHardware
    ? `<div class="receipt-field"><dt>${escapeHtml(biLabel('noc_hardware_heading'))}:</dt><dd>${escapeHtml(biLabel('noc_no_hardware'))}</dd></div>`
    : returnedItems.map((item) => `<div class="receipt-field"><dt>${escapeHtml(item.label)}:</dt><dd>✅ ${escapeHtml(biLabel('noc_returned_on', { date: item.recoveredAt }))}</dd></div>`).join('');
  // Plan Q: the SISP-96 studio footer now also prints on the NOC slip
  // ('' when nothing is configured, so unconfigured slips are
  // byte-identical). The slip keeps its own "* business *" line.
  // documentFooterHtml already carries its own leading newline before
  // the studio block, so it is spliced in bare — no extra prefix here.
  const nocFooter = documentFooterHtml(receiptFooter);
  return `<article class="receipt-sheet a4-receipt" data-receipt-format="clearance-noc">
  <header class="receipt-head">
    <div>
      <span class="receipt-brand">${escapeHtml(businessName)}</span>
      <h1>${escapeHtml(biLabel('noc_title'))}</h1>
      <p>Phone: ${escapeHtml(businessPhone)}</p>
    </div>
    <span class="receipt-mark receipt-status-paid">${escapeHtml(biLabel('noc_status_cleared'))}</span>
  </header>
  <dl class="receipt-fields">
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_customer'))}:</dt><dd>${escapeHtml(slip.customerName)}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_connection_no'))}:</dt><dd>#${escapeHtml(slip.customerNumber)}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_mohalla'))}:</dt><dd>${escapeHtml(cleanField(slip.mohalla) || notRecorded)}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_connected_on'))}:</dt><dd>${escapeHtml(normDateString(slip.connectionDate) || notRecorded)}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_disconnected_on'))}:</dt><dd>${escapeHtml(normDateString(slip.disconnectedDate) || notRecorded)}</dd></div>
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt><strong>${escapeHtml(biLabel('noc_account_heading'))}</strong></dt><dd></dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_bills_issued'))}:</dt><dd>${escapeHtml(cleanField(slip.billCount) || '0')}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_last_bill'))}:</dt><dd>${escapeHtml(cleanField(slip.lastBillMonth) || notRecorded)}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_total_billed'))}:</dt><dd>${formatAmount(slip.totalBilled)}</dd></div>
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_total_paid'))}:</dt><dd>${formatAmount(slip.totalReceived)}</dd></div>
    <div class="receipt-field receipt-paid-field"><dt><strong>${escapeHtml(biLabel('noc_balance_due'))}:</strong></dt><dd><strong>${formatAmount(slip.balanceDue)}</strong></dd></div>
    ${moneyNumber(slip.creditBalance) > 0 ? `<div class="receipt-field"><dt>${escapeHtml(biLabel('noc_credit_held'))}:</dt><dd>${formatAmount(slip.creditBalance)}</dd></div>` : ''}
    ${moneyNumber(slip.depositHeld) > 0 ? `<div class="receipt-field"><dt>${escapeHtml(biLabel('noc_deposit_held'))}:</dt><dd>${formatAmount(slip.depositHeld)}</dd></div>` : ''}
    ${slip.depositSettlement ? `<div class="receipt-field"><dt>${escapeHtml(biLabel('noc_deposit_settled'))}:</dt><dd>${escapeHtml(slip.depositSettlement.settledAt)} · ${formatAmount(slip.depositSettlement.refundAmount)}</dd></div>` : ''}
    <div class="receipt-divider">--------------------------------</div>
    <div class="receipt-field"><dt><strong>${escapeHtml(biLabel('noc_hardware_heading'))}</strong></dt><dd></dd></div>
    ${hardwareRows}
    <div class="receipt-field"><dt>${escapeHtml(biLabel('noc_issue_date'))}:</dt><dd>${escapeHtml(normDateString(slip.issueDate) || notRecorded)}</dd></div>
  </dl>
  <div class="receipt-divider">================================</div>
  <p>${escapeHtml(t('noc_declaration', 'en'))}</p>
  <div class="receipt-urdu-notice" dir="rtl" lang="ur">${escapeHtml(t('noc_declaration', 'ur'))}</div>
  <footer class="receipt-terms">
    <div class="receipt-signatures">
      <div class="receipt-sig-box"><span>${escapeHtml(biLabel('noc_sign_business', { business: businessName }))}</span></div>
      <div class="receipt-sig-box"><span>${escapeHtml(biLabel('noc_sign_customer'))}</span></div>
    </div>
    <p class="receipt-footer-text">* ${escapeHtml(businessName)} *</p>${nocFooter}
  </footer>
</article>`;
}
