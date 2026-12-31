// Plan 56 (Plan 1-100) — At-risk customer signals list (read-only).
//
// READ-ONLY. This module composes one at-risk list from records the
// caller already has — payment lateness over recent months, repeat
// faults (Plan 24), unhappy satisfaction notes (Plan 49), and a long
// gap since the last recorded payment or ticket activity — so a
// customer quietly drifting away is seen before they leave, instead
// of only after they have gone.
//
// It predicts; it does not act. It takes no automatic action, sends
// no message, and changes no billing, ticket, Waada, or lifecycle
// record. A customer appears on the list exactly when at least one
// operator-set threshold is met, with the signals that triggered it
// shown. Clearing a signal (for example a payment made on time)
// removes that signal from the list, because the list is recomputed
// fresh from the current records on every call — nothing here is
// stored as a flag.
//
// This is deliberately NOT Plan 8 (alerts inbox): Plan 8 alerts on
// thresholds already crossed on existing records (Waada overdue 7+
// days, suspense unclaimed 30+ days, a large single outstanding
// balance). Plan 56 predicts future risk from drift and gaps. The
// two share the idea of one visible thresholds place in the
// Analytics panel and the same normalisation pattern (an invalid
// threshold falls back to its default, never to a zero threshold
// that would flag everyone) — not one engine and not one store,
// because their thresholds measure different things.
//
// The module is import-free by design (like alerts-inbox.js and
// repeat-fault-flag.js), so it can be used without pulling in the
// app graph. The caller supplies the records and the thresholds;
// the module never reads a record, never reads the clock, and never
// mutates its inputs.
//
// Input shapes:
//   customers:        { id, name, mohalla? } (mohalla is display only)
//   paymentLateness:  { customerId, latenessDays: [number, ...] }
//                     — lateness per settled bill month, oldest
//                     first; a negative value is an early payment
//                     and counts toward the average, so paying on
//                     time can clear the signal. A month with no
//                     payment is not lateness and is never passed in
//                     (an unpaid bill is Plan 12's territory).
//   repeatFaults:     { customerId, count? } | customerId string
//                     — the Plan 24 flags for this customer, or just
//                     the flagged customer ids.
//   satisfactionNotes:{ customerId, rating } — Plan 49 notes joined
//                     to their ticket's customer; only 'unhappy'
//                     signals.
//   lastActivity:     { customerId, lastDate } — the latest recorded
//                     payment or ticket date for the customer, as
//                     YYYY-MM-DD. No dedicated contact log exists,
//                     so the gap measures last recorded payment or
//                     ticket activity, and the panel copy says so.
//   today:            YYYY-MM-DD, the "as of" date for gap math.
// Thresholds: { lateDays, recentMonths, minLateMonths, gapDays }.

export const AT_RISK_SIGNAL_TYPES = Object.freeze({
  PAYMENT_LATE_DRIFT: 'payment_late_drift',
  REPEAT_FAULTS: 'repeat_faults',
  UNHAPPY: 'unhappy',
  CONTACT_GAP: 'contact_gap',
});

export const AT_RISK_SIGNAL_LABELS = Object.freeze({
  [AT_RISK_SIGNAL_TYPES.PAYMENT_LATE_DRIFT]: 'Payment lateness drifting',
  [AT_RISK_SIGNAL_TYPES.REPEAT_FAULTS]: 'Repeat faults',
  [AT_RISK_SIGNAL_TYPES.UNHAPPY]: 'Unhappy after a fix',
  [AT_RISK_SIGNAL_TYPES.CONTACT_GAP]: 'Long gap since last activity',
});

export const DEFAULT_AT_RISK_THRESHOLDS = Object.freeze({
  // Average lateness (days) over the recent window that counts as drift.
  lateDays: 7,
  // How many recent settled months form the lateness window.
  recentMonths: 3,
  // How many of those months must actually be late (> 0 days).
  minLateMonths: 2,
  // Days since the last recorded payment or ticket activity that
  // counts as a long gap.
  gapDays: 60,
});

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function foldDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) & 0xF));
}
function stripBidi(value) {
  return value.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
}
// Plain-decimal only: Urdu/Arabic digits and grouped commas read;
// boolean, hex, exponent, array and absurd figures never become money.
function plainNumber(value, { negative = false } = {}) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 && (negative || value >= 0) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = foldDigits(value.normalize('NFKC')).replace(/\u0640/g, '').trim();
  const grouped = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text);
  const plain = /^-?\d+(\.\d+)?$/.test(text);
  if (!grouped && !plain) return null;
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 && (negative || n >= 0) ? n : null;
}


function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  return typeof value === 'string'
    ? stripBidi(value.normalize('NFKC')).replace(/\s+/g, ' ').trim() : '';
}
// Placeholder spellings name nobody; canonical identity folds case,
// Urdu/Arabic/fullwidth digits, bidi and spacing variants of one id.
const PLACEHOLDER_TEXT = new Set(['', 'n/a', 'na', 'n.a.', 'unknown', 'null',
  'undefined', 'none', '-', '--', '?', 'tbd', 'missing']);
function isPlaceholderText(value) {
  const cleaned = text(value).toLowerCase().replace(/\u0640/g, '');
  if (PLACEHOLDER_TEXT.has(cleaned.replace(/\.+$/, ''))) return true;
  // Compound placeholder ('unknown/n/a') names nobody; a pure Urdu
  // word or a single 'A'/'N' is a real name, never a placeholder.
  const parts = cleaned.replace(/n\/a/g, 'n_a')
    .split(/[\s\-\u2013\u2014|\\/,;]+/).filter(Boolean);
  return parts.length > 1 && parts.every(part =>
    part === 'n_a' || PLACEHOLDER_TEXT.has(part.replace(/\.+$/, '')));
}
function canonicalKey(value) {
  const cleaned = foldDigits(text(value)).toLowerCase().replace(/\u0640/g, '');
  return isPlaceholderText(value) ? '' : cleaned;
}
// Fallback field spellings rescue a missing/placeholder primary;
// a readable primary always wins and nothing stored is rewritten.
function fieldOf(object, keys) {
  for (const key of keys) {
    const value = safeGet(object, key);
    if (value === undefined || value === null
      || (typeof value === 'string' && isPlaceholderText(value))) continue;
    return value;
  }
  return undefined;
}
const CUSTOMER_ID_KEYS = ['customerId', 'customer_id', 'id'];
function safeGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}
function truthyMark(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  const cleaned = text(value).toLowerCase().replace(/\u0640/g, '')
    .replace(/[!.,]+$/, '');
  return ['true', 'yes', 'on', 'y', 'haan', 'han'].includes(cleaned);
}

function asFiniteNumber(value) {
  return plainNumber(value, { negative: true });
}
function cleanDateText(value) {
  const cleaned = foldDigits(text(value)).replace(/\u0640/g, '');
  const match = /^(\d{4})([/.])(\d{1,2})\2(\d{1,2})$/.exec(cleaned);
  return match
    ? `${match[1]}-${String(Number(match[3])).padStart(2, '0')}-${String(Number(match[4])).padStart(2, '0')}`
    : cleaned;
}

// Strict YYYY-MM-DD calendar-date check (no rollover: 2026-02-30
// is not a date, and neither is 2026-13-01).
export function validAtRiskDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(cleanDateText(value));
  if (!match || (match[2] === '-' && (match[3].length !== 2 || match[4].length !== 2))) return false;
  const year = Number(match[1]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const built = new Date(Date.UTC(year, month - 1, day));
  return (
    built.getUTCFullYear() === year &&
    built.getUTCMonth() === month - 1 &&
    built.getUTCDate() === day
  );
}

function dateParts(dateStr) {
  if (!validAtRiskDate(dateStr)) return null;
  const [year, month, day] = cleanDateText(dateStr).split('-').map(Number);
  return { year, month, day };
}

// Whole UTC calendar days between two valid dates (later minus
// earlier); null when either date is invalid.
function daysBetween(earlierStr, laterStr) {
  const earlier = dateParts(earlierStr);
  const later = dateParts(laterStr);
  if (!earlier || !later) return null;
  const earlierMs = Date.UTC(earlier.year, earlier.month - 1, earlier.day);
  const laterMs = Date.UTC(later.year, later.month - 1, later.day);
  return Math.round((laterMs - earlierMs) / 86400000);
}

function asWholePositive(value, fallback) {
  const n = asFiniteNumber(value);
  if (n === null || !Number.isInteger(n) || n <= 0) return fallback;
  return n;
}

// Normalise operator thresholds. An invalid value falls back to
// its default — a zero or negative threshold would flag everyone,
// so it never survives normalisation.
export function normalizeAtRiskThresholds(input) {
  const raw = isPlainObject(input) ? input : {};
  // A forged/absurd threshold is clamped inside a sane range, never
  // left so large that no customer could ever signal; the late-month
  // minimum can never exceed the window it is counted in.
  const recentMonths = Math.min(24,
    asWholePositive(fieldOf(raw, ['recentMonths', 'recent_months']), DEFAULT_AT_RISK_THRESHOLDS.recentMonths));
  return {
    lateDays: Math.min(366,
      asWholePositive(fieldOf(raw, ['lateDays', 'late_days']), DEFAULT_AT_RISK_THRESHOLDS.lateDays)),
    recentMonths,
    minLateMonths: Math.min(recentMonths,
      asWholePositive(fieldOf(raw, ['minLateMonths', 'min_late_months']), DEFAULT_AT_RISK_THRESHOLDS.minLateMonths)),
    gapDays: Math.min(3650,
      asWholePositive(fieldOf(raw, ['gapDays', 'gap_days']), DEFAULT_AT_RISK_THRESHOLDS.gapDays)),
  };
}

function customerKey(customer) {
  const id = canonicalKey(safeGet(customer, 'id'));
  return id === '' ? null : id;
}

function customerName(customer) {
  const name = [safeGet(customer, 'name'), safeGet(customer, 'customerName')]
    .map(text).find(value => value !== '' && !isPlaceholderText(value)) ?? '';
  return name === '' ? (text(safeGet(customer, 'id')) || 'Unknown') : name;
}

// Payment-lateness signal. Window = the last `recentMonths`
// lateness values (oldest first in the input, so the tail is the
// window). Signals when at least `minLateMonths` of the window are
// late (> 0 days) AND the window average is at least `lateDays`.
// The detail names the actual values, so the operator sees the
// drift instead of trusting a bare flag.
function paymentLateSignal(latenessDays, thresholds) {
  const values = (Array.isArray(latenessDays) ? latenessDays : [])
    .map(asFiniteNumber)
    .filter((n) => n !== null)
    // A forged lateness figure is clamped to a year either way; the
    // detail line never prints a billion days.
    .map((n) => Math.min(366, Math.max(-366, n)))
    .slice(-thresholds.recentMonths);
  if (values.length === 0) return null;
  const lateCount = values.filter((n) => n > 0).length;
  if (lateCount < thresholds.minLateMonths) return null;
  const average = values.reduce((sum, n) => sum + n, 0) / values.length;
  if (average < thresholds.lateDays) return null;
  return {
    type: AT_RISK_SIGNAL_TYPES.PAYMENT_LATE_DRIFT,
    label: AT_RISK_SIGNAL_LABELS[AT_RISK_SIGNAL_TYPES.PAYMENT_LATE_DRIFT],
    detail:
      `Average ${average.toFixed(1)} days late over the last ${values.length} settled ` +
      `month${values.length === 1 ? '' : 's'} (${values.map((n) => `${n} days`).join(', ')}); ` +
      `${lateCount} late month${lateCount === 1 ? '' : 's'}`,
  };
}

function repeatFaultSignal(count) {
  if (count === null || !Number.isSafeInteger(count) || count <= 0) {
    return {
      type: AT_RISK_SIGNAL_TYPES.REPEAT_FAULTS,
      label: AT_RISK_SIGNAL_LABELS[AT_RISK_SIGNAL_TYPES.REPEAT_FAULTS],
      detail: 'Flagged for repeat faults (Plan 24)',
    };
  }
  return {
    type: AT_RISK_SIGNAL_TYPES.REPEAT_FAULTS,
    label: AT_RISK_SIGNAL_LABELS[AT_RISK_SIGNAL_TYPES.REPEAT_FAULTS],
    detail: `${count} tickets in the same category inside the repeat-fault window (Plan 24)`,
  };
}

function unhappySignal() {
  return {
    type: AT_RISK_SIGNAL_TYPES.UNHAPPY,
    label: AT_RISK_SIGNAL_LABELS[AT_RISK_SIGNAL_TYPES.UNHAPPY],
    detail: 'Unhappy satisfaction note after a resolved ticket (Plan 49)',
  };
}

function contactGapSignal(lastDate, today, thresholds) {
  if (!validAtRiskDate(lastDate) || !validAtRiskDate(today)) return null;
  const gap = daysBetween(lastDate, today);
  if (gap === null || gap < thresholds.gapDays) return null;
  return {
    type: AT_RISK_SIGNAL_TYPES.CONTACT_GAP,
    label: AT_RISK_SIGNAL_LABELS[AT_RISK_SIGNAL_TYPES.CONTACT_GAP],
    detail: `${gap} days since the last recorded payment or ticket activity (${cleanDateText(lastDate)})`,
  };
}

// Build the at-risk list. A customer appears exactly when at least
// one signal triggers; rows sort by signal count (most signals
// first), then name A–Z, then id. Inputs are never mutated, and no
// record of any kind is written.
export function buildAtRiskList({
  customers = [],
  paymentLateness = [],
  repeatFaults = [],
  satisfactionNotes = [],
  lastActivity = [],
  thresholds: thresholdsInput,
  today,
} = {}) {
  const thresholds = normalizeAtRiskThresholds(thresholdsInput);
  const latenessByCustomer = new Map();
  for (const entry of Array.isArray(paymentLateness) ? paymentLateness : []) {
    if (!isPlainObject(entry)) continue;
    const key = canonicalKey(fieldOf(entry, CUSTOMER_ID_KEYS));
    if (key === '') continue;
    // A duplicate empty row never erases the drift already recorded:
    // the row carrying more settled months wins.
    const days = fieldOf(entry, ['latenessDays', 'daysLate', 'lateness']);
    const previous = latenessByCustomer.get(key);
    if (!latenessByCustomer.has(key)
      || (Array.isArray(days) ? days.length : 0)
        > (Array.isArray(previous) ? previous.length : 0)) {
      latenessByCustomer.set(key, days);
    }
  }
  const repeatByCustomer = new Map();
  for (const entry of Array.isArray(repeatFaults) ? repeatFaults : []) {
    if (typeof entry === 'string') {
      const key = canonicalKey(entry);
      if (key !== '' && !repeatByCustomer.has(key)) repeatByCustomer.set(key, null);
      continue;
    }
    if (!isPlainObject(entry)) continue;
    const key = canonicalKey(fieldOf(entry, CUSTOMER_ID_KEYS));
    if (key === '') continue;
    const rawCount = asFiniteNumber(fieldOf(entry, ['count', 'faultCount', 'ticketCount']));
    const count = rawCount !== null && Number.isSafeInteger(rawCount) && rawCount > 0 ? rawCount : null;
    const previous = repeatByCustomer.get(key);
    if (!repeatByCustomer.has(key) || (count !== null && (previous === null || count > previous))) {
      repeatByCustomer.set(key, count);
    }
  }
  const unhappyCustomers = new Set();
  const UNHAPPY_RATINGS = new Set(['unhappy', 'very unhappy', 'dissatisfied',
    'unsatisfied', 'not happy']);
  for (const note of Array.isArray(satisfactionNotes) ? satisfactionNotes : []) {
    if (!isPlainObject(note)) continue;
    // Safe written forms ('Unhappy!', 'very-unhappy', fullwidth)
    // signal; 'happy' alone never does — no substring matching.
    const rating = text(fieldOf(note, ['rating', 'satisfaction'])).toLowerCase()
      .replace(/\u0640/g, '').replace(/[-_]+/g, ' ').replace(/[!.,]+$/, '')
      .replace(/\s+/g, ' ').trim();
    if (!UNHAPPY_RATINGS.has(rating)) continue;
    const key = canonicalKey(fieldOf(note, CUSTOMER_ID_KEYS));
    if (key !== '') unhappyCustomers.add(key);
  }
  const activityByCustomer = new Map();
  const todayClean = validAtRiskDate(today) ? cleanDateText(today) : null;
  for (const entry of Array.isArray(lastActivity) ? lastActivity : []) {
    if (!isPlainObject(entry)) continue;
    const key = canonicalKey(fieldOf(entry, CUSTOMER_ID_KEYS));
    const lastDate = fieldOf(entry, ['lastDate', 'lastActivityDate', 'activityDate']);
    if (key === '' || !validAtRiskDate(lastDate)) continue;
    const clean = cleanDateText(lastDate);
    // A forged future activity date never suppresses a real gap.
    if (todayClean && clean > todayClean) continue;
    const previous = activityByCustomer.get(key);
    if (!previous || clean > previous) activityByCustomer.set(key, clean);
  }

  const rows = [];
  const seenCustomers = new Set();
  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!isPlainObject(customer)) continue;
    const key = customerKey(customer);
    if (key === null || seenCustomers.has(key)) continue;
    seenCustomers.add(key);
    // Already churned/archived customers are not a drift warning,
    // under any gone spelling the record may carry.
    const goneWords = ['archived', 'disconnected', 'churned', 'deleted', 'closed'];
    const goneStatus = [safeGet(customer, 'status'), safeGet(customer, 'lifecycle'),
      safeGet(customer, 'lifecycleState')]
      .flatMap(value => text(value).toLowerCase().replace(/\u0640/g, '')
        .split(/[\s\-\u2013\u2014|\\/,;]+/).filter(Boolean)
        .map(part => part.replace(/\.+$/, '')));
    // Compound gone stamps exclude; 'active'/'offline' and a
    // 'false'/'nahi' mark keep the customer on the list.
    if (truthyMark(safeGet(customer, 'archived'))
      || truthyMark(safeGet(customer, 'deleted'))
      || goneStatus.some(status => goneWords.includes(status))) continue;
    const signals = [];
    const late = paymentLateSignal(latenessByCustomer.get(key), thresholds);
    if (late) signals.push(late);
    if (repeatByCustomer.has(key)) signals.push(repeatFaultSignal(repeatByCustomer.get(key)));
    if (unhappyCustomers.has(key)) signals.push(unhappySignal());
    const gap = contactGapSignal(activityByCustomer.get(key), today, thresholds);
    if (gap) signals.push(gap);
    if (signals.length === 0) continue;
    rows.push({
      customerId: text(safeGet(customer, 'id')),
      customerName: customerName(customer),
      mohalla: [safeGet(customer, 'mohalla'), safeGet(customer, 'area')]
        .map(text).find(value => value !== '' && !isPlaceholderText(value)) ?? '',
      signals,
      signalCount: signals.length,
    });
  }
  rows.sort((a, b) => {
    if (b.signalCount !== a.signalCount) return b.signalCount - a.signalCount;
    const name = a.customerName.localeCompare(b.customerName, undefined, { numeric: true });
    if (name !== 0) return name;
    return a.customerId.localeCompare(b.customerId, undefined, { numeric: true });
  });
  return { thresholds, today: validAtRiskDate(today) ? cleanDateText(today) : null, rows };
}

export function atRiskSummaryText(view) {
  const viewRows = safeGet(view, 'rows');
  if (!view || !Array.isArray(viewRows)) return 'No at-risk view.';
  if (viewRows.length === 0) return 'No customer meets an at-risk threshold right now.';
  const signalTotal = viewRows.reduce((sum, row) => sum + safeSignalCount(row), 0);
  return (
    `${viewRows.length} at-risk customer${viewRows.length === 1 ? '' : 's'}, ` +
    `${signalTotal} signal${signalTotal === 1 ? '' : 's'} in total.`
  );
}

function escapeAtRiskHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value) {
  // Bidi marks and line breaks never ride into the sheet, and a
  // formula hiding behind leading space is defused like a bare one.
  let str = stripBidi(String(value ?? '')).replace(/[\r\n]+/g, ' ');
  if (/^\s*[=+\-@\t]/.test(str)) str = `'${str.trimStart()}`;
  return /[",]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}
function safeSignals(row) {
  const signals = safeGet(row, 'signals');
  return Array.isArray(signals)
    ? signals.filter((s) => s && typeof s === 'object')
    : [];
}
function safeSignalCount(row) {
  // The signals actually carried are the count; a forged
  // signalCount beside them is ignored, and alone it is capped at
  // the four signal types that exist.
  const signals = safeGet(row, 'signals');
  if (Array.isArray(signals)) return safeSignals(row).length;
  const n = plainNumber(safeGet(row, 'signalCount'));
  return n !== null && Number.isSafeInteger(n) ? Math.min(4, n) : 0;
}
function signalText(value) {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))
    ? String(value) : '';
}

// Batch33 (Chief idea 2026-12-31): pehle-rabta nishan. Options baghair
// purani output byte-identical hai. App labels (i18n) aur actions
// (customerId -> {callHref, whatsappUrl}) deta hai; module sirf
// mehfooz href (tel: / https://wa.me/) render karta hai, number guess
// kabhi nahi, auto message kabhi nahi — draft Chief khud bhejte hain.
function safeRabtaHref(value, prefix) {
  const href = signalText(value).trim();
  return href.startsWith(prefix) && !/[\s"'<>]/.test(href) ? href : '';
}
export function atRiskHtml(view, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const labels = opts.labels && typeof opts.labels === 'object' ? opts.labels : {};
  const label = (key, fallback) => signalText(safeGet(labels, key)) || fallback;
  const actions = opts.actions && typeof opts.actions === 'object' ? opts.actions : null;
  const viewRows = safeGet(view, 'rows');
  if (!view || !Array.isArray(viewRows) || viewRows.length === 0) {
    return `<p class="empty-state">${escapeAtRiskHtml(label('empty', 'No customer meets an at-risk threshold right now.'))}</p>`;
  }
  const rowsHtml = viewRows
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const signalsHtml = safeSignals(row)
        .map((s) => `<li><strong>${escapeAtRiskHtml(signalText(safeGet(s, 'label')))}</strong> — ${escapeAtRiskHtml(signalText(safeGet(s, 'detail')))}</li>`)
        .join('');
      const mohalla = signalText(safeGet(row, 'mohalla'));
      const customerId = signalText(safeGet(row, 'customerId'));
      let rabtaHtml = '';
      if (actions) {
        const action = actions instanceof Map ? actions.get(customerId) : safeGet(actions, customerId);
        const callHref = action && typeof action === 'object' ? safeRabtaHref(safeGet(action, 'callHref'), 'tel:') : '';
        const whatsappUrl = action && typeof action === 'object' ? safeRabtaHref(safeGet(action, 'whatsappUrl'), 'https://wa.me/') : '';
        const buttons = [
          callHref ? `<a class="secondary-button btn-sm" href="${escapeAtRiskHtml(callHref)}">${escapeAtRiskHtml(label('call', 'Call'))}</a>` : '',
          whatsappUrl ? `<a class="secondary-button btn-sm" href="${escapeAtRiskHtml(whatsappUrl)}" target="_blank" rel="noopener">${escapeAtRiskHtml(label('whatsappDraft', 'WhatsApp draft'))}</a>` : '',
        ].filter(Boolean).join(' ');
        rabtaHtml = `<div class="ds-note-text" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px">` +
          `<strong>${escapeAtRiskHtml(label('rabta', 'Contact first'))}</strong> ` +
          (buttons || `<span>${escapeAtRiskHtml(label('noPhone', 'No valid phone number on record'))}</span>`) +
          `</div>`;
      }
      return (
        `<div class="ds-stack-item"><strong>${escapeAtRiskHtml(signalText(safeGet(row, 'customerName')))}</strong>` +
        `${mohalla ? ` · ${escapeAtRiskHtml(mohalla)}` : ''} ` +
        `(${safeSignalCount(row)} signal${safeSignalCount(row) === 1 ? '' : 's'}) ` +
        `<button class="secondary-button btn-sm" type="button" data-at-risk-customer-id="${escapeAtRiskHtml(customerId)}">${escapeAtRiskHtml(label('openProfile', 'Open profile'))}</button>` +
        `<ul class="ds-tight-list">${signalsHtml}</ul>${rabtaHtml}</div>`
      );
    })
    .join('');
  return (
    `<p class="ds-note-text">${escapeAtRiskHtml(label('note', 'Read-only: flagging never changes a payment, Waada, ticket, or customer status. Visit the right doors before a quiet drift becomes a disconnection.'))}</p>${rowsHtml}`
  );
}

export function atRiskCsv(view) {
  const header = 'customerId,customerName,mohalla,signalCount,signals';
  const viewRows = safeGet(view, 'rows');
  if (!view || !Array.isArray(viewRows)) return header;
  const lines = viewRows
    .filter((row) => row && typeof row === 'object')
    .map((row) =>
      [
        csvCell(signalText(safeGet(row, 'customerId'))),
        csvCell(signalText(safeGet(row, 'customerName'))),
        csvCell(signalText(safeGet(row, 'mohalla'))),
        csvCell(safeSignalCount(row)),
        csvCell(safeSignals(row).map((s) => `${signalText(safeGet(s, 'label'))}: ${signalText(safeGet(s, 'detail'))}`).join('; ')),
      ].join(',')
    );
  return [header, ...lines].join('\n');
}

export function atRiskFilename() {
  return 'at-risk-signals.csv';
}
