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
  // A slash/dot spelling (2026/12/21, 2026.12.21) is the same day
  // and stores canonical; an impossible day still refuses below.
  if (typeof value !== 'string') return '';
  const folded = value.trim()
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uFF10-\uFF19]/g, ch => String(ch.charCodeAt(0) - 0xFF10));
  // The strict ISO validator stays strict: a hyphen date is
  // returned exactly as written (2026-11-6 stays invalid).
  const match = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(folded);
  if (!match) return folded;
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

export function validCustomerRecordMergeDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(canonicalCustomerRecordMergeDay(value));
  if (!match) return false;
  const year = Number(match[1]);
  // An absurd year (0001, 9999) is no merge date.
  if (year < 2000 || year > 2100) return false;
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
    ? value.normalize('NFKC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').trim().replace(/\s+/g, ' ')
    : '';
}

function cleanCustomerRecordMergeRef(value) {
  // An Urdu/Arabic-Indic digit spelling of a record reference is
  // that same record (cust-۱ is cust-1), everywhere it is read.
  return cleanCustomerRecordMergeText(value)
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660));
}

function customerRecordMergeRefKey(value) {
  const key = cleanCustomerRecordMergeRef(value).toLowerCase();
  // A leading-zero numeric spelling is the same record (001 is 1).
  if (/^\d+$/.test(key)) return key.replace(/^0+(?=\d)/, '');
  // Slash/dot/underscore/space spellings of one reference (C/1,
  // C.1, C_1, C 1) are the same record as C-1: a record must
  // never merge into itself under a second spelling.
  return key.replace(/(?<=[\p{L}\p{N}])[\s\/._]+(?=[\p{L}\p{N}])/gu, '-');
}

const CUSTOMER_RECORD_MERGE_PLACEHOLDERS = ['', '—', '–', '-', 'na', 'null', 'none', 'nil', 'notset', 'unknown', 'undefined', 'false', 'true', 'nan', 'tbd', 'pending', 'notapplicable', 'tobedecided', '?', 'نامعلوم', 'کوئی نہیں'];
const CUSTOMER_RECORD_MERGE_PLACEHOLDER_WORDS = new Set(['na', 'n', 'a', 'null', 'none', 'nil', 'not',
  'set', 'unknown', 'undefined', 'false', 'true', 'nan', 'tbd', 'pending', 'applicable', 'to', 'be',
  'decided', 'missing', 'blank', 'known', 'available', 'yet', 'still', 'currently', 'now', 'no',
  'نامعلوم', 'معلوم', 'نہیں', 'خالی', 'کوئی']);
const mergeSafeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };

function isCustomerRecordMergePlaceholder(value) {
  if (CUSTOMER_RECORD_MERGE_PLACEHOLDERS
    .includes(value.toLowerCase().replace(/[\s./_-]+/g, ''))) return true;
  // A compound placeholder ("unknown / pending",
  // "نامعلوم / کوئی نہیں") names no operator, approver or field.
  const words = value.toLowerCase().split(/[^\p{L}\p{N}]+/gu).filter(Boolean);
  return words.length > 1 && words.every((word) => CUSTOMER_RECORD_MERGE_PLACEHOLDER_WORDS.has(word));
}

// The same absurd-figure ceiling the dues guards use: over
// Rs 999,999,999 is damaged input, never merged dues.
const CUSTOMER_RECORD_MERGE_DUES_CAP = 999999999;
export function normalizeCustomerRecordMergeDues(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 && value <= CUSTOMER_RECORD_MERGE_DUES_CAP ? value : null;
  }
  if (typeof value === 'string') {
    // Urdu/Arabic-Indic digits from an Urdu keyboard and grouped
    // thousands (3,000) are the same whole rupees; anything past the
    // safe-integer range is refused instead of stored imprecisely.
    const text = value.trim()
      .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
      .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\uFF10-\uFF19]/g, ch => String(ch.charCodeAt(0) - 0xFF10))
      .replace(/\u066C/g, ',')
      .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
    // Space-grouped thousands (3 000) are the same whole rupees;
    // a malformed grouping (30 00) still refuses.
    if (!/^\d+$/.test(text) && !/^\d{1,3}([, ]\d{3})+$/.test(text)) return null;
    const amount = Number(text.replace(/[, ]/g, ''));
    return Number.isSafeInteger(amount) && amount <= CUSTOMER_RECORD_MERGE_DUES_CAP ? amount : null;
  }
  return null;
}

function normalizeCustomerRecordMergeRefList(value, isRef = false) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    let item;
    try { item = raw[i]; } catch { continue; }
    const text = isRef ? cleanCustomerRecordMergeRef(item) : cleanCustomerRecordMergeText(item);
    if (!text) continue;
    // A placeholder field carried over ("unknown", "-") names no field.
    if (!isRef && isCustomerRecordMergePlaceholder(text)) continue;
    const key = isRef ? customerRecordMergeRefKey(text) : text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

export function normalizeCustomerRecordMerge(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanCustomerRecordMergeRef(mergeSafeGet(raw, 'id'));
  const survivingRecord = cleanCustomerRecordMergeRef(mergeSafeGet(raw, 'survivingRecord'));
  const mergedAwayRecord = cleanCustomerRecordMergeRef(mergeSafeGet(raw, 'mergedAwayRecord'));
  const operator = cleanCustomerRecordMergeText(mergeSafeGet(raw, 'operator'));
  const approver = cleanCustomerRecordMergeText(mergeSafeGet(raw, 'approver'));
  const mergeDate = canonicalCustomerRecordMergeDay(cleanCustomerRecordMergeText(mergeSafeGet(raw, 'mergeDate')));
  const mergedDues = normalizeCustomerRecordMergeDues(mergeSafeGet(raw, 'mergedDues'));
  if (!id) return null;
  if (!survivingRecord) return null;
  if (!mergedAwayRecord) return null;
  if (customerRecordMergeRefKey(survivingRecord) === customerRecordMergeRefKey(mergedAwayRecord)) return null;
  // A placeholder operator/approver ("unknown", نامعلوم) is no
  // audit trail at all: the second pair of eyes must be a person.
  const placeholder = isCustomerRecordMergePlaceholder;
  // A placeholder note id or record reference names no merge and
  // no record: the audit trail must point at real records.
  if (placeholder(id) || placeholder(survivingRecord) || placeholder(mergedAwayRecord)) return null;
  // A zero reference names no record: it can never survive a
  // merge, be merged away, or carry the audit note.
  if (/^0+$/.test(id) || /^0+$/.test(survivingRecord) || /^0+$/.test(mergedAwayRecord)) return null;
  if (!operator || placeholder(operator)) return null;
  if (!approver || placeholder(approver)) return null;
  // The approver is the second pair of eyes: the operator approving
  // their own merge is no approval at all.
  if (operator.toLowerCase() === approver.toLowerCase()) return null;
  if (!validCustomerRecordMergeDay(mergeDate)) return null;
  if (mergedDues === null) return null;
  const recordsMerged = normalizeCustomerRecordMergeRefList(mergeSafeGet(raw, 'recordsMerged'), true);
  const fieldsCarriedOver = normalizeCustomerRecordMergeRefList(mergeSafeGet(raw, 'fieldsCarriedOver'));
  const merged = recordsMerged.length ? recordsMerged : [survivingRecord, mergedAwayRecord];
  if (!merged.some((ref) => customerRecordMergeRefKey(ref) === customerRecordMergeRefKey(survivingRecord))) return null;
  if (!merged.some((ref) => customerRecordMergeRefKey(ref) === customerRecordMergeRefKey(mergedAwayRecord))) return null;
  // The note merges exactly two records: a third reference in
  // recordsMerged would claim a record merged whose dues and
  // history this note never reconciles.
  if (merged.some((ref) => customerRecordMergeRefKey(ref) !== customerRecordMergeRefKey(survivingRecord)
    && customerRecordMergeRefKey(ref) !== customerRecordMergeRefKey(mergedAwayRecord))) return null;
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
  for (let i = 0; i < list.length; i += 1) {
    let raw;
    // A list element whose getter throws is skipped; the rest of
    // the audit trail still loads.
    try { raw = list[i]; } catch { continue; }
    const clean = normalizeCustomerRecordMerge(raw);
    if (!clean) continue;
    // A restored or imported list can carry the same note twice (or
    // merge one record away twice): first spelling wins, counts and
    // the CSV must never double-count a merge.
    const idKey = customerRecordMergeRefKey(clean.id);
    const awayKey = customerRecordMergeRefKey(clean.mergedAwayRecord);
    if (seenIds.has(idKey) || seenMergedAway.has(awayKey)) continue;
    // A stored list must not resurrect a cycle record() refuses: a
    // record already merged away cannot survive a later note. (A
    // genuine chain — the survivor later merged into a third
    // record — still loads, exactly as record() allows.)
    if (seenMergedAway.has(customerRecordMergeRefKey(clean.survivingRecord))) continue;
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
  if (known.some((item) => customerRecordMergeRefKey(item.id) === customerRecordMergeRefKey(clean.id))) return known;
  if (known.some((item) => customerRecordMergeRefKey(item.mergedAwayRecord) === customerRecordMergeRefKey(clean.mergedAwayRecord))) return known;
  // A record already merged away cannot become the survivor of a new
  // merge; that would reverse a recorded merge into a cycle.
  if (known.some((item) => customerRecordMergeRefKey(item.mergedAwayRecord) === customerRecordMergeRefKey(clean.survivingRecord))) return known;
  return [...known, clean];
}

export function customerRecordMergeForSurvivor(list, survivingRecord) {
  const known = normalizeCustomerRecordMergeList(list);
  const wanted = customerRecordMergeRefKey(survivingRecord);
  if (!wanted) return null;
  const matches = known.filter((item) => customerRecordMergeRefKey(item.survivingRecord) === wanted);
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
    const key = customerRecordMergeRefKey(item.mergedAwayRecord);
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const reference = cleanCustomerRecordMergeRef(mergeSafeGet(raw, 'reference'));
  if (!reference) return null;
  const dues = normalizeCustomerRecordMergeDues(mergeSafeGet(raw, 'dues'));
  const history = [];
  const seenHistory = new Set();
  // A history getter that throws reads as no history entries,
  // never a crash that loses the merged-dues check.
  const rawHistory = mergeSafeGet(raw, 'history');
  if (Array.isArray(rawHistory)) {
    for (let i = 0; i < rawHistory.length; i += 1) {
      let entry;
      try { entry = rawHistory[i]; } catch { continue; }
      if (!entry || typeof entry !== 'object') continue;
      const text = cleanCustomerRecordMergeText(mergeSafeGet(entry, 'text'));
      if (!text) continue;
      const date = canonicalCustomerRecordMergeDay(cleanCustomerRecordMergeText(mergeSafeGet(entry, 'date')));
      // An impossible date (2026-02-30) is unknown, not a real day
      // to sort history by; the entry text itself is kept.
      const cleanEntry = { date: validCustomerRecordMergeDay(date) ? date : '', text };
      // The same entry imported twice in one record is one piece
      // of history, never two.
      const historyKey = `${cleanEntry.date}|${cleanEntry.text.toLowerCase()}`;
      if (seenHistory.has(historyKey)) continue;
      seenHistory.add(historyKey);
      history.push(cleanEntry);
    }
  }
  return { reference, dues, history };
}

// Supplied records read one by one: an element whose getter
// throws is skipped, never a crash.
function normalizeCustomerRecordMergeSupplied(records) {
  if (!Array.isArray(records)) return [];
  const out = [];
  for (let i = 0; i < records.length; i += 1) {
    let raw;
    try { raw = records[i]; } catch { continue; }
    const clean = normalizeCustomerRecordMergeRecord(raw);
    if (clean) out.push(clean);
  }
  return out;
}

export function customerRecordMergeMergedHistory(merge, records) {
  const clean = normalizeCustomerRecordMerge(merge);
  if (!clean) return null;
  const supplied = normalizeCustomerRecordMergeSupplied(records);
  const byRef = new Map();
  // First spelling wins: a duplicated supplied record must not let
  // a later corrupt copy silently replace the dues being checked.
  for (const record of supplied) {
    const key = customerRecordMergeRefKey(record.reference);
    if (!byRef.has(key)) byRef.set(key, record);
  }
  const surviving = byRef.get(customerRecordMergeRefKey(clean.survivingRecord));
  const mergedAway = byRef.get(customerRecordMergeRefKey(clean.mergedAwayRecord));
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
  const supplied = normalizeCustomerRecordMergeSupplied(records);
  const byRef = new Map();
  // First spelling wins: a duplicated supplied record must not let
  // a later corrupt copy silently replace the dues being checked.
  for (const record of supplied) {
    const key = customerRecordMergeRefKey(record.reference);
    if (!byRef.has(key)) byRef.set(key, record);
  }
  const surviving = byRef.get(customerRecordMergeRefKey(clean.survivingRecord));
  const mergedAway = byRef.get(customerRecordMergeRefKey(clean.mergedAwayRecord));
  if (!surviving || !mergedAway) return { reconciles: false, expected: null, merged: clean.mergedDues };
  if (surviving.dues === null || mergedAway.dues === null) return { reconciles: false, expected: null, merged: clean.mergedDues };
  const expected = surviving.dues + mergedAway.dues;
  if (!Number.isSafeInteger(expected)) return { reconciles: false, expected: null, merged: clean.mergedDues };
  return { reconciles: expected === clean.mergedDues, expected, merged: clean.mergedDues };
}

export function customerRecordMergeCountsAll(list) {
  const known = normalizeCustomerRecordMergeList(list);
  const surviving = new Set(known.map((item) => customerRecordMergeRefKey(item.survivingRecord)));
  const mergedAway = new Set(known.map((item) => customerRecordMergeRefKey(item.mergedAwayRecord)));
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
  // A fullwidth formula opener (＝2+2) is the same formula after
  // NFKC folding in a spreadsheet, so it opens as text too, and so
  // is one hidden behind invisible/BOM/soft-hyphen characters.
  const openerProbe = text.normalize('NFKC')
    .replace(/^[\s\u0000-\u001F\u007F\u00AD\u034F\u061C\u061D\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE0F\uFEFF]+/, '');
  if (/^[=+\-@]/.test(openerProbe)) text = `'${text}`;
  // A semicolon stays inside the cell: quoted, so a spreadsheet
  // using semicolon delimiters cannot split recordsMerged apart.
  if (/[",\n\r;]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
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
