// Plan 4 (Plan 1-100) — Cash denomination handover count.
//
// COUNTING ONLY. This module never changes a payment total, a
// handover expected figure, a handover counted figure, a variance,
// or a handover status. It answers one question — "what notes and
// coins were actually counted, and what do they add up to?" — so a
// day-end shortfall can be traced to a count instead of discovered
// late as a single unexplained total.
//
// How it relates to the existing handover (dashboard-daily-closing.js):
//   * recordCashHandover already computes expectedCash from the day's
//     cash receipts, countedCash from a single typed total, and
//     variance = counted - expected with status balanced / shortage /
//     surplus. None of that changes here.
//   * A denomination count is an AUDIT NOTE attached to that record:
//     it breaks the counted cash into notes and coins, sums to a
//     stated total, and is compared against the expected cash with
//     the difference shown. It never rewrites countedCash — if the
//     count total and the typed countedCash disagree, that mismatch
//     is reported (denominationCountMatchesCounted), not silently
//     "fixed" by overwriting either figure.
//   * The count is compared against the day's cash receipts figure
//     (expectedCash), not against the route sheet's "collected"
//     figure: the Plan S note in field-day-flow.js explains that the
//     two measure different things, and only the receipts figure is
//     the handover's expectation.
//
// The module is import-free by design (like route-sequencing.js,
// visit-outcomes.js and day-target.js), so the daily-closing module
// can use it without pulling in the app graph. It never mutates its
// inputs, never reads the clock, and never touches storage.
//
// Denominations are current Pakistani rupee notes and coins. The
// Rs. 10 note and the Rs. 10 coin are different physical pieces, so
// they are different rows (note-10 vs coin-10) and are never merged.

export const PKR_DENOMINATIONS = Object.freeze([
  { id: 'note-5000', value: 5000, kind: 'note', label: 'Rs. 5,000 note' },
  { id: 'note-1000', value: 1000, kind: 'note', label: 'Rs. 1,000 note' },
  { id: 'note-500', value: 500, kind: 'note', label: 'Rs. 500 note' },
  { id: 'note-100', value: 100, kind: 'note', label: 'Rs. 100 note' },
  { id: 'note-50', value: 50, kind: 'note', label: 'Rs. 50 note' },
  { id: 'note-20', value: 20, kind: 'note', label: 'Rs. 20 note' },
  { id: 'note-10', value: 10, kind: 'note', label: 'Rs. 10 note' },
  { id: 'coin-10', value: 10, kind: 'coin', label: 'Rs. 10 coin' },
  { id: 'coin-5', value: 5, kind: 'coin', label: 'Rs. 5 coin' },
  { id: 'coin-2', value: 2, kind: 'coin', label: 'Rs. 2 coin' },
  { id: 'coin-1', value: 1, kind: 'coin', label: 'Rs. 1 coin' },
]);

for (const denomination of PKR_DENOMINATIONS) Object.freeze(denomination);

export const DENOMINATION_COUNT_STATUSES = Object.freeze({
  BALANCED: 'balanced',
  SHORTAGE: 'shortage',
  SURPLUS: 'surplus',
});

export const DENOMINATION_COUNT_STATUS_LABELS = Object.freeze({
  balanced: 'Balanced',
  shortage: 'Shortage',
  surplus: 'Surplus',
});

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits read as ASCII.

// Canonical fold for typed identifiers/figures: fullwidth ASCII
// (ｎｏｔｅ-１０００) reads as ASCII, and tatweel, soft-hyphen,
// zero-width and bidi-control marks never change what a value is.
function foldCanonical(value) {
  return String(value)
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
    .replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}

// A throwing getter is damaged input, never a crash.
function safeGet(object, key) {
  try { return object == null ? undefined : object[key]; } catch { return undefined; }
}

function asciiDigits(value) {
  return foldCanonical(value)
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

// Plain non-negative decimal rupees, or null. Boolean, null,
// array, hex, binary, exponent, negative, and overflow figures
// are never a different amount.
function decimalRupees(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    value = String(value);
  }
  if (typeof value !== 'string') return null;
  const body = asciiDigits(value).trim().replace(/\s/g, '');
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d*)?$|^\.\d+$/.test(body)) return null;
  const plain = body.replace(/,/g, '');
  const dot = plain.indexOf('.');
  const whole = dot === -1 ? plain : plain.slice(0, dot) || '0';
  const fraction = dot === -1 ? '' : plain.slice(dot + 1);
  if (whole.length > 14) return null;
  let cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (fraction.length > 2 && fraction[2] >= '5') cents += 1;
  // Absurd figure (> PKR 100,000,000) is damaged input, not a verdict.
  return Number.isSafeInteger(cents) && cents <= 10000000000 ? cents / 100 : null;
}

function num(value) {
  const n = decimalRupees(value);
  return n === null ? 0 : n;
}

function str(value) {
  return value == null ? '' : String(value);
}

function escapeHtml(value) {
  return str(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmount(value) {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : num(value);
  return `Rs. ${Math.round(n).toLocaleString('en-US')}`;
}

export function denominationById(id) {
  if (typeof id !== 'string') return null;
  const wanted = foldCanonical(id).trim().toLowerCase().replace(/_/g, '-').replace(/\s+/g, '');
  return PKR_DENOMINATIONS.find((d) => d.id === wanted) || null;
}

// Normalises one raw count entry. A count is valid only as a
// non-negative whole number of physical pieces: a negative count,
// a fractional count (2.5 notes do not exist), or a non-numeric
// value is not coerced — it is counted as 0 and its denomination
// id is reported in `invalid`, so a mistyped count is visible
// instead of silently becoming a different count.
function normalizeCount(raw) {
  // Only a whole number of pieces, as a number or a plain digit
  // string (Urdu digits included). Boolean true is not one note,
  // null/blank is not zero pieces, and hex/exponent/array counts
  // are reported invalid instead of becoming a different count.
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw !== 'string') return null;
  const body = asciiDigits(raw).trim();
  if (!/^\d+$/.test(body) || body.length > 15) return null;
  const n = Number(body);
  return Number.isSafeInteger(n) ? n : null;
}

// Accepts the shapes a caller may reasonably pass:
//   * an object mapping denomination id -> count, e.g.
//     { 'note-1000': 3, 'coin-5': 4 }
//   * an array of rows, e.g. [{ id: 'note-1000', count: 3 }]
//   * a previously built count sheet ({ rows: [...] }), so a stored
//     audit note can be re-read without re-typing it.
// Unknown denomination ids are ignored and reported in `invalid`;
// they never contribute to the total.
export function normalizeDenominationCounts(input) {
  const counts = {};
  const invalid = [];
  for (const d of PKR_DENOMINATIONS) counts[d.id] = 0;
  if (input == null || typeof input !== 'object') return { counts, invalid };

  const entries = [];
  const rowsInput = Array.isArray(input) ? input : safeGet(input, 'rows');
  if (Array.isArray(rowsInput)) {
    for (let i = 0; i < rowsInput.length; i += 1) {
      const row = safeGet(rowsInput, i);
      if (row && typeof row === 'object') {
        const rowId = safeGet(row, 'id');
        entries.push([rowId != null ? rowId : safeGet(row, 'denomination'), safeGet(row, 'count')]);
      }
    }
  } else {
    let keys = [];
    try { keys = Object.keys(input); } catch { keys = []; }
    for (const id of keys) entries.push([id, safeGet(input, id)]);
  }

  const seenInvalid = new Set();
  const reportInvalid = (label) => {
    if (!seenInvalid.has(label)) { seenInvalid.add(label); invalid.push(label); }
  };
  for (const [id, raw] of entries) {
    const denomination = denominationById(id);
    if (!denomination) {
      if (id != null && foldCanonical(id).trim() !== '') reportInvalid(foldCanonical(id).trim());
      continue;
    }
    const count = normalizeCount(raw);
    if (count === null) {
      reportInvalid(denomination.id);
      continue;
    }
    // Duplicate rows for one denomination are two handfuls of the
    // same notes: they add up, never overwrite the first handful.
    const next = counts[denomination.id] + count;
    // Absurd handful: one denomination alone past PKR 100,000,000
    // is a mistyped count, reported invalid, never a stated total.
    if (!Number.isSafeInteger(next) || !Number.isSafeInteger(next * denomination.value)
      || next * denomination.value > 100000000) {
      reportInvalid(denomination.id);
      continue;
    }
    counts[denomination.id] = next;
  }
  return { counts, invalid };
}

// Builds the count sheet: one row per denomination actually
// counted (count > 0), in largest-to-smallest order, plus the
// stated total. Rows for denominations with a zero count are
// omitted — a sheet lists what was counted, not what was not.
export function buildDenominationCount(input) {
  const { counts, invalid } = normalizeDenominationCounts(input);
  const rows = [];
  let total = 0;
  let pieces = 0;
  for (const d of PKR_DENOMINATIONS) {
    const count = counts[d.id];
    if (count > 0) {
      rows.push({
        id: d.id,
        value: d.value,
        kind: d.kind,
        label: d.label,
        count,
        amount: d.value * count,
      });
      total += d.value * count;
      pieces += count;
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(pieces)) {
        total = Number.MAX_SAFE_INTEGER;
      }
    }
  }
  return {
    rows,
    total,
    pieces,
    denominationsUsed: rows.length,
    isEmpty: rows.length === 0,
    invalid,
  };
}

// Compares a count sheet against the day's cash receipts figure
// (expectedCash, from calculateCollectorCashExpected). The status
// vocabulary matches recordCashHandover exactly — balanced when the
// difference is zero, shortage when counted is less, surplus when
// counted is more — so the two can never disagree on wording.
// The difference is shown signed, never hidden behind "balanced".
export function compareDenominationCount(input, expectedCash) {
  const sheet = buildDenominationCount(input);
  const expected = decimalRupees(expectedCash);
  if (expected === null) {
    // An unusable expected figure (boolean, null, negative, hex,
    // overflow) gives no verdict instead of a guessed shortage
    // against zero.
    return {
      ...sheet,
      expectedCash: null,
      countedTotal: sheet.total,
      difference: null,
      status: null,
      statusLabel: 'Not compared',
    };
  }
  const difference = Math.round((sheet.total - expected) * 100) / 100;
  const status = difference === 0
    ? DENOMINATION_COUNT_STATUSES.BALANCED
    : difference < 0
      ? DENOMINATION_COUNT_STATUSES.SHORTAGE
      : DENOMINATION_COUNT_STATUSES.SURPLUS;
  return {
    ...sheet,
    expectedCash: expected,
    countedTotal: sheet.total,
    difference,
    status,
    statusLabel: DENOMINATION_COUNT_STATUS_LABELS[status],
  };
}

// Does the count sheet's total agree with the handover's typed
// countedCash? A disagreement is reported, never resolved by
// overwriting either figure — see the module header.
export function denominationCountMatchesCounted(input, countedCash) {
  const counted = decimalRupees(countedCash);
  if (counted === null) return false;
  const sheet = buildDenominationCount(input);
  return sheet.total === counted;
}

// Attaches a count sheet to a handover record as an audit note and
// returns a NEW record object: every other field (countedCash,
// expectedCash, variance, status, corrections, notes) is carried
// over untouched. Passing null/undefined attaches nothing and
// returns the record unchanged.
export function attachDenominationCountToHandover(handover, input) {
  if (!handover || typeof handover !== 'object' || Array.isArray(handover) || input == null) return handover;
  try { return { ...handover, denominationCount: buildDenominationCount(input) }; } catch { return handover; }
}

// Plain-text summary, for the handover slip and for tests that
// should not depend on HTML markup. Amounts are formatted here,
// never recomputed, so the summary cannot drift from the sheet.
export function denominationCountSummaryText(input, expectedCash) {
  const compared = expectedCash === undefined || expectedCash === null
    ? null
    : compareDenominationCount(input, expectedCash);
  const comparison = compared && compared.difference !== null ? compared : null;
  const sheet = comparison || buildDenominationCount(input);
  const lines = sheet.rows.map(
    (row) => `${row.label} x ${row.count} = ${formatAmount(row.amount)}`,
  );
  lines.push(`Counted total: ${formatAmount(sheet.total)} (${sheet.pieces} piece${sheet.pieces === 1 ? '' : 's'})`);
  if (comparison) {
    const sign = comparison.difference > 0 ? '+' : '';
    lines.push(
      `Expected cash: ${formatAmount(comparison.expectedCash)} · ` +
      `difference: ${sign}${formatAmount(comparison.difference)} [${comparison.statusLabel.toUpperCase()}]`,
    );
  }
  if (sheet.invalid.length > 0) {
    lines.push(`Ignored entries: ${sheet.invalid.join(', ')}`);
  }
  return lines.join('\n');
}

// The count sheet, rendered from one sheet/comparison object.
// Amounts are formatted here, never recomputed, so the view cannot
// drift from the sheet the tests pin.
export function denominationCountHtml(input, expectedCash) {
  const compared = expectedCash === undefined || expectedCash === null
    ? null
    : compareDenominationCount(input, expectedCash);
  const comparison = compared && compared.difference !== null ? compared : null;
  const sheet = comparison || buildDenominationCount(input);
  const rowsHtml = sheet.rows.length > 0
    ? sheet.rows.map((row) =>
      `<div><span>${escapeHtml(row.label)}</span> <span>x ${row.count} = ${escapeHtml(formatAmount(row.amount))}</span></div>`,
    ).join('')
    : '<div>No denominations counted.</div>';
  const comparisonHtml = comparison
    ? `<div><strong>Expected cash:</strong> ${escapeHtml(formatAmount(comparison.expectedCash))}</div>` +
      `<div><strong>Difference:</strong> ${escapeHtml(formatAmount(comparison.difference))} (${escapeHtml(comparison.statusLabel)})</div>`
    : '';
  const invalidHtml = sheet.invalid.length > 0
    ? `<div class="denomination-count-note">Ignored entries: ${escapeHtml(sheet.invalid.join(', '))}</div>`
    : '';
  return `<div class="denomination-count-sheet" role="region" aria-label="Cash denomination count">` +
    rowsHtml +
    `<div><strong>Counted total:</strong> ${escapeHtml(formatAmount(sheet.total))}</div>` +
    comparisonHtml +
    invalidHtml +
    `</div>`;
}
