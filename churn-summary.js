// Plan 60 (Plan 1-100) — Monthly churn and retention summary (read-only).
//
// The owner can see today's collections and this month's new
// connections, but not the simple retention arithmetic — how many
// left, how many stayed, how many joined, and what that did to the
// customer base — so a month that looks busy can quietly be
// shrinking. This module is that one honest monthly page, composed
// from records the caller already has. It creates no new metric
// store and changes no bill, payment, or lifecycle record.
//
// The arithmetic, stated in plain words (the summary text repeats
// it, so the page never asks to be trusted blind):
//   - month start = customers active at the first day of the month:
//     joined before the month began (or with no recorded join date,
//     counted as already customers and named in the assumptions)
//     and not departed before the month began;
//   - new = customers whose join date falls inside the month;
//   - departed = customers whose departure date falls inside the
//     month;
//   - stayed = month-start customers who did not depart during the
//     month (counted directly, not as start minus departed, because
//     departures also include customers who joined during the month);
//   - month end = start + new − departed, which is also exactly the
//     count of customers active at the end of the month (the view
//     carries both counts and a `reconciles` flag so a mismatch
//     could never hide);
//   - churn rate = departed ÷ month-start customers, or null when
//     there were no customers at month start (a rate over zero
//     customers is not 0%, it is not calculable);
//   - revenue at risk = the sum of the monthly package amounts of
//     the customers on the Plan 56 at-risk list, as supplied by the
//     caller; an at-risk entry with no usable amount is counted
//     separately and never guessed at zero.
//
// Dates are strict YYYY-MM-DD calendar dates (2026-02-30 is not a
// date). A departure dated before its join date is inconsistent
// data: it is ignored (the customer counts as still active) and
// counted in `inconsistentDates`, never silently repaired. A join
// date may be a datetime string; only its date part is used. Inputs
// are never mutated, and the module never reads storage, the clock,
// or the network.
//
// Input shapes:
//   customers: [{ id, name, joinedDate, leftDate }] — joinedDate is
//     the activation/add date as resolved by the caller; leftDate
//     is the archive/disconnect date, or null while still active.
//   atRisk: [{ customerId, monthlyAmount }] — the Plan 56 at-risk
//     rows joined to their monthly package amounts by the caller.

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Urdu/Arabic/fullwidth digits fold to ASCII so a date, id, or
// amount typed on an Urdu keyboard reads the same as ASCII.
function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

// One-line clean text: bidi/zero-width/control forge characters are
// stripped and whitespace (including newlines) collapses to one
// space, so a name can never forge a second line or flip direction.
function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldDigits(String(value))
    .replace(/[\u034f\u061c\u0640\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\u3164\ufe00-\ufe0f\ufeff\uffa0]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function idText(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'bigint') return value >= 0n ? String(value) : '';
  return cleanText(value);
}

// Identity key: case, Urdu digits, separators, and leading zeros in
// a number run do not make a second customer/review.
function idKey(value) {
  // Canonical key only (display shape never changes): bracketed,
    // plus-prefixed and dotted spellings ((7), +007, [C-008], c.8)
    // are the same customer as 7 / C-8.
  return foldDigits(idText(value))
    .toLowerCase()
    .replace(/^[\s#+([\{<]+/, '')
    .replace(/[\s)\]}>]+$/, '')
    .replace(/[\s\-_/.+()\[\]{}]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1');
}

// Placeholder identity/name: punct-wrapped spellings ('(unknown).',
// '(n/a)', '---', '#0') are still placeholders, never a customer.
const PLACEHOLDER_WORDS = new Set(['', '-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'customer', '0']);
function placeholderKey(value) {
  return cleanText(value).toLowerCase().replace(/^#+/, '').replace(/^[\s(\[{<"'.,:;!?-]+|[\s)\]}>"'.,:;!?-]+$/g, '').trim();
}
function isPlaceholderId(value) {
  const key = placeholderKey(value);
  return PLACEHOLDER_WORDS.has(key) || /^-+$/.test(key) || /^0+$/.test(key) || isCompoundPlaceholder(key);
}
function isPlaceholderName(value) {
  const key = placeholderKey(value);
  return PLACEHOLDER_WORDS.has(key) || /^-+$/.test(key) || isCompoundPlaceholder(key);
}
function isPlaceholderText(value) {
  return isPlaceholderName(value);
}
// Compound placeholders ('Unknown Customer', 'No name', 'Untitled',
// 'No note') are placeholders too — but only when EVERY word is a
// placeholder word, so 'Noor Ahmed' or 'Unknown Road Mohalla' (a
// real name/place) is never dropped.
const PLACEHOLDER_TOKENS = new Set(['unknown', 'no', 'not', 'none', 'untitled', 'n/a', 'na', 'null',
  'undefined', 'customer', 'person', 'name', 'place', 'ref', 'record', 'note', 'reason', 'recorded', 'mohalla']);
function isCompoundPlaceholder(key) {
  const tokens = key.split(/[\s\-_/]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => PLACEHOLDER_TOKENS.has(t));
}
// Stored boolean spellings incl. Urdu haan; negations stay false.
function boolSpelling(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const key = cleanText(value).toLowerCase().replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ['true', 'yes', 'on', '1', 'archived', 'disconnected', 'eligible', 'opted out',
    'do not contact', 'deleted', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(key);
}
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
// Gone variants (isDeleted / deletedAt / merged-into) are not live
// customers; a placeholder deletedAt or a negation keeps the row.
function isGoneRecord(raw) {
  if (boolSpelling(safeGet(raw, 'isDeleted')) || boolSpelling(safeGet(raw, 'deleted'))) return true;
  for (const key of ['deletedAt', 'mergedInto', 'merged-into', 'merged_into']) {
    const v = safeGet(raw, key);
    if (typeof v === 'string' && cleanText(v) && !isPlaceholderText(v)
        && !/^(not|no)\b/i.test(cleanText(v))) return true;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return true;
  }
  return false;
}



function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvCell(value) {
  let cell = String(value ?? '');
  // A leading = + - @ (or tab/CR) is a spreadsheet formula, never a
  // customer name: neutralise it, and quote CR as well as LF.
  if (/^[=+\-@\t\r]/.test(cell.trimStart())) cell = `'${cell}`;
  return /[",\n\r]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

// A strict YYYY-MM-DD calendar date, or null. A datetime string
// contributes only its date part; anything else is not a date.
export function validChurnDate(value) {
  const raw = foldDigits(text(value));
  if (!raw) return null;
  // Padded YYYY-MM-DD (slash separators tolerated), optionally with a
  // real clock time. A garbage suffix or 99:99 is not a date: the
  // old slice(0, 10) accepted '2026-12-05garbage' as a join date.
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(raw);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1) return null;
  if (match[4] !== undefined && (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] ?? 0) > 59)) return null;
  // An impossible timezone offset (+99:99) is not a recorded date.
  if (match[7] && match[7] !== 'Z') {
    const digits = match[7].slice(1).replace(':', '');
    if (Number(digits.slice(0, 2)) > 14 || Number(digits.slice(2)) > 59) return null;
  }
  const built = new Date(Date.UTC(year, month - 1, day));
  if (built.getUTCFullYear() !== year || built.getUTCMonth() !== month - 1 || built.getUTCDate() !== day) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function validChurnMonth(value) {
  const clean = foldDigits(text(value));
  // Dot/slash months and a full date naming its month both read.
  const match = /^(\d{4})[-/.](\d{2})(?:[-/.](\d{2}))?$/.exec(clean);
  if (!match) return null;
  const [year, month] = [Number(match[1]), Number(match[2])];
  if (month < 1 || month > 12 || year < 1) return null;
  if (match[3] !== undefined && !validChurnDate(`${match[1]}-${match[2]}-${match[3]}`)) return null;
  return `${match[1]}-${match[2]}`;
}

// First and last calendar day of a month, or null for a bad month.
export function monthBounds(month) {
  const clean = validChurnMonth(month);
  if (!clean) return null;
  const [year, monthNum] = clean.split('-').map(Number);
  const first = `${clean}-01`;
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const last = `${clean}-${String(lastDay).padStart(2, '0')}`;
  return { start: first, end: last };
}

function monthOf(dateStr) {
  return dateStr ? dateStr.slice(0, 7) : null;
}

// One normalised customer row, or null when there is no id to
// count. A missing join date counts the customer as already a
// customer at month start (named in the assumptions, never hidden);
// an inconsistent departure (before the join date) is ignored.
const PLACEHOLDER_NAMES = new Set(['-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'customer']);

function normalizeChurnCustomer(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = idText(raw.id ?? raw.customerId);
  if (!id || isPlaceholderId(id)) return null;
  if (isGoneRecord(raw)) return null;
  const joinedDate = validChurnDate(raw.joinedDate);
  const leftDate = validChurnDate(raw.leftDate);
  let inconsistent = false;
  let effectiveLeft = leftDate;
  if (joinedDate && leftDate && leftDate < joinedDate) {
    effectiveLeft = null;
    inconsistent = true;
  }
  return {
    customerId: id,
    customerName: (() => {
      const name = cleanText(raw.name ?? raw.customerName);
      return name && !isPlaceholderName(name) ? name : id;
    })(),
    joinedDate,
    leftDate: effectiveLeft,
    joinedUnknown: joinedDate === null,
    inconsistent,
  };
}

function toCents(amount) {
  // Number(null) is 0 and Number(true) is 1: a missing amount must
  // never become a zero amount, so nullish, blank, and boolean
  // inputs are unknown, not zero. Only a plain/grouped decimal (Urdu
  // digits folded) or a finite number counts: hex, exponent, array,
  // and object amounts are unknown, as are sub-cent and unsafe sums.
  let n;
  if (typeof amount === 'number') {
    n = amount;
  } else if (typeof amount === 'bigint') {
    if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    n = Number(amount);
  } else if (typeof amount === 'string') {
    // Pakistani spellings: '+500', '2,000/-', space grouping '1 500'.
    const clean = foldDigits(amount).replace(/\uff0c/g, ',').trim()
      .replace(/\/-$/, '').replace(/^\+/, '')
      .replace(/^(\d[\d ]*\d)(\.\d{1,2})?$/, (m, int, frac) => int.replace(/ /g, ',') + (frac || ''));
    // Western (1,500,000) and lakh (15,00,000) grouping both parse.
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(clean)) return null;
    n = Number(clean.replaceAll(',', ''));
  } else {
    return null;
  }
  if (!Number.isFinite(n) || n < 0) return null;
  const cents = Math.round(n * 100);
  if (Math.abs(n * 100 - cents) > 1e-6) return null;
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

export function buildMonthlyChurnSummary({ month, customers = [], atRisk = [] } = {}) {
  const cleanMonth = validChurnMonth(month);
  if (!cleanMonth) return null;
  const bounds = monthBounds(cleanMonth);
  const rows = [];
  const seenCustomers = new Set();
  for (const raw of Array.isArray(customers) ? customers : []) {
    let row;
    try { row = normalizeChurnCustomer(raw); } catch { continue; }
    if (!row) continue;
    // The same customer twice (case/Urdu-digit/separator variant of
    // the id) is one customer, never two in the arithmetic.
    const key = idKey(row.customerId);
    if (seenCustomers.has(key)) continue;
    seenCustomers.add(key);
    rows.push(row);
  }

  const startRows = [];
  const newRows = [];
  const departedRows = [];
  const endRows = [];
  for (const row of rows) {
    const joinedBeforeMonth = row.joinedDate === null || row.joinedDate < bounds.start;
    const joinedInMonth = row.joinedDate !== null && monthOf(row.joinedDate) === cleanMonth;
    const leftInMonth = row.leftDate !== null && monthOf(row.leftDate) === cleanMonth;
    const leftBeforeMonth = row.leftDate !== null && row.leftDate < bounds.start;
    const activeAtStart = joinedBeforeMonth && !leftBeforeMonth;
    // A customer who departs on the first day of the month still
    // counts at month start: they were a customer when the month
    // began, and the departure is counted in the month.
    const activeAtEnd =
      (row.joinedDate === null || row.joinedDate <= bounds.end) &&
      (row.leftDate === null || row.leftDate > bounds.end);
    if (activeAtStart) startRows.push(row);
    if (joinedInMonth) newRows.push(row);
    if (leftInMonth) departedRows.push(row);
    if (activeAtEnd) endRows.push(row);
  }

  const start = startRows.length;
  const newCount = newRows.length;
  const departed = departedRows.length;
  const end = start + newCount - departed;
  // Stayed is counted directly, not as start minus departed: the
  // departed count also includes customers who joined during the
  // month, who were never month-start customers to begin with.
  const departedIds = new Set(departedRows.map((row) => row.customerId));
  const stayed = startRows.filter((row) => !departedIds.has(row.customerId)).length;
  const churnRate = start === 0 ? null : departed / start;

  // Revenue at risk: the Plan 56 at-risk rows, joined to monthly
  // package amounts by the caller. Amounts sum in integer cents;
  // an entry with no usable amount is counted, never zero-filled.
  let revenueAtRiskCents = 0;
  let atRiskCount = 0;
  let atRiskUnknownAmount = 0;
  const atRiskIds = new Set();
  for (const entry of Array.isArray(atRisk) ? atRisk : []) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    let id;
    try { id = idText(entry.customerId ?? entry.id); } catch { continue; }
    if (!id || isPlaceholderId(id)) continue;
    // One at-risk customer once, however the id is spelled.
    const key = idKey(id);
    if (atRiskIds.has(key)) continue;
    atRiskCount += 1;
    atRiskIds.add(key);
    let cents;
    try { cents = toCents(entry.monthlyAmount); } catch { cents = null; }
    if (cents === null) atRiskUnknownAmount += 1;
    else revenueAtRiskCents += cents;
  }

  const nameSort = (a, b) =>
    a.customerName.localeCompare(b.customerName) ||
    a.customerId.localeCompare(b.customerId, undefined, { numeric: true });
  const newList = [...newRows].sort(nameSort).map((row) => ({
    customerId: row.customerId,
    customerName: row.customerName,
    joinedDate: row.joinedDate,
  }));
  const departedList = [...departedRows].sort(nameSort).map((row) => ({
    customerId: row.customerId,
    customerName: row.customerName,
    leftDate: row.leftDate,
  }));

  const assumptions = [];
  const unknownJoined = rows.filter((row) => row.joinedUnknown).length;
  if (unknownJoined > 0) {
    assumptions.push(
      `${unknownJoined} customer${unknownJoined === 1 ? '' : 's'} with no recorded join date counted as already customers at month start.`,
    );
  }
  const inconsistent = rows.filter((row) => row.inconsistent).length;
  if (inconsistent > 0) {
    assumptions.push(
      `${inconsistent} departure${inconsistent === 1 ? '' : 's'} dated before its join date ignored as inconsistent data.`,
    );
  }
  if (atRiskUnknownAmount > 0) {
    assumptions.push(
      `${atRiskUnknownAmount} at-risk customer${atRiskUnknownAmount === 1 ? '' : 's'} with no usable monthly amount excluded from revenue at risk.`,
    );
  }

  return {
    month: cleanMonth,
    monthStart: bounds.start,
    monthEnd: bounds.end,
    start,
    newCustomers: newCount,
    departed,
    stayed,
    end,
    endCheck: endRows.length,
    reconciles: end === endRows.length,
    netChange: newCount - departed,
    churnRate,
    churnRatePercent: churnRate === null ? null : Math.round(churnRate * 1000) / 10,
    revenueAtRisk: fromCents(revenueAtRiskCents),
    revenueAtRiskCents,
    atRiskCount,
    atRiskUnknownAmount,
    newList,
    departedList,
    assumptions,
    basis:
      'Month start counts customers joined before the month began and not departed before it. ' +
      'New counts join dates inside the month; departed counts departure dates inside the month. ' +
      'Churn rate is departed divided by month-start customers. Revenue at risk sums the monthly package ' +
      'amounts of the customers on the Plan 56 at-risk list.',
  };
}

// A hand-forged view must never inject markup, NaN, or a second
// line into text/HTML/CSV: counts coerce to safe integers, the
// month canonicalises, and list rows are cleaned like real rows.
function safeCount(value) {
  // Strict plain counts only: hex/bool/array spellings are forged.
  // BigInt and bracket/plus spellings ((5), +5) read as the count.
  if (typeof value === 'bigint') {
    return value > 0n && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : 0;
  }
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : 0;
  const m = typeof value === 'string'
    && /^[\s#+([\{<]*(\d+)[\s)\]}>.]*$/.exec(foldDigits(value).trim());
  if (m) {
    const n = Number(m[1]);
    return Number.isSafeInteger(n) ? n : 0;
  }
  return 0;
}
function safeSigned(value) {
  if (typeof value === 'bigint') {
    return value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= -BigInt(Number.MAX_SAFE_INTEGER)
      ? Number(value) : null;
  }
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : null;
  const m = typeof value === 'string'
    && /^[\s([\{<]*(-?\d+)[\s)\]}>.]*$/.exec(foldDigits(value).trim());
  if (m) {
    const n = Number(m[1]);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

function safeView(rawView) {
  let view;
  try { view = rawView && typeof rawView === 'object' && !Array.isArray(rawView) ? { ...rawView } : null; } catch { return null; }
  if (!view) return null;
  const cleanList = (list, dateKey) =>
    (Array.isArray(list) ? list : [])
      .filter((row) => row && typeof row === 'object' && !Array.isArray(row))
      .map((row) => {
        try {
          const id = idText(row.customerId ?? row.id);
          const name = cleanText(row.customerName ?? row.name);
          return {
            customerId: id,
            customerName: name && !isPlaceholderName(name) ? name : id,
            [dateKey]: validChurnDate(row[dateKey]) || '',
          };
        } catch { return { customerId: '', customerName: '', [dateKey]: '' }; }
      })
      .filter((row) => row.customerName && !isPlaceholderId(row.customerId));
  // Percent derives from the rate itself; a forged percent/revenue
  // (99999%, Rs. 1e21, sub-cent) never reaches text/HTML/CSV.
  const rate = typeof view.churnRate === 'number' && Number.isFinite(view.churnRate)
    && view.churnRate >= 0 && view.churnRate <= 1000 ? view.churnRate : null;
  const percent = rate === null ? null : Math.round(rate * 1000) / 10;
  const revenueCents = typeof view.revenueAtRisk === 'number' ? toCents(view.revenueAtRisk) : null;
  const revenue = revenueCents === null ? 0 : fromCents(revenueCents);
  const net = safeSigned(view.netChange);
  return {
    month: validChurnMonth(view.month) || 'unknown',
    start: safeCount(view.start),
    newCustomers: safeCount(view.newCustomers),
    departed: safeCount(view.departed),
    stayed: safeCount(view.stayed),
    end: safeCount(view.end),
    netChange: net !== null ? net : safeCount(view.newCustomers) - safeCount(view.departed),
    churnRate: rate,
    churnRatePercent: percent,
    revenueAtRisk: revenue,
    atRiskCount: safeCount(view.atRiskCount),
    reconciles: view.reconciles === true,
    basis: cleanText(view.basis),
    assumptions: (Array.isArray(view.assumptions) ? view.assumptions : []).map(cleanText).filter(Boolean),
    newList: cleanList(view.newList, 'joinedDate'),
    departedList: cleanList(view.departedList, 'leftDate'),
  };
}

export function churnSummaryText(rawView) {
  const view = safeView(rawView);
  if (!view) return 'No churn view.';
  const churn = view.churnRate === null
    ? 'churn rate not calculable (no customers at month start)'
    : `churn rate ${view.churnRatePercent}%`;
  return (
    `${view.month}: ${view.start} at month start, ${view.newCustomers} new, ${view.departed} departed, ` +
    `${view.stayed} stayed, ${view.end} at month end (net ${view.netChange >= 0 ? '+' : ''}${view.netChange}), ${churn}; ` +
    `monthly revenue at risk Rs. ${view.revenueAtRisk} across ${view.atRiskCount} at-risk customer${view.atRiskCount === 1 ? '' : 's'}.`
  );
}

function customerListHtml(title, list, dateLabel, dateKey) {
  if (!list || list.length === 0) return `<p class="ds-note-text">No ${title.toLowerCase()} this month.</p>`;
  const body = list
    .map((row) => `<tr><td>${escapeHtml(row.customerName)}</td><td>${escapeHtml(row[dateKey] || 'Not recorded')}</td></tr>`)
    .join('');
  return `<table><thead><tr><th>${escapeHtml(title)}</th><th>${escapeHtml(dateLabel)}</th></tr></thead><tbody>${body}</tbody></table>`;
}

export function churnHtml(rawView) {
  const view = safeView(rawView);
  if (!view) return '<p class="ds-note-text">No churn view for this month.</p>';
  const churnCell = view.churnRate === null ? 'Not calculable' : `${view.churnRatePercent}%`;
  const assumptionsHtml = view.assumptions.length > 0
    ? `<p class="ds-note-text">Assumptions: ${escapeHtml(view.assumptions.join(' '))}</p>`
    : '';
  return (
    `<p class="ds-note-text">${escapeHtml(view.basis)}</p>` +
    `<table><thead><tr><th>Measure</th><th>Count</th></tr></thead><tbody>` +
    `<tr><td>Customers at month start</td><td>${view.start}</td></tr>` +
    `<tr><td>New activations</td><td>${view.newCustomers}</td></tr>` +
    `<tr><td>Departures</td><td>${view.departed}</td></tr>` +
    `<tr><td>Stayed (month-start customers still active)</td><td>${view.stayed}</td></tr>` +
    `<tr><td>Customers at month end</td><td>${view.end}</td></tr>` +
    `<tr><td>Net change</td><td>${view.netChange >= 0 ? '+' : ''}${view.netChange}</td></tr>` +
    `<tr><td>Churn rate (departed ÷ month start)</td><td>${escapeHtml(churnCell)}</td></tr>` +
    `<tr><td>Monthly revenue at risk (Plan 56 at-risk list)</td><td>Rs. ${view.revenueAtRisk}</td></tr>` +
    `</tbody></table>` +
    `<p class="ds-note-text">Reconciliation: start ${view.start} + new ${view.newCustomers} − departed ${view.departed} = end ${view.end}${view.reconciles ? ' ✓' : ' — does not match the independently counted month-end figure, check the dates.'}</p>` +
    assumptionsHtml +
    `<h4 class="ds-subhead">New this month</h4>${customerListHtml('Customer', view.newList, 'Joined', 'joinedDate')}` +
    `<h4 class="ds-subhead">Departed this month</h4>${customerListHtml('Customer', view.departedList, 'Departed', 'leftDate')}`
  );
}

export function churnCsv(rawView) {
  const view = safeView(rawView);
  if (!view) return '';
  const lines = ['measure,value'];
  const rows = [
    ['month', view.month],
    ['customers at month start', view.start],
    ['new activations', view.newCustomers],
    ['departures', view.departed],
    ['stayed', view.stayed],
    ['customers at month end', view.end],
    ['net change', view.netChange],
    ['churn rate', view.churnRate === null ? 'not calculable' : view.churnRatePercent],
    ['monthly revenue at risk', view.revenueAtRisk],
    ['at-risk customers', view.atRiskCount],
  ];
  for (const [measure, value] of rows) lines.push([csvCell(measure), csvCell(value)].join(','));
  for (const row of view.newList) {
    lines.push(['new', csvCell(row.customerName), csvCell(row.joinedDate || '')].join(','));
  }
  for (const row of view.departedList) {
    lines.push(['departed', csvCell(row.customerName), csvCell(row.leftDate || '')].join(','));
  }
  return lines.join('\n');
}

export function churnFilename(month) {
  const clean = validChurnMonth(month) || 'all';
  return `churn-summary-${clean}.csv`;
}
