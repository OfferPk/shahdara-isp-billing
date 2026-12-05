// SISP-6: Visual PNG Image Receipt & Urdu "PAID / وصول پایا" Digital Stamp.
// A bank-slip style receipt image (800x1000 CSS pt, rendered HiDPI 2x =
// 1600x2000 px) generated on an HTML5 canvas, shareable to WhatsApp via
// navigator.share or downloadable as a PNG file.
//
// Structure (testability in Node, where no browser canvas exists):
// - buildPngReceiptModel(): pure — receipt object + customer -> slip model.
//   Reuses the EXISTING receipt data paths: buildPaymentReceipt output,
//   its SISP-2 arrearsBreakdown and its SISP-4 kist lines. No parallel
//   computation, no new billing logic.
// - computePngReceiptLayout(): pure — model -> draw commands (rect/text/
//   line/seal). Tests assert size, seal, rows and bounds without a canvas.
// - renderPngReceipt(): executes draw commands on any 2D context (real or
//   stubbed), using only a minimal canvas interface.
// - generateReceiptPNG(): browser entry point — real canvas -> { blob,
//   dataUrl, width, height, filename }.
// - shareOrDownloadPng(): 1-tap share via navigator.canShare({ files })
//   with a 1-click download fallback.
//
// The PNG itself is a white paper slip BY DESIGN (like a bank/EasyPaisa
// slip) — that is not a dark-mode violation. All on-screen UI around it
// (buttons, dialogs) uses theme tokens.
import { kistLineLabel } from './installment-plan.js';
import { displayCustomerName } from './urdu-names.js';
import { receiptHistoryHeading } from './receipt.js';
import { buildReceiptFooterLines } from './receipt-footer-studio.js';
import { brandTitleLine, DOCUMENT_TITLES, sanitizeBrand } from './document-branding.js';
import { receiptCodeForReceipt } from './receipt-verifier.js';
import { formatReceiptDisplayNumber } from './receipt-sequence.js';
import { transactionPayerNameOf } from './transaction-payer-name.js';
import { receiptLangPreference, sanitizeReceiptLang } from './receipt-preferences.js';
// Plan 551: the sales-tax receipt label, shared with the HTML receipt
// and both WhatsApp drafts (polish #11) — never re-typed here.
import { SALES_TAX_RECEIPT_LABEL } from './package-sales-tax.js';
import { formatReceiptMoney, netArrearsBalanceRupees } from './receipt-money.js';

export const PNG_RECEIPT_WIDTH = 1600; // 800 CSS pt @ HiDPI 2x
export const PNG_RECEIPT_HEIGHT = 2000; // 1000 CSS pt @ HiDPI 2x
// SISP-96: vertical pitch of one configured footer line on the PNG slip.
export const PNG_FOOTER_LINE_PITCH = 56;
export const PNG_RECEIPT_MIME = 'image/png';

const PAPER = '#ffffff';
const INK = '#14201c';
const MUTED = '#5a6b64';
const ACCENT = '#0e7a5f';
const BOX_BG = '#f4f7f5';
const HAIRLINE = '#d8dee0';
const SEAL_GREEN = '#1a7a3c';
const SEAL_AMBER = '#b7791f';
const SEAL_RED = '#a11d1d';
const FONT_LATIN = 'system-ui, sans-serif';
const FONT_URDU = `'Noto Nastaliq Urdu', 'Noto Naskh Arabic', system-ui, sans-serif`;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
// Plan 555: the ONE shared receipt money format (receipt-money.js,
// modelled on formatPKR in core.js) — en-PK min-0/max-2, so 292.5
// prints as PKR 292.50 everywhere, and a missing figure renders as
// "—", never an invented PKR 0.
const money = (value) => formatReceiptMoney(value);
// Plan 551: split the sales tax back out of a tax-inclusive package
// amount, in integer cents — a 1,195 figure with 19,500 tax cents
// reads 1,000, the package price the customer recognises. The
// original amount is returned when there is no positive tax to split
// out, or when the split would not leave a positive price (absurd
// data — never a guessed figure).
const preTaxPackageAmount = (packageAmount, taxCents) => {
  if (!(taxCents > 0)) return packageAmount;
  const preTaxCents = Math.round(packageAmount * 100) - taxCents;
  return preTaxCents > 0 ? preTaxCents / 100 : packageAmount;
};
const sanitizeFilePart = (value) =>
  text(value).replace(/[^A-Za-z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
/**
 * SISP-91: collapse a bilingual 'English / اردو' slip label to the
 * customer's saved receipt language. 'urdu' keeps the Urdu-script
 * segment, 'english' keeps the Latin segment; 'roman' or unset keep
 * the bilingual pair exactly as before (the PNG is the formal slip —
 * its Roman reading is the Latin half). Labels without a matching
 * segment (single-language labels, Roman-Urdu pairs) stay whole.
 */
export function localizePngLabel(label, lang) {
  if (lang !== 'urdu' && lang !== 'english') return label;
  const parts = String(label).split(' / ');
  if (parts.length < 2) return label;
  const picked = lang === 'urdu'
    ? parts.find((part) => ARABIC_SCRIPT.test(part))
    : parts.find((part) => !ARABIC_SCRIPT.test(part));
  return picked ?? label;
}

/**
 * Seal decision (spec: green PAID stamp when the balance is cleared,
 * amber PARTIAL PAID when a balance remains). A receipt whose balance is
 * unknown (balanceDueCents null) NEVER claims PAID — it stamps PARTIAL.
 * Plan K: a VOID receipt never claims PAID either — it stamps VOID in
 * red, whatever the balance math says (a voided payment settles
 * nothing, but sibling payments may have cleared the bill, so balance
 * alone must never decide this seal).
 */
export function decideSeal(receipt) {
  if (receipt?.status === 'VOID') {
    return { kind: 'VOID', label: 'VOID', urdu: '', sub: 'Shahdara ISP', color: SEAL_RED };
  }
  const cleared = receipt?.balanceDueCents === 0;
  return cleared
    ? { kind: 'PAID', label: 'PAID', urdu: 'وصول پایا', sub: 'Shahdara ISP', color: SEAL_GREEN }
    : { kind: 'PARTIAL', label: 'PARTIAL PAID', urdu: '', sub: 'Shahdara ISP', color: SEAL_AMBER };
}

export function pngReceiptFilename(modelOrReceipt) {
  const num = sanitizeFilePart(modelOrReceipt?.receiptNumber) || 'receipt';
  return `SIP-receipt-${num}.png`;
}

/**
 * Pure model builder. `receipt` is a buildPaymentReceipt() output;
 * `customer` supplies mohalla/zone + the Urdu name (via urdu-names.js).
 * Nothing here recomputes billing: every amount comes from the receipt.
 */
export function buildPngReceiptModel(receipt, customer, options = {}) {
  if (!receipt || typeof receipt !== 'object') throw new Error('A payment receipt is required.');
  // SISP-91: the slip renders in the customer's saved receipt language
  // (options.lang overrides) — bilingual labels collapse to the saved
  // language's segment; unset/'roman' keeps the bilingual slip.
  const lang = sanitizeReceiptLang(options.lang ?? receiptLangPreference(customer));
  const L = (label) => localizePngLabel(label, lang);
  const breakdown = receipt.arrearsBreakdown ?? null;
  const romanName = text(receipt.customerName) || text(customer?.name);
  const urduName = displayCustomerName(customer ?? {}, 'ur');
  const areaZone = [text(customer?.mohalla), text(customer?.zone)].filter(Boolean).join(', ');
  const method = text(receipt.paymentMethod)
    + (text(receipt.transactionId) ? ` (Txn: ${text(receipt.transactionId)})` : '')
    // SISP-63: sender proof metadata rides the same line as the Txn id.
    + (text(receipt.senderLabel) ? ` · Sender: ${text(receipt.senderLabel)}` : '')
    // Plan 378: the payer name rides the same line as the sender.
    + (transactionPayerNameOf(receipt) ? ` · Paid by: ${transactionPayerNameOf(receipt)}` : '');

  const financial = [];
  if (breakdown) {
    financial.push({ label: L('Previous Balance / Sabiqa Baqaya'), value: money(breakdown.previousArrears) });
  }
  // Plan 551: the sales tax recorded on the bill (polish #11) — the
  // same cents the HTML receipt and both WhatsApp drafts show.
  // breakdown.packageAmount is dueAmount minus kist, and dueAmount
  // already includes the tax, so the package row shows the PRE-TAX
  // package price (the tax split back out in integer cents, exactly
  // like the kist split) and the tax row explains the extra. The
  // tax row is shown only when positive — never PKR 0.
  const salesTaxCents = receipt.salesTaxCents;
  const hasSalesTax = salesTaxCents > 0;
  financial.push({
    label: L('Current Month Bill / Mahana Package'),
    value: money(breakdown
      ? preTaxPackageAmount(breakdown.packageAmount, hasSalesTax ? salesTaxCents : 0)
      : receipt.nominalPrice),
  });
  if (hasSalesTax) {
    financial.push({ label: L(SALES_TAX_RECEIPT_LABEL), value: `+${money(salesTaxCents / 100)}` });
  }
  if (breakdown?.kistAmount > 0) {
    financial.push({ label: L('Hardware / Kist'), value: money(breakdown.kistAmount) });
    for (const line of Array.isArray(breakdown.kistLines) ? breakdown.kistLines : []) {
      financial.push({ label: kistLineLabel(line), value: money(line.amount), indent: true });
    }
  }
  if (receipt.lateFee > 0) financial.push({ label: L('Late Fee Surcharge'), value: `+${money(receipt.lateFee)}` });
  // SISP-101: the late fee this payment waived at collect time. The
  // balance needs no subtraction here — buildPaymentReceipt already
  // nets it (the bill's lateFee was zeroed by the waiver); this line is
  // the printed audit trail, like the concession line below.
  if (receipt.waivedAmount > 0) financial.push({ label: 'Late Fee Waived', value: `-${money(receipt.waivedAmount)}` });
  // SISP-61: a prepay receipt shows coverage + discount as their own
  // rows; 'Amount Paid' below stays the NET cash received.
  if (receipt.prepay) financial.push({ label: L('Prepay Coverage / پیشگی کوریج'), value: money(receipt.prepay.gross) });
  if (receipt.discount > 0) financial.push({ label: L(receipt.prepay ? 'Prepay Discount / پیشگی رعایت' : 'Discount / رعایت'), value: `-${money(receipt.discount)}` });
  // SISP-30: the concession line, and the remaining balance is net of it —
  // the SISP-2 breakdown itself stays gross, so subtract here for display.
  if (receipt.concessionAmount > 0) financial.push({ label: L('Outage Concession / رعایت'), value: `-${money(receipt.concessionAmount)}` });
  // SISP-40: the hamsaya referral credit line, next to the concession.
  if (receipt.referralCreditAmount > 0) financial.push({ label: L('Referral Credit / ہمسایہ ریفرل'), value: `-${money(receipt.referralCreditAmount)}` });
  // SISP-50: the disconnection security-deposit offset line, same place.
  if (receipt.depositOffsetAmount > 0) financial.push({ label: L('Security Deposit Offset / سیکیورٹی ڈپازٹ تصفیہ'), value: `-${money(receipt.depositOffsetAmount)}` });
  // SISP-111: the cross-customer advance credit transfer line, same place.
  if (receipt.creditTransferInAmount > 0) financial.push({ label: 'Advance Credit Transfer / ایڈوانس کریڈٹ ٹرانسفر', value: `-${money(receipt.creditTransferInAmount)}` });
  // SISP-97: the feeder-host bijli credit line, next to the deposit offset.
  if (receipt.feederHostCreditAmount > 0) financial.push({ label: L('Feeder Host Credit / فیڈر ہوسٹ کریڈٹ'), value: `-${money(receipt.feederHostCreditAmount)}` });
  // Polish #23: the first-month tag line, next to the other waiver lines.
  // The tax row above is already suppressed for a tagged bill (the
  // receipt carries no tax), so the package row shows the full gross
  // and this line nets it to zero.
  if (receipt.firstMonthWaivedAmount > 0) financial.push({ label: L('First month included / پہلا مہینہ شامل ہے'), value: `-${money(receipt.firstMonthWaivedAmount)}` });
  // SISP-194: the advance-credit pair (credit applied to this bill /
  // recorded by this advance payment + the balance still held after
  // it), derived by buildPaymentReceipt from the allocation engine.
  // Absent on every receipt with no advance involvement, so those
  // models — and the fixed 1600x2000 canvas — stay exactly as before.
  if (receipt.advanceCredit) {
    financial.push({ label: 'Advance Credit Applied / پیشگی کریڈٹ', value: money(receipt.advanceCredit.applied) });
    financial.push({ label: 'Remaining Advance Balance / باقی پیشگی بیلنس', value: money(receipt.advanceCredit.remaining) });
  }
  // SISP-43: billed ticket charges this payment settled, one line each.
  for (const line of Array.isArray(receipt.ticketCharges) ? receipt.ticketCharges : []) {
    financial.push({ label: L(`Murammat / Material Charge (${line.ticketId})`), value: money(line.amount) });
  }
  // SISP-106: speed-boost add-on fees this payment settled, one line each.
  for (const line of Array.isArray(receipt.addonCharges) ? receipt.addonCharges : []) {
    financial.push({ label: `Speed Boost / سپیڈ بوسٹ (${line.boostId})`, value: money(line.amount) });
  }
  // Owner feature (2026-10-29): manual baqaya this payment settled, one
  // line each, next to the ticket charges.
  for (const line of Array.isArray(receipt.manualBaqayaSettlements) ? receipt.manualBaqayaSettlements : []) {
    financial.push({ label: L(`Manual Baqaya / دستی بقایا (${line.entryId})`), value: money(line.amount) });
  }
  // Plan 573: the total due, read verbatim from the breakdown through
  // the shared formatter — the same gross figure the HTML layouts print
  // as Kul Qabil-e-Ada. It sits after the last charge row and before
  // Amount Paid, so the reader checks Paid + Remaining against it.
  // Gated on the breakdown (the Previous Balance precedent): a
  // no-breakdown slip carries no total row at all.
  if (breakdown) {
    financial.push({ label: L('Total Due / Kul Qabil-e-Ada'), value: money(breakdown.totalDue), strong: true });
  }
  financial.push({ label: L('Amount Paid / Wusool Paya'), value: money(receipt.paidAmount), strong: true });
  // SISP-116: the khula-paisa change kept as advance credit, right
  // after the full cash received above (paidAmount stays the tender).
  if (receipt.looseChangeCredit > 0) financial.push({ label: 'Change Kept as Advance Credit / بقایا ایڈوانس کریڈٹ', value: `+${money(receipt.looseChangeCredit)}` });
  financial.push({ label: L('Payment Method / طریقہ'), value: method || '—' });

  // Plan 555: the remaining balance IS the receipt's own net Balance
  // Due — the same figure the HTML layouts print. The old computation
  // re-derived it from the gross arrears balance and subtracted only
  // five of the six bill-field waivers (the polish #23 first-month tag
  // was missed, so a tagged bill read PKR 200 remaining against a
  // PKR 0 balance); the shared helper nets all six, and prefers the
  // receipt's balanceDueCents outright. No parallel computation, no
  // new billing logic — this is the receipt's own figure.
  const remaining = netArrearsBalanceRupees(receipt);
  financial.push({
    label: L('Remaining Balance / Baqi Rehta'),
    value: remaining === null ? '—' : money(remaining),
    strong: true,
  });
  // SISP-126: the remainder waada set with this partial payment (amount
  // from the payment's own stamp via the receipt snapshot, never the
  // recomputed balance above).
  if (receipt.remainderWaada) {
    financial.push({
      label: 'Remainder Waada / بقیہ وعدہ',
      value: `${money(receipt.remainderWaada.promiseAmount)} · ${text(receipt.remainderWaada.promiseDate)}`,
    });
  }

  // SISP-128: "Last 3 Payments" mini-history lines, composed here in the
  // model so the layout owns their space. Rows come from the receipt
  // snapshot (buildPaymentReceipt derives them from the ledger at build
  // time, voided excluded); a receipt without previousPayments yields
  // [], and the layout below grows the canvas by the seal clearance
  // (Plan 574) even without history — the exact 2000px canvas is gone.
  const history = (Array.isArray(receipt.previousPayments) ? receipt.previousPayments : [])
    .filter((row) => row && typeof row === 'object')
    .map((row) => [text(row.date), money(row.amount), text(row.method), text(row.receiptLabel)].filter(Boolean).join(' · '));

  // SISP-96: the owner-configured receipt footer lines (ONE builder in
  // receipt-footer-studio.js, shared by every receipt format). The slip
  // canvas is exactly full at the standard height, so a configured
  // footer grows the slip height by its own lines — with no footer the
  // model stays 2000px, while the layout adds the 192px seal band
  // (Plan 574: 402px band, was 210px), so the rendered PNG is 2142px,
  // not 2000px — the 2000px model height absorbs 50px of the band.
  const footerLines = buildReceiptFooterLines(options.receiptFooter);
  // Wrap estimate with the layout's default character measure, so a
  // long footer line that wraps on the slip still fits the grown canvas.
  const footerDrawnLines = footerLines.reduce(
    (sum, line) => sum + Math.max(1, Math.ceil((line.length * 24) / (PNG_RECEIPT_WIDTH - 320))),
    0
  );
  return {
    width: PNG_RECEIPT_WIDTH,
    height: PNG_RECEIPT_HEIGHT + (footerDrawnLines ? footerDrawnLines * PNG_FOOTER_LINE_PITCH + 28 : 0),
    footerLines,
    // SISP-91: saved receipt language + the slip's localized headings.
    lang,
    // Plan Q: the title comes from the same DOCUMENT_TITLES entry as
    // the HTML receipts (still localised by L() for the PNG's receipt
    // language), and the brand identity from the one sanitizeBrand.
    title: L(brandTitleLine(DOCUMENT_TITLES['payment-receipt'])),
    detailsTitle: L('Amount Details / رقم کی تفصیل'),
    subLabels: {
      customer: L('Customer / صارف'),
      connection: L('Connection ID / کھاتہ'),
      phone: L('Customer Number / کسٹمر نمبر'),
      area: L('Area / علاقہ'),
      package: L('Package / پیکیج')
    },
    ...sanitizeBrand(options),
    // NOTE: sanitizeBrand's area default is 'Shahdara, Islamabad'
    // (the HTML receipts' default); the PNG previously defaulted to
    // plain 'Shahdara'. The area name is stored on the model, not
    // drawn — the drawn area line is the customer's own areaZone.
    // The display number: the global sequence as #NNNN when the
    // receipt carries one, else the stored number — the same number
    // the badge, the image and the slip show. The VER below still
    // derives from the receipt's own (REC-) fields, never from this.
    receiptNumber: formatReceiptDisplayNumber(receipt) || text(receipt.receiptNumber),
    // SISP-83: tamper-evident VER code, from the receipt snapshot when
    // present, else re-derived from the receipt's own fields.
    verificationCode: text(receipt.verificationCode) || receiptCodeForReceipt(receipt),
    paymentDate: text(receipt.paymentDate),
    month: text(receipt.servicePeriodStart)?.slice(0, 7) || '',
    customerName: romanName,
    urduName: urduName && urduName !== romanName ? urduName : '',
    connectionId: text(receipt.customerId),
    // Receipt customer number (user ask 2026-12-02): read from the shared
    // receipt snapshot (receipt.customerPhone) — no per-format data fork.
    // '' when the customer has no phone; the layout hides the row.
    customerPhone: text(receipt.customerPhone),
    areaZone: areaZone || 'Not recorded',
    packageLine: [text(receipt.package), receipt.speedMbps ? `${receipt.speedMbps} Mbps` : '']
      .filter(Boolean).join(' '),
    financial,
    historyHeading: history.length ? receiptHistoryHeading() : '',
    history,
    seal: decideSeal(receipt),
    status: text(receipt.status) || 'RECEIVED',
    urduNote: text(receipt.urduNote),
    // SISP-120: carried from buildPaymentReceipt's live star derivation;
    // empty for non-starred customers, whose PNG commands are unchanged.
    starThankYouNote: text(receipt.starThankYouNote),
    issuedAt: text(options.issuedAt) || new Date().toISOString(),
  };
}

function wrapText(ctx, value, maxWidth) {
  const words = String(value).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    const width = ctx.measureText ? ctx.measureText(trial).width : trial.length * 20;
    if (width > maxWidth && current) { lines.push(current); current = word; }
    else current = trial;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/**
 * Pure layout: returns { width, height, commands, footerY }. Commands:
 * rect {x,y,w,h,fill,stroke?}, text {text,x,y,font,align,fill,direction?},
 * line {x1,y1,x2,y2,stroke,width}, seal {cx,cy,r,label,urdu,sub,color}.
 * Every command stays inside the 1600x2000 canvas for typical receipts.
 */
export function computePngReceiptLayout(model, measureFn) {
  const measure = typeof measureFn === 'function'
    ? measureFn
    : (t) => t.length * 24;
  const W = PNG_RECEIPT_WIDTH;
  const H = model.height || PNG_RECEIPT_HEIGHT;
  const M = 80; // margin
  const contentW = W - M * 2;
  const commands = [];
  const rect = (x, y, w, h, fill, stroke) => commands.push({ type: 'rect', x, y, w, h, fill, stroke });
  const txt = (textValue, x, y, font, align, fill, direction) =>
    commands.push({ type: 'text', text: textValue, x, y, font, align, fill, direction });
  const line = (x1, y1, x2, y2, stroke, width) =>
    commands.push({ type: 'line', x1, y1, x2, y2, stroke, width });

  let y = 0;
  rect(0, y, W, 24, ACCENT);
  y = 130;
  txt(model.businessName.toUpperCase(), W / 2, y, `700 58px ${FONT_LATIN}`, 'center', INK);
  y += 76;
  txt(model.title ?? 'Payment Receipt / رسید ادائیگی', W / 2, y, `600 46px ${FONT_LATIN}`, 'center', ACCENT);
  y += 66;
  txt(`Receipt #: ${model.receiptNumber || '—'}`, W / 2, y, `500 40px ${FONT_LATIN}`, 'center', MUTED);
  y += 58;
  // SISP-83: the VER code rides the header meta line — a maximal
  // receipt (kist + arrears) already runs past the standard canvas
  // foot (Sharafat 53 grows it), so the stamp must not add a flow
  // line of its own.
  txt(`Date: ${model.paymentDate || '—'}${model.month ? `  ·  Month: ${model.month}` : ''}${model.verificationCode ? `  ·  VER: ${model.verificationCode}` : ''}`,
    W / 2, y, `500 40px ${FONT_LATIN}`, 'center', MUTED);
  y += 52;
  line(M, y, W - M, y, HAIRLINE, 2);
  y += 48;

  // Subscriber box.
  const subRows = [
    { label: model.subLabels?.customer ?? 'Customer / صارف', value: model.customerName || '—', font: `700 50px ${FONT_LATIN}` },
    ...(model.urduName
      ? [{ label: '', value: model.urduName, font: `500 58px ${FONT_URDU}`, direction: 'rtl' }]
      : []),
    // User ask 2026-12-02: the customer number prints only when the
    // customer has one — no row at all when the phone is ''.
    ...(model.customerPhone
      ? [{ label: model.subLabels?.phone ?? 'Customer Number / کسٹمر نمبر', value: model.customerPhone, font: `500 44px ${FONT_LATIN}` }]
      : []),
    { label: model.subLabels?.connection ?? 'Connection ID / کھاتہ', value: model.connectionId ? `#${model.connectionId}` : '—', font: `500 44px ${FONT_LATIN}` },
    { label: model.subLabels?.area ?? 'Area / علاقہ', value: model.areaZone, font: `500 44px ${FONT_LATIN}` },
    { label: model.subLabels?.package ?? 'Package / پیکیج', value: model.packageLine || '—', font: `500 44px ${FONT_LATIN}` },
  ];
  const subPitch = 78;
  const subH = 56 + subRows.length * subPitch + 20;
  const subY = y;
  rect(M, subY, contentW, subH, BOX_BG, HAIRLINE);
  let ry = subY + 56;
  for (const row of subRows) {
    if (row.label) txt(row.label, M + 44, ry + 8, `500 34px ${FONT_LATIN}`, 'left', MUTED);
    txt(row.value, row.label ? M + 44 : W / 2, ry + 52, row.font,
      row.label ? 'left' : 'center', INK, row.direction);
    ry += subPitch;
  }
  y = subY + subH + 44;

  // Financial box.
  const finPitch = 74;
  // Sharafat 53: a financial row is label (left) + value (right) on one
  // line, drawn with no measure at all — a long method value (Txn +
  // sender + payer) ran 1,644px off the left edge, and a long label
  // collided with its own value. Pre-pass every row: when label + gap +
  // value fit the row width the row stays exactly one line (so ordinary
  // receipts keep their byte-identical commands); otherwise the long
  // side wraps — the value when the label is short, the label when the
  // value is short, both when both are long — and the row grows by
  // finPitch per wrapped line.
  const finGap = 24;
  const wrapToWidth = (text, maxWidth) => {
    const lines = wrapText({ measureText: (t) => ({ width: measure(t) }) }, text, maxWidth);
    const out = [];
    for (const line of lines) {
      if (measure(line) <= maxWidth) { out.push(line); continue; }
      // wrapText never splits a single word; split an over-wide line by
      // characters so the text always stays inside the canvas.
      let rest = line;
      while (rest && measure(rest) > maxWidth) {
        let lo = 1;
        let hi = rest.length;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          if (measure(rest.slice(0, mid)) <= maxWidth) lo = mid;
          else hi = mid - 1;
        }
        out.push(rest.slice(0, lo));
        rest = rest.slice(lo);
      }
      if (rest) out.push(rest);
    }
    return out.length ? out : [''];
  };
  const wrapFinancialRow = (row) => {
    const labelX = M + 44 + (row.indent ? 56 : 0);
    const rowW = (W - M - 44) - labelX;
    const labelW = measure(row.label);
    const valueW = measure(row.value);
    if (labelW + finGap + valueW <= rowW) return { labelLines: [row.label], valueLines: [row.value] };
    if (labelW <= rowW / 2) return { labelLines: [row.label], valueLines: wrapToWidth(row.value, rowW - labelW - finGap) };
    if (valueW <= rowW / 2) return { labelLines: wrapToWidth(row.label, rowW - valueW - finGap), valueLines: [row.value] };
    return { labelLines: wrapToWidth(row.label, rowW / 2), valueLines: wrapToWidth(row.value, rowW / 2 - finGap) };
  };
  const finRows = model.financial.map((row) => ({ ...row, ...wrapFinancialRow(row) }));
  const finLines = finRows.reduce((n, row) => n + Math.max(row.labelLines.length, row.valueLines.length), 0);
  const finH = 56 + finLines * finPitch + 20;
  const finY = y;
  rect(M, finY, contentW, finH, PAPER, HAIRLINE);
  txt(model.detailsTitle ?? 'Amount Details / رقم کی تفصیل', M + 44, finY + 52, `700 40px ${FONT_LATIN}`, 'left', INK);
  let fy = finY + 56;
  for (const row of finRows) {
    const x = M + 44 + (row.indent ? 56 : 0);
    const lines = Math.max(row.labelLines.length, row.valueLines.length);
    row.labelLines.forEach((lineText, i) => {
      txt(lineText, x, fy + 52 + i * finPitch, `${row.strong ? '700' : '500'} 42px ${FONT_LATIN}`, 'left', row.strong ? INK : MUTED);
    });
    row.valueLines.forEach((lineText, i) => {
      txt(lineText, W - M - 44, fy + 52 + i * finPitch, `${row.strong ? '700' : '500'} 46px ${FONT_LATIN}`, 'right', INK);
    });
    fy += lines * finPitch;
    if (row !== finRows.at(-1)) line(M + 44, fy - 8, W - M - 44, fy - 8, HAIRLINE, 1);
  }
  y = finY + finH;

  // Plan 574: the official seal sits BELOW the financial box, clear of
  // every figure — like a real rubber stamp placed under the amounts,
  // not over them. Sharafat 53 put it over the box's bottom-right
  // corner BY DESIGN, but the stamp crossed Amount Paid, Payment
  // Method and Remaining Balance (and its label text crossed wide
  // values), so the overlap is reversed here. cy = box bottom + 168
  // puts the seal's top edge exactly on the box bottom; the band after
  // the box is 402px — the 336px seal diameter, plus the 42px tallest
  // first-content glyph (the footer/star note is 42px and its glyphs
  // rise 42px above its baseline), plus 24px of air (the layout's own
  // bottom-padding rhythm). A 336px band — the prep's derivation — is
  // NOT enough: the first note line's baseline lands exactly on the
  // seal's bottom edge and its glyphs rise 42px INTO the seal
  // (measured: note box y[1754,1796] vs seal bottom 1796). The band
  // grows by 192px; the rendered height grows by less wherever the
  // 2000px model height dominates (ordinary 2000 -> 2142). Angled,
  // double ring, green PAID / amber PARTIAL. The seal design
  // (kind/label/urdu/sub/color/radius) is unchanged; only cx/cy move.
  const sealR = 168;
  const sealCx = W - M - 260;
  const sealCy = y + 168;
  commands.push({
    type: 'seal', cx: sealCx, cy: sealCy, r: sealR,
    label: model.seal.label, urdu: model.seal.urdu, sub: model.seal.sub, color: model.seal.color,
  });
  y += 402; // Plan 574: seal clearance band (336 diameter + 42 glyph + 24 air).

  // SISP-128: "Last 3 Payments" mini-history — receipt BODY content,
  // above the footer note. Drawn only when history exists; the canvas
  // height (in the return below) grows past 2000px by exactly what the
  // rows need, so even a maximal kist+arrears receipt (which already
  // ends at the canvas foot) never clips the block or the footer.
  if (Array.isArray(model.history) && model.history.length) {
    line(M + 44, y, W - M - 44, y, HAIRLINE, 1);
    y += 62;
    txt(model.historyHeading, M + 44, y, `700 40px ${FONT_LATIN}`, 'left', INK);
    y += 16;
    for (const historyLine of model.history) {
      const wrapped = wrapText({ measureText: (t) => ({ width: measure(t) }) }, historyLine, contentW - 88);
      for (const wrappedLine of wrapped) {
        y += 52;
        txt(wrappedLine, M + 44, y, `500 36px ${FONT_LATIN}`, 'left', MUTED);
      }
    }
    y += 44;
  }

  // SISP-120: a starred customer's thank-you line, above the footer.
  if (model.starThankYouNote) {
    const starIsUrdu = /[\u0600-\u06FF]/.test(model.starThankYouNote);
    txt(model.starThankYouNote, W / 2, y, `700 42px ${starIsUrdu ? FONT_URDU : FONT_LATIN}`,
      'center', ACCENT, starIsUrdu ? 'rtl' : undefined);
    y += 62;
  }

  // Footer: Urdu note (wrapped, centered) + issued line.
  const noteLines = model.urduNote ? wrapText({ measureText: (t) => ({ width: measure(t) }) }, model.urduNote, contentW - 160) : [];
  for (const noteLine of noteLines) {
    txt(noteLine, W / 2, y, `500 42px ${FONT_URDU}`, 'center', MUTED, 'rtl');
    y += 62;
  }
  // SISP-96: owner-configured footer lines (custom text verbatim,
  // EasyPaisa / NayaPay / helpline, shops) under the note. Urdu-script
  // lines use the Urdu font + rtl, the rest the Latin font. Absent on
  // unconfigured models, so their layout stays byte-identical.
  for (const footerLine of Array.isArray(model.footerLines) ? model.footerLines : []) {
    const wrapped = wrapText({ measureText: (t) => ({ width: measure(t) }) }, footerLine, contentW - 160);
    const isUrdu = /[\u0600-\u06FF]/.test(footerLine);
    for (const part of wrapped) {
      txt(part, W / 2, y + 14, `600 40px ${isUrdu ? FONT_URDU : FONT_LATIN}`, 'center', INK, isUrdu ? 'rtl' : undefined);
      y += PNG_FOOTER_LINE_PITCH;
    }
  }
  y += 10;
  txt(`Issued: ${model.issuedAt.slice(0, 16).replace('T', ' ')}  ·  Thank you! Shahdara ISP`,
    W / 2, y, `500 34px ${FONT_LATIN}`, 'center', MUTED);
  y += 60;

  // Sharafat 53: the canvas grows when content needs it — a history
  // block OR wrapped financial rows — so the footer never clips. The
  // layout height is authoritative (generateReceiptPNG resizes the
  // canvas to it); the model height stays 2000 for ordinary receipts,
  // whose rows do not wrap and keep the exact 1600x2000 canvas.
  const height = Math.max(H, y + 24);
  return { width: W, height, commands, footerY: y };
}

/** Execute layout commands on any 2D context (real or stubbed). */
export function renderPngReceipt(ctx, layout) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, layout.width, layout.height);
  for (const cmd of layout.commands) {
    if (cmd.type === 'rect') {
      if (cmd.fill) { ctx.fillStyle = cmd.fill; ctx.fillRect(cmd.x, cmd.y, cmd.w, cmd.h); }
      if (cmd.stroke) {
        ctx.strokeStyle = cmd.stroke; ctx.lineWidth = 2;
        ctx.strokeRect(cmd.x, cmd.y, cmd.w, cmd.h);
      }
    } else if (cmd.type === 'line') {
      ctx.strokeStyle = cmd.stroke; ctx.lineWidth = cmd.width;
      ctx.beginPath(); ctx.moveTo(cmd.x1, cmd.y1); ctx.lineTo(cmd.x2, cmd.y2); ctx.stroke();
    } else if (cmd.type === 'text') {
      ctx.font = cmd.font; ctx.fillStyle = cmd.fill;
      ctx.textAlign = cmd.align || 'left'; ctx.textBaseline = 'alphabetic';
      if (cmd.direction) ctx.direction = cmd.direction;
      ctx.fillText(cmd.text, cmd.x, cmd.y);
      if (cmd.direction) ctx.direction = 'inherit';
    } else if (cmd.type === 'seal') {
      ctx.save();
      ctx.translate(cmd.cx, cmd.cy);
      ctx.rotate(-0.21);
      ctx.strokeStyle = cmd.color; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, cmd.r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, cmd.r - 22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = cmd.color; ctx.textAlign = 'center';
      ctx.font = `800 52px ${FONT_LATIN}`;
      ctx.fillText(cmd.label, 0, cmd.urdu ? -18 : 18);
      if (cmd.urdu) {
        ctx.font = `600 56px ${FONT_URDU}`;
        ctx.direction = 'rtl';
        ctx.fillText(cmd.urdu, 0, 52);
        ctx.direction = 'inherit';
      }
      ctx.font = `500 34px ${FONT_LATIN}`;
      ctx.fillText(cmd.sub, 0, cmd.urdu ? 104 : 72);
      ctx.restore();
    }
  }
}

function defaultCreateCanvas(width, height) {
  if (typeof document === 'undefined') {
    throw new Error('No document canvas available; pass options.createCanvas.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Browser entry point. Returns { model, layout, canvas, blob, dataUrl,
 * width, height, mime, filename }. Test criterion: a valid image/png
 * DataURL/Blob with non-zero dimensions rendering accurate details.
 */
export async function generateReceiptPNG(receipt, customer, options = {}) {
  const model = buildPngReceiptModel(receipt, customer, options);
  // Best-effort: let the Nastaliq webfont finish loading so Urdu glyphs
  // render with the real font instead of a fallback. Never blocks long.
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await Promise.race([document.fonts.ready, sleep(1200)]);
    }
  } catch { /* font wait is best-effort only */ }
  const createCanvas = options.createCanvas || defaultCreateCanvas;
  const canvas = createCanvas(model.width, model.height);
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) throw new Error('Canvas 2D is not available.');
  // Wrap the footer note with the real canvas metrics when available.
  const layout = ctx.measureText
    ? computePngReceiptLayout(model, (t) => ctx.measureText(t).width)
    : computePngReceiptLayout(model);
  // SISP-128: grow the canvas to the layout BEFORE rendering when a
  // history block extended it (resizing resets the context; the render
  // below re-sets every style per command, so nothing is lost).
  if (canvas.width !== layout.width || canvas.height !== layout.height) {
    canvas.width = layout.width;
    canvas.height = layout.height;
  }
  renderPngReceipt(ctx, layout);
  const dataUrl = typeof canvas.toDataURL === 'function' ? canvas.toDataURL(PNG_RECEIPT_MIME) : '';
  let blob = null;
  if (typeof canvas.toBlob === 'function') {
    blob = await new Promise((resolve) => {
      try { canvas.toBlob((b) => resolve(b || null), PNG_RECEIPT_MIME); }
      catch { resolve(null); }
    });
  }
  return {
    model, layout, canvas, blob, dataUrl,
    width: layout.width, height: layout.height,
    mime: PNG_RECEIPT_MIME, filename: pngReceiptFilename(model),
  };
}

/**
 * 1-tap share: navigator.share with the PNG file when the platform
 * supports it (mobile/Capacitor -> WhatsApp target chooser), otherwise a
 * 1-click download fallback. Returns 'shared' or 'downloaded'. `refs`
 * injects navigator/document for tests; defaults to the real globals.
 */
export async function shareOrDownloadPng(png, refs = {}) {
  const nav = refs.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
  const doc = refs.document ?? (typeof document !== 'undefined' ? document : null);
  const filename = png.filename || 'receipt.png';
  if (png.blob && nav?.canShare && nav.share) {
    try {
      const FileCtor = refs.File ?? (typeof File !== 'undefined' ? File : null);
      if (FileCtor) {
        const file = new FileCtor([png.blob], filename, { type: PNG_RECEIPT_MIME });
        if (nav.canShare({ files: [file] })) {
          await nav.share({ files: [file] });
          return 'shared';
        }
      }
    } catch { /* fall through to download */ }
  }
  if (!doc) throw new Error('Download is not available here.');
  const url = png.dataUrl || '';
  if (!url) throw new Error('No PNG data available to download.');
  const anchor = doc.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  if (doc.body?.appendChild) {
    doc.body.appendChild(anchor);
    anchor.click();
    doc.body.removeChild(anchor);
  } else {
    anchor.click();
  }
  return 'downloaded';
}
