// Plan 114 (Plan 101-202) — Security deposit interest and adjustment notes.
//
// A security deposit can sit for years with no record of interest,
// adjustment, or partial return, so the amount owed back at exit
// becomes a guess. This module is that short, checkable history:
// one note per deposit per period, naming its basis in plain words,
// its amount, and its date, linked to the deposit record by deposit
// id only.
//
// What already existed, checked first:
//   - The deposit record itself (Plan 77) holds the deposit: device,
//     serial, amount held, date taken, status. This module never
//     opens that record and never changes it; it only carries the
//     deposit id, so the notes and the deposit agree without either
//     one rewriting the other.
//   - A note here creates no payment and settles nothing by itself.
//     When a customer leaves, the operator settles the deposit
//     through the existing path, reading this history as evidence.
//
// The fences, stated plainly:
//   - A note is refused outright when it is half-formed: no id, no
//     deposit id, no customer, no kind, a blank basis, an impossible
//     date, a bad period, or no usable amount. Unknown fields are
//     dropped, so a note can never grow a payment, bill, or price
//     field.
//   - A note is never edited. The only later change is a dated
//     follow-up note that supersedes it: the original stays in the
//     history, marked superseded, and only active notes count
//     toward the stated balance. A follow-up dated before the note
//     it supersedes is refused, and so is a follow-up for a
//     different deposit.
//   - One active note per deposit per period per kind: a second
//     active note for the same deposit, period, and kind is refused.
//     A note with no period recorded is not covered by that rule.
//     Superseding first frees the slot, so a follow-up for the same
//     period and kind is always possible.
//   - Money is integer cents with a plain sign rule: a positive
//     amount adds to the amount owed back, a negative amount
//     reduces it (a partial return, or a downward adjustment). A
//     `*Cents` integer is used as-is; a plain amount is rupees and
//     converts exactly once (x100), so a stored record re-read
//     through the normaliser never inflates a hundredfold. A zero
//     amount is refused: a note that changes nothing is not a note.
//   - Dates are strict YYYY-MM-DD calendar dates (2026-02-30 is not
//     a date) and periods are strict YYYY-MM months. The module
//     never reads storage, the DOM, the clock, or the network, and
//     it imports nothing.

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

// Urdu/Arabic-Indic digits typed on a phone keyboard fold to ASCII
// before any date, period, or amount check, so the same value
// written either way is one value, never a refused record.
function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xFF10) return String(code - 0xFF10);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  }).replace(/\uFF0C/g, ',').replace(/\uFF0E/g, '.');
}

// A placeholder spelling is not an id, a reference, a name or a
// reason; it reads as not recorded, never as a real record.
const PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil',
  'notset', 'unknown', 'false', 'undefined', 'nan', 'todo', 'tbd',
  'notrecorded', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
function isPlaceholder(value) {
  // Punctuated spellings count too: "(unknown)", "N/A!" and "---"
  // are not recorded either, never a real id, name or reason.
  return PLACEHOLDERS.has(
    String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''));
}
// One identity however it was typed: case, spaces and punctuation
// do not make the same id, deposit or customer a different one.
// Matching uses this key only; the stored spelling never changes.
function idKey(value) {
  const clean = cleanText(value);
  const key = foldDigits(clean).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return key || clean.toLowerCase();
}

// One entry date however it was typed on the phone: slash or dot
// separators and a bounded ISO time part read as the same day.
// The strict validators stay ISO-only; only entry converts, and
// an absurd time or timezone offset is refused, never guessed.
function entryDate(value) {
  const clean = foldDigits(cleanText(value));
  const dt = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:?\d{2})?$/.exec(clean);
  if (dt) {
    if (Number(dt[4]) > 23 || Number(dt[5]) > 59 || Number(dt[6] || 0) > 59) return clean;
    if (dt[7] && dt[7] !== 'Z') {
      const off = /^[+-](\d{2}):?(\d{2})$/.exec(dt[7]);
      if (!off || Number(off[1]) > 14 || Number(off[2]) > 59
        || (Number(off[1]) === 14 && Number(off[2]) !== 0)) return clean;
    }
    return `${dt[1]}-${dt[2]}-${dt[3]}`;
  }
  const m = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(clean);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : clean;
}

function entryPeriod(value) {
  const clean = foldDigits(cleanText(value));
  const m = /^(\d{4})[/.](\d{1,2})$/.exec(clean);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}` : clean;
}


// One kind however it was typed: camel, hyphen, space and
// zero-width spellings are the same kind, never a refused note.
function canonicalNoteKind(value) {
  const key = cleanText(value).toLowerCase().replace(/[^a-z]+/g, '');
  if (key === 'interest') return 'interest';
  if (key === 'adjustment') return 'adjustment';
  if (key === 'partialreturn') return 'partial_return';
  return '';
}

export const DEPOSIT_NOTE_KINDS = ['interest', 'adjustment', 'partial_return'];

export function validDepositNoteDate(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_RE.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // A year outside 2000-2099 is a mistyped year, not a real
  // deposit-note date; it is refused, never sorted first.
  if (year < 2000 || year > 2099) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validDepositNotePeriod(value) {
  if (typeof value !== 'string') return false;
  const match = PERIOD_RE.exec(foldDigits(value.trim()));
  if (!match) return false;
  const year = Number(match[1]);
  return year >= 2000 && year <= 2099;
}

function cleanText(value) {
  // Only real text (or a plain finite number) is text: an object or
  // array must never stringify into a fake id like "[object Object]".
  // Bidi control marks are stripped so a name or id cannot display
  // as a different record than the one stored.
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u0640\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim();
}

/**
 * One amount to integer cents, without ever guessing the unit: an
 * `*Cents` integer is used as-is, while a plain amount is always
 * rupees and converts exactly once (x100). Anything else is null.
 */
export function depositNoteAmountCents(record, centsKey, plainKey) {
  if (!record || typeof record !== 'object') return null;
  if (Number.isInteger(record[centsKey])) {
    return Number.isSafeInteger(record[centsKey]) ? record[centsKey] : null;
  }
  // A cents figure typed as text (Urdu digits included) is still
  // cents, but only as a plain integer: exponent or hex text is
  // never a money figure a person typed.
  if (typeof record[centsKey] === 'string') {
    const centsText = foldDigits(record[centsKey].trim()).replace(/,/g, '');
    if (/^[+-]?\d+$/.test(centsText)) {
      const cents = Number(centsText);
      return Number.isSafeInteger(cents) ? cents : null;
    }
  }
  const plain = record[plainKey];
  if (typeof plain === 'number' && Number.isFinite(plain)) {
    const cents = Math.round(plain * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  if (typeof plain === 'string' && plain.trim() !== '') {
    // Typed shapes a person writes: "Rs. 50", "50/-", "+50." and
    // accounting "(200)" for a negative figure.
    let plainText = foldDigits(plain.trim()).replace(/,/g, '');
    let sign = 1;
    if (/^\(.*\)$/.test(plainText)) {
      sign = -1;
      plainText = plainText.slice(1, -1).trim();
      if (/^[+-]/.test(plainText)) return null;
    }
    plainText = plainText.replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\/-$/, '');
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(plainText)) return null;
    const parsed = sign * Number(plainText);
    if (Number.isFinite(parsed)) {
      const cents = Math.round(parsed * 100);
      return Number.isSafeInteger(cents) ? cents : null;
    }
  }
  return null;
}

export function depositNoteKindLabel(kind) {
  const canonical = canonicalNoteKind(kind);
  if (canonical === 'interest') return 'Interest';
  if (canonical === 'adjustment') return 'Adjustment';
  if (canonical === 'partial_return') return 'Partial return';
  return 'Note';
}

export function normalizeDepositNote(record) {
  // A stored row whose fields throw on read is refused whole,
  // never a crash that empties the whole note history.
  try { return normalizeDepositNoteInner(record); } catch { return null; }
}

function normalizeDepositNoteInner(record) {
  if (!record || typeof record !== 'object') return null;
  const id = cleanText(record.id);
  const depositId = cleanText(record.depositId);
  const customerId = cleanText(record.customerId);
  const kind = canonicalNoteKind(record.kind);
  const basis = cleanText(record.basis);
  if (!id || !depositId || !customerId || !kind || !basis) return null;
  if (isPlaceholder(id) || isPlaceholder(depositId)
    || isPlaceholder(customerId) || isPlaceholder(basis)) return null;
  const noteDate = entryDate(record.noteDate);
  if (!validDepositNoteDate(noteDate)) return null;
  const period = entryPeriod(record.period);
  if (period !== '' && !validDepositNotePeriod(period)) return null;
  const amountCents = depositNoteAmountCents(record, 'amountCents', 'amount');
  if (amountCents === null || amountCents === 0) return null;
  // A superseded mark is a pair: the follow-up id and its real date,
  // never the note itself and never before the note. A half or
  // forged mark refuses the record instead of silently dropping
  // the note out of the balance.
  const supersededByRaw = cleanText(record.supersededBy);
  const supersededBy = isPlaceholder(supersededByRaw) ? '' : supersededByRaw;
  const supersededDate = entryDate(record.supersededDate);
  if ((supersededBy === '') !== (supersededDate === '')) return null;
  if (supersededBy !== '' && (idKey(supersededBy) === idKey(id)
    || !validDepositNoteDate(supersededDate) || supersededDate < noteDate)) return null;
  return {
    id,
    depositId,
    customerId,
    customerName: isPlaceholder(cleanText(record.customerName))
      ? '' : cleanText(record.customerName),
    kind,
    period,
    basis,
    amountCents,
    noteDate,
    supersededBy,
    supersededDate,
  };
}

export function normalizeDepositNoteList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    let item;
    try { item = list[i]; } catch { continue; }
    const normalized = normalizeDepositNote(item);
    // One id is one note: a duplicated stored row must never count
    // twice toward the balance or the summary.
    if (normalized && !seen.has(idKey(normalized.id))) {
      seen.add(idKey(normalized.id));
      out.push(normalized);
    }
  }
  return out;
}

export function findDepositNote(list, id) {
  const clean = cleanText(id);
  if (!clean) return null;
  return normalizeDepositNoteList(list).find((n) => idKey(n.id) === idKey(clean)) ?? null;
}

export function isDepositNoteActive(note) {
  return normalizeDepositNote(note) !== null && cleanText(note.supersededBy) === '';
}

export function activeDepositNotes(list) {
  return normalizeDepositNoteList(list).filter((n) => n.supersededBy === '');
}

export function supersededDepositNotes(list) {
  return normalizeDepositNoteList(list).filter((n) => n.supersededBy !== '');
}

export function notesForDeposit(list, depositId) {
  const clean = cleanText(depositId);
  if (!clean) return [];
  return normalizeDepositNoteList(list).filter((n) => idKey(n.depositId) === idKey(clean));
}

export function notesForCustomer(list, customerId) {
  const clean = cleanText(customerId);
  if (!clean) return [];
  return normalizeDepositNoteList(list).filter((n) => idKey(n.customerId) === idKey(clean));
}

function hasActivePeriodKindClash(notes, candidate) {
  if (candidate.period === '') return false;
  return notes.some((n) => n.supersededBy === '' && idKey(n.depositId) === idKey(candidate.depositId)
    && n.period === candidate.period && n.kind === candidate.kind && idKey(n.id) !== idKey(candidate.id));
}

export function upsertDepositNote(list, record) {
  const current = normalizeDepositNoteList(list);
  const normalized = normalizeDepositNote(record);
  if (!normalized) return current;
  const existing = current.find((n) => idKey(n.id) === idKey(normalized.id));
  if (existing) {
    // An id already recorded is never rewritten: an identical
    // re-save leaves the list unchanged, and a different figure
    // under the same id is refused, never silently applied.
    return current;
  }
  if (normalized.supersededBy !== '' || normalized.supersededDate !== '') return current;
  if (hasActivePeriodKindClash(current, normalized)) return current;
  return [...current, normalized];
}

export function supersedeDepositNote(list, id, followUp) {
  const current = normalizeDepositNoteList(list);
  const clean = cleanText(id);
  const original = current.find((n) => idKey(n.id) === idKey(clean));
  if (!original || original.supersededBy !== '') return current;
  const next = normalizeDepositNote(followUp);
  if (!next) return current;
  if (next.supersededBy !== '' || next.supersededDate !== '') return current;
  if (current.some((n) => idKey(n.id) === idKey(next.id))) return current;
  if (idKey(next.depositId) !== idKey(original.depositId)) return current;
  // A follow-up is dated: it cannot predate the note it replaces.
  if (next.noteDate < original.noteDate) return current;
  const marked = current.map((n) => (idKey(n.id) === idKey(clean)
    ? { ...n, supersededBy: next.id, supersededDate: next.noteDate }
    : n));
  if (hasActivePeriodKindClash(marked, next)) return current;
  return [...marked, next];
}

/**
 * The stated balance for one deposit: the opening amount held plus
 * the active notes only. Superseded notes stay in the history but
 * never count twice. Returns null when the opening figure is
 * unusable, never a zero-filled balance.
 */
export function depositBalance(list, depositId, openingCents) {
  if (!Number.isSafeInteger(openingCents)) return null;
  const clean = cleanText(depositId);
  if (!clean || isPlaceholder(clean)) return null;
  const notes = notesForDeposit(list, clean);
  const active = notes.filter((n) => n.supersededBy === '');
  const notesCents = active.reduce((sum, n) => sum + n.amountCents, 0);
  if (!Number.isSafeInteger(notesCents)
    || !Number.isSafeInteger(openingCents + notesCents)) return null;
  return {
    depositId: clean,
    openingCents,
    notesCents,
    balanceCents: openingCents + notesCents,
    activeCount: active.length,
    supersededCount: notes.length - active.length,
  };
}

function formatRs(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

export function depositNoteSummaryText(list) {
  const notes = normalizeDepositNoteList(list);
  if (notes.length === 0) return 'No deposit notes recorded yet.';
  const active = notes.filter((n) => n.supersededBy === '');
  const superseded = notes.length - active.length;
  const activeCents = active.reduce((sum, n) => sum + n.amountCents, 0);
  return `${notes.length} deposit note${notes.length === 1 ? '' : 's'} (${active.length} active, ${superseded} superseded); active notes total ${formatRs(activeCents)}.`;
}

export function depositBalanceText(balance) {
  // A forged balance whose fields throw on read states nothing,
  // never a crash in the panel.
  try { return depositBalanceTextInner(balance); } catch {
    return 'Balance not stated: the opening amount held is unusable.';
  }
}

function depositBalanceTextInner(balance) {
  // A forged or half-built balance object states nothing: every
  // figure must be a real integer before it is printed as money.
  if (!balance || !Number.isSafeInteger(balance.openingCents)
    || !Number.isSafeInteger(balance.notesCents) || !Number.isSafeInteger(balance.balanceCents)
    || balance.openingCents + balance.notesCents !== balance.balanceCents
    || !Number.isInteger(balance.activeCount) || balance.activeCount < 0
    || !Number.isInteger(balance.supersededCount) || balance.supersededCount < 0) {
    return 'Balance not stated: the opening amount held is unusable.';
  }
  return `Opening ${formatRs(balance.openingCents)} + active notes ${formatRs(balance.notesCents)} = balance ${formatRs(balance.balanceCents)} (${balance.activeCount} active, ${balance.supersededCount} superseded).`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function depositNoteHtml(note) {
  const normalized = normalizeDepositNote(note);
  if (!normalized) return '<p>Deposit note not recorded: its inputs are incomplete.</p>';
  const who = normalized.customerName || normalized.customerId;
  const periodPart = normalized.period ? ` · period ${escapeHtml(normalized.period)}` : '';
  const supersededPart = normalized.supersededBy
    ? ` · superseded by ${escapeHtml(normalized.supersededBy)} on ${escapeHtml(normalized.supersededDate)} (kept in history, not counted)`
    : '';
  return `<div>${escapeHtml(who)} · deposit ${escapeHtml(normalized.depositId)} · ${escapeHtml(depositNoteKindLabel(normalized.kind))}${periodPart} · ${escapeHtml(normalized.basis)} · ${escapeHtml(formatRs(normalized.amountCents))} · ${escapeHtml(normalized.noteDate)}${supersededPart}</div>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  // A cell starting = + - or @ can run as a spreadsheet formula on
  // open; a plain signed number (a negative amount) is not one.
  if (/^[ \t]*[=+\-@|%]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text.trim())) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function depositNoteCsv(list) {
  const notes = normalizeDepositNoteList(list);
  const header = 'id,deposit id,customer,kind,period,basis,amount (Rs),date,superseded by,superseded date';
  const rows = notes.map((n) => [
    n.id,
    n.depositId,
    n.customerName || n.customerId,
    depositNoteKindLabel(n.kind),
    n.period,
    n.basis,
    (n.amountCents / 100).toFixed(2),
    n.noteDate,
    n.supersededBy,
    n.supersededDate,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function depositNoteFilename() {
  return 'deposit-notes.csv';
}
