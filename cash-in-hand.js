// Plan 90 (Plan 1-100) — Collector cash-in-hand limit with a handover prompt.
//
// A collector can end up carrying a whole day's cash — or more, if a
// handover slips — with no agreed point at which the money must be
// handed over. This module answers one question only: "how much
// unhanded-over cash is the collector carrying right now, and has
// the operator-set limit been reached?" When it has, Field Mode
// shows a plain handover prompt with the amount held and the route
// to the handover screen (Plan S).
//
// Scope fence, stated plainly:
//   - This is a prompt only. It never locks collection, blocks a
//     payment, merges or deletes a payment, or changes any total.
//     The denomination count (Plan 4) still records what is actually
//     handed over; this module never touches it, and never reads or
//     writes any payment, handover, or denomination record itself:
//     the caller supplies every receipt and whether a handover is
//     recorded, and the module only validates, sums, and compares.
//   - It is import-free: it never reads storage, the clock, or the
//     network, and never mutates an input.
//   - Amounts are integer cents. A row carrying amountCents is used
//     as-is; a row carrying only a rupee amount converts once
//     (rounded to the nearest cent), so a stored record re-read
//     through the normaliser never inflates.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed). A voided row, an explicitly non-cash
//     row, or a row with no usable date or amount is dropped, never
//     counted on a guessed figure.
//   - The prompt appears exactly when the held cash reaches the
//     limit (equal counts as reached) and clears when a handover is
//     recorded for the day. A collector below the limit sees no
//     prompt. An unset, zero, negative, or non-numeric limit means
//     no limit is set, so no prompt ever shows — a limit of zero
//     would otherwise prompt on the first rupee.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits read as ASCII, so a
// figure or date typed on an Urdu keyboard works.

// Canonical fold for typed identifiers/figures: fullwidth ASCII
// (ｎｏｔｅ-１０００) reads as ASCII, and tatweel, soft-hyphen,
// zero-width and bidi-control marks never change what a value is.
function foldCanonical(value) {
  return String(value)
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

// A throwing getter is damaged input, never a crash.
function safeGet(object, key) {
  try { return object == null ? undefined : object[key]; } catch { return undefined; }
}

// Placeholder words are not a receipt id (they must never dedupe
// two different cash rows into one).
function isPlaceholderId(value) {
  const folded = foldCanonical(String(value ?? '')).trim().toLowerCase().replace(/[\s._-]+/g, '');
  return ['', 'na', 'n/a', 'unknown', 'none', 'null', 'nil', 'tbd', '?'].includes(folded);
}

function asciiDigits(value) {
  return foldCanonical(value)
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

// Plain decimal rupees to exact cents, or null. Hex, binary,
// exponent, boolean, array, and malformed comma grouping are
// never a different number; overflow past safe-integer cents is
// refused instead of rounding into a wrong held figure.
function decimalCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    value = String(value);
  }
  if (typeof value !== 'string') return null;
  const text = asciiDigits(value).trim();
  if (/\s/.test(text)) return null;
  const sign = text.startsWith('-') ? -1 : 1;
  const body = sign < 0 || text.startsWith('+') ? text.slice(1) : text;
  if (!/^(?:(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d*)?|\.\d+)$/.test(body)) return null;
  const plain = body.replace(/,/g, '');
  const dot = plain.indexOf('.');
  const whole = dot === -1 ? plain : plain.slice(0, dot) || '0';
  const fraction = dot === -1 ? '' : plain.slice(dot + 1);
  if (whole.length > 14) return null;
  let cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (fraction.length > 2 && fraction[2] >= '5') cents += 1;
  cents *= sign;
  // Absurd figure (> PKR 100,000,000) is damaged input.
  return Number.isSafeInteger(cents) && Math.abs(cents) <= 10000000000 ? cents : null;
}

// Integer cents from a number or a plain digit string (Urdu digits
// included), or null. A fractional cent figure is refused, never
// rounded into a guessed receipt.
function integerCents(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && Math.abs(value) <= 10000000000 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = asciiDigits(value).trim();
  if (!/^-?\d+$/.test(text) || text.replace('-', '').length > 15) return null;
  const cents = Number(text);
  return Number.isSafeInteger(cents) && Math.abs(cents) <= 10000000000 ? cents : null;
}

function text(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function escapeHtml(value) {
  return text(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  const s = text(value);
  // Spreadsheet formula cells (=, +, -, @, tab/CR led) are defused
  // with a leading apostrophe; CR quotes like LF. Fullwidth ＝
  // folds first, so it cannot slip past as a formula either.
  const folded = foldCanonical(s).trimStart();
  const safe = /^[=+@\t\r]/.test(folded) || /^-[^\d.]/.test(folded) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function formatCashCents(cents) {
  if (!Number.isFinite(cents) || Math.abs(cents) > Number.MAX_SAFE_INTEGER) return '—';
  if (Math.round(cents) === 0) return 'Rs. 0.00';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

export function validCashDate(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_RE.exec(asciiDigits(value).trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days;
}

function centsOf(row, centsField, rupeeField) {
  // A cents field that is present must itself be a usable integer;
  // a fractional, negative-guess, or overflow cents figure refuses
  // the row instead of silently falling back to another figure.
  const centsValue = safeGet(row, centsField);
  if (centsValue !== undefined && centsValue !== null && centsValue !== '') {
    return integerCents(centsValue);
  }
  return decimalCents(safeGet(row, rupeeField));
}

function methodOf(row) {
  const method = text(safeGet(row, 'method') || safeGet(row, 'channel') || safeGet(row, 'paymentMethod') || '');
  return foldCanonical(method).trim().toLowerCase().replace(/[\s_-]+/g, '');
}

// Normalise one cash receipt row for the held-cash sum. Returns null
// for rows that must never count: voided rows, explicitly non-cash
// rows (isCash false, or a method/channel that is not cash), and
// rows with no usable date or positive amount.
export function normalizeCashReceipt(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const flag = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', '1', 'on', 'y', 't'].includes(foldCanonical(v).trim().toLowerCase()));
  if (flag(safeGet(row, 'voided')) || flag(safeGet(row, 'deleted')) || flag(safeGet(row, 'archived'))
    || flag(safeGet(row, 'refunded')) || flag(safeGet(row, 'reversed'))) return null;
  const status = foldCanonical(text(safeGet(row, 'status'))).trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (['voided', 'void', 'cancelled', 'canceled', 'deleted', 'reversed', 'archived',
    'refunded', 'refund', 'bounced', 'failed', 'failure', 'inactive', 'chargeback', 'returned'].includes(status)) return null;
  const isCash = safeGet(row, 'isCash');
  if (isCash === false || isCash === 0
    || (typeof isCash === 'string' && ['false', 'no', '0', 'off', 'n', 'f'].includes(foldCanonical(isCash).trim().toLowerCase()))) return null;
  const method = methodOf(row);
  if (method !== '' && method !== 'cash') return null;
  const date = asciiDigits(text(safeGet(row, 'date')));
  if (!validCashDate(date)) return null;
  const amountCents = centsOf(row, 'amountCents', 'amount');
  if (amountCents === null || amountCents <= 0) return null;
  const rawId = text(safeGet(row, 'id') ?? safeGet(row, 'paymentId') ?? safeGet(row, 'receiptId') ?? '');
  return {
    id: isPlaceholderId(rawId) ? '' : rawId,
    date,
    customerId: text(safeGet(row, 'customerId') ?? safeGet(row, 'customer') ?? ''),
    customerName: text(safeGet(row, 'customerName') || safeGet(row, 'customer') || safeGet(row, 'paidBy') || '') || text(safeGet(row, 'customerId') ?? safeGet(row, 'customer') ?? ''),
    collector: text(safeGet(row, 'collectorName') || safeGet(row, 'shopName') || safeGet(row, 'paidBy') || safeGet(row, 'collector') || ''),
    amountCents,
  };
}

export function normalizeCashReceipts(list) {
  if (!Array.isArray(list)) return [];
  // The same payment supplied twice (same id/paymentId/receiptId)
  // counts once; rows with no id cannot be told apart and all count.
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const row = normalizeCashReceipt(safeGet(list, i));
    if (!row) continue;
    if (row.id !== '') {
      // Canonical id: PAY-1, pay-1 and fullwidth spellings count once.
      const key = foldCanonical(row.id).trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(row);
  }
  return out;
}

// The limit is operator-set. Only a positive limit counts; anything
// else means no limit is set and no prompt ever shows. Accepts
// limitCents directly, or a rupee figure under `limit`.
export function normalizeCashLimitSettings(raw) {
  const settings = { limitCents: null };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return settings;
  let cents = null;
  const limitCentsRaw = safeGet(raw, 'limitCents');
  const limitRaw = safeGet(raw, 'limit');
  if (limitCentsRaw !== undefined && limitCentsRaw !== null && limitCentsRaw !== '') {
    cents = integerCents(limitCentsRaw);
  } else if (limitRaw !== undefined && limitRaw !== null && limitRaw !== '') {
    cents = decimalCents(limitRaw);
  }
  // Only a positive whole-cent limit counts: a limit that rounds
  // to zero cents would prompt on no cash at all.
  if (cents !== null && cents > 0) settings.limitCents = cents;
  return settings;
}

function collectorMatches(row, collector) {
  const norm = (v) => foldCanonical(text(v)).replace(/\s+/g, ' ').trim().toLowerCase();
  const wanted = norm(collector);
  if (wanted === '' || wanted === 'all') return true;
  return norm(row.collector) === wanted;
}

// Sum the caller's receipts: the receipts since the last handover
// for one day and, optionally, one collector. When a handover is
// recorded for the day, the day's cash is covered, so the held
// figure is zero and the prompt clears.
function isRecorded(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', '1', 'on', 'y', 't'].includes(foldCanonical(value).trim().toLowerCase()));
}

export function sumCashInHand(receipts, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const date = safeGet(opts, 'date') ?? '';
  const collector = safeGet(opts, 'collector') ?? '';
  const handoverRecorded = safeGet(opts, 'handoverRecorded') ?? false;
  if (isRecorded(handoverRecorded)) return { heldCents: 0, receiptCount: 0, receipts: [] };
  const wantedDate = asciiDigits(text(date));
  const rows = normalizeCashReceipts(receipts).filter((row) => {
    if (wantedDate !== '' && row.date !== wantedDate) return false;
    return collectorMatches(row, collector);
  });
  return {
    heldCents: rows.reduce((sum, row) => Math.min(Number.MAX_SAFE_INTEGER, sum + row.amountCents), 0),
    receiptCount: rows.length,
    receipts: rows,
  };
}

// Full status for one day and collector: the held figure, the
// limit, and whether the handover prompt shows. The prompt shows
// exactly when the limit is set, no handover is recorded, and the
// held cash has reached the limit.
export function buildCashInHandStatus(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const receipts = safeGet(opts, 'receipts');
  const settings = safeGet(opts, 'settings');
  const handoverRecorded = safeGet(opts, 'handoverRecorded') ?? false;
  const date = safeGet(opts, 'date') ?? '';
  const collector = safeGet(opts, 'collector') ?? '';
  const cleanSettings = normalizeCashLimitSettings(settings);
  const sum = sumCashInHand(receipts, { date, collector, handoverRecorded });
  const limitCents = cleanSettings.limitCents;
  const limitSet = limitCents !== null;
  const prompt = limitSet && !isRecorded(handoverRecorded) && sum.heldCents >= limitCents;
  return {
    date: text(date),
    collector: text(collector),
    heldCents: sum.heldCents,
    receiptCount: sum.receiptCount,
    receipts: sum.receipts,
    limitCents,
    limitSet,
    handedOver: isRecorded(handoverRecorded),
    prompt,
    overByCents: prompt ? sum.heldCents - limitCents : 0,
  };
}

export function cashInHandSummaryText(status) {
  if (!status) return 'No cash-in-hand figure available.';
  if (status.handedOver) return 'Cash handed over — nothing held.';
  const held = `${formatCashCents(status.heldCents)} held across ${status.receiptCount} receipt${status.receiptCount === 1 ? '' : 's'}`;
  if (!status.limitSet) return `${held}. No cash-in-hand limit set yet, so no prompt shows.`;
  if (status.prompt) return `${held} — at or over the ${formatCashCents(status.limitCents)} limit. Hand over cash now.`;
  return `${held}, below the ${formatCashCents(status.limitCents)} limit. No prompt.`;
}

// The Field Mode prompt: plain words, the amount held, and the
// route to the handover screen. Empty unless the prompt shows, so a
// collector below the limit sees nothing.
export function cashInHandPromptHtml(status) {
  if (!status || !status.prompt) return '';
  return `<p class="cash-in-hand-prompt"><strong>Hand over cash now — ${escapeHtml(formatCashCents(status.heldCents))} held, at or over the ${escapeHtml(formatCashCents(status.limitCents))} limit.</strong> Use the route sheet's 'Hand over cash' step to open the cash handover screen. This prompt advises only; it never blocks a payment or changes a total.</p>`;
}

export function cashInHandReceiptsHtml(receipts) {
  const rows = normalizeCashReceipts(receipts);
  if (rows.length === 0) return '<p class="empty-state">No unhanded-over cash receipts for this day.</p>';
  // More-audit cleanup: the 4-column table has no CSS rule, so the name
  // crushed into 4 lines — re-emit as .payment-row cards (the profile
  // Recent Payments row pattern), zero new CSS.
  const items = rows.map((row) => `<li class="payment-row"><span class="payment-main"><strong>${escapeHtml(row.customerName || '—')}</strong><span class="payment-meta">${escapeHtml(row.date)} · ${escapeHtml(row.collector || '—')}</span></span><span class="payment-amount">${escapeHtml(formatCashCents(row.amountCents))}</span></li>`).join('');
  return `<ul class="payment-list">${items}</ul>`;
}

export function cashInHandCsv(receipts) {
  const rows = normalizeCashReceipts(receipts);
  const lines = ['date,customer,collector,amount'];
  for (const row of rows) {
    lines.push([row.date, row.customerName, row.collector, (row.amountCents / 100).toFixed(2)].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function cashInHandFilename() {
  return 'cash-in-hand.csv';
}
