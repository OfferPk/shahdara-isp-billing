// Plan 8 (Plan 1-100) — Owner alerts inbox.
//
// READ-ONLY. This module builds a list of threshold alerts from figures
// the caller already has — long-overdue Waada promises, long-unclaimed
// suspense items, and large single outstanding balances — so the
// biggest risks are seen first instead of being found by browsing.
//
// It changes nothing: no record is created, edited, or cleared by an
// alert, no message is sent, and no automatic action is taken. An
// alert only names the item, the threshold it crossed, and the
// existing screen that already handles that item. "Clearing" an alert
// is a UI-only act (the caller keeps the cleared ids); the underlying
// record is untouched, and cleared alerts can be restored.
//
// This is deliberately NOT Plan 56 (at-risk signals): Plan 56 is about
// predicting which customers may go bad; this inbox is about thresholds
// already crossed on existing records. The two share the idea of one
// visible thresholds store, not one engine — the thresholds here are
// the inbox's own, visible and editable in one place.
//
// The module is import-free by design (like owner-digest.js and
// receivables-ageing.js), so it can be used without pulling in the
// app graph. The caller supplies the items and the thresholds; the
// module never reads a record, never reads the clock, and never
// mutates its inputs.
//
// Input item shapes:
//   waadaItems:      { customerId, customerName, promiseDate, amount }
//   suspenseItems:   { suspenseId, amount, ageDays }
//   outstandingItems:{ customerId, customerName, amount }
// Thresholds: { waadaOverdueDays, suspenseUnclaimedDays,
//               largeOutstandingAmount } — all caller-editable, all
// normalised here (invalid values fall back to the defaults, never
// to a zero threshold that would alert on everything).

export const ALERT_TYPES = Object.freeze({
  WAADA_OVERDUE: 'waada_overdue',
  SUSPENSE_UNCLAIMED: 'suspense_unclaimed',
  LARGE_OUTSTANDING: 'large_outstanding',
});

export const ALERT_SEVERITIES = Object.freeze({
  HIGH: 'high',
  MEDIUM: 'medium',
});

export const DEFAULT_ALERT_THRESHOLDS = Object.freeze({
  waadaOverdueDays: 7,
  suspenseUnclaimedDays: 30,
  largeOutstandingAmount: 10000,
});

// Action screens are real destinations, not invented ones: there is no
// standalone Waada-queue view route in the app — Waada promises live
// on customer profiles (reached from the Customers view, as do Top
// Defaulters) — while the Suspense register is a real modal.
export const ALERT_ACTION_SCREENS = Object.freeze({
  [ALERT_TYPES.WAADA_OVERDUE]: 'Customer profile (Waada promise)',
  [ALERT_TYPES.SUSPENSE_UNCLAIMED]: 'Suspense register',
  [ALERT_TYPES.LARGE_OUTSTANDING]: 'Customers (Top Defaulters)',
});

const HIGH_WAADA_DAYS = 15;
const HIGH_SUSPENSE_DAYS = 90;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const ALERT_INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const ALERT_CONTROL_RE = /[\u0000-\u001F\u007F]/g;

function normalizeAlertDigits(value) {
  return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function cleanAlertText(value) {
  if (typeof value !== 'string') return '';
  return normalizeAlertDigits(value)
    .replace(ALERT_INVISIBLE_RE, '')
    .replace(ALERT_CONTROL_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Numbers arrive as numbers or as operator-typed strings. Urdu/Arabic
// digits, thousands separators and an "Rs." prefix are read; booleans,
// arrays and objects are never coerced (true must not become Rs. 1 or
// a 1-day threshold that alerts on everything).
function asFiniteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = normalizeAlertDigits(value)
    .replace(ALERT_INVISIBLE_RE, '')
    .replace(ALERT_CONTROL_RE, '')
    .trim()
    .replace(/^rs\.?\s*/i, '')
    .replace(/[,\u066C\s]/g, '');
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

// Strict YYYY-MM-DD calendar-date check (no timezones, no rollover:
// 2026-02-30 is not a date, and neither is 2026-13-01). Urdu/Arabic
// digits and invisible wrapping are normalised first, so a date typed
// on an Urdu keyboard is the same date. Datetime-shaped values are
// read by their date part only where allowDateTime is set (promise /
// today inputs); the exported check stays date-only, and an
// impossible time (99:99) is never a date.
function normalizeAlertDate(value, allowDateTime) {
  if (typeof value !== 'string') return null;
  const cleaned = normalizeAlertDigits(value)
    .replace(ALERT_INVISIBLE_RE, '')
    .replace(ALERT_CONTROL_RE, '')
    .trim();
  const match = allowDateTime
    ? /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(cleaned)
    : /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) return null;
  if (match[4] !== undefined) {
    if (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] || 0) > 59) return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const built = new Date(Date.UTC(year, month - 1, day));
  const valid =
    built.getUTCFullYear() === year &&
    built.getUTCMonth() === month - 1 &&
    built.getUTCDate() === day;
  return valid ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export function isValidAlertDate(dateStr) {
  return normalizeAlertDate(dateStr, false) !== null;
}

function alertDateParts(dateStr) {
  const normalized = normalizeAlertDate(dateStr, true);
  if (!normalized) return null;
  const [year, month, day] = normalized.split('-').map(Number);
  return { year, month, day };
}

// Whole UTC calendar days between two valid dates (later minus
// earlier); null when either date is invalid.
function alertDaysBetween(earlierStr, laterStr) {
  const earlier = alertDateParts(earlierStr);
  const later = alertDateParts(laterStr);
  if (!earlier || !later) return null;
  const earlierMs = Date.UTC(earlier.year, earlier.month - 1, earlier.day);
  const laterMs = Date.UTC(later.year, later.month - 1, later.day);
  return Math.round((laterMs - earlierMs) / 86400000);
}

// Whole days a promise is overdue as of today: 0 when due today or
// in the future, null for an invalid promiseDate.
export function alertWaadaOverdueDays(promiseDate, today) {
  const days = alertDaysBetween(promiseDate, today);
  if (days === null) return null;
  return Math.max(0, days);
}

// Normalise operator thresholds. A missing, non-numeric, fractional
// (for day counts), or non-positive value falls back to the default
// for that threshold — a zero or negative threshold would alert on
// every record, so it is never accepted. Returns a fresh object.
export function normalizeAlertThresholds(input) {
  const source = isPlainObject(input) ? input : {};
  const days = (value, fallback) => {
    const n = asFiniteNumber(value);
    if (n === null || n < 1) return fallback;
    return Math.max(1, Math.floor(n));
  };
  const amount = (value, fallback) => {
    const n = asFiniteNumber(value);
    if (n === null || n < 1) return fallback;
    return Math.max(1, Math.round(n));
  };
  return {
    waadaOverdueDays: days(source.waadaOverdueDays, DEFAULT_ALERT_THRESHOLDS.waadaOverdueDays),
    suspenseUnclaimedDays: days(source.suspenseUnclaimedDays, DEFAULT_ALERT_THRESHOLDS.suspenseUnclaimedDays),
    largeOutstandingAmount: amount(source.largeOutstandingAmount, DEFAULT_ALERT_THRESHOLDS.largeOutstandingAmount),
  };
}

function asText(value, fallback = '—') {
  // Control/bidi/invisible forge marks are stripped so a stored name
  // cannot spoof another customer in the inbox row.
  const cleaned = cleanAlertText(value);
  return cleaned || fallback;
}

// Identity text for ids: numeric ids keep their identity (never the
// shared 'unknown'), and padding/case/invisible variants of one id are
// the same alert, so clearing it once clears every variant.
function alertIdText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return '';
  return cleanAlertText(value).toLowerCase();
}

function alertDisplayId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return cleanAlertText(value) || 'unknown';
}

// A blank id must not make distinct customers share one clearable
// alert id: fall back to a name/metric key so each stays separate.
function buildAlertId(prefix, rawId, fallbackKey) {
  const id = alertIdText(rawId);
  if (id) return `${prefix}:${id}`;
  const key = cleanAlertText(fallbackKey).toLowerCase().replace(/\s+/g, '-');
  return key && key !== '—' ? `${prefix}:unknown-${key}` : `${prefix}:unknown`;
}

function truthyFlag(value) {
  if (value === true) return true;
  if (typeof value === 'number') return value > 0;
  if (typeof value === 'string') {
    return ['true', 'yes', 'y', '1', 'on'].includes(cleanAlertText(value).toLowerCase());
  }
  return false;
}

function statusText(item, fields) {
  for (const field of fields) {
    const cleaned = cleanAlertText(item[field]).toLowerCase();
    if (cleaned) return cleaned;
  }
  return '';
}

// Archived/deleted customers are history, not alerts (the caller
// already skips archived rows; spellings it would miss are caught
// here). Disconnected/inactive customers still owe money and alert.
function isArchivedAlertItem(item) {
  if (truthyFlag(item.archived) || truthyFlag(item.isArchived)) return true;
  if (truthyFlag(item.deleted) || truthyFlag(item.isDeleted)) return true;
  return ['archived', 'deleted'].includes(
    statusText(item, ['status', 'customerStatus', 'serviceStatus']),
  );
}

function isAlertOptedOut(item) {
  return (
    truthyFlag(item.doNotAlert) ||
    truthyFlag(item.alertsOptOut) ||
    truthyFlag(item.alertOptOut) ||
    truthyFlag(item.optOutOfAlerts) ||
    truthyFlag(item.mutedAlerts)
  );
}

function isWaadaResolved(item) {
  if (truthyFlag(item.fulfilled) || truthyFlag(item.paid) || truthyFlag(item.cancelled) || truthyFlag(item.canceled)) return true;
  return ['fulfilled', 'paid', 'settled', 'cancelled', 'canceled', 'completed', 'closed', 'done'].includes(
    statusText(item, ['promiseStatus', 'waadaStatus', 'status']),
  );
}

function isSuspenseResolved(item) {
  if (truthyFlag(item.claimed) || truthyFlag(item.isClaimed) || truthyFlag(item.resolved) || truthyFlag(item.refunded)) return true;
  return ['claimed', 'resolved', 'closed', 'refunded', 'settled', 'paid'].includes(
    statusText(item, ['suspenseStatus', 'status']),
  );
}

// Legacy single-object lists read as a one-item list.
function alertItemList(value) {
  if (Array.isArray(value)) return value;
  return isPlainObject(value) ? [value] : [];
}

// Cleared ids arrive as an array, a legacy single string, or a Set;
// padding/case/invisible variants match the canonical alert id.
function clearedAlertIdSet(value) {
  const raw = Array.isArray(value) || value instanceof Set
    ? [...value]
    : typeof value === 'string' && value.trim()
      ? [value]
      : [];
  const set = new Set();
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const cleaned = cleanAlertText(entry).toLowerCase();
    if (cleaned) set.add(cleaned);
  }
  return set;
}

function asPositiveAmount(value) {
  const n = asFiniteNumber(value);
  if (n === null || n <= 0) return null;
  const rounded = Math.round(n);
  return rounded > 0 ? rounded : null;
}

function escapeAlertHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAlertAmount(amount) {
  return `Rs. ${amount.toLocaleString('en-PK')}`;
}

function severityRank(severity) {
  return severity === ALERT_SEVERITIES.HIGH ? 0 : 1;
}

function compareAlerts(a, b) {
  if (severityRank(a.severity) !== severityRank(b.severity)) {
    return severityRank(a.severity) - severityRank(b.severity);
  }
  if (b.metricValue !== a.metricValue) return b.metricValue - a.metricValue;
  const nameCmp = a.title.localeCompare(b.title);
  if (nameCmp !== 0) return nameCmp;
  return a.id.localeCompare(b.id);
}

// Build the inbox. `clearedIds` is the caller's UI-only set of alert
// ids the operator has cleared; cleared alerts are reported in
// `cleared`, not dropped silently, so the UI can offer to restore
// them. Inputs are never mutated.
export function buildAlertsInbox({
  today,
  thresholds,
  waadaItems,
  suspenseItems,
  outstandingItems,
  clearedIds,
} = {}) {
  const normalizedThresholds = normalizeAlertThresholds(thresholds);
  const normalizedToday = normalizeAlertDate(today, true);
  if (!normalizedToday) {
    return {
      valid: false,
      reason: 'invalid-today',
      today: typeof today === 'string' ? today : '',
      thresholds: normalizedThresholds,
      alerts: [],
      cleared: [],
      summary: { total: 0, high: 0, medium: 0, clearedCount: 0, byType: {} },
    };
  }
  const clearedSet = clearedAlertIdSet(clearedIds);
  const candidates = [];

  for (const item of alertItemList(waadaItems)) {
    if (!isPlainObject(item)) continue;
    if (isArchivedAlertItem(item) || isAlertOptedOut(item) || isWaadaResolved(item)) continue;
    const daysOverdue = alertWaadaOverdueDays(item.promiseDate, normalizedToday);
    if (daysOverdue === null || daysOverdue < normalizedThresholds.waadaOverdueDays) continue;
    const amount = asPositiveAmount(item.amount);
    const title = asText(item.customerName);
    candidates.push({ amount, alert: {
      id: buildAlertId('waada', item.customerId, title !== '—' ? title : normalizeAlertDate(item.promiseDate, true)),
      type: ALERT_TYPES.WAADA_OVERDUE,
      severity: daysOverdue >= HIGH_WAADA_DAYS ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.MEDIUM,
      title,
      detail:
        `Waada promise dated ${normalizeAlertDate(item.promiseDate, true)} is ${daysOverdue} day${daysOverdue === 1 ? '' : 's'} overdue` +
        (amount !== null ? ` · ${formatAlertAmount(amount)} promised` : ''),
      thresholdText: `Threshold: Waada overdue ${normalizedThresholds.waadaOverdueDays} days or more`,
      actionScreen: ALERT_ACTION_SCREENS[ALERT_TYPES.WAADA_OVERDUE],
      metricLabel: 'days overdue',
      metricValue: daysOverdue,
    } });
  }

  for (const item of alertItemList(suspenseItems)) {
    if (!isPlainObject(item)) continue;
    if (isArchivedAlertItem(item) || isAlertOptedOut(item) || isSuspenseResolved(item)) continue;
    const ageDays = asFiniteNumber(item.ageDays);
    if (ageDays === null || Math.floor(ageDays) < normalizedThresholds.suspenseUnclaimedDays) continue;
    const amount = asPositiveAmount(item.amount);
    const age = Math.floor(ageDays);
    candidates.push({ amount, alert: {
      id: buildAlertId('suspense', item.suspenseId, `${age}-${amount || 0}`),
      type: ALERT_TYPES.SUSPENSE_UNCLAIMED,
      severity: age >= HIGH_SUSPENSE_DAYS ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.MEDIUM,
      title: `Suspense ${alertDisplayId(item.suspenseId)}`,
      detail:
        `Unclaimed for ${age} day${age === 1 ? '' : 's'}` +
        (amount !== null ? ` · ${formatAlertAmount(amount)} unclaimed` : ''),
      thresholdText: `Threshold: suspense unclaimed ${normalizedThresholds.suspenseUnclaimedDays} days or more`,
      actionScreen: ALERT_ACTION_SCREENS[ALERT_TYPES.SUSPENSE_UNCLAIMED],
      metricLabel: 'days unclaimed',
      metricValue: age,
    } });
  }

  for (const item of alertItemList(outstandingItems)) {
    if (!isPlainObject(item)) continue;
    if (isArchivedAlertItem(item) || isAlertOptedOut(item)) continue;
    const amount = asPositiveAmount(item.amount);
    if (amount === null || amount < normalizedThresholds.largeOutstandingAmount) continue;
    const title = asText(item.customerName);
    candidates.push({ amount, alert: {
      id: buildAlertId('outstanding', item.customerId, title !== '—' ? title : String(amount)),
      type: ALERT_TYPES.LARGE_OUTSTANDING,
      severity: amount >= 2 * normalizedThresholds.largeOutstandingAmount ? ALERT_SEVERITIES.HIGH : ALERT_SEVERITIES.MEDIUM,
      title,
      detail: `${formatAlertAmount(amount)} outstanding in a single balance`,
      thresholdText: `Threshold: single outstanding ${formatAlertAmount(normalizedThresholds.largeOutstandingAmount)} or more`,
      actionScreen: ALERT_ACTION_SCREENS[ALERT_TYPES.LARGE_OUTSTANDING],
      metricLabel: 'outstanding',
      metricValue: amount,
    } });
  }

  // One alert per record: duplicated rows (double-submit, merged
  // lists) collapse to the worst reading instead of double-counting
  // the summary and clearing in pairs.
  const byId = new Map();
  for (const candidate of candidates) {
    const existing = byId.get(candidate.alert.id);
    if (!existing) { byId.set(candidate.alert.id, candidate); continue; }
    const better =
      candidate.alert.metricValue > existing.alert.metricValue ||
      (candidate.alert.metricValue === existing.alert.metricValue &&
        ((candidate.amount || 0) > (existing.amount || 0) ||
          ((candidate.amount || 0) === (existing.amount || 0) &&
            existing.alert.title === '—' && candidate.alert.title !== '—')));
    if (better) byId.set(candidate.alert.id, candidate);
  }
  const all = [...byId.values()].map((candidate) => candidate.alert);
  all.sort(compareAlerts);
  const alerts = [];
  const cleared = [];
  for (const alert of all) {
    if (clearedSet.has(alert.id)) cleared.push(alert);
    else alerts.push(alert);
  }
  const byType = {};
  for (const alert of alerts) byType[alert.type] = (byType[alert.type] || 0) + 1;
  return {
    valid: true,
    reason: null,
    today: normalizedToday,
    thresholds: normalizedThresholds,
    alerts,
    cleared,
    summary: {
      total: alerts.length,
      high: alerts.filter((a) => a.severity === ALERT_SEVERITIES.HIGH).length,
      medium: alerts.filter((a) => a.severity === ALERT_SEVERITIES.MEDIUM).length,
      clearedCount: cleared.length,
      byType,
    },
  };
}

// A hand-built or partially stored view must never crash the inbox:
// missing summary/alerts read as empty, counts derive from the rows.
function safeAlertCounts(view) {
  const alerts = Array.isArray(view.alerts) ? view.alerts.filter(isPlainObject) : [];
  const summary = isPlainObject(view.summary) ? view.summary : {};
  const count = (value, fallback) => {
    const n = asFiniteNumber(value);
    return n === null || n < 0 ? fallback : Math.floor(n);
  };
  return {
    alerts,
    total: count(summary.total, alerts.length),
    high: count(summary.high, alerts.filter((a) => a.severity === ALERT_SEVERITIES.HIGH).length),
    clearedCount: count(summary.clearedCount, Array.isArray(view.cleared) ? view.cleared.length : 0),
  };
}

export function alertsInboxSummaryText(view) {
  if (!isPlainObject(view) || !view.valid) return 'Alerts unavailable';
  const counts = safeAlertCounts(view);
  if (counts.total === 0) {
    return counts.clearedCount > 0
      ? `No open alerts · ${counts.clearedCount} cleared`
      : 'No open alerts';
  }
  const highPart = counts.high > 0 ? ` · ${counts.high} high` : '';
  const clearedPart = counts.clearedCount > 0 ? ` · ${counts.clearedCount} cleared` : '';
  return `${counts.total} alert${counts.total === 1 ? '' : 's'}${highPart}${clearedPart}`;
}

export function alertsInboxHtml(view) {
  if (!isPlainObject(view) || !view.valid) {
    return '<p class="empty-state">Alerts unavailable — the inbox needs a valid today date.</p>';
  }
  const alerts = safeAlertCounts(view).alerts;
  if (alerts.length === 0) {
    return '<p class="empty-state">No open alerts at the current thresholds. Clearing an alert never clears its record — use Restore cleared to bring cleared alerts back.</p>';
  }
  const rows = alerts.map((alert) => {
    const badge = alert.severity === ALERT_SEVERITIES.HIGH ? '🔴 High' : '🟡 Medium';
    const type = cleanAlertText(alert.type) || 'alert';
    const id = cleanAlertText(alert.id);
    const actionScreen = cleanAlertText(alert.actionScreen);
    return `<li class="alerts-inbox-row" data-alert-type="${escapeAlertHtml(type)}">` +
      `<div><strong>${escapeAlertHtml(asText(alert.title))}</strong> <span>${escapeAlertHtml(badge)}</span></div>` +
      `<div>${escapeAlertHtml(cleanAlertText(alert.detail))}</div>` +
      `<div>${escapeAlertHtml(cleanAlertText(alert.thresholdText))} · Action screen: ${escapeAlertHtml(actionScreen)}</div>` +
      `<div><button type="button" class="secondary-button btn-sm alerts-inbox-action-btn" data-alert-action="${escapeAlertHtml(type)}" data-alert-id="${escapeAlertHtml(id)}">Open ${escapeAlertHtml(actionScreen)}</button> ` +
      `<button type="button" class="secondary-button btn-sm alerts-inbox-clear-btn" data-alert-id="${escapeAlertHtml(id)}">Clear alert</button></div>` +
      `</li>`;
  }).join('');
  return `<p>${escapeAlertHtml(alertsInboxSummaryText(view))} — highest risk first. An alert changes nothing by itself; open its action screen to act.</p><ul class="alerts-inbox-list">${rows}</ul>`;
}
