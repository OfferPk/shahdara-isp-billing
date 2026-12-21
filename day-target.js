// Plan 3 (Plan 1-100) — Field day target and progress tracker.
//
// DAY VIEW ONLY. This module computes one day's progress from figures
// the app already produces and from one operator-set number (the day
// target amount). It changes no collection rule, no commission figure,
// no handover figure, and no payment, Waada, or billing record:
//
//   * Visit counts are carried verbatim from the route builder
//     (calculateFieldCollectionRoutes in nav-collection-rounds.js):
//     planned = totalStops, done = collectedStops,
//     remaining = pendingStops. This module never recounts stops
//     from customers or payments, so the day view can never drift
//     from the route list on the same fixture. `visitsConsistent`
//     reports whether planned equals done + remaining, instead of
//     silently "fixing" a route builder that disagrees with itself.
//   * "Collected" for target progress is cash collected so far.
//     The route sheet's collected figure (dues marked collected on
//     this route view) and the day's cash receipts (handover
//     expected, dashboard-daily-closing.js) measure different
//     things — see the Plan S note in field-day-flow.js. The
//     caller passes cash receipts explicitly when it has them
//     (`cashCollected`); when it does not, the route collected
//     amount is used and `collectedSource` says so. Both figures
//     are always exposed, never blended into one invented total.
//   * The operator target is a single amount for one date, stored
//     date-indexed like the route progress record. When no target
//     is set, the route's total dues for the day are shown as the
//     target and `targetSource` is 'route', so the view is still
//     meaningful — but it never pretends an operator target exists
//     when none was set (`targetSet` is false in that case).
//
// The module is import-free by design (like route-sequencing.js,
// visit-outcomes.js and field-day-flow.js), so the route sheet can
// use it without pulling in the app graph. It never mutates its
// inputs, never reads the clock, and never touches storage except
// through the explicit get/set/clear helpers below, which take a
// storage object (the route sheet passes its own).

export const DAY_TARGET_STORAGE_KEY = 'shahdara_field_day_target';

export const DAY_TARGET_STATUSES = Object.freeze({
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  TARGET_REACHED: 'target_reached',
  COMPLETE: 'complete',
});

export const DAY_TARGET_STATUS_LABELS = Object.freeze({
  not_started: 'Not started',
  in_progress: 'In progress',
  target_reached: 'Target reached',
  complete: 'Day complete',
});

// Figures can be typed in Urdu/Arabic/fullwidth digits or with
// thousands separators ('٥٠٬٠٠٠', '50,000'); fold before reading.
// A blank string, boolean, array, or object is missing, never a
// fake measured zero (Number('') === 0, Number(true) === 1).
function foldDigits(text) {
  return text.replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
    if (code >= 0x6f0 && code <= 0x6f9) return String(code - 0x6f0);
    return String(code - 0xff10);
  });
}

function measured(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // 'Rs. 50,000', the Arabic decimal separator and a tatweel-stretched
  // figure name the same target as '50000'.
  const text = foldDigits(value).replace(/\u0640/g, '')
    .trim().replace(/^(?:rs\.?|pkr)\s*/i, '')
    .replace(/\u066b/g, '.').replace(/[,٬\s]/g, '').trim();
  if (text === '' || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function num(value) {
  return measured(value) ?? 0;
}

function nonNegative(value) {
  return Math.max(0, num(value));
}

function str(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/[\u202a-\u202e\u2066-\u2069\u200e\u200f\ufeff]/g, '')
    : '';
}

// One canonical day: Urdu-digit dates and datetimes name the same
// day as 'YYYY-MM-DD'; an impossible date names no day.
function canonicalDate(value) {
  const text = foldDigits(str(value)).trim();
  // A datetime suffix must be a real time: '2026-11-03Tgarbage'
  // names no day, and neither does year 0000.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  if (!match || match[1] === '0000') return '';
  const [, y, m, d] = match;
  const leap = (Number(y) % 4 === 0 && Number(y) % 100 !== 0) || Number(y) % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(m) - 1];
  const real = daysInMonth !== undefined && Number(d) >= 1 && Number(d) <= daysInMonth;
  return real ? `${y}-${m}-${d}` : '';
}

function escapeHtml(value) {
  return str(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// A damaged progress object never prints a negative or absurd
// figure: display amounts clamp to the range the builder produces.
function formatAmount(value) {
  const clamped = Math.min(1e12, Math.max(0, num(value)));
  return `Rs. ${Math.round(clamped).toLocaleString('en-US')}`;
}

const PLACEHOLDERS = ['', '-', '--', '\u2013', '\u2014', 'n/a', 'na', 'null', 'undefined', 'none'];
function statusText(value) {
  const text = str(value).trim();
  return PLACEHOLDERS.includes(text.toLowerCase()) ? 'Not started' : text;
}

// A damaged input whose getter throws reads as a missing field,
// never as a crashed day view. Visit counts are whole stops.
const safeField = (record, key) => {
  try { return record == null ? undefined : record[key]; } catch { return undefined; }
};
const visitCount = (value) => Math.min(1e6, Math.floor(nonNegative(value)));
const clampAmount = (value) => Math.min(1e12, nonNegative(value));

// Normalises an operator-set target amount. A positive finite
// number is kept (rounded to whole rupees, as the app formats
// money); anything else — zero, negative, NaN, text — is unset,
// never coerced into a target of 0 that would read as "target
// reached" the moment a rupee is collected.
export function normalizeDayTargetAmount(value) {
  const n = measured(value);
  // A sub-rupee target rounds to no target at all, never to a set
  // target of 0; an absurd figure is damaged, not a target.
  if (n === null || n <= 0 || n > 1e12) return null;
  const rounded = Math.round(n);
  return rounded >= 1 ? rounded : null;
}

function readStoredTarget(store, dateStr) {
  if (!store || typeof store.getItem !== 'function') return null;
  try {
    const raw = store.getItem(DAY_TARGET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      && canonicalDate(parsed.date) === dateStr) {
      return normalizeDayTargetAmount(parsed.amount);
    }
    return null;
  } catch {
    return null;
  }
}

// Returns { date, amount } where amount is the operator-set target
// for that date, or null when none is set. The date defaults to
// today's date in Pakistan time, matching the route sheet's
// getTodayDateString; callers that already know the route date
// should pass it so the target never belongs to another day.
export function getDayTarget(storage, dateStr) {
  const date = canonicalDate(dateStr) || new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return { date, amount: readStoredTarget(storage, date) };
}

export function setDayTarget(storage, dateStr, amount) {
  const date = canonicalDate(dateStr);
  const normalized = normalizeDayTargetAmount(amount);
  const payload = { date, amount: normalized };
  // An invalid date names no day: writing it would erase the real
  // stored target, so the write is refused and the old target stands.
  if (date !== '' && storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(DAY_TARGET_STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }
  return payload;
}

export function clearDayTarget(storage, dateStr) {
  return setDayTarget(storage, dateStr, null);
}

/**
 * Pure: builds one day's target-and-progress view.
 *
 * @param {object} input
 * @param {object} [input.routeData] calculateFieldCollectionRoutes output
 * @param {number} [input.cashCollected] cash receipts recorded for
 *   the day, when the caller has them; otherwise the route
 *   collected amount is the progress basis (see module header).
 * @param {number|null} [input.targetAmount] operator-set target
 *   amount for the day; null/omitted means "no target set".
 * @param {string} [input.date] the day this view is for.
 */
export function buildDayTargetProgress(input = {}) {
  const rawRoute = safeField(input, 'routeData');
  const routeData = rawRoute && typeof rawRoute === 'object' ? rawRoute : {};
  const routeCollectedAmount = clampAmount(safeField(routeData, 'collectedAmount'));
  const cashMeasured = measured(safeField(input, 'cashCollected'));
  const hasCash = cashMeasured !== null;
  const cashCollected = hasCash ? Math.max(0, cashMeasured) : null;
  // Progress is measured on cash when the caller supplies it, and
  // on the route collected figure otherwise — never on a sum of
  // the two, which would double-count the same money.
  const collectedAmount = hasCash ? cashCollected : routeCollectedAmount;

  const visitsPlanned = visitCount(safeField(routeData, 'totalStops'));
  const visitsDone = visitCount(safeField(routeData, 'collectedStops'));
  const visitsRemaining = visitCount(safeField(routeData, 'pendingStops'));
  const visitCompletionRate = visitsPlanned > 0
    ? Math.min(100, Math.round((visitsDone / visitsPlanned) * 100))
    : 0;

  const operatorTarget = normalizeDayTargetAmount(safeField(input, 'targetAmount'));
  const targetSet = operatorTarget !== null;
  const routeTotalDue = clampAmount(safeField(routeData, 'totalDue'));
  const targetAmount = targetSet ? operatorTarget : routeTotalDue;
  const remainingToTarget = Math.max(targetAmount - collectedAmount, 0);
  const overTarget = Math.max(collectedAmount - targetAmount, 0);
  // 99.5% of the target is not the target: the percentage never
  // reads 100 before the target is actually reached.
  const amountProgressPct = targetAmount > 0
    ? (collectedAmount >= targetAmount
      ? 100
      : Math.min(99, Math.max(0, Math.round((collectedAmount / targetAmount) * 100))))
    : 0;
  const targetReached = targetAmount > 0 && collectedAmount >= targetAmount;

  let status = DAY_TARGET_STATUSES.NOT_STARTED;
  if (visitsPlanned > 0 && visitsDone >= visitsPlanned) {
    status = DAY_TARGET_STATUSES.COMPLETE;
  } else if (targetReached) {
    status = DAY_TARGET_STATUSES.TARGET_REACHED;
  } else if (visitsDone > 0 || collectedAmount > 0) {
    status = DAY_TARGET_STATUSES.IN_PROGRESS;
  }

  return {
    date: canonicalDate(safeField(input, 'date')) || canonicalDate(safeField(routeData, 'date')) || str(safeField(input, 'date')) || str(safeField(routeData, 'date')),
    visitsPlanned,
    visitsDone,
    visitsRemaining,
    visitCompletionRate,
    visitsConsistent: visitsPlanned === visitsDone + visitsRemaining,
    targetAmount,
    targetSet,
    targetSource: targetSet ? 'operator' : 'route',
    collectedAmount,
    collectedSource: hasCash ? 'cash' : 'route',
    routeCollectedAmount,
    cashCollected,
    routeTotalDue,
    pendingAmount: clampAmount(safeField(routeData, 'pendingAmount')),
    remainingToTarget,
    overTarget,
    amountProgressPct,
    targetReached,
    status,
    statusLabel: DAY_TARGET_STATUS_LABELS[status],
  };
}

// One-line plain-text summary, for the route manifest and for
// tests that should not depend on HTML markup.
export function dayTargetSummary(progress = {}) {
  const p = progress && typeof progress === 'object' ? progress : {};
  return `Day target ${formatAmount(safeField(p, 'targetAmount'))} · collected ${formatAmount(safeField(p, 'collectedAmount'))} · ` +
    `remaining to target ${formatAmount(safeField(p, 'remainingToTarget'))} · visits ${visitCount(safeField(p, 'visitsDone'))}/${visitCount(safeField(p, 'visitsPlanned'))} ` +
    `(${visitCount(safeField(p, 'visitsRemaining'))} remaining) · ${statusText(safeField(p, 'statusLabel'))}`;
}

// The day view strip, rendered from one progress object. Amounts
// are formatted here, never recomputed, so the strip cannot drift
// from the progress object the tests pin.
export function dayTargetHtml(progress = {}) {
  const p = progress && typeof progress === 'object' ? progress : {};
  const targetNote = safeField(p, 'targetSet')
    ? 'Operator-set day target.'
    : 'No operator target set — showing the route total dues as the target.';
  const collectedNote = safeField(p, 'collectedSource') === 'cash' && safeField(p, 'routeCollectedAmount') !== undefined
    && num(safeField(p, 'routeCollectedAmount')) !== num(safeField(p, 'collectedAmount'))
    ? 'Cash receipts recorded for the day; route collected may differ (see day-flow note).'
    : 'Collected on this route view.';
  return `<div class="day-target-strip" role="region" aria-label="Field day target and progress">` +
    `<div><strong>🎯 Day target:</strong> ${escapeHtml(formatAmount(safeField(p, 'targetAmount')))}</div>` +
    `<div><strong>Collected:</strong> ${escapeHtml(formatAmount(safeField(p, 'collectedAmount')))}</div>` +
    `<div><strong>Remaining to target:</strong> ${escapeHtml(formatAmount(safeField(p, 'remainingToTarget')))}</div>` +
    `<div><strong>Visits:</strong> ${visitCount(safeField(p, 'visitsDone'))}/${visitCount(safeField(p, 'visitsPlanned'))} done, ` +
    `${visitCount(safeField(p, 'visitsRemaining'))} remaining (${Math.min(100, Math.max(0, Math.round(num(safeField(p, 'visitCompletionRate')))))}%)</div>` +
    `<div class="day-target-progress-track"><div class="day-target-progress-fill" style="width: ${Math.min(100, Math.max(0, num(safeField(p, 'amountProgressPct'))))}%;"></div></div>` +
    `<div><strong>Status:</strong> ${escapeHtml(statusText(safeField(p, 'statusLabel')))}</div>` +
    `<div class="day-target-note">${escapeHtml(targetNote)} ${escapeHtml(collectedNote)}</div>` +
    `</div>`;
}
