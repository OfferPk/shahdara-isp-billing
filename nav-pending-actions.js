/**
 * nav-pending-actions.js - Pending Actions Center & Collection Promises Suite (agent2 - shahdara-mobile-nav)
 *
 * Implements Backlog Item 7:
 * 1. Pending Actions Center:
 *    - Unshared WhatsApp payment receipts queue: identifies all recent payment receipts
 *      created in the system that have not been dispatched via WhatsApp to the subscriber.
 *    - Collection promises & follow-ups due today or overdue: allows operators and field
 *      collectors to record customer payment promises (date, amount, note), tracks fulfillment,
 *      and flags overdue follow-ups.
 *    - Offline synchronization queue integration: surfaces pending offline transactions
 *      stored locally waiting for browser reconnection or sync review.
 *    - Comprehensive daily plain-text action digest generator for WhatsApp/clipboard dispatch.
 * 2. Mobile Bottom Sheet / Modal Dialog (#pendingActionsModal):
 *    - Touch-first tabbed view: All Actions, WhatsApp Receipts, Promises Due, Offline Queue.
 *    - 1-Tap "📱 Send WhatsApp" with automated delivery tracking and UI updates.
 *    - 1-Tap "💵 Collect Cash" connecting directly to Quick Collect modal.
 *    - 1-Tap "✓ Mark Done" for promises and "✓ Mark All Shared" for receipts.
 *    - Inline "Schedule Collection Promise" form with validation.
 *    - Accessible keyboard dismiss (Escape), backdrop click, and close button.
 * 3. Bilingual English / Urdu localization with RTL compatibility.
 * 4. Badge indicators in Topbar (#topbarPendingBadge) and Navigation Drawer (#navBadgePendingActions).
 * 5. 100% offline-capable, zero cloud network dependencies, dark & light theme styling.
 */

import {
  calculatePaymentAllocations,
  formatPKR,
  PAYMENT_METHODS
} from './core.js';
import { trapModalFocus } from './nav-accessibility.js';
import {
  RECEIPT_SHARED_STORAGE_KEY,
  isReceiptShared,
  markReceiptShared,
  executeReceiptWhatsAppShare,
  formatPakistaniPhone,
  escapeHtml
} from './nav-quick-profile.js';
import { pendingReceiptForShare, pendingReceiptShortMonthLabel } from './pending-receipt-month.js';
import { dsIcon } from './ds-icons.js';
import { getOfflineSyncQueue } from './nav.js';

export const COLLECTION_PROMISES_STORAGE_KEY = 'shahdara_collection_promises_v1';
export const OFFLINE_PAYMENT_QUEUE_KEY = 'shahdara_offline_payment_queue';
export const PAKISTAN_TIME_ZONE = 'Asia/Karachi';

// Damaged-shape guards: stored/imported rows can carry Urdu digits,
// bidi marks, placeholder ids, string flags and duplicate ids. Money
// and dates are parsed strictly (boolean/hex/scientific is not money,
// an impossible day is not a date) so a damaged row can never hide a
// promise, invent a receipt, or double-count a bill month.
const PA_INVISIBLE_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
function paFoldDigits(value) {
  return String(value ?? '')
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
    .replace(/[０-９]/g, d => String(d.charCodeAt(0) - 0xFF10));
}
function paCleanText(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string' ? value.replace(PA_INVISIBLE_RE, '').trim() : '';
}
const PA_PLACEHOLDERS = new Set(['', 'n/a', 'na', 'n.a.', 'unknown', 'null', 'undefined', 'none', 'tbd', '-', '--']);
function paCleanId(value) {
  const clean = paCleanText(value);
  return PA_PLACEHOLDERS.has(clean.toLowerCase()) ? '' : clean;
}
function paMoney(value, signed = false) {
  if (typeof value === 'number') return Number.isFinite(value) ? (signed ? value : Math.max(0, value)) : 0;
  if (typeof value !== 'string') return 0;
  const clean = paFoldDigits(value).replace(PA_INVISIBLE_RE, '').trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return 0;
  const num = Number(clean);
  return Number.isFinite(num) ? (signed ? num : Math.max(0, num)) : 0;
}
function paDate(value) {
  const clean = paFoldDigits(paCleanText(value));
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return '';
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return '';
  const last = [31, ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= last ? clean : '';
}
function paFlag(value) {
  if (value === true || value === 1) return true;
  const clean = paCleanText(value).toLowerCase();
  return clean === 'true' || clean === 'yes' || clean === '1';
}
function paStatus(value) {
  const clean = paCleanText(value).toLowerCase();
  if (clean === 'fulfilled' || clean === 'done' || clean === 'paid' || clean === 'complete' || clean === 'completed') return 'fulfilled';
  if (clean === 'cancelled' || clean === 'canceled' || clean === 'dismissed') return 'cancelled';
  return 'pending';
}
function paFlatText(value) {
  return paCleanText(value).replace(/\s+/g, ' ');
}

/**
 * Returns today's date formatted as YYYY-MM-DD in Pakistan Standard Time (Asia/Karachi).
 * @param {Date} [date]
 * @returns {string} YYYY-MM-DD
 */
export function getTodayDateString(date = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: PAKISTAN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = Object.fromEntries(
      formatter.formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, p.value])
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

export const getPendingActionsDateString = getTodayDateString;

/**
 * Formats a date string (YYYY-MM-DD) into readable human-friendly text.
 * @param {string} dateStr
 * @returns {string}
 */
export function formatDisplayDate(dateStr) {
  const clean = paDate(dateStr);
  if (!clean) return '';
  const parts = clean.split('-');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parseInt(parts[2], 10)} ${monthNames[parseInt(parts[1], 10) - 1]} ${parts[0]}`;
}

/**
 * Calculates calendar day difference (dateStr1 - dateStr2).
 * Positive if dateStr1 is later than dateStr2.
 * @param {string} dateStr1
 * @param {string} dateStr2
 * @returns {number}
 */
export function calculateDaysDifference(dateStr1, dateStr2) {
  const a = paDate(dateStr1), b = paDate(dateStr2);
  if (!a || !b) return 0;
  const diffMs = new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime();
  return Number.isFinite(diffMs) ? Math.round(diffMs / (1000 * 60 * 60 * 24)) : 0;
}

/**
 * Retrieves all collection promises from storage.
 *
 * @param {Storage|object} [storage]
 * @returns {Array<Object>}
 */
export function getCollectionPromises(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(COLLECTION_PROMISES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const rows = [];
    for (const row of parsed) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const id = paCleanId(row.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      rows.push({
        ...row,
        id,
        customerId: paCleanId(row.customerId),
        promisedDate: paDate(row.promisedDate),
        promisedAmount: paMoney(row.promisedAmount),
        status: paStatus(row.status)
      });
    }
    return rows.sort((a, b) => a.promisedDate.localeCompare(b.promisedDate));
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
export function saveCollectionPromise(promiseData, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!promiseData || typeof promiseData !== 'object') return null;
  const cleanCustomerId = paCleanId(promiseData.customerId);
  const cleanPromisedDate = paDate(promiseData.promisedDate);
  if (!cleanCustomerId || !cleanPromisedDate) return null;
  if (!storage || typeof storage.setItem !== 'function') return null;

  try {
    const promises = getCollectionPromises(storage);
    const id = paCleanId(promiseData.id) || `prom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();

    const record = {
      id,
      customerId: cleanCustomerId,
      customerNumber: promiseData.customerNumber != null && paCleanText(promiseData.customerNumber) !== '' ? paMoney(promiseData.customerNumber, true) : null,
      customerName: paFlatText(promiseData.customerName) || 'Customer',
      phone: paCleanText(promiseData.phone),
      area: paCleanText(promiseData.area),
      promisedDate: cleanPromisedDate,
      promisedAmount: paMoney(promiseData.promisedAmount),
      note: paCleanText(promiseData.note),
      status: paStatus(promiseData.status),
      createdAt: promiseData.createdAt || nowIso,
      updatedAt: nowIso,
      fulfilledAt: promiseData.fulfilledAt || null,
      fulfilledPaymentId: promiseData.fulfilledPaymentId || null
    };

    const existingIndex = promises.findIndex(p => p.id === id);
    if (existingIndex >= 0) {
      promises[existingIndex] = record;
    } else {
      promises.push(record);
    }

    storage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return record;
  } catch {
    return null;
  }
}

/**
 * Marks a collection promise as fulfilled.
 *
 * @param {string} promiseId
 * @param {string} [paymentId]
 * @param {Storage|object} [storage]
 * @returns {Object|null}
 */
export function fulfillCollectionPromise(promiseId, paymentId = null, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const cleanId = paCleanId(promiseId);
  if (!cleanId || !storage || typeof storage.getItem !== 'function') return null;
  try {
    const promises = getCollectionPromises(storage);
    const target = promises.find(p => p.id === cleanId);
    if (!target || target.status !== 'pending') return null;

    target.status = 'fulfilled';
    target.fulfilledAt = new Date().toISOString();
    target.updatedAt = target.fulfilledAt;
    target.fulfilledPaymentId = paymentId || null;

    storage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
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
export function cancelCollectionPromise(promiseId, reason = '', storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const cleanId = paCleanId(promiseId);
  if (!cleanId || !storage || typeof storage.getItem !== 'function') return null;
  try {
    const promises = getCollectionPromises(storage);
    const target = promises.find(p => p.id === cleanId);
    if (!target || target.status !== 'pending') return null;

    target.status = 'cancelled';
    target.cancelledReason = String(reason || '');
    target.updatedAt = new Date().toISOString();

    storage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return target;
  } catch {
    return null;
  }
}

/**
 * Reschedules a collection promise to a new date.
 *
 * @param {string} promiseId
 * @param {string} newDateStr
 * @param {Storage|object} [storage]
 * @returns {Object|null}
 */
export function rescheduleCollectionPromise(promiseId, newDateStr, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const cleanId = paCleanId(promiseId);
  const cleanDate = paDate(newDateStr);
  if (!cleanId || !cleanDate || !storage || typeof storage.getItem !== 'function') return null;
  try {
    const promises = getCollectionPromises(storage);
    const target = promises.find(p => p.id === cleanId);
    if (!target || target.status !== 'pending') return null;

    target.previousPromisedDate = target.promisedDate;
    target.promisedDate = cleanDate;
    target.status = 'pending';
    target.updatedAt = new Date().toISOString();

    storage.setItem(COLLECTION_PROMISES_STORAGE_KEY, JSON.stringify(promises));
    return target;
  } catch {
    return null;
  }
}

/**
 * Clears all collection promises from storage (useful for resets & test isolation).
 * @param {Storage|object} [storage]
 */
export function clearCollectionPromises(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage || typeof storage.removeItem !== 'function') return;
  try {
    storage.removeItem(COLLECTION_PROMISES_STORAGE_KEY);
  } catch {}
}

/**
 * Extracts all recorded payment entries across non-archived customers.
 * @param {Object} state
 * @returns {Array<Object>}
 */
export function getAllPaymentsFromState(state) {
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const results = [];
  const seenPayments = new Set();
  for (const c of customers) {
    if (!c || typeof c !== 'object' || paFlag(c.archived)) continue;
    const bills = Array.isArray(c.bills) ? c.bills : [];
    for (const b of bills) {
      if (!b || typeof b !== 'object') continue;
      const payments = Array.isArray(b.payments) ? b.payments : [];
      for (const p of payments) {
        if (!p || typeof p !== 'object' || paFlag(p.voided)) continue;
        const paymentId = paCleanId(p.id);
        if (!paymentId || seenPayments.has(paymentId)) continue;
        seenPayments.add(paymentId);
        results.push({
          id: paymentId,
          paymentId,
          customerId: paCleanId(c.id),
          customerNumber: c.customerNumber ?? null,
          customerName: paFlatText(c.name) || 'Subscriber',
          customerPhone: paCleanText(c.phone),
          customerArea: paCleanText(c.area || c.mohalla || c.address),
          amount: paMoney(p.amount, true),
          date: paDate(p.date),
          method: paCleanText(p.method) || 'cash',
          month: paFoldDigits(paCleanText(b.month)),
          paidBy: paCleanText(p.paidBy),
          billAmount: b.dueAmount != null ? paMoney(b.dueAmount, true) : null
        });
      }
    }
  }
  return results;
}

/**
 * Computes a comprehensive summary of all pending operational actions:
 * 1. Unshared WhatsApp Receipts (payments within lookback period not yet marked shared).
 * 2. Collection Promises Due (pending promises due today or overdue).
 * 3. Offline Payment Queue (items stored locally waiting for sync).
 *
 * @param {Object} state - The ISP billing application state.
 * @param {Object} [options={}]
 * @returns {Object} Pending actions summary
 */
export function getPendingActionsSummary(state, options = {}) {
  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const refDate = options.referenceDate instanceof Date ? options.referenceDate : new Date();
  const todayStr = paDate(options.todayString) || getTodayDateString(refDate);
  const lookbackRaw = options.includeOlderReceiptsDays;
  const lookbackDays = typeof lookbackRaw === 'number' && Number.isFinite(lookbackRaw) && lookbackRaw >= 0 ? lookbackRaw : 30;

  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const customerMap = new Map(customers.filter(c => c && typeof c === 'object').map(c => [paCleanId(c.id), c]));

  // Calculate cutoff date for receipts
  let cutoffDateStr = '';
  try {
    const cutoffDate = new Date(refDate.getTime() - (lookbackDays * 24 * 60 * 60 * 1000));
    cutoffDateStr = getTodayDateString(cutoffDate);
  } catch {
    cutoffDateStr = '2000-01-01';
  }

  // 1. Unshared WhatsApp Receipts
  const unsharedReceipts = [];
  const rawPayments = getAllPaymentsFromState(state);

  for (const pay of rawPayments) {
    if (!pay || !pay.id) continue;
    if (pay.date && cutoffDateStr && pay.date < cutoffDateStr) continue;

    const sharedRecord = isReceiptShared(pay.id, storage);
    if (!sharedRecord || !sharedRecord.shared) {
      const cust = customerMap.get(pay.customerId) || {
        id: pay.customerId,
        name: pay.customerName,
        customerNumber: pay.customerNumber,
        phone: pay.customerPhone,
        area: pay.customerAddress
      };

      unsharedReceipts.push({
        paymentId: pay.id,
        receiptId: pay.id,
        customerId: pay.customerId,
        customerNumber: pay.customerNumber ?? cust.customerNumber ?? null,
        customerName: cust.name || pay.customerName || 'Subscriber',
        customerPhone: cust.phone || pay.customerPhone || '',
        customerArea: cust.area || cust.mohalla || cust.address || '',
        amount: Number(pay.amount || 0),
        date: pay.date || '',
        method: pay.method || 'cash',
        month: pay.month || '',
        paidBy: pay.paidBy || '',
        billAmount: pay.billAmount ?? null,
        isShared: false
      });
    }
  }

  // Sort unshared receipts: newest date first
  unsharedReceipts.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.paymentId || '').localeCompare(a.paymentId || ''));

  // 2. Collection Promises Due & Follow-ups
  const allPromises = getCollectionPromises(storage);
  const promisesDue = [];

  for (const prom of allPromises) {
    if (prom.status !== 'pending') continue;

    const diffDays = calculateDaysDifference(todayStr, prom.promisedDate);
    const isDueToday = prom.promisedDate === todayStr;
    const isOverdue = diffDays > 0;

    // Check if customer exists and calculate their balance
    const cust = customerMap.get(paCleanId(prom.customerId));
    let currentBalance = 0;
    if (cust && Array.isArray(cust.bills)) {
      // A duplicate bill month is one bill: due counted once, its
      // payments deduped by id, voided payments never paid.
      const byMonth = new Map();
      for (const b of cust.bills) {
        if (!b || typeof b !== 'object') continue;
        const monthKey = paFoldDigits(paCleanText(b.month)) || paCleanId(b.id) || `bill-${byMonth.size}`;
        if (!byMonth.has(monthKey)) byMonth.set(monthKey, { due: 0, paidById: new Map() });
        const group = byMonth.get(monthKey);
        group.due = Math.max(group.due, paMoney(b.dueAmount));
        for (const p of (Array.isArray(b.payments) ? b.payments : [])) {
          if (!p || typeof p !== 'object' || paFlag(p.voided)) continue;
          const pid = paCleanId(p.id);
          if (pid && !group.paidById.has(pid)) group.paidById.set(pid, paMoney(p.amount, true));
        }
      }
      for (const group of byMonth.values()) {
        const paid = [...group.paidById.values()].reduce((sum, amount) => sum + amount, 0);
        currentBalance += Math.max(0, group.due - paid);
      }
    }

    // Include if due today or overdue
    if (isDueToday || isOverdue) {
      promisesDue.push({
        ...prom,
        isDueToday,
        isOverdue,
        daysOverdue: Math.max(0, diffDays),
        currentBalance,
        isSettled: currentBalance === 0 && (cust?.bills?.length > 0)
      });
    }
  }

  // Sort promises: overdue highest first, then today
  promisesDue.sort((a, b) => (b.daysOverdue - a.daysOverdue) || (a.promisedDate || '').localeCompare(b.promisedDate || ''));

  // 3. Offline Sync Queue
  let offlineQueue = [];
  try {
    offlineQueue = getOfflineSyncQueue(storage);
    if (!Array.isArray(offlineQueue) || offlineQueue.length === 0) {
      const rawPay = storage?.getItem?.(OFFLINE_PAYMENT_QUEUE_KEY);
      if (rawPay) {
        const parsedPay = JSON.parse(rawPay);
        if (Array.isArray(parsedPay)) offlineQueue = parsedPay;
      }
    }
  } catch {
    offlineQueue = [];
  }
  const pendingOfflineItems = (offlineQueue || []).filter(item => item && item.status !== 'synced' && item.status !== 'dead_letter');

  const counts = {
    unsharedReceipts: unsharedReceipts.length,
    promisesDue: promisesDue.length,
    offlineQueue: pendingOfflineItems.length,
    total: unsharedReceipts.length + promisesDue.length + pendingOfflineItems.length
  };

  return {
    unsharedReceipts,
    promisesDue,
    allPromises,
    offlineQueue: pendingOfflineItems,
    counts,
    generatedAt: new Date().toISOString(),
    todayDate: todayStr
  };
}

/**
 * Bulk marks all given unshared receipts as shared in storage.
 *
 * @param {Array<Object>} receipts
 * @param {Storage|object} [storage]
 * @returns {number} Count of receipts marked
 */
export function markAllReceiptsSharedInQueue(receipts, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!Array.isArray(receipts) || !storage) return 0;
  let count = 0;
  const seen = new Set();
  for (const r of receipts) {
    const paymentId = r && typeof r === 'object' ? paCleanId(r.paymentId) : '';
    if (!paymentId || seen.has(paymentId)) continue;
    seen.add(paymentId);
    markReceiptShared(paymentId, {
      method: 'bulk_cleared',
      phone: r.customerPhone,
      customerId: r.customerId,
      customerNumber: r.customerNumber,
      amount: r.amount
    }, storage);
    count++;
  }
  return count;
}

/**
 * Formats a plain-text operational digest ready to share on WhatsApp or copy to clipboard.
 *
 * @param {Object} summary - Output of getPendingActionsSummary
 * @param {Object} [options={}] - { language: 'en'|'ur' }
 * @returns {string} Plain-text report
 */
export function generatePendingActionsDigest(summary, options = {}) {
  const safe = summary && typeof summary === 'object' ? summary : {};
  const receipts = (Array.isArray(safe.unsharedReceipts) ? safe.unsharedReceipts : [])
    .filter(r => r && typeof r === 'object')
    .map(r => ({ ...r, customerName: paFlatText(r.customerName) || 'Subscriber', amount: paMoney(r.amount, true), method: paFlatText(r.method) || 'cash' }));
  const promises = (Array.isArray(safe.promisesDue) ? safe.promisesDue : [])
    .filter(p => p && typeof p === 'object')
    .map(p => ({ ...p, customerName: paFlatText(p.customerName) || 'Subscriber', promisedAmount: paMoney(p.promisedAmount), note: paFlatText(p.note) }));
  const rawCounts = safe.counts && typeof safe.counts === 'object' ? safe.counts : {};
  const countOf = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback);
  summary = {
    ...safe,
    unsharedReceipts: receipts,
    promisesDue: promises,
    counts: {
      unsharedReceipts: countOf(rawCounts.unsharedReceipts, receipts.length),
      promisesDue: countOf(rawCounts.promisesDue, promises.length),
      offlineQueue: countOf(rawCounts.offlineQueue, 0),
      total: countOf(rawCounts.total, receipts.length + promises.length + countOf(rawCounts.offlineQueue, 0))
    }
  };
  const isUrdu = options && options.language === 'ur';
  const today = paDate(summary.todayDate) || getTodayDateString();
  const displayDate = formatDisplayDate(today);

  if (isUrdu) {
    const lines = [
      '⚡ *شاہدرہ فائبر نیٹ - ایکشن سینٹر سمری*',
      `📅 تاریخ: ${displayDate} | وقت: شام`,
      '----------------------------------------',
      `📌 کل زیر التواء کام: *${summary.counts.total}*`,
      ''
    ];

    lines.push(`📱 *غیر ارسال شدہ واٹس ایپ رسیدیں (${summary.counts.unsharedReceipts}):*`);
    if (summary.unsharedReceipts.length === 0) {
      lines.push('  ✓ تمام رسیدیں واٹس ایپ پر بھیج دی گئی ہیں۔');
    } else {
      summary.unsharedReceipts.slice(0, 10).forEach((r, idx) => {
        const phone = r.customerPhone ? formatPakistaniPhone(r.customerPhone) : 'فون نمبر نہیں';
        lines.push(`  ${idx + 1}. ${r.customerName} (#${r.customerNumber || '-'}) - Rs. ${r.amount.toLocaleString()} (${r.method}) · ${phone}`);
      });
      if (summary.unsharedReceipts.length > 10) {
        lines.push(`  ...اور ${summary.unsharedReceipts.length - 10} مزید رسیدیں`);
      }
    }
    lines.push('');

    lines.push(`🤝 *ادائیگی کے وعدے / فالو اپ (${summary.counts.promisesDue}):*`);
    if (summary.promisesDue.length === 0) {
      lines.push('  ✓ آج کی تاریخ میں کوئی بقایا وعدہ زیر التواء نہیں۔');
    } else {
      summary.promisesDue.forEach((p, idx) => {
        const tag = p.isOverdue ? `(تاخیر: ${p.daysOverdue} دن)` : '(آج)';
        const note = p.note ? ` - "${p.note}"` : '';
        const phone = p.phone ? formatPakistaniPhone(p.phone) : '';
        lines.push(`  ${idx + 1}. ${p.customerName} (#${p.customerNumber || '-'}) - Rs. ${p.promisedAmount.toLocaleString()} ${tag}${note} · ${phone}`);
      });
    }
    lines.push('');

    if (summary.counts.offlineQueue > 0) {
      lines.push(`💾 *آف لائن کیو:* ${summary.counts.offlineQueue} ٹرانزیکشنز سنک ہونے کے منتظر`);
      lines.push('');
    }

    lines.push('----------------------------------------');
    lines.push('شاہدرہ آئی ایس پی بلنگ · بغیر انٹرنیٹ فیلڈ ریکوری');
    return lines.join('\n');
  }

  // English default
  const lines = [
    '⚡ *SHAHDARA FIBER NET - PENDING ACTIONS CENTER*',
    `📅 Date: ${displayDate}`,
    '----------------------------------------',
    `📌 Total Pending Tasks: *${summary.counts.total}*`,
    ''
  ];

  lines.push(`📱 *UNSHARED WHATSAPP RECEIPTS (${summary.counts.unsharedReceipts}):*`);
  if (summary.unsharedReceipts.length === 0) {
    lines.push('  ✓ All payment receipts have been sent via WhatsApp.');
  } else {
    summary.unsharedReceipts.slice(0, 10).forEach((r, idx) => {
      const phone = r.customerPhone ? formatPakistaniPhone(r.customerPhone) : 'No phone';
      lines.push(`  ${idx + 1}. ${r.customerName} (#${r.customerNumber || '-'}) - Rs. ${r.amount.toLocaleString()} (${r.method}) · ${phone}`);
    });
    if (summary.unsharedReceipts.length > 10) {
      lines.push(`  ...and ${summary.unsharedReceipts.length - 10} more unshared receipts`);
    }
  }
  lines.push('');

  lines.push(`🤝 *COLLECTION PROMISES DUE (${summary.counts.promisesDue}):*`);
  if (summary.promisesDue.length === 0) {
    lines.push('  ✓ No customer payment promises due today.');
  } else {
    summary.promisesDue.forEach((p, idx) => {
      const tag = p.isOverdue ? `(OVERDUE by ${p.daysOverdue}d)` : '(DUE TODAY)';
      const note = p.note ? ` - "${p.note}"` : '';
      const phone = p.phone ? formatPakistaniPhone(p.phone) : '';
      lines.push(`  ${idx + 1}. ${p.customerName} (#${p.customerNumber || '-'}) - Rs. ${p.promisedAmount.toLocaleString()} ${tag}${note} · ${phone}`);
    });
  }
  lines.push('');

  if (summary.counts.offlineQueue > 0) {
    lines.push(`💾 *OFFLINE QUEUE:* ${summary.counts.offlineQueue} transaction(s) queued on this device`);
    lines.push('');
  }

  lines.push('----------------------------------------');
  lines.push('Shahdara ISP Billing · Offline Field Collection Ledger');
  return lines.join('\n');
}

/**
 * Updates navigation badge indicators in topbar and navigation drawer.
 *
 * @param {Object} summary - Output of getPendingActionsSummary
 */
export function updatePendingActionsBadges(summary) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;

  const total = Number(summary?.counts?.total || 0);
  const badges = document.querySelectorAll('[data-nav-badge="pending-actions"], #topbarPendingBadge, #navBadgePendingActions');

  badges.forEach(badge => {
    badge.textContent = String(total);
    badge.hidden = total === 0;
    if (badge.classList?.toggle) {
      badge.classList.toggle('badge-alert', total > 0);
    }
  });

  const topbarBtn = document.getElementById('topbarPendingActionsBtn');
  if (topbarBtn) {
    topbarBtn.setAttribute('title', `Pending Actions: ${total} task(s) waiting`);
  }
}

/**
 * Sets up and manages the interactive Pending Actions Modal Dialog (#pendingActionsModal).
 *
 * @param {Object} options
 * @param {Function} options.getState - Returns latest application state
 * @param {Storage|object} [options.storage]
 * @param {Function} [options.onStateChange] - Called when state or storage updates
 * @param {Function} [options.toast] - Toast notification callback
 * @param {Function} [options.onAddPhone] - Called with a customer id when
 *   the operator taps '+ Add Phone' on a no-phone receipt card; the
 *   modal is already closed by then and the host opens the profile.
 * @returns {Object} Controller instance
 */
export function setupPendingActionsModal(options = {}) {
  const modal = typeof document !== 'undefined' ? document.getElementById('pendingActionsModal') : null;
  const listContainer = typeof document !== 'undefined' ? document.getElementById('pendingActionsListContainer') : null;
  const countBadge = typeof document !== 'undefined' ? document.getElementById('pendingActionsTotalBadge') : null;
  const emptyState = typeof document !== 'undefined' ? document.getElementById('pendingActionsEmptyState') : null;
  const closeBtn = typeof document !== 'undefined' ? document.getElementById('closePendingActionsModalBtn') : null;
  const copyDigestBtn = typeof document !== 'undefined' ? document.getElementById('pendingActionsCopyDigestBtn') : null;
  const markAllSharedBtn = typeof document !== 'undefined' ? document.getElementById('pendingActionsMarkAllSharedBtn') : null;
  const clearNoPhoneBtn = typeof document !== 'undefined' ? document.getElementById('pendingActionsClearNoPhoneBtn') : null;
  const schedulePromiseToggleBtn = typeof document !== 'undefined' ? document.getElementById('toggleSchedulePromiseFormBtn') : null;
  const promiseFormContainer = typeof document !== 'undefined' ? document.getElementById('pendingPromiseFormContainer') : null;
  const promiseForm = typeof document !== 'undefined' ? document.getElementById('pendingPromiseForm') : null;
  const promiseCustomerSelect = typeof document !== 'undefined' ? document.getElementById('promiseCustomerSelect') : null;
  const promiseDateInput = typeof document !== 'undefined' ? document.getElementById('promiseDateInput') : null;
  const promiseAmountInput = typeof document !== 'undefined' ? document.getElementById('promiseAmountInput') : null;
  const promiseNoteInput = typeof document !== 'undefined' ? document.getElementById('promiseNoteInput') : null;
  const cancelPromiseFormBtn = typeof document !== 'undefined' ? document.getElementById('cancelPromiseFormBtn') : null;

  const storage = options.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const getState = options.getState || (() => ({ customers: [] }));
  const toast = options.toast || (msg => console.log(msg));
  let activeTab = 'all'; // 'all' | 'receipts' | 'promises' | 'offline'

  function getLang() {
    if (typeof window !== 'undefined' && window.languageController?.getCurrentLanguage) {
      return window.languageController.getCurrentLanguage();
    }
    try {
      return storage?.getItem?.('shahdara_language_v1') || 'en';
    } catch {
      return 'en';
    }
  }

  function renderCustomerSelectOptions(state) {
    if (!promiseCustomerSelect) return;
    const customers = Array.isArray(state?.customers) ? state.customers : [];
    const prevVal = promiseCustomerSelect.value;
    promiseCustomerSelect.innerHTML = '<option value="">-- Choose Customer with Dues --</option>';

    customers.filter(c => !c.archived).forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      const num = c.customerNumber ? `#${c.customerNumber} · ` : '';
      const area = c.area || c.mohalla ? ` (${c.area || c.mohalla})` : '';
      opt.textContent = `${num}${c.name}${area}`;
      promiseCustomerSelect.appendChild(opt);
    });

    if (prevVal) promiseCustomerSelect.value = prevVal;
  }

  function render() {
    const state = getState();
    const summary = getPendingActionsSummary(state, { storage });
    updatePendingActionsBadges(summary);

    if (countBadge) {
      // Compression: the header badge is a bare count ([29] in the spec),
      // not "29 Pending" — the words make the badge wrap to two lines at
      // 360px, growing the title row to 40px and the header to 57px. The
      // number is locale-neutral; the red/green class still carries the
      // state (alert = pending, success = all clear).
      countBadge.textContent = String(summary.counts.total);
      countBadge.classList.toggle('badge-alert', summary.counts.total > 0);
      countBadge.classList.toggle('badge-success', summary.counts.total === 0);
    }

    // Update tab counts
    const tabAllBadge = document.getElementById('pendingTabAllCount');
    const tabReceiptsBadge = document.getElementById('pendingTabReceiptsCount');
    const tabPromisesBadge = document.getElementById('pendingTabPromisesCount');
    const tabOfflineBadge = document.getElementById('pendingTabOfflineCount');

    if (tabAllBadge) tabAllBadge.textContent = String(summary.counts.total);
    if (tabReceiptsBadge) tabReceiptsBadge.textContent = String(summary.counts.unsharedReceipts);
    if (tabPromisesBadge) tabPromisesBadge.textContent = String(summary.counts.promisesDue);
    if (tabOfflineBadge) tabOfflineBadge.textContent = String(summary.counts.offlineQueue);

    if (markAllSharedBtn) {
      markAllSharedBtn.hidden = summary.counts.unsharedReceipts === 0;
    }

    if (clearNoPhoneBtn) {
      const noPhoneCount = summary.unsharedReceipts.filter(r => !String(r.customerPhone || '').trim()).length;
      clearNoPhoneBtn.hidden = noPhoneCount === 0;
    }

    if (!listContainer) return;
    listContainer.innerHTML = '';

    let itemsToRender = [];

    // In 'All Pending' the time-sensitive promises pin to the very top,
    // before the (much longer) unshared-receipts queue.
    if (activeTab === 'all' || activeTab === 'promises') {
      summary.promisesDue.forEach(p => {
        itemsToRender.push({ type: 'promise', data: p });
      });
    }

    if (activeTab === 'all' || activeTab === 'receipts') {
      summary.unsharedReceipts.forEach(r => {
        itemsToRender.push({ type: 'receipt', data: r });
      });
    }

    if (activeTab === 'all' || activeTab === 'offline') {
      summary.offlineQueue.forEach(o => {
        itemsToRender.push({ type: 'offline', data: o });
      });
    }

    if (emptyState) {
      emptyState.hidden = itemsToRender.length > 0;
    }

    if (itemsToRender.length === 0) {
      return;
    }

    itemsToRender.forEach(item => {
      const card = document.createElement('div');
      card.className = `pending-action-card pending-card-${item.type}`;

      if (item.type === 'receipt') {
        const r = item.data;
        const hasPhone = !!String(r.customerPhone || '').trim();
        const phoneFormatted = hasPhone ? formatPakistaniPhone(r.customerPhone) : 'No phone saved';
        // The meta line ends at the short month — the phone used to ride
        // inline after a " • " here, and when it wrapped to line 2 the
        // separator dangled at the end of line 1 (2026-12-06: the phone
        // moves to its own block line below, so the chain ends cleanly).
        // The short month comes from the shared receipt-month derivation
        // (bill month first, payment date second) — same source as the
        // WhatsApp draft, so the card and the share never disagree.
        const monthShort = pendingReceiptShortMonthLabel(r);
        const metaLine = `Rs. ${Number(r.amount).toLocaleString()} • ${escapeHtml(r.method)}${monthShort ? ` • ${escapeHtml(monthShort)}` : ''}`;
        // The phone line: the nowrap span keeps the icon + number from
        // splitting, and the "+ Add Phone" button rides with it when no
        // phone is saved (it used to hang off the meta line).
        const phoneLine = `<span class="pending-phone-nowrap">📞 ${escapeHtml(phoneFormatted)}</span>${hasPhone ? '' : ` <button type="button" class="btn-secondary pending-add-phone-btn" data-customer-id="${escapeHtml(r.customerId)}">+ Add Phone</button>`}`;
        card.innerHTML = `
          <div class="pending-card-header">
            <span class="pending-card-badge badge-receipt">${dsIcon('Receipt', 12)} Unshared Receipt</span>
            <span class="pending-card-date">${escapeHtml(formatDisplayDate(r.date))}</span>
          </div>
          <div class="pending-card-body">
            <div class="pending-card-title">
              <strong>${escapeHtml(r.customerName)}</strong>
              ${r.customerNumber ? `<span class="pending-cust-num">#${escapeHtml(r.customerNumber)}</span>` : ''}
            </div>
            <div class="pending-card-meta-line">${metaLine}</div>
            <div class="pending-card-phone-line">${phoneLine}</div>
          </div>
          <div class="pending-card-actions">
            <button type="button" class="btn-secondary pending-mark-shared-btn" data-receipt-id="${escapeHtml(r.paymentId)}" title="Mark as sent without opening WhatsApp">
              <span>✓ Mark Shared</span>
            </button>
            <button type="button" class="btn-primary pending-wa-btn btn-neon-glass" data-receipt-id="${escapeHtml(r.paymentId)}">
              <span>${dsIcon('MessageCircle', 14)} Send WhatsApp</span>
            </button>
          </div>
        `;

        // Wire WhatsApp button
        const waBtn = card.querySelector('.pending-wa-btn');
        if (waBtn) {
          waBtn.addEventListener('click', async () => {
            const cust = { id: r.customerId, name: r.customerName, phone: r.customerPhone, customerNumber: r.customerNumber };
            // Polish 6 (A): the share receipt is built complete — customer
            // id/name/number plus the month derived automatically — so the
            // WhatsApp draft opens with the month filled in instead of
            // falling back to a clipboard text with a blank month.
            const receipt = pendingReceiptForShare(r, cust);
            await executeReceiptWhatsAppShare(cust, receipt, { storage });
            toast(`WhatsApp draft opened for ${r.customerName}`);
            render();
            if (typeof options.onStateChange === 'function') options.onStateChange();
          });
        }

        // Wire Mark Shared button
        const markBtn = card.querySelector('.pending-mark-shared-btn');
        if (markBtn) {
          markBtn.addEventListener('click', () => {
            markReceiptShared(r.paymentId, {
              method: 'manual_cleared',
              phone: r.customerPhone,
              customerId: r.customerId,
              customerNumber: r.customerNumber,
              amount: r.amount
            }, storage);
            toast(`Receipt marked as shared`);
            render();
            if (typeof options.onStateChange === 'function') options.onStateChange();
          });
        }

        // Wire Add Phone button (no-phone receipts): close this modal and
        // hand the customer to the host, which opens their profile.
        const addPhoneBtn = card.querySelector('.pending-add-phone-btn');
        if (addPhoneBtn) {
          addPhoneBtn.addEventListener('click', () => {
            closeModal();
            if (typeof options.onAddPhone === 'function') options.onAddPhone(r.customerId);
          });
        }

      } else if (item.type === 'promise') {
        const p = item.data;
        const phoneFormatted = p.phone ? formatPakistaniPhone(p.phone) : 'No phone';
        const statusBadgeClass = p.isOverdue ? 'badge-alert' : 'badge-warning';
        const dueText = p.isOverdue ? `Overdue ${p.daysOverdue}d` : 'Due today';

        card.innerHTML = `
          <div class="pending-card-header">
            <span class="pending-card-badge ${statusBadgeClass}">🤝 Promise Due</span>
            <span class="pending-card-date">Promised: ${escapeHtml(formatDisplayDate(p.promisedDate))} · ${escapeHtml(dueText)}</span>
          </div>
          <div class="pending-card-body">
            <div class="pending-card-title">
              <strong>${escapeHtml(p.customerName)}</strong>
              ${p.customerNumber ? `<span class="pending-cust-num">#${escapeHtml(p.customerNumber)}</span>` : ''}
              ${p.area ? `<span class="pending-area-tag">${escapeHtml(p.area)}</span>` : ''}
            </div>
            <div class="pending-card-meta-line">Promised: <strong>Rs. ${Number(p.promisedAmount).toLocaleString()}</strong> • Balance: Rs. ${Number(p.currentBalance || 0).toLocaleString()}</div>
            ${p.note ? `<div class="pending-promise-note">📝 "${escapeHtml(p.note)}"</div>` : ''}
          </div>
          <div class="pending-card-actions">
            <button type="button" class="btn-primary pending-collect-btn btn-neon-glass" data-customer-id="${escapeHtml(p.customerId)}">
              <span>💵 Collect Cash</span>
            </button>
            <button type="button" class="btn-success pending-fulfill-btn" data-promise-id="${escapeHtml(p.id)}">
              <span>✓ Mark Done</span>
            </button>
            ${p.phone ? `<a href="tel:${escapeHtml(p.phone)}" class="btn-secondary pending-call-btn" title="Call subscriber">📞 Call</a>` : ''}
            <button type="button" class="btn-secondary pending-reschedule-btn" data-promise-id="${escapeHtml(p.id)}" title="Postpone promise">
              <span>⏱ Postpone</span>
            </button>
          </div>
        `;

        // Wire Collect Cash button
        const collectBtn = card.querySelector('.pending-collect-btn');
        if (collectBtn) {
          collectBtn.addEventListener('click', () => {
            if (modal?.close) modal.close();
            else modal?.removeAttribute('open');
            if (typeof window !== 'undefined' && window.quickCollectModalController?.selectAndOpen) {
              window.quickCollectModalController.selectAndOpen(p.customerId);
            }
          });
        }

        // Wire Mark Done button
        const fulfillBtn = card.querySelector('.pending-fulfill-btn');
        if (fulfillBtn) {
          fulfillBtn.addEventListener('click', () => {
            fulfillCollectionPromise(p.id, null, storage);
            toast(`Promise marked as fulfilled for ${p.customerName}`);
            render();
            if (typeof options.onStateChange === 'function') options.onStateChange();
          });
        }

        // Wire Postpone/Reschedule button
        const rescheduleBtn = card.querySelector('.pending-reschedule-btn');
        if (rescheduleBtn) {
          rescheduleBtn.addEventListener('click', () => {
            // Postpone by 2 days
            const d = new Date();
            d.setDate(d.getDate() + 2);
            const newDate = getTodayDateString(d);
            rescheduleCollectionPromise(p.id, newDate, storage);
            toast(`Promise postponed to ${formatDisplayDate(newDate)}`);
            render();
            if (typeof options.onStateChange === 'function') options.onStateChange();
          });
        }

      } else if (item.type === 'offline') {
        const o = item.data;
        card.innerHTML = `
          <div class="pending-card-header">
            <span class="pending-card-badge badge-neutral">💾 Offline Queue</span>
            <span class="pending-card-date">${escapeHtml(o.status || 'pending')}</span>
          </div>
          <div class="pending-card-body">
            <div class="pending-card-title">
              <strong>${escapeHtml(o.summary || o.action || 'Queued Payment')}</strong>
            </div>
            <div class="pending-card-meta">
              <span>ID: ${escapeHtml(o.id || '')}</span>
              ${o.createdAt ? `<span>Queued: ${escapeHtml(o.createdAt.slice(0, 16))}</span>` : ''}
            </div>
          </div>
        `;
      }

      listContainer.appendChild(card);
    });
  }

  // Filter tab events
  if (typeof document !== 'undefined') {
    const tabButtons = document.querySelectorAll('.pending-actions-tab');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        tabButtons.forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        activeTab = btn.getAttribute('data-pending-tab') || 'all';
        render();
      });
    });
  }

  let releaseFocusTrap = null;

  function closeModal() {
    if (releaseFocusTrap) {
      releaseFocusTrap();
      releaseFocusTrap = null;
    }
    if (modal) {
      if (modal.close) modal.close();
      else modal.removeAttribute('open');
    }
  }

  // Close modal button
  if (closeBtn && modal) {
    closeBtn.addEventListener('click', closeModal);
  }

  // Modal backdrop click
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) {
        closeModal();
      }
    });
  }

  // Escape key handled natively by <dialog>, but add safety listener
  if (modal) {
    modal.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeModal();
      }
    });
  }

  // Copy plain text digest
  if (copyDigestBtn) {
    copyDigestBtn.addEventListener('click', async () => {
      const state = getState();
      const summary = getPendingActionsSummary(state, { storage });
      const lang = getLang();
      const text = generatePendingActionsDigest(summary, { language: lang });

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          toast(lang === 'ur' ? 'ایکشن لسٹ کاپی ہو گئی ہے!' : 'Pending action list copied to clipboard!');
        } else {
          toast('Copied action digest summary');
        }
      } catch {
        toast('Copied action digest summary');
      }
    });
  }

  // Mark all receipts shared
  if (markAllSharedBtn) {
    markAllSharedBtn.addEventListener('click', () => {
      const state = getState();
      const summary = getPendingActionsSummary(state, { storage });
      const count = markAllReceiptsSharedInQueue(summary.unsharedReceipts, storage);
      toast(`Marked ${count} payment receipt(s) as shared`);
      render();
      if (typeof options.onStateChange === 'function') options.onStateChange();
    });
  }

  // Clear No-Phone Receipts: unsendable receipts (no phone saved) clog
  // the queue, so the operator can mark just that subset shared in one
  // tap instead of opening each card.
  if (clearNoPhoneBtn) {
    clearNoPhoneBtn.addEventListener('click', () => {
      const state = getState();
      const summary = getPendingActionsSummary(state, { storage });
      const noPhone = summary.unsharedReceipts.filter(r => !String(r.customerPhone || '').trim());
      const count = markAllReceiptsSharedInQueue(noPhone, storage);
      toast(`Marked ${count} no-phone receipt(s) as shared`);
      render();
      if (typeof options.onStateChange === 'function') options.onStateChange();
    });
  }

  // Toggle promise form
  if (schedulePromiseToggleBtn && promiseFormContainer) {
    schedulePromiseToggleBtn.addEventListener('click', () => {
      const isHidden = promiseFormContainer.hidden;
      promiseFormContainer.hidden = !isHidden;
      if (!isHidden) return;

      const state = getState();
      renderCustomerSelectOptions(state);
      if (promiseDateInput) {
        // Default tomorrow
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        promiseDateInput.value = getTodayDateString(tomorrow);
      }
    });
  }

  if (cancelPromiseFormBtn && promiseFormContainer) {
    cancelPromiseFormBtn.addEventListener('click', () => {
      promiseFormContainer.hidden = true;
    });
  }

  // Submit promise form
  if (promiseForm) {
    promiseForm.addEventListener('submit', e => {
      e.preventDefault();
      const customerId = promiseCustomerSelect?.value;
      const date = promiseDateInput?.value;
      const amount = Number(promiseAmountInput?.value || 0);
      const note = promiseNoteInput?.value || '';

      if (!customerId) {
        toast('Please select a customer for the promise');
        return;
      }
      if (!date) {
        toast('Please choose a promised payment date');
        return;
      }

      const state = getState();
      const cust = (state.customers || []).find(c => c.id === customerId);

      saveCollectionPromise({
        customerId,
        customerNumber: cust?.customerNumber,
        customerName: cust?.name,
        phone: cust?.phone,
        area: cust?.area || cust?.mohalla,
        promisedDate: date,
        promisedAmount: amount,
        note
      }, storage);

      toast(`Promise scheduled for ${cust?.name || 'Customer'}`);
      if (promiseFormContainer) promiseFormContainer.hidden = true;
      if (promiseAmountInput) promiseAmountInput.value = '';
      if (promiseNoteInput) promiseNoteInput.value = '';
      render();
      if (typeof options.onStateChange === 'function') options.onStateChange();
    });
  }

  return {
    open: () => {
      if (modal) {
        if (modal.showModal) modal.showModal();
        else modal.setAttribute('open', '');
        releaseFocusTrap = trapModalFocus(modal, {
          onEscape: closeModal
        });
      }
      render();
    },
    close: closeModal,
    render,
    getSummary: () => getPendingActionsSummary(getState(), { storage })
  };
}
