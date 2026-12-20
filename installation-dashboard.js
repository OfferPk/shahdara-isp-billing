// Profile polish #9 — Customer installation dashboard: every
// customer and the installation fee they paid, fetched from the
// records, never hardcoded.
//
// The data source is the connection fee recorded on each customer
// record — the fee actually collected at installation, written
// onto the customer when the installation is completed and when
// a new customer is created. This module reads that recorded fee
// only: it adds no store, no new field, and no new record, and it
// never changes any installation, bill, payment, or customer
// record by itself.
//
// Totals: total customers, total fee collection in PKR, and how
// many customers have a fee recorded. The pie chart groups
// customers by the distinct fee amount they paid — each slice is
// that group's share of the customers with a recorded fee, and
// the whole-percent shares always add to 100 (largest-remainder
// rounding). A customer with no fee recorded is shown as "no fee
// recorded" and counted separately: never guessed as zero-paid,
// unless the record itself says the fee was zero, in which case
// the zero is a real recorded fee and groups with the other
// zero-fee customers. The chart is a plain CSS conic gradient —
// this app is offline with no chart library, so nothing is
// fetched and nothing is drawn by script.
//
// Money is always PKR (Rs) only, never converted. The module is
// pure and import-free: the caller supplies every customer, and
// the module never reads storage, the clock, or the network, and
// never mutates an input.

/** Pie slice colours, cycled in fee order when there are more fee groups than colours. */
export const INSTALLATION_FEE_PIE_COLORS = Object.freeze([
  '#16a34a',
  '#2563eb',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0d9488',
  '#db2777',
  '#64748b'
]);

const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function foldDigits(text) {
  return text.replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[۰-۹٠-٩]/g, (ch) => {
      const u = URDU_DIGITS.indexOf(ch);
      return String(u >= 0 ? u : ARABIC_DIGITS.indexOf(ch));
    });
}
function canonicalId(value) {
  return cleanText(value).normalize('NFC')
    .replace(/[！-～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase();
}
function isGone(entry) {
  const flag = (v) => v === true || v === 1 || (typeof v === 'string'
    && ['true', 'yes', 'y', '1', 'archived', 'deleted', 'voided', 'cancelled']
      .includes(cleanText(v).toLowerCase().replace(/[.!]+$/, '')));
  return flag(entry.archived) || flag(entry.deleted) || flag(entry.voided)
    || ['archived', 'deleted', 'voided', 'cancelled']
      .includes(cleanText(entry.status).toLowerCase().replace(/[.!]+$/, ''));
}
const BIDI_RE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
function cleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return value.replace(BIDI_RE, '').replace(/\s+/g, ' ').trim();
}
function isPlaceholder(text) {
  return /^(n\/?a|null|undefined|none|-+)$/i.test(text.replace(/[.!]+$/, ''));
}
function cleanName(value) {
  const name = cleanText(value);
  return name && !isPlaceholder(name) ? name : '';
}
function strictCount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }
  if (typeof value !== 'string') return 0;
  const trimmed = foldDigits(value.trim()).replace(/,/g, '');
  return /^\d+$/.test(trimmed) ? Number(trimmed) : 0;
}

function cleanKey(value) {
  return cleanText(value).toLowerCase();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  let text = cleanText(value) || (typeof value === 'number' ? String(value) : '');
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Round money to two decimals, the way the rest of the app stores it. */
function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

/** PKR only, never converted: "Rs 20,000", decimals only when the amount has them. */
function formatRupees(value) {
  const amount = roundMoney(Number(value) || 0);
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const whole = Math.floor(abs);
  const fraction = Math.round((abs - whole) * 100);
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction ? `Rs ${sign}${grouped}.${String(fraction).padStart(2, '0')}` : `Rs ${sign}${grouped}`;
}

/**
 * The recorded installation fee for one customer record: a finite
 * number of 0 or more, rounded to two decimals, or null when the
 * record carries no fee. A fee of exactly zero is a real recorded
 * fee, not a missing one; a negative or non-numeric fee is not a
 * recorded fee and reads as missing rather than guessed.
 */
function recordedFee(value) {
  // Only a real number or a plain decimal string is a recorded fee:
  // true must not become Rs 1, ' ' must not become a recorded Rs 0,
  // and [500] must not become Rs 500 — none was entered as a fee.
  let n = null;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string') {
    const trimmed = foldDigits(value.trim()).replace(/٬/g, '').replace(/٫/g, '.').replace(/[,\s\u00a0]/g, '');
    if (/^\d+(\.\d+)?$/.test(trimmed)) n = Number(trimmed);
  }
  if (n === null || !Number.isFinite(n) || n < 0) return null;
  const rounded = roundMoney(n);
  return Number.isFinite(rounded) ? rounded : null;
}

// Rows handed to the totals/pie/html/csv builders are re-checked here,
// so a row carrying a bad fee ('abc', -500, true) reads as "no fee
// recorded" everywhere instead of poisoning a total with NaN or
// forming a negative-fee pie slice.
function cleanRows(rows) {
  const out = [];
  const indexById = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    try {
    if (!row || typeof row !== 'object') continue;
    const clean = { ...row, id: cleanText(row.id), name: cleanName(row.name), fee: recordedFee(row.fee) };
    // Same customer twice is one fee everywhere (totals/pie/csv/html):
    // last row wins, placeholder ids match nobody.
    const key = clean.id && !isPlaceholder(clean.id) ? canonicalId(clean.id) : '';
    if (key && indexById.has(key)) out[indexById.get(key)] = clean;
    else {
      if (key) indexById.set(key, out.length);
      out.push(clean);
    }
    } catch { continue; }
  }
  return out;
}

/**
 * One dashboard row per customer record: the customer id, the
 * display name, and the recorded fee (a number, or null when no
 * fee is recorded). Entries that are not objects, or that carry
 * no usable name, are left out rather than listed nameless.
 * Inputs are never mutated.
 */
function normalizeInstallationFeeRow(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (isGone(entry)) return null;
  const name = cleanName(entry.name);
  if (!name) return null;
  return {
    id: cleanText(entry.id),
    name,
    fee: recordedFee(entry.connectionFee)
  };
}

export function normalizeInstallationFeeList(customers) {
  if (!Array.isArray(customers)) return [];
  const out = [];
  const indexById = new Map();
  for (const entry of customers) {
    let row;
    try { row = normalizeInstallationFeeRow(entry); } catch { continue; }
    if (!row) continue;
    // The same customer twice (a roster merged twice) is one
    // installation fee, not two: the last row wins, in place.
    const key = row.id && !isPlaceholder(row.id) ? canonicalId(row.id) : '';
    if (key && indexById.has(key)) {
      out[indexById.get(key)] = row;
    } else {
      if (key) indexById.set(key, out.length);
      out.push(row);
    }
  }
  return out;
}

/**
 * Rows in dashboard order: customers with a recorded fee first,
 * biggest fee first, then name order; customers with no fee
 * recorded last, in name order.
 */
export function installationFeeRows(customers) {
  const rows = normalizeInstallationFeeList(customers);
  rows.sort((a, b) => {
    const aHas = a.fee !== null && a.fee !== undefined;
    const bHas = b.fee !== null && b.fee !== undefined;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && bHas && a.fee !== b.fee) return b.fee - a.fee;
    const nameA = cleanKey(a.name);
    const nameB = cleanKey(b.name);
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    const idA = cleanKey(a.id);
    const idB = cleanKey(b.id);
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });
  return rows;
}

/**
 * Whole-percent shares that always add to 100 (largest-remainder
 * rounding, ties broken by group order). All zeros when nothing
 * is counted.
 */
function reconciledShares(counts, total) {
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((count) => (count * 100) / total);
  const shares = exact.map((share) => Math.floor(share));
  let remainder = 100 - shares.reduce((sum, share) => sum + share, 0);
  const order = exact
    .map((share, index) => ({ index, frac: share - Math.floor(share) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (let k = 0; k < remainder; k += 1) {
    shares[order[k % order.length].index] += 1;
  }
  return shares;
}

/** Totals across every row: customers, fees collected, and how many rows carry a fee. */
export function installationFeeTotals(rows) {
  const base = cleanRows(rows);
  let withFee = 0;
  let totalFees = 0;
  for (const row of base) {
    if (row && row.fee !== null && row.fee !== undefined) {
      withFee += 1;
      totalFees = roundMoney(totalFees + Number(row.fee));
    }
  }
  return {
    totalCustomers: base.length,
    withFee,
    withoutFee: base.length - withFee,
    totalFees
  };
}

/**
 * Fee groups: one group per distinct recorded fee amount, biggest
 * fee first, each with its customer count and its whole-percent
 * share of the customers with a recorded fee. Shares add to 100.
 * Customers with no fee recorded are never a group.
 */
export function installationFeeGroups(rows) {
  const base = cleanRows(rows);
  const byFee = new Map();
  for (const row of base) {
    if (!row || row.fee === null || row.fee === undefined) continue;
    const key = Number(row.fee);
    byFee.set(key, (byFee.get(key) || 0) + 1);
  }
  const fees = [...byFee.keys()].sort((a, b) => b - a);
  const counts = fees.map((fee) => byFee.get(fee));
  const withFee = counts.reduce((sum, count) => sum + count, 0);
  const shares = reconciledShares(counts, withFee);
  return fees.map((fee, index) => ({
    fee,
    count: counts[index],
    share: shares[index]
  }));
}

/** Pie slices in fee order, each with its label, colour, count, and reconciled share. */
export function installationFeePie(rows) {
  return installationFeeGroups(rows).map((group, index) => ({
    fee: group.fee,
    label: formatRupees(group.fee),
    color: INSTALLATION_FEE_PIE_COLORS[index % INSTALLATION_FEE_PIE_COLORS.length],
    count: group.count,
    share: group.share
  }));
}

/** Plain-words summary of the dashboard totals. */
export function installationFeeSummaryText(totals) {
  const raw = totals && typeof totals === 'object' ? totals : installationFeeTotals([]);
  // Forged totals never print: counts are strict, withFee cannot pass
  // the customer count, withoutFee is recomputed, fees strict money.
  const totalCustomers = strictCount(raw.totalCustomers);
  const withFee = Math.min(strictCount(raw.withFee), totalCustomers);
  const base = {
    totalCustomers,
    withFee,
    withoutFee: totalCustomers - withFee,
    totalFees: recordedFee(raw.totalFees) ?? 0
  };
  if (!base.totalCustomers) return 'No customers recorded yet.';
  const customerWord = base.totalCustomers === 1 ? 'customer' : 'customers';
  const feeWord = base.withFee === 1 ? 'customer' : 'customers';
  let text = `${base.totalCustomers} ${customerWord}, ${formatRupees(base.totalFees)} collected in installation fees. `
    + `${base.withFee} ${feeWord} with a fee recorded`;
  if (base.withoutFee) {
    text += `, ${base.withoutFee} with no fee recorded`;
  }
  return `${text}.`;
}

/** Plain-words line for one customer's row. */
export function installationFeeRowText(row) {
  if (!row || typeof row !== 'object') return '';
  const name = cleanName(row.name) || 'Customer';
  const fee = recordedFee(row.fee);
  if (fee === null) return `${name} — no fee recorded.`;
  return `${name} — ${formatRupees(fee)}.`;
}

function installationFeePieHtml(slices, withFee) {
  if (!withFee) return '<p>No installation fees recorded yet — the pie chart appears once a fee is recorded.</p>';
  let at = 0;
  const stops = slices.map((slice) => {
    const from = at;
    at += slice.share;
    return `${slice.color} ${from}% ${at}%`;
  }).join(', ');
  const legend = slices.map((slice) => `<li><span class="ds-legend-swatch" style="background:${slice.color};"></span> ${escapeHtml(slice.label)} — ${slice.count} (${slice.share}%)</li>`).join('');
  return `<div class="ds-pie-wrap"><div role="img" aria-label="Installation fee pie chart: ${escapeHtml(slices.map((slice) => `${slice.label} ${slice.share}%`).join(', '))}" class="ds-pie" style="background:conic-gradient(${stops});"></div><ul class="ds-pie-legend">${legend}</ul></div>`;
}

/**
 * The dashboard: totals, pie chart, and the per-customer list.
 * The pie always covers every customer with a recorded fee;
 * the list shows every customer, fee recorded or not.
 * The optional third argument adds the join-month breakdown
 * (installationFeeMonthlyHtml); without it the dashboard renders
 * exactly as before.
 */
export function installationFeeHtml(totals, rows, monthly) {
  const base = totals && typeof totals === 'object' ? totals : installationFeeTotals([]);
  const list = cleanRows(rows);
  const slices = installationFeePie(list);
  const named = list.filter((row) => row.name);
  const rowsHtml = named.length
    ? `<ul class="ds-plain-list">${named.map((row) => {
      const fee = row.fee === null || row.fee === undefined
        ? '<span class="ds-status-bad">no fee recorded</span>'
        : `<strong>${escapeHtml(formatRupees(row.fee))}</strong>`;
      return `<li class="ds-list-row"><strong>${escapeHtml(row.name)}</strong> — ${fee}</li>`;
    }).join('')}</ul>`
    : '<p>No customers match this list.</p>';
  return `<p>${escapeHtml(installationFeeSummaryText(base))}</p>`
    + `<h4>Installation fee pie chart</h4>${installationFeePieHtml(slices, slices.reduce((sum, slice) => sum + slice.count, 0))}`
    + `<h4>Customers by installation fee</h4>${rowsHtml}`
    + installationFeeMonthlyHtml(monthly);
}

/**
 * The join-month breakdown: one row per month customers joined,
 * newest first — the month label, how many customers joined, and
 * the installation fees recorded for them. These are JOIN months,
 * never payment months: the fee total is the recorded fees of the
 * customers who joined that month, and customers with no join date
 * are never forced into a month (they are counted in the undated
 * note instead). The caller supplies the month rows (labels already
 * formatted), the translated heading, and the translated undated
 * note; `monthly` is optional — without rows there is no section.
 * This function records nothing and invents no payment date.
 */
export function installationFeeMonthlyHtml(monthly) {
  if (!monthly || !Array.isArray(monthly.rows) || !monthly.rows.length) return '';
  const heading = cleanText(monthly.heading) || 'Installation fees by join month';
  // Duplicate month rows are one month: counts and fees add up once.
  const byLabel = new Map();
  for (const entry of monthly.rows) {
    const label = cleanName(entry?.label) || cleanText(entry?.month) || '';
    if (!label || isPlaceholder(label)) continue;
    const prev = byLabel.get(label) || { count: 0, fees: 0 };
    prev.count += strictCount(entry?.count);
    prev.fees = roundMoney(prev.fees + (recordedFee(entry?.totalFees) ?? 0));
    byLabel.set(label, prev);
  }
  const rowsHtml = [...byLabel.entries()].map(([label, row]) =>
    `<li class="ds-list-row"><strong>${escapeHtml(label)}</strong> — ${row.count} customers · <strong>${escapeHtml(formatRupees(row.fees))}</strong></li>`).join('');
  if (!rowsHtml) return '';
  const undatedNote = cleanText(monthly.undatedNote);
  const undated = strictCount(monthly.undatedCount) > 0 && undatedNote
    ? `<p>${escapeHtml(undatedNote)}</p>` : '';
  return `<h4>${escapeHtml(heading)}</h4><ul class="ds-plain-list">${rowsHtml}</ul>${undated}`;
}

export function installationFeeCsv(rows) {
  const header = ['customer_id', 'name', 'installation_fee_pkr', 'fee_recorded'];
  const lines = [header.join(',')];
  for (const row of cleanRows(rows)) {
    lines.push([
      row.id,
      row.name,
      row.fee === null || row.fee === undefined ? '' : String(row.fee),
      row.fee === null || row.fee === undefined ? 'no' : 'yes'
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}

export function installationFeeFilename() {
  return 'installation-dashboard.csv';
}

/* ------------------------------------------------------------------ */
/* Total Installation Fee — Not Written Yet queue (Chief, 2026-12-20) */
/*                                                                     */
/* The Home "Total Installation" card already counted the customers   */
/* whose installation fee (customer.connectionFee) is not written     */
/* yet, but it was display-only: no list, no way to write the fee     */
/* from there. This section is the writing queue over that same       */
/* field — no new field, no new store. The fee itself stays on the    */
/* customer record, so the profile, the totals above, and the JSON    */
/* backup and restore (which already carry connectionFee) all see   */
/* exactly what was saved here, and a customer id never changes.      */
/*                                                                     */
/* Everything here is pure: callers pass the roster in and get a new  */
/* roster/session back; nothing is mutated and nothing is stored.     */
/* ------------------------------------------------------------------ */

/** A fee above this is treated as a typing mistake, never saved. */
export const INSTALLATION_FEE_MAX_PKR = 1000000;

const IFNW_TEXT = {
  en: {
    title: 'Installation fee — not written yet',
    remaining: (n) => `${n} remaining`,
    doneCount: (done, total) => `${done} of ${total} written`,
    allDone: 'All done — every installation fee is written.',
    writeFees: (n) => `Write fees (${n} remaining)`,
    close: 'Close',
    feeLabel: 'Installation fee (PKR)',
    saveNext: 'Save & next',
    skip: 'Skip',
    back: 'Back',
    undo: 'Undo',
    profile: 'Open profile',
    edit: 'Edit',
    writtenList: 'Fees already written',
    remainingList: 'Still to write — tap a name',
    total: 'Total installation fee',
    errors: {
      empty: 'Write the fee amount first — nothing was saved.',
      negative: 'The fee cannot be negative — nothing was saved.',
      invalid: 'Write the fee in numbers only, like 8000 — nothing was saved.',
      'too-large': `That fee looks too large (over Rs ${INSTALLATION_FEE_MAX_PKR.toLocaleString('en-US')}) — check it; nothing was saved.`
    }
  },
  ur: {
    title: 'انسٹالیشن فیس — ابھی نہیں لکھی',
    remaining: (n) => `${n} باقی`,
    doneCount: (done, total) => `${total} میں سے ${done} لکھی ہوئی`,
    allDone: 'سب ہو گیا — ہر انسٹالیشن فیس لکھی ہوئی ہے۔',
    writeFees: (n) => `فیس لکھیں (${n} باقی)`,
    close: 'بند کریں',
    feeLabel: 'انسٹالیشن فیس (روپے)',
    saveNext: 'محفوظ کریں، اگلا',
    skip: 'چھوڑیں',
    back: 'پچھلا',
    undo: 'واپس لیں',
    profile: 'پروفائل کھولیں',
    edit: 'بدلیں',
    writtenList: 'لکھی ہوئی فیس',
    remainingList: 'ابھی لکھنی ہے — نام پر دبائیں',
    total: 'کل انسٹالیشن فیس',
    errors: {
      empty: 'پہلے فیس کی رقم لکھیں — کچھ محفوظ نہیں ہوا۔',
      negative: 'فیس منفی نہیں ہو سکتی — کچھ محفوظ نہیں ہوا۔',
      invalid: 'فیس صرف عدد میں لکھیں، جیسے 8000 — کچھ محفوظ نہیں ہوا۔',
      'too-large': 'یہ فیس بہت زیادہ لگتی ہے — دوبارہ دیکھیں؛ کچھ محفوظ نہیں ہوا۔'
    }
  }
};

function ifnwText(lang) {
  return lang === 'ur' ? IFNW_TEXT.ur : IFNW_TEXT.en;
}

/**
 * Every non-archived customer once, in name order, with the recorded
 * fee (null = not written yet). Same recorded-fee rule as the
 * dashboard rows above, so the queue count can never disagree with
 * the Home card count. Inputs are never mutated.
 */
export function installationFeeQueueRows(customers) {
  const out = [];
  const indexById = new Map();
  for (const entry of Array.isArray(customers) ? customers : []) {
    try {
      if (!entry || typeof entry !== 'object' || isGone(entry)) continue;
      const name = cleanName(entry.name);
      const id = cleanText(entry.id);
      if (!name || !id || isPlaceholder(id)) continue;
      const row = {
        id,
        name,
        mohalla: cleanText(entry.mohalla),
        fee: recordedFee(entry.connectionFee)
      };
      const key = canonicalId(id);
      if (indexById.has(key)) out[indexById.get(key)] = row;
      else {
        indexById.set(key, out.length);
        out.push(row);
      }
    } catch { /* a damaged record is skipped, never guessed */ }
  }
  out.sort((a, b) => {
    const nameA = cleanKey(a.name);
    const nameB = cleanKey(b.name);
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    const idA = cleanKey(a.id);
    const idB = cleanKey(b.id);
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });
  return out;
}

/** Only the customers whose installation fee is not written yet. */
export function installationFeeNotWrittenRows(customers) {
  return installationFeeQueueRows(customers).filter((row) => row.fee === null);
}

/**
 * Progress over the whole roster, derived from the records every
 * time (never from session memory), so save/skip/undo/edit and a
 * restored backup all report the same truth.
 */
export function installationFeeQueueProgress(customers) {
  const rows = installationFeeQueueRows(customers);
  const written = rows.filter((row) => row.fee !== null).length;
  const totalFees = roundMoney(rows.reduce((sum, row) => sum + (row.fee ?? 0), 0));
  return {
    total: rows.length,
    written,
    remaining: rows.length - written,
    percent: rows.length > 0 ? Math.round((written / rows.length) * 100) : 0,
    totalFees
  };
}

/**
 * Parse a typed fee. Fullwidth, Urdu and Arabic digits fold to plain
 * digits (the operator may type on any keyboard); commas and a
 * leading Rs/PKR are accepted. Empty, negative, non-numeric and
 * absurd amounts are refused with a code the UI turns into a clear
 * Urdu/English error — a refused fee is never half-saved. Zero is a
 * real written fee (free connection), exactly as elsewhere.
 */
export function parseInstallationFeeInput(raw) {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { ok: false, code: 'invalid' };
    if (raw < 0) return { ok: false, code: 'negative' };
    if (raw > INSTALLATION_FEE_MAX_PKR) return { ok: false, code: 'too-large' };
    return { ok: true, fee: roundMoney(raw) };
  }
  if (typeof raw !== 'string') return { ok: false, code: 'empty' };
  let text = foldDigits(raw.trim())
    .replace(/٬/g, '')
    .replace(/٫/g, '.')
    .replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/[,٬\s ]/g, '');
  if (!text) return { ok: false, code: 'empty' };
  if (/^-\d/.test(text)) return { ok: false, code: 'negative' };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false, code: 'invalid' };
  const fee = roundMoney(Number(text));
  if (!Number.isFinite(fee)) return { ok: false, code: 'invalid' };
  if (fee > INSTALLATION_FEE_MAX_PKR) return { ok: false, code: 'too-large' };
  return { ok: true, fee };
}

/** The clear Urdu/English error for a refused fee. */
export function installationFeeInputError(code, lang) {
  const errors = ifnwText(lang).errors;
  return errors[code] || errors.invalid;
}

/**
 * A writing session: the not-written customers in name order, the
 * position in that order, and a history stack for Undo. Plain data
 * only — the caller keeps it in memory; the fees themselves live on
 * the customer records.
 */
export function createInstallationFeeQueue(customers) {
  const order = installationFeeNotWrittenRows(customers).map((row) => row.id);
  return { order, index: 0, history: [] };
}

function cleanSession(session) {
  const order = Array.isArray(session?.order)
    ? session.order.map((id) => cleanText(id)).filter(Boolean)
    : [];
  const index = Number.isFinite(session?.index)
    ? Math.min(Math.max(0, Math.floor(session.index)), Math.max(0, order.length - 1))
    : 0;
  const history = Array.isArray(session?.history) ? session.history : [];
  return { order, index, history, done: session?.done === true };
}

/** The customer the queue is showing now, or null when all are done. */
export function installationFeeQueueCurrent(session, customers) {
  const rows = installationFeeQueueRows(customers);
  const byId = new Map(rows.map((row) => [canonicalId(row.id), row]));
  const clean = cleanSession(session);
  if (clean.done) return null;
  const currentId = clean.order[clean.index];
  if (currentId && byId.has(canonicalId(currentId))) return byId.get(canonicalId(currentId));
  return rows.find((row) => row.fee === null) ?? null;
}

function nextNotWrittenIndex(order, rowsById, fromIndex) {
  for (let step = 1; step <= order.length; step += 1) {
    const at = (fromIndex + step) % order.length;
    const row = rowsById.get(canonicalId(order[at]));
    if (row && row.fee === null) return at;
  }
  return -1;
}

function withFee(customers, id, fee) {
  const key = canonicalId(id);
  return (Array.isArray(customers) ? customers : []).map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    if (canonicalId(cleanText(entry.id)) !== key) return entry;
    // The id is copied back untouched: writing a fee never renames
    // or renumbers a customer.
    return { ...entry, id: entry.id, connectionFee: fee };
  });
}

/**
 * Save the typed fee for the current customer and move to the next
 * not-written customer automatically. A refused amount changes
 * nothing at all. Saving over an already-written fee is the Edit
 * path — the total simply follows the new figure.
 */
export function installationFeeQueueSave(session, customers, rawInput) {
  const clean = cleanSession(session);
  const current = installationFeeQueueCurrent(clean, customers);
  const progressBefore = installationFeeQueueProgress(customers);
  if (!current) {
    return { ok: false, code: 'done', session: clean, customers, current: null, progress: progressBefore };
  }
  const parsed = parseInstallationFeeInput(rawInput);
  if (!parsed.ok) {
    return { ok: false, code: parsed.code, session: clean, customers, current, progress: progressBefore };
  }
  const nextCustomers = withFee(customers, current.id, parsed.fee);
  const order = clean.order.includes(current.id) ? clean.order : [...clean.order, current.id];
  const at = order.indexOf(current.id);
  const rowsById = new Map(installationFeeQueueRows(nextCustomers).map((row) => [canonicalId(row.id), row]));
  const nextAt = nextNotWrittenIndex(order, rowsById, at);
  const nextSession = {
    order,
    done: nextAt < 0,
    index: nextAt >= 0 ? nextAt : at,
    history: [...clean.history, {
      type: 'save', id: current.id, prevFee: current.fee,
      order: clean.order, index: clean.index
    }]
  };
  return {
    ok: true,
    fee: parsed.fee,
    savedId: current.id,
    session: nextSession,
    customers: nextCustomers,
    current: installationFeeQueueCurrent(nextSession, nextCustomers),
    done: nextAt < 0,
    progress: installationFeeQueueProgress(nextCustomers)
  };
}

/**
 * Skip the current customer: they move to the end of the queue and
 * stay in the remaining list; the next customer comes up at once.
 * Skipping the only remaining customer keeps them current.
 */
export function installationFeeQueueSkip(session, customers) {
  const clean = cleanSession(session);
  const current = installationFeeQueueCurrent(clean, customers);
  if (!current || current.fee !== null) {
    return { ok: false, session: clean, customers, current, progress: installationFeeQueueProgress(customers) };
  }
  const rest = clean.order.filter((id) => canonicalId(id) !== canonicalId(current.id));
  const order = [...rest, current.id];
  const rowsById = new Map(installationFeeQueueRows(customers).map((row) => [canonicalId(row.id), row]));
  const nextAt = nextNotWrittenIndex(order, rowsById, order.length - 1);
  const nextSession = {
    order,
    done: false,
    index: nextAt >= 0 ? nextAt : order.length - 1,
    history: [...clean.history, {
      type: 'skip', id: current.id, prevFee: current.fee,
      order: clean.order, index: clean.index
    }]
  };
  return {
    ok: true,
    session: nextSession,
    customers,
    current: installationFeeQueueCurrent(nextSession, customers),
    done: false,
    progress: installationFeeQueueProgress(customers)
  };
}

/** Back to the previous customer in the queue (fee editable there). */
export function installationFeeQueueBack(session, customers) {
  const clean = cleanSession(session);
  const index = Math.max(0, clean.index - 1);
  const nextSession = { ...clean, index, done: false };
  return {
    ok: index !== clean.index,
    session: nextSession,
    customers,
    current: installationFeeQueueCurrent(nextSession, customers),
    progress: installationFeeQueueProgress(customers)
  };
}

/** A name tap in the list: that customer becomes current. */
export function installationFeeQueueJump(session, customers, id) {
  const clean = cleanSession(session);
  const rows = installationFeeQueueRows(customers);
  const row = rows.find((entry) => canonicalId(entry.id) === canonicalId(cleanText(id)));
  if (!row) {
    return { ok: false, session: clean, customers, current: installationFeeQueueCurrent(clean, customers), progress: installationFeeQueueProgress(customers) };
  }
  const order = clean.order.some((entry) => canonicalId(entry) === canonicalId(row.id))
    ? clean.order
    : [...clean.order, row.id];
  const index = order.findIndex((entry) => canonicalId(entry) === canonicalId(row.id));
  const nextSession = { ...clean, order, index, done: false };
  return {
    ok: true,
    session: nextSession,
    customers,
    current: row,
    progress: installationFeeQueueProgress(customers)
  };
}

/**
 * Undo the last save or skip: the customer's fee, the queue order
 * and position, and therefore the progress counts all return to
 * exactly what they were before that step.
 */
export function installationFeeQueueUndo(session, customers) {
  const clean = cleanSession(session);
  const last = clean.history[clean.history.length - 1];
  if (!last) {
    return { ok: false, session: clean, customers, current: installationFeeQueueCurrent(clean, customers), progress: installationFeeQueueProgress(customers) };
  }
  const nextCustomers = last.type === 'save' ? withFee(customers, last.id, last.prevFee) : customers;
  const nextSession = {
    done: false,
    order: Array.isArray(last.order) ? last.order : clean.order,
    index: Number.isFinite(last.index) ? last.index : 0,
    history: clean.history.slice(0, -1)
  };
  return {
    ok: true,
    undone: last,
    session: nextSession,
    customers: nextCustomers,
    current: installationFeeQueueCurrent(nextSession, nextCustomers),
    progress: installationFeeQueueProgress(nextCustomers)
  };
}

const IFNW_BTN = 'min-height:48px;min-width:48px;padding:10px 14px;box-sizing:border-box;white-space:normal;overflow-wrap:anywhere;';
const IFNW_ROW = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;box-sizing:border-box;';

/**
 * The queue screen: progress, the current customer with the fee
 * box, Save & next / Skip / Back / Undo / profile, the remaining
 * names as big tap targets, and the already-written fees with an
 * Edit tap. Scoped ifnw- classes plus inline 48px tap sizing, so
 * no shared stylesheet has to change. `lang` is 'ur' or 'en'.
 */
export function installationFeeQueueHtml({ customers, session, lang, error } = {}) {
  const text = ifnwText(lang);
  const dir = lang === 'ur' ? ' dir="rtl" lang="ur"' : '';
  const progress = installationFeeQueueProgress(customers);
  const rows = installationFeeQueueRows(customers);
  const remaining = rows.filter((row) => row.fee === null);
  const written = rows.filter((row) => row.fee !== null);
  const current = installationFeeQueueCurrent(session, customers);
  const clean = cleanSession(session);
  const head = `<div class="ifnw-head"${dir} style="${IFNW_ROW}justify-content:space-between;">`
    + `<strong>${escapeHtml(text.title)}</strong>`
    + `<span>${escapeHtml(text.doneCount(progress.written, progress.total))} · ${escapeHtml(text.remaining(progress.remaining))}</span></div>`
    + `<div class="route-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.percent}" aria-label="${escapeHtml(text.title)}">`
    + `<div class="route-progress-fill" style="width:${progress.percent}%;"></div></div>`
    + `<p class="ifnw-total"${dir}>${escapeHtml(text.total)}: <strong>${escapeHtml(formatRupees(progress.totalFees))}</strong> · ${progress.percent}%</p>`;
  if (!current) {
    const writtenList = written.length
      ? `<h4${dir}>${escapeHtml(text.writtenList)}</h4><div class="ifnw-written" style="display:grid;gap:8px;">`
        + written.map((row) => `<div style="${IFNW_ROW}justify-content:space-between;">`
          + `<span>${escapeHtml(row.name)} — <strong>${escapeHtml(formatRupees(row.fee))}</strong></span>`
          + `<button type="button" class="secondary-button ifnw-edit" data-ifnw-jump="${escapeHtml(row.id)}" style="${IFNW_BTN}">${escapeHtml(text.edit)}</button></div>`).join('')
        + '</div>'
      : '';
    const undoBtn = clean.history.length
      ? `<button type="button" class="secondary-button ifnw-undo" data-ifnw-action="undo" style="${IFNW_BTN}">${escapeHtml(text.undo)}</button>`
      : '';
    return `<div class="ifnw-queue">${head}`
      + `<p class="ifnw-done"${dir} role="status"><strong>${escapeHtml(text.allDone)}</strong></p>`
      + (undoBtn ? `<div style="${IFNW_ROW}">${undoBtn}</div>` : '')
      + writtenList + '</div>';
  }
  const errorHtml = error
    ? `<p class="ifnw-error" role="alert"${dir} style="overflow-wrap:anywhere;">${escapeHtml(error)}</p>`
    : '';
  const currentFee = current.fee === null ? '' : String(current.fee);
  const editor = `<div class="ifnw-current" style="display:grid;gap:8px;">`
    + `<button type="button" class="secondary-button ifnw-name" data-ifnw-profile="${escapeHtml(current.id)}" style="${IFNW_BTN}text-align:start;font-size:1.05rem;">`
    + `${escapeHtml(current.name)}${current.mohalla ? ` · ${escapeHtml(current.mohalla)}` : ''}</button>`
    + `<label${dir} style="display:grid;gap:4px;">${escapeHtml(text.feeLabel)}`
    + `<input class="ifnw-fee-input" data-ifnw-input type="text" inputmode="decimal" autocomplete="off" value="${escapeHtml(currentFee)}" placeholder="8000" style="min-height:48px;font-size:16px;width:100%;box-sizing:border-box;padding:10px 12px;"></label>`
    + errorHtml
    + `<div style="${IFNW_ROW}">`
    + `<button type="button" class="primary-button ifnw-save" data-ifnw-action="save" style="${IFNW_BTN}flex:1 1 140px;">${escapeHtml(text.saveNext)}</button>`
    + `<button type="button" class="secondary-button ifnw-skip" data-ifnw-action="skip" style="${IFNW_BTN}flex:1 1 96px;">${escapeHtml(text.skip)}</button>`
    + `<button type="button" class="secondary-button ifnw-back" data-ifnw-action="back" style="${IFNW_BTN}flex:1 1 96px;"${clean.index <= 0 ? ' disabled' : ''}>${escapeHtml(text.back)}</button>`
    + `<button type="button" class="secondary-button ifnw-undo" data-ifnw-action="undo" style="${IFNW_BTN}flex:1 1 96px;"${clean.history.length ? '' : ' disabled'}>${escapeHtml(text.undo)}</button>`
    + `<button type="button" class="secondary-button ifnw-profile" data-ifnw-profile="${escapeHtml(current.id)}" style="${IFNW_BTN}flex:1 1 120px;">${escapeHtml(text.profile)}</button>`
    + '</div></div>';
  const remainingList = remaining.length
    ? `<h4${dir}>${escapeHtml(text.remainingList)} (${remaining.length})</h4>`
      + `<div class="ifnw-remaining" style="display:grid;gap:8px;">`
      + remaining.map((row) => `<button type="button" class="secondary-button ifnw-row" data-ifnw-jump="${escapeHtml(row.id)}" style="${IFNW_BTN}width:100%;text-align:start;">`
        + `${escapeHtml(row.name)}${row.mohalla ? ` · ${escapeHtml(row.mohalla)}` : ''}</button>`).join('')
      + '</div>'
    : '';
  const writtenList = written.length
    ? `<h4${dir}>${escapeHtml(text.writtenList)} (${written.length})</h4><div class="ifnw-written" style="display:grid;gap:8px;">`
      + written.map((row) => `<div style="${IFNW_ROW}justify-content:space-between;">`
        + `<span>${escapeHtml(row.name)} — <strong>${escapeHtml(formatRupees(row.fee))}</strong></span>`
        + `<button type="button" class="secondary-button ifnw-edit" data-ifnw-jump="${escapeHtml(row.id)}" style="${IFNW_BTN}">${escapeHtml(text.edit)}</button></div>`).join('')
      + '</div>'
    : '';
  return `<div class="ifnw-queue">${head}${editor}${remainingList}${writtenList}</div>`;
}

/** The always-visible opener label for the Home card. */
export function installationFeeQueueToggleText(customers, lang, open) {
  const text = ifnwText(lang);
  if (open) return text.close;
  return text.writeFees(installationFeeQueueProgress(customers).remaining);
}
