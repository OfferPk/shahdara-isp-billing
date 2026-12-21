// Plan 406 — History running balance after each transaction.
// A history list shows amounts but never the balance after each one,
// so a customer cannot see the moment their dues became zero — or
// the moment they went behind. This module composes the missing
// piece: one running-balance column on the customer history, built
// from the same history entries in order. It is a view only: it
// reads the entries the full history list already composed (each one
// already carries the balance after it) and it recomputes nothing
// stored. It never changes any bill, payment, customer record, or
// the monthly roll-forward proof view; it never writes to any store,
// and it never reorders or drops an entry. Each row carries the
// balance before it and the balance after it, so every step's
// arithmetic is checkable from the line above it: the balance after
// a row is the balance before it plus that row's signed movement,
// and the final balance is the customer's current dues.
export const HISTORY_RUNNING_BALANCE_EMPTY_TEXT = 'No transactions yet';

export const HISTORY_RUNNING_BALANCE_TYPE_LABELS = Object.freeze({
  charge: 'Charge',
  payment: 'Payment',
  advance: 'Advance',
  credit: 'Credit',
  refund: 'Refund',
  adjustment: 'Adjustment',
  info: 'Info',
});

const PLACEHOLDERS = new Set(['-', '--', 'n/a', 'na', 'null', 'undefined', 'unknown', 'tbd', 'none', '.', 'nil', '?', 'not recorded', 'not available', 'not set', 'نامعلوم', 'معلوم نہیں']);
function isPlaceholderText(value) {
  const raw = foldDigits(String(value ?? '')).toLowerCase().trim();
  if (PLACEHOLDERS.has(raw)) return true;
  const cleaned = raw.replace(/\u0640/g, '').replace(/\s+/g, ' ')
    .replace(/^[([\]{}'"\u201c\u201d\u2018\u2019]+/, '').replace(/[)\]{}'"\u201c\u201d\u2018\u2019.!?\u061f\u06d4]+$/, '')
    .replace(/\s*\/\s*/g, '/').replace(/[-_]+/g, ' ').trim();
  return PLACEHOLDERS.has(cleaned) || PLACEHOLDERS.has(cleaned.replace(/ /g, '-'));
}

function foldDigits(value) {
  return String(value).replace(/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}

function cleanRunningBalanceKey(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value))) return '';
  return foldDigits(String(value))
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .trim().toLowerCase().replace(/[._-]+/g, ' ').replace(/[!?]+$/g, '').replace(/\s+/g, ' ').trim();
}

const TYPE_SYNONYMS = {
  charge: 'charge', charges: 'charge', bill: 'charge', billed: 'charge',
  refund: 'refund', refunds: 'refund', reversal: 'refund', reversed: 'refund',
  payment: 'payment', payments: 'payment', paid: 'payment', 'payment received': 'payment',
  advance: 'advance', 'advance payment': 'advance', prepayment: 'advance',
  credit: 'credit', credits: 'credit',
  adjustment: 'adjustment', adjustments: 'adjustment', 'approved adjustment': 'adjustment',
  info: 'info', information: 'info', informational: 'info',
};

function canonicalType(value) {
  return TYPE_SYNONYMS[cleanRunningBalanceKey(value)] || '';
}

function safeField(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}

function cleanRunningBalanceText(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 200);
  return isPlaceholderText(cleaned) ? '' : cleaned;
}

function cleanRunningBalanceDate(value) {
  const folded = foldDigits(cleanRunningBalanceText(value));
  // Dot/slash dates and a space/lower-t datetime canonicalise;
  // other free text keeps its existing escaped rendering.
  const dateLike = /^(\d{4})[-/.](\d{2})[-/.](\d{2})(.*)$/.exec(folded);
  if (dateLike && (folded[4] !== '-' || folded[7] !== '-' || /^[Tt ]/.test(dateLike[4]))) {
    const rest = dateLike[4];
    if (rest !== '') {
      const time = /^[Tt ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z?$/.exec(rest);
      if (!time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] ?? 0) > 59) return '';
    }
    const candidate = `${dateLike[1]}-${dateLike[2]}-${dateLike[3]}`;
    const y = Number(dateLike[1]); const m = Number(dateLike[2]); const d = Number(dateLike[3]);
    const leapY = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const lim = [31, leapY ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    return y >= 1 && lim && d >= 1 && d <= lim ? candidate : '';
  }
  const raw = folded;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return cleanRunningBalanceText(value) && !/^\d{4}-\d{2}-\d{2}$/.test(raw) && !/[\u06f0-\u06f9\u0660-\u0669\uff10-\uff19]/.test(String(value ?? '')) ? cleanRunningBalanceText(value) : (match ? raw : '');
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return year >= 1 && limit && day >= 1 && day <= limit ? raw : '';
}

function isVoidedFlag(value) {
  return value === true || value === 1
    || (typeof value === 'string' && ['true', 'yes', '1', 'on', 'voided', 'void', 'haan', 'ہاں', 'جی ہاں'].includes(cleanRunningBalanceKey(value)));
}

function isGoneEntry(entry) {
  if (isVoidedFlag(safeField(entry, 'voided')) || isVoidedFlag(safeField(entry, 'deleted'))
    || isVoidedFlag(safeField(entry, 'archived')) || isVoidedFlag(safeField(entry, 'cancelled'))
    || isVoidedFlag(safeField(entry, 'trashed'))
    || isVoidedFlag(safeField(entry, 'canceled'))) return true;
  for (const key of ['status', 'state']) {
    if (cleanRunningBalanceText(safeField(entry, key)) === 'حذف') return true;
    const status = cleanRunningBalanceKey(safeField(entry, key));
    if (['voided', 'void', 'deleted', 'archived', 'cancelled', 'canceled', 'trashed'].includes(status)) return true;
  }
  return false;
}

function finiteRunningBalanceCents(value) {
  // A missing, boolean or blank figure is not a number, never zero:
  // Number(null) is 0 and Number(true) is 1, and both would invent a
  // movement or a dues figure out of nothing.
  if (typeof value === 'string') {
    const raw = foldDigits(value.trim()).replace(/\u2212/g, '-').replace(/[,\u066c\s]/g, '');
    if (!/^[+-]?\d+$/.test(raw)) return null;
    value = Number(raw);
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isSafeInteger(Math.round(value))) return null;
  if (Math.abs(value - Math.round(value)) > 1e-6) return null;
  return Math.round(value);
}

// A placeholder in the first field must not hide a real fallback
// field behind it (type 'unknown' with kind 'payment').
function pickType(entry) {
  for (const key of ['type', 'kind', 'entryType']) {
    const t = canonicalType(safeField(entry, key));
    if (t) return t;
  }
  return '';
}
function pickCents(entry, keys) {
  for (const key of keys) {
    const v = finiteRunningBalanceCents(safeField(entry, key));
    if (v !== null) return v;
  }
  return null;
}
function pickDate(entry) {
  for (const key of ['date', 'entryDate']) {
    const d = cleanRunningBalanceDate(safeField(entry, key));
    if (d) return d;
  }
  return '';
}
function pickRef(entry) {
  for (const key of ['ref', 'reference']) {
    const r = cleanRunningBalanceText(safeField(entry, key));
    if (r) return r;
  }
  return '';
}

// The signed movement of one entry, in cents. Charges and refunds
// add to what is owed; payments, advances and adjustments reduce it.
// A credit entry that came from an overpayment is already counted
// inside its source payment, so it moves nothing; a credit entry
// from an approved adjustment reduces what is owed. An informational
// line (Sharafat 12 — ticket/add-on charges already inside the
// payment cash) moves nothing by design: its amount is shown, never
// charged twice. A voided entry is listed but moves nothing. A
// missing or non-finite amount is not a number, never zero-filled
// into a movement: it moves nothing.
export function historyRunningBalanceExpectedDelta(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  if (isGoneEntry(entry)) return 0;
  const amountCents = pickCents(entry, ['amountCents', 'cents']);
  if (amountCents === null || amountCents < 0) return 0;
  const type = pickType(entry);
  if (type === 'info') return 0;
  if (type === 'charge' || type === 'refund') return amountCents;
  if (type === 'payment' || type === 'advance' || type === 'adjustment') return -amountCents;
  if (type === 'credit') {
    return canonicalType(safeField(entry, 'source')) === 'adjustment' || canonicalType(safeField(entry, 'sourceType')) === 'adjustment' ? -amountCents : 0;
  }
  return 0;
}

// One column row per entry, in the same order as the entries given.
// The balance before a row is the balance after it minus that row's
// own signed movement, so the row is checkable on its own: previous
// plus movement equals the balance after. A row whose recorded
// balance is missing reads as no recorded movement from the row
// before it, never as an invented figure.
export function historyRunningBalanceRows(entries) {
  if (!Array.isArray(entries)) return [];
  let previousBalanceCents = 0;
  return entries.map((entry, index) => {
    const safe = entry && typeof entry === 'object' ? entry : {};
    const deltaCents = historyRunningBalanceExpectedDelta(safe);
    const recorded = pickCents(safe, ['runningBalanceCents', 'balanceAfterCents', 'balanceCents']);
    const balanceAfterCents = recorded === null ? previousBalanceCents : recorded;
    const rawAmount = pickCents(safe, ['amountCents', 'cents']);
    const row = {
      index,
      date: pickDate(safe),
      label: HISTORY_RUNNING_BALANCE_TYPE_LABELS[pickType(safe)] || 'Payment',
      type: pickType(safe) || cleanRunningBalanceKey(safeField(safe, 'type')) || 'payment',
      amountCents: rawAmount === null || rawAmount < 0 ? 0 : rawAmount,
      deltaCents,
      previousBalanceCents: balanceAfterCents - deltaCents,
      balanceAfterCents,
      voided: isGoneEntry(safe),
      ref: pickRef(safe),
    };
    previousBalanceCents = balanceAfterCents;
    return row;
  });
}

// Verifies the running-balance chain as recorded: the first row's
// balance must equal its own movement from an opening of zero, and
// every later row's balance must equal the row above it plus that
// row's own movement. Returns the first row that fails, or ok.
export function historyRunningBalanceChainCheck(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: true, badIndex: -1, expectedCents: 0, actualCents: 0, message: 'No transactions yet' };
  }
  let previousBalanceCents = 0;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const expectedCents = previousBalanceCents + historyRunningBalanceExpectedDelta(entry);
    const recorded = entry && typeof entry === 'object' ? pickCents(entry, ['runningBalanceCents', 'balanceAfterCents', 'balanceCents']) : null;
    const actualCents = recorded === null ? previousBalanceCents : recorded;
    if (actualCents !== expectedCents) {
      return {
        ok: false,
        badIndex: index,
        expectedCents,
        actualCents,
        message: `Balance after entry ${index + 1} should be ${formatRunningBalanceAmount(expectedCents)} but is ${formatRunningBalanceAmount(actualCents)}`,
      };
    }
    previousBalanceCents = actualCents;
  }
  return {
    ok: true,
    badIndex: -1,
    expectedCents: previousBalanceCents,
    actualCents: previousBalanceCents,
    message: `All ${entries.length} balance steps check out`,
  };
}

// Amounts print with no decimals for whole rupees (PKR 1,500) and one
// decimal for a paisa remainder (PKR 1,500.5), the same shape the
// entry-screen formatters use. A figure the list cannot read prints
// as a bare dash — finiteRunningBalanceCents already returns null
// for a missing, boolean, blank or non-finite figure (not a number,
// never zero, exactly as receipt-money.js renders it), so the null
// branch must not fall back to PKR 0.
export function formatRunningBalanceAmount(cents) {
  const amount = finiteRunningBalanceCents(cents);
  if (amount === null) return '—';
  const sign = amount < 0 ? '-' : '';
  const text = (Math.abs(amount) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${sign}PKR ${text}`;
}

export function historyRunningBalanceNote(balanceCents) {
  const balance = finiteRunningBalanceCents(balanceCents);
  if (balance === null || balance === 0) return 'Settled';
  if (balance > 0) return `Still owed ${formatRunningBalanceAmount(balance)}`;
  return `Credit ${formatRunningBalanceAmount(-balance)}`;
}

// The final running balance: the balance after the last entry, or
// zero when there are no entries. The caller supplies the
// customer's current dues figure; the column never computes dues
// itself, it only shows whether the two agree.
export function historyRunningBalanceFinal(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    const balance = entry && typeof entry === 'object' ? pickCents(entry, ['runningBalanceCents', 'balanceAfterCents', 'balanceCents']) : null;
    if (balance !== null) return balance;
  }
  return 0;
}

export function historyRunningBalanceMatchesDues(entries, currentDuesCents) {
  const finalCents = historyRunningBalanceFinal(entries);
  const rawDues = finiteRunningBalanceCents(currentDuesCents);
  const dues = rawDues === null || rawDues < 0 ? null : rawDues;
  if (dues === null) {
    return {
      finalCents,
      duesCents: null,
      matches: false,
      text: `Final balance ${formatRunningBalanceAmount(finalCents)} · current dues not recorded`,
    };
  }
  // Sharafat 12: the engine clamps each bill's due at zero, so an
  // overpaid customer reads as no dues even though the history final
  // is a real credit — compare the final CLAMPED at zero, the same
  // clamp as the engine, or every overpaid customer would read as a
  // mismatch. The reported final stays the raw figure; only the
  // comparison clamps.
  const clampedFinalCents = Math.max(0, finalCents);
  const matches = clampedFinalCents === dues;
  return {
    finalCents,
    duesCents: dues,
    matches,
    text: matches
      ? (finalCents < 0
        ? `Final balance ${formatRunningBalanceAmount(finalCents)} matches current dues — overpaid, credit ${formatRunningBalanceAmount(-finalCents)}`
        : `Final balance ${formatRunningBalanceAmount(finalCents)} matches current dues`)
      : `Final balance ${formatRunningBalanceAmount(finalCents)} does not match current dues ${formatRunningBalanceAmount(dues)}`,
  };
}

export function historyRunningBalanceLineText(row) {
  if (!row || typeof row !== 'object') return '';
  const date = cleanRunningBalanceDate(safeField(row, 'date')) || 'date not recorded';
  const rawAmount = finiteRunningBalanceCents(safeField(row, 'amountCents'));
  const amount = formatRunningBalanceAmount(rawAmount === null || rawAmount < 0 ? 0 : rawAmount);
  const after = formatRunningBalanceAmount(safeField(row, 'balanceAfterCents'));
  const before = formatRunningBalanceAmount(safeField(row, 'previousBalanceCents'));
  const voided = isGoneEntry(row) ? ' · VOID' : '';
  return `${date} · ${cleanRunningBalanceText(safeField(row, 'label')) || 'Payment'}${voided} · ${amount} · Balance after ${after} (was ${before})`;
}

export function historyRunningBalanceSummaryText(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return HISTORY_RUNNING_BALANCE_EMPTY_TEXT;
  const count = entries.length === 1 ? '1 step' : `${entries.length} steps`;
  return `${count} · Final balance ${formatRunningBalanceAmount(historyRunningBalanceFinal(entries))} · ${historyRunningBalanceNote(historyRunningBalanceFinal(entries))}`;
}

function escapeRunningBalanceHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The running-balance column: one table over the shown entries, in
// the same order as the history list, with a column header and one
// row per entry — date, transaction, amount, balance after — plus a
// final-balance footer taken from the full history, so a filtered
// view still ends on the customer's true final balance. The table
// reuses the statement table classes the app already ships, so it
// adds no new styles. An empty shown list renders nothing.
export function historyRunningBalanceColumnHtml(shownEntries, allEntries) {
  if (!Array.isArray(shownEntries) || shownEntries.length === 0) return '';
  let full = shownEntries;
  try { if (Array.isArray(allEntries)) full = allEntries; } catch { full = shownEntries; }
  const rows = historyRunningBalanceRows(shownEntries);
  const body = rows.map((row) => {
    const date = row.date ? row.date : 'date not recorded';
    const amount = formatRunningBalanceAmount(row.amountCents);
    const after = formatRunningBalanceAmount(row.balanceAfterCents);
    const balanceClass = row.balanceAfterCents > 0 ? 'is-due' : 'is-settled';
    const voided = row.voided ? ' · VOID' : '';
    return `<tr><td>${escapeRunningBalanceHtml(date)}</td><td>${escapeRunningBalanceHtml(row.label)}${escapeRunningBalanceHtml(voided)}</td><td class="col-num">${escapeRunningBalanceHtml(amount)}</td><td class="col-num balance-num ${balanceClass}">${escapeRunningBalanceHtml(after)}</td></tr>`;
  }).join('');
  const finalCents = historyRunningBalanceFinal(full);
  const sameHistory = shownEntries.length === full.length && shownEntries.every((entry, i) => entry === full[i]);
  const finalLabel = sameHistory ? 'Final balance' : 'Final balance (full history)';
  return `<table class="statement-table"><thead><tr><th>Date</th><th>Transaction</th><th class="col-num">Amount</th><th class="col-num">Balance after</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="3"><strong>${escapeRunningBalanceHtml(finalLabel)}</strong></td><td class="col-num balance-num ${finalCents > 0 ? 'is-due' : 'is-settled'}"><strong>${escapeRunningBalanceHtml(formatRunningBalanceAmount(finalCents))}</strong></td></tr></tfoot></table>`;
}
