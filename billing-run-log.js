// Plan 108 (Plan 101-202) — Monthly billing run log.
//
// One log entry per billing run: run date, operator, bills generated,
// bills skipped (each with its reason), and an exception report
// reference. The log proves afterwards which bills a given month's run
// produced, by whom, and with what exceptions — so a missing bill is
// answered from a record, not from recollection.
//
// Append-only, by design:
//   - An entry, once written, cannot be edited. Re-adding the same id
//     with different data is refused and leaves the original untouched.
//   - The only later change allowed is a dated correction note, appended
//     to the entry's own notes. There is deliberately no edit function
//     and no remove function in this module.
//   - The log itself neither creates nor changes any bill: it records
//     ids and reasons only. Plan 107's exception report is referenced
//     by its reference text, never opened or rewritten here.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is not carried here at all — this log counts bills,
// it never prices them.

function foldDigits(text) {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) % 16));
}

function cleanText(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  return foldDigits(String(value).normalize('NFKC'))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PLACEHOLDER_RE = /^(n\/?a|not set|unknown|none|null|undefined|[-—–.]+)$/i;

function isPlaceholder(value) {
  const text = cleanText(value).replace(/\u0640/g, '').toLowerCase()
    .replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').replace(/[.!?،؛:]+$/g, '').trim();
  return !text || PLACEHOLDER_RE.test(text) || /^(not available|no operator|no name|na)$/.test(text);
}
function pickText(...values) {
  for (const value of values) {
    const text = cleanText(value);
    if (text && !isPlaceholder(text)) return text;
  }
  return '';
}
function canonId(value) {
  return cleanText(value).toLowerCase().replace(/^#+/, '').replace(/\s*([-_])\s*/g, '$1')
    .replace(/\s+/g, '').replace(/[.,;]+$/g, '');
}
function canonMonth(value) {
  const text = cleanText(value);
  const m = /^([1-9]\d{3})[-/.](0?[1-9]|1[0-2])(?:[-/.]\d{1,2})?(?:[T ].*)?$/.exec(text)
    || /^([1-9]\d{3})(0[1-9]|1[0-2])$/.exec(text);
  return m ? `${m[1]}-${String(Number(m[2])).padStart(2, '0')}` : '';
}
function canonDate(value) {
  const text = cleanText(value);
  const m = /^([1-9]\d{3})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(text);
  if (!m) return '';
  const out = `${m[1]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
  return validBillingRunDate(out) ? out : '';
}
const GONE_RE = /^(deleted|voided|void|cancelled|canceled|archived|trashed|removed|inactive)$/;
function truthyFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && /^(true|yes|haan|1|archived|deleted|voided)$/i.test(cleanText(value).replace(/[.!]+$/g, '')));
}
function isGoneRecord(value) {
  if (!value || typeof value !== 'object') return false;
  for (const key of ['status', 'state', 'lifecycle']) {
    const text = cleanText(value[key]).toLowerCase().replace(/[_-]+/g, ' ').replace(/[.!]+$/g, '').trim();
    if (GONE_RE.test(text)) return true;
  }
  return ['deleted', 'archived', 'voided', 'trashed', 'isDeleted', 'isArchived'].some((k) => truthyFlag(value[k]));
}
function finiteCount(value) {
  if (typeof value === 'boolean' || value === null || value === undefined) return null;
  const n = Number(cleanText(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+@|%\t\r]/.test(text) || (/^-/.test(text) && !/^-\d+(\.\d+)?$/.test(text))) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Billing month key: YYYY-MM. */
export function validBillingRunMonth(value) {
  if (typeof value !== 'string') return false;
  const folded = foldDigits(value.normalize('NFKC').trim());
  return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(folded);
}

/** Strict calendar date: YYYY-MM-DD that really exists. */
export function validBillingRunDate(value) {
  if (typeof value !== 'string') return false;
  const folded = foldDigits(value.normalize('NFKC').trim());
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(folded)) return false;
  const [year, month, day] = folded.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const built = new Date(Date.UTC(year, month - 1, day));
  return built.getUTCFullYear() === year && built.getUTCMonth() === month - 1 && built.getUTCDate() === day;
}

function cleanIdList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    for (const part of String(item ?? '').split(/[,;|]/)) {
      const id = cleanText(part).replace(/[.,;]+$/g, '');
      const key = canonId(id);
      if (!id || isPlaceholder(id) || seen.has(key)) continue;
      seen.add(key);
      out.push(id);
    }
  }
  return out;
}

function splitIdList(value) {
  if (Array.isArray(value)) return cleanIdList(value);
  if (typeof value === 'string' || typeof value === 'number') return cleanIdList([value]);
  return [];
}

/**
 * One skipped bill: a bill id and the reason it was skipped. The reason
 * is mandatory — a skipped bill without a reason is exactly the gap
 * this log exists to close. Customer fields are optional context.
 * Returns null when half-formed. Unknown fields are dropped.
 */
export function normalizeSkippedBill(value) {
  if (!value || typeof value !== 'object') return null;
  const billId = pickText(value.billId, value.id, value.bill_id);
  const reason = pickText(value.reason, value.skipReason, value.skip_reason);
  if (!billId || !reason) return null;
  return {
    billId,
    customerId: pickText(value.customerId, value.customer_id),
    customerName: pickText(value.customerName, value.name),
    reason,
  };
}

export function normalizeSkippedBillList(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const row = normalizeSkippedBill(item);
    if (row) out.push(row);
  }
  return out;
}

function normalizeCorrectionNote(value) {
  if (!value || typeof value !== 'object') return null;
  const note = pickText(value.note, value.text);
  const date = canonDate(value.date ?? value.noteDate);
  if (!note || !date) return null;
  return { note, date };
}
function noteKey(note) {
  return `${cleanText(note.note).toLowerCase().replace(/[.!]+$/g, '')}|${note.date}`;
}

/**
 * One run log entry. Half-formed entries are refused (null): no id, no
 * run month, no real run date, no operator, or a skipped bill without
 * a reason. Unknown fields are dropped, so an entry can never grow
 * bill, payment, or price fields of its own.
 */
export function normalizeBillingRun(value) {
  if (!value || typeof value !== 'object') return null;
  if (isGoneRecord(value)) return null;
  const id = pickText(value.id, value.runId, value.run_id);
  const runMonth = canonMonth(value.runMonth ?? value.month ?? value.billingMonth);
  const runDate = canonDate(value.runDate ?? value.date);
  const operator = pickText(value.operator, value.operatorName, value.runBy, value.createdBy);
  if (!id || !runMonth || !runDate || !operator) return null;
  if (value.skippedBills !== undefined && value.skippedBills !== null && !Array.isArray(value.skippedBills)) return null;
  const skippedBills = normalizeSkippedBillList(value.skippedBills);
  if (Array.isArray(value.skippedBills) && value.skippedBills.length > 0 && skippedBills.length !== value.skippedBills.length) return null;
  const skippedIds = skippedBills.map((row) => canonId(row.billId));
  if (new Set(skippedIds).size !== skippedIds.length) return null;
  const generatedBillIds = splitIdList(value.generatedBillIds ?? value.billIds);
  if (generatedBillIds.some((billId) => skippedIds.includes(canonId(billId)))) return null;
  const notes = [];
  if (Array.isArray(value.notes)) {
    for (const item of value.notes) {
      const note = normalizeCorrectionNote(item);
      if (note && !notes.some((n) => noteKey(n) === noteKey(note))) notes.push(note);
    }
  }
  return {
    id,
    runMonth,
    runDate,
    operator,
    generatedBillIds,
    skippedBills,
    exceptionReportRef: pickText(value.exceptionReportRef, value.exceptionRef, value.exception_report_ref),
    notes,
  };
}

export function normalizeBillingRunList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    let entry = null;
    try { entry = normalizeBillingRun(item); } catch { entry = null; }
    if (!entry || seen.has(canonId(entry.id))) continue;
    seen.add(canonId(entry.id));
    out.push(entry);
  }
  return out;
}

/**
 * Append one entry. Returns the new list, or null when the entry is
 * half-formed or its id is already logged — an existing entry is never
 * edited, so a re-add with different data leaves the original exactly
 * as it was.
 */
export function addBillingRun(list, entry) {
  const clean = normalizeBillingRunList(list);
  const next = normalizeBillingRun(entry);
  if (!next) return null;
  if (clean.some((item) => canonId(item.id) === canonId(next.id))) return null;
  return [...clean, next];
}

/**
 * The only later change allowed: append a dated correction note to one
 * entry. Returns the new list, or null when the run is unknown, the
 * note is blank, or the date is not real. Every other field of the
 * entry is carried over untouched.
 */
export function annotateBillingRun(list, correction) {
  const clean = normalizeBillingRunList(list);
  if (!correction || typeof correction !== 'object') return null;
  const runId = pickText(correction.runId, correction.id);
  const note = normalizeCorrectionNote(correction);
  if (!runId || !note) return null;
  let found = false;
  const next = clean.map((entry) => {
    if (canonId(entry.id) !== canonId(runId)) return entry;
    found = true;
    if (entry.notes.some((n) => noteKey(n) === noteKey(note))) return entry;
    return { ...entry, notes: [...entry.notes, note] };
  });
  return found ? next : null;
}

/** How many bills this run generated. */
export function billingRunGeneratedCount(entry) {
  const clean = normalizeBillingRun(entry);
  return clean ? clean.generatedBillIds.length : 0;
}

export function billingRunsForMonth(list, month) {
  const clean = normalizeBillingRunList(list);
  const wanted = canonMonth(month);
  if (!wanted) return [];
  return clean.filter((entry) => entry.runMonth === wanted);
}

function normalizeBillRef(value) {
  if (!value || typeof value !== 'object') return null;
  if (isGoneRecord(value)) return null;
  const id = pickText(value.id, value.billId, value.bill_id);
  const month = canonMonth(value.month ?? value.billMonth ?? value.billingMonth);
  if (!id || !month) return null;
  return { id, month };
}

/**
 * Check one entry against the bills issued for its month, on the same
 * fixture: expected = the bills carrying this run's month, generated =
 * the entry's own ids. A mismatch is reported plainly as missing and
 * extra ids — never silently corrected, and no bill is touched.
 */
export function verifyBillingRun(entry, bills) {
  const clean = normalizeBillingRun(entry);
  if (!clean) return null;
  const refs = [];
  if (Array.isArray(bills)) {
    for (const item of bills) {
      const ref = normalizeBillRef(item);
      if (ref && ref.month === clean.runMonth) refs.push(ref);
    }
  }
  const seenRef = new Set();
  const expectedIds = refs.filter((ref) => {
    const key = canonId(ref.id);
    if (seenRef.has(key)) return false;
    seenRef.add(key);
    return true;
  }).map((ref) => ref.id);
  const generated = new Set(clean.generatedBillIds.map(canonId));
  const expected = new Set(expectedIds.map(canonId));
  const missingBillIds = expectedIds.filter((id) => !generated.has(canonId(id)));
  const extraBillIds = clean.generatedBillIds.filter((id) => !expected.has(canonId(id)));
  return {
    runId: clean.id,
    runMonth: clean.runMonth,
    expectedCount: expectedIds.length,
    generatedCount: clean.generatedBillIds.length,
    skippedCount: clean.skippedBills.length,
    matches: missingBillIds.length === 0 && extraBillIds.length === 0,
    missingBillIds,
    extraBillIds,
  };
}

export function billingRunSummaryText(list) {
  const clean = normalizeBillingRunList(list);
  const generated = clean.reduce((sum, entry) => sum + entry.generatedBillIds.length, 0);
  const skipped = clean.reduce((sum, entry) => sum + entry.skippedBills.length, 0);
  return `${clean.length} run${clean.length === 1 ? '' : 's'} logged · ${generated} bill${generated === 1 ? '' : 's'} generated · ${skipped} skipped`;
}

export function billingRunHtml(entry, verification) {
  const clean = normalizeBillingRun(entry);
  if (!clean) return '';
  const check = verification && canonId(verification.runId) === canonId(clean.id)
    && Array.isArray(verification.missingBillIds) && Array.isArray(verification.extraBillIds)
    && finiteCount(verification.generatedCount) !== null && finiteCount(verification.expectedCount) !== null
    ? { ...verification, generatedCount: finiteCount(verification.generatedCount), expectedCount: finiteCount(verification.expectedCount),
        missingBillIds: verification.missingBillIds.map((x) => cleanText(x)).filter(Boolean),
        extraBillIds: verification.extraBillIds.map((x) => cleanText(x)).filter(Boolean) } : null;
  const checkLine = !check
    ? ''
    : check.matches
      ? `<p>✓ Count matches this month's bills (${check.generatedCount} generated, ${check.expectedCount} issued).</p>`
      : `<p>⚠️ Count does not match: ${check.missingBillIds.length > 0 ? `missing ${escapeHtml(check.missingBillIds.join(', '))}` : ''}${check.missingBillIds.length > 0 && check.extraBillIds.length > 0 ? '; ' : ''}${check.extraBillIds.length > 0 ? `extra ${escapeHtml(check.extraBillIds.join(', '))}` : ''} (generated ${check.generatedCount}, issued ${check.expectedCount}).</p>`;
  const skippedLine = clean.skippedBills.length === 0
    ? '<p>No bills skipped.</p>'
    : `<ul>${clean.skippedBills.map((row) => `<li>${escapeHtml(row.billId)}${row.customerName ? ` · ${escapeHtml(row.customerName)}` : ''} — ${escapeHtml(row.reason)}</li>`).join('')}</ul>`;
  const notesLine = clean.notes.length === 0
    ? ''
    : `<p>Correction notes: ${clean.notes.map((item) => `${escapeHtml(item.date)}: ${escapeHtml(item.note)}`).join(' · ')}</p>`;
  return `<div><p><strong>${escapeHtml(clean.runMonth)}</strong> · run ${escapeHtml(clean.runDate)} by ${escapeHtml(clean.operator)} · ${clean.generatedBillIds.length} bill${clean.generatedBillIds.length === 1 ? '' : 's'} generated, ${clean.skippedBills.length} skipped${clean.exceptionReportRef ? ` · exception report: ${escapeHtml(clean.exceptionReportRef)}` : ''}</p>${checkLine}${skippedLine}${notesLine}</div>`;
}

export function billingRunCsv(list) {
  const clean = normalizeBillingRunList(list);
  const header = 'run_id,run_month,run_date,operator,generated_count,generated_bill_ids,skipped_count,skipped_bills,exception_report_ref,correction_notes';
  const rows = clean.map((entry) => [
    entry.id,
    entry.runMonth,
    entry.runDate,
    entry.operator,
    entry.generatedBillIds.length,
    entry.generatedBillIds.join('; '),
    entry.skippedBills.length,
    entry.skippedBills.map((row) => `${row.billId}: ${row.reason}`).join('; '),
    entry.exceptionReportRef,
    entry.notes.map((item) => `${item.date}: ${item.note}`).join('; '),
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function billingRunFilename() {
  return 'billing-run-log.csv';
}
