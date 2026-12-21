// Plan 204 (Plan 203-350) — Tariff change history per customer:
// the applied-price record.
//
// Problem: when a package price changes, nobody can later prove which
// price was actually applied to a given customer's bill, because the
// price history (Plan 34) is global and the advance notice (Plan 94)
// is only a draft. This module records, per customer per bill, the
// package, the price actually applied, the effective date of that
// price, and the bill it appears on — so a customer who questions a
// new figure can be shown the exact price applied and the date it
// took effect.
//
// Scope fence, stated plainly:
//   - This is an applied-price record only. It sets no price and it
//     never re-prices a bill: recording an applied price never
//     changes any bill, payment, or customer record by itself.
//   - It neither reads nor writes Plan 34's price history, the
//     SISP-81 bulk tariff updater, or any bill's price snapshot:
//     those modules are checked first and left untouched. The
//     history check below takes a history list the caller supplies
//     and only compares against it; it never stores or edits it.
//     The effective-date rule it mirrors is Plan 34's rule — the
//     latest revision effective on or before the bill date, else
//     the caller-supplied baseline price — so a record can never
//     disagree with Plan 34 about which price applies on a date.
//   - It is import-free (like package-price-history.js): the caller
//     supplies every record and every history list, and the module
//     never reads storage, the clock, or the network, and never
//     mutates an input.
//   - Dates are real YYYY-MM-DD calendar dates (2026-02-30 is
//     rejected, never guessed). A bill month (YYYY-MM) counts as
//     its first day, exactly as Plan 34 treats it. Amounts are
//     finite numbers (numeric strings accepted, as the ledger
//     stores some amounts as text); a negative or non-finite
//     amount is never stored as zero — the record is rejected
//     outright.

// Ledger amounts/dates may be typed with Urdu/Arabic/fullwidth digits or
// thousand commas; only a plain decimal survives (hex/exponent rejected).
function latinDigits(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}


// Re-audit guards (2026-12-20): placeholder ids are no record at all,
// the same record under id 9 / '09' is one record (stored id never
// rewritten, only the lookup key folds), slash/datetime dates and
// bill-style amount suffixes read as the date/fee they plainly are,
// absurd years are refused, and a throwing getter skips one row
// instead of crashing the whole list.
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const INVISIBLE_RE = /[\u0640\u00AD\u034F\u200B-\u200D\u2060\uFEFF\uFE0F\u061C\u061D\u202A-\u202E\u2066-\u2069]/g;
const foldWord = (value) => String(value ?? '').normalize('NFKC')
  .replace(INVISIBLE_RE, '')
  .trim().toLowerCase().replace(/[.!؟?]+$/g, '').replace(/[\s_-]+/g, ' ').trim();
const PLACEHOLDER_WORDS = new Set(['unknown', 'n/a', 'na', 'none', 'null', 'undefined', '-', '--', 'tbd', 'not set', 'نامعلوم']);
// Re-audit 2 (2026-12-21): compound placeholders ('unknown / n/a') are
// still no value; n/a folds to na before splitting so its slash is
// never read as a separator. Bracket paste ('[a1]') unwraps, extended
// invisible marks clean, and backup shapes (snake_case fields,
// items/data wrappers, single-object lists, dot dates) read as the
// record they plainly are. Stored spelling/schema never rewritten.
const isPlaceholderWord = (value) => {
  const folded = foldWord(value);
  if (PLACEHOLDER_WORDS.has(folded) || /^[-\s]+$/.test(String(value ?? '').trim())) return true;
  const tokens = folded.replace(/n\/a/g, 'na').split(/[\s\/|+,;]+/).filter(Boolean);
  return tokens.length >= 2 && tokens.every((token) => PLACEHOLDER_WORDS.has(token));
};
const unwrapBracket = (value) => {
  let text = String(value ?? '').trim();
  const pairs = { '[': ']', '(': ')', '{': '}' };
  while (text.length >= 2 && pairs[text[0]] && text.endsWith(pairs[text[0]])) {
    text = text.slice(1, -1).trim();
  }
  return text;
};
const unwrapList = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    for (const key of ['items', 'data', 'records']) {
      const inner = safeGet(value, key);
      if (Array.isArray(inner)) return inner;
      if (inner && typeof inner === 'object') return [inner];
    }
    return [value];
  }
  return [];
};
function appliedIdKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const text = latinDigits(String(value ?? '')).trim();
  return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, '') : text;
}
const packageSquashKey = (value) => normalizeAppliedPackageKey(value).replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
function canonicalAppliedDate(value) {
  if (typeof value !== 'string') return null;
  const text = unwrapBracket(latinDigits(value).replace(INVISIBLE_RE, '')).trim();
  const match = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T ].*)?$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return null;
  return `${match[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function validAppliedDate(value) {
  // Strict shape stays pinned: a single-digit month is not a valid
  // applied date, even though normalize reads slash/datetime forms.
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(latinDigits(value).trim())
    && canonicalAppliedDate(value) !== null;
}

// A bill month (YYYY-MM) counts as its first day; a full date passes
// through unchanged; anything else is null, never guessed.
export function billDateForApplied(value) {
  if (typeof value !== 'string') return null;
  const canonical = canonicalAppliedDate(value);
  if (canonical) return canonical;
  const text = unwrapBracket(latinDigits(value).replace(INVISIBLE_RE, '')).trim();
  const match = /^(\d{4})[-\/.](\d{1,2})$/.exec(text);
  if (match) {
    const year = Number(match[1]); const month = Number(match[2]);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12) {
      return `${match[1]}-${String(month).padStart(2, '0')}-01`;
    }
  }
  return null;
}

function cleanText(value) {
  if (typeof value === 'string') return unwrapBracket(value.normalize('NFKC').replace(INVISIBLE_RE, '')).trim();
  // Ledger ids are sometimes stored as numbers; keep them as text ids.
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

// Package keys match case-insensitively with collapsed whitespace, so
// a catalogue id and a stored label that differ only in case or
// spacing still resolve to the same package history.
export function normalizeAppliedPackageKey(value) {
  const text = cleanText(value).normalize('NFKC')
    .replace(INVISIBLE_RE, '');
  if (!text.trim() || isPlaceholderWord(text)) return '';
  return latinDigits(text).replace(/\s+/g, ' ').trim().toLowerCase().replace(/[.!؟?]+$/g, '').trim();
}

function finiteAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const text = unwrapBracket(latinDigits(value).replace(INVISIBLE_RE, '')
      .replace(/\u066B/g, '.').replace(/[,\u066C]/g, '')
      .trim().replace(/^(?:rs\.?|pkr|\u20A8)\s*/i, '')
      .replace(/\s*(?:\/-|rs\.?|pkr|\u20A8|روپے|rupees|only)\s*$/i, '').trim())
      .replace(/^(?:rs\.?|pkr|\u20A8)\s*/i, '')
      .replace(/\s*(?:\/-|rs\.?|pkr|\u20A8|روپے|rupees|only)\s*$/i, '').trim();
    if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
    const amount = Number(text);
    return Number.isFinite(amount) ? amount : null;
  }
  return null;
}

export function normalizeAppliedPrice(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const id = cleanText(safeGet(input, 'id'));
  if (!id || isPlaceholderWord(id)) return null;
  const customerId = cleanText(safeGet(input, 'customerId') ?? safeGet(input, 'customer_id') ?? safeGet(input, 'customer'));
  if (!customerId || isPlaceholderWord(customerId)) return null;
  const billId = cleanText(safeGet(input, 'billId') ?? safeGet(input, 'bill_id') ?? safeGet(input, 'bill') ?? safeGet(input, 'billMonth') ?? safeGet(input, 'bill_month'));
  if (!billId || isPlaceholderWord(billId)) return null;
  const packageKey = normalizeAppliedPackageKey(safeGet(input, 'packageKey') ?? safeGet(input, 'package_key') ?? safeGet(input, 'packageId') ?? safeGet(input, 'package_id') ?? safeGet(input, 'label') ?? safeGet(input, 'packageLabel') ?? safeGet(input, 'package_label') ?? safeGet(input, 'package'));
  if (!packageKey) return null;
  const priceApplied = finiteAmount(safeGet(input, 'priceApplied') ?? safeGet(input, 'price_applied') ?? safeGet(input, 'price') ?? safeGet(input, 'amount'));
  if (priceApplied === null || priceApplied < 0) return null;
  const effectiveDate = canonicalAppliedDate(cleanText(safeGet(input, 'effectiveDate') ?? safeGet(input, 'effective_date') ?? safeGet(input, 'date')));
  if (!effectiveDate) return null;
  const billDate = billDateForApplied(safeGet(input, 'billDate') ?? safeGet(input, 'bill_date') ?? safeGet(input, 'billMonth') ?? safeGet(input, 'bill_month') ?? safeGet(input, 'month'));
  if (!billDate) return null;
  const rawLabel = cleanText(safeGet(input, 'packageLabel') ?? safeGet(input, 'package_label') ?? safeGet(input, 'label') ?? safeGet(input, 'packageKey') ?? safeGet(input, 'package_key') ?? safeGet(input, 'packageId') ?? safeGet(input, 'package_id') ?? safeGet(input, 'package'));
  return {
    id,
    customerId,
    billId,
    packageKey,
    packageLabel: isPlaceholderWord(rawLabel) ? '' : rawLabel,
    priceApplied,
    effectiveDate,
    billDate,
  };
}

function sortApplied(a, b) {
  return (
    a.billDate.localeCompare(b.billDate)
    || a.customerId.localeCompare(b.customerId)
    || a.billId.localeCompare(b.billId)
    || a.id.localeCompare(b.id)
  );
}

export function normalizeAppliedPriceList(list) {
  if (!list || typeof list !== 'object') return [];
  const seen = new Set();
  const out = [];
  for (const item of unwrapList(list)) {
    const record = normalizeAppliedPrice(item);
    if (!record || seen.has(appliedIdKey(record.id))) continue;
    seen.add(appliedIdKey(record.id));
    out.push(record);
  }
  out.sort(sortApplied);
  return out;
}

export function findAppliedPrice(list, id) {
  const wanted = cleanText(id);
  if (!wanted || isPlaceholderWord(wanted)) return null;
  return normalizeAppliedPriceList(list).find((record) => appliedIdKey(record.id) === appliedIdKey(wanted)) ?? null;
}

// Recording an applied price never alters an existing bill, payment,
// or customer record: it only appends to this record list. An invalid
// record, or one whose id is already recorded, leaves the list
// unchanged (a fresh copy, so callers cannot observe an aliasing
// surprise, and a duplicate id is never rewritten).
export function recordAppliedPrice(list, record) {
  const current = normalizeAppliedPriceList(list);
  const next = normalizeAppliedPrice(record);
  if (!next) return current;
  if (current.some((item) => appliedIdKey(item.id) === appliedIdKey(next.id))) return current;
  current.push(next);
  current.sort(sortApplied);
  return current;
}

export function removeAppliedPrice(list, id) {
  const wanted = cleanText(id);
  if (!wanted || isPlaceholderWord(wanted)) return normalizeAppliedPriceList(list);
  return normalizeAppliedPriceList(list).filter((record) => appliedIdKey(record.id) !== appliedIdKey(wanted));
}

export function appliedPricesSorted(list) {
  return normalizeAppliedPriceList(list);
}

export function appliedPricesForCustomer(list, customerId) {
  const wanted = cleanText(customerId);
  if (!wanted || isPlaceholderWord(wanted)) return [];
  return normalizeAppliedPriceList(list).filter((record) => appliedIdKey(record.customerId) === appliedIdKey(wanted));
}

export function appliedPricesForBill(list, billId) {
  const wanted = cleanText(billId);
  if (!wanted || isPlaceholderWord(wanted)) return [];
  return normalizeAppliedPriceList(list).filter((record) => appliedIdKey(record.billId) === appliedIdKey(wanted));
}

// The price Plan 34's history says applies to a bill on `billDate`:
// the latest revision effective on or before that date, else the
// caller-supplied baseline price, else null — never a guessed price.
// The history list is only read, never stored or edited.
function expectedPriceFromHistory(history, packageKey, billDate, baseline) {
  const date = billDateForApplied(billDate);
  if (!date) return null;
  const key = packageSquashKey(packageKey);
  if (!key) return null;
  const revisions = [];
  if (history && typeof history === 'object') {
    for (const item of unwrapList(history)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const revisionKey = packageSquashKey(safeGet(item, 'packageKey') ?? safeGet(item, 'package_key') ?? safeGet(item, 'packageId') ?? safeGet(item, 'package_id') ?? safeGet(item, 'label') ?? safeGet(item, 'packageLabel') ?? safeGet(item, 'package_label'));
      if (revisionKey !== key) continue;
      const amount = finiteAmount(safeGet(item, 'amount') ?? safeGet(item, 'price') ?? safeGet(item, 'newAmount') ?? safeGet(item, 'new_amount'));
      const effectiveDate = canonicalAppliedDate(cleanText(safeGet(item, 'effectiveDate') ?? safeGet(item, 'effective_date') ?? safeGet(item, 'date')));
      if (amount === null || amount < 0 || !effectiveDate) continue;
      revisions.push({ amount, effectiveDate });
    }
  }
  revisions.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.amount - b.amount);
  let applicable = null;
  for (const revision of revisions) {
    if (revision.effectiveDate <= date) applicable = revision;
    else break;
  }
  if (applicable) return applicable.amount;
  const base = finiteAmount(baseline);
  return base !== null && base >= 0 ? base : null;
}

// One record checked against the supplied history: 'matches' when the
// applied price equals the history price for the bill date,
// 'disagrees' when it does not (the flag the operator must see), and
// 'unverifiable' when the history and the baseline say nothing about
// that package on that date — an unknown price is never called a
// disagreement.
export function checkAppliedPrice(record, history, baseline = null) {
  const clean = normalizeAppliedPrice(record);
  if (!clean) return null;
  const expected = expectedPriceFromHistory(history, clean.packageKey, clean.billDate, baseline);
  if (expected === null) return { record: clean, expected: null, status: 'unverifiable' };
  const sameCents = Math.round(expected * 100) === Math.round(clean.priceApplied * 100);
  return { record: clean, expected, status: sameCents ? 'matches' : 'disagrees' };
}

// Every record whose applied price disagrees with the history for its
// bill date. `baselines` is an optional plain object mapping a
// package key (case-insensitive) to its catalogue price, used only
// where the history has no revision on or before the bill date.
export function flaggedAppliedPrices(list, history, baselines = null) {
  const records = normalizeAppliedPriceList(list);
  const out = [];
  for (const record of records) {
    let baseline = null;
    if (baselines && typeof baselines === 'object' && !Array.isArray(baselines)) {
      for (const key of Object.keys(baselines)) {
        if (packageSquashKey(key) === packageSquashKey(record.packageKey)) { baseline = safeGet(baselines, key); break; }
      }
    }
    const check = checkAppliedPrice(record, history, baseline);
    if (check && check.status === 'disagrees') out.push(record);
  }
  return out;
}

export function appliedPriceText(record, check = null) {
  const clean = normalizeAppliedPrice(record);
  if (!clean) return '';
  const base = `Customer ${clean.customerId} · bill ${clean.billId} · ${clean.packageLabel || clean.packageKey} · PKR ${clean.priceApplied.toLocaleString()} applied, effective ${clean.effectiveDate}`;
  if (!check) return base;
  if (check.status === 'disagrees') return `${base} — ⚠ disagrees with price history${typeof check.expected === 'number' ? ` (history says PKR ${check.expected.toLocaleString()})` : ''}`;
  if (check.status === 'unverifiable') return `${base} — history does not cover this package on this date`;
  return `${base} — matches price history`;
}

export function appliedPriceSummaryText(list) {
  const records = normalizeAppliedPriceList(list);
  if (records.length === 0) return 'No applied prices recorded yet.';
  const customers = new Set(records.map((record) => record.customerId)).size;
  return `${records.length} applied price${records.length === 1 ? '' : 's'} across ${customers} customer${customers === 1 ? '' : 's'}.`;
}

function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The bill-facing view: each record shows the price applied and its
// effective date, plus the history check, so a disagreement is
// visible on the record itself rather than hidden in a separate list.
export function appliedPriceHtml(list, history = null, baselines = null) {
  const records = normalizeAppliedPriceList(list);
  if (records.length === 0) return '<p>No applied prices recorded yet. Record the price applied to a bill, with the date that price took effect — recording it never changes the bill itself.</p>';
  const rows = records.map((record) => {
    const check = history === null && baselines === null ? null : checkAppliedPrice(record, history, checkBaseline(baselines, record.packageKey));
    const checkCell = !check ? '—' : check.status === 'matches' ? 'Matches history' : check.status === 'disagrees' ? `⚠ Disagrees${typeof check.expected === 'number' ? ` — history says PKR ${escapeHtmlText(check.expected.toLocaleString())}` : ''}` : 'Not covered by history';
    return `<tr><td>${escapeHtmlText(record.customerId)}</td><td>${escapeHtmlText(record.billId)}</td><td>${escapeHtmlText(record.packageLabel || record.packageKey)}</td><td>PKR ${escapeHtmlText(record.priceApplied.toLocaleString())}</td><td>${escapeHtmlText(record.effectiveDate)}</td><td>${checkCell}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Customer</th><th>Bill</th><th>Package</th><th>Price applied</th><th>Effective date</th><th>History check</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function checkBaseline(baselines, packageKey) {
  if (!baselines || typeof baselines !== 'object' || Array.isArray(baselines)) return null;
  for (const key of Object.keys(baselines)) {
    if (packageSquashKey(key) === packageSquashKey(packageKey)) return safeGet(baselines, key);
  }
  return null;
}

function csvCell(value) {
  let text = String(value ?? '');
  // Spreadsheet formula injection: a leading = + - @ (or tab/CR before one)
  // must open as text, never as a formula, in Excel/Sheets.
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function appliedPriceCsv(list) {
  const records = normalizeAppliedPriceList(list);
  const lines = ['customer,bill,package,price_applied,effective_date,bill_date'];
  for (const record of records) {
    lines.push([record.customerId, record.billId, record.packageLabel || record.packageKey, record.priceApplied, record.effectiveDate, record.billDate].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function appliedPriceFilename() {
  return 'applied-prices.csv';
}
