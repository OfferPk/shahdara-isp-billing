// Plan 284 (Plan 203-350) — Customer document receipt note.
//
// A CNIC copy or a form handed in at the shop is taken with no
// receipt record, so the customer cannot later prove they gave it.
// This module adds only the missing piece: one receipt note per
// document received — the customer, the document type in plain
// words, the date received, and who received it.
//
// What this module is NOT, stated plainly:
//   - It is not a terms acknowledgement. That record says a
//     customer agreed to terms; this module only records that a
//     document was handed in, and the terms record is neither
//     read nor rewritten here. The caller supplies the customer,
//     the document type, and the date, and this module never
//     touches any terms record.
//   - It stores no document image or copy. A receipt note names
//     the document type in plain words only; there is no field
//     for an image, a scan, or a file, and this module never
//     uploads or stores any document copy.
//   - It never changes any customer record, bill, or payment.
//     Recording a receipt creates no bill and changes no
//     customer; this module holds no bill or payment field beyond
//     the names on the receipt itself, so there is nothing here
//     that could rewrite one. A wrong note is removed and
//     recorded again; there is no edit function.
//
// How the module keeps those fences:
//   - It is pure and import-free: the caller supplies every
//     receipt note, and the module never reads storage, the
//     clock, or the network, and never mutates an input.
//   - A note with no id, no customer, no document type, no
//     receiver, or no strict date received is refused outright.
//     Unknown fields are dropped, so a note can never grow a
//     customer, bill, or payment field, and never a document
//     image field.
//   - A duplicate id is never rewritten.
//   - A customer page lists that customer's receipt notes by
//     date, with the document type and the receiver named.

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const PLACEHOLDERS = new Set(['', '-', '--', '—', '–', 'n/a', 'na', 'n.a.', 'none', 'null', 'undefined', 'not set', 'not-set', 'unknown', 'tbd', 'false', 'نامعلوم', '.', 'not recorded', 'not recorded yet', 'not yet recorded', 'to be confirmed', 'yet to be confirmed', 'pending verification', 'awaiting confirmation', 'not available', 'not applicable', 'not provided', 'not entered', 'not known', 'not given', 'no data', 'no record', 'tbc', 'pending']);

function text(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKC')
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\uFEFF\u00AD\u061C\u0640\u2060\u034F\uFE0F\u061D\u180E\u2065]/g, '')
    .replace(/\u200B/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function idText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return text(value).replace(/\s+/g, '');
}

function idKey(value) {
  const key = foldDigits(idText(value)).toLowerCase()
    .replace(/^#+/, '').replace(/,/g, '').replace(/\.0+$/, '');
  return key.replace(/(^|\D)0+(?=\d)/g, '$1');
}

function isPlaceholder(value) {
  if (typeof value === 'number') return false;
  return PLACEHOLDERS.has(placeholderKey(value));
}

function foldDigits(value) {
  const blocks = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xED0, 0x1040, 0x17E0, 0x1810, 0xFF10];
  return text(value).replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F\u0E50-\u0E59\u0ED0-\u0ED9\u1040-\u1049\u17E0-\u17E9\u1810-\u1819\uFF10-\uFF19]/g,
    ch => String(ch.charCodeAt(0) - blocks.find(start => ch.charCodeAt(0) >= start && ch.charCodeAt(0) <= start + 9)));
}
function unwrapText(value) {
  let out = value;
  for (let i = 0; i < 2; i++) {
    const match = /^\[(.+)\]$|^\((.+)\)$/.exec(out);
    if (!match) break;
    out = (match[1] ?? match[2]).trim();
  }
  return out;
}
function placeholderKey(value) {
  return unwrapText(text(value)).normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[\u0640\u00AD\u200C\u200D]/g, '').toLowerCase()
    .replace(/^[\s\[\](){}<>*_\-.!?:;'\u2018\u2019\u201C\u201D]+/, '')
    .replace(/[\s\[\](){}<>*_\-.!?:;'\u2018\u2019\u201C\u201D]+$/, '').trim();
}
function nameKey(value) {
  return placeholderKey(value).replace(/\s+/g, ' ').trim();
}
function valueKey(value) {
  const clean = unwrapText(text(value));
  const numeric = clean.replace(/,/g, '').replace(/\s+/g, '');
  if (/^[+-]?\d+(\.\d+)?$/.test(numeric)) return String(Number(numeric));
  return nameKey(value);
}
function canonicalDate(value) {
  let out = foldDigits(value);
  out = unwrapText(out).replace(/[\u2212\u2010-\u2015]/g, '-').replace(/\s*-\s*/g, '-');
  out = out.replace(/T.*$/, '').replace(/\s+\d{2}:\d{2}(:\d{2})?$/, '');
  return out;
}
function isGoneRecord(raw) {
  try {
    for (const key of ['isDeleted', 'deleted', 'isArchived', 'archived', 'is_deleted', 'is_archived']) {
      const flag = readField(raw, key);
      if (flag === true || flag === 1 || (typeof flag === 'string' && ['true', 'yes'].includes(placeholderKey(flag)))) return true;
    }
    for (const key of ['deletedAt', 'archivedAt', 'deleted_at', 'archived_at']) {
      const when = readField(raw, key);
      if (when && !isPlaceholder(when)) return true;
    }
    for (const key of ['status', 'state', 'lifecycle']) {
      if (['deleted', 'archived', 'removed', 'gone', 'trashed'].includes(placeholderKey(readField(raw, key)))) return true;
    }
  } catch { return true; }
  return false;
}
function pickField(raw, ...keys) {
  for (const key of keys) {
    const value = readField(raw, key);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}
function badId(value) {
  const key = idKey(value);
  return !key || key === '0' || /^-\d+$/.test(key) || isPlaceholder(value);
}


function receiptKey(entry) {
  return JSON.stringify([nameKey(entry.customer), nameKey(entry.documentType), entry.dateReceived]);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validDocumentReceiptDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(foldDigits(value));
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const limit = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
  return day >= 1 && day <= limit;
}

function readField(obj, key) { try { return obj?.[key]; } catch { return undefined; } }

export function normalizeDocumentReceipt(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (isGoneRecord(raw)) return null;
  const rawId = readField(raw, 'id');
  const id = idText(rawId);
  const customer = unwrapText(text(pickField(raw, 'customer', 'customer_name', 'customerName')));
  const documentType = unwrapText(text(pickField(raw, 'documentType', 'document_type', 'type')));
  const dateReceived = canonicalDate(pickField(raw, 'dateReceived', 'date_received', 'receivedDate', 'received_date', 'date'));
  const receivedBy = unwrapText(text(pickField(raw, 'receivedBy', 'received_by', 'receiver')));
  if (!id || !customer || !documentType) return null;
  if (badId(rawId)) return null;
  if ([customer, documentType, receivedBy].some(isPlaceholder)) return null;
  if (!validDocumentReceiptDate(dateReceived)) return null;
  if (!receivedBy) return null;
  return {
    id,
    customer,
    documentType,
    dateReceived,
    receivedBy,
  };
}

export function normalizeDocumentReceiptList(list) {
  if (!Array.isArray(list)) list = (list && typeof list === 'object') ? [list] : [];
  const seen = new Set();
  const seenReceipts = new Set();
  const out = [];
  for (let index = 0; index < list.length; index++) {
    let raw;
    try { raw = list[index]; } catch { continue; }
    const entry = normalizeDocumentReceipt(raw);
    if (!entry || seen.has(idKey(entry.id)) || seenReceipts.has(receiptKey(entry))) continue;
    seen.add(idKey(entry.id));
    seenReceipts.add(receiptKey(entry));
    out.push(entry);
  }
  return out;
}

export function findDocumentReceipt(list, id) {
  const clean = normalizeDocumentReceiptList(list);
  const wanted = idKey(id);
  if (!wanted) return null;
  return clean.find((entry) => idKey(entry.id) === wanted) ?? null;
}

export function recordDocumentReceipt(list, raw) {
  const clean = normalizeDocumentReceiptList(list);
  const entry = normalizeDocumentReceipt(raw);
  if (!entry) return clean;
  if (clean.some((item) => idKey(item.id) === idKey(entry.id) || receiptKey(item) === receiptKey(entry))) return clean;
  return [...clean, entry];
}

export function removeDocumentReceipt(list, id) {
  const clean = normalizeDocumentReceiptList(list);
  const wanted = idKey(id);
  if (!wanted) return clean;
  return clean.filter((entry) => idKey(entry.id) !== wanted);
}

export function documentReceiptSorted(list) {
  const clean = normalizeDocumentReceiptList(list);
  return [...clean].sort((a, b) => {
    if (a.dateReceived !== b.dateReceived) return a.dateReceived < b.dateReceived ? -1 : 1;
    const aCustomer = nameKey(a.customer);
    const bCustomer = nameKey(b.customer);
    if (aCustomer !== bCustomer) return aCustomer < bCustomer ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function documentReceiptsForCustomer(list, customer) {
  const clean = normalizeDocumentReceiptList(list);
  const wanted = nameKey(customer);
  if (!wanted) return [];
  return documentReceiptSorted(clean.filter((entry) => nameKey(entry.customer) === wanted));
}

export function documentReceiptCustomers(list) {
  const clean = normalizeDocumentReceiptList(list);
  const seen = new Map();
  for (const entry of clean) {
    const key = nameKey(entry.customer);
    if (!seen.has(key)) seen.set(key, entry.customer);
  }
  return [...seen.values()];
}

export function documentReceiptSummaryText(list) {
  const clean = normalizeDocumentReceiptList(list);
  if (clean.length === 0) return 'No document receipts recorded.';
  const word = clean.length === 1 ? 'receipt' : 'receipts';
  return `${clean.length} document ${word} recorded.`;
}

export function documentReceiptText(entry) {
  const clean = normalizeDocumentReceipt(entry);
  if (!clean) return 'No document receipt recorded.';
  return `${clean.customer} — ${clean.documentType} — received ${clean.dateReceived} by ${clean.receivedBy}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function documentReceiptHtml(entry) {
  const clean = normalizeDocumentReceipt(entry);
  if (!clean) return '<p>No document receipt recorded.</p>';
  return `<p>${escapeHtml(documentReceiptText(clean))}</p>`;
}

export function documentReceiptAllHtml(list) {
  const rows = documentReceiptSorted(list);
  if (!rows.length) return '<p>No document receipts recorded.</p>';
  return `<ul>${rows.map((entry) => `<li>${escapeHtml(documentReceiptText(entry))}</li>`).join('')}</ul>`;
}

function csvCell(value) {
  let cell = String(value ?? '');
  const trimmed = cell.trimStart();
  if (/^[=+@]/.test(trimmed) || (/^-/.test(trimmed) && !/^-\d+(\.\d+)?$/.test(trimmed))) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function documentReceiptCsv(list) {
  const rows = documentReceiptSorted(list);
  const lines = ['"id","customer","document type","date received","received by"'];
  for (const entry of rows) {
    lines.push([
      csvCell(entry.id),
      csvCell(entry.customer),
      csvCell(entry.documentType),
      csvCell(entry.dateReceived),
      csvCell(entry.receivedBy),
    ].join(','));
  }
  return lines.join('\n');
}

export function documentReceiptFilename() {
  return 'document-receipts.csv';
}
