// Plan 216 (Plan 203-350) — Bill reissue note.
//
// A bill reprinted or reissued for a lost copy looks identical to a
// second bill for the same month, so a reissued bill can be mistaken
// for a new charge. This module is the mark that stops that mistake:
// one reissue note per reissued bill, carrying the original bill
// reference, the reissue date, the reason, and who reissued it. Every
// reissued bill carries a REISSUE mark with the original bill
// reference and date, and reissued bills are listed per customer.
//
// Scope fence, stated plainly:
//   - This marks a copy only. It creates no new bill, no charge,
//     and no total: there is no amount field anywhere in a record,
//     and recording a reissue never changes a total or alters the
//     original bill. There is no edit function and no function
//     that touches any bill, payment, customer, or staff record.
//   - This is NOT receipt reprint control (Plan 121,
//     receipt-reprints.js): that module covers receipts, this one
//     covers bills. Neither module is read or written here, and
//     recording a bill reissue never creates or changes a receipt
//     reprint record.
//   - It is import-free: the caller supplies every note and the
//     module never reads storage, the clock, or the network, and
//     never mutates an input.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     refused, never mapped onto a neighbouring date). Urdu and
//     Arabic-Indic digits fold to ASCII, a case variant of an id
//     or customer is the same record, an exact replay under a
//     fresh id is counted once, and an archived or cancelled
//     note is retired from every list, summary, and export.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 30, 31, 30, 31, 30, 31];
// Bidi controls and zero-width marks can forge a second line or hide
// a spelling variant of the same id; they never survive cleaning.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

function foldDigits(value) {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

// Text that can be shown or matched: a string, or a finite number
// kept as its digits (numeric ids are real ids). A boolean, object,
// or array is never text — it must not become "true" or
// "[object Object]". Whitespace, newlines included, collapses to
// one space so a reason cannot forge a second record line, and
// Urdu digits fold to ASCII so one spelling is one record.
function cleanText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  return foldDigits(foldStored(value.replace(INVISIBLE_RE, ''))).replace(/\s+/g, ' ').trim();
}


// Stored-form rescue (re-audit): fullwidth ASCII and tatweel fold
// away, a compound placeholder ("N/A - name") is no value at all
// while a pure Urdu name is real, and one throwing getter must
// never hide the rest of the row or the list.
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
// Canonical identity: "#BR-001", "br1", and "BR-1" are one record;
// the stored spelling itself is never rewritten.
function canonicalKey(value) {
  const cleaned = cleanText(value).toLowerCase().replace(/^#+/, '').replace(/[^a-z0-9\u0600-\u06FF]/g, '');
  return cleaned.replace(/\d+/g, (run) => String(Number(run)));
}

const foldKey = (value) => cleanText(value).toLowerCase();

function pickText(raw, keys) {
  for (const key of keys) {
    const cleaned = cleanText(safeGet(raw, key));
    if (cleaned && !isPlaceholder(cleaned)) return cleaned;
  }
  return '';
}
function pickOptional(raw, keys) {
  return pickText(raw, keys);
}

function isArchivedRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const flag = safeGet(value, 'archived');
  if (flag === true || flag === 1) return true;
  if (typeof flag === 'string' && ['true', 'yes', 'archived', 'haan', 'ji haan', 'ہاں', 'جی ہاں']
    .includes(foldKey(flag).replace(/[.]+$/, ''))) return true;
  const status = foldKey(safeGet(value, 'status')).replace(/[.]+$/, '');
  return status === 'archived' || status === 'cancelled' || status === 'canceled' || status === 'منسوخ';
}

function canonicalDate(value) {
  const cleaned = cleanText(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  let limit = DAYS_IN_MONTH[month - 1];
  if (month === 2 && (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) limit = 29;
  return day <= limit ? cleaned : null;
}

// A stored dot/slash/datetime date is read as its calendar date;
// the public validator above stays strict ISO only.
function storedDate(value) {
  const cleaned = cleanText(value);
  const m = /^(\d{4})[-\/.](\d{2})[-\/.](\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.exec(cleaned);
  if (!m) return null;
  return canonicalDate(`${m[1]}-${m[2]}-${m[3]}`);
}
function pickDate(raw, keys) {
  for (const key of keys) {
    const date = storedDate(safeGet(raw, key));
    if (date) return date;
  }
  return '';
}

export function validReissueDate(value) {
  return canonicalDate(value) !== null;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

// A spreadsheet must never run a stored cell as a formula, and a
// carriage return must never split one record into two rows.
function csvCell(value) {
  let str = String(value ?? '');
  if (/^\s*[=+\-@|%]/.test(str)) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// Normalise one reissue note, or null when half-formed. Unknown
// fields are dropped, so a note can never grow an amount, a charge,
// or a total field. The id, customer, original bill reference, and
// reissue date are mandatory, because a reissue without them proves
// nothing; the reason and the reissuer are optional plain words.
export function normalizeBillReissue(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isArchivedRecord(raw)) return null;
  // A fallback field still counts when the primary one is unusable
  // (a placeholder, boolean, or garbage date must not bury a real
  // reference), and a placeholder reason/by is simply empty.
  const id = pickText(raw, ['id', 'reissueId']);
  const customer = pickText(raw, ['customer', 'customerName', 'customerId']);
  const originalBillRef = pickText(raw, ['originalBillRef', 'originalBill', 'billRef', 'originalBillId']);
  const reissueDate = pickDate(raw, ['reissueDate', 'date', 'reissuedOn']);
  if (!id || !customer || !originalBillRef || !validReissueDate(reissueDate)) return null;
  return Object.freeze({
    id,
    customer,
    originalBillRef,
    reissueDate,
    reason: pickOptional(raw, ['reason', 'note']),
    reissuedBy: pickOptional(raw, ['reissuedBy', 'by', 'issuedBy']),
  });
}

export function normalizeBillReissueList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenNotes = new Set();
  for (const raw of list) {
    let note = null;
    try { note = normalizeBillReissue(raw); } catch { note = null; }
    if (!note) continue;
    // One note per id (canonical spelling folded), and an
    // exact replay under a fresh id — the double-tap save — is
    // still one reissue, never two.
    const idKey = canonicalKey(note.id);
    const noteKey = [canonicalKey(note.customer), canonicalKey(note.originalBillRef),
      note.reissueDate, foldKey(note.reason), foldKey(note.reissuedBy)].join('|');
    if (seenIds.has(idKey) || seenNotes.has(noteKey)) continue;
    seenIds.add(idKey);
    seenNotes.add(noteKey);
    out.push(note);
  }
  return out;
}

export function findBillReissue(list, id) {
  const wanted = canonicalKey(id);
  if (!wanted) return null;
  return normalizeBillReissueList(list).find((note) => canonicalKey(note.id) === wanted) ?? null;
}

// Record a reissue note. A duplicate id never rewrites the recorded
// note, and a half-formed note leaves the list unchanged.
export function recordBillReissue(list, note) {
  const clean = normalizeBillReissueList(list);
  const next = normalizeBillReissue(note);
  if (!next) return clean;
  if (clean.some((item) => canonicalKey(item.id) === canonicalKey(next.id))) return clean;
  const noteKey = (n) => [canonicalKey(n.customer), canonicalKey(n.originalBillRef), n.reissueDate, foldKey(n.reason), foldKey(n.reissuedBy)].join('|');
  if (clean.some((item) => noteKey(item) === noteKey(next))) return clean;
  return [...clean, next];
}

export function removeBillReissue(list, id) {
  const wanted = canonicalKey(id);
  return normalizeBillReissueList(list).filter((note) => canonicalKey(note.id) !== wanted);
}

// Listed per customer: customer A-Z, then reissue date, then the
// original bill reference, then id.
export function billReissuesSorted(list) {
  return normalizeBillReissueList(list).sort((a, b) =>
    a.customer.localeCompare(b.customer, 'en') ||
    a.reissueDate.localeCompare(b.reissueDate) ||
    a.originalBillRef.localeCompare(b.originalBillRef, 'en', { numeric: true }) ||
    a.id.localeCompare(b.id, 'en', { numeric: true }));
}

export function billReissuesForCustomer(list, customer) {
  // A boolean or object query matches nothing; it must never fall
  // through to the full list. An empty query still lists all.
  if (customer !== null && customer !== undefined && typeof customer !== 'string' && typeof customer !== 'number') return [];
  const query = foldKey(customer);
  if (!query) return billReissuesSorted(list);
  const canonicalQuery = canonicalKey(customer);
  return billReissuesSorted(list).filter((note) =>
    foldKey(note.customer).includes(query) ||
    (canonicalQuery && canonicalKey(note.customer).includes(canonicalQuery)));
}

export function billReissueSummaryText(list) {
  const clean = normalizeBillReissueList(list);
  if (!clean.length) return 'No bill reissues recorded.';
  const customers = new Set(clean.map((note) => canonicalKey(note.customer))).size;
  return `${clean.length} bill reissue${clean.length === 1 ? '' : 's'} recorded for ${customers} customer${customers === 1 ? '' : 's'}.`;
}

// The REISSUE mark a reissued copy carries: the original bill
// reference and the reissue date, so nobody mistakes the copy for a
// new charge.
export function reissueCopyText(originalBillRef, reissueDate) {
  const ref = cleanText(originalBillRef);
  const date = storedDate(reissueDate);
  if (!ref || isPlaceholder(ref) || !date) return '';
  return `REISSUE — Original bill: ${ref}, reissued on ${date}. This is a copy of the original bill, not a new charge.`;
}

export function billReissueText(note) {
  const clean = normalizeBillReissue(note);
  if (!clean) return '';
  const mark = reissueCopyText(clean.originalBillRef, clean.reissueDate);
  const reason = clean.reason ? ` Reason: ${clean.reason}.` : ' No reason noted.';
  const by = clean.reissuedBy ? ` Reissued by: ${clean.reissuedBy}.` : '';
  return `${clean.customer} — ${mark}${reason}${by}`;
}

export function billReissueHtml(note) {
  const clean = normalizeBillReissue(note);
  if (!clean) return '';
  return `<p>${escapeHtml(billReissueText(clean))}</p>`;
}

export function billReissueAllHtml(list) {
  return billReissuesSorted(list).map((note) => billReissueHtml(note)).join('');
}

export function billReissueCsv(list) {
  const rows = [['id', 'customer', 'original_bill_ref', 'reissue_date', 'reason', 'reissued_by']];
  for (const note of billReissuesSorted(list)) {
    rows.push([note.id, note.customer, note.originalBillRef, note.reissueDate, note.reason, note.reissuedBy]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export function billReissueFilename() {
  return 'bill-reissues.csv';
}
