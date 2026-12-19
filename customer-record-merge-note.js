// Customer record merge note (Plan 348): one audit-trailed merge note per
// merge of two records for the same customer, so dues and history stop
// splitting across both. A note names the surviving record, the record
// merged away, the fields carried over, the operator, the approver, and
// the date. A merge without an approver is refused. The surviving record
// shows the full merged history and the merged-away record stays visible
// as merged, never deleted. Merged dues reconcile to the sum of both
// records on the same fixture. The note only records the merge: it never
// merges or deletes any record by itself and never silently changes any
// bill or payment total. It is distinct from the read-only combined dues
// view, which merges nothing, and from the void and correction pattern
// watch, both untouched. Inputs are never mutated, and the module never
// reads storage, the clock, the network, or the page.

const CUSTOMER_RECORD_MERGE_DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isCustomerRecordMergeLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function canonicalCustomerRecordMergeDay(value) {
  // Urdu/Arabic-Indic/fullwidth digits from an Urdu keyboard are the
  // same calendar date; canonical ASCII is what sorting compares.
  if (typeof value !== 'string') return '';
  return value.trim()
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, ch => String(ch.charCodeAt(0) - 0xFF10));
}

export function validCustomerRecordMergeDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(canonicalCustomerRecordMergeDay(value));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  let lastDay = CUSTOMER_RECORD_MERGE_DAYS_IN_MONTH[month - 1];
  if (month === 2 && isCustomerRecordMergeLeapYear(year)) lastDay = 29;
  return day >= 1 && day <= lastDay;
}

function cleanCustomerRecordMergeText(value) {
  // Internal whitespace (including newlines) collapses to one space so
  // a name or reference can never break the note text or a CSV row.
  // Invisible/bidi characters are stripped first: "Fake\u200B
  // Operator" must not pass as a different approver from "Fake
  // Operator", and a zero-width survivor must not differ from the
  // record merged away. An imported numeric id/reference is the
  // same record as its string spelling.
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').trim().replace(/\s+/g, ' ')
    : '';
}

export function normalizeCustomerRecordMergeDues(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    // Urdu/Arabic-Indic digits from an Urdu keyboard and grouped
    // thousands (3,000) are the same whole rupees; anything past the
    // safe-integer range is refused instead of stored imprecisely.
    const text = value.trim()
      .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
      .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\uFF10-\uFF19]/g, ch => String(ch.charCodeAt(0) - 0xFF10))
      .replace(/\u066C/g, ',');
    if (!/^\d+$/.test(text) && !/^\d{1,3}(,\d{3})+$/.test(text)) return null;
    const amount = Number(text.replace(/,/g, ''));
    return Number.isSafeInteger(amount) ? amount : null;
  }
  return null;
}

function normalizeCustomerRecordMergeRefList(value) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const text = cleanCustomerRecordMergeText(item);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

export function normalizeCustomerRecordMerge(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanCustomerRecordMergeText(raw.id);
  const survivingRecord = cleanCustomerRecordMergeText(raw.survivingRecord);
  const mergedAwayRecord = cleanCustomerRecordMergeText(raw.mergedAwayRecord);
  const operator = cleanCustomerRecordMergeText(raw.operator);
  const approver = cleanCustomerRecordMergeText(raw.approver);
  const mergeDate = canonicalCustomerRecordMergeDay(cleanCustomerRecordMergeText(raw.mergeDate));
  const mergedDues = normalizeCustomerRecordMergeDues(raw.mergedDues);
  if (!id) return null;
  if (!survivingRecord) return null;
  if (!mergedAwayRecord) return null;
  if (survivingRecord.toLowerCase() === mergedAwayRecord.toLowerCase()) return null;
  // A placeholder operator/approver ("unknown", نامعلوم) is no
  // audit trail at all: the second pair of eyes must be a person.
  const placeholder = (v) => ['', '—', '–', 'na', 'null', 'none', 'nil', 'notset', 'unknown', 'نامعلوم', 'کوئی نہیں']
    .includes(v.toLowerCase().replace(/[\s./_-]+/g, ''));
  if (!operator || placeholder(operator)) return null;
  if (!approver || placeholder(approver)) return null;
  // The approver is the second pair of eyes: the operator approving
  // their own merge is no approval at all.
  if (operator.toLowerCase() === approver.toLowerCase()) return null;
  if (!validCustomerRecordMergeDay(mergeDate)) return null;
  if (mergedDues === null) return null;
  const recordsMerged = normalizeCustomerRecordMergeRefList(raw.recordsMerged);
  const fieldsCarriedOver = normalizeCustomerRecordMergeRefList(raw.fieldsCarriedOver);
  const merged = recordsMerged.length ? recordsMerged : [survivingRecord, mergedAwayRecord];
  if (!merged.some((ref) => ref.toLowerCase() === survivingRecord.toLowerCase())) return null;
  if (!merged.some((ref) => ref.toLowerCase() === mergedAwayRecord.toLowerCase())) return null;
  // The note merges exactly two records: a third reference in
  // recordsMerged would claim a record merged whose dues and
  // history this note never reconciles.
  if (merged.some((ref) => ref.toLowerCase() !== survivingRecord.toLowerCase()
    && ref.toLowerCase() !== mergedAwayRecord.toLowerCase())) return null;
  return {
    id,
    survivingRecord,
    mergedAwayRecord,
    recordsMerged: merged,
    fieldsCarriedOver,
    operator,
    approver,
    mergeDate,
    mergedDues,
  };
}

export function normalizeCustomerRecordMergeList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seenIds = new Set();
  const seenMergedAway = new Set();
  for (const raw of list) {
    const clean = normalizeCustomerRecordMerge(raw);
    if (!clean) continue;
    // A restored or imported list can carry the same note twice (or
    // merge one record away twice): first spelling wins, counts and
    // the CSV must never double-count a merge.
    const idKey = clean.id.toLowerCase();
    const awayKey = clean.mergedAwayRecord.toLowerCase();
    if (seenIds.has(idKey) || seenMergedAway.has(awayKey)) continue;
    // A stored list must not resurrect a cycle record() refuses: a
    // record already merged away cannot survive a later note. (A
    // genuine chain — the survivor later merged into a third
    // record — still loads, exactly as record() allows.)
    if (seenMergedAway.has(clean.survivingRecord.toLowerCase())) continue;
    seenIds.add(idKey);
    seenMergedAway.add(awayKey);
    out.push(clean);
  }
  return out;
}

export function recordCustomerRecordMerge(list, merge) {
  const known = normalizeCustomerRecordMergeList(list);
  const clean = normalizeCustomerRecordMerge(merge);
  // A refused merge returns the cleaned list, never the raw input:
  // invalid stored entries must not ride back into the next save.
  if (!clean) return known;
  if (known.some((item) => item.id.toLowerCase() === clean.id.toLowerCase())) return known;
  if (known.some((item) => item.mergedAwayRecord.toLowerCase() === clean.mergedAwayRecord.toLowerCase())) return known;
  // A record already merged away cannot become the survivor of a new
  // merge; that would reverse a recorded merge into a cycle.
  if (known.some((item) => item.mergedAwayRecord.toLowerCase() === clean.survivingRecord.toLowerCase())) return known;
  return [...known, clean];
}

export function customerRecordMergeForSurvivor(list, survivingRecord) {
  const known = normalizeCustomerRecordMergeList(list);
  const wanted = cleanCustomerRecordMergeText(survivingRecord).toLowerCase();
  if (!wanted) return null;
  const matches = known.filter((item) => item.survivingRecord.toLowerCase() === wanted);
  if (matches.length === 0) return null;
  matches.sort((a, b) => (a.mergeDate < b.mergeDate ? -1 : a.mergeDate > b.mergeDate ? 1 : a.id < b.id ? -1 : 1));
  return matches[0];
}

export function customerRecordMergedAway(list) {
  const known = normalizeCustomerRecordMergeList(list);
  const out = [];
  const seen = new Set();
  const sorted = [...known].sort((a, b) => (a.mergeDate < b.mergeDate ? -1 : a.mergeDate > b.mergeDate ? 1 : a.id < b.id ? -1 : 1));
  for (const item of sorted) {
    const key = item.mergedAwayRecord.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      record: item.mergedAwayRecord,
      survivingRecord: item.survivingRecord,
      mergeDate: item.mergeDate,
      noteId: item.id,
    });
  }
  return out;
}

function normalizeCustomerRecordMergeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const reference = cleanCustomerRecordMergeText(raw.reference);
  if (!reference) return null;
  const dues = normalizeCustomerRecordMergeDues(raw.dues);
  const history = [];
  if (Array.isArray(raw.history)) {
    for (const entry of raw.history) {
      if (!entry || typeof entry !== 'object') continue;
      const text = cleanCustomerRecordMergeText(entry.text);
      if (!text) continue;
      const date = canonicalCustomerRecordMergeDay(cleanCustomerRecordMergeText(entry.date));
      // An impossible date (2026-02-30) is unknown, not a real day
      // to sort history by; the entry text itself is kept.
      history.push({ date: validCustomerRecordMergeDay(date) ? date : '', text });
    }
  }
  return { reference, dues, history };
}

export function customerRecordMergeMergedHistory(merge, records) {
  const clean = normalizeCustomerRecordMerge(merge);
  if (!clean) return null;
  const supplied = Array.isArray(records) ? records.map(normalizeCustomerRecordMergeRecord).filter(Boolean) : [];
  const byRef = new Map();
  // First spelling wins: a duplicated supplied record must not let
  // a later corrupt copy silently replace the dues being checked.
  for (const record of supplied) {
    const key = record.reference.toLowerCase();
    if (!byRef.has(key)) byRef.set(key, record);
  }
  const surviving = byRef.get(clean.survivingRecord.toLowerCase());
  const mergedAway = byRef.get(clean.mergedAwayRecord.toLowerCase());
  // A partial sum presented as the merged total would understate the
  // dues: a missing record or unknown dues figure means no history
  // view, the same refusal the reconcile check already makes.
  if (!surviving || !mergedAway || surviving.dues === null || mergedAway.dues === null) return null;
  const history = [];
  for (const [record, ref] of [[surviving, clean.survivingRecord], [mergedAway, clean.mergedAwayRecord]]) {
    if (!record) continue;
    for (const entry of record.history) {
      history.push({ date: entry.date, text: entry.text, record: ref });
    }
  }
  history.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.record !== b.record) return a.record < b.record ? -1 : 1;
    return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
  });
  const dues = surviving.dues + mergedAway.dues;
  if (!Number.isSafeInteger(dues)) return null;
  return {
    survivingRecord: clean.survivingRecord,
    mergedAwayRecord: clean.mergedAwayRecord,
    dues,
    history,
  };
}

export function customerRecordMergeDuesReconciles(merge, records) {
  const clean = normalizeCustomerRecordMerge(merge);
  if (!clean) return { reconciles: false, expected: null, merged: null };
  const supplied = Array.isArray(records) ? records.map(normalizeCustomerRecordMergeRecord).filter(Boolean) : [];
  const byRef = new Map();
  // First spelling wins: a duplicated supplied record must not let
  // a later corrupt copy silently replace the dues being checked.
  for (const record of supplied) {
    const key = record.reference.toLowerCase();
    if (!byRef.has(key)) byRef.set(key, record);
  }
  const surviving = byRef.get(clean.survivingRecord.toLowerCase());
  const mergedAway = byRef.get(clean.mergedAwayRecord.toLowerCase());
  if (!surviving || !mergedAway) return { reconciles: false, expected: null, merged: clean.mergedDues };
  if (surviving.dues === null || mergedAway.dues === null) return { reconciles: false, expected: null, merged: clean.mergedDues };
  const expected = surviving.dues + mergedAway.dues;
  if (!Number.isSafeInteger(expected)) return { reconciles: false, expected: null, merged: clean.mergedDues };
  return { reconciles: expected === clean.mergedDues, expected, merged: clean.mergedDues };
}

export function customerRecordMergeCountsAll(list) {
  const known = normalizeCustomerRecordMergeList(list);
  const surviving = new Set(known.map((item) => item.survivingRecord.toLowerCase()));
  const mergedAway = new Set(known.map((item) => item.mergedAwayRecord.toLowerCase()));
  return { notes: known.length, surviving: surviving.size, mergedAway: mergedAway.size };
}

export function customerRecordMergeSummaryText(list) {
  const counts = customerRecordMergeCountsAll(list);
  if (counts.notes === 0) return 'No customer record merges recorded.';
  return `${counts.notes} merge note${counts.notes === 1 ? '' : 's'} recorded, ${counts.surviving} surviving record${counts.surviving === 1 ? '' : 's'}, ${counts.mergedAway} record${counts.mergedAway === 1 ? '' : 's'} merged away.`;
}

export function customerRecordMergeText(merge) {
  const clean = normalizeCustomerRecordMerge(merge);
  if (!clean) return '';
  const fields = clean.fieldsCarriedOver.length ? `, fields carried over: ${clean.fieldsCarriedOver.join(', ')}` : ', no fields carried over';
  return `${clean.mergeDate} — ${clean.mergedAwayRecord} merged into ${clean.survivingRecord}, approved by ${clean.approver}, merged dues Rs ${clean.mergedDues}${fields}.`;
}

function escapeCustomerRecordMergeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function customerRecordMergeCompare(a, b) {
  if (a.mergeDate !== b.mergeDate) return a.mergeDate < b.mergeDate ? 1 : -1;
  if (a.id !== b.id) return a.id < b.id ? 1 : -1;
  return 0;
}

export function customerRecordMergesHtml(list) {
  const known = normalizeCustomerRecordMergeList(list);
  const items = [...known].sort(customerRecordMergeCompare).map((item) => `<li>${escapeCustomerRecordMergeHtml(customerRecordMergeText(item))}</li>`).join('');
  return `<ul>${items}</ul>`;
}

export function customerRecordMergedAwayHtml(list) {
  const items = customerRecordMergedAway(list).map((entry) => `<li>${escapeCustomerRecordMergeHtml(entry.record)} — merged into ${escapeCustomerRecordMergeHtml(entry.survivingRecord)} on ${escapeCustomerRecordMergeHtml(entry.mergeDate)} (note ${escapeCustomerRecordMergeHtml(entry.noteId)}), kept as merged, never deleted.</li>`).join('');
  return `<ul>${items}</ul>`;
}

function customerRecordMergeCsvCell(value) {
  let text = String(value ?? '');
  // A cell starting with a formula character must open as text in a
  // spreadsheet, never run as a formula.
  if (/^\s*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function customerRecordMergeCsv(list) {
  const known = normalizeCustomerRecordMergeList(list);
  const header = ['id', 'mergeDate', 'survivingRecord', 'mergedAwayRecord', 'recordsMerged', 'fieldsCarriedOver', 'operator', 'approver', 'mergedDues'];
  const lines = [header.map(customerRecordMergeCsvCell).join(',')];
  for (const item of [...known].sort(customerRecordMergeCompare)) {
    lines.push([
      item.id,
      item.mergeDate,
      item.survivingRecord,
      item.mergedAwayRecord,
      item.recordsMerged.join('; '),
      item.fieldsCarriedOver.join('; '),
      item.operator,
      item.approver,
      item.mergedDues,
    ].map(customerRecordMergeCsvCell).join(','));
  }
  return lines.join('\n');
}

export function customerRecordMergeFilename() {
  return 'customer-record-merge-notes.csv';
}
