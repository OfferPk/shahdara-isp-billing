// Plan 129 (Plan 101-202) — Collector settlement statement:
// one signed statement per collector per period, instead of a pile
// of day sheets that has to be re-added by hand at settling time.
//
// This module is the STATEMENT only, and nothing else:
//
//   - It is pure and import-free: the caller supplies every figure,
//     and the module never reads storage, the clock, or the network,
//     never imports another module, and never mutates an input.
//     Recording a statement changes no payment, no handover, and no
//     count of any kind — the statement only reads the figures it is
//     given and proves whether they agree.
//   - One statement per collector per period: a second statement for
//     the same collector and period is refused outright, so a period
//     can never carry two answers. A duplicate id is likewise never
//     rewritten (an identical re-save is unchanged, different figures
//     are refused).
//   - The identity the statement proves, in plain words: collected
//     minus handed over minus pending items equals the cash that
//     should still be in hand. The statement's own cash-in-hand
//     figure is compared against that expected figure, and any
//     difference is named plainly — a shortfall when cash in hand is
//     less than expected, an excess when it is more — never hidden
//     by editing a figure.
//   - Every figure can be checked against its source: the caller
//     supplies the day-sheet or ledger totals for the same period,
//     and the check reports, field by field, which figures match,
//     which do not, and which could not be checked because the
//     source figure was unusable. A figure that does not match is
//     named, never silently corrected.
//   - Signing is a separate, one-way act: a statement may be signed
//     once, with a signer and a real date, and a signed statement is
//     never re-signed. An unsigned statement is shown as unsigned,
//     never as signed by somebody.
//   - Periods are YYYY-MM months and dates are real YYYY-MM-DD
//     calendar dates (2026-02-30 is rejected, never guessed).
//     Half-formed statements are refused outright, never stored
//     half-formed. Amounts are integer cents: a plain rupees figure
//     converts exactly once, a `*Cents` figure passes through as-is,
//     and anything else is refused. All four money figures must be
//     zero or positive — a statement never carries a negative
//     collection, handover, pending amount, or cash in hand.


function foldDigits(value) {
  // NFKC first: fullwidth digits/hyphen/dot/comma read as typed.
  // Keycap/Indic digits read as the same figure.
  return String(value).normalize('NFKC').replace(/\uFE0F?\u20E3/g, '')
    .replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
      const code = ch.codePointAt(0);
      if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
      if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
      if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
      return String(code - 0x09e6);
    })
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
}
const stripMarks = text => text.replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
const arabicFold = text => text.replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9').replace(/[\u0629\u0647]/g, '\u06c1');
// A placeholder is an exact word, never a substring: Urdu/compound
// spellings (نامعلوم۔, معلوم نہیں, unknown:) are nobody, while a
// single-letter collector like "A" is a real collector.
const PLACEHOLDERS = new Set(['', '-', '--', 'n/a', 'na', 'n.a', 'unknown', 'none', 'null', 'nil', 'tbd', 'undefined', '?', 'نامعلوم', 'معلوم نہیں', 'not recorded', 'not available']);
function placeholderKey(value) {
  return arabicFold(stripMarks(String(value).normalize('NFKC'))).trim().toLowerCase()
    .replace(/\s+/g, ' ').replace(/[\s.:۔!]+$/g, '');
}
const isPlaceholderText = value => typeof value === 'string' && PLACEHOLDERS.has(placeholderKey(value));
const canonicalStatus = value => typeof value === 'string'
  ? arabicFold(stripMarks(value.normalize('NFKC'))).trim().toLowerCase().replace(/[\s.:۔!]+$/g, '') : '';
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
// Alternate stored keys are read separately: a throwing, blank or
// placeholder primary field never hides the value underneath.
function pickField(obj, keys) {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value === undefined || value === null || value === '') continue;
    if (isPlaceholderText(value)) continue;
    return value;
  }
  return undefined;
}
// Typed money reads whole or not at all: Rs:/PKR, valid comma or space
// grouping, lakh/hazar words and keycap/Indic digits read; malformed
// grouping (1,00,0 / 3 00) is ambiguous and refuses, never stripped.
function parseTypedAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let folded = stripMarks(foldDigits(value.trim())).trim();
  folded = folded.replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '').replace(/\s*(?:\/-|روپے)$/i, '').trim();
  let multiplier = 1;
  const word = folded.match(/\s*(lakh|lac|لاکھ|crore|کروڑ|hazar|hazaar|ہزار)$/i);
  if (word) {
    multiplier = /lakh|lac|لاکھ/i.test(word[1]) ? 100000 : /crore|کروڑ/i.test(word[1]) ? 10000000 : 1000;
    folded = folded.slice(0, word.index).trim();
  }
  const sign = folded.startsWith('-') ? -1 : 1;
  if (sign < 0) folded = folded.slice(1).trim();
  const plain = /^\d+(?:\.\d+)?$|^\.\d+$/.test(folded);
  const comma = /^\d{1,3}(?:,\d{2,3})+(?:\.\d+)?$/.test(folded);
  const space = /^(?:\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d+)?$/.test(folded);
  if (!plain && !comma && !space) return null;
  const n = sign * multiplier * Number(folded.replace(/[, ]/g, ''));
  return Number.isFinite(n) ? n : null;
}
// Stored slash/single-digit spellings canonicalise on reading; the
// strict validators above stay strict.
function canonicalMonth(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})[-\/](\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match || match[1] === '0000') return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? `${match[1]}-${String(month).padStart(2, '0')}` : null;
}
function canonicalDate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(foldDigits(value).trim());
  if (!match) return null;
  return validSettlementDate(`${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`);
}

// Western (1,000,000) and lakh (10,00,000) grouping both read as typed;
// malformed grouping (1,00,0) is still not a figure.
const PLAIN_NUMBER_RE = /^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/;
const PLACEHOLDER_RE = /^(?:[-\u2013\u2014_.?]+|n\/?a|na|unknown|none|null|nil|tbd)$/i;
const GONE_STATUS = new Set(['deleted', 'archived', 'voided', 'void', 'refunded', 'bounced', 'failed', 'inactive', 'cancelled', 'canceled', 'removed', 'منسوخ', 'حذف شدہ', 'محفوظ شدہ']);
function flagOn(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string' && ['true', 'yes', 'on', '1', 'ہاں', 'جی ہاں', '✓'].includes(canonicalStatus(value));
}
function isGoneRecord(record) {
  for (const key of ['deleted', 'isDeleted', 'archived', 'isArchived', 'voided', 'isVoided']) {
    if (flagOn(safeGet(record, key))) return true;
  }
  return GONE_STATUS.has(canonicalStatus(pickField(record, ['status', 'state'])));
}

function parsePlainNumber(value) {
  return parseTypedAmount(value);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strict calendar date: YYYY-MM-DD that really exists, or null. */
export function validSettlementDate(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth ? text : null;
}

/** Strict period month: YYYY-MM with a real month, or null. */
export function validSettlementMonth(value) {
  if (typeof value !== 'string') return null;
  const text = foldDigits(value).trim();
  const match = /^(\d{4})-(\d{2})$/.exec(text);
  if (!match) return null;
  const month = Number(match[2]);
  return Number(match[1]) >= 1 && month >= 1 && month <= 12 ? text : null;
}

function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  // Tatweel, soft hyphen, zero-width and bidi controls never split or
  // spoof an identity: they are removed, not kept as invisible ink.
  return value.normalize('NFKC').replace(/[\u00AD\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

function foldCollector(value) {
  return arabicFold(cleanText(value)).toLowerCase();
}

function isPlaceholder(value) {
  return isPlaceholderText(cleanText(value));
}

/** Canonical id: case, underscore/space and fullwidth variants are one id. */
function foldId(value) {
  return foldDigits(cleanText(value)).toLowerCase().replace(/[\s_]+/g, '-').replace(/-{2,}/g, '-');
}

// A single statement figure above PKR 100,000,000 is damaged data, not
// a collection: refused outright instead of proving a false identity.
const MAX_SETTLEMENT_CENTS = 100_000_000 * 100;

const AMOUNT_ALTERNATES = {
  collectedCents: ['collected_cents'], collected: ['collected_amount'],
  handedOverCents: ['handed_over_cents'], handedOver: ['handed_over_amount', 'handed_over'],
  pendingCents: ['pending_cents'], pending: ['pending_amount'],
  cashInHandCents: ['cash_in_hand_cents'], cashInHand: ['cash_in_hand_amount', 'cash_in_hand'],
  amountCents: ['amount_cents'], amount: ['amount_rupees'],
};
function amountCentsFor(record, centsKey, rupeesKey) {
  if (!record || typeof record !== 'object') return null;
  const centsRaw = pickField(record, [centsKey, ...(AMOUNT_ALTERNATES[centsKey] || [])]);
  if (centsRaw !== undefined && centsRaw !== null && centsRaw !== '') {
    // A stated *Cents figure is never reinterpreted in another unit:
    // fractional/boolean/hex/unsafe cents are refused, not guessed.
    const cents = parsePlainNumber(centsRaw);
    return cents !== null && Number.isSafeInteger(cents) && Math.abs(cents) <= MAX_SETTLEMENT_CENTS ? cents : null;
  }
  const rupees = parsePlainNumber(pickField(record, [rupeesKey, ...(AMOUNT_ALTERNATES[rupeesKey] || [])]));
  if (rupees === null) return null;
  const cents = Math.round(rupees * 100);
  return Number.isSafeInteger(cents) && Math.abs(cents) <= MAX_SETTLEMENT_CENTS ? cents : null;
}

/**
 * One money figure to integer cents, without ever guessing the unit:
 * an integer `*Cents` figure is used as-is, while a plain rupees
 * figure converts exactly once (×100). Anything else is null.
 */
export function settlementAmountCents(value) {
  if (!value || typeof value !== 'object') return null;
  try {
    return amountCentsFor(value, 'amountCents', 'amount');
  } catch {
    return null; // a throwing getter is damaged input, never a crash
  }
}

// Only these keys ever survive normalisation. Anything else on the
// input — including any payment, handover, or count field — is
// dropped, so a statement can never grow into another record.
const SETTLEMENT_KEYS = ['id', 'collector', 'collectorName', 'period', 'statementDate', 'collectedCents', 'handedOverCents', 'pendingCents', 'cashInHandCents', 'preparedBy', 'signedBy', 'signedDate', 'note'];

export function normalizeSettlement(record) {
  if (!record || typeof record !== 'object') return null;
  try {
    return normalizeSettlementInner(record);
  } catch {
    return null; // a throwing getter is damaged input, never a crash
  }
}

function normalizeSettlementInner(record) {
  if (isGoneRecord(record)) return null; // archived/deleted never re-enters
  const id = cleanText(pickField(record, ['id', 'settlementId', 'settlement_id']));
  const collector = cleanText(pickField(record, ['collector', 'collectorId', 'collector_id']));
  const period = canonicalMonth(pickField(record, ['period', 'periodMonth', 'period_month', 'month']));
  const statementDate = canonicalDate(pickField(record, ['statementDate', 'statement_date', 'date']));
  const collectedCents = amountCentsFor(record, 'collectedCents', 'collected');
  const handedOverCents = amountCentsFor(record, 'handedOverCents', 'handedOver');
  const pendingCents = amountCentsFor(record, 'pendingCents', 'pending');
  const cashInHandCents = amountCentsFor(record, 'cashInHandCents', 'cashInHand');
  if (!id || !collector || !period || !statementDate) return null;
  if (isPlaceholder(id) || isPlaceholder(collector)) return null;
  if (collectedCents === null || handedOverCents === null || pendingCents === null || cashInHandCents === null) return null;
  if (collectedCents < 0 || handedOverCents < 0 || pendingCents < 0 || cashInHandCents < 0) return null;
  const signedDateRaw = pickField(record, ['signedDate', 'signed_date']);
  const signedDate = signedDateRaw === undefined ? '' : canonicalDate(signedDateRaw);
  if (signedDateRaw !== undefined && !signedDate) return null;
  const signedBy = cleanText(pickField(record, ['signedBy', 'signed_by']));
  if (signedBy && isPlaceholder(signedBy)) return null;
  if ((signedBy && !signedDate) || (!signedBy && signedDate)) return null;
  const out = {
    id,
    collector,
    collectorName: cleanText(pickField(record, ['collectorName', 'collector_name'])),
    period,
    statementDate,
    collectedCents,
    handedOverCents,
    pendingCents,
    cashInHandCents,
    preparedBy: cleanText(pickField(record, ['preparedBy', 'prepared_by'])),
    signedBy,
    signedDate,
    note: cleanText(pickField(record, ['note', 'notes', 'remarks'])),
  };
  // Prove the fence: the normalised record carries exactly the
  // allowed keys, nothing more.
  if (Object.keys(out).some((key) => !SETTLEMENT_KEYS.includes(key))) return null;
  return out;
}

export function normalizeSettlementList(list) {
  if (!Array.isArray(list)) return [];
  const kept = [];
  const seenIds = new Set();
  const seenCollectorPeriods = new Set();
  for (const item of list) {
    const record = normalizeSettlement(item);
    if (!record) continue;
    // First record wins, both for one id and for one collector and
    // period: a later statement can never silently replace the first.
    if (seenIds.has(foldId(record.id))) continue;
    const key = `${foldCollector(record.collector)}::${record.period}`;
    if (seenCollectorPeriods.has(key)) continue;
    seenIds.add(foldId(record.id));
    seenCollectorPeriods.add(key);
    kept.push(record);
  }
  return kept;
}

/**
 * Add a statement. A duplicate id, or a second statement for the
 * same collector and period, leaves the list exactly unchanged —
 * the caller can tell by comparing lengths, and nothing is ever
 * silently replaced.
 */
export function upsertSettlement(list, record) {
  const normalized = normalizeSettlement(record);
  const base = normalizeSettlementList(list);
  if (!normalized) return base;
  if (base.some((item) => foldId(item.id) === foldId(normalized.id))) return base;
  if (base.some((item) => foldCollector(item.collector) === foldCollector(normalized.collector) && item.period === normalized.period)) return base;
  return [...base, normalized];
}

export function removeSettlement(list, id) {
  const wanted = cleanText(id);
  if (!wanted) return normalizeSettlementList(list);
  return normalizeSettlementList(list).filter((item) => foldId(item.id) !== foldId(wanted));
}

export function findSettlement(list, id) {
  const wanted = cleanText(id);
  if (!wanted) return null;
  return normalizeSettlementList(list).find((item) => foldId(item.id) === foldId(wanted)) || null;
}

export function settlementForCollectorPeriod(list, collector, period) {
  const wantedCollector = cleanText(collector);
  const wantedPeriod = canonicalMonth(period);
  if (!wantedCollector || !wantedPeriod) return null;
  return normalizeSettlementList(list).find(
    (item) => foldCollector(item.collector) === foldCollector(wantedCollector) && item.period === wantedPeriod,
  ) || null;
}

/** One collector's statements, newest period first, then id A–Z. */
export function settlementsForCollector(list, collector) {
  const wanted = cleanText(collector);
  if (!wanted) return [];
  return normalizeSettlementList(list)
    .filter((item) => foldCollector(item.collector) === foldCollector(wanted))
    .sort((a, b) => (a.period !== b.period ? (a.period < b.period ? 1 : -1) : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

/**
 * The identity the statement proves: collected minus handed over
 * minus pending items is the cash that should still be in hand.
 * The difference is the statement's own cash-in-hand figure minus
 * that expected figure: zero means balanced, positive means excess
 * cash in hand, negative means a shortfall.
 */
export function settlementFigures(statement) {
  const record = normalizeSettlement(statement);
  if (!record) return null;
  const expectedInHandCents = record.collectedCents - record.handedOverCents - record.pendingCents;
  const differenceCents = record.cashInHandCents - expectedInHandCents;
  const status = differenceCents === 0 ? 'balanced' : (differenceCents < 0 ? 'shortfall' : 'excess');
  return {
    collectedCents: record.collectedCents,
    handedOverCents: record.handedOverCents,
    pendingCents: record.pendingCents,
    cashInHandCents: record.cashInHandCents,
    expectedInHandCents,
    differenceCents,
    status,
  };
}

export function settlementDifferenceLabel(figures) {
  if (!figures || typeof figures !== 'object' || !Number.isSafeInteger(figures.differenceCents)) return 'Not checkable';
  if (figures.status === 'balanced' && figures.differenceCents !== 0) return 'Not checkable';
  if (figures.status === 'shortfall' && figures.differenceCents >= 0) return 'Not checkable';
  if (figures.status === 'excess' && figures.differenceCents <= 0) return 'Not checkable';
  if (!['balanced', 'shortfall', 'excess'].includes(figures.status)) return 'Not checkable';
  if (figures.status === 'balanced') return 'Balanced — cash in hand matches the expected figure exactly.';
  if (figures.status === 'shortfall') return `Shortfall of ${formatSettlementCents(-figures.differenceCents)} — cash in hand is less than expected.`;
  return `Excess of ${formatSettlementCents(figures.differenceCents)} — cash in hand is more than expected.`;
}

/**
 * Check every figure on a statement against caller-supplied source
 * totals for the same period (day sheets or ledger, as the caller
 * recorded them). Each field reports matched, mismatched, or
 * unchecked (the source figure was unusable, so no claim is made).
 * A mismatched figure is named with both figures, never corrected.
 */
export function verifySettlement(statement, sources) {
  const record = normalizeSettlement(statement);
  if (!record) return null;
  const fields = [
    { key: 'collected', label: 'Collected', statement: record.collectedCents },
    { key: 'handedOver', label: 'Handed over', statement: record.handedOverCents },
    { key: 'pending', label: 'Pending items', statement: record.pendingCents },
    { key: 'cashInHand', label: 'Cash still in hand', statement: record.cashInHandCents },
  ];
  const results = fields.map((field) => {
    let source = null;
    try { source = amountCentsFor(sources || {}, `${field.key}Cents`, field.key); } catch { source = null; }
    if (source === null || source < 0) return { field: field.key, label: field.label, result: 'unchecked', statement: field.statement, source: null };
    return {
      field: field.key,
      label: field.label,
      result: source === field.statement ? 'matched' : 'mismatched',
      statement: field.statement,
      source,
    };
  });
  return {
    matches: results.every((item) => item.result === 'matched'),
    results,
    mismatches: results.filter((item) => item.result === 'mismatched'),
    unchecked: results.filter((item) => item.result === 'unchecked'),
  };
}

/**
 * Sign a statement once. An already-signed statement, an unknown
 * id, a blank signer, or an unreal date leaves the list exactly
 * unchanged.
 */
export function signSettlement(list, id, signer, date) {
  const base = normalizeSettlementList(list);
  const wanted = cleanText(id);
  const signedBy = cleanText(signer);
  const signedDate = canonicalDate(date);
  if (!wanted || !signedBy || isPlaceholder(signedBy) || !signedDate) return base;
  return base.map((item) => {
    if (foldId(item.id) !== foldId(wanted)) return item;
    if (item.signedBy || item.signedDate) return item;
    return { ...item, signedBy, signedDate };
  });
}

export function formatSettlementCents(cents) {
  if (!Number.isSafeInteger(cents)) return '—';
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}Rs. ${(abs / 100).toFixed(2)}`;
}

export function settlementSummaryText(list, collector) {
  const rows = collector ? settlementsForCollector(list, collector) : normalizeSettlementList(list);
  if (rows.length === 0) return 'No settlement statement recorded.';
  const latest = [...rows].sort((a, b) => (a.period !== b.period ? (a.period < b.period ? 1 : -1) : 0))[0];
  const figures = settlementFigures(latest);
  return `${rows.length} settlement statement${rows.length === 1 ? '' : 's'}; latest ${latest.collector} ${latest.period}: ${settlementDifferenceLabel(figures)}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function settlementHtml(list, collector) {
  const rows = collector ? settlementsForCollector(list, collector) : normalizeSettlementList(list).sort((a, b) => (a.period !== b.period ? (a.period < b.period ? 1 : -1) : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  if (rows.length === 0) return '<p>No settlement statement recorded.</p>';
  const body = rows.map((row) => {
    const figures = settlementFigures(row);
    const signed = row.signedBy ? `Signed by ${escapeHtml(row.signedBy)} on ${escapeHtml(row.signedDate)}` : 'Not yet signed';
    return `<tr><td>${escapeHtml(row.collectorName || row.collector)}</td><td>${escapeHtml(row.period)}</td><td>${formatSettlementCents(row.collectedCents)}</td><td>${formatSettlementCents(row.handedOverCents)}</td><td>${formatSettlementCents(row.pendingCents)}</td><td>${formatSettlementCents(row.cashInHandCents)}</td><td>${formatSettlementCents(figures.expectedInHandCents)}</td><td>${escapeHtml(settlementDifferenceLabel(figures))}</td><td>${signed}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Collector</th><th>Period</th><th>Collected</th><th>Handed over</th><th>Pending items</th><th>Cash in hand</th><th>Expected in hand</th><th>Difference</th><th>Signature</th></tr></thead><tbody>${body}</tbody></table><p>Expected in hand = collected − handed over − pending items. A statement changes no payment, handover, or count — it only proves whether the figures agree. Print this page to keep a signed copy.</p>`;
}

function csvCell(value) {
  let text = String(value ?? '');
  // A text cell that a spreadsheet would run as a formula is
  // neutralised; plain numeric cells stay numeric.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text.trimStart())) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function settlementCsv(list, collector) {
  const rows = collector ? settlementsForCollector(list, collector) : normalizeSettlementList(list);
  const lines = rows.map((row) => {
    const figures = settlementFigures(row);
    return [row.id, row.collector, row.collectorName, row.period, row.statementDate, row.collectedCents, row.handedOverCents, row.pendingCents, row.cashInHandCents, figures.expectedInHandCents, figures.differenceCents, figures.status, row.preparedBy, row.signedBy, row.signedDate, row.note].map(csvCell).join(',');
  });
  return `id,collector,collector_name,period,statement_date,collected_cents,handed_over_cents,pending_cents,cash_in_hand_cents,expected_in_hand_cents,difference_cents,status,prepared_by,signed_by,signed_date,note\n${lines.join('\n')}${lines.length > 0 ? '\n' : ''}`;
}

export function settlementFilename() {
  return 'collector-settlements.csv';
}
