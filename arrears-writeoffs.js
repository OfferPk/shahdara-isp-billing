// Plan 115 (Plan 101-202) — Arrears write-off record (not deletion).
//
// Arrears that will never be collected linger as live dues forever,
// distorting the dues picture, while deleting them would falsify
// the books. This module is the honest middle: a write-off is a
// separate ledger entry that names the bills written off, the
// amount, the reason, the approver, and the date. The bills stay
// in history, marked as written off, and no bill, payment, or past
// total is ever deleted or edited.
//
// What already existed, checked first:
//   - The owner-approval record (Plan 110) is the approval path.
//     A write-off carries its approval id as text only; this
//     module never opens that record and never changes it.
//   - Collection lists, dues views, and bills themselves live
//     elsewhere. This module only answers which bills are written
//     off and what the live figure is once they are set aside, so
//     the live-dues total can be reconciled with and without the
//     write-offs on the same fixture.
//
// The fences, stated plainly:
//   - A write-off is refused outright when it is half-formed: no
//     id, no customer, no bills, a bill line without an id or a
//     positive amount, a blank reason, no approver, no approval
//     id, or an impossible date. Unknown fields are dropped, so a
//     write-off can never grow a payment, bill, or price field.
//   - A write-off requires owner approval and a reason: the
//     approval id and the approver are both mandatory, and the
//     reason is mandatory. A record without any of them is not a
//     write-off, it is a note, and it is refused.
//   - One bill is written off once: a second write-off naming a
//     bill already named by an earlier write-off is refused with
//     the list exactly unchanged, so no amount is ever counted
//     twice.
//   - A write-off is never edited and never removed: an id already
//     recorded is never rewritten — an identical re-save leaves
//     the list unchanged, and different figures under the same id
//     are refused. There is deliberately no edit function and no
//     remove function; a write-off is ledger evidence, not a draft.
//   - Written-off amounts are shown separately from live dues:
//     `reconcileDues` proves, on caller-supplied bills, that live
//     dues plus written-off amounts equal the bills' total, and
//     names plainly anything that does not reconcile — a write-off
//     for a bill not in the list (unmatched), or a write-off
//     larger than its bill (excess). Nothing is silently corrected.
//   - Money is integer cents. A `*Cents` integer is used as-is;
//     a plain amount is rupees and converts exactly once (x100),
//     so a stored record re-read through the normaliser never
//     inflates a hundredfold.
//   - Dates are strict YYYY-MM-DD calendar dates (2026-02-30 is
//     not a date). The module never reads storage, the DOM, the
//     clock, or the network, and it imports nothing.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

// Bracket/quoted wrapper around a whole identity, date or label
// ([C1]., "(2026-12-01)") is paste wrapping, not part of the
// record; unwrap paired wrappers only, never a bracket amount.
function unwrapBracket(text) {
  let t = String(text ?? '').trim();
  for (let i = 0; i < 3; i++) {
    const u = t.replace(/([)\]}"'\u201d\u2019])\.+$/, '$1');
    const m = /^([([{"'\u201c\u2018])([\s\S]*)([)\]}"'\u201d\u2019])$/.exec(u);
    if (!m) break;
    const pairs = { '[': ']', '(': ')', '{': '}', '"': '"', "'": "'", '\u201c': '\u201d', '\u2018': '\u2019' };
    if (pairs[m[1]] !== m[3]) break;
    t = m[2].trim();
  }
  return t;
}
function labelView(value) { return unwrapBracket(value); }
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  // Currency words (Rs. 1,000 / 1000 PKR), a leading +, the Arabic
  // decimal separator (١٠٠٫٥٠) and the unicode minus are the same
  // money typed another way; grouping rules below still refuse
  // malformed figures (Rs. 1,0,000) outright.
  const text = foldDigits(stripBidi(value.normalize('NFKC'))).trim().replace(/\u066c/g, ',').replace(/\u066b/g, '.').replace(/\u2212/g, '-')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*$/i, '').replace(/\s*\/-\s*$/, '')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*$/i, '')
    .replace(/^(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*[:\uff1a]?\s*/i, '').replace(/^\+(?=\d)/, '');
  // Western (1,000,000) and lakh (10,00,000) grouping both read;
  // a malformed grouping (1,0,000) is corrupt, never guessed.
  const grouped = /^-?(?:\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(text);
  const plain = /^-?\d+(\.\d+)?$/.test(text);
  if (!grouped && !plain) return null;
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 && (negative || n >= 0) ? n : null;
}


function canonicalDateText(value) {
  if (typeof value !== 'string') return '';
  const folded = unwrapBracket(foldDigits(stripBidi(value.normalize('NFKC')).trim()));
  // Dot dates and a single-digit month/day (2026-1-5) are the same
  // year-first calendar date; day-first (31-10-2026) stays refused.
  const dm = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})([\s\S]*)$/.exec(folded);
  if (!dm) return '';
  const datePart = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
  if (dm[4]) {
    const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(dm[4]);
    if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return '';
  }
  const match = DATE_RE.exec(datePart);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? datePart : '';
}
export function validWriteOffDate(value) {
  return canonicalDateText(value) !== '';
}

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return stripBidi(value.normalize('NFKC')).trim();
}
// Identity fields are never truncated (a sliced id could collide
// with another record); an overlong identity refuses the record.
// Display text is capped so one pasted essay cannot bloat every
// summary, HTML row and CSV export that carries the record.
const MAX_IDENTITY = 128;
const MAX_DISPLAY = 500;
const PLACEHOLDERS = new Set(['n/a', 'na', 'n.a.', 'unknown', 'tbd', '-', '--', 'null', 'undefined', 'none', 'nil', '?', 'not set', 'not recorded', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholderText(text) {
  // Punctuated placeholders ((unknown), unknown!, [n/a], نامعلوم۔,
  // not-set, n / a) are the same placeholder wearing punctuation;
  // strip the wrapping before the set lookup so none slips through
  // as a real name, reason or identity.
  const cleaned = text.replace(/\u0640/g, '').toLowerCase().replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ');
  if (PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'))) return true;
  // Compound placeholder (null/unknown, n/a - none, نامعلوم / معلوم نہیں):
  // every part is a placeholder, so the whole is one too. A real
  // Urdu reason has real words and never matches.
  const parts = cleaned.replace(/n\/a/g, '\u0001').split(/[\s\/|,;]+/).filter(Boolean);
  const singles = new Set(['\u0001', 'na', 'unknown', 'tbd', 'null', 'undefined', 'none', 'nil', '?', 'not', 'set', 'recorded', 'نامعلوم', 'معلوم', 'نہیں']);
  return parts.length > 1 && parts.every((p) => singles.has(p));
}
function safeGet(obj, key) { try { return obj?.[key]; } catch { return undefined; } }
// Fallback-field rescue: a record saved under a sibling field name
// (customer for customerId, billMonth for month) is the same record;
// first usable value wins, a corrupt money field never falls back.
function firstClean(record, keys, cleaner) {
  for (const k of keys) { const v = cleaner(safeGet(record, k)); if (v) return v; }
  return '';
}
function firstPresentKey(record, keys) {
  return keys.find((k) => { const v = safeGet(record, k); return v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === ''); });
}

// Matching key only: stored spelling is never rewritten, but case,
// tatweel and a trailing dot cannot split one record into two.
function idKey(text) { return text.replace(/\u0640/g, '').replace(/\.+$/, '').toLowerCase(); }
function isPlaceholder(text) { return isPlaceholderText(text); }
function cleanIdentity(value) {
  // A float/unsafe numeric identity has already lost its exact
  // digits; String() would invent a colliding id.
  if (typeof value === 'number' && (!Number.isSafeInteger(value))) return '';
  const raw = unwrapBracket(cleanText(value));
  // Control characters inside an identity (newline, NUL, tab) make
  // it a different record in every export and lookup; refuse it.
  // Display text keeps its pinned CR handling in CSV quoting.
  if (/[\u0000-\u001F\u007F]/.test(raw)) return '';
  // Urdu/Arabic digits fold and repeated spaces collapse, so the
  // same identity typed two ways is one record, never two.
  const text = foldDigits(raw).replace(/\u0640/g, '').replace(/ {2,}/g, ' ');
  if (!text || isPlaceholder(text) || text.length > MAX_IDENTITY) return '';
  // A purely numeric identity is canonical: 01 and 1 (and the
  // Urdu-digit spelling) are the same bill/customer, so a bill
  // can never be written off twice under a leading zero.
  if (/^\d+$/.test(text)) return text.replace(/^0+(?=\d)/, '');
  return text;
}
function cleanDisplay(value) {
  const text = cleanText(value);
  // Placeholder display text (unknown/TBD/n/a) is blank, so the
  // customer id shows instead of a fake name, and a placeholder
  // reason/approver refuses the record like a blank one.
  if (isPlaceholder(text)) return '';
  const capped = text.slice(0, MAX_DISPLAY);
  // Never leave a lone high surrogate at the cap boundary.
  return /[\uD800-\uDBFF]$/.test(capped) ? capped.slice(0, -1) : capped;
}
function cleanDate(value) {
  return canonicalDateText(typeof value === 'string' ? value : '');
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `*Cents` integer is used as-is, while a plain amount is always
 * rupees and converts exactly once (x100). Anything else is null.
 */
export function writeOffAmountCents(record, centsKey, plainKey) {
  if (!record || typeof record !== 'object') return null;
  const rawCents = safeGet(record, centsKey);
  const centsPresent = rawCents !== undefined && rawCents !== null
    && !(typeof rawCents === 'string' && rawCents.trim() === '');
  if (centsPresent) {
    // A present-but-corrupt cents figure (fractional, boolean, hex,
    // junk text) refuses outright: falling back to the rupees field
    // would silently book a different amount than the stored record
    // claims. Only an absent/blank cents field may use rupees.
    const centsValue = plainNumber(rawCents, { negative: true });
    return centsValue !== null && Number.isInteger(centsValue) ? centsValue : null;
  }
  const plain = plainNumber(safeGet(record, plainKey), { negative: true });
  if (plain === null) return null;
  // A sub-cent plain amount (Rs. 1.005) has no exact cent figure;
  // rounding it would book a different amount than was written.
  const exact = plain * 100;
  return Math.abs(exact - Math.round(exact)) < 1e-6 ? Math.round(exact) : null;
}

function normalizeWriteOffBill(line) {
  if (!line || typeof line !== 'object') return null;
  const billId = firstClean(line, ['billId', 'id', 'bill_id'], cleanIdentity);
  if (!billId) return null;
  const amountCents = writeOffAmountCents(line, firstPresentKey(line, ['amountCents', 'balanceCents']) ?? 'amountCents',
    firstPresentKey(line, ['amount', 'balanceDue', 'dueAmount', 'balance']) ?? 'amount');
  if (amountCents === null || amountCents <= 0) return null;
  return { billId, amountCents };
}

export function normalizeWriteOff(record) {
  if (!record || typeof record !== 'object') return null;
  // A deleted/cancelled write-off record is not ledger evidence;
  // counting it would clear live dues with a withdrawn entry.
  if (isGoneRecord(record)) return null;
  const id = firstClean(record, ['id', 'writeOffId'], cleanIdentity);
  const customerId = firstClean(record, ['customerId', 'customer', 'customer_id'], cleanIdentity);
  const reason = firstClean(record, ['reason', 'writeOffReason'], cleanDisplay);
  const approver = firstClean(record, ['approver', 'approvedBy'], cleanDisplay);
  const approvalId = firstClean(record, ['approvalId', 'approval_id', 'approval'], cleanIdentity);
  if (!id || !customerId || !reason || !approver || !approvalId) return null;
  const writeOffDate = firstClean(record, ['writeOffDate', 'date', 'writtenOffAt'], cleanDate);
  if (!writeOffDate) return null;
  // A write-off naming thousands of bills, or a total beyond exact
  // integer cents, is corrupt input, not a ledger entry.
  const rawBills = safeGet(record, 'bills');
  if (!Array.isArray(rawBills) || rawBills.length === 0 || rawBills.length > 600) return null;
  const bills = [];
  const seen = new Set();
  for (const line of rawBills) {
    const normalized = normalizeWriteOffBill(line);
    if (!normalized) return null;
    if (seen.has(idKey(normalized.billId))) return null;
    seen.add(idKey(normalized.billId));
    bills.push(normalized);
  }
  const amountCents = bills.reduce((sum, b) => sum + b.amountCents, 0);
  if (!Number.isSafeInteger(amountCents)) return null;
  return {
    id,
    customerId,
    customerName: firstClean(record, ['customerName', 'name'], cleanDisplay),
    bills,
    amountCents,
    reason,
    approver,
    approvalId,
    writeOffDate,
  };
}

export function normalizeWriteOffList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const takenBills = new Set();
  for (const item of list) {
    const normalized = normalizeWriteOff(item);
    if (!normalized || seenIds.has(idKey(normalized.id))) continue;
    // A stored list re-read must obey the same one-bill-once fence
    // as upsert: a later record naming a taken bill would double
    // count its amount in every total.
    if (normalized.bills.some((b) => takenBills.has(idKey(b.billId)))) continue;
    seenIds.add(idKey(normalized.id));
    for (const b of normalized.bills) takenBills.add(idKey(b.billId));
    out.push(normalized);
  }
  return out;
}

export function findWriteOff(list, id) {
  const clean = cleanIdentity(id);
  if (!clean) return null;
  return normalizeWriteOffList(list).find((w) => idKey(w.id) === idKey(clean)) ?? null;
}

export function writeOffsForCustomer(list, customerId) {
  const clean = cleanIdentity(customerId);
  if (!clean) return [];
  return normalizeWriteOffList(list).filter((w) => idKey(w.customerId) === idKey(clean));
}

export function writtenOffBillIds(list) {
  const ids = [];
  for (const w of normalizeWriteOffList(list)) {
    for (const b of w.bills) {
      if (!ids.includes(b.billId)) ids.push(b.billId);
    }
  }
  return ids;
}

export function isBillWrittenOff(list, billId) {
  const clean = cleanIdentity(billId);
  if (!clean) return false;
  return writtenOffBillIds(list).some((id) => idKey(id) === idKey(clean));
}

export function writeOffAmountForBill(list, billId) {
  const clean = cleanIdentity(billId);
  if (!clean) return 0;
  let total = 0;
  for (const w of normalizeWriteOffList(list)) {
    for (const b of w.bills) {
      if (idKey(b.billId) === idKey(clean)) total += b.amountCents;
    }
  }
  return total;
}

export function upsertWriteOff(list, record) {
  const current = normalizeWriteOffList(list);
  const normalized = normalizeWriteOff(record);
  if (!normalized) return current;
  const existing = current.find((w) => idKey(w.id) === idKey(normalized.id));
  if (existing) {
    // An id already recorded is never rewritten: an identical
    // re-save leaves the list unchanged, and different figures
    // under the same id are refused, never silently applied.
    return current;
  }
  // One bill is written off once: naming a bill an earlier
  // write-off already covers would count its amount twice.
  const taken = new Set(writtenOffBillIds(current).map(idKey));
  if (normalized.bills.some((b) => taken.has(idKey(b.billId)))) return current;
  return [...current, normalized];
}

function flagOn(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', 'ہاں', 'جی', 'جی ہاں', 'haan', '1'].includes(unwrapBracket(cleanText(value)).replace(/\u0640/g, '').toLowerCase().replace(/[.!,\u06d4]+$/, '')));
}
const GONE_STATUSES = ['deleted', 'cancelled', 'canceled', 'voided', 'void', 'trashed', 'removed', 'حذف', 'حذف-شدہ', 'منسوخ', 'منسوخ-شدہ'];
function goneStatusText(value) {
  // Compound/bracket/Urdu gone (deleted/archived, [deleted], حذف شدہ)
  // is gone in any part; a live word never hides it.
  return unwrapBracket(cleanText(value)).replace(/\u0640/g, '').toLowerCase()
    .split(/\s*[/|,;]\s*|\s+-\s+/)
    .some((part) => GONE_STATUSES.includes(part.trim().replace(/[\s_]+/g, '-').replace(/[.!,\u06d4]+$/, '')));
}
// Both fields are read: a live-looking status must never hide a
// deleted state behind it (and the other way round).
function isGoneRecord(record) {
  if (flagOn(safeGet(record, 'deleted')) || flagOn(safeGet(record, 'cancelled')) || flagOn(safeGet(record, 'canceled')) || flagOn(safeGet(record, 'isDeleted'))) return true;
  return goneStatusText(safeGet(record, 'status')) || goneStatusText(safeGet(record, 'state'));
}
// A deleted/cancelled bill is not a live due: it never enters the
// reconcile total or the collection list, and a write-off naming it
// reports as unmatched instead of quietly clearing live money.
function isGoneBill(bill) { return isGoneRecord(bill); }
function normalizeDueBill(bill) {
  if (!bill || typeof bill !== 'object' || isGoneBill(bill)) return null;
  const id = firstClean(bill, ['id', 'billId', 'bill_id'], cleanIdentity);
  if (!id) return null;
  const amountCents = writeOffAmountCents(bill, firstPresentKey(bill, ['amountCents', 'balanceCents']) ?? 'amountCents',
    firstPresentKey(bill, ['amount', 'balanceDue', 'balance']) ?? 'amount');
  if (amountCents === null || amountCents < 0) return null;
  return { id, customerId: firstClean(bill, ['customerId', 'customer'], cleanIdentity), amountCents };
}

/**
 * Live dues, proven against the bills themselves. On
 * caller-supplied bills: total = live + written-off, exactly,
 * when every write-off names a bill in the list and no write-off
 * exceeds its bill. Anything else is reported plainly instead of
 * forced to agree: `unmatched` (write-offs for bills not in the
 * list) and `excess` (write-off above its bill) are listed with
 * their amounts, and the live figure never goes negative.
 */
export function reconcileDues(bills, writeOffs) {
  const dueBills = [];
  const duplicateBills = [];
  if (Array.isArray(bills)) {
    const firstById = new Map();
    const goneById = new Map();
    for (const bill of bills) {
      if (bill && typeof bill === 'object' && isGoneBill(bill)) {
        // A gone row naming a live bill with different figures, or
        // a live row resurrecting a gone bill, is corrupt identity:
        // name it and never reconcile over it.
        const goneId = firstClean(bill, ['id', 'billId', 'bill_id'], cleanIdentity);
        const goneCents = writeOffAmountCents(bill, firstPresentKey(bill, ['amountCents', 'balanceCents']) ?? 'amountCents', firstPresentKey(bill, ['amount', 'balanceDue', 'balance']) ?? 'amount');
        if (goneId) {
          const live = firstById.get(idKey(goneId));
          if (live && goneCents !== null && live.amountCents !== goneCents) {
            duplicateBills.push({ billId: goneId, customerId: firstClean(bill, ['customerId', 'customer'], cleanIdentity), amountCents: goneCents });
          }
          if (!goneById.has(idKey(goneId))) goneById.set(idKey(goneId), goneCents);
        }
        continue;
      }
      const normalized = normalizeDueBill(bill);
      if (!normalized) continue;
      if (goneById.has(idKey(normalized.id))) {
        duplicateBills.push({ billId: normalized.id, customerId: normalized.customerId, amountCents: normalized.amountCents });
        continue;
      }
      const first = firstById.get(idKey(normalized.id));
      if (first) {
        // An identical repeat row counts once (pinned). A repeat
        // with a different amount or owner is corrupt identity:
        // keep the first, name the duplicate, never reconcile.
        if (first.amountCents !== normalized.amountCents || idKey(first.customerId) !== idKey(normalized.customerId)) {
          duplicateBills.push({ billId: normalized.id, customerId: normalized.customerId, amountCents: normalized.amountCents });
        }
        continue;
      }
      firstById.set(idKey(normalized.id), normalized);
      dueBills.push(normalized);
    }
  }
  const records = normalizeWriteOffList(writeOffs);
  const billById = new Map(dueBills.map((b) => [idKey(b.id), b]));
  const writtenByBill = new Map();
  const unmatched = [];
  for (const record of records) {
    for (const line of record.bills) {
      const bill = billById.get(idKey(line.billId));
      if (!bill) {
        unmatched.push({ billId: line.billId, amountCents: line.amountCents, writeOffId: record.id });
      } else {
        writtenByBill.set(idKey(line.billId), (writtenByBill.get(idKey(line.billId)) ?? 0) + line.amountCents);
      }
    }
  }
  const perBill = dueBills.map((bill) => {
    const written = Math.min(writtenByBill.get(idKey(bill.id)) ?? 0, bill.amountCents);
    const excess = (writtenByBill.get(idKey(bill.id)) ?? 0) - written;
    return {
      billId: bill.id,
      customerId: bill.customerId,
      totalCents: bill.amountCents,
      writtenOffCents: written,
      liveCents: bill.amountCents - written,
      excessCents: excess,
    };
  });
  const totalCents = perBill.reduce((sum, b) => sum + b.totalCents, 0);
  const writtenOffCents = perBill.reduce((sum, b) => sum + b.writtenOffCents, 0);
  const liveCents = perBill.reduce((sum, b) => sum + b.liveCents, 0);
  const excessCents = perBill.reduce((sum, b) => sum + b.excessCents, 0);
  const unmatchedCents = unmatched.reduce((sum, u) => sum + u.amountCents, 0);
  const recordedCents = records.reduce((sum, r) => sum + r.amountCents, 0);
  return {
    totalCents,
    writtenOffCents,
    liveCents,
    excessCents,
    unmatchedCents,
    recordedCents,
    // Totals past exact integer cents cannot prove equality: the
    // arithmetic itself has rounded, so never claim reconciles.
    reconciles: [totalCents, writtenOffCents, liveCents, excessCents, unmatchedCents, recordedCents].every((v) => Number.isSafeInteger(v))
      && totalCents === liveCents + writtenOffCents && excessCents === 0 && unmatchedCents === 0 && duplicateBills.length === 0,
    perBill,
    unmatched,
    duplicateBills,
  };
}

/**
 * The collection view of the same fixture: bills with a live
 * remainder, oldest first by id order as supplied. A fully
 * written-off bill never appears here; a partly written-off bill
 * appears with only its live remainder.
 */
export function liveCollectionList(bills, writeOffs) {
  const reconciled = reconcileDues(bills, writeOffs);
  return reconciled.perBill
    .filter((b) => b.liveCents > 0)
    .map((b) => ({ billId: b.billId, customerId: b.customerId, liveCents: b.liveCents, writtenOffCents: b.writtenOffCents }));
}

function formatRs(cents) {
  // Summary totals are integer cents and may pass the plain-money
  // input cap; a safe-integer cent total still prints exactly.
  const parsed = typeof cents === 'number' && Number.isSafeInteger(cents) ? cents : plainNumber(cents, { negative: true });
  // Fractional cents have no exact rupee figure; dash, never round.
  const value = parsed !== null && Number.isInteger(parsed) ? parsed : null;
  if (value === null) return 'Rs. —';
  const sign = value < 0 ? '-' : '';
  return `${sign}Rs. ${(Math.abs(value) / 100).toFixed(2)}`;
}

export function writeOffSummaryText(list) {
  const records = normalizeWriteOffList(list);
  if (records.length === 0) return 'No arrears written off yet.';
  const total = records.reduce((sum, r) => sum + r.amountCents, 0);
  const billCount = records.reduce((sum, r) => sum + r.bills.length, 0);
  return `${records.length} write-off${records.length === 1 ? '' : 's'} covering ${billCount} bill${billCount === 1 ? '' : 's'}; ${formatRs(total)} written off and shown separately from live dues.`;
}

export function reconcileDuesText(reconciled) {
  if (!reconciled || typeof reconciled !== 'object') return 'Dues not reconciled: no bills supplied.';
  // Getter-safe: a throwing accessor renders dashes, never crashes.
  reconciled = {
    totalCents: safeGet(reconciled, 'totalCents'), liveCents: safeGet(reconciled, 'liveCents'),
    writtenOffCents: safeGet(reconciled, 'writtenOffCents'), unmatchedCents: safeGet(reconciled, 'unmatchedCents'),
    excessCents: safeGet(reconciled, 'excessCents'), duplicateBills: safeGet(reconciled, 'duplicateBills'),
    reconciles: safeGet(reconciled, 'reconciles'),
  };
  const base = `Bills ${formatRs(reconciled.totalCents)} = live ${formatRs(reconciled.liveCents)} + written off ${formatRs(reconciled.writtenOffCents)}.`;
  // The sentence is recomputed from the figures, never trusted from
  // a stored flag: a corrupt object claiming reconciles:true while
  // its own numbers disagree must not print "Reconciles exactly".
  const figures = [reconciled.totalCents, reconciled.liveCents, reconciled.writtenOffCents,
    reconciled.unmatchedCents ?? 0, reconciled.excessCents ?? 0];
  const sound = figures.every((v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0);
  const duplicates = Array.isArray(reconciled.duplicateBills) ? reconciled.duplicateBills.length : 0;
  const truly = sound && reconciled.reconciles === true
    && reconciled.totalCents === reconciled.liveCents + reconciled.writtenOffCents
    && (reconciled.unmatchedCents ?? 0) === 0 && (reconciled.excessCents ?? 0) === 0 && duplicates === 0;
  if (truly) return `${base} Reconciles exactly.`;
  const parts = [];
  if (!sound) parts.push('figures are incomplete or corrupt');
  else if (reconciled.totalCents !== reconciled.liveCents + reconciled.writtenOffCents) parts.push('live plus written off does not equal the bills total');
  if (reconciled.unmatchedCents > 0) parts.push(`unmatched write-offs ${formatRs(reconciled.unmatchedCents)} (bills not in this list)`);
  if (reconciled.excessCents > 0) parts.push(`excess above bills ${formatRs(reconciled.excessCents)}`);
  if (duplicates > 0) parts.push(`${duplicates} duplicate bill row${duplicates === 1 ? '' : 's'} with different figures`);
  if (parts.length === 0) parts.push('the recorded figures do not agree');
  return `${base} Does not reconcile: ${parts.join('; ')}.`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function writeOffHtml(record) {
  const normalized = normalizeWriteOff(record);
  if (!normalized) return '<p>Write-off not recorded: its inputs are incomplete.</p>';
  const who = labelView(normalized.customerName) || normalized.customerId;
  const billsPart = normalized.bills.map((b) => `${escapeHtml(b.billId)} ${escapeHtml(formatRs(b.amountCents))}`).join(', ');
  return `<div>${escapeHtml(who)} · bills written off: ${billsPart} · total ${escapeHtml(formatRs(normalized.amountCents))} · reason: ${escapeHtml(labelView(normalized.reason))} · approved by ${escapeHtml(labelView(normalized.approver))} (approval ${escapeHtml(normalized.approvalId)}) · ${escapeHtml(normalized.writeOffDate)} · bills stay in history, marked written off</div>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@|%\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function writeOffCsv(list) {
  const records = normalizeWriteOffList(list);
  const header = 'id,customer,bills written off,total written off (Rs),reason,approver,approval id,date';
  const rows = records.map((r) => [
    r.id,
    labelView(r.customerName) || r.customerId,
    r.bills.map((b) => `${b.billId} ${formatRs(b.amountCents)}`).join('; '),
    (r.amountCents / 100).toFixed(2),
    labelView(r.reason),
    labelView(r.approver),
    r.approvalId,
    r.writeOffDate,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function writeOffFilename() {
  return 'arrears-writeoffs.csv';
}
