/**
 * reminder-queue.js - WhatsApp Reminder Queue & Promise-to-Pay (Wada) Follow-up Suite
 *
 * Implements GitHub Issue #222 (P1 grok-review):
 * 1. Configurable reminder stages (default: 2 days before due date, on due date, +3, +7, +15 days).
 * 2. "Reminders Today" queue:
 *    - Automatically identifies customers with outstanding dues matching reminder stage rules for today in PKT.
 *    - Sequential queue traversal: Next, Previous, Skip navigation with queue progress badge (e.g. "Customer 2 of 10").
 *    - 1-tap WhatsApp dispatch with bilingual prefilled message (Urdu & English) and normalized 923xx mobile links.
 *    - Automatic dispatch auditing: records "reminded on <date>, stage N" into persistent history.
 *    - Safe offline-first architecture: no automated messaging without explicit operator tap.
 * 3. Promise-to-Pay ("Wada") Follow-up List:
 *    - Tracks customer payment commitments (date, amount, note, status).
 *    - Categorizes promises for today, broken/overdue wada follow-ups, upcoming, and fulfilled.
 *    - Automatic fulfillment sync when payments are recorded.
 *    - 1-tap WhatsApp follow-up reminder and 1-tap Quick Collect handoff.
 * 4. Customer profile integration:
 *    - History of sent reminders and active/past promises visible directly on subscriber card.
 * 5. Full JSON backup & restore compatibility with registered storage keys.
 */

import {
  calculatePaymentAllocations,
  formatPKR,
  derivedBillStatus,
  whatsappPhoneFor
} from './core.js';
import {
  formatWhatsAppUrl,
  normalizePakistaniWhatsAppPhone,
  buildPaymentReminderMessage,
  escapeHtml
} from './form-validation.js';
import { getWaadaTier, WAADA_TIERS, waadaTemplateIdForTier } from './waada-queue.js';
import { vacationHoldState } from './pause-billing.js';
import { hasFutureWaada } from './mikrotik-generator.js';
import { getWaTemplates, renderWaTemplateFor, renderCustomWaTemplate } from './whatsapp-templates.js';
import { contactedToday } from './contact-cooldown-tracker.js';
import { classifyCustomerDefaulter } from './defaulter-risk-segment.js';
import { buildFaultSuppressedCustomerIds } from './fix-and-collect-bridge.js';
import { isShielded } from './suspension-shield.js';
// Batch29 Dashboard: ONE canonical wada bucket (wada-stats.js) for the
// stats strip, the bucket lists and this follow-up list — a status
// synonym or a date-less row can no longer count two ways.
import {
  wadaPromiseBucket, wadaPromiseOutcome, wadaOriginalPromisedDate,
  wadaRescheduleInfo, wadaPktDate, wadaPromisedAmount
} from './wada-stats.js';


// Dues reminder/waada/risk re-audit: stored dates/amounts/ids may carry
// Urdu/Arabic/fullwidth digits, bidi marks, lakh grouping or Arabic
// separators; placeholder ids never identify a customer; gone records
// are history. Helpers are local so no new import cycle appears.
const foldDigits = (v) => String(v).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[０-９]/g, (d) => d.charCodeAt(0) - 0xff10);
const cleanText = (v) => (typeof v === 'string' ? foldDigits(v).replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');
const canonicalId = (v) => cleanText(typeof v === 'number' && Number.isFinite(v) ? String(v) : v).toLowerCase().replace(/[\s_]+/g, '-');
const isPlaceholderId = (v) => ['', '-', '--', 'n/a', 'na', 'null', 'none', 'unknown', 'undefined', '0'].includes(canonicalId(v).replace(/[.!]+$/, ''));
const flagOn = (v) => v === true || v === 1 || (typeof v === 'string' && ['true', 'yes', 'y', 'on', '1'].includes(cleanText(v).toLowerCase()));
const flagOff = (v) => v === false || v === 0 || (typeof v === 'string' && ['false', 'no', 'n', 'off', '0'].includes(cleanText(v).toLowerCase()));
const isGoneRecord = (o) => {
  if (!o || typeof o !== 'object') return false;
  try {
    if (flagOn(o.deleted) || flagOn(o.cancelled) || flagOn(o.canceled) || flagOn(o.archived) || flagOn(o.voided) || flagOn(o.isDeleted) || flagOn(o.optOut) || flagOn(o.optedOut)) return true;
    // Both fields are read: a placeholder/active status must never hide
    // a deleted state behind it (and the reverse).
    const gone = ['deleted', 'cancelled', 'canceled', 'archived', 'voided', 'void', 'disconnected', 'removed', 'inactive', 'opt-out', 'optout'];
    return [o.status, o.state].some((v) => gone.includes(cleanText(v).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!]+$/, '')));
  } catch { return false; }
};
// Plain/lakh/Arabic-separator amount in rupees, or null. Booleans,
// hex/exponents and sub-paisa figures are never money.
const parseAmount = (v) => {
  let n = null;
  if (typeof v === 'number' && Number.isFinite(v)) n = v;
  else if (typeof v === 'string') {
    const s = foldDigits(cleanText(v)).replace(/٬/g, ',').replace(/٫/g, '.').replace(/,/g, '').replace(/^(?:rs\.?|pkr)\s*/i, '');
    if (/^[+-]?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(s)) n = Number(s);
  }
  if (n === null) return null;
  const cents = Math.round(n * 100);
  return Math.abs(n * 100 - cents) > 1e-6 ? null : cents / 100;
};
const safeGet = (o, k) => { try { return o?.[k]; } catch { return undefined; } };
// Re-audit 2: slash/dot dates, placeholder labels and canonical ids in
// the escalation / prelock / history / promise surfaces below.
const canonicalDate = (v) => { const p = parseDateParts(typeof v === 'string' ? v : ''); return p ? `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}` : ''; };
const canonicalMonth = (v) => { const s = cleanText(v).replace(/[/.]/g, '-'); const m = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.exec(s); return m && Number(m[1]) >= 1 ? `${m[1]}-${m[2]}` : ''; };
const cleanLabel = (v, fallback) => { const s = cleanText(v); return s && !isPlaceholderId(s) && !isPlaceholderId(s.split(' ')[0]) ? s : fallback; };
const naturalIdCompare = (a, b) => canonicalId(a).localeCompare(canonicalId(b), undefined, { numeric: true });
const wholeNumberOrNull = (v) => { const s = cleanText(typeof v === 'number' && Number.isFinite(v) ? String(v) : v); return /^-?\d+$/.test(s) ? Number(s) : null; };

export const PAKISTAN_TIME_ZONE = 'Asia/Karachi';
export const REMINDER_STAGES_SETTINGS_KEY = 'shahdara_reminder_stages_v1';
export const REMINDER_HISTORY_STORAGE_KEY = 'shahdara_reminder_history_v1';
export const COLLECTION_PROMISES_STORAGE_KEY = 'shahdara_collection_promises_v1';

export const DEFAULT_REMINDER_STAGES = Object.freeze([
  {
    id: 'pre_due',
    label: 'Before Due Date',
    offsetDays: -2,
    template: 'due',
    enabled: true,
    description: '2 days before due date (e.g. 3rd of month)'
  },
  {
    id: 'on_due',
    label: 'On Due Date',
    offsetDays: 0,
    template: 'due',
    enabled: true,
    description: 'On due date (e.g. 5th of month)'
  },
  {
    id: 'overdue_3',
    label: 'Overdue +3 Days',
    offsetDays: 3,
    template: 'overdue',
    enabled: true,
    description: '3 days after due date (e.g. 8th of month)'
  },
  {
    id: 'overdue_7',
    label: 'Overdue +7 Days',
    offsetDays: 7,
    template: 'overdue',
    enabled: true,
    description: '7 days after due date (e.g. 12th of month)'
  },
  {
    id: 'overdue_15',
    label: 'Overdue +15 Days (Disconnection Warning)',
    offsetDays: 15,
    template: 'disconnection',
    enabled: true,
    description: '15 days after due date (e.g. 20th of month)'
  }
]);

/**
 * Returns today's date formatted as YYYY-MM-DD in Pakistan Standard Time (Asia/Karachi).
 * @param {Date|string|number} [date]
 * @returns {string} YYYY-MM-DD
 */
export function getTodayDateString(date = new Date()) {
  try {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) throw new Error('Invalid date');
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: PAKISTAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = Object.fromEntries(
      formatter.formatToParts(d).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

/**
 * Parses YYYY-MM-DD into numeric year, month, day components.
 * @param {string} dateStr
 * @returns {{ year: number, month: number, day: number }|null}
 */
export function parseDateParts(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})[-/.](\d{2})[-/.](\d{2})$/.exec(cleanText(dateStr));
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  // Real calendar only: 2026-02-31 and year 0000 are refused, never
  // rolled into March or treated as a reminder day.
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return null;
  return { year, month, day };
}

/**
 * Calculates calendar day difference (dateStrA - dateStrB).
 * Positive if dateStrA is later than dateStrB; negative if earlier.
 * Safe across month and year boundaries.
 *
 * @param {string} dateStrA
 * @param {string} dateStrB
 * @returns {number}
 */
export function calendarDaysDifference(dateStrA, dateStrB) {
  const pA = parseDateParts(dateStrA);
  const pB = parseDateParts(dateStrB);
  if (!pA || !pB) return 0;
  const utcA = Date.UTC(pA.year, pA.month - 1, pA.day);
  const utcB = Date.UTC(pB.year, pB.month - 1, pB.day);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.round((utcA - utcB) / MS_PER_DAY);
}

/**
 * Formats a date string (YYYY-MM-DD) into readable human-friendly text.
 * @param {string} dateStr
 * @returns {string}
 */
export function formatDisplayDate(dateStr) {
  const parts = parseDateParts(dateStr);
  // A date-shaped but impossible value (2026-13-40) prints nothing;
  // a non-date label echoes as before.
  if (!parts) return typeof dateStr === 'string' && /^\d{4}[-/.]\d{2}[-/.]\d{2}/.test(cleanText(dateStr)) ? '' : (typeof dateStr === 'string' ? dateStr : '');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parts.day} ${monthNames[parts.month - 1]} ${parts.year}`;
}

/**
 * Retrieves configured reminder stages from storage or returns defaults.
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
// Stored stages are operator data: duplicate ids keep the first row,
// offsets are whole days within a sane window, 'false' means disabled,
// and a placeholder label never reaches the queue.
const sanitizeStages = (stages) => {
  const seen = new Set();
  const clean = [];
  for (const s of Array.isArray(stages) ? stages : []) {
    if (!s || typeof s !== 'object') continue;
    const rawId = safeGet(s, 'id');
    const id = typeof rawId === 'string' ? rawId.trim() : (typeof rawId === 'number' && Number.isFinite(rawId) ? String(rawId) : '');
    if (!id || isPlaceholderId(id) || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    const rawOffset = safeGet(s, 'offsetDays');
    const offset = typeof rawOffset === 'number' && Number.isInteger(rawOffset) ? rawOffset
      : (typeof rawOffset === 'string' && /^-?\d+$/.test(cleanText(rawOffset)) ? Number(cleanText(rawOffset)) : 0);
    const label = cleanText(safeGet(s, 'label'));
    // Extra stored fields ride along untouched; only the dangerous
    // fields are normalised.
    const copy = {};
    for (const k of Object.keys(s)) { const v = safeGet(s, k); if (v !== undefined) copy[k] = v; }
    clean.push({
      ...copy,
      id,
      label: label && !isPlaceholderId(label) ? safeGet(s, 'label') : 'Reminder Stage',
      offsetDays: Math.max(-31, Math.min(60, offset)),
      template: cleanText(safeGet(s, 'template')) ? safeGet(s, 'template') : 'due',
      enabled: flagOff(safeGet(s, 'enabled')) ? false : (safeGet(s, 'enabled') ?? true),
      description: typeof safeGet(s, 'description') === 'string' ? s.description : ''
    });
  }
  return clean;
};

export function getReminderStagesSettings(storage = null) {
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.getItem !== 'function') {
    return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
  }
  try {
    const raw = targetStorage.getItem(REMINDER_STAGES_SETTINGS_KEY);
    if (!raw) return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
    const parsed = JSON.parse(raw);
    const clean = sanitizeStages(parsed);
    if (clean.length === 0) {
      return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
    }
    return clean;
  } catch {
    return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
  }
}

/**
 * Saves reminder stages configuration to storage.
 * @param {Array<Object>} stages
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
export function saveReminderStagesSettings(stages, storage = null) {
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!Array.isArray(stages) || stages.length === 0) {
    return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
  }
  const withIds = stages.map(s => (s && typeof s === 'object' && cleanText(safeGet(s, 'id'))
    ? s : { ...(s && typeof s === 'object' ? s : {}), id: 'stage_' + Math.random().toString(36).slice(2, 6) }));
  const clean = sanitizeStages(withIds);
  if (clean.length === 0) return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
  if (targetStorage && typeof targetStorage.setItem === 'function') {
    try {
      targetStorage.setItem(REMINDER_STAGES_SETTINGS_KEY, JSON.stringify(clean));
    } catch {}
  }
  return clean;
}

/**
 * Resets reminder stages configuration to defaults.
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
export function resetReminderStagesSettings(storage = null) {
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (targetStorage && typeof targetStorage.removeItem === 'function') {
    try {
      targetStorage.removeItem(REMINDER_STAGES_SETTINGS_KEY);
    } catch {}
  }
  return DEFAULT_REMINDER_STAGES.map(s => ({ ...s }));
}

/**
 * Determines customer due day (default 5th, or customDueDate clamped 1..28).
 * @param {Object} customer
 * @returns {number}
 */
export function calculateCustomerDueDay(customer) {
  if (!customer || typeof customer !== 'object') return 5;
  const raw = safeGet(customer, 'customDueDate') ?? safeGet(customer, 'dueDay');
  // Whole day only: '7' in Urdu digits reads as 7, '7abc'/7.9/true
  // never silently become a due day.
  const num = typeof raw === 'number' && Number.isInteger(raw) ? raw
    : (typeof raw === 'string' && /^\d+$/.test(cleanText(raw)) ? Number(cleanText(raw)) : NaN);
  return num >= 1 && num <= 28 ? num : 5;
}

/**
 * Calculates the exact target due date (YYYY-MM-DD) for a customer in a specified month.
 * @param {Object} customer
 * @param {string} [monthStr] - YYYY-MM
 * @returns {{ dueDateString: string, dueDay: number, month: string }}
 */
export function calculateCustomerDueDate(customer, monthStr) {
  const foldedMonth = cleanText(monthStr);
  const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(foldedMonth);
  const targetMonth = monthMatch && Number(monthMatch[1]) >= 1
    ? foldedMonth
    : getTodayDateString().slice(0, 7);

  const dueDay = calculateCustomerDueDay(customer);
  const dueDayPadded = String(dueDay).padStart(2, '0');
  const dueDateString = `${targetMonth}-${dueDayPadded}`;

  return {
    dueDateString,
    dueDay,
    month: targetMonth
  };
}

/**
 * Checks whether a customer has received a reminder for a specific stage in a billing month.
 *
 * @param {string|Object} customerOrId
 * @param {string} stageId
 * @param {string} targetMonth - YYYY-MM
 * @param {Storage|object} [storage]
 * @param {Array<Object>} [historyList]
 * @param {string} [todayStr]
 * @returns {{ sent: boolean, record: Object|null, sentToday: boolean, sentPriorDate: boolean }}
 */
export function getCustomerStageDispatchStatus(customerOrId, stageId, targetMonth, storage = null, historyList = null, todayStr = getTodayDateString()) {
  if (!customerOrId || !stageId) {
    return { sent: false, record: null, sentToday: false, sentPriorDate: false };
  }
  const custId = canonicalId(typeof customerOrId === 'object' ? safeGet(customerOrId, 'id') : customerOrId);
  if (isPlaceholderId(custId)) return { sent: false, record: null, sentToday: false, sentPriorDate: false };
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const history = Array.isArray(historyList) ? historyList : getReminderHistory(targetStorage);

  // Check storage history
  const matchInHistory = history.find(r => r && typeof r === 'object' &&
    canonicalId(safeGet(r, 'customerId')) === custId &&
    cleanText(safeGet(r, 'stageId')) === cleanText(stageId) &&
    (cleanText(safeGet(r, 'month')) === cleanText(targetMonth) || cleanText(safeGet(r, 'date')).slice(0, 7) === cleanText(targetMonth))
  );

  if (matchInHistory) {
    const sentToday = matchInHistory.date === todayStr;
    const sentPriorDate = !sentToday && matchInHistory.date < todayStr;
    return { sent: true, record: matchInHistory, sentToday, sentPriorDate };
  }

  // Also check customer.reminders if customer object passed
  if (typeof customerOrId === 'object' && Array.isArray(customerOrId.reminders)) {
    const matchInCust = customerOrId.reminders.find(r => r && typeof r === 'object' &&
      cleanText(safeGet(r, 'stageId')) === cleanText(stageId) &&
      (cleanText(safeGet(r, 'month')) === cleanText(targetMonth) || cleanText(safeGet(r, 'date')).slice(0, 7) === cleanText(targetMonth))
    );
    if (matchInCust) {
      const sentToday = matchInCust.date === todayStr;
      const sentPriorDate = !sentToday && matchInCust.date < todayStr;
      return { sent: true, record: matchInCust, sentToday, sentPriorDate };
    }
  }

  return { sent: false, record: null, sentToday: false, sentPriorDate: false };
}

/**
 * Checks if a customer has any unpaid bills from months prior to currentMonth.
 *
 * @param {Object} customer
 * @param {string} currentMonth - YYYY-MM
 * @returns {boolean}
 */
export function hasUnpaidDuesFromPreviousMonths(customer, currentMonth) {
  if (!customer || typeof customer !== 'object') return false;
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  const current = cleanText(currentMonth).slice(0, 7);
  return bills.some(b => {
    if (!b || typeof b !== 'object' || isGoneRecord(b)) return false;
    const month = cleanText(safeGet(b, 'month')).slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month >= current) return false;
    const due = parseAmount(safeGet(b, 'dueAmount')) ?? 0;
    // A voided/cancelled payment never pays a bill down.
    const paid = (Array.isArray(safeGet(b, 'payments')) ? b.payments : [])
      .filter(p => p && typeof p === 'object' && !isGoneRecord(p))
      .reduce((sum, p) => sum + (parseAmount(safeGet(p, 'amount')) ?? 0), 0);
    return due > paid;
  });
}

/**
 * Evaluates whether a customer with dues matches an active reminder stage for a reference date.
 * Implements catch-up stages (Issue #284): if a stage passed and was not sent yet, matches the
 * latest passed stage with a clear label (e.g. "Stage +7 (2 days late)").
 *
 * @param {Object} customer
 * @param {number} balance
 * @param {string} [todayStr] - Reference date in YYYY-MM-DD (PKT)
 * @param {Array<Object>} [stages] - Configured reminder stages
 * @param {Object} [options={}] - Optional overrides ({ storage, history, requireExact })
 * @returns {{ matched: boolean, stage: Object|null, dueDateString: string, daysRelative: number, daysLate: number, isCatchUp: boolean, alreadyReminded: boolean, template: string }|null}
 */
export function getMatchingReminderStage(customer, balance, todayStr = getTodayDateString(), stages = null, options = {}) {
  const parsedBalance = parseAmount(balance);
  if (!customer || typeof customer !== 'object' || parsedBalance === null || parsedBalance <= 0) return null;
  balance = parsedBalance;

  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const activeStages = (Array.isArray(stages) ? sanitizeStages(stages) : getReminderStagesSettings(storage))
    .filter(s => s.enabled !== false);

  if (activeStages.length === 0) return null;

  const history = options.history || (storage ? getReminderHistory(storage) : null);
  const requireExact = options.requireExact === true;

  const currentMonth = todayStr.slice(0, 7);
  const dueInfo = calculateCustomerDueDate(customer, currentMonth);
  const daysRelative = calendarDaysDifference(todayStr, dueInfo.dueDateString);

  // If requireExact is true, preserve exact matching
  if (requireExact) {
    const exactStage = activeStages.find(s => Number(s.offsetDays) === daysRelative);
    if (exactStage) {
      return {
        matched: true,
        stage: exactStage,
        dueDateString: dueInfo.dueDateString,
        daysRelative,
        daysLate: 0,
        isCatchUp: false,
        alreadyReminded: false,
        template: exactStage.template || 'due'
      };
    }
    return null;
  }

  // Active stages sorted ascending by offsetDays (e.g. -2, 0, 3, 7, 15)
  const sortedStages = [...activeStages].sort((a, b) => Number(a.offsetDays) - Number(b.offsetDays));

  // Current month: stages that have passed as of today (offsetDays <= daysRelative)
  const passedStages = sortedStages.filter(s => Number(s.offsetDays) <= daysRelative);

  if (passedStages.length > 0) {
    // Check candidate stages in descending order (latest passed stage first)
    passedStages.sort((a, b) => Number(b.offsetDays) - Number(a.offsetDays));
    for (const stage of passedStages) {
      const status = getCustomerStageDispatchStatus(customer, stage.id, dueInfo.month, storage, history, todayStr);
      if (status.sentPriorDate) {
        // The latest due stage was already dispatched on a prior date in this cycle.
        // It does not need to be sent again, and earlier passed stages are superseded.
        break;
      }

      const daysLate = Math.max(0, daysRelative - Number(stage.offsetDays));
      const isCatchUp = daysLate > 0;
      const stageLabel = isCatchUp
        ? `${stage.label} (${daysLate} ${daysLate === 1 ? 'day' : 'days'} late)`
        : stage.label;

      return {
        matched: true,
        stage: {
          ...stage,
          label: stageLabel,
          originalLabel: stage.label
        },
        dueDateString: dueInfo.dueDateString,
        daysRelative,
        daysLate,
        isCatchUp,
        alreadyReminded: status.sentToday,
        template: stage.template || (daysRelative > 0 ? 'overdue' : 'due')
      };
    }
  }

  // Previous month boundary catch-up if today is early in month (daysRelative < 0)
  // ONLY if customer has unpaid balance spanning the previous month
  if (daysRelative < 0 && hasUnpaidDuesFromPreviousMonths(customer, currentMonth)) {
    const parts = parseDateParts(todayStr);
    if (parts) {
      let prevYear = parts.year;
      let prevMonthNum = parts.month - 1;
      if (prevMonthNum === 0) {
        prevMonthNum = 12;
        prevYear -= 1;
      }
      const prevMonthStr = `${prevYear}-${String(prevMonthNum).padStart(2, '0')}`;
      const prevDueInfo = calculateCustomerDueDate(customer, prevMonthStr);
      const prevDaysRelative = calendarDaysDifference(todayStr, prevDueInfo.dueDateString);

      if (prevDaysRelative > 0) {
        const prevPassedStages = sortedStages
          .filter(s => Number(s.offsetDays) <= prevDaysRelative)
          .sort((a, b) => Number(b.offsetDays) - Number(a.offsetDays));

        for (const stage of prevPassedStages) {
          const status = getCustomerStageDispatchStatus(customer, stage.id, prevDueInfo.month, storage, history, todayStr);
          if (status.sentPriorDate) {
            break;
          }

          const daysLate = Math.max(0, prevDaysRelative - Number(stage.offsetDays));
          const isCatchUp = daysLate > 0;
          const stageLabel = isCatchUp
            ? `${stage.label} (${daysLate} ${daysLate === 1 ? 'day' : 'days'} late)`
            : stage.label;

          return {
            matched: true,
            stage: {
              ...stage,
              label: stageLabel,
              originalLabel: stage.label
            },
            dueDateString: prevDueInfo.dueDateString,
            daysRelative: prevDaysRelative,
            daysLate,
            isCatchUp,
            alreadyReminded: status.sentToday,
            template: stage.template || 'overdue'
          };
        }
      }
    }
  }

  return null;
}

// ============================================================================
// SISP-38: Defaulter Grace Period Countdown & Suspension Readiness
// ============================================================================
//
// Calendar-day escalation for UNPAID customers (outstanding > 0), counted
// against the fixed monthly billing cycle (bills fall due on the 5th):
//   - days  5-10  -> 'grace'        (🟢 Grace)
//   - days 11-14  -> 'final-notice' (🟠 Final Notice)
//   - days 15+    -> 'lock-due'     (🔴 Lock Due) — only when the customer
//     has NO active Waada promise. An active promise (SISP-3 tier
//     'promised': a calendar-valid promiseDate on or after today) caps the
//     escalation at 'final-notice' and keeps the customer OUT of the
//     MikroTik suspension filter until the promise lapses.
// Before the 5th there is no escalation (null): the cycle has not started.
// Promise truth lives in waada-queue.js (getWaadaTier) — this section only
// reads it, never duplicates it. All functions are pure and take an
// injectable todayStr (YYYY-MM-DD) so tests never depend on the wall clock.

export const ESCALATION_STAGES = Object.freeze({
  GRACE: 'grace',
  FINAL_NOTICE: 'final-notice',
  LOCK_DUE: 'lock-due'
});

export const ESCALATION_GRACE_START_DAY = 5;
export const ESCALATION_FINAL_NOTICE_START_DAY = 11;
export const ESCALATION_LOCK_DUE_START_DAY = 15;

/**
 * Escalation state of one unpaid customer for a reference date.
 * @param {Object} customer - Customer record (promiseDate read via SISP-3).
 * @param {number} outstanding - Total unpaid balance (PKR); must be > 0.
 * @param {string} [todayStr] - Reference date YYYY-MM-DD (injectable).
 * @returns {{ stage: string, dayOfMonth: number, hasActiveWaada: boolean,
 *   promiseDate: string|null }|null} Null when the customer is not an
 *   unpaid defaulter in the escalation window (paid up, or before the 5th).
 */
export function getEscalationStage(customer, outstanding, todayStr = getTodayDateString()) {
  if (!customer || typeof customer !== 'object' || isGoneRecord(customer)) return null;
  // Owner rule (2026-10-29): free connections owe nothing, ever — they
  // never enter the grace / final-notice / lock-due escalation. Only a
  // real flag counts: the string 'false' is not a free connection.
  if (flagOn(safeGet(customer, 'isFreeConnection'))) return null;
  const amount = parseAmount(outstanding);
  if (amount === null || !(amount > 0)) return null;
  outstanding = amount;
  const parts = parseDateParts(todayStr);
  if (!parts) return null;
  todayStr = canonicalDate(todayStr);
  const dayOfMonth = parts.day;
  if (dayOfMonth < ESCALATION_GRACE_START_DAY) return null;

  const promiseDate = canonicalDate(safeGet(customer, 'promiseDate')) || null;
  // SISP-3 is the source of truth: tier 'promised' == valid promiseDate
  // on or after today (the customer is snoozed until the promise lapses).
  const hasActiveWaada = getWaadaTier(customer, outstanding, todayStr) === WAADA_TIERS.PROMISED;

  let stage;
  if (dayOfMonth >= ESCALATION_LOCK_DUE_START_DAY) {
    stage = hasActiveWaada ? ESCALATION_STAGES.FINAL_NOTICE : ESCALATION_STAGES.LOCK_DUE;
  } else if (dayOfMonth >= ESCALATION_FINAL_NOTICE_START_DAY) {
    stage = ESCALATION_STAGES.FINAL_NOTICE;
  } else {
    stage = ESCALATION_STAGES.GRACE;
  }
  return { stage, dayOfMonth, hasActiveWaada, promiseDate };
}

/** Badge label for an escalation stage, or null for an unknown stage. */
const normalizeEscalationStage = (stage) => cleanText(stage && typeof stage === 'object' ? safeGet(stage, 'stage') : stage).toLowerCase().replace(/[\s_]+/g, '-').replace(/[.!]+$/, '');
export function escalationBadgeLabel(stage) {
  stage = normalizeEscalationStage(stage);
  if (stage === ESCALATION_STAGES.GRACE) return '🟢 Grace';
  if (stage === ESCALATION_STAGES.FINAL_NOTICE) return '🟠 Final Notice';
  if (stage === ESCALATION_STAGES.LOCK_DUE) return '🔴 Lock Due';
  return null;
}

/** i18n key for an escalation stage badge label, or null. Batch10:
 * the card renders t(key); escalationBadgeLabel stays the English
 * print label so printed sheets never change language silently. */
export function escalationBadgeLabelKey(stage) {
  stage = normalizeEscalationStage(stage);
  if (stage === ESCALATION_STAGES.GRACE) return 'due_esc_grace';
  if (stage === ESCALATION_STAGES.FINAL_NOTICE) return 'due_esc_final';
  if (stage === ESCALATION_STAGES.LOCK_DUE) return 'due_esc_lock';
  return null;
}

/** CSS modifier class for an escalation stage badge. */
export function escalationBadgeClass(stage) {
  stage = normalizeEscalationStage(stage);
  if (stage === ESCALATION_STAGES.GRACE) return 'escalation-grace';
  if (stage === ESCALATION_STAGES.FINAL_NOTICE) return 'escalation-final';
  if (stage === ESCALATION_STAGES.LOCK_DUE) return 'escalation-lock';
  return '';
}

/**
 * True when the customer belongs in the SISP-38 "Lock Due (15th+)"
 * suspension filter for the reference date: unpaid, on/after the 15th,
 * and no active Waada promise.
 */
export function isLockDueCustomer(customer, outstanding, todayStr = getTodayDateString()) {
  // A placeholder id never identifies a customer to lock.
  if (!customer || typeof customer !== 'object' || isPlaceholderId(safeGet(customer, 'id'))) return false;
  const escalation = getEscalationStage(customer, outstanding, todayStr);
  return Boolean(escalation) && escalation.stage === ESCALATION_STAGES.LOCK_DUE;
}

/**
 * Filters queue entries ([{ customer, outstanding }]) down to the Lock Due
 * suspension set for the reference date. Input order is preserved.
 */
export function filterLockDueEntries(entries, todayStr = getTodayDateString()) {
  if (!Array.isArray(entries)) return [];
  return entries.filter(entry =>
    entry && isLockDueCustomer(safeGet(entry, 'customer'), safeGet(entry, 'outstanding'), todayStr));
}

// ============================================================================
// SISP-180: Final 24h Pre-Suspension WhatsApp Notice Queue
// ============================================================================
//
// The courtesy step BEFORE the SISP-38 MikroTik suspension script runs:
// every Lock Due (15th+) defaulter who would actually be locked gets one
// last polite WhatsApp notice with a 24-hour window. Like every dispatch
// in this app the notice is a wa.me DRAFT the operator taps open per
// customer — nothing is ever auto-sent.
//
// The candidate set is EXACTLY the SISP-38 Lock Due set (isLockDueCustomer
// above — never re-derived here), minus the same customers the suspension
// generator itself spares. All of those guards live behind the single
// predicate isPrelockNoticeEligible below so the exclusion rules stay in
// one auditable place.

/** whatsapp-templates.js catalogue id of the final pre-lock notice. */
export const PRELOCK_NOTICE_TEMPLATE_ID = 'finalPrelockNotice';

/**
 * The audit stage stamped into reminder history when a final pre-lock
 * notice is dispatched (recordReminderDispatched consumes this shape).
 */
export const PRELOCK_NOTICE_STAGE = Object.freeze({
  id: 'prelock_final_24h',
  label: 'Final Pre-Lock Notice (24h)'
});

/**
 * ONE eligibility predicate for the final pre-lock notice queue. Each
 * exclusion is its own clause, in order:
 *
 * 1. LOCK DUE SET — the customer must be in the exact SISP-38 Lock Due
 *    set for the reference date (isLockDueCustomer): outstanding > 0,
 *    on/after the 15th, and not a FREE connection (FREE connections owe
 *    nothing and never escalate — getEscalationStage returns null).
 *    That stage check already caps anyone with an active SISP-3 Waada
 *    (tier 'promised': a valid promiseDate on or after today) at
 *    Final Notice, so such customers never reach the clauses below.
 * 2. WAADA (lock-script rule) — defense in depth with the exact helper
 *    buildDefaulterLockScript applies: a strictly-future promiseDate
 *    spares the customer from the lock, so it also spares the notice.
 * 3. PAUSED / VACATION HOLD (lock-script rule) — the generator skips
 *    every customer whose vacationHoldState is not 'none' (active,
 *    scheduled, or expired-but-not-resumed): a hold is not a lock, and
 *    a held customer must never be told suspension is 24 hours away.
 *
 * 4. DO-NOT-SUSPEND SHIELD (SISP-148) — a customer under an active
 *    do-not-suspend shield (isShielded, suspension-shield.js: both
 *    shield fields recorded and valid, the until date on or after
 *    today) cannot be suspended, so the final notice must not go out
 *    either. A half-recorded shield is inert — a valid date without
 *    a valid reason, or a free-text reason the sanitizer drops,
 *    spares nobody. Every consumer funnels through this predicate,
 *    and the clause is pinned by tests/shield-prelock-pin.test.js
 *    (M2).
 *
 * @param {Object} customer - Customer record.
 * @param {number} outstanding - Total unpaid balance (PKR); must be > 0.
 * @param {string} [todayStr] - Reference date YYYY-MM-DD (injectable).
 * @returns {boolean}
 */
export function isPrelockNoticeEligible(customer, outstanding, todayStr = getTodayDateString()) {
  if (!customer || typeof customer !== 'object') return false;

  // Clause 1 — exact SISP-38 Lock Due set (covers FREE + active Waada).
  if (!isLockDueCustomer(customer, outstanding, todayStr)) return false;

  // Clause 2 — Waada guard, identical to buildDefaulterLockScript's.
  if (hasFutureWaada(customer, todayStr)) return false;

  // Clause 3 — vacation-hold guard, identical to buildDefaulterLockScript's
  // skippedPaused rule (any recorded hold state spares the customer).
  if (vacationHoldState(customer, todayStr) !== 'none') return false;

  // Clause 4 — DO-NOT-SUSPEND SHIELD (SISP-148): a shielded customer cannot
  // be suspended, so the final notice must not go out either.
  if (isShielded(customer, todayStr)) return false;

  return true;
}

/**
 * Oldest overdue days for a customer, computed EXACTLY as the Lock Due
 * surface (calculateTopDefaulters) computes them: for each bill with a
 * remaining allocation balance, the due date is bill.dueDate or the
 * 5th of the bill month; the result is the largest day count overdue.
 *
 * @param {Object} customer
 * @param {Object} allocations - Output of calculatePaymentAllocations.
 * @param {string} todayStr - YYYY-MM-DD.
 * @returns {number}
 */
export function getOldestOverdueDays(customer, allocations, todayStr = getTodayDateString()) {
  if (!customer || !allocations) return 0;
  let maxOverdueDays = 0;
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  const seenMonths = new Set();
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || isGoneRecord(bill)) continue;
    const month = canonicalMonth(safeGet(bill, 'month'));
    if (!month || seenMonths.has(month)) continue;
    seenMonths.add(month);
    let summary = null;
    try { summary = allocations.forMonth?.(safeGet(customer, 'id'), month); } catch { summary = null; }
    const balanceDueCents = wholeNumberOrNull(safeGet(summary, 'balanceDueCents'));
    if (!(balanceDueCents > 0)) continue;
    const dueYmd = canonicalDate(safeGet(bill, 'dueDate')) || `${month}-05`;
    const daysOverdue = Math.max(0, calendarDaysDifference(todayStr, dueYmd));
    if (daysOverdue > maxOverdueDays) maxOverdueDays = daysOverdue;
  }
  return maxOverdueDays;
}

/**
 * Total outstanding (PKR) for one customer as ONE allocation pass over
 * all of the customer's bills — the same total a Top Defaulters row
 * shows (per-bill balanceDueCents summed), not a single month's figure.
 *
 * @param {Object} customer
 * @param {Object} allocations - Output of calculatePaymentAllocations.
 * @returns {number} Outstanding in whole PKR (>= 0).
 */
export function getTotalOutstandingFromAllocations(customer, allocations) {
  if (!customer || !allocations) return 0;
  let totalCents = 0;
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  const seenMonths = new Set();
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || isGoneRecord(bill)) continue;
    const month = canonicalMonth(safeGet(bill, 'month'));
    // A duplicated month row counts once, never double.
    if (!month || seenMonths.has(month)) continue;
    seenMonths.add(month);
    let summary = null;
    try { summary = allocations.forMonth?.(safeGet(customer, 'id'), month); } catch { summary = null; }
    const balanceDueCents = wholeNumberOrNull(safeGet(summary, 'balanceDueCents'));
    if (balanceDueCents > 0) totalCents += balanceDueCents;
  }
  return Math.round(totalCents / 100);
}

/**
 * Renders the final pre-lock notice for one customer from the
 * whatsapp-templates.js catalogue (SISP-180 template), with the
 * customer's real outstanding as {totalDue}. Rendering never leaves a
 * raw placeholder behind (renderWaTemplate strips unknown tokens).
 *
 * @param {Object} customer
 * @param {number} outstanding - Total unpaid balance (PKR).
 * @param {Object} [options]
 * @param {Array} [options.templates] - Template list (defaults to stored).
 * @param {string} [options.variant='roman'] - 'roman' | 'urdu'.
 * @returns {string}
 */
export function buildPrelockNoticeMessage(customer, outstanding, options = {}) {
  const templates = Array.isArray(options.templates) ? options.templates : getWaTemplates(options.storage ?? null);
  const variant = options.variant === 'urdu' ? 'urdu' : 'roman';
  return renderWaTemplateFor(templates, PRELOCK_NOTICE_TEMPLATE_ID, customer, {
    totalDue: Math.max(0, parseAmount(outstanding) ?? 0),
    package: customer?.package ?? ''
  }, variant);
}

/**
 * Builds the final pre-lock notice queue for the reference date: the
 * eligible Lock Due set (isPrelockNoticeEligible), ranked like the
 * defaulter list (highest balance first, customer number tie-break).
 * Archived customers are excluded up front — the Lock Due surface
 * (calculateTopDefaulters) never lists them either. Each item carries
 * its ready-to-open wa.me draft; sending stays a per-customer tap.
 *
 * @param {Object} state - The ISP billing application state.
 * @param {Object} [options]
 * @param {string} [options.todayString] - YYYY-MM-DD (injectable).
 * @param {Storage|object} [options.storage] - For template lookup.
 * @param {Array} [options.templates] - Template list override.
 * @param {string} [options.variant='roman'] - 'roman' | 'urdu'.
 * @returns {{ date: string, queue: Array<Object>, totalCount: number, totalDuesPkr: number }}
 */
export function buildPrelockNoticeQueue(state, options = {}) {
  const todayStr = options.todayString || getTodayDateString();
  const templates = Array.isArray(options.templates) ? options.templates : getWaTemplates(options.storage ?? null);
  const variant = options.variant === 'urdu' ? 'urdu' : 'roman';
  const customers = Array.isArray(state?.customers) ? state.customers : [];

  let allocations = null;
  try {
    allocations = calculatePaymentAllocations(state);
  } catch {
    allocations = null;
  }

  const queue = [];
  let totalDuesPkr = 0;
  const seenCustomers = new Set();

  for (const c of customers) {
    if (!c || typeof c !== 'object' || isGoneRecord(c) || isPlaceholderId(safeGet(c, 'id'))) continue;
    const customerKey = canonicalId(safeGet(c, 'id'));
    if (seenCustomers.has(customerKey)) continue;
    seenCustomers.add(customerKey);

    const outstanding = allocations
      ? getTotalOutstandingFromAllocations(c, allocations)
      : getCustomerOutstandingDues(c, state, todayStr.slice(0, 7));
    if (!(outstanding > 0)) continue;
    if (!isPrelockNoticeEligible(c, outstanding, todayStr)) continue;

    const messageText = buildPrelockNoticeMessage(c, outstanding, { templates, variant });
    const wa = formatWhatsAppUrl(c.phone || '', messageText);

    totalDuesPkr += outstanding;
    queue.push({
      customer: c,
      customerId: c.id,
      customerNumber: wholeNumberOrNull(safeGet(c, 'customerNumber')),
      customerName: cleanLabel(safeGet(c, 'name'), 'Subscriber'),
      phone: cleanText(safeGet(c, 'phone')),
      normalizedPhone: wa.formattedPhone || cleanText(safeGet(c, 'phone')),
      validPhone: wa.validPhone,
      area: cleanLabel(safeGet(c, 'area'), '') || cleanLabel(safeGet(c, 'mohalla'), ''),
      balance: outstanding,
      daysOverdue: allocations ? getOldestOverdueDays(c, allocations, todayStr) : 0,
      templateId: PRELOCK_NOTICE_TEMPLATE_ID,
      variant,
      messageText,
      whatsappUrl: wa.url
    });
  }

  queue.sort((a, b) =>
    (b.balance - a.balance) ||
    ((a.customerNumber ?? Number.MAX_SAFE_INTEGER) - (b.customerNumber ?? Number.MAX_SAFE_INTEGER)) ||
    naturalIdCompare(a.customerId, b.customerId));

  return {
    date: todayStr,
    queue,
    totalCount: queue.length,
    totalDuesPkr
  };
}

/**
 * Retrieves the full reminder dispatch audit history from storage.
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
export function getReminderHistory(storage = null) {
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.getItem !== 'function') return [];
  try {
    const raw = targetStorage.getItem(REMINDER_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(r => r && typeof r === 'object') : [];
  } catch {
    return [];
  }
}

/**
 * Checks if a customer has already been reminded on dateStr for the given stageId.
 *
 * @param {string} customerId
 * @param {string} stageId
 * @param {string} dateStr
 * @param {Storage|object} [storage]
 * @returns {boolean}
 */
export function isCustomerRemindedToday(customerId, stageId, dateStr = getTodayDateString(), storage = null) {
  if (!customerId || isPlaceholderId(customerId)) return false;
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const history = getReminderHistory(targetStorage);
  const wantedDate = canonicalDate(dateStr) || cleanText(dateStr);
  return history.some(r =>
    canonicalId(safeGet(r, 'customerId')) === canonicalId(customerId) &&
    (canonicalDate(safeGet(r, 'date')) || cleanText(safeGet(r, 'date'))) === wantedDate &&
    (!stageId || cleanText(safeGet(r, 'stageId')) === cleanText(stageId))
  );
}

/**
 * Records an immutable reminder dispatch event into storage.
 *
 * @param {Object} params
 * @param {Object} params.customer
 * @param {Object} [params.stage]
 * @param {string} [params.templateType]
 * @param {string} [params.method='whatsapp'] - 'whatsapp' | 'copied' | 'printed'
 * @param {number} [params.dueAmount=0]
 * @param {string} [params.month]
 * @param {string} [params.dateStr]
 * @param {string} [params.customNote]
 * @param {Storage|object} [storage]
 * @returns {Object} Created audit record
 */
export function recordReminderDispatched({
  customer,
  stage = null,
  templateType = 'due',
  method = 'whatsapp',
  dueAmount = 0,
  month = '',
  dateStr = '',
  customNote = ''
} = {}, storage = null) {
  if (!customer || typeof customer !== 'object' || isPlaceholderId(safeGet(customer, 'id'))) {
    throw new Error('Customer required for recording reminder dispatch');
  }

  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const today = canonicalDate(dateStr) || getTodayDateString();
  const nowIso = new Date().toISOString();
  const stageId = stage?.id || (templateType === 'disconnection' ? 'overdue_15' : templateType === 'overdue' ? 'overdue_3' : 'on_due');
  const stageLabel = stage?.label || (templateType === 'disconnection' ? 'Disconnection Notice' : templateType === 'overdue' ? 'Overdue Notice' : 'Due Reminder');

  const record = {
    id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    customerId: String(safeGet(customer, 'id')),
    customerNumber: wholeNumberOrNull(safeGet(customer, 'customerNumber')),
    customerName: cleanLabel(safeGet(customer, 'name'), 'Subscriber'),
    phone: cleanText(safeGet(customer, 'phone')),
    area: cleanLabel(safeGet(customer, 'area'), '') || cleanLabel(safeGet(customer, 'mohalla'), ''),
    date: today,
    month: canonicalMonth(month) || today.slice(0, 7),
    stageId,
    stageLabel,
    templateType: templateType || stage?.template || 'due',
    method: String(method || 'whatsapp'),
    dueAmount: Math.max(0, parseAmount(dueAmount) ?? 0),
    customNote: cleanText(customNote),
    dispatchedAt: nowIso
  };

  const history = getReminderHistory(targetStorage);
  history.unshift(record);

  if (targetStorage && typeof targetStorage.setItem === 'function') {
    try {
      targetStorage.setItem(REMINDER_HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 1000)));
    } catch {}
  }

  // Also maintain customer.reminders array if mutable customer object provided
  if (customer && typeof customer === 'object') {
    if (!Array.isArray(customer.reminders)) {
      customer.reminders = [];
    }
    customer.reminders.unshift({
      date: today,
      stageId,
      stageLabel,
      method,
      amount: record.dueAmount,
      timestamp: nowIso
    });
  }

  return record;
}

/**
 * Returns reminder dispatch history for a specific customer.
 * @param {string} customerId
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
export function getCustomerReminderHistory(customerId, storage = null) {
  if (!customerId || isPlaceholderId(customerId)) return [];
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const history = getReminderHistory(targetStorage);
  return history
    .filter(r => canonicalId(safeGet(r, 'customerId')) === canonicalId(customerId))
    .sort((a, b) => String(canonicalDate(safeGet(b, 'date')) || safeGet(b, 'dispatchedAt') || '').localeCompare(String(canonicalDate(safeGet(a, 'date')) || safeGet(a, 'dispatchedAt') || '')));
}

/**
 * Calculates current outstanding balance in PKR for a customer from state.
 * @param {Object} customer
 * @param {Object} state
 * @param {string} monthStr
 * @returns {number}
 */
export function getCustomerOutstandingDues(customer, state, monthStr) {
  if (!customer) return 0;
  try {
    const allocations = calculatePaymentAllocations(state);
    const summary = allocations?.forMonth?.(safeGet(customer, 'id'), canonicalMonth(monthStr) || monthStr);
    const cents = wholeNumberOrNull(safeGet(summary, 'balanceDueCents'));
    if (cents !== null) {
      return Math.max(0, cents / 100);
    }
  } catch {}

  // Fallback to active bills inspection
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  let totalDue = 0;
  for (const b of bills) {
    if (!b || typeof b !== 'object' || isGoneRecord(b)) continue;
    const due = parseAmount(safeGet(b, 'dueAmount')) ?? 0;
    const paid = (Array.isArray(safeGet(b, 'payments')) ? b.payments : [])
      .filter(p => p && typeof p === 'object' && !isGoneRecord(p))
      .reduce((sum, p) => sum + (parseAmount(safeGet(p, 'amount')) ?? 0), 0);
    if (due > paid) totalDue += (due - paid);
  }
  return totalDue;
}

/**
 * Generates the "Reminders Today" queue for operators.
 * Evaluates active customers against configured reminder stages for reference date.
 *
 * @param {Object} state - The ISP billing application state.
 * @param {Object} [options={}]
 * @param {string} [options.todayString] - YYYY-MM-DD
 * @param {Storage|object} [options.storage]
 * @param {Array<Object>} [options.stages]
 * @param {Array<Object>} [options.complaints] - SISP-163: live complaint
 *   register entries; customers with an OPEN service-fault complaint are
 *   held out of the queue (see fix-and-collect-bridge.js).
 * @param {Array<Object>} [options.tickets] - SISP-163: live field tickets,
 *   same suppression rule as complaints.
 * @returns {{ date: string, queue: Array<Object>, totalCount: number, pendingCount: number, completedCount: number, totalDuesPkr: number, suppressedCount: number }}
 */
export function getRemindersTodayQueue(state, options = {}) {
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const todayStr = options.todayString || getTodayDateString();
  const stages = options.stages || getReminderStagesSettings(storage);
  const monthStr = todayStr.slice(0, 7);

  const customers = Array.isArray(state?.customers) ? state.customers : [];
  // SISP-71: Template Studio templates are read once per queue build, so a
  // studio edit applies to the very next draft the queue generates.
  const waTemplates = getWaTemplates(storage);
  const queue = [];
  let totalDuesPkr = 0;
  let completedCount = 0;

  const history = options.history || (storage ? getReminderHistory(storage) : null);
  let overdueCustomersCount = 0;

  // SISP-163: customers whose line is down with an open service-fault
  // complaint/ticket are NOT chased for payment today. The set is
  // derived from the live ledgers on every build (never stored), so a
  // customer returns to the queue automatically once the fault closes.
  const faultSuppressedIds = buildFaultSuppressedCustomerIds(options.complaints, options.tickets);
  let suppressedCount = 0;

  const seenCustomers = new Set();
  for (const c of customers) {
    if (!c || typeof c !== 'object' || isGoneRecord(c)) continue;
    if (!isPlaceholderId(safeGet(c, 'id'))) {
      const key = canonicalId(safeGet(c, 'id'));
      if (seenCustomers.has(key)) continue;
      seenCustomers.add(key);
    }
    const balance = getCustomerOutstandingDues(c, state, monthStr);
    if (balance <= 0) continue;

    overdueCustomersCount++;

    // SISP-3 3-tier snooze: customers with a future Waada promise are kept
    // OUT of the daily collection list (they live in the Promised tab), while
    // broken promises pin to the very top of the queue below.
    const waadaTier = getWaadaTier(c, balance, todayStr);
    if (waadaTier === WAADA_TIERS.PROMISED) continue;

    // SISP-138: "Hide Contacted Today" — a customer already contacted
    // today on any channel (WhatsApp / call / SMS / visit stamp on the
    // record) leaves the working queue entirely. Opt-in via options;
    // the default keeps the queue exactly as before. overdueCustomers
    // Count above is a balance statistic and is NOT reduced by this.
    if (options.hideContactedToday === true && contactedToday(c, options.now ?? new Date())) continue;

    const match = getMatchingReminderStage(c, balance, todayStr, stages, { storage, history });
    if (!match || !match.matched) continue;

    // SISP-163: the stage matched, but an open fault pauses the
    // automated reminder. Counted separately so the UI can say so
    // honestly instead of the customer silently vanishing.
    if (faultSuppressedIds.has(String(c.id)) || faultSuppressedIds.has(canonicalId(c.id))) {
      suppressedCount++;
      continue;
    }

    const alreadyReminded = Boolean(match.alreadyReminded) || isCustomerRemindedToday(c.id, match.stage.id, todayStr, storage);
    if (alreadyReminded) {
      completedCount++;
    }

    const dueDay = calculateCustomerDueDay(c);
    const dueDateLabel = `${dueDay}th of this month (${formatDisplayDate(match.dueDateString)})`;

    let reminderMessage = buildPaymentReminderMessage({
      customer: c,
      templateType: match.template,
      billingData: {
        month: monthStr,
        billAmount: balance,
        balance,
        dueDate: dueDateLabel
      }
    });

    // SISP-71 bridge: a Template Studio template the operator customized
    // for this customer's Waada tier replaces the built-in stage wording —
    // broken promises follow the Broken Waada Alert at any stage, plain
    // due-stage reminders follow the Polite Reminder. Untouched templates
    // (renderCustomWaTemplate returns null) keep the built-in text, and
    // the wa.me draft URL below is built from whichever text won, so a
    // studio edit updates the draft URL immediately.
    const waTemplateId = waadaTemplateIdForTier(waadaTier);
    if (waTemplateId && (waadaTier === WAADA_TIERS.BROKEN || match.template === 'due')) {
      const customMessage = renderCustomWaTemplate(waTemplates, waTemplateId, c, { totalDue: balance }, 'roman');
      if (customMessage) reminderMessage = customMessage;
    }

    // SISP-118: reminder drafts target the customer's WhatsApp number
    // when one is recorded (the seam falls back to the primary phone).
    const wa = formatWhatsAppUrl(whatsappPhoneFor(c), reminderMessage);

    totalDuesPkr += balance;

    queue.push({
      customer: c,
      customerId: c.id,
      customerNumber: wholeNumberOrNull(safeGet(c, 'customerNumber')),
      customerName: cleanLabel(safeGet(c, 'name'), 'Subscriber'),
      phone: cleanText(safeGet(c, 'phone')),
      normalizedPhone: wa.formattedPhone || cleanText(safeGet(c, 'phone')),
      validPhone: wa.validPhone,
      area: cleanLabel(safeGet(c, 'area'), '') || cleanLabel(safeGet(c, 'mohalla'), ''),
      balance,
      dueDateString: match.dueDateString,
      dueDay,
      stage: match.stage,
      stageId: match.stage.id,
      stageLabel: match.stage.label,
      daysRelative: match.daysRelative,
      daysLate: match.daysLate || 0,
      isCatchUp: Boolean(match.isCatchUp),
      templateType: match.template,
      alreadyReminded,
      messageText: reminderMessage,
      whatsappUrl: wa.url,
      waadaTier,
      // SISP-159: defaulter risk segment (pure derivation, informational
      // only — drives the segment chip and template tone pre-selection).
      riskSegment: classifyCustomerDefaulter(c, state, todayStr),
      promiseDate: typeof c.promiseDate === 'string' ? c.promiseDate : null,
      promiseAmount: c.promiseAmount ?? null,
      promiseNote: c.promiseNote ?? ''
    });
  }

  // Sort queue: SISP-3 broken Waada promises pin to the very top, then
  // unreminded first, then highest balance first (previous order preserved
  // within each tier).
  const waadaTierOrder = { [WAADA_TIERS.BROKEN]: 0, [WAADA_TIERS.ACTIVE]: 1 };
  queue.sort((a, b) => {
    const tierDiff = (waadaTierOrder[a.waadaTier] ?? 1) - (waadaTierOrder[b.waadaTier] ?? 1);
    if (tierDiff !== 0) return tierDiff;
    if (a.alreadyReminded !== b.alreadyReminded) {
      return a.alreadyReminded ? 1 : -1;
    }
    return (b.balance - a.balance) || naturalIdCompare(a.customerId, b.customerId);
  });

  const pendingCount = queue.length - completedCount;

  return {
    date: todayStr,
    queue,
    totalCount: queue.length,
    pendingCount,
    completedCount,
    totalDuesPkr,
    overdueCustomersCount,
    suppressedCount
  };
}

/**
 * SISP-25 campaign queue: unpaid customers for a 1-tap Send & Next run.
 * Filters by Zone and/or Waada tier; broken Waada promises sort first, then
 * highest balance first (same order as the Reminders Today queue). Unlike
 * that queue, stage rules do not apply here — every unpaid, non-archived
 * customer in the filter is queued, so the operator picks the audience.
 *
 * @param {Object} state - The ISP billing application state.
 * @param {Object} [options={}]
 * @param {string} [options.zone='all'] - Zone name, or 'all'.
 * @param {string} [options.waadaTier='all'] - 'broken' | 'active' | 'promised' | 'all'.
 * @param {string} [options.todayString] - YYYY-MM-DD
 * @returns {{ date: string, zone: string, waadaTier: string, items: Array<Object>, totalCount: number, totalDuesPkr: number }}
 */
export function buildCampaignQueue(state, options = {}) {
  const todayStr = options.todayString || getTodayDateString();
  const monthStr = todayStr.slice(0, 7);
  const zoneFilter = cleanText(options.zone ?? 'all').toLowerCase() || 'all';
  const tierFilter = cleanText(options.waadaTier ?? 'all').toLowerCase().replace(/[.!]+$/, '') || 'all';
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const items = [];
  let totalDuesPkr = 0;

  const seenCustomers = new Set();
  for (const c of customers) {
    if (!c || typeof c !== 'object' || isGoneRecord(c)) continue;
    if (!isPlaceholderId(safeGet(c, 'id'))) {
      const key = canonicalId(safeGet(c, 'id'));
      if (seenCustomers.has(key)) continue;
      seenCustomers.add(key);
    }
    const balance = getCustomerOutstandingDues(c, state, monthStr);
    if (!(balance > 0)) continue;
    const zone = cleanText(safeGet(c, 'zone'));
    if (zoneFilter !== 'all' && zone.toLowerCase() !== zoneFilter) continue;
    const waadaTier = getWaadaTier(c, balance, todayStr);
    if (tierFilter !== 'all' && waadaTier !== tierFilter) continue;
    totalDuesPkr += balance;
    items.push({
      customer: c,
      customerId: c.id,
      customerName: cleanLabel(safeGet(c, 'name'), 'Subscriber'),
      phone: cleanText(safeGet(c, 'phone')),
      zone,
      balance,
      waadaTier,
      // SISP-159: defaulter risk segment for the campaign card chip and
      // the Auto template pre-selection (informational only).
      riskSegment: classifyCustomerDefaulter(c, state, todayStr),
      promiseDate: typeof c.promiseDate === 'string' ? c.promiseDate : null,
      lastRemindedAt: typeof c.lastRemindedAt === 'string' ? c.lastRemindedAt : null
    });
  }

  const tierOrder = { broken: 0, active: 1, promised: 2 };
  items.sort((a, b) => ((tierOrder[a.waadaTier] ?? 1) - (tierOrder[b.waadaTier] ?? 1)) || (b.balance - a.balance) || naturalIdCompare(a.customerId, b.customerId));

  return { date: todayStr, zone: options.zone ?? 'all', waadaTier: options.waadaTier ?? 'all', items, totalCount: items.length, totalDuesPkr };
}

/**
 * SISP-25: stamps one customer's lastRemindedAt (YYYY-MM-DD) after a
 * campaign send. Pure: returns a new state, the input state is untouched,
 * and an unknown customer id returns the input state unchanged.
 */
export function markCustomerLastReminded(state, customerId, dateStr = getTodayDateString()) {
  if (!state || !customerId || isPlaceholderId(customerId)) return state;
  const customers = Array.isArray(safeGet(state, 'customers')) ? state.customers : [];
  if (!customers.some(c => c && typeof c === 'object' && canonicalId(safeGet(c, 'id')) === canonicalId(customerId))) return state;
  const stamp = canonicalDate(dateStr) || dateStr;
  return {
    ...state,
    customers: customers.map(c => c && typeof c === 'object' && canonicalId(safeGet(c, 'id')) === canonicalId(customerId) ? { ...c, lastRemindedAt: stamp } : c)
  };
}

/**
 * Updates the navigation badge for the Reminders Today Queue on More menu.
 *
 * @param {Object} state - Application state
 * @param {Object} [options={}]
 * @returns {number} Pending reminders count
 */
export function updateRemindersQueueNavBadge(state, options = {}) {
  if (typeof document === 'undefined') return 0;
  const badge = document.querySelector('#mobileMoreRemindersQueueBadge');
  if (!badge) return 0;
  try {
    const queueData = getRemindersTodayQueue(state, options);
    const count = queueData?.pendingCount || 0;
    if (count > 0) {
      badge.textContent = String(count);
      badge.hidden = false;
      badge.setAttribute('aria-label', `${count} reminders pending`);
    } else {
      badge.hidden = true;
    }
    return count;
  } catch {
    badge.hidden = true;
    return 0;
  }
}


// ============================================================================
// PROMISE-TO-PAY ("WADA") SUITE
// ============================================================================

/**
 * Retrieves all collection promises from storage.
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
export function getCollectionPromises(storage = null) {
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.getItem !== 'function') return [];
  try {
    const raw = targetStorage.getItem(COLLECTION_PROMISES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(p => p && typeof p === 'object')
      .sort((a, b) => String(canonicalDate(safeGet(a, 'promisedDate')) || '9999-12-31').localeCompare(String(canonicalDate(safeGet(b, 'promisedDate')) || '9999-12-31')));
  } catch {
    return [];
  }
}

/**
 * Saves or updates a collection promise in storage.
 *
 * @param {Object} promiseData
 * @param {Storage|object} [storage]
 * @returns {Object|null}
 */
export function recordCustomerPromise(promiseData, storage = null) {
  if (!promiseData || typeof promiseData !== 'object' || isPlaceholderId(safeGet(promiseData, 'customerId')) || !canonicalDate(safeGet(promiseData, 'promisedDate'))) {
    return null;
  }
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.setItem !== 'function') return null;

  try {
    const promises = getCollectionPromises(targetStorage);
    const id = promiseData.id || `prom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const existingIndex = isPlaceholderId(id) ? -1 : promises.findIndex(p => canonicalId(safeGet(p, 'id')) === canonicalId(id));
    const existing = existingIndex >= 0 ? promises[existingIndex] : null;
    // Batch29: an update never deletes the wada's history — the first
    // promised date, the previous date and the reschedule count carry
    // over from the stored row when the new data does not name them,
    // and a status synonym (void / done / keptLate …) is stored in its
    // canonical family so every surface reads the same outcome.
    const outcome = wadaPromiseOutcome(promiseData);
    const promisedDate = canonicalDate(safeGet(promiseData, 'promisedDate'));
    const originalPromisedDate = canonicalDate(safeGet(promiseData, 'originalPromisedDate'))
      || (existing ? wadaOriginalPromisedDate(existing) : '') || promisedDate;
    const previousPromisedDate = canonicalDate(safeGet(promiseData, 'previousPromisedDate'))
      || canonicalDate(safeGet(existing, 'previousPromisedDate')) || null;
    const rescheduleInfo = wadaRescheduleInfo({
      ...existing, ...promiseData, originalPromisedDate, previousPromisedDate, promisedDate
    });

    const record = {
      id,
      customerId: String(safeGet(promiseData, 'customerId')),
      customerNumber: wholeNumberOrNull(safeGet(promiseData, 'customerNumber')),
      customerName: cleanLabel(safeGet(promiseData, 'customerName'), '') || cleanLabel(safeGet(promiseData, 'name'), 'Customer'),
      phone: cleanText(safeGet(promiseData, 'phone')),
      area: cleanLabel(safeGet(promiseData, 'area'), '') || cleanLabel(safeGet(promiseData, 'mohalla'), ''),
      promisedDate,
      originalPromisedDate,
      previousPromisedDate,
      rescheduleCount: rescheduleInfo.count,
      rescheduleCountExact: rescheduleInfo.exact,
      promisedAmount: Math.max(0, parseAmount(safeGet(promiseData, 'promisedAmount') ?? safeGet(promiseData, 'amount')) ?? 0),
      note: cleanLabel(safeGet(promiseData, 'note'), 'Promise-to-pay commitment'),
      status: outcome === 'late' ? 'keptLate' : outcome === 'fulfilled' ? 'fulfilled'
        : outcome === 'cancelled' ? 'cancelled'
          : outcome === 'broken' ? 'broken' : 'pending',
      createdAt: promiseData.createdAt || safeGet(existing, 'createdAt') || nowIso,
      updatedAt: nowIso,
      fulfilledAt: promiseData.fulfilledAt || safeGet(existing, 'fulfilledAt') || null,
      fulfilledPaymentId: promiseData.fulfilledPaymentId || safeGet(existing, 'fulfilledPaymentId') || null
    };

    if (existingIndex >= 0) {
      promises[existingIndex] = record;
    } else {
      promises.push(record);
    }

    targetStorage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return record;
  } catch {
    return null;
  }
}

/**
 * Marks a collection promise as fulfilled.
 *
 * Batch29: `options.fulfilledAt` carries the settling payment's own
 * PKT date (payment-save reconcile), so late/on-time is judged by when
 * the money arrived — never by when a screen happened to open. A
 * manual Fulfill tap passes no date and stamps now, as before. A
 * cancelled wada is never resurrected by a fulfill mark.
 *
 * @param {string} promiseId
 * @param {string} [paymentId]
 * @param {Storage|object} [storage]
 * @param {Object} [options]
 * @param {string} [options.fulfilledAt] - PKT payment date (YYYY-MM-DD)
 * @returns {Object|null}
 */
export function markPromiseFulfilled(promiseId, paymentId = null, storage = null, options = {}) {
  if (!promiseId || isPlaceholderId(promiseId)) return null;
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.getItem !== 'function') return null;
  try {
    const promises = getCollectionPromises(targetStorage);
    const target = promises.find(p => canonicalId(safeGet(p, 'id')) === canonicalId(promiseId));
    if (!target || wadaPromiseOutcome(target) === 'cancelled') return null;

    const paymentDate = wadaPktDate(options?.fulfilledAt);
    target.status = 'fulfilled';
    target.fulfilledAt = paymentDate || new Date().toISOString();
    target.updatedAt = new Date().toISOString();
    target.fulfilledPaymentId = paymentId && !isPlaceholderId(paymentId) ? paymentId : null;

    targetStorage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return target;
  } catch {
    return null;
  }
}

/**
 * Cancels or dismisses a collection promise.
 *
 * @param {string} promiseId
 * @param {string} [reason]
 * @param {Storage|object} [storage]
 * @returns {Object|null}
 */
export function cancelPromise(promiseId, reason = '', storage = null) {
  if (!promiseId || isPlaceholderId(promiseId)) return null;
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.getItem !== 'function') return null;
  try {
    const promises = getCollectionPromises(targetStorage);
    const target = promises.find(p => canonicalId(safeGet(p, 'id')) === canonicalId(promiseId));
    // A kept wada stays kept — cancelling it would erase the history.
    if (!target || ['fulfilled', 'late'].includes(wadaPromiseOutcome(target))) return null;

    target.status = 'cancelled';
    target.cancelledReason = cleanText(reason);
    target.updatedAt = new Date().toISOString();

    targetStorage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return target;
  } catch {
    return null;
  }
}

/**
 * Reschedules a collection promise to a new date.
 *
 * Batch29: the FIRST promised date is preserved forever
 * (originalPromisedDate) and every move is counted, so rescheduling a
 * broken wada can no longer make the broken past disappear — paying
 * after the first date still reads late-kept, and the card line shows
 * how many times the date moved. A fulfilled/cancelled wada is never
 * resurrected into pending by a reschedule.
 *
 * @param {string} promiseId
 * @param {string} newDateStr
 * @param {Storage|object} [storage]
 * @returns {Object|null}
 */
export function reschedulePromise(promiseId, newDateStr, storage = null) {
  if (!promiseId || isPlaceholderId(promiseId) || !canonicalDate(newDateStr)) return null;
  const targetStorage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!targetStorage || typeof targetStorage.getItem !== 'function') return null;
  try {
    const promises = getCollectionPromises(targetStorage);
    const target = promises.find(p => canonicalId(safeGet(p, 'id')) === canonicalId(promiseId));
    if (!target || ['fulfilled', 'late', 'cancelled'].includes(wadaPromiseOutcome(target))) return null;

    const currentDate = canonicalDate(safeGet(target, 'promisedDate'));
    const priorInfo = wadaRescheduleInfo(target);
    const priorCount = priorInfo.count;
    target.originalPromisedDate = wadaOriginalPromisedDate(target) || currentDate;
    target.previousPromisedDate = currentDate || target.previousPromisedDate || null;
    target.rescheduleCount = priorCount + 1;
    target.rescheduleCountExact = priorCount === 0 || priorInfo.exact;
    target.promisedDate = canonicalDate(newDateStr);
    target.status = 'pending';
    target.fulfilledAt = null;
    target.fulfilledPaymentId = null;
    target.updatedAt = new Date().toISOString();

    targetStorage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return target;
  } catch {
    return null;
  }
}

// Batch29 Dashboard fix 1 — settlement evidence. A wada is fulfilled by
// money, not by a screen opening: the customer's TOTAL outstanding
// (every bill month, allocation balanceDueCents — never one month's
// figure alone) must be zero AND a real payment must have arrived on
// or after the day the promise was recorded. A future wada for a
// customer who already owed nothing therefore stays upcoming instead
// of reading kept, and the fulfilled date is the settling payment's
// own PKT date, so late/on-time never depends on when a list opened.
function customerTotalOutstandingCents(customer, allocations) {
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  const seenMonths = new Set();
  let sawAllocation = false;
  let totalCents = 0;
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || isGoneRecord(bill)) continue;
    const month = canonicalMonth(safeGet(bill, 'month'));
    if (!month || seenMonths.has(month)) continue;
    seenMonths.add(month);
    let summary = null;
    try { summary = allocations?.forMonth?.(safeGet(customer, 'id'), month); } catch { summary = null; }
    const balanceDueCents = wholeNumberOrNull(safeGet(summary, 'balanceDueCents'));
    if (balanceDueCents !== null) {
      sawAllocation = true;
      if (balanceDueCents > 0) totalCents += balanceDueCents;
    }
  }
  if (sawAllocation) return totalCents;
  // Legacy bills with no allocation summary (no month): due minus paid
  // per bill, the same fallback getCustomerOutstandingDues uses.
  let fallbackCents = 0;
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || isGoneRecord(bill)) continue;
    const due = parseAmount(safeGet(bill, 'dueAmount')) ?? 0;
    const paid = (Array.isArray(safeGet(bill, 'payments')) ? bill.payments : [])
      .filter(pay => pay && typeof pay === 'object' && !isGoneRecord(pay))
      .reduce((sum, pay) => sum + (parseAmount(safeGet(pay, 'amount')) ?? 0), 0);
    if (due > paid) fallbackCents += Math.round((due - paid) * 100);
  }
  return fallbackCents;
}

function settlementPaymentForPromise(customer, promise, todayStr) {
  const createdDate = wadaPktDate(safeGet(promise, 'createdAt'))
    || canonicalDate(safeGet(promise, 'createdAt'));
  const promisedDate = canonicalDate(safeGet(promise, 'promisedDate'))
    || wadaPktDate(safeGet(promise, 'promisedDate'));
  const dated = [];
  let undated = null;
  const bills = Array.isArray(safeGet(customer, 'bills')) ? customer.bills : [];
  for (const bill of bills) {
    if (!bill || typeof bill !== 'object' || isGoneRecord(bill)) continue;
    for (const payment of (Array.isArray(safeGet(bill, 'payments')) ? bill.payments : [])) {
      if (!payment || typeof payment !== 'object' || isGoneRecord(payment)) continue;
      if (!((parseAmount(safeGet(payment, 'amount')) ?? 0) > 0)) continue;
      const date = wadaPktDate(safeGet(payment, 'date')) || canonicalDate(safeGet(payment, 'date'));
      if (!date) { undated = undated || payment; continue; }
      // The settlement must come after the promise. A legacy row with
      // no createdAt can only prove order against its promised date:
      // payment on/after that date, or any payment once the date has
      // passed and the balance is settled.
      const afterPromise = createdDate
        ? date >= createdDate
        : (promisedDate ? (date >= promisedDate || promisedDate <= todayStr) : true);
      if (afterPromise) dated.push({ payment, date });
    }
  }
  if (dated.length) {
    dated.sort((a, b) => a.date.localeCompare(b.date)
      || String(safeGet(a.payment, 'recordedAt') || '').localeCompare(String(safeGet(b.payment, 'recordedAt') || ''))
      || naturalIdCompare(safeGet(a.payment, 'id'), safeGet(b.payment, 'id')));
    return dated[dated.length - 1];
  }
  // Legacy undated payment: it settles the balance but proves no day,
  // so fulfilledAt stays null (late-kept needs date evidence).
  return undated ? { payment: undated, date: '' } : null;
}

function effectiveWadaSettlement(customer, allocations, promise, todayStr) {
  if (!customer) return null;
  const outcome = wadaPromiseOutcome(promise);
  if (outcome !== 'pending' && outcome !== 'broken') return null;
  if (customerTotalOutstandingCents(customer, allocations) !== 0) return null;
  const settlement = settlementPaymentForPromise(customer, promise, todayStr);
  if (!settlement) return null;
  const paymentId = safeGet(settlement.payment, 'id');
  return {
    fulfilledAt: settlement.date || null,
    fulfilledPaymentId: paymentId && !isPlaceholderId(paymentId) ? paymentId : null
  };
}

const wadaDedupeKey = (promise) => cleanText(
  typeof safeGet(promise, 'id') === 'number' ? String(promise.id) : safeGet(promise, 'id')
).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
  .replace(/[\u00ad\u0640]/g, '').replace(/\s+/g, ' ').toLowerCase();
const WADA_PLACEHOLDER_IDS = new Set(['', '-', '--', '\u2014', '\u2013', 'null', 'undefined', 'n/a', 'na', 'none', 'nil']);

/**
 * Payment-save reconcile (Batch29 fix 1): after a payment is saved,
 * every open wada the money has now settled is marked fulfilled in the
 * store with the settling payment's PKT date and id. Idempotent, one
 * storage write, and contained — a failure here must never lose or
 * block the payment itself. Display surfaces never call this; they
 * read the effective bucket from getPromiseToPayFollowupList instead.
 *
 * @param {Object} state - Application state AFTER the payment save.
 * @param {Object} [options={}]
 * @param {Storage|object} [options.storage]
 * @param {string} [options.todayString]
 * @param {string} [options.customerId] - Limit to one customer.
 * @returns {{changed:number, fulfilled:Array<Object>}}
 */
export function reconcileWadaPromisesOnPaymentSave(state, options = {}) {
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    return { changed: 0, fulfilled: [] };
  }
  try {
    const todayStr = canonicalDate(options.todayString) || getTodayDateString();
    const promises = getCollectionPromises(storage);
    if (!promises.length) return { changed: 0, fulfilled: [] };
    const customers = Array.isArray(safeGet(state, 'customers')) ? state.customers : [];
    const customerMap = new Map(customers
      .filter(c => c && typeof c === 'object' && !isPlaceholderId(safeGet(c, 'id')))
      .map(c => [canonicalId(safeGet(c, 'id')), c]));
    let allocations = null;
    try { allocations = calculatePaymentAllocations(state); } catch { allocations = null; }
    const onlyCustomer = options.customerId ? canonicalId(options.customerId) : '';
    const fulfilled = [];
    for (const promise of promises) {
      if (isPlaceholderId(safeGet(promise, 'customerId'))) continue;
      if (onlyCustomer && canonicalId(safeGet(promise, 'customerId')) !== onlyCustomer) continue;
      const cust = customerMap.get(canonicalId(safeGet(promise, 'customerId')));
      const settlement = effectiveWadaSettlement(cust, allocations, promise, todayStr);
      if (!settlement) continue;
      promise.status = 'fulfilled';
      promise.fulfilledAt = settlement.fulfilledAt;
      promise.fulfilledPaymentId = settlement.fulfilledPaymentId;
      promise.updatedAt = new Date().toISOString();
      fulfilled.push({
        id: safeGet(promise, 'id'),
        customerId: safeGet(promise, 'customerId'),
        fulfilledAt: settlement.fulfilledAt,
        fulfilledPaymentId: settlement.fulfilledPaymentId
      });
    }
    if (fulfilled.length) {
      storage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    }
    return { changed: fulfilled.length, fulfilled };
  } catch {
    return { changed: 0, fulfilled: [] };
  }
}

/**
 * Promise-to-Pay (Wada) follow-up list for a reference date.
 *
 * Batch29: every row buckets through the ONE canonical
 * wadaPromiseBucket (wada-stats.js) — the same bucket the Home card
 * and the Wada section stats strip count — so synonyms (void / done /
 * broken) and date-less rows land in exactly one list and the strip
 * counts are these lists' lengths. A wada the money has settled reads
 * fulfilled here (effective bucket, fulfilledAt = payment date)
 * WITHOUT writing the store: display never mutates. The stored mark
 * happens on payment save (reconcileWadaPromisesOnPaymentSave), or
 * here only when options.persistReconcile is explicitly true.
 *
 * @param {Object} state - The ISP billing application state.
 * @param {Object} [options={}]
 * @param {string} [options.todayString]
 * @param {Storage|object} [options.storage]
 * @param {boolean} [options.persistReconcile]
 * @returns {Object} Categorized promises
 */
export function getPromiseToPayFollowupList(state, options = {}) {
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const todayStr = canonicalDate(options.todayString) || getTodayDateString();
  const rawPromises = getCollectionPromises(storage);

  const customers = Array.isArray(safeGet(state, 'customers')) ? state.customers : [];
  const customerMap = new Map(customers.filter(c => c && typeof c === 'object' && !isPlaceholderId(safeGet(c, 'id'))).map(c => [canonicalId(safeGet(c, 'id')), c]));
  let allocations = null;
  try { allocations = calculatePaymentAllocations(state); } catch { allocations = null; }

  const todayList = [];
  const brokenList = [];
  const upcomingList = [];
  const fulfilledList = [];
  const cancelledList = [];
  const onTimeList = [];
  const lateList = [];
  const toPersist = [];

  const seenPromises = new Set();
  for (const p of rawPromises) {
    const dedupeKey = wadaDedupeKey(p);
    if (!WADA_PLACEHOLDER_IDS.has(dedupeKey)) {
      if (seenPromises.has(dedupeKey)) continue;
      seenPromises.add(dedupeKey);
    }
    const promisedDate = canonicalDate(safeGet(p, 'promisedDate'))
      || wadaPktDate(safeGet(p, 'promisedDate')) || '';
    const cust = isPlaceholderId(safeGet(p, 'customerId')) ? undefined : customerMap.get(canonicalId(safeGet(p, 'customerId')));
    const currentBalance = cust ? customerTotalOutstandingCents(cust, allocations) / 100 : 0;

    // Effective settlement: display truth without a display write.
    const settlement = effectiveWadaSettlement(cust, allocations, p, todayStr);
    const effective = settlement
      ? { ...p, status: 'fulfilled', fulfilledAt: settlement.fulfilledAt, fulfilledPaymentId: settlement.fulfilledPaymentId }
      : p;
    if (settlement && options.persistReconcile === true) toPersist.push({ row: p, settlement });
    const bucket = wadaPromiseBucket(effective, todayStr);
    const outcome = wadaPromiseOutcome(effective);
    const isFulfilled = bucket === 'onTime' || bucket === 'late';
    const isCancelled = bucket === 'cancelled';
    const isToday = bucket === 'today';
    const isBroken = bucket === 'broken';
    const isUpcoming = bucket === 'upcoming';
    const diffDays = promisedDate ? calendarDaysDifference(todayStr, promisedDate) : 0;
    const reschedule = wadaRescheduleInfo(p);

    const item = {
      ...effective,
      status: isFulfilled ? 'fulfilled' : isCancelled ? 'cancelled' : outcome === 'broken' ? 'broken' : 'pending',
      bucket,
      promisedDate,
      originalPromisedDate: wadaOriginalPromisedDate(p) || promisedDate || null,
      previousPromisedDate: canonicalDate(safeGet(p, 'previousPromisedDate')) || null,
      rescheduleCount: reschedule.count,
      rescheduleExact: reschedule.exact,
      promisedAmount: wadaPromisedAmount(p),
      customerName: cleanLabel(safeGet(cust, 'name'), '') || cleanLabel(safeGet(p, 'customerName'), 'Subscriber'),
      customerNumber: wholeNumberOrNull(safeGet(cust, 'customerNumber') ?? safeGet(p, 'customerNumber')),
      // SISP-118: the follow-up list's send target prefers the live
      // customer's WhatsApp number; the promise's own recorded phone
      // stays as the fallback when the customer has none usable.
      phone: (cust ? whatsappPhoneFor(cust) : '') || cleanText(safeGet(p, 'phone')),
      area: cleanLabel(safeGet(cust, 'area'), '') || cleanLabel(safeGet(cust, 'mohalla'), '') || cleanLabel(safeGet(p, 'area'), ''),
      currentBalance,
      diffDays,
      isToday,
      isBroken,
      isUpcoming,
      isFulfilled,
      isCancelled,
      effectiveFulfilled: Boolean(settlement),
      formattedPromisedDate: promisedDate ? formatDisplayDate(promisedDate) : '',
      relativeText: isToday
        ? 'Due Today'
        : isBroken && diffDays > 0
          ? `${diffDays} ${diffDays === 1 ? 'day' : 'days'} overdue (Broken Wada)`
          : isBroken
            ? 'Broken Wada'
            : !promisedDate
              ? 'No promised date'
              : `Due in ${Math.abs(diffDays)} ${Math.abs(diffDays) === 1 ? 'day' : 'days'}`
    };

    if (bucket === 'cancelled') cancelledList.push(item);
    else if (bucket === 'onTime') { fulfilledList.push(item); onTimeList.push(item); }
    else if (bucket === 'late') { fulfilledList.push(item); lateList.push(item); }
    else if (bucket === 'today') todayList.push(item);
    else if (bucket === 'broken') brokenList.push(item);
    else upcomingList.push(item);
  }

  if (toPersist.length && storage && typeof storage.setItem === 'function') {
    try {
      for (const { row, settlement } of toPersist) {
        row.status = 'fulfilled';
        row.fulfilledAt = settlement.fulfilledAt;
        row.fulfilledPaymentId = settlement.fulfilledPaymentId;
        row.updatedAt = new Date().toISOString();
      }
      storage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(rawPromises));
    } catch { /* display list already carries the effective bucket */ }
  }

  // Sort lists
  todayList.sort((a, b) => (b.promisedAmount - a.promisedAmount) || naturalIdCompare(a.id, b.id));
  // Batch30: sab se purana toota wada pehle; barabar dinon par
  // bari rakam pehle, phir id — tartib hamesha ek jaisi.
  brokenList.sort((a, b) => (b.diffDays - a.diffDays)
    || ((b.promisedAmount || 0) - (a.promisedAmount || 0))
    || naturalIdCompare(a.id, b.id));
  upcomingList.sort((a, b) => (a.promisedDate || '9999-12-31').localeCompare(b.promisedDate || '9999-12-31')
    || naturalIdCompare(a.id, b.id));
  fulfilledList.sort((a, b) => String(b.fulfilledAt || '').localeCompare(String(a.fulfilledAt || '')));
  cancelledList.sort((a, b) => (a.promisedDate || '9999-12-31').localeCompare(b.promisedDate || '9999-12-31'));

  const amountOf = (rows) => Math.round(rows.reduce((sum, row) => sum + (row.promisedAmount || 0), 0) * 100) / 100;
  const decidedTotal = fulfilledList.length + brokenList.length;

  return {
    today: todayList,
    broken: brokenList,
    upcoming: upcomingList,
    fulfilled: fulfilledList,
    onTime: onTimeList,
    late: lateList,
    cancelled: cancelledList,
    all: rawPromises,
    summary: {
      todayCount: todayList.length,
      brokenCount: brokenList.length,
      upcomingCount: upcomingList.length,
      fulfilledCount: fulfilledList.length,
      onTimeCount: onTimeList.length,
      lateCount: lateList.length,
      cancelledCount: cancelledList.length,
      totalPendingCount: todayList.length + brokenList.length + upcomingList.length,
      totalPromisedAmount: amountOf([...todayList, ...brokenList, ...upcomingList]),
      todayAmount: amountOf(todayList),
      brokenAmount: amountOf(brokenList),
      // Batch30: har bucket ki rakam usi list se jis ki ginti hai —
      // heading kul = rows jama = summary, partition hamesha milta hai
      // (fulfilled = onTime + late; pending = today+broken+upcoming).
      upcomingAmount: amountOf(upcomingList),
      onTimeAmount: amountOf(onTimeList),
      lateAmount: amountOf(lateList),
      cancelledAmount: amountOf(cancelledList),
      fulfilledAmount: amountOf(fulfilledList),
      decidedTotal,
      percentKept: decidedTotal === 0 ? null : Math.round((fulfilledList.length / decidedTotal) * 100)
    }
  };
}

/**
 * Builds a polite, professional bilingual WhatsApp follow-up message for a promise-to-pay.
 *
 * SISP-71: for a BROKEN promise, a Broken Waada Alert template the
 * operator customized in the Template Studio (sisp_wa_templates_v1) is
 * used instead of the built-in wording; pass `templates` to override the
 * stored list (tests), otherwise the stored templates are read. An
 * untouched template keeps the built-in bilingual text below.
 *
 * @param {Object} promise
 * @param {Object} [customer]
 * @param {Array<Object>} [templates]
 * @returns {string}
 */
export function formatPromiseFollowupWhatsApp(promise, customer = null, templates = null) {
  const name = cleanLabel(safeGet(customer, 'name'), '') || cleanLabel(safeGet(promise, 'customerName'), 'Valued Subscriber');
  const number = wholeNumberOrNull(safeGet(customer, 'customerNumber') ?? safeGet(promise, 'customerNumber'));
  const custNum = number !== null && number > 0 ? `#${number}` : 'Account';
  const area = cleanLabel(safeGet(customer, 'area'), '') || cleanLabel(safeGet(customer, 'mohalla'), '') || cleanLabel(safeGet(promise, 'area'), 'Shahdara');
  const promisedAmount = Math.max(0, parseAmount(safeGet(promise, 'promisedAmount')) ?? 0);
  const amount = promisedAmount.toLocaleString('en-PK');
  const promisedDate = canonicalDate(safeGet(promise, 'promisedDate'));
  const dateStr = formatDisplayDate(promisedDate);
  const isBroken = (typeof safeGet(promise, 'isBroken') === 'boolean')
    ? promise.isBroken
    : (promisedDate && calendarDaysDifference(getTodayDateString(), promisedDate) > 0);

  if (isBroken) {
    // SISP-71 bridge: customized Broken Waada Alert wins; {totalDue} is
    // the promised amount and {waadaDate} the promised date.
    const bridged = renderCustomWaTemplate(
      Array.isArray(templates) ? templates : getWaTemplates(),
      'brokenWaada',
      customer ?? { name, customerNumber: number, area },
      {
        totalDue: promisedAmount > 0 ? promisedAmount : null,
        waadaDate: promisedDate || ''
      },
      'roman'
    );
    if (bridged) return bridged;
    return (
      `*Shahdara ISP - Wada / Promise-to-Pay Reminder*\n\n` +
      `Assalam-o-Alaikum ${name},\n` +
      `Your scheduled bill payment commitment of *PKR ${amount}* for ${custNum} (${area}) was due on *${dateStr}*.\n\n` +
      `Aap ke waday ke mutabiq payment abhi tak received nahi hui. Baraye meharbani aaj hi cash collector ko payment ada karein ya online transfer (JazzCash / EasyPaisa / Raast) karein taa-ke connection uninterrupted chal sake.\n\n` +
      `Shukriya,\nShahdara ISP Support`
    );
  }

  return (
    `*Shahdara ISP - Scheduled Payment Commitment*\n\n` +
    `Assalam-o-Alaikum ${name},\n` +
    `Friendly reminder for account ${custNum} (${area}): payment of *PKR ${amount}* is scheduled for today (*${dateStr}*).\n\n` +
    `Aap ke waday ke mutabiq baraye meharbani payment cash collector ko dastyab rakhein ya online transfer karein.\n\n` +
    `Shukriya,\nShahdara ISP Support`
  );
}
