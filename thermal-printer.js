/**
 * thermal-printer.js — #226 Bluetooth thermal receipt printing.
 *
 * Two layers:
 *  1. A pure ESC/POS byte builder for the standard payment receipt on a
 *     58mm roll (32 chars/line at Font A). No DOM, no Bluetooth — fully
 *     unit-testable. Text is encoded as UTF-8; amounts, dates and ids are
 *     Latin/digits by design. Urdu script cannot be rendered by cheap
 *     ESC/POS printers without rasterisation, so the printed footer uses
 *     the short Latin note and the full Urdu note stays on the
 *     screen/PDF receipt.
 *  2. A small Web Bluetooth wrapper (GATT write characteristic) with the
 *     device remembered in storage. Everything is feature-detected:
 *     when navigator.bluetooth is missing the UI hides every Bluetooth
 *     affordance and the @media print fallback remains the way to print.
 */

import { buildReceiptFooterLines } from './receipt-footer-studio.js';
import { formatReceiptMoneyFigure, netArrearsBalanceRupees } from './receipt-money.js';
// Plan 575: the VER stamp the slip prints — the derivation the HTML
// receipt uses (receipt.js:724), so the slip's code equals the profile
// reprint's code for the same payment.
import { receiptCodeForReceipt, verificationStampText } from './receipt-verifier.js';
import { formatReceiptDisplayNumber } from './receipt-sequence.js';

export const THERMAL_WIDTH_CHARS = 32;
export const PRINTER_STORAGE_KEY = 'shahdara_bt_printer';

// Common BLE UART / printer services seen on cheap 58mm printers
// (POS-5805/5810 class, Goojprt, MTP-II clones, HM-10 based bridges).
export const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb', // generic printer service
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent UART
  '0000ff00-0000-1000-8000-00805f9b34fb', // common clone UART service
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 serial
  '0000ae30-0000-1000-8000-00805f9b34fb'  // some thermal printers
];

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function textBytes(str) {
  return new TextEncoder().encode(str);
}

// QC JS batch: a receipt field is untrusted text on a printer that
// obeys ESC/GS control bytes. Strip control/bidi characters from every
// printed field so a name can never inject printer commands, and read
// figures strictly (boolean/hex/Infinity are not money). Normal slips
// are byte-identical: clean fields pass through unchanged.
function cleanPrintText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function strictFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim()
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text)) return null;
  const num = Number(text.replace(/,/g, ''));
  return Number.isFinite(num) ? num : null;
}

function wrapText(text, width) {
  const words = cleanPrintText(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (word.length > width) {
      if (line) { lines.push(line); line = ''; }
      for (let i = 0; i < word.length; i += width) lines.push(word.slice(i, i + width));
      continue;
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function center(text, width) {
  const t = cleanPrintText(text).slice(0, width);
  const pad = Math.max(0, Math.floor((width - t.length) / 2));
  return ' '.repeat(pad) + t;
}

function rowLine(label, value, width) {
  const l = cleanPrintText(label);
  const v = cleanPrintText(value);
  if (l.length + 1 + v.length <= width) return l + ' '.repeat(width - l.length - v.length) + v;
  if (v.length < width) {
    const keep = Math.max(0, width - v.length - 1);
    return l.slice(0, keep) + ' ' + v;
  }
  // A value longer than the roll wraps under its label instead of
  // overflowing the line (the builder's width contract).
  const wrapped = wrapText(v, width);
  return [l.slice(0, width), ...wrapped].join('\n');
}

/**
 * Builds the plain-text layout AND the ESC/POS byte stream for a receipt.
 * @param {Object} fields - all optional display strings:
 *   businessName, businessPhone, receiptNumber, customerName,
 *   customerNumber, monthLabel, packageLabel, dateTimeLabel, amount,
 *   method, reference, discount, balanceDue, statusLabel, footerNote,
 *   footerLines (SISP-96 owner footer lines, optional)
 *   Plan 575: area, salesTax, verificationCode, lateFee,
 *   depositOffset, creditTransfer, prepayCoverage, prepayDiscount,
 *   looseChange — '' when the figure is absent, so the ordinary slip
 *   gains ONLY the Area + VER rows.
 * @param {Object} [options]
 * @param {number} [options.widthChars=32]
 * @returns {{ bytes: Uint8Array, text: string, lines: string[] }}
 */
export function buildEscPosReceipt(fields = {}, { widthChars = THERMAL_WIDTH_CHARS } = {}) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) fields = {};
  const width = Number.isFinite(widthChars)
    ? Math.min(64, Math.max(16, Math.floor(widthChars) || THERMAL_WIDTH_CHARS))
    : THERMAL_WIDTH_CHARS;
  const lines = [];
  const push = (s) => { for (const part of String(s).split('\n')) lines.push(part); };
  const divider = '-'.repeat(width);

  if (fields.businessName) for (const l of wrapText(fields.businessName, width)) push(center(l, width));
  if (fields.businessPhone) push(center(fields.businessPhone, width));
  push(divider);
  // Sharafat 51: a voided slip gets a prominent VOID stamp at the top
  // of the receipt body (HTML/PNG parity — Plan K stamps the header
  // and the PNG seals VOID). It keys on fields.statusLabel because the
  // receipt model carries no `voided` field, only status 'VOID'; the
  // adapter already passes statusLabel, and the QC hand-built path
  // passes split.status, so both production paths stamp with no adapter
  // or QC change. ASCII two lines, not the doc-literal one-liner: the
  // literal is 38 chars on a 32-char roll with a non-PC437 em dash.
  // Placed after the first divider, never at line 0: the byte stream
  // prints the business name separately and takes the body as
  // lines.slice(headerLines).
  if (cleanPrintText(fields.statusLabel).toUpperCase() === 'VOID') {
    push(center('*** VOID ***', width));
    push(center('THIS PAYMENT WAS VOIDED', width));
    push(divider);
  }
  push(center('PAYMENT RECEIPT', width));
  if (fields.receiptNumber) push(rowLine('Receipt', fields.receiptNumber, width));
  if (fields.dateTimeLabel) push(rowLine('Date', fields.dateTimeLabel, width));
  push(divider);
  if (fields.customerName) for (const l of wrapText(`Customer: ${fields.customerName}`, width)) push(l);
  if (fields.customerNumber) push(rowLine('Customer #', fields.customerNumber, width));
  if (fields.monthLabel) push(rowLine('Month', fields.monthLabel, width));
  if (fields.packageLabel) for (const l of wrapText(`Package: ${fields.packageLabel}`, width)) push(l);
  // Plan 575 (D1(a) + D3(a)): the area rides the header block, right
  // after Package — the HTML receipt's order (receipt.js:790). One
  // rowLine row; it wraps only when a measured area value exceeds
  // 27 chars (no real mohalla name does — the longest is 11).
  if (fields.area) {
    if (cleanPrintText(fields.area).length > 27) for (const l of wrapText(`Area: ${cleanPrintText(fields.area)}`, width)) push(l);
    else push(rowLine('Area', fields.area, width));
  }
  push(divider);
  if (fields.method) push(rowLine('Method', fields.method, width));
  if (fields.reference) push(rowLine('Ref', fields.reference, width));
  // SISP-43: billed ticket charges settled by this receipt, one row per
  // ticket ({ label, value } pairs, pre-formatted by the caller).
  if (Array.isArray(fields.ticketCharges)) {
    for (const line of fields.ticketCharges) {
      if (line && line.label) push(rowLine(line.label, line.value ?? '', width));
    }
  }
  // SISP-106: speed-boost add-on fees settled by this receipt, one row
  // per boost, same { label, value } shape, printed beside the tickets.
  if (Array.isArray(fields.addonCharges)) {
    for (const line of fields.addonCharges) {
      if (line && line.label) push(rowLine(line.label, line.value ?? '', width));
    }
  }
  // Plan 575 (D1(a)): the tax + charged late fee + prepay rows print
  // before AMOUNT PAID, in the HTML receipt's order (receipt.js:790–
  // 798) — tax first, then the late fee, then prepay coverage and its
  // discount. Labels are Latin-only (T8); the prepay discount is
  // UNSIGNED (the adapter's discount convention, D4(a)).
  if (fields.salesTax) push(rowLine('Sales tax (19.5%)', fields.salesTax, width));
  if (fields.lateFee) push(rowLine('Late fee', fields.lateFee, width));
  if (fields.prepayCoverage) push(rowLine('Prepay coverage', fields.prepayCoverage, width));
  if (fields.prepayDiscount) push(rowLine('Prepay discount', fields.prepayDiscount, width));
  if (fields.discount) push(rowLine('Discount', fields.discount, width));
  if (fields.concession) push(rowLine('Outage concession', fields.concession, width));
  if (fields.lateFeeWaived) push(rowLine('Late fee waived', fields.lateFeeWaived, width));
  if (fields.referralCredit) push(rowLine('Referral credit', fields.referralCredit, width));
  // Plan 575 (D1(a)): the deposit offset + credit transfer print
  // after Referral credit, in the HTML receipt's order
  // (receipt.js:800–801) — before the advance rows.
  if (fields.depositOffset) push(rowLine('Deposit offset', fields.depositOffset, width));
  if (fields.creditTransfer) push(rowLine('Credit transfer', fields.creditTransfer, width));
  // SISP-194: advance credit applied + the balance still held after
  // this receipt (short labels — the 32-char slip cannot fit the full
  // receipt wording, the SISP-43 ticket-charge precedent).
  if (fields.advanceApplied) push(rowLine('Advance applied', fields.advanceApplied, width));
  if (fields.advanceRemaining) push(rowLine('Advance balance', fields.advanceRemaining, width));
  if (fields.feederHostCredit) push(rowLine('Feeder host credit', fields.feederHostCredit, width));
  if (fields.arrearsPackage || fields.arrearsPrevious || fields.arrearsTotal) {
    push(rowLine('Monthly pkg', fields.arrearsPackage, width));
    if (fields.arrearsKist) push(rowLine('Kist', fields.arrearsKist, width));
    push(rowLine('Prev arrears', fields.arrearsPrevious, width));
    push(rowLine('Total due', fields.arrearsTotal, width));
    push(rowLine('Paid applied', fields.arrearsPaid, width));
    push(rowLine('Balance left', fields.arrearsBalance, width));
  }
  if (fields.amount) push(rowLine('AMOUNT PAID', fields.amount, width));
  // Plan 575 (D1(a)): the loose-change credit prints right after the
  // PAID row, like the HTML receipt (receipt.js:812).
  if (fields.looseChange) push(rowLine('Change kept', fields.looseChange, width));
  if (fields.balanceDue) push(rowLine('Balance due', fields.balanceDue, width));
  if (fields.statusLabel) push(rowLine('Status', fields.statusLabel, width));
  // SISP-128: "Last 3 Payments" mini-history — receipt body content above
  // the footer. Latin-only heading: cheap ESC/POS printers cannot render
  // Urdu script (see module header). Absent/empty fields = the slip is
  // byte-identical to before.
  if (fields.historyHeading && Array.isArray(fields.historyLines) && fields.historyLines.length) {
    push(divider);
    push(center(String(fields.historyHeading).toUpperCase(), width));
    for (const historyLine of fields.historyLines) {
      for (const l of wrapText(historyLine, width)) push(l);
    }
  }
  // SISP-126: the remainder waada line ("Baqi Rs. X • Waada: DATE"),
  // pre-formatted by the caller; wrapped like the other free-text lines.
  if (fields.remainderWaadaLine) for (const l of wrapText(fields.remainderWaadaLine, width)) push(l);
  // Plan 575 (D1(a) + D7): the VER stamp prints LAST, after Status /
  // history / waada, like the HTML receipt (receipt.js:816).
  if (fields.verificationCode) push(rowLine('Verify', fields.verificationCode, width));
  push(divider);
  const footer = fields.footerNote || 'Thank you! Please keep this receipt.';
  for (const l of wrapText(footer, width)) push(center(l, width));
  // SISP-96: owner-configured footer lines (ONE builder in
  // receipt-footer-studio.js) under the standard note. Absent or empty
  // on unconfigured setups, so the slip stays byte-identical to before.
  if (Array.isArray(fields.footerLines)) {
    for (const footerLine of fields.footerLines) {
      for (const l of wrapText(footerLine, width)) push(center(l, width));
    }
  }
  push('');
  push('');

  // Byte stream: init, centered bold double-size business name, then the
  // plain layout, feed + partial cut. Alignment/bold are applied around
  // the header lines only; the body is one left-aligned block so printers
  // with tiny buffers still render identical line breaks to `text`.
  const chunks = [];
  const raw = (...bytes) => chunks.push(new Uint8Array(bytes));
  const txt = (s) => chunks.push(textBytes(s));
  raw(ESC, 0x40); // initialise
  raw(ESC, 0x74, 0x00); // code page PC437 (Latin/digits safe)
  raw(ESC, 0x61, 0x01); // center
  raw(ESC, 0x45, 0x01); // bold on
  raw(GS, 0x21, 0x11); // double width+height
  txt((cleanPrintText(fields.businessName) || 'RECEIPT') + '\n');
  raw(GS, 0x21, 0x00); // normal size
  raw(ESC, 0x45, 0x00); // bold off
  raw(ESC, 0x61, 0x00); // left align
  // Body: every layout line after the business-name header lines.
  const headerLines = cleanPrintText(fields.businessName) ? wrapText(fields.businessName, width).length : 0;
  const body = lines.slice(headerLines).join('\n');
  txt(body + '\n');
  raw(ESC, 0x64, 0x03); // feed 3 lines
  raw(GS, 0x56, 0x42, 0x00); // partial cut

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.length; }
  return { bytes, text: lines.join('\n'), lines };
}

/** Adapts a receipt.js buildPaymentReceipt() result to builder fields. */
export function escPosFieldsFromPaymentReceipt(receipt, { businessName = 'Shahdara ISP', businessPhone = '', receiptFooter = null } = {}) {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return {};
  // Plan 555: the shared receipt figure (receipt-money.js) — en-PK
  // min-0/max-2, so 292.5 prints as PKR 292.50 everywhere. The
  // ''-for-null contract stays: a missing figure omits the row on the
  // thermal slip (guarded call sites + .filter(Boolean) history rows),
  // it never prints a dash or an invented PKR 0.
  const money = (v) => {
    const figure = strictFigure(v);
    return figure === null ? '' : `PKR ${formatReceiptMoneyFigure(figure)}`;
  };
  const positiveMoney = (v) => {
    const figure = strictFigure(v);
    return figure !== null && figure > 0 ? money(figure) : '';
  };
  const balanceCents = strictFigure(receipt.balanceDueCents);
  const balance = balanceCents === null ? '' : money(balanceCents / 100);
  return {
    businessName,
    businessPhone,
    // The display number: the global sequence as #NNNN when the
    // receipt carries one, else the stored number — the same number
    // the badge and the HTML slip show. The VER below still derives
    // from the receipt's own (REC-) fields, never from this.
    receiptNumber: formatReceiptDisplayNumber(receipt) || '',
    customerName: cleanPrintText(receipt.customerName),
    customerNumber: cleanPrintText(receipt.customerId),
    monthLabel: /^\d{4}-(?:0[1-9]|1[0-2])(?:-\d{2})?/.test(cleanPrintText(receipt.packageDate))
      ? cleanPrintText(receipt.packageDate).slice(0, 7) : '',
    packageLabel: cleanPrintText(receipt.package),
    dateTimeLabel: cleanPrintText(receipt.paymentDate),
    amount: money(receipt.paidAmount),
    method: cleanPrintText(receipt.paymentMethod),
    reference: cleanPrintText(receipt.transactionId),
    discount: positiveMoney(receipt.discount),
    // SISP-30: concession line + net arrears balance (the SISP-2 breakdown
    // stays gross, so subtract here for display; balanceDue above already
    // comes from the net balanceDueCents computed by buildPaymentReceipt).
    concession: positiveMoney(receipt.concessionAmount),
    // SISP-101: the late fee this payment waived at collect time,
    // printed next to the concession (the balance above already nets
    // it — the bill's lateFee was zeroed by the waiver).
    lateFeeWaived: positiveMoney(receipt.waivedAmount),
    // SISP-40: hamsaya referral credit line, printed next to the concession.
    referralCredit: positiveMoney(receipt.referralCreditAmount),
    // SISP-194: advance-credit pair from the receipt model (present
    // only when the receipt involves advance money; 'PKR 0' is a real
    // figure here, so presence rides the model field, not the amount).
    advanceApplied: receipt.advanceCredit ? money(receipt.advanceCredit.applied) : '',
    advanceRemaining: receipt.advanceCredit ? money(receipt.advanceCredit.remaining) : '',
    // SISP-97: feeder-host bijli credit line, printed next to the referral credit.
    feederHostCredit: positiveMoney(receipt.feederHostCreditAmount),
    // SISP-43: billed ticket charges settled by this payment (short
    // label — the 32-char slip cannot fit the full receipt wording).
    // Owner feature (2026-10-29): manual baqaya settled by this payment
    // rides the same row list with its own short label.
    ticketCharges: [
      ...(Array.isArray(receipt.ticketCharges) ? receipt.ticketCharges : [])
        .map(line => ({ label: `Murammat (${line.ticketId})`, value: money(line.amount) })),
      ...(Array.isArray(receipt.manualBaqayaSettlements) ? receipt.manualBaqayaSettlements : [])
        .map(line => ({ label: `Baqaya (${line.entryId})`, value: money(line.amount) }))
    ],
    // SISP-106: speed-boost add-on fees settled by this payment (short
    // label, same reasoning as the ticket lines above); the ESC/POS
    // builder prints them beside the ticket rows.
    addonCharges: (Array.isArray(receipt.addonCharges) ? receipt.addonCharges : [])
      .map(line => ({ label: `Boost (${line.boostId})`, value: money(line.amount) })),
    // Plan 575 (D1(a)): the eight parity figures the HTML receipt
    // prints — tax, area, VER and the charged/credit figures plus
    // prepay and loose change. ''-for-null like every other row, so
    // the ordinary slip gains ONLY the Area + VER rows (D2(a)) and
    // every conditional row stays absent when its figure is absent.
    // The tax gate is the salesTaxReceiptRows one (number, finite,
    // > 0); the prepay discount is UNSIGNED (the adapter's discount
    // convention, D4(a)); VER carries when present and is re-derived
    // from the receipt's own fields when absent (D7(a)).
    area: receipt.area ? String(receipt.area) : '',
    salesTax: (typeof receipt.salesTaxCents === 'number' && Number.isFinite(receipt.salesTaxCents) && receipt.salesTaxCents > 0) ? money(receipt.salesTaxCents / 100) : '',
    verificationCode: verificationStampText(receipt.verificationCode || receiptCodeForReceipt(receipt)),
    lateFee: positiveMoney(receipt.lateFee),
    depositOffset: positiveMoney(receipt.depositOffsetAmount),
    creditTransfer: positiveMoney(receipt.creditTransferInAmount),
    prepayCoverage: receipt.prepay && typeof receipt.prepay === 'object' ? positiveMoney(receipt.prepay.gross) : '',
    prepayDiscount: receipt.prepay && typeof receipt.prepay === 'object' ? positiveMoney(receipt.prepay.discount) : '',
    looseChange: positiveMoney(receipt.looseChangeCredit),

    balanceDue: balance,
    statusLabel: cleanPrintText(receipt.status),
    // SISP-128: "Last 3 Payments" mini-history rows (derived by receipt.js
    // into the snapshot; empty for a first payment, block omitted).
    historyHeading: (Array.isArray(receipt.previousPayments) && receipt.previousPayments.length) ? 'Last 3 Payments' : '',
    historyLines: (Array.isArray(receipt.previousPayments) ? receipt.previousPayments : [])
      .map((row) => [cleanPrintText(row?.date), money(row?.amount), cleanPrintText(row?.method), cleanPrintText(row?.receiptLabel)].filter(Boolean).join(' | ')),
    // SISP-126: the remainder waada set with this payment, when the
    // receipt snapshot carries one (receipt.js validates the stamp).
    remainderWaadaLine: (receipt.remainderWaada && receipt.remainderWaada.promiseDate)
      ? `Baqi Rs. ${formatReceiptMoneyFigure(receipt.remainderWaada.promiseAmount || 0)} • Waada: ${receipt.remainderWaada.promiseDate}`
      : '',
    // SISP-2: itemized arrears breakdown (passed through from the receipt
    // object built by buildPaymentReceipt); rendered below by buildEscPosReceipt.
    arrearsPackage: receipt.arrearsBreakdown ? money(receipt.arrearsBreakdown.packageAmount) : '',
    // SISP-4: kist on this bill month (blank when none, like the other rows).
    arrearsKist: receipt.arrearsBreakdown && typeof receipt.arrearsBreakdown === 'object' ? positiveMoney(receipt.arrearsBreakdown.kistAmount) : '',
    arrearsPrevious: receipt.arrearsBreakdown ? money(receipt.arrearsBreakdown.previousArrears) : '',
    arrearsTotal: receipt.arrearsBreakdown ? money(receipt.arrearsBreakdown.totalDue) : '',
    arrearsPaid: receipt.arrearsBreakdown ? money(receipt.arrearsBreakdown.paidAmount) : '',
    // Plan 555: the arrears balance IS the receipt's own net Balance
    // Due (the shared helper nets all six bill-field waivers, including
    // the polish #23 first-month tag the old five-waiver subtraction
    // missed) — the same figure the HTML layouts print.
    arrearsBalance: receipt.arrearsBreakdown ? money(netArrearsBalanceRupees(receipt)) : '',
    footerNote: 'Thank you! Please keep this receipt.',
    // SISP-96: owner-configured footer lines ([] when unconfigured).
    footerLines: buildReceiptFooterLines(receiptFooter)

  };
}

export function isWebBluetoothAvailable(nav = (typeof navigator !== 'undefined' ? navigator : null)) {
  return !!(nav && nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function');
}

/**
 * Creates a printer handle. Dependencies are injectable for tests.
 * @param {Object} [deps]
 * @param {Object} [deps.bluetooth] - navigator.bluetooth compatible object
 * @param {Object} [deps.storage] - localStorage compatible object
 * @param {number} [deps.chunkSize=100]
 */
export function createThermalPrinter(deps = {}) {
  const bluetooth = deps.bluetooth ?? (typeof navigator !== 'undefined' ? navigator.bluetooth : null);
  const storage = deps.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const chunkSize = Math.max(20, deps.chunkSize || 100);
  let device = null;
  let characteristic = null;

  function remembered() {
    try {
      const raw = storage?.getItem(PRINTER_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        && (typeof parsed.id === 'string' || typeof parsed.name === 'string')
        ? { id: cleanPrintText(parsed.id), name: cleanPrintText(parsed.name) || 'Bluetooth printer' }
        : null;
    } catch { return null; }
  }

  function remember(dev) {
    try { storage?.setItem(PRINTER_STORAGE_KEY, JSON.stringify({ id: dev.id || '', name: dev.name || 'Bluetooth printer' })); } catch {}
  }

  function forget() {
    try { storage?.removeItem(PRINTER_STORAGE_KEY); } catch {}
  }

  async function findWriteCharacteristic(server) {
    const services = await server.getPrimaryServices().catch(() => []);
    for (const service of services) {
      const chars = await service.getCharacteristics().catch(() => []);
      for (const ch of chars) {
        if (ch.properties?.write || ch.properties?.writeWithoutResponse) return ch;
      }
    }
    // Fall back to the well-known services one by one.
    for (const uuid of PRINTER_SERVICE_UUIDS) {
      const service = await server.getPrimaryService(uuid).catch(() => null);
      if (!service) continue;
      const chars = await service.getCharacteristics().catch(() => []);
      for (const ch of chars) {
        if (ch.properties?.write || ch.properties?.writeWithoutResponse) return ch;
      }
    }
    return null;
  }

  async function connect() {
    if (!bluetooth) throw new Error('Web Bluetooth is not available in this browser.');
    device = await bluetooth.requestDevice({
      filters: [{ services: [PRINTER_SERVICE_UUIDS[0]] }],
      optionalServices: PRINTER_SERVICE_UUIDS
    }).catch(async () => {
      // Many clone printers advertise no service UUID; accept all and scan.
      return bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICE_UUIDS });
    });
    const server = await device.gatt.connect();
    characteristic = await findWriteCharacteristic(server);
    if (!characteristic) throw new Error('No writable printer characteristic found on this device.');
    remember(device);
    return { id: device.id || '', name: device.name || 'Bluetooth printer' };
  }

  async function print(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
      throw new Error('Nothing to print: receipt bytes are empty.');
    }
    if (!device || !characteristic) throw new Error('Printer is not connected.');
    if (!device.gatt?.connected) {
      const server = await device.gatt.connect();
      characteristic = (await findWriteCharacteristic(server)) || characteristic;
    }
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (characteristic.properties?.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
        await characteristic.writeValueWithoutResponse(chunk);
      } else {
        await characteristic.writeValue(chunk);
      }
    }
  }

  async function disconnect() {
    try { if (device?.gatt?.connected) device.gatt.disconnect(); } catch {}
    device = null;
    characteristic = null;
  }

  return {
    isAvailable: () => !!bluetooth,
    isConnected: () => !!(device && characteristic && device.gatt?.connected),
    remembered,
    forget,
    connect,
    disconnect,
    print,
    printReceipt: async (fields, options) => print(buildEscPosReceipt(fields, options).bytes)
  };
}

/** Shared app-wide printer instance. */
export const thermalPrinter = createThermalPrinter();
