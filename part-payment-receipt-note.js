// Plan 212 (Plan 203-350) — Part-payment receipt note (remaining balance shown).
//
// Plan 102's allocation rule says how a part-payment settles bills, and
// Plan 130's split payment says how one receipt splits across methods.
// What neither gives the customer is a written note ON the receipt
// itself: what was paid, which bills were settled in part or in full,
// and what still remains on each bill, in plain words. This module is
// that missing piece, and nothing more.
//
// What this module is NOT:
//   - It does not allocate anything. Plan 102's allocation records are
//     never opened, read, or rewritten here; the operator supplies the
//     per-bill paid figures, and this module only annotates them.
//   - It does not split across methods. Plan 130's split records are
//     never opened, read, or rewritten here.
//   - It never creates a payment, never changes a total, and never
//     issues a receipt number. A receipt number here is text only:
//     the receipt itself is never opened or rewritten, and recording
//     a note changes no bill, payment, customer, or staff record.
//   - It is not a receipt printer. It renders the note text, HTML, and
//     CSV that the operator hands to the customer with the receipt.
//
// One note per part-payment receipt:
//   id, receiptNo, customer, date, bills, unallocatedCents.
// One bill line per bill the receipt touches:
//   billRef, month (empty when not given), dueCents, paidCents,
//   remainingCents (derived: due minus paid, never stored by hand).
// A bill line is settled in full when its remaining balance is zero,
// settled in part otherwise. The payment's unallocated remainder (Plan
// 102's overpayment remainder) is carried separately and never forced
// onto a bill.
//
// Acceptance, in the module's own terms:
//   - A note's paid and remaining figures reconcile to the customer's
//     dues on the same fixture: reconcileReceiptNote() checks every
//     bill line against the supplied dues list and reports each
//     mismatch plainly, instead of silently passing.
//   - A receipt with no remaining balance shown is flagged:
//     receiptsMissingReceiptNotes() lists every receipt number that
//     has no note at all, so the operator sees the gap before the
//     customer leaves without the remaining figure in writing.
//   - Adding a note never creates a payment, changes a total, or
//     issues a new receipt number: there is no payment, total, or
//     receipt-number function here at all, only record and remove.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a plain rupees figure
// converts to cents exactly once on the way in. Dates are strict
// civil dates checked against a days-in-month table, so no clock and
// no timezone can move a date.

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return foldStored(value.normalize('NFKC').replace(INVISIBLE_RE, '')).replace(/\s+/g, ' ').trim();
}

function foldDigits(text) {
  return text.replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}


// Stored-form rescue (re-audit): fullwidth ASCII and tatweel fold
// away, a compound placeholder ("N/A - name") is no value at all
// while a pure Urdu name is real, and one throwing getter must
// never hide the rest of the row or the list. Text stays
// string-only: a number, boolean, or object is never an identity.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
function foldStored(value) {
  return value
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/\u0640/g, '');
}
const PLACEHOLDER_RE = /^(?:n\s*\/\s*a|na|none|null|nil|unknown|tbd|نامعلوم)(?:$|[\s\-\/:.,|])/i;
function isPlaceholder(cleaned) {
  if (!cleaned) return true;
  if (/^[-?._]+$/.test(cleaned)) return true;
  return PLACEHOLDER_RE.test(cleaned);
}
function safeGet(obj, key) {
  try { return obj[key]; } catch { return undefined; }
}
function pickText(raw, keys) {
  for (const key of keys) {
    const cleaned = cleanText(safeGet(raw, key));
    if (cleaned && !isPlaceholder(cleaned)) return cleaned;
  }
  return '';
}
// Canonical identity: "#REC-001", "rec1", and "REC-1" are one
// record; the stored spelling itself is never rewritten.
function canonicalKey(value) {
  const cleaned = foldDigits(cleanText(value)).toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return cleaned.replace(/\d+/g, (run) => String(Number(run)));
}
function isArchivedRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const flag = safeGet(value, 'archived');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'archived', 'haan', 'ji haan', 'ہاں', 'جی ہاں']
    .includes(cleanText(flag).toLowerCase().replace(/[.]+$/, ''))) return true;
  const status = cleanText(safeGet(value, 'status')).toLowerCase().replace(/[.]+$/, '');
  return status === 'archived' || status === 'cancelled' || status === 'canceled' || status === 'منسوخ';
}
// A stored dot/slash/datetime date is read as its calendar date;
// the public validator stays strict ISO only.
function canonicalDate(value) {
  const cleaned = foldDigits(cleanText(value));
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(cleaned) || /^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/.exec(cleaned);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return validDateIso(iso) ? iso : null;
}
function centsFromStored(value) {
  if (Number.isSafeInteger(value)) return value;
  if (typeof value === 'string') {
    const text = foldDigits(foldStored(value).trim());
    if (/^-?\d+$/.test(text)) {
      const parsed = Number(text);
      if (Number.isSafeInteger(parsed)) return parsed;
    }
  }
  return null;
}

function validDateIso(iso) { return validReceiptNoteDate(iso); }
function canonicalMonth(value) {
  const cleaned = foldDigits(cleanText(value));
  const m = /^(\d{4})[-\/.](\d{1,2})$/.exec(cleaned);
  if (!m) return null;
  const month = Number(m[2]);
  if (Number(m[1]) < 1 || month < 1 || month > 12) return null;
  return `${m[1]}-${String(month).padStart(2, '0')}`;
}

/** Strict rupees to cents: plain decimal only, at most two places. */
function strictRupeesCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents) || Math.abs(value * 100 - cents) > 1e-6) return null;
    return cents;
  }
  if (typeof value === 'string') {
    const text = foldDigits(foldStored(value).trim());
    if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return null;
    const cents = Math.round(Number(text) * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  return null;
}


const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validReceiptNoteDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day <= limit;
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `amountCents` integer is used as-is, while a plain rupees figure
 * always converts exactly once (x100). Anything else is null.
 */
function centsValue(value) {
  if (value === null || value === undefined) return null;
  if (Number.isInteger(value)) return value;
  return null;
}

function rupeesValue(value) {
  return strictRupeesCents(value);
}

function centsField(record, centsKey, rupeesKeys) {
  if (record === null || record === undefined || typeof record !== 'object') return null;
  const cents = centsFromStored(safeGet(record, centsKey));
  if (cents !== null) return cents;
  for (const key of [].concat(rupeesKeys)) {
    const raw = safeGet(record, key);
    if (raw !== undefined && raw !== null && raw !== '') return rupeesValue(raw);
  }
  return null;
}

/** One bill line of a receipt note, or null when half-formed. */
export function normalizeReceiptNoteBill(value) {
  if (!value || typeof value !== 'object') return null;
  const billRef = pickText(value, ['billRef', 'ref', 'billId', 'billNumber']);
  if (billRef === '') return null;
  const dueCents = centsField(value, 'dueCents', ['due', 'dueAmount']);
  const paidCents = centsField(value, 'paidCents', ['paid', 'paidAmount']);
  if (!Number.isInteger(dueCents) || dueCents < 0) return null;
  if (!Number.isInteger(paidCents) || paidCents < 0) return null;
  if (paidCents > dueCents) return null;
  const rawMonth = pickText(value, ['month', 'billMonth', 'period']);
  const month = rawMonth === '' ? '' : canonicalMonth(rawMonth);
  if (month === null) return null;
  return {
    billRef,
    month,
    dueCents,
    paidCents,
    remainingCents: dueCents - paidCents,
  };
}

export function normalizeReceiptNoteBillList(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const bill = normalizeReceiptNoteBill(value);
    if (bill === null) continue;
    if (seen.has(canonicalKey(bill.billRef))) continue;
    seen.add(canonicalKey(bill.billRef));
    out.push(bill);
  }
  return out;
}

/** One part-payment receipt note, or null when half-formed. */
export function normalizePartPaymentReceiptNote(value) {
  if (!value || typeof value !== 'object' || isArchivedRecord(value)) return null;
  const id = pickText(value, ['id', 'noteId']);
  const receiptNo = pickText(value, ['receiptNo', 'receiptNumber', 'receipt']);
  const customer = pickText(value, ['customer', 'customerId']);
  const date = canonicalDate(pickText(value, ['date', 'noteDate', 'receiptDate']));
  if (id === '' || receiptNo === '' || customer === '') return null;
  if (!date) return null;
  const rawBills = safeGet(value, 'bills') || safeGet(value, 'billLines') || safeGet(value, 'lines');
  if (!Array.isArray(rawBills) || rawBills.length === 0) return null;
  // A note with any half-formed bill line, or with a duplicate bill
  // reference, is refused outright: silently dropping a line the
  // customer was shown, or showing two lines for one bill, would hide
  // which figure the customer actually received.
  if (rawBills.some((bill) => normalizeReceiptNoteBill(bill) === null)) return null;
  const rawRefs = rawBills.map((bill) => canonicalKey(normalizeReceiptNoteBill(bill).billRef));
  if (new Set(rawRefs).size !== rawRefs.length) return null;
  const bills = normalizeReceiptNoteBillList(rawBills);
  if (bills.length === 0) return null;
  let unallocatedCents = 0;
  const storedUnallocated = safeGet(value, 'unallocatedCents');
  if (storedUnallocated !== undefined && storedUnallocated !== null
      && !(typeof storedUnallocated === 'string' && isPlaceholder(cleanText(storedUnallocated)))) {
    const parsed = centsFromStored(storedUnallocated);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    unallocatedCents = parsed;
  } else {
    const fallback = centsField(value, 'unallocatedCents', ['unallocated']);
    if (fallback !== null) {
      if (!Number.isInteger(fallback) || fallback < 0) return null;
      unallocatedCents = fallback;
    }
  }
  return { id, receiptNo, customer, date, bills, unallocatedCents };
}

export function normalizePartPaymentReceiptNoteList(values) {
  if (!Array.isArray(values)) return [];
  const seenIds = new Set();
  const seenReceipts = new Set();
  const out = [];
  for (const value of values) {
    const note = normalizePartPaymentReceiptNote(value);
    if (note === null) continue;
    const receiptKey = canonicalKey(note.receiptNo);
    if (seenIds.has(canonicalKey(note.id)) || seenReceipts.has(receiptKey)) continue;
    seenIds.add(canonicalKey(note.id));
    seenReceipts.add(receiptKey);
    out.push(note);
  }
  return out;
}

export function recordPartPaymentReceiptNote(list, value) {
  const clean = normalizePartPaymentReceiptNoteList(list);
  const note = normalizePartPaymentReceiptNote(value);
  if (note === null) return null;
  if (clean.some((entry) => canonicalKey(entry.id) === canonicalKey(note.id) || canonicalKey(entry.receiptNo) === canonicalKey(note.receiptNo))) return clean;
  return [...clean, note];
}

export function removePartPaymentReceiptNote(list, id) {
  const wanted = canonicalKey(id);
  if (!wanted || isPlaceholder(cleanText(id))) return normalizePartPaymentReceiptNoteList(list);
  return normalizePartPaymentReceiptNoteList(list).filter((entry) => canonicalKey(entry.id) !== wanted);
}

export function findPartPaymentReceiptNote(list, id) {
  const wanted = canonicalKey(id);
  if (!wanted || isPlaceholder(cleanText(id))) return null;
  return normalizePartPaymentReceiptNoteList(list).find((entry) => canonicalKey(entry.id) === wanted) || null;
}

export function receiptNotesForCustomer(list, customer) {
  const wanted = canonicalKey(customer);
  if (wanted === '' || isPlaceholder(cleanText(customer))) return [];
  return normalizePartPaymentReceiptNoteList(list).filter(
    (entry) => canonicalKey(entry.customer) === wanted,
  );
}

export function receiptNotesForReceipt(list, receiptNo) {
  const wanted = canonicalKey(receiptNo);
  if (wanted === '' || isPlaceholder(cleanText(receiptNo))) return [];
  return normalizePartPaymentReceiptNoteList(list).filter(
    (entry) => canonicalKey(entry.receiptNo) === wanted,
  );
}

export function receiptNotesSorted(list) {
  return normalizePartPaymentReceiptNoteList(list).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.receiptNo !== b.receiptNo) return a.receiptNo < b.receiptNo ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Total the customer paid on this receipt: bill lines plus unallocated remainder. */
export function receiptNoteTotalPaidCents(note) {
  const clean = normalizePartPaymentReceiptNote(note);
  if (clean === null) return 0;
  return clean.bills.reduce((sum, bill) => sum + bill.paidCents, 0) + clean.unallocatedCents;
}

/** Total still remaining across every bill line on this receipt. */
export function receiptNoteTotalRemainingCents(note) {
  const clean = normalizePartPaymentReceiptNote(note);
  if (clean === null) return 0;
  return clean.bills.reduce((sum, bill) => sum + bill.remainingCents, 0);
}

export function formatReceiptNoteCents(cents) {
  if (!Number.isSafeInteger(cents)) return '—';
  const rupees = cents / 100;
  const text = Number.isInteger(rupees)
    ? rupees.toLocaleString('en-US')
    : rupees.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `PKR ${text}`;
}

/** The plain-words note itself: paid, per-bill remaining, total remaining. */
export function receiptNoteText(note) {
  const clean = normalizePartPaymentReceiptNote(note);
  if (clean === null) return '';
  const lines = clean.bills.map((bill) => {
    const monthPart = bill.month === '' ? '' : ` (${bill.month})`;
    const state = bill.remainingCents === 0 ? 'settled in full' : 'settled in part';
    return `Bill ${bill.billRef}${monthPart}: paid ${formatReceiptNoteCents(bill.paidCents)}, remaining ${formatReceiptNoteCents(bill.remainingCents)} (${state}).`;
  });
  const unallocatedPart = clean.unallocatedCents > 0
    ? ` Unallocated: ${formatReceiptNoteCents(clean.unallocatedCents)}.`
    : '';
  const remaining = receiptNoteTotalRemainingCents(clean);
  const remainingPart = remaining === 0
    ? ' No balance remains.'
    : ` Total remaining balance: ${formatReceiptNoteCents(remaining)}.`;
  return `Receipt ${clean.receiptNo} for ${clean.customer}, ${clean.date}: paid ${formatReceiptNoteCents(receiptNoteTotalPaidCents(clean))}. ${lines.join(' ')}${unallocatedPart}${remainingPart}`;
}

export function receiptNoteSummaryText(notes) {
  const list = normalizePartPaymentReceiptNoteList(notes);
  if (list.length === 0) return 'No part-payment receipt notes recorded yet.';
  const paid = list.reduce((sum, note) => sum + receiptNoteTotalPaidCents(note), 0);
  const remaining = list.reduce((sum, note) => sum + receiptNoteTotalRemainingCents(note), 0);
  return `${list.length} part-payment receipt note${list.length === 1 ? '' : 's'}: ${formatReceiptNoteCents(paid)} paid, ${formatReceiptNoteCents(remaining)} still remaining.`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function receiptNoteHtml(note) {
  const clean = normalizePartPaymentReceiptNote(note);
  if (clean === null) return '';
  const rows = clean.bills.map((bill) => {
    const state = bill.remainingCents === 0 ? 'settled in full' : 'settled in part';
    return `<tr><td>${escapeHtml(bill.billRef)}</td><td>${escapeHtml(bill.month === '' ? '—' : bill.month)}</td><td>${formatReceiptNoteCents(bill.dueCents)}</td><td>${formatReceiptNoteCents(bill.paidCents)}</td><td>${formatReceiptNoteCents(bill.remainingCents)}</td><td>${state}</td></tr>`;
  }).join('');
  return `<div class="ds-stack-block"><p class="ds-note-text ds-note-text--md"><strong>Receipt ${escapeHtml(clean.receiptNo)}</strong> — ${escapeHtml(clean.customer)} — ${escapeHtml(clean.date)} — paid ${formatReceiptNoteCents(receiptNoteTotalPaidCents(clean))}, total remaining ${formatReceiptNoteCents(receiptNoteTotalRemainingCents(clean))}.</p><table class="data-table"><thead><tr><th>Bill</th><th>Month</th><th>Due</th><th>Paid</th><th>Remaining</th><th>State</th></tr></thead><tbody>${rows}</tbody></table><p class="ds-note-text ds-note-text--md">${escapeHtml(receiptNoteText(clean))}</p></div>`;
}

export function receiptNoteAllHtml(notes) {
  const list = receiptNotesSorted(notes);
  if (list.length === 0) return '<p class="ds-note-text ds-note-text--md">No part-payment receipt notes recorded yet.</p>';
  return list.map((note) => receiptNoteHtml(note)).join('');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function receiptNoteCsv(notes) {
  const rows = [['Note id', 'Receipt no', 'Customer', 'Date', 'Bill', 'Month', 'Due (Rs.)', 'Paid (Rs.)', 'Remaining (Rs.)', 'Unallocated (Rs.)']];
  receiptNotesSorted(notes).forEach((note) => {
    note.bills.forEach((bill) => {
      rows.push([
        note.id,
        note.receiptNo,
        note.customer,
        note.date,
        bill.billRef,
        bill.month,
        bill.dueCents / 100,
        bill.paidCents / 100,
        bill.remainingCents / 100,
        note.unallocatedCents / 100,
      ]);
    });
  });
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function receiptNoteFilename() {
  return 'part-payment-receipt-notes.csv';
}

/**
 * Flag every receipt number that has no note at all: a part-payment
 * receipt without a note shows the customer no remaining balance, so
 * it is listed here before the customer leaves. Receipt numbers are
 * matched case-insensitively; duplicates and blanks are ignored.
 */
export function receiptsMissingReceiptNotes(receiptNos, notes) {
  const clean = normalizePartPaymentReceiptNoteList(notes);
  const covered = new Set(clean.map((note) => canonicalKey(note.receiptNo)));
  const missing = [];
  const seen = new Set();
  for (const raw of Array.isArray(receiptNos) ? receiptNos : []) {
    const receiptNo = cleanText(raw);
    if (receiptNo === '' || isPlaceholder(receiptNo)) continue;
    const key = canonicalKey(receiptNo);
    if (seen.has(key) || covered.has(key)) continue;
    seen.add(key);
    missing.push(receiptNo);
  }
  return missing;
}

/**
 * Reconcile one note against the customer's dues on the same fixture.
 * `dues` is a list of { billRef, dueCents } (a plain `due` rupees
 * figure is accepted the same way). Returns { ok, problems }: ok is
 * true only when every note bill matches a dues bill with the same due
 * figure, every dues bill appears on the note, and paid plus remaining
 * equals due on every line. Nothing here is changed; mismatches are
 * reported, never silently fixed.
 */
export function reconcileReceiptNote(note, dues) {
  const clean = normalizePartPaymentReceiptNote(note);
  const problems = [];
  if (clean === null) return { ok: false, problems: ['Note is not a valid part-payment receipt note.'] };
  const duesMap = new Map();
  for (const entry of Array.isArray(dues) ? dues : []) {
    if (!entry || typeof entry !== 'object') {
      problems.push('A dues entry is not a bill record.');
      continue;
    }
    const billRef = pickText(entry, ['billRef', 'ref', 'billId']);
    if (billRef === '') {
      problems.push('A dues entry has no bill reference.');
      continue;
    }
    const dueCents = centsField(entry, 'dueCents', ['due', 'dueAmount']);
    if (!Number.isInteger(dueCents) || dueCents < 0) {
      problems.push(`Bill ${billRef} in the customer's dues has no usable due figure.`);
      continue;
    }
    if (duesMap.has(canonicalKey(billRef))) {
      problems.push(`Bill ${billRef} appears twice in the customer's dues.`);
      continue;
    }
    duesMap.set(canonicalKey(billRef), { ref: billRef, dueCents });
  }
  for (const bill of clean.bills) {
    if (!duesMap.has(canonicalKey(bill.billRef))) {
      problems.push(`Bill ${bill.billRef} is on the note but not in the customer's dues.`);
      continue;
    }
    if (duesMap.get(canonicalKey(bill.billRef)).dueCents !== bill.dueCents) {
      problems.push(`Bill ${bill.billRef} due figure on the note (${formatReceiptNoteCents(bill.dueCents)}) does not match the customer's dues (${formatReceiptNoteCents(duesMap.get(canonicalKey(bill.billRef)).dueCents)}).`);
    }
    if (bill.paidCents + bill.remainingCents !== bill.dueCents) {
      problems.push(`Bill ${bill.billRef} paid plus remaining does not equal its due figure.`);
    }
  }
  for (const [key, entry] of duesMap) {
    if (!clean.bills.some((bill) => canonicalKey(bill.billRef) === key)) {
      problems.push(`Bill ${entry.ref} is in the customer's dues but missing from the note.`);
    }
  }
  return { ok: problems.length === 0, problems };
}
