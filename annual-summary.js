// Plan 71 (Plan 1-100) — Annual owner summary (composition only,
// from the twelve monthly closes).
//
// COMPOSITION ONLY. This module computes NOTHING new about what was
// collected, spent, joined, or left, and changes no monthly pack and
// no live record. It assembles one read-only year view from figures
// the app already produces, in the same spirit as Plans 6 + 10 (period
// variants of one composition, not separate engines) and Plan R (the
// monthly pack): the caller supplies one row per month carrying the
// month's collections and expenses (Plan 10 net-position figures,
// or the frozen Plan 70 snapshot's collections and expense total),
// its new activations, departures, and churn rate (Plan 60), and
// whether that month has a frozen closed snapshot (Plan 70). This
// module only adds those twelve rows up and reconciles them.
//
// Honesty rules, stated plainly rather than hidden:
//   - A month with no row at all, or a month whose frozen snapshot
//     is missing, is flagged as incomplete — never estimated, never
//     filled with a guessed figure. Totals then cover only the months
//     that supplied a usable figure, and the summary text says so in
//     plain words ("partial: covers N of 12 months").
//   - A caller may instead supply live figures for an unfrozen month
//     (Owner 5-part fix): the row carries live: true, the month is
//     listed in liveMonths, and the summary text and table say so
//     plainly ("Includes live/unfrozen months"). A live figure never
//     rewrites a frozen month — a frozen snapshot always wins where
//     one exists, and the live row is only the caller's fallback.
//   - An unusable figure (blank, boolean, negative, non-finite, or a
//     fractional customer count) contributes nothing to its total and
//     is named in `unusable`, never silently zero-filled.
//   - Year start is the customers-at-start figure of January, or of
//     the earliest supplied month that carries one; year end is the
//     customers-at-end figure of December, or of the latest supplied
//     month that carries one. Growth is end minus start, and the
//     annual churn rate is total departures divided by year-start
//     customers — both null when their inputs are missing, never
//     computed against a guessed zero.
//   - Reconciliation is checked, never forced: year start plus total
//     new minus total departed must equal year end; a mismatch shows
//     its difference plainly, and each month's own start + new -
//     departed = end check is carried the same way.
//   - Money sums in integer cents, so no float drift. A churn rate
//     is carried verbatim from the caller (Plan 60's figure); this
//     module never recounts customers to re-derive a monthly rate.
//
// The summary is READ-ONLY: buildAnnualSummary is a pure function of
// its input. It writes nothing, stores nothing, and mutates no input.
// Printable / exportable forms are annualSummaryHtml and
// annualSummaryCsv. The module holds no bill, payment, snapshot, or
// customer record of its own — only the monthly aggregate figures
// the caller supplies.

const YEAR_RE = /^\d{4}$/;
const MONTH_RE = /^(\d{4})-(\d{1,2})$/;

// Urdu/Arabic-Indic digits (۰-۹, ٠-٩) and the Arabic decimal /
// thousands separators fold to ASCII, so a year, month, date, amount,
// count, or rate typed on an Urdu keyboard reads the same figure.
function foldDigits(value) {
  return String(value)
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',')
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
}

function text(value) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return foldDigits(value).trim();
}

function truthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1', '\u06c1\u0627\u06ba'].includes(value.trim().toLowerCase());
}

function archivedRow(raw) {
  if (truthyFlag(raw.archived) || truthyFlag(raw.isArchived)
    || truthyFlag(raw.deleted) || truthyFlag(raw.isDeleted)) return true;
  const stamp = (value) => {
    const clean = text(value).toLowerCase();
    return Boolean(clean) && !['no', 'false', 'none', 'not deleted', 'not archived', '-', 'n/a'].includes(clean);
  };
  if (stamp(raw.deletedAt) || stamp(raw.archivedAt)) return true;
  const status = text(raw.status).toLowerCase().replace(/[\s_]+/g, '-').replace(/\.+$/, '');
  return ['archived', 'deleted', 'cancelled', 'canceled', 'voided', 'void', 'removed'].includes(status);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function csvCell(value) {
  let str = String(value ?? '');
  // Spreadsheet formula injection: a leading =, +, -, @, tab, or CR
  // cell is defused with a leading apostrophe, and CR quotes like LF
  // so a cell can never split into a second row.
  if (/^[\s\u200b-\u200f\u2060\ufeff]*[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/** A valid calendar year (four digits), or '' when invalid. */
export function validAnnualYear(value) {
  const year = text(value);
  if (!YEAR_RE.test(year)) return '';
  const n = Number(year);
  return n >= 1900 && n <= 2199 ? year : '';
}

/** The twelve months of a year, in order, or [] for an invalid year. */
export function monthsOfYear(year) {
  const clean = validAnnualYear(year);
  if (!clean) return [];
  return Array.from({ length: 12 }, (_, i) => `${clean}-${String(i + 1).padStart(2, '0')}`);
}

// Plain-decimal only: hex/binary/exponent strings, arrays, objects,
// booleans, and blank-space strings are unusable, never silently
// read as a figure (Number(' ') is 0, Number('0x10') is 16).
// Comma-grouped and Urdu-digit figures read as the same number.
function plainNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value).trim();
  // A comma figure must be honestly grouped (1,234 or 1,00,000);
  // a malformed grouping like 1,,2 is unusable, never read as 12.
  if (folded.includes(',')
    && !/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(folded)
    && !/^-?\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/.test(folded)) return null;
  const clean = folded.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

function toCents(amount) {
  const n = plainNumber(amount);
  if (n === null || n < 0) return null;
  const cents = Math.round(n * 100);
  // A sub-cent figure (10.005) or an unsafe total is unusable and
  // named, never silently rounded into the year total.
  if (!Number.isSafeInteger(cents) || Math.abs(n * 100 - cents) > 1e-6) return null;
  return cents;
}

function fromCents(cents) {
  if (cents === null || cents === undefined) return null;
  return cents / 100;
}

function toCount(value) {
  const n = plainNumber(value);
  if (n === null || n < 0 || !Number.isInteger(n) || !Number.isSafeInteger(n)) return null;
  return n;
}

function toRate(value) {
  const n = plainNumber(value);
  if (n === null || n < 0 || n > 1) return null;
  return n;
}

// A real calendar date (2026-02-30 is not one), Urdu digits folded,
// or null. A supplied-but-invalid date is named in `unusable`.
function validCloseDate(value) {
  const clean = text(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return clean;
}

function normalizeMonthRow(raw, year) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = MONTH_RE.exec(text(raw.month));
  if (!m || m[1] !== year) return null;
  const monthNo = Number(m[2]);
  // 2026-00 and 2026-13 are named in `ignored`, never silently lost;
  // a single-digit month (2026-1, or Urdu ۲۰۲۶-۱) canonicalises.
  if (monthNo < 1 || monthNo > 12) return null;
  const month = `${year}-${String(monthNo).padStart(2, '0')}`;
  const snapshotClosed = truthyFlag(raw.snapshotClosed);
  return {
    month,
    collectionsCents: toCents(raw.collections),
    expensesCents: toCents(raw.expenses),
    newCustomers: toCount(raw.newCustomers),
    departed: toCount(raw.departed),
    customersStart: toCount(raw.customersStart),
    customersEnd: toCount(raw.customersEnd),
    churnRate: toRate(raw.churnRate),
    snapshotClosed,
    snapshotCloseDate: validCloseDate(raw.snapshotCloseDate),
    snapshotCloseDateSupplied: text(raw.snapshotCloseDate) !== '',
    // Supplied-but-invalid start/end/churn figures are named in
    // `unusable` below; an absent figure stays absent, not zero.
    startSupplied: raw.customersStart !== null && raw.customersStart !== undefined && !(typeof raw.customersStart === 'string' && raw.customersStart.trim() === ''),
    endSupplied: raw.customersEnd !== null && raw.customersEnd !== undefined && !(typeof raw.customersEnd === 'string' && raw.customersEnd.trim() === ''),
    churnSupplied: raw.churnRate !== null && raw.churnRate !== undefined && !(typeof raw.churnRate === 'string' && raw.churnRate.trim() === ''),
    // Owner 5-part fix: live is a caller-supplied flag — the month's
    // figures come from the live ledger, not a frozen snapshot. A
    // frozen month is never live anywhere (row, CSV, badge, text).
    live: truthyFlag(raw.live) && !snapshotClosed,
    raw,
  };
}

/**
 * Pure: builds the annual summary for `year` from caller-supplied
 * monthly rows. Returns null for an invalid year. Every monthly
 * figure is carried verbatim; nothing is estimated for a missing
 * month or a missing snapshot — both are flagged instead.
 */
export function buildAnnualSummary({ year, months = [] } = {}) {
  const cleanYear = validAnnualYear(year);
  if (!cleanYear) return null;
  const expected = monthsOfYear(cleanYear);
  const byMonth = new Map();
  const ignored = [];
  const duplicateMonths = [];
  const invalidMonths = [];
  for (const raw of Array.isArray(months) ? months : []) {
    const row = normalizeMonthRow(raw, cleanYear);
    if (!row) {
      const label = text(raw && typeof raw === 'object' ? raw.month : '') || '(no month)';
      ignored.push(label);
      // A malformed month inside this year (2026-13) makes the year
      // incomplete; a row for another year does not.
      if (label.startsWith(`${cleanYear}-`)) invalidMonths.push(label);
      continue;
    }
    // An archived/deleted month row never counts, and never blocks a
    // later active row for the same month from counting.
    if (archivedRow(raw)) { ignored.push(`${row.month} (archived)`); continue; }
    if (byMonth.has(row.month)) {
      // A frozen snapshot always wins: a later frozen row replaces an
      // earlier live row for the same month, never the other way.
      const existing = byMonth.get(row.month);
      if (!existing.snapshotClosed && row.snapshotClosed) byMonth.set(row.month, row);
      ignored.push(row.month);
      if (!duplicateMonths.includes(row.month)) duplicateMonths.push(row.month);
      continue;
    }
    byMonth.set(row.month, row);
  }

  const unusable = [];
  const rows = expected.map((month) => {
    const row = byMonth.get(month);
    if (!row) {
      return {
        month, present: false, snapshotClosed: false, live: false, snapshotCloseDate: null,
        collections: null, expenses: null, net: null,
        newCustomers: null, departed: null,
        customersStart: null, customersEnd: null,
        churnRate: null, reconciles: null, difference: null,
      };
    }
    if (row.collectionsCents === null) unusable.push(`${month}: collections`);
    if (row.expensesCents === null) unusable.push(`${month}: expenses`);
    if (row.newCustomers === null) unusable.push(`${month}: new customers`);
    if (row.departed === null) unusable.push(`${month}: departures`);
    if (row.startSupplied && row.customersStart === null) unusable.push(`${month}: customers at start`);
    if (row.endSupplied && row.customersEnd === null) unusable.push(`${month}: customers at end`);
    if (row.churnSupplied && row.churnRate === null) unusable.push(`${month}: churn rate`);
    if (row.snapshotCloseDateSupplied && row.snapshotCloseDate === null) unusable.push(`${month}: snapshot close date`);
    const netCents = row.collectionsCents !== null && row.expensesCents !== null
      ? row.collectionsCents - row.expensesCents : null;
    const reconciles = row.customersStart !== null && row.newCustomers !== null
      && row.departed !== null && row.customersEnd !== null
      ? row.customersStart + row.newCustomers - row.departed === row.customersEnd : null;
    const difference = reconciles === false
      ? (row.customersStart + row.newCustomers - row.departed) - row.customersEnd : null;
    return {
      month, present: true, snapshotClosed: row.snapshotClosed,
      live: row.live === true,
      snapshotCloseDate: row.snapshotCloseDate,
      collections: fromCents(row.collectionsCents),
      expenses: fromCents(row.expensesCents),
      net: fromCents(netCents),
      newCustomers: row.newCustomers,
      departed: row.departed,
      customersStart: row.customersStart,
      customersEnd: row.customersEnd,
      churnRate: row.churnRate,
      churnRatePercent: row.churnRate === null ? null : Math.round(row.churnRate * 1000) / 10,
      reconciles, difference,
    };
  });

  const monthsWith = (key) => rows.filter((row) => row[key] !== null).length;
  const sumCounts = (key) => rows.reduce(
    (total, row) => total + (row[key] === null ? 0 : row[key]), 0);

  // Totals sum the stored integer cents directly; the net is a cents
  // subtraction too, so 0.30 - 0.10 is 0.20, never 0.19999999999999998.
  const stored = [...byMonth.values()];
  const collectionsCentsTotal = stored.reduce((t, r) => t + (r.collectionsCents ?? 0), 0);
  const expensesCentsTotal = stored.reduce((t, r) => t + (r.expensesCents ?? 0), 0);
  const collectionsTotal = fromCents(collectionsCentsTotal);
  const expensesTotal = fromCents(expensesCentsTotal);
  const netTotal = fromCents(collectionsCentsTotal - expensesCentsTotal);
  const newTotal = sumCounts('newCustomers');
  const departedTotal = sumCounts('departed');

  const firstStart = rows.find((row) => row.customersStart !== null);
  const lastEnd = [...rows].reverse().find((row) => row.customersEnd !== null);
  const yearStart = firstStart ? firstStart.customersStart : null;
  const yearEnd = lastEnd ? lastEnd.customersEnd : null;
  const growth = yearStart !== null && yearEnd !== null ? yearEnd - yearStart : null;
  const annualChurnRate = yearStart !== null && yearStart > 0 ? departedTotal / yearStart : null;
  const reconciles = yearStart !== null && yearEnd !== null
    ? yearStart + newTotal - departedTotal === yearEnd : null;
  const difference = reconciles === false
    ? (yearStart + newTotal - departedTotal) - yearEnd : null;

  const missingMonths = rows.filter((row) => !row.present).map((row) => row.month);
  const snapshotMissingMonths = rows.filter((row) => !row.snapshotClosed).map((row) => row.month);
  // Owner 5-part fix: months whose figures come from the live ledger
  // (no frozen snapshot) are listed, so the text, table, and CSV can
  // all say plainly which months are live. A frozen month never
  // counts as live, even if a caller also sets the live flag.
  const liveMonths = rows.filter((row) => row.present && row.live && !row.snapshotClosed).map((row) => row.month);
  // Month-to-month chain: a month whose start differs from the
  // previous month's end is named, even when each month and the year
  // reconcile on their own figures.
  const chainBreaks = [];
  for (let i = 1; i < rows.length; i += 1) {
    const prev = rows[i - 1];
    const cur = rows[i];
    if (prev.customersEnd !== null && cur.customersStart !== null
      && prev.customersEnd !== cur.customersStart) chainBreaks.push(cur.month);
  }
  const complete = missingMonths.length === 0 && snapshotMissingMonths.length === 0
    && unusable.length === 0 && duplicateMonths.length === 0
    && invalidMonths.length === 0 && chainBreaks.length === 0;
  const monthsCovered = rows.filter((row) => row.present).length;

  return {
    year: cleanYear,
    months: rows,
    collectionsTotal,
    expensesTotal,
    netTotal,
    collectionsMonths: monthsWith('collections'),
    expensesMonths: monthsWith('expenses'),
    newMonths: monthsWith('newCustomers'),
    departedMonths: monthsWith('departed'),
    newTotal,
    departedTotal,
    yearStart,
    yearEnd,
    growth,
    annualChurnRate,
    annualChurnRatePercent: annualChurnRate === null ? null : Math.round(annualChurnRate * 1000) / 10,
    reconciles,
    difference,
    complete,
    monthsCovered,
    missingMonths,
    snapshotMissingMonths,
    liveMonths,
    unusable,
    ignored,
    duplicateMonths,
    invalidMonths,
    chainBreaks,
    basis: 'Annual figures are the sum of the twelve monthly figures supplied by the caller ' +
      '(collections and expenses from the Plan 10 net-position figures or the frozen Plan 70 ' +
      'snapshots; new activations, departures, and churn from the Plan 60 monthly summaries). ' +
      'No new metric is calculated and no monthly pack or live record is changed. A month with ' +
      'no row, or with no frozen snapshot, is flagged incomplete rather than estimated.',
  };
}

// A hand-built or corrupt view never crashes a renderer and never
// injects markup: non-finite / non-numeric figures read as missing.
function safeMoney(value) {
  const n = plainNumber(value);
  if (n === null) return null;
  const cents = Math.round(n * 100);
  const frac = Math.abs(cents % 100);
  const whole = Math.trunc(Math.abs(n)).toLocaleString('en-PK');
  return `Rs. ${n < 0 ? '-' : ''}${whole}${frac ? `.${String(frac).padStart(2, '0')}` : ''}`;
}
function safeNum(value) {
  const n = plainNumber(value);
  return n === null ? null : n;
}
function viewMonths(view) {
  return view && Array.isArray(view.months)
    ? view.months.filter((row) => row && typeof row === 'object') : null;
}
function viewList(view, key) {
  return Array.isArray(view[key]) ? view[key].map((v) => text(v)).filter(Boolean) : [];
}

/** Plain-words summary of one annual view. */
export function annualSummaryText(view) {
  if (!view || typeof view !== 'object' || !viewMonths(view)) return '';
  const money = (value) => safeMoney(value) ?? 'not recorded';
  const numOr = (value) => safeNum(value) ?? 'not recorded';
  const lines = [
    `${text(view.year)}: collections ${money(view.collectionsTotal)}, expenses ${money(view.expensesTotal)}, ` +
    `net ${money(view.netTotal)}; new ${numOr(view.newTotal)}, departed ${numOr(view.departedTotal)}, ` +
    `customers ${numOr(view.yearStart)} → ${numOr(view.yearEnd)} ` +
    `(growth ${numOr(view.growth)}); annual churn ` +
    (safeNum(view.annualChurnRatePercent) === null ? 'not recorded' : `${safeNum(view.annualChurnRatePercent)}%`) + '.',
  ];
  if (view.reconciles === false) {
    lines.push(`Does not reconcile: year start + new − departed differs from year end by ${numOr(view.difference)}.`);
  }
  const chainBreaks = viewList(view, 'chainBreaks');
  if (chainBreaks.length) {
    lines.push(`Customer chain breaks at: ${chainBreaks.join(', ')} (month start differs from the previous month end).`);
  }
  if (view.complete !== true) {
    lines.push(
      `Incomplete — not estimated: covers ${numOr(view.monthsCovered)} of 12 months` +
      (viewList(view, 'missingMonths').length ? `; missing months: ${viewList(view, 'missingMonths').join(', ')}` : '') +
      (viewList(view, 'snapshotMissingMonths').length ? `; months without a frozen snapshot: ${viewList(view, 'snapshotMissingMonths').join(', ')}` : '') +
      (viewList(view, 'duplicateMonths').length ? `; duplicate months ignored, first row kept: ${viewList(view, 'duplicateMonths').join(', ')}` : '') +
      (viewList(view, 'invalidMonths').length ? `; invalid months ignored: ${viewList(view, 'invalidMonths').join(', ')}` : '') +
      (viewList(view, 'unusable').length ? `; unusable figures named, not zero-filled: ${viewList(view, 'unusable').join(', ')}` : '') + '.',
    );
  } else {
    lines.push('Complete: all twelve months supplied with frozen snapshots.');
  }
  // Owner 5-part fix: say plainly which months are live, so a year
  // total built from live figures is never mistaken for frozen ones.
  if (viewList(view, 'liveMonths').length) {
    lines.push(`Includes live/unfrozen months: ${viewList(view, 'liveMonths').join(', ')} — figures for those months come from the live ledger, not a frozen snapshot.`);
  }
  return lines.join(' ');
}

/** Printable HTML table for one annual view. */
export function annualSummaryHtml(view) {
  if (!view || typeof view !== 'object' || !viewMonths(view)) return '';
  const months = viewMonths(view);
  const money = (value) => safeMoney(value) ?? '—';
  const num = (value) => { const n = safeNum(value); return n === null ? '—' : String(n); };
  const pct = (value) => { const n = safeNum(value); return n === null ? '—' : `${n}%`; };
  // Reports → Compare polish: a month is "empty" when both rendered money
  // figures are recorded zeros (collections === 0 && expenses === 0). A
  // missing month has nulls, not 0, so it is excluded by construction —
  // and December (nulls, "not yet") stays visible with '—', which keeps
  // the toggle label's count exact.
  const emptyMonths = months.filter((row) => row.collections === 0 && row.expenses === 0);
  const emptyCount = emptyMonths.length;
  const body = months.map((row) => `<tr${row.collections === 0 && row.expenses === 0 ? ' class="annual-empty-month" hidden' : ''}><td>${escapeHtml(row.month)}</td>` +
    `<td>${money(row.collections)}</td><td>${money(row.expenses)}</td><td>${money(row.net)}</td>` +
    `<td>${num(row.newCustomers)}</td><td>${num(row.departed)}</td>` +
    `<td>${num(row.customersStart)} → ${num(row.customersEnd)}</td>` +
    `<td>${pct(row.churnRatePercent)}</td>` +
    `<td>${row.snapshotClosed === true ? 'Frozen' : row.live === true ? 'Live' : 'No snapshot'}</td>` +
    `<td>${row.reconciles === null || row.reconciles === undefined ? '—' : row.reconciles ? 'Yes' : `No (${num(row.difference)})`}</td></tr>`).join('');
  // Annual Owner Summary cleanup (2026-11-13): the year view is one
  // KPI grid, one derived badge, and the table — all three read the
  // same view, so the grid and the table can never disagree again.
  // The 18-line plain-words summary is no longer printed twice (it
  // used to render in #annualSummarySummary AND here); the one
  // remaining copy sits collapsed in the details below, next to the
  // rules that explain it. Growth shows '+N' when positive and
  // 'not recorded' when its inputs are missing, never a guessed zero.
  const growthNum = safeNum(view.growth);
  const growthValue = growthNum === null ? 'not recorded' : `${growthNum > 0 ? '+' : ''}${growthNum}`;
  const churnNum = safeNum(view.annualChurnRatePercent);
  const churnLine = churnNum === null ? 'churn not recorded' : `${churnNum}% churn`;
  // Reports → Compare polish: the 2x2 KPI grid colours its values
  // semantically — Collections + Net emerald, Expenses rose, Growth
  // indigo. The modifiers sit on the VALUE div (not the box) so the
  // existing `class="ds-stat-box"` count pin keeps passing.
  const kpi = '<div class="ds-kpi-grid">' +
    `<div class="ds-stat-box"><div class="ds-stat-box__label">Collections</div><div class="ds-stat-box__value ds-stat-box__value--emerald">${money(view.collectionsTotal)}</div></div>` +
    `<div class="ds-stat-box"><div class="ds-stat-box__label">Expenses</div><div class="ds-stat-box__value ds-stat-box__value--rose">${money(view.expensesTotal)}</div></div>` +
    `<div class="ds-stat-box"><div class="ds-stat-box__label">Net</div><div class="ds-stat-box__value ds-stat-box__value--emerald">${money(view.netTotal)}</div></div>` +
    `<div class="ds-stat-box"><div class="ds-stat-box__label">Growth</div><div class="ds-stat-box__value ds-stat-box__value--indigo">${growthValue}</div><div class="ds-stat-box__meta">${churnLine}</div></div>` +
    '</div>';
  // The badge is derived from the view, never hardcoded: the count
  // of live months, and whether December has no frozen snapshot. No
  // badge at all when no month is live. The 73-vs-77 count question
  // (Nov 2026 screenshots) is answered by the surfaced diagnostics,
  // not by picking a number: the grid and the table read this one
  // view, each month carries its own Reconciles flag, and the
  // details below name the months with no frozen snapshot. Both
  // photographed counts came from the same churn rows; in any single
  // render yearStart IS January's customersStart, so the likeliest
  // cause of the photographed gap (77−73=4) is customers with no
  // recorded join date being counted as already-customers at every
  // month start (churn-summary.js :167, :223–226) — a diagnostic
  // this module drops. The owner confirms the true January start
  // on-phone after deploy.
  const december = months[11];
  const decUnfrozen = december && !december.snapshotClosed;
  const liveCount = viewList(view, 'liveMonths').length;
  const liveBadge = liveCount
    ? `<p class="ds-note-text"><span class="local-only-badge">${liveCount} Live Month${liveCount === 1 ? '' : 's'}${decUnfrozen ? ` · Dec ${escapeHtml(text(view.year))} Unfrozen` : ''}</span></p>` : '';
  const yearViewRules = `Read-only year view, composed from the twelve monthly figures only: collections and expenses from each month's frozen snapshot, new activations, departures, and churn from each month's churn summary. No new metric, no recalculation, and no change to any monthly pack or live record. A month with no frozen snapshot is flagged incomplete rather than estimated, and its money figures stay unrecorded for that month. Once a year this answers one honest question — did the business grow, did it keep its customers, and can it fund the next stage of growth.`;
  const details = '<details><summary>ⓘ How this year view works ▾</summary>' +
    `<p class="ds-note-text">${escapeHtml(yearViewRules)}</p>` +
    `<p class="ds-note-text">${escapeHtml(annualSummaryText(view))}</p></details>`;
  // Reports → Compare polish: the empty-months toggle sits above the
  // table (empty rows are hidden by default). The label is data-driven —
  // `Show ${n} empty months ▾` / `Hide ${n} empty months ▴` — and the
  // CSV export rebuilds from the view, so it is never filtered by it.
  const emptyToggle = emptyCount === 0 ? '' :
    `<button type="button" class="secondary-button annual-empty-months-toggle" data-annual-empty-toggle data-empty-count="${emptyCount}" aria-expanded="false">Show ${emptyCount} empty month${emptyCount === 1 ? '' : 's'} ▾</button>`;
  return kpi + liveBadge + details + emptyToggle +
    '<div class="table-scroll"><table class="ds-compact-table ds-compact-table--collapse"><thead><tr>' +
    '<th>Month</th><th>Collections</th><th>Expenses</th><th>Net</th><th>New</th><th>Departed</th>' +
    '<th>Customers start → end</th><th>Churn</th><th>Snapshot</th><th>Reconciles</th></tr></thead>' +
    `<tbody>${body}</tbody><tfoot><tr><td><strong>Year ${escapeHtml(text(view.year))}</strong></td>` +
    `<td><strong>${money(view.collectionsTotal)}</strong></td>` +
    `<td><strong>${money(view.expensesTotal)}</strong></td>` +
    `<td><strong>${money(view.netTotal)}</strong></td>` +
    `<td><strong>${num(view.newTotal)}</strong></td><td><strong>${num(view.departedTotal)}</strong></td>` +
    `<td><strong>${num(view.yearStart)} → ${num(view.yearEnd)}</strong></td>` +
    `<td><strong>${pct(view.annualChurnRatePercent)}</strong></td><td></td>` +
    `<td><strong>${view.reconciles === null || view.reconciles === undefined ? '—' : view.reconciles ? 'Yes' : `No (${num(view.difference)})`}</strong></td>` +
    '</tr></tfoot></table></div>';
}

/** CSV export for one annual view: one row per month plus a year total row. */
export function annualSummaryCsv(view) {
  if (!view || typeof view !== 'object' || !viewMonths(view)) return '';
  const lines = [
    ['Month', 'Collections', 'Expenses', 'Net', 'New', 'Departed', 'Customers start', 'Customers end', 'Churn %', 'Snapshot frozen', 'Live', 'Reconciles'].map(csvCell).join(','),
  ];
  for (const row of viewMonths(view)) {
    lines.push([
      row.month, row.collections ?? '', row.expenses ?? '', row.net ?? '',
      row.newCustomers ?? '', row.departed ?? '', row.customersStart ?? '', row.customersEnd ?? '',
      row.churnRatePercent ?? '', row.snapshotClosed === true ? 'yes' : 'no', row.live === true ? 'yes' : 'no',
      row.reconciles === null || row.reconciles === undefined ? '' : row.reconciles ? 'yes' : 'no',
    ].map(csvCell).join(','));
  }
  lines.push([
    `Year ${text(view.year)}`, safeNum(view.collectionsTotal) ?? '', safeNum(view.expensesTotal) ?? '', safeNum(view.netTotal) ?? '',
    safeNum(view.newTotal) ?? '', safeNum(view.departedTotal) ?? '', safeNum(view.yearStart) ?? '', safeNum(view.yearEnd) ?? '',
    safeNum(view.annualChurnRatePercent) ?? '', '', viewList(view, 'liveMonths').length ? 'yes' : 'no', view.reconciles === null || view.reconciles === undefined ? '' : view.reconciles ? 'yes' : 'no',
  ].map(csvCell).join(','));
  return `${lines.join('\n')}\n`;
}

/** Export filename for one year. */
export function annualSummaryFilename(year) {
  const clean = validAnnualYear(year);
  return clean ? `annual-owner-summary-${clean}.csv` : 'annual-owner-summary.csv';
}
