// Plan 445 — Quick Collect daily target progress bar: while
// collecting, the operator cannot see how close the day is to its
// target, so the day ends short without anyone noticing it was
// short until settlement. One progress bar on the Quick Collect
// screen — today's collected total against today's target, in plain
// words and figures. It shows progress only and it sets no target.
//
// What already exists, and what this plan does NOT rebuild: the
// field day target itself already exists (the operator-set amount
// for one date, stored date-indexed), and the day's collected total
// already exists (today's recorded payments on this device). This
// module adds only the missing piece: the progress view that puts
// those two figures together — collected, target, percentage, and
// what is left to go. A day with no target shows the collected
// total without a bar, never a bar against an invented target.
// The bar never changes any bill, payment, target, or customer
// record by itself: it reads two figures and renders them, and it
// holds no store of its own. Pure: the caller supplies the
// collected total and the target amount, and the module never
// reads storage, the clock, or the network, and never mutates an
// input.
//
// Target rule: only a positive finite amount counts as a target.
// Zero, negative, missing, or unusable target figures mean no
// target is set, never a target of zero that would read as reached
// the moment a rupee is collected. Progress is capped at 100, so
// collecting past the target fills the bar without overflowing it.

// Typed figures arrive from whichever keyboard the operator last
// used: Urdu digits, Arabic-Indic digits and full-width digits name
// the same figure as ASCII digits, the Urdu decimal separator is
// the same dot and the Urdu thousands separator the same comma.
// Invisible bidi/joiner marks ride along on pasted text and name
// nothing, so they are dropped before any reading.
function foldTypedDigits(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',');
}

// A plain figure only: a finite number, or a plain decimal string
// (grouping commas allowed) naming one. Anything else — null,
// blank, boolean, an array wrapping a figure, an object whose
// valueOf names one, hex or exponent text — is "not a number",
// never a figure somebody recorded.
function plainFigure(value) {
  // An absurd figure is damaged, never a taking or a target; a
  // plain negative figure still prints as itself.
  if (typeof value === 'number') {
    return Number.isFinite(value) && Math.abs(value) <= 1e12 ? value : null;
  }
  if (typeof value !== 'string') return null;
  // 'Rs. 1,500' and lakh grouping ('1,50,000') name the same
  // figure as '1500' and '150000'.
  const text = foldTypedDigits(value).trim().replace(/^(?:rs\.?|pkr)\s*/i, '');
  if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(text) && !/^-?\.\d+$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  return Number.isFinite(amount) && Math.abs(amount) <= 1e12 ? amount : null;
}

// A damaged progress object whose getter throws reads as missing
// fields, never as a crashed banner.
const safeField = (record, key) => {
  try { return record == null ? undefined : record[key]; } catch { return undefined; }
};

// Placeholder spellings name nothing recorded: a dash, N/A, null
// and friends are empty, never a label, an id, or a reason.
function isPlaceholderText(value) {
  if (typeof value !== 'string') return true;
  const text = foldTypedDigits(value).trim().toLowerCase().replace(/\s+/g, ' ');
  return ['', '-', '--', '\u2013', '\u2014', 'n/a', 'na', 'null', 'undefined', 'none', 'not set'].includes(text);
}

function cleanLabel(value) {
  return typeof value === 'string' ? foldTypedDigits(value).trim().replace(/\s+/g, ' ') : '';
}

function num(value) {
  return plainFigure(value) ?? 0;
}

// A damaged progress object never prints a negative taking or a
// bar past full: collected and the percentage are clamped to the
// range the progress builder itself can produce.
function clampedCollected(progress) {
  return Math.max(num(safeField(progress, 'collected')), 0);
}

function clampedPct(progress) {
  return Math.min(100, Math.max(Math.round(num(safeField(progress, 'progressPct'))), 0));
}

// A progress object claiming a set target of 0 or an absurd
// remainder is damaged: it shows the collected line only, never
// a bar against a target nobody set. A legacy object with no
// target field at all still shows its percentage (qc pin).
function usableTarget(progress) {
  if (safeField(progress, 'targetSet') !== true) return 0;
  const raw = safeField(progress, 'target');
  if (raw === undefined) return -1;
  const target = num(raw);
  return target > 0 ? target : 0;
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

// PKR in the plan modules' own shape: min-0 decimals, never more
// than two (PKR 3,000 · PKR 1,500.5). A null/undefined/empty/boolean
// figure is "not a number", never zero — a missing amount must never
// be printed as PKR 0.
export function formatDailyTargetProgressAmount(value) {
  const amount = plainFigure(value);
  if (amount === null) return 'Not set';
  const formatter = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `PKR ${formatter.format(amount)}`;
}

// Normalises a day-target amount the same way the field day target
// does: a positive finite number is kept (rounded to whole rupees,
// as the app formats money); anything else — zero, negative, NaN,
// text — is unset, never coerced into a target of 0.
export function normalizeDailyTargetProgressTarget(value) {
  const n = plainFigure(value);
  if (n === null || n <= 0) return null;
  const rounded = Math.round(n);
  return rounded >= 1 ? rounded : null;
}

/**
 * Whether the value is a usable collected figure. A null,
 * undefined, empty, boolean, or non-numeric value is "not a
 * number", never zero — a missing figure must never be read as a
 * taking of nothing recorded.
 */
function isUsableCollectedFigure(value) {
  return plainFigure(value) !== null;
}

/**
 * Today's collected total against today's target, as one progress
 * view. Only finite collected figures count toward the total, so a
 * missing collected figure never counts as a taking — the total
 * starts at zero and only recorded payments move it. Pure: the
 * caller supplies both figures, and the module never reads
 * storage, the clock, or the network, and never mutates an input.
 */
export function dailyTargetProgress(collectedTotal, targetAmount) {
  const collected = isUsableCollectedFigure(collectedTotal) ? Math.max(num(collectedTotal), 0) : 0;
  const target = normalizeDailyTargetProgressTarget(targetAmount);
  const targetSet = target !== null;
  const targetValue = targetSet ? target : 0;
  // 99.5% of the target is not the target: the percentage never
  // reads 100 before the check mark is earned.
  const progressPct = targetSet
    ? (collected >= targetValue
      ? 100
      : Math.min(99, Math.round((collected / targetValue) * 100)))
    : 0;
  const remaining = targetSet ? Math.max(targetValue - collected, 0) : 0;
  const overTarget = targetSet ? Math.max(collected - targetValue, 0) : 0;
  return {
    collected,
    target: targetValue,
    targetSet,
    progressPct,
    remaining,
    overTarget,
    targetReached: targetSet && collected >= targetValue,
  };
}

/**
 * QC Modal Fix: the Today segment of the picker's ONE compact
 * summary line — "Today: PKR 12,000", with " · 24%" while a day
 * target is set and " · ✓" once it is reached. The old sentences
 * ("Today collected: PKR 12,000 · no day target set", "Day target
 * PKR 50,000 · collected PKR 12,000 · PKR 38,000 to go (24%)") are
 * gone: the banner shows Today + Round on a single line, so the
 * words have to be short. The full target detail is NOT lost — it
 * lives on the line's title and the bar below it, so the operator
 * still sees the target and the remainder.
 */
export function dailyTargetProgressText(progress) {
  const p = progress && typeof progress === 'object' ? progress : {};
  const collected = formatDailyTargetProgressAmount(clampedCollected(p));
  if (usableTarget(p) === 0) return `Today: ${collected}`;
  if (safeField(p, 'targetReached') === true) return `Today: ${collected} · ✓`;
  return `Today: ${collected} · ${clampedPct(p)}%`;
}

// The progress bar, rendered from one progress object. Amounts are
// formatted here, never recomputed, so the bar cannot drift from
// the progress object the tests pin. With no target set there is
// no bar at all — only the collected total line — so the screen
// never shows progress against a target nobody set. The bar track
// and fill reuse the route progress classes, so no new bar styling
// is introduced here. QC Modal Fix: the line is the compact
// one-line text, and the full target detail (target + remainder)
// rides on the line's title, so condensing the banner loses no
// information — the operator still reads it on a long press.
export function dailyTargetProgressHtml(progress) {
  const p = progress && typeof progress === 'object' ? progress : {};
  const target = usableTarget(p);
  const remaining = Math.min(Math.max(num(safeField(p, 'remaining')), 0), Math.max(target, 0));
  const detail = target <= 0
    ? ''
    : safeField(p, 'targetReached') === true
      ? `Day target ${formatDailyTargetProgressAmount(target)} · target reached`
      : `Day target ${formatDailyTargetProgressAmount(target)} · ${formatDailyTargetProgressAmount(remaining)} to go`;
  const title = detail === '' ? '' : ` title="${escapeHtml(detail)}"`;
  const line = `<p class="dtp-line"${title}>${escapeHtml(dailyTargetProgressText(p))}</p>`;
  if (target === 0) {
    return `<div class="dtp-daily-target-progress" role="region" aria-label="Daily target progress">${line}</div>`;
  }
  return `<div class="dtp-daily-target-progress" role="region" aria-label="Daily target progress">${line}` +
    `<div class="route-progress-track"><div class="route-progress-fill" style="width: ${clampedPct(p)}%;"></div></div>` +
    `</div>`;
}
