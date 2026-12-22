// Plan 449 — Quick Collect payment for a second connection from
// the same screen: after the first connection's payment, offer the
// customer's other connection with its dues, recordable in the same
// pass — one counter visit, two payments, two honest receipts.
//
// What already exists, and what this plan does NOT rebuild: the
// two-connection combined view (Plan 127) already lists each
// connection's dues and their combined total from caller-supplied
// rows, and the second-connection link record (Plan 230) already
// names a customer's two connections for billing presentation and
// collection. Neither one records a payment, and Quick Collect
// itself has no second-connection step at all: today the operator
// must leave the success screen and start a whole new visit for
// the second connection. This module adds only the missing piece:
// the step itself — which connection is the other one, what amount
// to suggest for it, and the running total of the two payments
// together — as a pure view over caller-supplied data. It records
// nothing: the wiring records the second payment through the
// existing save path, and the step never changes any bill, payment
// total, connection, or link record by itself.
//
// The other connection comes from the customer's active link
// record, supplied by the caller: the first payment names no
// connection (Quick Collect payments never have), so the first
// connection is the link's primary one and the other is the
// linked one. When a first payment does name one of the two, the
// other is the remaining one. A customer with no active link, or
// a link that names the same connection twice, offers no step.
//
// The suggested amount is the customer's remaining dues after the
// first payment — every open bill's remaining balance plus unpaid
// manual baqaya, the same figure the still-owes line shows — and
// deliberately NOT a per-connection figure: the app stores no
// per-connection bills, so no per-connection dues exist to read,
// and this module never invents one. The operator types the second
// connection's actual figure when it differs from the suggestion;
// the suggestion is only the starting amount. The two payments
// together are shown as one total, so the operator checks them
// against what the customer paid before recording the second.
//
// The module is standalone: it reads no storage, no clock, and no
// page, takes no other module, and never mutates an input. Every
// figure comes from the caller: the link list, the first payment,
// and the remaining dues. A figure that is not a number is "not a
// number", never zero.

const SECOND_CONNECTION_NAME_CAP = 60;
const SECOND_CONNECTION_METHOD_CAP = 40;

const SECOND_BIDI = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0640]/g;
const SECOND_PLACEHOLDERS = new Set(['', '—', '–', '-', 'n/a', 'na', 'n.a', 'null', 'undefined', 'none', 'not set', 'not recorded', 'unknown', 'نامعلوم', 'معلوم نہیں']);
function cleanSecondConnectionText(value) {
  return typeof value === 'string'
    ? value.replace(SECOND_BIDI, '').trim().replace(/\s+/g, ' ')
    : '';
}
function foldSecondKey(value) {
  return cleanSecondConnectionText(typeof value === 'string' ? value : String(value ?? '')).toLowerCase()
    .replace(/[\u00ad\u061c]/g, '')
    .replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9')
    .replace(/\u0629/g, '\u06c1').replace(/\u0649/g, '\u06cc')
    .replace(/[.!؟:：۔]+$/g, '').trim();
}
function secondIsPlaceholder(value) {
  const clean = foldSecondKey(value);
  if (SECOND_PLACEHOLDERS.has(clean)) return true;
  // A compound placeholder (N/A / نامعلوم) is still no value.
  const parts = (clean.includes(' / ') ? clean.split(/\s+\/\s+|\s+-\s+/) : clean.split(/\s*\/\s*|\s+-\s+/)).filter(Boolean);
  return parts.length > 1 && parts.every((part) => SECOND_PLACEHOLDERS.has(part));
}
function secondFlagTrue(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', 'y', 'voided', 'void', 'archived', 'deleted', 'cancelled', 'cancel', 'ہاں', 'جی ہاں', 'منسوخ', 'بند'].includes(foldSecondKey(value));
}
function safeSecondGet(record, key) {
  try { return record?.[key]; } catch { return undefined; }
}
// Alternate keys are read past a throwing or absent primary.
function safeSecondAny(record, keys) {
  for (const key of keys) { const v = safeSecondGet(record, key); if (v !== undefined) return v; }
  return undefined;
}
function foldSecondDigits(value) {
  return String(value ?? '').normalize('NFKC').replace(/\u0640/g, '')
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة|ه/g, 'ہ')
    .replace(/([0-9])\uFE0F?\u20E3/g, '$1')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09E6))
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.');
}
// Space grouping is validated western/lakh exactly like comma
// grouping; a damaged grouping never merges its digits. A lakh /
// hazar word figure reads whole, a glued suffix refuses.
function normalizeSecondFigureText(text) {
  const word = /^(-?\d+(?:\.\d+)?|ڈیڑھ)\s+(lakhs?|lac|لاکھ|hazar|ہزار|thousands?)$/i.exec(text);
  if (word) {
    const mult = /lakh|lac|لاکھ/i.test(word[2]) ? 100000 : 1000;
    const value = (word[1] === 'ڈیڑھ' ? 1.5 : Number(word[1])) * mult;
    return Number.isFinite(value) ? String(value) : null;
  }
  if (/^-?\d[\d ]*$/.test(text) && text.includes(' ')) {
    if (!/^-?(\d{1,3}( \d{3})+|\d{1,2}( \d{2})* \d{3})$/.test(text)) return null;
    return text.replace(/ /g, ',');
  }
  return text;
}
function stripSecondCurrency(text) {
  let out = text.trim();
  for (let i = 0; i < 3; i += 1) {
    out = out.replace(/^(?:rs[:.]?|pkr|روپے|روپیہ)\s*:?\s*/i, '');
    out = out.replace(/\s*(?:rs\.?|pkr|روپے|روپیہ|\/-)\s*:?\s*$/i, '').trim();
  }
  return out.trim();
}
function strictSecondMoneyText(value) {
  if (typeof value !== 'string') return null;
  const raw = stripSecondCurrency(foldSecondDigits(value.replace(SECOND_BIDI, '')).trim());
  const text = normalizeSecondFigureText(raw);
  if (text === null || !/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/.test(text)) return null;
  return Number(text.replace(/,/g, ''));
}
function strictSecondCents(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = foldSecondDigits(value.replace(SECOND_BIDI, '')).trim();
  const text = normalizeSecondFigureText(raw);
  if (text === null || !/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})$/.test(text)) return null;
  const cents = Number(text.replace(/,/g, ''));
  return Number.isSafeInteger(cents) ? cents : null;
}

function foldSecondConnectionId(value) {
  // Prefixed ids fold across separator and leading zeros, so
  // CUST-013 and cust_13 name the same customer/connection.
  return foldSecondKey(foldSecondDigits(cleanSecondConnectionText(typeof value === 'string' ? value : String(value ?? ''))).replace(/^#+/, ''))
    .replace(/[-_\s]+/g, '')
    .replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, ''));
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `amountCents` integer is used as-is, while a plain `amount` is
 * always rupees and converts exactly once (×100). Anything else is null.
 */
export function secondConnectionAmountCents(value) {
  if (!value || typeof value !== 'object') return null;
  const centsField = strictSecondCents(safeSecondAny(value, ['amountCents', 'amount_cents']));
  if (centsField !== null) return centsField;
  const amount = safeSecondGet(value, 'amount');
  if (typeof amount === 'number' && Number.isFinite(amount)) {
    const cents = Math.round(amount * 100);
    // A sub-cent figure is damaged, never rounded into real money.
    return Number.isSafeInteger(cents) && Math.abs(amount * 100 - cents) < 1e-9 ? cents : null;
  }
  const parsed = strictSecondMoneyText(amount);
  if (parsed !== null && Number.isFinite(parsed)) {
    const cents = Math.round(parsed * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  return null;
}

// A figure counts only when it is a finite number: null, undefined,
// an empty string, or a boolean is "not a number", never zero — a
// null figure must never invent a zero dues, and a boolean must
// never read as one rupee.
export function secondConnectionFigure(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const raw = stripSecondCurrency(foldSecondDigits(value.replace(SECOND_BIDI, '')).trim());
  const text = normalizeSecondFigureText(raw);
  if (text === null || !/^-?(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(text)) return null;
  const parsed = Number(text.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

/** A usable second amount, in whole cents, or null when it is not one. */
export function secondConnectionValidAmountCents(value) {
  const cents = secondConnectionAmountCents(value);
  if (cents === null || !Number.isInteger(cents) || cents <= 0) return null;
  return cents;
}

/** Format an amount the way the app shows money (min-0 decimals). */
export function formatSecondConnectionAmount(amount) {
  const figure = typeof amount === 'number' ? amount : strictSecondMoneyText(amount);
  if (typeof figure !== 'number' || !Number.isFinite(figure) || Math.abs(figure) > 999999999) return 'Not set';
  if (Math.abs(figure * 100 - Math.round(figure * 100)) >= 1e-9) return 'Not set';
  return `PKR ${Number(figure).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function cappedSecondConnectionText(value, cap) {
  let out = cleanSecondConnectionText(value).slice(0, cap);
  if (/[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1);
  return out.trim();
}

/**
 * The customer's active link record from a caller-supplied list,
 * or null: one active record per customer, matched on the folded
 * customer id, with no unlink date. A record that names the same
 * connection on both sides is not a link at all.
 */
export function secondConnectionActiveLink(links, customerId) {
  const wanted = foldSecondConnectionId(customerId);
  if (!wanted || secondIsPlaceholder(customerId) || !Array.isArray(links)) return null;
  let found = null;
  for (const raw of links) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const customer = safeSecondAny(raw, ['customer', 'customer_id', 'customerId']);
    if (foldSecondConnectionId(customer) !== wanted) continue;
    if (secondFlagTrue(safeSecondGet(raw, 'archived')) || secondFlagTrue(safeSecondGet(raw, 'deleted'))
      || secondFlagTrue(safeSecondGet(raw, 'cancelled')) || secondFlagTrue(safeSecondGet(raw, 'canceled'))) continue;
    const status = foldSecondKey(safeSecondGet(raw, 'status'));
    const state = foldSecondKey(safeSecondGet(raw, 'state'));
    if (['unlinked', 'inactive', 'archived', 'deleted', 'closed', 'cancelled', 'cancel', 'منسوخ', 'بند', 'حذف'].includes(status)
      || ['unlinked', 'inactive', 'archived', 'deleted', 'closed', 'cancelled', 'cancel', 'منسوخ', 'بند', 'حذف'].includes(state)) continue;
    // A placeholder unlink date records no unlink; a real one does.
    if (!secondIsPlaceholder(safeSecondAny(raw, ['dateUnlinked', 'date_unlinked']))) continue;
    const primary = cappedSecondConnectionText(safeSecondAny(raw, ['primaryConnection', 'primary_connection']), SECOND_CONNECTION_NAME_CAP);
    const linked = cappedSecondConnectionText(safeSecondAny(raw, ['linkedConnection', 'linked_connection']), SECOND_CONNECTION_NAME_CAP);
    if (!primary || !linked || secondIsPlaceholder(primary) || secondIsPlaceholder(linked)) continue;
    if (foldSecondConnectionId(primary) === foldSecondConnectionId(linked)) continue;
    const candidate = { customer: cleanSecondConnectionText(customer), primaryConnection: primary, linkedConnection: linked };
    if (found && (foldSecondConnectionId(found.primaryConnection) !== foldSecondConnectionId(primary)
      || foldSecondConnectionId(found.linkedConnection) !== foldSecondConnectionId(linked))) return null;
    found = found || candidate;
  }
  return found;
}

/**
 * The second-connection step for one just-saved first payment, or
 * null when there is no step to offer: no active link for the
 * customer, a link that names the same connection twice, no usable
 * first payment, or nothing still owed for the second connection.
 * The first payment names no connection on an ordinary Quick
 * Collect save, so the first connection is the link's primary one
 * and the other is the linked one; a first payment that does name
 * one of the two makes the other one the second.
 *
 * @param {Object} input - { links, customerId, firstPayment, remainingDuesCents }.
 * @param {Array} input.links - caller-supplied link records.
 * @param {string} input.customerId - the customer just paid.
 * @param {Object} input.firstPayment - { connection, amountCents, method }.
 * @param {number} input.remainingDuesCents - dues left after the first payment, in cents.
 * @returns {Object|null} { customerId, firstConnection, secondConnection, firstPaymentCents, suggestedCents, method }.
 */
export function secondConnectionStep(input = {}) {
  const links = safeSecondGet(input, 'links');
  const customerId = safeSecondAny(input, ['customerId', 'customer_id']);
  const firstPayment = safeSecondAny(input, ['firstPayment', 'first_payment']);
  const remainingDuesCents = safeSecondAny(input, ['remainingDuesCents', 'remaining_dues_cents']);
  const link = secondConnectionActiveLink(links, customerId);
  if (!link) return null;
  if (firstPayment && typeof firstPayment === 'object'
    && (secondFlagTrue(safeSecondGet(firstPayment, 'voided')) || secondFlagTrue(safeSecondGet(firstPayment, 'archived'))
      || secondFlagTrue(safeSecondGet(firstPayment, 'deleted')) || secondFlagTrue(safeSecondGet(firstPayment, 'isReversal'))
      || secondFlagTrue(safeSecondGet(firstPayment, 'cancelled')) || secondFlagTrue(safeSecondGet(firstPayment, 'canceled'))
      || ['voided', 'cancelled', 'cancel', 'منسوخ', 'حذف', 'بند'].includes(foldSecondKey(safeSecondGet(firstPayment, 'status')))
      || ['voided', 'cancelled', 'cancel', 'منسوخ', 'حذف', 'بند'].includes(foldSecondKey(safeSecondGet(firstPayment, 'state')))
      || (safeSecondGet(firstPayment, 'reversalLink') && typeof safeSecondGet(firstPayment, 'reversalLink') === 'object'))) return null;
  const firstCents = secondConnectionAmountCents(firstPayment);
  if (firstCents === null || firstCents <= 0) return null;
  const remaining = secondConnectionFigure(remainingDuesCents);
  if (remaining === null || remaining < 1 || !Number.isSafeInteger(Math.floor(remaining))) return null;
  const firstConnectionName = foldSecondConnectionId(safeSecondAny(firstPayment, ['connection', 'connection_name', 'connectionName']));
  let firstConnection = link.primaryConnection;
  let secondConnection = link.linkedConnection;
  if (firstConnectionName !== '') {
    if (firstConnectionName === foldSecondConnectionId(link.primaryConnection)) {
      firstConnection = link.primaryConnection;
      secondConnection = link.linkedConnection;
    } else if (firstConnectionName === foldSecondConnectionId(link.linkedConnection)) {
      firstConnection = link.linkedConnection;
      secondConnection = link.primaryConnection;
    } else {
      // A named connection that is neither side of the link is not
      // guessed into the primary: offering the wrong second
      // connection would record against the wrong place.
      return null;
    }
  }
  return {
    customerId: cleanSecondConnectionText(customerId),
    firstConnection,
    secondConnection,
    firstPaymentCents: firstCents,
    suggestedCents: Math.max(1, Math.floor(remaining)),
    method: secondIsPlaceholder(safeSecondAny(firstPayment, ['method', 'payment_method'])) ? '' : cappedSecondConnectionText(safeSecondAny(firstPayment, ['method', 'payment_method']), SECOND_CONNECTION_METHOD_CAP),
  };
}

/**
 * The two payments together, in whole cents, or null when either
 * figure is unusable — the check that the pair matches what the
 * customer paid in this visit.
 */
export function secondConnectionTotalCents(firstPaymentCents, secondAmountCents) {
  const first = strictSecondCents(firstPaymentCents);
  const second = strictSecondCents(secondAmountCents);
  if (first === null || second === null) return null;
  if (first <= 0 || second <= 0) return null;
  const total = first + second;
  return Number.isSafeInteger(total) ? total : null;
}

// The step as one plain-text line, for the screen-reader
// announcement and for tests: first connection paid, second
// connection amount, and the total of the two together. An
// unusable second amount falls back to the suggested amount, so
// the line always shows the pair the operator is about to record.
export function secondConnectionSummaryText(step, secondAmountCents) {
  if (!step || typeof step !== 'object') return '';
  const firstName = cleanSecondConnectionText(safeSecondAny(step, ['firstConnection', 'first_connection']));
  const secondName = cleanSecondConnectionText(safeSecondAny(step, ['secondConnection', 'second_connection']));
  if (!firstName || !secondName || secondIsPlaceholder(firstName) || secondIsPlaceholder(secondName)) return '';
  const typedSecond = strictSecondCents(secondAmountCents);
  const suggested = strictSecondCents(safeSecondAny(step, ['suggestedCents', 'suggested_cents']));
  const shownSecondCents = typedSecond !== null && typedSecond > 0 ? typedSecond : suggested;
  const firstCents = strictSecondCents(safeSecondAny(step, ['firstPaymentCents', 'first_payment_cents']));
  const totalCents = secondConnectionTotalCents(firstCents, shownSecondCents);
  if (totalCents === null) return '';
  return `${firstName} ${formatSecondConnectionAmount(firstCents / 100)} paid · ${secondName} ${formatSecondConnectionAmount(shownSecondCents / 100)} → Total paid ${formatSecondConnectionAmount(totalCents / 100)}`;
}

/** Escapes HTML characters for safe template string interpolation. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

/**
 * The step markup: the other connection by name, the suggested
 * amount (the customer's remaining dues — editable), the method
 * the second payment will reuse, the running total of the two
 * payments, and Record / Skip. Every value is escaped, so a
 * connection name typed on a link record can never break out of
 * the step. An unusable step renders nothing.
 */
export function secondConnectionStepHtml(step) {
  if (!step || typeof step !== 'object') return '';
  const secondName = cleanSecondConnectionText(safeSecondGet(step, 'secondConnection'));
  const firstName = cleanSecondConnectionText(safeSecondGet(step, 'firstConnection'));
  if (!secondName || !firstName || secondIsPlaceholder(secondName) || secondIsPlaceholder(firstName)) return '';
  const suggestedCents = strictSecondCents(safeSecondGet(step, 'suggestedCents'));
  const suggested = suggestedCents !== null && suggestedCents > 0 ? suggestedCents / 100 : null;
  if (suggested === null) return '';
  const total = secondConnectionSummaryText(step, suggestedCents);
  const rawMethod = safeSecondGet(step, 'method');
  const method = secondIsPlaceholder(rawMethod) ? '' : cleanSecondConnectionText(rawMethod);
  const methodLine = method !== ''
    ? `<p class="scc-method">Method: ${escapeHtml(method)} (same as the first payment)</p>`
    : '';
  return `<p class="scc-title"><strong>Second connection — ${escapeHtml(secondName)}</strong></p>`
    + `<p class="scc-dues">Still owed ${formatSecondConnectionAmount(suggested)} — suggested for ${escapeHtml(secondName)}. Change the amount when the second connection owes something else.</p>`
    + `<label class="field-label" for="sccSecondConnectionAmount">Amount for ${escapeHtml(secondName)}</label>`
    + `<input id="sccSecondConnectionAmount" class="scc-amount" type="number" min="0.01" step="0.01" inputmode="decimal" value="${suggested.toFixed(2)}">`
    + methodLine
    + `<p id="sccSecondConnectionTotal" class="scc-total" aria-live="polite">${escapeHtml(total)}</p>`
    + `<button id="sccSecondConnectionRecord" type="button" class="primary-button scc-record-button">Record second payment</button> `
    + `<button id="sccSecondConnectionDismiss" type="button" class="secondary-button">Skip</button>`;
}
