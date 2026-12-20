// QC receipt numbering — one global sequential receipt number (1, 2, 3, ...).
// Every payment recorded through addPayment (core.js) gets the next number
// of this single counter, across all customers and all months: the first
// receipt ever is 1, the next is 2, and so on. Each bill gets exactly one
// unique receipt number.
//
// The number is a NEW field, `receiptSequence`, on the payment — the
// stored numbers are NOT touched: the transient QC display number
// (RCPT-<customer>-<YYYYMM>-<nn>) and the permanent generated number
// (REC-<YYMM>-<customer>-<tail>) keep their exact shapes. Two reasons
// the sequence must never live in `payment.receiptNumber`:
//  - the receipt-book filter (ledger-receipt-book.js) matches an entry
//    to a collector's book when its STORED receiptNumber is a plain
//    integer inside that book's range — a plain-integer sequence would
//    be misattributed to a collector's book;
//  - the gap audit (receipt-gap-audit.js) counts only exact-digit
//    references as plain numbers — a plain-integer sequence would feed
//    its plain run and invent gaps.
// VER codes, PNG, reprints, the offline queue and the gap audit all
// keep reading receiptNumber / permanentReceiptNumber, so they never
// see the sequence.
//
// Counter home (the Plan 67 ticket pattern): the live counter is the
// state field `receiptSequenceNext`, bumped in addPayment; the
// localStorage key below is its mirror, written on save and at boot,
// and reconciled on restore as max(stored, snapshot, seed). The next
// number is always max(stored, highest assigned, state field), so a
// lost counter save is healed by the list floor and a deleted payment
// (5s undo) never has its number re-issued — a skipped number is a
// gap, never a duplicate.
//
// Migration: `ensureReceiptSequences` runs once at boot (and is
// idempotent, so running it again is safe). Stored payments that lack
// a sequence get 1..N in (payment date, ledger order) order; payments
// restored later from an old backup get the next counter value, never
// their chronological position — stability over chronology. Stored
// receiptNumber / permanentReceiptNumber values are NEVER rewritten.
//
// Pure and import-free; storage is injected, so tests run without it.
export const RECEIPT_SEQUENCE_KEY = 'shahdara_receipt_sequence_next_v1';

// Typed or restored values may carry fullwidth, Arabic-Indic, or Urdu
// digits and a fullwidth hyphen; fold them to plain ASCII before any
// strict shape check, so one number has one reading however it was typed.
const foldDigits = (value) => value.replace(/[\uff10-\uff19\u0660-\u0669\u06f0-\u06f9\uff0d\u2212]/g, (ch) => {
  const code = ch.codePointAt(0);
  if (code >= 0xff10 && code <= 0xff19) return String(code - 0xff10);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  return '-';
});

// A placeholder is not a receipt number: it must never be shown on a
// badge in place of the permanent number underneath.
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a.', 'null', 'none', 'unknown', 'not recorded', 'not available', 'tbd', '\u2014', '\u2013', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const isPlaceholder = (value) => PLACEHOLDERS.has(
  foldDigits(value).replace(/\u0640/g, '').trim().toLowerCase().replace(/\s+/g, ' '),
);

// A stored display string is shown on badges and receipts, so control
// and bidi marks never ride along and an overlong value is capped.
const cleanDisplayText = (value) => {
  if (typeof value !== 'string') return '';
  const clean = value
    .replace(/[\u0000-\u001f\u007f\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
    .slice(0, 80);
  return isPlaceholder(clean) ? '' : clean;
};

// A counter value is a positive safe integer or a plain digit string.
// Hex, scientific, signed, decimal, boolean, and array shapes are
// corrupt values, never a number to issue from.
// A receipt sequence past one hundred million is a corrupt typed or
// restored value, never a number to issue from.
const MAX_SEQUENCE = 100000000;
const strictCounterValue = (value) => {
  if (Number.isSafeInteger(value) && value > 0 && value <= MAX_SEQUENCE) return value;
  if (typeof value === 'string') {
    const folded = foldDigits(value.trim());
    if (/^\d+$/.test(folded)) {
      const n = Number(folded);
      if (Number.isSafeInteger(n) && n > 0 && n <= MAX_SEQUENCE) return n;
    }
  }
  return null;
};

// The display number for one receipt: the global sequence as a
// zero-padded 4-digit number (#0001 … #0276 … #10000 past 9999).
// One number everywhere — the badge, the image, WhatsApp text, the
// preview, print, the ledger, search rows — all call this, so no
// surface invents its own padding. A receipt with no sequence yet
// (legacy, or a reprint keyed by its stored string) falls back to
// its stored number, never mutated; neither → ''. The stored
// number stays the identity underneath (reprint register, VER,
// gap audit); this is display only.
//
// The user's `lastReceiptNo` concept maps to the counter this
// formatter reads: `receiptSequenceNext` (the live next number)
// mirrored in the `shahdara_receipt_sequence_next_v1` key — the
// names are kept as-is, no rename, no migration.
export function formatReceiptDisplayNumber(receipt) {
  // Each field is read on its own: one damaged field (a throwing
  // getter on a restored row) must not hide the number underneath.
  let seq = null;
  try {
    seq = typeof receipt === 'number' || typeof receipt === 'string'
      ? receipt
      : receipt?.receiptSequence;
  } catch {
    seq = null;
  }
  const n = strictCounterValue(seq);
  if (n !== null) return `#${String(n).padStart(4, '0')}`;
  if (receipt && typeof receipt === 'object') {
    // A whitespace-only, mark-only, or placeholder stored number is
    // no number at all: fall through to the permanent number instead
    // of showing a blank badge or a placeholder.
    for (const field of ['receiptNumber', 'permanentReceiptNumber']) {
      try {
        const stored = cleanDisplayText(receipt[field]);
        if (stored) return stored;
      } catch {
        // Keep reading the next field.
      }
    }
  }
  return '';
}

// The stored NEXT number, or null when the key is absent / corrupt.
// Never throws — a missing key just means "not seeded yet".
export function readReceiptSequenceCounter(storage) {
  try {
    const raw = storage?.getItem?.(RECEIPT_SEQUENCE_KEY);
    if (raw === null || raw === undefined) return null;
    return strictCounterValue(raw);
  } catch {
    return null;
  }
}

// Write the next number. Never rewinds: the stored value stays the
// max of what is already stored and the value offered (the ticket
// counter's writeTicketCounter rule).
export function writeReceiptSequenceCounter(storage, nextNumber) {
  try {
    const n = strictCounterValue(nextNumber);
    if (n === null) return readReceiptSequenceCounter(storage);
    const kept = Math.max(readReceiptSequenceCounter(storage) ?? 0, n);
    storage?.setItem?.(RECEIPT_SEQUENCE_KEY, String(kept));
    return kept;
  } catch {
    return readReceiptSequenceCounter(storage);
  }
}

// Every positive-integer sequence already assigned on stored payments,
// in ledger order (customers, bills, payments as stored).
const safeRows = (owner, field) => {
  try {
    const value = owner?.[field];
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

export function allReceiptSequences(state) {
  const out = [];
  for (const customer of safeRows(state, 'customers')) {
    for (const bill of safeRows(customer, 'bills')) {
      for (const payment of safeRows(bill, 'payments')) {
        try {
          // A restored digit-string sequence is still an assigned
          // number: the floor must see it, or the counter re-issues it.
          const n = payment ? strictCounterValue(payment.receiptSequence) : null;
          if (n !== null) out.push(n);
        } catch {
          // A damaged row never blocks the counter floor.
        }
      }
    }
  }
  return out;
}

export function maxReceiptSequence(state) {
  let max = 0;
  for (const n of allReceiptSequences(state)) if (n > max) max = n;
  return max;
}

// The seed for a fresh counter: one past the highest assigned number,
// or 1 when no payment carries a sequence yet.
export function computeReceiptSequenceSeed(state) {
  return maxReceiptSequence(state) + 1;
}

// Seed the counter once, when the key is absent. Later calls are no-ops.
export function seedReceiptSequenceCounter(storage, state) {
  const existing = readReceiptSequenceCounter(storage);
  if (existing !== null) return existing;
  const next = computeReceiptSequenceSeed(state);
  writeReceiptSequenceCounter(storage, next);
  return next;
}

// The next number to issue: max(stored key, highest assigned + 1,
// state field) — the never-rewind floor. Without storage (pure/test
// use) the stored term drops out and the state field + list floor
// decide, exactly like nextTicketId without storage.
export function nextReceiptSequence(state, storage = null) {
  const stored = storage ? readReceiptSequenceCounter(storage) : null;
  let stateNext = 1;
  try {
    stateNext = strictCounterValue(state?.receiptSequenceNext) ?? 1;
  } catch {
    stateNext = 1;
  }
  return Math.max(stored ?? 1, maxReceiptSequence(state) + 1, stateNext);
}

// Assign sequences to stored payments that lack one, in (payment date,
// ledger order) order — the backfill for receipts recorded before this
// feature. Payments with no usable date sort last (never first: an
// unknown date must not jump the queue ahead of dated receipts).
// Only the new field is filled; stored receiptNumber /
// permanentReceiptNumber values are never written here. Returns the
// number of payments backfilled. Idempotent: a second run finds no
// unsequenced payment and assigns nothing.
const validPaymentDate = (value) => {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(foldDigits(value));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const max = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (!max || day < 1 || day > max) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
};

export function backfillReceiptSequences(state, storage = null) {
  const pending = [];
  const seen = new Set();
  let ledgerIndex = 0;
  for (const customer of safeRows(state, 'customers')) {
    for (const bill of safeRows(customer, 'bills')) {
      for (const payment of safeRows(bill, 'payments')) {
        if (!payment || typeof payment !== 'object') continue;
        ledgerIndex += 1;
        let existing = null;
        try {
          existing = strictCounterValue(payment.receiptSequence);
        } catch {
          existing = null;
        }
        // The first holder of a number keeps it. A later duplicate is
        // corruption (one number, two receipts), so it is renumbered
        // from the counter instead of sharing the display identity.
        if (existing !== null && !seen.has(existing)) {
          seen.add(existing);
          continue;
        }
        let date = '9999-12-31';
        try {
          date = validPaymentDate(payment.date) ?? date;
        } catch {
          date = '9999-12-31';
        }
        pending.push({ payment, date, ledgerIndex });
      }
    }
  }
  pending.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ledgerIndex - b.ledgerIndex));
  let next = nextReceiptSequence(state, storage);
  let assigned = 0;
  for (const { payment } of pending) {
    try {
      payment.receiptSequence = next;
    } catch {
      // A frozen or sealed row is skipped, never a boot crash; its
      // number is not burned for the next payment.
      continue;
    }
    next += 1;
    assigned += 1;
  }
  if (assigned > 0 && state && typeof state === 'object') {
    try {
      state.receiptSequenceNext = next;
    } catch {
      // The mirror below still carries the counter.
    }
    if (storage) writeReceiptSequenceCounter(storage, next);
  }
  return assigned;
}

// Boot entry: backfill once, then hydrate the state field from the
// key (or the seed) so the first issue after boot is correct. Safe to
// run on every boot — the backfill assigns nothing the second time.
export function ensureReceiptSequences(state, storage = null) {
  if (!state || typeof state !== 'object') return state;
  backfillReceiptSequences(state, storage);
  const next = nextReceiptSequence(state, storage);
  try {
    state.receiptSequenceNext = next;
  } catch {
    // A frozen state still gets its mirror written below.
  }
  if (storage) writeReceiptSequenceCounter(storage, next);
  return state;
}
